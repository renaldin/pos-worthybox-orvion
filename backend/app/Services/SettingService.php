<?php

namespace App\Services;

use App\Models\Setting;
use App\Support\Uploads;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Schema;

class SettingService
{
    private const CACHE_KEY = 'app_settings';

    /** Nilai bawaan dan tipe tiap pengaturan. */
    public const DEFAULTS = [
        'store_name' => ['value' => 'Toko Saya', 'type' => 'string', 'group' => 'store'],
        'store_address' => ['value' => 'Jl. Contoh No. 1, Jakarta', 'type' => 'string', 'group' => 'store'],
        'store_phone' => ['value' => '0812-0000-0000', 'type' => 'string', 'group' => 'store'],
        'store_email' => ['value' => '', 'type' => 'string', 'group' => 'store'],
        'store_logo' => ['value' => null, 'type' => 'string', 'group' => 'store'],
        'tax_enabled' => ['value' => false, 'type' => 'bool', 'group' => 'tax'],
        'tax_name' => ['value' => 'PPN', 'type' => 'string', 'group' => 'tax'],
        'tax_rate' => ['value' => 11, 'type' => 'float', 'group' => 'tax'],
        'tax_inclusive' => ['value' => false, 'type' => 'bool', 'group' => 'tax'],
        'receipt_header' => ['value' => '', 'type' => 'string', 'group' => 'receipt'],
        'receipt_footer' => ['value' => 'Terima kasih atas kunjungan Anda!', 'type' => 'string', 'group' => 'receipt'],
        'receipt_paper' => ['value' => '58', 'type' => 'string', 'group' => 'receipt'],
        'receipt_show_logo' => ['value' => true, 'type' => 'bool', 'group' => 'receipt'],
        'invoice_prefix' => ['value' => 'INV', 'type' => 'string', 'group' => 'receipt'],
        'low_stock_alert' => ['value' => true, 'type' => 'bool', 'group' => 'stock'],
    ];

    public function all(): array
    {
        return Cache::rememberForever(self::CACHE_KEY, function () {
            $stored = Schema::hasTable('settings') ? Setting::pluck('value', 'key')->all() : [];
            $result = [];
            foreach (self::DEFAULTS as $key => $def) {
                $raw = array_key_exists($key, $stored) ? $stored[$key] : $def['value'];
                $result[$key] = $this->cast($raw, $def['type']);
            }

            return $result;
        });
    }

    public function get(string $key, mixed $default = null): mixed
    {
        return $this->all()[$key] ?? $default;
    }

    public function set(array $values): void
    {
        foreach ($values as $key => $value) {
            if (! array_key_exists($key, self::DEFAULTS)) {
                continue;
            }
            if (is_bool($value)) {
                $value = $value ? '1' : '0';
            }
            Setting::updateOrCreate(['key' => $key], ['value' => $value, 'group' => self::DEFAULTS[$key]['group']]);
        }
        Cache::forget(self::CACHE_KEY);
    }

    /** Pengaturan + URL logo untuk dikirim ke frontend. */
    public function forClient(): array
    {
        $all = $this->all();
        $all['store_logo_url'] = Uploads::url($all['store_logo']);

        return $all;
    }

    /** Pengaturan yang aman dibuka tanpa login (halaman login). */
    public function publicSettings(): array
    {
        $all = $this->forClient();

        return [
            'store_name' => $all['store_name'],
            'store_logo_url' => $all['store_logo_url'],
        ];
    }

    private function cast(mixed $value, string $type): mixed
    {
        return match ($type) {
            'bool' => filter_var($value, FILTER_VALIDATE_BOOLEAN),
            'float' => (float) $value,
            'int' => (int) $value,
            default => $value,
        };
    }
}
