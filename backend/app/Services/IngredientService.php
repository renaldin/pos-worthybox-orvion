<?php

namespace App\Services;

use App\Exceptions\BusinessException;
use App\Models\Ingredient;
use App\Models\IngredientMovement;
use App\Support\Money;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Facades\DB;

/** Data Komposisi: stok & harga bahan, semua perubahan tercatat di ingredient_movements. */
class IngredientService
{
    public function create(array $data, float $initialStock = 0): Ingredient
    {
        return DB::transaction(function () use ($data, $initialStock) {
            $ingredient = Ingredient::create($data + ['stock' => 0]);
            if ($initialStock > 0) {
                $this->move($ingredient, $initialStock, 'initial', null, 'Stok awal');
            }

            return $ingredient;
        });
    }

    public function update(Ingredient $ingredient, array $data): Ingredient
    {
        return DB::transaction(function () use ($ingredient, $data) {
            $oldPrice = $this->priceText($ingredient);
            $ingredient->fill($data);
            $priceChanged = $ingredient->isDirty(['package_price', 'package_qty', 'base_unit']);
            $ingredient->save();

            if ($priceChanged) {
                $this->log($ingredient, 'price', 0, null, "Harga {$oldPrice} → {$this->priceText($ingredient)}");
            }

            return $ingredient;
        });
    }

    /**
     * Ubah stok bahan. mode: in (tambah), out (kurangi), set (atur jadi nilai tertentu).
     * Untuk mode "in" boleh sekaligus memperbarui harga kemasan (harga beli terbaru).
     */
    public function adjust(Ingredient $ingredient, string $mode, float $qty, ?string $note = null, ?int $packagePrice = null, ?float $packageQty = null): Ingredient
    {
        return DB::transaction(function () use ($ingredient, $mode, $qty, $note, $packagePrice, $packageQty) {
            $ingredient = Ingredient::whereKey($ingredient->id)->lockForUpdate()->firstOrFail();

            if ($mode === 'in' && ($packagePrice !== null || $packageQty !== null)) {
                $this->update($ingredient, array_filter(['package_price' => $packagePrice, 'package_qty' => $packageQty], fn ($v) => $v !== null));
            }

            $delta = match ($mode) {
                'in' => $qty,
                'out' => -$qty,
                'set' => $qty - $ingredient->stock,
            };
            $type = match ($mode) {
                'in' => 'in',
                'out' => 'out',
                'set' => 'adjustment',
            };
            if (abs($delta) < 0.0005) {
                throw new BusinessException('Tidak ada perubahan stok.', ['qty' => ['Tidak ada perubahan stok.']]);
            }
            $this->move($ingredient, $delta, $type, null, $note);

            return $ingredient->refresh();
        });
    }

    /** Kunci baris bahan berurutan id (hindari deadlock). */
    public function lock(array $ids): Collection
    {
        $ids = array_values(array_unique(array_map('intval', $ids)));
        sort($ids);

        return Ingredient::whereIn('id', $ids)->orderBy('id')->lockForUpdate()->get()->keyBy('id');
    }

    /** Catat pergerakan stok bahan. $qty bertanda. Bahan harus sudah dikunci di dalam transaksi. */
    public function move(Ingredient $ingredient, float $qty, string $type, ?Model $reference = null, ?string $note = null): IngredientMovement
    {
        $before = round((float) $ingredient->stock, 3);
        $after = round($before + $qty, 3);
        if ($after < 0) {
            $unit = $ingredient->base_unit;
            throw new BusinessException("Stok {$ingredient->name} tidak mencukupi (tersisa ".$this->num($before)." {$unit}).", [
                'stock' => ["Stok {$ingredient->name} tidak mencukupi."],
            ]);
        }
        $ingredient->stock = $after;
        $ingredient->save();

        return $this->log($ingredient, $type, round($qty, 3), $reference, $note, $before, $after);
    }

    private function log(Ingredient $ingredient, string $type, float $qty, ?Model $reference, ?string $note, ?float $before = null, ?float $after = null): IngredientMovement
    {
        return IngredientMovement::create([
            'ingredient_id' => $ingredient->id,
            'type' => $type,
            'qty' => $qty,
            'stock_before' => $before ?? $ingredient->stock,
            'stock_after' => $after ?? $ingredient->stock,
            'cost_per_unit' => $ingredient->cost_per_unit,
            'reference_type' => $reference?->getMorphClass(),
            'reference_id' => $reference?->getKey(),
            'user_id' => auth()->id(),
            'note' => $note !== null ? mb_substr($note, 0, 255) : null,
        ]);
    }

    private function priceText(Ingredient $i): string
    {
        return Money::format($i->package_price).'/'.$this->num($i->package_qty).' '.$i->base_unit;
    }

    private function num(float $v): string
    {
        return rtrim(rtrim(number_format($v, 3, ',', '.'), '0'), ',');
    }
}
