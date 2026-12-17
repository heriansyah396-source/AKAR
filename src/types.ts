export type UserRole = 'pengawas' | 'kepala_sekolah' | 'guru';

export type FollowUpStatus = 'Belum Dilaksanakan' | 'Proses' | 'Selesai';
export type EvidenceStatus = 'Ada' | 'Belum Ada';

export interface User {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  school_id: string | null;
  school_name?: string | null;
  teacher_id?: string | null;
  nip: string;
  inviteId?: string;
  created_at?: string;
}

export interface UserInvite {
  id: string;
  email: string;
  name: string;
  nip: string;
  role: UserRole;
  school_id: string;
  school_name: string;
  teacher_id: string;
  created_at?: string;
}

export interface School {
  id: string;
  npsn: string;
  name: string;
  level: string;
  address: string;
  district: string;
  principal_name: string;
  phone: string;
  teacher_count: number;
  monitoring_count: number;
  created_at: string;
}

export interface Teacher {
  id: string;
  school_id: string;
  school_name: string;
  nip: string;
  name: string;
  subject: string;
  grade_level: string;
  email: string;
  phone: string;
  user_id: string | null;
  monitoring_count: number;
  created_at: string;
}

export interface InstrumentAspect {
  aspectNumber: number;
  aspectName: string;
  shortTitle: string;
  focusArea: string;
  guidingQuestions: string[];
}

export interface EvidenceItem {
  id: string;
  monitoring_detail_id: string;
  aspect_number: number;
  file_name: string;
  original_name: string;
  file_type: 'image' | 'pdf' | 'doc';
  mime_type: string;
  file_size: number;
  data_url?: string;
  caption: string;
  uploaded_by_name: string;
  created_at: string;
}

export interface FollowUpInfo {
  id: string | null;
  status: FollowUpStatus;
  follow_up_date: string;
  action_notes: string;
  updated_at: string;
}

export interface MonitoringDetail {
  id: string;
  monitoring_id: string;
  aspect_number: number;
  aspect_name: string;
  short_title: string;
  focus_area: string;
  guiding_questions: string[];
  guiding_questions_checked: number[];
  critical_notes: string;
  improvement_plan: string;
  has_evidence: EvidenceStatus;
  evidence_notes?: string;
  updated_at: string;
  evidence: EvidenceItem[];
  follow_up: FollowUpInfo;
}

export interface MonitoringSummary {
  id: string;
  school_id: string;
  teacher_id: string;
  supervisor_id: string;
  monitoring_date: string;
  academic_year: string;
  semester: string;
  subject_observed: string;
  topic: string;
  class_name: string;
  general_notes: string;
  conclusion?: string;
  priority_issues?: string;
  status: 'draft' | 'active' | 'archived';
  school_name: string;
  school_npsn?: string;
  teacher_name: string;
  teacher_nip?: string;
  teacher_subject?: string;
  teacher_email?: string;
  supervisor_name: string;
  follow_up_done_count: number;
  evidence_count: number;
}

export interface MonitoringFull extends MonitoringSummary {
  school_level: string;
  school_address: string;
  school_district: string;
  principal_name: string;
  teacher_grade_level: string;
  supervisor_nip: string;
  supervisor_role: UserRole;
  details: MonitoringDetail[];
}

export interface FollowUpRow {
  id: string;
  monitoring_detail_id: string;
  status: FollowUpStatus;
  follow_up_date: string;
  action_notes: string;
  updated_at: string;
  aspect_number: number;
  aspect_name: string;
  critical_notes: string;
  improvement_plan: string;
  has_evidence: EvidenceStatus;
  monitoring_id: string;
  monitoring_date: string;
  subject_observed: string;
  school_id: string;
  school_name: string;
  teacher_id: string;
  teacher_name: string;
  evidence_count: number;
}

