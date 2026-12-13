<?php
declare(strict_types=1);

require_once __DIR__ . '/includes/auth.php';
require_once __DIR__ . '/includes/instruments.php';
require_once __DIR__ . '/includes/layout.php';

$user = require_login();
$pdo = get_pdo();

$whereMon = '';
$monParams = [];
if ($user['role'] === 'kepala_sekolah') {
    $whereMon = ' WHERE m.school_id = ?';
    $monParams[] = (int)$user['school_id'];
} elseif ($user['role'] === 'guru') {
    $whereMon = ' WHERE (t.user_id = ? OR LOWER(t.email) = ?)';
    $monParams[] = (int)$user['id'];
    $monParams[] = strtolower($user['email']);
}

if ($user['role'] === 'pengawas') {
    $totalSchools = (int)$pdo->query('SELECT COUNT(*) FROM schools')->fetchColumn();
    $totalTeachers = (int)$pdo->query('SELECT COUNT(*) FROM teachers')->fetchColumn();
} elseif ($user['role'] === 'kepala_sekolah') {
    $st = $pdo->prepare('SELECT COUNT(*) FROM schools WHERE id = ?');
    $st->execute([(int)$user['school_id']]);
    $totalSchools = (int)$st->fetchColumn();
    $st2 = $pdo->prepare('SELECT COUNT(*) FROM teachers WHERE school_id = ?');
    $st2->execute([(int)$user['school_id']]);
    $totalTeachers = (int)$st2->fetchColumn();
} else {
    $totalSchools = $user['school_id'] ? 1 : 0;
    $st2 = $pdo->prepare('SELECT COUNT(*) FROM teachers WHERE user_id = ? OR LOWER(email) = ?');
    $st2->execute([(int)$user['id'], strtolower($user['email'])]);
    $totalTeachers = (int)$st2->fetchColumn();
}

$stMon = $pdo->prepare("SELECT COUNT(*) FROM monitoring m JOIN teachers t ON t.id = m.teacher_id $whereMon");
$stMon->execute($monParams);
$totalMonitoring = (int)$stMon->fetchColumn();

$stFu = $pdo->prepare(
    "SELECT
       COALESCE(SUM(CASE WHEN f.status = 'Selesai' THEN 1 ELSE 0 END), 0) AS done_cnt,
       COALESCE(SUM(CASE WHEN f.status IN ('Belum Dilaksanakan', 'Proses') THEN 1 ELSE 0 END), 0) AS pending_cnt
     FROM follow_ups f
     JOIN monitoring_details md ON md.id = f.monitoring_detail_id
     JOIN monitoring m ON m.id = md.monitoring_id
     JOIN teachers t ON t.id = m.teacher_id
     $whereMon"
);
$stFu->execute($monParams);
$fuCounts = $stFu->fetch();

$stAspect = $pdo->prepare(
    "SELECT md.aspect_number,
            COUNT(md.id) AS obs_cnt,
            SUM(CASE WHEN TRIM(COALESCE(md.critical_notes, '')) != '' THEN 1 ELSE 0 END) AS notes_cnt,
            SUM(CASE WHEN md.has_evidence = 'Ada' THEN 1 ELSE 0 END) AS ev_cnt,
            SUM(CASE WHEN f.status = 'Selesai' THEN 1 ELSE 0 END) AS fu_done,
            SUM(CASE WHEN f.status != 'Selesai' THEN 1 ELSE 0 END) AS fu_open
     FROM monitoring_details md
     JOIN monitoring m ON m.id = md.monitoring_id
     JOIN teachers t ON t.id = m.teacher_id
     LEFT JOIN follow_ups f ON f.monitoring_detail_id = md.id
     $whereMon
     GROUP BY md.aspect_number"
);
$stAspect->execute($monParams);
$aspectStats = [];
foreach ($stAspect->fetchAll() as $row) {
    $aspectStats[(int)$row['aspect_number']] = $row;
}

$stRecent = $pdo->prepare(
    "SELECT m.id, m.monitoring_date, m.subject_observed, m.topic,
            s.name AS school_name, t.name AS teacher_name
     FROM monitoring m
     JOIN schools s ON s.id = m.school_id
     JOIN teachers t ON t.id = m.teacher_id
     $whereMon
     ORDER BY m.monitoring_date DESC, m.id DESC
     LIMIT 8"
);
$stRecent->execute($monParams);
$recentList = $stRecent->fetchAll();

render_header('Dashboard', 'dashboard', $user);
?>

