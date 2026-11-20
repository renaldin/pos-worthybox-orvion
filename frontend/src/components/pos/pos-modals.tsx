"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { PauseCircle, Play, Search, Trash2, UserPlus, UserRound } from "lucide-react";
import * as React from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { confirm, Modal } from "@/components/ui/dialog";
import { Field, Input, MoneyInput, Select } from "@/components/ui/form";
import { EmptyState, Spinner } from "@/components/ui/misc";
import { useDebounce } from "@/hooks";
import { api, errorMessage, fieldErrors } from "@/lib/api";
import { formatDateTime, formatRupiah } from "@/lib/format";
import { cn } from "@/lib/utils";
import { computeTotals, useCart } from "@/stores/cart";
import type { CartItem, Customer, DiscountType, HeldSale } from "@/types";

// ------------------------------------------------------------------ Pelanggan

export function CustomerModal({ open, onOpenChange }: { open: boolean; onOpenChange: (v: boolean) => void }) {
  const setCustomer = useCart((s) => s.setCustomer);
  const [term, setTerm] = React.useState("");
  const [adding, setAdding] = React.useState(false);
  const [form, setForm] = React.useState({ name: "", phone: "" });
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  const debounced = useDebounce(term, 250);

  const { data, isFetching } = useQuery({
    queryKey: ["pos-customers", debounced],
    queryFn: async () => (await api.get<{ data: Customer[] }>("/pos/customers", { params: { search: debounced } })).data.data,
    enabled: open,
  });

  const create = useMutation({
    mutationFn: async () => (await api.post<{ data: Customer; message: string }>("/pos/customers", { name: form.name, phone: form.phone || null })).data,
    onSuccess: (res) => {
      toast.success(res.message);
      choose(res.data);
    },
    onError: (e) => {
      setErrors(fieldErrors(e));
      if (!Object.keys(fieldErrors(e)).length) toast.error(errorMessage(e));
    },
  });

  const choose = (c: Customer) => {
    setCustomer({ id: c.id, name: c.name, phone: c.phone });
    onOpenChange(false);
    setAdding(false);
    setForm({ name: "", phone: "" });
  };

  return (
    <Modal open={open} onOpenChange={onOpenChange} title={adding ? "Pelanggan Baru" : "Pilih Pelanggan"} size="md">
      {adding ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            create.mutate();
          }}
          className="space-y-4"
        >
          <Field label="Nama" htmlFor="c-name" required error={errors.name}>
            <Input id="c-name" autoFocus value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          </Field>
          <Field label="No. WhatsApp" htmlFor="c-phone" error={errors.phone}>
            <Input id="c-phone" type="tel" placeholder="08xxxxxxxxxx" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
          </Field>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setAdding(false)}>
              Kembali
            </Button>
            <Button type="submit" loading={create.isPending} disabled={!form.name.trim()}>
              Simpan & Pilih
            </Button>
          </div>
        </form>
      ) : (
        <div className="space-y-3">
          <div className="flex gap-2">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input autoFocus value={term} onChange={(e) => setTerm(e.target.value)} placeholder="Cari nama / no. HP..." className="pl-9" />
            </div>
            <Button
              variant="soft"
              onClick={() => {
                setAdding(true);
                setForm({ name: /\d/.test(term) ? "" : term, phone: /\d/.test(term) ? term : "" });
              }}
            >
              <UserPlus /> Baru
            </Button>
          </div>
          <div className="scrollbar-thin max-h-80 space-y-1 overflow-y-auto">
            {isFetching && !data && (
              <div className="flex justify-center p-6">
                <Spinner />
              </div>
            )}
            {data?.length === 0 && <EmptyState icon={UserRound} title="Pelanggan tidak ditemukan" description="Tambahkan pelanggan baru dengan tombol Baru." className="py-8" />}
            {data?.map((c) => (
              <button key={c.id} type="button" onClick={() => choose(c)} className="flex w-full cursor-pointer items-center gap-3 rounded-lg px-3 py-2.5 text-left hover:bg-accent">
                <span className="flex size-9 items-center justify-center rounded-full bg-primary-soft text-xs font-bold text-primary">{c.name.slice(0, 2).toUpperCase()}</span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium">{c.name}</span>
                  <span className="block text-xs text-muted-foreground">
                    {c.code} {c.phone && `· ${c.phone}`}
                  </span>
                </span>
              </button>
            ))}
          </div>
        </div>
      )}
    </Modal>
  );
}

// ------------------------------------------------------------------ Edit item (qty, diskon, catatan)

