import { api } from './api';

export type ScanResult = {
  type: 'product' | 'spare_part';
  id: number;
  name: string;
  barcode: string;
  price: number;
  stock: number;
};

function extractPayload(raw: any): any {
  if (!raw) return null;

  if (Array.isArray(raw)) return raw[0] ?? null;

  const direct = raw?.data ?? raw;
  if (Array.isArray(direct)) return direct[0] ?? null;

  return (
    direct?.product ??
    direct?.spare_part ??
    direct?.item ??
    direct?.result ??
    direct?.data?.product ??
    direct?.data?.spare_part ??
    direct?.data?.item ??
    direct
  );
}

function toScanResult(payload: any, fallbackBarcode: string): ScanResult | null {
  if (!payload || payload.id == null) return null;

  return {
    type: (payload.type ?? 'product') as 'product' | 'spare_part',
    id: Number(payload.id),
    name: String(payload.name ?? ''),
    barcode: String(payload.barcode ?? fallbackBarcode),
    price: Number(payload.price ?? 0),
    stock: Number(payload.stock ?? 0),
  };
}

export async function findProductByBarcode(
  barcode: string
): Promise<ScanResult | null> {
  const normalizedBarcode = String(barcode ?? '')
    .trim()
    .replace(/\s+/g, '');
  if (!normalizedBarcode) return null;

  const compactBarcode = normalizedBarcode.replace(/[-_.]/g, '');
  const candidates = new Set<string>([normalizedBarcode, compactBarcode]);
  if (/^\d+$/.test(normalizedBarcode)) {
    if (normalizedBarcode.length === 12) candidates.add(`0${normalizedBarcode}`);
    if (normalizedBarcode.length === 13 && normalizedBarcode.startsWith('0')) {
      candidates.add(normalizedBarcode.slice(1));
    }
  }
  if (/^\d+$/.test(compactBarcode)) {
    if (compactBarcode.length === 12) candidates.add(`0${compactBarcode}`);
    if (compactBarcode.length === 13 && compactBarcode.startsWith('0')) {
      candidates.add(compactBarcode.slice(1));
    }
  }

  for (const candidate of candidates) {
    try {
      const res = await api.get(`/products/barcode/${candidate}`);
      const payload = extractPayload(res.data);
      const parsed = toScanResult(payload, candidate);
      if (parsed) return parsed;
    } catch (err: any) {
      if (err.response?.status === 404) continue;
      throw new Error('Network error');
    }
  }

  return null;
}
