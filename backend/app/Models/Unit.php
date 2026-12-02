<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;
use Illuminate\Support\Collection;

/**
 * Master satuan untuk semua fitur.
 * - Satuan dasar  : base_unit_id = null, factor = 1 (mis. Gram, Mililiter, Pcs, Botol)
 * - Satuan turunan: base_unit_id = satuan dasar, factor = isi dalam satuan dasar (Kilogram = 1000 Gram)
 */
class Unit extends Model
{
    use SoftDeletes;

    protected $fillable = ['name', 'abbreviation', 'base_unit_id', 'factor'];

    protected $casts = ['factor' => 'float', 'base_unit_id' => 'integer'];

    public function products(): HasMany
    {
        return $this->hasMany(Product::class);
    }

    public function ingredients(): HasMany
    {
        return $this->hasMany(Ingredient::class);
    }

    public function base(): BelongsTo
    {
        return $this->belongsTo(Unit::class, 'base_unit_id')->withTrashed();
    }

    public function derived(): HasMany
    {
        return $this->hasMany(Unit::class, 'base_unit_id')->orderBy('factor');
    }

    public function isBase(): bool
    {
        return $this->base_unit_id === null;
    }

    /**
     * Pilihan satuan input untuk satuan dasar ini: dirinya (factor 1) + semua turunannya.
     *
     * @return Collection<int, array{id:int,name:string,abbreviation:string,factor:float}>
     */
    public function conversionOptions(): Collection
    {
        $derived = $this->relationLoaded('derived') ? $this->derived : $this->derived()->get();

        return collect([['id' => $this->id, 'name' => $this->name, 'abbreviation' => $this->abbreviation, 'factor' => 1.0]])
            ->concat($derived->map(fn (Unit $u) => ['id' => $u->id, 'name' => $u->name, 'abbreviation' => $u->abbreviation, 'factor' => (float) $u->factor]))
            ->values();
    }
}
