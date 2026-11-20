<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\CategoryRequest;
use App\Http\Resources\CategoryResource;
use App\Models\Category;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Str;

class CategoryController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $query = Category::query()->withCount('products')
            ->when($request->query('search'), fn ($q, $s) => $q->where('name', 'like', "%{$s}%"));
        $this->applySort($query, $request, ['name', 'created_at', 'products_count'], 'name', 'asc');

        return ApiResponse::paginated($query->paginate($this->perPage($request)), CategoryResource::class);
    }

    public function options(): JsonResponse
    {
        return ApiResponse::success(Category::orderBy('name')->get(['id', 'name']));
    }

    public function store(CategoryRequest $request): JsonResponse
    {
        $category = Category::create($request->validated() + ['slug' => $this->slug($request->name)]);

        return ApiResponse::created(new CategoryResource($category), 'Kategori berhasil ditambahkan.');
    }

    public function show(Category $category): JsonResponse
    {
        return ApiResponse::success(new CategoryResource($category->loadCount('products')));
    }

    public function update(CategoryRequest $request, Category $category): JsonResponse
    {
        $data = $request->validated();
        if ($category->name !== $data['name']) {
            $data['slug'] = $this->slug($data['name'], $category->id);
        }
        $category->update($data);

        return ApiResponse::success(new CategoryResource($category), 'Kategori berhasil diperbarui.');
    }

    public function destroy(Category $category): JsonResponse
    {
        if ($category->products()->exists()) {
            return ApiResponse::error('Kategori tidak dapat dihapus karena masih digunakan oleh produk.', 409);
        }
        $category->delete();

        return ApiResponse::success(null, 'Kategori berhasil dihapus.');
    }

    private function slug(string $name, ?int $ignoreId = null): string
    {
        $base = Str::slug($name) ?: 'kategori';
        $slug = $base;
        $i = 2;
        while (Category::withTrashed()->where('slug', $slug)->when($ignoreId, fn ($q) => $q->where('id', '!=', $ignoreId))->exists()) {
            $slug = $base.'-'.$i++;
        }

        return $slug;
    }
}
