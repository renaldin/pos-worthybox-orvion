<?php

namespace App\Http\Requests;

use App\Enums\PaymentMethod;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class ReturnRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'reason' => ['required', 'string', 'min:5', 'max:255'],
            'refund_method' => ['required', Rule::in(PaymentMethod::values())],
            'items' => ['required', 'array', 'min:1'],
            'items.*.sale_item_id' => ['required', 'integer', 'distinct'],
            'items.*.qty' => ['required', 'integer', 'min:0'],
        ];
    }

    public function attributes(): array
    {
        return ['reason' => 'alasan', 'refund_method' => 'metode pengembalian dana', 'items' => 'item retur'];
    }
}
