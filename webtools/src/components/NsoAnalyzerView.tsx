import { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  Search,
  Upload,
} from 'lucide-react';
import {
  buildSyntheticNsoBuffer,
  generateScopeMarkdown,
  MHRISE_TARGET_BUILD_ID,
  parseNsoBinary,
} from '../lib/nsoParser';
import type { NsoAnalysisResult, PatchSiteMatch } from '../types/recomp';

type NsoSection = 'segments' | 'patches' | 'plt-nvn';

function formatBytes(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  if (bytes >= 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${bytes} B`;
}

export function NsoAnalyzerView() {
  const [section, setSection] = useState<NsoSection>('segments');
  const [result, setResult] = useState<NsoAnalysisResult>(() =>
    parseNsoBinary(buildSyntheticNsoBuffer('mhrise-main'), 'main (synthetic sample)', 'synthetic-sample')
  );
  const [patchFilter, setPatchFilter] = useState<'all' | PatchSiteMatch['kind']>('all');
  const [nvnSearch, setNvnSearch] = useState('');
  const [isDragging, setIsDragging] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleFile = async (file: File) => {
    const buffer = await file.arrayBuffer();
    const parsed = parseNsoBinary(buffer, file.name, 'uploaded-binary');
    setResult(parsed);
    setPatchFilter('all');
  };

  const loadSample = (variant: 'mhrise-main' | 'subsdk0') => {
    const buf = buildSyntheticNsoBuffer(variant);
    const label = variant === 'mhrise-main' ? 'main (synthetic sample)' : 'subsdk0 (synthetic sample)';
    setResult(parseNsoBinary(buf, label, 'synthetic-sample'));
    setPatchFilter('all');
  };

  const filteredPatches = useMemo(() => {
    if (patchFilter === 'all') return result.patchSites;
    return result.patchSites.filter((p) => p.kind === patchFilter);
  }, [result.patchSites, patchFilter]);

  const filteredNvn = useMemo(() => {
    const q = nvnSearch.trim().toLowerCase();
    if (!q) return result.nvnNames;
    return result.nvnNames.filter((n) => n.toLowerCase().includes(q));
  }, [result.nvnNames, nvnSearch]);

  const totalPatchCount = useMemo(
    () => Object.values(result.patchCounts).reduce((a, b) => a + b, 0),
    [result.patchCounts]
  );

  const downloadScope = () => {
    const md = generateScopeMarkdown(result);
    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'SCOPE.md';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* PPSSPP Left Category & Binary Controls Rail */}
      <aside className="lg:col-span-3 space-y-4">
        <div className="bg-[#FFFFFF] border border-sky-200 rounded-xl overflow-hidden">
          <div className="px-4 py-3.5 bg-[#F4F9FF] border-b border-sky-200">
            <h1 className="font-display text-sm font-semibold text-[#0B1E38]">
              NSO0 & ARM64 Loader
            </h1>
          </div>

          <nav className="p-2 space-y-1" aria-label="NSO analyzer sections">
            {[
              {
                id: 'segments' as const,
                label: 'Header & Segments',
                hint: `${result.segments.length} segments · LZ4`,
              },
              {
                id: 'patches' as const,
                label: 'ARM64 Patch Sites',
                hint: `${totalPatchCount} svc / tls / timer sites`,
              },
              {
                id: 'plt-nvn' as const,
                label: 'PLT & NVN Symbols',
                hint: `${result.pltEntries.length} PLT · ${result.nvnNames.length} NVN`,
              },
            ].map((item) => {
              const active = section === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setSection(item.id)}
                  className={`w-full px-3 py-2.5 min-h-[44px] rounded-lg text-left transition-colors ${
                    active
                      ? 'bg-[#DDF0FF] text-sky-950 font-semibold border border-sky-300'
                      : 'text-slate-700 hover:bg-sky-50 border border-transparent'
                  }`}
                >
                  <div className="text-sm">{item.label}</div>
                  <div className="text-[11px] text-slate-500 font-normal">{item.hint}</div>
                </button>
              );
            })}
          </nav>

          <div className="p-3 border-t border-sky-200 bg-[#F4F9FF] space-y-2">
            <input
              ref={fileInputRef}
              type="file"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) void handleFile(file);
              }}
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 min-h-[44px] text-xs font-medium rounded-lg bg-sky-600 hover:bg-sky-700 text-white"
            >
              <Upload className="h-3.5 w-3.5" />
              <span>Load NSO0 Binary</span>
            </button>
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() => loadSample('mhrise-main')}
                className="px-2 py-1.5 min-h-[36px] text-[11px] font-medium rounded-md border border-sky-200 bg-white hover:bg-sky-50 text-slate-700"
              >
                Sample main
              </button>
              <button
                type="button"
                onClick={() => loadSample('subsdk0')}
                className="px-2 py-1.5 min-h-[36px] text-[11px] font-medium rounded-md border border-sky-200 bg-white hover:bg-sky-50 text-slate-700"
              >
                Sample subsdk0
              </button>
            </div>
            <button
              type="button"
              onClick={downloadScope}
              disabled={!result.magicValid}
              className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 min-h-[40px] text-xs font-medium rounded-lg border border-sky-300 bg-white hover:bg-sky-50 disabled:opacity-50 text-sky-900"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Export SCOPE.md</span>
            </button>
          </div>
        </div>

        {/* Binary Quick Status */}
        {result.magicValid && (
          <div className="bg-[#FFFFFF] border border-sky-200 rounded-xl overflow-hidden">
            <div className="px-4 py-3 bg-[#F4F9FF] border-b border-sky-200 text-xs font-semibold text-[#0B1E38]">
              Loaded Binary Summary
            </div>
            <dl className="divide-y divide-sky-100 text-xs">
              <div className="px-4 py-2.5 flex justify-between gap-2">
                <dt className="text-slate-600">File</dt>
                <dd className="font-mono text-[#0B1E38] truncate">{result.fileName}</dd>
              </div>
              <div className="px-4 py-2.5 flex justify-between gap-2">
                <dt className="text-slate-600">Footprint</dt>
                <dd className="font-mono text-[#0B1E38] tabular-nums">
                  {formatBytes(result.totalImageSize)}
                </dd>
              </div>
              <div className="px-4 py-2.5 flex justify-between gap-2">
                <dt className="text-slate-600">.bss</dt>
                <dd className="font-mono text-[#0B1E38] tabular-nums">
                  {formatBytes(result.bssSize)}
                </dd>
              </div>
              <div className="px-4 py-2.5 flex justify-between gap-2">
                <dt className="text-slate-600">MOD0</dt>
                <dd className="font-mono text-[#0B1E38]">
                  {result.mod0Valid ? 'Valid' : 'Absent'}
                </dd>
              </div>
            </dl>
          </div>
        )}
      </aside>

      {/* PPSSPP Right Main Content Panel */}
      <section className="lg:col-span-9 space-y-5">
        {/* Drop zone strip */}
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setIsDragging(false);
            const file = e.dataTransfer.files?.[0];
            if (file) void handleFile(file);
          }}
          className={`border border-dashed rounded-xl px-5 py-3.5 transition-colors flex flex-wrap items-center justify-between gap-3 ${
            isDragging ? 'border-sky-600 bg-sky-100' : 'border-sky-300 bg-[#FFFFFF]'
          }`}
        >
          <div className="text-xs text-slate-700">
            Drop an extracted Switch NSO (<span className="font-mono text-sky-800">main</span>,{' '}
            <span className="font-mono text-sky-800">subsdk*</span>,{' '}
            <span className="font-mono text-sky-800">sdk</span>) anywhere here to decompress LZ4
            segments and scan ARM64 instructions locally.
          </div>
          {result.magicValid ? (
            <span
              className={`inline-flex items-center gap-1.5 text-xs font-medium ${
                result.isTargetBuildId ? 'text-emerald-700' : 'text-amber-700'
              }`}
            >
              <CheckCircle2 className="h-3.5 w-3.5" />
              {result.isTargetBuildId
                ? 'v16.0.1 Build ID Verified'
                : `Build ${result.buildId.slice(0, 12)}…`}
            </span>
          ) : null}
        </div>

        {result.error && (
          <div className="flex items-start gap-2.5 p-3.5 rounded-xl bg-amber-50 border border-amber-300 text-xs text-amber-900">
            <AlertTriangle className="h-4 w-4 text-amber-700 shrink-0 mt-0.5" />
            <span>{result.error}</span>
          </div>
        )}

        {result.magicValid && section === 'segments' && (
          <div className="bg-[#FFFFFF] border border-sky-200 rounded-xl overflow-hidden">
            <div className="px-6 py-4 bg-[#F4F9FF] border-b border-sky-200 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-display text-base font-semibold text-[#0B1E38]">
                  NSO0 Header & Decompressed Segments
                </h2>
                <div className="mt-0.5 font-mono text-[11px] text-slate-600">
                  Build ID: {result.buildId} (Target: {MHRISE_TARGET_BUILD_ID.slice(0, 16)}…)
                </div>
              </div>
              <span className="font-mono text-xs text-slate-600">
                Flags {result.flagsHex} · {result.dynamicTags.length} .dynamic tags
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-[#F2F8FF] text-xs text-slate-600 border-b border-sky-200">
                  <tr>
                    <th className="py-2.5 px-6 font-medium">Segment</th>
                    <th className="py-2.5 px-4 font-medium text-right">Mem Offset</th>
                    <th className="py-2.5 px-4 font-medium text-right">File Offset</th>
                    <th className="py-2.5 px-4 font-medium text-right">Compressed</th>
                    <th className="py-2.5 px-4 font-medium text-right">Decompressed</th>
                    <th className="py-2.5 px-6 font-medium">Encoding</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-sky-100">
                  {result.segments.map((seg) => (
                    <tr key={seg.name} className="hover:bg-sky-50/70">
                      <td className="py-3 px-6 font-mono font-medium text-[#0B1E38]">
                        {seg.name}
                      </td>
                      <td className="py-3 px-4 font-mono text-xs text-slate-700 text-right">
                        0x{seg.memOffset.toString(16).padStart(8, '0')}
                      </td>
                      <td className="py-3 px-4 font-mono text-xs text-slate-500 text-right">
                        0x{seg.fileOffset.toString(16).padStart(6, '0')}
                      </td>
                      <td className="py-3 px-4 font-mono text-xs text-slate-700 text-right">
                        {formatBytes(seg.compressedSize)}
                      </td>
                      <td className="py-3 px-4 font-mono text-xs text-[#0B1E38] text-right">
                        {formatBytes(seg.decompressedSize)}
                      </td>
                      <td className="py-3 px-6 text-xs text-slate-700">
                        {seg.isCompressed ? 'LZ4 Raw Block' : 'Uncompressed'}
                        {seg.isHashChecked ? ' · SHA-256 Verified' : ''}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {result.magicValid && section === 'patches' && (
          <div className="bg-[#FFFFFF] border border-sky-200 rounded-xl overflow-hidden">
            <div className="px-6 py-4 bg-[#F4F9FF] border-b border-sky-200 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-display text-base font-semibold text-[#0B1E38]">
                  ARM64 Horizon-to-Android Patch Sites ({totalPatchCount})
                </h2>
                <p className="text-xs text-slate-600">
                  Scanned in <span className="font-mono">.text</span> using{' '}
                  <span className="font-mono">tools/nso.py</span> bitmasks.
                </p>
              </div>
              {Object.keys(result.svcNumbers).length > 0 && (
                <div className="text-xs font-mono text-slate-700">
                  SVCs:{' '}
                  {Object.entries(result.svcNumbers)
                    .map(([svc, cnt]) => `${svc}×${cnt}`)
                    .join(' · ')}
                </div>
              )}
            </div>

            <div className="px-6 py-3 border-b border-sky-100 flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => setPatchFilter('all')}
                className={`px-2.5 py-1 text-xs font-medium rounded-md border transition-colors ${
                  patchFilter === 'all'
                    ? 'bg-sky-600 border-sky-600 text-white'
                    : 'bg-[#F4F9FF] border-sky-200 text-slate-700 hover:border-sky-300'
                }`}
              >
                All ({totalPatchCount})
              </button>
              {(Object.keys(result.patchCounts) as PatchSiteMatch['kind'][]).map((kind) => (
                <button
                  key={kind}
                  type="button"
                  onClick={() => setPatchFilter(kind)}
                  className={`px-2.5 py-1 text-xs font-mono rounded-md border transition-colors ${
                    patchFilter === kind
                      ? 'bg-sky-600 border-sky-600 text-white'
                      : 'bg-[#F4F9FF] border-sky-200 text-slate-700 hover:border-sky-300'
                  }`}
                >
                  {kind} ({result.patchCounts[kind]})
                </button>
              ))}
            </div>

            <div className="overflow-x-auto">
              {filteredPatches.length === 0 ? (
                <div className="p-6 text-center text-sm text-slate-600">
                  No instructions matching <span className="font-mono">{patchFilter}</span>.
                </div>
              ) : (
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#F2F8FF] text-slate-600 border-b border-sky-200">
                    <tr>
                      <th className="py-2.5 px-4 font-medium">PC Offset</th>
                      <th className="py-2.5 px-4 font-medium">Instruction</th>
                      <th className="py-2.5 px-4 font-medium">Opcode</th>
                      <th className="py-2.5 px-4 font-medium">Reg / Imm</th>
                      <th className="py-2.5 px-4 font-medium">Runtime Patch Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-sky-100">
                    {filteredPatches.slice(0, 120).map((p) => (
                      <tr key={p.id} className="hover:bg-sky-50/70">
                        <td className="py-2 px-4 font-mono font-medium text-sky-700">
                          0x{p.offset.toString(16).padStart(8, '0')}
                        </td>
                        <td className="py-2 px-4 font-mono font-medium text-[#0B1E38]">
                          {p.kind}
                        </td>
                        <td className="py-2 px-4 font-mono text-slate-600">{p.instructionHex}</td>
                        <td className="py-2 px-4 font-mono text-amber-700">{p.registerOrImm}</td>
                        <td className="py-2 px-4 text-slate-700">{p.androidPatchNote}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        )}

        {result.magicValid && section === 'plt-nvn' && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <div className="bg-[#FFFFFF] border border-sky-200 rounded-xl overflow-hidden">
              <div className="px-5 py-3.5 bg-[#F4F9FF] border-b border-sky-200 flex items-center justify-between">
                <h2 className="font-display text-sm font-semibold text-[#0B1E38]">
                  PLT Stubs ({result.pltEntries.length})
                </h2>
                <span className="text-[11px] font-mono text-slate-600">adrp / ldr / br</span>
              </div>
              <div className="max-h-80 overflow-y-auto divide-y divide-sky-100">
                {result.pltEntries.length === 0 ? (
                  <div className="p-4 text-xs text-slate-600">No PLT stubs detected.</div>
                ) : (
                  result.pltEntries.map((plt, i) => (
                    <div
                      key={`${plt.pc}-${i}`}
                      className="px-5 py-2.5 flex items-center justify-between text-xs font-mono"
                    >
                      <span className="text-sky-700 font-medium">
                        0x{plt.pc.toString(16).padStart(8, '0')}
                      </span>
                      <span className="text-slate-600">→ GOT 0x{plt.gotSlot.toString(16)}</span>
                    </div>
                  ))
                )}
              </div>
            </div>

            <div className="bg-[#FFFFFF] border border-sky-200 rounded-xl overflow-hidden">
              <div className="px-5 py-3 bg-[#F4F9FF] border-b border-sky-200 flex items-center justify-between gap-2">
                <h2 className="font-display text-sm font-semibold text-[#0B1E38]">
                  NVN Strings ({result.nvnNames.length})
                </h2>
                <div className="relative w-40">
                  <Search className="h-3.5 w-3.5 text-slate-500 absolute left-2.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={nvnSearch}
                    onChange={(e) => setNvnSearch(e.target.value)}
                    placeholder="Filter nvn*"
                    className="w-full pl-8 pr-2 py-1 text-xs rounded-md bg-white border border-sky-200 text-[#0B1E38] focus:outline-none focus:border-sky-500"
                  />
                </div>
              </div>
              <div className="max-h-80 overflow-y-auto divide-y divide-sky-100">
                {filteredNvn.length === 0 ? (
                  <div className="p-4 text-xs text-slate-600">No matching NVN strings.</div>
                ) : (
                  filteredNvn.map((name) => (
                    <div key={name} className="px-5 py-2.5 text-xs font-mono text-[#0B1E38]">
                      {name}
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
