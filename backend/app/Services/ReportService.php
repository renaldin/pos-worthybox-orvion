<?php

namespace App\Services;

use App\Enums\PaymentMethod;
use App\Enums\SaleStatus;
use App\Models\Product;
use App\Models\Sale;
use App\Models\Shift;
use Carbon\CarbonPeriod;
use Illuminate\Database\Query\Builder;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;

/**
 * Query laporan. Semua laporan mengecualikan transaksi berstatus void.
 * Setiap method mengembalikan ['title','columns','rows','summary'] agar bisa
 * dipakai ulang untuk tampilan JSON, export Excel, dan PDF.
 */
class ReportService
{
    public const TYPES = [
        'sales-daily' => 'Laporan Penjualan Harian',
        'sales-monthly' => 'Laporan Penjualan Bulanan',
        'products' => 'Laporan Penjualan per Produk',
        'categories' => 'Laporan Penjualan per Kategori',
        'cashiers' => 'Laporan Penjualan per Kasir',
        'payment-methods' => 'Laporan per Metode Pembayaran',
        'profit-loss' => 'Laporan Laba Rugi Sederhana',
        'stock' => 'Laporan Stok & Nilai Persediaan',
        'shifts' => 'Laporan Shift Kasir',
    ];

    /** Laporan yang inti isinya biaya & laba. */
    public const COST_ONLY_TYPES = ['profit-loss'];

    /** Kolom data manajemen (harga beli, HPP, laba). */
    public const COST_KEYS = ['cost', 'profit', 'margin', 'purchase_price', 'stock_value'];

    /** Buang kolom biaya/laba dari laporan (untuk user tanpa izin products.view-cost). */
    public static function withoutCost(array $report): array
    {
        $keys = array_flip(self::COST_KEYS);
        $report['columns'] = array_values(array_filter($report['columns'], fn ($c) => ! isset($keys[$c['key']])));
        $report['rows'] = array_map(fn ($r) => array_diff_key($r, $keys), $report['rows']);
        if (! empty($report['summary'])) {
            $report['summary'] = array_diff_key($report['summary'], $keys);
        }

        return $report;
    }

    public function generate(string $type, Carbon $from, Carbon $to, array $filters = []): array
    {
        $data = match ($type) {
            'sales-daily' => $this->salesByPeriod($from, $to, 'day'),
            'sales-monthly' => $this->salesByPeriod($from, $to, 'month'),
            'products' => $this->byProduct($from, $to, $filters),
            'categories' => $this->byCategory($from, $to),
            'cashiers' => $this->byCashier($from, $to),
            'payment-methods' => $this->byPaymentMethod($from, $to),
            'profit-loss' => $this->profitLoss($from, $to),
            'stock' => $this->stock($filters),
            'shifts' => $this->shifts($from, $to, $filters),
        };

        return ['type' => $type, 'title' => self::TYPES[$type], 'from' => $from->toDateString(), 'to' => $to->toDateString()] + $data;
    }

    private function sales(Carbon $from, Carbon $to): Builder
    {
        return DB::table('sales')
            ->where('sales.status', '!=', SaleStatus::Void->value)
            ->whereBetween('sales.sold_at', [$from->copy()->startOfDay(), $to->copy()->endOfDay()]);
    }

    private function periodExpr(string $column, string $period): string
    {
        $driver = DB::connection()->getDriverName();
        if ($period === 'month') {
            return $driver === 'sqlite' ? "strftime('%Y-%m', {$column})" : "DATE_FORMAT({$column}, '%Y-%m')";
        }

        return "DATE({$column})";
    }

