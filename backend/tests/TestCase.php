<?php

namespace Tests;

use App\Models\Category;
use App\Models\Product;
use App\Models\Shift;
use App\Models\User;
use Database\Seeders\RolePermissionSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Foundation\Testing\TestCase as BaseTestCase;
use Illuminate\Support\Facades\Cache;
use Laravel\Sanctum\Sanctum;

abstract class TestCase extends BaseTestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        Cache::flush();
        $this->seed(RolePermissionSeeder::class);
    }

    protected function makeUser(string $role, array $attrs = []): User
    {
        $user = User::factory()->create(array_merge(['password' => 'Rahasia123', 'is_active' => true], $attrs));
        $user->assignRole($role);

        return $user;
    }

    protected function actingAsRole(string $role, array $attrs = []): User
    {
        $user = $this->makeUser($role, $attrs);
        Sanctum::actingAs($user);

        return $user;
    }

    protected function makeProduct(array $attrs = []): Product
    {
        static $n = 0;
        $n++;

        return Product::create(array_merge([
            'category_id' => Category::firstOrCreate(['slug' => 'umum'], ['name' => 'Umum'])->id,
            'sku' => 'TST-'.str_pad((string) $n, 4, '0', STR_PAD_LEFT).'-'.uniqid(),
            'name' => 'Produk Uji '.$n,
            'purchase_price' => 6000,
            'selling_price' => 10000,
            'stock' => 10,
            'min_stock' => 2,
            'is_active' => true,
        ], $attrs));
    }

    protected function openShift(User $user, int $cash = 100000): Shift
    {
        return Shift::create(['user_id' => $user->id, 'opened_at' => now(), 'opening_cash' => $cash, 'status' => 'open']);
    }
}
