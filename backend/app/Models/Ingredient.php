<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;

/**
 * Data Komposisi (bahan baku). Jumlah & stok dalam SATUAN DASAR bahan (unit_id, mis. Gram).
 * cost_per_unit = package_price / package_qty (harga per satuan dasar, mis. per gram).
 * base_unit = salinan singkatan satuan dasar (untuk tampilan & snapshot log), diisi otomatis.
 */
class Ingredient extends Model
{
    use SoftDeletes;

    protected $fillable = ['name', 'unit_id', 'base_unit', 'package_qty', 'package_price', 'cost_per_unit', 'stock', 'min_stock', 'supplier_id', 'notes', 'is_active'];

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
            if ($i->isDirty('unit_id') || ! $i->base_unit) {
                $i->base_unit = Unit::withTrashed()->whereKey($i->unit_id)->value('abbreviation') ?? $i->base_unit;
            }
            $i->cost_per_unit = $i->package_qty > 0 ? round($i->package_price / $i->package_qty, 4) : 0;
        });
    }

    public function unit(): BelongsTo
    {
        return $this->belongsTo(Unit::class)->withTrashed();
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
