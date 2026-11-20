<?php

namespace Tests\Feature;

use App\Models\Sale;
use App\Services\SettingService;
use Tests\TestCase;

class CheckoutTest extends TestCase
{
    public function test_cashier_can_checkout_with_cash_and_stock_is_reduced(): void
    {
        $kasir = $this->actingAsRole('Kasir');
        $this->openShift($kasir);
        $a = $this->makeProduct(['selling_price' => 10000, 'stock' => 10]);
        $b = $this->makeProduct(['selling_price' => 5000, 'stock' => 5]);

        $res = $this->postJson('/api/v1/pos/checkout', [
            'items' => [
                ['product_id' => $a->id, 'qty' => 2],
                ['product_id' => $b->id, 'qty' => 1, 'discount_type' => 'nominal', 'discount_value' => 1000],
            ],
            'payments' => [['method' => 'cash', 'amount' => 50000]],
        ]);

        $res->assertCreated()
            ->assertJsonPath('data.grand_total', 24000)
            ->assertJsonPath('data.change_amount', 26000)
            ->assertJsonPath('data.status', 'completed');
        $this->assertMatchesRegularExpression('/^INV-\d{8}-0001$/', $res->json('data.invoice_number'));
        $this->assertSame(8, $a->fresh()->stock);
        $this->assertSame(4, $b->fresh()->stock);
        $this->assertDatabaseHas('stock_movements', ['product_id' => $a->id, 'type' => 'sale', 'qty' => -2, 'stock_after' => 8]);
    }

    public function test_invoice_numbers_are_sequential_and_unique(): void
    {
        $kasir = $this->actingAsRole('Kasir');
        $this->openShift($kasir);
        $p = $this->makeProduct(['stock' => 100]);

        $numbers = [];
        for ($i = 0; $i < 3; $i++) {
            $numbers[] = $this->postJson('/api/v1/pos/checkout', [
                'items' => [['product_id' => $p->id, 'qty' => 1]],
                'payments' => [['method' => 'qris', 'amount' => 10000]],
            ])->assertCreated()->json('data.invoice_number');
        }

        $this->assertSame(['0001', '0002', '0003'], array_map(fn ($n) => substr($n, -4), $numbers));
    }

    public function test_checkout_fails_when_stock_is_insufficient_and_nothing_changes(): void
    {
        $kasir = $this->actingAsRole('Kasir');
        $this->openShift($kasir);
        $p = $this->makeProduct(['stock' => 2]);

        $this->postJson('/api/v1/pos/checkout', [
            'items' => [['product_id' => $p->id, 'qty' => 3]],
            'payments' => [['method' => 'cash', 'amount' => 100000]],
        ])->assertStatus(422)->assertJsonFragment(['message' => "Stok {$p->name} tidak mencukupi (tersisa 2)."]);

        $this->assertSame(2, $p->fresh()->stock);
        $this->assertSame(0, Sale::count());
        $this->assertDatabaseCount('stock_movements', 0);
    }

    public function test_checkout_requires_active_shift(): void
    {
        $this->actingAsRole('Kasir');
        $p = $this->makeProduct();

        $this->postJson('/api/v1/pos/checkout', [
            'items' => [['product_id' => $p->id, 'qty' => 1]],
            'payments' => [['method' => 'cash', 'amount' => 10000]],
        ])->assertStatus(409)->assertJsonPath('message', 'Anda belum membuka shift. Silakan buka shift terlebih dahulu.');
    }

    public function test_underpayment_is_rejected(): void
    {
        $kasir = $this->actingAsRole('Kasir');
        $this->openShift($kasir);
        $p = $this->makeProduct(['selling_price' => 10000]);

        $this->postJson('/api/v1/pos/checkout', [
            'items' => [['product_id' => $p->id, 'qty' => 1]],
            'payments' => [['method' => 'cash', 'amount' => 5000]],
        ])->assertStatus(422);
        $this->assertSame(10, $p->fresh()->stock);
    }

    public function test_split_payment_and_non_cash_overpay_rules(): void
    {
        $kasir = $this->actingAsRole('Kasir');
        $this->openShift($kasir);
        $p = $this->makeProduct(['selling_price' => 30000]);

        $this->postJson('/api/v1/pos/checkout', [
            'items' => [['product_id' => $p->id, 'qty' => 1]],
            'payments' => [['method' => 'qris', 'amount' => 40000]],
        ])->assertStatus(422);

        $this->postJson('/api/v1/pos/checkout', [
            'items' => [['product_id' => $p->id, 'qty' => 1]],
            'payments' => [['method' => 'qris', 'amount' => 20000], ['method' => 'cash', 'amount' => 20000]],
        ])->assertCreated()->assertJsonPath('data.change_amount', 10000)->assertJsonCount(2, 'data.payments');
    }

    public function test_tax_and_total_discount_are_calculated_on_server(): void
    {
        app(SettingService::class)->set(['tax_enabled' => true, 'tax_rate' => 11, 'tax_inclusive' => false]);
        $kasir = $this->actingAsRole('Kasir');
        $this->openShift($kasir);
        $p = $this->makeProduct(['selling_price' => 100000]);

        // subtotal 100.000 - diskon 10% = 90.000 + PPN 11% (9.900) = 99.900
        $this->postJson('/api/v1/pos/checkout', [
            'items' => [['product_id' => $p->id, 'qty' => 1]],
            'discount_type' => 'percent',
            'discount_value' => 10,
            'payments' => [['method' => 'transfer', 'amount' => 99900]],
        ])->assertCreated()
            ->assertJsonPath('data.discount_amount', 10000)
            ->assertJsonPath('data.tax_amount', 9900)
            ->assertJsonPath('data.grand_total', 99900);
    }

    public function test_inactive_product_cannot_be_sold(): void
    {
        $kasir = $this->actingAsRole('Kasir');
        $this->openShift($kasir);
        $p = $this->makeProduct(['is_active' => false]);

        $this->postJson('/api/v1/pos/checkout', [
            'items' => [['product_id' => $p->id, 'qty' => 1]],
            'payments' => [['method' => 'cash', 'amount' => 10000]],
        ])->assertStatus(422);
    }

    public function test_shift_close_calculates_difference(): void
    {
        $kasir = $this->actingAsRole('Kasir');
        $this->postJson('/api/v1/shifts/open', ['opening_cash' => 100000])->assertCreated();
        $shiftId = $this->getJson('/api/v1/shifts/current')->json('data.id');
        $p = $this->makeProduct(['selling_price' => 15000]);
        $this->postJson('/api/v1/pos/checkout', [
            'items' => [['product_id' => $p->id, 'qty' => 1]],
            'payments' => [['method' => 'cash', 'amount' => 20000]],
        ])->assertCreated();

        // Kas seharusnya: 100.000 + 15.000 = 115.000; uang fisik 114.000 → selisih -1.000
        $this->postJson("/api/v1/shifts/{$shiftId}/close", ['actual_cash' => 114000])
            ->assertOk()
            ->assertJsonPath('data.expected_cash', 115000)
            ->assertJsonPath('data.difference', -1000)
            ->assertJsonPath('data.status', 'closed');
        $this->assertNull($kasir->fresh()->activeShift);
    }

    public function test_cannot_open_two_shifts(): void
    {
        $this->actingAsRole('Kasir');
        $this->postJson('/api/v1/shifts/open', ['opening_cash' => 0])->assertCreated();
        $this->postJson('/api/v1/shifts/open', ['opening_cash' => 0])->assertStatus(409);
    }
}
