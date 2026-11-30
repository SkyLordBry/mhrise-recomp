import { useEffect, useRef, useState } from 'react';
import {
  Activity,
  Binary,
  Cpu,
  Download,
  FolderCheck,
  Grid2x2,
  Layers,
  List,
  Pause,
  Play,
  RotateCcw,
} from 'lucide-react';
import {
  ANDROID_VERSION_PROFILES,
  DEVICE_PROFILES,
  ORIGINOS_STABILITY_CHECKS,
  PIPELINE_STAGES,
} from '../data/recompCatalog';
import { exportNativeAndroidProjectZip } from '../lib/androidProjectExporter';
import type { AndroidVersionId, TargetDeviceId, WorkspaceTab } from '../types/recomp';

interface OverviewViewProps {
  onNavigate: (tab: WorkspaceTab) => void;
  deviceId: TargetDeviceId;
  onChangeDevice: (id: TargetDeviceId) => void;
  androidVersion: AndroidVersionId;
  onChangeAndroidVersion: (id: AndroidVersionId) => void;
}

type RenderMode = 'native-30' | 'fsr-60' | 'lsfg-120' | 'unlocked';

const STAGE_ROUTES: Record<
  string,
  { tab: WorkspaceTab; icon: typeof FolderCheck; actionLabel: string }
> = {
  setup: { tab: 'dump-scanner', icon: FolderCheck, actionLabel: 'Open DumpScanner' },
  loader: { tab: 'nso-analyzer', icon: Binary, actionLabel: 'Open NSO Loader' },
  nnsdk: { tab: 'nnsdk-hilos', icon: Cpu, actionLabel: 'Open NNSDK & Threads' },
  nvn: { tab: 'nvn-shader', icon: Layers, actionLabel: 'Open Graphics & NVN' },
};

