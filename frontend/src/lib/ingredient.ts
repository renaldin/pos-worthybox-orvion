/**
 * Helper satuan untuk Data Komposisi & Resep.
 * Satuan TIDAK lagi statis: diambil dari master Satuan (menu Master Data → Satuan).
 * - satuan dasar bahan  : ingredient.base_unit (mis. "gr")
 * - pilihan input/konversi: ingredient.display_units (mis. gr ×1, Ons ×100, Kg ×1000)
 * Semua jumlah yang disimpan ke server selalu dalam SATUAN DASAR.
 */

export interface UnitConversion {
  id: number;
  name: string;
  abbreviation: string;
  /** isi 1 satuan ini dalam satuan dasar (satuan dasar = 1) */
  factor: number;
}

const qtyFmt = new Intl.NumberFormat("id-ID", { maximumFractionDigits: 3 });
const costFmt = new Intl.NumberFormat("id-ID", { maximumFractionDigits: 2 });

/** Daftar konversi; bila kosong, hanya satuan dasar itu sendiri. */
export function unitList(base: string, units?: UnitConversion[] | null): UnitConversion[] {
  return units && units.length ? [...units].sort((a, b) => a.factor - b.factor) : [{ id: 0, name: base, abbreviation: base, factor: 1 }];
}

/** Satuan tampilan paling nyaman: satuan terbesar yang nilainya ≥ 1 (1500 gr → kg). */
export function bestUnit(base: string, qty: number, units?: UnitConversion[] | null): UnitConversion {
  const list = unitList(base, units);
  const abs = Math.abs(qty);
  return [...list].reverse().find((u) => u.factor === 1 || abs >= u.factor) ?? list[0];
}

/** 1500 gr → "1,5 Kg" (bila Kg ada di master satuan); tanpa daftar konversi → "1.500 gr". */
export function formatQty(qty: number | null | undefined, base: string, units?: UnitConversion[] | null): string {
  const n = Number(qty ?? 0);
  const u = bestUnit(base, n, units);
  return `${qtyFmt.format(n / u.factor)} ${u.abbreviation}`;
}

/** Harga per satuan dasar: "Rp 26/gr". */
export function formatUnitCost(cost: number | null | undefined, base: string): string {
  return `Rp ${costFmt.format(Number(cost ?? 0))}/${base}`;
}

/** Kemasan: "1 Kg = Rp 26.000". */
export function formatPackage(qty: number, price: number, base: string, units?: UnitConversion[] | null): string {
  return `${formatQty(qty, base, units)} = Rp ${new Intl.NumberFormat("id-ID").format(price)}`;
}

/** Teks konversi: "1 Kg = 1.000 gr". */
export function conversionText(u: { abbreviation: string; factor: number }, base: string): string {
  return `1 ${u.abbreviation} = ${qtyFmt.format(u.factor)} ${base}`;
}
