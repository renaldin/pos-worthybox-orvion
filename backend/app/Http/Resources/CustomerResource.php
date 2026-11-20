<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** @mixin \App\Models\Customer */
class CustomerResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'code' => $this->code,
            'name' => $this->name,
            'phone' => $this->phone,
            'email' => $this->email,
            'address' => $this->address,
            'notes' => $this->notes,
            'sales_count' => $this->whenCounted('sales'),
            'sales_sum_grand_total' => $this->when(isset($this->sales_sum_grand_total), fn () => (int) $this->sales_sum_grand_total),
            'created_at' => $this->created_at?->toIso8601String(),
        ];
    }
}
