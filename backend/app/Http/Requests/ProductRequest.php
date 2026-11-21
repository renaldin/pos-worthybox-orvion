<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class ProductRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    protected function prepareForValidation(): void
    {
        $this->merge([
            'barcode' => $this->filled('barcode') ? trim((string) $this->barcode) : null,
            'sku' => $this->filled('sku') ? strtoupper(trim((string) $this->sku)) : null,
            'is_active' => $this->boolean('is_active', true),
        ]);
    }

    public function rules(): array
    {
        $id = $this->route('product')?->id;
        $creating = $this->isMethod('post');

        return [
            'name' => ['required', 'string', 'max:191'],
            'variant_name' => ['nullable', 'string', 'max:100'],
            'parent_id' => ['nullable', 'integer', Rule::exists('products', 'id')->whereNull('deleted_at')->whereNull('parent_id'), Rule::notIn([$id])],
            'sku' => [$creating ? 'nullable' : 'required', 'string', 'max:64', 'regex:/^[A-Z0-9\-_.]+$/', Rule::unique('products', 'sku')->ignore($id)],
            'barcode' => ['nullable', 'string', 'max:64', Rule::unique('products', 'barcode')->ignore($id)],
            'category_id' => ['nullable', 'integer', Rule::exists('categories', 'id')->whereNull('deleted_at')],
            'unit_id' => ['nullable', 'integer', Rule::exists('units', 'id')->whereNull('deleted_at')],
            'description' => ['nullable', 'string', 'max:2000'],
            // Tanpa izin lihat harga beli: field diabaikan (tidak bisa diubah/di-nol-kan).
            'purchase_price' => [$this->user()?->can('products.view-cost') ? 'required' : 'exclude', 'integer', 'min:0', 'max:999999999999'],
            'selling_price' => ['required', 'integer', 'min:0', 'max:999999999999'],
            'stock' => [$creating ? 'nullable' : 'prohibited', 'integer', 'min:0'],
            'min_stock' => ['nullable', 'integer', 'min:0'],
            'is_active' => ['boolean'],
            'image' => ['nullable', 'image', 'mimes:jpg,jpeg,png,webp', 'max:2048'],
        ];
    }

    public function messages(): array
    {
        return [
            'stock.prohibited' => 'Stok tidak dapat diubah dari form produk. Gunakan menu Penyesuaian Stok.',
            'sku.regex' => 'SKU hanya boleh berisi huruf, angka, strip, titik, dan garis bawah.',
            'parent_id.exists' => 'Produk induk tidak valid (tidak boleh varian dari varian).',
        ];
    }
}
