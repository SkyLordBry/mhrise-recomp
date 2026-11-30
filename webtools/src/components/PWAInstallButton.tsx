import { useState } from 'react';
import { Smartphone } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

export function PWAInstallButton() {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => void install()}
        className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-sky-300 bg-white hover:bg-sky-50 text-sky-900 transition-colors whitespace-nowrap shrink-0 min-h-[36px]"
      >
        <Smartphone className="h-3.5 w-3.5 text-sky-700" />
        <span>Install App</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowGuide(true)}
          className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-sky-300 bg-white hover:bg-sky-50 text-sky-900 transition-colors whitespace-nowrap shrink-0 min-h-[36px]"
        >
          <Smartphone className="h-3.5 w-3.5 text-sky-700" />
          <span>Install</span>
        </button>

        {showGuide && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
            <div className="w-full max-w-sm rounded-xl bg-white border border-sky-200 p-5 space-y-3">
              <h3 className="font-display text-base font-semibold text-[#0B1E38]">
                Install MHRsBreak
              </h3>
              <p className="text-xs text-slate-600 leading-relaxed">
                Tap the browser <strong>Share</strong> button and select{' '}
                <strong>Add to Home Screen</strong> to launch MHRsBreak in standalone mode.
              </p>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="w-full py-2 min-h-[40px] rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-xs font-medium"
              >
                Close
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
}
