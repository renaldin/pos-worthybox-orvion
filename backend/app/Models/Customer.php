<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;

class Customer extends Model
{
    use HasFactory, SoftDeletes;

    protected $fillable = ['code', 'name', 'phone', 'email', 'address', 'notes'];

    public function sales(): HasMany
    {
        return $this->hasMany(Sale::class);
    }

    protected static function booted(): void
    {
        static::creating(function (Customer $c) {
            if (! $c->code) {
                $next = (static::withTrashed()->max('id') ?? 0) + 1;
                $c->code = 'PLG-'.str_pad((string) $next, 5, '0', STR_PAD_LEFT);
            }
        });
    }
}
