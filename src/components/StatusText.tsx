import type { CaseStatus, RiskResult, RuleFindingState } from '../shared/types.ts';

export function statusColorClass(status: CaseStatus): string {
  switch (status) {
    case 'Approved':
      return 'text-emerald-800';
    case 'Ready for review':
    case 'Submitted':
      return 'text-teal-800';
    case 'Needs documents':
    case 'Needs info':
      return 'text-amber-800';
    case 'Denied':
    case 'Appeal':
      return 'text-red-800';
    default:
      return 'text-slate-600';
  }
}

export function riskColorClass(band: RiskResult['band'] | undefined): string {
  if (band === 'High') return 'text-red-800';
  if (band === 'Medium') return 'text-amber-800';
  return 'text-emerald-800';
}

export function findingStateLabel(state: RuleFindingState): { text: string; cls: string } {
  switch (state) {
    case 'met':
      return { text: 'Met', cls: 'text-emerald-800' };
    case 'outdated':
      return { text: 'Outdated', cls: 'text-amber-800' };
    case 'unclear':
      return { text: 'Unclear (counts as missing)', cls: 'text-red-800' };
    default:
      return { text: 'Missing', cls: 'text-red-800' };
  }
}

export function formatMoney(amount: number, currency: 'BDT' | 'USD'): string {
  return `${currency} ${Number(amount || 0).toLocaleString('en-US')}`;
}
