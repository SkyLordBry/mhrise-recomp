import type {
  AndroidVersionId,
  AndroidVersionProfile,
  DeviceProfile,
  NnsdkModuleEntry,
  NvnProcEntry,
  RuntimeOptionFlag,
  ShaderPatchEntry,
  StabilityCheckItem,
  TargetDeviceId,
} from '../types/recomp';

export const ANDROID_VERSION_PROFILES: Record<AndroidVersionId, AndroidVersionProfile> = {
  'android-14': {
    id: 'android-14',
    label: 'Android 14',
    apiLevel: 34,
    codename: 'Upside Down Cake',
    originOsVersion: 'OriginOS 4',
    pageSizeKb: 4,
    edgeToEdgeMandatory: false,
    predictiveBack: false,
    vulkanBaseline: 'Vulkan 1.3 · Adreno v676+',
    storagePolicy: 'MANAGE_EXTERNAL_STORAGE + Scoped SAF fallback',
    freezerPolicy: 'CachedAppOptimizer + DeviceIdle whitelist required',
    linkerFlags: '-Wl,-z,max-page-size=16384 (forward-compatible)',
    summary:
      'Baseline iQOO Neo 9 release OS. Enforces foreground service types, strict background wake restrictions, and MANAGE_EXTERNAL_STORAGE permission checks.',
  },
  'android-15': {
    id: 'android-15',
    label: 'Android 15',
    apiLevel: 35,
    codename: 'Vanilla Ice Cream',
    originOsVersion: 'OriginOS 5',
    pageSizeKb: 16,
    edgeToEdgeMandatory: true,
    predictiveBack: true,
    vulkanBaseline: 'Vulkan 1.3 · ADPF Thermal Headroom',
    storagePolicy: 'MANAGE_EXTERNAL_STORAGE + SAF DocumentTree fallback',
    freezerPolicy: 'ADPF PerformanceHintManager keeps big-core worker threads unthrottled',
    linkerFlags: '-Wl,-z,max-page-size=16384 (16 KB ELF alignment)',
    summary:
      'Introduces 16 KB memory page support, mandatory edge-to-edge WindowInsets around punch-hole cutouts, and ADPF thermal pacing for sustained 60 fps.',
  },
  'android-16': {
    id: 'android-16',
    label: 'Android 16',
    apiLevel: 36,
    codename: 'Baklava',
    originOsVersion: 'OriginOS 6',
    pageSizeKb: 16,
    edgeToEdgeMandatory: true,
    predictiveBack: true,
    vulkanBaseline: 'Vulkan 1.3/1.4 · Adaptive Refresh Rate (ARR)',
    storagePolicy: 'SAF DocumentTree + scoped <datos>/ fallback',
    freezerPolicy: 'Cached app freezer requires active NativeActivity audio/render session',
    linkerFlags: '-Wl,-z,max-page-size=16384 -Wl,-z,separate-loadable-segments',
    summary:
      'Enforces 16 KB ELF/NSO page boundaries, Adaptive Refresh Rate (ARR) frame-rate hints for LTPO panels, and strict predictive-back + freeform resize swapchain recovery.',
  },
  'android-17': {
    id: 'android-17',
    label: 'Android 17',
    apiLevel: 37,
    codename: 'Android 17',
    originOsVersion: 'OriginOS 7',
    pageSizeKb: 16,
    edgeToEdgeMandatory: true,
    predictiveBack: true,
    vulkanBaseline: 'Vulkan 1.4 · Dynamic Swapchain Out-of-Date Recovery',
    storagePolicy: 'Strict Scoped Storage + SAF DocumentFile & multi-file picker',
    freezerPolicy: 'Aggressive freezer + W^X dual-mapped NSO JIT/RX transition',
    linkerFlags: '-Wl,-z,max-page-size=16384 -Wl,-z,relro,-z,now',
    summary:
      'Drops legacy 4 KB compat shims on 16 KB kernels, mandates large-screen/freeform resizability (VK_ERROR_OUT_OF_DATE_KHR handling), and enforces strict W^X & background freezer rules.',
  },
};

export const DEVICE_PROFILES: Record<TargetDeviceId, DeviceProfile> = {
  'iqoo-neo9-sd8g2': {
    id: 'iqoo-neo9-sd8g2',
    name: 'iQOO Neo 9',
    osLabel: 'OriginOS (Android 14–17)',
    soc: 'Snapdragon 8 Gen 2 (SM8550-AB)',
    cpuTopology: '1×X3 (3.2 GHz) + 2×A715 + 2×A710 (2.8 GHz) + 3×A510',
    pinnedCores: 'Cores 3–7 (X3/A715/A710 big cluster; avoid A510)',
    gpu: 'Adreno 740',
    vulkanApi: 'Vulkan 1.3 / 1.4 (Proprietary v676+ / Turnip)',
    targetFrameRate: 60,
    frameBudgetMs: 16.67,
    freeMemoryBudgetGb: 5.4,
    displayMode: '6.78" 1.5K LTPO AMOLED · Edge-to-Edge 60/120 Hz',
    fsrCostMs: 0.45,
    lsfgReservedMs: 2.2,
    nonUniformIndexingNative: true,
    recommendedFlags: ['60fps', 'con_barras_sistema'],
    notes:
      'Adreno 740 sustains locked 60 fps with FSR 1 or 120 Hz LSFG 2x across Android 14 through Android 17 when 16 KB page alignment, ADPF/Monster Mode, and edge-to-edge safe insets are configured.',
  },
  'retroid-sd865': {
    id: 'retroid-sd865',
    name: 'Retroid Pocket 5 / Flip 2',
    osLabel: 'AOSP / Lineage (Android 13–17)',
    soc: 'Snapdragon 865 (Kryo 585)',
    cpuTopology: '1×A77 (2.84 GHz) + 3×A77 (2.42 GHz) + 4×A55',
    pinnedCores: 'Cores 4–7 (A77 big cores)',
    gpu: 'Adreno 650',
    vulkanApi: 'Vulkan 1.1 / 1.3 (Proprietary / Turnip)',
    targetFrameRate: 30,
    frameBudgetMs: 33.33,
    freeMemoryBudgetGb: 2.7,
    displayMode: '1920×1080 60 Hz OLED',
    fsrCostMs: 1.0,
    lsfgReservedMs: 4.5,
    nonUniformIndexingNative: false,
    recommendedFlags: [],
    notes:
      'Baseline handheld target tuned for 30 fps console cadence (33.33 ms budget) and ~2.7 GB free RAM ceiling, compatible with Android 14–17 custom builds when 16 KB ELF alignment is enabled.',
  },
};

