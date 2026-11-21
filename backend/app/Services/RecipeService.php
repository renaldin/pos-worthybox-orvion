<?php

namespace App\Services;

use App\Enums\StockMovementType;
use App\Exceptions\BusinessException;
use App\Models\Ingredient;
use App\Models\Product;
use App\Models\Production;
use App\Models\Recipe;
use App\Models\RecipeLog;
use App\Support\Money;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;

/**
 * Resep produk (komposisi bahan) + kalkulator HPP.
 * Setiap simpan/pulihkan/hapus resep membuat RecipeLog berisi snapshot lengkap,
 * sehingga resep lama selalu bisa dilihat dan dipulihkan.
 */
class RecipeService
{
    public function __construct(
        private IngredientService $ingredients,
        private StockService $stock,
        private DocumentNumberService $numbers,
    ) {}

    /**
     * Hitung HPP dari daftar bahan.
     *
     * @param  iterable<array{ingredient_id:int, qty:float}>  $items
     */
    public function calculate(iterable $items, int $yield, ?Collection $ingredients = null): array
    {
        $items = collect($items)->values();
        $ingredients ??= Ingredient::withTrashed()->whereIn('id', $items->pluck('ingredient_id'))->get()->keyBy('id');
        $yield = max(1, $yield);

        $lines = [];
        $total = 0.0;
        $maxBatches = null;
        foreach ($items as $item) {
            $ing = $ingredients[$item['ingredient_id']] ?? null;
            if (! $ing) {
                continue;
            }
            $qty = round((float) $item['qty'], 3);
            $cost = $qty * $ing->cost_per_unit;
            $total += $cost;
            $batches = $qty > 0 ? (int) floor(($ing->stock + 0.0005) / $qty) : null;
            if ($batches !== null) {
                $maxBatches = $maxBatches === null ? $batches : min($maxBatches, $batches);
            }
            $lines[] = [
                'ingredient_id' => $ing->id,
                'name' => $ing->name,
                'base_unit' => $ing->base_unit,
                'qty' => $qty,
                'cost_per_unit' => $ing->cost_per_unit,
                'package_qty' => $ing->package_qty,
                'package_price' => $ing->package_price,
                'cost' => round($cost, 2),
                'stock' => $ing->stock,
                'enough_for_one' => $ing->stock + 0.0005 >= $qty,
                'deleted' => $ing->trashed(),
            ];
        }
        $totalCost = (int) round($total);

        return [
            'yield_qty' => $yield,
            'items' => $lines,
            'total_cost' => $totalCost,
            'unit_cost' => (int) round($total / $yield),
            'max_batches' => $maxBatches ?? 0,
            'max_output' => ($maxBatches ?? 0) * $yield,
        ];
    }

    public function calculateFor(Recipe $recipe): array
    {
        $recipe->loadMissing('items.ingredient');

        return $this->calculate(
            $recipe->items->map(fn ($i) => ['ingredient_id' => $i->ingredient_id, 'qty' => $i->qty]),
            $recipe->yield_qty,
            $recipe->items->pluck('ingredient')->filter()->keyBy('id'),
        );
    }

    /** Simpan resep (buat baru / versi baru) + log snapshot. */
    public function save(Product $product, array $data, string $action = 'auto'): Recipe
    {
        return DB::transaction(function () use ($product, $data, $action) {
            $recipe = Recipe::where('product_id', $product->id)->lockForUpdate()->first();
            $isNew = ! $recipe;
            $recipe ??= new Recipe(['product_id' => $product->id, 'version' => 0]);

            $recipe->fill([
                'yield_qty' => max(1, (int) $data['yield_qty']),
                'notes' => $data['notes'] ?? null,
                'updated_by' => auth()->id(),
            ]);
            $recipe->version = $recipe->version + 1;
            $recipe->save();

            $recipe->items()->delete();
            foreach (array_values($data['items']) as $i => $item) {
                $recipe->items()->create(['ingredient_id' => $item['ingredient_id'], 'qty' => round((float) $item['qty'], 3), 'sort' => $i]);
            }
            $recipe->unsetRelation('items');

            $action = $action === 'auto' ? ($isNew ? 'created' : 'updated') : $action;
            $calc = $this->calculateFor($recipe);
            $this->writeLog($product, $recipe, $calc, $action, $data['log_note'] ?? null);
            ActivityLogger::log('recipe_update', "Resep {$product->display_name} v{$recipe->version} ".RecipeLog::ACTIONS[$action].'. HPP/unit '.Money::format($calc['unit_cost']), $product);

            return $recipe->load('items.ingredient');
        });
    }

    /** Pulihkan resep dari log versi lama (menjadi versi terbaru). */
    public function restore(Product $product, RecipeLog $log): array
    {
        abort_unless($log->product_id === $product->id, 404);
        $snapshot = $log->snapshot;
        $existing = Ingredient::whereIn('id', collect($snapshot['items'] ?? [])->pluck('ingredient_id'))->pluck('id')->all();
        $items = [];
        $skipped = [];
        foreach ($snapshot['items'] ?? [] as $item) {
            if (in_array($item['ingredient_id'], $existing, true)) {
                $items[] = ['ingredient_id' => $item['ingredient_id'], 'qty' => $item['qty']];
            } else {
                $skipped[] = $item['name'];
            }
        }
        if (! $items) {
            throw new BusinessException('Semua bahan pada versi ini sudah dihapus dari Data Komposisi, resep tidak dapat dipulihkan.');
        }

        $recipe = $this->save($product, [
            'yield_qty' => $snapshot['yield_qty'] ?? 1,
            'notes' => $snapshot['notes'] ?? null,
            'items' => $items,
            'log_note' => "Dipulihkan dari versi {$log->version}".($skipped ? '. Bahan dilewati (sudah dihapus): '.implode(', ', $skipped) : ''),
        ], 'restored');

        return ['recipe' => $recipe, 'skipped' => $skipped];
    }

