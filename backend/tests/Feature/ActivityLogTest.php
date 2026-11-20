<?php

namespace Tests\Feature;

use App\Models\ActivityLog;
use App\Services\ActivityLogger;
use Tests\TestCase;

class ActivityLogTest extends TestCase
{
    public function test_owner_can_export_logs_as_csv_with_filters(): void
    {
        $owner = $this->actingAsRole('Owner');
        ActivityLogger::log('login', 'Login berhasil', null, [], $owner);
        ActivityLogger::log('price_change', 'Harga "Kopi; Susu" diubah', null, ['old' => 5000, 'new' => 6000], $owner);

        $res = $this->get('/api/v1/activity-logs/export?action=price_change');
        $res->assertOk();
        $this->assertStringContainsString('text/csv', $res->headers->get('Content-Type'));
        $this->assertStringContainsString('log-aktivitas-', $res->headers->get('Content-Disposition'));

        $csv = $res->streamedContent();
        $this->assertStringStartsWith("\xEF\xBB\xBF", $csv);
        $this->assertStringContainsString('"Harga ""Kopi; Susu"" diubah"', $csv);
        $this->assertStringNotContainsString('Login berhasil', $csv);

        $this->assertDatabaseHas('activity_logs', ['action' => 'logs_export']);
    }

    public function test_owner_can_clear_all_logs_and_an_audit_entry_remains(): void
    {
        $owner = $this->actingAsRole('Owner');
        foreach (range(1, 7) as $i) {
            ActivityLogger::log('login', "Login {$i}", null, [], $owner);
        }

        $this->deleteJson('/api/v1/activity-logs')->assertOk()->assertJsonPath('data.deleted', 7);

        $this->assertSame(1, ActivityLog::count());
        $this->assertDatabaseHas('activity_logs', ['action' => 'logs_clear', 'user_id' => $owner->id]);
    }

    public function test_admin_can_export_but_not_clear(): void
    {
        $this->actingAsRole('Admin');

        $this->get('/api/v1/activity-logs/export')->assertOk();
        $this->deleteJson('/api/v1/activity-logs')->assertStatus(403);
    }

    public function test_kasir_cannot_export_or_clear(): void
    {
        $this->actingAsRole('Kasir');

        $this->getJson('/api/v1/activity-logs/export')->assertStatus(403);
        $this->deleteJson('/api/v1/activity-logs')->assertStatus(403);
    }
}
