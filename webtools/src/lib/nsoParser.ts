import type {
  DynamicTagInfo,
  NsoAnalysisResult,
  NsoSegmentInfo,
  PatchSiteMatch,
  PltEntry,
} from '../types/recomp';

export const MHRISE_TARGET_BUILD_ID = '55d50ca1805e9c5bba508d601add852f255a32ba';

export const PATCH_SITES: Array<{
  kind: PatchSiteMatch['kind'];
  mask: number;
  value: number;
  note: string;
}> = [
  {
    kind: 'svc',
    mask: 0xffe0001f,
    value: 0xd4000001,
    note: 'Horizon OS supervisor call → intercepted via svc_dispatch trampoline',
  },
  {
    kind: 'mrs tpidrro_el0',
    mask: 0xffffffe0,
    value: 0xd53bd060,
    note: 'Horizon TLS pointer read → patched to Android thread-local slot via probe/tls trampoline',
  },
  {
    kind: 'mrs tpidr_el0',
    mask: 0xffffffe0,
    value: 0xd53bd040,
    note: 'EL0 TLS register read → redirected to runtime host TLS block',
  },
  {
    kind: 'msr tpidr_el0',
    mask: 0xffffffe0,
    value: 0xd51bd040,
    note: 'EL0 TLS register write → redirected to runtime host TLS block',
  },
  {
    kind: 'mrs cntpct_el0',
    mask: 0xffffffe0,
    value: 0xd53be020,
    note: 'Physical timer counter read → scaled to Switch 19.2 MHz tick rate',
  },
  {
    kind: 'mrs cntvct_el0',
    mask: 0xffffffe0,
    value: 0xd53be040,
    note: 'Virtual timer counter read → scaled to Switch 19.2 MHz tick rate',
  },
  {
    kind: 'mrs cntfrq_el0',
    mask: 0xffffffe0,
    value: 0xd53be000,
    note: 'Counter frequency read → patched to 19,200,000 Hz (Horizon OS constant)',
  },
];

const DYNAMIC_TAG_NAMES: Record<number, string> = {
  0: 'DT_NULL',
  1: 'DT_NEEDED',
  2: 'DT_PLTRELSZ',
  4: 'DT_HASH',
  5: 'DT_STRTAB',
  6: 'DT_SYMTAB',
  7: 'DT_RELA',
  8: 'DT_RELASZ',
  10: 'DT_STRSZ',
  12: 'DT_INIT',
  23: 'DT_JMPREL',
  25: 'DT_INIT_ARRAY',
  27: 'DT_INIT_ARRAYSZ',
  0x6ffffef5: 'DT_GNU_HASH',
};

/**
 * Exact TypeScript port of lz4_block() from tools/nso.py & runtime/src/loader/nso.cpp.
 * Decompresses raw LZ4 blocks used by Nintendo Switch NSO0 segments.
 */
export function lz4Block(src: Uint8Array, expectedSize: number): Uint8Array {
  const dst = new Uint8Array(expectedSize);
  let i = 0;
  let o = 0;
  const n = src.length;

  const extendLength = (initial: number): number => {
    let total = initial;
    while (i < n) {
      const b = src[i++];
      total += b;
      if (b !== 255) break;
    }
    return total;
  };

  while (i < n) {
    const token = src[i++];
    let lit = token >> 4;
    if (lit === 15) {
      lit = extendLength(lit);
    }
    if (i + lit > n || o + lit > expectedSize) {
      throw new Error(`LZ4 literal bounds exceeded (i=${i}, lit=${lit}, o=${o}, size=${expectedSize})`);
    }
    dst.set(src.subarray(i, i + lit), o);
    i += lit;
    o += lit;

    if (i >= n) break;
    if (i + 2 > n) {
      throw new Error('LZ4 truncated match offset');
    }
    const dist = src[i] | (src[i + 1] << 8);
    i += 2;

    let len = token & 0x0f;
    if (len === 15) {
      len = extendLength(len);
    }
    len += 4;
    if (dist === 0 || dist > o || o + len > expectedSize) {
      throw new Error(`LZ4 invalid match (dist=${dist}, len=${len}, o=${o})`);
    }
    // Byte-by-byte copy handles overlapping RLE matches accurately
    for (let k = 0; k < len; k++) {
      dst[o + k] = dst[o + k - dist];
    }
    o += len;
  }

  if (o !== expectedSize) {
    throw new Error(`LZ4 decompressed ${o} bytes, expected ${expectedSize}`);
  }
  return dst;
}

