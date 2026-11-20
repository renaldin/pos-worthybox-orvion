<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\PurchaseRequest;
use App\Http\Requests\StockAdjustmentRequest;
use App\Http\Resources\ProductResource;
use App\Http\Resources\PurchaseResource;
use App\Http\Resources\StockAdjustmentResource;
use App\Http\Resources\StockMovementResource;
use App\Models\Product;
use App\Models\Purchase;
use App\Models\StockAdjustment;
use App\Models\StockMovement;
use App\Services\InventoryService;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class StockController extends Controller
{
    public function __construct(private InventoryService $inventory) {}

    /** Kartu stok. */
    public function movements(Request $request): JsonResponse
    {
        $query = StockMovement::query()->with(['product:id,name,variant_name,sku', 'user:id,name'])
            ->when($request->query('product_id'), fn ($q, $p) => $q->where('product_id', $p))
            ->when($request->query('type'), fn ($q, $t) => $q->where('type', $t))
            ->when($request->query('from'), fn ($q, $d) => $q->whereDate('created_at', '>=', $d))
            ->when($request->query('to'), fn ($q, $d) => $q->whereDate('created_at', '<=', $d))
            ->orderByDesc('created_at')->orderByDesc('id');

        $product = $request->query('product_id') ? Product::find($request->query('product_id')) : null;

        return ApiResponse::paginated($query->paginate($this->perPage($request, 20)), StockMovementResource::class, 'Berhasil', [
            'product' => $product ? (new ProductResource($product))->resolve() : null,
        ]);
    }

    public function lowStock(Request $request): JsonResponse
    {
        $query = Product::query()->active()->lowStock()->with(['category:id,name', 'unit:id,abbreviation'])->orderBy('stock');

        return ApiResponse::paginated($query->paginate($this->perPage($request, 10)), ProductResource::class);
    }

    public function adjustments(Request $request): JsonResponse
    {
        $query = StockAdjustment::query()->with('user:id,name')->withCount('items')
            ->when($request->query('type'), fn ($q, $t) => $q->where('type', $t))
            ->when($request->query('search'), fn ($q, $s) => $q->where(fn ($w) => $w->where('number', 'like', "%{$s}%")->orWhere('reason', 'like', "%{$s}%")))
            ->when($request->query('from'), fn ($q, $d) => $q->whereDate('adjusted_at', '>=', $d))
            ->when($request->query('to'), fn ($q, $d) => $q->whereDate('adjusted_at', '<=', $d));
        $this->applySort($query, $request, ['adjusted_at', 'number'], 'adjusted_at');

        return ApiResponse::paginated($query->paginate($this->perPage($request)), StockAdjustmentResource::class);
    }

    public function showAdjustment(StockAdjustment $adjustment): JsonResponse
    {
        return ApiResponse::success(new StockAdjustmentResource($adjustment->load(['items.product', 'user'])));
    }

    public function adjust(StockAdjustmentRequest $request): JsonResponse
    {
        $adj = $this->inventory->adjust($request->user(), 'adjustment', $request->input('reason'), $request->input('items'), $request->input('note'));

        return ApiResponse::created(new StockAdjustmentResource($adj), "Penyesuaian stok {$adj->number} berhasil disimpan.");
    }

    public function opname(StockAdjustmentRequest $request): JsonResponse
    {
        $adj = $this->inventory->adjust($request->user(), 'opname', $request->input('reason'), $request->input('items'), $request->input('note'));

        return ApiResponse::created(new StockAdjustmentResource($adj), "Stock opname {$adj->number} berhasil disimpan.");
    }

    // ---------------------------------------------------------------- Pembelian

    public function purchases(Request $request): JsonResponse
    {
        $query = Purchase::query()->with(['supplier:id,name', 'user:id,name'])->withCount('items')
            ->when($request->query('search'), fn ($q, $s) => $q->where(fn ($w) => $w->where('purchase_number', 'like', "%{$s}%")->orWhere('supplier_invoice', 'like', "%{$s}%")))
            ->when($request->query('supplier_id'), fn ($q, $s) => $q->where('supplier_id', $s))
            ->when($request->query('from'), fn ($q, $d) => $q->whereDate('purchase_date', '>=', $d))
            ->when($request->query('to'), fn ($q, $d) => $q->whereDate('purchase_date', '<=', $d));
        $this->applySort($query, $request, ['purchase_date', 'purchase_number', 'total', 'created_at'], 'created_at');

        return ApiResponse::paginated($query->paginate($this->perPage($request)), PurchaseResource::class);
    }

    public function showPurchase(Purchase $purchase): JsonResponse
    {
        return ApiResponse::success(new PurchaseResource($purchase->load(['items.product', 'supplier', 'user'])));
    }

    public function storePurchase(PurchaseRequest $request): JsonResponse
    {
        $purchase = $this->inventory->purchase($request->user(), $request->validated());

        return ApiResponse::created(new PurchaseResource($purchase), "Pembelian {$purchase->purchase_number} berhasil disimpan. Stok telah diperbarui.");
    }
}
