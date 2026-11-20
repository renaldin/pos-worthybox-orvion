<?php

namespace App\Services;

use App\Enums\PaymentMethod;
use App\Enums\SaleStatus;
use App\Enums\StockMovementType;
use App\Exceptions\BusinessException;
use App\Models\HeldSale;
use App\Models\Sale;
use App\Models\User;
use App\Support\Money;
use Illuminate\Support\Facades\DB;

class CheckoutService
{
    public function __construct(
        private StockService $stock,
        private DocumentNumberService $numbers,
        private SettingService $settings,
    ) {}

    /**
     * Proses checkout. Semua total dihitung ulang di server — harga dari klien diabaikan.
     *
     * @param  array{items: array<int, array{product_id:int, qty:int, discount_type?:?string, discount_value?:int, note?:?string}>,
     *              customer_id?: ?int, discount_type?: ?string, discount_value?: int, note?: ?string,
     *              payments: array<int, array{method:string, amount:int, reference?:?string}>, held_sale_id?: ?int}  $data
     */
    public function checkout(User $user, array $data): Sale
    {
        $shift = $user->activeShift()->first();
        if (! $shift) {
            throw new BusinessException('Anda belum membuka shift. Silakan buka shift terlebih dahulu.', [], 409);
        }

        return DB::transaction(function () use ($user, $data, $shift) {
            $lines = array_values($data['items']);
            $products = $this->stock->lockProducts(array_column($lines, 'product_id'));

            // Validasi stok total per produk (jika produk sama muncul di beberapa baris)
            $needed = [];
            foreach ($lines as $line) {
                $needed[$line['product_id']] = ($needed[$line['product_id']] ?? 0) + (int) $line['qty'];
            }
            $errors = [];
            foreach ($needed as $productId => $qty) {
                $product = $products->get($productId);
                if (! $product || ! $product->is_active) {
                    $errors["items.$productId"] = ['Produk tidak ditemukan atau tidak aktif.'];

                    continue;
                }
                if ($product->stock < $qty) {
                    $errors["items.$productId"] = ["Stok {$product->display_name} tidak mencukupi (tersisa {$product->stock})."];
                }
            }
            if ($errors) {
                throw new BusinessException(reset($errors)[0], $errors);
            }

            // Hitung total
            $subtotal = 0;
            $itemDiscountTotal = 0;
            $costTotal = 0;
            $itemRows = [];
            foreach ($lines as $line) {
                $product = $products->get($line['product_id']);
                $qty = (int) $line['qty'];
                $gross = $product->selling_price * $qty;
                $disc = Money::discount($gross, $line['discount_type'] ?? null, (int) ($line['discount_value'] ?? 0));
                $lineTotal = $gross - $disc;

                $subtotal += $lineTotal;
                $itemDiscountTotal += $disc;
                $costTotal += $product->purchase_price * $qty;

                $itemRows[] = [
                    'product' => $product,
                    'attributes' => [
                        'product_id' => $product->id,
                        'product_name' => $product->display_name,
                        'sku' => $product->sku,
                        'qty' => $qty,
                        'unit_price' => $product->selling_price,
                        'cost_price' => $product->purchase_price,
                        'discount_type' => $disc > 0 ? $line['discount_type'] : null,
                        'discount_value' => $disc > 0 ? (int) $line['discount_value'] : 0,
                        'discount_amount' => $disc,
                        'subtotal' => $lineTotal,
                        'note' => $line['note'] ?? null,
                    ],
                ];
            }

            $discountAmount = Money::discount($subtotal, $data['discount_type'] ?? null, (int) ($data['discount_value'] ?? 0));
            $afterDiscount = $subtotal - $discountAmount;

            $taxEnabled = (bool) $this->settings->get('tax_enabled');
            $taxRate = $taxEnabled ? (float) $this->settings->get('tax_rate') : 0.0;
            $taxInclusive = (bool) $this->settings->get('tax_inclusive');
            $tax = 0;
            $grandTotal = $afterDiscount;
            if ($taxRate > 0) {
                if ($taxInclusive) {
                    $tax = $afterDiscount - (int) round($afterDiscount / (1 + $taxRate / 100));
                } else {
                    $tax = (int) round($afterDiscount * $taxRate / 100);
                    $grandTotal = $afterDiscount + $tax;
                }
            }

            // Validasi pembayaran
            $payments = collect($data['payments'])->filter(fn ($p) => (int) $p['amount'] > 0)->values();
            $paid = (int) $payments->sum('amount');
            $nonCash = (int) $payments->where('method', '!=', PaymentMethod::Cash->value)->sum('amount');

            if ($paid < $grandTotal) {
                throw new BusinessException('Jumlah pembayaran kurang dari total belanja ('.Money::format($grandTotal).').', [
                    'payments' => ['Pembayaran kurang '.Money::format($grandTotal - $paid).'.'],
                ]);
            }
            if ($nonCash > $grandTotal) {
                throw new BusinessException('Pembayaran non-tunai tidak boleh melebihi total belanja.', [
                    'payments' => ['Kembalian hanya dapat diberikan untuk pembayaran tunai.'],
                ]);
            }

            $prefix = $this->settings->get('invoice_prefix') ?: 'INV';
            $sale = Sale::create([
                'invoice_number' => $this->numbers->next($prefix),
                'user_id' => $user->id,
                'shift_id' => $shift->id,
                'customer_id' => $data['customer_id'] ?? null,
                'subtotal' => $subtotal,
                'item_discount_total' => $itemDiscountTotal,
                'discount_type' => $discountAmount > 0 ? $data['discount_type'] : null,
                'discount_value' => $discountAmount > 0 ? (int) $data['discount_value'] : 0,
                'discount_amount' => $discountAmount,
                'tax_rate' => $taxRate,
                'tax_inclusive' => $taxInclusive,
                'tax_amount' => $tax,
                'grand_total' => $grandTotal,
                'cost_total' => $costTotal,
                'paid_amount' => $paid,
                'change_amount' => $paid - $grandTotal,
                'status' => SaleStatus::Completed,
                'note' => $data['note'] ?? null,
                'sold_at' => now(),
            ]);

            foreach ($itemRows as $row) {
                $sale->items()->create($row['attributes']);
                $this->stock->move($row['product'], -$row['attributes']['qty'], StockMovementType::Sale, $sale, $sale->invoice_number);
            }
            foreach ($payments as $p) {
                $sale->payments()->create([
                    'method' => $p['method'],
                    'amount' => (int) $p['amount'],
                    'reference' => $p['reference'] ?? null,
                ]);
            }

            if (! empty($data['held_sale_id'])) {
                HeldSale::where('id', $data['held_sale_id'])->where('user_id', $user->id)->delete();
            }

            return $sale->load(['items', 'payments', 'customer', 'user']);
        });
    }
}
