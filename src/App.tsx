import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlarmClock,
  Bell,
  Calculator,
  Cloud,
  LayoutDashboard,
  Plus,
  ReceiptText,
  Users,
} from 'lucide-react';
import type {
  AlarmReminder,
  AppNotificationItem,
  BlockerPromptState,
  BudgetSettings,
  LedgerState,
  PartyRecord,
  PartyType,
  PendingExpenseAction,
  Transaction,
  TransactionType,
} from './types/finance';
import {
  createEmptyLedger,
  createSampleLedger,
  getOrCreateWorkspaceId,
  loadLedgerOnline,
  saveLedgerOnline,
  setActiveWorkspaceId,
} from './utils/storage';
import { formatCurrency, formatDateBn, getDeadlineStatus, getTodayISO } from './utils/formatters';
import {
  playAlarmSound,
  playBlockerWarningSound,
  playSuccessSound,
  sendBrowserNotification,
} from './utils/audioAlarm';
import { OverviewSection } from './components/OverviewSection';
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
  WorkspaceSyncModal,
} from './components/EntryModals';
import { PWAInstallButton } from './components/PWAInstallButton';
import { OfflineIndicator } from './components/OfflineIndicator';

type ActiveTab = 'overview' | 'transactions' | 'parties' | 'alarms';