<div class="d-flex justify-content-between align-items-center mb-4">
  <div>
    <h4 class="fw-bold mb-1">Ringkasan Supervisi Akademik</h4>
    <p class="text-muted small mb-0">Menguatkan Akar Pembelajaran, Menumbuhkan Dampak pada Murid.</p>
  </div>
  <?php if (in_array($user['role'], ['pengawas', 'kepala_sekolah'], true)): ?>
    <a href="monitoring_form.php" class="btn btn-akar-green">+ Buat Pemantauan Baru</a>
  <?php endif; ?>
</div>

<div class="row g-3 mb-4">
  <div class="col-md-4 col-lg">
    <div class="card border h-100"><div class="card-body">
      <div class="small text-muted">Jumlah Sekolah</div>
      <div class="fs-3 fw-bold mt-2"><?= $totalSchools ?></div>
    </div></div>
  </div>
  <div class="col-md-4 col-lg">
    <div class="card border h-100"><div class="card-body">
      <div class="small text-muted">Jumlah Guru</div>
      <div class="fs-3 fw-bold mt-2"><?= $totalTeachers ?></div>
    </div></div>
  </div>
  <div class="col-md-4 col-lg">
    <div class="card border h-100"><div class="card-body">
      <div class="small text-muted">Jumlah Pemantauan</div>
      <div class="fs-3 fw-bold mt-2"><?= $totalMonitoring ?></div>
    </div></div>
  </div>
  <div class="col-md-6 col-lg">
    <div class="card border h-100"><div class="card-body">
      <div class="small text-muted">Tindak Lanjut Selesai</div>
      <div class="fs-3 fw-bold text-success mt-2"><?= (int)($fuCounts['done_cnt'] ?? 0) ?></div>
    </div></div>
  </div>
  <div class="col-md-6 col-lg">
    <div class="card border h-100"><div class="card-body">
      <div class="small text-muted">Tindak Lanjut Belum Selesai</div>
      <div class="fs-3 fw-bold text-warning mt-2"><?= (int)($fuCounts['pending_cnt'] ?? 0) ?></div>
    </div></div>
  </div>
</div>

<div class="card border mb-4">
  <div class="card-header bg-white fw-bold">Ringkasan Tujuh Aspek Pemantauan</div>
  <div class="table-responsive">
    <table class="table table-hover mb-0 align-middle">
      <thead class="table-light small">
        <tr>
          <th>Aspek Pemantauan</th>
          <th class="text-end">Observasi</th>
          <th class="text-end">Catatan Kritis</th>
          <th class="text-end">Bukti Ada</th>
          <th class="text-end">Tindak Lanjut Selesai</th>
          <th class="text-end">Belum Selesai</th>
        </tr>
      </thead>
      <tbody>
        <?php foreach (get_monitoring_aspects() as $num => $meta): $st = $aspectStats[$num] ?? null; ?>
          <tr>
            <td><strong><?= sprintf('%02d.', $num) ?></strong> <?= e($meta['name']) ?></td>
            <td class="text-end"><?= (int)($st['obs_cnt'] ?? 0) ?></td>
            <td class="text-end"><?= (int)($st['notes_cnt'] ?? 0) ?></td>
            <td class="text-end"><?= (int)($st['ev_cnt'] ?? 0) ?></td>
            <td class="text-end text-success fw-semibold"><?= (int)($st['fu_done'] ?? 0) ?></td>
            <td class="text-end text-warning fw-semibold"><?= (int)($st['fu_open'] ?? 0) ?></td>
          </tr>
        <?php endforeach; ?>
      </tbody>
    </table>
  </div>
</div>

<div class="card border">
  <div class="card-header bg-white fw-bold">Daftar Pemantauan Terbaru</div>
  <div class="table-responsive">
    <table class="table table-hover mb-0 align-middle">
      <thead class="table-light small">
        <tr>
          <th>Tanggal</th>
          <th>Guru</th>
          <th>Sekolah</th>
          <th>Mata Pelajaran &amp; Topik</th>
          <th class="text-end">Aksi</th>
        </tr>
      </thead>
      <tbody>
        <?php if (empty($recentList)): ?>
          <tr><td colspan="5" class="text-center text-muted py-4">Belum ada data pemantauan.</td></tr>
        <?php else: foreach ($recentList as $row): ?>
          <tr>
            <td><?= e($row['monitoring_date']) ?></td>
            <td class="fw-semibold"><?= e($row['teacher_name']) ?></td>
            <td><?= e($row['school_name']) ?></td>
            <td><?= e($row['subject_observed']) ?> <?= $row['topic'] ? '· ' . e($row['topic']) : '' ?></td>
            <td class="text-end">
              <a href="monitoring_detail.php?id=<?= (int)$row['id'] ?>" class="btn btn-sm btn-outline-primary">Detail / PDF</a>
            </td>
          </tr>
        <?php endforeach; endif; ?>
      </tbody>
    </table>
  </div>
</div>

<?php render_footer(); ?>
