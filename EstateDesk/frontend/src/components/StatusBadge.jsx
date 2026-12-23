const STATUS_STYLES = {
  Available: {
    dot: 'bg-[#1F6E4A]',
    text: 'text-[#1F6E4A]',
    wrap: 'bg-[#F3FAF6] border-[#CBE5D6]',
  },
  Pending: {
    dot: 'bg-[#B38B41]',
    text: 'text-[#72541D]',
    wrap: 'bg-[#FBF6EB] border-[#E7D6B1]',
  },
  Sold: {
    dot: 'bg-[#77746C]',
    text: 'text-[#57595D]',
    wrap: 'bg-[#F1EDE4] border-[#DED8CA]',
  },
  Rented: {
    dot: 'bg-[#475569]',
    text: 'text-[#334155]',
    wrap: 'bg-slate-100 border-slate-300',
  },
  Buy: {
    dot: 'bg-[#D1B273]',
    text: 'text-[#F8F6F1]',
    wrap: 'bg-[#181A1C] border-[#181A1C]',
  },
  Rent: {
    dot: 'bg-[#936F2B]',
    text: 'text-[#72541D]',
    wrap: 'bg-[#F6EFE2] border-[#E7D6B1]',
  },
  admin: {
    dot: 'bg-[#D1B273]',
    text: 'text-[#D1B273]',
    wrap: 'bg-[#181A1C] border-[#181A1C]',
  },
  user: {
    dot: 'bg-[#77746C]',
    text: 'text-[#57595D]',
    wrap: 'bg-[#F1EDE4] border-[#DED8CA]',
  },
  Approved: {
    dot: 'bg-[#1F6E4A]',
    text: 'text-[#1F6E4A]',
    wrap: 'bg-[#F3FAF6] border-[#CBE5D6]',
  },
  'Pending Approval': {
    dot: 'bg-[#B38B41]',
    text: 'text-[#72541D]',
    wrap: 'bg-[#FBF6EB] border-[#E7D6B1]',
  },
  Rejected: {
    dot: 'bg-[#9B2219]',
    text: 'text-[#9B2219]',
    wrap: 'bg-[#FDF3F2] border-[#E8C5C2]',
  },
  Draft: {
    dot: 'bg-[#77746C]',
    text: 'text-[#57595D]',
    wrap: 'bg-[#F1EDE4] border-[#DED8CA]',
  },
  New: {
    dot: 'bg-[#936F2B]',
    text: 'text-[#72541D]',
    wrap: 'bg-[#FBF6EB] border-[#E7D6B1]',
  },
  Contacted: {
    dot: 'bg-[#255D7A]',
    text: 'text-[#255D7A]',
    wrap: 'bg-[#F1F7FA] border-[#C5DCE8]',
  },
  'In Progress': {
    dot: 'bg-[#B38B41]',
    text: 'text-[#72541D]',
    wrap: 'bg-[#FBF6EB] border-[#E7D6B1]',
  },
  Closed: {
    dot: 'bg-[#1F6E4A]',
    text: 'text-[#1F6E4A]',
    wrap: 'bg-[#F3FAF6] border-[#CBE5D6]',
  },
  available: {
    dot: 'bg-[#1F6E4A]',
    text: 'text-[#1F6E4A]',
    wrap: 'bg-[#F3FAF6] border-[#CBE5D6]',
  },
  sold: {
    dot: 'bg-[#77746C]',
    text: 'text-[#57595D]',
    wrap: 'bg-[#F1EDE4] border-[#DED8CA]',
  },
  rented: {
    dot: 'bg-[#255D7A]',
    text: 'text-[#255D7A]',
    wrap: 'bg-[#F1F7FA] border-[#C5DCE8]',
  },
  not_seen: {
    dot: 'bg-[#B38B41]',
    text: 'text-[#72541D]',
    wrap: 'bg-[#FBF6EB] border-[#E7D6B1]',
  },
  removed: {
    dot: 'bg-[#9B2219]',
    text: 'text-[#9B2219]',
    wrap: 'bg-[#FDF3F2] border-[#E8C5C2]',
  },
  pending_verification: {
    dot: 'bg-[#B38B41]',
    text: 'text-[#72541D]',
    wrap: 'bg-[#FBF6EB] border-[#E7D6B1]',
  },
  pending_review: {
    dot: 'bg-[#B38B41]',
    text: 'text-[#72541D]',
    wrap: 'bg-[#FBF6EB] border-[#E7D6B1]',
  },
  approved: {
    dot: 'bg-[#1F6E4A]',
    text: 'text-[#1F6E4A]',
    wrap: 'bg-[#F3FAF6] border-[#CBE5D6]',
  },
  rejected: {
    dot: 'bg-[#9B2219]',
    text: 'text-[#9B2219]',
    wrap: 'bg-[#FDF3F2] border-[#E8C5C2]',
  },
  completed: {
    dot: 'bg-[#1F6E4A]',
    text: 'text-[#1F6E4A]',
    wrap: 'bg-[#F3FAF6] border-[#CBE5D6]',
  },
  partial: {
    dot: 'bg-[#B38B41]',
    text: 'text-[#72541D]',
    wrap: 'bg-[#FBF6EB] border-[#E7D6B1]',
  },
  failed: {
    dot: 'bg-[#9B2219]',
    text: 'text-[#9B2219]',
    wrap: 'bg-[#FDF3F2] border-[#E8C5C2]',
  },
  dry_run: {
    dot: 'bg-[#255D7A]',
    text: 'text-[#255D7A]',
    wrap: 'bg-[#F1F7FA] border-[#C5DCE8]',
  },
  skipped_locked: {
    dot: 'bg-[#77746C]',
    text: 'text-[#57595D]',
    wrap: 'bg-[#F1EDE4] border-[#DED8CA]',
  },
  recovered_interrupted: {
    dot: 'bg-[#936F2B]',
    text: 'text-[#72541D]',
    wrap: 'bg-[#F6EFE2] border-[#E7D6B1]',
  },
  running: {
    dot: 'bg-[#D1B273]',
    text: 'text-[#F8F6F1]',
    wrap: 'bg-[#181A1C] border-[#181A1C]',
  },
  'Dry-Run Only': {
    dot: 'bg-[#B38B41]',
    text: 'text-[#72541D]',
    wrap: 'bg-[#FBF6EB] border-[#E7D6B1]',
  },
  Authorized: {
    dot: 'bg-[#1F6E4A]',
    text: 'text-[#1F6E4A]',
    wrap: 'bg-[#F3FAF6] border-[#CBE5D6]',
  },
  authorized: {
    dot: 'bg-[#1F6E4A]',
    text: 'text-[#1F6E4A]',
    wrap: 'bg-[#F3FAF6] border-[#CBE5D6]',
  },
  pending_authorization: {
    dot: 'bg-[#B38B41]',
    text: 'text-[#72541D]',
    wrap: 'bg-[#FBF6EB] border-[#E7D6B1]',
  },
  sandbox_only: {
    dot: 'bg-[#255D7A]',
    text: 'text-[#255D7A]',
    wrap: 'bg-[#F1F7FA] border-[#C5DCE8]',
  },
  dry_run_only: {
    dot: 'bg-[#B38B41]',
    text: 'text-[#72541D]',
    wrap: 'bg-[#FBF6EB] border-[#E7D6B1]',
  },
  high: {
    dot: 'bg-[#1F6E4A]',
    text: 'text-[#1F6E4A]',
    wrap: 'bg-[#F3FAF6] border-[#CBE5D6]',
  },
  medium: {
    dot: 'bg-[#B38B41]',
    text: 'text-[#72541D]',
    wrap: 'bg-[#FBF6EB] border-[#E7D6B1]',
  },
  low: {
    dot: 'bg-[#9B2219]',
    text: 'text-[#9B2219]',
    wrap: 'bg-[#FDF3F2] border-[#E8C5C2]',
  },
  unknown: {
    dot: 'bg-[#77746C]',
    text: 'text-[#57595D]',
    wrap: 'bg-[#F1EDE4] border-[#DED8CA]',
  },
  unverified_reference: {
    dot: 'bg-[#B38B41]',
    text: 'text-[#72541D]',
    wrap: 'bg-[#FBF6EB] border-[#E7D6B1]',
  },
  ready_for_admin_review: {
    dot: 'bg-[#1F6E4A]',
    text: 'text-[#1F6E4A]',
    wrap: 'bg-[#F3FAF6] border-[#CBE5D6]',
  },
  incomplete_review: {
    dot: 'bg-[#B38B41]',
    text: 'text-[#72541D]',
    wrap: 'bg-[#FBF6EB] border-[#E7D6B1]',
  },
  needs_verification: {
    dot: 'bg-[#9B2219]',
    text: 'text-[#9B2219]',
    wrap: 'bg-[#FDF3F2] border-[#E8C5C2]',
  },
};

