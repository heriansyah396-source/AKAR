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
if ($userCount === 0) {
    $hash = password_hash('190883', PASSWORD_DEFAULT);
    $pdo->prepare(
        'INSERT INTO users (name, email, password_hash, role, school_id, nip) VALUES (?, ?, ?, "pengawas", NULL, "")'
    )->execute(['Heriansyah, S.Si., S.Pd., M.Pd.', 'heriansyah396@gmail.com', $hash]);
} else {
    $pdo->prepare(
        'UPDATE users SET name = ? WHERE LOWER(email) = "heriansyah396@gmail.com" AND name = "Pengawas Utama"'
    )->execute(['Heriansyah, S.Si., S.Pd., M.Pd.']);
}

$error = '';

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    verify_csrf_or_abort();
    $email = strtolower(trim((string)($_POST['email'] ?? '')));
    $password = (string)($_POST['password'] ?? '');

    $stmt = $pdo->prepare('SELECT id, name, email, password_hash, role, school_id, nip FROM users WHERE LOWER(email) = ?');
    $stmt->execute([$email]);
    $user = $stmt->fetch();
    if (!$user || !password_verify($password, $user['password_hash'])) {
        $error = 'Username/email atau kata sandi tidak sesuai.';
    } else {
        session_regenerate_id(true);
        unset($user['password_hash']);
        $_SESSION['akar_user'] = $user;
        header('Location: index.php');
        exit;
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
          <h5 class="fw-bold mb-1">Masuk Aplikasi</h5>
          <p class="text-muted small mb-3">
            Masukkan username/email dan kata sandi sesuai akun Anda.
          </p>

          <?php if ($error !== ''): ?>
            <div class="alert alert-danger small"><?= e($error) ?></div>
          <?php endif; ?>

          <form method="post" class="d-grid gap-3">
            <?= csrf_field() ?>
            <div>
              <label class="form-label small fw-semibold">Username / Email</label>
              <input type="text" name="email" class="form-control" required>
            </div>
            <div>
              <label class="form-label small fw-semibold">Kata Sandi</label>
              <input type="password" name="password" class="form-control" required>
            </div>
            <button type="submit" class="btn text-white fw-semibold" style="background-color: #15803D;">
              Masuk
            </button>
          </form>
        </div>
        <div class="card-footer bg-white text-center text-muted small py-2">
          AKAR · Pencipta &amp; Pengembang: <strong>Heriansyah, S.Si., S.Pd., M.Pd.</strong>
        </div>
      </div>
    </div>
  </div>
</div>
</body>
</html>
