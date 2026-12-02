<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Satuan menjadi master data dinamis untuk SEMUA fitur:
 * - satuan dasar   : base_unit_id = null, factor = 1        (mis. Gram, Mililiter, Pcs)
 * - satuan turunan : base_unit_id = id satuan dasar, factor (mis. Kilogram = 1000 Gram, Lusin = 12 Pcs)
 * Bahan komposisi (ingredients) memakai unit_id = satuan DASAR; satuan turunannya dipakai untuk input/konversi.
 * Kolom ingredients.base_unit tetap ada sebagai salinan singkatan satuan (untuk tampilan & snapshot log).
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('units', function (Blueprint $table) {
            $table->foreignId('base_unit_id')->nullable()->after('abbreviation')->constrained('units')->restrictOnDelete();
            $table->decimal('factor', 14, 4)->default(1)->after('base_unit_id');
        });

        Schema::table('ingredients', function (Blueprint $table) {
            $table->foreignId('unit_id')->nullable()->after('name')->constrained('units')->restrictOnDelete();
        });

        // ---- Data awal: satuan dasar + konversi umum (memakai satuan yang sudah ada bila ada)
        $now = now();
        $find = function (array $abbrs, array $names) {
            $q = DB::table('units')->whereNull('deleted_at')->where(function ($w) use ($abbrs, $names) {
                foreach ($abbrs as $a) {
                    $w->orWhereRaw('LOWER(abbreviation) = ?', [strtolower($a)]);
                }
                foreach ($names as $n) {
                    $w->orWhereRaw('LOWER(name) = ?', [strtolower($n)]);
                }
            });

            return $q->orderBy('id')->value('id');
        };
        $ensure = function (string $name, string $abbr, array $abbrs, array $names) use ($find, $now) {
            return $find($abbrs, $names) ?? DB::table('units')->insertGetId(['name' => $name, 'abbreviation' => $abbr, 'factor' => 1, 'created_at' => $now, 'updated_at' => $now]);
        };

        $gram = $ensure('Gram', 'gr', ['gr', 'g', 'gram'], ['gram']);
        $ml = $ensure('Mililiter', 'ml', ['ml'], ['mililiter', 'milliliter']);
        $pcs = $ensure('Pieces', 'Pcs', ['pcs', 'pc'], ['pieces', 'pcs']);

        foreach ([
            [$gram, 1000, ['kg'], ['kilogram', 'kilo']],
            [$gram, 100, ['ons'], ['ons']],
            [$ml, 1000, ['l', 'ltr', 'liter'], ['liter', 'litre']],
            [$pcs, 12, ['lsn'], ['lusin']],
        ] as [$base, $factor, $abbrs, $names]) {
            $id = $find($abbrs, $names);
            if ($id && ! in_array($id, [$gram, $ml, $pcs], true)) {
                DB::table('units')->where('id', $id)->update(['base_unit_id' => $base, 'factor' => $factor]);
            }
        }

        // ---- Hubungkan bahan komposisi ke satuan dasar (dulu teks statis gr/ml/pcs)
        foreach (['gr' => $gram, 'ml' => $ml, 'pcs' => $pcs] as $old => $unitId) {
            $abbr = DB::table('units')->where('id', $unitId)->value('abbreviation');
            DB::table('ingredients')->whereRaw('LOWER(base_unit) = ?', [$old])->update(['unit_id' => $unitId, 'base_unit' => $abbr]);
        }

        // ---- Hak akses: CRUD satuan hanya Owner & Admin (cabut dari role bawaan lain)
        if (Schema::hasTable('roles') && Schema::hasTable('role_has_permissions')) {
            $permIds = DB::table('permissions')->where('name', 'like', 'units.%')->pluck('id');
            $roleIds = DB::table('roles')->whereIn('name', ['Manajer', 'Kasir'])->pluck('id');
            if ($permIds->isNotEmpty() && $roleIds->isNotEmpty()) {
                DB::table('role_has_permissions')->whereIn('role_id', $roleIds)->whereIn('permission_id', $permIds)->delete();
            }
            app(\Spatie\Permission\PermissionRegistrar::class)->forgetCachedPermissions();
        }
    }

    public function down(): void
    {
        Schema::table('ingredients', function (Blueprint $table) {
            $table->dropConstrainedForeignId('unit_id');
        });
        Schema::table('units', function (Blueprint $table) {
            $table->dropConstrainedForeignId('base_unit_id');
            $table->dropColumn('factor');
        });
    }
};
