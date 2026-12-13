<?php
declare(strict_types=1);

require_once __DIR__ . '/includes/auth.php';
require_once __DIR__ . '/includes/csrf.php';
require_once __DIR__ . '/includes/layout.php';

$user = require_login();
$pdo = get_pdo();
$notice = '';

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    verify_csrf_or_abort();
    $detailId = (int)($_POST['detail_id'] ?? 0);
    $status = $_POST['status'] ?? 'Belum Dilaksanakan';
    $date = trim((string)($_POST['follow_up_date'] ?? '')) ?: null;
    $notes = trim((string)($_POST['action_notes'] ?? ''));

    if (in_array($status, ['Belum Dilaksanakan', 'Proses', 'Selesai'], true) && $detailId > 0) {
        $pdo->prepare(
            'UPDATE follow_ups SET status = ?, follow_up_date = ?, action_notes = ?, updated_by = ? WHERE monitoring_detail_id = ?'
        )->execute([$status, $date, $notes, $user['id'], $detailId]);
        $notice = 'Status tindak lanjut berhasil diperbarui.';
    }
}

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
    "SELECT f.*, md.aspect_number, md.aspect_name, md.improvement_plan,
            m.id AS monitoring_id, m.monitoring_date, s.name AS school_name, t.name AS teacher_name
     FROM follow_ups f
     JOIN monitoring_details md ON md.id = f.monitoring_detail_id
     JOIN monitoring m ON m.id = md.monitoring_id
     JOIN schools s ON s.id = m.school_id
     JOIN teachers t ON t.id = m.teacher_id
     $where
     ORDER BY m.monitoring_date DESC, md.aspect_number ASC"
);
$stmt->execute($params);
$rows = $stmt->fetchAll();

render_header('Tindak Lanjut', 'followups', $user);
?>

<?php if ($notice): ?><div class="alert alert-success"><?= e($notice) ?></div><?php endif; ?>

<div class="card border">
  <div class="card-header bg-white d-flex justify-content-between align-items-center">
    <span class="fw-bold">Pemantauan Rencana Perbaikan &amp; Tindak Lanjut</span>
    <a href="import_results.php" class="btn btn-sm btn-outline-primary">Format &amp; Impor Word (.docx)</a>
  </div>
  <div class="table-responsive">
    <table class="table table-hover mb-0 align-middle small">
      <thead class="table-light">
        <tr><th>Guru &amp; Sekolah</th><th>Aspek &amp; Rencana</th><th>Status &amp; Tanggal</th><th>Aksi</th></tr>
      </thead>
      <tbody>
        <?php if (empty($rows)): ?>
          <tr><td colspan="4" class="text-center text-muted py-4">Belum ada data tindak lanjut.</td></tr>
        <?php else: foreach ($rows as $r): ?>
          <tr>
            <td>
              <div class="fw-semibold"><?= e($r['teacher_name']) ?></div>
              <div class="text-muted"><?= e($r['school_name']) ?></div>
            </td>
            <td>
              <div class="fw-semibold"><?= sprintf('%02d.', (int)$r['aspect_number']) ?> <?= e($r['aspect_name']) ?></div>
              <div><?= e($r['improvement_plan'] ?: '—') ?></div>
            </td>
            <td colspan="2">
              <form method="post" class="row g-2 align-items-center">
                <?= csrf_field() ?>
                <input type="hidden" name="detail_id" value="<?= (int)$r['monitoring_detail_id'] ?>">
                <div class="col-md-4">
                  <select name="status" class="form-select form-select-sm">
                    <?php foreach (['Belum Dilaksanakan', 'Proses', 'Selesai'] as $stOpt): ?>
                      <option value="<?= $stOpt ?>" <?= $r['status'] === $stOpt ? 'selected' : '' ?>><?= $stOpt ?></option>
                    <?php endforeach; ?>
                  </select>
                </div>
                <div class="col-md-3">
                  <input type="date" name="follow_up_date" value="<?= e($r['follow_up_date'] ?? '') ?>" class="form-control form-control-sm">
                </div>
                <div class="col-md-3">
                  <input type="text" name="action_notes" value="<?= e($r['action_notes'] ?? '') ?>" placeholder="Catatan realisasi" class="form-control form-control-sm">
                </div>
                <div class="col-md-2">
                  <button class="btn btn-sm btn-akar-navy w-100">Simpan</button>
                </div>
              </form>
            </td>
          </tr>
        <?php endforeach; endif; ?>
      </tbody>
    </table>
  </div>
</div>

<?php render_footer(); ?>
