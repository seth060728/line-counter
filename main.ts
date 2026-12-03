// Fastest Line Counter — main.ts
//
// Reads the single .in file from /input and writes three lines to
// /output/<id>.out:
//   1. how many lines the text holds
//   2. how many distinct lines it holds
//   3. the most repeated line, one space, and how many times it appears
//
// Line rules (from the brief):
// - A line break is LF, or CR followed by LF. The break itself is not
//   part of the line, so a CRLF ending and an LF ending give the same line.
// - A text that ends with a line break has no empty line after it.
// - Two lines are the same when their bytes are equal: case, spaces and
//   the exact UTF-8 encoding all count.
// - Ties for most repeated go to the line that is smallest in byte
//   order (raw UTF-8 bytes, not JavaScript string order).
// - An empty file still counts as one line: the empty line, seen once.
//
// Speed notes:
// - One pass over the input buffer; line breaks are found with
//   Buffer.indexOf, which is native code.
// - Distinct lines live in an open-addressing hash table keyed by a
//   32-bit hash of the line's bytes. A hit is only trusted after a
//   byte-exact comparison, so hash collisions can never corrupt a count.
// - No strings are ever decoded from the input and no per-line objects
//   are allocated: the table stores [hash, start, length, count] as flat
//   Int32Array rows, so the garbage collector has nothing to do.

import * as fs from 'node:fs';

// Bytes that end a line. A CR only ever counts when it sits directly
// before an LF; a lone CR inside a line is an ordinary byte.
const LF = 10;
const CR = 13;

// How big the hash table starts, chosen from the input size so the large
// tests never grow it mid-run. The table is kept at most half full, so
// `limit` is always size / 2 and a row id never exceeds it.
function startingSize(bytes: number): number {
  if (bytes < 4096) return 1024;
  if (bytes < 131072) return 32768;
  if (bytes < 1048576) return 262144;
  if (bytes < 4194304) return 1048576;
  if (bytes < 16777216) return 2097152;
  return 4194304;
}

// Mix a line's bytes into a 32-bit hash, eight bytes at a time. Words are
// assembled by hand from the buffer (no DataView call per word) and mixed
// with multiply-xor steps; the seed carries the line length so lines that
// share a prefix still hash apart.
function lineHash(buf: Buffer, start: number, end: number): number {
  let h = Math.imul((end - start) ^ 0x9e3779b9, 0x85ebca6b);
  let i = start;
  const stop8 = end - 7;
  while (i < stop8) {
    const w0 = buf[i] | (buf[i + 1] << 8) | (buf[i + 2] << 16) | (buf[i + 3] << 24);
    h = Math.imul(h ^ w0, 0x85ebca6b);
    h ^= h >>> 13;
    const w1 = buf[i + 4] | (buf[i + 5] << 8) | (buf[i + 6] << 16) | (buf[i + 7] << 24);
    h = Math.imul(h ^ w1, 0xc2b2ae35);
    h ^= h >>> 13;
    i += 8;
  }
  if (i < end - 3) {
    const w = buf[i] | (buf[i + 1] << 8) | (buf[i + 2] << 16) | (buf[i + 3] << 24);
    h = Math.imul(h ^ w, 0x85ebca6b);
    h ^= h >>> 13;
    i += 4;
  }
  if (i < end) {
    let w = buf[i];
    if (i + 1 < end) w |= buf[i + 1] << 8;
    if (i + 2 < end) w |= buf[i + 2] << 16;
    h = Math.imul(h ^ w, 0x85ebca6b);
  }
  h ^= h >>> 16;
  h = Math.imul(h, 0xc2b2ae35);
  h ^= h >>> 13;
  return h;
}

