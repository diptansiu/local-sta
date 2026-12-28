import React, { useState } from 'react';
import { Download, Share, PlusSquare, Check, X } from 'lucide-react';
import { usePWAInstall } from '../../pwa/installManager';

interface PWAInstallButtonProps {
  compact?: boolean;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({ compact = false }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  const handleClick = async () => {
    if (isInstallable) {
      await install();
    } else {
      setShowGuide(true);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        aria-label={isInstallable ? 'Install Local STL Studio app' : 'How to install on iPad Safari'}
        className={`inline-flex items-center justify-center gap-2 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-elevated)] text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
          compact ? 'h-9 px-3 text-xs font-medium' : 'h-10 px-4 text-sm font-medium'
        }`}
      >
        <Download className="w-4 h-4 text-[var(--accent-primary)]" />
        <span>{isInstallable ? 'Install App' : isIOS ? 'Add to Home' : 'Install PWA'}</span>
      </button>

      {showGuide && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="pwa-guide-title"
        >
          <div className="w-full max-w-md rounded-xl border border-[var(--border-strong)] bg-[var(--bg-panel)] p-6 text-[var(--text-primary)] shadow-2xl">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 id="pwa-guide-title" className="text-lg font-semibold">
                  Install on iPad or Desktop
                </h2>
                <p className="mt-1 text-sm text-[var(--text-secondary)]">
                  Run Local STL Studio offline as a standalone app with full local storage.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                aria-label="Close installation guide"
                className="flex h-9 w-9 items-center justify-center rounded-lg text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <ol className="mt-5 space-y-3 text-sm text-[var(--text-secondary)]">
              <li className="flex items-start gap-3">
                <span className="font-mono text-xs font-semibold text-[var(--accent-primary)] mt-0.5 tabular-nums">
                  01
                </span>
                <span>Open this page in <strong className="text-[var(--text-primary)]">Safari</strong> on your iPad.</span>
              </li>
              <li className="flex items-start gap-3">
                <span className="font-mono text-xs font-semibold text-[var(--accent-primary)] mt-0.5 tabular-nums">
                  02
                </span>
                <span className="inline-flex items-center flex-wrap gap-1">
                  Tap the <Share className="w-3.5 h-3.5 text-[var(--text-primary)]" /> <strong className="text-[var(--text-primary)]">Share</strong> button in the toolbar.
                </span>
              </li>
              <li className="flex items-start gap-3">
                <span className="font-mono text-xs font-semibold text-[var(--accent-primary)] mt-0.5 tabular-nums">
                  03
                </span>
                <span className="inline-flex items-center flex-wrap gap-1">
                  Select <PlusSquare className="w-3.5 h-3.5 text-[var(--text-primary)]" /> <strong className="text-[var(--text-primary)]">Add to Home Screen</strong>.
                </span>
              </li>
              <li className="flex items-start gap-3">
                <span className="font-mono text-xs font-semibold text-[var(--accent-primary)] mt-0.5 tabular-nums">
                  04
                </span>
                <span className="inline-flex items-center flex-wrap gap-1">
                  Tap <Check className="w-3.5 h-3.5 text-[var(--accent-primary)]" /> <strong className="text-[var(--text-primary)]">Add</strong> to launch offline from your Home Screen.
                </span>
              </li>
            </ol>

            <div className="mt-5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-elevated)] p-3 text-xs text-[var(--text-secondary)]">
              On Chrome, Edge, or desktop browsers, use the install icon in the address bar if the prompt does not appear automatically.
            </div>

            <div className="mt-5 flex justify-end">
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="h-10 rounded-lg bg-[var(--accent-primary)] px-5 text-sm font-semibold text-[var(--accent-contrast)] hover:bg-[var(--accent-primary-hover)] transition-colors cursor-pointer"
              >
                Got it
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
