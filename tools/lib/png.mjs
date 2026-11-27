import zlib from "node:zlib";

// CRC32 テーブル事前計算
const CRC_TABLE = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) {
    c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  }
  CRC_TABLE[n] = c >>> 0;
}

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const typeBuf = Buffer.from(type, "ascii");
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);
  const crcInput = Buffer.concat([typeBuf, data]);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(crcInput), 0);
  return Buffer.concat([lenBuf, typeBuf, data, crcBuf]);
}

export function hexToRgba(hex, alpha = 255) {
  const clean = hex.replace("#", "");
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  const a = clean.length === 8 ? parseInt(clean.slice(6, 8), 16) : alpha;
  return [r, g, b, a];
}

export function clampByte(v) {
  return Math.max(0, Math.min(255, Math.round(v)));
}

export function mixColor(c1, c2, t) {
  const k = Math.max(0, Math.min(1, t));
  return [
    clampByte(c1[0] + (c2[0] - c1[0]) * k),
    clampByte(c1[1] + (c2[1] - c1[1]) * k),
    clampByte(c1[2] + (c2[2] - c1[2]) * k),
    clampByte(c1[3] + (c2[3] - c1[3]) * k),
  ];
}

export class Canvas {
  constructor(width, height, bgColor = [0, 0, 0, 0]) {
    this.width = width;
    this.height = height;
    this.data = new Uint8Array(width * height * 4);
    if (bgColor[3] !== 0 || bgColor[0] !== 0 || bgColor[1] !== 0 || bgColor[2] !== 0) {
      this.fill(bgColor);
    }
  }

  fill(color) {
    for (let y = 0; y < this.height; y++) {
      for (let x = 0; x < this.width; x++) {
        this.setPixel(x, y, color);
      }
    }
  }

  setPixel(x, y, color) {
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    if (ix < 0 || iy < 0 || ix >= this.width || iy >= this.height) return;
    const idx = (iy * this.width + ix) * 4;
    const alpha = color[3] ?? 255;
    if (alpha >= 255) {
      this.data[idx] = clampByte(color[0]);
      this.data[idx + 1] = clampByte(color[1]);
      this.data[idx + 2] = clampByte(color[2]);
      this.data[idx + 3] = 255;
    } else if (alpha > 0) {
      const srcA = alpha / 255;
      const dstA = this.data[idx + 3] / 255;
      const outA = srcA + dstA * (1 - srcA);
      if (outA <= 0) return;
      this.data[idx] = clampByte((color[0] * srcA + this.data[idx] * dstA * (1 - srcA)) / outA);
      this.data[idx + 1] = clampByte((color[1] * srcA + this.data[idx + 1] * dstA * (1 - srcA)) / outA);
      this.data[idx + 2] = clampByte((color[2] * srcA + this.data[idx + 2] * dstA * (1 - srcA)) / outA);
      this.data[idx + 3] = clampByte(outA * 255);
    }
  }

  getPixel(x, y) {
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    if (ix < 0 || iy < 0 || ix >= this.width || iy >= this.height) return [0, 0, 0, 0];
    const idx = (iy * this.width + ix) * 4;
    return [this.data[idx], this.data[idx + 1], this.data[idx + 2], this.data[idx + 3]];
  }

  fillRect(x, y, w, h, color) {
    for (let dy = 0; dy < h; dy++) {
      for (let dx = 0; dx < w; dx++) {
        this.setPixel(x + dx, y + dy, color);
      }
    }
  }

  fillGradientRect(x, y, w, h, topColor, bottomColor) {
    for (let dy = 0; dy < h; dy++) {
      const c = mixColor(topColor, bottomColor, h <= 1 ? 0 : dy / (h - 1));
      for (let dx = 0; dx < w; dx++) {
        this.setPixel(x + dx, y + dy, c);
      }
    }
  }

  drawLine(x0, y0, x1, y1, color, thickness = 1) {
    let ix0 = Math.round(x0);
    let iy0 = Math.round(y0);
    const ix1 = Math.round(x1);
    const iy1 = Math.round(y1);
    const dx = Math.abs(ix1 - ix0);
    const dy = Math.abs(iy1 - iy0);
    const sx = ix0 < ix1 ? 1 : -1;
    const sy = iy0 < iy1 ? 1 : -1;
    let err = dx - dy;

    const r = Math.floor(thickness / 2);
    while (true) {
      if (thickness <= 1) {
        this.setPixel(ix0, iy0, color);
      } else {
        this.fillCircle(ix0, iy0, r, color);
      }
      if (ix0 === ix1 && iy0 === iy1) break;
      const e2 = 2 * err;
      if (e2 > -dy) {
        err -= dy;
        ix0 += sx;
      }
      if (e2 < dx) {
        err += dx;
        iy0 += sy;
      }
    }
  }

