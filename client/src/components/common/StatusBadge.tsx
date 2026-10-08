import type { ReportStatus } from '@roadsense/shared';

interface StatusBadgeProps {
  status: ReportStatus;
}

const STATUS_CONFIG: Record<
  ReportStatus,
  { label: string; className: string; icon: string }
> = {
  created: { label: 'Created', className: 'bg-gray-100 text-gray-700', icon: '○' },
  image_ready: { label: 'Image ready', className: 'bg-blue-100 text-blue-700', icon: '📷' },
  location_ready: { label: 'Location ready', className: 'bg-blue-100 text-blue-700', icon: '📍' },
  analysing: { label: 'Analysing…', className: 'bg-yellow-100 text-yellow-700', icon: '⏳' },
  analysed: { label: 'Analysed', className: 'bg-green-100 text-green-700', icon: '✓' },
  routing: { label: 'Routing…', className: 'bg-yellow-100 text-yellow-700', icon: '⏳' },
  routed: { label: 'Routed', className: 'bg-green-100 text-green-700', icon: '✓' },
  duplicate_check: { label: 'Checking duplicates…', className: 'bg-yellow-100 text-yellow-700', icon: '⏳' },
  complaint_ready: { label: 'Complaint ready', className: 'bg-green-100 text-green-700', icon: '📄' },
  review: { label: 'In review', className: 'bg-blue-100 text-blue-700', icon: '👁' },
  handoff_opened: { label: 'Channel opened', className: 'bg-blue-100 text-blue-700', icon: '↗' },
  submitted_by_user: { label: 'Submitted', className: 'bg-green-100 text-green-700', icon: '✓' },
  reference_recorded: { label: 'Reference recorded', className: 'bg-green-200 text-green-800', icon: '🔖' },
  needs_review: { label: 'Needs review', className: 'bg-orange-100 text-orange-700', icon: '⚠' },
  unrouted: { label: 'Unrouted', className: 'bg-red-100 text-red-700', icon: '⚠' },
  duplicate: { label: 'Possible duplicate', className: 'bg-orange-100 text-orange-700', icon: '⚠' },
  cancelled: { label: 'Cancelled', className: 'bg-gray-100 text-gray-500', icon: '✕' },
  failed: { label: 'Failed', className: 'bg-red-100 text-red-700', icon: '✕' },
};

/**
 * StatusBadge displays a report's lifecycle status as a coloured pill.
 * Each status maps to a text label, icon, and accessible aria-label.
 */
export function StatusBadge({ status }: StatusBadgeProps) {
  const config = STATUS_CONFIG[status] ?? {
    label: status,
    className: 'bg-gray-100 text-gray-700',
    icon: '?',
  };

  return (
    <span
      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium ${config.className}`}
      aria-label={`Status: ${config.label}`}
    >
      <span aria-hidden="true">{config.icon}</span>
      {config.label}
    </span>
  );
}
