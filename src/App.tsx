import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlarmClock,
  Bell,
  Calculator,
  Cloud,
  LayoutDashboard,
  ListChecks,
  Menu,
  Plus,
  RefreshCw,
  ReceiptText,
  UserCircle2,
  Users,
} from 'lucide-react';
import type {
  AlarmReminder,
  AppNotificationItem,
  BlockerPromptState,
  BudgetPlanItem,
  BudgetSettings,
  LedgerState,
  PartyRecord,
  PartyTransaction,
  PartyType,
  PendingExpenseAction,
  PersonTxDirection,
  Transaction,
  TransactionType,
} from './types/finance';
import {
  createEmptyLedger,
  fetchLatestLedgerFromServer,
  loadLedgerOnline,
  saveLedgerOnline,
} from './utils/storage';
import {
  addMinutesToLocalDateTime,
  formatCurrency,
  formatDateBn,
  getDeadlineStatus,
  getTodayISO,
  toLocalDateTimeInput,
} from './utils/formatters';
import {
  playBlockerWarningSound,
  playSuccessSound,
  sendBrowserNotification,
  stopFiredAlarmLoop,
  unlockAlarmAudio,
} from './utils/audioAlarm';
import { OverviewSection } from './components/OverviewSection';
import { BudgetPlanSection } from './components/BudgetPlanSection';
import { TransactionsSection } from './components/TransactionsSection';
import { PartiesSection } from './components/PartiesSection';
import { AlarmsAndLimitsSection } from './components/AlarmsAndLimitsSection';
import { CalculatorModal } from './components/CalculatorModal';
import { BlockerPermissionModal } from './components/BlockerPermissionModal';
import { AlarmNotificationModal } from './components/AlarmNotificationModal';
import { NotificationsDrawer } from './components/NotificationsDrawer';
import {
  PartyModal,
  SettlePartyModal,
  TransactionModal,
} from './components/EntryModals';
import { AuthScreen, type AuthUser } from './components/AuthScreen';
import { AccountRecoveryModal } from './components/AccountRecoveryModal';
import { UserProfileModal } from './components/UserProfileModal';
import { PWAInstallButton } from './components/PWAInstallButton';
import { OfflineIndicator } from './components/OfflineIndicator';
import { PersonLedgerModal } from './components/PersonLedgerModal';
import { DeleteConfirmationModal } from './components/DeleteConfirmationModal';
import { MobileMenuSheet, QuickAddSheet } from './components/MobileSheets';
import { ensurePartyHistory, recalculatePartyFromHistory } from './utils/partyMath';
import { cloneDefaultBudgetPlan } from './utils/budgetPlan';
import { createDemoPreviewLedger } from './utils/demoPreview';
import type { TimePeriod } from './utils/periodFilter';

type ActiveTab = 'overview' | 'budget' | 'transactions' | 'parties' | 'alarms';

interface DeleteConfirmationState {
  title: string;
  description: string;
  onConfirm: () => void;
}

