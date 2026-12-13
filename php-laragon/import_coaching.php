<?php
declare(strict_types=1);

require_once __DIR__ . '/includes/auth.php';
require_once __DIR__ . '/includes/csrf.php';
require_once __DIR__ . '/includes/layout.php';

$user = require_login();
$pdo = get_pdo();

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

function c_xml_esc(string $str): string
{
    return htmlspecialchars($str, ENT_XML1 | ENT_QUOTES, 'UTF-8');
}

function c_docx_cell(string $text, int $widthDxa, string $fill = '', bool $bold = false, string $color = '0F172A', bool $center = false): string
{
    $shd = $fill !== '' ? '<w:shd w:val="clear" w:color="auto" w:fill="' . $fill . '"/>' : '';
    $jc = $center ? '<w:jc w:val="center"/>' : '';
    $rPr = '<w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri"/><w:sz w:val="19"/><w:color w:val="' . $color . '"/>' . ($bold ? '<w:b/>' : '') . '</w:rPr>';
    $lines = preg_split("/\r\n|\n|\r/", $text);
    if (!$lines) {
        $lines = [''];
    }
    $pXml = '';
    foreach ($lines as $line) {
        $pXml .= '<w:p><w:pPr>' . $jc . '<w:spacing w:before="40" w:after="40"/></w:pPr><w:r>' . $rPr . '<w:t xml:space="preserve">' . c_xml_esc($line) . '</w:t></w:r></w:p>';
    }
    return '<w:tc><w:tcPr><w:tcW w:w="' . $widthDxa . '" w:type="dxa"/>' . $shd . '</w:tcPr>' . $pXml . '</w:tc>';
}

function c_docx_table_borders(): string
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

function c_strip_paren_code(string $val): array
{
    if (preg_match('/^(.*?)\s*\(([^)]+)\)\s*$/', trim($val), $m)) {
        return ['label' => trim($m[1]), 'code' => trim($m[2])];
    }
    return ['label' => trim($val), 'code' => ''];
}

function c_normalize_date(string $val): string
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

