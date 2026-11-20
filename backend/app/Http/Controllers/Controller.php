<?php

namespace App\Http\Controllers;

use Illuminate\Contracts\Database\Eloquent\Builder;
use Illuminate\Foundation\Auth\Access\AuthorizesRequests;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;

abstract class Controller
{
    use AuthorizesRequests;

    /** Jumlah data per halaman dari ?per_page= (dibatasi 5..100). */
    protected function perPage(Request $request, int $default = 15): int
    {
        return max(5, min(100, (int) $request->integer('per_page', $default)));
    }

    /**
     * Sorting server-side aman: hanya kolom yang diizinkan.
     * Format: ?sort=name&direction=asc
     */
    protected function applySort(Builder $query, Request $request, array $allowed, string $default = 'created_at', string $defaultDir = 'desc'): Builder
    {
        $sort = in_array($request->query('sort'), $allowed, true) ? $request->query('sort') : $default;
        $dir = strtolower((string) $request->query('direction', $defaultDir)) === 'asc' ? 'asc' : 'desc';

        return $query->orderBy($sort, $dir);
    }

    /** Rentang tanggal dari ?from=&to= (default: awal bulan ini s/d hari ini). */
    protected function dateRange(Request $request): array
    {
        $from = $request->filled('from') ? Carbon::parse($request->query('from'))->startOfDay() : now()->startOfMonth();
        $to = $request->filled('to') ? Carbon::parse($request->query('to'))->endOfDay() : now()->endOfDay();
        if ($from->gt($to)) {
            [$from, $to] = [$to->copy()->startOfDay(), $from->copy()->endOfDay()];
        }

        return [$from, $to];
    }
}
