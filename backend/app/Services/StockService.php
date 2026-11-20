<?php

namespace App\Services;

use App\Enums\StockMovementType;
use App\Exceptions\BusinessException;
use App\Models\Product;
use App\Models\StockMovement;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Database\Eloquent\Model;

class StockService
{
    /**
     * Kunci baris produk (FOR UPDATE) berurutan berdasarkan id untuk menghindari deadlock.
     *
     * @return Collection<int, Product>
     */
    public function lockProducts(array $ids): Collection
    {
        $ids = array_values(array_unique(array_map('intval', $ids)));
        sort($ids);

        return Product::whereIn('id', $ids)->orderBy('id')->lockForUpdate()->get()->keyBy('id');
    }

    /**
     * Catat pergerakan stok. $qty bertanda: positif = masuk, negatif = keluar.
     * Produk harus sudah dikunci oleh pemanggil (lockProducts) di dalam transaksi.
     */
    public function move(Product $product, int $qty, StockMovementType $type, ?Model $reference = null, ?string $note = null, bool $allowNegative = false): StockMovement
    {
        $before = (int) $product->stock;
        $after = $before + $qty;

        if ($after < 0 && ! $allowNegative) {
            throw new BusinessException("Stok {$product->display_name} tidak mencukupi (tersisa {$before}).", [
                'stock' => ["Stok {$product->display_name} tidak mencukupi."],
            ]);
        }

        $product->stock = $after;
        $product->save();

        return StockMovement::create([
            'product_id' => $product->id,
            'type' => $type,
            'qty' => $qty,
            'stock_before' => $before,
            'stock_after' => $after,
            'reference_type' => $reference?->getMorphClass(),
            'reference_id' => $reference?->getKey(),
            'user_id' => auth()->id(),
            'note' => $note,
        ]);
    }
}
