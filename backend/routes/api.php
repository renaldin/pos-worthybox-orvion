<?php

use App\Http\Controllers\Api\V1\AuthController;
use App\Http\Controllers\Api\V1\CategoryController;
use App\Http\Controllers\Api\V1\CustomerController;
use App\Http\Controllers\Api\V1\DashboardController;
use App\Http\Controllers\Api\V1\HeldSaleController;
use App\Http\Controllers\Api\V1\IngredientController;
use App\Http\Controllers\Api\V1\ProductController;
use App\Http\Controllers\Api\V1\RecipeController;
use App\Http\Controllers\Api\V1\ReportController;
use App\Http\Controllers\Api\V1\RoleController;
use App\Http\Controllers\Api\V1\SaleController;
use App\Http\Controllers\Api\V1\SettingController;
use App\Http\Controllers\Api\V1\ShiftController;
use App\Http\Controllers\Api\V1\StockController;
use App\Http\Controllers\Api\V1\SupplierController;
use App\Http\Controllers\Api\V1\SystemController;
use App\Http\Controllers\Api\V1\UnitController;
use App\Http\Controllers\Api\V1\UserController;
use Illuminate\Support\Facades\Route;

/*
|--------------------------------------------------------------------------
| API v1 — semua endpoint memakai prefix /api/v1
|--------------------------------------------------------------------------
| Otorisasi ditegakkan dengan middleware "can:{permission}" (spatie/laravel-permission)
| dan Policy, bukan hanya di frontend.
*/

