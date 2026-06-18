import { formatDistanceToNow, format } from 'date-fns';

export function formatKES(amount) {
  if (amount === null || amount === undefined) return 'KSh 0';
  return `KSh ${Number(amount).toLocaleString('en-KE', { minimumFractionDigits: 0, maximumFractionDigits: 0 })}`;
}

export function formatDate(date) {
  if (!date) return '—';
  return format(new Date(date), 'dd MMM yyyy');
}

export function formatDateTime(date) {
  if (!date) return '—';
  return format(new Date(date), 'dd MMM yyyy, HH:mm');
}

export function timeAgo(date) {
  if (!date) return '—';
  return formatDistanceToNow(new Date(date), { addSuffix: true });
}

export function statusBadge(status) {
  const map = {
    ACTIVE: 'badge-active',
    SUSPENDED: 'badge-suspended',
    TERMINATED: 'badge-suspended',
    PENDING: 'badge-pending',
    PAID: 'badge-paid',
    OVERDUE: 'badge-overdue',
    CANCELLED: 'badge-offline',
    COMPLETED: 'badge-paid',
    FAILED: 'badge-suspended',
  };
  return map[status] || 'badge-pending';
}

export function cn(...classes) {
  return classes.filter(Boolean).join(' ');
}