export const ORIGINOS_STABILITY_CHECKS: StabilityCheckItem[] = [
  {
    id: 'android-15-17-page-size',
    area: 'Android 14–17 ABI & Page Size',
    minApi: 35,
    title: '16 KB Page-Size Alignment for Native .so & NSO0 mmap()',
    setting: 'NDK r28+ (-Wl,-z,max-page-size=16384) · Align NSO segments to 0x4000',
    reason:
      'Android 15–17 devices enforce 16 KB (0x4000) virtual memory pages and drop 4 KB compat shims. Aligning libnnsdk.so, libloader.so, and Switch NSO RW/RX mappings to 16 KB prevents SIGBUS/dlopen failures.',
    adbHint: 'adb shell getconf PAGE_SIZE',
  },
  {
    id: 'android-16-17-wx-jit',
    area: 'Android 14–17 ABI & Page Size',
    minApi: 36,
    title: 'W^X NSO Segment Transition (RW → RX) & Predictive Back',
    setting: 'mprotect(PROT_READ|PROT_EXEC) after patching · enableOnBackInvokedCallback=true',
    reason:
      'Android 16–17 SELinux policies restrict persistent RWX anonymous mappings and mandate predictive-back / freeform resize handling without killing RenderWorker_0.',
  },
  {
    id: 'originos-battery',
    area: 'OriginOS Scheduler',
    minApi: 34,
    title: 'Disable Android 14–17 App Freezer & OriginOS Background Throttling',
    setting: 'App Info → Battery → Unrestricted + Lock app in Recents',
    reason:
      'Android 14–17 Cached App Freezer and OriginOS aggressively freeze NativeActivity worker threads with large anonymous mappings during app switches.',
    adbHint: 'adb shell dumpsys deviceidle whitelist +io.github.iamwilmar.mhriseport',
  },
  {
    id: 'iqoo-monster-mode',
    area: 'OriginOS Scheduler',
    minApi: 34,
    title: 'Enable iQOO Monster Mode / ADPF & Pin Big Cluster (Cores 3–7)',
    setting: 'Game Sidebar → Monster Mode ON · ADPF PerformanceHint · Q1 Interpolation OFF',
    reason:
      'Keeps MainThread on Cortex-X3 and RenderWorker on A715/A710 instead of drifting onto A510 cores; iQOO Q1 interpolation must stay OFF when LSFG 2x is active.',
  },
  {
    id: 'adreno-740-driver',
    area: 'Adreno 740 Vulkan',
    minApi: 34,
    title: 'Adreno 740 Bindless + Android 15–17 Swapchain Resize Recovery',
    setting: 'nonuniform_indexing = true · Handle VK_ERROR_OUT_OF_DATE_KHR + ARR hints',
    reason:
      'Adreno 740 accelerates non-uniform decal/probe arrays, while Android 15–17 split-screen, rotation, and freeform windowing require clean VkSwapchainKHR recreation in window.cpp.',
  },
  {
    id: 'originos-memory',
    area: 'Memory & Storage',
    minApi: 34,
    title: 'Disable Extended RAM Thrashing & Support SAF Fallback',
    setting: 'Extended RAM OFF · MANAGE_EXTERNAL_STORAGE + SAF Multi-File Picker',
    reason:
      'Prevents zRAM page faults on the ~3.2 GB NSO+RomFS working set and preserves dump file access when Android 14–17 Scoped Storage restricts webkitdirectory pickers.',
    adbHint: 'adb shell appops set io.github.iamwilmar.mhriseport MANAGE_EXTERNAL_STORAGE allow',
  },
  {
    id: 'neo9-ltpo-display',
    area: 'Display & Input',
    minApi: 35,
    title: 'Android 15–17 Mandatory Edge-to-Edge Safe Insets & LTPO Refresh Lock',
    setting: 'viewport-fit=cover + env(safe-area-inset-*) · Lock 60/120 Hz · con_barras_sistema',
    reason:
      'Android 15–17 draws apps edge-to-edge behind status, gesture-nav, and punch-hole cutout areas; safe-area padding keeps controls clear while locking LTPO refresh avoids ARR micro-stutter.',
  },
];

