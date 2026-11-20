<?php

use Illuminate\Support\Facades\Route;

Route::get('/', fn () => response()->json([
    'app' => config('app.name'),
    'message' => 'POS API berjalan. Gunakan endpoint /api/v1.',
]));