Route::prefix('v1')->name('v1.')->group(function () {
    // ---------------------------------------------------------- Publik
    Route::get('health', [SystemController::class, 'health'])->name('health');
    Route::get('settings/public', [SettingController::class, 'publicSettings'])->name('settings.public');
    Route::post('auth/login', [AuthController::class, 'login'])->middleware('throttle:login')->name('auth.login');
    Route::post('system/install', [SystemController::class, 'install'])->middleware('throttle:5,1')->name('system.install');

    // ---------------------------------------------------------- Butuh login
    Route::middleware(['auth:sanctum', 'active'])->group(function () {
        Route::post('auth/logout', [AuthController::class, 'logout'])->name('auth.logout');
        Route::get('auth/me', [AuthController::class, 'me'])->name('auth.me');
        Route::post('auth/profile', [AuthController::class, 'updateProfile'])->name('auth.profile');
        Route::put('auth/password', [AuthController::class, 'updatePassword'])->name('auth.password');

        Route::get('settings', [SettingController::class, 'show'])->name('settings.show');
        Route::middleware('permission:settings.manage')->group(function () {
            Route::put('settings', [SettingController::class, 'update'])->name('settings.update');
            Route::post('settings/logo', [SettingController::class, 'uploadLogo'])->name('settings.logo');
            Route::delete('settings/logo', [SettingController::class, 'deleteLogo'])->name('settings.logo.delete');
        });

        // Dashboard
        Route::prefix('dashboard')->middleware('permission:dashboard.view')->name('dashboard.')->group(function () {
            Route::get('summary', [DashboardController::class, 'summary'])->name('summary');
            Route::get('sales-chart', [DashboardController::class, 'salesChart'])->name('chart');
            Route::get('top-products', [DashboardController::class, 'topProducts'])->name('top');
            Route::get('payment-methods', [DashboardController::class, 'paymentMethods'])->name('payments');
            Route::get('recent-sales', [DashboardController::class, 'recentSales'])->name('recent');
            Route::get('low-stock', [DashboardController::class, 'lowStock'])->name('low');
        });

        // Master data: kategori, satuan, pelanggan, supplier
        foreach ([
            'categories' => [CategoryController::class, 'category'],
            'units' => [UnitController::class, 'unit'],
            'customers' => [CustomerController::class, 'customer'],
            'suppliers' => [SupplierController::class, 'supplier'],
        ] as $uri => [$controller, $param]) {
            if (method_exists($controller, 'options')) {
                $extra = $uri === 'units' ? '|ingredients.view|recipes.view' : '';
                Route::get("{$uri}/options", [$controller, 'options'])->middleware("permission:{$uri}.view|products.view|purchases.view{$extra}")->name("{$uri}.options");
            }
            Route::get($uri, [$controller, 'index'])->middleware("permission:{$uri}.view")->name("{$uri}.index");
            Route::post($uri, [$controller, 'store'])->middleware("permission:{$uri}.create")->name("{$uri}.store");
            Route::get("{$uri}/{{$param}}", [$controller, 'show'])->middleware("permission:{$uri}.view")->name("{$uri}.show");
            Route::put("{$uri}/{{$param}}", [$controller, 'update'])->middleware("permission:{$uri}.update")->name("{$uri}.update");
            Route::delete("{$uri}/{{$param}}", [$controller, 'destroy'])->middleware("permission:{$uri}.delete")->name("{$uri}.destroy");
        }

        // Produk
        Route::prefix('products')->name('products.')->group(function () {
            Route::get('options', [ProductController::class, 'options'])->middleware('permission:products.view')->name('options');
            Route::get('export', [ProductController::class, 'export'])->middleware('permission:products.export')->name('export');
            Route::get('import-template', [ProductController::class, 'importTemplate'])->middleware('permission:products.import')->name('import-template');
            Route::post('import', [ProductController::class, 'import'])->middleware('permission:products.import')->name('import');
            Route::get('/', [ProductController::class, 'index'])->middleware('permission:products.view')->name('index');
            Route::post('/', [ProductController::class, 'store'])->middleware('permission:products.create')->name('store');
            Route::get('{product}', [ProductController::class, 'show'])->middleware('permission:products.view')->name('show');
            Route::put('{product}', [ProductController::class, 'update'])->middleware('permission:products.update')->name('update');
            Route::post('{product}/image', [ProductController::class, 'uploadImage'])->middleware('permission:products.update')->name('image');
            Route::delete('{product}/image', [ProductController::class, 'deleteImage'])->middleware('permission:products.update')->name('image.delete');
            Route::delete('{product}', [ProductController::class, 'destroy'])->middleware('permission:products.delete')->name('destroy');
        });

        // Kasir (POS)
        Route::prefix('pos')->middleware('permission:pos.access')->name('pos.')->group(function () {
            Route::get('products', [ProductController::class, 'catalog'])->name('products');
            Route::get('products/lookup', [ProductController::class, 'lookup'])->name('lookup');
            Route::get('categories', [CategoryController::class, 'options'])->name('categories');
            Route::get('customers', [CustomerController::class, 'search'])->name('customers');
            Route::post('customers', [CustomerController::class, 'store'])->name('customers.store');
            Route::get('held-sales', [HeldSaleController::class, 'index'])->name('held.index');
            Route::post('held-sales', [HeldSaleController::class, 'store'])->name('held.store');
            Route::delete('held-sales/{heldSale}', [HeldSaleController::class, 'destroy'])->name('held.destroy');
            Route::post('checkout', [SaleController::class, 'store'])->name('checkout');
        });

        // Shift
        Route::prefix('shifts')->name('shifts.')->group(function () {
            Route::get('current', [ShiftController::class, 'current'])->middleware('permission:shifts.open')->name('current');
            Route::post('open', [ShiftController::class, 'open'])->middleware('permission:shifts.open')->name('open');
            Route::post('{shift}/close', [ShiftController::class, 'close'])->middleware('permission:shifts.open')->name('close');
            Route::get('/', [ShiftController::class, 'index'])->middleware('permission:shifts.view-all|shifts.open')->name('index');
            Route::get('{shift}', [ShiftController::class, 'show'])->middleware('permission:shifts.view-all|shifts.open')->name('show');
        });

        // Transaksi, void, retur
        Route::get('sales', [SaleController::class, 'index'])->name('sales.index');
        Route::get('sales/{sale}', [SaleController::class, 'show'])->name('sales.show');
        Route::get('sales/{sale}/receipt', [SaleController::class, 'receipt'])->name('sales.receipt');
        Route::post('sales/{sale}/void', [SaleController::class, 'void'])->middleware('permission:sales.void')->name('sales.void');
        Route::post('sales/{sale}/returns', [SaleController::class, 'return'])->middleware('permission:sales.return')->name('sales.return');
        Route::get('returns', [SaleController::class, 'returns'])->middleware('permission:sales.return|sales.view-all')->name('returns.index');

        // Stok & pembelian
        Route::get('stock/movements', [StockController::class, 'movements'])->middleware('permission:stock.view')->name('stock.movements');
        Route::get('stock/low', [StockController::class, 'lowStock'])->middleware('permission:stock.view|dashboard.view')->name('stock.low');
        Route::get('stock/adjustments', [StockController::class, 'adjustments'])->middleware('permission:stock.adjust|stock.opname|stock.view')->name('stock.adjustments');
        Route::get('stock/adjustments/{adjustment}', [StockController::class, 'showAdjustment'])->middleware('permission:stock.adjust|stock.opname|stock.view')->name('stock.adjustments.show');
        Route::post('stock/adjustments', [StockController::class, 'adjust'])->middleware('permission:stock.adjust')->name('stock.adjust');
        Route::post('stock/opnames', [StockController::class, 'opname'])->middleware('permission:stock.opname')->name('stock.opname');
        Route::get('purchases', [StockController::class, 'purchases'])->middleware('permission:purchases.view')->name('purchases.index');
        Route::post('purchases', [StockController::class, 'storePurchase'])->middleware('permission:purchases.create')->name('purchases.store');
        Route::get('purchases/{purchase}', [StockController::class, 'showPurchase'])->middleware('permission:purchases.view')->name('purchases.show');

        // Data Komposisi (bahan baku)
        Route::prefix('ingredients')->name('ingredients.')->group(function () {
            Route::get('options', [IngredientController::class, 'options'])->middleware('permission:ingredients.view|recipes.view')->name('options');
            Route::get('/', [IngredientController::class, 'index'])->middleware('permission:ingredients.view')->name('index');
            Route::post('/', [IngredientController::class, 'store'])->middleware('permission:ingredients.create')->name('store');
            Route::get('{ingredient}', [IngredientController::class, 'show'])->middleware('permission:ingredients.view')->name('show');
            Route::put('{ingredient}', [IngredientController::class, 'update'])->middleware('permission:ingredients.update')->name('update');
            Route::delete('{ingredient}', [IngredientController::class, 'destroy'])->middleware('permission:ingredients.delete')->name('destroy');
            Route::post('{ingredient}/stock', [IngredientController::class, 'adjustStock'])->middleware('permission:ingredients.stock')->name('stock');
            Route::get('{ingredient}/movements', [IngredientController::class, 'movements'])->middleware('permission:ingredients.view')->name('movements');
        });

        // Resep produk, kalkulator HPP, log resep, produksi
        Route::get('recipes', [RecipeController::class, 'index'])->middleware('permission:recipes.view')->name('recipes.index');
        Route::get('recipe-logs', [RecipeController::class, 'allLogs'])->middleware('permission:recipes.view')->name('recipes.logs.all');
        Route::get('productions', [RecipeController::class, 'productions'])->middleware('permission:recipes.view|recipes.produce')->name('productions.index');
        Route::prefix('recipes/{product}')->name('recipes.')->group(function () {
            Route::get('/', [RecipeController::class, 'show'])->middleware('permission:recipes.view')->name('show');
            Route::put('/', [RecipeController::class, 'update'])->middleware('permission:recipes.manage')->name('update');
            Route::delete('/', [RecipeController::class, 'destroy'])->middleware('permission:recipes.manage')->name('destroy');
            Route::get('logs', [RecipeController::class, 'logs'])->middleware('permission:recipes.view')->name('logs');
            Route::post('logs/{log}/restore', [RecipeController::class, 'restore'])->middleware('permission:recipes.manage')->name('restore');
            Route::post('apply-cost', [RecipeController::class, 'applyCost'])->middleware('permission:recipes.manage')->name('apply-cost');
            Route::post('apply-price', [RecipeController::class, 'applyPrice'])->middleware('permission:recipes.manage')->name('apply-price');
            Route::post('produce', [RecipeController::class, 'produce'])->middleware('permission:recipes.produce')->name('produce');
        });

        // Laporan
        Route::get('reports/{type}',[ReportController::class, 'show'])->middleware('permission:reports.view')->name('reports.show');
        Route::get('reports/{type}/export', [ReportController::class, 'export'])->middleware('permission:reports.export')->name('reports.export');

        // User & role
        Route::get('users/options', [UserController::class, 'options'])->middleware('permission:users.view|reports.view|sales.view-all')->name('users.options');
        Route::get('users', [UserController::class, 'index'])->middleware('permission:users.view')->name('users.index');
        Route::post('users', [UserController::class, 'store'])->middleware('permission:users.create')->name('users.store');
        Route::get('users/{user}', [UserController::class, 'show'])->middleware('permission:users.view')->name('users.show');
        Route::put('users/{user}', [UserController::class, 'update'])->middleware('permission:users.update')->name('users.update');
        Route::patch('users/{user}/status', [UserController::class, 'toggleStatus'])->middleware('permission:users.update')->name('users.status');
        Route::post('users/{user}/reset-password', [UserController::class, 'resetPassword'])->middleware('permission:users.update')->name('users.reset');
        Route::delete('users/{user}', [UserController::class, 'destroy'])->middleware('permission:users.delete')->name('users.destroy');

        Route::middleware('permission:roles.manage')->group(function () {
            Route::get('permissions', [RoleController::class, 'permissions'])->name('permissions');
            Route::get('roles', [RoleController::class, 'index'])->name('roles.index');
            Route::post('roles', [RoleController::class, 'store'])->name('roles.store');
            Route::get('roles/{role}', [RoleController::class, 'show'])->name('roles.show');
            Route::put('roles/{role}', [RoleController::class, 'update'])->name('roles.update');
            Route::delete('roles/{role}', [RoleController::class, 'destroy'])->name('roles.destroy');
        });
        Route::get('roles-list', [RoleController::class, 'index'])->middleware('permission:users.view')->name('roles.list');

        // Log & backup
        Route::get('activity-logs', [SystemController::class, 'activityLogs'])->middleware('permission:activity-logs.view')->name('activity-logs');
        Route::get('activity-logs/export', [SystemController::class, 'exportActivityLogs'])->middleware('permission:activity-logs.export')->name('activity-logs.export');
        Route::delete('activity-logs', [SystemController::class, 'clearActivityLogs'])->middleware('permission:activity-logs.clear')->name('activity-logs.clear');
        Route::get('backup/database', [SystemController::class, 'backup'])->middleware('permission:backup.create')->name('backup');
    });
});
