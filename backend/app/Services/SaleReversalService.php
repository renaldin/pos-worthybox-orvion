<?php

namespace App\Services;

use App\Enums\SaleStatus;
use App\Enums\StockMovementType;
use App\Exceptions\BusinessException;
use App\Models\Sale;
use App\Models\SaleReturn;
use App\Models\User;
use App\Support\Money;
use Illuminate\Support\Facades\DB;

/**
 * Void dan retur penjualan. Keduanya mengembalikan stok, mencatat kartu stok, dan log aktivitas.
 */
class SaleReversalService
{
    public function __construct(private StockService $stock, private DocumentNumberService $numbers) {}

    public function void(Sale $sale, User $user, string $reason): Sale
    {
        return DB::transaction(function () use ($sale, $user, $reason) {
            /** @var Sale $locked */
            $locked = Sale::whereKey($sale->id)->lockForUpdate()->firstOrFail();

            if ($locked->status === SaleStatus::Void) {
                throw new BusinessException('Transaksi ini sudah dibatalkan sebelumnya.', [], 409);
            }
            if ($locked->status !== SaleStatus::Completed) {
                throw new BusinessException('Transaksi yang sudah memiliki retur tidak dapat di-void.', [], 409);
            }

            $locked->load('items');
            $products = $this->stock->lockProducts($locked->items->pluck('product_id')->all());
            foreach ($locked->items as $item) {
                $qty = $item->qty - $item->returned_qty;
                if ($qty > 0) {
                    $this->stock->move($products[$item->product_id], $qty, StockMovementType::Void, $locked, "Void {$locked->invoice_number}");
                }
            }

            $locked->update([
                'status' => SaleStatus::Void,
                'voided_by' => $user->id,
                'voided_at' => now(),
                'void_reason' => $reason,
            ]);

            ActivityLogger::log('sale_void', "Void transaksi {$locked->invoice_number} (".Money::format($locked->grand_total).')', $locked, ['reason' => $reason]);

            return $locked->fresh(['items', 'payments', 'customer', 'user', 'voider', 'returns.items']);
        });
    }

    /**
     * @param  array<int, array{sale_item_id:int, qty:int}>  $items
     */
    public function return(Sale $sale, User $user, array $items, string $reason, string $refundMethod = 'cash'): SaleReturn
    {
        return DB::transaction(function () use ($sale, $user, $items, $reason, $refundMethod) {
            /** @var Sale $locked */
            $locked = Sale::whereKey($sale->id)->lockForUpdate()->firstOrFail();
            if (! in_array($locked->status, [SaleStatus::Completed, SaleStatus::PartiallyReturned], true)) {
                throw new BusinessException('Transaksi ini tidak dapat diretur.', [], 409);
            }
            $locked->load('items');

            // Rasio untuk membagi diskon total & pajak secara proporsional ke tiap item
            $ratio = $locked->subtotal > 0 ? $locked->grand_total / $locked->subtotal : 0;
            $remainingRefundable = $locked->grand_total - $locked->refunded_amount;

            $rows = [];
            $total = 0;
            foreach ($items as $input) {
                $qty = (int) $input['qty'];
                if ($qty <= 0) {
                    continue;
                }
                $item = $locked->items->firstWhere('id', (int) $input['sale_item_id']);
                if (! $item) {
                    throw new BusinessException('Item retur tidak ditemukan pada transaksi ini.');
                }
                $available = $item->qty - $item->returned_qty;
                if ($qty > $available) {
                    throw new BusinessException("Qty retur {$item->product_name} melebihi sisa yang dapat diretur ({$available}).", [
                        'items' => ["Maksimal retur {$item->product_name} adalah {$available}."],
                    ]);
                }
                $unit = (int) round(($item->subtotal / $item->qty) * $ratio);
                $subtotal = $unit * $qty;
                $rows[] = compact('item', 'qty', 'unit', 'subtotal');
                $total += $subtotal;
            }
            if (! $rows) {
                throw new BusinessException('Pilih minimal satu item dengan qty retur lebih dari 0.');
            }
            $total = min($total, $remainingRefundable);

            $return = SaleReturn::create([
                'return_number' => $this->numbers->next('RTN'),
                'sale_id' => $locked->id,
                'user_id' => $user->id,
                'reason' => $reason,
                'total_refund' => $total,
                'refund_method' => $refundMethod,
                'returned_at' => now(),
            ]);

            $products = $this->stock->lockProducts(array_map(fn ($r) => $r['item']->product_id, $rows));
            foreach ($rows as $r) {
                $return->items()->create([
                    'sale_item_id' => $r['item']->id,
                    'product_id' => $r['item']->product_id,
                    'qty' => $r['qty'],
                    'unit_price' => $r['unit'],
                    'subtotal' => $r['subtotal'],
                ]);
                $r['item']->increment('returned_qty', $r['qty']);
                $this->stock->move($products[$r['item']->product_id], $r['qty'], StockMovementType::Return, $return, "Retur {$locked->invoice_number}");
            }

            $locked->refresh()->load('items');
            $fullyReturned = $locked->items->every(fn ($i) => $i->returned_qty >= $i->qty);
            $locked->update([
                'refunded_amount' => $locked->refunded_amount + $total,
                'status' => $fullyReturned ? SaleStatus::Returned : SaleStatus::PartiallyReturned,
            ]);

            ActivityLogger::log('sale_return', "Retur {$return->return_number} untuk {$locked->invoice_number} (".Money::format($total).')', $return, [
                'reason' => $reason,
                'items' => array_map(fn ($r) => ['product' => $r['item']->product_name, 'qty' => $r['qty']], $rows),
            ]);

            return $return->load(['items.saleItem', 'user', 'sale']);
        });
    }
}
