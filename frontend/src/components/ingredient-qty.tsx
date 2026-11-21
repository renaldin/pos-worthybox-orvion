"use client";

import * as React from "react";
import { NumberStepper, Select } from "@/components/ui/form";
import { bestDisplayUnit, DISPLAY_UNITS, factorOf } from "@/lib/ingredient";
import { cn } from "@/lib/utils";
import type { BaseUnit } from "@/types";

/**
 * Input jumlah bahan + pilihan satuan (kg/gr, liter/ml, pcs).
 * Nilai yang dikirim ke onChange SELALU dalam satuan dasar (gr/ml/pcs).
 */
export function IngredientQtyInput({
  base,
  value,
  onChange,
  min = 0,
  size = "md",
  id,
  className,
  "aria-label": ariaLabel,
  defaultUnit,
}: {
  base: BaseUnit;
  value: number;
  onChange: (baseValue: number) => void;
  min?: number;
  size?: "sm" | "md";
  id?: string;
  className?: string;
  "aria-label"?: string;
  defaultUnit?: string;
}) {
  const units = DISPLAY_UNITS[base];
  const [unit, setUnit] = React.useState(() => defaultUnit ?? bestDisplayUnit(base, value));
  const safeUnit = units.some((u) => u.value === unit) ? unit : base;
  const factor = factorOf(base, safeUnit);
  // kg/liter: langkah 0,1 (100 gr); gr/ml: langkah 1; pcs: 1
  const step = factor > 1 ? 0.1 : 1;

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
      {units.length > 1 ? (
        <Select value={safeUnit} onChange={(e) => setUnit(e.target.value)} className={cn("w-24 shrink-0", size === "sm" && "h-8 text-xs")} aria-label="Satuan">
          {units.map((u) => (
            <option key={u.value} value={u.value}>
              {u.label}
            </option>
          ))}
        </Select>
      ) : (
        <span className={cn("flex shrink-0 items-center px-1 text-sm text-muted-foreground", size === "sm" && "text-xs")}>{base}</span>
      )}
    </div>
  );
}
