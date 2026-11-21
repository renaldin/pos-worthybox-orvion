"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, PackageSearch, Save, Trash2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import * as React from "react";
import { toast } from "sonner";
import { PageContainer, PageHeader } from "@/components/layout/page-header";
import { ProductPicker } from "@/components/product-picker";
import { Button } from "@/components/ui/button";
import { Checkbox, Field, Input, MoneyInput, NumberStepper, Select, Textarea } from "@/components/ui/form";
import { Card, CardBody, CardHeader, EmptyState } from "@/components/ui/misc";
import { api, errorMessage } from "@/lib/api";
import { formatRupiah, today } from "@/lib/format";
import type { Product, Supplier } from "@/types";

interface Line {
  product: Product;
  qty: number;
  unit_cost: number;
}

export default function TambahPembelianPage() {
  const router = useRouter();
  const qc = useQueryClient();
  const [supplierId, setSupplierId] = React.useState("");
  const [date, setDate] = React.useState(today());
  const [invoice, setInvoice] = React.useState("");
  const [discount, setDiscount] = React.useState(0);
  const [note, setNote] = React.useState("");
  const [updatePrice, setUpdatePrice] = React.useState(true);
  const [lines, setLines] = React.useState<Line[]>([]);
  const { data: suppliers } = useQuery({ queryKey: ["suppliers", "options"], queryFn: async () => (await api.get<{ data: Supplier[] }>("/suppliers/options")).data.data });

  const subtotal = lines.reduce((s, l) => s + l.qty * l.unit_cost, 0);
  const total = Math.max(0, subtotal - discount);
  const update = (id: number, patch: Partial<Line>) => setLines((ls) => ls.map((l) => (l.product.id === id ? { ...l, ...patch } : l)));

  const save = useMutation({
    mutationFn: async () =>
      (
        await api.post("/purchases", {
          supplier_id: supplierId ? Number(supplierId) : null,
          purchase_date: date,
          supplier_invoice: invoice || null,
          discount,
          note: note || null,
          update_price: updatePrice,
          items: lines.map((l) => ({ product_id: l.product.id, qty: l.qty, unit_cost: l.unit_cost })),
        })
      ).data,
    onSuccess: (res) => {
      toast.success(res.message);
      qc.invalidateQueries({ queryKey: ["purchases"] });
      qc.invalidateQueries({ queryKey: ["products"] });
      router.push("/stok/masuk/");
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  return (
    <PageContainer className="max-w-6xl">
      <PageHeader
        title="Catat Pembelian"
        breadcrumb="Tambah"
        actions={
          <Button variant="outline" asChild>
            <Link href="/stok/masuk/">
              <ArrowLeft /> Kembali
            </Link>
          </Button>
        }
      />
      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader title="Item Pembelian" description="Cari lalu pilih produk. Ubah qty dan harga beli per item." />
          <div className="border-b p-4">
            <ProductPicker
              autoFocus
              showCost
              excludeIds={lines.map((l) => l.product.id)}
              onSelect={(p) => setLines((ls) => [...ls, { product: p, qty: 1, unit_cost: p.purchase_price ?? 0 }])}
            />
          </div>
          {lines.length === 0 ? (
            <EmptyState icon={PackageSearch} title="Belum ada item" description="Tambahkan produk yang dibeli dari supplier." />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b bg-muted/50 text-left text-xs uppercase text-muted-foreground">
                    <th className="px-4 py-3">Produk</th>
                    <th className="w-28 px-2 py-3 text-right">Qty</th>
                    <th className="w-44 px-2 py-3 text-right">Harga Beli</th>
                    <th className="px-4 py-3 text-right">Subtotal</th>
                    <th className="w-10" />
                  </tr>
                </thead>
                <tbody>
                  {lines.map((l) => (
                    <tr key={l.product.id} className="border-b last:border-0">
                      <td className="px-4 py-2">
                        <p className="font-medium">{l.product.display_name}</p>
                        <p className="text-xs text-muted-foreground">
                          {l.product.sku} · stok {l.product.stock}
                          {l.product.purchase_price !== null && <> · HPP lama {formatRupiah(l.product.purchase_price)}</>}
                        </p>
                      </td>
                      <td className="px-2 py-2">
                        <NumberStepper size="sm" min={1} value={l.qty} onChange={(v) => update(l.product.id, { qty: v })} aria-label={`qty ${l.product.display_name}`} />
                      </td>
                      <td className="px-2 py-2">
                        <MoneyInput value={l.unit_cost} onValueChange={(v) => update(l.product.id, { unit_cost: v })} className="h-9" aria-label={`Harga beli ${l.product.display_name}`} />
                      </td>
                      <td className="px-4 py-2 text-right font-medium tabular-nums">{formatRupiah(l.qty * l.unit_cost)}</td>
                      <td className="pr-3">
                        <Button variant="ghost" size="icon-sm" className="text-destructive" onClick={() => setLines((ls) => ls.filter((x) => x.product.id !== l.product.id))} aria-label="Hapus item">
                          <Trash2 />
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>

        <div className="space-y-6">
          <Card>
            <CardHeader title="Informasi" />
            <CardBody className="space-y-4">
              <Field label="Supplier" htmlFor="supplier">
                <Select id="supplier" value={supplierId} onChange={(e) => setSupplierId(e.target.value)}>
                  <option value="">— Tanpa supplier —</option>
                  {suppliers?.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Tanggal Pembelian" htmlFor="date" required>
                <Input id="date" type="date" max={today()} value={date} onChange={(e) => setDate(e.target.value)} />
              </Field>
              <Field label="No. Faktur / Surat Jalan" htmlFor="inv">
                <Input id="inv" value={invoice} onChange={(e) => setInvoice(e.target.value)} />
              </Field>
              <Field label="Catatan" htmlFor="note">
                <Textarea id="note" rows={2} value={note} onChange={(e) => setNote(e.target.value)} />
              </Field>
              <label className="flex cursor-pointer items-start gap-2 text-sm">
                <Checkbox checked={updatePrice} onChange={(e) => setUpdatePrice(e.target.checked)} className="mt-0.5" />
                <span>
                  Perbarui harga beli produk
                  <span className="block text-xs text-muted-foreground">Harga beli (HPP) produk diganti dengan harga pada pembelian ini.</span>
                </span>
              </label>
            </CardBody>
          </Card>
          <Card>
            <CardBody className="space-y-3 text-sm">
              <div className="flex justify-between">
                <span className="text-muted-foreground">Subtotal ({lines.length} item)</span>
                <span className="tabular-nums">{formatRupiah(subtotal)}</span>
              </div>
              <Field label="Diskon pembelian">
                <MoneyInput value={discount} onValueChange={(v) => setDiscount(Math.min(v, subtotal))} />
              </Field>
              <div className="flex justify-between border-t pt-3 text-lg font-bold">
                <span>Total</span>
                <span className="tabular-nums">{formatRupiah(total)}</span>
              </div>
              <Button size="lg" className="w-full" disabled={!lines.length || !date} loading={save.isPending} onClick={() => save.mutate()}>
                <Save /> Simpan Pembelian
              </Button>
            </CardBody>
          </Card>
        </div>
      </div>
    </PageContainer>
  );
}
