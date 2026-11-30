import type { DumpScanFileEntry, DumpScanReport, NpdmCheckResult } from '../types/recomp';
import { MHRISE_TARGET_BUILD_ID } from './nsoParser';

export const GAME_CONSTANTS = {
  NAME: 'Monster Hunter Rise',
  APP_ID: 0x0100b04011742000n,
  APP_ID_HEX: '0100B04011742000',
  VERSION: '16.0.1',
  BUILD_ID: MHRISE_TARGET_BUILD_ID,
  ROMFS_MARKER: 're_chunk_000.pak',
  UPDATE_MARKER: 're_chunk_000.pak.patch_015.pak',
  DLC_MARKER: 're_dlc_000.pak',
};

function magicAt(bytes: Uint8Array, at: number, expected: string): boolean {
  if (at + expected.length > bytes.length) return false;
  for (let i = 0; i < expected.length; i++) {
    if (bytes[at + i] !== expected.charCodeAt(i)) return false;
  }
  return true;
}

function readLeU32(bytes: Uint8Array, at: number): number {
  return (
    (bytes[at] | (bytes[at + 1] << 8) | (bytes[at + 2] << 16) | (bytes[at + 3] << 24)) >>> 0
  );
}

function readLeU64BigInt(bytes: Uint8Array, at: number): bigint {
  let v = 0n;
  for (let k = 7; k >= 0; k--) {
    v = (v << 8n) | BigInt(bytes[at + k] & 0xff);
  }
  return v;
}

export function validateNpdmBytes(bytes: Uint8Array): NpdmCheckResult {
  if (bytes.length < 0x80) {
    return {
      validMagic: false,
      aci0Valid: false,
      titleIdHex: '0000000000000000',
      matchesMhrise: false,
      mainThreadStackSize: 0,
      titleName: '',
      error: 'main.npdm is smaller than minimum 0x80 bytes.',
    };
  }
  if (!magicAt(bytes, 0, 'META')) {
    return {
      validMagic: false,
      aci0Valid: false,
      titleIdHex: '0000000000000000',
      matchesMhrise: false,
      mainThreadStackSize: 0,
      titleName: '',
      error: 'Missing META magic at offset 0x00 (encrypted or invalid NPDM).',
    };
  }

  const mainThreadStackSize = readLeU32(bytes, 0x1c);
  const titleName = new TextDecoder('utf-8')
    .decode(bytes.subarray(0x20, 0x30))
    .replace(/\0+$/, '');

  const aciOffset = readLeU32(bytes, 0x70);
  if (aciOffset + 0x18 > bytes.length || !magicAt(bytes, aciOffset, 'ACI0')) {
    return {
      validMagic: true,
      aci0Valid: false,
      titleIdHex: '0000000000000000',
      matchesMhrise: false,
      mainThreadStackSize,
      titleName,
      error: 'Missing ACI0 section at offset specified by META+0x70.',
    };
  }

  const tid = readLeU64BigInt(bytes, aciOffset + 0x10);
  const titleIdHex = tid.toString(16).toUpperCase().padStart(16, '0');
  const matchesMhrise = tid === GAME_CONSTANTS.APP_ID;

  return {
    validMagic: true,
    aci0Valid: true,
    titleIdHex,
    matchesMhrise,
    mainThreadStackSize,
    titleName,
  };
}

/**
 * Direct port of DumpScanner.java's ExeFS / RomFS / DLC verification logic.
 */
