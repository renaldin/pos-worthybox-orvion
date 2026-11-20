<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Resources\HeldSaleResource;
use App\Models\HeldSale;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/** Transaksi yang ditahan (hold) — milik kasir masing-masing. */
class HeldSaleController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $items = HeldSale::with('customer:id,name,phone')->where('user_id', $request->user()->id)->latest()->get();

        return ApiResponse::success(HeldSaleResource::collection($items));
    }

    public function store(Request $request): JsonResponse
    {
        $data = $request->validate([
            'label' => ['nullable', 'string', 'max:100'],
            'customer_id' => ['nullable', 'integer', 'exists:customers,id'],
            'cart' => ['required', 'array'],
            'cart.items' => ['required', 'array', 'min:1'],
        ], ['cart.items.required' => 'Keranjang masih kosong.']);

        $held = HeldSale::create($data + ['user_id' => $request->user()->id]);

        return ApiResponse::created(new HeldSaleResource($held->load('customer')), 'Transaksi ditahan.');
    }

    public function destroy(Request $request, HeldSale $heldSale): JsonResponse
    {
        abort_if($heldSale->user_id !== $request->user()->id, 404);
        $heldSale->delete();

        return ApiResponse::success(null, 'Transaksi tertahan dihapus.');
    }
}
