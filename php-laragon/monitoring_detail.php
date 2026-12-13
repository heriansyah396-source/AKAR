<?php
declare(strict_types=1);

require_once __DIR__ . '/includes/auth.php';
require_once __DIR__ . '/includes/layout.php';

$user = require_login();
$pdo = get_pdo();
$id = (int)($_GET['id'] ?? 0);

$stmt = $pdo->prepare(
    'SELECT m.*, s.name AS school_name, s.npsn AS school_npsn, s.address AS school_address, s.principal_name,
            t.name AS teacher_name, t.nip AS teacher_nip, t.user_id AS teacher_user_id, t.email AS teacher_email,
            u.name AS supervisor_name, u.nip AS supervisor_nip
     FROM monitoring m
     JOIN schools s ON s.id = m.school_id
     JOIN teachers t ON t.id = m.teacher_id
     JOIN users u ON u.id = m.supervisor_id
     WHERE m.id = ?'
);
$stmt->execute([$id]);
$m = $stmt->fetch();
if (!$m) {
    http_response_code(404);
    exit('Data pemantauan tidak ditemukan.');
}

if ($user['role'] === 'kepala_sekolah' && (int)$m['school_id'] !== (int)$user['school_id']) {
    http_response_code(403);
    exit('Akses ditolak.');
}
if ($user['role'] === 'guru' && (int)$m['teacher_user_id'] !== (int)$user['id'] && strtolower($m['teacher_email']) !== strtolower($user['email'])) {
    http_response_code(403);
    exit('Akses ditolak.');
}

$stDet = $pdo->prepare(
    'SELECT md.*, f.status AS follow_up_status, f.follow_up_date, f.action_notes
     FROM monitoring_details md
     LEFT JOIN follow_ups f ON f.monitoring_detail_id = md.id
     WHERE md.monitoring_id = ?
     ORDER BY md.aspect_number ASC'
);
$stDet->execute([$id]);
$details = $stDet->fetchAll();

render_header('Laporan Pemantauan', 'monitoring', $user);
?>

<div class="d-flex justify-content-between align-items-center mb-3 no-print">
  <a href="monitoring_list.php" class="btn btn-outline-secondary btn-sm">&larr; Kembali</a>
  <div class="d-flex flex-wrap gap-2">
    <a href="import_results.php?download=1&amp;monitoring_id=<?= (int)$m['id'] ?>" class="btn btn-outline-success btn-sm">Unduh Word (.docx)</a>
    <button onclick="window.print()" class="btn btn-akar-navy btn-sm">Cetak / Simpan PDF</button>
  </div>
</div>

<div class="card border p-4">
  <div class="border-bottom pb-3 mb-4">
    <div class="small fw-bold text-success">INSTRUMEN SUPERVISI AKADEMIK AKAR</div>
    <h4 class="fw-bold mb-1" style="color: #0F2942;">Laporan Pemantauan Pembelajaran Mendalam &amp; KKA</h4>
    <div class="small text-muted">Menguatkan Akar Pembelajaran, Menumbuhkan Dampak pada Murid.</div>
  </div>

  <div class="row mb-4 small">
    <div class="col-md-6">
      <div><strong>Sekolah:</strong> <?= e($m['school_name']) ?> (NPSN: <?= e($m['school_npsn']) ?>)</div>
      <div><strong>Kepala Sekolah:</strong> <?= e($m['principal_name'] ?: '—') ?></div>
      <div><strong>Alamat:</strong> <?= e($m['school_address']) ?></div>
    </div>
    <div class="col-md-6">
      <div><strong>Guru:</strong> <?= e($m['teacher_name']) ?> (NIP: <?= e($m['teacher_nip'] ?: '—') ?>)</div>
      <div><strong>Mapel / Kelas:</strong> <?= e($m['subject_observed']) ?> <?= $m['class_name'] ? '· ' . e($m['class_name']) : '' ?></div>
      <div><strong>Tanggal:</strong> <?= e($m['monitoring_date']) ?> · <strong>Topik:</strong> <?= e($m['topic'] ?: '—') ?></div>
    </div>
  </div>

  <?php foreach ($details as $d):
    $stEv = $pdo->prepare('SELECT * FROM evidence WHERE monitoring_detail_id = ?');
    $stEv->execute([(int)$d['id']]);
    $evList = $stEv->fetchAll();
  ?>
    <div class="border rounded p-3 mb-3">
      <div class="d-flex justify-content-between border-bottom pb-2 mb-2">
        <strong style="color: #0F2942;"><?= sprintf('%02d.', (int)$d['aspect_number']) ?> <?= e($d['aspect_name']) ?></strong>
        <span class="small">Bukti: <strong><?= e($d['has_evidence']) ?></strong> · Tindak Lanjut: <strong><?= e($d['follow_up_status'] ?? 'Belum Dilaksanakan') ?></strong></span>
      </div>
      <div class="row small">
        <div class="col-md-6">
          <div class="text-muted fw-semibold">Catatan Kritis:</div>
          <div><?= nl2br(e($d['critical_notes'] ?: '—')) ?></div>
        </div>
        <div class="col-md-6">
          <div class="text-muted fw-semibold">Rencana Perbaikan:</div>
          <div><?= nl2br(e($d['improvement_plan'] ?: '—')) ?></div>
        </div>
      </div>
      <?php if (!empty($evList)): ?>
        <div class="mt-2 pt-2 border-top small">
          <strong>Lampiran Bukti:</strong>
          <?php foreach ($evList as $ev): ?>
            <a href="<?= e($ev['file_path']) ?>" target="_blank" class="me-2"><?= e($ev['original_name']) ?></a>
          <?php endforeach; ?>
        </div>
      <?php endif; ?>
    </div>
  <?php endforeach; ?>
  <div class="pt-3 mt-2 border-top text-center text-muted" style="font-size: 0.75rem;">
    Instrumen AKAR (Aktif, Kontekstual, Aplikatif, dan Reflektif) · Dikembangkan oleh Heriansyah, S.Si., S.Pd., M.Pd.
  </div>
</div>

<?php if (isset($_GET['autoprint'])): ?>
<script>window.addEventListener('load', function () { window.print(); });</script>
<?php endif; ?>

<?php render_footer(); ?>
