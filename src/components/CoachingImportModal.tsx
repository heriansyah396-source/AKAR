import React, { useState } from 'react';
import { CheckCircle2, Download, FileText, Upload, X } from 'lucide-react';
import {
  getCoaching,
  importCoachingFromDocx,
  listSchools,
  listTeachers,
} from '../services/firestoreService';
import { downloadCoachingDocx } from '../utils/wordDocx';
import { COACHING_PRODUCTS_LIST, COACHING_TASK1_ASPECTS, type User } from '../types';

interface CoachingImportSummary {
  id: string;
  createdCount: number;
  updatedCount: number;
}

interface CoachingImportModalProps {
  open: boolean;
  user: User;
  coachingId?: string | null;
  onClose: () => void;
  onImported: (importedId: string) => void;
}

export const CoachingImportModal: React.FC<CoachingImportModalProps> = ({
  open,
  user,
  coachingId = null,
  onClose,
  onImported,
}) => {
  const [downloading, setDownloading] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [importing, setImporting] = useState(false);
  const [error, setError] = useState('');
  const [summary, setSummary] = useState<CoachingImportSummary | null>(null);

  if (!open) return null;

  async function handleDownload() {
    setError('');
    setDownloading(true);
    try {
      if (coachingId) {
        const item = await getCoaching(coachingId);
        await downloadCoachingDocx(item, true);
      } else {
        const [schools, teachers] = await Promise.all([listSchools(user), listTeachers(user)]);
        const firstSchool =
          user.role === 'kepala_sekolah' && user.school_id
            ? schools.find((s) => s.id === user.school_id) || schools[0]
            : schools[0];
        const firstTeacher = firstSchool
          ? teachers.find((t) => t.school_id === firstSchool.id) || teachers[0]
          : teachers[0];

        await downloadCoachingDocx(
          {
            schoolDisplay: firstSchool
              ? `${firstSchool.name}${firstSchool.npsn ? ` (${firstSchool.npsn})` : ''}`
              : 'Nama Sekolah (NPSN)',
            teacherDisplay: firstTeacher
              ? `${firstTeacher.name}${firstTeacher.nip ? ` (${firstTeacher.nip})` : ''}`
              : 'Nama Guru (NIP)',
            sessionDate: new Date().toISOString().slice(0, 10),
            subjectName: firstTeacher?.subject || '',
            topic: '',
            supervisorName: user.name,
            task1Rows: COACHING_TASK1_ASPECTS.map((a) => ({
              aspect_key: a.key,
              aspect_label: a.label,
              found_condition: '',
              expected_condition: '',
              gap: '',
            })),
            coachingOpening: '',
            coachingEvidenceProbe: '',
            coachingGapProbe: '',
            coachingAlternatives: '',
            planPriority: '',
            planAgreedSteps: '',
            planSupportNeeded: '',
            planSuccessIndicators: '',
            planEvidenceToCollect: '',
            planNextMonitoringDate: '',
            products: COACHING_PRODUCTS_LIST.map((p) => ({
              key: p.key,
              label: p.label,
              completed: false,
              notes: '',
            })),
            individualReflection: '',
          },
          true
        );
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mengunduh format Word (.docx).');
    } finally {
      setDownloading(false);
    }
  }

  async function handleImport(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedFile) {
      setError('Pilih berkas Microsoft Word (.docx) hasil pengerjaan terlebih dahulu.');
      return;
    }

    setError('');
    setSummary(null);
    setImporting(true);
    try {
      const res = await importCoachingFromDocx(user, selectedFile);
      setSummary(res);
      setSelectedFile(null);
      onImported(res.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mengimpor dokumen Word.');
    } finally {
      setImporting(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 no-print">
      <div className="bg-white border border-slate-200 rounded-xl w-full max-w-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5 min-w-0">
            <FileText className="w-5 h-5 text-[#0F2942] shrink-0" />
            <div className="min-w-0">
              <h3 className="text-base font-bold text-slate-900 truncate">
                Format Impor & Impor Pembinaan (Microsoft Word)
              </h3>
              <p className="text-xs text-slate-500 truncate">
                {coachingId
                  ? `Khusus Lembar Pembinaan ID ${coachingId.slice(0, 8).toUpperCase()}`
                  : 'Format Tugas 1, Tugas 2, Tugas 3, Produk & Refleksi Individu'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-lg text-slate-400 hover:text-slate-600 cursor-pointer"
            aria-label="Tutup"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-6">
          {error && (
            <div
              role="alert"
              className="p-3.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700 leading-relaxed"
            >
              {error}
            </div>
          )}

          {summary && (
            <div className="p-4 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 space-y-1">
              <div className="flex items-center gap-1.5 font-bold text-[#15803D]">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>Impor Pembinaan & Refleksi Berhasil Disimpan</span>
              </div>
              <p>
                {summary.createdCount > 0
                  ? 'Lembar pembinaan & refleksi baru berhasil dibuat dari dokumen Word.'
                  : `Lembar pembinaan ID ${summary.id.slice(0, 8).toUpperCase()} berhasil diperbarui.`}
              </p>
            </div>
          )}

          {/* Langkah 1: Unduh Format Word */}
          <div className="space-y-3">
            <div>
              <h4 className="text-sm font-bold text-[#0F2942]">
                1. Unduh Format Dokumen Word (.docx)
              </h4>
              <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                {user.role === 'guru'
                  ? 'Berkas Word memuat tabel Tugas 1, pertanyaan pembinaan Tugas 2, rencana tindak lanjut Tugas 3, daftar produk, serta refleksi individu.'
                  : 'Unduh format Microsoft Word (.docx) berisi tabel Tugas 1 (kondisi ditemukan, diharapkan, kesenjangan), Tugas 2 (pertanyaan pembinaan), Tugas 3 (rencana tindak lanjut), E (produk), dan F (refleksi individu).'}
              </p>
            </div>

            <button
              type="button"
              disabled={downloading}
              onClick={handleDownload}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#0F2942] hover:bg-[#163859] disabled:opacity-60 text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
            >
              <Download className="w-4 h-4" />
              <span>
                {downloading ? 'Menyiapkan Dokumen Word...' : 'Unduh Format Word (.docx)'}
              </span>
            </button>
          </div>

          <hr className="border-slate-200" />

          {/* Langkah 2: Impor Berkas Word */}
          <form onSubmit={handleImport} className="space-y-3">
            <div>
              <h4 className="text-sm font-bold text-[#0F2942]">
                2. Impor Hasil dari Berkas Word (.docx)
              </h4>
              <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                Unggah kembali berkas <span className="font-mono">.docx</span> yang telah diisi.
                Sistem akan membaca seluruh isi Tugas 1, Tugas 2, Tugas 3, Produk yang Dihasilkan,
                dan Refleksi Individu.
              </p>
            </div>

            <label className="block border border-dashed border-slate-300 hover:border-[#0F2942] rounded-lg p-4 text-center cursor-pointer bg-slate-50/70 transition-colors">
              <Upload className="w-5 h-5 text-slate-400 mx-auto mb-1.5" />
              <div className="text-xs font-medium text-slate-800">
                {selectedFile
                  ? selectedFile.name
                  : 'Klik untuk memilih berkas Microsoft Word (.docx)'}
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5">
                Maksimal 10 MB · Khusus format .docx
              </div>
              <input
                type="file"
                accept=".docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                onChange={(e) => {
                  setSelectedFile(e.target.files?.[0] || null);
                  setError('');
                  setSummary(null);
                }}
                className="hidden"
              />
            </label>

            <div className="pt-1 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-lg border border-slate-300 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Tutup
              </button>
              <button
                type="submit"
                disabled={importing || !selectedFile}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#15803D] hover:bg-[#166534] disabled:opacity-50 text-white text-xs font-semibold cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>{importing ? 'Memproses Impor...' : 'Unggah & Impor Word'}</span>
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
};