export const HARDWARE_PROFILE = {
  devices: ['iQOO Neo 9 (OriginOS)', 'Retroid Pocket 5', 'Retroid Pocket Flip 2'],
  soc: 'Qualcomm Snapdragon 8 Gen 2 / 865',
  gpu: 'Adreno 740 (Vulkan 1.3/1.4) / Adreno 650 (Vulkan 1.1)',
  targetFrameRate: 60,
  frameBudgetMs: 16.67,
  freeMemoryBudgetGb: 5.4,
  cpuAffinity: 'Cortex-X3 + A715/A710 big cluster (SD8G2) / A77 (SD865)',
  fsrCostMs: 0.45,
  lsfgReservedMs: 2.2,
  ndkVersion: '28.2.13676358 (16 KB Page-Size Ready)',
  minAndroidTarget: 'android-34 to android-37 (Android 14–17)',
  buildTools: '36.0.0',
  license: 'GPL-3.0-or-later (Eden shader recompiler) · MIT (FSR 1, {fmt})',
};

export interface PipelineStage {
  id: string;
  index: string;
  title: string;
  component: string;
  sourceFiles: string[];
  summary: string;
  mechanics: string[];
}

export const PIPELINE_STAGES: PipelineStage[] = [
  {
    id: 'setup',
    index: '01',
    title: 'Android Setup & Dump Validation',
    component: 'SetupActivity.java · DumpScanner.java',
    sourceFiles: [
      'android/java/io/github/iamwilmar/mhriseport/SetupActivity.java',
      'android/java/io/github/iamwilmar/mhriseport/DumpScanner.java',
      'android/java/io/github/iamwilmar/mhriseport/Game.java',
    ],
    summary:
      'Verifies user-supplied extracted ExeFS, RomFS, and AOC/DLC folders before launching NativeActivity.',
    mechanics: [
      'Checks MANAGE_EXTERNAL_STORAGE permission and persists chosen directory in files/carpeta.txt.',
      'Validates META/ACI0 Title ID (0x0100B04011742000) and v16.0.1 NSO Build ID (55d50ca1...).',
      'Confirms RomFS re_chunk_000.pak + patch_015.pak and writes resolved paths to <datos>/rutas.txt.',
      'Detects double-launch within 10 seconds to recover back to folder picker if boot fails.',
    ],
  },
  {
    id: 'loader',
    index: '02',
    title: 'ARM64 NSO0 Loader & Instruction Patcher',
    component: 'loader (main.cpp · nso.cpp · run.cpp)',
    sourceFiles: [
      'runtime/src/loader/nso.cpp',
      'runtime/src/loader/run.cpp',
      'runtime/src/loader/imports.cpp',
      'runtime/src/loader/tls_slow.S',
      'runtime/src/loader/stub_dispatch.S',
    ],
    summary:
      'Maps game NSO segments directly into executable Android AArch64 memory, patches Horizon-only instructions, and links imports.',
    mechanics: [
      'Decompresses LZ4 .text, .rodata, and .data segments into RWX/RX-mapped memory and applies RELA/GLOB_DAT/JUMP_SLOT relocations.',
      'Scans .text for Horizon SVCs, tpidrro_el0 / tpidr_el0 TLS accesses, and cntpct_el0 / cntvct_el0 / cntfrq_el0 counter reads.',
      'Hooks dl_iterate_phdr so libc++abi libunwind traverses the game’s ~360k FDE entries in .eh_frame_hdr.',
      'Executes nninitStartup → DT_INIT / .init_array constructors → nnMain on a dedicated game thread.',
    ],
  },
  {
    id: 'nnsdk',
    index: '03',
    title: 'libnnsdk.so High-Level Emulation',
    component: '45 C++ Modules · 13,198 LOC',
    sourceFiles: [
      'runtime/src/nnsdk/os.cpp',
      'runtime/src/nnsdk/fs.cpp',
      'runtime/src/nnsdk/hid.cpp',
      'runtime/src/nnsdk/audio.cpp',
      'runtime/src/nnsdk/movie.cpp',
    ],
    summary:
      'Clean-room reimplementation of Nintendo Switch nn::* SDK symbols deduced from observed game calls.',
    mechanics: [
      'nn::os: fiber switching (os_fiber.cpp), pthread-backed threads pinned to big cores, futex sync, and memory heaps.',
      'nn::fs & nn::aoc: RomFS virtual mounts, save data persistence in <datos>/saves, and DLC index mapping.',
      'nn::hid & swkbd: positional controller mapping (Xbox/Retro/USB/BT) + Android keyboard / sin_teclado support.',
      'AAudio output (audio.cpp), MediaCodec video playback (movie.cpp), and POSIX socket/SSL shims.',
    ],
  },
  {
    id: 'nvn',
    index: '04',
    title: 'NVN → Vulkan & Eden Maxwell Recompiler',
    component: 'nvn/ · nvn_shader.cpp · fsr.cpp · lsfg/',
    sourceFiles: [
      'runtime/src/nnsdk/nvn/device.cpp',
      'runtime/src/nnsdk/nvn/executor.cpp',
      'runtime/recompiler/nvn_shader.cpp',
      'runtime/src/nnsdk/nvn/fsr.cpp',
      'runtime/src/nnsdk/nvn/lsfg/framegen.cpp',
    ],
    summary:
      'Translates NVN command buffers and Maxwell shaders into Vulkan 1.1 + SPIR-V with Adreno 650 fixes.',
    mechanics: [
      'Translates Maxwell shader binaries to SPIR-V via Eden recompiler, runs spirv-opt -O, and caches compiled pipelines.',
      'Applies Qualcomm Adreno 650 workarounds: bindless set-1 arrays, OpUnreachable→OpReturn, and shared_to_local.',
      'Scales 1280×720 output to 1920×1080 using AMD FidelityFX FSR 1 (EASU + RCAS compute passes, ~1 ms).',
      'Optional LSFG 2x frame generation interpolates intermediate frames to hit 60 Hz output from a 30 fps game loop.',
    ],
  },
];

