<?php
declare(strict_types=1);

require_once __DIR__ . '/includes/auth.php';
require_once __DIR__ . '/includes/csrf.php';
require_once __DIR__ . '/includes/layout.php';

$user = require_login();
$pdo = get_pdo();
$error = '';
$notice = '';

if ($_SERVER['REQUEST_METHOD'] === 'POST' && in_array($user['role'], ['pengawas', 'kepala_sekolah'], true)) {
    verify_csrf_or_abort();
    $action = $_POST['action'] ?? '';
    if ($action === 'create') {
        $schoolId = $user['role'] === 'kepala_sekolah' ? (int)$user['school_id'] : (int)($_POST['school_id'] ?? 0);
        $name = trim((string)($_POST['name'] ?? ''));
        $nip = trim((string)($_POST['nip'] ?? ''));
        $subject = trim((string)($_POST['subject'] ?? ''));
        $grade = trim((string)($_POST['grade_level'] ?? ''));
        $email = strtolower(trim((string)($_POST['email'] ?? '')));

        if ($schoolId <= 0 || $name === '' || $subject === '') {
            $error = 'Sekolah, nama guru, dan mata pelajaran wajib diisi.';
        } else {
            $stmt = $pdo->prepare(
                'INSERT INTO teachers (school_id, nip, name, subject, grade_level, email) VALUES (?, ?, ?, ?, ?, ?)'
            );
            $stmt->execute([$schoolId, $nip, $name, $subject, $grade, $email]);
            $notice = 'Data guru berhasil ditambahkan.';
        }
    } elseif ($action === 'delete') {
        $id = (int)($_POST['id'] ?? 0);
        if ($user['role'] === 'pengawas') {
            $pdo->prepare('DELETE FROM teachers WHERE id = ?')->execute([$id]);
        } else {
            $pdo->prepare('DELETE FROM teachers WHERE id = ? AND school_id = ?')->execute([$id, (int)$user['school_id']]);
        }
        $notice = 'Data guru dihapus.';
    }
}

$schools = $user['role'] === 'pengawas'
    ? $pdo->query('SELECT id, name FROM schools ORDER BY name ASC')->fetchAll()
    : $pdo->query('SELECT id, name FROM schools WHERE id = ' . (int)$user['school_id'])->fetchAll();

if ($user['role'] === 'pengawas') {
    $teachers = $pdo->query('SELECT t.*, s.name AS school_name FROM teachers t JOIN schools s ON s.id = t.school_id ORDER BY s.name, t.name')->fetchAll();
} elseif ($user['role'] === 'kepala_sekolah') {
    $st = $pdo->prepare('SELECT t.*, s.name AS school_name FROM teachers t JOIN schools s ON s.id = t.school_id WHERE t.school_id = ? ORDER BY t.name');
    $st->execute([(int)$user['school_id']]);
    $teachers = $st->fetchAll();
} else {
    $st = $pdo->prepare('SELECT t.*, s.name AS school_name FROM teachers t JOIN schools s ON s.id = t.school_id WHERE t.user_id = ? OR LOWER(t.email) = ?');
    $st->execute([(int)$user['id'], strtolower($user['email'])]);
    $teachers = $st->fetchAll();
}

render_header('Data Guru', 'teachers', $user);
?>

<?php if ($error): ?><div class="alert alert-danger"><?= e($error) ?></div><?php endif; ?>
<?php if ($notice): ?><div class="alert alert-success"><?= e($notice) ?></div><?php endif; ?>

<div class="row g-4">
  <?php if (in_array($user['role'], ['pengawas', 'kepala_sekolah'], true)): ?>
  <div class="col-lg-4">
    <div class="card border">
      <div class="card-header bg-white fw-bold">Tambah Guru</div>
      <div class="card-body">
        <form method="post" class="d-grid gap-2">
          <?= csrf_field() ?>
          <input type="hidden" name="action" value="create">
          <div>
            <label class="form-label small">Sekolah *</label>
            <select name="school_id" class="form-select form-select-sm" required>
              <?php foreach ($schools as $s): ?>
                <option value="<?= (int)$s['id'] ?>"><?= e($s['name']) ?></option>
              <?php endforeach; ?>
            </select>
          </div>
          <div><label class="form-label small">Nama Guru *</label><input name="name" class="form-control form-control-sm" required></div>
          <div><label class="form-label small">NIP</label><input name="nip" class="form-control form-control-sm"></div>
          <div><label class="form-label small">Mata Pelajaran *</label><input name="subject" class="form-control form-control-sm" required></div>
          <div><label class="form-label small">Kelas / Fase</label><input name="grade_level" class="form-control form-control-sm"></div>
          <div><label class="form-label small">Email Guru</label><input type="email" name="email" class="form-control form-control-sm"></div>
          <button type="submit" class="btn btn-akar-navy btn-sm mt-2">Simpan Guru</button>
        </form>
      </div>
    </div>
  </div>
  <?php endif; ?>

  <div class="<?= in_array($user['role'], ['pengawas', 'kepala_sekolah'], true) ? 'col-lg-8' : 'col-12' ?>">
    <div class="card border">
      <div class="card-header bg-white fw-bold">Daftar Guru</div>
      <div class="table-responsive">
        <table class="table table-hover mb-0 align-middle">
          <thead class="table-light small">
            <tr><th>Nama &amp; NIP</th><th>Sekolah</th><th>Mapel / Kelas</th><th class="text-end">Aksi</th></tr>
          </thead>
          <tbody>
            <?php if (empty($teachers)): ?>
              <tr><td colspan="4" class="text-center text-muted py-4">Belum ada data guru.</td></tr>
            <?php else: foreach ($teachers as $t): ?>
              <tr>
                <td>
                  <div class="fw-semibold"><?= e($t['name']) ?></div>
                  <div class="small text-muted font-monospace"><?= e($t['nip'] ?: 'Tanpa NIP') ?></div>
                </td>
                <td><?= e($t['school_name']) ?></td>
                <td><?= e($t['subject']) ?> <?= $t['grade_level'] ? '· ' . e($t['grade_level']) : '' ?></td>
                <td class="text-end">
                  <?php if (in_array($user['role'], ['pengawas', 'kepala_sekolah'], true)): ?>
                    <form method="post" class="d-inline" onsubmit="return confirm('Hapus data guru ini?');">
                      <?= csrf_field() ?>
                      <input type="hidden" name="action" value="delete">
                      <input type="hidden" name="id" value="<?= (int)$t['id'] ?>">
                      <button class="btn btn-sm btn-outline-danger">Hapus</button>
                    </form>
                  <?php endif; ?>
                </td>
              </tr>
            <?php endforeach; endif; ?>
          </tbody>
        </table>
      </div>
    </div>
  </div>
</div>

<?php render_footer(); ?>