    public function salesByPeriod(Carbon $from, Carbon $to, string $period): array
    {
        $expr = $this->periodExpr('sales.sold_at', $period);
        $rows = $this->sales($from, $to)
            ->selectRaw("{$expr} as period, COUNT(*) as transactions, SUM(subtotal + item_discount_total) as gross, SUM(item_discount_total + discount_amount) as discount, SUM(tax_amount) as tax, SUM(grand_total) as total, SUM(refunded_amount) as refunds, SUM(grand_total - refunded_amount) as net")
            ->groupByRaw($expr)->orderByRaw($expr)->get()
            ->map(fn ($r) => [
                'period' => (string) $r->period,
                'transactions' => (int) $r->transactions,
                'gross' => (int) $r->gross,
                'discount' => (int) $r->discount,
                'tax' => (int) $r->tax,
                'total' => (int) $r->total,
                'refunds' => (int) $r->refunds,
                'net' => (int) $r->net,
            ])->values()->all();

        return [
            'columns' => [
                ['key' => 'period', 'label' => $period === 'month' ? 'Bulan' : 'Tanggal', 'type' => $period === 'month' ? 'month' : 'date'],
                ['key' => 'transactions', 'label' => 'Transaksi', 'type' => 'number'],
                ['key' => 'gross', 'label' => 'Penjualan Kotor', 'type' => 'money'],
                ['key' => 'discount', 'label' => 'Diskon', 'type' => 'money'],
                ['key' => 'tax', 'label' => 'Pajak', 'type' => 'money'],
                ['key' => 'total', 'label' => 'Total', 'type' => 'money'],
                ['key' => 'refunds', 'label' => 'Retur', 'type' => 'money'],
                ['key' => 'net', 'label' => 'Penjualan Bersih', 'type' => 'money'],
            ],
            'rows' => $rows,
            'summary' => $this->sumColumns($rows, ['transactions', 'gross', 'discount', 'tax', 'total', 'refunds', 'net']),
        ];
    }

    private function itemsQuery(Carbon $from, Carbon $to): Builder
    {
        return DB::table('sale_items')
            ->join('sales', 'sales.id', '=', 'sale_items.sale_id')
            ->where('sales.status', '!=', SaleStatus::Void->value)
            ->whereBetween('sales.sold_at', [$from->copy()->startOfDay(), $to->copy()->endOfDay()]);
    }

    private const ITEM_AGG = 'SUM(sale_items.qty - sale_items.returned_qty) as qty, SUM(sale_items.subtotal * 1.0 * (sale_items.qty - sale_items.returned_qty) / sale_items.qty) as sales, SUM(sale_items.cost_price * (sale_items.qty - sale_items.returned_qty)) as cost';

    private function itemColumns(string $key, string $label, bool $withSku = false): array
    {
        return array_values(array_filter([
            ['key' => $key, 'label' => $label, 'type' => 'text'],
            $withSku ? ['key' => 'sku', 'label' => 'SKU', 'type' => 'text'] : null,
            ['key' => 'qty', 'label' => 'Qty Terjual', 'type' => 'number'],
            ['key' => 'sales', 'label' => 'Penjualan', 'type' => 'money'],
            ['key' => 'cost', 'label' => 'HPP', 'type' => 'money'],
            ['key' => 'profit', 'label' => 'Laba Kotor', 'type' => 'money'],
        ]));
    }

    private function mapItemRow(object $r, array $extra): array
    {
        $sales = (int) round($r->sales);
        $cost = (int) $r->cost;

        return $extra + ['qty' => (int) $r->qty, 'sales' => $sales, 'cost' => $cost, 'profit' => $sales - $cost];
    }

    public function byProduct(Carbon $from, Carbon $to, array $filters = []): array
    {
        $rows = $this->itemsQuery($from, $to)
            ->join('products', 'products.id', '=', 'sale_items.product_id')
            ->when($filters['category_id'] ?? null, fn ($q, $c) => $q->where('products.category_id', $c))
            ->selectRaw('sale_items.product_id, MAX(sale_items.product_name) as name, MAX(sale_items.sku) as sku, '.self::ITEM_AGG)
            ->groupBy('sale_items.product_id')
            ->orderByDesc('qty')
            ->get()
            ->map(fn ($r) => $this->mapItemRow($r, ['name' => $r->name, 'sku' => $r->sku]))->all();

        return ['columns' => $this->itemColumns('name', 'Produk', true), 'rows' => $rows, 'summary' => $this->sumColumns($rows, ['qty', 'sales', 'cost', 'profit'])];
    }

