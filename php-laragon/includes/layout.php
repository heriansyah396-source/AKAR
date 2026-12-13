<?php
declare(strict_types=1);

function render_header(string $title, string $activePage, array $user): void
{
    $nav = [
        ['id' => 'dashboard', 'href' => 'index.php', 'label' => 'Dashboard'],
        ['id' => 'schools', 'href' => 'schools.php', 'label' => 'Data Sekolah'],
        ['id' => 'teachers', 'href' => 'teachers.php', 'label' => 'Data Guru'],
        ['id' => 'monitoring', 'href' => 'monitoring_list.php', 'label' => 'Pemantauan Akademik'],
        ['id' => 'followups', 'href' => 'follow_ups.php', 'label' => 'Tindak Lanjut'],
        ['id' => 'coaching', 'href' => 'coaching_reflections.php', 'label' => 'Pembinaan & Refleksi'],
        ['id' => 'computational', 'href' => 'computational_analyses.php', 'label' => 'Analisis Komputasional'],
    ];
    if ($user['role'] === 'pengawas') {
        $nav[] = ['id' => 'users', 'href' => 'users.php', 'label' => 'Pengguna & Akses'];
    }
    ?>
<!doctype html>
<html lang="id">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title><?= e($title) ?> — AKAR</title>
  <link href="https://cdn.jsdelivr.net/npm/bootstrap@5.3.3/dist/css/bootstrap.min.css" rel="stylesheet">
  <style>
    :root {
      --akar-navy: #0F2942;
      --akar-green: #15803D;
    }
    body { background-color: #f8fafc; color: #0f172a; }
    .akar-sidebar { background-color: var(--akar-navy); min-height: 100vh; width: 256px; }
    .akar-nav-link { color: #cbd5e1; border-radius: 8px; padding: 10px 14px; display: block; text-decoration: none; font-size: 0.9rem; font-weight: 500; }
    .akar-nav-link:hover { background-color: rgba(255,255,255,0.1); color: #ffffff; }
    .akar-nav-link.active { background-color: var(--akar-green); color: #ffffff; }
    .btn-akar-navy { background-color: var(--akar-navy); border-color: var(--akar-navy); color: #fff; }
    .btn-akar-navy:hover { background-color: #163859; color: #fff; }
    .btn-akar-green { background-color: var(--akar-green); border-color: var(--akar-green); color: #fff; }
    .btn-akar-green:hover { background-color: #166534; color: #fff; }
    @media print {
      .no-print { display: none !important; }
      body { background: #fff !important; }
      .akar-main { margin: 0 !important; padding: 0 !important; }
    }
  </style>
</head>
<body>
<div class="d-flex">
  <aside class="akar-sidebar text-white p-3 d-none d-lg-flex flex-column justify-content-between no-print">
    <div>
      <div class="pb-3 mb-3 border-bottom border-white border-opacity-10">
        <div class="fw-bold fs-5">AKAR</div>
        <div class="small text-white-50">Supervisi PM &amp; KKA</div>
      </div>
      <nav class="d-grid gap-1">
        <?php foreach ($nav as $item): ?>
          <a href="<?= e($item['href']) ?>" class="akar-nav-link <?= $activePage === $item['id'] ? 'active' : '' ?>">
            <?= e($item['label']) ?>
          </a>
        <?php endforeach; ?>
      </nav>
    </div>
    <div class="pt-3 border-top border-white border-opacity-10 small">
      <div class="fw-semibold text-white"><?= e($user['name']) ?></div>
      <div class="text-white-50"><?= e(role_label($user['role'])) ?></div>
      <div class="text-white-50 mt-2 pt-2 border-top border-white border-opacity-10" style="font-size: 0.7rem;">
        Dibuat oleh Heriansyah, S.Si., S.Pd., M.Pd.
      </div>
    </div>
  </aside>

  <div class="flex-grow-1 min-w-0">
    <header class="bg-white border-bottom px-4 py-3 d-flex align-items-center justify-content-between no-print">
      <div class="d-flex align-items-center gap-2 fw-semibold text-dark">
        <button class="btn btn-outline-secondary btn-sm d-lg-none" type="button" data-bs-toggle="offcanvas" data-bs-target="#akarMobileNav" aria-label="Menu">
          Menu
        </button>
        <span style="color: var(--akar-navy);" class="fw-bold">AKAR</span>
        <span class="text-muted mx-1">/</span>
        <span><?= e($title) ?></span>
      </div>
      <div class="d-flex align-items-center gap-3">
        <div class="text-end d-none d-sm-block">
          <div class="small fw-semibold"><?= e($user['name']) ?></div>
          <div class="text-muted" style="font-size: 0.75rem;"><?= e(role_label($user['role'])) ?></div>
        </div>
        <a href="logout.php" class="btn btn-outline-secondary btn-sm">Keluar</a>
      </div>
    </header>

    <div class="offcanvas offcanvas-start text-white no-print" tabindex="-1" id="akarMobileNav" style="background-color: var(--akar-navy); width: 260px;">
      <div class="offcanvas-header border-bottom border-white border-opacity-10">
        <h5 class="offcanvas-title fw-bold">AKAR</h5>
        <button type="button" class="btn-close btn-close-white" data-bs-dismiss="offcanvas" aria-label="Tutup"></button>
      </div>
      <div class="offcanvas-body d-flex flex-column justify-content-between">
        <nav class="d-grid gap-1">
          <?php foreach ($nav as $item): ?>
            <a href="<?= e($item['href']) ?>" class="akar-nav-link <?= $activePage === $item['id'] ? 'active' : '' ?>">
              <?= e($item['label']) ?>
            </a>
          <?php endforeach; ?>
        </nav>
        <div class="pt-3 border-top border-white border-opacity-10 small">
          <div class="fw-semibold text-white"><?= e($user['name']) ?></div>
          <div class="text-white-50"><?= e(role_label($user['role'])) ?></div>
        </div>
      </div>
    </div>

    <main class="p-4 akar-main">
<?php
}

function render_footer(): void
{
    ?>
    </main>
    <footer class="no-print border-top bg-white px-4 py-3 text-muted small d-flex flex-wrap justify-content-between gap-2">
      <span>AKAR — Aktif, Kontekstual, Aplikatif, dan Reflektif</span>
      <span>Dikembangkan oleh <strong>Heriansyah, S.Si., S.Pd., M.Pd.</strong></span>
    </footer>
  </div>
</div>
<script src="https://cdn.jsdelivr.net/npm/bootstrap@5.3.3/dist/js/bootstrap.bundle.min.js"></script>
</body>
</html>
<?php
}
