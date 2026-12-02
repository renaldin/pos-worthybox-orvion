<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\RecipeRequest;
use App\Http\Resources\IngredientResource;
use App\Http\Resources\ProductionResource;
use App\Http\Resources\RecipeLogResource;
use App\Models\Product;
use App\Models\Production;
use App\Models\Recipe;
use App\Models\RecipeLog;
use App\Services\ActivityLogger;
use App\Services\RecipeService;
use App\Support\ApiResponse;
use App\Support\Money;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/** Resep produk + kalkulator HPP + log versi resep + produksi. */
class RecipeController extends Controller
{
    public function __construct(private RecipeService $service) {}

    /** Daftar produk beserta ringkasan resep & HPP-nya. */
    public function index(Request $request): JsonResponse
    {
        $query = Product::query()->with(['recipe.items.ingredient', 'recipe.editor:id,name', 'unit:id,abbreviation'])
            ->search($request->query('search'))
            ->when($request->query('recipe') === 'yes', fn ($q) => $q->whereHas('recipe'))
            ->when($request->query('recipe') === 'no', fn ($q) => $q->whereDoesntHave('recipe'));
        $this->applySort($query, $request, ['name', 'sku', 'selling_price', 'stock'], 'name', 'asc');
        $page = $query->paginate($this->perPage($request));

        $page->getCollection()->transform(fn (Product $p) => $this->summary($p));

        return ApiResponse::success($page->items(), 'Berhasil', 200, [
            'current_page' => $page->currentPage(),
            'per_page' => $page->perPage(),
            'total' => $page->total(),
            'last_page' => $page->lastPage(),
            'from' => $page->firstItem(),
            'to' => $page->lastItem(),
            'with_recipe' => Recipe::count(),
        ]);
    }

    public function show(Product $product): JsonResponse
    {
        $product->load(['unit:id,abbreviation', 'recipe.items.ingredient.unit.derived', 'recipe.editor:id,name']);
        $recipe = $product->recipe;

        return ApiResponse::success($this->summary($product) + [
            'recipe' => $recipe ? [
                'id' => $recipe->id,
                'version' => $recipe->version,
                'yield_qty' => $recipe->yield_qty,
                'notes' => $recipe->notes,
                'updated_at' => $recipe->updated_at?->toIso8601String(),
                'editor' => $recipe->editor ? ['id' => $recipe->editor->id, 'name' => $recipe->editor->name] : null,
                'items' => $recipe->items->map(fn ($i) => [
                    'ingredient_id' => $i->ingredient_id,
                    'qty' => $i->qty,
                    'ingredient' => $i->ingredient ? (new IngredientResource($i->ingredient))->resolve() + ['deleted' => $i->ingredient->trashed()] : null,
                ]),
            ] : null,
            'calculation' => $recipe ? $this->service->calculateFor($recipe) : null,
            'logs_count' => RecipeLog::where('product_id', $product->id)->count(),
        ]);
    }

    public function update(RecipeRequest $request, Product $product): JsonResponse
    {
        $recipe = $this->service->save($product, $request->validated());

        return ApiResponse::success(['version' => $recipe->version, 'calculation' => $this->service->calculateFor($recipe)], "Resep disimpan sebagai versi {$recipe->version}.");
    }

    public function destroy(Product $product): JsonResponse
    {
        $this->service->delete($product);

        return ApiResponse::success(null, 'Resep dihapus. Riwayat resep tetap tersimpan dan bisa dipulihkan.');
    }

    /** Log versi resep untuk satu produk. */
    public function logs(Request $request, Product $product): JsonResponse
    {
        $query = RecipeLog::where('product_id', $product->id)->with('user:id,name')->orderByDesc('id');

        return ApiResponse::paginated($query->paginate($this->perPage($request, 20)), RecipeLogResource::class);
    }

    /** Semua log resep (termasuk resep yang sudah dihapus). */
    public function allLogs(Request $request): JsonResponse
    {
        $query = RecipeLog::query()->with(['user:id,name', 'product:id,name,variant_name,sku'])
            ->when($request->query('product_id'), fn ($q, $p) => $q->where('product_id', $p))
            ->when($request->query('action'), fn ($q, $a) => $q->where('action', $a))
            ->when($request->query('search'), fn ($q, $s) => $q->whereHas('product', fn ($p) => $p->search($s)))
            ->orderByDesc('id');

        return ApiResponse::paginated($query->paginate($this->perPage($request, 20)), RecipeLogResource::class);
    }

