<?php

namespace App\Support;

use Illuminate\Http\JsonResponse;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Pagination\LengthAwarePaginator;

class ApiResponse
{
    public static function success(mixed $data = null, string $message = 'Berhasil', int $status = 200, array $meta = []): JsonResponse
    {
        $payload = ['data' => $data, 'message' => $message];
        if ($meta) {
            $payload['meta'] = $meta;
        }

        return response()->json($payload, $status);
    }

    public static function created(mixed $data = null, string $message = 'Data berhasil disimpan'): JsonResponse
    {
        return self::success($data, $message, 201);
    }

    /**
     * Response list ter-paginate dengan format { data, message, meta }.
     */
    public static function paginated(LengthAwarePaginator $paginator, string $resourceClass, string $message = 'Berhasil', array $extraMeta = []): JsonResponse
    {
        /** @var AnonymousResourceCollection $collection */
        $collection = $resourceClass::collection($paginator->getCollection());

        return response()->json([
            'data' => $collection->resolve(request()),
            'message' => $message,
            'meta' => array_merge([
                'current_page' => $paginator->currentPage(),
                'per_page' => $paginator->perPage(),
                'total' => $paginator->total(),
                'last_page' => $paginator->lastPage(),
                'from' => $paginator->firstItem(),
                'to' => $paginator->lastItem(),
            ], $extraMeta),
        ]);
    }

    public static function error(string $message, int $status = 400, array $errors = []): JsonResponse
    {
        $payload = ['message' => $message];
        if ($errors) {
            $payload['errors'] = $errors;
        }

        return response()->json($payload, $status);
    }
}
