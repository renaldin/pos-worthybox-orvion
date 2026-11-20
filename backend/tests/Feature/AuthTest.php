<?php

namespace Tests\Feature;

use Tests\TestCase;

class AuthTest extends TestCase
{
    public function test_user_can_login_and_receive_token_with_permissions(): void
    {
        $this->makeUser('Kasir', ['email' => 'kasir@uji.com']);

        $res = $this->postJson('/api/v1/auth/login', ['email' => 'kasir@uji.com', 'password' => 'Rahasia123']);

        $res->assertOk()
            ->assertJsonStructure(['data' => ['token', 'token_type', 'user' => ['id', 'name', 'roles', 'permissions']], 'message'])
            ->assertJsonPath('data.token_type', 'Bearer');
        $this->assertContains('pos.access', $res->json('data.user.permissions'));
        $this->assertNotContains('products.create', $res->json('data.user.permissions'));
        $this->assertDatabaseHas('activity_logs', ['action' => 'login']);
    }

    public function test_login_fails_with_wrong_password_with_indonesian_message(): void
    {
        $this->makeUser('Kasir', ['email' => 'kasir@uji.com']);

        $this->postJson('/api/v1/auth/login', ['email' => 'kasir@uji.com', 'password' => 'salah'])
            ->assertStatus(422)
            ->assertJsonPath('message', 'Email atau password salah.');
    }

    public function test_inactive_user_cannot_login(): void
    {
        $this->makeUser('Kasir', ['email' => 'off@uji.com', 'is_active' => false]);

        $this->postJson('/api/v1/auth/login', ['email' => 'off@uji.com', 'password' => 'Rahasia123'])->assertStatus(403);
    }

    public function test_login_is_rate_limited(): void
    {
        for ($i = 0; $i < 5; $i++) {
            $this->postJson('/api/v1/auth/login', ['email' => 'x@uji.com', 'password' => 'salah'])->assertStatus(422);
        }
        $this->postJson('/api/v1/auth/login', ['email' => 'x@uji.com', 'password' => 'salah'])
            ->assertStatus(429);
        $this->assertStringContainsString('Terlalu banyak percobaan', $this->postJson('/api/v1/auth/login', ['email' => 'x@uji.com', 'password' => 'salah'])->json('message'));
    }

    public function test_protected_endpoint_requires_token(): void
    {
        $this->getJson('/api/v1/auth/me')
            ->assertStatus(401)
            ->assertJsonPath('message', 'Sesi Anda telah berakhir. Silakan login kembali.');
    }

    public function test_logout_revokes_token(): void
    {
        $this->makeUser('Kasir', ['email' => 'kasir@uji.com']);
        $token = $this->postJson('/api/v1/auth/login', ['email' => 'kasir@uji.com', 'password' => 'Rahasia123'])->json('data.token');

        $this->withToken($token)->getJson('/api/v1/auth/me')->assertOk();
        $this->withToken($token)->postJson('/api/v1/auth/logout')->assertOk();
        $this->assertDatabaseCount('personal_access_tokens', 0);
    }

    public function test_user_can_change_password(): void
    {
        $this->actingAsRole('Kasir');

        $this->putJson('/api/v1/auth/password', ['current_password' => 'salah', 'password' => 'BaruSekali1', 'password_confirmation' => 'BaruSekali1'])
            ->assertStatus(422)->assertJsonValidationErrors('current_password');
    }
}