  fillCircle(cx, cy, radius, color) {
    const r2 = radius * radius;
    const minX = Math.floor(cx - radius);
    const maxX = Math.ceil(cx + radius);
    const minY = Math.floor(cy - radius);
    const maxY = Math.ceil(cy + radius);
    for (let y = minY; y <= maxY; y++) {
      for (let x = minX; x <= maxX; x++) {
        const dx = x - cx;
        const dy = y - cy;
        if (dx * dx + dy * dy <= r2) {
          this.setPixel(x, y, color);
        }
      }
    }
  }

  drawCircleRing(cx, cy, radius, thickness, color) {
    const outer2 = (radius + thickness * 0.5) ** 2;
    const inner2 = Math.max(0, radius - thickness * 0.5) ** 2;
    const minX = Math.floor(cx - radius - thickness);
    const maxX = Math.ceil(cx + radius + thickness);
    const minY = Math.floor(cy - radius - thickness);
    const maxY = Math.ceil(cy + radius + thickness);
    for (let y = minY; y <= maxY; y++) {
      for (let x = minX; x <= maxX; x++) {
        const d2 = (x - cx) ** 2 + (y - cy) ** 2;
        if (d2 <= outer2 && d2 >= inner2) {
          this.setPixel(x, y, color);
        }
      }
    }
  }

  drawGlow(cx, cy, radius, color) {
    const minX = Math.floor(cx - radius);
    const maxX = Math.ceil(cx + radius);
    const minY = Math.floor(cy - radius);
    const maxY = Math.ceil(cy + radius);
    for (let y = minY; y <= maxY; y++) {
      for (let x = minX; x <= maxX; x++) {
        const dist = Math.hypot(x - cx, y - cy);
        if (dist <= radius) {
          const t = 1 - dist / radius;
          const a = clampByte((color[3] ?? 255) * t * t);
          this.setPixel(x, y, [color[0], color[1], color[2], a]);
        }
      }
    }
  }

  addNoise(seed = 1337, amount = 14) {
    let s = seed >>> 0;
    const next = () => {
      s = (1664525 * s + 1013904223) >>> 0;
      return (s & 0xffff) / 0xffff;
    };
    for (let i = 0; i < this.data.length; i += 4) {
      if (this.data[i + 3] === 0) continue;
      const delta = (next() - 0.5) * 2 * amount;
      this.data[i] = clampByte(this.data[i] + delta);
      this.data[i + 1] = clampByte(this.data[i + 1] + delta);
      this.data[i + 2] = clampByte(this.data[i + 2] + delta);
    }
  }

  drawPattern(offsetX, offsetY, rows, palette) {
    for (let y = 0; y < rows.length; y++) {
      const row = rows[y];
      for (let x = 0; x < row.length; x++) {
        const ch = row[x];
        if (ch === "." || ch === " ") continue;
        const color = palette[ch];
        if (color) {
          this.setPixel(offsetX + x, offsetY + y, color);
        }
      }
    }
  }

  toPngBuffer() {
    const ihdr = Buffer.alloc(13);
    ihdr.writeUInt32BE(this.width, 0);
    ihdr.writeUInt32BE(this.height, 4);
    ihdr[8] = 8; // bit depth
    ihdr[9] = 6; // RGBA
    ihdr[10] = 0; // compression
    ihdr[11] = 0; // filter
    ihdr[12] = 0; // interlace

    const stride = this.width * 4;
    const raw = Buffer.alloc((stride + 1) * this.height);
    for (let y = 0; y < this.height; y++) {
      const rowStart = y * (stride + 1);
      raw[rowStart] = 0; // Filter type 0 (None)
      Buffer.from(this.data.subarray(y * stride, (y + 1) * stride)).copy(raw, rowStart + 1);
    }

    const compressed = zlib.deflateSync(raw, { level: 6 });
    const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
    return Buffer.concat([
      sig,
      pngChunk("IHDR", ihdr),
      pngChunk("IDAT", compressed),
      pngChunk("IEND", Buffer.alloc(0)),
    ]);
  }
}
