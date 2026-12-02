"use client";

import * as React from "react";
import { NumberStepper, Select } from "@/components/ui/form";
import { bestUnit, type UnitConversion, unitList } from "@/lib/ingredient";
import { cn } from "@/lib/utils";

/**
 * Input jumlah bahan + pilihan satuan dari master Satuan (mis. gr / Ons / Kg).
 * Nilai yang dikirim ke onChange SELALU dalam satuan dasar.
 */
export function IngredientQtyInput({
  base,
  units,
  value,
  onChange,
  min = 0,
  size = "md",
  id,
  className,
  "aria-label": ariaLabel,
  defaultUnit,
}: {
  /** singkatan satuan dasar, mis. "gr" */
  base: string;
  /** satuan dasar + turunannya (dari ingredient.display_units / units/options?base=1) */
  units?: UnitConversion[] | null;
  value: number;
  onChange: (baseValue: number) => void;
  min?: number;
  size?: "sm" | "md";
  id?: string;
  className?: string;
  "aria-label"?: string;
  /** singkatan satuan awal yang dipilih (default: satuan paling nyaman untuk nilainya) */
  defaultUnit?: string;
}) {
  const list = unitList(base, units);
  const [unitAbbr, setUnitAbbr] = React.useState(() => defaultUnit ?? bestUnit(base, value, units).abbreviation);
  const unit = list.find((u) => u.abbreviation === unitAbbr) ?? list[0];
  const factor = unit.factor;
  // Satuan besar (kg/liter): langkah 0,1; satuan dasar: langkah 1
  const step = factor >= 10 ? 0.1 : 1;

  return (
    <div className={cn("flex gap-2", className)}>
      <NumberStepper
        id={id}
        size={size}
        min={min}
        step={step}
        decimals={3}
        value={Math.round((value / factor) * 1000) / 1000}
        onChange={(v) => onChange(Math.round(v * factor * 1000) / 1000)}
        aria-label={ariaLabel}
        className="flex-1"
      />
      {list.length > 1 ? (
        <Select value={unit.abbreviation} onChange={(e) => setUnitAbbr(e.target.value)} className={cn("w-24 shrink-0", size === "sm" && "h-8 text-xs")} aria-label="Satuan" title={unit.name}>
          {list.map((u) => (
            <option key={u.abbreviation} value={u.abbreviation}>
              {u.abbreviation}
            </option>
          ))}
        </Select>
      ) : (
        <span className={cn("flex shrink-0 items-center px-1 text-sm text-muted-foreground", size === "sm" && "text-xs")}>{base}</span>
      )}
    </div>
  );
}
