<?php

namespace App\Models;

use App\Enums\SaleStatus;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Sale extends Model
{
    protected $fillable = [
        'invoice_number', 'user_id', 'shift_id', 'customer_id', 'subtotal', 'item_discount_total',
        'discount_type', 'discount_value', 'discount_amount', 'tax_rate', 'tax_inclusive', 'tax_amount',
        'grand_total', 'cost_total', 'paid_amount', 'change_amount', 'refunded_amount', 'status', 'note',
        'sold_at', 'voided_by', 'voided_at', 'void_reason',
    ];

    protected $casts = [
        'status' => SaleStatus::class,
        'sold_at' => 'datetime',
        'voided_at' => 'datetime',
        'tax_rate' => 'float',
        'tax_inclusive' => 'boolean',
        'subtotal' => 'integer',
        'item_discount_total' => 'integer',
        'discount_value' => 'integer',
        'discount_amount' => 'integer',
        'tax_amount' => 'integer',
        'grand_total' => 'integer',
        'cost_total' => 'integer',
        'paid_amount' => 'integer',
        'change_amount' => 'integer',
        'refunded_amount' => 'integer',
    ];

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class)->withTrashed();
    }

    public function shift(): BelongsTo
    {
        return $this->belongsTo(Shift::class);
    }

    public function customer(): BelongsTo
    {
        return $this->belongsTo(Customer::class)->withTrashed();
    }

    public function voider(): BelongsTo
    {
        return $this->belongsTo(User::class, 'voided_by')->withTrashed();
    }

    public function items(): HasMany
    {
        return $this->hasMany(SaleItem::class);
    }

    public function payments(): HasMany
    {
        return $this->hasMany(SalePayment::class);
    }

    public function returns(): HasMany
    {
        return $this->hasMany(SaleReturn::class);
    }
}