export const RUNTIME_FLAGS: RuntimeOptionFlag[] = [
  {
    name: 'lsfg/',
    isDirectory: true,
    category: 'graphics',
    summary: 'Enable LSFG 2x Frame Generation (~60 fps display)',
    detail:
      'Creates a 4-image swapchain and generates an interpolated frame between real 30 fps frames using user-supplied Lossless.dll.',
    defaultEnabled: false,
    extraFileHint: 'Requires Lossless.dll placed inside lsfg/ or Download/Lossless.dll',
  },
  {
    name: '60fps',
    category: 'performance',
    summary: 'Unlock 60 fps presentation mode',
    detail:
      'Removes the 33.3 ms frame pacer cap. Adreno 650 typically sustains ~45 fps in Kamura Village and lower in hunts.',
    defaultEnabled: false,
  },
  {
    name: 'sin_fsr',
    category: 'graphics',
    summary: 'Disable AMD FSR 1 upscaling (use linear blit)',
    detail:
      'Bypasses EASU + RCAS compute shaders and reverts to standard Vulkan vkCmdBlitImage.',
    defaultEnabled: false,
  },
  {
    name: 'sin_fps',
    category: 'diagnostics',
    summary: 'Hide on-screen FPS counter HUD',
    detail:
      'Hides the top-left CPU-drawn FPS overlay (green/amber/red pacing indicator). Also toggleable via the swipe settings drawer.',
    defaultEnabled: false,
  },
  {
    name: 'sin_teclado',
    category: 'input',
    summary: 'Skip software keyboard & auto-fill hunter/palico names',
    detail:
      'Supplies "Flip" (or lines from nombre.txt in the game folder) whenever the game opens nn::swkbd.',
    defaultEnabled: false,
    extraFileHint: 'Optional nombre.txt with custom lines',
  },
  {
    name: 'sin_devolver_copias',
    category: 'performance',
    summary: 'Skip GPU visibility readback to CPU',
    detail:
      'Matches pre-1.7.0 behavior: avoids GPU->CPU occlusion/visibility copyback at the cost of endemic life not rendering.',
    defaultEnabled: false,
  },
  {
    name: 'sin_avisos_version',
    category: 'diagnostics',
    summary: 'Disable GitHub release update check',
    detail:
      'Prevents the single unauthenticated GitHub public API request 8 seconds after boot. App uses zero network traffic when enabled.',
    defaultEnabled: false,
  },
  {
    name: 'con_barras_sistema',
    category: 'graphics',
    summary: 'Keep Android navigation and status bars visible',
    detail:
      'Prevents immersive fullscreen mode from hiding Android system bars when the game window receives focus.',
    defaultEnabled: false,
  },
  {
    name: 'botones_xbox',
    category: 'input',
    summary: 'Force positional Xbox-layout face button mapping',
    detail:
      'Overrides controller auto-detection to read face buttons strictly by physical position (bottom=B, right=A, top=X, left=Y).',
    defaultEnabled: false,
    mutuallyExclusiveWith: 'botones_retro',
  },
  {
    name: 'botones_retro',
    category: 'input',
    summary: 'Force label-based Retro face button mapping',
    detail:
      'Maps face buttons by button name instead of physical position if an external USB/Bluetooth controller is inverted.',
    defaultEnabled: false,
    mutuallyExclusiveWith: 'botones_xbox',
  },
  {
    name: 'sin_bindless_arrays',
    category: 'graphics',
    summary: 'Disable Set 1 dynamic bindless texture arrays',
    detail:
      'Debugging flag: disables cbuf dynamic-index bindless array promotion (reverts to pre-patch behavior).',
    defaultEnabled: false,
  },
  {
    name: 'sin_compartida_privada',
    category: 'graphics',
    summary: 'Disable shared_to_local Workgroup spill optimization',
    detail:
      'Debugging flag: keeps per-invocation register spills in Workgroup shared memory instead of promoting to Private memory.',
    defaultEnabled: false,
  },
  {
    name: 'registro',
    category: 'diagnostics',
    summary: 'Enable verbose line-by-line logging & hang watchdog',
    detail:
      'Flushes every log line immediately and activates watch.cpp thread stack snapshots when stalls occur (slower performance).',
    defaultEnabled: false,
  },
];