    /** Hapus resep. Log tetap disimpan (snapshot terakhir dengan aksi "deleted"). */
    public function delete(Product $product): void
    {
        DB::transaction(function () use ($product) {
            $recipe = Recipe::where('product_id', $product->id)->lockForUpdate()->firstOrFail();
            $calc = $this->calculateFor($recipe);
            $this->writeLog($product, $recipe, $calc, 'deleted', null);
            $recipe->delete();
            ActivityLogger::log('recipe_delete', "Menghapus resep {$product->display_name} (v{$recipe->version}). Riwayat resep tetap tersimpan.", $product);
        });
    }

    /** Terapkan HPP resep ke harga beli produk. */
    public function applyCost(Product $product): int
    {
        $recipe = Recipe::where('product_id', $product->id)->firstOrFail();
        $unitCost = $this->calculateFor($recipe)['unit_cost'];
        if ($unitCost !== $product->purchase_price) {
            ActivityLogger::log('price_change', "Ubah harga {$product->display_name} ({$product->sku}). Harga beli: ".Money::format($product->purchase_price).' → '.Money::format($unitCost).' (HPP resep v'.$recipe->version.')', $product);
            $product->update(['purchase_price' => $unitCost]);
        }

        return $unitCost;
    }

    /**
     * Catat produksi: stok bahan berkurang sesuai resep, stok produk bertambah.
     * $qty = jumlah unit produk yang dihasilkan.
     */
    public function produce(Product $product, int $qty, ?string $note = null, bool $updateCost = false): Production
    {
        return DB::transaction(function () use ($product, $qty, $note, $updateCost) {
            $recipe = Recipe::with('items')->where('product_id', $product->id)->first();
            if (! $recipe || $recipe->items->isEmpty()) {
                throw new BusinessException('Produk ini belum memiliki resep.');
            }
            $locked = $this->ingredients->lock($recipe->items->pluck('ingredient_id')->all());

            $usage = [];
            $shortages = [];
            $total = 0.0;
            foreach ($recipe->items as $item) {
                $ing = $locked[$item->ingredient_id] ?? null;
                if (! $ing) {
                    throw new BusinessException('Ada bahan pada resep yang sudah dihapus. Perbarui resep terlebih dahulu.');
                }
                $use = round($item->qty * $qty / $recipe->yield_qty, 3);
                if ($ing->stock + 0.0005 < $use) {
                    $shortages[] = "{$ing->name} (butuh {$this->num($use)} {$ing->base_unit}, tersedia {$this->num($ing->stock)})";
                }
                $cost = $use * $ing->cost_per_unit;
                $total += $cost;
                $usage[] = ['ingredient_id' => $ing->id, 'name' => $ing->name, 'base_unit' => $ing->base_unit, 'qty' => $use, 'cost_per_unit' => $ing->cost_per_unit, 'cost' => round($cost, 2)];
            }
            if ($shortages) {
                throw new BusinessException('Stok bahan tidak mencukupi: '.implode('; ', $shortages).'.', ['stock' => $shortages]);
            }

            $production = Production::create([
                'number' => $this->numbers->next('PRD'),
                'product_id' => $product->id,
                'recipe_version' => $recipe->version,
                'qty' => $qty,
                'total_cost' => (int) round($total),
                'unit_cost' => (int) round($total / $qty),
                'snapshot' => ['yield_qty' => $recipe->yield_qty, 'items' => $usage],
                'note' => $note,
                'user_id' => auth()->id(),
                'produced_at' => now(),
            ]);

            foreach ($usage as $u) {
                $this->ingredients->move($locked[$u['ingredient_id']], -$u['qty'], 'production', $production, "Produksi {$production->number}: {$qty} {$product->display_name}");
            }
            $lockedProduct = $this->stock->lockProducts([$product->id])[$product->id];
            $this->stock->move($lockedProduct, $qty, StockMovementType::Production, $production, "Produksi {$production->number}");

            if ($updateCost && $production->unit_cost !== $lockedProduct->purchase_price) {
                ActivityLogger::log('price_change', "Ubah harga {$product->display_name} ({$product->sku}). Harga beli: ".Money::format($lockedProduct->purchase_price).' → '.Money::format($production->unit_cost)." (produksi {$production->number})", $product);
                $lockedProduct->update(['purchase_price' => $production->unit_cost]);
            }
            ActivityLogger::log('production', "Produksi {$production->number}: {$qty} {$product->display_name}, biaya bahan ".Money::format($production->total_cost), $production);

            return $production;
        });
    }

    private function writeLog(Product $product, Recipe $recipe, array $calc, string $action, ?string $note): RecipeLog
    {
        return RecipeLog::create([
            'product_id' => $product->id,
            'version' => $recipe->version,
            'action' => $action,
            'snapshot' => [
                'product_name' => $product->display_name,
                'yield_qty' => $recipe->yield_qty,
                'notes' => $recipe->notes,
                'items' => array_map(fn ($l) => collect($l)->only(['ingredient_id', 'name', 'base_unit', 'qty', 'cost_per_unit', 'package_qty', 'package_price', 'cost'])->all(), $calc['items']),
            ],
            'total_cost' => $calc['total_cost'],
            'unit_cost' => $calc['unit_cost'],
            'note' => $note !== null ? mb_substr($note, 0, 255) : null,
            'user_id' => auth()->id(),
        ]);
    }

    private function num(float $v): string
    {
        return rtrim(rtrim(number_format($v, 3, ',', '.'), '0'), ',');
    }
}
