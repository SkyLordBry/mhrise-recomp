import { useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import { NVN_PROCS_CATALOG, SHADER_PATCHES } from '../data/recompCatalog';
import type { NvnProcEntry, TargetDeviceId } from '../types/recomp';

interface NvnShaderViewProps {
  deviceId: TargetDeviceId;
}

type GraphicsSection = 'options' | 'patches' | 'procs';
type DriverPreset = 'adreno740-stock' | 'adreno740-turnip' | 'adreno650-stock';

const CATEGORIES: Array<'All' | NvnProcEntry['category']> = [
  'All',
  'Device',
  'Queue',
  'CommandBuffer',
  'Window',
  'Texture & Sampler',
  'Memory & Buffer',
  'Program & Shader',
  'Sync',
];

export function NvnShaderView({ deviceId }: NvnShaderViewProps) {
  const [section, setSection] = useState<GraphicsSection>('options');
  const [driverPreset, setDriverPreset] = useState<DriverPreset>(
    deviceId === 'iqoo-neo9-sd8g2' ? 'adreno740-stock' : 'adreno650-stock'
  );
  const [selectedPatchId, setSelectedPatchId] = useState(SHADER_PATCHES[0].id);
  const [category, setCategory] = useState<'All' | NvnProcEntry['category']>('All');
  const [query, setQuery] = useState('');

  const [bindlessArrays, setBindlessArrays] = useState(true);
  const [nonUniformIndexing, setNonUniformIndexing] = useState(
    deviceId === 'iqoo-neo9-sd8g2'
  );
  const [sharedToLocal, setSharedToLocal] = useState(true);
  const [spirvOpt, setSpirvOpt] = useState(true);
  const [brokenUnreachable, setBrokenUnreachable] = useState(true);
  const [brokenShuffle, setBrokenShuffle] = useState(true);
  const [dlss5Level, setDlss5Level] = useState<'off' | 'subtle' | 'balanced'>('subtle');

  const applyDriverPreset = (preset: DriverPreset) => {
    setDriverPreset(preset);
    if (preset === 'adreno740-stock') {
      setBindlessArrays(true);
      setNonUniformIndexing(true);
      setSharedToLocal(true);
      setSpirvOpt(true);
      setBrokenUnreachable(true);
      setBrokenShuffle(true);
    } else if (preset === 'adreno740-turnip') {
      setBindlessArrays(true);
      setNonUniformIndexing(true);
      setSharedToLocal(true);
      setSpirvOpt(false);
      setBrokenUnreachable(false);
      setBrokenShuffle(false);
    } else {
      setBindlessArrays(true);
      setNonUniformIndexing(false);
      setSharedToLocal(true);
      setSpirvOpt(true);
      setBrokenUnreachable(true);
      setBrokenShuffle(true);
    }
  };

  const activePatch =
    SHADER_PATCHES.find((p) => p.id === selectedPatchId) ?? SHADER_PATCHES[0];

  const filteredProcs = useMemo(() => {
    const q = query.trim().toLowerCase();
    return NVN_PROCS_CATALOG.filter((p) => {
      if (category !== 'All' && p.category !== category) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.module.toLowerCase().includes(q) ||
        p.notes.toLowerCase().includes(q)
      );
    });
  }, [category, query]);

  const shaderRisks = useMemo(() => {
    const issues: string[] = [];
    if (!bindlessArrays) {
      issues.push(
        'Direct lighting decals (c9) and reflection probes (c6) truncate to 1 texture descriptor.'
      );
    }
    if (driverPreset !== 'adreno740-turnip') {
      if (!brokenUnreachable) {
        issues.push(
          'Qualcomm proprietary driver mis-optimizes OpUnreachable after BRX jump in face skinning (793657b4) → NaN invisible hunter head.'
        );
      }
      if (!sharedToLocal || !spirvOpt) {
        issues.push(
          'Per-invocation Workgroup spills (tid*28 + k) inside structured gotos zero out skinning weights on Qualcomm drivers.'
        );
      }
      if (!brokenShuffle) {
        issues.push(
          'Warp atomic compute shaders (f9dd15e2e79505d8, 6c483f3226c7c07b) fail dynamic-index OpGroupNonUniformShuffle.'
        );
      }
    }
    return issues;
  }, [bindlessArrays, sharedToLocal, spirvOpt, brokenUnreachable, brokenShuffle, driverPreset]);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* PPSSPP Left Graphics Category Column */}
      <aside className="lg:col-span-3 bg-[#FFFFFF] border border-sky-200 rounded-xl overflow-hidden">
        <div className="px-4 py-3.5 bg-[#F4F9FF] border-b border-sky-200">
          <h1 className="font-display text-sm font-semibold text-[#0B1E38]">
            Graphics & NVN Backend
          </h1>
        </div>
        <nav className="p-2 space-y-1" aria-label="Graphics sections">
          {[
            { id: 'options' as const, label: 'Shader Recompiler', hint: 'nvnshader::Options' },
            { id: 'patches' as const, label: 'Adreno Patches', hint: '6 Eden & SPIR-V fixes' },
            {
              id: 'procs' as const,
              label: 'NVN → Vulkan Procs',
              hint: `${NVN_PROCS_CATALOG.length} registered APIs`,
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

        <div className="p-4 border-t border-sky-200 bg-[#F4F9FF] space-y-2 text-xs">
          <div className="flex justify-between">
            <span className="text-slate-600">Target GPU</span>
            <span className="font-mono text-[#0B1E38]">
              {driverPreset === 'adreno650-stock' ? 'Adreno 650' : 'Adreno 740'}
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-600">Vulkan</span>
            <span className="font-mono text-[#0B1E38]">
              {driverPreset === 'adreno650-stock' ? '1.1' : '1.3'}
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-600">NonUniform</span>
            <span className="font-mono text-[#0B1E38]">
              {nonUniformIndexing ? 'Hardware' : 'Emulated'}
            </span>
          </div>
        </div>
      </aside>

      {/* PPSSPP Right Panel */}
      <section className="lg:col-span-9 space-y-5">
        {section === 'options' && (
          <div className="bg-[#FFFFFF] border border-sky-200 rounded-xl overflow-hidden">
            <div className="px-6 py-4 bg-[#F4F9FF] border-b border-sky-200 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-base font-semibold text-[#0B1E38]">
                  Eden Maxwell → SPIR-V Options (<span className="font-mono">nvn_shader.h</span>)
                </h2>
                <p className="text-xs text-slate-600">
                  Select a Vulkan driver profile or toggle flags individually.
                </p>
              </div>
              <span
                className={`text-xs font-semibold ${
                  shaderRisks.length === 0 ? 'text-emerald-700' : 'text-amber-700'
                }`}
              >
                {shaderRisks.length === 0
                  ? 'Stable Configuration'
                  : `${shaderRisks.length} Regression(s)`}
              </span>
            </div>

            {/* Driver Preset Strip */}
            <div className="px-6 py-3 bg-[#F8FBFF] border-b border-sky-100 flex flex-wrap gap-2">
              {[
                { id: 'adreno740-stock' as const, label: 'Adreno 740 · OriginOS Stock' },
                { id: 'adreno740-turnip' as const, label: 'Adreno 740 · Mesa Turnip' },
                { id: 'adreno650-stock' as const, label: 'Adreno 650 · SD865 Stock' },
              ].map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => applyDriverPreset(p.id)}
                  className={`px-3 py-1.5 min-h-[36px] text-xs font-medium rounded-md border transition-colors ${
                    driverPreset === p.id
                      ? 'bg-sky-600 border-sky-600 text-white'
                      : 'bg-white border-sky-200 text-slate-700 hover:border-sky-300'
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>

            <div className="divide-y divide-sky-100">
              {[
                {
                  key: 'bindless_arrays',
                  title: 'Bindless Cbuf Texture Arrays (Set 1)',
                  desc: 'Promotes dynamic decal (c9) & reflection probe (c6) descriptors up to 64 KB.',
                  active: bindlessArrays,
                  toggle: () => setBindlessArrays((v) => !v),
                },
                {
                  key: 'nonuniform_indexing',
                  title: 'shaderSampledImageArrayNonUniformIndexing',
                  desc: 'Hardware non-uniform descriptor indexing supported natively on Adreno 740.',
                  active: nonUniformIndexing,
                  toggle: () => setNonUniformIndexing((v) => !v),
                },
                {
                  key: 'broken_unreachable',
                  title: 'Qualcomm OpUnreachable → OpReturn',
                  desc: 'Required on OriginOS stock Qualcomm driver so BRX switches do not poison face skinning.',
                  active: brokenUnreachable,
                  toggle: () => setBrokenUnreachable((v) => !v),
                },
                {
                  key: 'shared_to_local',
                  title: 'Promote Per-Invocation Workgroup Spill',
                  desc: 'Moves non-overlapping tid·28 + k register spills from Workgroup to Private.',
                  active: sharedToLocal,
                  toggle: () => setSharedToLocal((v) => !v),
                },
                {
                  key: 'optimize_stages',
                  title: 'SPIRV-Tools -O Validation Pass',
                  desc: 'Runs spirv_opt.cpp while verifying pipeline interface & binding invariance.',
                  active: spirvOpt,
                  toggle: () => setSpirvOpt((v) => !v),
                },
                {
                  key: 'broken_subgroup_shuffle',
                  title: 'Emulate Dynamic Subgroup Shuffle',
                  desc: 'Replaces OpGroupNonUniformShuffle with per-lane broadcast on proprietary drivers.',
                  active: brokenShuffle,
                  toggle: () => setBrokenShuffle((v) => !v),
                },
              ].map((opt) => (
                <button
                  key={opt.key}
                  type="button"
                  onClick={opt.toggle}
                  className="w-full px-6 py-4 min-h-[56px] flex items-center justify-between gap-6 text-left hover:bg-sky-50/70 transition-colors"
                >
                  <div>
                    <div className="flex items-center gap-2.5">
                      <span className="text-sm font-medium text-[#0B1E38]">{opt.title}</span>
                      <span className="font-mono text-xs text-sky-800">{opt.key}</span>
                    </div>
                    <p className="mt-1 text-xs text-slate-600">{opt.desc}</p>
                  </div>
                  <span
                    className={`px-3 py-1.5 rounded-md border text-xs font-mono font-semibold shrink-0 ${
                      opt.active
                        ? 'bg-sky-600 border-sky-600 text-white'
                        : 'bg-[#F4F9FF] border-sky-200 text-slate-600'
                    }`}
                  >
                    {opt.active ? 'ON' : 'OFF'}
                  </span>
                </button>
              ))}
              <div className="w-full px-6 py-4 min-h-[56px] flex flex-wrap items-center justify-between gap-4 hover:bg-sky-50/70 transition-colors">
                <div>
                  <div className="flex items-center gap-2.5">
                    <span className="text-sm font-medium text-[#0B1E38]">
                      DLSS 5 Lite Enhancement
                    </span>
                    <span className="font-mono text-xs text-sky-800">dlss5_lite_pass</span>
                  </div>
                  <p className="mt-1 text-xs text-slate-600">
                    Subtle temporal anti-aliasing, foliage edge reconstruction, and micro-contrast clarity layered lightly over FSR 1.
                  </p>
                </div>
                <div className="inline-flex items-center gap-1 shrink-0">
                  {(
                    [
                      { id: 'off', label: 'OFF' },
                      { id: 'subtle', label: 'Light 15%' },
                      { id: 'balanced', label: '25%' },
                    ] as const
                  ).map((lvl) => (
                    <button
                      key={lvl.id}
                      type="button"
                      onClick={() => setDlss5Level(lvl.id)}
                      className={`px-2.5 py-1.5 min-h-[34px] rounded-md border text-xs font-mono font-semibold transition-colors ${
                        dlss5Level === lvl.id
                          ? 'bg-sky-600 border-sky-600 text-white'
                          : 'bg-[#F4F9FF] border-sky-200 text-slate-600 hover:border-sky-300'
                      }`}
                    >
                      {lvl.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="px-6 py-4 bg-[#F2F8FF] border-t border-sky-200">
              {shaderRisks.length === 0 ? (
                <p className="text-xs text-slate-700 leading-relaxed">
                  Configuration is stable for{' '}
                  <span className="font-medium text-[#0B1E38]">
                    {driverPreset === 'adreno740-turnip'
                      ? 'Adreno 740 (Mesa Turnip)'
                      : driverPreset === 'adreno740-stock'
                        ? 'Adreno 740 (OriginOS Stock Qualcomm)'
                        : 'Adreno 650 (SD865 Stock)'}
                  </span>
                  . Compiled SPIR-V pipelines persist under{' '}
                  <span className="font-mono text-sky-800">&lt;datos&gt;/spirv_cache</span>.
                </p>
              ) : (
                <ul className="space-y-1.5">
                  {shaderRisks.map((risk, idx) => (
                    <li key={idx} className="text-xs text-amber-900">
                      • {risk}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        )}

        {section === 'patches' && (
          <div className="bg-[#FFFFFF] border border-sky-200 rounded-xl overflow-hidden">
            <div className="px-6 py-4 bg-[#F4F9FF] border-b border-sky-200">
              <h2 className="font-display text-base font-semibold text-[#0B1E38]">
                Eden Recompiler & Adreno Patch Set
              </h2>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-12">
              <div className="md:col-span-5 divide-y divide-sky-100 border-b md:border-b-0 md:border-r border-sky-200">
                {SHADER_PATCHES.map((patch) => {
                  const active = patch.id === activePatch.id;
                  return (
                    <button
                      key={patch.id}
                      type="button"
                      onClick={() => setSelectedPatchId(patch.id)}
                      className={`w-full px-4 py-3.5 text-left transition-colors ${
                        active ? 'bg-[#DDF0FF]' : 'hover:bg-sky-50'
                      }`}
                    >
                      <div className="text-[11px] font-mono text-sky-800">{patch.target}</div>
                      <div className="mt-0.5 text-sm font-medium text-[#0B1E38]">{patch.title}</div>
                      <div className="mt-0.5 text-[11px] font-mono text-slate-500 truncate">
                        {patch.file}
                      </div>
                    </button>
                  );
                })}
              </div>

              <div className="md:col-span-7 p-5 bg-[#F8FBFF] space-y-4">
                <div>
                  <div className="text-xs font-mono text-sky-700">{activePatch.file}</div>
                  <h3 className="mt-1 font-display text-base font-semibold text-[#0B1E38]">
                    {activePatch.title}
                  </h3>
                </div>
                <div className="space-y-3 text-xs sm:text-sm">
                  <div>
                    <div className="text-xs font-medium text-slate-600">Root Cause</div>
                    <p className="mt-1 text-slate-700 leading-relaxed">{activePatch.problem}</p>
                  </div>
                  <div>
                    <div className="text-xs font-medium text-slate-600">Patch Mechanism</div>
                    <p className="mt-1 text-slate-700 leading-relaxed">{activePatch.solution}</p>
                  </div>
                </div>
                <pre className="p-3.5 rounded-lg bg-white border border-sky-200 font-mono text-xs text-[#0B1E38] overflow-x-auto leading-relaxed">
                  {activePatch.codeSnippet}
                </pre>
              </div>
            </div>
          </div>
        )}

        {section === 'procs' && (
          <div className="bg-[#FFFFFF] border border-sky-200 rounded-xl overflow-hidden">
            <div className="px-6 py-4 bg-[#F4F9FF] border-b border-sky-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-base font-semibold text-[#0B1E38]">
                  NVN → Vulkan Procedure Table ({filteredProcs.length})
                </h2>
              </div>
              <div className="relative w-full sm:w-60">
                <Search className="h-3.5 w-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search nvn* proc..."
                  className="w-full pl-8 pr-3 py-1.5 text-xs rounded-lg bg-white border border-sky-200 text-[#0B1E38] placeholder:text-slate-500 focus:outline-none focus:border-sky-500"
                />
              </div>
            </div>

            <div className="px-6 py-3 border-b border-sky-100 flex flex-wrap gap-1.5">
              {CATEGORIES.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategory(cat)}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md border transition-colors whitespace-nowrap ${
                    category === cat
                      ? 'bg-sky-600 border-sky-600 text-white'
                      : 'bg-[#F4F9FF] border-sky-200 text-slate-700 hover:border-sky-300'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#F2F8FF] text-slate-600 border-b border-sky-200">
                  <tr>
                    <th className="py-2.5 px-4 font-medium">Procedure</th>
                    <th className="py-2.5 px-4 font-medium">Category</th>
                    <th className="py-2.5 px-4 font-medium">Source</th>
                    <th className="py-2.5 px-4 font-medium">Vulkan Mapping</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-sky-100">
                  {filteredProcs.map((proc) => (
                    <tr key={proc.name} className="hover:bg-sky-50/70">
                      <td className="py-2.5 px-4 font-mono font-medium text-sky-800 whitespace-nowrap">
                        {proc.name}
                      </td>
                      <td className="py-2.5 px-4 text-slate-600 whitespace-nowrap">
                        {proc.category}
                      </td>
                      <td className="py-2.5 px-4 font-mono text-slate-700 whitespace-nowrap">
                        {proc.module}
                      </td>
                      <td className="py-2.5 px-4 text-slate-700">{proc.notes}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