function c_can_read(array $user, array $row): bool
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

    $coachingId = isset($_GET['id']) ? (int)$_GET['id'] : 0;
    $idVal = '';
    $schoolVal = '';
    $teacherVal = $user['role'] === 'guru' ? (string)$user['name'] : '';
    $dateVal = date('Y-m-d');
    $subjectVal = '';
    $topicVal = '';
    $supervisorVal = (string)$user['name'];

    $task1Rows = [];
    foreach ($task1Defs as $k => $lbl) {
        $task1Rows[$k] = [
            'aspect_key' => $k,
            'aspect_label' => $lbl,
            'found_condition' => '',
            'expected_condition' => '',
            'gap' => '',
        ];
    }

    $coachingOpening = '';
    $coachingEvidenceProbe = '';
    $coachingGapProbe = '';
    $coachingAlternatives = '';

    $planPriority = '';
    $planAgreedSteps = '';
    $planSupportNeeded = '';
    $planSuccessIndicators = '';
    $planEvidenceToCollect = '';
    $planNextDate = '';

    $products = [];
    foreach ($productDefs as $k => $lbl) {
        $products[$k] = ['key' => $k, 'label' => $lbl, 'completed' => false, 'notes' => ''];
    }
    $individualReflection = '';

    if ($coachingId > 0) {
        $st = $pdo->prepare(
            'SELECT c.*, s.npsn, s.name AS school_name, t.nip AS teacher_nip, t.name AS teacher_name,
                    t.user_id AS teacher_user_id, t.email AS teacher_email, u.name AS supervisor_name
             FROM coaching_reflections c
             JOIN schools s ON s.id = c.school_id
             JOIN teachers t ON t.id = c.teacher_id
             JOIN users u ON u.id = c.supervisor_id
             WHERE c.id = ?'
        );
        $st->execute([$coachingId]);
        $row = $st->fetch();
        if (!$row) {
            http_response_code(404);
            exit('Data pembinaan dan refleksi tidak ditemukan.');
        }
        if (!c_can_read($user, $row)) {
            http_response_code(403);
            exit('Anda tidak berwenang mengunduh format pembinaan ini.');
        }

        $idVal = (string)$row['id'];
        $schoolVal = $row['school_name'] . (!empty($row['npsn']) ? ' (' . $row['npsn'] . ')' : '');
        $teacherVal = $row['teacher_name'] . (!empty($row['teacher_nip']) ? ' (' . $row['teacher_nip'] . ')' : '');
        $dateVal = (string)$row['session_date'];
        $subjectVal = (string)($row['subject_name'] ?? '');
        $topicVal = (string)($row['topic'] ?? '');
        $supervisorVal = (string)($row['supervisor_name'] ?? $user['name']);

        $decodedT1 = json_decode((string)$row['task1_rows_json'], true);
        if (is_array($decodedT1)) {
            foreach ($decodedT1 as $item) {
                $k = $item['aspect_key'] ?? '';
                if (isset($task1Rows[$k])) {
                    $task1Rows[$k]['found_condition'] = (string)($item['found_condition'] ?? '');
                    $task1Rows[$k]['expected_condition'] = (string)($item['expected_condition'] ?? '');
                    $task1Rows[$k]['gap'] = (string)($item['gap'] ?? '');
                }
            }
        }

        $coachingOpening = (string)($row['coaching_opening'] ?? '');
        $coachingEvidenceProbe = (string)($row['coaching_evidence_probe'] ?? '');
        $coachingGapProbe = (string)($row['coaching_gap_probe'] ?? '');
        $coachingAlternatives = (string)($row['coaching_alternatives'] ?? '');

        $planPriority = (string)($row['plan_priority'] ?? '');
        $planAgreedSteps = (string)($row['plan_agreed_steps'] ?? '');
        $planSupportNeeded = (string)($row['plan_support_needed'] ?? '');
        $planSuccessIndicators = (string)($row['plan_success_indicators'] ?? '');
        $planEvidenceToCollect = (string)($row['plan_evidence_to_collect'] ?? '');
        $planNextDate = (string)($row['plan_next_monitoring_date'] ?? '');

        $decodedProds = json_decode((string)$row['products_json'], true);
        if (is_array($decodedProds)) {
            foreach ($decodedProds as $p) {
                $k = $p['key'] ?? '';
                if (isset($products[$k])) {
                    $products[$k]['completed'] = !empty($p['completed']);
                    $products[$k]['notes'] = (string)($p['notes'] ?? '');
                }
            }
        }
        $individualReflection = (string)($row['individual_reflection'] ?? '');
    } else {
        if ($user['role'] === 'kepala_sekolah' && !empty($user['school_id'])) {
            $stS = $pdo->prepare('SELECT name, npsn FROM schools WHERE id = ?');
            $stS->execute([(int)$user['school_id']]);
            if ($sRow = $stS->fetch()) {
                $schoolVal = $sRow['name'] . (!empty($sRow['npsn']) ? ' (' . $sRow['npsn'] . ')' : '');
            }
        } elseif ($user['role'] === 'guru') {
            $stG = $pdo->prepare(
                'SELECT t.name, t.nip, s.name AS school_name, s.npsn
                 FROM teachers t JOIN schools s ON s.id = t.school_id
                 WHERE t.user_id = ? OR LOWER(t.email) = ? LIMIT 1'
            );
            $stG->execute([(int)$user['id'], strtolower((string)$user['email'])]);
            if ($gRow = $stG->fetch()) {
                $schoolVal = $gRow['school_name'] . (!empty($gRow['npsn']) ? ' (' . $gRow['npsn'] . ')' : '');
                $teacherVal = $gRow['name'] . (!empty($gRow['nip']) ? ' (' . $gRow['nip'] . ')' : '');
            }
        }
    }

    $idRowsXml = '';
    foreach ([
        ['ID Pembinaan', $idVal !== '' ? $idVal : '(Kosongkan jika baru)'],
        ['Sekolah / NPSN', $schoolVal],
        ['Nama Guru / NIP', $teacherVal],
        ['Tanggal Sesi (YYYY-MM-DD)', $dateVal],
        ['Mata Pelajaran', $subjectVal],
        ['Topik Pembelajaran', $topicVal],
        ['Pengawas / Observer', $supervisorVal],
    ] as [$lbl, $val]) {
        $idRowsXml .= '<w:tr>' . c_docx_cell($lbl, 3400, 'F1F5F9', true, '0F2942') . c_docx_cell($val, 6800) . '</w:tr>';
    }

    $t1Xml = '<w:tr><w:trPr><w:tblHeader/></w:trPr>'
        . c_docx_cell('Aspek yang diamati', 2450, '0F2942', true, 'FFFFFF')
        . c_docx_cell('Kondisi yang ditemukan', 2650, '0F2942', true, 'FFFFFF')
        . c_docx_cell('Kondisi Yang diharapkan', 2650, '0F2942', true, 'FFFFFF')
        . c_docx_cell('Kesenjangan', 2450, '0F2942', true, 'FFFFFF')
        . '</w:tr>';
    foreach ($task1Rows as $r) {
        $t1Xml .= '<w:tr>'
            . c_docx_cell($r['aspect_label'], 2450, 'F8FAFC', true, '0F2942')
            . c_docx_cell($r['found_condition'], 2650)
            . c_docx_cell($r['expected_condition'], 2650)
            . c_docx_cell($r['gap'], 2450)
            . '</w:tr>';
    }

    $t2Xml = '<w:tr><w:trPr><w:tblHeader/></w:trPr>'
        . c_docx_cell('Pertanyaan Reflektif Pembinaan', 4200, '0F2942', true, 'FFFFFF')
        . c_docx_cell('Rumusan Pertanyaan / Catatan Dialog', 6000, '0F2942', true, 'FFFFFF')
        . '</w:tr>';
    foreach ([
        ['1. Pertanyaan pembuka untuk membangun dialog:', $coachingOpening],
        ['2. Pertanyaan untuk menggali bukti pemahaman murid:', $coachingEvidenceProbe],
        ['3. Pertanyaan untuk membantu guru menemukan kesenjangan:', $coachingGapProbe],
        ['4. Alternatif perbaikan yang dapat didiskusikan bersama:', $coachingAlternatives],
    ] as [$lbl, $val]) {
        $t2Xml .= '<w:tr>' . c_docx_cell($lbl, 4200, 'F8FAFC', true, '0F2942') . c_docx_cell($val, 6000) . '</w:tr>';
    }

    $t3Xml = '<w:tr><w:trPr><w:tblHeader/></w:trPr>'
        . c_docx_cell('Komponen', 3400, '0F2942', true, 'FFFFFF')
        . c_docx_cell('Rencana kelompok', 6800, '0F2942', true, 'FFFFFF')
        . '</w:tr>';
    foreach ([
        ['Prioritas perbaikan', $planPriority],
        ['Langkah yang disepakati bersama guru', $planAgreedSteps],
        ['Dukungan yang diperlukan', $planSupportNeeded],
        ['Indikator keberhasilan', $planSuccessIndicators],
        ['Bukti perubahan yang akan dikumpulkan', $planEvidenceToCollect],
        ['Waktu pemantauan berikutnya', $planNextDate],
    ] as [$lbl, $val]) {
        $t3Xml .= '<w:tr>' . c_docx_cell($lbl, 3400, 'F8FAFC', true, '0F2942') . c_docx_cell($val, 6800) . '</w:tr>';
    }

    $prodXml = '<w:tr><w:trPr><w:tblHeader/></w:trPr>'
        . c_docx_cell('Status (Selesai/Proses)', 2000, '0F2942', true, 'FFFFFF')
        . c_docx_cell('Produk yang Dihasilkan', 4300, '0F2942', true, 'FFFFFF')
        . c_docx_cell('Keterangan / Ringkasan', 3900, '0F2942', true, 'FFFFFF')
        . '</w:tr>';
    foreach ($products as $p) {
        $prodXml .= '<w:tr>'
            . c_docx_cell($p['completed'] ? 'Selesai' : 'Proses', 2000)
            . c_docx_cell($p['label'], 4300, 'F8FAFC', true, '0F2942')
            . c_docx_cell($p['notes'], 3900)
            . '</w:tr>';
    }

    $docXml = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
        . '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>'
        . '<w:p><w:pPr><w:jc w:val="center"/></w:pPr><w:r><w:rPr><w:b/><w:sz w:val="24"/><w:color w:val="0F2942"/></w:rPr><w:t>PEMBINAAN, RENCANA TINDAK LANJUT &amp; REFLEKSI PENGAWAS — AKAR</w:t></w:r></w:p>'
        . '<w:p><w:pPr><w:jc w:val="center"/><w:spacing w:after="180"/></w:pPr><w:r><w:rPr><w:i/><w:sz w:val="18"/><w:color w:val="15803D"/></w:rPr><w:t>Menguatkan Akar Pembelajaran, Menumbuhkan Dampak pada Murid</w:t></w:r></w:p>'
        . '<w:tbl><w:tblPr><w:tblW w:w="10200" w:type="dxa"/>' . c_docx_table_borders() . '</w:tblPr>' . $idRowsXml . '</w:tbl>'
        . '<w:p><w:pPr><w:spacing w:before="220" w:after="60"/></w:pPr><w:r><w:rPr><w:b/><w:sz w:val="22"/><w:color w:val="0F2942"/></w:rPr><w:t>Tugas 1. Pemantauan dan Penilaian</w:t></w:r></w:p>'
        . '<w:p><w:pPr><w:spacing w:after="100"/></w:pPr><w:r><w:rPr><w:sz w:val="19"/><w:color w:val="475569"/></w:rPr><w:t>Identifikasilah kondisi pembelajaran berdasarkan informasi yang tersedia.</w:t></w:r></w:p>'
        . '<w:tbl><w:tblPr><w:tblW w:w="10200" w:type="dxa"/>' . c_docx_table_borders() . '</w:tblPr>' . $t1Xml . '</w:tbl>'
        . '<w:p><w:pPr><w:spacing w:before="220" w:after="60"/></w:pPr><w:r><w:rPr><w:b/><w:sz w:val="22"/><w:color w:val="0F2942"/></w:rPr><w:t>Tugas 2. Pembinaan</w:t></w:r></w:p>'
        . '<w:p><w:pPr><w:spacing w:after="100"/></w:pPr><w:r><w:rPr><w:sz w:val="19"/><w:color w:val="475569"/></w:rPr><w:t>Rancanglah pertanyaan reflektif untuk membantu guru mengevaluasi pembelajarannya.</w:t></w:r></w:p>'
        . '<w:tbl><w:tblPr><w:tblW w:w="10200" w:type="dxa"/>' . c_docx_table_borders() . '</w:tblPr>' . $t2Xml . '</w:tbl>'
        . '<w:p><w:pPr><w:spacing w:before="220" w:after="100"/></w:pPr><w:r><w:rPr><w:b/><w:sz w:val="22"/><w:color w:val="0F2942"/></w:rPr><w:t>Tugas 3. Rencana Tindak Lanjut</w:t></w:r></w:p>'
        . '<w:tbl><w:tblPr><w:tblW w:w="10200" w:type="dxa"/>' . c_docx_table_borders() . '</w:tblPr>' . $t3Xml . '</w:tbl>'
        . '<w:p><w:pPr><w:spacing w:before="220" w:after="100"/></w:pPr><w:r><w:rPr><w:b/><w:sz w:val="22"/><w:color w:val="0F2942"/></w:rPr><w:t>E. Produk yang Dihasilkan</w:t></w:r></w:p>'
        . '<w:tbl><w:tblPr><w:tblW w:w="10200" w:type="dxa"/>' . c_docx_table_borders() . '</w:tblPr>' . $prodXml . '</w:tbl>'
        . '<w:p><w:pPr><w:spacing w:before="220" w:after="60"/></w:pPr><w:r><w:rPr><w:b/><w:sz w:val="22"/><w:color w:val="0F2942"/></w:rPr><w:t>F. Refleksi Individu</w:t></w:r></w:p>'
        . '<w:p><w:pPr><w:spacing w:after="100"/></w:pPr><w:r><w:rPr><w:i/><w:sz w:val="19"/><w:color w:val="334155"/></w:rPr><w:t>Bagaimana pengawas sekolah memastikan bahwa suasana pembelajaran yang dilakukan guru selain menggembirakan juga mendorong murid memahami, mengaplikasi, dan merefleksi proses belajarnya?</w:t></w:r></w:p>'
        . '<w:tbl><w:tblPr><w:tblW w:w="10200" w:type="dxa"/>' . c_docx_table_borders() . '</w:tblPr><w:tr>' . c_docx_cell($individualReflection !== '' ? $individualReflection : "\n", 10200) . '</w:tr></w:tbl>'
        . '<w:p><w:pPr><w:jc w:val="center"/><w:spacing w:before="240" w:after="40"/></w:pPr><w:r><w:rPr><w:i/><w:sz w:val="16"/><w:color w:val="64748B"/></w:rPr><w:t>AKAR (Aktif, Kontekstual, Aplikatif, dan Reflektif) · Dikembangkan oleh Heriansyah, S.Si., S.Pd., M.Pd.</w:t></w:r></w:p>'
        . '<w:sectPr><w:pgMar w:top="720" w:right="720" w:bottom="720" w:left="720"/></w:sectPr>'
        . '</w:body></w:document>';

    $tmp = tempnam(sys_get_temp_dir(), 'akar_coaching_docx_');
    $zip = new ZipArchive();
    $zip->open($tmp, ZipArchive::OVERWRITE);
    $zip->addFromString('[Content_Types].xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>');
    $zip->addFromString('_rels/.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>');
    $zip->addFromString('word/document.xml', $docXml);
    $zip->close();

    $fname = $coachingId > 0 ? "format-impor-pembinaan-{$coachingId}.docx" : 'format-impor-pembinaan-refleksi-akar.docx';
    header('Content-Type: application/vnd.openxmlformats-officedocument.wordprocessingml.document');
    header('Content-Disposition: attachment; filename="' . $fname . '"');
    readfile($tmp);
    unlink($tmp);
    exit;
}

