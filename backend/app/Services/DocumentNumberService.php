<?php

namespace App\Services;

use App\Models\DocumentSequence;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;

/**
 * Generator nomor dokumen unik berformat PREFIX-YYYYMMDD-0001.
 * WAJIB dipanggil di dalam DB::transaction() — baris sequence dikunci (SELECT ... FOR UPDATE)
 * sehingga dua kasir yang checkout bersamaan tidak mendapat nomor yang sama.
 */
class DocumentNumberService
{
    public function next(string $prefix, ?Carbon $date = null): string
    {
        $date ??= now();
        $day = $date->toDateString();

        // Pastikan baris ada (aman terhadap race karena unique index prefix+date).
        DB::table('document_sequences')->insertOrIgnore([
            'prefix' => $prefix,
            'date' => $day,
            'last_number' => 0,
            'created_at' => now(),
            'updated_at' => now(),
        ]);

        $seq = DocumentSequence::where('prefix', $prefix)->whereDate('date', $day)->lockForUpdate()->firstOrFail();
        $seq->increment('last_number');

        return sprintf('%s-%s-%04d', $prefix, $date->format('Ymd'), $seq->last_number);
    }
}
