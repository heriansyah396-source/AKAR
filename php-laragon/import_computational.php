<?php
declare(strict_types=1);

require_once __DIR__ . '/includes/auth.php';
require_once __DIR__ . '/includes/csrf.php';
require_once __DIR__ . '/includes/layout.php';

$user = require_login();
$pdo = get_pdo();

$ctStages = [
    'ct_decomposition' => 'Decomposition (memecah masalah)',
    'ct_pattern_recognition' => 'Pattern recognition (mengenal pola)',
    'ct_abstraction' => 'Abstraction (Menyaring informasi yg relevan)',
    'ct_algorithmic_thinking' => 'Algorithmic thinking (Berfikir menggunakan langkah logis)',
];

$reflectionPrompt = 'Bagaimana penerapan tahapan Computational Thinking ini membantu Bapak/Ibu melihat pola masalah kepengawasan secara lebih terstruktur dibandingkan dengan pendekatan yang biasa Anda gunakan selama ini?';

function ct_xml_esc(string $str): string
{
    return htmlspecialchars($str, ENT_XML1 | ENT_QUOTES, 'UTF-8');
}

function ct_docx_cell(string $text, int $widthDxa, string $fill = '', bool $bold = false, string $color = '0F172A'): string
{
    $shd = $fill !== '' ? '<w:shd w:val="clear" w:color="auto" w:fill="' . $fill . '"/>' : '';
    $rPr = '<w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri"/><w:sz w:val="19"/><w:color w:val="' . $color . '"/>' . ($bold ? '<w:b/>' : '') . '</w:rPr>';
    $lines = preg_split("/\r\n|\n|\r/", $text) ?: [''];
    $pXml = '';
    foreach ($lines as $line) {
        $pXml .= '<w:p><w:pPr><w:spacing w:before="40" w:after="40"/></w:pPr><w:r>' . $rPr . '<w:t xml:space="preserve">' . ct_xml_esc($line) . '</w:t></w:r></w:p>';
    }
    return '<w:tc><w:tcPr><w:tcW w:w="' . $widthDxa . '" w:type="dxa"/>' . $shd . '</w:tcPr>' . $pXml . '</w:tc>';
}

function ct_docx_borders(): string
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

function ct_strip_paren(string $val): array
{
    if (preg_match('/^(.*?)\s*\(([^)]+)\)\s*$/', trim($val), $m)) {
        return ['label' => trim($m[1]), 'code' => trim($m[2])];
    }
    return ['label' => trim($val), 'code' => ''];
}

function ct_normalize_date(string $val): string
{
    $t = trim($val);
    if (preg_match('/^\d{4}-\d{2}-\d{2}$/', $t)) {
        return $t;
    }
    if (preg_match('/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/', $t, $m)) {
        return sprintf('%04d-%02d-%02d', (int)$m[3], (int)$m[2], (int)$m[1]);
    }
    return '';
}

function ct_can_read(array $user, array $row): bool
{
    if ($user['role'] === 'pengawas') {
        return true;
    }
    if ($user['role'] === 'kepala_sekolah') {
        return (int)$user['school_id'] === (int)$row['school_id'];
    }
    if ($user['role'] === 'guru') {
        return ((int)$row['teacher_user_id'] === (int)$user['id'])
            || ($row['teacher_email'] !== '' && strtolower((string)$row['teacher_email']) === strtolower((string)$user['email']));
    }
    return false;
}