    public function byCategory(Carbon $from, Carbon $to): array
    {
        $rows = $this->itemsQuery($from, $to)
            ->join('products', 'products.id', '=', 'sale_items.product_id')
            ->leftJoin('categories', 'categories.id', '=', 'products.category_id')
            ->selectRaw("COALESCE(categories.name, 'Tanpa Kategori') as name, ".self::ITEM_AGG)
            ->groupByRaw("COALESCE(categories.name, 'Tanpa Kategori')")
            ->orderByDesc('sales')
            ->get()
            ->map(fn ($r) => $this->mapItemRow($r, ['name' => $r->name]))->all();

        return ['columns' => $this->itemColumns('name', 'Kategori'), 'rows' => $rows, 'summary' => $this->sumColumns($rows, ['qty', 'sales', 'cost', 'profit'])];
    }

    public function byCashier(Carbon $from, Carbon $to): array
    {
        $rows = $this->sales($from, $to)
            ->join('users', 'users.id', '=', 'sales.user_id')
            ->selectRaw('sales.user_id, MAX(users.name) as name, COUNT(*) as transactions, SUM(grand_total) as total, SUM(refunded_amount) as refunds, SUM(grand_total - refunded_amount) as net')
            ->groupBy('sales.user_id')->orderByDesc('net')->get()
            ->map(fn ($r) => [
                'name' => $r->name,
                'transactions' => (int) $r->transactions,
                'total' => (int) $r->total,
                'refunds' => (int) $r->refunds,
                'net' => (int) $r->net,
                'average' => $r->transactions ? (int) round($r->total / $r->transactions) : 0,
            ])->all();

        return [
            'columns' => [
                ['key' => 'name', 'label' => 'Kasir', 'type' => 'text'],
                ['key' => 'transactions', 'label' => 'Transaksi', 'type' => 'number'],
                ['key' => 'total', 'label' => 'Total Penjualan', 'type' => 'money'],
                ['key' => 'refunds', 'label' => 'Retur', 'type' => 'money'],
                ['key' => 'net', 'label' => 'Penjualan Bersih', 'type' => 'money'],
                ['key' => 'average', 'label' => 'Rata-rata/Transaksi', 'type' => 'money'],
            ],
            'rows' => $rows,
            'summary' => $this->sumColumns($rows, ['transactions', 'total', 'refunds', 'net']),
        ];
    }

    public function byPaymentMethod(Carbon $from, Carbon $to): array
    {
        $agg = DB::table('sale_payments')
            ->joinSub($this->sales($from, $to)->select('id', 'change_amount'), 's', 's.id', '=', 'sale_payments.sale_id')
            ->selectRaw('sale_payments.method, COUNT(DISTINCT sale_payments.sale_id) as transactions, SUM(sale_payments.amount) as amount')
            ->groupBy('sale_payments.method')->get()->keyBy('method');
        $change = (int) $this->sales($from, $to)->sum('change_amount');

        $rows = [];
        foreach (PaymentMethod::cases() as $m) {
            $r = $agg->get($m->value);
            $amount = (int) ($r->amount ?? 0);
            if ($m === PaymentMethod::Cash) {
                $amount -= $change; // tunai bersih setelah kembalian
            }
            $rows[] = ['method' => $m->value, 'name' => $m->label(), 'transactions' => (int) ($r->transactions ?? 0), 'amount' => max(0, $amount)];
        }

        return [
            'columns' => [
                ['key' => 'name', 'label' => 'Metode', 'type' => 'text'],
                ['key' => 'transactions', 'label' => 'Transaksi', 'type' => 'number'],
                ['key' => 'amount', 'label' => 'Nominal', 'type' => 'money'],
            ],
            'rows' => $rows,
            'summary' => $this->sumColumns($rows, ['transactions', 'amount']),
        ];
    }