export default function App() {
  const [workspaceId, setWorkspaceId] = useState('');
  const [authUser, setAuthUser] = useState<AuthUser | null>(null);
  const [isAuthLoading, setIsAuthLoading] = useState(true);
  const [resetToken, setResetToken] = useState<string | null>(() =>
    typeof window === 'undefined'
      ? null
      : new URLSearchParams(window.location.hash.slice(1)).get('reset')
  );
  const [googleAuthError] = useState<string | null>(() =>
    typeof window === 'undefined' ? null : new URLSearchParams(window.location.search).get('authError')
  );
  const [googleLoginEnabled, setGoogleLoginEnabled] = useState(false);
  const [emailRecoveryEnabled, setEmailRecoveryEnabled] = useState(false);
  const [needsFirstRunSetup, setNeedsFirstRunSetup] = useState(false);
  const [dbConfigured, setDbConfigured] = useState(true);
  const [isDemoMode, setIsDemoMode] = useState(false);
  const [isRecoveryModalOpen, setIsRecoveryModalOpen] = useState(false);
  const [isProfileModalOpen, setIsProfileModalOpen] = useState(false);
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const [logoutError, setLogoutError] = useState('');
  const [ledger, setLedger] = useState<LedgerState>(() => createEmptyLedger(workspaceId));
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [syncError, setSyncError] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  const [activeTab, setActiveTab] = useState<ActiveTab>('overview');
  const [period, setPeriod] = useState<TimePeriod>('all');
  const [anchorDate, setAnchorDate] = useState<string>(() => getTodayISO());
  const [isCalculatorOpen, setIsCalculatorOpen] = useState(false);
  const [isNotifDrawerOpen, setIsNotifDrawerOpen] = useState(false);
  const [isQuickAddOpen, setIsQuickAddOpen] = useState(false);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [isManualSyncing, setIsManualSyncing] = useState(false);
  const [deleteConfirmation, setDeleteConfirmation] =
    useState<DeleteConfirmationState | null>(null);

  const [txModalState, setTxModalState] = useState<{
    isOpen: boolean;
    type: TransactionType;
    amount?: number;
    title?: string;
    category?: string;
  }>({ isOpen: false, type: 'income' });

  const [partyModalState, setPartyModalState] = useState<{
    isOpen: boolean;
    partyType: PartyType;
    amount?: number;
  }>({ isOpen: false, partyType: 'creditor' });

  const [settlingParty, setSettlingParty] = useState<PartyRecord | null>(null);
  const [activePersonId, setActivePersonId] = useState<string | null>(null);
  const [blockerPrompt, setBlockerPrompt] = useState<BlockerPromptState | null>(null);
  const [activeAlarmPopup, setActiveAlarmPopup] = useState<AlarmReminder | null>(null);

  const hasLoadedRef = useRef(false);
  const skipNextSaveRef = useRef(false);
  const hasQueuedSaveRef = useRef(false);
  const isRequestInFlightRef = useRef(false);
  const lastSyncedUpdatedAtRef = useRef<string>('');

  useEffect(() => {
    let cancelled = false;
    fetch('/api/auth/session', { cache: 'no-store', credentials: 'same-origin' })
      .then(async (response) => {
        if (!response.ok) {
          return {
            user: null,
            googleLoginEnabled: false,
            emailRecoveryEnabled: false,
            needsFirstRunSetup: false,
            dbConfigured: true,
          };
        }
        const result = (await response.json()) as {
          user?: AuthUser | null;
          googleLoginEnabled?: boolean;
          emailRecoveryEnabled?: boolean;
          needsFirstRunSetup?: boolean;
          dbConfigured?: boolean;
        };
        return {
          user: result.user || null,
          googleLoginEnabled: result.googleLoginEnabled === true,
          emailRecoveryEnabled: result.emailRecoveryEnabled === true,
          needsFirstRunSetup: result.needsFirstRunSetup === true,
          dbConfigured: result.dbConfigured !== false,
        };
      })
      .then(
        ({
          user,
          googleLoginEnabled: isGoogleEnabled,
          emailRecoveryEnabled: isEmailRecEnabled,
          needsFirstRunSetup: isFirstRun,
          dbConfigured: isDbReady,
        }) => {
          if (cancelled) return;
          setGoogleLoginEnabled(isGoogleEnabled);
          setEmailRecoveryEnabled(isEmailRecEnabled);
          setNeedsFirstRunSetup(isFirstRun);
          setDbConfigured(isDbReady);
          if (!user || resetToken) return;
          setAuthUser(user);
          setWorkspaceId(user.id);
        }
      )
      .catch(() => undefined)
      .finally(() => {
        if (!cancelled) setIsAuthLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [resetToken]);

  // Load each account's ledger only after its session has been restored.
  useEffect(() => {
    if (isDemoMode) {
      hasLoadedRef.current = true;
      setLoadError('');
      setSyncError('');
      setIsLoading(false);
      return;
    }
    if (!authUser || !workspaceId || workspaceId !== authUser.id) {
      hasLoadedRef.current = false;
      setIsLoading(false);
      return;
    }
    let cancelled = false;
    setIsLoading(true);
    setLoadError('');
    hasLoadedRef.current = false;
    skipNextSaveRef.current = true;
    hasQueuedSaveRef.current = false;
    loadLedgerOnline(workspaceId).then((data) => {
      if (cancelled) return;
      lastSyncedUpdatedAtRef.current = data.updatedAt || '';
      skipNextSaveRef.current = true;
      setLedger(data);
      setIsLoading(false);
      hasLoadedRef.current = true;
    }).catch(() => {
      if (cancelled) return;
      setLoadError('MongoDB থেকে হিসাব লোড করা যায়নি। সংযোগ পরীক্ষা করে আবার চেষ্টা করুন।');
      setIsLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, [authUser, isDemoMode, loadAttempt, workspaceId]);

  // Persist changes online whenever ledger changes after initial load
  useEffect(() => {
    if (isDemoMode || !authUser || !hasLoadedRef.current) return;
    if (skipNextSaveRef.current) {
      skipNextSaveRef.current = false;
      return;
    }

    hasQueuedSaveRef.current = true;
    setIsSaving(true);
    const timer = setTimeout(() => {
      hasQueuedSaveRef.current = false;
      isRequestInFlightRef.current = true;
      saveLedgerOnline(ledger)
        .then((res) => {
          if (res.ok && res.updatedAt) {
            lastSyncedUpdatedAtRef.current = res.updatedAt;
            setSyncError('');
          } else {
            setSyncError('ডেটাবেসে পরিবর্তন সংরক্ষণ হয়নি। সংযোগ পরীক্ষা করুন।');
          }
        })
        .catch(() => setSyncError('ডেটাবেসে পরিবর্তন সংরক্ষণ হয়নি। সংযোগ পরীক্ষা করুন।'))
        .finally(() => {
          isRequestInFlightRef.current = false;
          setIsSaving(false);
        });
    }, 350);
    return () => {
      clearTimeout(timer);
      hasQueuedSaveRef.current = false;
    };
  }, [authUser, ledger]);

  const ledgerRef = useRef(ledger);
  ledgerRef.current = ledger;

  // Live pull from DB so entries from mobile PWA or another browser reflect with accurate calculations
  const syncLatestFromDb = useCallback(async () => {
    if (isDemoMode || !authUser || !hasLoadedRef.current || hasQueuedSaveRef.current || isRequestInFlightRef.current) {
      return;
    }
    const remote = await fetchLatestLedgerFromServer(workspaceId);
    if (!hasLoadedRef.current || hasQueuedSaveRef.current || isRequestInFlightRef.current) {
      return;
    }
    if (remote.ok && remote.exists && remote.data) {
      const serverUpdatedAt = remote.data.updatedAt || '';
      if (serverUpdatedAt && serverUpdatedAt !== lastSyncedUpdatedAtRef.current) {
        lastSyncedUpdatedAtRef.current = serverUpdatedAt;
        skipNextSaveRef.current = true;
        setLedger(remote.data);
      }
    } else if (remote.ok && !remote.exists) {
      const saved = await saveLedgerOnline(ledgerRef.current);
      if (saved.ok && saved.updatedAt) {
        lastSyncedUpdatedAtRef.current = saved.updatedAt;
      }
    }
  }, [authUser, isDemoMode, workspaceId]);

  const handleAuthenticated = (user: AuthUser) => {
    setLogoutError('');
    setIsDemoMode(false);
    setWorkspaceId(user.id);
    setAuthUser(user);
  };

  const handleEnterDemoPreview = () => {
    setLogoutError('');
    setSyncError('');
    setLoadError('');
    setIsDemoMode(true);
    setWorkspaceId('demo-preview');
    setAuthUser({
      id: 'demo-preview',
      email: 'sabbir.altersense@gmail.com',
      name: 'ডেমো প্রিভিউ',
      username: 'sabbir72',
    });
    setLedger(createDemoPreviewLedger('demo-preview'));
    hasLoadedRef.current = true;
    setIsLoading(false);
  };

  const handleManualSync = async () => {
    if (isDemoMode) return;
    setIsManualSyncing(true);
    try {
      await syncLatestFromDb();
    } finally {
      setIsManualSyncing(false);
    }
  };

  const handleLogout = async () => {
    if (!authUser) return;
    if (isDemoMode) {
      hasLoadedRef.current = false;
      setIsDemoMode(false);
      setAuthUser(null);
      setWorkspaceId('');
      setLedger(createEmptyLedger(''));
      return;
    }
    setIsLoggingOut(true);
    setLogoutError('');
    try {
      const response = await fetch('/api/auth/logout', {
        method: 'POST',
        credentials: 'same-origin',
      });
      if (!response.ok) {
        setLogoutError('লগআউট করা যায়নি। আবার চেষ্টা করুন।');
        return;
      }
      hasLoadedRef.current = false;
      setAuthUser(null);
      setWorkspaceId('');
      setLedger(createEmptyLedger(''));
    } catch {
      setLogoutError('সার্ভারের সাথে সংযোগ হচ্ছে না। আবার চেষ্টা করুন।');
    } finally {
      setIsLoggingOut(false);
    }
  };

  useEffect(() => {
    const handleVisibilityOrFocus = () => {
      if (document.visibilityState === 'visible') {
        void syncLatestFromDb();
      }
    };
    const handleOnline = () => {
      void syncLatestFromDb();
    };

    window.addEventListener('focus', handleVisibilityOrFocus);
    window.addEventListener('online', handleOnline);
    document.addEventListener('visibilitychange', handleVisibilityOrFocus);

    const interval = setInterval(() => {
      if (document.visibilityState === 'visible') {
        void syncLatestFromDb();
      }
    }, 8000);

    return () => {
      window.removeEventListener('focus', handleVisibilityOrFocus);
      window.removeEventListener('online', handleOnline);
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
      clearInterval(interval);
    };
  }, [syncLatestFromDb]);

  // Core live calculations
  const totalIncome = useMemo(
    () =>
      ledger.transactions
        .filter((t) => t.type === 'income')
        .reduce((sum, t) => sum + t.amount, 0),
    [ledger.transactions]
  );

  const cashExpense = useMemo(
    () =>
      ledger.transactions
        .filter((t) => t.type === 'expense')
        .reduce((sum, t) => sum + t.amount, 0),
    [ledger.transactions]
  );

  const totalPayable = useMemo(
    () =>
      ledger.parties
        .filter((p) => p.partyType === 'creditor' && !p.isSettled)
        .reduce((sum, p) => sum + Math.max(0, p.totalAmount - p.paidAmount), 0),
    [ledger.parties]
  );

  // পাওনাদার ব্যয়ের সেকশনে অন্তর্ভুক্ত: নগদ ব্যয় + বকেয়া পাওনাদার
  const totalExpense = cashExpense + totalPayable;

  const totalReceivable = useMemo(
    () =>
      ledger.parties
        .filter((p) => p.partyType === 'debtor' && !p.isSettled)
        .reduce((sum, p) => sum + Math.max(0, p.totalAmount - p.paidAmount), 0),
    [ledger.parties]
  );

  const remainingBalance = totalIncome - totalExpense;

  const activePersonParty = useMemo(
    () => (activePersonId ? ledger.parties.find((p) => p.id === activePersonId) || null : null),
    [ledger.parties, activePersonId]
  );

  // Compute clear live notifications list
  const notifications = useMemo<AppNotificationItem[]>(() => {
    const items: AppNotificationItem[] = [];

    if (totalExpense > totalIncome && (totalIncome > 0 || totalExpense > 0)) {
      items.push({
        id: 'notif-over-budget',
        title: 'আয়ের চেয়ে ব্যয় বেশি হয়েছে',
        message: `আপনার মোট আয় ${formatCurrency(totalIncome)} কিন্তু ব্যয় হয়েছে ${formatCurrency(totalExpense)}। অতিরিক্ত ${formatCurrency(totalExpense - totalIncome)} ব্যয় হয়েছে।`,
        level: 'danger',
        category: 'blocker',
        dateLabel: 'বাজেট ব্লকার সতর্কতা',
        actionTab: 'transactions',
      });
    } else if (totalIncome > 0 && totalExpense / totalIncome >= 0.85) {
      const pct = Math.round((totalExpense / totalIncome) * 100);
      items.push({
        id: 'notif-near-budget',
        title: `আয়ের ${pct}% ব্যয় হয়ে গেছে`,
        message: `বাজেট সীমার কাছাকাছি পৌঁছেছেন। বাকি আছে ${formatCurrency(remainingBalance)}।`,
        level: 'warning',
        category: 'blocker',
        dateLabel: 'ব্যয় সতর্কতা',
        actionTab: 'overview',
      });
    }

    const periodStatus = getDeadlineStatus(ledger.settings.periodEndDate);
    if (periodStatus.urgency === 'overdue' || periodStatus.urgency === 'today' || periodStatus.urgency === 'soon') {
      items.push({
        id: 'notif-period-end',
        title: 'বাজেট মেয়াদের শেষ তারিখ কাছাকাছি',
        message: `${formatDateBn(ledger.settings.periodEndDate)} পর্যন্ত বাজেট লিমিটেশন (${periodStatus.label})।`,
        level: periodStatus.urgency === 'overdue' ? 'danger' : 'warning',
        category: 'deadline',
        dateLabel: formatDateBn(ledger.settings.periodEndDate),
        actionTab: 'alarms',
      });
    }

    ledger.parties
      .filter((p) => !p.isSettled && p.totalAmount > p.paidAmount)
      .forEach((p) => {
        const status = getDeadlineStatus(p.dueDate);
        if (status.urgency === 'overdue' || status.urgency === 'today' || status.urgency === 'soon') {
          const rem = p.totalAmount - p.paidAmount;
          items.push({
            id: `notif-party-${p.id}`,
            title:
              p.partyType === 'creditor'
                ? `${p.name}-কে পরিশোধের তারিখ`
                : `${p.name}-এর কাছ থেকে আদায়ের তারিখ`,
            message: `বাকি ${formatCurrency(rem)} · ${status.label}`,
            level: status.urgency === 'overdue' ? 'danger' : 'warning',
            category: p.partyType,
            dateLabel: formatDateBn(p.dueDate),
            actionTab: 'parties',
          });
        }
      });

    ledger.alarms
      .filter((a) => !a.isCompleted)
      .forEach((a) => {
        const hasFutureSnooze =
          a.snoozedUntil && new Date(a.snoozedUntil).getTime() > Date.now();
        const displayDateTime =
          hasFutureSnooze && a.snoozedUntil
            ? toLocalDateTimeInput(new Date(a.snoozedUntil))
            : a.datetime;
        items.push({
          id: `notif-alarm-${a.id}`,
          title: hasFutureSnooze ? `রি-অ্যালার্ম: ${a.title}` : `অ্যালার্ম: ${a.title}`,
          message: a.description,
          level: 'info',
          category: 'alarm',
          dateLabel: displayDateTime.replace('T', ' '),
          actionTab: 'alarms',
        });
      });

    return items;
  }, [ledger, totalIncome, totalExpense, remainingBalance]);

  // Unlock Web Audio on first user interaction so fired alarm sounds play immediately
  useEffect(() => {
    const unlock = () => unlockAlarmAudio();
    window.addEventListener('pointerdown', unlock, { once: true });
    window.addEventListener('keydown', unlock, { once: true });
    return () => {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
      stopFiredAlarmLoop();
    };
  }, []);

  // Scheduled alarm polling (checks every 3s for due or snoozed/re-alarmed reminders)
  useEffect(() => {
    const checkAlarms = () => {
      if (activeAlarmPopup) return;
      const now = Date.now();
      const dueAlarm = ledger.alarms.find((alarm) => {
        if (alarm.isCompleted) return false;
        const effectiveTargetStr = alarm.snoozedUntil || alarm.datetime;
        const targetTime = new Date(effectiveTargetStr).getTime();
        if (Number.isNaN(targetTime)) return false;

        const alreadyTriggeredForThisTarget =
          alarm.lastTriggeredAt && new Date(alarm.lastTriggeredAt).getTime() >= targetTime;

        return (
          targetTime <= now &&
          now - targetTime < 15 * 60 * 1000 &&
          !alreadyTriggeredForThisTarget
        );
      });

      if (dueAlarm) {
        setLedger((prev) => ({
          ...prev,
          alarms: prev.alarms.map((a) =>
            a.id === dueAlarm.id ? { ...a, lastTriggeredAt: new Date().toISOString() } : a
          ),
        }));
        setActiveAlarmPopup(dueAlarm);
        sendBrowserNotification(`TakaLog অ্যালার্ম: ${dueAlarm.title}`, dueAlarm.description);
      }
    };

    const interval = setInterval(checkAlarms, 3000);
    return () => clearInterval(interval);
  }, [ledger.alarms, activeAlarmPopup]);

  // Commit pending expense action (used directly or after Blocker Permission)
  const commitExpenseAction = useCallback(
    (action: PendingExpenseAction, isOverride: boolean) => {
      if (action.kind === 'transaction') {
        const newTx: Transaction = {
          ...action.payload,
          id: `tx-${Date.now()}`,
          isOverBudgetOverride: isOverride || undefined,
          createdAt: new Date().toISOString(),
        };
        setLedger((prev) => ({
          ...prev,
          transactions: [newTx, ...prev.transactions],
        }));
      } else if (action.kind === 'pay_creditor') {
        const newTx: Transaction = {
          id: `tx-${Date.now()}`,
          type: 'expense',
          title: `${action.partyName} (পাওনাদার পরিশোধ)`,
          category: 'দেনা পরিশোধ',
          amount: action.payAmount,
          date: getTodayISO(),
          isOverBudgetOverride: isOverride || undefined,
          createdAt: new Date().toISOString(),
        };
        setLedger((prev) => ({
          ...prev,
          transactions: [newTx, ...prev.transactions],
          parties: prev.parties.map((p) => {
            if (p.id !== action.partyId) return p;
            const prevHistory = ensurePartyHistory(p);
            const newEntry: PartyTransaction = {
              id: `pt-${Date.now()}`,
              direction: 'gave',
              amount: action.payAmount,
              date: getTodayISO(),
              note: 'পাওনাদার পরিশোধ',
              isOverBudgetOverride: isOverride || undefined,
              createdAt: new Date().toISOString(),
            };
            return recalculatePartyFromHistory(p, [...prevHistory, newEntry]);
          }),
        }));
      } else if (action.kind === 'person_gave') {
        const newTx: Transaction = {
          id: `tx-${Date.now()}`,
          type: 'expense',
          title: `${action.partyName} (ব্যক্তিগত প্রদান)`,
          category: 'দেনা-পাওনা',
          amount: action.amount,
          date: action.date,
          note: action.note || undefined,
          isOverBudgetOverride: isOverride || undefined,
          createdAt: new Date().toISOString(),
        };
        setLedger((prev) => ({
          ...prev,
          transactions: [newTx, ...prev.transactions],
          parties: prev.parties.map((p) => {
            if (p.id !== action.partyId) return p;
            const prevHistory = ensurePartyHistory(p);
            const newEntry: PartyTransaction = {
              id: `pt-${Date.now()}`,
              direction: 'gave',
              amount: action.amount,
              date: action.date,
              note: action.note || undefined,
              isOverBudgetOverride: isOverride || undefined,
              createdAt: new Date().toISOString(),
            };
            return recalculatePartyFromHistory(p, [...prevHistory, newEntry]);
          }),
        }));
      } else if (action.kind === 'add_creditor') {
        const partyInput = action.partyInput;
        const baseParty: PartyRecord = {
          ...partyInput,
          id: `party-${Date.now()}`,
          isSettled: partyInput.paidAmount >= partyInput.totalAmount,
          createdAt: new Date().toISOString(),
        };
        const initialHistory = ensurePartyHistory(baseParty).map((item) =>
          item.direction === 'took' && isOverride ? { ...item, isOverBudgetOverride: true } : item
        );
        const newParty: PartyRecord = {
          ...baseParty,
          history: initialHistory,
        };
        const autoAlarm: AlarmReminder | null = partyInput.alarmEnabled
          ? {
              id: `alarm-${Date.now()}`,
              title: `${partyInput.name}-কে টাকা পরিশোধ`,
              description: `শেষ তারিখ ${formatDateBn(partyInput.dueDate)} · বাকি ${formatCurrency(
                partyInput.totalAmount - partyInput.paidAmount
              )}`,
              datetime: `${partyInput.dueDate}T${partyInput.alarmTime || '10:00'}`,
              category: 'creditor',
              linkedPartyId: newParty.id,
              soundEnabled: true,
              isCompleted: false,
            }
          : null;

        setLedger((prev) => ({
          ...prev,
          parties: [newParty, ...prev.parties],
          alarms: autoAlarm ? [autoAlarm, ...prev.alarms] : prev.alarms,
        }));
      } else if (action.kind === 'person_took') {
        setLedger((prev) => ({
          ...prev,
          parties: prev.parties.map((p) => {
            if (p.id !== action.partyId) return p;
            const prevHistory = ensurePartyHistory(p);
            const newEntry: PartyTransaction = {
              id: `pt-${Date.now()}`,
              direction: 'took',
              amount: action.amount,
              date: action.date,
              note: action.note || undefined,
              isOverBudgetOverride: isOverride || undefined,
              createdAt: new Date().toISOString(),
            };
            return recalculatePartyFromHistory(p, [...prevHistory, newEntry]);
          }),
        }));
      }
      if (ledger.settings.soundEnabled) {
        playSuccessSound();
      }
    },
    [ledger.settings.soundEnabled]
  );

  // Guarded expense submission with Blocker check (includes creditors under Expense)
  const attemptExpenseAction = useCallback(
    (action: PendingExpenseAction) => {
      let netExpenseIncrease = 0;

      if (action.kind === 'transaction') {
        netExpenseIncrease = action.payload.amount;
      } else if (action.kind === 'pay_creditor') {
        const target = ledger.parties.find((p) => p.id === action.partyId);
        const existingOwed =
          target && target.partyType === 'creditor' && !target.isSettled
            ? Math.max(0, target.totalAmount - target.paidAmount)
            : 0;
        netExpenseIncrease = Math.max(0, action.payAmount - existingOwed);
      } else if (action.kind === 'person_gave') {
        const target = ledger.parties.find((p) => p.id === action.partyId);
        const existingOwed =
          target && target.partyType === 'creditor' && !target.isSettled
            ? Math.max(0, target.totalAmount - target.paidAmount)
            : 0;
        netExpenseIncrease = Math.max(0, action.amount - existingOwed);
      } else if (action.kind === 'add_creditor') {
        netExpenseIncrease = Math.max(
          0,
          action.partyInput.totalAmount - action.partyInput.paidAmount
        );
      } else if (action.kind === 'person_took') {
        if (!action.syncToMainLedger) {
          const target = ledger.parties.find((p) => p.id === action.partyId);
          const existingReceivable =
            target && target.partyType === 'debtor' && !target.isSettled
              ? Math.max(0, target.totalAmount - target.paidAmount)
              : 0;
          netExpenseIncrease = Math.max(0, action.amount - existingReceivable);
        }
      }

      if (ledger.settings.blockerEnabled && netExpenseIncrease > 0) {
        const maxAllowed = (totalIncome * ledger.settings.blockerThresholdPercent) / 100;
        const projectedTotal = totalExpense + netExpenseIncrease;

        if (projectedTotal > maxAllowed) {
          const excessAmount = projectedTotal - maxAllowed;
          const projectedPercent =
            totalIncome > 0 ? Math.round((projectedTotal / totalIncome) * 100) : 100;

          if (ledger.settings.soundEnabled) {
            playBlockerWarningSound();
          }

          setBlockerPrompt({
            pendingAction: action,
            totalIncome,
            totalExpense,
            attemptedAmount: netExpenseIncrease,
            maxAllowedTotal: maxAllowed,
            excessAmount,
            projectedPercent,
          });
          return;
        }
      }

      commitExpenseAction(action, false);
    },
    [
      ledger.parties,
      ledger.settings.blockerEnabled,
      ledger.settings.blockerThresholdPercent,
      ledger.settings.soundEnabled,
      totalIncome,
      totalExpense,
      commitExpenseAction,
    ]
  );

  const handleTransactionSubmit = (payload: Omit<Transaction, 'id' | 'createdAt'>) => {
    setTxModalState({ isOpen: false, type: 'income' });
    if (payload.type === 'income') {
      const newTx: Transaction = {
        ...payload,
        id: `tx-${Date.now()}`,
        createdAt: new Date().toISOString(),
      };
      setLedger((prev) => ({
        ...prev,
        transactions: [newTx, ...prev.transactions],
      }));
      if (ledger.settings.soundEnabled) playSuccessSound();
      return;
    }

    attemptExpenseAction({ kind: 'transaction', payload });
  };

  const handleDeleteTransaction = (id: string) => {
    setDeleteConfirmation({
      title: 'এই হিসাবটি মুছবেন?',
      description: 'নির্বাচিত আয় বা ব্যয়ের তথ্য স্থায়ীভাবে মুছে যাবে।',
      onConfirm: () => {
        setLedger((prev) => ({
          ...prev,
          transactions: prev.transactions.filter((t) => t.id !== id),
        }));
      },
    });
  };

  const handleAddParty = (partyInput: Omit<PartyRecord, 'id' | 'isSettled' | 'createdAt'>) => {
    setPartyModalState({ isOpen: false, partyType: 'creditor' });

    if (partyInput.partyType === 'creditor') {
      attemptExpenseAction({ kind: 'add_creditor', partyInput });
      return;
    }

    const baseParty: PartyRecord = {
      ...partyInput,
      id: `party-${Date.now()}`,
      isSettled: partyInput.paidAmount >= partyInput.totalAmount,
      createdAt: new Date().toISOString(),
    };
    const newParty: PartyRecord = {
      ...baseParty,
      history: ensurePartyHistory(baseParty),
    };

    const autoAlarm: AlarmReminder | null = partyInput.alarmEnabled
      ? {
          id: `alarm-${Date.now()}`,
          title: `${partyInput.name}-এর কাছ থেকে টাকা আদায়`,
          description: `শেষ তারিখ ${formatDateBn(partyInput.dueDate)} · বাকি ${formatCurrency(
            partyInput.totalAmount - partyInput.paidAmount
          )}`,
          datetime: `${partyInput.dueDate}T${partyInput.alarmTime || '10:00'}`,
          category: 'debtor',
          linkedPartyId: newParty.id,
          soundEnabled: true,
          isCompleted: false,
        }
      : null;

    setLedger((prev) => ({
      ...prev,
      parties: [newParty, ...prev.parties],
      alarms: autoAlarm ? [autoAlarm, ...prev.alarms] : prev.alarms,
    }));
    if (ledger.settings.soundEnabled) playSuccessSound();
  };

  const handleSettlePartyConfirm = (
    partyId: string,
    amount: number,
    recordInLedger: boolean
  ) => {
    const target = ledger.parties.find((p) => p.id === partyId);
    setSettlingParty(null);
    if (!target) return;

    if (target.partyType === 'creditor' && recordInLedger) {
      attemptExpenseAction({
        kind: 'pay_creditor',
        partyId: target.id,
        partyName: target.name,
        payAmount: amount,
      });
      return;
    }

    setLedger((prev) => {
      const nextParties = prev.parties.map((p) => {
        if (p.id !== partyId) return p;
        const prevHistory = ensurePartyHistory(p);
        const newEntry: PartyTransaction = {
          id: `pt-${Date.now()}`,
          direction: p.partyType === 'creditor' ? 'gave' : 'took',
          amount,
          date: getTodayISO(),
          note: p.partyType === 'creditor' ? 'পরিশোধ' : 'আদায়',
          createdAt: new Date().toISOString(),
        };
        return recalculatePartyFromHistory(p, [...prevHistory, newEntry]);
      });

      const nextTx =
        target.partyType === 'debtor' && recordInLedger
          ? [
              {
                id: `tx-${Date.now()}`,
                type: 'income' as const,
                title: `${target.name} (দেনাদার আদায়)`,
                category: 'পাওনা আদায়',
                amount,
                date: getTodayISO(),
                createdAt: new Date().toISOString(),
              },
              ...prev.transactions,
            ]
          : prev.transactions;

      return {
        ...prev,
        parties: nextParties,
        transactions: nextTx,
      };
    });

    if (ledger.settings.soundEnabled) playSuccessSound();
  };

  const handleAddPersonTransaction = (
    partyId: string,
    direction: PersonTxDirection,
    amount: number,
    date: string,
    note: string,
    syncToMainLedger: boolean
  ) => {
    const target = ledger.parties.find((p) => p.id === partyId);
    if (!target) return;

    if (direction === 'gave' && syncToMainLedger) {
      attemptExpenseAction({
        kind: 'person_gave',
        partyId: target.id,
        partyName: target.name,
        amount,
        date,
        note: note || undefined,
      });
      return;
    }

    if (direction === 'took' && !syncToMainLedger) {
      attemptExpenseAction({
        kind: 'person_took',
        partyId: target.id,
        partyName: target.name,
        amount,
        date,
        note: note || undefined,
        syncToMainLedger: false,
      });
      return;
    }

    setLedger((prev) => {
      const nextParties = prev.parties.map((p) => {
        if (p.id !== partyId) return p;
        const prevHistory = ensurePartyHistory(p);
        const newEntry: PartyTransaction = {
          id: `pt-${Date.now()}`,
          direction,
          amount,
          date,
          note: note || undefined,
          createdAt: new Date().toISOString(),
        };
        return recalculatePartyFromHistory(p, [...prevHistory, newEntry]);
      });

      const nextTx =
        direction === 'took' && syncToMainLedger
          ? [
              {
                id: `tx-${Date.now()}`,
                type: 'income' as const,
                title: `${target.name} (ব্যক্তিগত গ্রহণ)`,
                category: 'দেনা-পাওনা',
                amount,
                date,
                note: note || undefined,
                createdAt: new Date().toISOString(),
              },
              ...prev.transactions,
            ]
          : prev.transactions;

      return {
        ...prev,
        parties: nextParties,
        transactions: nextTx,
      };
    });

    if (ledger.settings.soundEnabled) playSuccessSound();
  };

  const handleDeletePersonTransaction = (partyId: string, entryId: string) => {
    setDeleteConfirmation({
      title: 'এই লেনদেনটি মুছবেন?',
      description: 'লেনদেনটি মুছে যাবে এবং ব্যক্তির বাকি হিসাব নতুন করে গণনা হবে।',
      onConfirm: () => {
        setLedger((prev) => ({
          ...prev,
          parties: prev.parties.map((p) => {
            if (p.id !== partyId) return p;
            const prevHistory = ensurePartyHistory(p);
            const nextHistory = prevHistory.filter((item) => item.id !== entryId);
            return recalculatePartyFromHistory(p, nextHistory);
          }),
        }));
      },
    });
  };

  const handleUpdatePartyDueDate = (partyId: string, newDueDate: string) => {
    setLedger((prev) => ({
      ...prev,
      parties: prev.parties.map((p) =>
        p.id === partyId ? { ...p, dueDate: newDueDate } : p
      ),
    }));
  };

  const handleTogglePartyAlarm = (partyId: string) => {
    setLedger((prev) => ({
      ...prev,
      parties: prev.parties.map((p) =>
        p.id === partyId ? { ...p, alarmEnabled: !p.alarmEnabled } : p
      ),
    }));
  };

  const handleDeleteParty = (partyId: string) => {
    setDeleteConfirmation({
      title: 'ব্যক্তির হিসাব মুছবেন?',
      description: 'এই ব্যক্তির হিসাবের সঙ্গে যুক্ত অ্যালার্মও মুছে যাবে।',
      onConfirm: () => {
        setLedger((prev) => ({
          ...prev,
          parties: prev.parties.filter((p) => p.id !== partyId),
          alarms: prev.alarms.filter((a) => a.linkedPartyId !== partyId),
        }));
      },
    });
  };

  const handleUpdateSettings = (partial: Partial<BudgetSettings>) => {
    setLedger((prev) => ({
      ...prev,
      settings: { ...prev.settings, ...partial },
    }));
  };

  const handleAddAlarm = (alarm: Omit<AlarmReminder, 'id' | 'isCompleted'>) => {
    const newAlarm: AlarmReminder = {
      ...alarm,
      id: `alarm-${Date.now()}`,
      isCompleted: false,
    };
    setLedger((prev) => ({
      ...prev,
      alarms: [newAlarm, ...prev.alarms],
    }));
    if (ledger.settings.soundEnabled) playSuccessSound();
  };

  const handleUpdateAlarm = (
    id: string,
    updates: Partial<Omit<AlarmReminder, 'id'>> & { resetSchedule?: boolean }
  ) => {
    const { resetSchedule, ...rest } = updates;
    setLedger((prev) => ({
      ...prev,
      alarms: prev.alarms.map((a) => {
        if (a.id !== id) return a;
        return {
          ...a,
          ...rest,
          ...(resetSchedule
            ? {
                snoozedUntil: undefined,
                lastTriggeredAt: undefined,
              }
            : {}),
        };
      }),
    }));
    if (ledger.settings.soundEnabled) playSuccessSound();
  };

  const handleToggleAlarmComplete = (id: string) => {
    setLedger((prev) => ({
      ...prev,
      alarms: prev.alarms.map((a) =>
        a.id === id ? { ...a, isCompleted: !a.isCompleted } : a
      ),
    }));
  };

  const handleDeleteAlarm = (id: string) => {
    setDeleteConfirmation({
      title: 'এই অ্যালার্মটি মুছবেন?',
      description: 'অ্যালার্মটি স্থায়ীভাবে মুছে যাবে।',
      onConfirm: () => {
        setLedger((prev) => ({
          ...prev,
          alarms: prev.alarms.filter((a) => a.id !== id),
        }));
      },
    });
  };

  const handleTriggerTestAlarm = (specificAlarm?: AlarmReminder) => {
    unlockAlarmAudio();
    const validAlarm =
      specificAlarm && typeof specificAlarm === 'object' && 'title' in specificAlarm
        ? specificAlarm
        : undefined;
    const sampleAlarm: AlarmReminder =
      validAlarm ||
      ledger.alarms.find((a) => !a.isCompleted) || {
        id: 'test-alarm',
        title: 'বাজেট ও লেনদেন রিমাইন্ডার অ্যালার্ম',
        description: `আপনার বর্তমান ব্যালেন্স ${formatCurrency(remainingBalance)} এবং মেয়াদ ${formatDateBn(
          ledger.settings.periodEndDate
        )} পর্যন্ত।`,
        datetime: toLocalDateTimeInput(),
        category: 'budget',
        soundEnabled: true,
        isCompleted: false,
      };

    setActiveAlarmPopup(sampleAlarm);
  };

  const handleSnoozeAlarm = (alarmId: string, minutes: number) => {
    stopFiredAlarmLoop();
    const snoozeUntil = new Date(Date.now() + minutes * 60 * 1000).toISOString();
    const nextLocalDatetime = addMinutesToLocalDateTime(minutes);

    setLedger((prev) => {
      const exists = prev.alarms.some((a) => a.id === alarmId);
      if (exists) {
        return {
          ...prev,
          alarms: prev.alarms.map((a) =>
            a.id === alarmId
              ? {
                  ...a,
                  isCompleted: false,
                  snoozedUntil: snoozeUntil,
                  lastTriggeredAt: undefined,
                }
              : a
          ),
        };
      }
      if (activeAlarmPopup) {
        const savedAlarm: AlarmReminder = {
          ...activeAlarmPopup,
          id: `alarm-${Date.now()}`,
          datetime: nextLocalDatetime,
          isCompleted: false,
          snoozedUntil: undefined,
          lastTriggeredAt: undefined,
        };
        return {
          ...prev,
          alarms: [savedAlarm, ...prev.alarms],
        };
      }
      return prev;
    });
    setActiveAlarmPopup(null);
    if (ledger.settings.soundEnabled) playSuccessSound();
  };

  const handleReAlarmUpdateFromPopup = (
    alarmId: string,
    updates: {
      title: string;
      description: string;
      datetime: string;
      soundEnabled: boolean;
    }
  ) => {
    stopFiredAlarmLoop();
    setLedger((prev) => {
      const exists = prev.alarms.some((a) => a.id === alarmId);
      if (exists) {
        return {
          ...prev,
          alarms: prev.alarms.map((a) =>
            a.id === alarmId
              ? {
                  ...a,
                  title: updates.title,
                  description: updates.description,
                  datetime: updates.datetime,
                  soundEnabled: updates.soundEnabled,
                  isCompleted: false,
                  snoozedUntil: undefined,
                  lastTriggeredAt: undefined,
                }
              : a
          ),
        };
      }
      const newAlarm: AlarmReminder = {
        id: `alarm-${Date.now()}`,
        title: updates.title,
        description: updates.description,
        datetime: updates.datetime,
        category: activeAlarmPopup?.category || 'custom',
        linkedPartyId: activeAlarmPopup?.linkedPartyId,
        soundEnabled: updates.soundEnabled,
        isCompleted: false,
      };
      return {
        ...prev,
        alarms: [newAlarm, ...prev.alarms],
      };
    });
    setActiveAlarmPopup(null);
    if (ledger.settings.soundEnabled) playSuccessSound();
  };

  const handleCompleteAlarmFromPopup = (alarmId: string) => {
    stopFiredAlarmLoop();
    setLedger((prev) => ({
      ...prev,
      alarms: prev.alarms.map((a) =>
        a.id === alarmId ? { ...a, isCompleted: true } : a
      ),
    }));
    setActiveAlarmPopup(null);
  };

  const navItems: {
    id: ActiveTab;
    label: string;
    mobileLabel: string;
    icon: React.ComponentType<{ className?: string }>;
  }[] = [
    { id: 'overview', label: 'মূল পাতা', mobileLabel: 'মূল পাতা', icon: LayoutDashboard },
    { id: 'budget', label: 'খরচের বিবরণ', mobileLabel: 'খরচের বিবরণ', icon: ListChecks },
    { id: 'transactions', label: 'আয়-ব্যয়', mobileLabel: 'আয়-ব্যয়', icon: ReceiptText },
    { id: 'parties', label: 'দেনা-পাওনা', mobileLabel: 'দেনা-পাওনা', icon: Users },
    { id: 'alarms', label: 'অ্যালার্ম ও সীমা', mobileLabel: 'অ্যালার্ম', icon: AlarmClock },
  ];

  const mobileBottomNavItems = navItems.filter((item) => item.id !== 'budget');

  const urgentCount = notifications.filter((n) => n.level === 'danger' || n.level === 'warning').length;

  if (isAuthLoading) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-slate-50 text-sm font-semibold text-slate-600">
        নিরাপদ account session যাচাই হচ্ছে...
      </main>
    );
  }

  if (!authUser || resetToken) {
    return (
      <>
        <AuthScreen
          onAuthenticated={handleAuthenticated}
          googleLoginEnabled={googleLoginEnabled}
          emailRecoveryEnabled={emailRecoveryEnabled}
          needsFirstRunSetup={needsFirstRunSetup}
          dbConfigured={dbConfigured}
          onEnterDemoPreview={handleEnterDemoPreview}
          onGoogleSignIn={() => window.location.assign('/api/auth/google-start')}
          googleError={googleAuthError}
          resetToken={resetToken}
          onResetComplete={() => {
            setResetToken(null);
            const url = new URL(window.location.href);
            url.hash = '';
            window.history.replaceState({}, '', url);
          }}
        />
        <OfflineIndicator />
      </>
    );
  }

  const activeNavMeta = navItems.find((item) => item.id === activeTab) || navItems[0];

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 pb-28 md:pb-10 overflow-x-clip">
      {/* Desktop Top Bar (3-zone contract) + App-Style Mobile Header (56px) */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-slate-200 pt-safe">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-14 md:h-16 flex items-center justify-between gap-2 md:gap-8">
          {/* Zone 1: Brand Wordmark + Active Mobile Screen Title */}
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={() => setActiveTab('overview')}
              className="min-h-[44px] inline-flex items-center text-lg md:text-xl font-extrabold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
            >
              TakaLog
            </button>
            <span aria-hidden="true" className="text-slate-300 md:hidden">·</span>
            <span className="md:hidden text-sm font-bold text-emerald-700 truncate">
              {activeNavMeta.mobileLabel}
            </span>
            {(isManualSyncing || isSaving) && (
              <RefreshCw
                aria-hidden="true"
                className="w-3.5 h-3.5 text-emerald-600 animate-spin md:hidden shrink-0"
              />
            )}
          </div>

          {/* Zone 2: Desktop Nav Links */}
          <nav className="hidden md:flex items-center gap-6">
            {navItems.map((item) => {
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`py-2 text-sm font-semibold whitespace-nowrap shrink-0 border-b-2 transition-colors ${
                    isActive
                      ? 'border-emerald-600 text-emerald-700'
                      : 'border-transparent text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Primary Action & Utility Triggers */}
          <div className="flex items-center gap-2 shrink-0">
            <div className="hidden md:flex items-center gap-1 rounded-xl border border-slate-200/80 bg-slate-50/80 p-1">
              <button
                type="button"
                onClick={() => void handleManualSync()}
                disabled={isManualSyncing}
                aria-label="ডেটা সিঙ্ক করুন"
                title={isManualSyncing || isSaving ? 'সিঙ্ক হচ্ছে...' : 'ডেটা সিঙ্ক করুন'}
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-slate-600 hover:bg-white hover:text-emerald-700 hover:shadow-xs transition-all"
              >
                <Cloud className={`w-4.5 h-4.5 ${isManualSyncing || isSaving ? 'text-emerald-600 animate-pulse' : ''}`} />
              </button>

              <button
                type="button"
                onClick={() => setIsCalculatorOpen(true)}
                aria-label="ক্যালকুলেটর"
                title="ক্যালকুলেটর"
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-indigo-600 hover:bg-white hover:shadow-xs transition-all"
              >
                <Calculator className="w-4.5 h-4.5" />
              </button>
            </div>

            <PWAInstallButton />

            <button
              type="button"
              onClick={() => setIsNotifDrawerOpen(true)}
              aria-label="নোটিফিকেশন"
              title="নোটিফিকেশন"
              className="relative min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl border border-slate-200/80 bg-white text-violet-700 hover:bg-violet-50 transition-colors"
            >
              <Bell className="w-5 h-5" />
              {urgentCount > 0 && (
                <span className="absolute top-1.5 right-1.5 min-w-[16px] h-4 px-1 rounded-full bg-rose-600 text-white text-[10px] font-bold font-mono-num flex items-center justify-center">
                  {urgentCount}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => setIsProfileModalOpen(true)}
              aria-label="ইউজার প্রোফাইল ও নিরাপত্তা"
              title="ইউজার প্রোফাইল, রিকভারি কোড ও লগআউট"
              className="hidden md:inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-emerald-50 text-emerald-900 border border-emerald-200 px-3 py-2 text-sm font-semibold hover:bg-emerald-100 transition-colors shrink-0"
            >
              <UserCircle2 className="h-5 w-5 text-emerald-700 shrink-0" />
              <span className="max-w-[140px] truncate">
                {authUser.name || (authUser.username ? `@${authUser.username}` : 'নাম যোগ করুন')}
              </span>
              {!authUser.name && (
                <span
                  aria-hidden="true"
                  className="w-2 h-2 rounded-full bg-amber-500 shrink-0"
                />
              )}
            </button>

            <button
              type="button"
              onClick={() => setIsMobileMenuOpen(true)}
              aria-label="মেনু ও অ্যাকাউন্ট"
              className="md:hidden min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl bg-slate-100 text-slate-700 hover:bg-slate-200 transition-colors"
            >
              <Menu className="w-5 h-5" />
            </button>

            <button
              type="button"
              onClick={() => setTxModalState({ isOpen: true, type: 'expense' })}
              className="hidden md:inline-flex min-h-[44px] items-center gap-1.5 rounded-2xl bg-slate-900 text-white text-xs font-semibold px-4 py-2 hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 shadow-xs"
            >
              <Plus className="w-4 h-4" />
              নতুন হিসাব
            </button>
          </div>
        </div>
      </header>

      {/* Main Content Container */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-4 sm:py-7 min-w-0">
        {isDemoMode && (
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs sm:text-sm text-amber-950">
            <span>
              <strong>ডেমো প্রিভিউ মোড</strong> — সব ফিচার ঘুরে দেখুন (MongoDB যুক্ত নেই, পরিবর্তন স্থায়ীভাবে সেভ হবে না)।
            </span>
            <button
              type="button"
              onClick={() => void handleLogout()}
              className="min-h-[36px] rounded-xl bg-amber-900 px-3 text-xs font-bold text-white hover:bg-amber-800 whitespace-nowrap"
            >
              লগইনে ফিরুন
            </button>
          </div>
        )}
        {syncError && (
          <div role="alert" className="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
            {syncError}
          </div>
        )}
        {isLoading ? (
          <div className="rounded-3xl bg-white border border-slate-200 p-10 text-center">
            <p className="text-sm font-semibold text-slate-600">হিসাব খাতা লোড হচ্ছে...</p>
          </div>
        ) : loadError ? (
          <section role="alert" className="rounded-3xl border border-amber-200 bg-white p-8 text-center shadow-sm sm:p-10">
            <Cloud className="mx-auto mb-3 h-9 w-9 text-amber-600" />
            <h2 className="text-lg font-bold text-slate-900">ডেটাবেসে সংযোগ হচ্ছে না</h2>
            <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-slate-600">{loadError}</p>
            <button
              type="button"
              onClick={() => setLoadAttempt((attempt) => attempt + 1)}
              className="mt-5 inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-emerald-700 px-4 py-2.5 text-sm font-bold text-white transition hover:bg-emerald-800"
            >
              <RefreshCw className="h-4 w-4" />
              আবার চেষ্টা করুন
            </button>
          </section>
        ) : (
          <>
            {activeTab === 'overview' && (
              <OverviewSection
                transactions={ledger.transactions}
                parties={ledger.parties}
                settings={ledger.settings}
                budgetPlan={ledger.budgetPlan ?? cloneDefaultBudgetPlan()}
                period={period}
                anchorDate={anchorDate}
                onChangePeriod={setPeriod}
                onChangeAnchorDate={setAnchorDate}
                onOpenAddTransaction={(type) => setTxModalState({ isOpen: true, type })}
                onOpenCalculator={() => setIsCalculatorOpen(true)}
                onNavigateTab={setActiveTab}
                onTriggerTestAlarm={() => handleTriggerTestAlarm()}
                onUpdateBudgetPlan={(nextItems: BudgetPlanItem[]) =>
                  setLedger((prev) => ({
                    ...prev,
                    budgetPlan: nextItems,
                  }))
                }
                onRecordBudgetExpense={(item: BudgetPlanItem) =>
                  setTxModalState({
                    isOpen: true,
                    type: 'expense',
                    title: item.title,
                    category: item.title,
                  })
                }
                onRequestDeleteBudgetItem={(item: BudgetPlanItem) =>
                  setDeleteConfirmation({
                    title: 'খরচের খাত মুছবেন?',
                    description: `“${item.title}” খাতটি মাসিক বাজেট তালিকা থেকে মুছে ফেলা হবে।`,
                    onConfirm: () =>
                      setLedger((prev) => ({
                        ...prev,
                        budgetPlan: (prev.budgetPlan ?? cloneDefaultBudgetPlan()).filter(
                          (entry) => entry.id !== item.id
                        ),
                      })),
                  })
                }
                onRequestResetBudgetPlan={() =>
                  setDeleteConfirmation({
                    title: 'ডিফল্ট তালিকায় ফিরবেন?',
                    description: 'বর্তমান বাজেট তালিকা বদলে মূল ১০টি খাতের (৳ 45,000) ডিফল্ট তালিকা ফিরিয়ে আনা হবে।',
                    onConfirm: () =>
                      setLedger((prev) => ({
                        ...prev,
                        budgetPlan: cloneDefaultBudgetPlan(),
                      })),
                  })
                }
              />
            )}

            {activeTab === 'budget' && (
              <div className="space-y-4">
                <div>
                  <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900">
                    খরচের বিবরণ ও মাসিক বাজেট
                  </h1>
                  <p className="text-xs sm:text-sm text-slate-600 mt-0.5">
                    মাসিক ১০টি খাতের বাজেট পরিকল্পনা, মোট হিসাব এবং খরচ ট্র্যাকিং এক জায়গায়।
                  </p>
                </div>
                <BudgetPlanSection
                  items={ledger.budgetPlan ?? cloneDefaultBudgetPlan()}
                  transactions={ledger.transactions}
                  anchorDate={anchorDate}
                  defaultViewMode="table"
                  onUpdateItems={(nextItems: BudgetPlanItem[]) =>
                    setLedger((prev) => ({
                      ...prev,
                      budgetPlan: nextItems,
                    }))
                  }
                  onRecordExpense={(item: BudgetPlanItem) =>
                    setTxModalState({
                      isOpen: true,
                      type: 'expense',
                      title: item.title,
                      category: item.title,
                    })
                  }
                  onRequestDeleteItem={(item: BudgetPlanItem) =>
                    setDeleteConfirmation({
                      title: 'খরচের খাত মুছবেন?',
                      description: `“${item.title}” খাতটি মাসিক বাজেট তালিকা থেকে মুছে ফেলা হবে।`,
                      onConfirm: () =>
                        setLedger((prev) => ({
                          ...prev,
                          budgetPlan: (prev.budgetPlan ?? cloneDefaultBudgetPlan()).filter(
                            (entry) => entry.id !== item.id
                          ),
                        })),
                    })
                  }
                  onRequestResetDefaults={() =>
                    setDeleteConfirmation({
                      title: 'ডিফল্ট তালিকায় ফিরবেন?',
                      description: 'বর্তমান বাজেট তালিকা বদলে মূল ১০টি খাতের (৳ 45,000) ডিফল্ট তালিকা ফিরিয়ে আনা হবে।',
                      onConfirm: () =>
                        setLedger((prev) => ({
                          ...prev,
                          budgetPlan: cloneDefaultBudgetPlan(),
                        })),
                    })
                  }
                />
              </div>
            )}

            {activeTab === 'transactions' && (
              <TransactionsSection
                transactions={ledger.transactions}
                parties={ledger.parties}
                period={period}
                anchorDate={anchorDate}
                onChangePeriod={setPeriod}
                onChangeAnchorDate={setAnchorDate}
                onOpenAddTransaction={(type) => setTxModalState({ isOpen: true, type })}
                onDeleteTransaction={handleDeleteTransaction}
                onOpenPersonLedger={(party) => setActivePersonId(party.id)}
                onOpenCalculator={() => setIsCalculatorOpen(true)}
              />
            )}

            {activeTab === 'parties' && (
              <PartiesSection
                parties={ledger.parties}
                totalPayable={totalPayable}
                totalReceivable={totalReceivable}
                onOpenAddParty={(partyType) => setPartyModalState({ isOpen: true, partyType })}
                onOpenSettleParty={(party) => setSettlingParty(party)}
                onOpenPersonLedger={(party) => setActivePersonId(party.id)}
                onTogglePartyAlarm={handleTogglePartyAlarm}
                onDeleteParty={handleDeleteParty}
              />
            )}

            {activeTab === 'alarms' && (
              <AlarmsAndLimitsSection
                alarms={ledger.alarms}
                settings={ledger.settings}
                totalIncome={totalIncome}
                totalExpense={totalExpense}
                onUpdateSettings={handleUpdateSettings}
                onAddAlarm={handleAddAlarm}
                onUpdateAlarm={handleUpdateAlarm}
                onToggleAlarmComplete={handleToggleAlarmComplete}
                onDeleteAlarm={handleDeleteAlarm}
                onTriggerTestAlarm={handleTriggerTestAlarm}
              />
            )}
          </>
        )}
      </main>

      {/* Mobile Bottom Navigation Bar (Thumb Zone with Center Quick-Add, 64px) */}
      <nav
        aria-label="মোবাইল নেভিগেশন"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-slate-200 pb-safe shadow-[0_-4px_20px_rgba(15,23,42,0.06)]"
      >
        <div className="grid grid-cols-5 h-16 items-center px-1">
          {mobileBottomNavItems.slice(0, 2).map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`h-full min-h-[44px] flex flex-col items-center justify-center gap-0.5 rounded-2xl transition-colors ${
                  isActive ? 'text-emerald-700 font-bold' : 'text-slate-500 hover:text-slate-900'
                }`}
              >
                <span
                  className={`px-3.5 py-1 rounded-xl transition-colors ${
                    isActive ? 'bg-emerald-50 text-emerald-700' : ''
                  }`}
                >
                  <Icon className="w-5 h-5" />
                </span>
                <span className="text-[11px] font-semibold leading-tight whitespace-nowrap">
                  {item.mobileLabel}
                </span>
              </button>
            );
          })}

          {/* Center Thumb Quick-Add Button */}
          <div className="flex items-center justify-center h-full">
            <button
              type="button"
              onClick={() => setIsQuickAddOpen(true)}
              aria-label="দ্রুত নতুন হিসাব যোগ করুন"
              className="w-13 h-11 rounded-2xl bg-emerald-600 text-white shadow-md shadow-emerald-600/25 flex items-center justify-center hover:bg-emerald-700 active:scale-95 transition-all"
            >
              <Plus className="w-6 h-6" />
            </button>
          </div>

          {mobileBottomNavItems.slice(2).map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`h-full min-h-[44px] flex flex-col items-center justify-center gap-0.5 rounded-2xl transition-colors ${
                  isActive ? 'text-emerald-700 font-bold' : 'text-slate-500 hover:text-slate-900'
                }`}
              >
                <span
                  className={`px-3.5 py-1 rounded-xl transition-colors ${
                    isActive ? 'bg-emerald-50 text-emerald-700' : ''
                  }`}
                >
                  <Icon className="w-5 h-5" />
                </span>
                <span className="text-[11px] font-semibold leading-tight whitespace-nowrap">
                  {item.mobileLabel}
                </span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Modals & Drawers */}
      <QuickAddSheet
        isOpen={isQuickAddOpen}
        onClose={() => setIsQuickAddOpen(false)}
        onSelectTransaction={(type) => setTxModalState({ isOpen: true, type })}
        onSelectParty={(partyType) => setPartyModalState({ isOpen: true, partyType })}
        onOpenCalculator={() => setIsCalculatorOpen(true)}
      />

      <MobileMenuSheet
        isOpen={isMobileMenuOpen}
        userName={authUser.name}
        username={authUser.username}
        email={authUser.email}
        userPhone={authUser.phone}
        isSyncing={isManualSyncing || isSaving}
        isLoggingOut={isLoggingOut}
        onClose={() => setIsMobileMenuOpen(false)}
        onManualSync={handleManualSync}
        onOpenProfile={() => setIsProfileModalOpen(true)}
        onOpenBudgetPlan={() => setActiveTab('budget')}
        onOpenCalculator={() => setIsCalculatorOpen(true)}
        onOpenRecovery={() => setIsRecoveryModalOpen(true)}
        onLogout={handleLogout}
      />
      <CalculatorModal
        isOpen={isCalculatorOpen}
        onClose={() => setIsCalculatorOpen(false)}
        onUseAmountForTransaction={(type, amount) => {
          setIsCalculatorOpen(false);
          setTxModalState({ isOpen: true, type, amount });
        }}
        onUseAmountForParty={(partyType, amount) => {
          setIsCalculatorOpen(false);
          setPartyModalState({ isOpen: true, partyType, amount });
        }}
      />

      <TransactionModal
        isOpen={txModalState.isOpen}
        initialType={txModalState.type}
        initialAmount={txModalState.amount}
        initialTitle={txModalState.title}
        initialCategory={txModalState.category}
        remainingBalance={remainingBalance}
        blockerEnabled={ledger.settings.blockerEnabled}
        onClose={() => setTxModalState({ isOpen: false, type: 'income' })}
        onSubmit={handleTransactionSubmit}
      />

      <PartyModal
        isOpen={partyModalState.isOpen}
        initialPartyType={partyModalState.partyType}
        initialAmount={partyModalState.amount}
        onClose={() => setPartyModalState({ isOpen: false, partyType: 'creditor' })}
        onSubmit={handleAddParty}
      />

      <SettlePartyModal
        party={settlingParty}
        onClose={() => setSettlingParty(null)}
        onConfirm={handleSettlePartyConfirm}
      />

      <PersonLedgerModal
        party={activePersonParty}
        remainingBalance={remainingBalance}
        blockerEnabled={ledger.settings.blockerEnabled}
        onClose={() => setActivePersonId(null)}
        onAddPersonTransaction={handleAddPersonTransaction}
        onDeletePersonTransaction={handleDeletePersonTransaction}
        onUpdateDueDate={handleUpdatePartyDueDate}
      />

      <BlockerPermissionModal
        blocker={blockerPrompt}
        onCancel={() => setBlockerPrompt(null)}
        onGrantPermission={() => {
          if (!blockerPrompt) return;
          commitExpenseAction(blockerPrompt.pendingAction, true);
          setBlockerPrompt(null);
        }}
        onSwitchToAddIncome={() => {
          setBlockerPrompt(null);
          setTxModalState({ isOpen: true, type: 'income' });
        }}
      />

      <AlarmNotificationModal
        alarm={activeAlarmPopup}
        soundEnabled={ledger.settings.soundEnabled}
        onDismiss={() => {
          stopFiredAlarmLoop();
          setActiveAlarmPopup(null);
        }}
        onSnooze={handleSnoozeAlarm}
        onReAlarmUpdate={handleReAlarmUpdateFromPopup}
        onComplete={handleCompleteAlarmFromPopup}
      />

      <NotificationsDrawer
        isOpen={isNotifDrawerOpen}
        notifications={notifications}
        onClose={() => setIsNotifDrawerOpen(false)}
        onNavigateTab={setActiveTab}
      />

      <UserProfileModal
        isOpen={isProfileModalOpen}
        user={authUser}
        isSyncing={isManualSyncing || isSaving}
        isLoggingOut={isLoggingOut}
        isDemoMode={isDemoMode}
        onClose={() => setIsProfileModalOpen(false)}
        onUserUpdated={(updatedUser) => setAuthUser(updatedUser)}
        onOpenRecovery={() => setIsRecoveryModalOpen(true)}
        onManualSync={handleManualSync}
        onLogout={handleLogout}
      />

      <AccountRecoveryModal
        isOpen={isRecoveryModalOpen}
        email={authUser.email}
        onClose={() => setIsRecoveryModalOpen(false)}
      />

      {logoutError && (
        <p role="alert" className="fixed bottom-4 left-4 right-4 z-[110] mx-auto max-w-md rounded-xl border border-rose-200 bg-rose-50 p-3 text-center text-sm font-semibold text-rose-800">
          {logoutError}
        </p>
      )}

      {deleteConfirmation && (
        <DeleteConfirmationModal
          title={deleteConfirmation.title}
          description={deleteConfirmation.description}
          onCancel={() => setDeleteConfirmation(null)}
          onConfirm={() => {
            deleteConfirmation.onConfirm();
            setDeleteConfirmation(null);
          }}
        />
      )}

      <OfflineIndicator />
    </div>
  );
}
