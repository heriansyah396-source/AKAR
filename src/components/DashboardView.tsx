import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  Building2,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Eye,
  Plus,
  Users,
} from 'lucide-react';
import { getDashboardData } from '../services/firestoreService';
import type { DashboardData, User } from '../types';

interface DashboardViewProps {
  user: User;
  onCreateMonitoring: () => void;
  onGoToSchools: () => void;
  onGoToTeachers: () => void;
  onGoToFollowUps: () => void;
  onViewMonitoring: (id: string) => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  user,
  onCreateMonitoring,
  onGoToSchools,
  onGoToTeachers,
  onGoToFollowUps,
  onViewMonitoring,
}) => {
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    setLoading(true);
    setError('');
    getDashboardData(user)
      .then((res) => setData(res))
      .catch((err) =>
        setError(err instanceof Error ? err.message : 'Gagal memuat ringkasan dashboard.')
      )
      .finally(() => setLoading(false));
  }, [user]);

  const canCreate = user.role === 'pengawas' || user.role === 'kepala_sekolah';

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
          {[1, 2, 3, 4, 5].map((i) => (
            <div key={i} className="h-28 bg-white border border-slate-200 rounded-xl animate-pulse" />
          ))}
        </div>
        <div className="h-64 bg-white border border-slate-200 rounded-xl animate-pulse" />
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="p-6 bg-red-50 border border-red-200 rounded-xl text-sm text-red-700">
        {error || 'Gagal memuat data dashboard.'}
      </div>
    );
  }

  const statCards = [
    {
      label: 'Jumlah Sekolah',
      value: data.stats.totalSchools,
      icon: Building2,
      action: onGoToSchools,
      accent: 'text-[#0F2942]',
    },
    {
      label: 'Jumlah Guru',
      value: data.stats.totalTeachers,
      icon: Users,
      action: onGoToTeachers,
      accent: 'text-[#0F2942]',
    },
    {
      label: 'Jumlah Pemantauan',
      value: data.stats.totalMonitoring,
      icon: ClipboardCheck,
      action: onCreateMonitoring,
      accent: 'text-[#0F2942]',
    },
    {
      label: 'Tindak Lanjut Selesai',
      value: data.stats.followUpCompleted,
      icon: CheckCircle2,
      action: onGoToFollowUps,
      accent: 'text-[#15803D]',
    },
    {
      label: 'Tindak Lanjut Belum Selesai',
      value: data.stats.followUpPending,
      icon: Clock,
      action: onGoToFollowUps,
      accent: 'text-amber-700',
    },
  ];

  return (
    <div className="space-y-8">
      {/* Top Intro + Primary Action */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="text-xl sm:text-2xl font-bold text-slate-900">
            Ringkasan Supervisi Akademik
          </h2>
          <p className="text-sm text-slate-600 mt-1">
            Menguatkan Akar Pembelajaran, Menumbuhkan Dampak pada Murid — seluruh angka bersumber
            langsung dari database cloud online.
          </p>
        </div>

        {canCreate && (
          <button
            type="button"
            onClick={onCreateMonitoring}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#15803D] hover:bg-[#166534] text-white text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Buat Pemantauan Baru</span>
          </button>
        )}
      </div>

      {/* 5 Stat Cards */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        {statCards.map((card) => {
          const Icon = card.icon;
          return (
            <button
              key={card.label}
              type="button"
              onClick={card.action}
              className="bg-white border border-slate-200 hover:border-slate-300 rounded-xl p-5 text-left transition-colors cursor-pointer flex flex-col justify-between"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-slate-600">{card.label}</span>
                <Icon className={`w-4 h-4 shrink-0 ${card.accent}`} />
              </div>
              <div className={`mt-4 text-3xl font-bold font-mono tabular-nums ${card.accent}`}>
                {card.value}
              </div>
            </button>
          );
        })}
      </section>

      {/* Ringkasan Tujuh Aspek */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
          <div>
            <h3 className="text-base font-bold text-[#0F2942]">
              Ringkasan Tujuh Aspek Pemantauan PM & KKA
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Rekapitulasi keterisian catatan kritis, bukti empiris, dan progres tindak lanjut per
              aspek tanpa pemeringkatan skor.
            </p>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-600">
                <th className="py-3 px-4">Aspek Pemantauan</th>
                <th className="py-3 px-4 text-right">Observasi</th>
                <th className="py-3 px-4 text-right">Catatan Kritis</th>
                <th className="py-3 px-4 text-right">Bukti Ada</th>
                <th className="py-3 px-4 text-right">Belum</th>
                <th className="py-3 px-4 text-right">Proses</th>
                <th className="py-3 px-4 text-right">Selesai</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 text-sm">
              {data.aspectSummary.map((row) => (
                <tr key={row.aspectNumber} className="hover:bg-slate-50/70">
                  <td className="py-3 px-4">
                    <span className="font-mono text-xs text-slate-500 mr-2 tabular-nums">
                      {String(row.aspectNumber).padStart(2, '0')}.
                    </span>
                    <span className="font-medium text-slate-900">{row.aspectName}</span>
                  </td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700">
                    {row.totalObservations}
                  </td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700">
                    {row.withNotes}
                  </td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700">
                    {row.withEvidence}
                  </td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-600">
                    {row.followUpPending}
                  </td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums text-amber-700">
                    {row.followUpProcess}
                  </td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-[#15803D]">
                    {row.followUpDone}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Daftar Pemantauan Terbaru */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
          <div>
            <h3 className="text-base font-bold text-[#0F2942]">Daftar Pemantauan Terbaru</h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Delapan sesi observasi terkini beserta status kelengkapan bukti dan tindak lanjut.
            </p>
          </div>
          <button
            type="button"
            onClick={onGoToFollowUps}
            className="inline-flex items-center gap-1 text-xs font-semibold text-[#0F2942] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
          >
            <span>Lihat Tindak Lanjut</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {data.recentMonitoring.length === 0 ? (
          <div className="p-10 text-center">
            <ClipboardCheck className="w-8 h-8 text-slate-300 mx-auto mb-3" />
            <p className="text-sm font-medium text-slate-700">Belum ada data pemantauan</p>
            <p className="text-xs text-slate-500 mt-1 max-w-md mx-auto">
              Mulai alur kerja dengan menambahkan data sekolah dan guru, lalu buat pemantauan
              akademik tujuh aspek PM & KKA.
            </p>
            {canCreate && (
              <div className="mt-4 flex flex-wrap items-center justify-center gap-2.5">
                <button
                  type="button"
                  onClick={onGoToSchools}
                  className="px-3.5 py-2 rounded-lg border border-slate-300 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  Kelola Sekolah
                </button>
                <button
                  type="button"
                  onClick={onCreateMonitoring}
                  className="px-3.5 py-2 rounded-lg bg-[#15803D] hover:bg-[#166534] text-white text-xs font-medium cursor-pointer"
                >
                  Buat Pemantauan Pertama
                </button>
              </div>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-600">
                  <th className="py-3 px-4">Tanggal</th>
                  <th className="py-3 px-4">Guru & Sekolah</th>
                  <th className="py-3 px-4">Mapel & Topik</th>
                  <th className="py-3 px-4 text-right">Bukti Empiris</th>
                  <th className="py-3 px-4 text-right">Tindak Lanjut</th>
                  <th className="py-3 px-4 text-right">Laporan</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-sm">
                {data.recentMonitoring.map((m) => (
                  <tr key={m.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4 font-mono text-xs tabular-nums text-slate-700 whitespace-nowrap">
                      {m.monitoring_date}
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-semibold text-slate-900">{m.teacher_name}</div>
                      <div className="text-xs text-slate-500 mt-0.5">{m.school_name}</div>
                    </td>
                    <td className="py-3 px-4">
                      <div className="text-slate-800">{m.subject_observed}</div>
                      <div className="text-xs text-slate-500 truncate max-w-xs mt-0.5">
                        {m.topic || '—'}
                      </div>
                    </td>
                    <td className="py-3 px-4 text-right font-mono text-xs tabular-nums text-slate-700 whitespace-nowrap">
                      {m.evidence_count}/7 aspek
                    </td>
                    <td className="py-3 px-4 text-right font-mono text-xs tabular-nums whitespace-nowrap">
                      <span
                        className={
                          m.follow_up_done_count === 7
                            ? 'text-[#15803D] font-semibold'
                            : 'text-amber-700 font-medium'
                        }
                      >
                        {m.follow_up_done_count}/7 selesai
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => onViewMonitoring(m.id)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-100 whitespace-nowrap cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>Buka</span>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
};
