<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class DocumentSequence extends Model
{
    protected $fillable = ['prefix', 'date', 'last_number'];

    protected $casts = ['date' => 'date'];
}
