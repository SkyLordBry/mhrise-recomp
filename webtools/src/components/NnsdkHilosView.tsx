import { useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import { NNSDK_MODULES, SAMPLE_HILOS_LOG } from '../data/recompCatalog';
import { parseHilosLog } from '../lib/hilosParser';
import type { NnsdkModuleEntry } from '../types/recomp';

type SystemSection = 'hilos' | 'modules';

const NNSDK_CATEGORIES: Array<'All' | NnsdkModuleEntry['category']> = [
  'All',
  'Core OS & Memory',
  'Filesystem & DLC',
  'Graphics & Display',
  'Input & UI',
  'Audio & Video',
  'Network & Platform',
  'C++ Runtime & Libc',
];

export function NnsdkHilosView() {
  const [section, setSection] = useState<SystemSection>('modules');
  const [category, setCategory] = useState<'All' | NnsdkModuleEntry['category']>('All');
  const [moduleQuery, setModuleQuery] = useState('');
  const [hilosText, setHilosText] = useState(SAMPLE_HILOS_LOG);
  const [threadFilter, setThreadFilter] = useState('');

  const filteredModules = useMemo(() => {
    const q = moduleQuery.trim().toLowerCase();
    return NNSDK_MODULES.filter((m) => {
      if (category !== 'All' && m.category !== category) return false;
      if (!q) return true;
      return (
        m.file.toLowerCase().includes(q) ||
        m.namespace.toLowerCase().includes(q) ||
        m.purpose.toLowerCase().includes(q)
      );
    });
  }, [category, moduleQuery]);

  const totalLoc = useMemo(
    () => filteredModules.reduce((sum, m) => sum + m.lines, 0),
    [filteredModules]
  );

  const threadSnapshots = useMemo(
    () => parseHilosLog(hilosText, threadFilter),
    [hilosText, threadFilter]
  );

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* PPSSPP Left System Category Rail */}
      <aside className="lg:col-span-3 bg-[#FFFFFF] border border-sky-200 rounded-xl overflow-hidden">
        <div className="px-4 py-3.5 bg-[#F4F9FF] border-b border-sky-200">
          <h1 className="font-display text-sm font-semibold text-[#0B1E38]">
            System & NNSDK HLE
          </h1>
        </div>
        <nav className="p-2 space-y-1" aria-label="System HLE sections">
          <button
            type="button"
            onClick={() => setSection('modules')}
            className={`w-full px-3 py-2.5 min-h-[44px] rounded-lg text-left transition-colors ${
              section === 'modules'
                ? 'bg-[#DDF0FF] text-sky-950 font-semibold border border-sky-300'
                : 'text-slate-700 hover:bg-sky-50 border border-transparent'
            }`}
          >
            <div className="text-sm">libnnsdk.so Modules</div>
            <div className="text-[11px] text-slate-500 font-normal">
              45 C++ modules · 13,198 LOC
            </div>
          </button>
          <button
            type="button"
            onClick={() => setSection('hilos')}
            className={`w-full px-3 py-2.5 min-h-[44px] rounded-lg text-left transition-colors ${
              section === 'hilos'
                ? 'bg-[#DDF0FF] text-sky-950 font-semibold border border-sky-300'
                : 'text-slate-700 hover:bg-sky-50 border border-transparent'
            }`}
          >
            <div className="text-sm">Thread Watchdog (hilos)</div>
            <div className="text-[11px] text-slate-500 font-normal">
              {threadSnapshots.length} active thread snapshots
            </div>
          </button>
        </nav>

        {section === 'modules' && (
          <div className="p-2 border-t border-sky-200 bg-[#F4F9FF] space-y-1">
            <div className="px-2 py-1 text-[11px] font-medium text-slate-600">
              Subsystem Filter
            </div>
            {NNSDK_CATEGORIES.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategory(cat)}
                className={`w-full px-2.5 py-2 min-h-[36px] rounded-md text-left text-xs transition-colors ${
                  category === cat
                    ? 'bg-sky-600 text-white font-medium'
                    : 'text-slate-700 hover:bg-sky-100'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        )}
      </aside>

      {/* PPSSPP Right Panel */}
      <section className="lg:col-span-9">
        {section === 'modules' ? (
          <div className="bg-[#FFFFFF] border border-sky-200 rounded-xl overflow-hidden">
            <div className="px-6 py-4 bg-[#F4F9FF] border-b border-sky-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-base font-semibold text-[#0B1E38]">
                  Clean-Room <span className="font-mono">libnnsdk.so</span> Inventory (
                  {filteredModules.length} modules)
                </h2>
                <p className="text-xs text-slate-600 mt-0.5">
                  <span className="font-mono font-medium text-[#0B1E38] tabular-nums">
                    {totalLoc.toLocaleString()}
                  </span>{' '}
                  lines of C++ under <span className="font-mono">runtime/src/nnsdk/</span>.
                </p>
              </div>
              <div className="relative w-full sm:w-60">
                <Search className="h-3.5 w-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={moduleQuery}
                  onChange={(e) => setModuleQuery(e.target.value)}
                  placeholder="Search module or nn::..."
                  className="w-full pl-8 pr-3 py-1.5 text-xs rounded-lg bg-white border border-sky-200 text-[#0B1E38] placeholder:text-slate-500 focus:outline-none focus:border-sky-500"
                />
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#F2F8FF] text-slate-600 border-b border-sky-200">
                  <tr>
                    <th className="py-2.5 px-4 font-medium">File</th>
                    <th className="py-2.5 px-4 font-medium">Namespace</th>
                    <th className="py-2.5 px-4 font-medium">Subsystem</th>
                    <th className="py-2.5 px-4 font-medium text-right">LOC</th>
                    <th className="py-2.5 px-4 font-medium">HLE Implementation Scope</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-sky-100">
                  {filteredModules.map((mod) => (
                    <tr key={mod.file} className="hover:bg-sky-50/70">
                      <td className="py-2.5 px-4 font-mono font-medium text-sky-800 whitespace-nowrap">
                        {mod.file}
                      </td>
                      <td className="py-2.5 px-4 font-mono text-[#0B1E38] whitespace-nowrap">
                        {mod.namespace}
                      </td>
                      <td className="py-2.5 px-4 text-slate-600 whitespace-nowrap">
                        {mod.category}
                      </td>
                      <td className="py-2.5 px-4 font-mono text-[#0B1E38] text-right tabular-nums">
                        {mod.lines}
                      </td>
                      <td className="py-2.5 px-4 text-slate-700">{mod.purpose}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ) : (
          <div className="bg-[#FFFFFF] border border-sky-200 rounded-xl overflow-hidden">
            <div className="px-6 py-4 bg-[#F4F9FF] border-b border-sky-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-base font-semibold text-[#0B1E38]">
                  Watchdog Thread Snapshot Analyzer (<span className="font-mono">tools/hilos.py</span>)
                </h2>
                <p className="text-xs text-slate-600">
                  Deduplicates <span className="font-mono">&lt;datos&gt;/hilos</span> blocks by TID.
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <input
                  type="text"
                  value={threadFilter}
                  onChange={(e) => setThreadFilter(e.target.value)}
                  placeholder="Filter thread name..."
                  className="px-3 py-1.5 text-xs rounded-lg bg-white border border-sky-200 text-[#0B1E38] placeholder:text-slate-500 focus:outline-none focus:border-sky-500"
                />
                <button
                  type="button"
                  onClick={() => {
                    setHilosText(SAMPLE_HILOS_LOG);
                    setThreadFilter('');
                  }}
                  className="px-3 py-1.5 text-xs font-medium rounded-lg border border-sky-300 bg-white hover:bg-sky-50 text-sky-900 whitespace-nowrap"
                >
                  Load Sample
                </button>
              </div>
            </div>

            <div className="p-5 grid grid-cols-1 md:grid-cols-12 gap-5">
              <div className="md:col-span-5">
                <label
                  htmlFor="hilos-raw-input"
                  className="block text-xs font-medium text-slate-600 mb-2"
                >
                  Raw Watchdog Log Input
                </label>
                <textarea
                  id="hilos-raw-input"
                  value={hilosText}
                  onChange={(e) => setHilosText(e.target.value)}
                  rows={12}
                  spellCheck={false}
                  className="w-full p-3 rounded-lg bg-[#F2F8FF] border border-sky-200 font-mono text-xs text-[#0B1E38] focus:outline-none focus:border-sky-500 leading-relaxed"
                />
              </div>

              <div className="md:col-span-7">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-medium text-slate-600">
                    Latest Thread Snapshots ({threadSnapshots.length})
                  </span>
                </div>
                <div className="border border-sky-200 rounded-lg overflow-x-auto bg-[#F8FBFF]">
                  {threadSnapshots.length === 0 ? (
                    <div className="p-6 text-center text-xs text-slate-600">
                      No matching <span className="font-mono">hilo &apos;name&apos; (tid N)</span>{' '}
                      blocks found.
                    </div>
                  ) : (
                    <table className="w-full text-left text-xs">
                      <thead className="bg-[#F2F8FF] text-slate-600 border-b border-sky-200">
                        <tr>
                          <th className="py-2.5 px-3 font-medium">Thread</th>
                          <th className="py-2.5 px-3 font-medium text-right">TID</th>
                          <th className="py-2.5 px-3 font-medium">PC / LR</th>
                          <th className="py-2.5 px-3 font-medium">x29 Stack Chain</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-sky-100">
                        {threadSnapshots.map((t) => (
                          <tr key={t.tid} className="hover:bg-sky-50/70 align-top">
                            <td className="py-2.5 px-3 font-mono font-medium text-sky-800 whitespace-nowrap">
                              {t.name}
                            </td>
                            <td className="py-2.5 px-3 font-mono text-slate-600 text-right tabular-nums">
                              {t.tid}
                            </td>
                            <td className="py-2.5 px-3 font-mono text-[11px] text-[#0B1E38]">
                              <div>pc {t.pc}</div>
                              <div className="text-slate-600">lr {t.lr}</div>
                            </td>
                            <td className="py-2.5 px-3 font-mono text-[11px] text-slate-700">
                              {t.frames.length > 0 ? t.frames.join(' < ') : '—'}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