const STATUS_LABELS = {
  available: 'Available',
  sold: 'Sold',
  rented: 'Rented',
  not_seen: 'Not Seen',
  removed: 'Removed',
  pending_verification: 'Pending Verification',
  pending_review: 'Pending Review',
  approved: 'Approved',
  rejected: 'Rejected',
  completed: 'Completed',
  partial: 'Partial',
  failed: 'Failed',
  dry_run: 'Dry Run',
  skipped_locked: 'Skipped (Locked)',
  recovered_interrupted: 'Recovered',
  running: 'Running',
  high: 'High Confidence',
  medium: 'Medium Confidence',
  low: 'Low Confidence',
  unknown: 'Confidence Unknown',
  unverified_reference: 'Unverified Media Ref',
  ready_for_admin_review: 'Quality Ready',
  incomplete_review: 'Incomplete Fields',
  needs_verification: 'Needs Verification',
  authorized: 'Authorized',
  pending_authorization: 'Pending Authorization',
  sandbox_only: 'Sandbox Only',
  dry_run_only: 'Dry-Run Only',
};

export function StatusBadge({ value, label, minimal = false, className = '' }) {
  const token = STATUS_STYLES[value] || {
    dot: 'bg-[#77746C]',
    text: 'text-[#57595D]',
    wrap: 'bg-[#F1EDE4] border-[#DED8CA]',
  };
  const displayValue = label || STATUS_LABELS[value] || value;

  if (minimal) {
    return (
      <span
        className={`inline-flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-[0.12em] ${token.text} ${className}`}
      >
        <span className={`h-1.5 w-1.5 rounded-full ${token.dot}`} />
        {displayValue}
      </span>
    );
  }

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-[2px] border px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-[0.14em] ${token.wrap} ${token.text} ${className}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${token.dot}`} />
      {displayValue}
    </span>
  );
}
