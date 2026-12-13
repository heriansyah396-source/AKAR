<?php
declare(strict_types=1);

require_once __DIR__ . '/../config/database.php';

if (session_status() !== PHP_SESSION_ACTIVE) {
    session_start([
        'cookie_httponly' => true,
        'cookie_samesite' => 'Lax',
    ]);
}

function e(?string $value): string
{
    return htmlspecialchars((string)$value, ENT_QUOTES, 'UTF-8');
}

function current_user(): ?array
{
    return $_SESSION['akar_user'] ?? null;
}

function require_login(): array
{
    $user = current_user();
    if (!$user) {
        header('Location: login.php');
        exit;
    }
    return $user;
}

function require_roles(array $allowedRoles): array
{
    $user = require_login();
    if (!in_array($user['role'], $allowedRoles, true)) {
        http_response_code(403);
        exit('Anda tidak memiliki kewenangan untuk mengakses halaman ini.');
    }
    return $user;
}

function role_label(string $role): string
{
    return match ($role) {
        'pengawas' => 'Pengawas Sekolah',
        'kepala_sekolah' => 'Kepala Sekolah',
        'guru' => 'Guru',
        default => $role,
    };
}
