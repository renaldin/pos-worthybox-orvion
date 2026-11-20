<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\UserRequest;
use App\Http\Resources\UserResource;
use App\Models\User;
use App\Services\ActivityLogger;
use App\Support\ApiResponse;
use App\Support\Permissions;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\Rules\Password;

class UserController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $query = User::query()->with('roles:id,name')
            ->when($request->query('search'), fn ($q, $s) => $q->where(fn ($w) => $w->where('name', 'like', "%{$s}%")->orWhere('email', 'like', "%{$s}%")))
            ->when($request->query('role'), fn ($q, $r) => $q->role($r))
            ->when($request->query('status') === 'active', fn ($q) => $q->where('is_active', true))
            ->when($request->query('status') === 'inactive', fn ($q) => $q->where('is_active', false));
        $this->applySort($query, $request, ['name', 'email', 'last_login_at', 'created_at'], 'name', 'asc');

        return ApiResponse::paginated($query->paginate($this->perPage($request)), UserResource::class);
    }

    public function options(): JsonResponse
    {
        return ApiResponse::success(User::orderBy('name')->get(['id', 'name']));
    }

    public function store(UserRequest $request): JsonResponse
    {
        $this->guardOwnerRole($request);
        $user = DB::transaction(function () use ($request) {
            $user = User::create($request->safe()->only(['name', 'email', 'phone', 'password']) + ['is_active' => $request->boolean('is_active', true)]);
            $user->syncRoles($request->input('roles'));

            return $user;
        });
        ActivityLogger::log('user_create', "Menambah user {$user->name} ({$user->email}) dengan role ".implode(', ', $request->input('roles')), $user);

        return ApiResponse::created(new UserResource($user->load('roles')), 'User berhasil ditambahkan.');
    }

    public function show(User $user): JsonResponse
    {
        return ApiResponse::success(new UserResource($user->load('roles')));
    }

    public function update(UserRequest $request, User $user): JsonResponse
    {
        $this->authorize('update', $user);
        $this->guardOwnerRole($request);
        if ($user->id === $request->user()->id && $user->hasRole(Permissions::OWNER) && ! in_array(Permissions::OWNER, $request->input('roles'), true)) {
            return ApiResponse::error('Anda tidak dapat mencabut role Owner dari akun sendiri.', 422);
        }

        $data = $request->safe()->only(['name', 'email', 'phone']);
        if ($request->filled('password')) {
            $data['password'] = $request->input('password');
        }
        if ($request->has('is_active') && $user->id !== $request->user()->id) {
            $data['is_active'] = $request->boolean('is_active');
        }
        $oldRoles = $user->getRoleNames()->all();
        $user->update($data);
        $user->syncRoles($request->input('roles'));
        ActivityLogger::log('user_update', "Mengubah user {$user->name}", $user, ['roles_before' => $oldRoles, 'roles_after' => $request->input('roles')]);

        return ApiResponse::success(new UserResource($user->load('roles')), 'User berhasil diperbarui.');
    }

    public function toggleStatus(Request $request, User $user): JsonResponse
    {
        $this->authorize('update', $user);
        if ($user->id === $request->user()->id) {
            return ApiResponse::error('Anda tidak dapat menonaktifkan akun sendiri.', 422);
        }
        $user->update(['is_active' => ! $user->is_active]);
        if (! $user->is_active) {
            $user->tokens()->delete();
        }
        ActivityLogger::log('user_status', ($user->is_active ? 'Mengaktifkan' : 'Menonaktifkan')." user {$user->name}", $user);

        return ApiResponse::success(new UserResource($user->load('roles')), $user->is_active ? 'User diaktifkan.' : 'User dinonaktifkan.');
    }

    public function resetPassword(Request $request, User $user): JsonResponse
    {
        $this->authorize('update', $user);
        $request->validate(['password' => ['nullable', 'confirmed', Password::min(8)->letters()->numbers()]]);
        $password = $request->input('password') ?: Str::password(10, symbols: false);
        $user->update(['password' => $password]);
        $user->tokens()->delete();
        ActivityLogger::log('password_reset', "Reset password user {$user->name}", $user);

        return ApiResponse::success(['password' => $request->filled('password') ? null : $password], 'Password berhasil direset. User harus login ulang.');
    }

    public function destroy(Request $request, User $user): JsonResponse
    {
        if ($user->id === $request->user()->id) {
            return ApiResponse::error('Anda tidak dapat menghapus akun sendiri.', 422);
        }
        $this->authorize('delete', $user);
        if ($user->hasRole(Permissions::OWNER) && User::role(Permissions::OWNER)->count() <= 1) {
            return ApiResponse::error('Tidak dapat menghapus satu-satunya Owner.', 422);
        }
        $user->tokens()->delete();
        $user->delete();
        ActivityLogger::log('user_delete', "Menghapus user {$user->name} ({$user->email})", $user);

        return ApiResponse::success(null, 'User berhasil dihapus.');
    }

    /** Hanya Owner yang boleh memberikan role Owner. */
    private function guardOwnerRole(Request $request): void
    {
        if (in_array(Permissions::OWNER, (array) $request->input('roles'), true) && ! $request->user()->hasRole(Permissions::OWNER)) {
            abort(403, 'Hanya Owner yang dapat memberikan role Owner.');
        }
    }
}
