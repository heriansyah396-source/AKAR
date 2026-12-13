<?php
declare(strict_types=1);

require_once __DIR__ . '/includes/auth.php';
require_once __DIR__ . '/includes/csrf.php';
require_once __DIR__ . '/includes/instruments.php';
require_once __DIR__ . '/includes/layout.php';

$user = require_login();
$pdo = get_pdo();

$wordAspects = [
    1 => 'Pembelajaran Mendalam',
    2 => 'Pembelajaran KKA',
    3 => 'Materi esensial mata pelajaran dalam perencanaan pembelajaran dan Bahan Ajar (Analisis CP, TP, ATP)',
    4 => 'Perencanaan dan Asesmen Pembelajaran',
    5 => 'Pengelolaan Kelas dalam konteks Pembelajaran Mendalam dan KKA',
    6 => 'Dukungan psikologis murid dalam konteks Pembelajaran Mendalam dan KKA',
    7 => 'Metode/strategi pembelajaran dalam konteks Pembelajaran Mendalam dan KKA',
];

function xml_esc(string $str): string
{
    return htmlspecialchars($str, ENT_XML1 | ENT_QUOTES, 'UTF-8');
}

function docx_cell(string $text, int $widthDxa, string $fill = '', bool $bold = false, string $color = '0F172A', bool $center = false): string
{
    $shd = $fill !== '' ? '<w:shd w:val="clear" w:color="auto" w:fill="' . $fill . '"/>' : '';
    $jc = $center ? '<w:jc w:val="center"/>' : '';
    $rPr = '<w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri"/><w:sz w:val="19"/><w:color w:val="' . $color . '"/>' . ($bold ? '<w:b/>' : '') . '</w:rPr>';
    $lines = preg_split("/\r\n|\n|\r/", $text);
    $pXml = '';
    foreach ($lines as $line) {
        $pXml .= '<w:p><w:pPr>' . $jc . '<w:spacing w:before="40" w:after="40"/></w:pPr><w:r>' . $rPr . '<w:t xml:space="preserve">' . xml_esc($line) . '</w:t></w:r></w:p>';
    }
    return '<w:tc><w:tcPr><w:tcW w:w="' . $widthDxa . '" w:type="dxa"/>' . $shd . '</w:tcPr>' . $pXml . '</w:tc>';
}

function docx_table_borders(): string
{
    return '<w:tblBorders>'
        . '<w:top w:val="single" w:sz="6" w:space="0" w:color="334155"/>'
        . '<w:bottom w:val="single" w:sz="6" w:space="0" w:color="334155"/>'
        . '<w:left w:val="single" w:sz="6" w:space="0" w:color="334155"/>'
        . '<w:right w:val="single" w:sz="6" w:space="0" w:color="334155"/>'
        . '<w:insideH w:val="single" w:sz="4" w:space="0" w:color="475569"/>'
        . '<w:insideV w:val="single" w:sz="4" w:space="0" w:color="475569"/>'
        . '</w:tblBorders>';
}

