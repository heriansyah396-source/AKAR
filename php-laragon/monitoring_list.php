<?php
declare(strict_types=1);

require_once __DIR__ . '/includes/auth.php';
require_once __DIR__ . '/includes/layout.php';

$user = require_login();
$pdo = get_pdo();

$where = '';
$params = [];
if ($user['role'] === 'kepala_sekolah') {
    $where = ' WHERE m.school_id = ?';
    $params[] = (int)$user['school_id'];
} elseif ($user['role'] === 'guru') {
    $where = ' WHERE (t.user_id = ? OR LOWER(t.email) = ?)';
    $params[] = (int)$user['id'];
    $params[] = strtolower($user['email']);
}

$stmt = $pdo->prepare(
    "SELECT m.*, s.name AS school_name, t.name AS teacher_name
     FROM monitoring m
     JOIN schools s ON s.id = m.school_id
     JOIN teachers t ON t.id = m.teacher_id
     $where
     ORDER BY m.monitoring_date DESC, m.id DESC"
);
$stmt->execute($params);
$list = $stmt->fetchAll();

render_header('Pemantauan Akademik', 'monitoring', $user);
?>

<div class="d-flex justify-content-between align-items-center mb-4">
  <div>
    <h4 class="fw-bold mb-1">Pemantauan Akademik</h4>
    <p class="text-muted small mb-0">Tujuh aspek supervisi Pembelajaran Mendalam (PM) dan KKA.</p>
  </div>
  <div class="d-flex gap-2">
    <a href="import_results.php" class="btn btn-outline-primary">Format &amp; Impor Word (.docx)</a>
    <?php if (in_array($user['role'], ['pengawas', 'kepala_sekolah'], true)): ?>
      <a href="monitoring_form.php" class="btn btn-akar-green">+ Buat Pemantauan</a>
    <?php endif; ?>
  </div>
</div>

<div class="card border">
  <div class="table-responsive">
    <table class="table table-hover mb-0 align-middle">
      <thead class="table-light small">
        <tr><th>Tanggal</th><th>Guru</th><th>Sekolah</th><th>Mapel &amp; Topik</th><th class="text-end">Aksi</th></tr>
      </thead>
      <tbody>
        <?php if (empty($list)): ?>
          <tr><td colspan="5" class="text-center text-muted py-4">Belum ada data pemantauan.</td></tr>
        <?php else: foreach ($list as $m): ?>
          <tr>
            <td class="font-monospace small"><?= e($m['monitoring_date']) ?></td>
            <td class="fw-semibold"><?= e($m['teacher_name']) ?></td>
            <td><?= e($m['school_name']) ?></td>
            <td><?= e($m['subject_observed']) ?> <?= $m['topic'] ? '· ' . e($m['topic']) : '' ?></td>
            <td class="text-end">
              <div class="d-inline-flex gap-2">
                <a href="monitoring_detail.php?id=<?= (int)$m['id'] ?>" class="btn btn-sm btn-outline-primary">Detail / PDF</a>
                <a href="import_results.php?download=1&amp;monitoring_id=<?= (int)$m['id'] ?>" class="btn btn-sm btn-outline-success">Word</a>
              </div>
            </td>
          </tr>
        <?php endforeach; endif; ?>
      </tbody>
    </table>
  </div>
</div>

<?php render_footer(); ?>
