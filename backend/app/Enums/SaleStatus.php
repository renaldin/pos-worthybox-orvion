<?php

namespace App\Enums;

enum SaleStatus: string
{
    case Completed = 'completed';
    case PartiallyReturned = 'partially_returned';
    case Returned = 'returned';
    case Void = 'void';

    public function label(): string
    {
        return match ($this) {
            self::Completed => 'Selesai',
            self::PartiallyReturned => 'Retur Sebagian',
            self::Returned => 'Diretur',
            self::Void => 'Dibatalkan',
        };
    }

    public static function values(): array
    {
        return array_column(self::cases(), 'value');
    }
}