if (isset($_GET['download'])) {
    if (!class_exists('ZipArchive')) {
        exit('Ekstensi PHP ZipArchive diperlukan untuk membuat dokumen Word (.docx).');
    }

    $monId = isset($_GET['monitoring_id']) ? (int)$_GET['monitoring_id'] : 0;
    $idVal = '';
    $schoolVal = '';
    $teacherVal = $user['role'] === 'guru' ? $user['name'] : '';
    $dateVal = date('Y-m-d');
    $subjectVal = '';
    $topicVal = '';
    $conclusionVal = '';
    $priorityVal = '';
    $detailMap = [];

    if ($monId > 0 || $user['role'] === 'guru') {
        $sql = 'SELECT m.*, s.npsn, s.name AS school_name, t.nip AS teacher_nip, t.name AS teacher_name
                FROM monitoring m
                JOIN schools s ON s.id = m.school_id
                JOIN teachers t ON t.id = m.teacher_id
                WHERE 1=1 ';
        $params = [];
        if ($monId > 0) {
            $sql .= ' AND m.id = ?';
            $params[] = $monId;
        }
        if ($user['role'] === 'kepala_sekolah') {
            $sql .= ' AND m.school_id = ?';
            $params[] = (int)$user['school_id'];
        } elseif ($user['role'] === 'guru') {
            $sql .= ' AND (t.user_id = ? OR LOWER(t.email) = ?)';
            $params[] = (int)$user['id'];
            $params[] = strtolower($user['email']);
        }
        $sql .= ' ORDER BY m.monitoring_date DESC, m.id DESC LIMIT 1';
        $st = $pdo->prepare($sql);
        $st->execute($params);
        $mon = $st->fetch();
        if ($mon) {
            $idVal = (string)$mon['id'];
            $schoolVal = $mon['school_name'] . ' (' . $mon['npsn'] . ')';
            $teacherVal = $mon['teacher_name'] . ($mon['teacher_nip'] ? ' (' . $mon['teacher_nip'] . ')' : '');
            $dateVal = (string)$mon['monitoring_date'];
            $subjectVal = (string)$mon['subject_observed'] . ($mon['class_name'] ? ' / ' . $mon['class_name'] : '');
            $topicVal = (string)$mon['topic'];
            $conclusionVal = (string)($mon['conclusion'] ?? '');
            $priorityVal = (string)($mon['priority_issues'] ?? '');

            $stDet = $pdo->prepare('SELECT * FROM monitoring_details WHERE monitoring_id = ? ORDER BY aspect_number ASC');
            $stDet->execute([(int)$mon['id']]);
            foreach ($stDet->fetchAll() as $d) {
                $detailMap[(int)$d['aspect_number']] = $d;
            }
        }
    }

    $idRowsXml = '';
    foreach ([
        ['ID Pemantauan', $idVal !== '' ? $idVal : '(Kosongkan jika baru)'],
        ['Sekolah / NPSN', $schoolVal],
        ['Nama Guru / NIP', $teacherVal],
        ['Tanggal Pemantauan (YYYY-MM-DD)', $dateVal],
        ['Mata Pelajaran / Kelas', $subjectVal],
        ['Topik / Materi', $topicVal],
    ] as [$lbl, $val]) {
        $idRowsXml .= '<w:tr>' . docx_cell($lbl, 3400, 'F1F5F9', true, '0F2942') . docx_cell($val, 6800) . '</w:tr>';
    }

    $aspectRowsXml = '<w:tr><w:trPr><w:tblHeader/></w:trPr>'
        . docx_cell('No.', 650, '0F2942', true, 'FFFFFF', true)
        . docx_cell('Aspek', 2550, '0F2942', true, 'FFFFFF')
        . docx_cell('Catatan Kritis', 2550, '0F2942', true, 'FFFFFF')
        . docx_cell('Rencana Perbaikan', 2550, '0F2942', true, 'FFFFFF')
        . docx_cell('Bukti empirik (ada/tidak disertai bukti )', 1900, '0F2942', true, 'FFFFFF')
        . '</w:tr>';

    foreach ($wordAspects as $num => $label) {
        $d = $detailMap[$num] ?? null;
        $evText = '';
        if ($d) {
            $hasEv = $d['has_evidence'] === 'Ada' ? 'Ada' : 'Tidak ada';
            $evNotes = (string)($d['evidence_notes'] ?? '');
            $evText = $evNotes !== '' ? "$hasEv - $evNotes" : ($d['has_evidence'] === 'Ada' ? 'Ada' : '');
        }
        $aspectRowsXml .= '<w:tr>'
            . docx_cell($num . '.', 650, '', true, '0F172A', true)
            . docx_cell($label, 2550)
            . docx_cell((string)($d['critical_notes'] ?? ''), 2550)
            . docx_cell((string)($d['improvement_plan'] ?? ''), 2550)
            . docx_cell($evText, 1900)
            . '</w:tr>';
    }

    $docXml = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
        . '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>'
        . '<w:p><w:pPr><w:jc w:val="center"/></w:pPr><w:r><w:rPr><w:b/><w:sz w:val="26"/><w:color w:val="0F2942"/></w:rPr><w:t>INSTRUMEN PEMANTAUAN AKADEMIK AKAR (PM &amp; KKA)</w:t></w:r></w:p>'
        . '<w:p><w:pPr><w:jc w:val="center"/><w:spacing w:after="200"/></w:pPr><w:r><w:rPr><w:i/><w:sz w:val="19"/><w:color w:val="15803D"/></w:rPr><w:t>Menguatkan Akar Pembelajaran, Menumbuhkan Dampak pada Murid</w:t></w:r></w:p>'
        . '<w:tbl><w:tblPr><w:tblW w:w="10200" w:type="dxa"/>' . docx_table_borders() . '</w:tblPr>' . $idRowsXml . '</w:tbl>'
        . '<w:p><w:pPr><w:spacing w:before="180" w:after="80"/></w:pPr></w:p>'
        . '<w:tbl><w:tblPr><w:tblW w:w="10200" w:type="dxa"/>' . docx_table_borders() . '</w:tblPr>' . $aspectRowsXml . '</w:tbl>'
        . '<w:p><w:pPr><w:spacing w:before="220" w:after="80"/></w:pPr><w:r><w:rPr><w:b/><w:sz w:val="20"/><w:color w:val="0F2942"/></w:rPr><w:t>5. Buat kesimpulan berdasarkan temuan tersebut, sehingga dapat ditentukan masalah yang dihadapi satuan pendidikan.</w:t></w:r></w:p>'
        . '<w:tbl><w:tblPr><w:tblW w:w="10200" w:type="dxa"/>' . docx_table_borders() . '</w:tblPr><w:tr>' . docx_cell($conclusionVal !== '' ? $conclusionVal : "\n", 10200) . '</w:tr></w:tbl>'
        . '<w:p><w:pPr><w:spacing w:before="220" w:after="80"/></w:pPr><w:r><w:rPr><w:b/><w:sz w:val="20"/><w:color w:val="0F2942"/></w:rPr><w:t>6. Tentukan prioritas masalah yang perlu segera dibenahi oleh pengawas agar implementasi PM dan KKA dapat berdampak langsung pada murid.</w:t></w:r></w:p>'
        . '<w:tbl><w:tblPr><w:tblW w:w="10200" w:type="dxa"/>' . docx_table_borders() . '</w:tblPr><w:tr>' . docx_cell($priorityVal !== '' ? $priorityVal : "\n", 10200) . '</w:tr></w:tbl>'
        . '<w:p><w:pPr><w:jc w:val="center"/><w:spacing w:before="240" w:after="40"/></w:pPr><w:r><w:rPr><w:i/><w:sz w:val="16"/><w:color w:val="64748B"/></w:rPr><w:t>AKAR (Aktif, Kontekstual, Aplikatif, dan Reflektif) · Dikembangkan oleh Heriansyah, S.Si., S.Pd., M.Pd.</w:t></w:r></w:p>'
        . '<w:sectPr><w:pgMar w:top="720" w:right="720" w:bottom="720" w:left="720"/></w:sectPr>'
        . '</w:body></w:document>';

    $tmp = tempnam(sys_get_temp_dir(), 'akar_docx_');
    $zip = new ZipArchive();
    $zip->open($tmp, ZipArchive::OVERWRITE);
    $zip->addFromString('[Content_Types].xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>');
    $zip->addFromString('_rels/.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>');
    $zip->addFromString('word/document.xml', $docXml);
    $zip->close();

    header('Content-Type: application/vnd.openxmlformats-officedocument.wordprocessingml.document');
    header('Content-Disposition: attachment; filename="format-impor-hasil-akar.docx"');
    readfile($tmp);
    unlink($tmp);
    exit;
}

