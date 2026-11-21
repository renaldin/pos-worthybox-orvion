"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, ImagePlus, Save, Trash2, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import * as React from "react";
import { Controller, useForm } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";
import { PageContainer, PageHeader } from "@/components/layout/page-header";
import { ProductPicker } from "@/components/product-picker";
import { Button } from "@/components/ui/button";
import { Field, Input, MoneyInput, NumberStepper, Select, Switch, Textarea } from "@/components/ui/form";
import { Card, CardBody, CardHeader } from "@/components/ui/misc";
import { usePermission } from "@/hooks";
import { api, errorMessage, fieldErrors } from "@/lib/api";
import { formatRupiah } from "@/lib/format";
import type { Category, Product, Unit } from "@/types";

const schema = z
  .object({
    name: z.string().trim().min(1, "Nama produk wajib diisi.").max(191),
    variant_name: z.string().max(100).optional(),
    parent_id: z.number().nullable(),
    sku: z.string().max(64).regex(/^[A-Za-z0-9\-_.]*$/, "SKU hanya boleh huruf, angka, strip, titik, garis bawah.").optional(),
    barcode: z.string().max(64).optional(),
    category_id: z.string().optional(),
    unit_id: z.string().optional(),
    description: z.string().max(2000).optional(),
    purchase_price: z.number().min(0),
    selling_price: z.number().min(0, "Harga jual wajib diisi."),
    stock: z.number().min(0).optional(),
    min_stock: z.number().min(0),
    is_active: z.boolean(),
  })
  .refine((v) => v.selling_price >= v.purchase_price || v.selling_price === 0, { message: "Harga jual lebih rendah dari harga beli.", path: ["selling_price"] });

type FormValues = z.infer<typeof schema>;