export interface DashboardData {
  stats: {
    totalSchools: number;
    totalTeachers: number;
    totalMonitoring: number;
    followUpCompleted: number;
    followUpPending: number;
  };
  aspectSummary: Array<{
    aspectNumber: number;
    aspectName: string;
    shortTitle: string;
    totalObservations: number;
    withNotes: number;
    withEvidence: number;
    followUpDone: number;
    followUpProcess: number;
    followUpPending: number;
  }>;
  recentMonitoring: MonitoringSummary[];
}

export const ROLE_LABELS: Record<UserRole, string> = {
  pengawas: 'Pengawas Sekolah',
  kepala_sekolah: 'Kepala Sekolah',
  guru: 'Guru',
};

export interface CoachingTask1Row {
  aspect_key: string;
  aspect_label: string;
  found_condition: string;
  expected_condition: string;
  gap: string;
}

export interface CoachingProductItem {
  key: string;
  label: string;
  completed: boolean;
  notes: string;
}

export interface CoachingReflection {
  id: string;
  school_id: string;
  teacher_id: string;
  supervisor_id: string;
  monitoring_id: string | null;
  session_date: string;
  subject_name: string;
  topic: string;
  task1_rows: CoachingTask1Row[];
  coaching_opening: string;
  coaching_evidence_probe: string;
  coaching_gap_probe: string;
  coaching_alternatives: string;
  plan_priority: string;
  plan_agreed_steps: string;
  plan_support_needed: string;
  plan_success_indicators: string;
  plan_evidence_to_collect: string;
  plan_next_monitoring_date: string;
  products: CoachingProductItem[];
  individual_reflection: string;
  school_name: string;
  school_npsn?: string;
  school_level?: string;
  school_address?: string;
  principal_name?: string;
  teacher_name: string;
  teacher_nip?: string;
  teacher_email?: string;
  supervisor_name: string;
  supervisor_nip?: string;
  supervisor_role?: UserRole;
  created_at: string;
  updated_at: string;
}

export const COACHING_TASK1_ASPECTS: Array<{ key: string; label: string }> = [
  { key: 'tujuan_pembelajaran', label: 'Tujuan pembelajaran' },
  { key: 'pengalaman_belajar', label: 'Pengalaman belajar murid' },
  {
    key: 'prinsip_bbm',
    label: 'Prinsip berkesadaran, bermakna, dan menggembirakan',
  },
  { key: 'pengalaman_memahami', label: 'Pengalaman memahami' },
  { key: 'pengalaman_mengaplikasi', label: 'Pengalaman mengaplikasi' },
  { key: 'pengalaman_merefleksi', label: 'Pengalaman merefleksi' },
  { key: 'asesmen_pembelajaran', label: 'Asesmen pembelajaran' },
];

export const COACHING_PRODUCTS_LIST: Array<{ key: string; label: string }> = [
  { key: 'analisis_bukti', label: 'Analisis bukti pembelajaran.' },
  { key: 'identifikasi_kesenjangan', label: 'Identifikasi kekuatan dan kesenjangan.' },
  { key: 'rekomendasi_pembinaan', label: 'Rekomendasi pembinaan reflektif.' },
  { key: 'rencana_tindak_lanjut', label: 'Rencana tindak lanjut yang terukur.' },
];

export interface ComputationalAnalysis {
  id: string;
  school_id: string;
  teacher_id: string;
  supervisor_id: string;
  monitoring_id: string | null;
  session_date: string;
  subject_name: string;
  class_name: string;
  supervision_case: string;
  ct_decomposition: string;
  ct_pattern_recognition: string;
  ct_abstraction: string;
  ct_algorithmic_thinking: string;
  reflection: string;
  school_name: string;
  school_npsn?: string;
  school_level?: string;
  school_address?: string;
  principal_name?: string;
  teacher_name: string;
  teacher_nip?: string;
  teacher_email?: string;
  supervisor_name: string;
  supervisor_nip?: string;
  supervisor_role?: UserRole;
  created_at: string;
  updated_at: string;
}

