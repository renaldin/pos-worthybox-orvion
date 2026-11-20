<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class SaleItem extends Model
{
    protected $fillable = [
        'sale_id', 'product_id', 'product_name', 'sku', 'qty', 'unit_price', 'cost_price',
        'discount_type', 'discount_value', 'discount_amount', 'subtotal', 'note', 'returned_qty',
    ];

    protected $casts = [
        'qty' => 'integer',
        'unit_price' => 'integer',
        'cost_price' => 'integer',
        'discount_value' => 'integer',
        'discount_amount' => 'integer',
        'subtotal' => 'integer',
        'returned_qty' => 'integer',
    ];

    public function sale(): BelongsTo
    {
        return $this->belongsTo(Sale::class);
    }

    public function product(): BelongsTo
    {
        return $this->belongsTo(Product::class)->withTrashed();
    }
}
