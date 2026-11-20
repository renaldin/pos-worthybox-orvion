<?php

namespace App\Services;

use App\Enums\StockMovementType;
use App\Exceptions\BusinessException;
use App\Models\Purchase;
use App\Models\StockAdjustment;
use App\Models\User;
use App\Support\Money;
use Illuminate\Support\Facades\DB;

/**
 * Stok masuk (pembelian), penyesuaian stok, dan stock opname.
 */
class InventoryService
{
    public function __construct(private StockService $stock, private DocumentNumberService $numbers) {}

    /**
     * @param  array{supplier_id?:?int, purchase_date:string, supplier_invoice?:?string, discount?:int, note?:?string,
     *               update_price?:bool, items: array<int, array{product_id:int, qty:int, unit_cost:int}>}  $data
     */
    public function purchase(User $user, array $data): Purchase
    {
        return DB::transaction(function () use ($user, $data) {
            $products = $this->stock->lockProducts(array_column($data['items'], 'product_id'));
            $subtotal = 0;
            foreach ($data['items'] as $item) {
                $subtotal += (int) $item['qty'] * (int) $item['unit_cost'];
            }
            $discount = min((int) ($data['discount'] ?? 0), $subtotal);

            $purchase = Purchase::create([
                'purchase_number' => $this->numbers->next('PB'),
                'supplier_id' => $data['supplier_id'] ?? null,
                'user_id' => $user->id,
                'purchase_date' => $data['purchase_date'],
                'supplier_invoice' => $data['supplier_invoice'] ?? null,
                'subtotal' => $subtotal,
                'discount' => $discount,
                'total' => $subtotal - $discount,
                'note' => $data['note'] ?? null,
            ]);

            $priceChanges = [];
            foreach ($data['items'] as $item) {
                $product = $products[$item['product_id']];
                $qty = (int) $item['qty'];
                $cost = (int) $item['unit_cost'];
                $purchase->items()->create([
                    'product_id' => $product->id,
                    'qty' => $qty,
                    'unit_cost' => $cost,
                    'subtotal' => $qty * $cost,
                ]);
                if (($data['update_price'] ?? true) && $product->purchase_price !== $cost) {
                    $priceChanges[] = ['product' => $product->display_name, 'from' => $product->purchase_price, 'to' => $cost];
                    $product->purchase_price = $cost;
                }
                $this->stock->move($product, $qty, StockMovementType::Purchase, $purchase, $purchase->purchase_number);
            }

            ActivityLogger::log('purchase', "Pembelian {$purchase->purchase_number} senilai ".Money::format($purchase->total), $purchase);
            if ($priceChanges) {
                ActivityLogger::log('price_change', 'Harga beli diperbarui dari pembelian '.$purchase->purchase_number, $purchase, ['changes' => $priceChanges]);
            }

            return $purchase->load(['items.product', 'supplier', 'user']);
        });
    }

    /**
     * Penyesuaian manual: item berisi qty bertanda (+ tambah, - kurangi).
     * Stock opname: item berisi actual_qty (hasil hitung fisik).
     *
     * @param  array<int, array{product_id:int, qty?:int, actual_qty?:int}>  $items
     */
    public function adjust(User $user, string $type, string $reason, array $items, ?string $note = null): StockAdjustment
    {
        return DB::transaction(function () use ($user, $type, $reason, $items, $note) {
            $products = $this->stock->lockProducts(array_column($items, 'product_id'));
            $adjustment = StockAdjustment::create([
                'number' => $this->numbers->next($type === 'opname' ? 'SO' : 'ADJ'),
                'user_id' => $user->id,
                'type' => $type,
                'reason' => $reason,
                'note' => $note,
                'adjusted_at' => now(),
            ]);

            $movementType = $type === 'opname' ? StockMovementType::Opname : StockMovementType::Adjustment;
            $changes = 0;
            foreach ($items as $item) {
                $product = $products[$item['product_id']] ?? null;
                if (! $product) {
                    throw new BusinessException('Produk tidak ditemukan.');
                }
                $system = (int) $product->stock;
                $actual = $type === 'opname' ? (int) $item['actual_qty'] : $system + (int) $item['qty'];
                if ($actual < 0) {
                    throw new BusinessException("Stok {$product->display_name} tidak boleh menjadi minus.");
                }
                $diff = $actual - $system;
                $adjustment->items()->create([
                    'product_id' => $product->id,
                    'system_qty' => $system,
                    'actual_qty' => $actual,
                    'difference' => $diff,
                ]);
                if ($diff !== 0) {
                    $changes++;
                    $this->stock->move($product, $diff, $movementType, $adjustment, $reason);
                }
            }

            ActivityLogger::log(
                $type === 'opname' ? 'stock_opname' : 'stock_adjustment',
                ($type === 'opname' ? 'Stock opname ' : 'Penyesuaian stok ')."{$adjustment->number}: {$changes} produk berubah. Alasan: {$reason}",
                $adjustment
            );

            return $adjustment->load(['items.product', 'user']);
        });
    }
}
