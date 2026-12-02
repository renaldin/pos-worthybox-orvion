<?php

namespace Tests\Feature;

use App\Models\Ingredient;
use App\Models\RecipeLog;
use App\Models\Unit;
use Tests\TestCase;

class RecipeTest extends TestCase
{
    /** Id satuan dasar berdasarkan singkatan (gr / ml / pcs). */
    private function unitId(string $abbr): int
    {
        return Unit::whereRaw('LOWER(abbreviation) = ?', [strtolower($abbr)])->whereNull('base_unit_id')->valueOrFail('id');
    }

    private function ingredient(string $name, string $unit, float $packageQty, int $packagePrice, float $stock = 0): Ingredient
    {
        $id = $this->postJson('/api/v1/ingredients', [
            'name' => $name, 'unit_id' => $this->unitId($unit), 'package_qty' => $packageQty, 'package_price' => $packagePrice, 'stock' => $stock,
        ])->assertCreated()->json('data.id');

        return Ingredient::findOrFail($id);
    }

    public function test_ingredient_price_per_gram_is_derived_from_package(): void
    {
        $this->actingAsRole('Owner');

        $this->postJson('/api/v1/ingredients', ['name' => 'Cabai', 'unit_id' => $this->unitId('gr'), 'package_qty' => 1000, 'package_price' => 26000, 'stock' => 2000])
            ->assertCreated()
            ->assertJsonPath('data.cost_per_unit', 26)
            ->assertJsonPath('data.stock', 2000);

        $this->postJson('/api/v1/ingredients', ['name' => 'Penyedap', 'unit_id' => $this->unitId('gr'), 'package_qty' => 100, 'package_price' => 4400])
            ->assertCreated()->assertJsonPath('data.cost_per_unit', 44);

        $this->assertDatabaseHas('ingredient_movements', ['type' => 'initial', 'qty' => 2000]);
    }

    public function test_recipe_calculates_hpp_and_keeps_versioned_logs(): void
    {
        $this->actingAsRole('Owner');
        $cabai = $this->ingredient('Cabai', 'gr', 1000, 26000, 1000);       // Rp26/gr
        $garam = $this->ingredient('Garam', 'gr', 500, 5000, 1000);         // Rp10/gr
        $penyedap = $this->ingredient('Penyedap', 'gr', 100, 4400, 100);    // Rp44/gr
        $product = $this->makeProduct(['name' => 'Sambal Terasi', 'selling_price' => 15000]);

        // 100*26 + 12*10 + 10*44 = 2600 + 120 + 440 = 3160 untuk 2 botol → 1580/botol
        $this->putJson("/api/v1/recipes/{$product->id}", [
            'yield_qty' => 2,
            'items' => [
                ['ingredient_id' => $cabai->id, 'qty' => 100],
                ['ingredient_id' => $garam->id, 'qty' => 12],
                ['ingredient_id' => $penyedap->id, 'qty' => 10],
            ],
        ])->assertOk()
            ->assertJsonPath('data.version', 1)
            ->assertJsonPath('data.calculation.total_cost', 3160)
            ->assertJsonPath('data.calculation.unit_cost', 1580)
            // penyedap 100gr / 10gr = 10 batch → 20 botol
            ->assertJsonPath('data.calculation.max_output', 20);

        // Ubah resep → versi 2, versi 1 tetap ada di log
        $this->putJson("/api/v1/recipes/{$product->id}", [
            'yield_qty' => 2,
            'items' => [['ingredient_id' => $cabai->id, 'qty' => 150], ['ingredient_id' => $garam->id, 'qty' => 12]],
        ])->assertOk()->assertJsonPath('data.version', 2);

        $this->getJson("/api/v1/recipes/{$product->id}/logs")->assertOk()
            ->assertJsonCount(2, 'data')
            ->assertJsonPath('data.1.version', 1)
            ->assertJsonPath('data.1.snapshot.items.2.name', 'Penyedap');

        // Pulihkan versi 1 → menjadi versi 3 dengan isi versi 1
        $v1 = RecipeLog::where('product_id', $product->id)->where('version', 1)->firstOrFail();
        $this->postJson("/api/v1/recipes/{$product->id}/logs/{$v1->id}/restore")->assertOk()->assertJsonPath('data.version', 3);
        $this->getJson("/api/v1/recipes/{$product->id}")->assertOk()
            ->assertJsonPath('data.recipe.version', 3)
            ->assertJsonCount(3, 'data.recipe.items')
            ->assertJsonPath('data.calculation.unit_cost', 1580);

        // Hapus resep → log tetap ada (+1 log "deleted")
        $this->deleteJson("/api/v1/recipes/{$product->id}")->assertOk();
        $this->assertSame(4, RecipeLog::where('product_id', $product->id)->count());
        $this->assertDatabaseHas('recipe_logs', ['product_id' => $product->id, 'action' => 'deleted', 'version' => 3]);
        $this->getJson("/api/v1/recipes/{$product->id}")->assertOk()->assertJsonPath('data.recipe', null);
    }

