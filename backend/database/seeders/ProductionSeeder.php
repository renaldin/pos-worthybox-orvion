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

        foreach ([['Pieces', 'Pcs'], ['Botol', 'Btl'], ['Bungkus', 'Bks'], ['Kotak', 'Box'], ['Kilogram', 'Kg'], ['Gram', 'gr'], ['Liter', 'L'], ['Lusin', 'Lsn'], ['Cup', 'Cup'], ['Porsi', 'Prs']] as [$name, $abbr]) {
            Unit::firstOrCreate(['name' => $name], ['abbreviation' => $abbr]);
        }
    }
}
