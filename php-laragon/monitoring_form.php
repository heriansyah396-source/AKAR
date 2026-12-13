<?php
declare(strict_types=1);

require_once __DIR__ . '/includes/auth.php';
require_once __DIR__ . '/includes/csrf.php';
require_once __DIR__ . '/includes/instruments.php';
require_once __DIR__ . '/includes/layout.php';

$user = require_roles(['pengawas', 'kepala_sekolah']);
$pdo = get_pdo();
$aspects = get_monitoring_aspects();
$error = '';

$schools = $user['role'] === 'pengawas'
    ? $pdo->query('SELECT id, name FROM schools ORDER BY name ASC')->fetchAll()
    : $pdo->query('SELECT id, name FROM schools WHERE id = ' . (int)$user['school_id'])->fetchAll();

$teachers = $user['role'] === 'pengawas'
    ? $pdo->query('SELECT id, school_id, name, subject FROM teachers ORDER BY name ASC')->fetchAll()
    : $pdo->query('SELECT id, school_id, name, subject FROM teachers WHERE school_id = ' . (int)$user['school_id'] . ' ORDER BY name ASC')->fetchAll();

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    verify_csrf_or_abort();
    $schoolId = $user['role'] === 'kepala_sekolah' ? (int)$user['school_id'] : (int)($_POST['school_id'] ?? 0);
    $teacherId = (int)($_POST['teacher_id'] ?? 0);
    $date = trim((string)($_POST['monitoring_date'] ?? ''));
    $subject = trim((string)($_POST['subject_observed'] ?? ''));
    $topic = trim((string)($_POST['topic'] ?? ''));
    $className = trim((string)($_POST['class_name'] ?? ''));
    $generalNotes = trim((string)($_POST['general_notes'] ?? ''));

    $chkTeacher = $pdo->prepare('SELECT id FROM teachers WHERE id = ? AND school_id = ?');
    $chkTeacher->execute([$teacherId, $schoolId]);

    if ($schoolId <= 0 || !$chkTeacher->fetch() || $date === '' || $subject === '') {
        $error = 'Sekolah, guru yang sesuai sekolah, tanggal, dan mata pelajaran wajib diisi.';
    } else {
        $pdo->beginTransaction();
        try {
            $stMon = $pdo->prepare(
                'INSERT INTO monitoring (school_id, teacher_id, supervisor_id, monitoring_date, subject_observed, topic, class_name, general_notes) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
            );
            $stMon->execute([$schoolId, $teacherId, $user['id'], $date, $subject, $topic, $className, $generalNotes]);
            $monitoringId = (int)$pdo->lastInsertId();

            $uploadDir = __DIR__ . '/uploads';
            if (!is_dir($uploadDir)) {
                mkdir($uploadDir, 0755, true);
            }

            foreach ($aspects as $num => $meta) {
                $checked = $_POST['aspect_q'][$num] ?? [];
                $critical = trim((string)($_POST['critical_notes'][$num] ?? ''));
                $plan = trim((string)($_POST['improvement_plan'][$num] ?? ''));
                $hasEv = ($_POST['has_evidence'][$num] ?? 'Belum Ada') === 'Ada' ? 'Ada' : 'Belum Ada';
                $fuStatus = $_POST['follow_up_status'][$num] ?? 'Belum Dilaksanakan';
                $fuDate = trim((string)($_POST['follow_up_date'][$num] ?? '')) ?: null;

                $stDet = $pdo->prepare(
                    'INSERT INTO monitoring_details (monitoring_id, aspect_number, aspect_name, guiding_questions_checked, critical_notes, improvement_plan, has_evidence) VALUES (?, ?, ?, ?, ?, ?, ?)'
                );
                $stDet->execute([$monitoringId, $num, $meta['name'], json_encode(array_map('intval', $checked)), $critical, $plan, $hasEv]);
                $detailId = (int)$pdo->lastInsertId();

                if (!empty($_FILES['evidence_file']['name'][$num])) {
                    $tmpName = $_FILES['evidence_file']['tmp_name'][$num];
                    $origName = basename((string)$_FILES['evidence_file']['name'][$num]);
                    $ext = strtolower(pathinfo($origName, PATHINFO_EXTENSION));
                    $allowedExt = ['jpg', 'jpeg', 'png', 'webp', 'pdf', 'doc', 'docx'];
                    if (in_array($ext, $allowedExt, true) && is_uploaded_file($tmpName)) {
                        $safeName = bin2hex(random_bytes(16)) . '.' . $ext;
                        $dest = $uploadDir . '/' . $safeName;
                        if (move_uploaded_file($tmpName, $dest)) {
                            $fType = in_array($ext, ['jpg', 'jpeg', 'png', 'webp'], true) ? 'image' : ($ext === 'pdf' ? 'pdf' : 'doc');
                            $mime = mime_content_type($dest) ?: 'application/octet-stream';
                            $size = (int)filesize($dest);
                            $pdo->prepare(
                                'INSERT INTO evidence (monitoring_detail_id, file_name, original_name, file_path, file_type, mime_type, file_size, uploaded_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
                            )->execute([$detailId, $safeName, $origName, 'uploads/' . $safeName, $fType, $mime, $size, $user['id']]);
                            $pdo->prepare("UPDATE monitoring_details SET has_evidence = 'Ada' WHERE id = ?")->execute([$detailId]);
                        }
                    }
                }

                $pdo->prepare(
                    'INSERT INTO follow_ups (monitoring_detail_id, status, follow_up_date, updated_by) VALUES (?, ?, ?, ?)'
                )->execute([$detailId, $fuStatus, $fuDate, $user['id']]);
            }

            $pdo->commit();
            $afterSave = (string)($_POST['after_save'] ?? 'detail');
            if ($afterSave === 'word') {
                header('Location: import_results.php?download=1&monitoring_id=' . $monitoringId);
            } elseif ($afterSave === 'pdf') {
                header('Location: monitoring_detail.php?id=' . $monitoringId . '&autoprint=1');
            } else {
                header('Location: monitoring_detail.php?id=' . $monitoringId);
            }
            exit;
        } catch (Throwable $ex) {
            $pdo->rollBack();
            $error = 'Gagal menyimpan pemantauan: ' . $ex->getMessage();
        }
    }
}

