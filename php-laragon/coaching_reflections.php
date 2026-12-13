<?php
declare(strict_types=1);

require_once __DIR__ . '/includes/auth.php';
require_once __DIR__ . '/includes/csrf.php';
require_once __DIR__ . '/includes/layout.php';

$user = require_login();
$pdo = get_pdo();
$notice = '';
$error = '';

$task1Defs = [
    'tujuan_pembelajaran' => 'Tujuan pembelajaran',
    'pengalaman_belajar' => 'Pengalaman belajar murid',
    'prinsip_bbm' => 'Prinsip berkesadaran, bermakna, dan menggembirakan',
    'pengalaman_memahami' => 'Pengalaman memahami',
    'pengalaman_mengaplikasi' => 'Pengalaman mengaplikasi',
    'pengalaman_merefleksi' => 'Pengalaman merefleksi',
    'asesmen_pembelajaran' => 'Asesmen pembelajaran',
];

$productDefs = [
    'analisis_bukti' => 'Analisis bukti pembelajaran.',
    'identifikasi_kesenjangan' => 'Identifikasi kekuatan dan kesenjangan.',
    'rekomendasi_pembinaan' => 'Rekomendasi pembinaan reflektif.',
    'rencana_tindak_lanjut' => 'Rencana tindak lanjut yang terukur.',
];

