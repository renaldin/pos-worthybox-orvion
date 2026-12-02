"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Calculator, ChefHat, Eye, Factory, FlaskConical, History, Plus, RotateCcw, Save, Tags, Trash2 } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import * as React from "react";
import { Suspense } from "react";
import { toast } from "sonner";
import { IngredientQtyInput } from "@/components/ingredient-qty";
import { PageContainer, PageHeader } from "@/components/layout/page-header";
import { MarginBadge, RecipeLogDetail } from "@/components/recipe-log-view";
import { Button } from "@/components/ui/button";
import { confirm, Modal } from "@/components/ui/dialog";
import { Checkbox, Field, Input, NumberStepper, Select, Textarea } from "@/components/ui/form";
import { Badge, Card, CardBody, CardHeader, EmptyState, Skeleton } from "@/components/ui/misc";
import { usePermission } from "@/hooks";
import { api, errorMessage } from "@/lib/api";
import { formatDateTime, formatNumber, formatRupiah } from "@/lib/format";
import { formatQty, formatUnitCost } from "@/lib/ingredient";
import { cn } from "@/lib/utils";
import type { Ingredient, RecipeDetail, RecipeLog } from "@/types";

interface Line {
  key: number;
  ingredient_id: number | null;
  qty: number;
}

let lineKey = 0;
const newLine = (ingredient_id: number | null = null, qty = 0): Line => ({ key: ++lineKey, ingredient_id, qty });

// ------------------------------------------------------------------ Modal produksi

