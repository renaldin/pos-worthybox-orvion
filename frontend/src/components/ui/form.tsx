"use client";

import * as React from "react";
import { formatNumber, parseNumber } from "@/lib/format";
import { cn } from "@/lib/utils";

const fieldBase =
  "w-full rounded-lg border border-input bg-card px-3 text-sm text-foreground shadow-xs transition-colors placeholder:text-muted-foreground/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:border-ring disabled:cursor-not-allowed disabled:opacity-60 aria-[invalid=true]:border-destructive aria-[invalid=true]:ring-destructive/20";

export const Input = React.forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(({ className, ...props }, ref) => (
  <input ref={ref} className={cn(fieldBase, "h-10", className)} {...props} />
));
Input.displayName = "Input";

export const Textarea = React.forwardRef<HTMLTextAreaElement, React.TextareaHTMLAttributes<HTMLTextAreaElement>>(({ className, ...props }, ref) => (
  <textarea ref={ref} className={cn(fieldBase, "min-h-20 py-2", className)} {...props} />
));
Textarea.displayName = "Textarea";

export const Select = React.forwardRef<HTMLSelectElement, React.SelectHTMLAttributes<HTMLSelectElement>>(({ className, children, ...props }, ref) => (
  <select
    ref={ref}
    className={cn(
      fieldBase,
      "h-10 cursor-pointer appearance-none bg-[length:16px] bg-[right_0.6rem_center] bg-no-repeat pr-9",
      "bg-[url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%23888' stroke-width='2'%3E%3Cpath d='m6 9 6 6 6-6'/%3E%3C/svg%3E\")]",
      className,
    )}
    {...props}
  >
    {children}
  </select>
));
Select.displayName = "Select";

export function Label({ className, required, children, ...props }: React.LabelHTMLAttributes<HTMLLabelElement> & { required?: boolean }) {
  return (
    <label className={cn("mb-1.5 block text-sm font-medium text-foreground", className)} {...props}>
      {children}
      {required && <span className="ml-0.5 text-destructive">*</span>}
    </label>
  );
}

export function FieldError({ message }: { message?: string }) {
  if (!message) return null;
  return (
    <p role="alert" className="mt-1.5 text-xs font-medium text-destructive">
      {message}
    </p>
  );
}

/** Wrapper label + input + error + hint */
export function Field({
  label,
  htmlFor,
  error,
  hint,
  required,
  className,
  children,
}: {
  label?: string;
  htmlFor?: string;
  error?: string;
  hint?: string;
  required?: boolean;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div className={className}>
      {label && (
        <Label htmlFor={htmlFor} required={required}>
          {label}
        </Label>
      )}
      {children}
      {error ? <FieldError message={error} /> : hint ? <p className="mt-1.5 text-xs text-muted-foreground">{hint}</p> : null}
    </div>
  );
}

/** Input nominal Rupiah dengan pemisah ribuan otomatis. */
export const MoneyInput = React.forwardRef<
  HTMLInputElement,
  Omit<React.InputHTMLAttributes<HTMLInputElement>, "value" | "onChange"> & { value: number | null | undefined; onValueChange: (v: number) => void; prefix?: string }
