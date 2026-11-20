<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class StockAdjustmentRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        $opname = $this->routeIs('*.opname*') || $this->input('type') === 'opname';

        return [
            'reason' => ['required', 'string', 'min:3', 'max:255'],
            'note' => ['nullable', 'string', 'max:255'],
            'items' => ['required', 'array', 'min:1', 'max:1000'],
            'items.*.product_id' => ['required', 'integer', 'distinct', Rule::exists('products', 'id')->whereNull('deleted_at')],
            'items.*.qty' => [$opname ? 'nullable' : 'required', 'integer', 'not_in:0'],
            'items.*.actual_qty' => [$opname ? 'required' : 'nullable', 'integer', 'min:0'],
        ];
    }

    public function attributes(): array
    {
        return ['reason' => 'alasan', 'items' => 'item', 'items.*.qty' => 'jumlah penyesuaian', 'items.*.actual_qty' => 'stok fisik', 'items.*.product_id' => 'produk'];
    }
}
