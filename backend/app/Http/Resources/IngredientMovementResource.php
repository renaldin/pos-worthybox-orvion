<?php

namespace App\Http\Resources;

use App\Models\IngredientMovement;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** @mixin \App\Models\IngredientMovement */
class IngredientMovementResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'type' => $this->type,
            'type_label' => IngredientMovement::TYPES[$this->type] ?? $this->type,
            'qty' => $this->qty,
            'stock_before' => $this->stock_before,
            'stock_after' => $this->stock_after,
            'cost_per_unit' => $this->cost_per_unit,
            'note' => $this->note,
            'user' => $this->whenLoaded('user', fn () => $this->user ? ['id' => $this->user->id, 'name' => $this->user->name] : null),
            'created_at' => $this->created_at?->toIso8601String(),
        ];
    }
}
