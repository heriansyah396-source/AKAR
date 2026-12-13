import React, { useState } from 'react';
import { CheckCircle2, Download, FileText, Upload, X } from 'lucide-react';
import {
  getComputational,
  importComputationalFromDocx,
  listSchools,
  listTeachers,
} from '../services/firestoreService';
import { downloadComputationalDocx } from '../utils/wordDocx';
import type { User } from '../types';

interface ComputationalImportSummary {
  id: string;
  createdCount: number;
  updatedCount: number;
}

interface ComputationalImportModalProps {
  open: boolean;
  user: User;
  analysisId?: string | null;
  onClose: () => void;
  onImported: (importedId: string) => void;
}

export const ComputationalImportModal: React.FC<ComputationalImportModalProps> = ({
  open,
  user,
  analysisId = null,
  onClose,
  onImported,
}) => {
  const [downloading, setDownloading] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [importing, setImporting] = useState(false);
  const [error, setError] = useState('');
  const [summary, setSummary] = useState<ComputationalImportSummary | null>(null);

  if (!open) return null;

  const canImport = user.role === 'pengawas' || user.role === 'kepala_sekolah';

  async function handleDownload() {
    setError('');
    setDownloading(true);
    try {
      if (analysisId) {
        const item = await getComputational(analysisId);
        await downloadComputationalDocx(item, true);
      } else {
        const [schools, teachers] = await Promise.all([listSchools(user), listTeachers(user)]);
        const firstSchool =
          user.role === 'kepala_sekolah' && user.school_id
            ? schools.find((s) => s.id === user.school_id) || schools[0]
            : schools[0];
        const firstTeacher = firstSchool
          ? teachers.find((t) => t.school_id === firstSchool.id) || teachers[0]
          : teachers[0];

        await downloadComputationalDocx(
          {
            schoolDisplay: firstSchool
              ? `${firstSchool.name}${firstSchool.npsn ? ` (${firstSchool.npsn})` : ''}`
              : 'Nama Sekolah (NPSN)',
            teacherDisplay: firstTeacher
              ? `${firstTeacher.name}${firstTeacher.nip ? ` (${firstTeacher.nip})` : ''}`
              : 'Nama Guru (NIP)',
            sessionDate: new Date().toISOString().slice(0, 10),
            subjectName: firstTeacher?.subject || '',
            className: firstTeacher?.grade_level || '',
            supervisorName: user.name,
            supervisionCase: '',
            ctDecomposition: '',
            ctPatternRecognition: '',
            ctAbstraction: '',
            ctAlgorithmicThinking: '',
            reflection: '',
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
      const res = await importComputationalFromDocx(user, selectedFile);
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
                Format &amp; Impor Analisis Komputasional (Word)
              </h3>
              <p className="text-xs text-slate-500 truncate">
                {analysisId
                  ? `Khusus Analisis ID ${analysisId.slice(0, 8).toUpperCase()}`
                  : 'Telaah Kasus Kepengawasan, 4 Tahapan CT & Refleksi'}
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
                <span>Impor Analisis Komputasional Berhasil Disimpan</span>
              </div>
              <p>
                {summary.createdCount > 0
                  ? 'Lembar analisis pemecahan masalah baru berhasil dibuat dari dokumen Word.'
                  : `Lembar analisis ID ${summary.id.slice(0, 8).toUpperCase()} berhasil diperbarui.`}
              </p>
            </div>
          )}

          <div className="space-y-3">
            <div>
              <h4 className="text-sm font-bold text-[#0F2942]">
                1. Unduh Format Dokumen Word (.docx)
              </h4>
              <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                Dokumen Word memuat Identitas Sesi, Telaah Kasus Kepengawasan, tabel Tahapan Berpikir
                Komputasional (Decomposition, Pattern recognition, Abstraction, Algorithmic thinking),
                dan kolom F. Refleksi.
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

          {canImport && (
            <>
              <hr className="border-slate-200" />

              <form onSubmit={handleImport} className="space-y-3">
                <div>
                  <h4 className="text-sm font-bold text-[#0F2942]">
                    2. Impor Hasil dari Berkas Word (.docx)
                  </h4>
                  <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                    Unggah kembali berkas <span className="font-mono">.docx</span> yang telah diisi.
                    Sistem akan membaca Telaah Kasus, 4 Tahapan Berpikir Komputasional, dan F. Refleksi.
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
            </>
          )}
        </div>
      </div>
    </div>
  );
};
