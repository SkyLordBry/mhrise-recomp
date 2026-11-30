import { useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Copy,
  FolderOpen,
  Terminal,
} from 'lucide-react';
import {
  ANDROID_VERSION_PROFILES,
  DEVICE_PROFILES,
  ORIGINOS_STABILITY_CHECKS,
  RUNTIME_FLAGS,
} from '../data/recompCatalog';
import {
  buildSyntheticNpdmBytes,
  GAME_CONSTANTS,
  scanDumpEntries,
} from '../lib/dumpScanner';
import { buildSyntheticNsoBuffer } from '../lib/nsoParser';
import type {
  AndroidVersionId,
  DumpScanFileEntry,
  DumpScanReport,
  RuntimeOptionFlag,
  TargetDeviceId,
} from '../types/recomp';

interface DumpScannerViewProps {
  deviceId: TargetDeviceId;
  androidVersion: AndroidVersionId;
}

type PresetScenario = 'valid-v16' | 'wrong-title' | 'missing-update';
type SettingsSection =
  | 'dump'
  | 'originos'
  | 'graphics'
  | 'performance'
  | 'input'
  | 'diagnostics';

const SECTIONS: Array<{ id: SettingsSection; label: string; hint: string }> = [
  { id: 'dump', label: 'Dump Validation', hint: 'ExeFS, RomFS, DLC & rutas.txt' },
  { id: 'originos', label: 'Android 14–17 & OS', hint: '16 KB pages, OriginOS & ADB' },
  { id: 'graphics', label: 'Graphics Options', hint: 'LSFG, FSR, bindless & bars' },
  { id: 'performance', label: 'Performance', hint: '60 fps unlock & GPU readback' },
  { id: 'input', label: 'Controls & Input', hint: 'Xbox/Retro buttons & keyboard' },
  { id: 'diagnostics', label: 'Tools & Logs', hint: 'FPS HUD, watchdog & updates' },
];

function buildScenarioEntries(scenario: PresetScenario): DumpScanFileEntry[] {
  const npdmData = buildSyntheticNpdmBytes(scenario !== 'wrong-title');
  const mainData = new Uint8Array(buildSyntheticNsoBuffer('mhrise-main'));

  if (scenario === 'missing-update') {
    mainData[0x40] = 0xaa;
    return [
      { path: 'mhrise/exefs/main', size: mainData.length, data: mainData },
      { path: 'mhrise/exefs/main.npdm', size: npdmData.length, data: npdmData },
      { path: 'mhrise/romfs/re_chunk_000.pak', size: 1024 },
    ];
  }

  return [
    { path: 'mhrise/exefs/main', size: mainData.length, data: mainData },
    { path: 'mhrise/exefs/main.npdm', size: npdmData.length, data: npdmData },
    { path: 'mhrise/romfs/re_chunk_000.pak', size: 1024 },
    { path: 'mhrise/romfs/re_chunk_000.pak.patch_015.pak', size: 512 },
    { path: 'mhrise/dlc/0100B04011743001/re_dlc_000.pak', size: 256 },
    { path: 'mhrise/dlc/0100B04011743002/re_dlc_000.pak', size: 256 },
    { path: 'mhrise/aoc/14/re_dlc_000.pak', size: 256 },
  ];
}

