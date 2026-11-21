<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class Production extends Model
{
    protected $fillable = ['number', 'product_id', 'recipe_version', 'qty', 'total_cost', 'unit_cost', 'snapshot', 'note', 'user_id', 'produced_at'];

    protected $casts = ['snapshot' => 'array', 'qty' => 'integer', 'total_cost' => 'integer', 'unit_cost' => 'integer', 'recipe_version' => 'integer', 'produced_at' => 'datetime'];

    public function product(): BelongsTo
    {
        return $this->belongsTo(Product::class)->withTrashed();
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class)->withTrashed();
    }
}