    public function profitLoss(Carbon $from, Carbon $to): array
    {
        $expr = $this->periodExpr('sales.sold_at', 'day');
        $sales = $this->sales($from, $to)
            ->selectRaw("{$expr} as period, SUM(grand_total - tax_amount) as revenue, SUM(CASE WHEN grand_total > 0 THEN refunded_amount * 1.0 * (grand_total - tax_amount) / grand_total ELSE 0 END) as refunds, SUM(cost_total) as cost, SUM(item_discount_total + discount_amount) as discount")
            ->groupByRaw($expr)->get()->keyBy('period');

        $returnedCost = DB::table('sale_return_items')
            ->join('sale_items', 'sale_items.id', '=', 'sale_return_items.sale_item_id')
            ->join('sales', 'sales.id', '=', 'sale_items.sale_id')
            ->where('sales.status', '!=', SaleStatus::Void->value)
            ->whereBetween('sales.sold_at', [$from->copy()->startOfDay(), $to->copy()->endOfDay()])
            ->selectRaw("{$expr} as period, SUM(sale_return_items.qty * sale_items.cost_price) as cost")
            ->groupByRaw($expr)->get()->keyBy('period');

        $rows = [];
        foreach ($sales as $period => $r) {
            $revenue = (int) round($r->revenue - $r->refunds);
            $cost = (int) $r->cost - (int) ($returnedCost[$period]->cost ?? 0);
            $rows[] = [
                'period' => (string) $period,
                'discount' => (int) $r->discount,
                'revenue' => $revenue,
                'cost' => $cost,
                'profit' => $revenue - $cost,
                'margin' => $revenue > 0 ? round(($revenue - $cost) / $revenue * 100, 1) : 0,
            ];
        }
        usort($rows, fn ($a, $b) => strcmp($a['period'], $b['period']));
        $summary = $this->sumColumns($rows, ['discount', 'revenue', 'cost', 'profit']);
        $summary['margin'] = $summary['revenue'] > 0 ? round($summary['profit'] / $summary['revenue'] * 100, 1) : 0;

        return [
            'columns' => [
                ['key' => 'period', 'label' => 'Tanggal', 'type' => 'date'],
                ['key' => 'discount', 'label' => 'Diskon', 'type' => 'money'],
                ['key' => 'revenue', 'label' => 'Penjualan Bersih (excl. pajak)', 'type' => 'money'],
                ['key' => 'cost', 'label' => 'HPP', 'type' => 'money'],
                ['key' => 'profit', 'label' => 'Laba Kotor', 'type' => 'money'],
                ['key' => 'margin', 'label' => 'Margin (%)', 'type' => 'percent'],
            ],
            'rows' => $rows,
            'summary' => $summary,
        ];
    }

    public function stock(array $filters = []): array
    {
        $rows = Product::query()->with(['category:id,name', 'unit:id,abbreviation'])
            ->when($filters['category_id'] ?? null, fn ($q, $c) => $q->where('category_id', $c))
            ->when(! empty($filters['low_stock']), fn ($q) => $q->lowStock())
            ->orderBy('name')->get()
            ->map(fn (Product $p) => [
                'sku' => $p->sku,
                'name' => $p->display_name,
                'category' => $p->category?->name ?? '-',
                'stock' => $p->stock,
                'unit' => $p->unit?->abbreviation ?? '',
                'min_stock' => $p->min_stock,
                'purchase_price' => $p->purchase_price,
                'selling_price' => $p->selling_price,
                'stock_value' => max(0, $p->stock) * $p->purchase_price,
                'retail_value' => max(0, $p->stock) * $p->selling_price,
            ])->all();

        return [
            'columns' => [
                ['key' => 'sku', 'label' => 'SKU', 'type' => 'text'],
                ['key' => 'name', 'label' => 'Produk', 'type' => 'text'],
                ['key' => 'category', 'label' => 'Kategori', 'type' => 'text'],
                ['key' => 'stock', 'label' => 'Stok', 'type' => 'number'],
                ['key' => 'unit', 'label' => 'Satuan', 'type' => 'text'],
                ['key' => 'min_stock', 'label' => 'Stok Min.', 'type' => 'number'],
                ['key' => 'purchase_price', 'label' => 'Harga Beli', 'type' => 'money'],
                ['key' => 'selling_price', 'label' => 'Harga Jual', 'type' => 'money'],
                ['key' => 'stock_value', 'label' => 'Nilai Persediaan', 'type' => 'money'],
                ['key' => 'retail_value', 'label' => 'Nilai Jual', 'type' => 'money'],
            ],
            'rows' => $rows,
            'summary' => $this->sumColumns($rows, ['stock', 'stock_value', 'retail_value']),
        ];
    }

