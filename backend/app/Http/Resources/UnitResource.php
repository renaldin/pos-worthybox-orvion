<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** @mixin \App\Models\Unit */
class UnitResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'name' => $this->name,
            'abbreviation' => $this->abbreviation,
            'base_unit_id' => $this->base_unit_id,
            'factor' => (float) $this->factor,
            'is_base' => $this->base_unit_id === null,
            'base' => $this->whenLoaded('base', fn () => $this->base ? ['id' => $this->base->id, 'name' => $this->base->name, 'abbreviation' => $this->base->abbreviation] : null),
            'products_count' => $this->whenCounted('products'),
            'ingredients_count' => $this->whenCounted('ingredients'),
            'derived_count' => $this->whenCounted('derived'),
            'created_at' => $this->created_at?->toIso8601String(),
        ];
    }
}
