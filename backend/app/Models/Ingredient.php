<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;

/**
 * Data Komposisi (bahan baku). Jumlah & stok dalam satuan dasar (gr/ml/pcs).
 * cost_per_unit = package_price / package_qty (harga per gram / ml / pcs).
 */
class Ingredient extends Model
{
    use SoftDeletes;

    /** Satuan dasar → label & satuan besar untuk tampilan (faktor konversi). */
    public const UNITS = [
        'gr' => ['label' => 'gram', 'big' => 'kg', 'factor' => 1000],
        'ml' => ['label' => 'mililiter', 'big' => 'liter', 'factor' => 1000],
        'pcs' => ['label' => 'pcs', 'big' => null, 'factor' => 1],
    ];

    protected $fillable = ['name', 'base_unit', 'package_qty', 'package_price', 'cost_per_unit', 'stock', 'min_stock', 'supplier_id', 'notes', 'is_active'];

    protected $casts = [
        'package_qty' => 'float',
        'package_price' => 'integer',
        'cost_per_unit' => 'float',
        'stock' => 'float',
        'min_stock' => 'float',
        'is_active' => 'boolean',
    ];

    protected static function booted(): void
    {
        static::saving(function (Ingredient $i) {
            $i->cost_per_unit = $i->package_qty > 0 ? round($i->package_price / $i->package_qty, 4) : 0;
        });
    }

    public function supplier(): BelongsTo
    {
        return $this->belongsTo(Supplier::class)->withTrashed();
    }

    public function movements(): HasMany
    {
        return $this->hasMany(IngredientMovement::class);
    }

    public function recipeItems(): HasMany
    {
        return $this->hasMany(RecipeItem::class);
    }

    public function scopeSearch(Builder $q, ?string $term): Builder
    {
        return $term ? $q->where('name', 'like', "%{$term}%") : $q;
    }

    public function scopeLowStock(Builder $q): Builder
    {
        return $q->whereColumn('stock', '<=', 'min_stock');
    }
}