$error = '';
$notice = '';
$importedId = 0;

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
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
                    $error = 'Berkas .docx tidak valid (word/document.xml tidak ditemukan).';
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

                        $task1Idx = null;
                        $idIdx = null;
                        $task2Idx = null;
                        $task3Idx = null;
                        $prodIdx = null;
                        $boxIdx = null;

                        foreach ($tables as $idx => $tbl) {
                            if ($task1Idx === null && count($tbl) >= 2 && count($tbl[0]) >= 4
                                && stripos($tbl[0][0], 'aspek') !== false && stripos($tbl[0][1], 'ditemukan') !== false) {
                                $task1Idx = $idx;
                                continue;
                            }
                            if ($idIdx === null) {
                                foreach ($tbl as $r) {
                                    if (count($r) >= 2 && stripos($r[0], 'id pembinaan') !== false) {
                                        $idIdx = $idx;
                                        break;
                                    }
                                }
                                if ($idIdx === $idx) {
                                    continue;
                                }
                            }
                            if ($task2Idx === null && count($tbl) >= 2 && count($tbl[0]) >= 2) {
                                foreach ($tbl as $r) {
                                    if (stripos($r[0], 'pertanyaan pembuka') !== false) {
                                        $task2Idx = $idx;
                                        break;
                                    }
                                }
                                if ($task2Idx === $idx) {
                                    continue;
                                }
                            }
                            if ($task3Idx === null && count($tbl) >= 2 && count($tbl[0]) >= 2) {
                                foreach ($tbl as $r) {
                                    if (stripos($r[0], 'prioritas perbaikan') !== false) {
                                        $task3Idx = $idx;
                                        break;
                                    }
                                }
                                if ($task3Idx === $idx) {
                                    continue;
                                }
                            }
                            if ($prodIdx === null && count($tbl) >= 2 && count($tbl[0]) >= 3 && stripos($tbl[0][1], 'produk') !== false) {
                                $prodIdx = $idx;
                                continue;
                            }
                            if ($boxIdx === null && count($tbl) === 1 && count($tbl[0]) === 1) {
                                $boxIdx = $idx;
                            }
                        }

                        if ($task1Idx === null) {
                            $error = 'Tabel Tugas 1 (Aspek yang diamati) tidak ditemukan dalam berkas Word. Gunakan Format Impor Word resmi dari menu Pembinaan & Refleksi.';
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

                            $rawId = $getIdField('id pembinaan');
                            $parsedId = ctype_digit($rawId) ? (int)$rawId : 0;
                            $schoolField = c_strip_paren_code($getIdField('sekolah'));
                            $teacherField = c_strip_paren_code($getIdField('guru'));
                            $sessionDate = c_normalize_date($getIdField('tanggal')) ?: date('Y-m-d');
                            $subjectName = $getIdField('mata pelajaran');
                            $topic = $getIdField('topik');

                            $task1Table = $tables[$task1Idx];
                            $parsedTask1 = [];
                            $defKeys = array_keys($task1Defs);
                            foreach ($defKeys as $idx => $key) {
                                $lbl = $task1Defs[$key];
                                $matched = null;
                                $needle = strtolower(substr($lbl, 0, 14));
                                for ($ri = 1; $ri < count($task1Table); $ri++) {
                                    if (str_contains(strtolower($task1Table[$ri][0] ?? ''), $needle)) {
                                        $matched = $task1Table[$ri];
                                        break;
                                    }
                                }
                                if ($matched === null && isset($task1Table[$idx + 1])) {
                                    $matched = $task1Table[$idx + 1];
                                }
                                $parsedTask1[] = [
                                    'aspect_key' => $key,
                                    'aspect_label' => $lbl,
                                    'found_condition' => trim((string)($matched[1] ?? '')),
                                    'expected_condition' => trim((string)($matched[2] ?? '')),
                                    'gap' => trim((string)($matched[3] ?? '')),
                                ];
                            }

                            $getFromPairTable = static function (?array $tbl, string $needle): string {
                                if (!$tbl) {
                                    return '';
                                }
                                foreach ($tbl as $r) {
                                    if (str_contains(strtolower($r[0] ?? ''), $needle)) {
                                        return trim((string)($r[1] ?? ''));
                                    }
                                }
                                return '';
                            };

                            $t2Table = $task2Idx !== null ? $tables[$task2Idx] : null;
                            $coachingOpening = $getFromPairTable($t2Table, 'pembuka');
                            $coachingEvidenceProbe = $getFromPairTable($t2Table, 'menggali bukti');
                            $coachingGapProbe = $getFromPairTable($t2Table, 'menemukan kesenjangan');
                            $coachingAlternatives = $getFromPairTable($t2Table, 'alternatif perbaikan');

                            $t3Table = $task3Idx !== null ? $tables[$task3Idx] : null;
                            $planPriority = $getFromPairTable($t3Table, 'prioritas perbaikan');
                            $planAgreedSteps = $getFromPairTable($t3Table, 'langkah yang disepakati');
                            $planSupportNeeded = $getFromPairTable($t3Table, 'dukungan yang diperlukan');
                            $planSuccessIndicators = $getFromPairTable($t3Table, 'indikator keberhasilan');
                            $planEvidenceToCollect = $getFromPairTable($t3Table, 'bukti perubahan');
                            $planNextDate = $getFromPairTable($t3Table, 'waktu pemantauan');

                            $prodTable = $prodIdx !== null ? $tables[$prodIdx] : null;
                            $parsedProducts = [];
                            $prodKeys = array_keys($productDefs);
                            foreach ($prodKeys as $idx => $pk) {
                                $plbl = $productDefs[$pk];
                                $matched = null;
                                if ($prodTable) {
                                    $needle = strtolower(substr($plbl, 0, 14));
                                    for ($ri = 1; $ri < count($prodTable); $ri++) {
                                        if (str_contains(strtolower($prodTable[$ri][1] ?? ''), $needle)) {
                                            $matched = $prodTable[$ri];
                                            break;
                                        }
                                    }
                                    if ($matched === null && isset($prodTable[$idx + 1])) {
                                        $matched = $prodTable[$idx + 1];
                                    }
                                }
                                $statusTxt = strtolower(trim((string)($matched[0] ?? '')));
                                $completed = (bool)preg_match('/\b(selesai|ada|ya|sudah)\b/', $statusTxt)
                                    || str_contains($statusTxt, '[v]')
                                    || str_contains($statusTxt, '[x]');
                                $parsedProducts[] = [
                                    'key' => $pk,
                                    'label' => $plbl,
                                    'completed' => $completed,
                                    'notes' => trim((string)($matched[2] ?? '')),
                                ];
                            }

                            $individualReflection = $boxIdx !== null ? trim((string)($tables[$boxIdx][0][0] ?? '')) : '';

                            $pdo->beginTransaction();
                            try {
                                if ($parsedId > 0) {
                                    $stEx = $pdo->prepare(
                                        'SELECT c.*, t.user_id AS teacher_user_id, t.email AS teacher_email
                                         FROM coaching_reflections c
                                         JOIN teachers t ON t.id = c.teacher_id
                                         WHERE c.id = ?'
                                    );
                                    $stEx->execute([$parsedId]);
                                    $existing = $stEx->fetch();
                                    if (!$existing) {
                                        throw new RuntimeException("ID Pembinaan $parsedId tidak ditemukan di database.");
                                    }
                                    if (!c_can_read($user, $existing)) {
                                        throw new RuntimeException('Anda tidak berwenang mengimpor hasil untuk sesi pembinaan ini.');
                                    }

                                    if ($user['role'] === 'guru') {
                                        $existingProds = json_decode((string)$existing['products_json'], true);
                                        if (!is_array($existingProds)) {
                                            $existingProds = [];
                                        }
                                        $mergedProds = [];
                                        foreach ($prodKeys as $i => $pk) {
                                            $ep = $existingProds[$i] ?? ['key' => $pk, 'label' => $productDefs[$pk], 'completed' => false, 'notes' => ''];
                                            if (($parsedProducts[$i]['notes'] ?? '') !== '') {
                                                $ep['notes'] = $parsedProducts[$i]['notes'];
                                            }
                                            $mergedProds[] = $ep;
                                        }
                                        $pdo->prepare(
                                            'UPDATE coaching_reflections SET plan_agreed_steps = ?, plan_evidence_to_collect = ?, products_json = ? WHERE id = ?'
                                        )->execute([
                                            $planAgreedSteps !== '' ? $planAgreedSteps : (string)$existing['plan_agreed_steps'],
                                            $planEvidenceToCollect !== '' ? $planEvidenceToCollect : (string)$existing['plan_evidence_to_collect'],
                                            json_encode($mergedProds, JSON_UNESCAPED_UNICODE),
                                            $parsedId,
                                        ]);
                                    } else {
                                        $pdo->prepare(
                                            'UPDATE coaching_reflections SET
                                                session_date = ?, subject_name = ?, topic = ?, task1_rows_json = ?,
                                                coaching_opening = ?, coaching_evidence_probe = ?, coaching_gap_probe = ?, coaching_alternatives = ?,
                                                plan_priority = ?, plan_agreed_steps = ?, plan_support_needed = ?, plan_success_indicators = ?,
                                                plan_evidence_to_collect = ?, plan_next_monitoring_date = ?, products_json = ?, individual_reflection = ?
                                             WHERE id = ?'
                                        )->execute([
                                            $sessionDate ?: (string)$existing['session_date'],
                                            $subjectName !== '' ? $subjectName : (string)$existing['subject_name'],
                                            $topic !== '' ? $topic : (string)$existing['topic'],
                                            json_encode($parsedTask1, JSON_UNESCAPED_UNICODE),
                                            $coachingOpening !== '' ? $coachingOpening : (string)$existing['coaching_opening'],
                                            $coachingEvidenceProbe !== '' ? $coachingEvidenceProbe : (string)$existing['coaching_evidence_probe'],
                                            $coachingGapProbe !== '' ? $coachingGapProbe : (string)$existing['coaching_gap_probe'],
                                            $coachingAlternatives !== '' ? $coachingAlternatives : (string)$existing['coaching_alternatives'],
                                            $planPriority !== '' ? $planPriority : (string)$existing['plan_priority'],
                                            $planAgreedSteps !== '' ? $planAgreedSteps : (string)$existing['plan_agreed_steps'],
                                            $planSupportNeeded !== '' ? $planSupportNeeded : (string)$existing['plan_support_needed'],
                                            $planSuccessIndicators !== '' ? $planSuccessIndicators : (string)$existing['plan_success_indicators'],
                                            $planEvidenceToCollect !== '' ? $planEvidenceToCollect : (string)$existing['plan_evidence_to_collect'],
                                            $planNextDate !== '' ? $planNextDate : (string)$existing['plan_next_monitoring_date'],
                                            json_encode($parsedProducts, JSON_UNESCAPED_UNICODE),
                                            $individualReflection !== '' ? $individualReflection : (string)$existing['individual_reflection'],
                                            $parsedId,
                                        ]);
                                    }

                                    $importedId = $parsedId;
                                    $notice = "Impor dokumen Word berhasil: lembar pembinaan #{$parsedId} diperbarui.";
                                } else {
                                    if ($user['role'] === 'guru') {
                                        throw new RuntimeException('Guru tidak dapat membuat sesi pembinaan baru secara mandiri. Sertakan ID Pembinaan dari Pengawas atau Kepala Sekolah.');
                                    }

                                    $resolvedSchoolId = 0;
                                    if ($user['role'] === 'kepala_sekolah') {
                                        $resolvedSchoolId = (int)($user['school_id'] ?? 0);
                                        if ($resolvedSchoolId <= 0) {
                                            throw new RuntimeException('Akun Kepala Sekolah tidak tertaut ke sekolah.');
                                        }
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
                                            $lbl = $schoolField['label'] ?: $schoolField['code'] ?: 'kosong';
                                            throw new RuntimeException("Sekolah \"{$lbl}\" tidak ditemukan. Pastikan Nama Sekolah atau NPSN sesuai data AKAR.");
                                        }
                                        $resolvedSchoolId = (int)$sRow['id'];
                                    }

                                    $tRow = null;
                                    if ($teacherField['code'] !== '') {
                                        $stT = $pdo->prepare('SELECT id, subject FROM teachers WHERE school_id = ? AND nip = ? LIMIT 1');
                                        $stT->execute([$resolvedSchoolId, $teacherField['code']]);
                                        $tRow = $stT->fetch();
                                    }
                                    if (!$tRow && $teacherField['label'] !== '') {
                                        $stT = $pdo->prepare('SELECT id, subject FROM teachers WHERE school_id = ? AND LOWER(name) = LOWER(?) LIMIT 1');
                                        $stT->execute([$resolvedSchoolId, $teacherField['label']]);
                                        $tRow = $stT->fetch();
                                    }
                                    if (!$tRow) {
                                        $tlbl = $teacherField['label'] ?: $teacherField['code'] ?: 'kosong';
                                        throw new RuntimeException("Guru \"{$tlbl}\" tidak ditemukan di sekolah tersebut.");
                                    }

                                    $pdo->prepare(
                                        'INSERT INTO coaching_reflections (
                                            school_id, teacher_id, supervisor_id, session_date, subject_name, topic,
                                            task1_rows_json, coaching_opening, coaching_evidence_probe, coaching_gap_probe, coaching_alternatives,
                                            plan_priority, plan_agreed_steps, plan_support_needed, plan_success_indicators,
                                            plan_evidence_to_collect, plan_next_monitoring_date, products_json, individual_reflection
                                         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
                                    )->execute([
                                        $resolvedSchoolId,
                                        (int)$tRow['id'],
                                        (int)$user['id'],
                                        $sessionDate,
                                        $subjectName !== '' ? $subjectName : (string)($tRow['subject'] ?? ''),
                                        $topic,
                                        json_encode($parsedTask1, JSON_UNESCAPED_UNICODE),
                                        $coachingOpening,
                                        $coachingEvidenceProbe,
                                        $coachingGapProbe,
                                        $coachingAlternatives,
                                        $planPriority,
                                        $planAgreedSteps,
                                        $planSupportNeeded,
                                        $planSuccessIndicators,
                                        $planEvidenceToCollect,
                                        $planNextDate,
                                        json_encode($parsedProducts, JSON_UNESCAPED_UNICODE),
                                        $individualReflection,
                                    ]);

                                    $importedId = (int)$pdo->lastInsertId();
                                    $notice = "Impor dokumen Word berhasil: lembar pembinaan baru (#{$importedId}) dibuat.";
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
render_header('Format & Impor Word Pembinaan & Refleksi', 'coaching', $user);
?>

<div class="d-flex justify-content-between align-items-center mb-3">
  <div>
    <h5 class="fw-bold mb-0" style="color: var(--akar-navy);">Format &amp; Impor Word — Pembinaan &amp; Refleksi</h5>
    <div class="small text-muted">Unduh format Microsoft Word (.docx) atau impor kembali hasil pengisian Tugas 1, Tugas 2, Tugas 3, Produk, dan Refleksi Individu.</div>
  </div>
  <a href="coaching_reflections.php<?= $presetId > 0 ? '?view=' . $presetId : '' ?>" class="btn btn-outline-secondary btn-sm">Kembali</a>
</div>

<?php if ($error): ?><div class="alert alert-danger"><?= e($error) ?></div><?php endif; ?>
<?php if ($notice): ?>
  <div class="alert alert-success d-flex justify-content-between align-items-center">
    <span><?= e($notice) ?></span>
    <?php if ($importedId > 0): ?>
      <a href="coaching_reflections.php?view=<?= $importedId ?>" class="btn btn-sm btn-success">Buka Detail</a>
    <?php endif; ?>
  </div>
<?php endif; ?>

<div class="row g-4">
  <div class="col-md-6">
    <div class="card border h-100">
      <div class="card-header bg-white fw-bold">1. Unduh Format Impor Word (.docx)</div>
      <div class="card-body d-flex flex-column justify-content-between gap-3">
        <div class="small text-muted">
          <p class="mb-2">Dokumen Word berisi seluruh struktur instrumen resmi AKAR:</p>
          <ul class="mb-0 ps-3">
            <li>Identitas Sesi Pembinaan (ID, Sekolah, Guru, Tanggal, Mapel, Topik)</li>
            <li>Tugas 1. Pemantauan dan Penilaian (7 aspek, 4 kolom)</li>
            <li>Tugas 2. Pembinaan (4 pertanyaan reflektif)</li>
            <li>Tugas 3. Rencana Tindak Lanjut (6 komponen)</li>
            <li>E. Produk yang Dihasilkan (4 produk + status &amp; catatan)</li>
            <li>F. Refleksi Individu Pengawas</li>
          </ul>
        </div>
        <div class="d-flex flex-wrap gap-2">
          <a href="import_coaching.php?download=1<?= $presetId > 0 ? '&id=' . $presetId : '' ?>" class="btn btn-akar-navy btn-sm">
            Unduh Format Word (.docx)
          </a>
        </div>
      </div>
    </div>
  </div>
  <div class="col-md-6">
    <div class="card border h-100">
      <div class="card-header bg-white fw-bold">2. Impor Berkas Word (.docx)</div>
      <div class="card-body">
        <form method="post" enctype="multipart/form-data" class="d-grid gap-3">
          <?= csrf_field() ?>
          <div class="small text-muted">
            Jika kolom <strong>ID Pembinaan</strong> diisi, data yang ada akan diperbarui. Jika dikosongkan, sesi pembinaan baru akan dibuat berdasarkan Nama/NPSN Sekolah dan Nama/NIP Guru.
          </div>
          <input type="file" name="word_file" accept=".docx" class="form-control form-control-sm" required>
          <button type="submit" class="btn btn-akar-green btn-sm">Unggah &amp; Impor Word</button>
        </form>
      </div>
    </div>
  </div>
</div>

<?php render_footer(); ?>
