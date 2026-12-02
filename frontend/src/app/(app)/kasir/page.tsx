"use client";

import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AnimatePresence, motion } from "framer-motion";
import { Barcode, ImageOff, Package, PauseCircle, Percent, Search, ShoppingCart, StickyNote, Trash2, UserRound, Wallet, X } from "lucide-react";
import * as React from "react";
import { toast } from "sonner";
import { PaymentModal, type PaymentRow, SuccessModal } from "@/components/pos/payment-modal";
import { CustomerModal, DiscountModal, HeldSalesModal, HoldModal, ItemModal, QtyStepper } from "@/components/pos/pos-modals";
import { ShiftGate } from "@/components/pos/shift-gate";
import { Button } from "@/components/ui/button";
import { confirm, Drawer } from "@/components/ui/dialog";
import { Input } from "@/components/ui/form";
import { Badge, EmptyState, Kbd, Skeleton, Spinner } from "@/components/ui/misc";
import { useDebounce, useHotkeys, useMounted, useSettings } from "@/hooks";
import { api, errorMessage } from "@/lib/api";
import { formatRupiah } from "@/lib/format";
import { cn } from "@/lib/utils";
import { printReceipt } from "@/hooks/use-print-receipt";
import { useAuth } from "@/stores/auth";
import { computeTotals, useCart } from "@/stores/cart";
import { usePrinter } from "@/stores/printer";
import type { CartItem, Category, PaginationMeta, Product, Sale } from "@/types";

const anyModalOpen = () => !!document.querySelector('[role="dialog"]');

// ------------------------------------------------------------------ Kartu produk

function ProductCard({ product, onAdd, inCart }: { product: Product; onAdd: (p: Product) => void; inCart: number }) {
  const out = product.stock <= 0;
  return (
    <button
      type="button"
      onClick={() => onAdd(product)}
      disabled={out}
      className={cn(
        "group relative flex cursor-pointer flex-col overflow-hidden rounded-xl border bg-card text-left shadow-[var(--shadow-soft)] transition-all hover:-translate-y-0.5 hover:border-primary/50 hover:shadow-[var(--shadow-pop)] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:translate-y-0",
        inCart > 0 && "ring-2 ring-primary",
      )}
      aria-label={`Tambah ${product.display_name}, ${formatRupiah(product.selling_price)}`}
    >
      <div className="relative aspect-[4/3] w-full overflow-hidden bg-muted">
        {product.image_url ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={product.image_url} alt="" loading="lazy" className="size-full object-cover transition-transform duration-300 group-hover:scale-105" />
        ) : (
          <div className="flex size-full items-center justify-center bg-gradient-to-br from-muted to-accent text-muted-foreground">
            <ImageOff className="size-6 opacity-50" />
          </div>
        )}
        {inCart > 0 && <span className="absolute right-2 top-2 flex size-6 items-center justify-center rounded-full bg-primary text-xs font-bold text-primary-foreground shadow">{inCart}</span>}
        {out ? (
          <Badge variant="destructive" className="absolute bottom-2 left-2">
            Habis
          </Badge>
        ) : (
          product.is_low_stock && (
            <Badge variant="warning" className="absolute bottom-2 left-2">
              Sisa {product.stock}
            </Badge>
          )
        )}
      </div>
      <div className="flex flex-1 flex-col p-2.5">
        <p className="line-clamp-2 text-[13px] font-medium leading-snug">{product.display_name}</p>
        <div className="mt-auto flex items-end justify-between gap-1 pt-1.5">
          <p className="text-sm font-bold text-primary tabular-nums">{formatRupiah(product.selling_price)}</p>
          {!product.is_low_stock && !out && <p className="text-[11px] text-muted-foreground">{product.stock}</p>}
        </div>
      </div>
    </button>
  );
}

// ------------------------------------------------------------------ Panel keranjang

