<?php

namespace Tests\Feature;

use App\Models\Sale;
use App\Models\User;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class VoidReturnTest extends TestCase
{
    private function makeSale(int $qty = 3): array
    {
        $kasir = $this->makeUser('Kasir');
        $this->openShift($kasir);
        $product = $this->makeProduct(['selling_price' => 10000, 'stock' => 10]);
        Sanctum::actingAs($kasir);
        $id = $this->postJson('/api/v1/pos/checkout', [
            'items' => [['product_id' => $product->id, 'qty' => $qty]],
            'payments' => [['method' => 'cash', 'amount' => $qty * 10000]],
        ])->assertCreated()->json('data.id');

        return [Sale::find($id), $product, $kasir];
    }

    public function test_manager_can_void_sale_and_stock_is_restored(): void
    {
        [$sale, $product] = $this->makeSale(3);
        $this->assertSame(7, $product->fresh()->stock);

        $this->actingAsRole('Manajer');
        $this->postJson("/api/v1/sales/{$sale->id}/void", ['reason' => 'Salah input produk'])
            ->assertOk()->assertJsonPath('data.status', 'void');

        $this->assertSame(10, $product->fresh()->stock);
        $this->assertDatabaseHas('stock_movements', ['product_id' => $product->id, 'type' => 'void', 'qty' => 3]);
        $this->assertDatabaseHas('activity_logs', ['action' => 'sale_void', 'subject_id' => $sale->id]);
    }

    public function test_void_requires_reason(): void
    {
        [$sale] = $this->makeSale();
        $this->actingAsRole('Manajer');

        $this->postJson("/api/v1/sales/{$sale->id}/void", [])->assertStatus(422)->assertJsonValidationErrors('reason');
    }

    public function test_cashier_cannot_void(): void
    {
        [$sale] = $this->makeSale();
        // kasir pemilik transaksi tetap tidak boleh void
        $this->postJson("/api/v1/sales/{$sale->id}/void", ['reason' => 'Coba void sendiri'])->assertStatus(403);
        $this->assertSame('completed', $sale->fresh()->status->value);
    }

    public function test_cannot_void_twice(): void
    {
        [$sale] = $this->makeSale();
        $this->actingAsRole('Manajer');
        $this->postJson("/api/v1/sales/{$sale->id}/void", ['reason' => 'Salah input produk'])->assertOk();
        $this->postJson("/api/v1/sales/{$sale->id}/void", ['reason' => 'Salah input produk'])->assertStatus(409);
    }

    public function test_partial_return_restores_stock_and_updates_status(): void
    {
        [$sale, $product] = $this->makeSale(3);
        $itemId = $sale->items()->first()->id;
        $this->actingAsRole('Manajer');

        $this->postJson("/api/v1/sales/{$sale->id}/returns", [
            'reason' => 'Kemasan rusak',
            'refund_method' => 'cash',
            'items' => [['sale_item_id' => $itemId, 'qty' => 1]],
        ])->assertCreated()->assertJsonPath('data.total_refund', 10000);

        $this->assertSame(8, $product->fresh()->stock);
        $this->assertSame('partially_returned', $sale->fresh()->status->value);
        $this->assertSame(10000, $sale->fresh()->refunded_amount);

        // Retur melebihi sisa ditolak
        $this->postJson("/api/v1/sales/{$sale->id}/returns", [
            'reason' => 'Kemasan rusak',
            'refund_method' => 'cash',
            'items' => [['sale_item_id' => $itemId, 'qty' => 5]],
        ])->assertStatus(422);

        // Retur sisanya → status returned
        $this->postJson("/api/v1/sales/{$sale->id}/returns", [
            'reason' => 'Kemasan rusak',
            'refund_method' => 'cash',
            'items' => [['sale_item_id' => $itemId, 'qty' => 2]],
        ])->assertCreated();
        $this->assertSame('returned', $sale->fresh()->status->value);
        $this->assertSame(10, $product->fresh()->stock);
    }

    public function test_sale_with_return_cannot_be_voided(): void
    {
        [$sale] = $this->makeSale(2);
        $this->actingAsRole('Manajer');
        $this->postJson("/api/v1/sales/{$sale->id}/returns", [
            'reason' => 'Kemasan rusak', 'refund_method' => 'cash',
            'items' => [['sale_item_id' => $sale->items()->first()->id, 'qty' => 1]],
        ])->assertCreated();

        $this->postJson("/api/v1/sales/{$sale->id}/void", ['reason' => 'Salah input produk'])->assertStatus(409);
    }

    public function test_cashier_cannot_return(): void
    {
        [$sale] = $this->makeSale();
        $this->postJson("/api/v1/sales/{$sale->id}/returns", [
            'reason' => 'Kemasan rusak', 'refund_method' => 'cash',
            'items' => [['sale_item_id' => $sale->items()->first()->id, 'qty' => 1]],
        ])->assertStatus(403);
    }

    public function test_cashier_only_sees_own_sales(): void
    {
        [$sale] = $this->makeSale();
        [$otherSale, , $otherKasir] = $this->makeSale();
        $this->assertInstanceOf(User::class, $otherKasir);

        // sekarang login sebagai kasir kedua (pemilik $otherSale)
        $this->getJson('/api/v1/sales')->assertOk()->assertJsonCount(1, 'data')->assertJsonPath('data.0.id', $otherSale->id);
        $this->getJson("/api/v1/sales/{$sale->id}")->assertStatus(403);
        $this->getJson("/api/v1/sales/{$otherSale->id}")->assertOk();
    }
}
