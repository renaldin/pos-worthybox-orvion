<?php

namespace App\Http\Requests;

use App\Enums\PaymentMethod;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class CheckoutRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'customer_id' => ['nullable', 'integer', Rule::exists('customers', 'id')->whereNull('deleted_at')],
            'held_sale_id' => ['nullable', 'integer'],
            'note' => ['nullable', 'string', 'max:255'],
            'discount_type' => ['nullable', Rule::in(['percent', 'nominal'])],
            'discount_value' => ['nullable', 'integer', 'min:0', Rule::when($this->input('discount_type') === 'percent', ['max:100'])],
            'items' => ['required', 'array', 'min:1', 'max:200'],
            'items.*.product_id' => ['required', 'integer', 'distinct', 'exists:products,id'],
            'items.*.qty' => ['required', 'integer', 'min:1', 'max:100000'],
            'items.*.discount_type' => ['nullable', Rule::in(['percent', 'nominal'])],
            'items.*.discount_value' => ['nullable', 'integer', 'min:0'],
            'items.*.note' => ['nullable', 'string', 'max:255'],
            'payments' => ['required', 'array', 'min:1', 'max:4'],
            'payments.*.method' => ['required', Rule::in(PaymentMethod::values())],
            'payments.*.amount' => ['required', 'integer', 'min:0'],
            'payments.*.reference' => ['nullable', 'string', 'max:100'],
        ];
    }

    public function attributes(): array
    {
        return [
            'items' => 'keranjang',
            'items.*.product_id' => 'produk',
            'items.*.qty' => 'qty',
            'payments' => 'pembayaran',
            'payments.*.method' => 'metode pembayaran',
            'payments.*.amount' => 'nominal pembayaran',
        ];
    }

    public function messages(): array
    {
        return [
            'items.required' => 'Keranjang masih kosong.',
            'items.*.product_id.distinct' => 'Produk yang sama tidak boleh muncul dua kali di keranjang.',
        ];
    }
}
