<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\IngredientRequest;
use App\Http\Requests\IngredientStockRequest;
use App\Http\Resources\IngredientMovementResource;
use App\Http\Resources\IngredientResource;
use App\Models\Ingredient;
use App\Services\ActivityLogger;
use App\Services\IngredientService;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/** Data Komposisi (bahan baku): dasar harga per gram/ml/pcs dan stok bahan. */
class IngredientController extends Controller
{
    public function __construct(private IngredientService $service) {}

    public function index(Request $request): JsonResponse
    {
        $query = Ingredient::query()->with('supplier:id,name')->withCount('recipeItems')
            ->search($request->query('search'))
            ->when($request->query('status') === 'active', fn ($q) => $q->where('is_active', true))
            ->when($request->query('status') === 'inactive', fn ($q) => $q->where('is_active', false))
            ->when($request->query('stock') === 'low', fn ($q) => $q->lowStock());
        $this->applySort($query, $request, ['name', 'cost_per_unit', 'package_price', 'stock', 'created_at'], 'name', 'asc');

        return ApiResponse::paginated($query->paginate($this->perPage($request)), IngredientResource::class, 'Berhasil', [
            'units' => collect(Ingredient::UNITS)->map(fn ($u, $k) => ['value' => $k] + $u)->values(),
        ]);
    }

    /** Daftar ringan untuk form resep (harga/satuan + stok). */
    public function options(): JsonResponse
    {
        return ApiResponse::success(IngredientResource::collection(Ingredient::where('is_active', true)->orderBy('name')->get()));
    }

    public function store(IngredientRequest $request): JsonResponse
    {
        $data = collect($request->validated())->except('stock')->all();
        $data['min_stock'] ??= 0;
        $ingredient = $this->service->create($data, (float) $request->input('stock', 0));
        ActivityLogger::log('ingredient_update', "Menambah bahan komposisi {$ingredient->name}", $ingredient);

        return ApiResponse::created(new IngredientResource($ingredient->load('supplier:id,name')), 'Bahan berhasil ditambahkan.');
    }

    public function show(Ingredient $ingredient): JsonResponse
    {
        return ApiResponse::success(new IngredientResource($ingredient->load('supplier:id,name')->loadCount('recipeItems')));
    }

    public function update(IngredientRequest $request, Ingredient $ingredient): JsonResponse
    {
        $data = $request->validated();
        $data['min_stock'] ??= 0;
        $this->service->update($ingredient, $data);

        return ApiResponse::success(new IngredientResource($ingredient->load('supplier:id,name')), 'Bahan berhasil diperbarui.');
    }

    public function destroy(Ingredient $ingredient): JsonResponse
    {
        $products = $ingredient->recipeItems()->with('recipe.product:id,name,variant_name')->get()
            ->map(fn ($i) => $i->recipe?->product?->display_name)->filter()->unique()->values();
        if ($products->isNotEmpty()) {
            return ApiResponse::error('Bahan masih dipakai di resep: '.$products->implode(', ').'. Hapus dari resep terlebih dahulu.', 409);
        }
        $ingredient->delete();
        ActivityLogger::log('ingredient_update', "Menghapus bahan komposisi {$ingredient->name}", $ingredient);

        return ApiResponse::success(null, 'Bahan berhasil dihapus.');
    }

    public function adjustStock(IngredientStockRequest $request, Ingredient $ingredient): JsonResponse
    {
        $data = $request->validated();
        $ingredient = $this->service->adjust(
            $ingredient,
            $data['mode'],
            (float) $data['qty'],
            $data['note'] ?? null,
            isset($data['package_price']) ? (int) $data['package_price'] : null,
            isset($data['package_qty']) ? (float) $data['package_qty'] : null,
        );

        return ApiResponse::success(new IngredientResource($ingredient->load('supplier:id,name')), 'Stok bahan berhasil diperbarui.');
    }

    public function movements(Request $request, Ingredient $ingredient): JsonResponse
    {
        $query = $ingredient->movements()->with('user:id,name')->orderByDesc('created_at')->orderByDesc('id');

        return ApiResponse::paginated($query->paginate($this->perPage($request, 20)), IngredientMovementResource::class);
    }
}