if ($_SERVER['REQUEST_METHOD'] === 'POST' && in_array($user['role'], ['pengawas', 'kepala_sekolah'], true)) {
    verify_csrf_or_abort();
    $action = $_POST['action'] ?? '';

    if ($action === 'save') {
        $editId = (int)($_POST['id'] ?? 0);
        $schoolId = $user['role'] === 'kepala_sekolah'
            ? (int)$user['school_id']
            : (int)($_POST['school_id'] ?? 0);
        $teacherId = (int)($_POST['teacher_id'] ?? 0);
        $sessionDate = trim((string)($_POST['session_date'] ?? date('Y-m-d')));
        $subjectName = trim((string)($_POST['subject_name'] ?? ''));
        $topic = trim((string)($_POST['topic'] ?? ''));

        $task1Rows = [];
        foreach ($task1Defs as $key => $label) {
            $task1Rows[] = [
                'aspect_key' => $key,
                'aspect_label' => $label,
                'found_condition' => trim((string)($_POST['t1_found'][$key] ?? '')),
                'expected_condition' => trim((string)($_POST['t1_expected'][$key] ?? '')),
                'gap' => trim((string)($_POST['t1_gap'][$key] ?? '')),
            ];
        }

        $products = [];
        foreach ($productDefs as $key => $label) {
            $products[] = [
                'key' => $key,
                'label' => $label,
                'completed' => isset($_POST['prod_done'][$key]),
                'notes' => trim((string)($_POST['prod_notes'][$key] ?? '')),
            ];
        }

        if ($schoolId <= 0 || $teacherId <= 0 || $sessionDate === '') {
            $error = 'Sekolah, guru, dan tanggal sesi wajib diisi.';
        } else {
            if ($editId > 0) {
                $pdo->prepare(
                    'UPDATE coaching_reflections SET
                        session_date = ?, subject_name = ?, topic = ?, task1_rows_json = ?,
                        coaching_opening = ?, coaching_evidence_probe = ?, coaching_gap_probe = ?, coaching_alternatives = ?,
                        plan_priority = ?, plan_agreed_steps = ?, plan_support_needed = ?, plan_success_indicators = ?,
                        plan_evidence_to_collect = ?, plan_next_monitoring_date = ?, products_json = ?, individual_reflection = ?
                     WHERE id = ?' . ($user['role'] === 'kepala_sekolah' ? ' AND school_id = ?' : '')
                )->execute(array_merge([
                    $sessionDate,
                    $subjectName,
                    $topic,
                    json_encode($task1Rows, JSON_UNESCAPED_UNICODE),
                    trim((string)($_POST['coaching_opening'] ?? '')),
                    trim((string)($_POST['coaching_evidence_probe'] ?? '')),
                    trim((string)($_POST['coaching_gap_probe'] ?? '')),
                    trim((string)($_POST['coaching_alternatives'] ?? '')),
                    trim((string)($_POST['plan_priority'] ?? '')),
                    trim((string)($_POST['plan_agreed_steps'] ?? '')),
                    trim((string)($_POST['plan_support_needed'] ?? '')),
                    trim((string)($_POST['plan_success_indicators'] ?? '')),
                    trim((string)($_POST['plan_evidence_to_collect'] ?? '')),
                    trim((string)($_POST['plan_next_monitoring_date'] ?? '')),
                    json_encode($products, JSON_UNESCAPED_UNICODE),
                    trim((string)($_POST['individual_reflection'] ?? '')),
                    $editId,
                ], $user['role'] === 'kepala_sekolah' ? [(int)$user['school_id']] : []));
                $notice = 'Lembar pembinaan dan refleksi berhasil diperbarui.';
            } else {
                $pdo->prepare(
                    'INSERT INTO coaching_reflections (
                        school_id, teacher_id, supervisor_id, session_date, subject_name, topic,
                        task1_rows_json, coaching_opening, coaching_evidence_probe, coaching_gap_probe, coaching_alternatives,
                        plan_priority, plan_agreed_steps, plan_support_needed, plan_success_indicators,
                        plan_evidence_to_collect, plan_next_monitoring_date, products_json, individual_reflection
                     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
                )->execute([
                    $schoolId,
                    $teacherId,
                    (int)$user['id'],
                    $sessionDate,
                    $subjectName,
                    $topic,
                    json_encode($task1Rows, JSON_UNESCAPED_UNICODE),
                    trim((string)($_POST['coaching_opening'] ?? '')),
                    trim((string)($_POST['coaching_evidence_probe'] ?? '')),
                    trim((string)($_POST['coaching_gap_probe'] ?? '')),
                    trim((string)($_POST['coaching_alternatives'] ?? '')),
                    trim((string)($_POST['plan_priority'] ?? '')),
                    trim((string)($_POST['plan_agreed_steps'] ?? '')),
                    trim((string)($_POST['plan_support_needed'] ?? '')),
                    trim((string)($_POST['plan_success_indicators'] ?? '')),
                    trim((string)($_POST['plan_evidence_to_collect'] ?? '')),
                    trim((string)($_POST['plan_next_monitoring_date'] ?? '')),
                    json_encode($products, JSON_UNESCAPED_UNICODE),
                    trim((string)($_POST['individual_reflection'] ?? '')),
                ]);
                $newId = (int)$pdo->lastInsertId();
                $afterSave = (string)($_POST['after_save'] ?? 'detail');
                if ($afterSave === 'word') {
                    header('Location: import_coaching.php?download=1&id=' . $newId);
                    exit;
                } elseif ($afterSave === 'pdf') {
                    header('Location: coaching_reflections.php?view=' . $newId . '&autoprint=1');
                    exit;
                }
                $notice = 'Lembar pembinaan dan refleksi baru berhasil disimpan.';
            }
        }
    } elseif ($action === 'delete') {
        $delId = (int)($_POST['id'] ?? 0);
        if ($delId > 0) {
            if ($user['role'] === 'kepala_sekolah') {
                $pdo->prepare('DELETE FROM coaching_reflections WHERE id = ? AND school_id = ?')
                    ->execute([$delId, (int)$user['school_id']]);
            } else {
                $pdo->prepare('DELETE FROM coaching_reflections WHERE id = ?')->execute([$delId]);
            }
            $notice = 'Data pembinaan berhasil dihapus.';
        }
    }
}

if ($user['role'] === 'pengawas') {
    $schools = $pdo->query('SELECT id, name, npsn FROM schools ORDER BY name ASC')->fetchAll();
} else {
    $stS = $pdo->prepare('SELECT id, name, npsn FROM schools WHERE id = ?');
    $stS->execute([(int)$user['school_id']]);
    $schools = $stS->fetchAll();
}

$teachersSql = 'SELECT t.id, t.school_id, t.name, t.subject, s.name AS school_name FROM teachers t JOIN schools s ON s.id = t.school_id';
$tParams = [];
if ($user['role'] === 'kepala_sekolah') {
    $teachersSql .= ' WHERE t.school_id = ?';
    $tParams[] = (int)$user['school_id'];
}
$teachersSql .= ' ORDER BY s.name ASC, t.name ASC';
$stT = $pdo->prepare($teachersSql);
$stT->execute($tParams);
$teachers = $stT->fetchAll();

