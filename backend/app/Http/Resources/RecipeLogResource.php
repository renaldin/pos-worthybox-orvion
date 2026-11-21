<?php

namespace App\Http\Resources;

use App\Models\RecipeLog;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** @mixin \App\Models\RecipeLog */
class RecipeLogResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'product_id' => $this->product_id,
            'product' => $this->whenLoaded('product', fn () => $this->product ? ['id' => $this->product->id, 'name' => $this->product->display_name, 'sku' => $this->product->sku] : null),
            'version' => $this->version,
            'action' => $this->action,
            'action_label' => RecipeLog::ACTIONS[$this->action] ?? $this->action,
            'snapshot' => $this->snapshot,
            'total_cost' => $this->total_cost,
            'unit_cost' => $this->unit_cost,
            'note' => $this->note,
            'user' => $this->whenLoaded('user', fn () => $this->user ? ['id' => $this->user->id, 'name' => $this->user->name] : null),
            'created_at' => $this->created_at?->toIso8601String(),
        ];
    }
}
