<?php

namespace App\Http\Controllers\Api\V1;

use App\Enums\StockMovementType;
use App\Exports\ArrayExport;
use App\Http\Controllers\Controller;
use App\Http\Requests\ProductRequest;
use App\Http\Resources\ProductResource;
use App\Imports\ProductsImport;
use App\Models\Product;
use App\Services\ActivityLogger;
use App\Services\StockService;
use App\Support\ApiResponse;
use App\Support\Money;
use App\Support\Uploads;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Maatwebsite\Excel\Facades\Excel;
use Symfony\Component\HttpFoundation\BinaryFileResponse;

class ProductController extends Controller
{
    public function __construct(private StockService $stock) {}

    public function index(Request $request): JsonResponse
    {
        $query = Product::query()->with(['category:id,name', 'unit:id,name,abbreviation'])
            ->search($request->query('search'))
            ->when($request->query('category_id'), fn ($q, $c) => $q->where('category_id', $c))
            ->when($request->query('status') === 'active', fn ($q) => $q->where('is_active', true))
            ->when($request->query('status') === 'inactive', fn ($q) => $q->where('is_active', false))
            ->when($request->query('stock') === 'low', fn ($q) => $q->lowStock())
            ->when($request->query('stock') === 'out', fn ($q) => $q->where('stock', '<=', 0));
        $this->applySort($query, $request, ['name', 'sku', 'selling_price', 'purchase_price', 'stock', 'created_at'], 'name', 'asc');

        return ApiResponse::paginated($query->paginate($this->perPage($request)), ProductResource::class);
    }

    /** Katalog ringan untuk halaman kasir: hanya produk aktif. */
    public function catalog(Request $request): JsonResponse
    {
        $query = Product::query()->active()->with('unit:id,abbreviation')
            ->search($request->query('search'))
            ->when($request->query('category_id'), fn ($q, $c) => $q->where('category_id', $c))
            ->orderBy('name');

        return ApiResponse::paginated($query->paginate($this->perPage($request, 48)), ProductResource::class);
    }

    /** Cari produk berdasarkan barcode / SKU persis (untuk scanner). */
    public function lookup(Request $request): JsonResponse
    {
        $code = trim((string) $request->query('code'));
        $product = $code === '' ? null : Product::active()->with('unit:id,abbreviation')
            ->where(fn ($q) => $q->where('barcode', $code)->orWhere('sku', strtoupper($code)))->first();

        if (! $product) {
            return ApiResponse::error("Produk dengan kode \"{$code}\" tidak ditemukan.", 404);
        }

        return ApiResponse::success(new ProductResource($product));
    }

    /** Pencarian produk untuk form pembelian / penyesuaian stok. */
    public function options(Request $request): JsonResponse
    {
        $items = Product::query()->with('unit:id,abbreviation')
            ->search($request->query('search'))->orderBy('name')->limit(20)->get();

        return ApiResponse::success(ProductResource::collection($items));
    }

    public function store(ProductRequest $request): JsonResponse
    {
        $product = DB::transaction(function () use ($request) {
            $data = collect($request->validated())->except(['image', 'stock'])->all();
            $data['sku'] ??= $this->generateSku();
            $data['min_stock'] ??= 0;
            $product = Product::create($data + ['stock' => 0]);

            if ($request->hasFile('image')) {
                $product->update(['image_path' => Uploads::store($request->file('image'), 'products')]);
            }
            $initial = (int) $request->input('stock', 0);
            if ($initial > 0) {
                $this->stock->move($product, $initial, StockMovementType::Initial, null, 'Stok awal');
            }

            return $product;
        });

        return ApiResponse::created(new ProductResource($product->load(['category', 'unit'])), 'Produk berhasil ditambahkan.');
    }

    public function show(Product $product): JsonResponse
    {
        return ApiResponse::success(new ProductResource($product->load(['category', 'unit', 'variants', 'parent'])));
    }

    public function update(ProductRequest $request, Product $product): JsonResponse
    {
        $data = collect($request->validated())->except(['image', 'stock'])->all();
        $changes = [];
        foreach (['purchase_price' => 'Harga beli', 'selling_price' => 'Harga jual'] as $field => $label) {
            if (isset($data[$field]) && (int) $data[$field] !== $product->{$field}) {
                $changes[] = "{$label}: ".Money::format($product->{$field}).' → '.Money::format($data[$field]);
            }
        }

        $product->update($data);
        if ($request->hasFile('image')) {
            $product->update(['image_path' => Uploads::store($request->file('image'), 'products', $product->image_path)]);
        }
        if ($changes) {
            ActivityLogger::log('price_change', "Ubah harga {$product->display_name} ({$product->sku}). ".implode('; ', $changes), $product);
        }

        return ApiResponse::success(new ProductResource($product->load(['category', 'unit'])), 'Produk berhasil diperbarui.');
    }

