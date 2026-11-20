<?php

namespace App\Http\Controllers\Api\V1;

use App\Enums\SaleStatus;
use App\Http\Controllers\Controller;
use App\Http\Requests\CustomerRequest;
use App\Http\Resources\CustomerResource;
use App\Models\Customer;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class CustomerController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $query = Customer::query()
            ->withCount(['sales' => fn ($q) => $q->where('status', '!=', SaleStatus::Void->value)])
            ->withSum(['sales' => fn ($q) => $q->where('status', '!=', SaleStatus::Void->value)], 'grand_total')
            ->when($request->query('search'), fn ($q, $s) => $q->where(fn ($w) => $w->where('name', 'like', "%{$s}%")->orWhere('phone', 'like', "%{$s}%")->orWhere('code', 'like', "%{$s}%")));
        $this->applySort($query, $request, ['name', 'code', 'created_at', 'sales_count'], 'name', 'asc');

        return ApiResponse::paginated($query->paginate($this->perPage($request)), CustomerResource::class);
    }

    /** Pencarian cepat untuk kasir (maks 10 hasil). */
    public function search(Request $request): JsonResponse
    {
        $s = (string) $request->query('search', '');
        $items = Customer::query()
            ->when($s, fn ($q) => $q->where(fn ($w) => $w->where('name', 'like', "%{$s}%")->orWhere('phone', 'like', "%{$s}%")->orWhere('code', $s)))
            ->orderBy('name')->limit(10)->get();

        return ApiResponse::success(CustomerResource::collection($items));
    }

    public function store(CustomerRequest $request): JsonResponse
    {
        return ApiResponse::created(new CustomerResource(Customer::create($request->validated())), 'Pelanggan berhasil ditambahkan.');
    }

    public function show(Customer $customer): JsonResponse
    {
        return ApiResponse::success(new CustomerResource($customer->loadCount('sales')));
    }

    public function update(CustomerRequest $request, Customer $customer): JsonResponse
    {
        $customer->update($request->validated());

        return ApiResponse::success(new CustomerResource($customer), 'Pelanggan berhasil diperbarui.');
    }

    public function destroy(Customer $customer): JsonResponse
    {
        $customer->delete();

        return ApiResponse::success(null, 'Pelanggan berhasil dihapus.');
    }
}
