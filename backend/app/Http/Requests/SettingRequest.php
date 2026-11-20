<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class SettingRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'store_name' => ['sometimes', 'required', 'string', 'max:100'],
            'store_address' => ['sometimes', 'nullable', 'string', 'max:255'],
            'store_phone' => ['sometimes', 'nullable', 'string', 'max:30'],
            'store_email' => ['sometimes', 'nullable', 'email', 'max:150'],
            'tax_enabled' => ['sometimes', 'boolean'],
            'tax_name' => ['sometimes', 'required', 'string', 'max:20'],
            'tax_rate' => ['sometimes', 'numeric', 'min:0', 'max:100'],
            'tax_inclusive' => ['sometimes', 'boolean'],
            'receipt_header' => ['sometimes', 'nullable', 'string', 'max:255'],
            'receipt_footer' => ['sometimes', 'nullable', 'string', 'max:500'],
            'receipt_paper' => ['sometimes', Rule::in(['58', '80'])],
            'receipt_show_logo' => ['sometimes', 'boolean'],
            'invoice_prefix' => ['sometimes', 'required', 'string', 'max:10', 'regex:/^[A-Z0-9]+$/'],
            'low_stock_alert' => ['sometimes', 'boolean'],
        ];
    }

    public function messages(): array
    {
        return ['invoice_prefix.regex' => 'Prefix invoice hanya boleh huruf kapital dan angka tanpa spasi.'];
    }
}
