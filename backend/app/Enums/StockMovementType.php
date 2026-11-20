<?php

namespace App\Enums;

enum StockMovementType: string
{
    case Initial = 'initial';
    case Sale = 'sale';
    case Purchase = 'purchase';
    case Adjustment = 'adjustment';
    case Opname = 'opname';
    case Return = 'return';
    case Void = 'void';

    public function label(): string
    {
        return match ($this) {
            self::Initial => 'Stok Awal',
            self::Sale => 'Penjualan',
            self::Purchase => 'Pembelian',
            self::Adjustment => 'Penyesuaian',
            self::Opname => 'Stock Opname',
            self::Return => 'Retur Penjualan',
            self::Void => 'Void Transaksi',
        };
    }
}
