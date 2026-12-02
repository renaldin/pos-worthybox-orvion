<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** @mixin \App\Models\Ingredient */
class IngredientResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'name' => $this->name,
            'unit_id' => $this->unit_id,
            'base_unit' => $this->base_unit,
            'unit_label' => $this->unit?->name ?? $this->base_unit,
            'unit' => $this->whenLoaded('unit', fn () => $this->unit ? ['id' => $this->unit->id, 'name' => $this->unit->name, 'abbreviation' => $this->unit->abbreviation] : null),
            // Pilihan satuan input: satuan dasar + turunannya (mis. gr, kg, ons) dari master Satuan
            'display_units' => $this->whenLoaded('unit', fn () => $this->unit ? $this->unit->conversionOptions() : []),
            'package_qty' => $this->package_qty,
            'package_price' => $this->package_price,
            'cost_per_unit' => $this->cost_per_unit,
            'stock' => $this->stock,
            'min_stock' => $this->min_stock,
            'stock_value' => (int) round(max(0, $this->stock) * $this->cost_per_unit),
            'is_low_stock' => $this->stock <= $this->min_stock,
            'supplier_id' => $this->supplier_id,
            'supplier' => $this->whenLoaded('supplier', fn () => $this->supplier ? ['id' => $this->supplier->id, 'name' => $this->supplier->name] : null),
            'notes' => $this->notes,
            'is_active' => $this->is_active,
            'recipes_count' => $this->whenCounted('recipeItems'),
            'created_at' => $this->created_at?->toIso8601String(),
            'updated_at' => $this->updated_at?->toIso8601String(),
        ];
    }
}
