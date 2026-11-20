<?php

namespace App\Http\Resources;

use App\Support\Permissions;
use App\Support\Uploads;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** @mixin \App\Models\User */
class UserResource extends JsonResource
{
    public bool $withPermissions = false;

    public function withPermissions(): static
    {
        $this->withPermissions = true;

        return $this;
    }

    public function toArray(Request $request): array
    {
        $data = [
            'id' => $this->id,
            'name' => $this->name,
            'email' => $this->email,
            'phone' => $this->phone,
            'avatar_url' => Uploads::url($this->avatar_path),
            'is_active' => $this->is_active,
            'last_login_at' => $this->last_login_at?->toIso8601String(),
            'roles' => $this->whenLoaded('roles', fn () => $this->roles->pluck('name')),
            'role_ids' => $this->whenLoaded('roles', fn () => $this->roles->pluck('id')),
            'created_at' => $this->created_at?->toIso8601String(),
        ];

        if ($this->withPermissions) {
            $data['permissions'] = $this->hasRole(Permissions::OWNER)
                ? Permissions::all()
                : $this->getAllPermissions()->pluck('name')->values();
            $data['is_owner'] = $this->hasRole(Permissions::OWNER);
        }

        return $data;
    }
}