$where = '';
$params = [];
if ($user['role'] === 'kepala_sekolah') {
    $where = ' WHERE c.school_id = ?';
    $params[] = (int)$user['school_id'];
} elseif ($user['role'] === 'guru') {
    $where = ' WHERE (t.user_id = ? OR LOWER(t.email) = ?)';
    $params[] = (int)$user['id'];
    $params[] = strtolower($user['email']);
}

$stList = $pdo->prepare(
    "SELECT c.*, s.name AS school_name, t.name AS teacher_name, u.name AS supervisor_name
     FROM coaching_reflections c
     JOIN schools s ON s.id = c.school_id
     JOIN teachers t ON t.id = c.teacher_id
     JOIN users u ON u.id = c.supervisor_id
     $where
     ORDER BY c.session_date DESC, c.id DESC"
);
$stList->execute($params);
$items = $stList->fetchAll();

$viewId = (int)($_GET['view'] ?? 0);
$viewItem = null;
if ($viewId > 0) {
    foreach ($items as $it) {
        if ((int)$it['id'] === $viewId) {
            $viewItem = $it;
            break;
        }
    }
}

render_header('Pembinaan & Refleksi', 'coaching', $user);
?>

<?php if ($notice): ?><div class="alert alert-success"><?= e($notice) ?></div><?php endif; ?>
<?php if ($error): ?><div class="alert alert-danger"><?= e($error) ?></div><?php endif; ?>

