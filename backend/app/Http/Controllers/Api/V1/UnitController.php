<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\UnitRequest;
use App\Http\Resources\UnitResource;
use App\Models\Unit;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class UnitController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $query = Unit::query()->withCount('products')
            ->when($request->query('search'), fn ($q, $s) => $q->where(fn ($w) => $w->where('name', 'like', "%{$s}%")->orWhere('abbreviation', 'like', "%{$s}%")));
        $this->applySort($query, $request, ['name', 'abbreviation', 'created_at', 'products_count'], 'name', 'asc');

        return ApiResponse::paginated($query->paginate($this->perPage($request)), UnitResource::class);
    }

    public function options(): JsonResponse
    {
        return ApiResponse::success(Unit::orderBy('name')->get(['id', 'name', 'abbreviation']));
    }

    public function store(UnitRequest $request): JsonResponse
    {
        return ApiResponse::created(new UnitResource(Unit::create($request->validated())), 'Satuan berhasil ditambahkan.');
    }

    public function show(Unit $unit): JsonResponse
    {
        return ApiResponse::success(new UnitResource($unit->loadCount('products')));
    }

    public function update(UnitRequest $request, Unit $unit): JsonResponse
    {
        $unit->update($request->validated());

        return ApiResponse::success(new UnitResource($unit), 'Satuan berhasil diperbarui.');
    }

    public function destroy(Unit $unit): JsonResponse
    {
        if ($unit->products()->exists()) {
            return ApiResponse::error('Satuan tidak dapat dihapus karena masih digunakan oleh produk.', 409);
        }
        $unit->delete();

        return ApiResponse::success(null, 'Satuan berhasil dihapus.');
    }
}
