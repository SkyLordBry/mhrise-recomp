import type { ThreadSnapshot } from '../types/recomp';

/**
 * Exact TypeScript port of tools/hilos.py:
 * Parses runtime thread dumps (<datos>/hilos or watchdog logs) into deduplicated latest thread frames.
 */
export function parseHilosLog(rawText: string, filter = ''): ThreadSnapshot[] {
  const blocks = rawText.split(/\n(?=hilo ')/);
  const latest = new Map<string, ThreadSnapshot>();

  for (const block of blocks) {
    const header = block.match(/^hilo '([^']*)' \(tid (\d+)\)/);
    if (!header) continue;
    const [, name, tid] = header;
    const pcMatch = block.match(/^pc (\S+)/m);
    const lrMatch = block.match(/^lr (\S+)/m);
    const frames: string[] = [];
    const frameRe = /^  #\d+\s+(\S+)/gm;
    let fm: RegExpExecArray | null;
    while ((fm = frameRe.exec(block)) !== null && frames.length < 4) {
      frames.push(fm[1]);
    }
    latest.set(tid, {
      tid,
      name,
      pc: pcMatch ? pcMatch[1] : '?',
      lr: lrMatch ? lrMatch[1] : '?',
      frames,
    });
  }

  const normalizedFilter = filter.trim().toLowerCase();
  return Array.from(latest.values())
    .filter((t) => !normalizedFilter || t.name.toLowerCase().includes(normalizedFilter))
    .sort((a, b) => a.name.localeCompare(b.name));
}
