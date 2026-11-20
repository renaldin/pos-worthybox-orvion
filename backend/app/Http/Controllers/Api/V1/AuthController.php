<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\LoginRequest;
use App\Http\Requests\PasswordRequest;
use App\Http\Requests\ProfileRequest;
use App\Http\Resources\UserResource;
use App\Models\User;
use App\Services\ActivityLogger;
use App\Support\ApiResponse;
use App\Support\Uploads;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;

class AuthController extends Controller
{
    public function login(LoginRequest $request): JsonResponse
    {
        $user = User::where('email', $request->string('email')->lower()->toString())->first();

        if (! $user || ! Hash::check($request->password, $user->password)) {
            ActivityLogger::log('login_failed', 'Percobaan login gagal untuk '.$request->email, $user, [], $user);

            return ApiResponse::error('Email atau password salah.', 422, ['email' => ['Email atau password salah.']]);
        }
        if (! $user->is_active) {
            return ApiResponse::error('Akun Anda telah dinonaktifkan. Hubungi administrator.', 403);
        }

        $token = $user->createToken($request->input('device_name') ?: 'web')->plainTextToken;
        $user->forceFill(['last_login_at' => now()])->save();
        ActivityLogger::log('login', 'Login ke aplikasi', $user, [], $user);

        return ApiResponse::success([
            'token' => $token,
            'token_type' => 'Bearer',
            'user' => (new UserResource($user->load('roles')))->withPermissions(),
        ], 'Login berhasil. Selamat datang, '.$user->name.'!');
    }

    public function logout(Request $request): JsonResponse
    {
        ActivityLogger::log('logout', 'Logout dari aplikasi');
        $request->user()->currentAccessToken()?->delete();

        return ApiResponse::success(null, 'Anda telah logout.');
    }

    public function me(Request $request): JsonResponse
    {
        $user = $request->user()->load(['roles', 'activeShift']);
        $data = (new UserResource($user))->withPermissions()->resolve($request);
        $data['active_shift'] = $user->activeShift ? [
            'id' => $user->activeShift->id,
            'opened_at' => $user->activeShift->opened_at->toIso8601String(),
            'opening_cash' => $user->activeShift->opening_cash,
        ] : null;

        return ApiResponse::success($data);
    }

    public function updateProfile(ProfileRequest $request): JsonResponse
    {
        $user = $request->user();
        $user->fill($request->only('name', 'email', 'phone'));
        if ($request->hasFile('avatar')) {
            $user->avatar_path = Uploads::store($request->file('avatar'), 'avatars', $user->avatar_path);
        }
        $user->save();

        return ApiResponse::success((new UserResource($user->load('roles')))->withPermissions(), 'Profil berhasil diperbarui.');
    }

    public function updatePassword(PasswordRequest $request): JsonResponse
    {
        $user = $request->user();
        $user->update(['password' => $request->password]);
        // Cabut semua token lain (sesi di perangkat lain)
        $currentId = $user->currentAccessToken()?->id ?? null;
        $user->tokens()->when($currentId, fn ($q) => $q->where('id', '!=', $currentId))->delete();

        return ApiResponse::success(null, 'Password berhasil diubah.');
    }
}
