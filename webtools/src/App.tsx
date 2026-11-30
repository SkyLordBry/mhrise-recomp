import { useState } from 'react';
import { ExternalLink, Menu, X } from 'lucide-react';
import { DumpScannerView } from './components/DumpScannerView';
import { NnsdkHilosView } from './components/NnsdkHilosView';
import { NsoAnalyzerView } from './components/NsoAnalyzerView';
import { NvnShaderView } from './components/NvnShaderView';
import { OverviewView } from './components/OverviewView';
import { PWAInstallButton } from './components/PWAInstallButton';
import { ANDROID_VERSION_PROFILES, DEVICE_PROFILES } from './data/recompCatalog';
import type { AndroidVersionId, TargetDeviceId, WorkspaceTab } from './types/recomp';

const NAV_TABS: Array<{ id: WorkspaceTab; label: string; pathHint: string }> = [
  { id: 'overview', label: 'Home', pathHint: '<datos>/mhrise/' },
  { id: 'nso-analyzer', label: 'NSO Loader', pathHint: '<datos>/exefs/main' },
  { id: 'dump-scanner', label: 'Settings & Dump', pathHint: '<datos>/rutas.txt' },
  { id: 'nvn-shader', label: 'Graphics & NVN', pathHint: 'vulkan://adreno740/spirv_cache' },
  { id: 'nnsdk-hilos', label: 'System & HLE', pathHint: 'libnnsdk.so · <datos>/hilos' },
];

export default function App() {
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('overview');
  const [deviceId, setDeviceId] = useState<TargetDeviceId>('iqoo-neo9-sd8g2');
  const [androidVersion, setAndroidVersion] = useState<AndroidVersionId>('android-17');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [iconError, setIconError] = useState(false);

  const currentTab = NAV_TABS.find((t) => t.id === activeTab) ?? NAV_TABS[0];
  const device = DEVICE_PROFILES[deviceId];
  const osProfile = ANDROID_VERSION_PROFILES[androidVersion];

  return (
    <div className="min-h-[100dvh] bg-[#EAF3FC] text-[#0B1E38] flex flex-col pb-[env(safe-area-inset-bottom)] pl-[env(safe-area-inset-left)] pr-[env(safe-area-inset-right)]">
      {/* PPSSPP-style Top Navigation Bar (Strict 3-Zone Contract) */}
      <header className="sticky top-0 z-30 bg-[#F4F9FF]/95 backdrop-blur border-b border-sky-200 pt-[env(safe-area-inset-top)]">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-8 h-14 flex items-center justify-between gap-8">
          <button
            type="button"
            onClick={() => setActiveTab('overview')}
            className="inline-flex items-center gap-2.5 font-display text-lg font-bold tracking-tight text-[#0B1E38] whitespace-nowrap shrink-0 hover:text-sky-700 transition-colors min-h-[44px]"
          >
            <span className="h-8 w-8 rounded-lg overflow-hidden border border-sky-400 bg-gradient-to-br from-sky-200 via-sky-300 to-blue-500 flex items-center justify-center shrink-0">
              {iconError ? (
                <span className="font-display text-xs font-bold text-white">MH</span>
              ) : (
                <img
                  src="/assets/aistudio/IMG_20261130_102435_2f487164.webp"
                  alt="MHRsBreak app icon"
                  referrerPolicy="no-referrer"
                  onError={() => setIconError(true)}
                  className="h-full w-full object-cover object-top"
                />
              )}
            </span>
            <span>MHRsBreak</span>
          </button>

          <nav
            className="hidden md:flex items-center gap-6 h-full"
            aria-label="Primary emulator workbench tabs"
          >
            {NAV_TABS.map((tab) => {
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`relative h-full inline-flex items-center text-sm font-medium whitespace-nowrap shrink-0 transition-colors ${
                    active
                      ? 'text-sky-700 font-semibold'
                      : 'text-slate-600 hover:text-[#0B1E38]'
                  }`}
                >
                  <span>{tab.label}</span>
                  {active && (
                    <span
                      aria-hidden="true"
                      className="absolute bottom-0 left-0 right-0 h-0.5 bg-sky-600 rounded-t"
                    />
                  )}
                </button>
              );
            })}
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <PWAInstallButton />
            <a
              href="https://github.com/IamWilmar/mhrise-recomp"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg bg-sky-600 hover:bg-sky-700 text-white transition-colors whitespace-nowrap shrink-0 min-h-[36px]"
            >
              <span>Source Repo</span>
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              className="md:hidden p-2.5 min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-lg border border-sky-300 bg-white text-slate-700 hover:bg-sky-50"
              aria-label="Toggle navigation menu"
            >
              {mobileMenuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            </button>
          </div>
        </div>

        {mobileMenuOpen && (
          <div className="md:hidden border-t border-sky-200 bg-[#F4F9FF] px-4 py-2 space-y-1">
            {NAV_TABS.map((tab) => {
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    setActiveTab(tab.id);
                    setMobileMenuOpen(false);
                  }}
                  className={`w-full text-left px-3 py-3 min-h-[44px] rounded-lg text-sm font-medium ${
                    active
                      ? 'bg-sky-100 text-sky-900'
                      : 'text-slate-700 hover:bg-sky-100/60'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        )}
      </header>

      {/* PPSSPP-style Context / Path Sub-bar */}
      <div className="bg-[#DFEEFB] border-b border-sky-200">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-8 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2 font-mono text-sky-950">
            <span className="text-slate-600">Path:</span>
            <span className="font-medium">
              {activeTab === 'nvn-shader' && deviceId === 'retroid-sd865'
                ? 'vulkan://adreno650/spirv_cache'
                : currentTab.pathHint}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-slate-700">
            <span>Monster Hunter Rise v16.0.1</span>
            <span aria-hidden="true">·</span>
            <span className="font-medium text-[#0B1E38]">
              {device.name} ({osProfile.label} · API {osProfile.apiLevel})
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono text-sky-800">
              {device.soc.split(' (')[0]} · {osProfile.pageSizeKb} KB Pages
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-medium text-[#0B1E38]">Author: Bry</span>
          </div>
        </div>
      </div>

      {/* Main PPSSPP Viewport */}
      <main className="flex-1 max-w-[1440px] w-full mx-auto px-4 sm:px-8 py-6">
        {activeTab === 'overview' && (
          <OverviewView
            onNavigate={setActiveTab}
            deviceId={deviceId}
            onChangeDevice={setDeviceId}
            androidVersion={androidVersion}
            onChangeAndroidVersion={setAndroidVersion}
          />
        )}
        {activeTab === 'nso-analyzer' && <NsoAnalyzerView />}
        {activeTab === 'dump-scanner' && (
          <DumpScannerView deviceId={deviceId} androidVersion={androidVersion} />
        )}
        {activeTab === 'nvn-shader' && <NvnShaderView deviceId={deviceId} />}
        {activeTab === 'nnsdk-hilos' && <NnsdkHilosView />}
      </main>

      <footer className="border-t border-sky-200 bg-[#F4F9FF]">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-8 py-3 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
          <span>MHRsBreak · By Bry · Android 14–17 Compatible</span>
          <span>GPL-3.0-or-later</span>
        </div>
      </footer>
    </div>
  );
}
