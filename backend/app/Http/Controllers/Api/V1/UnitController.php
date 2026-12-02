<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\UnitRequest;
use App\Http\Resources\UnitResource;
use App\Models\Ingredient;
use App\Models\Unit;
use App\Services\ActivityLogger;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

/**
 * Master satuan (dipakai produk & Data Komposisi).
 * Satuan dasar (mis. Gram) + satuan turunan dengan konversi (mis. Kilogram = 1000 Gram).
 */
class UnitController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $query = Unit::query()->with('base:id,name,abbreviation')->withCount(['products', 'ingredients', 'derived'])
            ->when($request->query('search'), fn ($q, $s) => $q->where(fn ($w) => $w->where('name', 'like', "%{$s}%")->orWhere('abbreviation', 'like', "%{$s}%")))
            ->when($request->query('type') === 'base', fn ($q) => $q->whereNull('base_unit_id'))
            ->when($request->query('type') === 'derived', fn ($q) => $q->whereNotNull('base_unit_id'));
        $this->applySort($query, $request, ['name', 'abbreviation', 'created_at', 'products_count', 'factor'], 'name', 'asc');

        return ApiResponse::paginated($query->paginate($this->perPage($request)), UnitResource::class);
    }

    /**
     * Pilihan satuan untuk form lain.
     * ?base=1 → hanya satuan dasar (untuk Data Komposisi), lengkap dengan satuan turunannya (conversions).
     */
    public function options(Request $request): JsonResponse
    {
        if ($request->boolean('base')) {
            $units = Unit::whereNull('base_unit_id')->with('derived')->orderBy('name')->get()
                ->map(fn (Unit $u) => ['id' => $u->id, 'name' => $u->name, 'abbreviation' => $u->abbreviation, 'conversions' => $u->conversionOptions()]);

            return ApiResponse::success($units);
        }

        return ApiResponse::success(Unit::orderBy('name')->get(['id', 'name', 'abbreviation', 'base_unit_id', 'factor']));
    }

    public function store(UnitRequest $request): JsonResponse
    {
        $unit = Unit::create($request->unitData());
        ActivityLogger::log('unit_update', "Menambah satuan {$unit->name} ({$unit->abbreviation})".$this->conversionText($unit), $unit);

        return ApiResponse::created(new UnitResource($unit->load('base')), 'Satuan berhasil ditambahkan.');
    }

    public function show(Unit $unit): JsonResponse
    {
        return ApiResponse::success(new UnitResource($unit->load('base')->loadCount(['products', 'ingredients', 'derived'])));
    }

    public function update(UnitRequest $request, Unit $unit): JsonResponse
    {
        $data = $request->unitData();
        $becomesDerived = $data['base_unit_id'] !== null && $unit->base_unit_id === null;

        if ($becomesDerived && $unit->derived()->exists()) {
            return ApiResponse::error('Satuan ini sudah punya satuan turunan, jadi harus tetap menjadi satuan dasar.', 422, ['base_unit_id' => ['Satuan ini memiliki satuan turunan.']]);
        }
        if ($becomesDerived && $unit->ingredients()->exists()) {
            return ApiResponse::error('Satuan ini dipakai sebagai satuan dasar bahan di Data Komposisi, jadi tidak bisa diubah menjadi turunan.', 422, ['base_unit_id' => ['Dipakai sebagai satuan dasar bahan.']]);
        }

        DB::transaction(function () use ($unit, $data) {
            $oldAbbr = $unit->abbreviation;
            $unit->update($data);
            // Salinan singkatan di bahan komposisi ikut diperbarui
            if ($oldAbbr !== $unit->abbreviation) {
                Ingredient::withTrashed()->where('unit_id', $unit->id)->update(['base_unit' => $unit->abbreviation]);
            }
        });
        ActivityLogger::log('unit_update', "Mengubah satuan {$unit->name} ({$unit->abbreviation})".$this->conversionText($unit), $unit);

        return ApiResponse::success(new UnitResource($unit->load('base')), 'Satuan berhasil diperbarui.');
    }

    public function destroy(Unit $unit): JsonResponse
    {
        $used = array_filter([
            $unit->products()->exists() ? 'produk' : null,
            $unit->ingredients()->exists() ? 'bahan di Data Komposisi' : null,
            $unit->derived()->exists() ? 'satuan turunan ('.$unit->derived()->pluck('name')->implode(', ').')' : null,
        ]);
        if ($used) {
            return ApiResponse::error('Satuan tidak dapat dihapus karena masih digunakan oleh '.implode(', ', $used).'.', 409);
        }
        $unit->delete();
        ActivityLogger::log('unit_update', "Menghapus satuan {$unit->name} ({$unit->abbreviation})", $unit);

        return ApiResponse::success(null, 'Satuan berhasil dihapus.');
    }

    private function conversionText(Unit $unit): string
    {
        if (! $unit->base_unit_id) {
            return ' sebagai satuan dasar';
        }
        $base = $unit->base()->first();

        return ' = '.rtrim(rtrim(number_format($unit->factor, 4, ',', '.'), '0'), ',').' '.($base?->abbreviation ?? '');
    }
}
