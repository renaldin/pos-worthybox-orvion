<?php

namespace Tests\Feature;

use App\Models\Ingredient;
use App\Models\Unit;
use Tests\TestCase;

/** Master satuan dinamis (dasar + turunan/konversi), dipakai produk & Data Komposisi. */
class UnitTest extends TestCase
{
    private function gram(): Unit
    {
        return Unit::whereRaw('LOWER(abbreviation) = ?', ['gr'])->firstOrFail();
    }

    public function test_owner_can_create_base_and_derived_units(): void
    {
        $this->actingAsRole('Owner');

        $sdm = $this->postJson('/api/v1/units', ['name' => 'Sendok Makan', 'abbreviation' => 'sdm'])
            ->assertCreated()->assertJsonPath('data.is_base', true)->assertJsonPath('data.factor', 1)->json('data.id');

        $this->postJson('/api/v1/units', ['name' => 'Kilogram', 'abbreviation' => 'kg', 'base_unit_id' => $this->gram()->id, 'factor' => 1000])
            ->assertCreated()->assertJsonPath('data.is_base', false)->assertJsonPath('data.factor', 1000)->assertJsonPath('data.base.abbreviation', 'gr');

        // turunan wajib punya nilai konversi, dan tidak boleh turunan dari turunan
        $this->postJson('/api/v1/units', ['name' => 'Karung', 'abbreviation' => 'krg', 'base_unit_id' => $this->gram()->id])->assertStatus(422);
        $kg = Unit::where('abbreviation', 'kg')->first();
        $this->postJson('/api/v1/units', ['name' => 'Ton', 'abbreviation' => 'ton', 'base_unit_id' => $kg->id, 'factor' => 1000])->assertStatus(422);

        // opsi satuan dasar untuk Data Komposisi berisi konversinya
        $gram = collect($this->getJson('/api/v1/units/options?base=1')->assertOk()->json('data'))->firstWhere('abbreviation', 'gr');
        $this->assertSame(['gr', 'kg'], collect($gram['conversions'])->pluck('abbreviation')->all());
        $this->assertNotNull($sdm);
    }

    public function test_ingredient_uses_base_unit_and_its_conversions(): void
    {
        $this->actingAsRole('Owner');
        $this->postJson('/api/v1/units', ['name' => 'Kilogram', 'abbreviation' => 'kg', 'base_unit_id' => $this->gram()->id, 'factor' => 1000])->assertCreated();
        $kg = Unit::where('abbreviation', 'kg')->first();

        // bahan harus memakai satuan dasar, bukan turunan
        $this->postJson('/api/v1/ingredients', ['name' => 'Gula', 'unit_id' => $kg->id, 'package_qty' => 1, 'package_price' => 18000])->assertStatus(422);

        $res = $this->postJson('/api/v1/ingredients', ['name' => 'Gula', 'unit_id' => $this->gram()->id, 'package_qty' => 1000, 'package_price' => 18000])
            ->assertCreated()->assertJsonPath('data.base_unit', 'gr')->assertJsonPath('data.cost_per_unit', 18);
        $this->assertSame(['gr', 'kg'], collect($res->json('data.display_units'))->pluck('abbreviation')->all());
        $this->assertEquals(1000, collect($res->json('data.display_units'))->firstWhere('abbreviation', 'kg')['factor']);

        // ganti singkatan satuan → salinan di bahan ikut berubah
        $this->putJson("/api/v1/units/{$this->gram()->id}", ['name' => 'Gram', 'abbreviation' => 'g'])->assertOk();
        $this->assertSame('g', Ingredient::where('name', 'Gula')->value('base_unit'));
    }

    public function test_used_unit_cannot_be_deleted_or_turned_into_derived(): void
    {
        $this->actingAsRole('Owner');
        $gram = $this->gram();
        $this->postJson('/api/v1/ingredients', ['name' => 'Garam', 'unit_id' => $gram->id, 'package_qty' => 500, 'package_price' => 5000])->assertCreated();

        $this->deleteJson("/api/v1/units/{$gram->id}")->assertStatus(409);

        $other = Unit::create(['name' => 'Takaran', 'abbreviation' => 'tkr', 'factor' => 1]);
        $this->putJson("/api/v1/units/{$gram->id}", ['name' => 'Gram', 'abbreviation' => 'gr', 'base_unit_id' => $other->id, 'factor' => 2])->assertStatus(422);

        // satuan yang dipakai produk juga tidak bisa dihapus
        $pcs = Unit::whereRaw('LOWER(abbreviation) = ?', ['pcs'])->first();
        $this->makeProduct(['unit_id' => $pcs->id]);
        $this->deleteJson("/api/v1/units/{$pcs->id}")->assertStatus(409);

        // satuan bebas bisa dihapus
        $this->deleteJson("/api/v1/units/{$other->id}")->assertOk();
    }

    public function test_only_owner_and_admin_manage_units(): void
    {
        $this->actingAsRole('Admin');
        $this->postJson('/api/v1/units', ['name' => 'Karton', 'abbreviation' => 'Ktn'])->assertCreated();

        $this->actingAsRole('Manajer');
        $this->getJson('/api/v1/units')->assertStatus(403);
        $this->postJson('/api/v1/units', ['name' => 'Sak', 'abbreviation' => 'Sak'])->assertStatus(403);
        // tetap bisa memilih satuan di form produk / komposisi
        $this->getJson('/api/v1/units/options')->assertOk();
        $this->getJson('/api/v1/units/options?base=1')->assertOk();

        $this->actingAsRole('Kasir');
        $this->getJson('/api/v1/units')->assertStatus(403);
    }
}
