<?php

namespace App\Support;

class Money
{
    public static function format(int|float|null $amount): string
    {
        return 'Rp '.number_format((float) $amount, 0, ',', '.');
    }

    /**
     * Hitung nilai diskon (percent atau nominal) dan batasi agar tidak melebihi basis.
     */
    public static function discount(int $base, ?string $type, int|float $value): int
    {
        if (! $type || $value <= 0 || $base <= 0) {
            return 0;
        }
        $amount = $type === 'percent'
            ? (int) round($base * min((float) $value, 100) / 100)
            : (int) $value;

        return max(0, min($amount, $base));
    }
}
