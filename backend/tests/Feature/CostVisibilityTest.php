<?php

namespace Tests\Feature;

use Spatie\Permission\Models\Role;
use Tests\TestCase;

/** Harga beli / HPP / laba hanya untuk pemilik izin products.view-cost (bukan kasir). */
class CostVisibilityTest extends TestCase
{
    public function test_kasir_does_not_receive_purchase_price_in_pos_catalog(): void
    {
        $this->actingAsRole('Kasir');
        $this->makeProduct(['purchase_price' => 7000]);

        $res = $this->getJson('/api/v1/pos/products')->assertOk();
        $this->assertNull($res->json('data.0.purchase_price'));
        $this->assertSame(10000, $res->json('data.0.selling_price'));
    }

    public function test_owner_and_admin_see_purchase_price(): void
    {
        $this->actingAsRole('Owner');
        $this->makeProduct(['purchase_price' => 7000]);
        $this->getJson('/api/v1/products')->assertOk()->assertJsonPath('data.0.purchase_price', 7000);

        $this->actingAsRole('Admin');
        $this->getJson('/api/v1/products')->assertOk()->assertJsonPath('data.0.purchase_price', 7000);
    }

    public function test_role_without_view_cost_cannot_see_or_overwrite_cost(): void
    {
        $role = Role::findByName('Admin', 'web');
        $role->revokePermissionTo('products.view-cost');
        $this->actingAsRole('Admin');
        $product = $this->makeProduct(['purchase_price' => 7000]);

        $this->getJson("/api/v1/products/{$product->id}")->assertOk()->assertJsonPath('data.purchase_price', null);

        // purchase_price yang dikirim diabaikan
        $this->putJson("/api/v1/products/{$product->id}", [
            'name' => $product->name, 'sku' => $product->sku, 'purchase_price' => 0, 'selling_price' => 12000,
        ])->assertOk();
        $this->assertSame(7000, $product->fresh()->purchase_price);
        $this->assertSame(12000, $product->fresh()->selling_price);

        // laporan: kolom HPP/laba hilang, laba rugi ditolak
        $cols = collect($this->getJson('/api/v1/reports/products')->assertOk()->json('data.columns'))->pluck('key');
        $this->assertFalse($cols->contains('cost'));
        $this->assertFalse($cols->contains('profit'));
        $this->getJson('/api/v1/reports/profit-loss')->assertStatus(403);

        // dashboard: laba disembunyikan
        $this->getJson('/api/v1/dashboard/summary')->assertOk()->assertJsonPath('data.today.profit', null);
    }
}
