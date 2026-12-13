<?php
declare(strict_types=1);

require_once __DIR__ . '/includes/auth.php';
require_once __DIR__ . '/includes/csrf.php';
require_once __DIR__ . '/includes/layout.php';

$user = require_login();
$pdo = get_pdo();
$error = '';
$notice = '';

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    verify_csrf_or_abort();
    $action = $_POST['action'] ?? '';

    if ($action === 'create' && $user['role'] === 'pengawas') {
        $npsn = trim((string)($_POST['npsn'] ?? ''));
        $name = trim((string)($_POST['name'] ?? ''));
        $level = trim((string)($_POST['level'] ?? 'SD'));
        $address = trim((string)($_POST['address'] ?? ''));
        $district = trim((string)($_POST['district'] ?? ''));
        $principal = trim((string)($_POST['principal_name'] ?? ''));
        $phone = trim((string)($_POST['phone'] ?? ''));

        if ($npsn === '' || $name === '' || $address === '') {
            $error = 'NPSN, nama sekolah, dan alamat wajib diisi.';
        } else {
            $stmt = $pdo->prepare(
                'INSERT INTO schools (npsn, name, level, address, district, principal_name, phone, created_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
            );
            $stmt->execute([$npsn, $name, $level, $address, $district, $principal, $phone, $user['id']]);
            $notice = 'Sekolah berhasil ditambahkan.';
        }
    } elseif ($action === 'delete' && $user['role'] === 'pengawas') {
        $id = (int)($_POST['id'] ?? 0);
        $pdo->prepare('DELETE FROM schools WHERE id = ?')->execute([$id]);
        $notice = 'Data sekolah dihapus.';
    }
}

$q = trim((string)($_GET['q'] ?? ''));
$like = '%' . $q . '%';
if ($user['role'] === 'pengawas') {
    $stmt = $pdo->prepare('SELECT * FROM schools WHERE name LIKE ? OR npsn LIKE ? ORDER BY name ASC');
    $stmt->execute([$like, $like]);
} else {
    $stmt = $pdo->prepare('SELECT * FROM schools WHERE id = ? AND (name LIKE ? OR npsn LIKE ?)');
    $stmt->execute([(int)$user['school_id'], $like, $like]);
}
$schools = $stmt->fetchAll();

render_header('Data Sekolah', 'schools', $user);
?>

<?php if ($error): ?><div class="alert alert-danger"><?= e($error) ?></div><?php endif; ?>
<?php if ($notice): ?><div class="alert alert-success"><?= e($notice) ?></div><?php endif; ?>

<div class="row g-4">
  <?php if ($user['role'] === 'pengawas'): ?>
  <div class="col-lg-4">
    <div class="card border">
      <div class="card-header bg-white fw-bold">Tambah Sekolah</div>
      <div class="card-body">
        <form method="post" class="d-grid gap-2">
          <?= csrf_field() ?>
          <input type="hidden" name="action" value="create">
          <div><label class="form-label small">NPSN *</label><input name="npsn" class="form-control form-control-sm" required></div>
          <div><label class="form-label small">Nama Sekolah *</label><input name="name" class="form-control form-control-sm" required></div>
          <div>
            <label class="form-label small">Jenjang *</label>
            <select name="level" class="form-select form-select-sm">
              <option>SD</option><option>SMP</option><option>SMA</option><option>SMK</option>
            </select>
          </div>
          <div><label class="form-label small">Alamat *</label><textarea name="address" class="form-control form-control-sm" rows="2" required></textarea></div>
          <div><label class="form-label small">Kecamatan</label><input name="district" class="form-control form-control-sm"></div>
          <div><label class="form-label small">Kepala Sekolah</label><input name="principal_name" class="form-control form-control-sm"></div>
          <div><label class="form-label small">Telepon</label><input name="phone" class="form-control form-control-sm"></div>
          <button type="submit" class="btn btn-akar-navy btn-sm mt-2">Simpan Sekolah</button>
        </form>
      </div>
    </div>
  </div>
  <?php endif; ?>

  <div class="<?= $user['role'] === 'pengawas' ? 'col-lg-8' : 'col-12' ?>">
    <div class="card border">
      <div class="card-header bg-white d-flex justify-content-between align-items-center">
        <span class="fw-bold">Daftar Sekolah</span>
        <form class="d-flex gap-2" method="get">
          <input type="search" name="q" value="<?= e($q) ?>" class="form-control form-control-sm" placeholder="Cari sekolah / NPSN...">
          <button class="btn btn-sm btn-outline-secondary">Cari</button>
        </form>
      </div>
      <div class="table-responsive">
        <table class="table table-hover mb-0 align-middle">
          <thead class="table-light small">
            <tr><th>NPSN</th><th>Nama Sekolah</th><th>Kepala Sekolah</th><th class="text-end">Aksi</th></tr>
          </thead>
          <tbody>
            <?php if (empty($schools)): ?>
              <tr><td colspan="4" class="text-center text-muted py-4">Belum ada data sekolah.</td></tr>
            <?php else: foreach ($schools as $s): ?>
              <tr>
                <td class="font-monospace small"><?= e($s['npsn']) ?></td>
                <td>
                  <div class="fw-semibold"><?= e($s['name']) ?> (<?= e($s['level']) ?>)</div>
                  <div class="small text-muted"><?= e($s['address']) ?></div>
                </td>
                <td><?= e($s['principal_name'] ?: '—') ?></td>
                <td class="text-end">
                  <?php if ($user['role'] === 'pengawas'): ?>
                    <form method="post" class="d-inline" onsubmit="return confirm('Hapus sekolah ini?');">
                      <?= csrf_field() ?>
                      <input type="hidden" name="action" value="delete">
                      <input type="hidden" name="id" value="<?= (int)$s['id'] ?>">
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
