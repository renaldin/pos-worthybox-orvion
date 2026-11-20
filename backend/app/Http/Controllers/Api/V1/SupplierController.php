<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\SupplierRequest;
use App\Http\Resources\SupplierResource;
use App\Models\Supplier;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class SupplierController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $query = Supplier::query()->withCount('purchases')
            ->when($request->query('search'), fn ($q, $s) => $q->where(fn ($w) => $w->where('name', 'like', "%{$s}%")->orWhere('contact_person', 'like', "%{$s}%")->orWhere('phone', 'like', "%{$s}%")));
        $this->applySort($query, $request, ['name', 'contact_person', 'created_at', 'purchases_count'], 'name', 'asc');

        return ApiResponse::paginated($query->paginate($this->perPage($request)), SupplierResource::class);
    }

    public function options(): JsonResponse
    {
        return ApiResponse::success(Supplier::orderBy('name')->get(['id', 'name']));
    }

    public function store(SupplierRequest $request): JsonResponse
    {
        return ApiResponse::created(new SupplierResource(Supplier::create($request->validated())), 'Supplier berhasil ditambahkan.');
    }

    public function show(Supplier $supplier): JsonResponse
    {
        return ApiResponse::success(new SupplierResource($supplier->loadCount('purchases')));
    }

    public function update(SupplierRequest $request, Supplier $supplier): JsonResponse
    {
        $supplier->update($request->validated());

        return ApiResponse::success(new SupplierResource($supplier), 'Supplier berhasil diperbarui.');
    }

    public function destroy(Supplier $supplier): JsonResponse
    {
        $supplier->delete();

        return ApiResponse::success(null, 'Supplier berhasil dihapus.');
    }
}