$error = '';
$notice = '';

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    verify_csrf_or_abort();
    if (empty($_FILES['word_file']['tmp_name']) || !is_uploaded_file($_FILES['word_file']['tmp_name'])) {
        $error = 'Pilih berkas Microsoft Word (.docx) terlebih dahulu.';
    } else {
        $ext = strtolower(pathinfo((string)$_FILES['word_file']['name'], PATHINFO_EXTENSION));
        if ($ext !== 'docx') {
            $error = 'Format berkas harus berupa Microsoft Word (.docx).';
        } else {
            $zip = new ZipArchive();
            if ($zip->open($_FILES['word_file']['tmp_name']) !== true) {
                $error = 'Gagal membuka berkas .docx.';
            } else {
                $xml = $zip->getFromName('word/document.xml');
                $zip->close();
                if ($xml === false) {
                    $error = 'Berkas Word tidak valid.';
                } else {
                    $dom = new DOMDocument();
                    libxml_use_internal_errors(true);
                    $dom->loadXML($xml);
                    libxml_clear_errors();
                    $xpath = new DOMXPath($dom);
                    $xpath->registerNamespace('w', 'http://schemas.openxmlformats.org/wordprocessingml/2006/main');

                    $tables = [];
                    foreach ($xpath->query('//w:tbl') as $tblNode) {
                        $rows = [];
                        foreach ($xpath->query('./w:tr', $tblNode) as $trNode) {
                            $cells = [];
                            foreach ($xpath->query('./w:tc', $trNode) as $tcNode) {
                                $pTexts = [];
                                foreach ($xpath->query('.//w:p', $tcNode) as $pNode) {
                                    $t = trim($pNode->textContent);
                                    if ($t !== '') $pTexts[] = $t;
                                }
                                $cells[] = implode("\n", $pTexts);
                            }
                            if (!empty($cells)) $rows[] = $cells;
                        }
                        if (!empty($rows)) $tables[] = $rows;
                    }

                    $aspectTable = null;
                    $idTable = null;
                    $singleBoxes = [];
                    foreach ($tables as $t) {
                        if (count($t) >= 2 && count($t[0]) >= 5 && stripos($t[0][0], 'no') !== false && stripos($t[0][1], 'aspek') !== false) {
                            $aspectTable = $t;
                        } elseif (count($t) >= 2 && count($t[0]) >= 2 && stripos($t[0][0], 'id pemantauan') !== false) {
                            $idTable = $t;
                        } elseif (count($t) === 1 && count($t[0]) === 1) {
                            $singleBoxes[] = trim($t[0][0]);
                        }
                    }

                    if ($aspectTable === null) {
                        $error = 'Tabel 7 aspek tidak ditemukan dalam berkas Word.';
                    } else {
                        $monId = 0;
                        if ($idTable) {
                            foreach ($idTable as $r) {
                                if (stripos($r[0], 'id pemantauan') !== false && ctype_digit(trim($r[1]))) {
                                    $monId = (int)trim($r[1]);
                                }
                            }
                        }

                        if ($monId <= 0) {
                            $error = 'ID Pemantauan harus terisi untuk memperbarui data di versi Laragon (unduh format dari detail pemantauan atau akun guru).';
                        } else {
                            $pdo->beginTransaction();
                            try {
                                $conclusion = $singleBoxes[0] ?? '';
                                $priority = $singleBoxes[1] ?? '';
                                if ($conclusion !== '' || $priority !== '') {
                                    $pdo->prepare('UPDATE monitoring SET conclusion = COALESCE(NULLIF(?, ""), conclusion), priority_issues = COALESCE(NULLIF(?, ""), priority_issues) WHERE id = ?')
                                        ->execute([$conclusion, $priority, $monId]);
                                }
                                $updated = 0;
                                for ($i = 1; $i < count($aspectTable); $i++) {
                                    $row = $aspectTable[$i];
                                    if (!preg_match('/\d+/', $row[0] ?? '', $m)) continue;
                                    $aspectNum = (int)$m[0];
                                    if ($aspectNum < 1 || $aspectNum > 7) continue;

                                    $stDet = $pdo->prepare('SELECT md.id, md.critical_notes, md.improvement_plan, md.has_evidence, m.school_id, t.user_id AS teacher_user_id, t.email AS teacher_email FROM monitoring_details md JOIN monitoring m ON m.id = md.monitoring_id JOIN teachers t ON t.id = m.teacher_id WHERE md.monitoring_id = ? AND md.aspect_number = ?');
                                    $stDet->execute([$monId, $aspectNum]);
                                    $det = $stDet->fetch();
                                    if (!$det) continue;

                                    if ($user['role'] === 'kepala_sekolah' && (int)$det['school_id'] !== (int)$user['school_id']) {
                                        throw new RuntimeException('Akses ditolak untuk sekolah lain.');
                                    }
                                    if ($user['role'] === 'guru' && (int)$det['teacher_user_id'] !== (int)$user['id'] && strtolower($det['teacher_email']) !== strtolower($user['email'])) {
                                        throw new RuntimeException('Guru hanya dapat mengimpor hasil pemantauannya sendiri.');
                                    }

                                    $crit = trim($row[2] ?? '');
                                    $plan = trim($row[3] ?? '');
                                    $empRaw = trim($row[4] ?? '');
                                    $lowerEmp = strtolower($empRaw);
                                    $isNeg = str_starts_with($lowerEmp, 'tidak') || str_starts_with($lowerEmp, 'belum') || str_contains($lowerEmp, 'belum ada') || str_contains($lowerEmp, 'tidak ada');
                                    $hasEv = (!$isNeg && str_contains($lowerEmp, 'ada')) ? 'Ada' : ($empRaw !== '' ? 'Belum Ada' : $det['has_evidence']);

                                    $nextCrit = ($user['role'] === 'guru' || $crit === '') ? $det['critical_notes'] : $crit;
                                    $nextPlan = $plan !== '' ? $plan : $det['improvement_plan'];

                                    $pdo->prepare('UPDATE monitoring_details SET critical_notes = ?, improvement_plan = ?, has_evidence = ?, evidence_notes = ? WHERE id = ?')
                                        ->execute([$nextCrit, $nextPlan, $hasEv, $empRaw, $det['id']]);
                                    $updated++;
                                }
                                $pdo->commit();
                                $notice = "Impor dokumen Word berhasil: $updated aspek pemantauan diperbarui.";
                            } catch (Throwable $ex) {
                                $pdo->rollBack();
                                $error = $ex->getMessage();
                            }
                        }
                    }
                }
            }
        }
    }
}

