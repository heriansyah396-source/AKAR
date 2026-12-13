import React, { useEffect, useState } from 'react';
import { Download, FileText, X } from 'lucide-react';
import type { EvidenceItem } from '../types';

interface EvidencePreviewModalProps {
  item: EvidenceItem | null;
  onClose: () => void;
}

export const EvidencePreviewModal: React.FC<EvidencePreviewModalProps> = ({ item, onClose }) => {
  const [blobUrl, setBlobUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let activeUrl: string | null = null;
    let cancelled = false;

    if (!item) {
      setBlobUrl(null);
      return;
    }

    if (!item.data_url) {
      setBlobUrl(null);
      setError('Data berkas bukti tidak tersedia.');
      return;
    }

    setLoading(true);
    setError('');
    fetch(item.data_url)
      .then((res) => res.blob())
      .then((blob) => {
        if (cancelled) return;
        activeUrl = URL.createObjectURL(blob);
        setBlobUrl(activeUrl);
      })
      .catch((err) => {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : 'Gagal memuat pratinjau berkas.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
      if (activeUrl) URL.revokeObjectURL(activeUrl);
    };
  }, [item?.id, item?.data_url]);

  if (!item) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 no-print">
      <div className="bg-white border border-slate-200 rounded-xl w-full max-w-3xl max-h-[90vh] flex flex-col overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-4">
          <div className="min-w-0">
            <h3 className="text-sm font-bold text-slate-900 truncate">{item.original_name}</h3>
            {item.caption && (
              <p className="text-xs text-slate-500 truncate mt-0.5">{item.caption}</p>
            )}
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {blobUrl && (
              <a
                href={blobUrl}
                download={item.original_name}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0F2942] hover:bg-[#163859] text-white text-xs font-medium"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Unduh</span>
              </a>
            )}
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100"
              aria-label="Tutup pratinjau"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-auto p-5 bg-slate-50 flex items-center justify-center min-h-[320px]">
          {loading ? (
            <p className="text-sm text-slate-500">Memuat berkas bukti...</p>
          ) : error ? (
            <p className="text-sm text-red-600">{error}</p>
          ) : blobUrl && item.file_type === 'image' ? (
            <img
              src={blobUrl}
              alt={item.caption || item.original_name}
              referrerPolicy="no-referrer"
              className="max-w-full max-h-[70vh] rounded-lg border border-slate-200 object-contain bg-white"
            />
          ) : blobUrl && item.file_type === 'pdf' ? (
            <iframe
              src={blobUrl}
              title={item.original_name}
              className="w-full h-[68vh] rounded-lg border border-slate-200 bg-white"
            />
          ) : (
            <div className="text-center max-w-sm">
              <FileText className="w-12 h-12 text-slate-400 mx-auto mb-3" />
              <p className="text-sm font-medium text-slate-800">{item.original_name}</p>
              <p className="text-xs text-slate-500 mt-1">
                Dokumen Word tidak dapat dipratinjau langsung di browser. Silakan unduh untuk
                membukanya.
              </p>
              {blobUrl && (
                <a
                  href={blobUrl}
                  download={item.original_name}
                  className="mt-4 inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#15803D] hover:bg-[#166534] text-white text-xs font-medium"
                >
                  <Download className="w-4 h-4" />
                  <span>Unduh Dokumen</span>
                </a>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
