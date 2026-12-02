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

    protected function prepareForValidation(): void
    {
        $this->merge([
            'base_unit_id' => $this->filled('base_unit_id') ? (int) $this->input('base_unit_id') : null,
            'name' => is_string($this->name) ? trim($this->name) : $this->name,
            'abbreviation' => is_string($this->abbreviation) ? trim($this->abbreviation) : $this->abbreviation,
        ]);
    }

    public function rules(): array
    {
        $id = $this->route('unit')?->id;

        return [
            'name' => ['required', 'string', 'max:50', Rule::unique('units', 'name')->ignore($id)->whereNull('deleted_at')],
            'abbreviation' => ['required', 'string', 'max:20', Rule::unique('units', 'abbreviation')->ignore($id)->whereNull('deleted_at')],
            // Turunan hanya boleh mengacu ke satuan DASAR (1 tingkat), bukan dirinya sendiri
            'base_unit_id' => ['nullable', 'integer', Rule::exists('units', 'id')->whereNull('deleted_at')->whereNull('base_unit_id'), Rule::notIn(array_filter([$id]))],
            'factor' => ['required_with:base_unit_id', 'nullable', 'numeric', 'gt:0', 'max:9999999'],
        ];
    }

    public function attributes(): array
    {
        return ['name' => 'nama satuan', 'abbreviation' => 'singkatan', 'base_unit_id' => 'satuan dasar', 'factor' => 'nilai konversi'];
    }

    public function messages(): array
    {
        return [
            'base_unit_id.exists' => 'Satuan dasar harus satuan yang bukan turunan (mis. Gram, Mililiter, Pcs).',
            'base_unit_id.not_in' => 'Satuan tidak boleh menjadi turunan dari dirinya sendiri.',
            'factor.required_with' => 'Isi nilai konversi, mis. 1 Kilogram = 1000 Gram.',
        ];
    }

    /** Data siap simpan: satuan dasar selalu factor 1. */
    public function unitData(): array
    {
        $data = $this->validated();
        $data['factor'] = $data['base_unit_id'] ? (float) $data['factor'] : 1;

        return $data;
    }
}
