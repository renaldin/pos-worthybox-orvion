<?php

namespace Database\Seeders;

use Illuminate\Database\Seeder;

/**
 * Seeder lengkap untuk pengembangan / demo:
 * php artisan migrate:fresh --seed
 */
class DatabaseSeeder extends Seeder
{
    public function run(): void
    {
        $this->call([
            ProductionSeeder::class,
            DemoSeeder::class,
        ]);
    }
}