>(({ value, onValueChange, className, prefix = "Rp", ...props }, ref) => (
  <div className="relative">
    {prefix && <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">{prefix}</span>}
    <input
      ref={ref}
      inputMode="numeric"
      className={cn(fieldBase, "h-10 text-right tabular-nums", prefix && "pl-10", className)}
      value={value ? formatNumber(value) : value === 0 ? "0" : ""}
      onChange={(e) => onValueChange(Math.max(0, parseNumber(e.target.value)))}
      onFocus={(e) => e.target.select()}
      {...props}
    />
  </div>
));
MoneyInput.displayName = "MoneyInput";

/**
 * Input angka dengan tombol − / + di kiri-kanan.
 * - `min`/`max` membatasi nilai (tanpa `min` → boleh negatif, mis. penyesuaian stok).
 * - `step` besarnya tambah/kurang per klik; `decimals` jumlah desimal yang diizinkan (0 = bilangan bulat).
 * - Tahan tombol untuk menambah/mengurangi terus-menerus.
 */
export function NumberStepper({
  value,
  onChange,
  min,
  max,
  step = 1,
  decimals = 0,
  size = "md",
  suffix,
  className,
  inputClassName,
  disabled,
  id,
  "aria-label": ariaLabel,
  autoFocus,
}: {
  value: number;
  onChange: (v: number) => void;
  min?: number;
  max?: number;
  step?: number;
  decimals?: number;
  size?: "sm" | "md" | "lg";
  suffix?: string;
  className?: string;
  inputClassName?: string;
  disabled?: boolean;
  id?: string;
  "aria-label"?: string;
  autoFocus?: boolean;
}) {
  const factor = 10 ** decimals;
  const clamp = React.useCallback(
    (v: number) => {
      let n = Math.round(v * factor) / factor;
      if (min !== undefined) n = Math.max(min, n);
      if (max !== undefined) n = Math.min(max, n);
      return n;
    },
    [factor, min, max],
  );
  const fmt = (v: number) => (decimals > 0 ? String(v).replace(".", ",") : String(v));
  const [draft, setDraft] = React.useState(fmt(value));
  const [focused, setFocused] = React.useState(false);
  const valueRef = React.useRef(value);
  React.useLayoutEffect(() => {
    valueRef.current = value;
  }, [value]);
  const timer = React.useRef<ReturnType<typeof setTimeout> | null>(null);

  // Saat tidak sedang diketik, tampilkan nilai dari luar (mis. hasil klik tombol −/+)
  const shown = focused ? draft : fmt(value);

  const bump = (dir: 1 | -1) => onChange(clamp(valueRef.current + dir * step));
  const stopHold = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
  };
  const startHold = (dir: 1 | -1) => {
    bump(dir);
    const repeat = (delay: number) => {
      timer.current = setTimeout(() => {
        bump(dir);
        repeat(Math.max(40, delay * 0.8));
      }, delay);
    };
    repeat(400);
  };
  React.useEffect(() => stopHold, []);

  const commit = (raw: string) => {
    const n = Number(raw.replace(/\./g, "").replace(",", "."));
    onChange(Number.isFinite(n) ? clamp(n) : clamp(0));
  };

  const h = size === "sm" ? "h-8" : size === "lg" ? "h-12" : "h-10";
  const w = size === "sm" ? "w-8" : size === "lg" ? "w-12" : "w-10";
  const atMin = min !== undefined && value <= min;
  const atMax = max !== undefined && value >= max;
  const btn = cn(
    "flex shrink-0 cursor-pointer select-none items-center justify-center text-lg leading-none text-muted-foreground transition-colors hover:bg-accent hover:text-foreground active:bg-accent disabled:cursor-not-allowed disabled:opacity-40",
    h,
    w,
  );

  return (
    <div className={cn("inline-flex w-full items-stretch overflow-hidden rounded-lg border border-input bg-card shadow-xs focus-within:border-ring focus-within:ring-2 focus-within:ring-ring/50", disabled && "opacity-60", className)}>
      <button
        type="button"
        tabIndex={-1}
        className={cn(btn, "border-r")}
        disabled={disabled || atMin}
        onPointerDown={(e) => {
          e.preventDefault();
          startHold(-1);
        }}
        onPointerUp={stopHold}
        onPointerLeave={stopHold}
        onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && bump(-1)}
        aria-label={`Kurangi${ariaLabel ? ` ${ariaLabel}` : ""}`}
      >
        −
      </button>
      <div className="relative flex min-w-0 flex-1 items-center">
        <input
          id={id}
          value={shown}
          disabled={disabled}
          autoFocus={autoFocus}
          inputMode={decimals > 0 ? "decimal" : "numeric"}
          aria-label={ariaLabel}
          onFocus={(e) => {
            setDraft(fmt(value));
            setFocused(true);
            e.target.select();
          }}
          onBlur={(e) => {
            setFocused(false);
            commit(e.target.value);
          }}
          onChange={(e) => {
            const raw = e.target.value.replace(decimals > 0 ? /[^0-9,.-]/g : /[^0-9-]/g, "");
            setDraft(raw);
            if (raw !== "" && raw !== "-" && !raw.endsWith(",") && !raw.endsWith(".")) commit(raw);
          }}
          onKeyDown={(e) => {
            if (e.key === "ArrowUp") {
              e.preventDefault();
              bump(1);
            } else if (e.key === "ArrowDown") {
              e.preventDefault();
              bump(-1);
            } else if (e.key === "Enter") {
              commit((e.target as HTMLInputElement).value);
            }
          }}
          className={cn("w-full min-w-0 bg-transparent px-1 text-center text-sm font-semibold tabular-nums outline-none", h, suffix && "pr-8", inputClassName)}
        />
        {suffix && <span className="pointer-events-none absolute right-2 text-xs text-muted-foreground">{suffix}</span>}
      </div>
      <button
        type="button"
        tabIndex={-1}
        className={cn(btn, "border-l")}
        disabled={disabled || atMax}
        onPointerDown={(e) => {
          e.preventDefault();
          startHold(1);
        }}
        onPointerUp={stopHold}
        onPointerLeave={stopHold}
        onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && bump(1)}
        aria-label={`Tambah${ariaLabel ? ` ${ariaLabel}` : ""}`}
      >
        +
      </button>
    </div>
  );
}

export function Checkbox({ className, ...props }: React.ComponentProps<"input">) {
  return <input type="checkbox" className={cn("size-4 cursor-pointer rounded border-input accent-[var(--primary)]", className)} {...props} />;
}

export function Switch({
  checked,
  onCheckedChange,
  disabled,
  id,
  label,
}: {
  checked: boolean;
  onCheckedChange: (v: boolean) => void;
  disabled?: boolean;
  id?: string;
  label?: string;
}) {
  return (
    <button
      id={id}
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onCheckedChange(!checked)}
      className={cn(
        "relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full transition-colors disabled:opacity-50",
        checked ? "bg-primary" : "bg-input",
      )}
    >
      <span className={cn("inline-block size-5 rounded-full bg-white shadow transition-transform", checked ? "translate-x-5.5" : "translate-x-0.5")} />
    </button>
  );
}