if (isset($_GET['download'])) {
    if (!class_exists('ZipArchive')) {
        exit('Ekstensi PHP ZipArchive diperlukan untuk membuat dokumen Word (.docx).');
    }

    $analysisId = isset($_GET['id']) ? (int)$_GET['id'] : 0;
    $idVal = '';
    $schoolVal = '';
    $teacherVal = '';
    $dateVal = date('Y-m-d');
    $subjectVal = '';
    $classVal = '';
    $supervisorVal = (string)$user['name'];
    $caseVal = '';
    $decompVal = '';
    $patternVal = '';
    $abstractVal = '';
    $algoVal = '';
    $reflVal = '';

    if ($analysisId > 0) {
        $st = $pdo->prepare(
            'SELECT ca.*, s.npsn, s.name AS school_name, t.nip AS teacher_nip, t.name AS teacher_name,
                    t.user_id AS teacher_user_id, t.email AS teacher_email, u.name AS supervisor_name
             FROM computational_analyses ca
             JOIN schools s ON s.id = ca.school_id
             JOIN teachers t ON t.id = ca.teacher_id
             JOIN users u ON u.id = ca.supervisor_id
             WHERE ca.id = ?'
        );
        $st->execute([$analysisId]);
        $row = $st->fetch();
        if (!$row) {
            http_response_code(404);
            exit('Data analisis tidak ditemukan.');
        }
        if (!ct_can_read($user, $row)) {
            http_response_code(403);
            exit('Akses ditolak.');
        }
        $idVal = (string)$row['id'];
        $schoolVal = $row['school_name'] . (!empty($row['npsn']) ? ' (' . $row['npsn'] . ')' : '');
        $teacherVal = $row['teacher_name'] . (!empty($row['teacher_nip']) ? ' (' . $row['teacher_nip'] . ')' : '');
        $dateVal = (string)$row['session_date'];
        $subjectVal = (string)($row['subject_name'] ?? '');
        $classVal = (string)($row['class_name'] ?? '');
        $supervisorVal = (string)($row['supervisor_name'] ?? $user['name']);
        $caseVal = (string)($row['supervision_case'] ?? '');
        $decompVal = (string)($row['ct_decomposition'] ?? '');
        $patternVal = (string)($row['ct_pattern_recognition'] ?? '');
        $abstractVal = (string)($row['ct_abstraction'] ?? '');
        $algoVal = (string)($row['ct_algorithmic_thinking'] ?? '');
        $reflVal = (string)($row['reflection'] ?? '');
    }

    $idRowsXml = '';
    foreach ([
        ['ID Analisis', $idVal !== '' ? $idVal : '(Kosongkan jika baru)'],
        ['Sekolah / NPSN', $schoolVal],
        ['Nama Guru / NIP', $teacherVal],
        ['Tanggal Sesi (YYYY-MM-DD)', $dateVal],
        ['Mata Pelajaran', $subjectVal],
        ['Kelas', $classVal],
        ['Pengawas / Observer', $supervisorVal],
    ] as [$lbl, $val]) {
        $idRowsXml .= '<w:tr>' . ct_docx_cell($lbl, 3400, 'F1F5F9', true, '0F2942') . ct_docx_cell($val, 6800) . '</w:tr>';
    }

    $ctRowsXml = '<w:tr><w:trPr><w:tblHeader/></w:trPr>'
        . ct_docx_cell('Tahapan', 3600, '0F2942', true, 'FFFFFF')
        . ct_docx_cell('Deskripsi Kegiatan', 6600, '0F2942', true, 'FFFFFF')
        . '</w:tr>';
    foreach ([
        ['Decomposition (memecah masalah)', $decompVal],
        ['Pattern recognition (mengenal pola)', $patternVal],
        ['Abstraction (Menyaring informasi yg relevan)', $abstractVal],
        ['Algorithmic thinking (Berfikir menggunakan langkah logis)', $algoVal],
    ] as [$lbl, $val]) {
        $ctRowsXml .= '<w:tr>' . ct_docx_cell($lbl, 3600, 'F8FAFC', true, '0F2942') . ct_docx_cell($val, 6600) . '</w:tr>';
    }

    $docXml = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
        . '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>'
        . '<w:p><w:pPr><w:jc w:val="center"/></w:pPr><w:r><w:rPr><w:b/><w:sz w:val="22"/><w:color w:val="0F2942"/></w:rPr><w:t>ANALISIS PEMECAHAN MASALAH MENGGUNAKAN KETERAMPILAN KOMPUTASIONAL GURU DI KELAS — AKAR</w:t></w:r></w:p>'
        . '<w:p><w:pPr><w:jc w:val="center"/><w:spacing w:after="180"/></w:pPr><w:r><w:rPr><w:i/><w:sz w:val="18"/><w:color w:val="15803D"/></w:rPr><w:t>Menguatkan Akar Pembelajaran, Menumbuhkan Dampak pada Murid</w:t></w:r></w:p>'
        . '<w:tbl><w:tblPr><w:tblW w:w="10200" w:type="dxa"/>' . ct_docx_borders() . '</w:tblPr>' . $idRowsXml . '</w:tbl>'
        . '<w:p><w:pPr><w:spacing w:before="220" w:after="80"/></w:pPr><w:r><w:rPr><w:b/><w:sz w:val="21"/><w:color w:val="0F2942"/></w:rPr><w:t>1. Telaah Kasus Kepengawasan</w:t></w:r></w:p>'
        . '<w:tbl><w:tblPr><w:tblW w:w="10200" w:type="dxa"/>' . ct_docx_borders() . '</w:tblPr><w:tr>' . ct_docx_cell($caseVal !== '' ? $caseVal : "\n", 10200) . '</w:tr></w:tbl>'
        . '<w:p><w:pPr><w:spacing w:before="220" w:after="80"/></w:pPr><w:r><w:rPr><w:b/><w:sz w:val="20"/><w:color w:val="0F2942"/></w:rPr><w:t>2. Berdasarkan kasus tersebut, rancanglah pemecahan masalah yang bisa dilakukan menggunakan tahapan berpikir komputasional (decomposition, pattern recognition, abstraction, dan algorithmic thinking).</w:t></w:r></w:p>'
        . '<w:tbl><w:tblPr><w:tblW w:w="10200" w:type="dxa"/>' . ct_docx_borders() . '</w:tblPr>' . $ctRowsXml . '</w:tbl>'
        . '<w:p><w:pPr><w:spacing w:before="220" w:after="60"/></w:pPr><w:r><w:rPr><w:b/><w:sz w:val="21"/><w:color w:val="0F2942"/></w:rPr><w:t>F. Refleksi</w:t></w:r></w:p>'
        . '<w:p><w:pPr><w:spacing w:after="100"/></w:pPr><w:r><w:rPr><w:i/><w:sz w:val="19"/><w:color w:val="334155"/></w:rPr><w:t>' . ct_xml_esc($reflectionPrompt) . '</w:t></w:r></w:p>'
        . '<w:tbl><w:tblPr><w:tblW w:w="10200" w:type="dxa"/>' . ct_docx_borders() . '</w:tblPr><w:tr>' . ct_docx_cell($reflVal !== '' ? $reflVal : "\n", 10200) . '</w:tr></w:tbl>'
        . '<w:p><w:pPr><w:jc w:val="center"/><w:spacing w:before="240" w:after="40"/></w:pPr><w:r><w:rPr><w:i/><w:sz w:val="16"/><w:color w:val="64748B"/></w:rPr><w:t>AKAR (Aktif, Kontekstual, Aplikatif, dan Reflektif) · Dikembangkan oleh Heriansyah, S.Si., S.Pd., M.Pd.</w:t></w:r></w:p>'
        . '<w:sectPr><w:pgMar w:top="720" w:right="720" w:bottom="720" w:left="720"/></w:sectPr>'
        . '</w:body></w:document>';

    $tmp = tempnam(sys_get_temp_dir(), 'akar_ct_docx_');
    $zip = new ZipArchive();
    $zip->open($tmp, ZipArchive::OVERWRITE);
    $zip->addFromString('[Content_Types].xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>');
    $zip->addFromString('_rels/.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>');
    $zip->addFromString('word/document.xml', $docXml);
    $zip->close();

    $fname = $analysisId > 0 ? "format-impor-analisis-komputasional-{$analysisId}.docx" : 'format-impor-analisis-komputasional-akar.docx';
    header('Content-Type: application/vnd.openxmlformats-officedocument.wordprocessingml.document');
    header('Content-Disposition: attachment; filename="' . $fname . '"');
    readfile($tmp);
    unlink($tmp);
    exit;
}

