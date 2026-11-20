<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\ShiftRequest;
use App\Http\Resources\ShiftResource;
use App\Models\Shift;
use App\Services\ShiftService;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class ShiftController extends Controller
{
    public function __construct(private ShiftService $shifts) {}

    public function current(Request $request): JsonResponse
    {
        $shift = $request->user()->activeShift()->with('user:id,name')->first();
        if (! $shift) {
            return ApiResponse::success(null, 'Tidak ada shift aktif.');
        }

        return ApiResponse::success($this->withSummary($shift));
    }

    public function open(ShiftRequest $request): JsonResponse
    {
        $shift = $this->shifts->open($request->user(), (int) $request->opening_cash, $request->notes);

        return ApiResponse::created($this->withSummary($shift->load('user:id,name')), 'Shift berhasil dibuka. Selamat bekerja!');
    }

    public function close(ShiftRequest $request, Shift $shift): JsonResponse
    {
        $user = $request->user();
        if ($shift->user_id !== $user->id && ! $user->can('shifts.view-all')) {
            return ApiResponse::error('Anda tidak dapat menutup shift milik kasir lain.', 403);
        }
        $shift = $this->shifts->close($shift, (int) $request->actual_cash, $request->notes);

        return ApiResponse::success($this->withSummary($shift), 'Shift berhasil ditutup.');
    }

    public function index(Request $request): JsonResponse
    {
        $user = $request->user();
        $query = Shift::query()->with('user:id,name')->withCount('sales')
            ->when(! $user->can('shifts.view-all'), fn ($q) => $q->where('user_id', $user->id))
            ->when($request->query('user_id'), fn ($q, $u) => $q->where('user_id', $u))
            ->when($request->query('status'), fn ($q, $s) => $q->where('status', $s))
            ->when($request->query('from'), fn ($q, $d) => $q->whereDate('opened_at', '>=', $d))
            ->when($request->query('to'), fn ($q, $d) => $q->whereDate('opened_at', '<=', $d));
        $this->applySort($query, $request, ['opened_at', 'closed_at', 'difference'], 'opened_at');

        return ApiResponse::paginated($query->paginate($this->perPage($request)), ShiftResource::class);
    }

    public function show(Request $request, Shift $shift): JsonResponse
    {
        $user = $request->user();
        if ($shift->user_id !== $user->id && ! $user->can('shifts.view-all')) {
            return ApiResponse::error('Anda tidak memiliki akses ke shift ini.', 403);
        }

        return ApiResponse::success($this->withSummary($shift->load('user:id,name')));
    }

    private function withSummary(Shift $shift): array
    {
        return (new ShiftResource($shift))->resolve() + ['summary' => $this->shifts->summary($shift)];
    }
}
