<?php

namespace App\Policies;

use App\Models\User;
use App\Support\Permissions;

class UserPolicy
{
    /** Hanya Owner yang boleh mengubah/menghapus akun Owner lain. */
    public function update(User $actor, User $target): bool
    {
        if ($target->hasRole(Permissions::OWNER) && ! $actor->hasRole(Permissions::OWNER)) {
            return false;
        }

        return $actor->can('users.update');
    }

    public function delete(User $actor, User $target): bool
    {
        if ($actor->id === $target->id) {
            return false;
        }
        if ($target->hasRole(Permissions::OWNER) && ! $actor->hasRole(Permissions::OWNER)) {
            return false;
        }

        return $actor->can('users.delete');
    }
}