export const NVN_PROCS_CATALOG: NvnProcEntry[] = [
  { name: 'nvnBootstrapLoader', module: 'procs.cpp', category: 'Device', notes: 'Primary entry point resolving NVN symbol table via find_proc().' },
  { name: 'nvnDeviceGetProcAddress', module: 'procs.cpp', category: 'Device', notes: 'Dynamic lookup returning implemented Vulkan wrappers or logged stubs.' },
  { name: 'nvnDeviceInitialize', module: 'device.cpp', category: 'Device', notes: 'Initializes VkInstance, VkPhysicalDevice (Adreno 650), and VkDevice.' },
  { name: 'nvnDeviceGetInteger', module: 'device.cpp', category: 'Device', notes: 'Reports alignment, max texture/ubo limits, and NVN capabilities.' },
  { name: 'nvnDeviceGetTextureHandle', module: 'texture.cpp', category: 'Texture & Sampler', notes: 'Packs texture + sampler pool IDs into 64-bit NVN bindless handle.' },
  { name: 'nvnDeviceGetSeparateTextureHandle', module: 'texture.cpp', category: 'Texture & Sampler', notes: 'Separate texture handle used by MH Rise bindless decal & probe arrays.' },
  { name: 'nvnDeviceGetSeparateSamplerHandle', module: 'texture.cpp', category: 'Texture & Sampler', notes: 'Separate sampler handle packed alongside OR mask (0x10b00000).' },
  { name: 'nvnQueueInitialize', module: 'queue.cpp', category: 'Queue', notes: 'Binds Vulkan graphics/compute queue and command pool execution.' },
  { name: 'nvnQueueSubmitCommands', module: 'queue.cpp', category: 'Queue', notes: 'Submits NVN command buffer handles to executor.cpp for Vulkan recording.' },
  { name: 'nvnQueuePresentTexture', module: 'window.cpp', category: 'Window', notes: 'Applies 33.3ms pacing, runs FSR 1 / LSFG 2x, draws HUD, and presents swapchain.' },
  { name: 'nvnQueueFlush', module: 'queue.cpp', category: 'Queue', notes: 'Flushes pending Vulkan submission batches.' },
  { name: 'nvnQueueFinish', module: 'queue.cpp', category: 'Queue', notes: 'Waits for GPU queue idle.' },
  { name: 'nvnCommandBufferInitialize', module: 'cmdbuf.cpp', category: 'CommandBuffer', notes: 'Allocates serialized NVN command stream buffer.' },
  { name: 'nvnCommandBufferBeginRecording', module: 'cmdbuf.cpp', category: 'CommandBuffer', notes: 'Starts recording NVN tokens replayed by executor.cpp.' },
  { name: 'nvnCommandBufferEndRecording', module: 'cmdbuf.cpp', category: 'CommandBuffer', notes: 'Finalizes command token stream and returns NVNcommandHandle.' },
  { name: 'nvnCommandBufferBindProgram', module: 'cmdbuf.cpp', category: 'CommandBuffer', notes: 'Binds Maxwell shader program stages and invalidates dirty pipeline state.' },
  { name: 'nvnCommandBufferBindUniformBuffer', module: 'cmdbuf.cpp', category: 'CommandBuffer', notes: 'Updates cbuf GPU virtual address bindings per shader stage.' },
  { name: 'nvnCommandBufferDrawElements', module: 'cmdbuf.cpp', category: 'CommandBuffer', notes: 'Records indexed draw call with dynamic topology & vertex state.' },
  { name: 'nvnCommandBufferDrawArrays', module: 'cmdbuf.cpp', category: 'CommandBuffer', notes: 'Records non-indexed draw call.' },
  { name: 'nvnCommandBufferDispatchCompute', module: 'cmdbuf.cpp', category: 'CommandBuffer', notes: 'Dispatches Maxwell compute kernel (skinning, culling, post-FX).' },
  { name: 'nvnCommandBufferSetRenderTargets', module: 'cmdbuf.cpp', category: 'CommandBuffer', notes: 'Configures dynamic color attachments and depth/stencil target.' },
  { name: 'nvnCommandBufferBarrier', module: 'cmdbuf.cpp', category: 'CommandBuffer', notes: 'Translates NVN memory/texture barriers to VkPipelineStageFlags.' },
  { name: 'nvnMemoryPoolInitialize', module: 'memory.cpp', category: 'Memory & Buffer', notes: 'Maps Switch GPU address range backed by Vulkan device/host memory.' },
  { name: 'nvnMemoryPoolMap', module: 'memory.cpp', category: 'Memory & Buffer', notes: 'Returns CPU-visible host pointer for coherent memory pools.' },
  { name: 'nvnBufferInitialize', module: 'buffer.cpp', category: 'Memory & Buffer', notes: 'Creates buffer view inside NVN memory pool + GPU virtual address.' },
  { name: 'nvnBufferGetAddress', module: 'buffer.cpp', category: 'Memory & Buffer', notes: 'Returns 64-bit GPU VA resolved by gpu_memory.cpp.' },
  { name: 'nvnTextureInitialize', module: 'texture.cpp', category: 'Texture & Sampler', notes: 'Allocates VkImage, mip/layer views, and format mapping (formats.cpp).' },
  { name: 'nvnTexturePoolInitialize', module: 'texture.cpp', category: 'Texture & Sampler', notes: 'Registers descriptor pool backing MH Rise bindless texture arrays.' },
  { name: 'nvnSamplerInitialize', module: 'texture.cpp', category: 'Texture & Sampler', notes: 'Creates VkSampler with anisotropy, wrap, compare, and LOD clamp.' },
  { name: 'nvnProgramInitialize', module: 'program.cpp', category: 'Program & Shader', notes: 'Initializes shader program container.' },
  { name: 'nvnProgramSetShaders', module: 'program.cpp', category: 'Program & Shader', notes: 'Invokes Eden Maxwell→SPIR-V recompiler, spirv_opt, and SPIR-V disk cache.' },
  { name: 'nvnWindowInitialize', module: 'window.cpp', category: 'Window', notes: 'Creates Android ANativeWindow VkSwapchainKHR (3 images, or 4 for LSFG).' },
  { name: 'nvnWindowAcquireTexture', module: 'window.cpp', category: 'Window', notes: 'Acquires next swapchain backbuffer index and signals NVNsync.' },
  { name: 'nvnSyncInitialize', module: 'queue.cpp', category: 'Sync', notes: 'Creates Vulkan fence/timeline semaphore wrapper.' },
  { name: 'nvnSyncWait', module: 'queue.cpp', category: 'Sync', notes: 'Waits on GPU fence completion with timeout.' },
];

