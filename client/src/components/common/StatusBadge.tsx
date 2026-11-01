import type { ReportStatus } from '@roadsense/shared';

interface StatusBadgeProps {
  status: ReportStatus;
}

const STATUS_CONFIG: Record<
  ReportStatus,
  { label: string; className: string; icon: string }
> = {
  created: {
    label: 'Draft',
    className: 'bg-slate-100 text-slate-700 border border-slate-200',
    icon: '○',
  },
  image_ready: {
    label: 'Photo Ready',
    className: 'bg-blue-50 text-blue-700 border border-blue-200',
    icon: '📷',
  },
  location_ready: {
    label: 'Location Ready',
    className: 'bg-blue-50 text-blue-700 border border-blue-200',
    icon: '📍',
  },
  analysing: {
    label: 'Analyzing Road…',
    className: 'bg-amber-50 text-amber-800 border border-amber-200 animate-pulse',
    icon: '⏳',
  },
  analysed: {
    label: 'Analyzed',
    className: 'bg-emerald-50 text-emerald-700 border border-emerald-200',
    icon: '✓',
  },
  routing: {
    label: 'Routing Channel…',
    className: 'bg-amber-50 text-amber-800 border border-amber-200 animate-pulse',
    icon: '⏳',
  },
  routed: {
    label: 'Routed',
    className: 'bg-emerald-50 text-emerald-800 border border-emerald-200',
    icon: '✓',
  },
  duplicate_check: {
    label: 'Checking Duplicates…',
    className: 'bg-amber-50 text-amber-800 border border-amber-200',
    icon: '⏳',
  },
  complaint_ready: {
    label: 'Complaint Ready',
    className: 'bg-blue-50 text-blue-800 border border-blue-200',
    icon: '📄',
  },
  review: {
    label: 'In Review',
    className: 'bg-indigo-50 text-indigo-700 border border-indigo-200',
    icon: '👁',
  },
  handoff_opened: {
    label: 'Channel Opened',
    className: 'bg-blue-50 text-blue-800 border border-blue-200',
    icon: '↗',
  },
  submitted_by_user: {
    label: 'Submitted by Citizen',
    className: 'bg-emerald-50 text-emerald-800 border border-emerald-300 font-semibold',
    icon: '✓',
  },
  reference_recorded: {
    label: 'Reference Recorded',
    className: 'bg-purple-50 text-purple-800 border border-purple-200 font-semibold',
    icon: '🔖',
  },
  acknowledged: {
    label: 'Authority Acknowledged',
    className: 'bg-indigo-50 text-indigo-800 border border-indigo-200 font-semibold',
    icon: '📨',
  },
  in_progress: {
    label: 'Under Review / Assigned',
    className: 'bg-amber-50 text-amber-900 border border-amber-300 font-semibold',
    icon: '🛠',
  },
  resolution_submitted: {
    label: 'Resolution Submitted',
    className: 'bg-teal-50 text-teal-800 border border-teal-300 font-semibold',
    icon: '📸',
  },
  resolved: {
    label: 'Verified Resolved',
    className: 'bg-emerald-50 text-emerald-900 border border-emerald-400 font-bold',
    icon: '✓',
  },
  rejected_closure: {
    label: 'Closure Rejected',
    className: 'bg-rose-50 text-rose-800 border border-rose-300 font-semibold',
    icon: '✕',
  },
  needs_review: {
    label: 'Needs Review',
    className: 'bg-amber-50 text-amber-800 border border-amber-300',
    icon: '⚠',
  },
  unrouted: {
    label: 'Unrouted',
    className: 'bg-slate-100 text-slate-700 border border-slate-300',
    icon: 'ℹ',
  },
  duplicate: {
    label: 'Possible Duplicate',
    className: 'bg-amber-50 text-amber-800 border border-amber-300',
    icon: '⚠',
  },
  cancelled: {
    label: 'Cancelled',
    className: 'bg-slate-100 text-slate-500 border border-slate-200',
    icon: '✕',
  },
  failed: {
    label: 'Failed',
    className: 'bg-red-50 text-red-700 border border-red-200',
    icon: '✕',
  },
};

/**
 * StatusBadge displays a report's lifecycle status as a polished civic chip.
 */
export function StatusBadge({ status }: StatusBadgeProps) {
  const config = STATUS_CONFIG[status] ?? {
    label: status,
    className: 'bg-slate-100 text-slate-700 border border-slate-200',
    icon: '?',
  };

  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium tracking-tight ${config.className}`}
      aria-label={`Status: ${config.label}`}
    >
      <span aria-hidden="true" className="text-[11px] font-bold">
        {config.icon}
      </span>
      <span>{config.label}</span>
    </span>
  );
}
