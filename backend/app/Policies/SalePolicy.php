<?php

namespace App\Policies;

use App\Models\Sale;
use App\Models\User;

class SalePolicy
{
    public function viewAny(User $user): bool
    {
        return $user->can('sales.view-all') || $user->can('sales.view-own');
    }

    /** Kasir hanya boleh melihat transaksi miliknya sendiri. */
    public function view(User $user, Sale $sale): bool
    {
        return $user->can('sales.view-all') || ($user->can('sales.view-own') && $sale->user_id === $user->id);
    }

    public function void(User $user, Sale $sale): bool
    {
        return $user->can('sales.void');
    }

    public function return(User $user, Sale $sale): bool
    {
        return $user->can('sales.return');
    }
}