export default function App() {
  const [workspaceId, setWorkspaceId] = useState<string>(() => getOrCreateWorkspaceId());
  const [ledger, setLedger] = useState<LedgerState>(() => createEmptyLedger(workspaceId));
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);

  const [activeTab, setActiveTab] = useState<ActiveTab>('overview');
  const [isCalculatorOpen, setIsCalculatorOpen] = useState(false);
  const [isNotifDrawerOpen, setIsNotifDrawerOpen] = useState(false);
  const [isSyncModalOpen, setIsSyncModalOpen] = useState(false);

  const [txModalState, setTxModalState] = useState<{
    isOpen: boolean;
    type: TransactionType;
    amount?: number;
  }>({ isOpen: false, type: 'income' });

  const [partyModalState, setPartyModalState] = useState<{
    isOpen: boolean;
    partyType: PartyType;
    amount?: number;
  }>({ isOpen: false, partyType: 'creditor' });

  const [settlingParty, setSettlingParty] = useState<PartyRecord | null>(null);
  const [blockerPrompt, setBlockerPrompt] = useState<BlockerPromptState | null>(null);
  const [activeAlarmPopup, setActiveAlarmPopup] = useState<AlarmReminder | null>(null);

  const hasLoadedRef = useRef(false);

  // Load ledger online on mount or workspace change
  useEffect(() => {
    let cancelled = false;
    setIsLoading(true);
    hasLoadedRef.current = false;
    loadLedgerOnline(workspaceId).then((data) => {
      if (cancelled) return;
      setLedger(data);
      setIsLoading(false);
      hasLoadedRef.current = true;
    });
    return () => {
      cancelled = true;
    };
  }, [workspaceId]);

  // Persist changes online whenever ledger changes after initial load
  useEffect(() => {
    if (!hasLoadedRef.current) return;
    setIsSaving(true);
    const timer = setTimeout(() => {
      saveLedgerOnline(ledger).finally(() => setIsSaving(false));
    }, 350);
    return () => clearTimeout(timer);
  }, [ledger]);

  // Core live calculations
  const totalIncome = useMemo(
    () =>
      ledger.transactions
        .filter((t) => t.type === 'income')
        .reduce((sum, t) => sum + t.amount, 0),
    [ledger.transactions]
  );

  const totalExpense = useMemo(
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

  const totalReceivable = useMemo(
    () =>
      ledger.parties
        .filter((p) => p.partyType === 'debtor' && !p.isSettled)
        .reduce((sum, p) => sum + Math.max(0, p.totalAmount - p.paidAmount), 0),
    [ledger.parties]
  );

  const remainingBalance = totalIncome - totalExpense;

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
        items.push({
          id: `notif-alarm-${a.id}`,
          title: `অ্যালার্ম: ${a.title}`,
          message: a.description,
          level: 'info',
          category: 'alarm',
          dateLabel: a.datetime.replace('T', ' '),
          actionTab: 'alarms',
        });
      });

    return items;
  }, [ledger, totalIncome, totalExpense, remainingBalance]);

  // Scheduled alarm polling (never fires immediately on mount for future alarms; checks due time)
  useEffect(() => {
    const checkAlarms = () => {
      if (activeAlarmPopup) return;
      const now = Date.now();
      const dueAlarm = ledger.alarms.find((alarm) => {
        if (alarm.isCompleted) return false;
        if (alarm.snoozedUntil && new Date(alarm.snoozedUntil).getTime() > now) {
          return false;
        }
        const targetTime = new Date(alarm.datetime).getTime();
        if (Number.isNaN(targetTime)) return false;
        const alreadyTriggeredRecently =
          alarm.lastTriggeredAt &&
          now - new Date(alarm.lastTriggeredAt).getTime() < 5 * 60 * 1000;
        // Fire if target time is reached within the last 15 minutes and not already triggered
        return targetTime <= now && now - targetTime < 15 * 60 * 1000 && !alreadyTriggeredRecently;
      });

      if (dueAlarm) {
        setLedger((prev) => ({
          ...prev,
          alarms: prev.alarms.map((a) =>
            a.id === dueAlarm.id ? { ...a, lastTriggeredAt: new Date().toISOString() } : a
          ),
        }));
        setActiveAlarmPopup(dueAlarm);
        if (ledger.settings.soundEnabled && dueAlarm.soundEnabled) {
          playAlarmSound();
        }
        sendBrowserNotification(`হিসাব সাথী অ্যালার্ম: ${dueAlarm.title}`, dueAlarm.description);
      }
    };

    const interval = setInterval(checkAlarms, 10000);
    return () => clearInterval(interval);
  }, [ledger.alarms, ledger.settings.soundEnabled, activeAlarmPopup]);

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
            const nextPaid = Math.min(p.totalAmount, p.paidAmount + action.payAmount);
            return {
              ...p,
              paidAmount: nextPaid,
              isSettled: nextPaid >= p.totalAmount,
            };
          }),
        }));
      }
      if (ledger.settings.soundEnabled) {
        playSuccessSound();
      }
    },
    [ledger.settings.soundEnabled]
  );

  // Guarded expense submission with Blocker check
  const attemptExpenseAction = useCallback(
    (action: PendingExpenseAction) => {
      const attemptedAmount =
        action.kind === 'transaction' ? action.payload.amount : action.payAmount;

      if (ledger.settings.blockerEnabled) {
        const maxAllowed = (totalIncome * ledger.settings.blockerThresholdPercent) / 100;
        const projectedTotal = totalExpense + attemptedAmount;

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
            attemptedAmount,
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
    setLedger((prev) => ({
      ...prev,
      transactions: prev.transactions.filter((t) => t.id !== id),
    }));
  };

  const handleAddParty = (partyInput: Omit<PartyRecord, 'id' | 'isSettled' | 'createdAt'>) => {
    const newParty: PartyRecord = {
      ...partyInput,
      id: `party-${Date.now()}`,
      isSettled: partyInput.paidAmount >= partyInput.totalAmount,
      createdAt: new Date().toISOString(),
    };

    const autoAlarm: AlarmReminder | null = partyInput.alarmEnabled
      ? {
          id: `alarm-${Date.now()}`,
          title:
            partyInput.partyType === 'creditor'
              ? `${partyInput.name}-কে টাকা পরিশোধ`
              : `${partyInput.name}-এর কাছ থেকে টাকা আদায়`,
          description: `শেষ তারিখ ${formatDateBn(partyInput.dueDate)} · বাকি ${formatCurrency(
            partyInput.totalAmount - partyInput.paidAmount
          )}`,
          datetime: `${partyInput.dueDate}T${partyInput.alarmTime || '10:00'}`,
          category: partyInput.partyType,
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
    setPartyModalState({ isOpen: false, partyType: 'creditor' });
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
        const nextPaid = Math.min(p.totalAmount, p.paidAmount + amount);
        return {
          ...p,
          paidAmount: nextPaid,
          isSettled: nextPaid >= p.totalAmount,
        };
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

  const handleTogglePartyAlarm = (partyId: string) => {
    setLedger((prev) => ({
      ...prev,
      parties: prev.parties.map((p) =>
        p.id === partyId ? { ...p, alarmEnabled: !p.alarmEnabled } : p
      ),
    }));
  };

  const handleDeleteParty = (partyId: string) => {
    setLedger((prev) => ({
      ...prev,
      parties: prev.parties.filter((p) => p.id !== partyId),
      alarms: prev.alarms.filter((a) => a.linkedPartyId !== partyId),
    }));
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

  const handleToggleAlarmComplete = (id: string) => {
    setLedger((prev) => ({
      ...prev,
      alarms: prev.alarms.map((a) =>
        a.id === id ? { ...a, isCompleted: !a.isCompleted } : a
      ),
    }));
  };

  const handleDeleteAlarm = (id: string) => {
    setLedger((prev) => ({
      ...prev,
      alarms: prev.alarms.filter((a) => a.id !== id),
    }));
  };

  const handleTriggerTestAlarm = () => {
    const sampleAlarm: AlarmReminder =
      ledger.alarms.find((a) => !a.isCompleted) || {
        id: 'test-alarm',
        title: 'বাজেট ও লেনদেন রিমাইন্ডার অ্যালার্ম',
        description: `আপনার বর্তমান ব্যালেন্স ${formatCurrency(remainingBalance)} এবং মেয়াদ ${formatDateBn(
          ledger.settings.periodEndDate
        )} পর্যন্ত।`,
        datetime: new Date().toISOString().slice(0, 16),
        category: 'budget',
        soundEnabled: true,
        isCompleted: false,
      };

    if (ledger.settings.soundEnabled) {
      playAlarmSound();
    }
    setActiveAlarmPopup(sampleAlarm);
  };

  const handleSnoozeAlarm = (alarmId: string) => {
    const snoozeUntil = new Date(Date.now() + 10 * 60 * 1000).toISOString();
    setLedger((prev) => ({
      ...prev,
      alarms: prev.alarms.map((a) =>
        a.id === alarmId ? { ...a, snoozedUntil: snoozeUntil } : a
      ),
    }));
    setActiveAlarmPopup(null);
  };

  const handleCompleteAlarmFromPopup = (alarmId: string) => {
    setLedger((prev) => ({
      ...prev,
      alarms: prev.alarms.map((a) =>
        a.id === alarmId ? { ...a, isCompleted: true } : a
      ),
    }));
    setActiveAlarmPopup(null);
  };

  const handleLoadSampleData = () => {
    const sample = createSampleLedger(workspaceId);
    setLedger(sample);
    if (sample.settings.soundEnabled) playSuccessSound();
  };

  const handleChangeWorkspace = (newId: string) => {
    setActiveWorkspaceId(newId);
    setWorkspaceId(newId);
  };

  const navItems: { id: ActiveTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
    { id: 'overview', label: 'মূল পাতা', icon: LayoutDashboard },
    { id: 'transactions', label: 'আয়-ব্যয়', icon: ReceiptText },
    { id: 'parties', label: 'দেনা-পাওনা', icon: Users },
    { id: 'alarms', label: 'অ্যালার্ম ও সীমা', icon: AlarmClock },
  ];

  const urgentCount = notifications.filter((n) => n.level === 'danger' || n.level === 'warning').length;

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 pb-20 md:pb-10">
      {/* Desktop Top Bar (3-zone contract) + Compact Mobile Header (48px) */}
      <header className="sticky top-0 z-30 bg-white/90 backdrop-blur-md border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-12 md:h-16 flex items-center justify-between gap-4 md:gap-8">
          {/* Zone 1: Single-element Brand Wordmark */}
          <button
            type="button"
            onClick={() => setActiveTab('overview')}
            className="text-lg md:text-xl font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
          >
            হিসাব সাথী
          </button>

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
          <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => setIsSyncModalOpen(true)}
              aria-label="অনলাইন সিঙ্ক"
              title={isSaving ? 'সিঙ্ক হচ্ছে...' : 'অনলাইন সিঙ্ক'}
              className="min-h-[40px] min-w-[40px] md:min-h-[44px] md:min-w-[44px] flex items-center justify-center rounded-xl text-slate-600 hover:bg-slate-100 transition-colors"
            >
              <Cloud className={`w-5 h-5 ${isSaving ? 'text-emerald-600' : ''}`} />
            </button>

            <button
              type="button"
              onClick={() => setIsCalculatorOpen(true)}
              aria-label="ক্যালকুলেটর"
              className="min-h-[40px] min-w-[40px] md:min-h-[44px] md:min-w-[44px] flex items-center justify-center rounded-xl text-indigo-600 hover:bg-indigo-50 transition-colors"
            >
              <Calculator className="w-5 h-5" />
            </button>

            <button
              type="button"
              onClick={() => setIsNotifDrawerOpen(true)}
              aria-label="নোটিফিকেশন"
              className="relative min-h-[40px] min-w-[40px] md:min-h-[44px] md:min-w-[44px] flex items-center justify-center rounded-xl text-violet-700 hover:bg-violet-50 transition-colors"
            >
              <Bell className="w-5 h-5" />
              {urgentCount > 0 && (
                <span className="absolute top-1.5 right-1.5 min-w-[16px] h-4 px-1 rounded-full bg-rose-600 text-white text-[10px] font-bold font-mono-num flex items-center justify-center">
                  {urgentCount}
                </span>
              )}
            </button>

            <PWAInstallButton workspaceId={workspaceId} />

            <button
              type="button"
              onClick={() => setTxModalState({ isOpen: true, type: 'expense' })}
              className="hidden md:inline-flex min-h-[44px] items-center gap-1.5 rounded-2xl bg-slate-900 text-white text-xs font-semibold px-4 py-2 hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4" />
              নতুন হিসাব
            </button>
          </div>
        </div>
      </header>

      {/* Main Content Container */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-5 sm:py-7">
        {isLoading ? (
          <div className="rounded-3xl bg-white border border-slate-200 p-10 text-center">
            <p className="text-sm font-semibold text-slate-600">হিসাব খাতা লোড হচ্ছে...</p>
          </div>
        ) : (
          <>
            {activeTab === 'overview' && (
              <OverviewSection
                transactions={ledger.transactions}
                parties={ledger.parties}
                settings={ledger.settings}
                totalIncome={totalIncome}
                totalExpense={totalExpense}
                totalPayable={totalPayable}
                totalReceivable={totalReceivable}
                onOpenAddTransaction={(type) => setTxModalState({ isOpen: true, type })}
                onOpenCalculator={() => setIsCalculatorOpen(true)}
                onNavigateTab={setActiveTab}
                onLoadSampleData={handleLoadSampleData}
                onTriggerTestAlarm={handleTriggerTestAlarm}
              />
            )}

            {activeTab === 'transactions' && (
              <TransactionsSection
                transactions={ledger.transactions}
                totalIncome={totalIncome}
                totalExpense={totalExpense}
                onOpenAddTransaction={(type) => setTxModalState({ isOpen: true, type })}
                onDeleteTransaction={handleDeleteTransaction}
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
                onToggleAlarmComplete={handleToggleAlarmComplete}
                onDeleteAlarm={handleDeleteAlarm}
                onTriggerTestAlarm={handleTriggerTestAlarm}
              />
            )}
          </>
        )}
      </main>

      {/* Mobile Bottom Navigation Bar (Thumb Zone, <= 60px) */}
      <nav
        aria-label="মোবাইল নেভিগেশন"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-slate-200 pb-safe"
      >
        <div className="grid grid-cols-4 h-[60px] items-center">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`h-full flex flex-col items-center justify-center gap-0.5 transition-colors ${
                  isActive ? 'text-emerald-700 font-bold' : 'text-slate-500 hover:text-slate-900'
                }`}
              >
                <Icon className="w-5 h-5" />
                <span className="text-[11px] leading-tight whitespace-nowrap">{item.label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Modals & Drawers */}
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
        onDismiss={() => setActiveAlarmPopup(null)}
        onSnooze={handleSnoozeAlarm}
        onComplete={handleCompleteAlarmFromPopup}
      />

      <NotificationsDrawer
        isOpen={isNotifDrawerOpen}
        notifications={notifications}
        onClose={() => setIsNotifDrawerOpen(false)}
        onNavigateTab={setActiveTab}
      />

      <WorkspaceSyncModal
        isOpen={isSyncModalOpen}
        workspaceId={workspaceId}
        onClose={() => setIsSyncModalOpen(false)}
        onChangeWorkspaceId={handleChangeWorkspace}
      />

      <OfflineIndicator />
    </div>
  );
}
