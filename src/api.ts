let memoryToken: string | null = null;

export function setAuthToken(token: string | null): void {
  memoryToken = token;
}

export function getAuthToken(): string | null {
  return memoryToken;
}

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

export async function apiRequest<T>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const headers = new Headers(options.headers || {});
  if (!headers.has('X-Requested-With')) {
    headers.set('X-Requested-With', 'AKAR-Client');
  }
  if (memoryToken) {
    headers.set('Authorization', `Bearer ${memoryToken}`);
  }
  if (
    options.body &&
    !(options.body instanceof FormData) &&
    !headers.has('Content-Type')
  ) {
    headers.set('Content-Type', 'application/json');
  }

  const res = await fetch(`/api${path}`, {
    ...options,
    headers,
  });

  const text = await res.text();
  let data: unknown = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = null;
    }
  }

  if (!res.ok) {
    const errMsg =
      (data && typeof data === 'object' && 'error' in data && typeof (data as { error: unknown }).error === 'string'
        ? (data as { error: string }).error
        : null) || `Permintaan gagal (${res.status})`;
    throw new ApiError(errMsg, res.status);
  }

  return data as T;
}

export async function fetchEvidenceBlob(evidenceId: number): Promise<{ url: string; mime: string }> {
  const headers = new Headers();
  if (memoryToken) {
    headers.set('Authorization', `Bearer ${memoryToken}`);
  }
  const res = await fetch(`/api/evidence/${evidenceId}/file`, { headers });
  if (!res.ok) {
    throw new ApiError('Gagal mengunduh berkas bukti.', res.status);
  }
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  return { url, mime: blob.type };
}

export async function downloadImportTemplate(
  monitoringId?: number | null
): Promise<void> {
  const headers = new Headers();
  if (memoryToken) {
    headers.set('Authorization', `Bearer ${memoryToken}`);
  }
  const params = new URLSearchParams();
  if (monitoringId) {
    params.set('monitoring_id', String(monitoringId));
  }
  const qs = params.toString();
  const res = await fetch(`/api/import/template${qs ? `?${qs}` : ''}`, { headers });
  if (!res.ok) {
    let msg = 'Gagal mengunduh format Word (.docx).';
    try {
      const data = await res.json();
      if (data?.error) msg = data.error;
    } catch {
      // ignore
    }
    throw new ApiError(msg, res.status);
  }
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = monitoringId
    ? `format-impor-akar-pemantauan-${monitoringId}.docx`
    : 'format-impor-hasil-akar.docx';
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export interface ImportSummary {
  ok: boolean;
  createdMonitoringCount: number;
  updatedDetailsCount: number;
}

export async function importResultsFile(file: File): Promise<ImportSummary> {
  const fd = new FormData();
  fd.append('file', file);
  return apiRequest<ImportSummary>('/import/results', {
    method: 'POST',
    body: fd,
  });
}

export async function downloadCoachingDocx(id: number): Promise<void> {
  const headers = new Headers();
  if (memoryToken) {
    headers.set('Authorization', `Bearer ${memoryToken}`);
  }
  const res = await fetch(`/api/coaching/${id}/docx`, { headers });
  if (!res.ok) {
    let msg = 'Gagal mengunduh dokumen Word (.docx).';
    try {
      const data = await res.json();
      if (data?.error) msg = data.error;
    } catch {
      // ignore
    }
    throw new ApiError(msg, res.status);
  }
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `pembinaan-refleksi-akar-${id}.docx`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export async function downloadCoachingTemplate(coachingId?: number | null): Promise<void> {
  const headers = new Headers();
  if (memoryToken) {
    headers.set('Authorization', `Bearer ${memoryToken}`);
  }
  const qs = coachingId ? `?id=${coachingId}` : '';
  const res = await fetch(`/api/coaching/template${qs}`, { headers });
  if (!res.ok) {
    let msg = 'Gagal mengunduh format Word (.docx).';
    try {
      const data = await res.json();
      if (data?.error) msg = data.error;
    } catch {
      // ignore
    }
    throw new ApiError(msg, res.status);
  }
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = coachingId
    ? `format-impor-pembinaan-${coachingId}.docx`
    : 'format-impor-pembinaan-refleksi-akar.docx';
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export interface CoachingImportSummary {
  ok: boolean;
  id: number;
  createdCount: number;
  updatedCount: number;
}

export async function importCoachingDocx(file: File): Promise<CoachingImportSummary> {
  const fd = new FormData();
  fd.append('file', file);
  return apiRequest<CoachingImportSummary>('/coaching/import', {
    method: 'POST',
    body: fd,
  });
}

export async function downloadComputationalDocx(id: number): Promise<void> {
  const headers = new Headers();
  if (memoryToken) {
    headers.set('Authorization', `Bearer ${memoryToken}`);
  }
  const res = await fetch(`/api/computational/${id}/docx`, { headers });
  if (!res.ok) {
    let msg = 'Gagal mengunduh dokumen Word (.docx).';
    try {
      const data = await res.json();
      if (data?.error) msg = data.error;
    } catch {
      // ignore
    }
    throw new ApiError(msg, res.status);
  }
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `analisis-komputasional-akar-${id}.docx`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export async function downloadComputationalTemplate(analysisId?: number | null): Promise<void> {
  const headers = new Headers();
  if (memoryToken) {
    headers.set('Authorization', `Bearer ${memoryToken}`);
  }
  const qs = analysisId ? `?id=${analysisId}` : '';
  const res = await fetch(`/api/computational/template${qs}`, { headers });
  if (!res.ok) {
    let msg = 'Gagal mengunduh format Word (.docx).';
    try {
      const data = await res.json();
      if (data?.error) msg = data.error;
    } catch {
      // ignore
    }
    throw new ApiError(msg, res.status);
  }
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = analysisId
    ? `format-impor-analisis-komputasional-${analysisId}.docx`
    : 'format-impor-analisis-komputasional-akar.docx';
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export interface ComputationalImportSummary {
  ok: boolean;
  id: number;
  createdCount: number;
  updatedCount: number;
}

export async function importComputationalDocx(file: File): Promise<ComputationalImportSummary> {
  const fd = new FormData();
  fd.append('file', file);
  return apiRequest<ComputationalImportSummary>('/computational/import', {
    method: 'POST',
    body: fd,
  });
}



