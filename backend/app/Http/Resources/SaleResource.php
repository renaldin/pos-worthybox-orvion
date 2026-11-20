<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** @mixin \App\Models\Sale */
class SaleResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'invoice_number' => $this->invoice_number,
            'sold_at' => $this->sold_at?->toIso8601String(),
            'status' => $this->status->value,
            'status_label' => $this->status->label(),
            'user' => $this->whenLoaded('user', fn () => ['id' => $this->user?->id, 'name' => $this->user?->name]),
            'customer' => $this->whenLoaded('customer', fn () => $this->customer ? ['id' => $this->customer->id, 'name' => $this->customer->name, 'phone' => $this->customer->phone] : null),
            'shift_id' => $this->shift_id,
            'subtotal' => $this->subtotal,
            'item_discount_total' => $this->item_discount_total,
            'discount_type' => $this->discount_type,
            'discount_value' => $this->discount_value,
            'discount_amount' => $this->discount_amount,
            'tax_rate' => $this->tax_rate,
            'tax_inclusive' => $this->tax_inclusive,
            'tax_amount' => $this->tax_amount,
            'grand_total' => $this->grand_total,
            'paid_amount' => $this->paid_amount,
            'change_amount' => $this->change_amount,
            'refunded_amount' => $this->refunded_amount,
            'note' => $this->note,
            'payment_methods' => $this->whenLoaded('payments', fn () => $this->payments->map(fn ($p) => $p->method->label())->unique()->values()),
            'items' => $this->whenLoaded('items', fn () => $this->items->map(fn ($i) => [
                'id' => $i->id,
                'product_id' => $i->product_id,
                'product_name' => $i->product_name,
                'sku' => $i->sku,
                'qty' => $i->qty,
                'returned_qty' => $i->returned_qty,
                'unit_price' => $i->unit_price,
                'discount_type' => $i->discount_type,
                'discount_value' => $i->discount_value,
                'discount_amount' => $i->discount_amount,
                'subtotal' => $i->subtotal,
                'note' => $i->note,
            ])),
            'payments' => $this->whenLoaded('payments', fn () => $this->payments->map(fn ($p) => [
                'id' => $p->id,
                'method' => $p->method->value,
                'method_label' => $p->method->label(),
                'amount' => $p->amount,
                'reference' => $p->reference,
            ])),
            'returns' => SaleReturnResource::collection($this->whenLoaded('returns')),
            'voided_at' => $this->voided_at?->toIso8601String(),
            'void_reason' => $this->void_reason,
            'voider' => $this->whenLoaded('voider', fn () => $this->voider ? ['id' => $this->voider->id, 'name' => $this->voider->name] : null),
        ];
    }
}