function CartPanel({ onPay, onHold, onHeldList, onEditItem, onDiscount, onCustomer, onClear }: {
  onPay: () => void;
  onHold: () => void;
  onHeldList: () => void;
  onEditItem: (i: CartItem) => void;
  onDiscount: () => void;
  onCustomer: () => void;
  onClear: () => void;
}) {
  const cart = useCart();
  const { data: settings } = useSettings();
  const totals = computeTotals(cart, settings);
  const { data: held } = useQuery({ queryKey: ["held-sales"], queryFn: async () => (await api.get<{ data: unknown[] }>("/pos/held-sales")).data.data, staleTime: 30_000 });

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center gap-2 border-b p-3">
        <button type="button" onClick={onCustomer} className="flex min-w-0 flex-1 cursor-pointer items-center gap-2 rounded-lg border border-dashed px-3 py-2 text-left text-sm transition-colors hover:border-primary hover:bg-primary-soft/40">
          <UserRound className="size-4 shrink-0 text-muted-foreground" />
          <span className="truncate">{cart.customer ? cart.customer.name : <span className="text-muted-foreground">Pilih pelanggan (opsional)</span>}</span>
        </button>
        {cart.customer && (
          <Button variant="ghost" size="icon-sm" onClick={() => cart.setCustomer(null)} aria-label="Hapus pelanggan">
            <X />
          </Button>
        )}
        <Button variant="outline" size="sm" onClick={onHeldList} className="relative" title="Transaksi ditahan">
          <PauseCircle />
          {(held?.length ?? 0) > 0 && <span className="absolute -right-1.5 -top-1.5 flex size-5 items-center justify-center rounded-full bg-warning text-[10px] font-bold text-white">{held!.length}</span>}
        </Button>
      </div>

      <div className="scrollbar-thin flex-1 overflow-y-auto p-3">
        {cart.items.length === 0 ? (
          <EmptyState icon={ShoppingCart} title="Keranjang kosong" description="Klik produk atau scan barcode untuk menambahkan." className="py-12" />
        ) : (
          <ul className="space-y-2">
            <AnimatePresence initial={false}>
              {cart.items.map((item) => {
                const line = totals.lines.find((l) => l.product_id === item.product_id)!;
                return (
                  <motion.li key={item.product_id} layout initial={{ opacity: 0, x: 12 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -12, height: 0 }} transition={{ duration: 0.15 }} className="rounded-xl border bg-card p-2.5">
                    <div className="flex items-start gap-2">
                      <button type="button" onClick={() => onEditItem(item)} className="min-w-0 flex-1 cursor-pointer text-left" title="Ubah qty, diskon, catatan">
                        <p className="line-clamp-2 text-sm font-medium leading-snug">{item.name}</p>
                        <p className="text-xs text-muted-foreground tabular-nums">
                          {formatRupiah(item.price)} {item.unit && `/ ${item.unit}`}
                        </p>
                        {item.note && (
                          <p className="mt-0.5 flex items-center gap-1 text-xs text-primary">
                            <StickyNote className="size-3" /> {item.note}
                          </p>
                        )}
                      </button>
                      <button type="button" onClick={() => cart.remove(item.product_id)} className="cursor-pointer rounded-md p-1 text-muted-foreground hover:bg-destructive-soft hover:text-destructive" aria-label={`Hapus ${item.name}`}>
                        <Trash2 className="size-4" />
                      </button>
                    </div>
                    <div className="mt-2 flex items-center justify-between gap-2">
                      <QtyStepper
                        value={item.qty}
                        max={item.stock}
                        onChange={(q) => {
                          const r = cart.setQty(item.product_id, q);
                          if (r.message) toast.warning(r.message);
                        }}
                      />
                      <div className="text-right">
                        {line.discount > 0 && <p className="text-xs text-muted-foreground line-through tabular-nums">{formatRupiah(line.gross)}</p>}
                        <p className="text-sm font-semibold tabular-nums">{formatRupiah(line.total)}</p>
                      </div>
                    </div>
                  </motion.li>
                );
              })}
            </AnimatePresence>
          </ul>
        )}
      </div>

      <div className="space-y-3 border-t bg-muted/30 p-3">
        <div className="space-y-1 text-sm">
          <div className="flex justify-between text-muted-foreground">
            <span>Subtotal ({totals.itemCount} item)</span>
            <span className="tabular-nums">{formatRupiah(totals.subtotal)}</span>
          </div>
          {totals.itemDiscount > 0 && (
            <div className="flex justify-between text-xs text-muted-foreground">
              <span>sudah termasuk diskon item</span>
              <span className="tabular-nums">-{formatRupiah(totals.itemDiscount)}</span>
            </div>
          )}
          <button type="button" onClick={onDiscount} disabled={!cart.items.length} className="flex w-full cursor-pointer justify-between text-left disabled:cursor-default">
            <span className="flex items-center gap-1 text-primary">
              <Percent className="size-3.5" />
              {cart.discount_type ? `Diskon ${cart.discount_type === "percent" ? `${cart.discount_value}%` : ""}` : "Tambah diskon"}
            </span>
            {totals.discount > 0 && <span className="text-destructive tabular-nums">-{formatRupiah(totals.discount)}</span>}
          </button>
          {totals.taxRate > 0 && (
            <div className="flex justify-between text-muted-foreground">
              <span>
                {settings?.tax_name ?? "PPN"} {totals.taxRate}% {settings?.tax_inclusive && "(termasuk)"}
              </span>
              <span className="tabular-nums">{formatRupiah(totals.tax)}</span>
            </div>
          )}
          <div className="flex items-end justify-between pt-1">
            <span className="font-semibold">Total</span>
            <span className="text-2xl font-bold tabular-nums">{formatRupiah(totals.grandTotal)}</span>
          </div>
        </div>
        <div className="grid grid-cols-[auto_auto_1fr] gap-2">
          <Button variant="outline" size="lg" className="px-3" onClick={onClear} disabled={!cart.items.length} aria-label="Batalkan transaksi (Esc)" title="Batal (Esc)">
            <Trash2 />
          </Button>
          <Button variant="outline" size="lg" className="px-3" onClick={onHold} disabled={!cart.items.length} title="Tahan transaksi (F8)">
            <PauseCircle /> <span className="hidden sm:inline">Tahan</span>
          </Button>
          <Button size="lg" onClick={onPay} disabled={!cart.items.length}>
            <Wallet /> Bayar <Kbd>F9</Kbd>
          </Button>
        </div>
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ Halaman

export default function KasirPage() {
  const mounted = useMounted();
  const qc = useQueryClient();
  const user = useAuth((s) => s.user);
  const cart = useCart();
  const { data: settings } = useSettings();
  const totals = computeTotals(cart, settings);

  const [search, setSearch] = React.useState("");
  const [categoryId, setCategoryId] = React.useState<number | null>(null);
  const [page, setPage] = React.useState(1);
  const [scan, setScan] = React.useState("");
  const [scanning, setScanning] = React.useState(false);
  const [modal, setModal] = React.useState<null | "pay" | "customer" | "discount" | "hold" | "held">(null);
  const [editItem, setEditItem] = React.useState<CartItem | null>(null);
  const [success, setSuccess] = React.useState<Sale | null>(null);
  const [cartOpen, setCartOpen] = React.useState(false);
  const searchRef = React.useRef<HTMLInputElement>(null);
  const scanRef = React.useRef<HTMLInputElement>(null);
  const debounced = useDebounce(search, 250);

  React.useEffect(() => setPage(1), [debounced, categoryId]);

  const { data: categories } = useQuery({ queryKey: ["pos-categories"], queryFn: async () => (await api.get<{ data: Category[] }>("/pos/categories")).data.data, staleTime: 5 * 60_000 });
  const catalog = useQuery({
    queryKey: ["pos-products", debounced, categoryId, page],
    queryFn: async () => (await api.get<{ data: Product[]; meta: PaginationMeta }>("/pos/products", { params: { search: debounced || undefined, category_id: categoryId ?? undefined, page, per_page: 48 } })).data,
    placeholderData: keepPreviousData,
  });

  const focusScan = React.useCallback(() => setTimeout(() => scanRef.current?.focus(), 30), []);

  const addProduct = React.useCallback(
    (p: Product) => {
      const r = useCart.getState().add(p);
      if (!r.ok) toast.error(r.message);
    },
    [],
  );

  // Scan barcode (scanner USB mengetik cepat + Enter)
  const doScan = async (code: string) => {
    const c = code.trim();
    if (!c) return;
    setScanning(true);
    try {
      const res = await api.get<{ data: Product }>("/pos/products/lookup", { params: { code: c } });
      addProduct(res.data.data);
      toast.success(`${res.data.data.display_name} ditambahkan`, { duration: 1200 });
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setScan("");
      setScanning(false);
      focusScan();
    }
  };

  const clearCart = async () => {
    if (!cart.items.length) return;
    if (await confirm({ title: "Batalkan transaksi?", description: "Semua item di keranjang akan dihapus.", confirmText: "Ya, kosongkan" })) {
      cart.clear();
      focusScan();
    }
  };

  const checkout = useMutation({
    mutationFn: async (payments: PaymentRow[]) =>
      (
        await api.post<{ data: Sale; message: string }>("/pos/checkout", {
          customer_id: cart.customer?.id ?? null,
          held_sale_id: cart.held_sale_id,
          note: cart.note || null,
          discount_type: cart.discount_type,
          discount_value: cart.discount_value,
          items: cart.items.map((i) => ({ product_id: i.product_id, qty: i.qty, discount_type: i.discount_type, discount_value: i.discount_value, note: i.note || null })),
          payments: payments.map((p) => ({ method: p.method, amount: p.amount, reference: p.reference || null })),
        })
      ).data,
    onSuccess: (res) => {
      setModal(null);
      setCartOpen(false);
      setSuccess(res.data);
      // Pengaturan → Printer Struk: mode Otomatis langsung mencetak setelah bayar
      if (usePrinter.getState().mode === "auto") void printReceipt(res.data.id);
      cart.clear();
      qc.invalidateQueries({ queryKey: ["pos-products"] });
      qc.invalidateQueries({ queryKey: ["shift-current"] });
      if (res.data.grand_total !== totals.grandTotal) toast.info("Total disesuaikan dengan perhitungan server.");
    },
    onError: (e) => {
      toast.error(errorMessage(e));
      qc.invalidateQueries({ queryKey: ["pos-products"] });
      qc.invalidateQueries({ queryKey: ["me"] });
    },
  });

  useHotkeys({
    F2: () => searchRef.current?.focus(),
    F4: () => scanRef.current?.focus(),
    F8: () => cart.items.length && !anyModalOpen() && setModal("hold"),
    F9: () => cart.items.length && !anyModalOpen() && setModal("pay"),
    F7: () => !anyModalOpen() && setModal("customer"),
    Escape: () => {
      if (anyModalOpen()) return;
      if (search) setSearch("");
      else clearCart();
    },
  });

  // Ketikan di luar input (scanner) → arahkan ke kolom scan
  React.useEffect(() => {
    const h = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (anyModalOpen() || ["INPUT", "TEXTAREA", "SELECT"].includes(t.tagName) || e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key.length === 1 && /[\w\-.]/.test(e.key)) scanRef.current?.focus();
    };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, []);

  if (!mounted || !user) {
    return (
      <div className="flex h-[calc(100dvh-4rem)] items-center justify-center">
        <Spinner className="size-8" />
      </div>
    );
  }
  if (!user.active_shift) return <ShiftGate />;

  const inCart = (id: number) => cart.items.find((i) => i.product_id === id)?.qty ?? 0;
  const meta = catalog.data?.meta;

  const cartPanel = (
    <CartPanel
      onPay={() => setModal("pay")}
      onHold={() => setModal("hold")}
      onHeldList={() => setModal("held")}
      onEditItem={setEditItem}
      onDiscount={() => setModal("discount")}
      onCustomer={() => setModal("customer")}
      onClear={clearCart}
    />
  );

  return (
    <div className="grid h-[calc(100dvh-4rem)] lg:grid-cols-[1fr_380px] xl:grid-cols-[1fr_420px]">
      {/* Katalog */}
      <section className="flex min-h-0 flex-col" aria-label="Katalog produk">
        <div className="space-y-3 border-b bg-background p-3 sm:p-4">
          <div className="grid gap-2 sm:grid-cols-[1fr_1fr]">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                doScan(scan);
              }}
              className="relative"
            >
              <Barcode className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-primary" />
              <Input ref={scanRef} autoFocus value={scan} onChange={(e) => setScan(e.target.value)} placeholder="Scan barcode / SKU lalu Enter" className="h-11 border-primary/40 pl-9 pr-14 font-mono" aria-label="Scan barcode" autoComplete="off" />
              <span className="absolute right-3 top-1/2 -translate-y-1/2">{scanning ? <Spinner className="size-4" /> : <Kbd>F4</Kbd>}</span>
            </form>
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input ref={searchRef} value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Cari produk..." className="h-11 pl-9 pr-14" aria-label="Cari produk" autoComplete="off" />
              <span className="absolute right-3 top-1/2 -translate-y-1/2">
                <Kbd>F2</Kbd>
              </span>
            </div>
          </div>
          <div className="scrollbar-thin -mx-1 flex gap-2 overflow-x-auto px-1 pb-1" role="tablist" aria-label="Filter kategori">
            {[{ id: null as number | null, name: "Semua" }, ...(categories ?? [])].map((c) => (
              <button
                key={c.id ?? "all"}
                type="button"
                role="tab"
                aria-selected={categoryId === c.id}
                onClick={() => setCategoryId(c.id)}
                className={cn(
                  "shrink-0 cursor-pointer rounded-full border px-3.5 py-1.5 text-sm font-medium transition-colors",
                  categoryId === c.id ? "border-primary bg-primary text-primary-foreground" : "bg-card hover:bg-accent",
                )}
              >
                {c.name}
              </button>
            ))}
          </div>
        </div>

        <div className="scrollbar-thin flex-1 overflow-y-auto p-3 pb-24 sm:p-4 lg:pb-4">
          {catalog.isLoading ? (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5">
              {Array.from({ length: 15 }).map((_, i) => (
                <Skeleton key={i} className="aspect-[4/5] rounded-xl" />
              ))}
            </div>
          ) : catalog.data?.data.length === 0 ? (
            <EmptyState icon={Package} title="Produk tidak ditemukan" description={search ? `Tidak ada produk untuk "${search}".` : "Belum ada produk aktif pada kategori ini."} />
          ) : (
            <>
              <div className={cn("grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5", catalog.isFetching && "opacity-70")}>
                {catalog.data?.data.map((p) => (
                  <ProductCard key={p.id} product={p} onAdd={addProduct} inCart={inCart(p.id)} />
                ))}
              </div>
              {meta && meta.last_page > 1 && (
                <div className="mt-4 flex items-center justify-center gap-2 text-sm">
                  <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
                    Sebelumnya
                  </Button>
                  <span className="text-muted-foreground">
                    {page} / {meta.last_page}
                  </span>
                  <Button variant="outline" size="sm" disabled={page >= meta.last_page} onClick={() => setPage((p) => p + 1)}>
                    Berikutnya
                  </Button>
                </div>
              )}
            </>
          )}
          <p className="mt-6 hidden text-center text-xs text-muted-foreground md:block">
            Shortcut: <Kbd>F2</Kbd> cari · <Kbd>F4</Kbd> scan · <Kbd>F7</Kbd> pelanggan · <Kbd>F8</Kbd> tahan · <Kbd>F9</Kbd> bayar · <Kbd>Esc</Kbd> batal
          </p>
        </div>
      </section>

      {/* Keranjang desktop */}
      <aside className="hidden min-h-0 border-l bg-card lg:block" aria-label="Keranjang">
        {cartPanel}
      </aside>

      {/* Bar bawah HP/tablet portrait */}
      <div className="fixed inset-x-0 bottom-0 z-20 border-t bg-card/95 p-3 backdrop-blur lg:hidden">
        <Button size="lg" className="w-full justify-between" onClick={() => setCartOpen(true)}>
          <span className="flex items-center gap-2">
            <ShoppingCart /> {totals.itemCount} item
          </span>
          <span className="tabular-nums">{formatRupiah(totals.grandTotal)}</span>
        </Button>
      </div>
      <Drawer open={cartOpen} onOpenChange={setCartOpen} side="right" title="Keranjang" className="max-w-md bg-card">
        <div className="flex items-center justify-between border-b px-4 py-3">
          <p className="font-semibold">Keranjang</p>
          <Button variant="ghost" size="icon-sm" onClick={() => setCartOpen(false)} aria-label="Tutup keranjang">
            <X />
          </Button>
        </div>
        <div className="min-h-0 flex-1">{cartPanel}</div>
      </Drawer>

      <PaymentModal open={modal === "pay"} onOpenChange={(o) => setModal(o ? "pay" : null)} total={totals.grandTotal} submitting={checkout.isPending} onSubmit={(p) => checkout.mutate(p)} />
      <CustomerModal open={modal === "customer"} onOpenChange={(o) => setModal(o ? "customer" : null)} />
      <DiscountModal open={modal === "discount"} onOpenChange={(o) => setModal(o ? "discount" : null)} subtotal={totals.subtotal} />
      <HoldModal open={modal === "hold"} onOpenChange={(o) => setModal(o ? "hold" : null)} />
      <HeldSalesModal open={modal === "held"} onOpenChange={(o) => setModal(o ? "held" : null)} />
      <ItemModal item={editItem} onClose={() => setEditItem(null)} />
      <SuccessModal
        sale={success}
        onClose={() => {
          setSuccess(null);
          focusScan();
        }}
      />
    </div>
  );
}
