/* Generates the PWA icons in icons/ from the favicon design in index.html: a dark rounded
   tile with a yellow bar. Zero dependencies — rasterizes with supersampling and encodes
   PNG with node's built-in zlib. Run: node tools/make-icons.js */

const { deflateSync } = require('zlib');
const { mkdirSync, writeFileSync } = require('fs');
const path = require('path');

const DARK = [0x1a, 0x1d, 0x21];
const YELLOW = [0xff, 0xe1, 0x4d];

// Geometry in the favicon's 32x32 coordinate space.
const TILE = { x: 3, y: 3, w: 26, h: 26, r: 5 };
const BAR = { x: 8, y: 18, w: 16, h: 6, r: 1 };
const SS = 4; // supersampling factor for smooth edges

function inRoundedRect(px, py, rc) {
  if (px < rc.x || px > rc.x + rc.w || py < rc.y || py > rc.y + rc.h) return false;
  const dx = Math.max(rc.x + rc.r - px, 0, px - (rc.x + rc.w - rc.r));
  const dy = Math.max(rc.y + rc.r - py, 0, py - (rc.y + rc.h - rc.r));
  return dx * dx + dy * dy <= rc.r * rc.r;
}

/* The maskable variant fills the whole canvas with the tile color (Android masks the edges);
   the regular variant keeps the rounded tile with transparency around it. */
function render(size, maskable) {
  const scale = size / 32;
  const rgba = Buffer.alloc(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let yellow = 0;
      let dark = 0;
      for (let sy = 0; sy < SS; sy++) {
        for (let sx = 0; sx < SS; sx++) {
          const u = (x + (sx + 0.5) / SS) / scale;
          const v = (y + (sy + 0.5) / SS) / scale;
          if (inRoundedRect(u, v, BAR)) yellow++;
          else if (maskable || inRoundedRect(u, v, TILE)) dark++;
        }
      }
      // Blend the bar over the tile where they overlap, straight alpha against the background.
      const cover = yellow + dark;
      const o = (y * size + x) * 4;
      if (cover > 0) {
        rgba[o] = Math.round((YELLOW[0] * yellow + DARK[0] * dark) / cover);
        rgba[o + 1] = Math.round((YELLOW[1] * yellow + DARK[1] * dark) / cover);
        rgba[o + 2] = Math.round((YELLOW[2] * yellow + DARK[2] * dark) / cover);
        rgba[o + 3] = Math.round((255 * cover) / (SS * SS));
      }
    }
  }
  return rgba;
}

/* ---------- minimal PNG encoder (8-bit RGBA, filter 0) ---------- */

let CRC_TABLE;
function crc32(buf) {
  if (!CRC_TABLE) {
    CRC_TABLE = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      CRC_TABLE[n] = c >>> 0;
    }
  }
  let crc = 0xffffffff;
  for (const byte of buf) crc = CRC_TABLE[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const typeBuf = Buffer.from(type, 'ascii');
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])));
  return Buffer.concat([len, typeBuf, data, crc]);
}

function pngEncode(rgba, w, h) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // color type: RGBA
  const raw = Buffer.alloc((w * 4 + 1) * h);
  for (let y = 0; y < h; y++) {
    rgba.copy(raw, y * (w * 4 + 1) + 1, y * w * 4, (y + 1) * w * 4);
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

/* ---------- run ---------- */

const OUTPUTS = [
  ['icon-192.png', 192, false],
  ['icon-512.png', 512, false],
  ['maskable-512.png', 512, true],
];

const outDir = path.join(__dirname, '..', 'icons');
mkdirSync(outDir, { recursive: true });
for (const [name, size, maskable] of OUTPUTS) {
  const file = path.join(outDir, name);
  writeFileSync(file, pngEncode(render(size, maskable), size, size));
  console.log(`${file} (${size}x${size}${maskable ? ', maskable' : ''})`);
}