export function ItemModal({ item, onClose }: { item: CartItem | null; onClose: () => void }) {
  const { setQty, updateItem } = useCart();
  const [qty, setQ] = React.useState(1);
  const [type, setType] = React.useState<DiscountType>(null);
  const [value, setValue] = React.useState(0);
  const [note, setNote] = React.useState("");

  React.useEffect(() => {
    if (item) {
      setQ(item.qty);
      setType(item.discount_type);
      setValue(item.discount_value);
      setNote(item.note);
    }
  }, [item]);

  if (!item) return null;
  const gross = item.price * qty;
  const totals = computeTotals({ items: [{ ...item, qty, discount_type: type, discount_value: value }], discount_type: null, discount_value: 0 });

  const save = (e: React.FormEvent) => {
    e.preventDefault();
    const r = setQty(item.product_id, qty);
    if (r.message) toast.warning(r.message);
    updateItem(item.product_id, { discount_type: value > 0 ? (type ?? "nominal") : null, discount_value: value, note });
    onClose();
  };

  return (
    <Modal open onOpenChange={(o) => !o && onClose()} title={item.name} description={`${formatRupiah(item.price)} · stok ${item.stock}`} size="sm">
      <form onSubmit={save} className="space-y-4">
        <Field label="Qty" htmlFor="i-qty">
          <Input id="i-qty" type="number" min={1} max={item.stock} autoFocus value={qty} onChange={(e) => setQ(Math.max(1, Number(e.target.value) || 1))} onFocus={(e) => e.target.select()} />
        </Field>
        <Field label="Diskon item">
          <div className="flex gap-2">
            <Select value={type ?? "nominal"} onChange={(e) => setType(e.target.value as DiscountType)} className="w-28" aria-label="Jenis diskon">
              <option value="nominal">Rp</option>
              <option value="percent">%</option>
            </Select>
            <MoneyInput prefix="" value={value} onValueChange={(v) => setValue(type === "percent" ? Math.min(v, 100) : v)} aria-label="Nilai diskon" />
          </div>
        </Field>
        <Field label="Catatan item" htmlFor="i-note">
          <Input id="i-note" placeholder="contoh: tanpa gula" value={note} onChange={(e) => setNote(e.target.value)} />
        </Field>
        <div className="rounded-lg bg-muted p-3 text-sm">
          <div className="flex justify-between">
            <span>Subtotal</span>
            <span className="tabular-nums">{formatRupiah(gross)}</span>
          </div>
          {totals.itemDiscount > 0 && (
            <div className="flex justify-between text-destructive">
              <span>Diskon</span>
              <span className="tabular-nums">-{formatRupiah(totals.itemDiscount)}</span>
            </div>
          )}
          <div className="mt-1 flex justify-between font-semibold">
            <span>Total</span>
            <span className="tabular-nums">{formatRupiah(totals.subtotal)}</span>
          </div>
        </div>
        <Button type="submit" className="w-full">
          Simpan
        </Button>
      </form>
    </Modal>
  );
}

// ------------------------------------------------------------------ Diskon total

export function DiscountModal({ open, onOpenChange, subtotal }: { open: boolean; onOpenChange: (v: boolean) => void; subtotal: number }) {
  const { discount_type, discount_value, setDiscount } = useCart();
  const [type, setType] = React.useState<DiscountType>("percent");
  const [value, setValue] = React.useState(0);
  React.useEffect(() => {
    if (open) {
      setType(discount_type ?? "percent");
      setValue(discount_value);
    }
  }, [open, discount_type, discount_value]);

  return (
    <Modal open={open} onOpenChange={onOpenChange} title="Diskon Total" description={`Subtotal ${formatRupiah(subtotal)}`} size="sm">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          setDiscount(value > 0 ? type : null, value);
          onOpenChange(false);
        }}
        className="space-y-4"
      >
        <div className="grid grid-cols-2 gap-2">
          {(["percent", "nominal"] as const).map((t) => (
            <Button key={t} variant={type === t ? "soft" : "outline"} onClick={() => setType(t)}>
              {t === "percent" ? "Persen (%)" : "Nominal (Rp)"}
            </Button>
          ))}
        </div>
        <MoneyInput autoFocus prefix={type === "percent" ? "%" : "Rp"} value={value} onValueChange={(v) => setValue(type === "percent" ? Math.min(v, 100) : Math.min(v, subtotal))} className="h-12 text-lg" />
        {type === "percent" && (
          <div className="flex flex-wrap gap-2">
            {[5, 10, 15, 20, 25, 50].map((p) => (
              <Button key={p} size="sm" variant={value === p ? "soft" : "outline"} onClick={() => setValue(p)}>
                {p}%
              </Button>
            ))}
          </div>
        )}
        <div className="flex gap-2">
          <Button
            variant="outline"
            className="flex-1"
            onClick={() => {
              setDiscount(null, 0);
              onOpenChange(false);
            }}
          >
            Hapus Diskon
          </Button>
          <Button type="submit" className="flex-1">
            Terapkan
          </Button>
        </div>
      </form>
    </Modal>
  );
}

// ------------------------------------------------------------------ Transaksi ditahan

