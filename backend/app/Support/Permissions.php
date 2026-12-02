<?php

namespace App\Support;

/**
 * Daftar permission per modul + role bawaan.
 * Format nama permission: "{modul}.{aksi}", contoh "products.create".
 */
class Permissions
{
    public const MODULES = [
        'dashboard' => ['label' => 'Dashboard', 'actions' => ['view' => 'Lihat']],
        'pos' => ['label' => 'Kasir', 'actions' => ['access' => 'Akses Kasir']],
        'shifts' => ['label' => 'Shift Kasir', 'actions' => ['open' => 'Buka/Tutup Shift Sendiri', 'view-all' => 'Lihat Semua Shift']],
        'products' => ['label' => 'Produk', 'actions' => ['view' => 'Lihat', 'create' => 'Tambah', 'update' => 'Ubah', 'delete' => 'Hapus', 'import' => 'Import', 'export' => 'Export', 'view-cost' => 'Lihat Harga Beli, HPP & Laba']],
        'ingredients' => ['label' => 'Data Komposisi (Bahan)', 'actions' => ['view' => 'Lihat', 'create' => 'Tambah', 'update' => 'Ubah', 'delete' => 'Hapus', 'stock' => 'Ubah Stok Bahan']],
        'recipes' => ['label' => 'Resep & Kalkulator HPP', 'actions' => ['view' => 'Lihat', 'manage' => 'Kelola Resep', 'produce' => 'Catat Produksi']],
        'categories' => ['label' => 'Kategori', 'actions' => ['view' => 'Lihat', 'create' => 'Tambah', 'update' => 'Ubah', 'delete' => 'Hapus']],
        'units' => ['label' => 'Satuan (master, termasuk konversi)', 'actions' => ['view' => 'Lihat', 'create' => 'Tambah', 'update' => 'Ubah', 'delete' => 'Hapus']],
        'customers' => ['label' => 'Pelanggan', 'actions' => ['view' => 'Lihat', 'create' => 'Tambah', 'update' => 'Ubah', 'delete' => 'Hapus']],
        'suppliers' => ['label' => 'Supplier', 'actions' => ['view' => 'Lihat', 'create' => 'Tambah', 'update' => 'Ubah', 'delete' => 'Hapus']],
        'purchases' => ['label' => 'Pembelian / Stok Masuk', 'actions' => ['view' => 'Lihat', 'create' => 'Tambah']],
        'stock' => ['label' => 'Stok', 'actions' => ['view' => 'Lihat Kartu Stok', 'adjust' => 'Penyesuaian Stok', 'opname' => 'Stock Opname']],
        'sales' => ['label' => 'Transaksi', 'actions' => ['view-own' => 'Lihat Transaksi Sendiri', 'view-all' => 'Lihat Semua Transaksi', 'void' => 'Void Transaksi', 'return' => 'Retur Transaksi']],
        'reports' => ['label' => 'Laporan', 'actions' => ['view' => 'Lihat', 'export' => 'Export Excel/PDF']],
        'settings' => ['label' => 'Pengaturan Toko', 'actions' => ['manage' => 'Kelola']],
        'users' => ['label' => 'User', 'actions' => ['view' => 'Lihat', 'create' => 'Tambah', 'update' => 'Ubah', 'delete' => 'Hapus']],
        'roles' => ['label' => 'Role & Permission', 'actions' => ['manage' => 'Kelola']],
        'activity-logs' => ['label' => 'Log Aktivitas', 'actions' => ['view' => 'Lihat', 'export' => 'Export Log', 'clear' => 'Hapus Semua Log']],
        'backup' => ['label' => 'Backup Database', 'actions' => ['create' => 'Unduh Backup']],
    ];

    public const OWNER = 'Owner';

    public static function all(): array
    {
        $list = [];
        foreach (self::MODULES as $module => $def) {
            foreach (array_keys($def['actions']) as $action) {
                $list[] = "{$module}.{$action}";
            }
        }

        return $list;
    }

    /** Permission untuk role bawaan. Owner otomatis memiliki semua akses (Gate::before). */
    public static function defaultRoles(): array
    {
        $crud = fn (string $m) => ["$m.view", "$m.create", "$m.update", "$m.delete"];

        return [
            self::OWNER => self::all(),
            'Admin' => array_merge(
                ['dashboard.view', 'shifts.view-all', 'sales.view-own', 'sales.view-all', 'stock.view', 'purchases.view', 'purchases.create'],
                $crud('products'), ['products.import', 'products.export', 'products.view-cost'],
                $crud('ingredients'), ['ingredients.stock', 'recipes.view', 'recipes.manage', 'recipes.produce'],
                $crud('categories'), $crud('units'), $crud('customers'), $crud('suppliers'),
                $crud('users'), ['reports.view', 'reports.export', 'activity-logs.view', 'activity-logs.export'],
            ),
            'Manajer' => array_merge(
                ['dashboard.view', 'pos.access', 'shifts.open', 'shifts.view-all'],
                $crud('products'), ['products.import', 'products.export', 'products.view-cost'],
                $crud('ingredients'), ['ingredients.stock', 'recipes.view', 'recipes.manage', 'recipes.produce'],
                $crud('categories'),
                ['customers.view', 'customers.create', 'customers.update', 'suppliers.view', 'suppliers.create', 'suppliers.update'],
                ['purchases.view', 'purchases.create', 'stock.view', 'stock.adjust', 'stock.opname'],
                ['sales.view-own', 'sales.view-all', 'sales.void', 'sales.return', 'reports.view', 'reports.export'],
            ),
            'Kasir' => ['pos.access', 'shifts.open', 'sales.view-own'],
        ];
    }
}
