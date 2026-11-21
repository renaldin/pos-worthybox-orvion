<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\MorphTo;

class IngredientMovement extends Model
{
    public const UPDATED_AT = null;

    public const TYPES = [
        'initial' => 'Stok Awal',
        'in' => 'Stok Masuk',
        'out' => 'Stok Keluar',
        'adjustment' => 'Penyesuaian',
        'production' => 'Produksi',
        'price' => 'Ubah Harga',
    ];

    protected $fillable = ['ingredient_id', 'type', 'qty', 'stock_before', 'stock_after', 'cost_per_unit', 'reference_type', 'reference_id', 'user_id', 'note'];

    protected $casts = ['qty' => 'float', 'stock_before' => 'float', 'stock_after' => 'float', 'cost_per_unit' => 'float', 'created_at' => 'datetime'];

    public function ingredient(): BelongsTo
    {
        return $this->belongsTo(Ingredient::class)->withTrashed();
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class)->withTrashed();
    }

    public function reference(): MorphTo
    {
        return $this->morphTo();
    }
}
