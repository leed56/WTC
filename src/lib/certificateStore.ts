import QRCode from 'qrcode';
import { GemCertificate, INITIAL_CERTIFICATES } from './gemData';

const STORAGE_KEY = 'wtc_gem_lab_certificates_v1';

export async function generateQrDataUrl(text: string): Promise<string> {
  try {
    return await QRCode.toDataURL(text, {
      width: 256,
      margin: 1,
      color: {
        dark: '#0f172a',
        light: '#ffffff',
      },
    });
  } catch (err) {
    console.error('Failed to generate QR code', err);
    return '';
  }
}

export async function generatePvcQrDataUrl(text: string): Promise<string> {
  try {
    return await QRCode.toDataURL(text, {
      width: 512,
      margin: 4,
      errorCorrectionLevel: 'M',
      color: {
        dark: '#000000',
        light: '#FFFFFF',
      },
    });
  } catch (err) {
    console.error('Failed to generate PVC QR code', err);
    return '';
  }
}

export function getStoredCertificates(): GemCertificate[] {
  if (typeof window === 'undefined') {
    return INITIAL_CERTIFICATES;
  }

  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(INITIAL_CERTIFICATES));
      return INITIAL_CERTIFICATES;
    }
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return parsed;
    }
    return INITIAL_CERTIFICATES;
  } catch (e) {
    console.error('Error reading certificates from localStorage', e);
    return INITIAL_CERTIFICATES;
  }
}

export function saveCertificates(certs: GemCertificate[]): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(certs));
  } catch (e) {
    console.error('Error saving certificates to localStorage', e);
  }
}

export function findCertificateByNumber(reportNumber: string): GemCertificate | null {
  const clean = reportNumber.trim().toUpperCase();
  const certs = getStoredCertificates();
  return certs.find((c) => c.reportNumber.trim().toUpperCase() === clean) || null;
}

export function addOrUpdateCertificate(cert: GemCertificate): void {
  const certs = getStoredCertificates();
  const existingIndex = certs.findIndex(
    (c) => c.reportNumber.trim().toUpperCase() === cert.reportNumber.trim().toUpperCase()
  );

  if (existingIndex >= 0) {
    certs[existingIndex] = cert;
  } else {
    certs.unshift(cert);
  }
  saveCertificates(certs);
}

export function removeCertificate(reportNumber: string): void {
  const clean = reportNumber.trim().toUpperCase();
  const certs = getStoredCertificates().filter(
    (c) => c.reportNumber.trim().toUpperCase() !== clean
  );
  saveCertificates(certs);
}

export function resetToDefaultCertificates(): GemCertificate[] {
  if (typeof window !== 'undefined') {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(INITIAL_CERTIFICATES));
  }
  return INITIAL_CERTIFICATES;
}

export async function fetchCertificatesFromApi(): Promise<GemCertificate[]> {
  try {
    const res = await fetch('/api/certificates', { cache: 'no-store' });
    if (!res.ok) return getStoredCertificates();
    const data = await res.json();
    if (Array.isArray(data?.certificates) && data.source === 'supabase') {
      saveCertificates(data.certificates);
      return data.certificates;
    }
  } catch {
    // Fall back to localStorage
  }
  return getStoredCertificates();
}

export async function findCertificateFromApi(
  reportNumber: string
): Promise<GemCertificate | null> {
  const clean = reportNumber.trim().toUpperCase();
  if (!clean) return null;

  const response = await fetch(
    `/api/certificates?reportNumber=${encodeURIComponent(clean)}`,
    { cache: 'no-store' }
  );
  if (!response.ok) throw new Error('Live registry unavailable.');
  return (await response.json()).certificate ?? null;
}

export async function saveCertificateToApi(
  cert: GemCertificate
): Promise<{ ok: boolean; source: string; error?: string }> {
  try {
    const res = await fetch('/api/certificates', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(cert),
    });
    const data = await res.json();
    if (!res.ok) {
      return { ok: false, source: 'local-fallback', error: data?.error };
    }
    addOrUpdateCertificate(cert);
    return { ok: true, source: data?.source || 'supabase' };
  } catch {
    return { ok: false, source: 'local-fallback', error: 'Network error' };
  }
}

const EXCLUDED_REPORT_NUMBERS = new Set(['WTC-26-401922']);

export function getNextSequentialReportNumber(existingNumbers: string[]): string {
  let maxSeq = 0;
  for (const raw of existingNumbers) {
    const clean = String(raw || '').trim().toUpperCase();
    if (!clean || EXCLUDED_REPORT_NUMBERS.has(clean)) continue;
    const match = clean.match(/^WTC-26-(\d{4})$/);
    if (match) {
      const n = Number(match[1]);
      // Ignore legacy random 4-digit IDs (>= 9000) so sequential numbering stays clean (0001, 0002, ...)
      if (!Number.isNaN(n) && n < 9000 && n > maxSeq) {
        maxSeq = n;
      }
    }
  }
  // Series restarts at 1001 from 21 Nov 2026 (earlier reports 0001-0011 stay untouched)
  return `WTC-26-${String(Math.max(maxSeq, 1000) + 1).padStart(4, '0')}`;
}

export async function fetchNextReportNumber(extraExisting: string[] = []): Promise<string> {
  const collected: string[] = [...extraExisting];

  try {
    const [certRes, jobRes] = await Promise.all([
      fetch('/api/certificates', { cache: 'no-store' }).then((r) => r.json()).catch(() => null),
      fetch('/api/jobs', { cache: 'no-store' }).then((r) => r.json()).catch(() => null),
    ]);
    let loadedFromApi = false;
    if (Array.isArray(certRes?.certificates)) {
      loadedFromApi = true;
      for (const c of certRes.certificates) {
        if (c?.reportNumber) collected.push(String(c.reportNumber));
      }
    }
    if (Array.isArray(jobRes?.jobs)) {
      loadedFromApi = true;
      for (const j of jobRes.jobs) {
        if (j?.report_number) collected.push(String(j.report_number));
      }
    }
    if (!loadedFromApi && typeof window !== 'undefined') {
      for (const c of getStoredCertificates()) {
        if (c?.reportNumber) collected.push(c.reportNumber);
      }
    }
  } catch {
    if (typeof window !== 'undefined') {
      for (const c of getStoredCertificates()) {
        if (c?.reportNumber) collected.push(c.reportNumber);
      }
    }
  }

  return getNextSequentialReportNumber(collected);
}

export async function deleteCertificateFromApi(
  reportNumber: string
): Promise<{ ok: boolean; error?: string }> {
  removeCertificate(reportNumber);
  try {
    const res = await fetch(
      `/api/certificates?reportNumber=${encodeURIComponent(reportNumber)}`,
      { method: 'DELETE' }
    );
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      return { ok: false, error: data?.error || `HTTP ${res.status}` };
    }
    return { ok: true };
  } catch {
    return { ok: true };
  }
}
