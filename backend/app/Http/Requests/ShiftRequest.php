<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class ShiftRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        $closing = $this->routeIs('*.close');

        return [
            'opening_cash' => [$closing ? 'prohibited' : 'required', 'integer', 'min:0'],
            'actual_cash' => [$closing ? 'required' : 'prohibited', 'integer', 'min:0'],
            'notes' => ['nullable', 'string', 'max:255'],
        ];
    }

    public function attributes(): array
    {
        return ['opening_cash' => 'modal awal', 'actual_cash' => 'uang fisik'];
    }
}
