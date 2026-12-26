import type { Role } from '../shared/types.ts';

let currentRole: Role = 'officer';
let currentUserId = 'usr-officer-1';

export function setApiRole(role: Role) {
  currentRole = role;
  if (role === 'admin') currentUserId = 'usr-admin-1';
  else if (role === 'doctor') currentUserId = 'usr-doctor-1';
  else currentUserId = 'usr-officer-1';
}

export async function apiFetch<T>(url: string, init?: RequestInit): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'x-demo-role': currentRole,
    'x-demo-user-id': currentUserId,
    ...(init?.headers as Record<string, string> | undefined),
  };
  const res = await fetch(url, { ...init, headers });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error((data as { error?: string }).error || `Request failed (${res.status})`);
  }
  return data as T;
}