export function DumpScannerView({ deviceId, androidVersion }: DumpScannerViewProps) {
  const device = DEVICE_PROFILES[deviceId];
  const osProfile = ANDROID_VERSION_PROFILES[androidVersion];
  const [section, setSection] = useState<SettingsSection>('dump');
  const [scenario, setScenario] = useState<PresetScenario | 'custom'>('valid-v16');
  const [report, setReport] = useState<DumpScanReport>(() =>
    scanDumpEntries(buildScenarioEntries('valid-v16'))
  );
  const [enabledFlags, setEnabledFlags] = useState<Record<string, boolean>>(() => {
    const initial: Record<string, boolean> = {};
    for (const f of DEVICE_PROFILES[deviceId].recommendedFlags) {
      initial[f] = true;
    }
    return initial;
  });
  const [customName, setCustomName] = useState('Neo9');
  const [includeOriginOsAdb, setIncludeOriginOsAdb] = useState(
    deviceId === 'iqoo-neo9-sd8g2'
  );
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const folderInputRef = useRef<HTMLInputElement | null>(null);
  const multiFileInputRef = useRef<HTMLInputElement | null>(null);

  const applyRecommendedPreset = () => {
    const next: Record<string, boolean> = {};
    for (const f of device.recommendedFlags) {
      next[f] = true;
    }
    setEnabledFlags(next);
    setIncludeOriginOsAdb(deviceId === 'iqoo-neo9-sd8g2');
  };

  const runPreset = (next: PresetScenario) => {
    setScenario(next);
    setReport(scanDumpEntries(buildScenarioEntries(next)));
  };

  const handleFolderPick = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setScenario('custom');
    const entries: DumpScanFileEntry[] = [];
    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      const rel = file.webkitRelativePath || file.name;
      const baseName = file.name;
      if (baseName === 'main' || baseName === 'main.npdm') {
        const slice = file.slice(0, Math.min(file.size, 0x10000));
        const data = new Uint8Array(await slice.arrayBuffer());
        entries.push({ path: rel, size: file.size, data });
      } else if (
        baseName === GAME_CONSTANTS.ROMFS_MARKER ||
        baseName === GAME_CONSTANTS.UPDATE_MARKER ||
        baseName === GAME_CONSTANTS.DLC_MARKER
      ) {
        entries.push({ path: rel, size: file.size });
      }
    }
    setReport(scanDumpEntries(entries));
  };

  const toggleFlag = (name: string, exclusive?: string) => {
    setEnabledFlags((prev) => {
      const next = { ...prev, [name]: !prev[name] };
      if (next[name] && exclusive) {
        next[exclusive] = false;
      }
      return next;
    });
  };

  const provisioningScript = useMemo(() => {
    const active = RUNTIME_FLAGS.filter((f) => enabledFlags[f.name]);
    const lines: string[] = [];

    if (active.length === 0) {
      lines.push('# Default runtime behavior — no option marker files created in <datos>/');
    } else {
      lines.push(`# Run inside your ${device.name} game data folder (<datos>/):`);
      for (const f of active) {
        if (f.isDirectory) {
          lines.push(`mkdir -p "${f.name}"`);
        } else {
          lines.push(`touch "${f.name}"`);
        }
        if (f.name === 'sin_teclado' && customName.trim()) {
          lines.push(`printf "%s\\n" "${customName.trim()}" > nombre.txt`);
        }
      }
    }

    if (includeOriginOsAdb) {
      lines.push('');
      lines.push(
        `# ADB commands for ${osProfile.label} (API ${osProfile.apiLevel} · ${osProfile.originOsVersion}):`
      );
      lines.push('adb shell getconf PAGE_SIZE');
      lines.push('adb shell dumpsys deviceidle whitelist +io.github.iamwilmar.mhriseport');
      lines.push(
        'adb shell appops set io.github.iamwilmar.mhriseport MANAGE_EXTERNAL_STORAGE allow'
      );
      if (osProfile.apiLevel >= 35) {
        lines.push(`# Linker flags: ${osProfile.linkerFlags}`);
      }
    }
    return lines.join('\n');
  }, [enabledFlags, customName, includeOriginOsAdb, device.name, osProfile]);

  const copyText = (key: string, text: string) => {
    void navigator.clipboard.writeText(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 1500);
  };

  const sectionFlags: RuntimeOptionFlag[] = useMemo(() => {
    if (section === 'dump' || section === 'originos') return [];
    return RUNTIME_FLAGS.filter((f) => f.category === section);
  }, [section]);

  const activeCountByCategory = (cat: RuntimeOptionFlag['category']) =>
    RUNTIME_FLAGS.filter((f) => f.category === cat && enabledFlags[f.name]).length;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* PPSSPP Left Settings Category Column */}
      <aside className="lg:col-span-3 bg-[#FFFFFF] border border-sky-200 rounded-xl overflow-hidden">
        <div className="px-4 py-3.5 bg-[#F4F9FF] border-b border-sky-200">
          <h1 className="font-display text-sm font-semibold text-[#0B1E38]">
            Game Settings & Dump
          </h1>
          <div className="text-[11px] text-slate-600 mt-0.5">{device.name}</div>
        </div>
        <nav className="p-2 space-y-1" aria-label="Settings categories">
          {SECTIONS.map((s) => {
            const active = section === s.id;
            const count =
              s.id === 'dump' || s.id === 'originos' ? null : activeCountByCategory(s.id);
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => setSection(s.id)}
                className={`w-full px-3 py-2.5 min-h-[44px] rounded-lg text-left transition-colors flex items-center justify-between gap-2 ${
                  active
                    ? 'bg-[#DDF0FF] text-sky-950 font-semibold border border-sky-300'
                    : 'text-slate-700 hover:bg-sky-50 border border-transparent'
                }`}
              >
                <div className="min-w-0">
                  <div className="text-sm truncate">{s.label}</div>
                  <div className="text-[11px] text-slate-500 font-normal truncate">{s.hint}</div>
                </div>
                {count !== null && count > 0 && (
                  <span className="font-mono text-xs text-sky-700 shrink-0">{count}</span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="p-3 border-t border-sky-200 bg-[#F4F9FF] space-y-2">
          <button
            type="button"
            onClick={applyRecommendedPreset}
            className="w-full px-3 py-2 min-h-[40px] text-xs font-medium rounded-lg border border-sky-300 bg-white hover:bg-sky-50 text-sky-900"
          >
            Apply {device.name} Preset
          </button>
          <button
            type="button"
            onClick={() => copyText('flags', provisioningScript)}
            className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 min-h-[40px] text-xs font-medium rounded-lg bg-sky-600 hover:bg-sky-700 text-white"
          >
            <Copy className="h-3.5 w-3.5" />
            <span>{copiedKey === 'flags' ? 'Copied Commands' : 'Copy Flag Commands'}</span>
          </button>
        </div>
      </aside>

      {/* PPSSPP Right Scrollable Setting Rows / Dump Inspector */}
      <section className="lg:col-span-9 space-y-5">
        {section === 'dump' && (
          <div className="bg-[#FFFFFF] border border-sky-200 rounded-xl overflow-hidden">
            <div className="px-6 py-4 bg-[#F4F9FF] border-b border-sky-200 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-base font-semibold text-[#0B1E38]">
                  DumpScanner Verification (<span className="font-mono">DumpScanner.java</span>)
                </h2>
                <p className="text-xs text-slate-600">
                  Checks Title ID <span className="font-mono">0x{GAME_CONSTANTS.APP_ID_HEX}</span>,
                  v16.0.1 Build ID, RomFS patch 015, and AOC indices.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => runPreset('valid-v16')}
                  className={`px-2.5 py-1.5 min-h-[36px] text-xs font-medium rounded-md border ${
                    scenario === 'valid-v16'
                      ? 'bg-sky-600 border-sky-600 text-white'
                      : 'bg-white border-sky-200 text-slate-700 hover:border-sky-300'
                  }`}
                >
                  Valid v16.0.1
                </button>
                <button
                  type="button"
                  onClick={() => runPreset('missing-update')}
                  className={`px-2.5 py-1.5 min-h-[36px] text-xs font-medium rounded-md border ${
                    scenario === 'missing-update'
                      ? 'bg-sky-600 border-sky-600 text-white'
                      : 'bg-white border-sky-200 text-slate-700 hover:border-sky-300'
                  }`}
                >
                  Missing Patch
                </button>
                <button
                  type="button"
                  onClick={() => runPreset('wrong-title')}
                  className={`px-2.5 py-1.5 min-h-[36px] text-xs font-medium rounded-md border ${
                    scenario === 'wrong-title'
                      ? 'bg-sky-600 border-sky-600 text-white'
                      : 'bg-white border-sky-200 text-slate-700 hover:border-sky-300'
                  }`}
                >
                  Wrong Title ID
                </button>
                <input
                  ref={folderInputRef}
                  type="file"
                  webkitdirectory=""
                  multiple
                  className="hidden"
                  onChange={(e) => void handleFolderPick(e.target.files)}
                />
                <input
                  ref={multiFileInputRef}
                  type="file"
                  multiple
                  className="hidden"
                  onChange={(e) => void handleFolderPick(e.target.files)}
                />
                <button
                  type="button"
                  onClick={() => folderInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] text-xs font-medium rounded-md border border-sky-300 bg-white hover:bg-sky-50 text-sky-900"
                >
                  <FolderOpen className="h-3.5 w-3.5" />
                  <span>Scan Folder</span>
                </button>
                <button
                  type="button"
                  onClick={() => multiFileInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] text-xs font-medium rounded-md border border-sky-300 bg-[#F4F9FF] hover:bg-sky-100 text-sky-900"
                  title="Fallback for Android 14–17 OEM browsers that restrict folder pickers"
                >
                  <span>Pick Files (Android)</span>
                </button>
              </div>
            </div>

            <div className="divide-y divide-sky-100">
              <div className="px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <div className="text-sm font-medium text-[#0B1E38]">ExeFS Verification</div>
                  <div className="text-xs font-mono text-slate-600 mt-0.5">
                    {report.exefsProblem ?? report.exefsPath ?? 'No ExeFS directory found.'}
                  </div>
                </div>
                {report.exefsPath && !report.exefsProblem ? (
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 shrink-0">
                    <CheckCircle2 className="h-4 w-4" />
                    Verified v16.0.1
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-rose-700 shrink-0">
                    <AlertCircle className="h-4 w-4" />
                    Failed
                  </span>
                )}
              </div>

              <div className="px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <div className="text-sm font-medium text-[#0B1E38]">
                    RomFS & Update 16.0.1 Marker
                  </div>
                  <div className="text-xs font-mono text-slate-600 mt-0.5">
                    {report.romfsProblem ?? report.romfsPath ?? 'No RomFS directory found.'}
                  </div>
                </div>
                {report.romfsPath && !report.romfsProblem ? (
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 shrink-0">
                    <CheckCircle2 className="h-4 w-4" />
                    patch_015.pak Present
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-rose-700 shrink-0">
                    <AlertCircle className="h-4 w-4" />
                    Missing Marker
                  </span>
                )}
              </div>

              <div className="px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <div className="text-sm font-medium text-[#0B1E38]">AOC / DLC Indices</div>
                  <div className="text-xs font-mono text-slate-600 mt-0.5">
                    {report.dlcIndices.length > 0
                      ? `Indices (tid - APP_ID - 0x1000): ${report.dlcIndices.join(', ')}`
                      : 'No DLC directories detected'}
                  </div>
                </div>
                <span className="font-mono text-xs font-semibold text-[#0B1E38] shrink-0 tabular-nums">
                  {report.dlcIndices.length} mounted
                </span>
              </div>

              <div className="px-6 py-4 bg-[#F8FBFF]">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-mono font-medium text-[#0B1E38]">
                    Generated &lt;datos&gt;/rutas.txt
                  </span>
                  <button
                    type="button"
                    onClick={() => copyText('rutas', report.rutasTxt)}
                    className="inline-flex items-center gap-1 text-xs font-medium text-sky-700 hover:text-sky-800"
                  >
                    <Copy className="h-3.5 w-3.5" />
                    <span>{copiedKey === 'rutas' ? 'Copied' : 'Copy rutas.txt'}</span>
                  </button>
                </div>
                <pre className="p-3 rounded-lg bg-white border border-sky-200 font-mono text-xs text-[#0B1E38] overflow-x-auto leading-relaxed">
                  {report.rutasTxt}
                </pre>
              </div>
            </div>
          </div>
        )}

        {section === 'originos' && (
          <div className="bg-[#FFFFFF] border border-sky-200 rounded-xl overflow-hidden">
            <div className="px-6 py-4 bg-[#F4F9FF] border-b border-sky-200 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-display text-base font-semibold text-[#0B1E38]">
                  {osProfile.label} (API {osProfile.apiLevel}) · {device.name} Compatibility
                </h2>
                <p className="text-xs text-slate-600">
                  {osProfile.originOsVersion} · {osProfile.pageSizeKb} KB pages ·{' '}
                  {osProfile.vulkanBaseline}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIncludeOriginOsAdb((v) => !v)}
                className={`px-3 py-1.5 min-h-[36px] text-xs font-medium rounded-md border ${
                  includeOriginOsAdb
                    ? 'bg-sky-600 border-sky-600 text-white'
                    : 'bg-white border-sky-200 text-slate-700'
                }`}
              >
                {includeOriginOsAdb ? 'ADB Commands Included' : 'Include ADB Commands'}
              </button>
            </div>

            <div className="px-6 py-3 bg-[#F8FBFF] border-b border-sky-100 grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <div>
                <div className="text-slate-600">Storage Policy</div>
                <div className="font-mono text-[#0B1E38] mt-0.5">{osProfile.storagePolicy}</div>
              </div>
              <div>
                <div className="text-slate-600">App Freezer &amp; Scheduler</div>
                <div className="font-mono text-[#0B1E38] mt-0.5">{osProfile.freezerPolicy}</div>
              </div>
              <div>
                <div className="text-slate-600">Linker / Page Alignment</div>
                <div className="font-mono text-sky-800 mt-0.5">{osProfile.linkerFlags}</div>
              </div>
            </div>

            <div className="divide-y divide-sky-100">
              {ORIGINOS_STABILITY_CHECKS.map((item) => (
                <div key={item.id} className="px-6 py-4 space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-sm font-medium text-[#0B1E38]">{item.title}</span>
                    <span className="font-mono text-xs text-sky-800">
                      {item.area} · API {item.minApi}+
                    </span>
                  </div>
                  <div className="text-xs font-mono text-emerald-800">{item.setting}</div>
                  <p className="text-xs text-slate-600 leading-relaxed">{item.reason}</p>
                </div>
              ))}
            </div>
          </div>
        )}

        {section !== 'dump' && section !== 'originos' && (
          <div className="bg-[#FFFFFF] border border-sky-200 rounded-xl overflow-hidden">
            <div className="px-6 py-4 bg-[#F4F9FF] border-b border-sky-200 flex items-center justify-between">
              <div>
                <h2 className="font-display text-base font-semibold text-[#0B1E38]">
                  {SECTIONS.find((s) => s.id === section)?.label}
                </h2>
                <p className="text-xs text-slate-600">
                  PPSSPP-style flat option rows creating empty marker files inside{' '}
                  <span className="font-mono">&lt;datos&gt;/</span>.
                </p>
              </div>
            </div>

            <div className="divide-y divide-sky-100">
              {sectionFlags.map((flag) => {
                const active = Boolean(enabledFlags[flag.name]);
                return (
                  <button
                    key={flag.name}
                    type="button"
                    onClick={() => toggleFlag(flag.name, flag.mutuallyExclusiveWith)}
                    className="w-full px-6 py-4 min-h-[56px] flex items-center justify-between gap-6 text-left hover:bg-sky-50/70 transition-colors"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2.5">
                        <span className="text-sm font-medium text-[#0B1E38]">{flag.summary}</span>
                        <span className="font-mono text-xs text-sky-800">{flag.name}</span>
                      </div>
                      <p className="mt-1 text-xs text-slate-600 leading-relaxed">{flag.detail}</p>
                      {flag.extraFileHint && (
                        <div className="mt-1 text-[11px] font-medium text-amber-800">
                          {flag.extraFileHint}
                        </div>
                      )}
                    </div>

                    <div
                      className={`px-3 py-1.5 rounded-md border text-xs font-mono font-semibold shrink-0 transition-colors ${
                        active
                          ? 'bg-sky-600 border-sky-600 text-white'
                          : 'bg-[#F4F9FF] border-sky-200 text-slate-600'
                      }`}
                    >
                      {active ? 'ON' : 'OFF'}
                    </div>
                  </button>
                );
              })}

              {section === 'input' && enabledFlags.sin_teclado && (
                <div className="px-6 py-4 bg-[#F8FBFF] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <label htmlFor="nombre-txt-input" className="text-xs font-mono text-[#0B1E38]">
                    nombre.txt default name
                  </label>
                  <input
                    id="nombre-txt-input"
                    type="text"
                    value={customName}
                    onChange={(e) => setCustomName(e.target.value)}
                    className="px-3 py-1.5 text-xs font-mono rounded-md bg-white border border-sky-300 text-[#0B1E38] focus:outline-none focus:border-sky-600"
                  />
                </div>
              )}
            </div>
          </div>
        )}

        <div className="bg-[#FFFFFF] border border-sky-200 rounded-xl p-4">
          <div className="flex items-center justify-between text-xs font-mono text-slate-600 mb-2">
            <span className="inline-flex items-center gap-1.5">
              <Terminal className="h-3.5 w-3.5 text-sky-700" />
              <span>&lt;datos&gt;/ Provisioning Commands ({device.name})</span>
            </span>
          </div>
          <pre className="p-3 rounded-lg bg-[#F2F8FF] border border-sky-200 font-mono text-xs text-[#0B1E38] overflow-x-auto leading-relaxed">
            {provisioningScript}
          </pre>
        </div>
      </section>
    </div>
  );
}
