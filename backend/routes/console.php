<?php

use Illuminate\Support\Facades\Schedule;

/*
|--------------------------------------------------------------------------
| Scheduler — dijalankan oleh Cron Jobs cPanel setiap menit:
|   * * * * * /usr/local/bin/php /home/USER/pos-backend/artisan schedule:run >> /dev/null 2>&1
|--------------------------------------------------------------------------
*/

// Hapus token login yang sudah kedaluwarsa
Schedule::command('sanctum:prune-expired --hours=24')->daily();

// Proses antrean (jika QUEUE_CONNECTION=database) tanpa worker permanen
Schedule::command('queue:work --stop-when-empty --max-time=50')
    ->everyMinute()
    ->withoutOverlapping()
    ->when(fn () => config('queue.default') === 'database');

// Bersihkan log aktivitas lebih dari 1 tahun
Schedule::call(fn () => \App\Models\ActivityLog::where('created_at', '<', now()->subYear())->delete())->weekly();