    public function shifts(Carbon $from, Carbon $to, array $filters = []): array
    {
        $rows = Shift::query()->with('user:id,name')
            ->whereBetween('opened_at', [$from->copy()->startOfDay(), $to->copy()->endOfDay()])
            ->when($filters['user_id'] ?? null, fn ($q, $u) => $q->where('user_id', $u))
            ->withCount(['sales as transactions' => fn ($q) => $q->where('status', '!=', SaleStatus::Void->value)])
            ->withSum(['sales as total_sales' => fn ($q) => $q->where('status', '!=', SaleStatus::Void->value)], 'grand_total')
            ->orderByDesc('opened_at')->get()
            ->map(fn (Shift $s) => [
                'id' => $s->id,
                'cashier' => $s->user?->name,
                'opened_at' => $s->opened_at?->format('Y-m-d H:i'),
                'closed_at' => $s->closed_at?->format('Y-m-d H:i'),
                'status' => $s->status === 'open' ? 'Aktif' : 'Ditutup',
                'transactions' => (int) $s->transactions,
                'total_sales' => (int) $s->total_sales,
                'opening_cash' => $s->opening_cash,
                'expected_cash' => $s->expected_cash,
                'actual_cash' => $s->actual_cash,
                'difference' => $s->difference,
            ])->all();

        return [
            'columns' => [
                ['key' => 'cashier', 'label' => 'Kasir', 'type' => 'text'],
                ['key' => 'opened_at', 'label' => 'Dibuka', 'type' => 'datetime'],
                ['key' => 'closed_at', 'label' => 'Ditutup', 'type' => 'datetime'],
                ['key' => 'status', 'label' => 'Status', 'type' => 'text'],
                ['key' => 'transactions', 'label' => 'Transaksi', 'type' => 'number'],
                ['key' => 'total_sales', 'label' => 'Penjualan', 'type' => 'money'],
                ['key' => 'opening_cash', 'label' => 'Modal Awal', 'type' => 'money'],
                ['key' => 'expected_cash', 'label' => 'Kas Seharusnya', 'type' => 'money'],
                ['key' => 'actual_cash', 'label' => 'Kas Fisik', 'type' => 'money'],
                ['key' => 'difference', 'label' => 'Selisih', 'type' => 'money'],
            ],
            'rows' => $rows,
            'summary' => $this->sumColumns($rows, ['transactions', 'total_sales', 'difference']),
        ];
    }

    // ------------------------------------------------------------------ Dashboard

    public function dashboardSummary(): array
    {
        $today = now();
        $yesterday = now()->subDay();
        $calc = function (Carbon $day) {
            $s = $this->sales($day, $day)->selectRaw('COUNT(*) as cnt, COALESCE(SUM(grand_total - refunded_amount),0) as net')->first();
            $pl = $this->profitLoss($day, $day)['summary'];

            return ['sales' => (int) $s->net, 'transactions' => (int) $s->cnt, 'profit' => (int) $pl['profit']];
        };
        $t = $calc($today);
        $y = $calc($yesterday);

        return [
            'today' => $t,
            'yesterday' => $y,
            'low_stock_count' => Product::active()->lowStock()->count(),
            'product_count' => Product::active()->count(),
        ];
    }

    public function salesChart(int $days): array
    {
        $to = now();
        $from = now()->subDays($days - 1);
        $data = collect($this->salesByPeriod($from, $to, 'day')['rows'])->keyBy('period');
        $pl = collect($this->profitLoss($from, $to)['rows'])->keyBy('period');

        $result = [];
        foreach (CarbonPeriod::create($from->toDateString(), $to->toDateString()) as $date) {
            $key = $date->toDateString();
            $result[] = [
                'date' => $key,
                'sales' => $data[$key]['net'] ?? 0,
                'transactions' => $data[$key]['transactions'] ?? 0,
                'profit' => $pl[$key]['profit'] ?? 0,
            ];
        }

        return $result;
    }

    public function topProducts(int $days = 30, int $limit = 5): array
    {
        return array_slice($this->byProduct(now()->subDays($days - 1), now())['rows'], 0, $limit);
    }

    public function recentSales(int $limit = 8, ?int $userId = null)
    {
        return Sale::with(['user:id,name', 'customer:id,name'])
            ->when($userId, fn ($q) => $q->where('user_id', $userId))
            ->latest('sold_at')->limit($limit)->get();
    }

    private function sumColumns(array $rows, array $keys): array
    {
        $sum = [];
        foreach ($keys as $k) {
            $sum[$k] = array_sum(array_map(fn ($r) => (int) ($r[$k] ?? 0), $rows));
        }

        return $sum;
    }
}
