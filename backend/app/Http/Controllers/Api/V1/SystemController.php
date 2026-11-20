<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Resources\ActivityLogResource;
use App\Models\ActivityLog;
use App\Models\User;
use App\Services\ActivityLogger;
use App\Services\DatabaseBackupService;
use App\Support\ApiResponse;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Symfony\Component\HttpFoundation\StreamedResponse;
use Throwable;

class SystemController extends Controller
{
    public function health(): JsonResponse
    {
        try {
            DB::connection()->getPdo();
            $db = true;
        } catch (Throwable) {
            $db = false;
        }

        return ApiResponse::success([
            'status' => $db ? 'ok' : 'degraded',
            'database' => $db,
            'time' => now()->toIso8601String(),
            'timezone' => config('app.timezone'),
        ]);
    }

    /**
     * Installer sekali pakai untuk hosting TANPA SSH.
     * Aktif hanya jika INSTALL_TOKEN diisi di .env dan dikirim di header X-Install-Token.
     * Setelah berhasil, KOSONGKAN INSTALL_TOKEN di .env.
     */
    public function install(Request $request): JsonResponse
    {
        $token = (string) config('app.install_token');
        if ($token === '' || ! hash_equals($token, (string) $request->header('X-Install-Token'))) {
            return ApiResponse::error('Data tidak ditemukan.', 404);
        }

        $output = [];
        Artisan::call('migrate', ['--force' => true]);
        $output[] = Artisan::output();

        $alreadySeeded = Schema::hasTable('users') && User::exists();
        if (! $alreadySeeded) {
            Artisan::call('db:seed', ['--force' => true, '--class' => $request->boolean('demo') ? 'DatabaseSeeder' : 'ProductionSeeder']);
            $output[] = Artisan::output();
        }
        Artisan::call('optimize:clear');

        return ApiResponse::success([
            'seeded' => ! $alreadySeeded,
            'output' => implode("\n", $output),
        ], 'Instalasi selesai. SEGERA kosongkan INSTALL_TOKEN di file .env!');
    }

    public function activityLogs(Request $request): JsonResponse
    {
        $query = $this->activityLogQuery($request)->with('user:id,name')
            ->orderByDesc('created_at')->orderByDesc('id');

        return ApiResponse::paginated($query->paginate($this->perPage($request, 20)), ActivityLogResource::class, 'Berhasil', [
            'actions' => collect(ActivityLogger::ACTIONS)->map(fn ($label, $value) => compact('value', 'label'))->values(),
            'total_all' => ActivityLog::query()->count(),
        ]);
    }

    /**
     * Export log aktivitas ke CSV (mengikuti filter yang sedang aktif).
     * Di-stream per 1.000 baris agar hemat memori walau log sangat banyak.
     * Pemisah ";" + BOM UTF-8 supaya langsung rapi dibuka di Excel berbahasa Indonesia.
     */
    public function exportActivityLogs(Request $request): StreamedResponse
    {
        @set_time_limit(300);
        $query = $this->activityLogQuery($request)->with('user:id,name');
        $total = (clone $query)->count();
        ActivityLogger::log('logs_export', "Export {$total} log aktivitas", null, array_filter($request->only(['action', 'user_id', 'search', 'from', 'to'])));
        $filename = 'log-aktivitas-'.now()->format('Ymd-His').'.csv';

        return response()->streamDownload(function () use ($query) {
            $out = fopen('php://output', 'w');
            fwrite($out, "\xEF\xBB\xBF");
            fputcsv($out, ['ID', 'Waktu', 'Pengguna', 'Kode Aksi', 'Aksi', 'Keterangan', 'Properti', 'IP', 'User Agent'], ';');
            foreach ($query->lazyByIdDesc(1000) as $log) {
                fputcsv($out, [
                    $log->id,
                    $log->created_at?->format('Y-m-d H:i:s'),
                    $log->user?->name ?? 'Sistem',
                    $log->action,
                    ActivityLogger::ACTIONS[$log->action] ?? $log->action,
                    $log->description,
                    $log->properties ? json_encode($log->properties, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES) : '',
                    $log->ip_address,
                    $log->user_agent,
                ], ';');
            }
            fclose($out);
        }, $filename, ['Content-Type' => 'text/csv; charset=UTF-8']);
    }

    /**
     * Hapus SEMUA log aktivitas. Dihapus bertahap per 5.000 baris agar tidak mengunci tabel lama
     * di shared hosting. Satu catatan "Hapus Log" ditambahkan setelahnya sebagai jejak audit.
     */
    public function clearActivityLogs(Request $request): JsonResponse
    {
        @set_time_limit(300);
        $maxId = ActivityLog::query()->max('id');
        $deleted = 0;
        if ($maxId) {
            do {
                $n = ActivityLog::query()->where('id', '<=', $maxId)->orderBy('id')->limit(5000)->delete();
                $deleted += $n;
            } while ($n > 0);
        }
        ActivityLogger::log('logs_clear', "Menghapus {$deleted} log aktivitas", null, ['deleted' => $deleted]);

        return ApiResponse::success(['deleted' => $deleted], "{$deleted} log aktivitas berhasil dihapus.");
    }

    private function activityLogQuery(Request $request): Builder
    {
        return ActivityLog::query()
            ->when($request->query('action'), fn ($q, $a) => $q->where('action', $a))
            ->when($request->query('user_id'), fn ($q, $u) => $q->where('user_id', $u))
            ->when($request->query('search'), fn ($q, $s) => $q->where('description', 'like', "%{$s}%"))
            ->when($request->query('from'), fn ($q, $d) => $q->whereDate('created_at', '>=', $d))
            ->when($request->query('to'), fn ($q, $d) => $q->whereDate('created_at', '<=', $d));
    }

    public function backup(DatabaseBackupService $backup): StreamedResponse
    {
        @set_time_limit(300);
        ActivityLogger::log('backup', 'Mengunduh backup database');
        $filename = 'backup-pos-'.now()->format('Ymd-His').'.sql';

        return response()->streamDownload(function () use ($backup) {
            $backup->dump(function (string $chunk) {
                echo $chunk;
                if (ob_get_level() > 0) {
                    @ob_flush();
                }
                flush();
            });
        }, $filename, ['Content-Type' => 'application/sql']);
    }
}
