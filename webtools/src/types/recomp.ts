export type WorkspaceTab =
  | 'overview'
  | 'nso-analyzer'
  | 'dump-scanner'
  | 'nvn-shader'
  | 'nnsdk-hilos';

export type TargetDeviceId = 'iqoo-neo9-sd8g2' | 'retroid-sd865';
export type AndroidVersionId = 'android-14' | 'android-15' | 'android-16' | 'android-17';

export interface AndroidVersionProfile {
  id: AndroidVersionId;
  label: string;
  apiLevel: number;
  codename: string;
  originOsVersion: string;
  pageSizeKb: 4 | 16;
  edgeToEdgeMandatory: boolean;
  predictiveBack: boolean;
  vulkanBaseline: string;
  storagePolicy: string;
  freezerPolicy: string;
  linkerFlags: string;
  summary: string;
}

export interface DeviceProfile {
  id: TargetDeviceId;
  name: string;
  osLabel: string;
  soc: string;
  cpuTopology: string;
  pinnedCores: string;
  gpu: string;
  vulkanApi: string;
  targetFrameRate: number;
  frameBudgetMs: number;
  freeMemoryBudgetGb: number;
  displayMode: string;
  fsrCostMs: number;
  lsfgReservedMs: number;
  nonUniformIndexingNative: boolean;
  recommendedFlags: string[];
  notes: string;
}

export interface StabilityCheckItem {
  id: string;
  area:
    | 'OriginOS Scheduler'
    | 'Adreno 740 Vulkan'
    | 'Memory & Storage'
    | 'Display & Input'
    | 'Android 14–17 ABI & Page Size';
  minApi: number;
  title: string;
  setting: string;
  reason: string;
  adbHint?: string;
}

export interface NsoSegmentInfo {
  name: '.text' | '.rodata' | '.data';
  fileOffset: number;
  memOffset: number;
  decompressedSize: number;
  compressedSize: number;
  isCompressed: boolean;
  isHashChecked: boolean;
  bssOrAlign: number;
}

export interface PatchSiteMatch {
  id: string;
  kind:
    | 'svc'
    | 'mrs tpidrro_el0'
    | 'mrs tpidr_el0'
    | 'msr tpidr_el0'
    | 'mrs cntpct_el0'
    | 'mrs cntvct_el0'
    | 'mrs cntfrq_el0';
  offset: number;
  instructionHex: string;
  registerOrImm: string;
  androidPatchNote: string;
}

export interface PltEntry {
  pc: number;
  gotSlot: number;
  targetName: string;
}

export interface DynamicTagInfo {
  tagName: string;
  tagValue: number;
  valueHex: string;
}

export interface NsoAnalysisResult {
  fileName: string;
  fileSize: number;
  magicValid: boolean;
  buildId: string;
  isTargetBuildId: boolean;
  flagsHex: string;
  segments: NsoSegmentInfo[];
  bssSize: number;
  mod0Offset: number | null;
  mod0Valid: boolean;
  dynamicTags: DynamicTagInfo[];
  patchSites: PatchSiteMatch[];
  patchCounts: Record<PatchSiteMatch['kind'], number>;
  svcNumbers: Record<string, number>;
  pltEntries: PltEntry[];
  nvnNames: string[];
  totalImageSize: number;
  parseSource: 'uploaded-binary' | 'synthetic-sample' | 'repo-profile';
  error?: string;
}

export interface NpdmCheckResult {
  validMagic: boolean;
  aci0Valid: boolean;
  titleIdHex: string;
  matchesMhrise: boolean;
  mainThreadStackSize: number;
  titleName: string;
  error?: string;
}

export interface DumpScanFileEntry {
  path: string;
  size: number;
  data?: Uint8Array;
}

export interface DumpScanReport {
  exefsPath: string | null;
  exefsProblem: string | null;
  romfsPath: string | null;
  romfsProblem: string | null;
  npdmResult: NpdmCheckResult | null;
  nsoBuildId: string | null;
  dlcIndices: number[];
  unknownDlcCount: number;
  ready: boolean;
  rutasTxt: string;
}

export interface RuntimeOptionFlag {
  name: string;
  isDirectory?: boolean;
  category: 'performance' | 'graphics' | 'input' | 'diagnostics';
  summary: string;
  detail: string;
  defaultEnabled: boolean;
  mutuallyExclusiveWith?: string;
  extraFileHint?: string;
}

export interface NvnProcEntry {
  name: string;
  module: string;
  category: 'Device' | 'Queue' | 'CommandBuffer' | 'Window' | 'Texture & Sampler' | 'Memory & Buffer' | 'Program & Shader' | 'Sync';
  notes: string;
}

export interface ShaderPatchEntry {
  id: string;
  file: string;
  title: string;
  target: 'Adreno 650 / Qualcomm' | 'NVN / Maxwell IR' | 'SPIRV-Tools';
  problem: string;
  solution: string;
  codeSnippet: string;
}

export interface NnsdkModuleEntry {
  file: string;
  namespace: string;
  lines: number;
  category: 'Core OS & Memory' | 'Filesystem & DLC' | 'Graphics & Display' | 'Input & UI' | 'Audio & Video' | 'Network & Platform' | 'C++ Runtime & Libc';
  purpose: string;
}

export interface ThreadSnapshot {
  tid: string;
  name: string;
  pc: string;
  lr: string;
  frames: string[];
}