export const SHADER_PATCHES: ShaderPatchEntry[] = [
  {
    id: 'eden-bindless-arrays',
    file: 'tools/patches/eden-bindless-arrays.patch',
    title: 'Bindless Cbuf Dynamic Texture Arrays (Set 1)',
    target: 'NVN / Maxwell IR',
    problem:
      'MH Rise pixel shaders read decal handles from c9[0x5c + 128·i] and reflection probes from c6[0xc83c + 64·i] using dynamic indices, applying (val & 0x7fff) | 0x10b00000. Eden previously capped cbuf descriptor counts to 16 bytes, truncating the array to 1.',
    solution:
      'Extends ConstBufferAddr with and_mask / or_imm, counts descriptors up to the full 64 KB Maxwell cbuf boundary, and promotes dynamic arrays to kBindlessSet (Descriptor Set 1, 16 bindings/stage) with non-uniform indexing.',
    codeSnippet: `struct ConstBufferAddr {
  u32 index; u32 offset;
  IR::U32 dynamic_offset;
  u32 count; bool has_secondary;
  u32 and_mask{~0U}; // MH Rise: 0x7fff
  u32 or_imm{};      // MH Rise: 0x10b00000
};`,
  },
  {
    id: 'eden-unreachable-qualcomm',
    file: 'tools/patches/eden-unreachable-qualcomm.patch',
    title: 'Qualcomm OpUnreachable Misoptimization Fix',
    target: 'Adreno 650 / Qualcomm',
    problem:
      'After an indirect BRX switch jump, Qualcomm’s proprietary Adreno compiler mis-optimizes OpUnreachable—causing hunter face skinning shader 793657b4 to take the zero-weight branch (1/0 → NaN, making the hunter’s head invisible).',
    solution:
      'Adds Profile::has_broken_spirv_unreachable: emits OpReturn instead of OpUnreachable on Adreno drivers so dead switch defaults cannot poison live control flow.',
    codeSnippet: `case IR::AbstractSyntaxNode::Type::Unreachable:
  if (ctx.profile.has_broken_spirv_unreachable) {
    ctx.OpReturn();
  } else {
    ctx.OpUnreachable();
  }
  break;`,
  },
  {
    id: 'shared-to-local-and-spirv-opt',
    file: 'runtime/recompiler/spirv_opt.cpp + nvn_shader.cpp',
    title: 'Per-Invocation Workgroup Spill → Private + spirv-opt -O',
    target: 'SPIRV-Tools',
    problem:
      'NVN’s compiler spills registers to Workgroup shared memory (tid·28 + k) inside switch cases. On Adreno 650, Workgroup stores inside structured gotos zeroed out skinning weights.',
    solution:
      'Proves non-overlapping per-invocation shared windows and promotes them to Private local memory (shared_to_local), then runs SPIRV-Tools -O while validating interface/binding invariance.',
    codeSnippet: `// Face skinning shader 793657b4:
// Proves tid*28 + k windows do not overlap across invocations
// Converts Workgroup storage class → Private, then validates via spirv-opt -O`,
  },
  {
    id: 'eden-invariant-position',
    file: 'tools/patches/eden-invariant-position.patch',
    title: 'Invariant gl_Position for Depth Pre-Pass EQUAL',
    target: 'Adreno 650 / Qualcomm',
    problem:
      'Switch games run a depth pre-pass and redraw geometry with depth compare EQUAL from another shader program. Host FMA contraction differences caused whole triangles to fail EQUAL.',
    solution:
      'Decorates spv::BuiltIn::Position with spv::Decoration::Invariant across all vertex/geometry outputs.',
    codeSnippet: `output_position = DefineOutput(*this, F32[4], invocations, spv::BuiltIn::Position);
Decorate(output_position, spv::Decoration::Invariant);`,
  },
  {
    id: 'eden-draw-parameters',
    file: 'tools/patches/eden-draw-parameters.patch',
    title: 'SPV_KHR_shader_draw_parameters Capability Guard',
    target: 'NVN / Maxwell IR',
    problem:
      'Shaders loading BaseInstance, BaseVertex, or DrawID omitted SPV_KHR_shader_draw_parameters when support_vertex_instance_id was enabled.',
    solution:
      'Emits DrawParameters capability whenever BaseInstance, BaseVertex, or DrawID attributes are loaded.',
    codeSnippet: `if ((!profile.support_vertex_instance_id &&
     (info.loads[IR::Attribute::InstanceId] || info.loads[IR::Attribute::VertexId])) ||
    info.loads[IR::Attribute::BaseInstance] || info.loads[IR::Attribute::BaseVertex] ||
    info.loads[IR::Attribute::DrawID]) {
  ctx.AddExtension("SPV_KHR_shader_draw_parameters");
  ctx.AddCapability(spv::Capability::DrawParameters);
}`,
  },
  {
    id: 'eden-gs-stream0',
    file: 'tools/patches/eden-gs-stream0.patch',
    title: 'Geometry Stream 0 Fallback & IsGeneric Fix',
    target: 'NVN / Maxwell IR',
    problem:
      'Adreno lacks multi-stream geometry shaders, causing EmitVertex(stream 0) to throw NotImplementedException, while IsGeneric() missed Generic31Y..W attributes.',
    solution:
      'Permits stream-0 EmitVertex/EndPrimitive via OpEmitVertex/OpEndPrimitive and fixes Attribute::Generic31W upper bound.',
    codeSnippet: `if (!ctx.profile.support_geometry_streams) {
  if (!stream.IsImmediate() || stream.U32() != 0)
    throw NotImplementedException("Geometry streams");
  ctx.OpEmitVertex();
}`,
  },
];

