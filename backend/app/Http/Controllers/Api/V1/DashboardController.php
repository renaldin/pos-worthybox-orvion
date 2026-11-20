<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Resources\ProductResource;
use App\Http\Resources\SaleResource;
use App\Models\Product;
use App\Services\ReportService;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class DashboardController extends Controller
{
    public function __construct(private ReportService $reports) {}

    public function summary(): JsonResponse
    {
        return ApiResponse::success($this->reports->dashboardSummary());
    }

    public function salesChart(Request $request): JsonResponse
    {
        $days = in_array((int) $request->query('days'), [7, 14, 30, 90], true) ? (int) $request->query('days') : 7;

        return ApiResponse::success($this->reports->salesChart($days));
    }

    public function topProducts(Request $request): JsonResponse
    {
        $days = in_array((int) $request->query('days'), [7, 30, 90], true) ? (int) $request->query('days') : 30;

        return ApiResponse::success($this->reports->topProducts($days, 5));
    }

    public function paymentMethods(Request $request): JsonResponse
    {
        $days = in_array((int) $request->query('days'), [7, 30, 90], true) ? (int) $request->query('days') : 30;

        return ApiResponse::success($this->reports->byPaymentMethod(now()->subDays($days - 1), now())['rows']);
    }

    public function recentSales(Request $request): JsonResponse
    {
        $user = $request->user();
        $userId = $user->can('sales.view-all') ? null : $user->id;

        return ApiResponse::success(SaleResource::collection($this->reports->recentSales(8, $userId)));
    }

    public function lowStock(): JsonResponse
    {
        $items = Product::active()->lowStock()->with('unit:id,abbreviation')->orderBy('stock')->limit(8)->get();

        return ApiResponse::success(ProductResource::collection($items));
    }
}
