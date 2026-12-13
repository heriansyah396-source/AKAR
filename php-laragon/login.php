<?php
declare(strict_types=1);

require_once __DIR__ . '/includes/auth.php';
require_once __DIR__ . '/includes/csrf.php';

if (current_user()) {
    header('Location: index.php');
    exit;
}

$pdo = get_pdo();
$userCount = (int)$pdo->query('SELECT COUNT(*) FROM users')->fetchColumn();
$needsSetup = $userCount === 0;
$error = '';

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    verify_csrf_or_abort();
    $email = strtolower(trim((string)($_POST['email'] ?? '')));
    $password = (string)($_POST['password'] ?? '');

    if ($needsSetup) {
        $name = trim((string)($_POST['name'] ?? ''));
        $nip = trim((string)($_POST['nip'] ?? ''));
        if ($name === '' || !filter_var($email, FILTER_VALIDATE_EMAIL) || strlen($password) < 8) {
            $error = 'Nama lengkap, email valid, dan kata sandi minimal 8 karakter wajib diisi.';
        } else {
            $hash = password_hash($password, PASSWORD_DEFAULT);
            $stmt = $pdo->prepare(
                'INSERT INTO users (name, email, password_hash, role, school_id, nip) VALUES (?, ?, ?, "pengawas", NULL, ?)'
            );
            $stmt->execute([$name, $email, $hash, $nip]);
            $newId = (int)$pdo->lastInsertId();
            session_regenerate_id(true);
            $_SESSION['akar_user'] = [
                'id' => $newId,
                'name' => $name,
                'email' => $email,
                'role' => 'pengawas',
                'school_id' => null,
                'nip' => $nip,
            ];
            header('Location: index.php');
            exit;
        }
    } else {
        $stmt = $pdo->prepare('SELECT id, name, email, password_hash, role, school_id, nip FROM users WHERE LOWER(email) = ?');
        $stmt->execute([$email]);
        $user = $stmt->fetch();
        if (!$user || !password_verify($password, $user['password_hash'])) {
            $error = 'Email atau kata sandi tidak sesuai.';
        } else {
            session_regenerate_id(true);
            unset($user['password_hash']);
            $_SESSION['akar_user'] = $user;
            header('Location: index.php');
            exit;
        }
    }
}
?>
<!doctype html>
<html lang="id">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Masuk — AKAR Supervisi Akademik</title>
  <link href="https://cdn.jsdelivr.net/npm/bootstrap@5.3.3/dist/css/bootstrap.min.css" rel="stylesheet">
</head>
<body class="bg-light">
<div class="container py-5">
  <div class="row justify-content-center">
    <div class="col-md-5">
      <div class="card border shadow-sm">
        <div class="card-header text-white py-3" style="background-color: #0F2942;">
          <h4 class="mb-0 fw-bold">AKAR</h4>
          <small class="text-white-50">Menguatkan Akar Pembelajaran, Menumbuhkan Dampak pada Murid.</small>
        </div>
        <div class="card-body p-4">
          <h5 class="fw-bold mb-1"><?= $needsSetup ? 'Aktivasi Akun Pengawas Pertama' : 'Masuk Aplikasi' ?></h5>
          <p class="text-muted small mb-3">
            <?= $needsSetup
              ? 'Buat akun Pengawas Sekolah utama untuk memulai penggunaan aplikasi AKAR.'
              : 'Masukkan email dan kata sandi sesuai akun Anda.' ?>
          </p>

          <?php if ($error !== ''): ?>
            <div class="alert alert-danger small"><?= e($error) ?></div>
          <?php endif; ?>

          <form method="post" class="d-grid gap-3">
            <?= csrf_field() ?>
            <?php if ($needsSetup): ?>
              <div>
                <label class="form-label small fw-semibold">Nama Lengkap Pengawas</label>
                <input type="text" name="name" class="form-control" required>
              </div>
              <div>
                <label class="form-label small fw-semibold">NIP (Opsional)</label>
                <input type="text" name="nip" class="form-control">
              </div>
            <?php endif; ?>
            <div>
              <label class="form-label small fw-semibold">Email</label>
              <input type="email" name="email" class="form-control" required>
            </div>
            <div>
              <label class="form-label small fw-semibold">Kata Sandi</label>
              <input type="password" name="password" class="form-control" required <?= $needsSetup ? 'minlength="8"' : '' ?>>
            </div>
            <button type="submit" class="btn text-white fw-semibold" style="background-color: #15803D;">
              <?= $needsSetup ? 'Aktifkan Akun & Masuk' : 'Masuk' ?>
            </button>
          </form>
        </div>
      </div>
    </div>
  </div>
</div>
</body>
</html>