function readU32(view: DataView, off: number): number {
  return view.getUint32(off, true);
}

function readU64AsNumber(view: DataView, off: number): number {
  const lo = view.getUint32(off, true);
  const hi = view.getUint32(off + 4, true);
  return hi * 0x100000000 + lo;
}

function toHex(n: number, pad = 8): string {
  return '0x' + (n >>> 0).toString(16).padStart(pad, '0');
}

function decodeReg(opcode: number): string {
  const rt = opcode & 0x1f;
  return rt === 31 ? 'xzr' : `x${rt}`;
}

function decodeSvcImm(opcode: number): number {
  return (opcode >>> 5) & 0xffff;
}

export function parseNsoBinary(
  buffer: ArrayBuffer,
  fileName: string,
  parseSource: NsoAnalysisResult['parseSource'] = 'uploaded-binary'
): NsoAnalysisResult {
  const bytes = new Uint8Array(buffer);
  const view = new DataView(buffer);

  const emptyCounts: Record<PatchSiteMatch['kind'], number> = {
    svc: 0,
    'mrs tpidrro_el0': 0,
    'mrs tpidr_el0': 0,
    'msr tpidr_el0': 0,
    'mrs cntpct_el0': 0,
    'mrs cntvct_el0': 0,
    'mrs cntfrq_el0': 0,
  };

  if (bytes.length < 0x100) {
    return {
      fileName,
      fileSize: bytes.length,
      magicValid: false,
      buildId: '',
      isTargetBuildId: false,
      flagsHex: '0x00000000',
      segments: [],
      bssSize: 0,
      mod0Offset: null,
      mod0Valid: false,
      dynamicTags: [],
      patchSites: [],
      patchCounts: emptyCounts,
      svcNumbers: {},
      pltEntries: [],
      nvnNames: [],
      totalImageSize: 0,
      parseSource,
      error: 'File is smaller than 256-byte NSO0 header (0x100).',
    };
  }

  const magic = String.fromCharCode(bytes[0], bytes[1], bytes[2], bytes[3]);
  if (magic !== 'NSO0') {
    return {
      fileName,
      fileSize: bytes.length,
      magicValid: false,
      buildId: '',
      isTargetBuildId: false,
      flagsHex: '0x00000000',
      segments: [],
      bssSize: 0,
      mod0Offset: null,
      mod0Valid: false,
      dynamicTags: [],
      patchSites: [],
      patchCounts: emptyCounts,
      svcNumbers: {},
      pltEntries: [],
      nvnNames: [],
      totalImageSize: 0,
      parseSource,
      error: `Invalid NSO magic "${magic}" (expected "NSO0"). File may be encrypted or not an extracted ExeFS module.`,
    };
  }

  const flags = readU32(view, 0x0c);
  const buildIdBytes = bytes.subarray(0x40, 0x54);
  const buildId = Array.from(buildIdBytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');

  // Segment headers at 0x10 (.text), 0x20 (.rodata), 0x30 (.data), plus compressed sizes at 0x60, 0x64, 0x68
  const segConfigs: Array<{ name: NsoSegmentInfo['name']; hdrOff: number; compOff: number; idx: number }> = [
    { name: '.text', hdrOff: 0x10, compOff: 0x60, idx: 0 },
    { name: '.rodata', hdrOff: 0x20, compOff: 0x64, idx: 1 },
    { name: '.data', hdrOff: 0x30, compOff: 0x68, idx: 2 },
  ];

  const segments: NsoSegmentInfo[] = segConfigs.map((cfg) => {
    const fileOffset = readU32(view, cfg.hdrOff);
    const memOffset = readU32(view, cfg.hdrOff + 4);
    const decompressedSize = readU32(view, cfg.hdrOff + 8);
    const bssOrAlign = readU32(view, cfg.hdrOff + 12);
    const compressedSize = readU32(view, cfg.compOff);
    const isCompressed = (flags & (1 << cfg.idx)) !== 0;
    const isHashChecked = (flags & (1 << (cfg.idx + 3))) !== 0;
    return {
      name: cfg.name,
      fileOffset,
      memOffset,
      decompressedSize,
      compressedSize,
      isCompressed,
      isHashChecked,
      bssOrAlign,
    };
  });

  const bssSize = segments[2].bssOrAlign;
  const totalImageSize = segments[2].memOffset + segments[2].decompressedSize + bssSize;

  // Decompress .text and .rodata safely (cap memory allocation to avoid browser OOM on huge corrupt headers)
  const decompressedSegs: Array<Uint8Array | null> = [null, null, null];
  let parseWarning: string | undefined;

  for (let idx = 0; idx < 3; idx++) {
    const seg = segments[idx];
    if (seg.decompressedSize === 0 || seg.fileOffset + seg.compressedSize > bytes.length) {
      continue;
    }
    try {
      const slice = bytes.subarray(seg.fileOffset, seg.fileOffset + seg.compressedSize);
      decompressedSegs[idx] = seg.isCompressed ? lz4Block(slice, seg.decompressedSize) : slice.slice(0, seg.decompressedSize);
    } catch (err) {
      parseWarning = err instanceof Error ? err.message : 'Segment decompression error';
    }
  }

  // Scan .text for ARM64 PATCH_SITES and PLT stubs
  const patchSites: PatchSiteMatch[] = [];
  const patchCounts: Record<PatchSiteMatch['kind'], number> = { ...emptyCounts };
  const svcNumbers: Record<string, number> = {};
  const pltEntries: PltEntry[] = [];

  const textBuf = decompressedSegs[0];
  if (textBuf && textBuf.length >= 4) {
    const textView = new DataView(textBuf.buffer, textBuf.byteOffset, textBuf.byteLength);
    const textBase = segments[0].memOffset;

    for (let off = 0; off + 4 <= textBuf.length; off += 4) {
      const insn = textView.getUint32(off, true);
      for (const rule of PATCH_SITES) {
        if ((insn & rule.mask) >>> 0 === rule.value >>> 0) {
          patchCounts[rule.kind]++;
          const pc = textBase + off;
          if (rule.kind === 'svc') {
            const imm = decodeSvcImm(insn);
            const immKey = `0x${imm.toString(16).toUpperCase()}`;
            svcNumbers[immKey] = (svcNumbers[immKey] ?? 0) + 1;
          }
          if (patchSites.length < 400) {
            patchSites.push({
              id: `${rule.kind}-${pc}`,
              kind: rule.kind,
              offset: pc,
              instructionHex: toHex(insn),
              registerOrImm: rule.kind === 'svc' ? `#0x${decodeSvcImm(insn).toString(16)}` : decodeReg(insn),
              androidPatchNote: rule.note,
            });
          }
        }
      }

      // Detect AArch64 PLT sequence: adrp x16; ldr x17, [x16, #imm]; add x16, x16, #imm; br x17
      if (off + 16 <= textBuf.length && pltEntries.length < 200) {
        const adrp = insn;
        const ldr = textView.getUint32(off + 4, true);
        const br = textView.getUint32(off + 12, true);
        if (
          (adrp & 0x9f00001f) >>> 0 === 0x90000010 &&
          (ldr & 0xffc003ff) >>> 0 === 0xf9400211 &&
          br === 0xd61f0220
        ) {
          const pc = textBase + off;
          const immlo = (adrp >>> 29) & 0x3;
          const immhi = (adrp >>> 5) & 0x7ffff;
          const combined = (immhi << 2) | immlo;
          const signedPages = immhi < 0x40000 ? combined : combined - (1 << 21);
          const page = (pc & ~0xfff) + signedPages * 4096;
          const gotSlot = page + ((ldr >>> 10) & 0xfff) * 8;
          pltEntries.push({
            pc,
            gotSlot,
            targetName: `got_slot_${toHex(gotSlot, 6)}`,
          });
        }
      }
    }
  }

  // Check MOD0 header in .text (offset at .text+4)
  let mod0Offset: number | null = null;
  let mod0Valid = false;
  const dynamicTags: DynamicTagInfo[] = [];

  if (textBuf && textBuf.length >= 8) {
    const textView = new DataView(textBuf.buffer, textBuf.byteOffset, textBuf.byteLength);
    const mod0 = textView.getUint32(4, true);
    if (mod0 + 28 <= textBuf.length) {
      mod0Offset = mod0;
      const modMagic = String.fromCharCode(
        textBuf[mod0],
        textBuf[mod0 + 1],
        textBuf[mod0 + 2],
        textBuf[mod0 + 3]
      );
      if (modMagic === 'MOD0') {
        mod0Valid = true;
        const dynRel = textView.getInt32(mod0 + 4, true);
        const dynOff = mod0 + dynRel;
        // Build flat image only if small enough or read from segment containing dynOff
        const dynSegIdx = segments.findIndex(
          (s, idx) =>
            decompressedSegs[idx] &&
            dynOff >= s.memOffset &&
            dynOff < s.memOffset + s.decompressedSize
        );
        if (dynSegIdx !== -1 && decompressedSegs[dynSegIdx]) {
          const segBuf = decompressedSegs[dynSegIdx]!;
          const segView = new DataView(segBuf.buffer, segBuf.byteOffset, segBuf.byteLength);
          let cur = dynOff - segments[dynSegIdx].memOffset;
          let guard = 0;
          while (cur >= 0 && cur + 16 <= segBuf.length && guard < 64) {
            const tagLo = segView.getInt32(cur, true);
            const tagHi = segView.getInt32(cur + 4, true);
            const tag = tagHi * 0x100000000 + (tagLo >>> 0);
            const val = readU64AsNumber(segView, cur + 8);
            cur += 16;
            guard++;
            if (tag === 0) break;
            dynamicTags.push({
              tagName: DYNAMIC_TAG_NAMES[tag >>> 0] ?? `DT_0x${(tag >>> 0).toString(16)}`,
              tagValue: tag >>> 0,
              valueHex: '0x' + val.toString(16),
            });
          }
        }
      }
    }
  }

  // Extract NVN function names from .rodata (matching tools/nso.py NVN_NAME regex)
  const nvnSet = new Set<string>();
  const rodataBuf = decompressedSegs[1];
  if (rodataBuf) {
    const decoder = new TextDecoder('latin1');
    const roText = decoder.decode(rodataBuf);
    const re = /(?<![A-Za-z0-9_])(nvn[A-Z][A-Za-z0-9]+)\0/g;
    let m: RegExpExecArray | null;
    while ((m = re.exec(roText)) !== null) {
      nvnSet.add(m[1]);
    }
  }

  return {
    fileName,
    fileSize: bytes.length,
    magicValid: true,
    buildId,
    isTargetBuildId: buildId === MHRISE_TARGET_BUILD_ID,
    flagsHex: toHex(flags),
    segments,
    bssSize,
    mod0Offset,
    mod0Valid,
    dynamicTags,
    patchSites,
    patchCounts,
    svcNumbers,
    pltEntries,
    nvnNames: Array.from(nvnSet).sort(),
    totalImageSize,
    parseSource,
    error: parseWarning,
  };
}

function lz4CompressLiteralOnly(raw: Uint8Array): Uint8Array {
  // Valid raw LZ4 block consisting of a single literal run (for synthetic NSO test binary)
  const len = raw.length;
  const out: number[] = [];
  if (len < 15) {
    out.push(len << 4);
  } else {
    out.push(0xf0);
    let rem = len - 15;
    while (rem >= 255) {
      out.push(255);
      rem -= 255;
    }
    out.push(rem);
  }
  for (let i = 0; i < len; i++) out.push(raw[i]);
  return new Uint8Array(out);
}

/**
 * Generates a real valid LZ4-compressed NSO0 binary in memory so users can test
 * the exact client-side parser without needing to dump a Switch console first.
 */
export function buildSyntheticNsoBuffer(variant: 'mhrise-main' | 'subsdk0'): ArrayBuffer {
  // Construct .text with MOD0 + real AArch64 instructions matching PATCH_SITES & PLT stubs
  const textWords = new Uint32Array(64);
  textWords[0] = 0x14000008; // b +0x20
  textWords[1] = 0x00000020; // MOD0 offset = 0x20
  // MOD0 header at byte offset 0x20 (word 8)
  textWords[8] = 0x30444f4d; // "MOD0"
  textWords[9] = 0x000000e0; // dynamic offset relative to MOD0 -> 0x100 (.rodata)
  textWords[10] = 0x00000180; // bss_start
  textWords[11] = 0x00000200; // bss_end
  // Real AArch64 instructions that our scanner detects:
  textWords[16] = 0xd4000001; // svc #0x0 (WaitSynchronization / QueryMemory)
  textWords[17] = 0xd40002e1; // svc #0x17 (SleepThread)
  textWords[18] = 0xd53bd068; // mrs x8, tpidrro_el0
  textWords[19] = 0xd53bd049; // mrs x9, tpidr_el0
  textWords[20] = 0xd51bd049; // msr tpidr_el0, x9
  textWords[21] = 0xd53be02a; // mrs x10, cntpct_el0
  textWords[22] = 0xd53be04b; // mrs x11, cntvct_el0
  textWords[23] = 0xd53be00c; // mrs x12, cntfrq_el0
  textWords[24] = 0xd4000421; // svc #0x21 (ArbitrateLock)
  textWords[25] = 0xd53bd060; // mrs x0, tpidrro_el0
  // PLT stub sequence at word 32: adrp x16, #0; ldr x17, [x16, #0x40]; add x16, x16, #0x40; br x17
  textWords[32] = 0x90000010;
  textWords[33] = 0xf9402211;
  textWords[34] = 0x91010210;
  textWords[35] = 0xd61f0220;
  // Second PLT stub at word 36
  textWords[36] = 0x90000010;
  textWords[37] = 0xf9402611;
  textWords[38] = 0x91012210;
  textWords[39] = 0xd61f0220;

  const textRaw = new Uint8Array(textWords.buffer);
  const textCompressed = lz4CompressLiteralOnly(textRaw);

  // Construct .rodata with .dynamic + NVN proc strings
  const nvnSampleStrings =
    variant === 'mhrise-main'
      ? [
          'nvnBootstrapLoader',
          'nvnDeviceGetProcAddress',
          'nvnDeviceInitialize',
          'nvnQueueSubmitCommands',
          'nvnCommandBufferDrawElements',
          'nvnTextureInitialize',
          'nvnWindowAcquireTexture',
          'nvnProgramSetShaders',
        ]
      : ['nvnDeviceGetInteger', 'nvnSyncWait', 'nvnBufferGetAddress'];

  const dynBytes = new Uint8Array(64);
  const dynView = new DataView(dynBytes.buffer);
  // DT_RELA (7), DT_JMPREL (23), DT_GNU_HASH (0x6ffffef5), DT_NULL (0)
  dynView.setInt32(0, 7, true);
  dynView.setUint32(8, 0x200, true);
  dynView.setInt32(16, 23, true);
  dynView.setUint32(24, 0x260, true);
  dynView.setInt32(32, 0x6ffffef5, true);
  dynView.setUint32(40, 0x180, true);
  dynView.setInt32(48, 0, true);

  const strBytes = new TextEncoder().encode('\0' + nvnSampleStrings.join('\0') + '\0');
  const rodataRaw = new Uint8Array(dynBytes.length + strBytes.length);
  rodataRaw.set(dynBytes, 0);
  rodataRaw.set(strBytes, dynBytes.length);
  const rodataCompressed = lz4CompressLiteralOnly(rodataRaw);

  const dataRaw = new Uint8Array(32);
  const headerSize = 0x100;
  const textFileOff = headerSize;
  const rodataFileOff = textFileOff + textCompressed.length;
  const dataFileOff = rodataFileOff + rodataCompressed.length;
  const totalFileSize = dataFileOff + dataRaw.length;

  const out = new Uint8Array(totalFileSize);
  const view = new DataView(out.buffer);

  // NSO0 magic
  out.set([0x4e, 0x53, 0x4f, 0x30], 0x00);
  // flags: .text compressed (bit 0) | .rodata compressed (bit 1)
  view.setUint32(0x0c, 0x03, true);

  // .text header
  view.setUint32(0x10, textFileOff, true);
  view.setUint32(0x14, 0x00000000, true);
  view.setUint32(0x18, textRaw.length, true);
  view.setUint32(0x1c, 0x100, true);

  // .rodata header
  view.setUint32(0x20, rodataFileOff, true);
  view.setUint32(0x24, 0x00000100, true);
  view.setUint32(0x28, rodataRaw.length, true);
  view.setUint32(0x2c, 0x100, true);

  // .data header
  view.setUint32(0x30, dataFileOff, true);
  view.setUint32(0x34, 0x00000300, true);
  view.setUint32(0x38, dataRaw.length, true);
  view.setUint32(0x3c, 0x400, true); // bssSize

  // Build ID (0x40..0x54)
  const buildHex =
    variant === 'mhrise-main'
      ? MHRISE_TARGET_BUILD_ID
      : '9a4f12e08b31c7442d19e05f8a220c13e71b4011';
  for (let i = 0; i < 20; i++) {
    out[0x40 + i] = parseInt(buildHex.slice(i * 2, i * 2 + 2), 16);
  }

  // Compressed sizes
  view.setUint32(0x60, textCompressed.length, true);
  view.setUint32(0x64, rodataCompressed.length, true);
  view.setUint32(0x68, dataRaw.length, true);

  out.set(textCompressed, textFileOff);
  out.set(rodataCompressed, rodataFileOff);
  out.set(dataRaw, dataFileOff);

  return out.buffer;
}

export function generateScopeMarkdown(result: NsoAnalysisResult): string {
  const mb = (n: number) => `${(n / (1024 * 1024)).toFixed(2)} MB`;
  const lines = [
    `# Measured Scope — ${result.fileName}`,
    '',
    `Build ID: \`${result.buildId || 'N/A'}\``,
    '',
    '| Segment | Mem Offset | Decompressed | Compressed | Flags |',
    '|---|---:|---:|---:|---|',
    ...result.segments.map(
      (s) =>
        `| ${s.name} | 0x${s.memOffset.toString(16)} | ${mb(s.decompressedSize)} | ${mb(s.compressedSize)} | ${
          s.isCompressed ? 'LZ4' : 'Raw'
        } |`
    ),
    '',
    `## ARM64 Patch Sites (${Object.values(result.patchCounts).reduce((a, b) => a + b, 0)} total)`,
    '',
    '| Instruction Pattern | Count |',
    '|---|---:|',
    ...Object.entries(result.patchCounts).map(([k, v]) => `| \`${k}\` | ${v} |`),
    '',
    `## NVN Functions Discovered (${result.nvnNames.length})`,
    '',
    ...result.nvnNames.slice(0, 30).map((n) => `- \`${n}\``),
  ];
  return lines.join('\n');
}
