"use client";

import { useQuery } from "@tanstack/react-query";
import { Package, Search } from "lucide-react";
import * as React from "react";
import { Input } from "@/components/ui/form";
import { Spinner } from "@/components/ui/misc";
import { useDebounce } from "@/hooks";
import { api } from "@/lib/api";
import { formatRupiah } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { Product } from "@/types";

/** Kolom pencarian produk dengan dropdown hasil (untuk pembelian, penyesuaian, kartu stok). */
export function ProductPicker({
  onSelect,
  placeholder = "Cari produk (nama / SKU / barcode)...",
  excludeIds = [],
  showCost,
  autoFocus,
  filter,
  className,
}: {
  onSelect: (p: Product) => void;
  placeholder?: string;
  excludeIds?: number[];
  showCost?: boolean;
  autoFocus?: boolean;
  filter?: (p: Product) => boolean;
  className?: string;
}) {
  const [term, setTerm] = React.useState("");
  const [open, setOpen] = React.useState(false);
  const [active, setActive] = React.useState(0);
  const debounced = useDebounce(term, 250);
  const ref = React.useRef<HTMLDivElement>(null);

  const { data, isFetching } = useQuery({
    queryKey: ["product-options", debounced],
    queryFn: async () => (await api.get<{ data: Product[] }>("/products/options", { params: { search: debounced } })).data.data,
    enabled: open,
  });
  const items = (data ?? []).filter((p) => !excludeIds.includes(p.id) && (!filter || filter(p)));

  React.useEffect(() => {
    const close = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);
  React.useEffect(() => setActive(0), [debounced]);

  const choose = (p: Product) => {
    onSelect(p);
    setTerm("");
    setOpen(false);
  };

  return (
    <div ref={ref} className={cn("relative", className)}>
      <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
      <Input
        value={term}
        autoFocus={autoFocus}
        onChange={(e) => {
          setTerm(e.target.value);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown") {
            e.preventDefault();
            setActive((a) => Math.min(a + 1, items.length - 1));
          } else if (e.key === "ArrowUp") {
            e.preventDefault();
            setActive((a) => Math.max(a - 1, 0));
          } else if (e.key === "Enter") {
            e.preventDefault();
            if (items[active]) choose(items[active]);
          } else if (e.key === "Escape") setOpen(false);
        }}
        placeholder={placeholder}
        className="pl-9"
        role="combobox"
        aria-expanded={open}
        aria-autocomplete="list"
      />
      {isFetching && <Spinner className="absolute right-3 top-1/2 size-4 -translate-y-1/2" />}
      {open && (
        <ul role="listbox" className="scrollbar-thin absolute z-40 mt-1 max-h-72 w-full overflow-y-auto rounded-xl border bg-card p-1 shadow-[var(--shadow-pop)]">
          {items.length === 0 && !isFetching && <li className="px-3 py-6 text-center text-sm text-muted-foreground">Produk tidak ditemukan</li>}
          {items.map((p, i) => (
            <li key={p.id} role="option" aria-selected={i === active}>
              <button
                type="button"
                onMouseEnter={() => setActive(i)}
                onClick={() => choose(p)}
                className={cn("flex w-full cursor-pointer items-center gap-3 rounded-lg px-2.5 py-2 text-left text-sm", i === active && "bg-accent")}
              >
                <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-muted text-muted-foreground">
                  <Package className="size-4" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium">{p.display_name}</span>
                  <span className="block text-xs text-muted-foreground">
                    {p.sku} · Stok {p.stock} {p.unit?.abbreviation ?? ""}
                  </span>
                </span>
                <span className="text-xs tabular-nums text-muted-foreground">{formatRupiah(showCost ? p.purchase_price : p.selling_price)}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
