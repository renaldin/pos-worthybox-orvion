<?php

namespace App\Imports;

use App\Enums\StockMovementType;
use App\Models\Category;
use App\Models\Product;
use App\Models\Unit;
use App\Services\StockService;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Facades\Validator;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Maatwebsite\Excel\Concerns\ToCollection;
use Maatwebsite\Excel\Concerns\WithHeadingRow;

/**
 * Import produk dari Excel/CSV. Kolom (baris judul):
 * sku | barcode | nama | varian | kategori | satuan | harga_beli | harga_jual | stok | stok_minimum | aktif
 *
 * - Produk dengan SKU yang sudah ada akan DIPERBARUI (stok tidak diubah, gunakan penyesuaian stok).
 * - Produk baru dibuat dengan stok awal dari kolom "stok".
 * - Kategori & satuan dibuat otomatis bila belum ada.
 */
class ProductsImport implements ToCollection, WithHeadingRow
{
    public int $created = 0;

    public int $updated = 0;

    /** @var array<int, array{row:int, errors:array<int,string>}> */
    public array $errors = [];

    public function collection(Collection $rows): void
    {
        $stock = app(StockService::class);
        $categories = Category::pluck('id', 'name')->mapWithKeys(fn ($id, $name) => [mb_strtolower($name) => $id])->all();
        $units = Unit::pluck('id', 'name')->mapWithKeys(fn ($id, $name) => [mb_strtolower($name) => $id])->all();

        foreach ($rows as $index => $row) {
            $line = $index + 2; // +1 heading, +1 index mulai 0
            $data = [
                'sku' => strtoupper(trim((string) ($row['sku'] ?? ''))),
                'barcode' => trim((string) ($row['barcode'] ?? '')) ?: null,
                'name' => trim((string) ($row['nama'] ?? $row['name'] ?? '')),
                'variant_name' => trim((string) ($row['varian'] ?? '')) ?: null,
                'category' => trim((string) ($row['kategori'] ?? '')),
                'unit' => trim((string) ($row['satuan'] ?? '')),
                'purchase_price' => $this->number($row['harga_beli'] ?? 0),
                'selling_price' => $this->number($row['harga_jual'] ?? 0),
                'stock' => $this->number($row['stok'] ?? 0),
                'min_stock' => $this->number($row['stok_minimum'] ?? 0),
                'is_active' => ! in_array(mb_strtolower(trim((string) ($row['aktif'] ?? 'ya'))), ['0', 'tidak', 'no', 'false', 'nonaktif'], true),
            ];
            if ($data['sku'] === '' && $data['name'] === '') {
                continue; // baris kosong
            }

            $existing = $data['sku'] !== '' ? Product::withTrashed()->where('sku', $data['sku'])->first() : null;
            $validator = Validator::make($data, [
                'sku' => ['required', 'max:64', 'regex:/^[A-Z0-9\-_.]+$/'],
                'name' => ['required', 'max:191'],
                'barcode' => ['nullable', 'max:64', Rule::unique('products', 'barcode')->ignore($existing?->id)],
                'purchase_price' => ['integer', 'min:0'],
                'selling_price' => ['integer', 'min:0'],
                'stock' => ['integer', 'min:0'],
                'min_stock' => ['integer', 'min:0'],
            ], [], ['sku' => 'SKU', 'name' => 'nama', 'purchase_price' => 'harga beli', 'selling_price' => 'harga jual', 'stock' => 'stok', 'min_stock' => 'stok minimum']);

            if ($validator->fails()) {
                $this->errors[] = ['row' => $line, 'errors' => $validator->errors()->all()];

                continue;
            }

            $keepCost = ! Gate::allows('products.view-cost') || ! $row->has('harga_beli');
            DB::transaction(function () use ($data, $existing, &$categories, &$units, $stock, $keepCost) {
                $categoryId = null;
                if ($data['category'] !== '') {
                    $key = mb_strtolower($data['category']);
                    $categoryId = $categories[$key] ??= Category::create(['name' => $data['category'], 'slug' => Str::slug($data['category']).'-'.Str::lower(Str::random(4))])->id;
                }
                $unitId = null;
                if ($data['unit'] !== '') {
                    $key = mb_strtolower($data['unit']);
                    $unitId = $units[$key] ??= Unit::create(['name' => $data['unit'], 'abbreviation' => Str::limit($data['unit'], 10, '')])->id;
                }

                $attributes = [
                    'barcode' => $data['barcode'],
                    'name' => $data['name'],
                    'variant_name' => $data['variant_name'],
                    'category_id' => $categoryId,
                    'unit_id' => $unitId,
                    'purchase_price' => $data['purchase_price'],
                    'selling_price' => $data['selling_price'],
                    'min_stock' => $data['min_stock'],
                    'is_active' => $data['is_active'],
                ];

                if ($keepCost) {
                    // Tanpa izin lihat harga beli / kolom harga_beli tidak ada: harga beli lama dipertahankan.
                    if ($existing) {
                        unset($attributes['purchase_price']);
                    } else {
                        $attributes['purchase_price'] = 0;
                    }
                }

                if ($existing) {
                    if ($existing->trashed()) {
                        $existing->restore();
                    }
                    $existing->update($attributes);
                    $this->updated++;
                } else {
                    $product = Product::create($attributes + ['sku' => $data['sku'], 'stock' => 0]);
                    if ($data['stock'] > 0) {
                        $stock->move($product, $data['stock'], StockMovementType::Initial, null, 'Stok awal (import)');
                    }
                    $this->created++;
                }
            });
        }
    }

    private function number(mixed $value): int
    {
        if (is_numeric($value)) {
            return (int) round((float) $value);
        }
        $clean = preg_replace('/[^0-9\-]/', '', (string) $value);

        return $clean === '' || $clean === '-' ? 0 : (int) $clean;
    }
}
