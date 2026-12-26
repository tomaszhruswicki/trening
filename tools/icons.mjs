// Generuje ikony PNG bez zależności: czarne tło, cztery słupki (tydzień treningu).
import fs from "fs"; import zlib from "zlib";
const crcT = new Uint32Array(256).map((_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc = b => { let c = 0xffffffff; for (const x of b) c = crcT[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
const chunk = (t, d) => { const l = Buffer.alloc(4); l.writeUInt32BE(d.length); const td = Buffer.concat([Buffer.from(t), d]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([l, td, c]); };
function png(S) {
  const bg = [0, 0, 0], col = [[235, 226, 217], [204, 221, 71], [235, 226, 217], [162, 60, 223]], hs = [0.24, 0.38, 0.30, 0.54], w = 0.105, step = 0.155, x0 = 0.5 - 1.5 * step, base = 0.77;
  const raw = Buffer.alloc((S * 3 + 1) * S);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const fx = (x + 0.5) / S, fy = (y + 0.5) / S; let c = bg;
    hs.forEach((h, i) => { const dx = Math.abs(fx - (x0 + i * step)), r = w / 2, top = base - h; if (dx <= r && fy <= base && fy >= top && (fy >= top + r || dx ** 2 + (fy - top - r) ** 2 <= r * r)) c = col[i]; });
    raw.set(c, y * (S * 3 + 1) + 1 + x * 3);
  }
  const ih = Buffer.alloc(13); ih.writeUInt32BE(S, 0); ih.writeUInt32BE(S, 4); ih[8] = 8; ih[9] = 2;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", ih), chunk("IDAT", zlib.deflateSync(raw, { level: 9 })), chunk("IEND", Buffer.alloc(0))]);
}
for (const s of [180, 192, 512]) fs.writeFileSync(new URL(`../icons/icon-${s}.png`, import.meta.url), png(s));