render_header('Buat Pemantauan', 'monitoring', $user);
?>

<?php if ($error): ?><div class="alert alert-danger"><?= e($error) ?></div><?php endif; ?>

<form method="post" enctype="multipart/form-data" class="d-grid gap-4">
  <?= csrf_field() ?>

  <div class="card border">
    <div class="card-header bg-white fw-bold">Identitas Pemantauan</div>
    <div class="card-body row g-3">
      <div class="col-md-4">
        <label class="form-label small fw-semibold">Sekolah *</label>
        <select name="school_id" class="form-select form-select-sm" required>
          <?php foreach ($schools as $s): ?>
            <option value="<?= (int)$s['id'] ?>"><?= e($s['name']) ?></option>
          <?php endforeach; ?>
        </select>
      </div>
      <div class="col-md-4">
        <label class="form-label small fw-semibold">Guru *</label>
        <select name="teacher_id" class="form-select form-select-sm" required>
          <?php foreach ($teachers as $t): ?>
            <option value="<?= (int)$t['id'] ?>"><?= e($t['name']) ?> (<?= e($t['subject']) ?>)</option>
          <?php endforeach; ?>
        </select>
      </div>
      <div class="col-md-4">
        <label class="form-label small fw-semibold">Tanggal *</label>
        <input type="date" name="monitoring_date" value="<?= date('Y-m-d') ?>" class="form-control form-control-sm" required>
      </div>
      <div class="col-md-4">
        <label class="form-label small fw-semibold">Mata Pelajaran *</label>
        <input type="text" name="subject_observed" class="form-control form-control-sm" required>
      </div>
      <div class="col-md-5">
        <label class="form-label small fw-semibold">Topik / Materi</label>
        <input type="text" name="topic" class="form-control form-control-sm">
      </div>
      <div class="col-md-3">
        <label class="form-label small fw-semibold">Kelas</label>
        <input type="text" name="class_name" class="form-control form-control-sm">
      </div>
      <div class="col-12">
        <label class="form-label small fw-semibold">Konteks Umum Observasi</label>
        <textarea name="general_notes" rows="2" class="form-control form-control-sm"></textarea>
      </div>
    </div>
  </div>

  <?php foreach ($aspects as $num => $meta): ?>
    <div class="card border">
      <div class="card-header bg-white">
        <div class="fw-bold" style="color: #0F2942;"><?= sprintf('%02d.', $num) ?> <?= e($meta['name']) ?></div>
        <div class="small text-muted"><?= e($meta['focus']) ?></div>
      </div>
      <div class="card-body d-grid gap-3">
        <div>
          <div class="small fw-semibold mb-2">Pertanyaan Pemantik Observasi</div>
          <?php foreach ($meta['questions'] as $qIdx => $qText): ?>
            <div class="form-check small mb-1">
              <input class="form-check-input" type="checkbox" name="aspect_q[<?= $num ?>][]" value="<?= $qIdx ?>" id="q_<?= $num ?>_<?= $qIdx ?>">
              <label class="form-check-label" for="q_<?= $num ?>_<?= $qIdx ?>"><?= e($qText) ?></label>
            </div>
          <?php endforeach; ?>
        </div>

        <div class="row g-3">
          <div class="col-md-6">
            <label class="form-label small fw-semibold">Catatan Kritis</label>
            <textarea name="critical_notes[<?= $num ?>]" rows="3" class="form-control form-control-sm"></textarea>
          </div>
          <div class="col-md-6">
            <label class="form-label small fw-semibold">Rencana Perbaikan</label>
            <textarea name="improvement_plan[<?= $num ?>]" rows="3" class="form-control form-control-sm"></textarea>
          </div>
        </div>

        <div class="row g-3">
          <div class="col-md-3">
            <label class="form-label small fw-semibold">Bukti Empiris</label>
            <select name="has_evidence[<?= $num ?>]" class="form-select form-select-sm">
              <option value="Belum Ada">Belum Ada</option>
              <option value="Ada">Ada</option>
            </select>
          </div>
          <div class="col-md-4">
            <label class="form-label small fw-semibold">Lampiran Bukti (Foto/PDF/DOC)</label>
            <input type="file" name="evidence_file[<?= $num ?>]" accept=".jpg,.jpeg,.png,.webp,.pdf,.doc,.docx" class="form-control form-control-sm">
          </div>
          <div class="col-md-3">
            <label class="form-label small fw-semibold">Status Tindak Lanjut</label>
            <select name="follow_up_status[<?= $num ?>]" class="form-select form-select-sm">
              <option value="Belum Dilaksanakan">Belum Dilaksanakan</option>
              <option value="Proses">Proses</option>
              <option value="Selesai">Selesai</option>
            </select>
          </div>
          <div class="col-md-2">
            <label class="form-label small fw-semibold">Tanggal</label>
            <input type="date" name="follow_up_date[<?= $num ?>]" class="form-control form-control-sm">
          </div>
        </div>
      </div>
    </div>
  <?php endforeach; ?>

  <div class="d-flex flex-wrap justify-content-end gap-2">
    <a href="monitoring_list.php" class="btn btn-outline-secondary">Batal</a>
    <button type="submit" name="after_save" value="word" class="btn btn-outline-success fw-semibold">Simpan &amp; Unduh Word (.docx)</button>
    <button type="submit" name="after_save" value="pdf" class="btn btn-akar-navy fw-semibold">Simpan &amp; Cetak PDF</button>
    <button type="submit" name="after_save" value="detail" class="btn btn-akar-green fw-semibold">Simpan Pemantauan</button>
  </div>
</form>

<?php render_footer(); ?>
