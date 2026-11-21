import type { BaseUnit } from "@/types";

/** Satuan tampilan per satuan dasar. factor = berapa satuan dasar dalam 1 satuan tampilan. */
export const DISPLAY_UNITS: Record<BaseUnit, { value: string; label: string; factor: number }[]> = {
  gr: [
    { value: "gr", label: "gram", factor: 1 },
    { value: "kg", label: "kg", factor: 1000 },
  ],
  ml: [
    { value: "ml", label: "ml", factor: 1 },
    { value: "l", label: "liter", factor: 1000 },
  ],
  pcs: [{ value: "pcs", label: "pcs", factor: 1 }],
};

export const BASE_UNITS: { value: BaseUnit; label: string; hint: string }[] = [
  { value: "gr", label: "Gram (gr)", hint: "untuk bahan padat: cabai, garam, gula, tepung" },
  { value: "ml", label: "Mililiter (ml)", hint: "untuk bahan cair: minyak, kecap, air" },
  { value: "pcs", label: "Pcs / butir", hint: "untuk bahan satuan: telur, kemasan, botol" },
];

const qtyFmt = new Intl.NumberFormat("id-ID", { maximumFractionDigits: 3 });
const costFmt = new Intl.NumberFormat("id-ID", { maximumFractionDigits: 2 });

export function factorOf(base: BaseUnit, display: string): number {
  return DISPLAY_UNITS[base].find((u) => u.value === display)?.factor ?? 1;
}

/** Satuan tampilan paling nyaman (≥1000 gr → kg). */
export function bestDisplayUnit(base: BaseUnit, qty: number): string {
  const big = DISPLAY_UNITS[base][1];
  return big && Math.abs(qty) >= big.factor ? big.value : base;
}

/** 1500 gr → "1,5 kg"; 250 gr → "250 gr". */
export function formatQty(qty: number | null | undefined, base: BaseUnit, forceBase = false): string {
  const n = Number(qty ?? 0);
  const unit = forceBase ? base : bestDisplayUnit(base, n);
  return `${qtyFmt.format(n / factorOf(base, unit))} ${unit}`;
}

/** Harga per satuan dasar: "Rp 26/gr", "Rp 0,45/ml". */
export function formatUnitCost(cost: number | null | undefined, base: BaseUnit): string {
  return `Rp ${costFmt.format(Number(cost ?? 0))}/${base}`;
}

/** Kemasan: "1 kg = Rp 26.000". */
export function formatPackage(qty: number, price: number, base: BaseUnit): string {
  return `${formatQty(qty, base)} = Rp ${new Intl.NumberFormat("id-ID").format(price)}`;
}