$error = '';
$notice = '';
$importedId = 0;

if ($_SERVER['REQUEST_METHOD'] === 'POST' && in_array($user['role'], ['pengawas', 'kepala_sekolah'], true)) {
    verify_csrf_or_abort();

    if (empty($_FILES['word_file']['tmp_name']) || !is_uploaded_file($_FILES['word_file']['tmp_name'])) {
        $error = 'Pilih berkas Microsoft Word (.docx) terlebih dahulu.';
    } elseif ((int)($_FILES['word_file']['size'] ?? 0) > 10 * 1024 * 1024) {
        $error = 'Ukuran berkas maksimal 10 MB.';
    } else {
        $ext = strtolower(pathinfo((string)$_FILES['word_file']['name'], PATHINFO_EXTENSION));
        if ($ext !== 'docx') {
            $error = 'Format berkas impor harus berupa Microsoft Word (.docx).';
        } else {
            $zip = new ZipArchive();
            if ($zip->open($_FILES['word_file']['tmp_name']) !== true) {
                $error = 'Gagal membuka berkas .docx.';
            } else {
                $xml = $zip->getFromName('word/document.xml');
                $zip->close();
                if ($xml === false) {
                    $error = 'Berkas .docx tidak valid.';
                } else {
                    $dom = new DOMDocument();
                    libxml_use_internal_errors(true);
                    $loaded = $dom->loadXML($xml, LIBXML_NONET | LIBXML_NOERROR | LIBXML_NOWARNING);
                    libxml_clear_errors();
                    if (!$loaded) {
                        $error = 'Isi XML dokumen Word tidak valid.';
                    } else {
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
                                        if ($t !== '') {
                                            $pTexts[] = $t;
                                        }
                                    }
                                    $cells[] = implode("\n", $pTexts);
                                }
                                if (!empty($cells)) {
                                    $rows[] = $cells;
                                }
                            }
                            if (!empty($rows)) {
                                $tables[] = $rows;
                            }
                        }

                        $ctIdx = null;
                        $idIdx = null;
                        $singleBoxes = [];
                        foreach ($tables as $idx => $tbl) {
                            if ($ctIdx === null && count($tbl) >= 2 && count($tbl[0]) >= 2 && stripos($tbl[0][0], 'tahapan') !== false) {
                                $ctIdx = $idx;
                            } elseif ($idIdx === null && count($tbl) >= 2 && count($tbl[0]) >= 2 && stripos($tbl[0][0], 'id analisis') !== false) {
                                $idIdx = $idx;
                            } elseif (count($tbl) === 1 && count($tbl[0]) === 1) {
                                $singleBoxes[] = trim($tbl[0][0]);
                            }
                        }

                        if ($ctIdx === null) {
                            $error = 'Tabel Tahapan Berpikir Komputasional tidak ditemukan dalam berkas Word.';
                        } else {
                            $idMap = [];
                            if ($idIdx !== null) {
                                foreach ($tables[$idIdx] as $r) {
                                    if (count($r) >= 2) {
                                        $idMap[strtolower($r[0])] = trim($r[1]);
                                    }
                                }
                            }
                            $getIdField = static function (string $prefix) use ($idMap): string {
                                foreach ($idMap as $k => $v) {
                                    if (str_contains($k, $prefix)) {
                                        return $v;
                                    }
                                }
                                return '';
                            };

                            $rawId = $getIdField('id analisis');
                            $parsedId = ctype_digit($rawId) ? (int)$rawId : 0;
                            $schoolField = ct_strip_paren($getIdField('sekolah'));
                            $teacherField = ct_strip_paren($getIdField('guru'));
                            $sessionDate = ct_normalize_date($getIdField('tanggal')) ?: date('Y-m-d');
                            $subjectName = $getIdField('mata pelajaran');
                            $className = $getIdField('kelas');

                            $ctTable = $tables[$ctIdx];
                            $getCt = static function (string $needle) use ($ctTable): string {
                                foreach ($ctTable as $r) {
                                    if (str_contains(strtolower($r[0] ?? ''), $needle)) {
                                        return trim((string)($r[1] ?? ''));
                                    }
                                }
                                return '';
                            };
                            $decomp = $getCt('decomposition');
                            $pattern = $getCt('pattern');
                            $abstract = $getCt('abstraction');
                            $algo = $getCt('algorithmic');
                            $caseText = $singleBoxes[0] ?? '';
                            $reflText = $singleBoxes[1] ?? '';

                            $pdo->beginTransaction();
                            try {
                                if ($parsedId > 0) {
                                    $stEx = $pdo->prepare('SELECT * FROM computational_analyses WHERE id = ?');
                                    $stEx->execute([$parsedId]);
                                    $existing = $stEx->fetch();
                                    if (!$existing) {
                                        throw new RuntimeException("ID Analisis $parsedId tidak ditemukan.");
                                    }
                                    if ($user['role'] === 'kepala_sekolah' && (int)$existing['school_id'] !== (int)$user['school_id']) {
                                        throw new RuntimeException('Akses ditolak untuk sekolah lain.');
                                    }

                                    $pdo->prepare(
                                        'UPDATE computational_analyses SET
                                            session_date = ?, subject_name = ?, class_name = ?,
                                            supervision_case = ?, ct_decomposition = ?, ct_pattern_recognition = ?,
                                            ct_abstraction = ?, ct_algorithmic_thinking = ?, reflection = ?
                                         WHERE id = ?'
                                    )->execute([
                                        $sessionDate ?: (string)$existing['session_date'],
                                        $subjectName !== '' ? $subjectName : (string)$existing['subject_name'],
                                        $className !== '' ? $className : (string)$existing['class_name'],
                                        $caseText !== '' ? $caseText : (string)$existing['supervision_case'],
                                        $decomp !== '' ? $decomp : (string)$existing['ct_decomposition'],
                                        $pattern !== '' ? $pattern : (string)$existing['ct_pattern_recognition'],
                                        $abstract !== '' ? $abstract : (string)$existing['ct_abstraction'],
                                        $algo !== '' ? $algo : (string)$existing['ct_algorithmic_thinking'],
                                        $reflText !== '' ? $reflText : (string)$existing['reflection'],
                                        $parsedId,
                                    ]);
                                    $importedId = $parsedId;
                                    $notice = "Impor dokumen Word berhasil: analisis #{$parsedId} diperbarui.";
                                } else {
                                    $resolvedSchoolId = 0;
                                    if ($user['role'] === 'kepala_sekolah') {
                                        $resolvedSchoolId = (int)$user['school_id'];
                                    } else {
                                        $sRow = null;
                                        if ($schoolField['code'] !== '') {
                                            $stS = $pdo->prepare('SELECT id FROM schools WHERE npsn = ? LIMIT 1');
                                            $stS->execute([$schoolField['code']]);
                                            $sRow = $stS->fetch();
                                        }
                                        if (!$sRow && $schoolField['label'] !== '') {
                                            $stS = $pdo->prepare('SELECT id FROM schools WHERE LOWER(name) = LOWER(?) LIMIT 1');
                                            $stS->execute([$schoolField['label']]);
                                            $sRow = $stS->fetch();
                                        }
                                        if (!$sRow) {
                                            throw new RuntimeException('Sekolah tidak ditemukan. Pastikan Nama atau NPSN sesuai data AKAR.');
                                        }
                                        $resolvedSchoolId = (int)$sRow['id'];
                                    }

                                    $tRow = null;
                                    if ($teacherField['code'] !== '') {
                                        $stT = $pdo->prepare('SELECT id, subject, grade_level FROM teachers WHERE school_id = ? AND nip = ? LIMIT 1');
                                        $stT->execute([$resolvedSchoolId, $teacherField['code']]);
                                        $tRow = $stT->fetch();
                                    }
                                    if (!$tRow && $teacherField['label'] !== '') {
                                        $stT = $pdo->prepare('SELECT id, subject, grade_level FROM teachers WHERE school_id = ? AND LOWER(name) = LOWER(?) LIMIT 1');
                                        $stT->execute([$resolvedSchoolId, $teacherField['label']]);
                                        $tRow = $stT->fetch();
                                    }
                                    if (!$tRow) {
                                        throw new RuntimeException('Guru tidak ditemukan di sekolah tersebut.');
                                    }

                                    $pdo->prepare(
                                        'INSERT INTO computational_analyses (
                                            school_id, teacher_id, supervisor_id, session_date, subject_name, class_name,
                                            supervision_case, ct_decomposition, ct_pattern_recognition, ct_abstraction,
                                            ct_algorithmic_thinking, reflection
                                         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
                                    )->execute([
                                        $resolvedSchoolId,
                                        (int)$tRow['id'],
                                        (int)$user['id'],
                                        $sessionDate,
                                        $subjectName !== '' ? $subjectName : (string)($tRow['subject'] ?? ''),
                                        $className !== '' ? $className : (string)($tRow['grade_level'] ?? ''),
                                        $caseText,
                                        $decomp,
                                        $pattern,
                                        $abstract,
                                        $algo,
                                        $reflText,
                                    ]);
                                    $importedId = (int)$pdo->lastInsertId();
                                    $notice = "Impor dokumen Word berhasil: analisis baru (#{$importedId}) dibuat.";
                                }
                                $pdo->commit();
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

$presetId = isset($_GET['id']) ? (int)$_GET['id'] : 0;
render_header('Format & Impor Word Analisis Komputasional', 'computational', $user);
?>

<div class="d-flex justify-content-between align-items-center mb-3">
  <div>
    <h5 class="fw-bold mb-0" style="color: var(--akar-navy);">Format &amp; Impor Word — Analisis Komputasional</h5>
    <div class="small text-muted">Unduh format Word (.docx) atau impor kembali hasil Telaah Kasus, 4 Tahapan Computational Thinking, dan F. Refleksi.</div>
  </div>
  <a href="computational_analyses.php<?= $presetId > 0 ? '?view=' . $presetId : '' ?>" class="btn btn-outline-secondary btn-sm">Kembali</a>
</div>

<?php if ($error): ?><div class="alert alert-danger"><?= e($error) ?></div><?php endif; ?>
<?php if ($notice): ?>
  <div class="alert alert-success d-flex justify-content-between align-items-center">
    <span><?= e($notice) ?></span>
    <?php if ($importedId > 0): ?>
      <a href="computational_analyses.php?view=<?= $importedId ?>" class="btn btn-sm btn-success">Buka Detail</a>
    <?php endif; ?>
  </div>
<?php endif; ?>

<div class="row g-4">
  <div class="col-md-6">
    <div class="card border h-100">
      <div class="card-header bg-white fw-bold">1. Unduh Format Impor Word (.docx)</div>
      <div class="card-body d-flex flex-column justify-content-between gap-3">
        <p class="small text-muted mb-0">Dokumen Word memuat Identitas Sesi, 1. Telaah Kasus Kepengawasan, tabel 2 kolom Tahapan Berpikir Komputasional (Decomposition, Pattern recognition, Abstraction, Algorithmic thinking), dan F. Refleksi.</p>
        <div>
          <a href="import_computational.php?download=1<?= $presetId > 0 ? '&id=' . $presetId : '' ?>" class="btn btn-akar-navy btn-sm">Unduh Format Word (.docx)</a>
        </div>
      </div>
    </div>
  </div>
  <?php if (in_array($user['role'], ['pengawas', 'kepala_sekolah'], true)): ?>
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
  <?php endif; ?>
</div>

<?php render_footer(); ?>