export function scanDumpEntries(entries: DumpScanFileEntry[]): DumpScanReport {
  let exefsPath: string | null = null;
  let exefsProblem: string | null = null;
  let romfsPath: string | null = null;
  let romfsProblem: string | null = null;
  let npdmResult: NpdmCheckResult | null = null;
  let nsoBuildId: string | null = null;
  const dlcSet = new Set<number>();
  let unknownDlcCount = 0;

  // Group files by parent directory
  const dirs = new Map<string, DumpScanFileEntry[]>();
  for (const entry of entries) {
    const norm = entry.path.replace(/\\/g, '/').replace(/^\/+/, '');
    const slash = norm.lastIndexOf('/');
    const parent = slash === -1 ? '/' : norm.slice(0, slash);
    const list = dirs.get(parent) ?? [];
    list.push({ ...entry, path: norm });
    dirs.set(parent, list);
  }

  const TITLE_ID_RE = /0100([0-9a-fA-F]{12})/;

  for (const [dirPath, files] of dirs.entries()) {
    const byName = new Map<string, DumpScanFileEntry>();
    for (const f of files) {
      const name = f.path.slice(f.path.lastIndexOf('/') + 1);
      byName.set(name, f);
    }

    // Check ExeFS (contains main + main.npdm)
    if (!exefsPath && byName.has('main') && byName.has('main.npdm')) {
      const npdmFile = byName.get('main.npdm')!;
      const mainFile = byName.get('main')!;
      if (npdmFile.data && mainFile.data) {
        npdmResult = validateNpdmBytes(npdmFile.data);
        if (!npdmResult.validMagic || !npdmResult.aci0Valid || !magicAt(mainFile.data, 0, 'NSO0')) {
          exefsProblem = `The ExeFS in "${dirPath}" is encrypted or not an extracted ExeFS.`;
        } else {
          nsoBuildId = Array.from(mainFile.data.subarray(0x40, 0x54))
            .map((b) => b.toString(16).padStart(2, '0'))
            .join('');
          if (!npdmResult.matchesMhrise) {
            exefsProblem = `The ExeFS in "${dirPath}" belongs to Title ID 0x${npdmResult.titleIdHex} (expected 0x${GAME_CONSTANTS.APP_ID_HEX}).`;
          } else if (nsoBuildId !== GAME_CONSTANTS.BUILD_ID) {
            exefsProblem = `ExeFS Build ID ${nsoBuildId.slice(0, 16)}… does not match version ${GAME_CONSTANTS.VERSION} (${GAME_CONSTANTS.BUILD_ID.slice(0, 16)}…). Extract again with update ${GAME_CONSTANTS.VERSION} applied.`;
          } else {
            exefsPath = dirPath;
            exefsProblem = null;
          }
        }
      } else {
        // Metadata-only folder selection check
        exefsPath = dirPath;
      }
    }

    // Check RomFS markers
    if (!romfsPath && byName.has(GAME_CONSTANTS.ROMFS_MARKER)) {
      if (byName.has(GAME_CONSTANTS.UPDATE_MARKER)) {
        romfsPath = dirPath;
        romfsProblem = null;
      } else {
        romfsProblem = `RomFS in "${dirPath}" lacks ${GAME_CONSTANTS.UPDATE_MARKER} (update ${GAME_CONSTANTS.VERSION}).`;
      }
    }

    // Check DLC markers
    if (byName.has(GAME_CONSTANTS.DLC_MARKER)) {
      const m = dirPath.match(TITLE_ID_RE);
      let index = -1;
      if (m) {
        const tid = BigInt('0x0100' + m[1]);
        index = Number(tid - GAME_CONSTANTS.APP_ID - 0x1000n);
      } else {
        const parts = dirPath.split('/');
        const last = parts[parts.length - 1];
        const prev = parts[parts.length - 2];
        if (prev === 'aoc' && /^\d+$/.test(last)) {
          index = parseInt(last, 10);
        }
      }
      if (index > 0 && index < 4096) {
        dlcSet.add(index);
      } else {
        unknownDlcCount++;
      }
    }
  }

  const dlcIndices = Array.from(dlcSet).sort((a, b) => a - b);
  const ready = Boolean(exefsPath && romfsPath && !exefsProblem && !romfsProblem);

  const rutasLines = [
    "# Written by the app's start screen: where each part of the game files is.",
    `exefs=${exefsPath ?? '<missing>'}`,
    `romfs=${romfsPath ?? '<missing>'}`,
    ...dlcIndices.map((idx) => `aoc ${idx}=/storage/emulated/0/mhrise/aoc/${idx}`),
  ];

  return {
    exefsPath,
    exefsProblem,
    romfsPath,
    romfsProblem,
    npdmResult,
    nsoBuildId,
    dlcIndices,
    unknownDlcCount,
    ready,
    rutasTxt: rutasLines.join('\n'),
  };
}

export function buildSyntheticNpdmBytes(validGame = true): Uint8Array {
  const buf = new Uint8Array(0x100);
  const view = new DataView(buf.buffer);
  // META magic
  buf.set([0x4d, 0x45, 0x54, 0x41], 0x00);
  // MainThreadStackSize at 0x1C (1 MB)
  view.setUint32(0x1c, 0x00100000, true);
  // Title name
  buf.set(new TextEncoder().encode('Application'), 0x20);
  // ACI0 offset at 0x70 -> 0x80
  view.setUint32(0x70, 0x80, true);
  // ACI0 magic at 0x80
  buf.set([0x41, 0x43, 0x49, 0x30], 0x80);
  // Title ID at ACI0 + 0x10 (0x90)
  const tid = validGame ? GAME_CONSTANTS.APP_ID : 0x01006a800016e000n;
  for (let k = 0; k < 8; k++) {
    buf[0x90 + k] = Number((tid >> BigInt(k * 8)) & 0xffn);
  }
  return buf;
}