export function HeldSalesModal({ open, onOpenChange }: { open: boolean; onOpenChange: (v: boolean) => void }) {
  const qc = useQueryClient();
  const cart = useCart();
  const { data, isLoading } = useQuery({
    queryKey: ["held-sales"],
    queryFn: async () => (await api.get<{ data: HeldSale[] }>("/pos/held-sales")).data.data,
    enabled: open,
  });

  const resume = async (h: HeldSale) => {
    if (cart.items.length && !(await confirm({ title: "Ganti keranjang?", description: "Keranjang saat ini akan diganti dengan transaksi yang ditahan.", variant: "default", confirmText: "Ganti" }))) return;
    try {
      await api.delete(`/pos/held-sales/${h.id}`);
      cart.load({
        items: h.cart.items,
        customer: h.customer ? { id: h.customer.id, name: h.customer.name, phone: h.customer.phone } : null,
        discount_type: h.cart.discount_type ?? null,
        discount_value: h.cart.discount_value ?? 0,
        note: h.cart.note ?? "",
      });
      qc.invalidateQueries({ queryKey: ["held-sales"] });
      toast.success("Transaksi dilanjutkan.");
      onOpenChange(false);
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };

  const remove = async (h: HeldSale) => {
    if (!(await confirm({ title: "Hapus transaksi ditahan?", confirmText: "Hapus" }))) return;
    await api.delete(`/pos/held-sales/${h.id}`).catch((e) => toast.error(errorMessage(e)));
    qc.invalidateQueries({ queryKey: ["held-sales"] });
  };

  return (
    <Modal open={open} onOpenChange={onOpenChange} title="Transaksi Ditahan" size="md">
      {isLoading ? (
        <div className="flex justify-center p-8">
          <Spinner />
        </div>
      ) : !data?.length ? (
        <EmptyState icon={PauseCircle} title="Tidak ada transaksi ditahan" description="Tekan tombol Tahan pada keranjang untuk menyimpan transaksi sementara." className="py-8" />
      ) : (
        <ul className="space-y-2">
          {data.map((h) => {
            const t = computeTotals({ items: h.cart.items, discount_type: h.cart.discount_type ?? null, discount_value: h.cart.discount_value ?? 0 });
            return (
              <li key={h.id} className="flex items-center gap-3 rounded-xl border p-3">
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">{h.label || h.customer?.name || `Transaksi #${h.id}`}</p>
                  <p className="text-xs text-muted-foreground">
                    {h.items_count} item · {formatRupiah(t.subtotal - t.discount)} · {formatDateTime(h.created_at)}
                  </p>
                </div>
                <Button size="sm" onClick={() => resume(h)}>
                  <Play /> Lanjutkan
                </Button>
                <Button size="icon-sm" variant="ghost" className="text-destructive" onClick={() => remove(h)} aria-label="Hapus">
                  <Trash2 />
                </Button>
              </li>
            );
          })}
        </ul>
      )}
    </Modal>
  );
}

export function HoldModal({ open, onOpenChange }: { open: boolean; onOpenChange: (v: boolean) => void }) {
  const qc = useQueryClient();
  const cart = useCart();
  const [label, setLabel] = React.useState("");
  React.useEffect(() => {
    if (open) setLabel(cart.customer?.name ?? "");
  }, [open, cart.customer]);

  const hold = useMutation({
    mutationFn: async () =>
      (
        await api.post("/pos/held-sales", {
          label: label || null,
          customer_id: cart.customer?.id ?? null,
          cart: { items: cart.items, discount_type: cart.discount_type, discount_value: cart.discount_value, note: cart.note },
        })
      ).data,
    onSuccess: (res) => {
      toast.success(res.message);
      cart.clear();
      qc.invalidateQueries({ queryKey: ["held-sales"] });
      onOpenChange(false);
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  return (
    <Modal open={open} onOpenChange={onOpenChange} title="Tahan Transaksi" description="Simpan keranjang sementara dan lanjutkan nanti." size="sm">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          hold.mutate();
        }}
        className="space-y-4"
      >
        <Field label="Label / nama pembeli" htmlFor="hold-label" hint="Agar mudah dikenali saat melanjutkan.">
          <Input id="hold-label" autoFocus value={label} onChange={(e) => setLabel(e.target.value)} placeholder="contoh: Meja 3 / Bu Ani" />
        </Field>
        <Button type="submit" className="w-full" loading={hold.isPending}>
          <PauseCircle /> Tahan
        </Button>
      </form>
    </Modal>
  );
}

export function QtyStepper({ value, max, onChange, className }: { value: number; max: number; onChange: (v: number) => void; className?: string }) {
  return (
    <div className={cn("inline-flex items-center rounded-lg border bg-card", className)}>
      <button type="button" onClick={() => onChange(value - 1)} className="flex size-8 cursor-pointer items-center justify-center rounded-l-lg text-lg leading-none hover:bg-accent" aria-label="Kurangi qty">
        −
      </button>
      <input
        value={value}
        inputMode="numeric"
        onChange={(e) => onChange(Number(e.target.value.replace(/\D/g, "")) || 0)}
        onFocus={(e) => e.target.select()}
        className="h-8 w-10 border-x bg-transparent text-center text-sm font-semibold tabular-nums outline-none"
        aria-label="Qty"
      />
      <button type="button" onClick={() => onChange(value + 1)} disabled={value >= max} className="flex size-8 cursor-pointer items-center justify-center rounded-r-lg text-lg leading-none hover:bg-accent disabled:opacity-40" aria-label="Tambah qty">
        +
      </button>
    </div>
  );
}