export const NNSDK_MODULES: NnsdkModuleEntry[] = [
  { file: 'os.cpp', namespace: 'nn::os', lines: 1404, category: 'Core OS & Memory', purpose: 'Threads, core affinity (big Kryo cores), events, mutexes, condition variables, TLS slots.' },
  { file: 'movie.cpp', namespace: 'movie::', lines: 955, category: 'Audio & Video', purpose: 'H.264/VP9 video decoding and audio demuxing via Android AMediaCodec / Extractor.' },
  { file: 'util.cpp', namespace: 'nn::util', lines: 920, category: 'Core OS & Memory', purpose: 'TinyXml, compression, CRC/hash helpers, string formatting, and math utilities.' },
  { file: 'socket.cpp', namespace: 'nn::socket', lines: 854, category: 'Network & Platform', purpose: 'BSD socket wrappers, DNS stubs, and non-blocking poll/select translation.' },
  { file: 'cxx_ios.cpp', namespace: 'std::__1::ios', lines: 763, category: 'C++ Runtime & Libc', purpose: 'Itanium ABI libc++ iostream, locale, and streambuf exports expected by Switch main.' },
  { file: 'swkbd.cpp', namespace: 'nn::swkbd', lines: 760, category: 'Input & UI', purpose: 'Software keyboard bridge to Android input overlay or sin_teclado / nombre.txt.' },
  { file: 'hid_vibration.cpp', namespace: 'nn::hid::Vibration', lines: 606, category: 'Input & UI', purpose: 'HD Rumble packet parsing & motor amplitude translation.' },
  { file: 'fs.cpp', namespace: 'nn::fs', lines: 489, category: 'Filesystem & DLC', purpose: 'RomFS mounting, save data commit/mount in <datos>, and file handle table.' },
  { file: 'cxx.cpp', namespace: 'libc++abi / std', lines: 477, category: 'C++ Runtime & Libc', purpose: 'C++ exception unwinding, guard variables, new/delete, and RTTI symbols.' },
  { file: 'audio.cpp', namespace: 'nn::audio', lines: 464, category: 'Audio & Video', purpose: 'AudioRenderer voice mixer & AAudio low-latency output stream.' },
  { file: 'hid.cpp', namespace: 'nn::hid', lines: 463, category: 'Input & UI', purpose: 'Npad/ProController/Handheld polling with Xbox/Retro positional button mapping.' },
  { file: 'crypto.cpp', namespace: 'nn::crypto', lines: 462, category: 'Network & Platform', purpose: 'AES-128/SHA-256/HMAC-SHA256 primitives.' },
  { file: 'ssl.cpp', namespace: 'nn::ssl', lines: 363, category: 'Network & Platform', purpose: 'TLS context stubs and certificate verification hooks.' },
  { file: 'watch.cpp', namespace: 'nnsdk::watch', lines: 303, category: 'Core OS & Memory', purpose: 'Hang watchdog dumping thread pc/lr/x29 stacks when registro is active.' },
  { file: 'os_memory.cpp', namespace: 'nn::os::Memory', lines: 236, category: 'Core OS & Memory', purpose: 'Heap allocation, virtual address space reservation, and memory protection.' },
  { file: 'teclado_android.cpp', namespace: 'nnsdk::teclado', lines: 228, category: 'Input & UI', purpose: 'JNI bridge for Android soft keyboard text entry.' },
  { file: 'time.cpp', namespace: 'nn::time', lines: 203, category: 'Core OS & Memory', purpose: 'Posix/UserSystemClock/NetworkSystemClock synced to Android steady/wall clock.' },
  { file: 'os_sync.cpp', namespace: 'nn::os', lines: 201, category: 'Core OS & Memory', purpose: 'Futex-backed reader/writer locks, semaphores, and barrier primitives.' },
  { file: 'mem.cpp', namespace: 'nn::mem', lines: 201, category: 'Core OS & Memory', purpose: 'StandardAllocator (dlmalloc-style) heap block manager.' },
  { file: 'os_fiber.cpp', namespace: 'nn::os::Fiber', lines: 200, category: 'Core OS & Memory', purpose: 'Cooperative AArch64 register context switching for Switch fibers.' },
  { file: 'libc_thread.cpp', namespace: 'libc', lines: 200, category: 'C++ Runtime & Libc', purpose: 'pthread TLS keys, atexit, and musl-compatible thread locals.' },
  { file: 'ldn.cpp', namespace: 'nn::ldn', lines: 180, category: 'Network & Platform', purpose: 'Local wireless communication state stubs (offline solo/local mode).' },
  { file: 'prepo.cpp', namespace: 'nn::prepo', lines: 171, category: 'Network & Platform', purpose: 'Play Report telemetry sink (no-op).' },
  { file: 'friends.cpp', namespace: 'nn::friends', lines: 166, category: 'Network & Platform', purpose: 'Friend list and presence stubs.' },
  { file: 'bcat.cpp', namespace: 'nn::bcat', lines: 161, category: 'Network & Platform', purpose: 'Background Content Delivery cache stubs.' },
  { file: 'account.cpp', namespace: 'nn::account', lines: 160, category: 'Network & Platform', purpose: 'Single offline user profile UID & nickname provisioning.' },
  { file: 'oe.cpp', namespace: 'nn::oe', lines: 156, category: 'Core OS & Memory', purpose: 'Operation mode (Handheld/Docked), performance mode, and lifecycle focus events.' },
  { file: 'image.cpp', namespace: 'nn::image', lines: 149, category: 'Graphics & Display', purpose: 'JPEG/PNG encoder/decoder helpers for album & save thumbnails.' },
  { file: 'libc.cpp', namespace: 'libc', lines: 138, category: 'C++ Runtime & Libc', purpose: 'Standard C library shims bridging Nintendo musl ABI to Android bionic.' },
  { file: 'album.cpp', namespace: 'nn::album', lines: 133, category: 'Graphics & Display', purpose: 'Screenshot/album save hooks.' },
  { file: 'err.cpp', namespace: 'nn::err', lines: 108, category: 'Core OS & Memory', purpose: 'Error applet dialog formatting and logging.' },
  { file: 'ec.cpp', namespace: 'nn::ec', lines: 108, category: 'Network & Platform', purpose: 'eShop commerce query stubs (returns empty catalog).' },
  { file: 'codec.cpp', namespace: 'nn::codec', lines: 104, category: 'Audio & Video', purpose: 'Opus hardware/software audio decoder for voice & BGM streams.' },
  { file: 'libc_file.cpp', namespace: 'libc', lines: 103, category: 'C++ Runtime & Libc', purpose: 'fopen/fread/fseek ABI wrappers routing to nn::fs or Android storage.' },
  { file: 'nfp.cpp', namespace: 'nn::nfp', lines: 95, category: 'Input & UI', purpose: 'Amiibo NFC polling stubs.' },
  { file: 'web.cpp', namespace: 'nn::web', lines: 91, category: 'Network & Platform', purpose: 'Offline web applet cancellation shim.' },
  { file: 'diag.cpp', namespace: 'nn::diag', lines: 80, category: 'Core OS & Memory', purpose: 'Abort, log sink, and module symbol info.' },
  { file: 'ngc.cpp', namespace: 'nn::ngc', lines: 79, category: 'Input & UI', purpose: 'Profanity filter pass-through.' },
  { file: 'settings.cpp', namespace: 'nn::settings', lines: 60, category: 'Core OS & Memory', purpose: 'System language (ES/EN/JA), region, and button settings.' },
  { file: 'aoc.cpp', namespace: 'nn::aoc', lines: 54, category: 'Filesystem & DLC', purpose: 'Enumerates and mounts AOC/DLC indices parsed from rutas.txt.' },
  { file: 'vi.cpp', namespace: 'nn::vi', lines: 50, category: 'Graphics & Display', purpose: 'Display layer creation bound to Android NativeWindow.' },
  { file: 'nifm.cpp', namespace: 'nn::nifm', lines: 47, category: 'Network & Platform', purpose: 'Network interface state (reports offline cleanly).' },
  { file: 'nsd.cpp', namespace: 'nn::nsd', lines: 42, category: 'Network & Platform', purpose: 'Nintendo Service Discovery stubs.' },
  { file: 'pctl.cpp', namespace: 'nn::pctl', lines: 11, category: 'Network & Platform', purpose: 'Parental controls check (unrestricted).' },
];