export function ProductForm({ product }: { product?: Product }) {
  const router = useRouter();
  const qc = useQueryClient();
  const editing = !!product;
  const [image, setImage] = React.useState<File | null>(null);
  const [preview, setPreview] = React.useState<string | null>(product?.image_url ?? null);
  const [parentName, setParentName] = React.useState<string | null>(null);

  const { data: categories } = useQuery({ queryKey: ["categories", "options"], queryFn: async () => (await api.get<{ data: Category[] }>("/categories/options")).data.data });
  const { data: units } = useQuery({ queryKey: ["units", "options"], queryFn: async () => (await api.get<{ data: Unit[] }>("/units/options")).data.data });

  const form = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      name: product?.name ?? "",
      variant_name: product?.variant_name ?? "",
      parent_id: product?.parent_id ?? null,
      sku: product?.sku ?? "",
      barcode: product?.barcode ?? "",
      category_id: product?.category_id ? String(product.category_id) : "",
      unit_id: product?.unit_id ? String(product.unit_id) : "",
      description: product?.description ?? "",
      purchase_price: product?.purchase_price ?? 0,
      selling_price: product?.selling_price ?? 0,
      stock: 0,
      min_stock: product?.min_stock ?? 0,
      is_active: product?.is_active ?? true,
    },
  });
  const errors = form.formState.errors;
  /** Harga beli/HPP & laba hanya untuk akun manajemen (izin products.view-cost). */
  const canCost = usePermission("products.view-cost");
  const buy = form.watch("purchase_price");
  const sell = form.watch("selling_price");
  const margin = sell > 0 ? ((sell - buy) / sell) * 100 : 0;

  React.useEffect(() => {
    if (product?.parent_id) {
      api.get<{ data: Product }>(`/products/${product.parent_id}`).then((r) => setParentName(r.data.data.display_name)).catch(() => undefined);
    }
  }, [product?.parent_id]);

  const save = useMutation({
    mutationFn: async (v: FormValues) => {
      const payload = {
        ...v,
        sku: v.sku?.trim() ? v.sku.trim().toUpperCase() : editing ? product!.sku : null,
        barcode: v.barcode?.trim() || null,
        variant_name: v.variant_name?.trim() || null,
        category_id: v.category_id ? Number(v.category_id) : null,
        unit_id: v.unit_id ? Number(v.unit_id) : null,
        description: v.description || null,
      };
      if (editing) {
        delete (payload as Partial<typeof payload>).stock;
        const res = await api.put<{ data: Product; message: string }>(`/products/${product!.id}`, payload);
        if (image) {
          const fd = new FormData();
          fd.append("image", image);
          await api.post(`/products/${product!.id}/image`, fd);
        }
        return res.data;
      }
      const fd = new FormData();
      Object.entries(payload).forEach(([k, val]) => {
        if (val === null || val === undefined) return;
        fd.append(k, typeof val === "boolean" ? (val ? "1" : "0") : String(val));
      });
      if (image) fd.append("image", image);
      return (await api.post<{ data: Product; message: string }>("/products", fd)).data;
    },
    onSuccess: (res) => {
      toast.success(res.message);
      qc.invalidateQueries({ queryKey: ["products"] });
      qc.invalidateQueries({ queryKey: ["product", product?.id] });
      router.push("/produk/");
    },
    onError: (e) => {
      const errs = fieldErrors(e);
      Object.entries(errs).forEach(([k, m]) => form.setError(k as keyof FormValues, { message: m }));
      toast.error(errorMessage(e));
    },
  });

  const removeImage = async () => {
    if (editing && product?.image_url && !image) {
      try {
        await api.delete(`/products/${product.id}/image`);
        toast.success("Gambar dihapus.");
      } catch (e) {
        toast.error(errorMessage(e));
        return;
      }
    }
    setImage(null);
    setPreview(null);
  };

  return (
    <PageContainer className="max-w-5xl">
      <PageHeader
        title={editing ? `Ubah Produk` : "Tambah Produk"}
        description={editing ? product!.display_name : "Lengkapi informasi produk yang akan dijual."}
        breadcrumb={editing ? "Ubah" : "Tambah"}
        actions={
          <Button variant="outline" asChild>
            <Link href="/produk/">
              <ArrowLeft /> Kembali
            </Link>
          </Button>
        }
      />
      <form onSubmit={form.handleSubmit((v) => save.mutate(v))} className="grid gap-6 lg:grid-cols-3" noValidate>
        <div className="space-y-6 lg:col-span-2">
          <Card>
            <CardHeader title="Informasi Produk" />
            <CardBody className="grid gap-4 sm:grid-cols-2">
              <Field label="Nama Produk" htmlFor="name" required error={errors.name?.message} className="sm:col-span-2">
                <Input id="name" autoFocus placeholder="contoh: Teh Botol Sosro 450ml" aria-invalid={!!errors.name} {...form.register("name")} />
              </Field>
              <Field label="SKU" htmlFor="sku" error={errors.sku?.message} hint={editing ? undefined : "Kosongkan untuk dibuat otomatis."}>
                <Input id="sku" className="font-mono uppercase" placeholder="PRD-00001" {...form.register("sku")} />
              </Field>
              <Field label="Barcode" htmlFor="barcode" error={errors.barcode?.message} hint="Scan barcode atau ketik manual.">
                <Input id="barcode" className="font-mono" placeholder="8991234567890" {...form.register("barcode")} onKeyDown={(e) => e.key === "Enter" && e.preventDefault()} />
              </Field>
              <Field label="Kategori" htmlFor="category_id" error={errors.category_id?.message}>
                <Select id="category_id" {...form.register("category_id")}>
                  <option value="">— Tanpa kategori —</option>
                  {categories?.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Satuan" htmlFor="unit_id" error={errors.unit_id?.message}>
                <Select id="unit_id" {...form.register("unit_id")}>
                  <option value="">— Pilih satuan —</option>
                  {units?.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.name} ({u.abbreviation})
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Deskripsi" htmlFor="description" className="sm:col-span-2">
                <Textarea id="description" rows={3} {...form.register("description")} />
              </Field>
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="Harga & Stok" description={editing ? "Perubahan harga tercatat di log aktivitas. Stok diubah lewat menu Penyesuaian Stok." : undefined} />
            <CardBody className="grid gap-4 sm:grid-cols-2">
              {canCost && (
                <Field label="Harga Beli (HPP)" htmlFor="purchase_price" error={errors.purchase_price?.message} hint="Bisa diisi otomatis dari menu Resep & HPP.">
                  <Controller control={form.control} name="purchase_price" render={({ field }) => <MoneyInput id="purchase_price" value={field.value} onValueChange={field.onChange} />} />
                </Field>
              )}
              <Field
                label="Harga Jual"
                htmlFor="selling_price"
                required
                error={errors.selling_price?.message}
                hint={canCost && sell > 0 ? `Margin ${margin.toFixed(1)}% · laba ${formatRupiah(sell - buy)}/item` : undefined}
              >
                <Controller control={form.control} name="selling_price" render={({ field }) => <MoneyInput id="selling_price" value={field.value} onValueChange={field.onChange} aria-invalid={!!errors.selling_price} />} />
              </Field>
              {!editing && (
                <Field label="Stok Awal" htmlFor="stock" hint="Tercatat di kartu stok sebagai stok awal.">
                  <Controller control={form.control} name="stock" render={({ field }) => <NumberStepper id="stock" min={0} value={field.value ?? 0} onChange={field.onChange} aria-label="stok awal" />} />
                </Field>
              )}
              <Field label="Stok Minimum" htmlFor="min_stock" hint="Peringatan muncul bila stok ≤ nilai ini.">
                <Controller control={form.control} name="min_stock" render={({ field }) => <NumberStepper id="min_stock" min={0} value={field.value} onChange={field.onChange} aria-label="stok minimum" />} />
              </Field>
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="Varian (opsional)" description="Gunakan bila produk ini adalah varian (ukuran/rasa) dari produk lain. Setiap varian punya harga & stok sendiri." />
            <CardBody className="grid gap-4 sm:grid-cols-2">
              <Field label="Varian dari produk" hint={parentName ? undefined : "Kosongkan jika bukan varian."}>
                {form.watch("parent_id") ? (
                  <div className="flex h-10 items-center justify-between rounded-lg border bg-muted/50 px-3 text-sm">
                    <span className="truncate">{parentName ?? `#${form.watch("parent_id")}`}</span>
                    <button type="button" className="cursor-pointer rounded p-1 hover:bg-accent" onClick={() => form.setValue("parent_id", null)} aria-label="Hapus induk">
                      <X className="size-3.5" />
                    </button>
                  </div>
                ) : (
                  <ProductPicker
                    placeholder="Cari produk induk..."
                    excludeIds={product ? [product.id] : []}
                    filter={(p) => !p.parent_id}
                    onSelect={(p) => {
                      form.setValue("parent_id", p.id);
                      setParentName(p.display_name);
                      if (!form.getValues("name")) form.setValue("name", p.name);
                    }}
                  />
                )}
              </Field>
              <Field label="Nama Varian" htmlFor="variant_name" hint="contoh: Large, Pedas, 1 Liter">
                <Input id="variant_name" {...form.register("variant_name")} />
              </Field>
            </CardBody>
          </Card>
        </div>

        <div className="space-y-6">
          <Card>
            <CardHeader title="Gambar Produk" />
            <CardBody>
              {preview ? (
                <div className="relative overflow-hidden rounded-xl border">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={preview} alt="Pratinjau gambar produk" className="aspect-square w-full object-cover" />
                  <Button type="button" variant="destructive" size="icon-sm" className="absolute right-2 top-2" onClick={removeImage} aria-label="Hapus gambar">
                    <Trash2 />
                  </Button>
                </div>
              ) : (
                <label className="flex aspect-square cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed text-center text-sm text-muted-foreground transition-colors hover:border-primary hover:text-primary">
                  <ImagePlus className="size-8" strokeWidth={1.5} />
                  Pilih gambar
                  <span className="text-xs">JPG/PNG/WEBP, maks 2 MB</span>
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    className="sr-only"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (!f) return;
                      if (f.size > 2 * 1024 * 1024) return toast.error("Ukuran gambar maksimal 2 MB.");
                      setImage(f);
                      setPreview(URL.createObjectURL(f));
                    }}
                  />
                </label>
              )}
            </CardBody>
          </Card>
          <Card>
            <CardBody className="flex items-center justify-between gap-4">
              <div>
                <p className="text-sm font-medium">Status Aktif</p>
                <p className="text-xs text-muted-foreground">Produk nonaktif tidak tampil di kasir.</p>
              </div>
              <Controller control={form.control} name="is_active" render={({ field }) => <Switch checked={field.value} onCheckedChange={field.onChange} label="Status aktif" />} />
            </CardBody>
          </Card>
          <Button type="submit" size="lg" className="w-full" loading={save.isPending}>
            <Save /> Simpan Produk
          </Button>
        </div>
      </form>
    </PageContainer>
  );
}
