<?php
declare(strict_types=1);

function get_monitoring_aspects(): array
{
    return [
        1 => [
            'name' => 'Pembelajaran Mendalam',
            'focus' => 'Pembelajaran berkesadaran (mindful), bermakna (meaningful), dan menggembirakan (joyful) yang mendorong olah pikir, olah hati, olah rasa, dan olah raga.',
            'questions' => [
                'Apakah guru mengaitkan materi dengan konteks nyata kehidupan murid sehingga pembelajaran terasa bermakna?',
                'Apakah murid diberi ruang untuk bertanya, mengeksplorasi, dan merefleksikan pemahamannya secara berkesadaran?',
                'Apakah aktivitas belajar menumbuhkan rasa ingin tahu, keterlibatan aktif, dan pengalaman belajar yang menggembirakan?',
                'Apakah guru mendorong kemampuan berpikir tingkat tinggi (analisis, evaluasi, kreasi) melampaui hafalan prosedural?',
            ],
        ],
        2 => [
            'name' => 'Pembelajaran KKA',
            'focus' => 'Integrasi Koding dan Kecerdasan Artifisial (berpikir komputasional, pemecahan masalah terstruktur, literasi dan etika AI).',
            'questions' => [
                'Apakah guru memfasilitasi murid melatih berpikir komputasional (dekomposisi, pengenalan pola, abstraksi, dan algoritma)?',
                'Apakah aktivitas KKA (baik unplugged maupun plugged) relevan dengan capaian belajar dan tingkat kesiapan murid?',
                'Apakah murid dibimbing memahami cara kerja, batasan, serta etika penggunaan teknologi dan kecerdasan artifisial secara bijak?',
                'Apakah murid didorong menguji solusi, menemukan galat (debugging), dan memperbaiki langkah secara iteratif?',
            ],
        ],
        3 => [
            'name' => 'Materi Esensial Mata Pelajaran dalam Perencanaan Pembelajaran dan Bahan Ajar (Analisis CP, TP, ATP)',
            'focus' => 'Ketepatan analisis Capaian Pembelajaran (CP), perumusan Tujuan Pembelajaran (TP), Alur Tujuan Pembelajaran (ATP), dan seleksi materi esensial.',
            'questions' => [
                'Apakah TP dan ATP diturunkan secara logis, bertahap, dan selaras dengan CP mata pelajaran yang berlaku?',
                'Apakah bahan ajar berfokus pada konsep esensial yang mendalam daripada sekadar mengejar ketuntasan materi permukaan?',
                'Apakah bahan ajar mengintegrasikan konteks lokal, literasi, numerasi, atau penguatan PM dan KKA secara wajar?',
                'Apakah keterkaitan antara kompetensi prasyarat, materi inti, dan pengalaman belajar tergambar jelas dalam perencanaan?',
            ],
        ],
        4 => [
            'name' => 'Perencanaan dan Asesmen Pembelajaran',
            'focus' => 'Keterpaduan perencanaan pembelajaran dengan asesmen awal, formatif, dan sumatif yang otentik serta berorientasi umpan balik.',
            'questions' => [
                'Apakah guru memanfaatkan asesmen awal untuk memetakan kesiapan, minat, atau kebutuhan belajar murid?',
                'Apakah asesmen formatif dilakukan selama proses belajar untuk memberi umpan balik konstruktif yang membantu murid bertumbuh?',
                'Apakah instrumen dan rubrik asesmen mengukur proses berpikir, kolaborasi, serta karya nyata murid dalam PM dan KKA?',
                'Apakah hasil asesmen digunakan guru untuk menyesuaikan langkah pembelajaran berikutnya?',
            ],
        ],
        5 => [
            'name' => 'Pengelolaan Kelas dalam Konteks PM dan KKA',
            'focus' => 'Pengaturan ruang, waktu, perangkat belajar, dan dinamika kelompok yang kondusif bagi eksplorasi mendalam dan praktik KKA.',
            'questions' => [
                'Apakah tata letak kelas dan pengelompokan murid mendukung diskusi kolaboratif maupun eksperimen/praktik KKA?',
                'Apakah manajemen waktu memberi proporsi seimbang antara pemantik guru, eksplorasi murid, dan refleksi akhir?',
                'Apakah penggunaan perangkat digital, alat peraga, atau aktivitas unplugged dikelola dengan tertib, aman, dan fokus pada tujuan belajar?',
                'Apakah kesepakatan kelas berjalan konsisten untuk menjaga keterlibatan seluruh murid secara adil?',
            ],
        ],
        6 => [
            'name' => 'Dukungan Psikologis Murid dalam Konteks PM dan KKA',
            'focus' => 'Iklim aman secara psikologis, empati, apresiasi atas proses mencoba, dan keberpihakan pada kesejahteraan murid.',
            'questions' => [
                'Apakah guru menciptakan lingkungan yang aman sehingga murid tidak takut keliru saat mencoba ide baru atau melakukan debugging?',
                'Apakah guru merespons pertanyaan dan kekeliruan murid dengan bahasa yang empatik, membesarkan hati, dan menghargai proses?',
                'Apakah guru memperhatikan murid yang mengalami hambatan belajar atau kecemasan terhadap teknologi agar tetap percaya diri?',
                'Apakah interaksi antarmurid dibimbing agar saling menghargai, inklusif, dan kolaboratif?',
            ],
        ],
        7 => [
            'name' => 'Metode/Strategi Pembelajaran dalam Konteks PM dan KKA',
            'focus' => 'Pemilihan strategi pembelajaran aktif, kontekstual, aplikatif, reflektif, serta berdiferensiasi.',
            'questions' => [
                'Apakah strategi pembelajaran (seperti inkuiri, PBL, PjBL, pair programming, atau unplugged coding) mendorong keaktifan murid secara merata?',
                'Apakah guru menerapkan diferensiasi proses, konten, atau produk sesuai keragaman kesiapan belajar murid?',
                'Apakah metode yang dipilih memberi kesempatan murid mengaplikasikan konsep ke dalam produk atau pemecahan masalah nyata?',
                'Apakah sesi ditutup dengan refleksi bermakna yang melibatkan murid menyimpulkan apa yang dipelajari dan dirasakan?',
            ],
        ],
    ];
}
