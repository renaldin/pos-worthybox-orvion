<?php

namespace App\Http\Requests;

use App\Models\Ingredient;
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
            'base_unit' => ['required', Rule::in(array_keys(Ingredient::UNITS))],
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
            'base_unit' => 'satuan',
            'package_qty' => 'isi kemasan',
            'package_price' => 'harga kemasan',
            'stock' => 'stok',
            'min_stock' => 'stok minimum',
        ];
    }

    public function messages(): array
    {
        return ['stock.prohibited' => 'Stok bahan tidak dapat diubah dari form ini. Gunakan tombol Ubah Stok.'];
    }
}
