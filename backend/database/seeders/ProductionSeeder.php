<?php

namespace Database\Seeders;

use App\Models\Unit;
use App\Models\User;
use App\Support\Permissions;
use Illuminate\Database\Seeder;

/**
 * Seeder minimal untuk produksi: role & permission, akun Owner, satuan dasar.
 * php artisan db:seed --class=ProductionSeeder --force
 */
class ProductionSeeder extends Seeder
{
    public const OWNER_EMAIL = 'owner@toko.com';

    public const OWNER_PASSWORD = 'Owner12345';

    public function run(): void
    {
        $this->call(RolePermissionSeeder::class);

        $owner = User::firstOrCreate(
            ['email' => self::OWNER_EMAIL],
            ['name' => 'Pemilik Toko', 'password' => self::OWNER_PASSWORD, 'is_active' => true]
        );
        $owner->syncRoles([Permissions::OWNER]);

        // Satuan dasar (factor 1). Bisa ditambah/diubah user di menu Master Data → Satuan.
        $base = [];
        foreach ([['Pieces', 'Pcs'], ['Gram', 'gr'], ['Mililiter', 'ml'], ['Botol', 'Btl'], ['Bungkus', 'Bks'], ['Kotak', 'Box'], ['Cup', 'Cup'], ['Porsi', 'Prs']] as [$name, $abbr]) {
            $base[$abbr] = Unit::firstOrCreate(['name' => $name], ['abbreviation' => $abbr, 'factor' => 1])->id;
        }
        // Satuan turunan + konversi ke satuan dasarnya
        foreach ([['Kilogram', 'Kg', 'gr', 1000], ['Ons', 'Ons', 'gr', 100], ['Liter', 'L', 'ml', 1000], ['Lusin', 'Lsn', 'Pcs', 12]] as [$name, $abbr, $of, $factor]) {
            Unit::firstOrCreate(['name' => $name], ['abbreviation' => $abbr, 'base_unit_id' => $base[$of], 'factor' => $factor]);
        }
    }
}
