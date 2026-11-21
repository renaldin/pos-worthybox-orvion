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

    public function summary(Request $request): JsonResponse
    {
        $data = $this->reports->dashboardSummary();
        if (! $request->user()->can('products.view-cost')) {
            $data['today']['profit'] = null;
            $data['yesterday']['profit'] = null;
        }

        return ApiResponse::success($data);
    }

    public function salesChart(Request $request): JsonResponse
    {
        $days = in_array((int) $request->query('days'), [7, 14, 30, 90], true) ? (int) $request->query('days') : 7;

        $rows = $this->reports->salesChart($days);
        if (! $request->user()->can('products.view-cost')) {
            $rows = array_map(fn ($r) => ['profit' => null] + $r, array_map(fn ($r) => array_diff_key($r, ['profit' => 1]), $rows));
        }

        return ApiResponse::success($rows);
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