    public function test_apply_cost_and_production_moves_stock(): void
    {
        $this->actingAsRole('Owner');
        $cabai = $this->ingredient('Cabai', 'gr', 1000, 26000, 250);
        $product = $this->makeProduct(['stock' => 0, 'purchase_price' => 0]);
        $this->putJson("/api/v1/recipes/{$product->id}", ['yield_qty' => 1, 'items' => [['ingredient_id' => $cabai->id, 'qty' => 100]]])->assertOk();

        $this->postJson("/api/v1/recipes/{$product->id}/apply-cost")->assertOk()->assertJsonPath('data.purchase_price', 2600);
        $this->assertSame(2600, $product->fresh()->purchase_price);

        // Stok cabai 250gr cukup untuk 2 unit, tidak untuk 3
        $this->postJson("/api/v1/recipes/{$product->id}/produce", ['qty' => 3])->assertStatus(422);
        $this->postJson("/api/v1/recipes/{$product->id}/produce", ['qty' => 2])->assertCreated()->assertJsonPath('data.total_cost', 5200);

        $this->assertSame(2, $product->fresh()->stock);
        $this->assertEquals(50, $cabai->fresh()->stock);
        $this->assertDatabaseHas('stock_movements', ['product_id' => $product->id, 'type' => 'production', 'qty' => 2]);
        $this->assertDatabaseHas('ingredient_movements', ['ingredient_id' => $cabai->id, 'type' => 'production', 'qty' => -200]);
    }

    public function test_apply_selling_price_from_calculator_and_product_still_editable(): void
    {
        $this->actingAsRole('Owner');
        $product = $this->makeProduct(['selling_price' => 15000, 'purchase_price' => 1580]);

        $this->postJson("/api/v1/recipes/{$product->id}/apply-price", ['selling_price' => 17500])
            ->assertOk()->assertJsonPath('data.selling_price', 17500);
        $this->assertSame(17500, $product->fresh()->selling_price);
        $this->assertDatabaseHas('activity_logs', ['action' => 'price_change']);

        // Harga jual tetap bisa diubah manual dari master data produk
        $this->putJson("/api/v1/products/{$product->id}", [
            'name' => $product->name, 'sku' => $product->sku, 'purchase_price' => 1580, 'selling_price' => 16000,
        ])->assertOk();
        $this->assertSame(16000, $product->fresh()->selling_price);

        $this->actingAsRole('Kasir');
        $this->postJson("/api/v1/recipes/{$product->id}/apply-price", ['selling_price' => 1])->assertStatus(403);
    }

    public function test_ingredient_used_in_recipe_cannot_be_deleted(): void
    {
        $this->actingAsRole('Owner');
        $cabai = $this->ingredient('Cabai', 'gr', 1000, 26000);
        $product = $this->makeProduct();
        $this->putJson("/api/v1/recipes/{$product->id}", ['yield_qty' => 1, 'items' => [['ingredient_id' => $cabai->id, 'qty' => 10]]])->assertOk();

        $this->deleteJson("/api/v1/ingredients/{$cabai->id}")->assertStatus(409);
    }

    public function test_ingredient_stock_in_out_set(): void
    {
        $this->actingAsRole('Owner');
        $garam = $this->ingredient('Garam', 'gr', 500, 5000, 100);

        $this->postJson("/api/v1/ingredients/{$garam->id}/stock", ['mode' => 'in', 'qty' => 500, 'package_price' => 6000])
            ->assertOk()->assertJsonPath('data.stock', 600)->assertJsonPath('data.cost_per_unit', 12);
        $this->postJson("/api/v1/ingredients/{$garam->id}/stock", ['mode' => 'out', 'qty' => 700])->assertStatus(422);
        $this->postJson("/api/v1/ingredients/{$garam->id}/stock", ['mode' => 'set', 'qty' => 250.5])->assertOk()->assertJsonPath('data.stock', 250.5);

        $this->getJson("/api/v1/ingredients/{$garam->id}/movements")->assertOk()->assertJsonCount(4, 'data'); // initial, price, in, adjustment
    }

    public function test_kasir_cannot_access_recipes_or_ingredients(): void
    {
        $this->actingAsRole('Kasir');

        $this->getJson('/api/v1/ingredients')->assertStatus(403);
        $this->getJson('/api/v1/recipes')->assertStatus(403);
        $this->getJson('/api/v1/recipe-logs')->assertStatus(403);
    }
}
