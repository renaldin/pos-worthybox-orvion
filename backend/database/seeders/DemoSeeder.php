<?php

namespace Database\Seeders;

use App\Enums\StockMovementType;
use App\Models\Category;
use App\Models\Customer;
use App\Models\Product;
use App\Models\Supplier;
use App\Models\Unit;
use App\Models\User;
use App\Services\CheckoutService;
use App\Services\InventoryService;
use App\Services\SaleReversalService;
use App\Services\SettingService;
use App\Services\ShiftService;
use App\Services\StockService;
use Illuminate\Database\Seeder;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Str;

/**
 * Data demo: user per role, kategori, 30 produk, pelanggan, supplier,
 * pembelian, dan transaksi 30 hari terakhir.
 */
class DemoSeeder extends Seeder
{
    public function run(): void
    {
        app(SettingService::class)->set([
            'store_name' => 'Toko Berkah Jaya',
            'store_address' => 'Jl. Merdeka No. 17, Bandung',
            'store_phone' => '0812-3456-7890',
            'tax_enabled' => false,
        ]);

        $users = [
            ['Admin Toko', 'admin@toko.com', 'Admin12345', 'Admin'],
            ['Manajer Toko', 'manajer@toko.com', 'Manajer12345', 'Manajer'],
            ['Kasir Satu', 'kasir@toko.com', 'Kasir12345', 'Kasir'],
            ['Kasir Dua', 'kasir2@toko.com', 'Kasir12345', 'Kasir'],
        ];
        foreach ($users as [$name, $email, $password, $role]) {
            User::firstOrCreate(['email' => $email], ['name' => $name, 'password' => $password, 'is_active' => true])->syncRoles([$role]);
        }

        $categories = collect(['Minuman', 'Makanan Ringan', 'Sembako', 'Kebutuhan Rumah', 'Perawatan Diri', 'Rokok', 'Frozen Food'])
            ->mapWithKeys(fn ($n) => [$n => Category::firstOrCreate(['slug' => Str::slug($n)], ['name' => $n])->id]);
        $unit = fn (string $abbr) => Unit::where('abbreviation', $abbr)->value('id');

        // [nama, kategori, satuan, harga beli, harga jual, stok, min]
        $products = [
            ['Aqua Botol 600ml', 'Minuman', 'Btl', 2500, 4000, 120, 24],
            ['Teh Botol Sosro 450ml', 'Minuman', 'Btl', 4000, 6000, 80, 12],
            ['Coca-Cola 390ml', 'Minuman', 'Btl', 5000, 7500, 60, 12],
            ['Kopi Kapal Api Sachet', 'Minuman', 'Pcs', 1200, 2000, 200, 30],
            ['Susu Ultra Coklat 250ml', 'Minuman', 'Pcs', 5000, 7000, 48, 12],
            ['Pocari Sweat 500ml', 'Minuman', 'Btl', 6000, 8500, 36, 12],
            ['Chitato Sapi Panggang 68g', 'Makanan Ringan', 'Bks', 9000, 12000, 40, 10],
            ['Qtela Singkong 60g', 'Makanan Ringan', 'Bks', 6000, 8500, 35, 10],
            ['Oreo Original 133g', 'Makanan Ringan', 'Bks', 8000, 10500, 30, 10],
            ['Taro Net 65g', 'Makanan Ringan', 'Bks', 5500, 7500, 8, 10],
            ['Beng-Beng', 'Makanan Ringan', 'Pcs', 2000, 3000, 100, 20],
            ['Indomie Goreng', 'Sembako', 'Bks', 2800, 3500, 240, 40],
            ['Indomie Soto', 'Sembako', 'Bks', 2700, 3500, 150, 40],
            ['Beras Pandan Wangi 5kg', 'Sembako', 'Bks', 68000, 78000, 20, 5],
            ['Minyak Goreng Bimoli 2L', 'Sembako', 'Btl', 34000, 39000, 24, 6],
            ['Gula Pasir Gulaku 1kg', 'Sembako', 'Bks', 15000, 18000, 30, 10],
            ['Telur Ayam', 'Sembako', 'Kg', 26000, 30000, 4, 5],
            ['Kecap Bango 220ml', 'Sembako', 'Btl', 9500, 12000, 25, 6],
            ['Sabun Lifebuoy 85g', 'Perawatan Diri', 'Pcs', 3500, 5000, 50, 10],
            ['Shampo Sunsilk 170ml', 'Perawatan Diri', 'Btl', 18000, 23000, 18, 5],
            ['Pasta Gigi Pepsodent 190g', 'Perawatan Diri', 'Pcs', 11000, 14500, 22, 6],
            ['Rinso Cair 750ml', 'Kebutuhan Rumah', 'Bks', 17000, 21500, 15, 5],
            ['Sunlight Jeruk Nipis 755ml', 'Kebutuhan Rumah', 'Bks', 13000, 16500, 20, 5],
            ['Tisu Paseo 250 Sheet', 'Kebutuhan Rumah', 'Bks', 11000, 14000, 3, 5],
            ['Baygon Aerosol 600ml', 'Kebutuhan Rumah', 'Btl', 32000, 38000, 10, 3],
            ['Sampoerna Mild 16', 'Rokok', 'Bks', 29000, 32000, 50, 10],
            ['Gudang Garam Filter 12', 'Rokok', 'Bks', 22500, 25000, 40, 10],
            ['Nugget Fiesta 500g', 'Frozen Food', 'Bks', 42000, 49000, 12, 4],
            ['Sosis So Nice', 'Frozen Food', 'Pcs', 2000, 3000, 80, 20],
            ['Es Krim Walls Cornetto', 'Frozen Food', 'Pcs', 7000, 10000, 2, 6],
        ];

        $owner = User::where('email', ProductionSeeder::OWNER_EMAIL)->first();
        Auth::setUser($owner);
        $stock = app(StockService::class);
        foreach ($products as $i => [$name, $cat, $u, $buy, $sell, $qty, $min]) {
            $product = Product::firstOrCreate(['sku' => sprintf('PRD-%05d', $i + 1)], [
                'name' => $name,
                'barcode' => '899'.str_pad((string) (1000000000 + $i * 7919), 10, '0', STR_PAD_LEFT),
                'category_id' => $categories[$cat],
                'unit_id' => $unit($u),
                'purchase_price' => $buy,
                'selling_price' => $sell,
                'stock' => 0,
                'min_stock' => $min,
                'is_active' => true,
            ]);
            if ($product->wasRecentlyCreated) {
                $stock->move($product, $qty + 60, StockMovementType::Initial, null, 'Stok awal (demo)');
            }
        }

        // Varian sederhana: Kopi Susu ukuran S/M/L
        $parent = Product::firstOrCreate(['sku' => 'KOPI-SUSU'], ['name' => 'Es Kopi Susu', 'category_id' => $categories['Minuman'], 'unit_id' => $unit('Cup'), 'purchase_price' => 6000, 'selling_price' => 12000, 'stock' => 0, 'min_stock' => 0, 'is_active' => true]);
        foreach ([['Regular', 6000, 12000], ['Large', 8000, 16000]] as [$v, $buy, $sell]) {
            $variant = Product::firstOrCreate(['sku' => 'KOPI-SUSU-'.strtoupper($v)], [
                'parent_id' => $parent->id, 'variant_name' => $v, 'name' => 'Es Kopi Susu', 'category_id' => $categories['Minuman'],
                'unit_id' => $unit('Cup'), 'purchase_price' => $buy, 'selling_price' => $sell, 'stock' => 0, 'min_stock' => 5, 'is_active' => true,
            ]);
            if ($variant->wasRecentlyCreated) {
                $stock->move($variant, 50, StockMovementType::Initial, null, 'Stok awal (demo)');
            }
        }
        $parent->update(['is_active' => false]); // induk hanya sebagai grup, yang dijual variannya

        $customers = collect([
            ['Budi Santoso', '081234567801'], ['Siti Aminah', '081234567802'], ['Andi Wijaya', '081234567803'],
            ['Dewi Lestari', '081234567804'], ['Rudi Hartono', '081234567805'], ['Rina Marlina', '081234567806'],
            ['Agus Salim', '081234567807'], ['Maya Sari', '081234567808'],
        ])->map(fn ($c) => Customer::firstOrCreate(['phone' => $c[1]], ['name' => $c[0], 'address' => 'Bandung']));

        foreach ([['PT Sumber Makmur', 'Pak Hendra', '022-7301234'], ['CV Sinar Jaya Distribusi', 'Bu Wati', '022-7305678'], ['UD Tani Subur', 'Pak Joko', '0813-2222-3333']] as [$n, $cp, $ph]) {
            Supplier::firstOrCreate(['name' => $n], ['contact_person' => $cp, 'phone' => $ph, 'address' => 'Bandung']);
        }

        if (\App\Models\Sale::exists()) {
            return;
        }

        // Pembelian contoh
        $manager = User::where('email', 'manajer@toko.com')->first();
        Carbon::setTestNow(now()->subDays(20)->setTime(9, 0));
        app(InventoryService::class)->purchase($manager, [
            'supplier_id' => Supplier::first()->id,
            'purchase_date' => now()->toDateString(),
            'supplier_invoice' => 'SJ-2026-0012',
            'items' => Product::whereNotNull('category_id')->whereNull('parent_id')->where('is_active', true)->limit(6)->get()
                ->map(fn ($p) => ['product_id' => $p->id, 'qty' => 24, 'unit_cost' => $p->purchase_price])->all(),
        ]);

        // Transaksi 30 hari terakhir
        $cashiers = User::role('Kasir')->get();
        $sellable = Product::where('is_active', true)->get();
        $checkout = app(CheckoutService::class);
        $shifts = app(ShiftService::class);
        $methods = ['cash', 'cash', 'cash', 'qris', 'qris', 'transfer', 'card'];
        mt_srand(42);
        Carbon::setTestNow();
        $realNow = now();

        for ($d = 29; $d >= 0; $d--) {
            foreach ($cashiers as $ci => $cashier) {
                $start = $realNow->copy()->startOfDay()->subDays($d)->setTime(8 + $ci * 6, 0);
                if ($d === 0 && $start->copy()->addHours(3)->gt($realNow)) {
                    continue; // jangan membuat transaksi di masa depan
                }
                Carbon::setTestNow($start);
                Auth::setUser($cashier);
                $shift = $shifts->open($cashier, 200000);
                $count = mt_rand(3, 8);
                for ($t = 0; $t < $count; $t++) {
                    Carbon::setTestNow(Carbon::getTestNow()->addMinutes(mt_rand(10, 40)));
                    $items = $sellable->filter(fn ($p) => $p->fresh()->stock > 5)->random(mt_rand(1, 4))
                        ->map(fn ($p) => ['product_id' => $p->id, 'qty' => mt_rand(1, 3)])->values()->all();
                    $method = $methods[array_rand($methods)];
                    $preview = collect($items)->sum(fn ($i) => $sellable->firstWhere('id', $i['product_id'])->selling_price * $i['qty']);
                    $amount = $method === 'cash' ? (int) (ceil($preview / 10000) * 10000) : $preview;
                    $checkout->checkout($cashier->fresh(), [
                        'items' => $items,
                        'customer_id' => mt_rand(0, 3) === 0 ? $customers->random()->id : null,
                        'payments' => [['method' => $method, 'amount' => $amount]],
                    ]);
                }
                if ($d > 0) {
                    Carbon::setTestNow(Carbon::getTestNow()->addHour());
                    $summary = $shifts->summary($shift);
                    $shifts->close($shift, $summary['expected_cash'] + (mt_rand(0, 4) === 0 ? -mt_rand(1, 5) * 1000 : 0));
                }
            }
        }

        // Satu void & satu retur sebagai contoh
        Carbon::setTestNow();
        Auth::setUser($manager);
        $reversal = app(SaleReversalService::class);
        $sales = \App\Models\Sale::with('items')->orderByDesc('id')->limit(10)->get();
        $reversal->void($sales[3], $manager, 'Salah input produk oleh kasir (demo)');
        $toReturn = $sales[5];
        $reversal->return($toReturn, $manager, [['sale_item_id' => $toReturn->items->first()->id, 'qty' => 1]], 'Produk rusak/kemasan bocor (demo)', 'cash');
        Auth::logout();
    }
}
