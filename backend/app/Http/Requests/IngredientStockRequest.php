<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class IngredientStockRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'mode' => ['required', 'in:in,out,set'],
            'qty' => ['required', 'numeric', 'min:0', 'max:99999999'],
            'note' => ['nullable', 'string', 'max:255'],
            'package_price' => ['nullable', 'integer', 'min:0', 'max:999999999999'],
            'package_qty' => ['nullable', 'numeric', 'gt:0', 'max:99999999'],
        ];
    }

    public function attributes(): array
    {
        return ['qty' => 'jumlah', 'mode' => 'jenis', 'package_price' => 'harga kemasan', 'package_qty' => 'isi kemasan'];
    }
}
