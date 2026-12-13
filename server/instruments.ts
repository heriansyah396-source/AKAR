export interface InstrumentAspect {
  aspectNumber: number;
  aspectName: string;
  shortTitle: string;
  focusArea: string;
  guidingQuestions: string[];
}

export const MONITORING_ASPECTS: InstrumentAspect[] = [
  {
    aspectNumber: 1,
    aspectName: 'Pembelajaran Mendalam',
    shortTitle: 'Pembelajaran Mendalam (PM)',
    focusArea: 'Pembelajaran berkesadaran (mindful), bermakna (meaningful), dan menggembirakan (joyful) yang mendorong olah pikir, olah hati, olah rasa, dan olah raga.',
    guidingQuestions: [
      'Apakah guru mengaitkan materi dengan konteks nyata kehidupan murid sehingga pembelajaran terasa bermakna?',
      'Apakah murid diberi ruang untuk bertanya, mengeksplorasi, dan merefleksikan pemahamannya secara berkesadaran?',
      'Apakah aktivitas belajar menumbuhkan rasa ingin tahu, keterlibatan aktif, dan pengalaman belajar yang menggembirakan?',
      'Apakah guru mendorong kemampuan berpikir tingkat tinggi (analisis, evaluasi, kreasi) melampaui hafalan prosedural?'
    ]
  },
  {
    aspectNumber: 2,
    aspectName: 'Pembelajaran KKA',
    shortTitle: 'Pembelajaran KKA',
    focusArea: 'Integrasi Koding dan Kecerdasan Artifisial (berpikir komputasional, pemecahan masalah terstruktur, literasi dan etika AI).',
    guidingQuestions: [
      'Apakah guru memfasilitasi murid melatih berpikir komputasional (dekomposisi, pengenalan pola, abstraksi, dan algoritma)?',
      'Apakah aktivitas KKA (baik unplugged maupun plugged) relevan dengan capaian belajar dan tingkat kesiapan murid?',
      'Apakah murid dibimbing memahami cara kerja, batasan, serta etika penggunaan teknologi dan kecerdasan artifisial secara bijak?',
      'Apakah murid didorong menguji solusi, menemukan galat (debugging), dan memperbaiki langkah secara iteratif?'
    ]
  },
  {
    aspectNumber: 3,
    aspectName: 'Materi Esensial Mata Pelajaran dalam Perencanaan Pembelajaran dan Bahan Ajar (Analisis CP, TP, ATP)',
    shortTitle: 'Materi Esensial (CP, TP, ATP)',
    focusArea: 'Ketepatan analisis Capaian Pembelajaran (CP), perumusan Tujuan Pembelajaran (TP), Alur Tujuan Pembelajaran (ATP), dan seleksi materi esensial.',
    guidingQuestions: [
      'Apakah TP dan ATP diturunkan secara logis, bertahap, dan selaras dengan CP mata pelajaran yang berlaku?',
      'Apakah bahan ajar berfokus pada konsep esensial yang mendalam daripada sekadar mengejar ketuntasan materi permukaan?',
      'Apakah bahan ajar mengintegrasikan konteks lokal, literasi, numerasi, atau penguatan PM dan KKA secara wajar?',
      'Apakah keterkaitan antara kompetensi prasyarat, materi inti, dan pengalaman belajar tergambar jelas dalam perencanaan?'
    ]
  },
  {
    aspectNumber: 4,
    aspectName: 'Perencanaan dan Asesmen Pembelajaran',
    shortTitle: 'Perencanaan & Asesmen',
    focusArea: 'Keterpaduan perencanaan pembelajaran dengan asesmen awal, formatif, dan sumatif yang otentik serta berorientasi umpan balik.',
    guidingQuestions: [
      'Apakah guru memanfaatkan asesmen awal untuk memetakan kesiapan, minat, atau kebutuhan belajar murid?',
      'Apakah asesmen formatif dilakukan selama proses belajar untuk memberi umpan balik konstruktif yang membantu murid bertumbuh?',
      'Apakah instrumen dan rubrik asesmen mengukur proses berpikir, kolaborasi, serta karya nyata murid dalam PM dan KKA?',
      'Apakah hasil asesmen digunakan guru untuk menyesuaikan langkah pembelajaran berikutnya?'
    ]
  },
  {
    aspectNumber: 5,
    aspectName: 'Pengelolaan Kelas dalam Konteks PM dan KKA',
    shortTitle: 'Pengelolaan Kelas',
    focusArea: 'Pengaturan ruang, waktu, perangkat belajar, dan dinamika kelompok yang kondusif bagi eksplorasi mendalam dan praktik KKA.',
    guidingQuestions: [
      'Apakah tata letak kelas dan pengelompokan murid mendukung diskusi kolaboratif maupun eksperimen/praktik KKA?',
      'Apakah manajemen waktu memberi proporsi seimbang antara pemantik guru, eksplorasi murid, dan refleksi akhir?',
      'Apakah penggunaan perangkat digital, alat peraga, atau aktivitas unplugged dikelola dengan tertib, aman, dan fokus pada tujuan belajar?',
      'Apakah kesepakatan kelas berjalan konsisten untuk menjaga keterlibatan seluruh murid secara adil?'
    ]
  },
  {
    aspectNumber: 6,
    aspectName: 'Dukungan Psikologis Murid dalam Konteks PM dan KKA',
    shortTitle: 'Dukungan Psikologis Murid',
    focusArea: 'Iklim aman secara psikologis, empati, apresiasi atas proses mencoba, dan keberpihakan pada kesejahteraan murid.',
    guidingQuestions: [
      'Apakah guru menciptakan lingkungan yang aman sehingga murid tidak takut keliru saat mencoba ide baru atau melakukan debugging?',
      'Apakah guru merespons pertanyaan dan kekeliruan murid dengan bahasa yang empatik, membesarkan hati, dan menghargai proses?',
      'Apakah guru memperhatikan murid yang mengalami hambatan belajar atau kecemasan terhadap teknologi agar tetap percaya diri?',
      'Apakah interaksi antarmurid dibimbing agar saling menghargai, inklusif, dan kolaboratif?'
    ]
  },
  {
    aspectNumber: 7,
    aspectName: 'Metode/Strategi Pembelajaran dalam Konteks PM dan KKA',
    shortTitle: 'Metode & Strategi Pembelajaran',
    focusArea: 'Pemilihan strategi pembelajaran aktif, kontekstual, aplikatif, reflektif, serta berdiferensiasi.',
    guidingQuestions: [
      'Apakah strategi pembelajaran (seperti inkuiri, PBL, PjBL, pair programming, atau unplugged coding) mendorong keaktifan murid secara merata?',
      'Apakah guru menerapkan diferensiasi proses, konten, atau produk sesuai keragaman kesiapan belajar murid?',
      'Apakah metode yang dipilih memberi kesempatan murid mengaplikasikan konsep ke dalam produk atau pemecahan masalah nyata?',
      'Apakah sesi ditutup dengan refleksi bermakna yang melibatkan murid menyimpulkan apa yang dipelajari dan dirasakan?'
    ]
  }
];

export const FOLLOW_UP_STATUSES = [
  'Belum Dilaksanakan',
  'Proses',
  'Selesai',
] as const;

export type FollowUpStatus = (typeof FOLLOW_UP_STATUSES)[number];

export const EVIDENCE_STATUSES = ['Ada', 'Belum Ada'] as const;
export type EvidenceStatus = (typeof EVIDENCE_STATUSES)[number];

export const USER_ROLES = ['pengawas', 'kepala_sekolah', 'guru'] as const;
export type UserRole = (typeof USER_ROLES)[number];

export const ROLE_LABELS: Record<UserRole, string> = {
  pengawas: 'Pengawas Sekolah',
  kepala_sekolah: 'Kepala Sekolah',
  guru: 'Guru',
};
