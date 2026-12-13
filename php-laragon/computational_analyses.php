<?php
declare(strict_types=1);

require_once __DIR__ . '/includes/auth.php';
require_once __DIR__ . '/includes/csrf.php';
require_once __DIR__ . '/includes/layout.php';

$user = require_login();
$pdo = get_pdo();
$notice = '';
$error = '';

$ctStages = [
    'ct_decomposition' => 'Decomposition (memecah masalah)',
    'ct_pattern_recognition' => 'Pattern recognition (mengenal pola)',
    'ct_abstraction' => 'Abstraction (Menyaring informasi yg relevan)',
    'ct_algorithmic_thinking' => 'Algorithmic thinking (Berfikir menggunakan langkah logis)',
];

$reflectionPrompt = 'Bagaimana penerapan tahapan Computational Thinking ini membantu Bapak/Ibu melihat pola masalah kepengawasan secara lebih terstruktur dibandingkan dengan pendekatan yang biasa Anda gunakan selama ini?';

if ($_SERVER['REQUEST_METHOD'] === 'POST' && in_array($user['role'], ['pengawas', 'kepala_sekolah'], true)) {
    verify_csrf_or_abort();
    $action = $_POST['action'] ?? '';

    if ($action === 'save') {
        $schoolId = $user['role'] === 'kepala_sekolah'
            ? (int)$user['school_id']
            : (int)($_POST['school_id'] ?? 0);
        $teacherId = (int)($_POST['teacher_id'] ?? 0);
        $sessionDate = trim((string)($_POST['session_date'] ?? date('Y-m-d')));
        $subjectName = trim((string)($_POST['subject_name'] ?? ''));
        $className = trim((string)($_POST['class_name'] ?? ''));

        if ($schoolId <= 0 || $teacherId <= 0 || $sessionDate === '') {
            $error = 'Sekolah, guru di kelas, dan tanggal sesi wajib diisi.';
        } else {
            $pdo->prepare(
                'INSERT INTO computational_analyses (
                    school_id, teacher_id, supervisor_id, session_date, subject_name, class_name,
                    supervision_case, ct_decomposition, ct_pattern_recognition, ct_abstraction,
                    ct_algorithmic_thinking, reflection
                 ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
            )->execute([
                $schoolId,
                $teacherId,
                (int)$user['id'],
                $sessionDate,
                $subjectName,
                $className,
                trim((string)($_POST['supervision_case'] ?? '')),
                trim((string)($_POST['ct_decomposition'] ?? '')),
                trim((string)($_POST['ct_pattern_recognition'] ?? '')),
                trim((string)($_POST['ct_abstraction'] ?? '')),
                trim((string)($_POST['ct_algorithmic_thinking'] ?? '')),
                trim((string)($_POST['reflection'] ?? '')),
            ]);
            $newId = (int)$pdo->lastInsertId();
            $afterSave = (string)($_POST['after_save'] ?? 'detail');
            if ($afterSave === 'word') {
                header('Location: import_computational.php?download=1&id=' . $newId);
                exit;
            } elseif ($afterSave === 'pdf') {
                header('Location: computational_analyses.php?view=' . $newId . '&autoprint=1');
                exit;
            }
            $notice = 'Analisis pemecahan masalah komputasional berhasil disimpan.';
        }
    } elseif ($action === 'delete') {
        $delId = (int)($_POST['id'] ?? 0);
        if ($delId > 0) {
            if ($user['role'] === 'kepala_sekolah') {
                $pdo->prepare('DELETE FROM computational_analyses WHERE id = ? AND school_id = ?')
                    ->execute([$delId, (int)$user['school_id']]);
            } else {
                $pdo->prepare('DELETE FROM computational_analyses WHERE id = ?')->execute([$delId]);
            }
            $notice = 'Data analisis berhasil dihapus.';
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
    $where = ' WHERE ca.school_id = ?';
    $params[] = (int)$user['school_id'];
} elseif ($user['role'] === 'guru') {
    $where = ' WHERE (t.user_id = ? OR LOWER(t.email) = ?)';
    $params[] = (int)$user['id'];
    $params[] = strtolower((string)$user['email']);
}

$stList = $pdo->prepare(
    "SELECT ca.*, s.name AS school_name, t.name AS teacher_name, u.name AS supervisor_name
     FROM computational_analyses ca
     JOIN schools s ON s.id = ca.school_id
     JOIN teachers t ON t.id = ca.teacher_id
     JOIN users u ON u.id = ca.supervisor_id
     $where
     ORDER BY ca.session_date DESC, ca.id DESC"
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

render_header('Analisis Komputasional', 'computational', $user);
?>

<?php if ($notice): ?><div class="alert alert-success"><?= e($notice) ?></div><?php endif; ?>
<?php if ($error): ?><div class="alert alert-danger"><?= e($error) ?></div><?php endif; ?>

<?php if ($viewItem): ?>
  <div class="d-flex justify-content-between align-items-center mb-3 no-print">
    <a href="computational_analyses.php" class="btn btn-outline-secondary btn-sm">Kembali ke Daftar</a>
    <div class="d-flex flex-wrap gap-2">
      <a href="import_computational.php?id=<?= (int)$viewItem['id'] ?>" class="btn btn-outline-secondary btn-sm">Format &amp; Impor Word</a>
      <a href="import_computational.php?download=1&amp;id=<?= (int)$viewItem['id'] ?>" class="btn btn-outline-success btn-sm">Unduh Word (.docx)</a>
      <button onclick="window.print()" class="btn btn-akar-navy btn-sm">Cetak / Simpan PDF</button>
    </div>
  </div>

  <div class="card border p-4 bg-white">
    <h4 class="fw-bold mb-1" style="color: var(--akar-navy);">Analisis Pemecahan Masalah Menggunakan Keterampilan Komputasional Guru di Kelas</h4>
    <p class="small text-muted mb-4"><?= e($viewItem['school_name']) ?> · <?= e($viewItem['teacher_name']) ?> · <?= e($viewItem['session_date']) ?></p>

    <h6 class="fw-bold">1. Telaah Kasus Kepengawasan</h6>
    <div class="border rounded p-3 mb-4 small bg-light bg-opacity-50"><?= nl2br(e($viewItem['supervision_case'] ?: '-')) ?></div>

    <h6 class="fw-bold">2. Rancangan Pemecahan Masalah Menggunakan Tahapan Berpikir Komputasional</h6>
    <p class="small text-muted mb-2">Berdasarkan kasus tersebut, rancangan pemecahan masalah melalui tahapan decomposition, pattern recognition, abstraction, dan algorithmic thinking:</p>
    <div class="table-responsive mb-4">
      <table class="table table-bordered small">
        <thead class="table-light">
          <tr><th style="width: 34%;">Tahapan</th><th>Deskripsi Kegiatan</th></tr>
        </thead>
        <tbody>
          <?php foreach ($ctStages as $field => $label): ?>
            <tr>
              <td class="fw-semibold"><?= e($label) ?></td>
              <td><?= nl2br(e((string)($viewItem[$field] ?? ''))) ?></td>
            </tr>
          <?php endforeach; ?>
        </tbody>
      </table>
    </div>

    <h6 class="fw-bold">F. Refleksi</h6>
    <p class="small text-muted mb-1"><?= e($reflectionPrompt) ?></p>
    <div class="border rounded p-3 small"><?= nl2br(e($viewItem['reflection'] ?: '-')) ?></div>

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
      <h5 class="fw-bold mb-0" style="color: var(--akar-navy);">Analisis Pemecahan Masalah Menggunakan Keterampilan Komputasional Guru di Kelas</h5>
      <div class="small text-muted">Telaah kasus kepengawasan, perancangan tahapan Computational Thinking, dan refleksi.</div>
    </div>
    <a href="import_computational.php" class="btn btn-outline-success btn-sm">Format &amp; Impor Word (.docx)</a>
  </div>

  <?php if (in_array($user['role'], ['pengawas', 'kepala_sekolah'], true)): ?>
    <div class="card border mb-4">
      <div class="card-header bg-white fw-bold">Buat Analisis Pemecahan Masalah Baru</div>
      <div class="card-body">
        <form method="post">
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
              <label class="form-label small fw-semibold">Guru di Kelas *</label>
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
              <label class="form-label small fw-semibold">Kelas</label>
              <input type="text" name="class_name" class="form-control form-control-sm">
            </div>
          </div>

          <div class="mb-3">
            <label class="form-label small fw-bold">1. Telaah Kasus Kepengawasan</label>
            <textarea name="supervision_case" rows="3" class="form-control form-control-sm" placeholder="Uraikan kasus kepengawasan yang ditemukan di kelas..."></textarea>
          </div>

          <h6 class="fw-bold mt-3">2. Berdasarkan kasus tersebut, rancanglah pemecahan masalah menggunakan tahapan berpikir komputasional</h6>
          <div class="table-responsive mb-3">
            <table class="table table-bordered small align-top">
              <thead class="table-light">
                <tr><th style="width: 34%;">Tahapan</th><th>Deskripsi Kegiatan</th></tr>
              </thead>
              <tbody>
                <?php foreach ($ctStages as $field => $label): ?>
                  <tr>
                    <td class="fw-semibold"><?= e($label) ?></td>
                    <td><textarea name="<?= e($field) ?>" rows="2" class="form-control form-control-sm"></textarea></td>
                  </tr>
                <?php endforeach; ?>
              </tbody>
            </table>
          </div>

          <h6 class="fw-bold mt-3">F. Refleksi</h6>
          <p class="small text-muted mb-1"><?= e($reflectionPrompt) ?></p>
          <textarea name="reflection" rows="3" class="form-control form-control-sm mb-3"></textarea>

          <div class="d-flex flex-wrap justify-content-end gap-2">
            <button type="submit" name="after_save" value="word" class="btn btn-outline-success btn-sm">Simpan &amp; Unduh Word (.docx)</button>
            <button type="submit" name="after_save" value="pdf" class="btn btn-akar-navy btn-sm">Simpan &amp; Cetak PDF</button>
            <button type="submit" name="after_save" value="detail" class="btn btn-akar-green btn-sm">Simpan Analisis</button>
          </div>
        </form>
      </div>
    </div>
  <?php endif; ?>

  <div class="card border">
    <div class="card-header bg-white fw-bold">Daftar Analisis Komputasional Guru di Kelas</div>
    <div class="table-responsive">
      <table class="table table-hover mb-0 align-middle small">
        <thead class="table-light">
          <tr><th>Tanggal</th><th>Guru &amp; Sekolah</th><th>Mapel / Kasus</th><th>Aksi</th></tr>
        </thead>
        <tbody>
          <?php if (empty($items)): ?>
            <tr><td colspan="4" class="text-center text-muted py-4">Belum ada analisis komputasional.</td></tr>
          <?php else: foreach ($items as $it): ?>
            <tr>
              <td><?= e($it['session_date']) ?></td>
              <td><div class="fw-semibold"><?= e($it['teacher_name']) ?></div><div class="text-muted"><?= e($it['school_name']) ?></div></td>
              <td><div><?= e($it['subject_name'] ?: '—') ?></div><div class="text-muted text-truncate" style="max-width: 320px;"><?= e($it['supervision_case'] ?: '—') ?></div></td>
              <td>
                <div class="d-flex gap-2">
                  <a href="computational_analyses.php?view=<?= (int)$it['id'] ?>" class="btn btn-sm btn-outline-primary">Detail / PDF</a>
                  <a href="import_computational.php?download=1&amp;id=<?= (int)$it['id'] ?>" class="btn btn-sm btn-outline-success">Word</a>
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