<?php if ($viewItem): ?>
  <?php
  $t1 = json_decode((string)$viewItem['task1_rows_json'], true) ?: [];
  $prods = json_decode((string)$viewItem['products_json'], true) ?: [];
  ?>
  <div class="d-flex justify-content-between align-items-center mb-3 no-print">
    <a href="coaching_reflections.php" class="btn btn-outline-secondary btn-sm">Kembali ke Daftar</a>
    <div class="d-flex flex-wrap gap-2">
      <a href="import_coaching.php?id=<?= (int)$viewItem['id'] ?>" class="btn btn-outline-secondary btn-sm">Format &amp; Impor Word</a>
      <a href="import_coaching.php?download=1&amp;id=<?= (int)$viewItem['id'] ?>" class="btn btn-outline-success btn-sm">Unduh Word (.docx)</a>
      <button onclick="window.print()" class="btn btn-akar-navy btn-sm">Cetak / Simpan PDF</button>
    </div>
  </div>
  <div class="card border p-4 bg-white">
    <h4 class="fw-bold mb-1" style="color: var(--akar-navy);">Laporan Pembinaan &amp; Refleksi — AKAR</h4>
    <p class="small text-muted mb-3"><?= e($viewItem['school_name']) ?> · <?= e($viewItem['teacher_name']) ?> · <?= e($viewItem['session_date']) ?></p>

    <h6 class="fw-bold mt-3">Tugas 1. Pemantauan dan Penilaian</h6>
    <div class="table-responsive mb-4">
      <table class="table table-bordered small">
        <thead class="table-light">
          <tr><th>Aspek yang diamati</th><th>Kondisi yang ditemukan</th><th>Kondisi Yang diharapkan</th><th>Kesenjangan</th></tr>
        </thead>
        <tbody>
          <?php foreach ($t1 as $r): ?>
            <tr>
              <td class="fw-semibold"><?= e($r['aspect_label'] ?? '') ?></td>
              <td><?= nl2br(e($r['found_condition'] ?? '')) ?></td>
              <td><?= nl2br(e($r['expected_condition'] ?? '')) ?></td>
              <td><?= nl2br(e($r['gap'] ?? '')) ?></td>
            </tr>
          <?php endforeach; ?>
        </tbody>
      </table>
    </div>

    <h6 class="fw-bold">Tugas 2. Pembinaan</h6>
    <ol class="small mb-4">
      <li><strong>Pertanyaan pembuka untuk membangun dialog:</strong><br><?= nl2br(e($viewItem['coaching_opening'] ?? '-')) ?></li>
      <li class="mt-2"><strong>Pertanyaan untuk menggali bukti pemahaman murid:</strong><br><?= nl2br(e($viewItem['coaching_evidence_probe'] ?? '-')) ?></li>
      <li class="mt-2"><strong>Pertanyaan untuk membantu guru menemukan kesenjangan:</strong><br><?= nl2br(e($viewItem['coaching_gap_probe'] ?? '-')) ?></li>
      <li class="mt-2"><strong>Alternatif perbaikan yang dapat didiskusikan bersama:</strong><br><?= nl2br(e($viewItem['coaching_alternatives'] ?? '-')) ?></li>
    </ol>

    <h6 class="fw-bold">Tugas 3. Rencana Tindak Lanjut</h6>
    <table class="table table-bordered small mb-4">
      <thead class="table-light"><tr><th style="width: 34%;">Komponen</th><th>Rencana kelompok</th></tr></thead>
      <tbody>
        <tr><td class="fw-semibold">Prioritas perbaikan</td><td><?= nl2br(e($viewItem['plan_priority'] ?? '')) ?></td></tr>
        <tr><td class="fw-semibold">Langkah yang disepakati bersama guru</td><td><?= nl2br(e($viewItem['plan_agreed_steps'] ?? '')) ?></td></tr>
        <tr><td class="fw-semibold">Dukungan yang diperlukan</td><td><?= nl2br(e($viewItem['plan_support_needed'] ?? '')) ?></td></tr>
        <tr><td class="fw-semibold">Indikator keberhasilan</td><td><?= nl2br(e($viewItem['plan_success_indicators'] ?? '')) ?></td></tr>
        <tr><td class="fw-semibold">Bukti perubahan yang akan dikumpulkan</td><td><?= nl2br(e($viewItem['plan_evidence_to_collect'] ?? '')) ?></td></tr>
        <tr><td class="fw-semibold">Waktu pemantauan berikutnya</td><td><?= e($viewItem['plan_next_monitoring_date'] ?? '') ?></td></tr>
      </tbody>
    </table>

    <h6 class="fw-bold">E. Produk yang Dihasilkan</h6>
    <ul class="small mb-4">
      <?php foreach ($prods as $p): ?>
        <li><?= !empty($p['completed']) ? '[Selesai]' : '[Proses]' ?> <?= e($p['label'] ?? '') ?> <?= !empty($p['notes']) ? '— ' . e($p['notes']) : '' ?></li>
      <?php endforeach; ?>
    </ul>

    <h6 class="fw-bold">F. Refleksi Individu</h6>
    <p class="small text-muted mb-1">Bagaimana pengawas sekolah memastikan bahwa suasana pembelajaran yang dilakukan guru selain menggembirakan juga mendorong murid memahami, mengaplikasi, dan merefleksi proses belajarnya?</p>
    <p class="small mb-0"><?= nl2br(e($viewItem['individual_reflection'] ?? '-')) ?></p>
    <div class="pt-3 mt-4 border-top text-center text-muted" style="font-size: 0.75rem;">
      Instrumen AKAR (Aktif, Kontekstual, Aplikatif, dan Reflektif) · Dikembangkan oleh Heriansyah, S.Si., S.Pd., M.Pd.
    </div>
  </div>
  <?php if (isset($_GET['autoprint'])): ?>
  <script>window.addEventListener('load', function () { window.print(); });</script>
  <?php endif; ?>