    public function restore(Product $product, RecipeLog $log): JsonResponse
    {
        $result = $this->service->restore($product, $log);
        $msg = "Resep versi {$log->version} dipulihkan menjadi versi {$result['recipe']->version}.";
        if ($result['skipped']) {
            $msg .= ' Bahan dilewati karena sudah dihapus: '.implode(', ', $result['skipped']).'.';
        }

        return ApiResponse::success(['version' => $result['recipe']->version, 'skipped' => $result['skipped']], $msg);
    }

    public function applyCost(Product $product): JsonResponse
    {
        $cost = $this->service->applyCost($product);

        return ApiResponse::success(['purchase_price' => $cost], 'HPP resep diterapkan sebagai harga beli produk.');
    }

    /**
     * Terapkan harga jual dari kalkulator resep (mis. saran harga dari target margin).
     * Harga jual tetap bisa diubah manual di Master Data Produk.
     */
    public function applyPrice(Request $request, Product $product): JsonResponse
    {
        $data = $request->validate([
            'selling_price' => ['required', 'integer', 'min:0', 'max:999999999999'],
        ], [], ['selling_price' => 'harga jual']);
        $price = (int) $data['selling_price'];

        if ($price !== $product->selling_price) {
            ActivityLogger::log('price_change', "Ubah harga {$product->display_name} ({$product->sku}). Harga jual: ".Money::format($product->selling_price).' → '.Money::format($price).' (dari kalkulator resep)', $product);
            $product->update(['selling_price' => $price]);
        }

        return ApiResponse::success(['selling_price' => $price], 'Harga jual '.$product->display_name.' diubah menjadi '.Money::format($price).'.');
    }

    public function produce(Request $request, Product $product): JsonResponse
    {
        $data = $request->validate([
            'qty' => ['required', 'integer', 'min:1', 'max:1000000'],
            'note' => ['nullable', 'string', 'max:255'],
            'update_cost' => ['boolean'],
        ], [], ['qty' => 'jumlah produksi']);
        $production = $this->service->produce($product, (int) $data['qty'], $data['note'] ?? null, (bool) ($data['update_cost'] ?? false));

        return ApiResponse::created(new ProductionResource($production->load(['product', 'user:id,name'])), "Produksi {$production->number} tercatat. Stok {$product->display_name} bertambah {$production->qty}.");
    }

    public function productions(Request $request): JsonResponse
    {
        $query = Production::query()->with(['product:id,name,variant_name,sku', 'user:id,name'])
            ->when($request->query('product_id'), fn ($q, $p) => $q->where('product_id', $p))
            ->when($request->query('search'), fn ($q, $s) => $q->where(fn ($w) => $w->where('number', 'like', "%{$s}%")->orWhereHas('product', fn ($p) => $p->search($s))))
            ->orderByDesc('produced_at')->orderByDesc('id');

        return ApiResponse::paginated($query->paginate($this->perPage($request, 20)), ProductionResource::class);
    }

    private function summary(Product $p): array
    {
        $recipe = $p->recipe;
        $calc = $recipe ? $this->service->calculateFor($recipe) : null;
        $unitCost = $calc['unit_cost'] ?? null;

        return [
            'id' => $p->id,
            'name' => $p->display_name,
            'sku' => $p->sku,
            'unit' => $p->unit?->abbreviation,
            'selling_price' => $p->selling_price,
            'purchase_price' => $p->purchase_price,
            'stock' => $p->stock,
            'is_active' => $p->is_active,
            'has_recipe' => (bool) $recipe,
            'version' => $recipe?->version,
            'yield_qty' => $recipe?->yield_qty,
            'items_count' => $recipe?->items->count() ?? 0,
            'total_cost' => $calc['total_cost'] ?? null,
            'unit_cost' => $unitCost,
            'margin' => $unitCost !== null && $p->selling_price > 0 ? round(($p->selling_price - $unitCost) / $p->selling_price * 100, 1) : null,
            'max_output' => $calc['max_output'] ?? null,
            'recipe_updated_at' => $recipe?->updated_at?->toIso8601String(),
            'recipe_editor' => $recipe?->editor?->name,
        ];
    }
}
