<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** @mixin \App\Models\SaleReturn */
class SaleReturnResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'return_number' => $this->return_number,
            'sale' => $this->whenLoaded('sale', fn () => ['id' => $this->sale->id, 'invoice_number' => $this->sale->invoice_number]),
            'user' => $this->whenLoaded('user', fn () => ['id' => $this->user?->id, 'name' => $this->user?->name]),
            'reason' => $this->reason,
            'total_refund' => $this->total_refund,
            'refund_method' => $this->refund_method,
            'returned_at' => $this->returned_at?->toIso8601String(),
            'items' => $this->whenLoaded('items', fn () => $this->items->map(fn ($i) => [
                'id' => $i->id,
                'sale_item_id' => $i->sale_item_id,
                'product_id' => $i->product_id,
                'product_name' => $i->relationLoaded('saleItem') ? $i->saleItem?->product_name : null,
                'qty' => $i->qty,
                'unit_price' => $i->unit_price,
                'subtotal' => $i->subtotal,
            ])),
        ];
    }
}
