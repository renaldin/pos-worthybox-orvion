<?php

namespace App\Services;

use Illuminate\Support\Facades\DB;

/**
 * Dump database MySQL/MariaDB ke format SQL memakai PHP murni (tanpa mysqldump),
 * sehingga bisa jalan di shared hosting. Cocok untuk database kecil–menengah.
 */
class DatabaseBackupService
{
    /** @param callable(string):void $write */
    public function dump(callable $write): void
    {
        $pdo = DB::connection()->getPdo();
        $driver = DB::connection()->getDriverName();

        $write("-- Backup database POS\n-- Dibuat: ".now()->format('Y-m-d H:i:s')." (Asia/Jakarta)\n\n");

        if ($driver === 'sqlite') {
            $tables = collect(DB::select("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'"))->pluck('name');
        } else {
            $write("SET NAMES utf8mb4;\nSET FOREIGN_KEY_CHECKS=0;\n\n");
            $tables = collect(DB::select('SHOW TABLES'))->map(fn ($r) => array_values((array) $r)[0]);
        }

        foreach ($tables as $table) {
            if ($driver !== 'sqlite') {
                $create = (array) DB::selectOne("SHOW CREATE TABLE `{$table}`");
                $write("DROP TABLE IF EXISTS `{$table}`;\n".array_values($create)[1].";\n\n");
            }

            DB::table($table)->orderByRaw('1')->chunk(500, function ($rows) use ($table, $write, $pdo) {
                $values = [];
                $columns = null;
                foreach ($rows as $row) {
                    $row = (array) $row;
                    $columns ??= '`'.implode('`, `', array_keys($row)).'`';
                    $values[] = '('.implode(', ', array_map(fn ($v) => $v === null ? 'NULL' : $pdo->quote((string) $v), $row)).')';
                }
                if ($values) {
                    $write("INSERT INTO `{$table}` ({$columns}) VALUES\n".implode(",\n", $values).";\n");
                }
            });
            $write("\n");
        }

        if ($driver !== 'sqlite') {
            $write("SET FOREIGN_KEY_CHECKS=1;\n");
        }
    }
}
