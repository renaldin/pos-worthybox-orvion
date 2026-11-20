<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\SettingRequest;
use App\Services\ActivityLogger;
use App\Services\SettingService;
use App\Support\ApiResponse;
use App\Support\Uploads;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class SettingController extends Controller
{
    public function __construct(private SettingService $settings) {}

    public function publicSettings(): JsonResponse
    {
        return ApiResponse::success($this->settings->publicSettings());
    }

    /** Semua user login boleh membaca pengaturan (dibutuhkan kasir untuk pajak & struk). */
    public function show(): JsonResponse
    {
        return ApiResponse::success($this->settings->forClient());
    }

    public function update(SettingRequest $request): JsonResponse
    {
        $this->settings->set($request->validated());
        ActivityLogger::log('settings_update', 'Mengubah pengaturan: '.implode(', ', array_keys($request->validated())), null, $request->validated());

        return ApiResponse::success($this->settings->forClient(), 'Pengaturan berhasil disimpan.');
    }

    public function uploadLogo(Request $request): JsonResponse
    {
        $request->validate(['logo' => ['required', 'image', 'mimes:jpg,jpeg,png,webp', 'max:1024']], [], ['logo' => 'logo']);
        $path = Uploads::store($request->file('logo'), 'store', $this->settings->get('store_logo'));
        $this->settings->set(['store_logo' => $path]);

        return ApiResponse::success($this->settings->forClient(), 'Logo toko berhasil diunggah.');
    }

    public function deleteLogo(): JsonResponse
    {
        Uploads::delete($this->settings->get('store_logo'));
        $this->settings->set(['store_logo' => null]);

        return ApiResponse::success($this->settings->forClient(), 'Logo toko dihapus.');
    }
}
