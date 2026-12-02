/**
 * Pembuat perintah ESC/POS untuk printer thermal (mis. Nuprint MP58-Lite, 58mm = 32 karakter/baris).
 * Teks dikonversi ke ASCII agar aman di code page bawaan printer.
 */

const ESC = 0x1b;
const GS = 0x1d;
const LF = 0x0a;

export type Align = "left" | "center" | "right";

/** Jumlah karakter per baris (Font A) & lebar area cetak dalam dot. */
export function paperSpec(paper: "58" | "80") {
  return paper === "80" ? { cols: 48, dots: 576 } : { cols: 32, dots: 384 };
}

export function toAscii(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[   \t]/g, " ")
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[–—]/g, "-")
    .replace(/…/g, "...")
    .replace(/[^\x20-\x7e\n]/g, "?");
}

/** Pecah teks menjadi baris-baris dengan lebar maksimal `width` (memotong kata yang terlalu panjang). */
export function wrap(text: string, width: number): string[] {
  const out: string[] = [];
  for (const raw of toAscii(text).split("\n")) {
    // pertahankan indentasi awal (mis. "  * catatan")
    const indent = raw.match(/^ */)![0].slice(0, Math.max(0, width - 1));
    const para = raw.trimStart();
    let line = "";
    let first = true;
    for (let word of para.split(" ")) {
      if (first) {
        word = indent + word;
        first = false;
      }
      while (word.length > width) {
        if (line) {
          out.push(line);
          line = "";
        }
        out.push(word.slice(0, width));
        word = word.slice(width);
      }
      if (!line) line = word;
      else if (line.length + 1 + word.length <= width) line += " " + word;
      else {
        out.push(line);
        line = word;
      }
    }
    out.push(line);
  }
  return out;
}

export class EscPos {
  private buf: number[] = [];

  constructor(readonly cols: number) {
    this.raw([ESC, 0x40]); // inisialisasi
  }

  raw(bytes: ArrayLike<number>) {
    for (let i = 0; i < bytes.length; i++) this.buf.push(bytes[i]);
    return this;
  }

  text(s: string) {
    const a = toAscii(s);
    for (let i = 0; i < a.length; i++) this.buf.push(a.charCodeAt(i));
    return this;
  }

  line(s = "") {
    return this.text(s).raw([LF]);
  }

  align(a: Align) {
    return this.raw([ESC, 0x61, a === "center" ? 1 : a === "right" ? 2 : 0]);
  }

  bold(on: boolean) {
    return this.raw([ESC, 0x45, on ? 1 : 0]);
  }

  /** Tinggi ganda (lebar tetap, jadi jumlah kolom tidak berubah). */
  tall(on: boolean) {
    return this.raw([GS, 0x21, on ? 0x01 : 0x00]);
  }

  feed(lines: number) {
    return lines > 0 ? this.raw([ESC, 0x64, Math.min(lines, 255)]) : this;
  }

  cut() {
    return this.raw([GS, 0x56, 0x42, 0x00]);
  }

  divider(ch = "-") {
    return this.line(ch.repeat(this.cols));
  }

  /** Teks rata kiri-kanan dalam satu baris; bila tidak muat, kiri dibungkus dan kanan di baris terakhir. */
  lr(left: string, right: string) {
    const l = toAscii(left);
    const r = toAscii(right);
    if (l.length + r.length + 1 <= this.cols) return this.line(l + " ".repeat(this.cols - l.length - r.length) + r);
    const lines = wrap(l, this.cols);
    const last = lines[lines.length - 1];
    lines.slice(0, -1).forEach((x) => this.line(x));
    if (last.length + r.length + 1 <= this.cols) return this.line(last + " ".repeat(this.cols - last.length - r.length) + r);
    this.line(last);
    return this.line(r.padStart(this.cols));
  }

  /** Paragraf dengan perataan tertentu (dibungkus sesuai lebar kertas). */
  para(s: string, a: Align = "left") {
    this.align(a);
    wrap(s, this.cols).forEach((x) => this.line(x));
    return this.align("left");
  }

  /** Gambar raster hitam-putih (GS v 0). `bits` 1 bit/pixel, baris per baris, lebar `width` dot. */
  image(bits: Uint8Array, width: number, height: number) {
    const bw = Math.ceil(width / 8);
    return this.raw([GS, 0x76, 0x30, 0x00, bw & 0xff, (bw >> 8) & 0xff, height & 0xff, (height >> 8) & 0xff]).raw(bits);
  }

  bytes(): Uint8Array {
    return Uint8Array.from(this.buf);
  }
}

/**
 * Muat gambar (logo) dan ubah jadi raster 1-bit dengan dithering.
 * Gagal (mis. CORS / gambar tidak ada) → null, struk tetap dicetak tanpa logo.
 */
export async function loadRaster(url: string, maxWidth: number, maxHeight = 120): Promise<{ bits: Uint8Array; width: number; height: number } | null> {
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.crossOrigin = "anonymous";
      const timer = setTimeout(() => reject(new Error("timeout")), 5000);
      el.onload = () => {
        clearTimeout(timer);
        resolve(el);
      };
      el.onerror = () => {
        clearTimeout(timer);
        reject(new Error("load"));
      };
      el.src = url;
    });
    const scale = Math.min(1, maxWidth / img.naturalWidth, maxHeight / img.naturalHeight);
    const width = Math.max(8, Math.round(img.naturalWidth * scale));
    const height = Math.max(1, Math.round(img.naturalHeight * scale));
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(img, 0, 0, width, height);
    const { data } = ctx.getImageData(0, 0, width, height); // melempar error bila gambar tidak mengizinkan CORS

    // Grayscale + Floyd–Steinberg dithering
    const gray = new Float32Array(width * height);
    for (let i = 0; i < width * height; i++) gray[i] = data[i * 4] * 0.299 + data[i * 4 + 1] * 0.587 + data[i * 4 + 2] * 0.114;
    const bw = Math.ceil(width / 8);
    const bits = new Uint8Array(bw * height);
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const i = y * width + x;
        const old = gray[i];
        const black = old < 128;
        const err = old - (black ? 0 : 255);
        if (black) bits[y * bw + (x >> 3)] |= 0x80 >> (x & 7);
        if (x + 1 < width) gray[i + 1] += (err * 7) / 16;
        if (y + 1 < height) {
          if (x > 0) gray[i + width - 1] += (err * 3) / 16;
          gray[i + width] += (err * 5) / 16;
          if (x + 1 < width) gray[i + width + 1] += err / 16;
        }
      }
    }
    return { bits, width, height };
  } catch {
    return null;
  }
}