export const CT_STAGES_LIST: Array<{
  key:
    | 'ct_decomposition'
    | 'ct_pattern_recognition'
    | 'ct_abstraction'
    | 'ct_algorithmic_thinking';
  label: string;
  placeholder: string;
}> = [
  {
    key: 'ct_decomposition',
    label: 'Decomposition (memecah masalah)',
    placeholder:
      'Uraikan pemecahan masalah kepengawasan/pembelajaran menjadi bagian-bagian kecil yang lebih spesifik dan mudah dikelola...',
  },
  {
    key: 'ct_pattern_recognition',
    label: 'Pattern recognition (mengenal pola)',
    placeholder:
      'Identifikasi pola berulang, kecenderungan kendala guru/murid, atau kesamaan penyebab yang muncul dari hasil observasi...',
  },
  {
    key: 'ct_abstraction',
    label: 'Abstraction (Menyaring informasi yg relevan)',
    placeholder:
      'Saring informasi paling penting dan fokus pada akar masalah inti yang berdampak langsung pada proses belajar murid...',
  },
  {
    key: 'ct_algorithmic_thinking',
    label: 'Algorithmic thinking (Berfikir menggunakan langkah logis)',
    placeholder:
      'Susun langkah penyelesaian secara runtut, logis, terukur, dan aplikatif untuk diterapkan guru bersama pengawas...',
  },
];

export const CT_REFLECTION_PROMPT =
  'Bagaimana penerapan tahapan Computational Thinking ini membantu Bapak/Ibu melihat pola masalah kepengawasan secara lebih terstruktur dibandingkan dengan pendekatan yang biasa Anda gunakan selama ini?';

export interface EssentialMindmapBranch {
  topic: string;
  subtopics: string;
}

export interface EssentialMaterialMapping {
  id: string;
  school_id: string;
  teacher_id: string;
  supervisor_id: string;
  session_date: string;
  subject_name: string;
  grade_level: string;
  cp_text: string;
  cp_competencies: string;
  cp_scope: string;
  tp_1: string;
  tp_2: string;
  tp_3: string;
  selected_tp_key: string;
  selected_tp_text: string;
  main_concept_urgency: string;
  main_concept_continuity: string;
  main_concept_relevance: string;
  main_concept_conclusion: string;
  mindmap_center: string;
  mindmap_branches: EssentialMindmapBranch[];
  concept_factual: string;
  concept_conceptual: string;
  concept_procedural: string;
  concept_metacognitive: string;
  guide_confirmed: boolean;
  guide_notes: string;
  school_name: string;
  school_npsn?: string;
  school_level?: string;
  school_address?: string;
  principal_name?: string;
  teacher_name: string;
  teacher_nip?: string;
  teacher_email?: string;
  supervisor_name: string;
  supervisor_nip?: string;
  supervisor_role?: UserRole;
  created_at: string;
  updated_at: string;
}

export const ESSENTIAL_CONCEPT_CATEGORIES: Array<{
  key:
    | 'concept_factual'
    | 'concept_conceptual'
    | 'concept_procedural'
    | 'concept_metacognitive';
  label: string;
  hint: string;
}> = [
  {
    key: 'concept_factual',
    label: 'Faktual',
    hint: 'Istilah, simbol, data, fakta dasar, atau elemen konkret yang perlu diketahui murid.',
  },
  {
    key: 'concept_conceptual',
    label: 'Konseptual',
    hint: 'Prinsip, teori, klasifikasi, hubungan antarkonsep, atau generalisasi utama.',
  },
  {
    key: 'concept_procedural',
    label: 'Prosedural',
    hint: 'Langkah sistematis, metode, algoritma, teknik, atau keterampilan praktik murid.',
  },
  {
    key: 'concept_metacognitive',
    label: 'Metakognisi',
    hint: 'Kesadaran belajar, strategi pemantauan diri, dan refleksi cara berpikir murid.',
  },
];