render_header('Format & Impor Word', 'followups', $user);
?>

<?php if ($error): ?><div class="alert alert-danger"><?= e($error) ?></div><?php endif; ?>
<?php if ($notice): ?><div class="alert alert-success"><?= e($notice) ?></div><?php endif; ?>

<div class="row g-4">
  <div class="col-md-6">
    <div class="card border h-100">
      <div class="card-header bg-white fw-bold">1. Unduh Format Impor Word (.docx)</div>
      <div class="card-body">
        <p class="small text-muted">Unduh format Microsoft Word berisi tabel 5 kolom (No., Aspek, Catatan Kritis, Rencana Perbaikan, Bukti empirik) serta poin 5 (Kesimpulan) dan poin 6 (Prioritas Masalah).</p>
        <a href="import_results.php?download=1" class="btn btn-akar-navy btn-sm">Unduh Format Word (.docx)</a>
      </div>
    </div>
  </div>
  <div class="col-md-6">
    <div class="card border h-100">
      <div class="card-header bg-white fw-bold">2. Impor Berkas Word (.docx)</div>
      <div class="card-body">
        <form method="post" enctype="multipart/form-data" class="d-grid gap-3">
          <?= csrf_field() ?>
          <input type="file" name="word_file" accept=".docx" class="form-control form-control-sm" required>
          <button type="submit" class="btn btn-akar-green btn-sm">Unggah &amp; Impor Word</button>
        </form>
      </div>
    </div>
  </div>
</div>

<?php render_footer(); ?>
