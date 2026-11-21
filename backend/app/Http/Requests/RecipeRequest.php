<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class RecipeRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'yield_qty' => ['required', 'integer', 'min:1', 'max:100000'],
            'notes' => ['nullable', 'string', 'max:2000'],
            'log_note' => ['nullable', 'string', 'max:255'],
            'items' => ['required', 'array', 'min:1', 'max:100'],
            'items.*.ingredient_id' => ['required', 'integer', 'distinct', Rule::exists('ingredients', 'id')->whereNull('deleted_at')],
            'items.*.qty' => ['required', 'numeric', 'gt:0', 'max:99999999'],
        ];
    }

    public function attributes(): array
    {
        return [
            'yield_qty' => 'hasil per resep',
            'items' => 'komposisi',
            'items.*.ingredient_id' => 'bahan',
            'items.*.qty' => 'jumlah bahan',
        ];
    }

    public function messages(): array
    {
        return [
            'items.required' => 'Tambahkan minimal satu bahan ke komposisi.',
            'items.*.ingredient_id.distinct' => 'Bahan yang sama tercantum lebih dari sekali.',
        ];
    }
}
