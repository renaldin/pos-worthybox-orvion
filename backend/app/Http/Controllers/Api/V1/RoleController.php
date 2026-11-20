<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\RoleRequest;
use App\Http\Resources\RoleResource;
use App\Models\User;
use App\Services\ActivityLogger;
use App\Support\ApiResponse;
use App\Support\Permissions;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\DB;
use Spatie\Permission\Models\Role;
use Spatie\Permission\PermissionRegistrar;

class RoleController extends Controller
{
    public function index(): JsonResponse
    {
        $counts = $this->userCounts();
        $roles = Role::with('permissions:id,name')->orderBy('id')->get()
            ->each(fn (Role $r) => $r->setAttribute('users_count', $counts[$r->id] ?? 0));

        return ApiResponse::success(RoleResource::collection($roles));
    }

    /** Daftar permission dikelompokkan per modul (untuk checkbox). */
    public function permissions(): JsonResponse
    {
        $modules = [];
        foreach (Permissions::MODULES as $key => $def) {
            $modules[] = [
                'module' => $key,
                'label' => $def['label'],
                'permissions' => collect($def['actions'])->map(fn ($label, $action) => ['name' => "{$key}.{$action}", 'label' => $label])->values(),
            ];
        }

        return ApiResponse::success($modules);
    }

    public function show(Role $role): JsonResponse
    {
        return ApiResponse::success(new RoleResource($role->load('permissions:id,name')->setAttribute('users_count', $this->userCounts()[$role->id] ?? 0)));
    }

    public function store(RoleRequest $request): JsonResponse
    {
        $role = Role::create(['name' => $request->input('name'), 'guard_name' => 'web']);
        $role->syncPermissions($request->input('permissions', []));
        ActivityLogger::log('role_update', "Membuat role {$role->name}", $role, ['permissions' => $request->input('permissions', [])]);

        return ApiResponse::created(new RoleResource($role->load('permissions')), 'Role berhasil dibuat.');
    }

    public function update(RoleRequest $request, Role $role): JsonResponse
    {
        if ($role->name === Permissions::OWNER) {
            return ApiResponse::error('Role Owner selalu memiliki akses penuh dan tidak dapat diubah.', 422);
        }
        if (in_array($role->name, array_keys(Permissions::defaultRoles()), true) && $request->input('name') !== $role->name) {
            return ApiResponse::error('Nama role bawaan tidak dapat diubah.', 422);
        }
        $role->update(['name' => $request->input('name')]);
        $role->syncPermissions($request->input('permissions', []));
        app(PermissionRegistrar::class)->forgetCachedPermissions();
        ActivityLogger::log('role_update', "Mengubah permission role {$role->name}", $role, ['permissions' => $request->input('permissions', [])]);

        return ApiResponse::success(new RoleResource($role->load('permissions')), 'Role berhasil diperbarui.');
    }

    public function destroy(Role $role): JsonResponse
    {
        if (in_array($role->name, array_keys(Permissions::defaultRoles()), true)) {
            return ApiResponse::error('Role bawaan tidak dapat dihapus.', 422);
        }
        if (($this->userCounts()[$role->id] ?? 0) > 0) {
            return ApiResponse::error('Role masih digunakan oleh user. Pindahkan user ke role lain terlebih dahulu.', 409);
        }
        $role->delete();
        ActivityLogger::log('role_update', "Menghapus role {$role->name}");

        return ApiResponse::success(null, 'Role berhasil dihapus.');
    }

    /**
     * Jumlah user per role. Dihitung langsung dari tabel pivot karena relasi users() milik
     * spatie bergantung pada guard default (yang berubah menjadi "sanctum" saat request API).
     *
     * @return array<int,int>
     */
    private function userCounts(): array
    {
        return DB::table(config('permission.table_names.model_has_roles'))
            ->where('model_type', (new User)->getMorphClass())
            ->selectRaw('role_id, COUNT(*) as total')->groupBy('role_id')
            ->pluck('total', 'role_id')->map(fn ($v) => (int) $v)->all();
    }
}