function ProduceModal({ open, onOpenChange, detail, ingredients }: { open: boolean; onOpenChange: (v: boolean) => void; detail: RecipeDetail; ingredients: Map<number, Ingredient> }) {
  const qc = useQueryClient();
  const canCost = usePermission("products.view-cost");
  const recipe = detail.recipe!;
  const [qty, setQty] = React.useState(recipe.yield_qty);
  const [note, setNote] = React.useState("");
  const [updateCost, setUpdateCost] = React.useState(false);

  const usage = recipe.items.map((i) => {
    const ing = ingredients.get(i.ingredient_id) ?? i.ingredient;
    const need = Math.round(((i.qty * qty) / recipe.yield_qty) * 1000) / 1000;
    return { name: ing?.name ?? "-", base: ing?.base_unit ?? "", units: ing?.display_units, need, stock: ing?.stock ?? 0, cost: need * (ing?.cost_per_unit ?? 0) };
  });
  const short = usage.filter((u) => u.stock + 0.0005 < u.need);
  const total = usage.reduce((s, u) => s + u.cost, 0);

  const produce = useMutation({
    mutationFn: async () => (await api.post(`/recipes/${detail.id}/produce`, { qty, note: note || null, update_cost: updateCost })).data,
    onSuccess: (res) => {
      toast.success(res.message);
      qc.invalidateQueries({ queryKey: ["recipe", detail.id] });
      qc.invalidateQueries({ queryKey: ["recipes"] });
      qc.invalidateQueries({ queryKey: ["ingredients"] });
      qc.invalidateQueries({ queryKey: ["ingredient-options"] });
      qc.invalidateQueries({ queryKey: ["productions"] });
      qc.invalidateQueries({ queryKey: ["products"] });
      onOpenChange(false);
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  return (
    <Modal
      open={open}
      onOpenChange={onOpenChange}
      title={`Catat Produksi ${detail.name}`}
      description="Stok bahan berkurang sesuai resep dan stok produk bertambah."
      size="lg"
      footer={
        <>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Batal
          </Button>
          <Button onClick={() => produce.mutate()} loading={produce.isPending} disabled={qty < 1 || short.length > 0}>
            <Factory /> Simpan Produksi
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <Field label={`Jumlah yang dihasilkan (${detail.unit ?? "unit"})`} htmlFor="prd-qty" hint={`1 resep = ${recipe.yield_qty} ${detail.unit ?? "unit"}. Maksimal dari stok bahan: ${formatNumber(detail.calculation?.max_output ?? 0)}.`}>
          <NumberStepper id="prd-qty" size="lg" min={1} step={recipe.yield_qty} value={qty} onChange={setQty} aria-label="jumlah produksi" />
        </Field>
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b text-left text-xs uppercase text-muted-foreground">
              <th className="py-2">Bahan</th>
              <th className="py-2 text-right">Dipakai</th>
              <th className="py-2 text-right">Stok</th>
              <th className="py-2 text-right">Sisa</th>
            </tr>
          </thead>
          <tbody>
            {usage.map((u) => {
              const left = u.stock - u.need;
              return (
                <tr key={u.name} className="border-b last:border-0">
                  <td className="py-2">{u.name}</td>
                  <td className="py-2 text-right tabular-nums">{formatQty(u.need, u.base, u.units)}</td>
                  <td className="py-2 text-right tabular-nums text-muted-foreground">{formatQty(u.stock, u.base, u.units)}</td>
                  <td className={cn("py-2 text-right font-medium tabular-nums", left < -0.0005 && "text-destructive")}>{left < -0.0005 ? `kurang ${formatQty(-left, u.base, u.units)}` : formatQty(left, u.base, u.units)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
        <div className="flex items-center justify-between rounded-lg bg-muted px-4 py-3 text-sm">
          <span className="text-muted-foreground">Biaya bahan</span>
          <span className="font-semibold tabular-nums">
            {formatRupiah(total)} <span className="font-normal text-muted-foreground">({formatRupiah(qty > 0 ? total / qty : 0)}/unit)</span>
          </span>
        </div>
        {canCost && (
          <label className="flex cursor-pointer items-center gap-2 text-sm">
            <Checkbox checked={updateCost} onChange={(e) => setUpdateCost(e.target.checked)} />
            Perbarui harga beli (HPP) produk dengan biaya produksi ini
          </label>
        )}
        <Field label="Catatan" htmlFor="prd-note">
          <Input id="prd-note" value={note} onChange={(e) => setNote(e.target.value)} placeholder="contoh: produksi pagi" />
        </Field>
      </div>
    </Modal>
  );
}

// ------------------------------------------------------------------ Panel log versi resep

function LogsPanel({ productId, canManage, onRestored }: { productId: number; canManage: boolean; onRestored: () => void }) {
  const [view, setView] = React.useState<RecipeLog | null>(null);
  const { data, isLoading } = useQuery({
    queryKey: ["recipe-logs", "product", productId],
    queryFn: async () => (await api.get<{ data: RecipeLog[] }>(`/recipes/${productId}/logs`, { params: { per_page: 50 } })).data.data,
  });
  const restore = async (log: RecipeLog) => {
    if (!(await confirm({ title: `Pulihkan versi ${log.version}?`, description: "Komposisi versi ini akan menjadi resep aktif (disimpan sebagai versi baru). Versi sekarang tetap ada di log.", variant: "default", confirmText: "Pulihkan" })))
      return;
    try {
      const res = await api.post(`/recipes/${productId}/logs/${log.id}/restore`);
      toast.success(res.data.message);
      setView(null);
      onRestored();
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };
  return (
    <Card>
      <CardHeader title={<span className="flex items-center gap-2"><History className="size-4" /> Log Resep</span>} description="Setiap simpan = versi baru. Resep lama tidak hilang." />
      <div className="scrollbar-thin max-h-96 overflow-y-auto">
        {isLoading ? (
          <div className="space-y-2 p-4">
            <Skeleton className="h-10" />
            <Skeleton className="h-10" />
          </div>
        ) : !data?.length ? (
          <p className="p-4 text-sm text-muted-foreground">Belum ada riwayat.</p>
        ) : (
          <ul className="divide-y">
            {data.map((l) => (
              <li key={l.id} className="flex items-center gap-3 px-4 py-2.5 text-sm">
                <span className="w-9 shrink-0 font-mono text-xs font-semibold">v{l.version}</span>
                <div className="min-w-0 flex-1">
                  <p className="flex items-center gap-2">
                    <Badge variant={l.action === "deleted" ? "destructive" : l.action === "restored" ? "warning" : l.action === "created" ? "success" : "default"}>{l.action_label}</Badge>
                    <span className="tabular-nums">{formatRupiah(l.unit_cost)}</span>
                  </p>
                  <p className="truncate text-xs text-muted-foreground">
                    {formatDateTime(l.created_at)} · {l.user?.name ?? "-"}
                  </p>
                </div>
                <Button variant="ghost" size="icon-sm" onClick={() => setView(l)} aria-label={`Lihat versi ${l.version}`}>
                  <Eye />
                </Button>
              </li>
            ))}
          </ul>
        )}
      </div>
      <Modal
        open={!!view}
        onOpenChange={() => setView(null)}
        title={view ? `Versi ${view.version} · ${view.action_label}` : ""}
        size="lg"
        footer={
          view &&
          canManage && (
            <Button onClick={() => restore(view)}>
              <RotateCcw /> Pulihkan versi ini
            </Button>
          )
        }
      >
        {view && <RecipeLogDetail log={view} />}
      </Modal>
    </Card>
  );
}

// ------------------------------------------------------------------ Kalkulator

function RecipeEditor({ detail }: { detail: RecipeDetail }) {
  const qc = useQueryClient();
  const canManage = usePermission("recipes.manage");
  const canProduce = usePermission("recipes.produce");
  const canCost = usePermission("products.view-cost");
  const canIngredients = usePermission("ingredients.view");
  const recipe = detail.recipe;

  // Komponen di-remount (key = versi resep) setiap resep tersimpan/dipulihkan → state awal selalu dari server.
  const [initial] = React.useState(() => ({
    lines: recipe ? recipe.items.map((i) => newLine(i.ingredient_id, i.qty)) : [newLine()],
    yieldQty: recipe?.yield_qty ?? 1,
    notes: recipe?.notes ?? "",
  }));
  const [lines, setLines] = React.useState<Line[]>(initial.lines);
  const [yieldQty, setYieldQty] = React.useState(initial.yieldQty);
  const [notes, setNotes] = React.useState(initial.notes);
  const [logNote, setLogNote] = React.useState("");
  const [targetMargin, setTargetMargin] = React.useState(40);
  const [produceOpen, setProduceOpen] = React.useState(false);

  const { data: options } = useQuery({
    queryKey: ["ingredient-options"],
    queryFn: async () => (await api.get<{ data: Ingredient[] }>("/ingredients/options")).data.data,
  });
  // Bahan aktif + bahan di resep (bisa saja nonaktif) → peta id → bahan
  const ingredients = React.useMemo(() => {
    const m = new Map<number, Ingredient>();
    recipe?.items.forEach((i) => i.ingredient && m.set(i.ingredient_id, i.ingredient));
    options?.forEach((o) => m.set(o.id, o));
    return m;
  }, [options, recipe]);

  // ---- perhitungan langsung di layar
  const rows = lines.map((l) => {
    const ing = l.ingredient_id ? ingredients.get(l.ingredient_id) : undefined;
    const cost = ing ? l.qty * ing.cost_per_unit : 0;
    return { line: l, ing, cost, enough: ing ? ing.stock + 0.0005 >= l.qty : true, batches: ing && l.qty > 0 ? Math.floor((ing.stock + 0.0005) / l.qty) : null };
  });
  const valid = rows.filter((r) => r.ing && r.line.qty > 0);
  const total = valid.reduce((s, r) => s + r.cost, 0);
  const unitCost = total / Math.max(1, yieldQty);
  const sell = detail.selling_price;
  const margin = sell > 0 ? ((sell - unitCost) / sell) * 100 : null;
  const batchList = valid.map((r) => r.batches).filter((b): b is number => b !== null);
  const maxOutput = batchList.length ? Math.min(...batchList) * yieldQty : 0;
  const suggested = targetMargin < 100 ? Math.ceil(unitCost / (1 - targetMargin / 100) / 100) * 100 : 0;

  const dirty =
    yieldQty !== initial.yieldQty ||
    notes !== initial.notes ||
    JSON.stringify(lines.map((l) => [l.ingredient_id, l.qty])) !== JSON.stringify(initial.lines.map((l) => [l.ingredient_id, l.qty]));
  const usedIds = new Set(lines.map((l) => l.ingredient_id).filter(Boolean));

  const refresh = () => {
    qc.invalidateQueries({ queryKey: ["recipe", detail.id] });
    qc.invalidateQueries({ queryKey: ["recipes"] });
    qc.invalidateQueries({ queryKey: ["recipe-logs"] });
  };

  const save = useMutation({
    mutationFn: async () =>
      (
        await api.put(`/recipes/${detail.id}`, {
          yield_qty: yieldQty,
          notes: notes || null,
          log_note: logNote || null,
          items: valid.map((r) => ({ ingredient_id: r.line.ingredient_id, qty: r.line.qty })),
        })
      ).data,
    onSuccess: (res) => {
      toast.success(res.message);
      refresh();
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  const submit = () => {
    if (!valid.length) return toast.error("Tambahkan minimal satu bahan dengan jumlah lebih dari 0.");
    if (rows.some((r) => !r.ing || r.line.qty <= 0) && lines.length > valid.length) toast.info("Baris yang belum lengkap (bahan/jumlah kosong) tidak disimpan.");
    save.mutate();
  };

  const removeRecipe = async () => {
    if (!(await confirm({ title: "Hapus resep ini?", description: "Resep aktif dihapus, tetapi semua versinya tetap tersimpan di log dan bisa dipulihkan kapan saja.", confirmText: "Hapus" }))) return;
    try {
      const res = await api.delete(`/recipes/${detail.id}`);
      toast.success(res.data.message);
      refresh();
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };

  const applyPrice = async () => {
    const newMargin = suggested > 0 ? ((suggested - unitCost) / suggested) * 100 : 0;
    if (
      !(await confirm({
        title: "Terapkan sebagai harga jual?",
        description: (
          <span>
            Harga jual {detail.name}: <b>{formatRupiah(sell)}</b> → <b>{formatRupiah(suggested)}</b> (margin ±{newMargin.toFixed(1)}% dari HPP {formatRupiah(unitCost)}).
            {dirty && " HPP ini dari komposisi yang belum disimpan."} Perubahan tercatat di log aktivitas dan langsung berlaku di kasir.
          </span>
        ),
        variant: "default",
        confirmText: "Terapkan",
      }))
    )
      return;
    try {
      const res = await api.post(`/recipes/${detail.id}/apply-price`, { selling_price: suggested });
      toast.success(res.data.message);
      qc.invalidateQueries({ queryKey: ["recipe", detail.id] });
      qc.invalidateQueries({ queryKey: ["recipes"] });
      qc.invalidateQueries({ queryKey: ["products"] });
      qc.invalidateQueries({ queryKey: ["product", detail.id] });
      qc.invalidateQueries({ queryKey: ["pos-products"] });
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };

  const applyCost = async () => {
    if (!(await confirm({ title: "Terapkan HPP ke harga beli?", description: `Harga beli ${detail.name} akan diubah menjadi ${formatRupiah(detail.calculation?.unit_cost)} (HPP resep tersimpan). Perubahan tercatat di log aktivitas.`, variant: "default", confirmText: "Terapkan" })))
      return;
    try {
      const res = await api.post(`/recipes/${detail.id}/apply-cost`);
      toast.success(res.data.message);
      refresh();
      qc.invalidateQueries({ queryKey: ["products"] });
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };

  const update = (key: number, patch: Partial<Line>) => setLines((ls) => ls.map((l) => (l.key === key ? { ...l, ...patch } : l)));

  return (
    <PageContainer className="max-w-7xl">
      <PageHeader
        title={detail.name}
        description={
          <span className="flex flex-wrap items-center gap-2">
            <span className="font-mono">{detail.sku}</span>
            {recipe ? <Badge>Resep v{recipe.version}</Badge> : <Badge variant="muted">Belum ada resep</Badge>}
            {recipe?.updated_at && (
              <span className="text-xs">
                diubah {formatDateTime(recipe.updated_at)} {recipe.editor && `oleh ${recipe.editor.name}`}
              </span>
            )}
          </span>
        }
        breadcrumb="Kalkulator"
        actions={
          <>
            <Button asChild variant="outline">
              <Link href="/resep/">
                <ArrowLeft /> Kembali
              </Link>
            </Button>
            {recipe && canProduce && (
              <Button variant="soft" onClick={() => setProduceOpen(true)} disabled={dirty} title={dirty ? "Simpan perubahan resep terlebih dahulu" : undefined}>
                <Factory /> Catat Produksi
              </Button>
            )}
          </>
        }
      />

      <div className="grid gap-6 lg:grid-cols-[1fr_22rem]">
        <div className="min-w-0 space-y-6">
          <Card>
            <CardHeader
              title={<span className="flex items-center gap-2"><ChefHat className="size-4" /> Komposisi</span>}
              description="Pilih bahan dari Data Komposisi. Harga per gram & stok diambil otomatis."
              action={
                canIngredients && (
                  <Button asChild variant="ghost" size="sm">
                    <Link href="/komposisi/">
                      <FlaskConical /> Data Komposisi
                    </Link>
                  </Button>
                )
              }
            />
            {!options ? (
              <div className="space-y-2 p-4">
                <Skeleton className="h-10" />
                <Skeleton className="h-10" />
              </div>
            ) : options.length === 0 && !recipe ? (
              <EmptyState
                icon={FlaskConical}
                title="Data Komposisi masih kosong"
                description="Tambahkan bahan (mis. Cabai 1 kg Rp 26.000) terlebih dahulu."
                action={
                  canIngredients && (
                    <Button asChild>
                      <Link href="/komposisi/">Buka Data Komposisi</Link>
                    </Button>
                  )
                }
                className="py-10"
              />
            ) : (
              <div className="scrollbar-thin overflow-x-auto">
                <table className="w-full min-w-[44rem] text-sm">
                  <thead>
                    <tr className="border-b text-left text-xs uppercase text-muted-foreground">
                      <th className="w-8 px-4 py-3">#</th>
                      <th className="px-2 py-3">Bahan</th>
                      <th className="w-56 px-2 py-3">Jumlah</th>
                      <th className="px-2 py-3 text-right">Harga</th>
                      <th className="px-2 py-3 text-right">Biaya</th>
                      <th className="w-10" />
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map(({ line, ing, cost, enough }, idx) => (
                      <tr key={line.key} className="border-b align-top last:border-0">
                        <td className="px-4 py-3 text-muted-foreground tabular-nums">{idx + 1}</td>
                        <td className="px-2 py-2">
                          <Select
                            value={line.ingredient_id ?? ""}
                            disabled={!canManage}
                            onChange={(e) => update(line.key, { ingredient_id: e.target.value ? Number(e.target.value) : null, qty: line.qty })}
                            className="h-9"
                            aria-label={`Bahan baris ${idx + 1}`}
                          >
                            <option value="">— Pilih bahan —</option>
                            {[...ingredients.values()]
                              .filter((o) => o.id === line.ingredient_id || !usedIds.has(o.id))
                              .sort((a, b) => a.name.localeCompare(b.name))
                              .map((o) => (
                                <option key={o.id} value={o.id}>
                                  {o.name} · {formatUnitCost(o.cost_per_unit, o.base_unit)}
                                </option>
                              ))}
                          </Select>
                          {ing && (
                            <p className={cn("mt-1 text-xs", enough ? "text-muted-foreground" : "text-destructive")}>
                              Stok {formatQty(ing.stock, ing.base_unit, ing.display_units)}
                              {!enough && " · tidak cukup untuk 1 resep"}
                              {ing.deleted && " · bahan sudah dihapus"}
                            </p>
                          )}
                        </td>
                        <td className="px-2 py-2">
                          {ing ? (
                            <IngredientQtyInput key={`${line.key}-${ing.base_unit}`} size="sm" base={ing.base_unit} units={ing.display_units} value={line.qty} onChange={(v) => update(line.key, { qty: v })} aria-label={`jumlah ${ing.name}`} defaultUnit={ing.base_unit} />
                          ) : (
                            <span className="flex h-8 items-center text-xs text-muted-foreground">Pilih bahan dulu</span>
                          )}
                        </td>
                        <td className="px-2 py-3 text-right text-xs whitespace-nowrap text-muted-foreground tabular-nums">{ing ? formatUnitCost(ing.cost_per_unit, ing.base_unit) : "-"}</td>
                        <td className="px-2 py-3 text-right font-semibold whitespace-nowrap tabular-nums">{formatRupiah(cost)}</td>
                        <td className="py-2 pr-3">
                          {canManage && (
                            <Button variant="ghost" size="icon-sm" className="text-destructive" onClick={() => setLines((ls) => (ls.length > 1 ? ls.filter((x) => x.key !== line.key) : [newLine()]))} aria-label={`Hapus baris ${idx + 1}`}>
                              <Trash2 />
                            </Button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr className="bg-muted/50">
                      <td colSpan={4} className="px-4 py-3 text-right font-medium">
                        Total biaya 1 resep
                      </td>
                      <td className="px-2 py-3 text-right font-bold whitespace-nowrap tabular-nums">{formatRupiah(total)}</td>
                      <td />
                    </tr>
                  </tfoot>
                </table>
              </div>
            )}
            {canManage && options && (options.length > 0 || recipe) && (
              <CardBody className="border-t">
                <Button variant="outline" size="sm" onClick={() => setLines((ls) => [...ls, newLine()])} disabled={usedIds.size >= ingredients.size}>
                  <Plus /> Tambah Bahan
                </Button>
              </CardBody>
            )}
          </Card>

          <Card>
            <CardHeader title="Catatan Resep" description="Cara membuat, urutan bahan, tips, dsb. Ikut tersimpan di log setiap versi." />
            <CardBody>
              <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={4} disabled={!canManage} placeholder={"contoh:\n1. Goreng cabai hingga layu\n2. Haluskan bersama garam & penyedap"} aria-label="Catatan resep" />
            </CardBody>
          </Card>
        </div>

        <div className="space-y-6 lg:sticky lg:top-20 lg:self-start">
          <Card>
            <CardHeader title={<span className="flex items-center gap-2"><Calculator className="size-4" /> Kalkulator HPP</span>} />
            <CardBody className="space-y-4">
              <Field label={`Hasil 1 resep (${detail.unit ?? "unit"})`} htmlFor="yield" hint="Contoh: 1 resep menghasilkan 2 botol sambal.">
                <NumberStepper id="yield" min={1} value={yieldQty} onChange={setYieldQty} disabled={!canManage} aria-label="hasil per resep" />
              </Field>
              <dl className="space-y-2 text-sm">
                <div className="flex justify-between">
                  <dt className="text-muted-foreground">Biaya 1 resep</dt>
                  <dd className="tabular-nums">{formatRupiah(total)}</dd>
                </div>
                <div className="flex items-center justify-between rounded-lg bg-primary-soft px-3 py-2">
                  <dt className="font-medium">HPP per {detail.unit ?? "unit"}</dt>
                  <dd className="text-lg font-bold text-primary tabular-nums">{formatRupiah(unitCost)}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-muted-foreground">Harga jual</dt>
                  <dd className="tabular-nums">{formatRupiah(sell)}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-muted-foreground">Laba per {detail.unit ?? "unit"}</dt>
                  <dd className={cn("font-semibold tabular-nums", sell - unitCost < 0 && "text-destructive")}>{formatRupiah(sell - unitCost)}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-muted-foreground">Margin</dt>
                  <dd>
                    <MarginBadge margin={margin} />
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-muted-foreground">Bisa dibuat dari stok</dt>
                  <dd className={cn("font-semibold tabular-nums", valid.length > 0 && maxOutput === 0 && "text-destructive")}>
                    {formatNumber(maxOutput)} {detail.unit ?? "unit"}
                  </dd>
                </div>
                {canCost && detail.purchase_price !== null && (
                  <div className="flex justify-between border-t pt-2">
                    <dt className="text-muted-foreground">Harga beli di produk</dt>
                    <dd className="tabular-nums">{formatRupiah(detail.purchase_price)}</dd>
                  </div>
                )}
              </dl>
              <div className="rounded-lg border p-3">
                <p className="mb-2 flex items-center gap-2 text-sm font-medium">
                  <Tags className="size-4" /> Saran harga jual
                </p>
                <div className="flex items-center gap-2">
                  <NumberStepper min={0} max={95} step={5} value={targetMargin} onChange={setTargetMargin} size="sm" suffix="%" aria-label="target margin" className="w-32" />
                  <span className="text-sm text-muted-foreground">margin →</span>
                  <span className="ml-auto font-bold tabular-nums">{formatRupiah(suggested)}</span>
                </div>
                {canManage && (
                  <Button variant="soft" size="sm" className="mt-3 w-full" onClick={applyPrice} disabled={suggested <= 0 || suggested === sell}>
                    <Tags /> {suggested === sell ? "Sudah sama dengan harga jual" : "Terapkan sebagai harga jual"}
                  </Button>
                )}
                <p className="mt-2 text-xs text-muted-foreground">Harga jual tetap bisa diubah manual di Master Data → Produk.</p>
              </div>
              {canManage && (
                <div className="space-y-2">
                  {recipe && dirty && <Input value={logNote} onChange={(e) => setLogNote(e.target.value)} placeholder="Catatan perubahan (opsional)" aria-label="Catatan perubahan" />}
                  <Button className="w-full" onClick={submit} loading={save.isPending} disabled={!dirty && !!recipe}>
                    <Save /> {recipe ? (dirty ? `Simpan sebagai v${recipe.version + 1}` : "Tersimpan") : "Simpan Resep"}
                  </Button>
                  {recipe && canCost && (
                    <Button variant="outline" className="w-full" onClick={applyCost} disabled={dirty || detail.calculation?.unit_cost === detail.purchase_price}>
                      <Tags /> Terapkan HPP ke harga beli
                    </Button>
                  )}
                  {recipe && (
                    <Button variant="ghost" className="w-full text-destructive" onClick={removeRecipe}>
                      <Trash2 /> Hapus resep
                    </Button>
                  )}
                </div>
              )}
            </CardBody>
          </Card>
          <LogsPanel productId={detail.id} canManage={canManage} onRestored={refresh} />
        </div>
      </div>

      {recipe && produceOpen && <ProduceModal open={produceOpen} onOpenChange={setProduceOpen} detail={detail} ingredients={ingredients} />}
    </PageContainer>
  );
}

function Loading() {
  return (
    <PageContainer className="space-y-4">
      <Skeleton className="h-10 w-64" />
      <Skeleton className="h-96 w-full" />
    </PageContainer>
  );
}

function RecipeDetailLoader() {
  const id = useSearchParams().get("id");
  const { data, isLoading, isError } = useQuery({
    queryKey: ["recipe", Number(id)],
    queryFn: async () => (await api.get<{ data: RecipeDetail }>(`/recipes/${id}`)).data.data,
    enabled: !!id,
  });
  if (!id || isError) return <EmptyState title="Produk tidak ditemukan" description="Produk mungkin sudah dihapus." className="py-24" />;
  if (isLoading || !data) return <Loading />;
  return <RecipeEditor key={`${data.id}-${data.recipe?.version ?? 0}`} detail={data} />;
}

/** /resep/detail/?id=12 — query string agar kompatibel static export. */
export default function ResepDetailPage() {
  return (
    <Suspense fallback={<Loading />}>
      <RecipeDetailLoader />
    </Suspense>
  );
}
