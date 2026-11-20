<?php

namespace App\Services;

use App\Enums\PaymentMethod;
use App\Enums\SaleStatus;
use App\Exceptions\BusinessException;
use App\Models\SalePayment;
use App\Models\SaleReturn;
use App\Models\Shift;
use App\Models\User;
use Illuminate\Support\Facades\DB;

class ShiftService
{
    public function open(User $user, int $openingCash, ?string $notes = null): Shift
    {
        return DB::transaction(function () use ($user, $openingCash, $notes) {
            // Kunci user untuk mencegah dua shift terbuka bersamaan
            User::whereKey($user->id)->lockForUpdate()->first();
            if (Shift::where('user_id', $user->id)->where('status', 'open')->exists()) {
                throw new BusinessException('Anda masih memiliki shift yang aktif.', [], 409);
            }
            $shift = Shift::create([
                'user_id' => $user->id,
                'opened_at' => now(),
                'opening_cash' => $openingCash,
                'notes' => $notes,
                'status' => 'open',
            ]);
            ActivityLogger::log('shift_open', "Membuka shift dengan modal awal Rp ".number_format($openingCash, 0, ',', '.'), $shift);

            return $shift;
        });
    }

    public function close(Shift $shift, int $actualCash, ?string $notes = null): Shift
    {
        if ($shift->status !== 'open') {
            throw new BusinessException('Shift ini sudah ditutup.', [], 409);
        }

        return DB::transaction(function () use ($shift, $actualCash, $notes) {
            $summary = $this->summary($shift);
            $shift->update([
                'closed_at' => now(),
                'expected_cash' => $summary['expected_cash'],
                'actual_cash' => $actualCash,
                'difference' => $actualCash - $summary['expected_cash'],
                'notes' => trim(($shift->notes ? $shift->notes."\n" : '').($notes ?? '')) ?: null,
                'status' => 'closed',
            ]);
            ActivityLogger::log('shift_close', 'Menutup shift, selisih kas Rp '.number_format($shift->difference, 0, ',', '.'), $shift);

            return $shift->fresh('user');
        });
    }

    /**
     * Ringkasan shift: jumlah transaksi, omzet, per metode bayar, kas yang seharusnya ada.
     */
    public function summary(Shift $shift): array
    {
        $validSales = $shift->sales()->where('status', '!=', SaleStatus::Void->value);

        $totals = (clone $validSales)->selectRaw('COUNT(*) as cnt, COALESCE(SUM(grand_total),0) as total, COALESCE(SUM(change_amount),0) as change_total, COALESCE(SUM(discount_amount + item_discount_total),0) as discount_total, COALESCE(SUM(tax_amount),0) as tax_total')->first();

        $byMethod = SalePayment::query()
            ->join('sales', 'sales.id', '=', 'sale_payments.sale_id')
            ->where('sales.shift_id', $shift->id)
            ->where('sales.status', '!=', SaleStatus::Void->value)
            ->groupBy('sale_payments.method')
            ->selectRaw('sale_payments.method as method, SUM(sale_payments.amount) as amount, COUNT(*) as cnt')
            ->get();

        $methods = [];
        foreach (PaymentMethod::cases() as $m) {
            $row = $byMethod->first(fn ($r) => ($r->method instanceof PaymentMethod ? $r->method->value : $r->method) === $m->value);
            $methods[] = ['method' => $m->value, 'label' => $m->label(), 'amount' => (int) ($row->amount ?? 0), 'count' => (int) ($row->cnt ?? 0)];
        }
        $cashReceived = collect($methods)->firstWhere('method', 'cash')['amount'];

        $refundCash = (int) SaleReturn::query()
            ->where('user_id', $shift->user_id)
            ->where('refund_method', 'cash')
            ->where('returned_at', '>=', $shift->opened_at)
            ->when($shift->closed_at, fn ($q) => $q->where('returned_at', '<=', $shift->closed_at))
            ->sum('total_refund');

        $voidCount = $shift->sales()->where('status', SaleStatus::Void->value)->count();
        $cashSalesNet = $cashReceived - (int) $totals->change_total;
        $expected = $shift->opening_cash + $cashSalesNet - $refundCash;

        return [
            'transaction_count' => (int) $totals->cnt,
            'void_count' => $voidCount,
            'total_sales' => (int) $totals->total,
            'total_discount' => (int) $totals->discount_total,
            'total_tax' => (int) $totals->tax_total,
            'payment_methods' => $methods,
            'opening_cash' => $shift->opening_cash,
            'cash_sales' => $cashSalesNet,
            'cash_refunds' => $refundCash,
            'expected_cash' => max(0, $expected),
            'actual_cash' => $shift->actual_cash,
            'difference' => $shift->difference,
        ];
    }
}
