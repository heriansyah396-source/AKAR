<?php
declare(strict_types=1);

require_once __DIR__ . '/includes/auth.php';
require_once __DIR__ . '/includes/csrf.php';
require_once __DIR__ . '/includes/layout.php';

$user = require_roles(['pengawas']);
$pdo = get_pdo();
$error = '';
$notice = '';

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    verify_csrf_or_abort();
    $name = trim((string)($_POST['name'] ?? ''));
    $email = strtolower(trim((string)($_POST['email'] ?? '')));
    $role = $_POST['role'] ?? 'kepala_sekolah';
    $schoolId = !empty($_POST['school_id']) ? (int)$_POST['school_id'] : null;
    $password = (string)($_POST['password'] ?? '');

    if ($name === '' || !filter_var($email, FILTER_VALIDATE_EMAIL) || strlen($password) < 8) {
        $error = 'Nama, email valid, dan kata sandi minimal 8 karakter wajib diisi.';
    } else {
        $hash = password_hash($password, PASSWORD_DEFAULT);
        $pdo->prepare(
            'INSERT INTO users (name, email, password_hash, role, school_id) VALUES (?, ?, ?, ?, ?)'
        )->execute([$name, $email, $hash, $role, $role === 'pengawas' ? null : $schoolId]);
        $notice = 'Akun pengguna berhasil dibuat.';
    }
}

$schools = $pdo->query('SELECT id, name FROM schools ORDER BY name ASC')->fetchAll();
$users = $pdo->query('SELECT u.*, s.name AS school_name FROM users u LEFT JOIN schools s ON s.id = u.school_id ORDER BY u.created_at DESC')->fetchAll();

render_header('Pengguna & Hak Akses', 'users', $user);
?>

<?php if ($error): ?><div class="alert alert-danger"><?= e($error) ?></div><?php endif; ?>
<?php if ($notice): ?><div class="alert alert-success"><?= e($notice) ?></div><?php endif; ?>

<div class="row g-4">
  <div class="col-lg-4">
    <div class="card border">
      <div class="card-header bg-white fw-bold">Tambah Akun Pengguna</div>
      <div class="card-body">
        <form method="post" class="d-grid gap-2">
          <?= csrf_field() ?>
          <div><label class="form-label small">Nama Lengkap *</label><input name="name" class="form-control form-control-sm" required></div>
          <div><label class="form-label small">Email *</label><input type="email" name="email" class="form-control form-control-sm" required></div>
          <div>
            <label class="form-label small">Peran *</label>
            <select name="role" class="form-select form-select-sm">
              <option value="kepala_sekolah">Kepala Sekolah</option>
              <option value="guru">Guru</option>
              <option value="pengawas">Pengawas Sekolah</option>
            </select>
          </div>
          <div>
            <label class="form-label small">Sekolah (Wajib untuk Kepala Sekolah/Guru)</label>
            <select name="school_id" class="form-select form-select-sm">
              <option value="">-- Pilih Sekolah --</option>
              <?php foreach ($schools as $s): ?>
                <option value="<?= (int)$s['id'] ?>"><?= e($s['name']) ?></option>
              <?php endforeach; ?>
            </select>
          </div>
          <div><label class="form-label small">Kata Sandi (min. 8 karakter) *</label><input type="password" name="password" minlength="8" class="form-control form-control-sm" required></div>
          <button type="submit" class="btn btn-akar-navy btn-sm mt-2">Buat Akun</button>
        </form>
      </div>
    </div>
  </div>
  <div class="col-lg-8">
    <div class="card border">
      <div class="card-header bg-white fw-bold">Daftar Pengguna</div>
      <div class="table-responsive">
        <table class="table table-hover mb-0 align-middle small">
          <thead class="table-light"><tr><th>Nama</th><th>Email</th><th>Peran</th><th>Sekolah</th></tr></thead>
          <tbody>
            <?php foreach ($users as $u): ?>
              <tr>
                <td class="fw-semibold"><?= e($u['name']) ?></td>
                <td><?= e($u['email']) ?></td>
                <td><?= e(role_label($u['role'])) ?></td>
                <td><?= e($u['school_name'] ?: 'Semua Sekolah Binaan') ?></td>
              </tr>
            <?php endforeach; ?>
          </tbody>
        </table>
      </div>
    </div>
  </div>
</div>

<?php render_footer(); ?>
