<?php

use App\Exceptions\BusinessException;
use App\Http\Middleware\EnsureUserIsActive;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Auth\AuthenticationException;
use Illuminate\Database\Eloquent\ModelNotFoundException;
use Illuminate\Database\QueryException;
use Illuminate\Foundation\Application;
use Illuminate\Foundation\Configuration\Exceptions;
use Illuminate\Foundation\Configuration\Middleware;
use Illuminate\Http\Exceptions\ThrottleRequestsException;
use Illuminate\Http\Request;
use Illuminate\Validation\ValidationException;
use Spatie\Permission\Exceptions\UnauthorizedException;
use Spatie\Permission\Middleware\PermissionMiddleware;
use Spatie\Permission\Middleware\RoleMiddleware;
use Symfony\Component\HttpKernel\Exception\AccessDeniedHttpException;
use Symfony\Component\HttpKernel\Exception\HttpExceptionInterface;
use Symfony\Component\HttpKernel\Exception\MethodNotAllowedHttpException;
use Symfony\Component\HttpKernel\Exception\NotFoundHttpException;

return Application::configure(basePath: dirname(__DIR__))
    ->withRouting(
        web: __DIR__.'/../routes/web.php',
        api: __DIR__.'/../routes/api.php',
        commands: __DIR__.'/../routes/console.php',
        health: '/up',
    )
    ->withMiddleware(function (Middleware $middleware): void {
        $middleware->alias([
            'permission' => PermissionMiddleware::class,
            'role' => RoleMiddleware::class,
            'active' => EnsureUserIsActive::class,
        ]);
        // API murni token: jangan redirect ke route "login" saat tidak terautentikasi
        $middleware->redirectGuestsTo(fn () => null);
        // Percayai proxy cPanel/Cloudflare agar deteksi HTTPS & IP benar
        $middleware->trustProxies(at: '*');
    })
    ->withExceptions(function (Exceptions $exceptions): void {
        $isApi = fn (Request $request) => $request->is('api/*') || $request->expectsJson();
        $exceptions->shouldRenderJsonWhen(fn (Request $request) => $isApi($request));

        $exceptions->render(function (ValidationException $e, Request $request) use ($isApi) {
            if ($isApi($request)) {
                $first = collect($e->errors())->flatten()->first();

                return response()->json(['message' => $first ?: 'Data yang dikirim tidak valid.', 'errors' => $e->errors()], 422);
            }
        });
        $exceptions->render(function (BusinessException $e, Request $request) {
            return response()->json(array_filter(['message' => $e->getMessage(), 'errors' => $e->errors() ?: null]), $e->status());
        });
        $exceptions->render(function (AuthenticationException $e, Request $request) use ($isApi) {
            if ($isApi($request)) {
                return response()->json(['message' => 'Sesi Anda telah berakhir. Silakan login kembali.'], 401);
            }
        });
        $exceptions->render(function (UnauthorizedException|AuthorizationException|AccessDeniedHttpException $e, Request $request) use ($isApi) {
            if ($isApi($request)) {
                $msg = $e->getMessage();
                $generic = $msg === '' || str_contains($msg, 'This action is unauthorized') || str_contains($msg, 'User does not have');

                return response()->json(['message' => $generic ? 'Anda tidak memiliki akses untuk melakukan aksi ini.' : $msg], 403);
            }
        });
        $exceptions->render(function (ModelNotFoundException|NotFoundHttpException $e, Request $request) use ($isApi) {
            if ($isApi($request)) {
                return response()->json(['message' => 'Data tidak ditemukan.'], 404);
            }
        });
        $exceptions->render(function (MethodNotAllowedHttpException $e, Request $request) use ($isApi) {
            if ($isApi($request)) {
                return response()->json(['message' => 'Metode request tidak diizinkan.'], 405);
            }
        });
        $exceptions->render(function (ThrottleRequestsException $e, Request $request) use ($isApi) {
            if ($isApi($request)) {
                $retry = $e->getHeaders()['Retry-After'] ?? 60;

                return response()->json(['message' => "Terlalu banyak percobaan. Silakan coba lagi dalam {$retry} detik."], 429, $e->getHeaders());
            }
        });
        $exceptions->render(function (QueryException $e, Request $request) use ($isApi) {
            if ($isApi($request) && ! config('app.debug')) {
                $integrity = (string) $e->getCode() === '23000';

                return response()->json([
                    'message' => $integrity ? 'Data tidak dapat diproses karena masih terhubung dengan data lain atau duplikat.' : 'Terjadi kesalahan pada database.',
                ], $integrity ? 409 : 500);
            }
        });
        $exceptions->render(function (HttpExceptionInterface $e, Request $request) use ($isApi) {
            if ($isApi($request) && $e->getStatusCode() >= 400 && $e->getStatusCode() < 500 && $e->getMessage() !== '') {
                return response()->json(['message' => $e->getMessage()], $e->getStatusCode(), $e->getHeaders());
            }
        });
        $exceptions->render(function (Throwable $e, Request $request) use ($isApi) {
            if ($isApi($request) && ! config('app.debug') && ! $e instanceof HttpExceptionInterface) {
                return response()->json(['message' => 'Terjadi kesalahan pada server. Silakan coba lagi.'], 500);
            }
        });
    })->create();
