import { deflateSync } from "node:zlib";
import { writeFileSync, mkdirSync } from "node:fs";

const CRC = new Uint32Array(256).map((_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});

function crc32(buf) {
  let c = 0xffffffff;
  for (const b of buf) c = CRC[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}

const mix = (a, b, t) => {
  const q = Math.round(t * 12) / 12;
  return [Math.round(a[0] + (b[0] - a[0]) * q), Math.round(a[1] + (b[1] - a[1]) * q), Math.round(a[2] + (b[2] - a[2]) * q)];
};

export function render(size) {
  const raw = Buffer.alloc((size * 3 + 1) * size);
  for (let y = 0; y < size; y++) {
    raw[y * (size * 3 + 1)] = 0;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const v = y / size;
      let c = mix([4, 20, 38], [8, 145, 178], Math.min(1, (u + v) * 0.55));
      const d = Math.hypot(u - 0.76, v - 0.23);
      if (d < 0.38) c = mix(c, [56, 189, 248], (1 - d / 0.38) * 0.35);
      if (d < 0.08) c = [254, 240, 138];
      const crest = 0.65 - 0.24 * Math.exp(-((u - 0.42) ** 2) / 0.028);
      if (v > crest && v <= 0.78) c = mix([240, 249, 255], [56, 189, 248], (v - crest) * 2.2);
      const sea = 0.78 + 0.025 * Math.sin(u * Math.PI * 5);
      if (v > sea) c = mix([14, 165, 233], [34, 211, 238], u);
      const o = y * (size * 3 + 1) + 1 + x * 3;
      raw[o] = c[0];
      raw[o + 1] = c[1];
      raw[o + 2] = c[2];
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8;
  ihdr[9] = 2;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", ihdr), chunk("IDAT", deflateSync(raw, { level: 9 })), chunk("IEND", Buffer.alloc(0))]);
}

mkdirSync(new URL("../docs/icons/", import.meta.url), { recursive: true });
for (const s of [192, 512]) {
  const png = render(s);
  writeFileSync(new URL(`../docs/icons/icon-${s}.png`, import.meta.url), png);
  console.log(`icon-${s}.png ${png.length} bytes`);
}
