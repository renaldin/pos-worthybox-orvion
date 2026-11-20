<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** @mixin \App\Models\StockAdjustment */
class StockAdjustmentResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'number' => $this->number,
            'type' => $this->type,
            'type_label' => $this->type === 'opname' ? 'Stock Opname' : 'Penyesuaian',
            'reason' => $this->reason,
            'note' => $this->note,
            'adjusted_at' => $this->adjusted_at?->toIso8601String(),
            'user' => $this->whenLoaded('user', fn () => ['id' => $this->user?->id, 'name' => $this->user?->name]),
            'items_count' => $this->whenCounted('items'),
            'items' => $this->whenLoaded('items', fn () => $this->items->map(fn ($i) => [
                'id' => $i->id,
                'product_id' => $i->product_id,
                'product_name' => $i->product?->display_name,
                'sku' => $i->product?->sku,
                'system_qty' => $i->system_qty,
                'actual_qty' => $i->actual_qty,
                'difference' => $i->difference,
            ])),
        ];
    }
}
