<?php
declare(strict_types=1);

define('DB_HOST', getenv('AKAR_DB_HOST') ?: '127.0.0.1');
define('DB_NAME', getenv('AKAR_DB_NAME') ?: 'akar_db');
define('DB_USER', getenv('AKAR_DB_USER') ?: 'root');
define('DB_PASS', getenv('AKAR_DB_PASS') ?: '');

function get_pdo(): PDO
{
    static $pdo = null;
    if ($pdo instanceof PDO) {
        return $pdo;
    }

    $dsn = sprintf('mysql:host=%s;dbname=%s;charset=utf8mb4', DB_HOST, DB_NAME);
    $pdo = new PDO($dsn, DB_USER, DB_PASS, [
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
        PDO::ATTR_EMULATE_PREPARES => false,
    ]);

    return $pdo;
}
