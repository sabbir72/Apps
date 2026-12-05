import React, { useState } from 'react';
import { Check, Copy, Download, ExternalLink, Laptop, Share, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  variant?: 'header' | 'auth';
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({ variant = 'header' }) => {
  const { isInstallable, isInstalled, isIOS, isAndroid, install } = usePWAInstall();
  const [showGuideModal, setShowGuideModal] = useState(false);
  const [copied, setCopied] = useState(false);

  if (isInstalled) {
    return null;
  }

  const directAppUrl = typeof window !== 'undefined' ? window.location.origin : '';

  const handleClick = async () => {
    if (isInstallable) {
      const accepted = await install();
      if (accepted) return;
    }
    setShowGuideModal(true);
  };

  const handleCopyUrl = async () => {
    try {
      await navigator.clipboard.writeText(directAppUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Ignore clipboard failures
    }
  };

  const buttonClassName =
    variant === 'auth'
      ? 'min-h-[44px] inline-flex items-center gap-1.5 rounded-2xl bg-white/15 hover:bg-white/25 ring-1 ring-white/25 text-white text-xs font-semibold px-3.5 py-2 active:scale-[0.98] transition-all whitespace-nowrap shrink-0'
      : 'min-h-[44px] inline-flex items-center gap-1 rounded-xl bg-emerald-600 text-white text-xs font-semibold px-3 py-2 hover:bg-emerald-700 active:scale-[0.98] transition-all whitespace-nowrap shrink-0';

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        aria-label="অ্যাপ ইন্সটল করুন"
        className={buttonClassName}
      >
        <Download className="w-4 h-4 shrink-0" />
        {variant === 'auth' ? (
          <span>অ্যাপ ইন্সটল</span>
        ) : (
          <>
            <span className="sm:hidden">ইন্সটল</span>
            <span className="hidden sm:inline">অ্যাপ ইন্সটল</span>
          </>
        )}
      </button>

      {showGuideModal && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/65 backdrop-blur-sm p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="pwa-install-title"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setShowGuideModal(false);
          }}
        >
          <div className="w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl bg-white shadow-2xl overflow-hidden border border-slate-200 text-slate-900 max-h-[92dvh] flex flex-col pb-safe">
            <div className="w-10 h-1.5 bg-slate-300 rounded-full mx-auto my-2.5 sm:hidden shrink-0" />

            <div className="bg-gradient-to-r from-emerald-600 to-teal-600 p-5 text-white flex items-start justify-between gap-3 shrink-0">
              <div className="flex items-center gap-3">
                <span className="w-11 h-11 rounded-2xl bg-white/20 flex items-center justify-center shrink-0">
                  <Smartphone className="w-6 h-6" />
                </span>
                <div>
                  <h3 id="pwa-install-title" className="text-base sm:text-lg font-bold">
                    TakaLog অ্যাপ ইন্সটল করুন
                  </h3>
                  <p className="text-xs text-emerald-100 mt-0.5">
                    হোম স্ক্রিন বা ডেস্কটপ থেকে সরাসরি অ্যাপের মতো ব্যবহার করুন
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowGuideModal(false)}
                aria-label="বন্ধ করুন"
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-2xl bg-white/15 hover:bg-white/25"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 space-y-4 overflow-y-auto">
              {isIOS ? (
                <div className="rounded-2xl bg-indigo-50 border border-indigo-200 p-4 space-y-2 text-xs sm:text-sm text-indigo-950">
                  <p className="font-bold flex items-center gap-1.5">
                    <Share className="w-4 h-4 text-indigo-700" />
                    iPhone / iPad (Safari) ইন্সটল নিয়ম:
                  </p>
                  <ol className="list-decimal list-inside space-y-1.5 text-slate-700">
                    <li>Safari ব্রাউজারের নিচের <strong>Share (শেয়ার)</strong> আইকনে চাপ দিন।</li>
                    <li>নিচে স্ক্রল করে <strong>Add to Home Screen</strong> সিলেক্ট করুন।</li>
                    <li>উপরে ডানদিকের <strong>Add</strong> বাটনে চাপ দিলেই অ্যাপ ইন্সটল হয়ে যাবে।</li>
                  </ol>
                </div>
              ) : isAndroid ? (
                <div className="rounded-2xl bg-emerald-50 border border-emerald-200 p-4 space-y-2 text-xs sm:text-sm text-emerald-950">
                  <p className="font-bold">Android (Chrome) ফোনে ইন্সটল নিয়ম:</p>
                  <ol className="list-decimal list-inside space-y-1.5 text-slate-700">
                    <li>লিংকটি আপনার ফোনের <strong>Google Chrome</strong> ব্রাউজারে খুলুন।</li>
                    <li>উপরে ডানদিকের <strong>থ্রি-ডট (⋮)</strong> মেনুতে চাপ দিন।</li>
                    <li><strong>Install app</strong> বা <strong>Add to Home screen</strong> অপশনে চাপ দিলেই অ্যাপটি ফোনে ইন্সটল হয়ে যাবে।</li>
                  </ol>
                </div>
              ) : (
                <div className="rounded-2xl bg-emerald-50 border border-emerald-200 p-4 space-y-2 text-xs sm:text-sm text-emerald-950">
                  <p className="font-bold flex items-center gap-1.5">
                    <Laptop className="w-4 h-4 text-emerald-700" />
                    কম্পিউটার বা মোবাইল ব্রাউজারে ইন্সটল নিয়ম:
                  </p>
                  <ol className="list-decimal list-inside space-y-1.5 text-slate-700">
                    <li>অ্যাপটি প্রিভিউ ফ্রেমে থাকলে <strong>নতুন ট্যাবে খুলুন</strong> বা নিচের লিংক Chrome/Edge-এ ওপেন করুন।</li>
                    <li>অ্যাড্রেস বারের ডানদিকের <strong>Install</strong> আইকন বা ব্রাউজার মেনু (⋮) থেকে <strong>Install TakaLog</strong> চাপুন।</li>
                    <li>মোবাইলে ইন্সটল করতে লিংকটি কপি করে ফোনের Chrome বা Safari-তে খুলুন।</li>
                  </ol>
                </div>
              )}

              <div className="rounded-2xl bg-slate-50 border border-slate-200 p-3.5 space-y-2">
                <p className="text-xs font-semibold text-slate-600">
                  সরাসরি অ্যাপ লিংক:
                </p>
                <p className="text-xs font-mono-num text-slate-800 break-all bg-white border border-slate-200 rounded-xl p-2.5">
                  {directAppUrl}
                </p>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={handleCopyUrl}
                    className="min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-slate-900 text-white text-xs font-semibold px-3 py-2 hover:bg-slate-800 transition-colors"
                  >
                    {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                    {copied ? 'কপি হয়েছে' : 'লিংক কপি করুন'}
                  </button>
                  <a
                    href={directAppUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 text-white text-xs font-semibold px-3 py-2 hover:bg-emerald-700 transition-colors"
                  >
                    <ExternalLink className="w-4 h-4" />
                    নতুন ট্যাবে খুলুন
                  </a>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setShowGuideModal(false)}
                className="w-full min-h-[44px] rounded-2xl border border-slate-200 text-slate-700 text-sm font-semibold hover:bg-slate-50 transition-colors"
              >
                বন্ধ করুন
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
