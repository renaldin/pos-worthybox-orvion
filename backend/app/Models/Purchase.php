<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Purchase extends Model
{
    protected $fillable = ['purchase_number', 'supplier_id', 'user_id', 'purchase_date', 'supplier_invoice', 'subtotal', 'discount', 'total', 'note'];

    protected $casts = ['purchase_date' => 'date', 'subtotal' => 'integer', 'discount' => 'integer', 'total' => 'integer'];

    public function supplier(): BelongsTo
    {
        return $this->belongsTo(Supplier::class)->withTrashed();
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class)->withTrashed();
    }

    public function items(): HasMany
    {
        return $this->hasMany(PurchaseItem::class);
    }
}