export function OverviewView({
  onNavigate,
  deviceId,
  onChangeDevice,
  androidVersion,
  onChangeAndroidVersion,
}: OverviewViewProps) {
  const device = DEVICE_PROFILES[deviceId];
  const osProfile = ANDROID_VERSION_PROFILES[androidVersion];
  const isSd8g2 = deviceId === 'iqoo-neo9-sd8g2';

  const [selectedStageId, setSelectedStageId] = useState<string>(PIPELINE_STAGES[0].id);
  const [tileView, setTileView] = useState<'grid' | 'list'>('grid');
  const [mode, setMode] = useState<RenderMode>('fsr-60');
  const [sceneLoad, setSceneLoad] = useState<number>(1.0);
  const [dlss5Lite, setDlss5Lite] = useState<boolean>(true);
  const [running, setRunning] = useState<boolean>(true);
  const [iconError, setIconError] = useState<boolean>(false);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const historyRef = useRef<Array<{ totalMs: number; generated: boolean; id: number }>>([]);
  const frameCounterRef = useRef(0);

  const activeStage =
    PIPELINE_STAGES.find((s) => s.id === selectedStageId) ?? PIPELINE_STAGES[0];
  const activeRoute = STAGE_ROUTES[activeStage.id] ?? STAGE_ROUTES.setup;

  const modeConfig = {
    'native-30': {
      label: isSd8g2 ? '30 fps Locked (Cool)' : '30 fps Native',
      budgetMs: 33.33,
      gpuBaseMs: isSd8g2 ? 8.2 : 24.5,
      fsrCostMs: 0,
      lsfgCostMs: 0,
      swapchainImages: 3,
      resolution: '1280×720 → Linear Blit → Native Panel',
    },
    'fsr-60': {
      label: isSd8g2 ? '60 fps + FSR 1 (Recommended)' : '30 fps + FSR 1',
      budgetMs: isSd8g2 ? 16.67 : 33.33,
      gpuBaseMs: isSd8g2 ? 11.4 : 24.5,
      fsrCostMs: device.fsrCostMs,
      lsfgCostMs: 0,
      swapchainImages: 3,
      resolution: isSd8g2
        ? '1280×720 → EASU + RCAS → 1.5K 60/120 Hz'
        : '1280×720 → EASU + RCAS → 1920×1080',
    },
    'lsfg-120': {
      label: isSd8g2 ? 'LSFG 2x (120 Hz Output)' : 'LSFG 2x (60 Hz Output)',
      budgetMs: isSd8g2 ? 16.67 : 33.33,
      gpuBaseMs: isSd8g2 ? 10.6 : 21.8,
      fsrCostMs: device.fsrCostMs,
      lsfgCostMs: device.lsfgReservedMs,
      swapchainImages: 4,
      resolution: isSd8g2
        ? '60 real fps + 60 LSFG frames (Q1 chip OFF)'
        : '30 real fps + 30 LSFG frames (odd/even presentID)',
    },
    unlocked: {
      label: isSd8g2 ? 'Unlocked 60+ fps' : '60 fps Unlocked (~45 fps)',
      budgetMs: 16.67,
      gpuBaseMs: isSd8g2 ? 11.8 : 22.2,
      fsrCostMs: device.fsrCostMs,
      lsfgCostMs: 0,
      swapchainImages: 3,
      resolution: '1280×720 → FSR 1 → Uncapped FIFO',
    },
  }[mode];

  const scaledGpu = Number((modeConfig.gpuBaseMs * sceneLoad).toFixed(2));
  const dlss5CostMs = dlss5Lite ? (isSd8g2 ? 0.55 : 1.15) : 0;
  const totalFrameMs = Number(
    (scaledGpu + modeConfig.fsrCostMs + modeConfig.lsfgCostMs + dlss5CostMs).toFixed(2)
  );
  const withinBudget = totalFrameMs <= modeConfig.budgetMs;

  const effectiveDisplayFps =
    mode === 'lsfg-120'
      ? isSd8g2
        ? Math.min(120, Math.round((1000 / Math.max(16.67, totalFrameMs)) * 2))
        : Math.min(60, Math.round((1000 / Math.max(33.33, totalFrameMs)) * 2))
      : mode === 'native-30'
        ? 30
        : isSd8g2
          ? totalFrameMs <= 16.67
            ? 60
            : Math.max(30, Math.round(1000 / totalFrameMs))
          : mode === 'unlocked'
            ? Math.min(60, Math.round(1000 / Math.max(16.67, totalFrameMs)))
            : totalFrameMs <= 33.33
              ? 30
              : Math.max(15, Math.round(1000 / totalFrameMs));

  useEffect(() => {
    historyRef.current = [];
    for (let i = 0; i < 48; i++) {
      const jitter = Math.sin(i * 0.45) * 0.65;
      const isGen = mode === 'lsfg-120' && i % 2 === 1;
      historyRef.current.push({
        totalMs: isGen
          ? Math.max(1.8, modeConfig.lsfgCostMs + jitter * 0.25)
          : Math.max(4, totalFrameMs + jitter),
        generated: isGen,
        id: ++frameCounterRef.current,
      });
    }
  }, [mode, totalFrameMs, modeConfig.lsfgCostMs, deviceId]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let rafId = 0;
    let lastTick = performance.now();

    const drawFrame = () => {
      // Clamp DPR to <=2 for high-DPI 1.5K mobile displays (iQOO Neo 9) to save fillrate
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = canvas.clientWidth;
      const h = canvas.clientHeight;
      if (w === 0 || h === 0) return;

      if (canvas.width !== Math.floor(w * dpr) || canvas.height !== Math.floor(h * dpr)) {
        canvas.width = Math.floor(w * dpr);
        canvas.height = Math.floor(h * dpr);
      }

      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.clearRect(0, 0, w, h);

      const padL = 44;
      const padR = 16;
      const padT = 16;
      const padB = 26;
      const plotW = w - padL - padR;
      const plotH = h - padT - padB;
      const maxMs = isSd8g2 ? 36 : 45;

      ctx.strokeStyle = 'rgba(14, 116, 144, 0.14)';
      ctx.lineWidth = 1;
      ctx.font = '11px "JetBrains Mono", monospace';
      ctx.fillStyle = '#475569';
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';

      const marks = isSd8g2 ? [0, 8.33, 16.67, 33.33] : [0, 16.67, 33.33, 45];
      for (const mark of marks) {
        const y = padT + plotH - (mark / maxMs) * plotH;
        ctx.beginPath();
        ctx.moveTo(padL, y);
        ctx.lineTo(w - padR, y);
        ctx.stroke();
        ctx.fillText(mark.toFixed(mark % 1 === 0 ? 0 : 1), padL - 8, y);
      }

      const budgetY = padT + plotH - (Math.min(modeConfig.budgetMs, maxMs) / maxMs) * plotH;
      ctx.strokeStyle = 'rgba(2, 132, 199, 0.75)';
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(padL, budgetY);
      ctx.lineTo(w - padR, budgetY);
      ctx.stroke();
      ctx.setLineDash([]);

      const bars = historyRef.current;
      const slotW = plotW / 48;
      const barW = Math.max(3, slotW - 3);

      bars.forEach((b, idx) => {
        const x = padL + idx * slotW + 1.5;
        const clamped = Math.min(b.totalMs, maxMs);
        const bh = (clamped / maxMs) * plotH;
        const y = padT + plotH - bh;

        if (b.generated) {
          ctx.fillStyle = '#0284c7';
        } else if (b.totalMs <= modeConfig.budgetMs) {
          ctx.fillStyle = '#059669';
        } else if (b.totalMs <= modeConfig.budgetMs + 2.5) {
          ctx.fillStyle = '#d97706';
        } else {
          ctx.fillStyle = '#dc2626';
        }
        ctx.fillRect(x, y, barW, bh);
      });

      ctx.fillStyle = '#475569';
      ctx.textAlign = 'left';
      ctx.fillText('Frame time (ms)', padL, h - 10);
      ctx.textAlign = 'right';
      ctx.fillText(
        `Budget: ${modeConfig.budgetMs.toFixed(2)} ms · Swapchain: ${modeConfig.swapchainImages} images`,
        w - padR,
        h - 10
      );

      ctx.restore();
    };

    const tick = (now: number) => {
      // Pause animation work when OriginOS backgrounds the browser tab
      if (!document.hidden && running && !prefersReducedMotion && now - lastTick >= 160) {
        lastTick = now;
        const id = ++frameCounterRef.current;
        const isGen = mode === 'lsfg-120' && id % 2 === 1;
        const jitter = (Math.random() - 0.5) * 1.1;
        const sampleMs = isGen
          ? Math.max(1.8, modeConfig.lsfgCostMs + jitter * 0.25)
          : Math.max(4, totalFrameMs + jitter);
        historyRef.current.push({ totalMs: sampleMs, generated: isGen, id });
        if (historyRef.current.length > 48) {
          historyRef.current.shift();
        }
      }
      drawFrame();
      if (running && !prefersReducedMotion) {
        rafId = requestAnimationFrame(tick);
      }
    };

    drawFrame();
    if (running && !prefersReducedMotion) {
      rafId = requestAnimationFrame(tick);
    }

    const onVisChange = () => {
      if (!document.hidden && running && !prefersReducedMotion) {
        lastTick = performance.now();
        rafId = requestAnimationFrame(tick);
      }
    };
    document.addEventListener('visibilitychange', onVisChange);

    // Handle Android 15-17 freeform / split-screen / foldable resize cleanly
    const resizeObserver =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(() => {
            drawFrame();
          })
        : null;
    resizeObserver?.observe(canvas);

    return () => {
      cancelAnimationFrame(rafId);
      document.removeEventListener('visibilitychange', onVisChange);
      resizeObserver?.disconnect();
    };
  }, [running, mode, totalFrameMs, modeConfig.budgetMs, modeConfig.lsfgCostMs, modeConfig.swapchainImages, isSd8g2]);

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Left: PPSSPP Game / Runtime Subsystem Browser */}
        <section className="xl:col-span-8 space-y-6">
          <div className="bg-[#FFFFFF] border border-sky-200 rounded-xl p-5">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-sky-100">
              <div className="flex items-center gap-3.5 min-w-0">
                <div className="h-12 w-12 rounded-xl overflow-hidden border border-sky-400 bg-gradient-to-br from-sky-200 via-sky-300 to-blue-500 flex items-center justify-center shrink-0">
                  {iconError ? (
                    <span className="font-display text-sm font-bold text-white">MH</span>
                  ) : (
                    <img
                      src="/assets/aistudio/IMG_20261130_102435_2f487164.webp"
                      alt="MHRsBreak character icon"
                      referrerPolicy="no-referrer"
                      onError={() => setIconError(true)}
                      className="h-full w-full object-cover object-top"
                    />
                  )}
                </div>
                <div className="min-w-0">
                  <h1 className="font-display text-xl font-semibold text-[#0B1E38] truncate">
                    Monster Hunter Rise — Runtime Modules
                  </h1>
                  <p className="text-xs text-slate-600 mt-0.5 truncate">
                    Tuned for <span className="font-medium text-[#0B1E38]">{device.name}</span> ·{' '}
                    {osProfile.label} (API {osProfile.apiLevel}) · {osProfile.pageSizeKb} KB pages.
                  </p>
                </div>
              </div>

              <div className="inline-flex items-center p-1 rounded-lg bg-[#EAF3FC] border border-sky-200">
                <button
                  type="button"
                  onClick={() => setTileView('grid')}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] text-xs font-medium rounded-md transition-colors ${
                    tileView === 'grid'
                      ? 'bg-white text-sky-900 border border-sky-200'
                      : 'text-slate-600 hover:text-[#0B1E38]'
                  }`}
                >
                  <Grid2x2 className="h-3.5 w-3.5" />
                  <span>Grid</span>
                </button>
                <button
                  type="button"
                  onClick={() => setTileView('list')}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] text-xs font-medium rounded-md transition-colors ${
                    tileView === 'list'
                      ? 'bg-white text-sky-900 border border-sky-200'
                      : 'text-slate-600 hover:text-[#0B1E38]'
                  }`}
                >
                  <List className="h-3.5 w-3.5" />
                  <span>List</span>
                </button>
              </div>
            </div>

            {tileView === 'grid' ? (
              <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                {PIPELINE_STAGES.map((stage) => {
                  const active = stage.id === activeStage.id;
                  const route = STAGE_ROUTES[stage.id];
                  const Icon = route.icon;
                  return (
                    <button
                      key={stage.id}
                      type="button"
                      onClick={() => setSelectedStageId(stage.id)}
                      onDoubleClick={() => onNavigate(route.tab)}
                      className={`group p-4 rounded-xl border text-left transition-colors flex flex-col justify-between min-h-[140px] ${
                        active
                          ? 'bg-[#DDF0FF] border-sky-500 text-[#0B1E38]'
                          : 'bg-[#F4F9FF] border-sky-200 hover:border-sky-300 text-slate-800'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div
                          className={`h-10 w-10 rounded-lg border flex items-center justify-center shrink-0 ${
                            active
                              ? 'bg-sky-600 border-sky-700 text-white'
                              : 'bg-white border-sky-200 text-sky-700'
                          }`}
                        >
                          <Icon className="h-5 w-5" />
                        </div>
                        <span className="font-mono text-xs text-slate-500">
                          Stage {stage.index}
                        </span>
                      </div>

                      <div className="mt-4">
                        <div className="font-display text-base font-semibold text-[#0B1E38] leading-snug">
                          {stage.title}
                        </div>
                        <div className="mt-0.5 font-mono text-xs text-sky-800 truncate">
                          {stage.component}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="mt-4 border border-sky-200 rounded-lg divide-y divide-sky-100 overflow-hidden">
                {PIPELINE_STAGES.map((stage) => {
                  const active = stage.id === activeStage.id;
                  const route = STAGE_ROUTES[stage.id];
                  const Icon = route.icon;
                  return (
                    <button
                      key={stage.id}
                      type="button"
                      onClick={() => setSelectedStageId(stage.id)}
                      className={`w-full px-4 py-3 min-h-[44px] flex items-center justify-between gap-4 text-left transition-colors ${
                        active ? 'bg-[#DDF0FF]' : 'bg-[#F8FBFF] hover:bg-sky-50'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <Icon className="h-4 w-4 text-sky-700 shrink-0" />
                        <div className="min-w-0">
                          <div className="text-sm font-medium text-[#0B1E38] truncate">
                            {stage.index}. {stage.title}
                          </div>
                          <div className="text-xs font-mono text-slate-600 truncate">
                            {stage.component}
                          </div>
                        </div>
                      </div>
                      <span className="text-xs font-medium text-sky-700 shrink-0">
                        {active ? 'Selected' : 'Select'}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}

            <div className="mt-5 pt-5 border-t border-sky-100 grid grid-cols-1 md:grid-cols-12 gap-5">
              <div className="md:col-span-7 space-y-2">
                <div className="text-xs font-mono text-sky-800">
                  Stage {activeStage.index} · {activeStage.component}
                </div>
                <p className="text-sm text-slate-700 leading-relaxed">{activeStage.summary}</p>
                <ul className="space-y-1.5 pt-1">
                  {activeStage.mechanics.map((m, idx) => (
                    <li key={idx} className="text-xs text-slate-700 flex items-start gap-2">
                      <span className="font-mono text-sky-700 font-semibold shrink-0">
                        {idx + 1}.
                      </span>
                      <span>{m}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <div className="md:col-span-5 bg-[#F2F8FF] border border-sky-200 rounded-lg p-3.5">
                <div className="text-xs font-medium text-slate-600 mb-2">Source Files</div>
                <ul className="space-y-1.5 font-mono text-[11px] text-[#0B1E38]">
                  {activeStage.sourceFiles.map((f) => (
                    <li
                      key={f}
                      className="px-2 py-1 rounded bg-white border border-sky-200 truncate"
                      title={f}
                    >
                      {f}
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>

          {/* Adreno 740 / 650 Frame Pacing Monitor */}
          <div className="bg-[#FFFFFF] border border-sky-200 rounded-xl p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Activity className="h-4 w-4 text-sky-700" />
                <h2 className="font-display text-base font-semibold text-[#0B1E38]">
                  {device.gpu} Frame Pacing, FSR 1 & LSFG 2x Monitor
                </h2>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setDlss5Lite((v) => !v)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] text-xs font-medium rounded-lg border transition-colors ${
                    dlss5Lite
                      ? 'bg-sky-600 border-sky-600 text-white'
                      : 'bg-white border-sky-300 text-slate-700 hover:bg-sky-50'
                  }`}
                  title="Light temporal reconstruction, anti-aliasing, and micro-detail pass"
                >
                  <span>DLSS 5 Lite {dlss5Lite ? '15%' : 'OFF'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setRunning((r) => !r)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] text-xs font-medium rounded-lg border border-sky-300 bg-[#F4F9FF] hover:bg-sky-100 text-sky-900"
                >
                  {running ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                  <span>{running ? 'Pause' : 'Resume'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMode('fsr-60');
                    setSceneLoad(1.0);
                    setDlss5Lite(true);
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 min-h-[36px] text-xs font-medium rounded-lg border border-sky-300 bg-white hover:bg-sky-50 text-slate-700"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>Reset</span>
                </button>
              </div>
            </div>

            <div className="mt-4 flex flex-wrap gap-1.5">
              {(['native-30', 'fsr-60', 'lsfg-120', 'unlocked'] as RenderMode[]).map((k) => {
                const active = mode === k;
                const label =
                  k === 'native-30'
                    ? isSd8g2
                      ? '30 fps Locked (Cool)'
                      : '30 fps Native'
                    : k === 'fsr-60'
                      ? isSd8g2
                        ? '60 fps + FSR 1 (Recommended)'
                        : '30 fps + FSR 1'
                      : k === 'lsfg-120'
                        ? isSd8g2
                          ? 'LSFG 2x (120 Hz)'
                          : 'LSFG 2x (60 Hz)'
                        : isSd8g2
                          ? 'Unlocked 60+ fps'
                          : '60 fps Unlocked (~45 fps)';
                return (
                  <button
                    key={k}
                    type="button"
                    onClick={() => setMode(k)}
                    className={`px-3 py-1.5 min-h-[36px] text-xs font-medium rounded-lg border transition-colors ${
                      active
                        ? 'bg-sky-600 border-sky-600 text-white'
                        : 'bg-[#F4F9FF] border-sky-200 text-slate-700 hover:border-sky-300'
                    }`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>

            <div className="mt-4 grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="bg-[#F2F8FF] border border-sky-200 rounded-lg p-3">
                <div className="text-xs text-slate-600">Frame Time</div>
                <div className="mt-0.5 font-mono text-base font-semibold text-[#0B1E38] tabular-nums">
                  {totalFrameMs.toFixed(1)} ms
                </div>
              </div>
              <div className="bg-[#F2F8FF] border border-sky-200 rounded-lg p-3">
                <div className="text-xs text-slate-600">Display Output</div>
                <div className="mt-0.5 font-mono text-base font-semibold text-[#0B1E38] tabular-nums">
                  {effectiveDisplayFps} fps
                </div>
              </div>
              <div className="bg-[#F2F8FF] border border-sky-200 rounded-lg p-3">
                <div className="text-xs text-slate-600">Swapchain</div>
                <div className="mt-0.5 font-mono text-base font-semibold text-[#0B1E38] tabular-nums">
                  {modeConfig.swapchainImages} images
                </div>
              </div>
              <div className="bg-[#F2F8FF] border border-sky-200 rounded-lg p-3">
                <div className="text-xs text-slate-600">HUD Pacing</div>
                <div
                  className={`mt-0.5 text-sm font-semibold ${
                    withinBudget ? 'text-emerald-700' : 'text-amber-700'
                  }`}
                >
                  {withinBudget ? 'On Pace' : 'Over Budget'}
                </div>
              </div>
            </div>

            <div className="mt-4 bg-[#F2F8FF] border border-sky-200 rounded-lg p-3">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 mb-2">
                <span className="font-mono text-[#0B1E38]">
                  {modeConfig.resolution}
                  {dlss5Lite ? ` + DLSS 5 Lite (+${dlss5CostMs.toFixed(2)} ms)` : ''}
                </span>
                <div className="flex items-center gap-3">
                  <label htmlFor="scene-load-range" className="text-slate-600">
                    Load {sceneLoad.toFixed(2)}×
                  </label>
                  <input
                    id="scene-load-range"
                    type="range"
                    min={0.65}
                    max={1.45}
                    step={0.05}
                    value={sceneLoad}
                    onChange={(e) => setSceneLoad(parseFloat(e.target.value))}
                    className="w-28 accent-sky-600 cursor-pointer"
                  />
                </div>
              </div>
              <canvas
                ref={canvasRef}
                className="w-full h-44 block"
                aria-label="Frame time telemetry bar chart"
              />
            </div>
          </div>

          {/* Android 14-17 & iQOO Neo 9 / OriginOS Stability Checklist */}
          <div className="bg-[#FFFFFF] border border-sky-200 rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 bg-[#F4F9FF] border-b border-sky-200 flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-display text-base font-semibold text-[#0B1E38]">
                Android 14–17 · Snapdragon 8 Gen 2 & iQOO Neo 9 Hardening
              </h2>
              <span className="text-xs font-mono text-sky-800">
                {osProfile.label} (API {osProfile.apiLevel}) · {osProfile.pageSizeKb} KB Pages
              </span>
            </div>
            <div className="divide-y divide-sky-100">
              {ORIGINOS_STABILITY_CHECKS.map((item) => {
                const appliesToSelected = osProfile.apiLevel >= item.minApi;
                return (
                  <div
                    key={item.id}
                    className={`px-5 py-3.5 space-y-1 ${
                      appliesToSelected ? '' : 'opacity-70 bg-[#F8FBFF]'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-sm font-medium text-[#0B1E38]">{item.title}</span>
                      <span className="text-[11px] font-mono text-sky-800">
                        {item.area} · API {item.minApi}+
                      </span>
                    </div>
                    <div className="text-xs font-mono text-emerald-800">{item.setting}</div>
                    <p className="text-xs text-slate-600 leading-relaxed">{item.reason}</p>
                    {item.adbHint && (
                      <pre className="mt-1.5 px-2.5 py-1.5 rounded bg-[#F2F8FF] border border-sky-200 font-mono text-[11px] text-[#0B1E38] overflow-x-auto">
                        {item.adbHint}
                      </pre>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* Right: PPSSPP Vertical Action Rail & Device Target Switcher */}
        <aside className="xl:col-span-4 space-y-5">
          {/* Device Profile & Android 14-17 OS Selector */}
          <div className="bg-[#FFFFFF] border border-sky-200 rounded-xl p-5 space-y-3.5">
            <div className="text-xs font-medium text-slate-600">Target Hardware Profile</div>
            <div className="grid grid-cols-1 gap-2">
              {(['iqoo-neo9-sd8g2', 'retroid-sd865'] as TargetDeviceId[]).map((id) => {
                const p = DEVICE_PROFILES[id];
                const active = deviceId === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => onChangeDevice(id)}
                    className={`p-3 rounded-lg border text-left transition-colors min-h-[44px] ${
                      active
                        ? 'bg-[#DDF0FF] border-sky-500 text-[#0B1E38]'
                        : 'bg-[#F4F9FF] border-sky-200 hover:border-sky-300 text-slate-700'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-semibold">{p.name}</span>
                      <span className="font-mono text-[11px] text-sky-800">{p.gpu}</span>
                    </div>
                    <div className="mt-0.5 text-xs text-slate-600">
                      {p.soc} · {p.osLabel}
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="pt-2 border-t border-sky-100 space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-slate-600">Android Target (14–17)</span>
                <span className="font-mono text-sky-800">
                  API {osProfile.apiLevel} · {osProfile.originOsVersion}
                </span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 xl:grid-cols-2 gap-1.5">
                {(['android-14', 'android-15', 'android-16', 'android-17'] as AndroidVersionId[]).map(
                  (ver) => {
                    const prof = ANDROID_VERSION_PROFILES[ver];
                    const active = androidVersion === ver;
                    return (
                      <button
                        key={ver}
                        type="button"
                        onClick={() => onChangeAndroidVersion(ver)}
                        className={`px-2.5 py-2 min-h-[44px] rounded-lg border text-left transition-colors ${
                          active
                            ? 'bg-sky-600 border-sky-600 text-white'
                            : 'bg-[#F4F9FF] border-sky-200 hover:border-sky-300 text-[#0B1E38]'
                        }`}
                      >
                        <div className="text-xs font-semibold leading-tight">{prof.label}</div>
                        <div
                          className={`text-[10px] font-mono mt-0.5 ${
                            active ? 'text-sky-100' : 'text-slate-600'
                          }`}
                        >
                          API {prof.apiLevel} · {prof.pageSizeKb} KB
                        </div>
                      </button>
                    );
                  }
                )}
              </div>
              <p className="text-xs text-slate-600 leading-relaxed">{osProfile.summary}</p>
            </div>

            <p className="text-xs text-slate-600 leading-relaxed pt-1 border-t border-sky-100">
              {device.notes}
            </p>
          </div>

          {/* PPSSPP Right Action Stack */}
          <div className="bg-[#FFFFFF] border border-sky-200 rounded-xl p-5 space-y-3">
            <div className="pb-3 border-b border-sky-100">
              <div className="text-xs text-slate-600">Selected Module</div>
              <div className="mt-0.5 font-display text-base font-semibold text-[#0B1E38]">
                {activeStage.title}
              </div>
            </div>

            <button
              type="button"
              onClick={() => onNavigate(activeRoute.tab)}
              className="w-full py-2.5 px-4 min-h-[44px] rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-sm font-medium text-left flex items-center justify-between transition-colors"
            >
              <span>{activeRoute.actionLabel}</span>
              <span className="font-mono text-xs opacity-90">Enter</span>
            </button>

            <div className="pt-1 space-y-1.5">
              <button
                type="button"
                onClick={() => onNavigate('nso-analyzer')}
                className="w-full py-2.5 px-3.5 min-h-[44px] rounded-lg bg-[#F4F9FF] hover:bg-sky-100 border border-sky-200 text-sm font-medium text-[#0B1E38] text-left transition-colors"
              >
                Inspect NSO0 & ARM64 Patches
              </button>
              <button
                type="button"
                onClick={() => onNavigate('dump-scanner')}
                className="w-full py-2.5 px-3.5 min-h-[44px] rounded-lg bg-[#F4F9FF] hover:bg-sky-100 border border-sky-200 text-sm font-medium text-[#0B1E38] text-left transition-colors"
              >
                Game Settings & DumpScanner
              </button>
              <button
                type="button"
                onClick={() => onNavigate('nvn-shader')}
                className="w-full py-2.5 px-3.5 min-h-[44px] rounded-lg bg-[#F4F9FF] hover:bg-sky-100 border border-sky-200 text-sm font-medium text-[#0B1E38] text-left transition-colors"
              >
                Vulkan & Eden SPIR-V Settings
              </button>
              <button
                type="button"
                onClick={() => onNavigate('nnsdk-hilos')}
                className="w-full py-2.5 px-3.5 min-h-[44px] rounded-lg bg-[#F4F9FF] hover:bg-sky-100 border border-sky-200 text-sm font-medium text-[#0B1E38] text-left transition-colors"
              >
                System HLE & Thread Watchdog
              </button>
              <button
                type="button"
                onClick={() => void exportNativeAndroidProjectZip(deviceId, androidVersion)}
                className="w-full py-2.5 px-3.5 min-h-[44px] rounded-lg bg-white hover:bg-sky-50 border border-sky-300 text-sm font-medium text-sky-900 text-left flex items-center justify-between transition-colors"
              >
                <span>Export Android Studio Project (.zip)</span>
                <Download className="h-4 w-4 text-sky-700 shrink-0" />
              </button>
            </div>
          </div>

          {/* PPSSPP-style System Spec List */}
          <div className="bg-[#FFFFFF] border border-sky-200 rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 bg-[#F4F9FF] border-b border-sky-200 font-display text-sm font-semibold text-[#0B1E38]">
              Active Target Hardware Specs
            </div>
            <dl className="divide-y divide-sky-100 text-xs">
              <div className="px-5 py-2.5 flex justify-between gap-4">
                <dt className="text-slate-600">Device</dt>
                <dd className="font-medium text-[#0B1E38] text-right">{device.name}</dd>
              </div>
              <div className="px-5 py-2.5 flex justify-between gap-4">
                <dt className="text-slate-600">SoC / GPU</dt>
                <dd className="font-mono text-[#0B1E38] text-right">
                  {device.soc.split(' (')[0]} · {device.gpu}
                </dd>
              </div>
              <div className="px-5 py-2.5 flex justify-between gap-4">
                <dt className="text-slate-600">Core Pinning</dt>
                <dd className="text-[#0B1E38] text-right">{device.pinnedCores}</dd>
              </div>
              <div className="px-5 py-2.5 flex justify-between gap-4">
                <dt className="text-slate-600">Frame Budget</dt>
                <dd className="font-mono text-[#0B1E38] text-right tabular-nums">
                  {device.frameBudgetMs.toFixed(2)} ms ({device.targetFrameRate} fps)
                </dd>
              </div>
              <div className="px-5 py-2.5 flex justify-between gap-4">
                <dt className="text-slate-600">Free Memory</dt>
                <dd className="font-mono text-[#0B1E38] text-right tabular-nums">
                  ~{device.freeMemoryBudgetGb} GB
                </dd>
              </div>
              <div className="px-5 py-2.5 flex justify-between gap-4">
                <dt className="text-slate-600">Android ABI / Page</dt>
                <dd className="font-mono text-[#0B1E38] text-right">
                  {osProfile.label} (API {osProfile.apiLevel}) · {osProfile.pageSizeKb} KB
                </dd>
              </div>
              <div className="px-5 py-2.5 flex justify-between gap-4">
                <dt className="text-slate-600">Edge-to-Edge / Back</dt>
                <dd className="text-[#0B1E38] text-right">
                  {osProfile.edgeToEdgeMandatory ? 'Mandatory Insets' : 'Optional'} ·{' '}
                  {osProfile.predictiveBack ? 'Predictive' : 'Legacy'}
                </dd>
              </div>
              <div className="px-5 py-2.5 flex justify-between gap-4">
                <dt className="text-slate-600">Display</dt>
                <dd className="text-[#0B1E38] text-right">{device.displayMode}</dd>
              </div>
            </dl>
          </div>
        </aside>
      </div>
    </div>
  );
}
