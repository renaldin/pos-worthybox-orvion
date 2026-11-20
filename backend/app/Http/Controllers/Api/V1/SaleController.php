<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\CheckoutRequest;
use App\Http\Requests\ReturnRequest;
use App\Http\Resources\SaleResource;
use App\Http\Resources\SaleReturnResource;
use App\Models\Sale;
use App\Models\SaleReturn;
use App\Services\CheckoutService;
use App\Services\SaleReversalService;
use App\Services\SettingService;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class SaleController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $this->authorize('viewAny', Sale::class);
        $user = $request->user();

        $query = Sale::query()->with(['user:id,name', 'customer:id,name,phone', 'payments'])
            ->when(! $user->can('sales.view-all'), fn ($q) => $q->where('user_id', $user->id))
            ->when($request->query('search'), fn ($q, $s) => $q->where(fn ($w) => $w->where('invoice_number', 'like', "%{$s}%")
                ->orWhereHas('customer', fn ($c) => $c->where('name', 'like', "%{$s}%"))))
            ->when($request->query('from'), fn ($q, $d) => $q->whereDate('sold_at', '>=', $d))
            ->when($request->query('to'), fn ($q, $d) => $q->whereDate('sold_at', '<=', $d))
            ->when($request->query('user_id'), fn ($q, $u) => $q->where('user_id', $u))
            ->when($request->query('status'), fn ($q, $s) => $q->where('status', $s))
            ->when($request->query('shift_id'), fn ($q, $s) => $q->where('shift_id', $s))
            ->when($request->query('payment_method'), fn ($q, $m) => $q->whereHas('payments', fn ($p) => $p->where('method', $m)));
        $this->applySort($query, $request, ['sold_at', 'invoice_number', 'grand_total'], 'sold_at');

        $paginator = $query->paginate($this->perPage($request));

        return ApiResponse::paginated($paginator, SaleResource::class);
    }

    public function store(CheckoutRequest $request, CheckoutService $checkout): JsonResponse
    {
        $sale = $checkout->checkout($request->user(), $request->validated());

        return ApiResponse::created(new SaleResource($sale), "Transaksi {$sale->invoice_number} berhasil.");
    }

    public function show(Sale $sale): JsonResponse
    {
        $this->authorize('view', $sale);

        return ApiResponse::success(new SaleResource($sale->load(['items', 'payments', 'customer', 'user', 'voider', 'returns.items.saleItem', 'returns.user'])));
    }

    /** Data struk: transaksi + pengaturan toko. */
    public function receipt(Sale $sale, SettingService $settings): JsonResponse
    {
        $this->authorize('view', $sale);
        $s = $settings->forClient();

        return ApiResponse::success([
            'sale' => new SaleResource($sale->load(['items', 'payments', 'customer', 'user'])),
            'store' => [
                'name' => $s['store_name'],
                'address' => $s['store_address'],
                'phone' => $s['store_phone'],
                'logo_url' => $s['receipt_show_logo'] ? $s['store_logo_url'] : null,
                'header' => $s['receipt_header'],
                'footer' => $s['receipt_footer'],
                'paper' => $s['receipt_paper'],
                'tax_name' => $s['tax_name'],
            ],
        ]);
    }

    public function void(Request $request, Sale $sale, SaleReversalService $service): JsonResponse
    {
        $this->authorize('void', $sale);
        $data = $request->validate(['reason' => ['required', 'string', 'min:5', 'max:255']], [], ['reason' => 'alasan']);
        $sale = $service->void($sale, $request->user(), $data['reason']);

        return ApiResponse::success(new SaleResource($sale), "Transaksi {$sale->invoice_number} berhasil di-void.");
    }

    public function return(ReturnRequest $request, Sale $sale, SaleReversalService $service): JsonResponse
    {
        $this->authorize('return', $sale);
        $return = $service->return($sale, $request->user(), $request->input('items'), $request->input('reason'), $request->input('refund_method'));

        return ApiResponse::created(new SaleReturnResource($return), "Retur {$return->return_number} berhasil diproses.");
    }

    public function returns(Request $request): JsonResponse
    {
        $query = SaleReturn::query()->with(['sale:id,invoice_number', 'user:id,name', 'items.saleItem'])
            ->when($request->query('search'), fn ($q, $s) => $q->where(fn ($w) => $w->where('return_number', 'like', "%{$s}%")
                ->orWhereHas('sale', fn ($x) => $x->where('invoice_number', 'like', "%{$s}%"))))
            ->when($request->query('from'), fn ($q, $d) => $q->whereDate('returned_at', '>=', $d))
            ->when($request->query('to'), fn ($q, $d) => $q->whereDate('returned_at', '<=', $d));
        $this->applySort($query, $request, ['returned_at', 'total_refund'], 'returned_at');

        return ApiResponse::paginated($query->paginate($this->perPage($request)), SaleReturnResource::class);
    }
}