// Count the lines of `input` and build the three-line answer.
function solve(input: Buffer): Buffer {
  const n = input.length;

  // An empty file still holds one line: the empty line, seen once.
  if (n === 0) return Buffer.from('1\n1\n 1\n', 'ascii');

  let size = startingSize(n);
  let mask = size - 1;
  let limit = size >>> 1;
  let slots = new Int32Array(size); // 0 = empty, otherwise the 1-based row id
  let rows = new Int32Array((limit + 1) * 4); // per row: [hash, start, length, count]

  let total = 0;
  let distinct = 0;
  let cursor = 0;

  while (cursor < n) {
    // Find the next line break; the line runs up to it, or to the end
    // of the file when there is no further break.
    const br = input.indexOf(LF, cursor);
    let lineEnd: number;
    let next: number;
    if (br === -1) {
      lineEnd = n;
      next = n;
    } else {
      lineEnd = br > cursor && input[br - 1] === CR ? br - 1 : br;
      next = br + 1;
    }
    const len = lineEnd - cursor;
    const h = lineHash(input, cursor, lineEnd);
    total++;

    // Linear probe: walk slots until the line is found or an empty one.
    let slot = h & mask;
    for (;;) {
      const id = slots[slot];
      if (id === 0) {
        // First sight of this line: open a new row for it.
        distinct++;
        const base = distinct * 4;
        rows[base] = h;
        rows[base + 1] = cursor;
        rows[base + 2] = len;
        rows[base + 3] = 1;
        slots[slot] = distinct;

        // Keep the table at most half full: double it before it fills.
        if (distinct >= limit) {
          const newSize = size * 2;
          const newMask = newSize - 1;
          const newLimit = newSize >>> 1;
          const newSlots = new Int32Array(newSize);
          const newRows = new Int32Array((newLimit + 1) * 4);
          newRows.set(rows);
          for (let r = 1; r <= distinct; r++) {
            let s = newRows[r * 4] & newMask;
            while (newSlots[s] !== 0) s = (s + 1) & newMask;
            newSlots[s] = r;
          }
          size = newSize;
          mask = newMask;
          limit = newLimit;
          slots = newSlots;
          rows = newRows;
        }
        break;
      }

      const base = id * 4;
      if (rows[base] === h && rows[base + 2] === len) {
        // Same hash and same length: prove the bytes are really equal
        // before counting this line as a repeat.
        const seen = rows[base + 1];
        let same = true;
        if (len > 0) {
          if (len <= 32) {
            // Compare four bytes at a time, then the tail byte by byte.
            let a = cursor;
            let b = seen;
            const stop = cursor + len - 3;
            while (a < stop) {
              const wa = input[a] | (input[a + 1] << 8) | (input[a + 2] << 16) | (input[a + 3] << 24);
              const wb = input[b] | (input[b + 1] << 8) | (input[b + 2] << 16) | (input[b + 3] << 24);
              if (wa !== wb) {
                same = false;
                break;
              }
              a += 4;
              b += 4;
            }
            if (same) {
              while (a < lineEnd) {
                if (input[a] !== input[b]) {
                  same = false;
                  break;
                }
                a++;
                b++;
              }
            }
          } else {
            same = input.compare(input, seen, seen + len, cursor, lineEnd) === 0;
          }
        }
        if (same) {
          rows[base + 3]++;
          break;
        }
      }

      slot = (slot + 1) & mask;
    }

    cursor = next;
  }

  // Winner: the highest count; a tie goes to the smallest line in byte
  // order (raw bytes, not JavaScript string order).
  let bestStart = rows[5];
  let bestLen = rows[6];
  let bestCount = rows[7];
  for (let id = 2; id <= distinct; id++) {
    const base = id * 4;
    const c = rows[base + 3];
    if (c < bestCount) continue;
    if (c > bestCount) {
      bestCount = c;
      bestStart = rows[base + 1];
      bestLen = rows[base + 2];
      continue;
    }
    const s = rows[base + 1];
    const l = rows[base + 2];
    // compare() weighs the receiver's slice against the target's, so a
    // positive result means the challenger is the smaller line.
    if (input.compare(input, s, s + l, bestStart, bestStart + bestLen) > 0) {
      bestStart = s;
      bestLen = l;
    }
  }

  const head = total + '\n' + distinct + '\n';
  const tail = ' ' + bestCount + '\n';
  const out = Buffer.allocUnsafe(head.length + bestLen + tail.length);
  out.write(head, 0, 'ascii');
  if (bestLen > 0) input.copy(out, head.length, bestStart, bestStart + bestLen);
  out.write(tail, head.length + bestLen, 'ascii');
  return out;
}

// --- entry point: one .in file in /input, one .out file in /output ---

const names = fs.readdirSync('/input');
const inName = names.find((f) => f.endsWith('.in')) ?? names[0];
fs.mkdirSync('/output', { recursive: true });
fs.writeFileSync(
  '/output/' + inName.slice(0, -3) + '.out',
  solve(fs.readFileSync('/input/' + inName)),
);
