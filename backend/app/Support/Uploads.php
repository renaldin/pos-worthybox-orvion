<?php

namespace App\Support;

use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;

/**
 * Helper upload file.
 *
 * Default disk "public_uploads" menulis langsung ke folder public/uploads sehingga
 * TIDAK membutuhkan `php artisan storage:link` (sering tidak bisa di shared hosting).
 * Ubah UPLOAD_DISK=public di .env jika symlink storage tersedia.
 */
class Uploads
{
    public static function disk(): string
    {
        return config('filesystems.upload_disk', 'public_uploads');
    }

    public static function store(UploadedFile $file, string $directory, ?string $old = null): string
    {
        if ($old) {
            self::delete($old);
        }
        $name = Str::random(32).'.'.strtolower($file->getClientOriginalExtension() ?: $file->extension());

        return $file->storeAs($directory, $name, self::disk());
    }

    public static function delete(?string $path): void
    {
        if ($path && Storage::disk(self::disk())->exists($path)) {
            Storage::disk(self::disk())->delete($path);
        }
    }

    public static function url(?string $path): ?string
    {
        if (! $path) {
            return null;
        }
        if (Str::startsWith($path, ['http://', 'https://'])) {
            return $path;
        }

        return Storage::disk(self::disk())->url($path);
    }
}