<?php else: ?>

  <div class="d-flex justify-content-between align-items-center mb-3">
    <div>
      <h5 class="fw-bold mb-0" style="color: var(--akar-navy);">Pembinaan, Rencana Tindak Lanjut &amp; Refleksi</h5>
      <div class="small text-muted">Kelola formulir langsung atau gunakan Format Impor Word (.docx) untuk pengisian di luar aplikasi.</div>
    </div>
    <a href="import_coaching.php" class="btn btn-outline-success btn-sm">Format &amp; Impor Word (.docx)</a>
  </div>

  <?php if (in_array($user['role'], ['pengawas', 'kepala_sekolah'], true)): ?>
    <div class="card border mb-4">
      <div class="card-header bg-white fw-bold">Buat Lembar Pembinaan &amp; Refleksi Baru</div>
      <div class="card-body">
        <form method="post" class="space-y-4">
          <?= csrf_field() ?>
          <input type="hidden" name="action" value="save">
          <div class="row g-3 mb-3">
            <div class="col-md-4">
              <label class="form-label small fw-semibold">Sekolah *</label>
              <select name="school_id" class="form-select form-select-sm" required>
                <?php foreach ($schools as $s): ?>
                  <option value="<?= (int)$s['id'] ?>"><?= e($s['name']) ?></option>
                <?php endforeach; ?>
              </select>
            </div>
            <div class="col-md-4">
              <label class="form-label small fw-semibold">Guru yang Dibina *</label>
              <select name="teacher_id" class="form-select form-select-sm" required>
                <option value="">Pilih Guru</option>
                <?php foreach ($teachers as $t): ?>
                  <option value="<?= (int)$t['id'] ?>"><?= e($t['name']) ?> — <?= e($t['school_name']) ?></option>
                <?php endforeach; ?>
              </select>
            </div>
            <div class="col-md-4">
              <label class="form-label small fw-semibold">Tanggal Sesi *</label>
              <input type="date" name="session_date" value="<?= date('Y-m-d') ?>" class="form-control form-control-sm" required>
            </div>
            <div class="col-md-6">
              <label class="form-label small fw-semibold">Mata Pelajaran</label>
              <input type="text" name="subject_name" class="form-control form-control-sm">
            </div>
            <div class="col-md-6">
              <label class="form-label small fw-semibold">Topik Pembelajaran</label>
              <input type="text" name="topic" class="form-control form-control-sm">
            </div>
          </div>

          <h6 class="fw-bold mt-3">Tugas 1. Pemantauan dan Penilaian</h6>
          <div class="table-responsive mb-3">
            <table class="table table-bordered small align-top">
              <thead class="table-light">
                <tr><th>Aspek yang diamati</th><th>Kondisi yang ditemukan</th><th>Kondisi Yang diharapkan</th><th>Kesenjangan</th></tr>
              </thead>
              <tbody>
                <?php foreach ($task1Defs as $k => $lbl): ?>
                  <tr>
                    <td class="fw-semibold"><?= e($lbl) ?></td>
                    <td><textarea name="t1_found[<?= e($k) ?>]" rows="2" class="form-control form-control-sm"></textarea></td>
                    <td><textarea name="t1_expected[<?= e($k) ?>]" rows="2" class="form-control form-control-sm"></textarea></td>
                    <td><textarea name="t1_gap[<?= e($k) ?>]" rows="2" class="form-control form-control-sm"></textarea></td>
                  </tr>
                <?php endforeach; ?>
              </tbody>
            </table>
          </div>

          <h6 class="fw-bold mt-3">Tugas 2. Pembinaan</h6>
          <div class="row g-3 mb-3">
            <div class="col-md-6"><label class="form-label small fw-semibold">1. Pertanyaan pembuka untuk membangun dialog</label><textarea name="coaching_opening" rows="2" class="form-control form-control-sm"></textarea></div>
            <div class="col-md-6"><label class="form-label small fw-semibold">2. Pertanyaan untuk menggali bukti pemahaman murid</label><textarea name="coaching_evidence_probe" rows="2" class="form-control form-control-sm"></textarea></div>
            <div class="col-md-6"><label class="form-label small fw-semibold">3. Pertanyaan untuk membantu guru menemukan kesenjangan</label><textarea name="coaching_gap_probe" rows="2" class="form-control form-control-sm"></textarea></div>
            <div class="col-md-6"><label class="form-label small fw-semibold">4. Alternatif perbaikan yang dapat didiskusikan bersama</label><textarea name="coaching_alternatives" rows="2" class="form-control form-control-sm"></textarea></div>
          </div>

          <h6 class="fw-bold mt-3">Tugas 3. Rencana Tindak Lanjut</h6>
          <table class="table table-bordered small mb-3">
            <thead class="table-light"><tr><th style="width: 34%;">Komponen</th><th>Rencana kelompok</th></tr></thead>
            <tbody>
              <tr><td class="fw-semibold">Prioritas perbaikan</td><td><textarea name="plan_priority" rows="2" class="form-control form-control-sm"></textarea></td></tr>
              <tr><td class="fw-semibold">Langkah yang disepakati bersama guru</td><td><textarea name="plan_agreed_steps" rows="2" class="form-control form-control-sm"></textarea></td></tr>
              <tr><td class="fw-semibold">Dukungan yang diperlukan</td><td><textarea name="plan_support_needed" rows="2" class="form-control form-control-sm"></textarea></td></tr>
              <tr><td class="fw-semibold">Indikator keberhasilan</td><td><textarea name="plan_success_indicators" rows="2" class="form-control form-control-sm"></textarea></td></tr>
              <tr><td class="fw-semibold">Bukti perubahan yang akan dikumpulkan</td><td><textarea name="plan_evidence_to_collect" rows="2" class="form-control form-control-sm"></textarea></td></tr>
              <tr><td class="fw-semibold">Waktu pemantauan berikutnya</td><td><input type="text" name="plan_next_monitoring_date" class="form-control form-control-sm"></td></tr>
            </tbody>
          </table>

          <h6 class="fw-bold mt-3">E. Produk yang Dihasilkan</h6>
          <div class="row g-2 mb-3">
            <?php foreach ($productDefs as $pk => $plbl): ?>
              <div class="col-md-6">
                <div class="border rounded p-2">
                  <div class="form-check">
                    <input class="form-check-input" type="checkbox" name="prod_done[<?= e($pk) ?>]" id="prod_<?= e($pk) ?>">
                    <label class="form-check-label small fw-semibold" for="prod_<?= e($pk) ?>"><?= e($plbl) ?></label>
                  </div>
                  <input type="text" name="prod_notes[<?= e($pk) ?>]" placeholder="Keterangan produk (opsional)" class="form-control form-control-sm mt-1">
                </div>
              </div>
            <?php endforeach; ?>
          </div>

          <h6 class="fw-bold mt-3">F. Refleksi Individu</h6>
          <p class="small text-muted mb-1">Bagaimana pengawas sekolah memastikan bahwa suasana pembelajaran yang dilakukan guru selain menggembirakan juga mendorong murid memahami, mengaplikasi, dan merefleksi proses belajarnya?</p>
          <textarea name="individual_reflection" rows="3" class="form-control form-control-sm mb-3"></textarea>

          <div class="d-flex flex-wrap justify-content-end gap-2">
            <button type="submit" name="after_save" value="word" class="btn btn-outline-success btn-sm">Simpan &amp; Unduh Word (.docx)</button>
            <button type="submit" name="after_save" value="pdf" class="btn btn-akar-navy btn-sm">Simpan &amp; Cetak PDF</button>
            <button type="submit" name="after_save" value="detail" class="btn btn-akar-green btn-sm">Simpan Lembar Pembinaan</button>
          </div>
        </form>
      </div>
    </div>
  <?php endif; ?>

  <div class="card border">
    <div class="card-header bg-white fw-bold">Daftar Lembar Pembinaan &amp; Refleksi</div>
    <div class="table-responsive">
      <table class="table table-hover mb-0 align-middle small">
        <thead class="table-light">
          <tr><th>Tanggal</th><th>Guru &amp; Sekolah</th><th>Mapel / Prioritas</th><th>Aksi</th></tr>
        </thead>
        <tbody>
          <?php if (empty($items)): ?>
            <tr><td colspan="4" class="text-center text-muted py-4">Belum ada lembar pembinaan dan refleksi.</td></tr>
          <?php else: foreach ($items as $it): ?>
            <tr>
              <td><?= e($it['session_date']) ?></td>
              <td><div class="fw-semibold"><?= e($it['teacher_name']) ?></div><div class="text-muted"><?= e($it['school_name']) ?></div></td>
              <td><div><?= e($it['subject_name'] ?: '—') ?></div><div class="text-muted"><?= e($it['plan_priority'] ?: $it['topic'] ?: '—') ?></div></td>
              <td>
                <div class="d-flex gap-2">
                  <a href="coaching_reflections.php?view=<?= (int)$it['id'] ?>" class="btn btn-sm btn-outline-primary">Detail / PDF</a>
                  <a href="import_coaching.php?download=1&amp;id=<?= (int)$it['id'] ?>" class="btn btn-sm btn-outline-success">Word</a>
                  <?php if (in_array($user['role'], ['pengawas', 'kepala_sekolah'], true)): ?>
                    <form method="post" class="d-inline">
                      <?= csrf_field() ?>
                      <input type="hidden" name="action" value="delete">
                      <input type="hidden" name="id" value="<?= (int)$it['id'] ?>">
                      <button type="submit" class="btn btn-sm btn-outline-danger">Hapus</button>
                    </form>
                  <?php endif; ?>
                </div>
              </td>
            </tr>
          <?php endforeach; endif; ?>
        </tbody>
      </table>
    </div>
  </div>

<?php endif; ?>
<?php render_footer(); ?>
