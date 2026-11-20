<?php

namespace Tests\Feature;

use Tests\TestCase;

class AuthorizationTest extends TestCase
{
    public static function kasirForbiddenEndpoints(): array
    {
        return [
            'produk list' => ['GET', '/api/v1/products'],
            'tambah produk' => ['POST', '/api/v1/products'],
            'user list' => ['GET', '/api/v1/users'],
            'role list' => ['GET', '/api/v1/roles'],
            'laporan' => ['GET', '/api/v1/reports/sales-daily'],
            'dashboard' => ['GET', '/api/v1/dashboard/summary'],
            'pengaturan' => ['PUT', '/api/v1/settings'],
            'log aktivitas' => ['GET', '/api/v1/activity-logs'],
            'backup' => ['GET', '/api/v1/backup/database'],
            'penyesuaian stok' => ['POST', '/api/v1/stock/adjustments'],
            'pembelian' => ['POST', '/api/v1/purchases'],
        ];
    }

    /** @dataProvider kasirForbiddenEndpoints */
    public function test_kasir_is_forbidden(string $method, string $uri): void
    {
        $this->actingAsRole('Kasir');

        $this->json($method, $uri, [])
            ->assertStatus(403)
            ->assertJsonPath('message', 'Anda tidak memiliki akses untuk melakukan aksi ini.');
    }

    public function test_kasir_can_access_pos_endpoints(): void
    {
        $this->actingAsRole('Kasir');
        $this->makeProduct();

        $this->getJson('/api/v1/pos/products')->assertOk()->assertJsonStructure(['data', 'meta' => ['total', 'current_page']]);
        $this->getJson('/api/v1/pos/categories')->assertOk();
        $this->getJson('/api/v1/shifts/current')->assertOk();
    }

    public function test_admin_can_manage_products_but_not_roles_or_settings(): void
    {
        $this->actingAsRole('Admin');

        $this->postJson('/api/v1/products', ['name' => 'Kopi Hitam', 'purchase_price' => 3000, 'selling_price' => 5000, 'stock' => 10])
            ->assertCreated()->assertJsonPath('data.stock', 10);
        $this->getJson('/api/v1/roles')->assertStatus(403);
        $this->putJson('/api/v1/settings', ['store_name' => 'X'])->assertStatus(403);
        $this->getJson('/api/v1/users')->assertOk();
    }

    public function test_manager_cannot_manage_users(): void
    {
        $this->actingAsRole('Manajer');
        $this->getJson('/api/v1/users')->assertStatus(403);
        $this->getJson('/api/v1/reports/profit-loss')->assertOk();
    }

    public function test_owner_has_full_access_and_can_create_custom_role(): void
    {
        $this->actingAsRole('Owner');

        $this->postJson('/api/v1/roles', ['name' => 'Gudang', 'permissions' => ['stock.view', 'stock.adjust', 'products.view']])
            ->assertCreated()->assertJsonPath('data.name', 'Gudang');
        $this->putJson('/api/v1/settings', ['store_name' => 'Toko Baru', 'tax_enabled' => true, 'tax_rate' => 11])->assertOk()
            ->assertJsonPath('data.store_name', 'Toko Baru');
        $this->getJson('/api/v1/activity-logs')->assertOk();

        // Role kustom langsung berlaku
        $gudang = $this->makeUser('Gudang');
        \Laravel\Sanctum\Sanctum::actingAs($gudang);
        $this->getJson('/api/v1/stock/movements')->assertOk();
        $this->getJson('/api/v1/users')->assertStatus(403);
    }

    public function test_owner_role_cannot_be_modified_or_deleted(): void
    {
        $this->actingAsRole('Owner');
        $owner = \Spatie\Permission\Models\Role::findByName('Owner', 'web');

        $this->putJson("/api/v1/roles/{$owner->id}", ['name' => 'Owner', 'permissions' => []])->assertStatus(422);
        $this->deleteJson("/api/v1/roles/{$owner->id}")->assertStatus(422);
    }

    public function test_deactivated_user_token_is_rejected(): void
    {
        $user = $this->actingAsRole('Kasir');
        $user->update(['is_active' => false]);

        $this->getJson('/api/v1/auth/me')->assertStatus(401);
    }

    public function test_product_stock_cannot_be_changed_via_update(): void
    {
        $this->actingAsRole('Manajer');
        $p = $this->makeProduct(['stock' => 5]);

        $this->putJson("/api/v1/products/{$p->id}", ['name' => $p->name, 'sku' => $p->sku, 'purchase_price' => 1, 'selling_price' => 2, 'stock' => 99])
            ->assertStatus(422)->assertJsonValidationErrors('stock');
    }

    public function test_stock_adjustment_and_purchase_update_stock(): void
    {
        $this->actingAsRole('Manajer');
        $p = $this->makeProduct(['stock' => 5, 'purchase_price' => 6000]);

        $this->postJson('/api/v1/stock/adjustments', ['reason' => 'Barang rusak', 'items' => [['product_id' => $p->id, 'qty' => -2]]])->assertCreated();
        $this->assertSame(3, $p->fresh()->stock);

        $this->postJson('/api/v1/stock/opnames', ['reason' => 'Opname bulanan', 'items' => [['product_id' => $p->id, 'actual_qty' => 7]]])->assertCreated();
        $this->assertSame(7, $p->fresh()->stock);

        $this->postJson('/api/v1/purchases', ['purchase_date' => now()->toDateString(), 'items' => [['product_id' => $p->id, 'qty' => 10, 'unit_cost' => 6500]]])
            ->assertCreated();
        $this->assertSame(17, $p->fresh()->stock);
        $this->assertSame(6500, $p->fresh()->purchase_price);

        $this->postJson('/api/v1/stock/adjustments', ['reason' => 'Koreksi', 'items' => [['product_id' => $p->id, 'qty' => -100]]])->assertStatus(422);
        $this->assertSame(17, $p->fresh()->stock);
        $this->assertSame(3, \App\Models\StockMovement::where('product_id', $p->id)->count());
    }
}
