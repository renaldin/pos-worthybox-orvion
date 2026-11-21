<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** Snapshot setiap perubahan resep agar resep tidak pernah hilang. */
class RecipeLog extends Model
{
    public const UPDATED_AT = null;

    public const ACTIONS = [
        'created' => 'Dibuat',
        'updated' => 'Diubah',
        'restored' => 'Dipulihkan',
        'deleted' => 'Dihapus',
    ];

    protected $fillable = ['product_id', 'version', 'action', 'snapshot', 'total_cost', 'unit_cost', 'note', 'user_id'];

    protected $casts = ['snapshot' => 'array', 'version' => 'integer', 'total_cost' => 'integer', 'unit_cost' => 'integer', 'created_at' => 'datetime'];

    public function product(): BelongsTo
    {
        return $this->belongsTo(Product::class)->withTrashed();
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class)->withTrashed();
    }
}
