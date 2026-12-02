<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class IngredientRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    protected function prepareForValidation(): void
    {
        $this->merge(['is_active' => $this->boolean('is_active', true)]);
    }

    public function rules(): array
    {
        $creating = $this->isMethod('post');

        return [
            'name' => ['required', 'string', 'max:150'],
            // Satuan dasar dari master Satuan (bukan turunan), mis. Gram / Mililiter / Pcs
            'unit_id' => ['required', 'integer', Rule::exists('units', 'id')->whereNull('deleted_at')->whereNull('base_unit_id')],
            'package_qty' => ['required', 'numeric', 'gt:0', 'max:99999999'],
            'package_price' => ['required', 'integer', 'min:0', 'max:999999999999'],
            'stock' => [$creating ? 'nullable' : 'prohibited', 'numeric', 'min:0', 'max:99999999'],
            'min_stock' => ['nullable', 'numeric', 'min:0', 'max:99999999'],
            'supplier_id' => ['nullable', 'integer', Rule::exists('suppliers', 'id')->whereNull('deleted_at')],
            'notes' => ['nullable', 'string', 'max:255'],
            'is_active' => ['boolean'],
        ];
    }

    public function attributes(): array
    {
        return [
            'name' => 'nama bahan',
            'unit_id' => 'satuan dasar',
            'package_qty' => 'isi kemasan',
            'package_price' => 'harga kemasan',
            'stock' => 'stok',
            'min_stock' => 'stok minimum',
        ];
    }

    public function messages(): array
    {
        return [
            'stock.prohibited' => 'Stok bahan tidak dapat diubah dari form ini. Gunakan tombol Ubah Stok.',
            'unit_id.exists' => 'Pilih satuan dasar (mis. Gram, Mililiter, Pcs), bukan satuan turunan seperti Kilogram.',
        ];
    }
}
