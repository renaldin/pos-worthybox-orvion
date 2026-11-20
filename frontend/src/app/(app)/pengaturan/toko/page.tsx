"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ImagePlus, Receipt, Save, Store, Trash2 } from "lucide-react";
import * as React from "react";
import { toast } from "sonner";
import { PageContainer, PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Switch, Textarea } from "@/components/ui/form";
import { Card, CardBody, CardHeader, Skeleton } from "@/components/ui/misc";
import { useSettings } from "@/hooks";
import { api, errorMessage, fieldErrors } from "@/lib/api";
import { formatRupiah } from "@/lib/format";
import type { Settings } from "@/types";

export default function PengaturanTokoPage() {
  const qc = useQueryClient();
  const { data, isLoading } = useSettings();
  const [form, setForm] = React.useState<Settings | null>(null);
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  React.useEffect(() => {
    if (data) setForm(data);
  }, [data]);

  const set = <K extends keyof Settings>(k: K, v: Settings[K]) => setForm((f) => (f ? { ...f, [k]: v } : f));

  const save = useMutation({
    mutationFn: async () => {
      // eslint-disable-next-line @typescript-eslint/no-unused-vars
      const { store_logo, store_logo_url, ...payload } = form!;
      return (await api.put<{ data: Settings; message: string }>("/settings", { ...payload, invoice_prefix: payload.invoice_prefix.toUpperCase() })).data;
    },
    onSuccess: (res) => {
      toast.success(res.message);
      setErrors({});
      qc.setQueryData(["settings"], res.data);
      qc.invalidateQueries({ queryKey: ["settings", "public"] });
    },
    onError: (e) => {
      setErrors(fieldErrors(e));
      toast.error(errorMessage(e));
    },
  });

  const uploadLogo = async (file: File) => {
    const fd = new FormData();
    fd.append("logo", file);
    try {
      const res = await api.post<{ data: Settings; message: string }>("/settings/logo", fd);
      toast.success(res.data.message);
      qc.setQueryData(["settings"], res.data.data);
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };
  const deleteLogo = async () => {
    try {
      const res = await api.delete<{ data: Settings }>("/settings/logo");
      qc.setQueryData(["settings"], res.data.data);
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };

  if (isLoading || !form)
    return (
      <PageContainer className="max-w-5xl space-y-4">
        <Skeleton className="h-10 w-60" />
        <Skeleton className="h-96" />
      </PageContainer>
    );

  const example = 100000;
  const taxExample = form.tax_enabled ? (form.tax_inclusive ? example - Math.round(example / (1 + form.tax_rate / 100)) : Math.round((example * form.tax_rate) / 100)) : 0;

  return (
    <PageContainer className="max-w-5xl">
      <PageHeader
        title="Profil Toko"
        description="Informasi toko, pajak, dan tampilan struk."
        actions={
          <Button onClick={() => save.mutate()} loading={save.isPending}>
            <Save /> Simpan Pengaturan
          </Button>
        }
      />
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Card>
            <CardHeader title={<span className="flex items-center gap-2"><Store className="size-4" /> Informasi Toko</span>} />
            <CardBody className="grid gap-4 sm:grid-cols-2">
              <Field label="Nama Toko" htmlFor="store_name" required error={errors.store_name} className="sm:col-span-2">
                <Input id="store_name" value={form.store_name} onChange={(e) => set("store_name", e.target.value)} />
              </Field>
              <Field label="Alamat" htmlFor="store_address" error={errors.store_address} className="sm:col-span-2">
                <Textarea id="store_address" rows={2} value={form.store_address ?? ""} onChange={(e) => set("store_address", e.target.value)} />
              </Field>
              <Field label="Telepon" htmlFor="store_phone" error={errors.store_phone}>
                <Input id="store_phone" value={form.store_phone ?? ""} onChange={(e) => set("store_phone", e.target.value)} />
              </Field>
              <Field label="Email" htmlFor="store_email" error={errors.store_email}>
                <Input id="store_email" type="email" value={form.store_email ?? ""} onChange={(e) => set("store_email", e.target.value)} />
              </Field>
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="Pajak" description="Pajak dihitung setelah diskon total." />
            <CardBody className="space-y-4">
              <div className="flex items-center justify-between gap-4">
                <div>
                  <p className="text-sm font-medium">Aktifkan pajak</p>
                  <p className="text-xs text-muted-foreground">Pajak otomatis ditambahkan di kasir.</p>
                </div>
                <Switch checked={form.tax_enabled} onCheckedChange={(v) => set("tax_enabled", v)} label="Aktifkan pajak" />
              </div>
              {form.tax_enabled && (
                <div className="grid gap-4 sm:grid-cols-3">
                  <Field label="Nama Pajak" htmlFor="tax_name" error={errors.tax_name}>
                    <Input id="tax_name" value={form.tax_name} onChange={(e) => set("tax_name", e.target.value)} />
                  </Field>
                  <Field label="Tarif (%)" htmlFor="tax_rate" error={errors.tax_rate}>
                    <Input id="tax_rate" type="number" step="0.01" min={0} max={100} value={form.tax_rate} onChange={(e) => set("tax_rate", Number(e.target.value))} />
                  </Field>
                  <Field label="Harga produk" htmlFor="tax_inclusive">
                    <Select id="tax_inclusive" value={form.tax_inclusive ? "1" : "0"} onChange={(e) => set("tax_inclusive", e.target.value === "1")}>
                      <option value="0">Belum termasuk pajak</option>
                      <option value="1">Sudah termasuk pajak</option>
                    </Select>
                  </Field>
                  <p className="text-xs text-muted-foreground sm:col-span-3">
                    Contoh: belanja {formatRupiah(example)} → {form.tax_name} {formatRupiah(taxExample)}, total {formatRupiah(form.tax_inclusive ? example : example + taxExample)}.
                  </p>
                </div>
              )}
            </CardBody>
          </Card>

          <Card>
            <CardHeader title={<span className="flex items-center gap-2"><Receipt className="size-4" /> Struk & Invoice</span>} />
            <CardBody className="grid gap-4 sm:grid-cols-2">
              <Field label="Ukuran Kertas Struk" htmlFor="receipt_paper">
                <Select id="receipt_paper" value={form.receipt_paper} onChange={(e) => set("receipt_paper", e.target.value as "58" | "80")}>
                  <option value="58">58 mm</option>
                  <option value="80">80 mm</option>
                </Select>
              </Field>
              <Field label="Prefix Invoice" htmlFor="invoice_prefix" error={errors.invoice_prefix} hint={`Contoh: ${form.invoice_prefix || "INV"}-20260101-0001`}>
                <Input id="invoice_prefix" className="uppercase" maxLength={10} value={form.invoice_prefix} onChange={(e) => set("invoice_prefix", e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ""))} />
              </Field>
              <Field label="Header Struk" htmlFor="receipt_header" className="sm:col-span-2" hint="Teks tambahan di bawah alamat (opsional).">
                <Input id="receipt_header" value={form.receipt_header ?? ""} onChange={(e) => set("receipt_header", e.target.value)} />
              </Field>
              <Field label="Footer Struk" htmlFor="receipt_footer" className="sm:col-span-2" error={errors.receipt_footer}>
                <Textarea id="receipt_footer" rows={3} value={form.receipt_footer ?? ""} onChange={(e) => set("receipt_footer", e.target.value)} />
              </Field>
              <div className="flex items-center justify-between gap-4 sm:col-span-2">
                <span className="text-sm">Tampilkan logo di struk</span>
                <Switch checked={form.receipt_show_logo} onCheckedChange={(v) => set("receipt_show_logo", v)} label="Tampilkan logo di struk" />
              </div>
              <div className="flex items-center justify-between gap-4 sm:col-span-2">
                <span className="text-sm">Peringatan stok menipis</span>
                <Switch checked={form.low_stock_alert} onCheckedChange={(v) => set("low_stock_alert", v)} label="Peringatan stok menipis" />
              </div>
            </CardBody>
          </Card>
        </div>

        <Card className="h-fit">
          <CardHeader title="Logo Toko" description="PNG/JPG/WEBP, maks 1 MB." />
          <CardBody className="space-y-3">
            {data?.store_logo_url ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={data.store_logo_url} alt="Logo toko" className="mx-auto aspect-square w-40 rounded-2xl border object-contain p-2" />
            ) : (
              <div className="mx-auto flex aspect-square w-40 items-center justify-center rounded-2xl border-2 border-dashed text-muted-foreground">
                <ImagePlus className="size-8" strokeWidth={1.5} />
              </div>
            )}
            <div className="flex gap-2">
              <Button variant="outline" className="flex-1" asChild>
                <label className="cursor-pointer">
                  <ImagePlus /> Unggah
                  <input type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" onChange={(e) => e.target.files?.[0] && uploadLogo(e.target.files[0])} />
                </label>
              </Button>
              {data?.store_logo_url && (
                <Button variant="ghost" className="text-destructive" onClick={deleteLogo} aria-label="Hapus logo">
                  <Trash2 />
                </Button>
              )}
            </div>
          </CardBody>
        </Card>
      </div>
    </PageContainer>
  );
}
