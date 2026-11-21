<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** @mixin \App\Models\Production */
class ProductionResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'number' => $this->number,
            'product' => $this->whenLoaded('product', fn () => $this->product ? ['id' => $this->product->id, 'name' => $this->product->display_name, 'sku' => $this->product->sku] : null),
            'recipe_version' => $this->recipe_version,
            'qty' => $this->qty,
            'total_cost' => $this->total_cost,
            'unit_cost' => $this->unit_cost,
            'snapshot' => $this->snapshot,
            'note' => $this->note,
            'user' => $this->whenLoaded('user', fn () => $this->user ? ['id' => $this->user->id, 'name' => $this->user->name] : null),
            'produced_at' => $this->produced_at?->toIso8601String(),
        ];
    }
}
