<?php

namespace App\Services;

use App\Models\ActivityLog;
use App\Models\User;
use Illuminate\Database\Eloquent\Model;

class ActivityLogger
{
    public const ACTIONS = [
        'login' => 'Login',
        'logout' => 'Logout',
        'login_failed' => 'Login Gagal',
        'sale_void' => 'Void Transaksi',
        'sale_return' => 'Retur Penjualan',
        'price_change' => 'Ubah Harga',
        'stock_adjustment' => 'Penyesuaian Stok',
        'stock_opname' => 'Stock Opname',
        'purchase' => 'Pembelian',
        'shift_open' => 'Buka Shift',
        'shift_close' => 'Tutup Shift',
        'user_create' => 'Tambah User',
        'user_update' => 'Ubah User',
        'user_delete' => 'Hapus User',
        'user_status' => 'Ubah Status User',
        'password_reset' => 'Reset Password',
        'role_update' => 'Ubah Role',
        'settings_update' => 'Ubah Pengaturan',
        'product_import' => 'Import Produk',
        'product_delete' => 'Hapus Produk',
        'backup' => 'Backup Database',
        'ingredient_update' => 'Ubah Data Komposisi',
        'unit_update' => 'Ubah Satuan',
        'recipe_update' => 'Ubah Resep',
        'recipe_delete' => 'Hapus Resep',
        'production' => 'Produksi',
        'logs_export' => 'Export Log',
        'logs_clear' => 'Hapus Log',
    ];

    public static function log(string $action, string $description, ?Model $subject = null, array $properties = [], ?User $user = null): ActivityLog
    {
        $request = request();

        return ActivityLog::create([
            'user_id' => $user?->id ?? auth()->id(),
            'action' => $action,
            'subject_type' => $subject?->getMorphClass(),
            'subject_id' => $subject?->getKey(),
            'description' => $description,
            'properties' => $properties ?: null,
            'ip_address' => $request?->ip(),
            'user_agent' => substr((string) $request?->userAgent(), 0, 255),
        ]);
    }
}
