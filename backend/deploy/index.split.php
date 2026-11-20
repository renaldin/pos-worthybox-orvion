<?php

/*
|--------------------------------------------------------------------------
| index.php untuk struktur "SPLIT" di cPanel (bila document root TIDAK bisa diubah)
|--------------------------------------------------------------------------
| Struktur:
|   /home/USER/pos-backend/          ← seluruh isi folder backend (KECUALI isi public/)
|   /home/USER/api.domainanda.com/   ← isi folder backend/public/ (index.php, .htaccess, uploads/, ...)
|
| Salin file ini ke /home/USER/api.domainanda.com/index.php (timpa index.php bawaan),
| lalu sesuaikan $backend jika nama folder berbeda.
| Tambahkan juga di .env:  PUBLIC_UPLOAD_PATH=/home/USER/api.domainanda.com/uploads
*/

use Illuminate\Foundation\Application;
use Illuminate\Http\Request;

define('LARAVEL_START', microtime(true));

$backend = dirname(__DIR__).'/pos-backend';

if (file_exists($maintenance = $backend.'/storage/framework/maintenance.php')) {
    require $maintenance;
}

require $backend.'/vendor/autoload.php';

/** @var Application $app */
$app = require_once $backend.'/bootstrap/app.php';

// Arahkan public_path() ke folder document root ini
$app->usePublicPath(__DIR__);

$app->handleRequest(Request::capture());
