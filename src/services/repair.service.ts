import { api } from './api';

export type Repair = {
  id: number;
  customer_name: string;
  customer_phone: string;
  device_model: string;
  problem_description: string;
  status: 'pending' | 'in_progress' | 'completed' | 'delivered' | 'cancelled';
  total_cost: number;
  created_at: string;
  updated_at: string;
};

export type PaginatedResponse<T> = {
  data: T[];
  current_page: number;
  last_page: number;
  total: number;
};

const REPAIR_STATUSES: Repair['status'][] = [
  'pending',
  'in_progress',
  'completed',
  'delivered',
  'cancelled',
];

function normalizeRepair(raw: any): Repair {
  const status = REPAIR_STATUSES.includes(raw?.status) ? raw.status : 'pending';

  return {
    ...raw,
    id: Number(raw?.id),
    customer_name: String(raw?.customer_name ?? ''),
    customer_phone: String(raw?.customer_phone ?? ''),
    device_model: String(raw?.device_model ?? ''),
    problem_description: String(raw?.problem_description ?? ''),
    status,
    total_cost: Number(raw?.total_cost ?? 0),
    created_at: String(raw?.created_at ?? ''),
    updated_at: String(raw?.updated_at ?? ''),
  };
}

function extractRepair(raw: any): Repair {
  const candidate = raw?.repair ?? raw?.data?.repair ?? raw?.data ?? raw;
  if (!candidate || Array.isArray(candidate) || !Number.isFinite(Number(candidate.id))) {
    throw new Error('Invalid repair response');
  }
  return normalizeRepair(candidate);
}

export async function fetchRepairs(params?: {
  page?: number;
  search?: string;
  status?: Repair['status'];
}): Promise<PaginatedResponse<Repair>> {
  const res = await api.get('/repairs', { params });
  const body = res.data;
  const pagination = Array.isArray(body?.data)
    ? body
    : Array.isArray(body?.data?.data)
      ? body.data
      : Array.isArray(body)
        ? { data: body, current_page: 1, last_page: 1, total: body.length }
        : null;

  if (!pagination) throw new Error('Invalid repairs response');

  const repairs = pagination.data
    .filter((item: any) => Number.isFinite(Number(item?.id)))
    .map(normalizeRepair);

  return {
    data: repairs,
    current_page: Number(pagination.current_page ?? 1),
    last_page: Number(pagination.last_page ?? 1),
    total: Number(pagination.total ?? repairs.length),
  };
}

export async function createRepair(payload: {
  customer_name: string;
  customer_phone: string;
  device_model: string;
  imei?: string;
  problem_description: string;
  total_cost?: number;
  status?: 'pending' | 'in_progress' | 'completed' | 'delivered' | 'cancelled';
  parts?: {
    part_name: string;
    quantity: number;
    cost: number;
  }[];
}) {
  const res = await api.post('/repairs', payload);
  return res.data;
}

export async function fetchRepair(id: number) {
  const res = await api.get(`/repairs/${id}`);
  return extractRepair(res.data);
}

export async function updateRepair(
  id: number,
  payload: {
    status?: 'pending' | 'in_progress' | 'completed' | 'delivered' | 'cancelled';
    total_cost?: number;
  }
) {
  const res = await api.patch(`/repairs/${id}`, payload);
  return extractRepair(res.data);
}