export const SAMPLE_HILOS_LOG = `hilo 'MainThread' (tid 14802)
pc main+0x12a48f0 (via::render::Renderer::waitFrame+0x64)
lr main+0x12a4898 (via::render::Renderer::submit+0x110)
  #0 main+0x12a48f0
  #1 main+0x12a4898
  #2 main+0x0842110
  #3 main+0x00104a4

hilo 'RenderWorker_0' (tid 14819)
pc libnnsdk.so+0x004e210 (nvnQueuePresentTexture+0x148)
lr main+0x29c0114
  #0 libnnsdk.so+0x004e210
  #1 main+0x29c0114
  #2 main+0x29bef08
  #3 main+0x12a3100

hilo 'AudioMixer' (tid 14824)
pc libaaudio.so+0x0018a40
lr libnnsdk.so+0x002490c (nn::audio::RequestUpdateAudioRenderer+0x8c)
  #0 libaaudio.so+0x0018a40
  #1 libnnsdk.so+0x002490c
  #2 main+0x31b0880
  #3 main+0x31af404

hilo 'FsAsyncIO' (tid 14831)
pc libc.so+0x0052180 (syscall+0x1c)
lr libnnsdk.so+0x0019c44 (nn::fs::ReadFile+0xd8)
  #0 libc.so+0x0052180
  #1 libnnsdk.so+0x0019c44
  #2 main+0x1c84020
  #3 main+0x1c83910

hilo 'JobWorker_Big1' (tid 14835)
pc main+0x09c4410 (snow::enemy::BehaviorTree::tick+0x2c)
lr main+0x09c4100
  #0 main+0x09c4410
  #1 main+0x09c4100
  #2 main+0x0641220
  #3 libnnsdk.so+0x0012a00

hilo 'MainThread' (tid 14802)
pc main+0x12a4924 (via::render::Renderer::presentEnd+0x18)
lr main+0x12a48f0 (via::render::Renderer::waitFrame+0x64)
  #0 main+0x12a4924
  #1 main+0x12a48f0
  #2 main+0x0842110
  #3 main+0x00104a4`;
