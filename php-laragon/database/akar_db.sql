CREATE DATABASE IF NOT EXISTS akar_db
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE akar_db;

CREATE TABLE IF NOT EXISTS schools (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  npsn VARCHAR(20) NOT NULL UNIQUE,
  name VARCHAR(160) NOT NULL,
  level VARCHAR(30) NOT NULL,
  address TEXT NOT NULL,
  district VARCHAR(120) NOT NULL DEFAULT '',
  principal_name VARCHAR(120) NOT NULL DEFAULT '',
  phone VARCHAR(40) NOT NULL DEFAULT '',
  created_by INT UNSIGNED NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_schools_name (name),
  INDEX idx_schools_district (district)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS users (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(120) NOT NULL,
  email VARCHAR(150) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  role ENUM('pengawas', 'kepala_sekolah', 'guru') NOT NULL,
  school_id INT UNSIGNED NULL,
  nip VARCHAR(40) NOT NULL DEFAULT '',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_users_role (role),
  INDEX idx_users_school (school_id),
  CONSTRAINT fk_users_school FOREIGN KEY (school_id)
    REFERENCES schools(id) ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS teachers (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  school_id INT UNSIGNED NOT NULL,
  nip VARCHAR(40) NOT NULL DEFAULT '',
  name VARCHAR(140) NOT NULL,
  subject VARCHAR(120) NOT NULL,
  grade_level VARCHAR(40) NOT NULL DEFAULT '',
  email VARCHAR(150) NOT NULL DEFAULT '',
  phone VARCHAR(40) NOT NULL DEFAULT '',
  user_id INT UNSIGNED NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_teachers_school (school_id),
  INDEX idx_teachers_user (user_id),
  CONSTRAINT fk_teachers_school FOREIGN KEY (school_id)
    REFERENCES schools(id) ON DELETE CASCADE,
  CONSTRAINT fk_teachers_user FOREIGN KEY (user_id)
    REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS monitoring (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  school_id INT UNSIGNED NOT NULL,
  teacher_id INT UNSIGNED NOT NULL,
  supervisor_id INT UNSIGNED NOT NULL,
  monitoring_date DATE NOT NULL,
  academic_year VARCHAR(30) NOT NULL DEFAULT '2026/2027',
  semester ENUM('Ganjil', 'Genap') NOT NULL DEFAULT 'Ganjil',
  subject_observed VARCHAR(140) NOT NULL,
  topic VARCHAR(255) NOT NULL DEFAULT '',
  class_name VARCHAR(50) NOT NULL DEFAULT '',
  general_notes TEXT NULL,
  conclusion TEXT NULL,
  priority_issues TEXT NULL,
  status ENUM('draft', 'completed') NOT NULL DEFAULT 'completed',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_monitoring_school (school_id),
  INDEX idx_monitoring_teacher (teacher_id),
  INDEX idx_monitoring_date (monitoring_date),
  CONSTRAINT fk_monitoring_school FOREIGN KEY (school_id)
    REFERENCES schools(id) ON DELETE CASCADE,
  CONSTRAINT fk_monitoring_teacher FOREIGN KEY (teacher_id)
    REFERENCES teachers(id) ON DELETE CASCADE,
  CONSTRAINT fk_monitoring_supervisor FOREIGN KEY (supervisor_id)
    REFERENCES users(id) ON DELETE RESTRICT
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS monitoring_details (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  monitoring_id INT UNSIGNED NOT NULL,
  aspect_number TINYINT UNSIGNED NOT NULL,
  aspect_name VARCHAR(255) NOT NULL,
  guiding_questions_checked JSON NULL,
  critical_notes TEXT NULL,
  improvement_plan TEXT NULL,
  has_evidence ENUM('Ada', 'Belum Ada') NOT NULL DEFAULT 'Belum Ada',
  evidence_notes TEXT NULL,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_monitoring_aspect (monitoring_id, aspect_number),
  INDEX idx_details_monitoring (monitoring_id),
  CONSTRAINT fk_details_monitoring FOREIGN KEY (monitoring_id)
    REFERENCES monitoring(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS evidence (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  monitoring_detail_id INT UNSIGNED NOT NULL,
  file_name VARCHAR(255) NOT NULL,
  original_name VARCHAR(255) NOT NULL,
  file_path VARCHAR(255) NOT NULL,
  file_type ENUM('image', 'pdf', 'doc') NOT NULL,
  mime_type VARCHAR(120) NOT NULL,
  file_size INT UNSIGNED NOT NULL,
  caption VARCHAR(255) NOT NULL DEFAULT '',
  uploaded_by INT UNSIGNED NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_evidence_detail (monitoring_detail_id),
  CONSTRAINT fk_evidence_detail FOREIGN KEY (monitoring_detail_id)
    REFERENCES monitoring_details(id) ON DELETE CASCADE,
  CONSTRAINT fk_evidence_uploader FOREIGN KEY (uploaded_by)
    REFERENCES users(id) ON DELETE RESTRICT
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS follow_ups (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  monitoring_detail_id INT UNSIGNED NOT NULL UNIQUE,
  status ENUM('Belum Dilaksanakan', 'Proses', 'Selesai') NOT NULL DEFAULT 'Belum Dilaksanakan',
  follow_up_date DATE NULL,
  action_notes TEXT NULL,
  updated_by INT UNSIGNED NULL,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_followups_status (status),
  CONSTRAINT fk_followups_detail FOREIGN KEY (monitoring_detail_id)
    REFERENCES monitoring_details(id) ON DELETE CASCADE,
  CONSTRAINT fk_followups_updater FOREIGN KEY (updated_by)
    REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS coaching_reflections (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  school_id INT UNSIGNED NOT NULL,
  teacher_id INT UNSIGNED NOT NULL,
  supervisor_id INT UNSIGNED NOT NULL,
  monitoring_id INT UNSIGNED NULL,
  session_date DATE NOT NULL,
  subject_name VARCHAR(140) NOT NULL DEFAULT '',
  topic VARCHAR(255) NOT NULL DEFAULT '',
  task1_rows_json JSON NOT NULL,
  coaching_opening TEXT NULL,
  coaching_evidence_probe TEXT NULL,
  coaching_gap_probe TEXT NULL,
  coaching_alternatives TEXT NULL,
  plan_priority TEXT NULL,
  plan_agreed_steps TEXT NULL,
  plan_support_needed TEXT NULL,
  plan_success_indicators TEXT NULL,
  plan_evidence_to_collect TEXT NULL,
  plan_next_monitoring_date VARCHAR(100) NOT NULL DEFAULT '',
  products_json JSON NOT NULL,
  individual_reflection TEXT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_coaching_school (school_id),
  INDEX idx_coaching_teacher (teacher_id),
  INDEX idx_coaching_date (session_date),
  CONSTRAINT fk_coaching_school FOREIGN KEY (school_id)
    REFERENCES schools(id) ON DELETE CASCADE,
  CONSTRAINT fk_coaching_teacher FOREIGN KEY (teacher_id)
    REFERENCES teachers(id) ON DELETE CASCADE,
  CONSTRAINT fk_coaching_supervisor FOREIGN KEY (supervisor_id)
    REFERENCES users(id) ON DELETE RESTRICT,
  CONSTRAINT fk_coaching_monitoring FOREIGN KEY (monitoring_id)
    REFERENCES monitoring(id) ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS computational_analyses (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  school_id INT UNSIGNED NOT NULL,
  teacher_id INT UNSIGNED NOT NULL,
  supervisor_id INT UNSIGNED NOT NULL,
  monitoring_id INT UNSIGNED NULL,
  session_date DATE NOT NULL,
  subject_name VARCHAR(140) NOT NULL DEFAULT '',
  class_name VARCHAR(60) NOT NULL DEFAULT '',
  supervision_case TEXT NULL,
  ct_decomposition TEXT NULL,
  ct_pattern_recognition TEXT NULL,
  ct_abstraction TEXT NULL,
  ct_algorithmic_thinking TEXT NULL,
  reflection TEXT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_ct_school (school_id),
  INDEX idx_ct_teacher (teacher_id),
  INDEX idx_ct_date (session_date),
  CONSTRAINT fk_ct_school FOREIGN KEY (school_id)
    REFERENCES schools(id) ON DELETE CASCADE,
  CONSTRAINT fk_ct_teacher FOREIGN KEY (teacher_id)
    REFERENCES teachers(id) ON DELETE CASCADE,
  CONSTRAINT fk_ct_supervisor FOREIGN KEY (supervisor_id)
    REFERENCES users(id) ON DELETE RESTRICT,
  CONSTRAINT fk_ct_monitoring FOREIGN KEY (monitoring_id)
    REFERENCES monitoring(id) ON DELETE SET NULL
) ENGINE=InnoDB;


