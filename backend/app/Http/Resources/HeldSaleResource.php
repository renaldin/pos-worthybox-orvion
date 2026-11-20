<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** @mixin \App\Models\HeldSale */
class HeldSaleResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        $cart = $this->cart ?? [];

        return [
            'id' => $this->id,
            'label' => $this->label,
            'customer' => $this->whenLoaded('customer', fn () => $this->customer ? ['id' => $this->customer->id, 'name' => $this->customer->name, 'phone' => $this->customer->phone] : null),
            'cart' => $cart,
            'items_count' => count($cart['items'] ?? []),
            'created_at' => $this->created_at?->toIso8601String(),
        ];
    }
}
