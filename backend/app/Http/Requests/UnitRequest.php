<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class UnitRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        $id = $this->route('unit')?->id;

        return [
            'name' => ['required', 'string', 'max:50', Rule::unique('units', 'name')->ignore($id)->whereNull('deleted_at')],
            'abbreviation' => ['required', 'string', 'max:20'],
        ];
    }
}
