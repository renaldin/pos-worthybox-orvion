<?php

namespace App\Http\Resources;

use App\Support\Permissions;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** @mixin \Spatie\Permission\Models\Role */
class RoleResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'name' => $this->name,
            'is_system' => in_array($this->name, array_keys(Permissions::defaultRoles()), true),
            'is_owner' => $this->name === Permissions::OWNER,
            'users_count' => $this->users_count ?? null,
            'permissions' => $this->whenLoaded('permissions', fn () => $this->name === Permissions::OWNER ? Permissions::all() : $this->permissions->pluck('name')),
            'permissions_count' => $this->whenLoaded('permissions', fn () => $this->name === Permissions::OWNER ? count(Permissions::all()) : $this->permissions->count()),
            'created_at' => $this->created_at?->toIso8601String(),
        ];
    }
}