    public function uploadImage(Request $request, Product $product): JsonResponse
    {
        $request->validate(['image' => ['required', 'image', 'mimes:jpg,jpeg,png,webp', 'max:2048']], [], ['image' => 'gambar']);
        $product->update(['image_path' => Uploads::store($request->file('image'), 'products', $product->image_path)]);

        return ApiResponse::success(new ProductResource($product), 'Gambar produk berhasil diunggah.');
    }

    public function deleteImage(Product $product): JsonResponse
    {
        Uploads::delete($product->image_path);
        $product->update(['image_path' => null]);

        return ApiResponse::success(new ProductResource($product), 'Gambar produk dihapus.');
    }

    public function destroy(Product $product): JsonResponse
    {
        if ($product->variants()->exists()) {
            return ApiResponse::error('Hapus varian produk ini terlebih dahulu.', 409);
        }
        $product->delete();
        ActivityLogger::log('product_delete', "Menghapus produk {$product->display_name} ({$product->sku})", $product);

        return ApiResponse::success(null, 'Produk berhasil dihapus.');
    }

    public function import(Request $request): JsonResponse
    {
        $request->validate(['file' => ['required', 'file', 'mimes:xlsx,xls,csv,txt', 'max:5120']], [], ['file' => 'file']);
        $import = new ProductsImport;
        Excel::import($import, $request->file('file'));

        ActivityLogger::log('product_import', "Import produk: {$import->created} baru, {$import->updated} diperbarui, ".count($import->errors).' gagal');

        return ApiResponse::success([
            'created' => $import->created,
            'updated' => $import->updated,
            'failed' => count($import->errors),
            'errors' => $import->errors,
        ], "Import selesai: {$import->created} produk baru, {$import->updated} diperbarui.");
    }

    public function importTemplate(): BinaryFileResponse
    {
        $columns = collect(['sku', 'barcode', 'nama', 'varian', 'kategori', 'satuan', 'harga_beli', 'harga_jual', 'stok', 'stok_minimum', 'aktif'])
            ->map(fn ($k) => ['key' => $k, 'label' => $k])->all();
        $rows = [[
            'sku' => 'PRD-0001', 'barcode' => '8991234567890', 'nama' => 'Contoh Produk', 'varian' => '', 'kategori' => 'Minuman',
            'satuan' => 'Pcs', 'harga_beli' => 3000, 'harga_jual' => 5000, 'stok' => 24, 'stok_minimum' => 5, 'aktif' => 'ya',
        ]];

        return Excel::download(new ArrayExport($columns, $rows, 'Template'), 'template-import-produk.xlsx');
    }

    public function export(Request $request): BinaryFileResponse
    {
        $rows = Product::query()->with(['category:id,name', 'unit:id,name'])
            ->search($request->query('search'))
            ->when($request->query('category_id'), fn ($q, $c) => $q->where('category_id', $c))
            ->orderBy('name')->get()
            ->map(fn (Product $p) => [
                'sku' => $p->sku, 'barcode' => $p->barcode, 'nama' => $p->name, 'varian' => $p->variant_name,
                'kategori' => $p->category?->name, 'satuan' => $p->unit?->name, 'harga_beli' => $p->purchase_price,
                'harga_jual' => $p->selling_price, 'stok' => $p->stock, 'stok_minimum' => $p->min_stock, 'aktif' => $p->is_active ? 'ya' : 'tidak',
            ])->all();
        $columns = [
            ['key' => 'sku', 'label' => 'sku'], ['key' => 'barcode', 'label' => 'barcode'], ['key' => 'nama', 'label' => 'nama'],
            ['key' => 'varian', 'label' => 'varian'], ['key' => 'kategori', 'label' => 'kategori'], ['key' => 'satuan', 'label' => 'satuan'],
            ['key' => 'harga_beli', 'label' => 'harga_beli', 'type' => 'money'], ['key' => 'harga_jual', 'label' => 'harga_jual', 'type' => 'money'],
            ['key' => 'stok', 'label' => 'stok', 'type' => 'number'], ['key' => 'stok_minimum', 'label' => 'stok_minimum', 'type' => 'number'],
            ['key' => 'aktif', 'label' => 'aktif'],
        ];

        if (! $request->user()->can('products.view-cost')) {
            $columns = array_values(array_filter($columns, fn ($c) => $c['key'] !== 'harga_beli'));
        }

        return Excel::download(new ArrayExport($columns, $rows, 'Produk'), 'produk-'.now()->format('Ymd-His').'.xlsx');
    }

    private function generateSku(): string
    {
        $next = (Product::withTrashed()->max('id') ?? 0) + 1;
        do {
            $sku = 'PRD-'.str_pad((string) $next++, 5, '0', STR_PAD_LEFT);
        } while (Product::withTrashed()->where('sku', $sku)->exists());

        return $sku;
    }
}
