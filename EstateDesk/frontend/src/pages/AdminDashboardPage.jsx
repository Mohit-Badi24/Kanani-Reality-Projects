import { useEffect, useMemo, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { AlertBanner } from '../components/AlertBanner';
import { ConfirmModal } from '../components/ConfirmModal';
import { EmptyState } from '../components/EmptyState';
import {
  BuildingIcon,
  CloseIcon,
  EditIcon,
  MessageIcon,
  PlusIcon,
  SearchIcon,
  StarIcon,
  TrashIcon,
  UsersIcon,
} from '../components/Icons';
import { StatCard } from '../components/StatCard';
import { StatusBadge } from '../components/StatusBadge';
import { Button } from '../components/ui/Button';
import { Pagination } from '../components/ui/Pagination';
import { StatGridSkeleton, TableSkeleton } from '../components/ui/Skeletons';
import { buttonStyles } from '../components/ui/buttonStyles';
import { useToast } from '../context/useToast';
import { extractErrorMessage, isCanceledError } from '../services/api';
import { enquiryService } from '../services/enquiryService';
import { propertyService } from '../services/propertyService';
import { reviewService } from '../services/reviewService';
import { userService } from '../services/userService';
import {
  FALLBACK_PROPERTY_IMAGE,
  formatDate,
  formatPrice,
  handlePropertyImageError,
} from '../utils/formatters';

const PAGE_SIZE = 10;
const SEARCH_DEBOUNCE_MS = 350;
const APPROVAL_FILTER_OPTIONS = ['All', 'Pending Approval', 'Approved', 'Rejected', 'Draft'];
const ENQUIRY_STATUSES = ['New', 'Contacted', 'In Progress', 'Closed'];

export function AdminDashboardPage() {
  const location = useLocation();
  const { notify } = useToast();
  const [notice, setNotice] = useState(location.state?.notice || '');
  const [activeTab, setActiveTab] = useState('properties'); // 'properties' | 'enquiries' | 'reviews' | 'users'

  // Portfolio statistics
  const [stats, setStats] = useState(null);
  const [statsRefreshKey, setStatsRefreshKey] = useState(0);

  // Properties state
  const [properties, setProperties] = useState([]);
  const [propertyPagination, setPropertyPagination] = useState({ total: 0, page: 1, totalPages: 1 });
  const [propertyPage, setPropertyPage] = useState(1);
  const [searchInput, setSearchInput] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [approvalFilter, setApprovalFilter] = useState('All');
  const [propertiesRefreshKey, setPropertiesRefreshKey] = useState(0);
  const [loadedPropKey, setLoadedPropKey] = useState('');
  const [propertiesError, setPropertiesError] = useState('');

  // Approval moderation modal state
  const [rejectTarget, setRejectTarget] = useState(null);
  const [rejectionReason, setRejectionReason] = useState('');
  const [moderatingId, setModeratingId] = useState('');

  // Enquiries state
  const [enquiries, setEnquiries] = useState([]);
  const [enquirySummary, setEnquirySummary] = useState({ total: 0, New: 0 });
  const [enquiryPagination, setEnquiryPagination] = useState({ total: 0, page: 1, totalPages: 1 });
  const [enquiryPage, setEnquiryPage] = useState(1);
  const [enquiryStatusFilter, setEnquiryStatusFilter] = useState('All');
  const [enquirySearchInput, setEnquirySearchInput] = useState('');
  const [enquirySearch, setEnquirySearch] = useState('');
  const [enquiriesRefreshKey, setEnquiriesRefreshKey] = useState(0);
  const [loadedEnqKey, setLoadedEnqKey] = useState('');
  const [enquiriesError, setEnquiriesError] = useState('');
  const [selectedEnquiry, setSelectedEnquiry] = useState(null);
  const [enquiryNoteDraft, setEnquiryNoteDraft] = useState('');
  const [enquiryStatusDraft, setEnquiryStatusDraft] = useState('New');
  const [savingEnquiry, setSavingEnquiry] = useState(false);

  // Reviews moderation state
  const [reviews, setReviews] = useState([]);
  const [reviewPagination, setReviewPagination] = useState({ total: 0, page: 1, totalPages: 1 });
  const [reviewPage, setReviewPage] = useState(1);
  const [reviewsRefreshKey, setReviewsRefreshKey] = useState(0);
  const [loadedRevKey, setLoadedRevKey] = useState('');
  const [reviewsError, setReviewsError] = useState('');
  const [reviewDeleteTarget, setReviewDeleteTarget] = useState(null);
  const [deletingReview, setDeletingReview] = useState(false);

  // Users state
  const [users, setUsers] = useState([]);
  const [userPagination, setUserPagination] = useState({ total: 0, page: 1, totalPages: 1 });
  const [userPage, setUserPage] = useState(1);
  const [userStats, setUserStats] = useState(null);
  const [loadedUserKey, setLoadedUserKey] = useState('');
  const [usersError, setUsersError] = useState('');

  const [error, setError] = useState('');
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const currentPropKey = `${propertyPage}|${searchQuery}|${approvalFilter}|${propertiesRefreshKey}`;
  const currentEnqKey = `${enquiryPage}|${enquiryStatusFilter}|${enquirySearch}|${enquiriesRefreshKey}`;
  const currentRevKey = `${reviewPage}|${reviewsRefreshKey}`;
  const currentUserKey = String(userPage);
  const propertiesLoading = loadedPropKey !== currentPropKey && !propertiesError;
  const enquiriesLoading = loadedEnqKey !== currentEnqKey && !enquiriesError;
  const reviewsLoading = activeTab === 'reviews' && loadedRevKey !== currentRevKey && !reviewsError;
  const usersLoading = loadedUserKey !== currentUserKey && !usersError;

  // Debounce property search
  useEffect(() => {
    const trimmed = searchInput.trim();
    if (trimmed === searchQuery) return undefined;
    const timer = setTimeout(() => {
      setPropertyPage(1);
      setSearchQuery(trimmed);
    }, SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [searchInput, searchQuery]);

  // Debounce enquiry search
  useEffect(() => {
    const trimmed = enquirySearchInput.trim();
    if (trimmed === enquirySearch) return undefined;
    const timer = setTimeout(() => {
      setEnquiryPage(1);
      setEnquirySearch(trimmed);
    }, SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [enquirySearchInput, enquirySearch]);

  // 1. Property Stats
  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    propertyService
      .getPropertyStats({ signal: controller.signal, fresh: true })
      .then((res) => {
        if (active) setStats(res.stats || null);
      })
      .catch((err) => {
        if (!active || isCanceledError(err)) return;
        setError(extractErrorMessage(err, 'Failed to load property statistics.'));
      });
    return () => {
      active = false;
      controller.abort();
    };
  }, [statsRefreshKey]);

  // 2. Admin Properties Ledger (includes Draft/Pending Approval/Rejected/Sold)
  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    propertyService
      .getAdminProperties(
        {
          page: propertyPage,
          limit: PAGE_SIZE,
          sort: 'newest',
          search: searchQuery,
          approvalStatus: approvalFilter !== 'All' ? approvalFilter : '',
        },
        { signal: controller.signal, fresh: true }
      )
      .then((res) => {
        if (!active) return;
        const nextProperties = res.properties || [];
        const nextPagination = res.pagination || { total: 0, page: 1, totalPages: 1 };
        if (nextProperties.length === 0 && propertyPage > 1) {
          setPropertyPage(Math.max(1, nextPagination.totalPages));
          return;
        }
        setProperties(nextProperties);
        setPropertyPagination(nextPagination);
        setPropertiesError('');
        setLoadedPropKey(currentPropKey);
      })
      .catch((err) => {
        if (!active || isCanceledError(err)) return;
        setPropertiesError(extractErrorMessage(err, 'Failed to load properties.'));
        setLoadedPropKey(currentPropKey);
      });
    return () => {
      active = false;
      controller.abort();
    };
  }, [propertyPage, searchQuery, approvalFilter, propertiesRefreshKey, currentPropKey]);

  // 3. Enquiries (always fetches summary once, plus page list when active)
  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    enquiryService
      .getAllEnquiries(
        {
          page: enquiryPage,
          limit: PAGE_SIZE,
          status: enquiryStatusFilter !== 'All' ? enquiryStatusFilter : '',
          search: enquirySearch,
        },
        { signal: controller.signal }
      )
      .then((res) => {
        if (!active) return;
        setEnquiries(res.enquiries || []);
        setEnquirySummary(res.summary || { total: 0, New: 0 });
        setEnquiryPagination(res.pagination || { total: 0, page: 1, totalPages: 1 });
        setEnquiriesError('');
        setLoadedEnqKey(currentEnqKey);
      })
      .catch((err) => {
        if (!active || isCanceledError(err)) return;
        setEnquiriesError(extractErrorMessage(err, 'Failed to load enquiries.'));
        setLoadedEnqKey(currentEnqKey);
      });
    return () => {
      active = false;
      controller.abort();
    };
  }, [enquiryPage, enquiryStatusFilter, enquirySearch, enquiriesRefreshKey, currentEnqKey]);

  // 4. Reviews moderation list (when reviews tab opened or refreshed)
  useEffect(() => {
    if (activeTab !== 'reviews') return undefined;
    const controller = new AbortController();
    let active = true;
    reviewService
      .getAllReviews({ page: reviewPage, limit: PAGE_SIZE }, { signal: controller.signal })
      .then((res) => {
        if (!active) return;
        const nextReviews = res.reviews || [];
        const nextPagination = res.pagination || { total: 0, page: 1, totalPages: 1 };
        if (nextReviews.length === 0 && reviewPage > 1) {
          setReviewPage(Math.max(1, nextPagination.totalPages));
          return;
        }
        setReviews(nextReviews);
        setReviewPagination(nextPagination);
        setReviewsError('');
        setLoadedRevKey(currentRevKey);
      })
      .catch((err) => {
        if (!active || isCanceledError(err)) return;
        setReviewsError(extractErrorMessage(err, 'Failed to load reviews.'));
        setLoadedRevKey(currentRevKey);
      });
    return () => {
      active = false;
      controller.abort();
    };
  }, [activeTab, reviewPage, reviewsRefreshKey, currentRevKey]);

  // 5. Users Ledger
  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    userService
      .getAllUsers({ page: userPage, limit: PAGE_SIZE }, { signal: controller.signal })
      .then((res) => {
        if (!active) return;
        setUsers(res.users || []);
        setUserPagination(res.pagination || { total: 0, page: 1, totalPages: 1 });
        setUserStats(res.stats || null);
        setUsersError('');
        setLoadedUserKey(currentUserKey);
      })
      .catch((err) => {
        if (!active || isCanceledError(err)) return;
        setUsersError(extractErrorMessage(err, 'Failed to load registered users.'));
        setLoadedUserKey(currentUserKey);
      });
    return () => {
      active = false;
      controller.abort();
    };
  }, [userPage, currentUserKey]);

  const handleConfirmDelete = async () => {
    if (!deleteTarget || deleting) return;
    const removedTitle = deleteTarget.title;
    try {
      setDeleting(true);
      await propertyService.deleteProperty(deleteTarget._id);
      setNotice(`"${removedTitle}" has been deleted.`);
      notify({
        type: 'success',
        title: 'Property deleted',
        message: `"${removedTitle}" was removed from the portfolio.`,
      });
      setDeleteTarget(null);
      setStatsRefreshKey((k) => k + 1);

      if (properties.length === 1 && propertyPage > 1) {
        setPropertyPage((prev) => Math.max(1, prev - 1));
      } else {
        setPropertiesRefreshKey((k) => k + 1);
      }
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to delete property.'));
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  };

  const handleApproveProperty = async (property) => {
    if (moderatingId) return;
    setModeratingId(property._id);
    try {
      await propertyService.updatePropertyApproval(property._id, {
        approvalStatus: 'Approved',
      });
      notify({
        type: 'success',
        title: 'Listing Approved',
        message: `"${property.title}" is now visible in public search.`,
      });
      setStatsRefreshKey((k) => k + 1);
      setPropertiesRefreshKey((k) => k + 1);
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to approve property.'));
    } finally {
      setModeratingId('');
    }
  };

  const handleRejectSubmit = async (e) => {
    e.preventDefault();
    if (!rejectTarget) return;
    const trimmed = rejectionReason.trim();
    if (trimmed.length < 5) {
      setError('Rejection reason must be at least 5 characters.');
      return;
    }
    setModeratingId(rejectTarget._id);
    try {
      await propertyService.updatePropertyApproval(rejectTarget._id, {
        approvalStatus: 'Rejected',
        rejectionReason: trimmed,
      });
      notify({
        type: 'info',
        title: 'Listing Rejected',
        message: `"${rejectTarget.title}" marked Rejected with owner feedback.`,
      });
      setRejectTarget(null);
      setRejectionReason('');
      setStatsRefreshKey((k) => k + 1);
      setPropertiesRefreshKey((k) => k + 1);
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to reject property.'));
    } finally {
      setModeratingId('');
    }
  };

  const openEnquiryModal = (enq) => {
    setSelectedEnquiry(enq);
    setEnquiryStatusDraft(enq.status);
    setEnquiryNoteDraft(enq.adminNotes || '');
  };

  const handleSaveEnquiry = async (e) => {
    e.preventDefault();
    if (!selectedEnquiry || savingEnquiry) return;
    setSavingEnquiry(true);
    try {
      await enquiryService.updateEnquiryStatus(selectedEnquiry._id, {
        status: enquiryStatusDraft,
        adminNotes: enquiryNoteDraft,
      });
      notify({
        type: 'success',
        title: 'Enquiry updated',
        message: `Status changed to ${enquiryStatusDraft}.`,
      });
      setSelectedEnquiry(null);
      setEnquiriesRefreshKey((k) => k + 1);
    } catch (err) {
      setEnquiriesError(extractErrorMessage(err, 'Unable to update enquiry status.'));
    } finally {
      setSavingEnquiry(false);
    }
  };

  const handleDeleteReview = async () => {
    if (!reviewDeleteTarget || deletingReview) return;
    setDeletingReview(true);
    try {
      await reviewService.deleteReview(reviewDeleteTarget._id);
      notify({
        type: 'info',
        title: 'Review moderated',
        message: 'The selected review was removed and property rating recalculated.',
      });
      setReviewDeleteTarget(null);
      if (reviews.length === 1 && reviewPage > 1) {
        setReviewPage((p) => Math.max(1, p - 1));
      } else {
        setReviewsRefreshKey((k) => k + 1);
      }
    } catch (err) {
      setReviewsError(extractErrorMessage(err, 'Failed to remove review.'));
      setReviewDeleteTarget(null);
    } finally {
      setDeletingReview(false);
    }
  };

  const portfolioBreakdown = useMemo(() => {
    const total = stats?.availableCount || stats?.totalProperties || 0;
    return (stats?.byType || []).map((entry) => ({
      type: entry.type,
      count: entry.count,
      pct: total > 0 ? Math.round((entry.count / total) * 100) : 0,
    }));
  }, [stats]);

  const activeError =
    error ||
    (activeTab === 'properties'
      ? propertiesError
      : activeTab === 'enquiries'
      ? enquiriesError
      : activeTab === 'reviews'
      ? reviewsError
      : usersError);

  const pendingApprovalsCount = stats?.pendingApprovalCount ?? 0;

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      {/* Masthead */}
      <div className="flex flex-col gap-4 pb-8 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-[0.24em] text-[#936F2B]">
            Portfolio Administration &middot; INR
          </p>
          <h1 className="mt-1.5 font-serif text-3xl font-normal text-[#181A1C] sm:text-5xl">
            Admin <span className="italic">Portal</span>
          </h1>
          <p className="mt-2 text-sm text-[#57595D]">
            Stewardship console for listing approvals, INR inventory, client enquiries, reviews, and
            members.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <Link
            to="/admin/imports"
            className={buttonStyles({ variant: 'secondary', size: 'md' })}
          >
            Imports &amp; Sync Console
          </Link>
          <Link
            to="/admin/properties/new"
            className={buttonStyles({ variant: 'gold', size: 'md' })}
          >
            <PlusIcon className="h-3.5 w-3.5" />
            Add New Property
          </Link>
        </div>
      </div>

      {/* Horizontal KPI Ribbon */}
      {!stats && propertiesLoading ? (
        <StatGridSkeleton count={4} />
      ) : (
        <div className="grid divide-y divide-[#DED8CA] border-y border-[#DED8CA] py-3 sm:grid-cols-2 sm:divide-x sm:divide-y-0 lg:grid-cols-4">
          <StatCard
            index="01"
            label="Total Properties"
            value={stats ? stats.totalProperties : '—'}
            subtitle={`${stats?.availableCount ?? 0} Public Available`}
            icon={<BuildingIcon className="h-4 w-4" />}
          />
          <StatCard
            index="02"
            label="Pending Approval"
            value={pendingApprovalsCount}
            subtitle="Submitted awaiting review"
          />
          <StatCard
            index="03"
            label="Client Enquiries"
            value={enquirySummary.total}
            subtitle={`${enquirySummary.New || 0} New unhandled`}
            icon={<MessageIcon className="h-4 w-4" />}
          />
          <StatCard
            index="04"
            label="Registered Users"
            value={userStats ? userStats.totalUsers : '—'}
            subtitle={`${userStats?.adminCount ?? 0} Admin · ${userStats?.userCount ?? 0} Member`}
            icon={<UsersIcon className="h-4 w-4" />}
          />
        </div>
      )}

      {notice && (
        <div className="mt-6">
          <AlertBanner type="success" message={notice} onDismiss={() => setNotice('')} />
        </div>
      )}

      {activeError && (
        <div className="mt-6">
          <AlertBanner
            type="error"
            message={activeError}
            onDismiss={() => {
              setError('');
              setPropertiesError('');
              setEnquiriesError('');
              setReviewsError('');
              setUsersError('');
            }}
          />
        </div>
      )}

      {/* Workspace Grid */}
      <div className="mt-10 grid grid-cols-1 gap-10 lg:grid-cols-12">
        {/* Left Navigation Rail */}
        <aside className="min-w-0 space-y-8 lg:col-span-3">
          <nav
            aria-label="Admin sections"
            className="grid grid-cols-2 gap-2 border-b border-[#DED8CA] pb-4 sm:grid-cols-4 lg:grid-cols-1 lg:border-b-0 lg:border-r lg:pb-0 lg:pr-6"
          >
            <button
              type="button"
              onClick={() => setActiveTab('properties')}
              className={`flex items-center justify-between gap-2 border-l-2 px-3.5 py-2.5 text-left text-sm font-semibold transition ${
                activeTab === 'properties'
                  ? 'border-[#B38B41] bg-white text-[#181A1C]'
                  : 'border-transparent text-[#57595D] hover:bg-[#F1EDE4]/60 hover:text-[#181A1C]'
              }`}
            >
              <span className="flex items-center gap-2.5">
                <BuildingIcon className="h-4 w-4 shrink-0 text-[#936F2B]" />
                Properties
              </span>
              <span className="text-xs font-medium text-[#77746C] tabular-nums">
                {stats ? stats.totalProperties : propertyPagination.total}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('enquiries')}
              className={`flex items-center justify-between gap-2 border-l-2 px-3.5 py-2.5 text-left text-sm font-semibold transition ${
                activeTab === 'enquiries'
                  ? 'border-[#B38B41] bg-white text-[#181A1C]'
                  : 'border-transparent text-[#57595D] hover:bg-[#F1EDE4]/60 hover:text-[#181A1C]'
              }`}
            >
              <span className="flex items-center gap-2.5">
                <MessageIcon className="h-4 w-4 shrink-0 text-[#936F2B]" />
                Enquiries
              </span>
              <span className="text-xs font-medium text-[#77746C] tabular-nums">
                {enquirySummary.total}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('reviews')}
              className={`flex items-center justify-between gap-2 border-l-2 px-3.5 py-2.5 text-left text-sm font-semibold transition ${
                activeTab === 'reviews'
                  ? 'border-[#B38B41] bg-white text-[#181A1C]'
                  : 'border-transparent text-[#57595D] hover:bg-[#F1EDE4]/60 hover:text-[#181A1C]'
              }`}
            >
              <span className="flex items-center gap-2.5">
                <StarIcon className="h-4 w-4 shrink-0 text-[#936F2B]" />
                Reviews
              </span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('users')}
              className={`flex items-center justify-between gap-2 border-l-2 px-3.5 py-2.5 text-left text-sm font-semibold transition ${
                activeTab === 'users'
                  ? 'border-[#B38B41] bg-white text-[#181A1C]'
                  : 'border-transparent text-[#57595D] hover:bg-[#F1EDE4]/60 hover:text-[#181A1C]'
              }`}
            >
              <span className="flex items-center gap-2.5">
                <UsersIcon className="h-4 w-4 shrink-0 text-[#936F2B]" />
                Users
              </span>
              <span className="text-xs font-medium text-[#77746C] tabular-nums">
                {userStats ? userStats.totalUsers : userPagination.total}
              </span>
            </button>

            <Link
              to="/admin/imports"
              className="flex items-center justify-between gap-2 border-l-2 border-transparent px-3.5 py-2.5 text-left text-sm font-semibold text-[#57595D] transition hover:bg-[#F1EDE4]/60 hover:text-[#181A1C]"
            >
              <span className="flex items-center gap-2.5">
                <BuildingIcon className="h-4 w-4 shrink-0 text-[#936F2B]" />
                Imports &amp; Sync
              </span>
              <span className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[#936F2B]">
                Console &rarr;
              </span>
            </Link>
          </nav>

          {/* Pending Approval Shortcut */}
          {pendingApprovalsCount > 0 && (
            <div className="border border-[#E7D6B1] bg-[#FBF6EB] p-4 lg:mr-6">
              <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-[#72541D]">
                Moderation Queue
              </p>
              <p className="mt-1 text-sm font-medium text-[#181A1C]">
                {pendingApprovalsCount}{' '}
                {pendingApprovalsCount === 1 ? 'listing awaits' : 'listings await'} review
              </p>
              <button
                type="button"
                onClick={() => {
                  setActiveTab('properties');
                  setApprovalFilter('Pending Approval');
                  setPropertyPage(1);
                }}
                className="mt-2 text-xs font-semibold uppercase tracking-[0.12em] text-[#936F2B] underline underline-offset-4 hover:text-[#181A1C]"
              >
                Review Pending Now
              </button>
            </div>
          )}

          {/* Asset Mix */}
          <div className="border-t border-[#DED8CA] pt-6 lg:pr-6">
            <p className="text-[10px] font-semibold uppercase tracking-[0.22em] text-[#936F2B]">
              Asset Mix
            </p>
            <h2 className="mt-1 font-serif text-lg font-normal text-[#181A1C]">
              Active Public Mix
            </h2>
            {portfolioBreakdown.length === 0 ? (
              <p className="mt-4 text-xs text-[#77746C]">No public categories recorded yet.</p>
            ) : (
              <div className="mt-5 space-y-4">
                {portfolioBreakdown.map((item) => (
                  <div key={item.type}>
                    <div className="flex items-baseline justify-between text-xs">
                      <span className="font-semibold text-[#181A1C]">{item.type}</span>
                      <span className="text-[#57595D] tabular-nums">
                        {item.count} &middot; {item.pct}%
                      </span>
                    </div>
                    <div className="mt-1.5 h-1.5 overflow-hidden bg-[#EBE6DC]">
                      <div
                        className="h-full bg-[#B38B41] transition-all duration-300"
                        style={{ width: `${item.pct}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </aside>

        {/* Main Workspace Tab Panel */}
        <div className="min-w-0 space-y-6 lg:col-span-9">
          {activeTab === 'properties' && (
            <>
              <div className="flex flex-col gap-3 border-b border-[#DED8CA] pb-4 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <h2 className="font-serif text-2xl font-normal text-[#181A1C]">
                    Property &amp; Approval Ledger
                  </h2>
                  <p className="text-xs text-[#77746C] tabular-nums">
                    {propertyPagination.total} matching listings
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={approvalFilter}
                    onChange={(e) => {
                      setApprovalFilter(e.target.value);
                      setPropertyPage(1);
                    }}
                    aria-label="Filter by approval status"
                    className="rounded-[2px] border border-[#DED8CA] bg-white px-3 py-2 text-sm text-[#181A1C] focus:border-[#B38B41] focus:outline-none"
                  >
                    {APPROVAL_FILTER_OPTIONS.map((opt) => (
                      <option key={opt} value={opt}>
                        {opt === 'All' ? 'All Approvals' : opt}
                      </option>
                    ))}
                  </select>

                  <div className="relative">
                    <SearchIcon className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#77746C]" />
                    <input
                      type="text"
                      value={searchInput}
                      onChange={(e) => setSearchInput(e.target.value)}
                      placeholder="Search title or location..."
                      aria-label="Search inventory properties"
                      className="w-48 rounded-[2px] border border-[#DED8CA] bg-white py-2 pl-9 pr-3 text-sm text-[#181A1C] placeholder:text-[#77746C] focus:border-[#B38B41] focus:outline-none sm:w-56"
                    />
                  </div>
                </div>
              </div>

              {propertiesLoading ? (
                <TableSkeleton rows={6} />
              ) : properties.length === 0 ? (
                <EmptyState
                  title="No properties found"
                  description="Adjust your approval filter or search keyword, or publish a new listing."
                />
              ) : (
                <>
                  <div className="overflow-x-auto border-y border-[#DED8CA] bg-white">
                    <table className="w-full divide-y divide-[#DED8CA] text-left text-sm">
                      <thead className="bg-[#F1EDE4]/80 text-[10px] font-semibold uppercase tracking-[0.14em] text-[#57595D]">
                        <tr>
                          <th className="px-3.5 py-3.5">Residence</th>
                          <th className="px-3 py-3.5">Valuation (INR)</th>
                          <th className="px-3 py-3.5">Approval</th>
                          <th className="px-3 py-3.5">Availability</th>
                          <th className="px-3.5 py-3.5 text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#EBE6DC]">
                        {properties.map((property) => (
                          <tr key={property._id} className="transition hover:bg-[#F8F6F1]">
                            <td className="px-3.5 py-3.5">
                              <div className="flex items-center gap-3">
                                <img
                                  src={property.imageUrl || FALLBACK_PROPERTY_IMAGE}
                                  alt={property.title}
                                  decoding="async"
                                  onError={handlePropertyImageError}
                                  className="h-11 w-14 shrink-0 rounded-[2px] bg-[#EFEAE0] object-cover"
                                />
                                <div className="min-w-0 max-w-[200px]">
                                  <Link
                                    to={`/properties/${property._id}`}
                                    className="block truncate font-serif text-[15px] font-medium text-[#181A1C] transition hover:text-[#936F2B]"
                                  >
                                    {property.title}
                                  </Link>
                                  <span className="block truncate text-[11px] text-[#77746C]">
                                    {property.location}
                                    {property.createdBy?.name
                                      ? ` · By ${property.createdBy.name}`
                                      : ''}
                                  </span>
                                </div>
                              </div>
                            </td>
                            <td className="whitespace-nowrap px-3 py-3.5 font-semibold text-[#181A1C] tabular-nums">
                              {formatPrice(property.price, property.listingType)}
                            </td>
                            <td className="whitespace-nowrap px-3 py-3.5">
                              <StatusBadge value={property.approvalStatus || 'Approved'} />
                            </td>
                            <td className="whitespace-nowrap px-3 py-3.5">
                              <StatusBadge value={property.availabilityStatus} minimal />
                            </td>
                            <td className="whitespace-nowrap px-3.5 py-3.5 text-right">
                              <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                                {property.approvalStatus !== 'Approved' && (
                                  <Button
                                    variant="gold"
                                    size="xs"
                                    disabled={moderatingId === property._id}
                                    onClick={() => handleApproveProperty(property)}
                                  >
                                    Approve
                                  </Button>
                                )}
                                {property.approvalStatus !== 'Rejected' && (
                                  <Button
                                    variant="secondary"
                                    size="xs"
                                    disabled={moderatingId === property._id}
                                    onClick={() => {
                                      setRejectTarget(property);
                                      setRejectionReason(property.rejectionReason || '');
                                    }}
                                  >
                                    Reject
                                  </Button>
                                )}
                                <Link
                                  to={`/admin/properties/${property._id}/edit`}
                                  className={buttonStyles({ variant: 'secondary', size: 'xs' })}
                                >
                                  <EditIcon className="h-3 w-3" />
                                  Edit
                                </Link>
                                <Button
                                  variant="dangerSoft"
                                  size="xs"
                                  onClick={() => setDeleteTarget(property)}
                                >
                                  <TrashIcon className="h-3 w-3" />
                                  Delete
                                </Button>
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  <Pagination
                    compact
                    page={propertyPagination.page}
                    totalPages={propertyPagination.totalPages}
                    totalItems={propertyPagination.total}
                    itemLabel="listings"
                    onPageChange={(nextPage) => {
                      setPropertiesError('');
                      setPropertyPage(nextPage);
                    }}
                  />
                </>
              )}
            </>
          )}

          {activeTab === 'enquiries' && (
            <>
              <div className="flex flex-col gap-3 border-b border-[#DED8CA] pb-4 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <h2 className="font-serif text-2xl font-normal text-[#181A1C]">
                    Client Enquiries
                  </h2>
                  <p className="text-xs text-[#77746C] tabular-nums">
                    {enquiryPagination.total} matching enquiries
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={enquiryStatusFilter}
                    onChange={(e) => {
                      setEnquiryStatusFilter(e.target.value);
                      setEnquiryPage(1);
                    }}
                    aria-label="Filter enquiries by status"
                    className="rounded-[2px] border border-[#DED8CA] bg-white px-3 py-2 text-sm text-[#181A1C]"
                  >
                    <option value="All">All Statuses</option>
                    {ENQUIRY_STATUSES.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>

                  <div className="relative">
                    <SearchIcon className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#77746C]" />
                    <input
                      type="text"
                      value={enquirySearchInput}
                      onChange={(e) => setEnquirySearchInput(e.target.value)}
                      placeholder="Search name, email, phone..."
                      className="w-48 rounded-[2px] border border-[#DED8CA] bg-white py-2 pl-9 pr-3 text-sm text-[#181A1C] sm:w-56"
                    />
                  </div>
                </div>
              </div>

              {enquiriesLoading ? (
                <TableSkeleton rows={5} />
              ) : enquiries.length === 0 ? (
                <EmptyState
                  title="No enquiries match"
                  description="Client viewing enquiries will appear here once submitted."
                />
              ) : (
                <>
                  <div className="overflow-x-auto border-y border-[#DED8CA] bg-white">
                    <table className="w-full divide-y divide-[#DED8CA] text-left text-sm">
                      <thead className="bg-[#F1EDE4]/80 text-[10px] font-semibold uppercase tracking-[0.14em] text-[#57595D]">
                        <tr>
                          <th className="px-3.5 py-3.5">Client</th>
                          <th className="px-3 py-3.5">Property</th>
                          <th className="px-3 py-3.5">Status</th>
                          <th className="px-3 py-3.5">Date</th>
                          <th className="px-3.5 py-3.5 text-right">Manage</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#EBE6DC]">
                        {enquiries.map((enq) => (
                          <tr key={enq._id} className="transition hover:bg-[#F8F6F1]">
                            <td className="px-3.5 py-3.5">
                              <p className="font-medium text-[#181A1C]">{enq.name}</p>
                              <p className="text-xs text-[#77746C]">
                                {enq.email} &middot; {enq.phone}
                              </p>
                            </td>
                            <td className="px-3 py-3.5">
                              {enq.property ? (
                                <Link
                                  to={`/properties/${enq.property._id}`}
                                  className="font-medium text-[#181A1C] hover:text-[#936F2B]"
                                >
                                  {enq.property.title}
                                </Link>
                              ) : (
                                <span className="text-xs text-[#77746C]">Deleted Property</span>
                              )}
                            </td>
                            <td className="px-3 py-3.5">
                              <StatusBadge value={enq.status} />
                            </td>
                            <td className="whitespace-nowrap px-3 py-3.5 text-xs text-[#77746C]">
                              {formatDate(enq.createdAt)}
                            </td>
                            <td className="whitespace-nowrap px-3.5 py-3.5 text-right">
                              <Button
                                variant="secondary"
                                size="xs"
                                onClick={() => openEnquiryModal(enq)}
                              >
                                Inspect &amp; Update
                              </Button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  <Pagination
                    compact
                    page={enquiryPagination.page}
                    totalPages={enquiryPagination.totalPages}
                    totalItems={enquiryPagination.total}
                    itemLabel="enquiries"
                    onPageChange={setEnquiryPage}
                  />
                </>
              )}
            </>
          )}

          {activeTab === 'reviews' && (
            <>
              <div className="border-b border-[#DED8CA] pb-4">
                <h2 className="font-serif text-2xl font-normal text-[#181A1C]">
                  Review Moderation
                </h2>
                <p className="text-xs text-[#77746C] tabular-nums">
                  {reviewPagination.total} published reviews
                </p>
              </div>

              {reviewsLoading ? (
                <TableSkeleton rows={5} />
              ) : reviews.length === 0 ? (
                <EmptyState
                  title="No user reviews yet"
                  description="Verified property ratings and comments will appear here for moderation."
                />
              ) : (
                <>
                  <div className="divide-y divide-[#DED8CA] border-y border-[#DED8CA] bg-white">
                    {reviews.map((rev) => (
                      <div
                        key={rev._id}
                        className="flex flex-col gap-3 p-4 sm:flex-row sm:items-start sm:justify-between"
                      >
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#936F2B]">
                              <StarIcon filled className="h-3.5 w-3.5" />
                              {rev.rating}/5
                            </span>
                            <span className="text-sm font-medium text-[#181A1C]">
                              {rev.user?.name || 'Member'} ({rev.user?.email || '—'})
                            </span>
                            <span className="text-xs text-[#77746C]">
                              &middot; {formatDate(rev.createdAt)}
                            </span>
                          </div>
                          {rev.property && (
                            <Link
                              to={`/properties/${rev.property._id}`}
                              className="block text-xs font-semibold uppercase tracking-[0.12em] text-[#57595D] hover:text-[#936F2B]"
                            >
                              {rev.property.title} ({rev.property.location})
                            </Link>
                          )}
                          <p className="text-sm text-[#57595D]">{rev.comment}</p>
                        </div>

                        <Button
                          variant="dangerSoft"
                          size="xs"
                          onClick={() => setReviewDeleteTarget(rev)}
                        >
                          <TrashIcon className="h-3.5 w-3.5" />
                          Remove
                        </Button>
                      </div>
                    ))}
                  </div>

                  <Pagination
                    compact
                    page={reviewPagination.page}
                    totalPages={reviewPagination.totalPages}
                    totalItems={reviewPagination.total}
                    itemLabel="reviews"
                    onPageChange={setReviewPage}
                  />
                </>
              )}
            </>
          )}

          {activeTab === 'users' && (
            <>
              <div className="border-b border-[#DED8CA] pb-4">
                <h2 className="font-serif text-2xl font-normal text-[#181A1C]">
                  Registered Accounts
                </h2>
                <p className="text-xs text-[#77746C] tabular-nums">
                  {userStats ? userStats.totalUsers : userPagination.total} registered members
                </p>
              </div>

              {usersLoading ? (
                <TableSkeleton rows={6} />
              ) : users.length === 0 ? (
                <EmptyState
                  title="No registered users"
                  description="Registered accounts will appear in this directory."
                />
              ) : (
                <>
                  <div className="overflow-x-auto border-y border-[#DED8CA] bg-white">
                    <table className="min-w-full divide-y divide-[#DED8CA] text-left text-sm">
                      <thead className="bg-[#F1EDE4]/80 text-[10px] font-semibold uppercase tracking-[0.16em] text-[#57595D]">
                        <tr>
                          <th className="px-5 py-3.5">Member Name</th>
                          <th className="px-4 py-3.5">Email Address</th>
                          <th className="px-4 py-3.5">Role</th>
                          <th className="px-5 py-3.5">Joined Date</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#EBE6DC]">
                        {users.map((u) => (
                          <tr key={u._id} className="transition hover:bg-[#F8F6F1]">
                            <td className="px-5 py-4 font-medium text-[#181A1C]">{u.name}</td>
                            <td className="px-4 py-4 text-[#57595D]">{u.email}</td>
                            <td className="px-4 py-4">
                              <StatusBadge value={u.role} minimal />
                            </td>
                            <td className="px-5 py-4 text-xs text-[#77746C]">
                              {formatDate(u.createdAt)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  <Pagination
                    compact
                    page={userPagination.page}
                    totalPages={userPagination.totalPages}
                    totalItems={userPagination.total}
                    itemLabel="users"
                    onPageChange={(nextPage) => {
                      setUsersError('');
                      setUserPage(nextPage);
                    }}
                  />
                </>
              )}
            </>
          )}
        </div>
      </div>

      {/* Reject Listing Modal */}
      {rejectTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#111214]/65 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label="Reject property listing"
        >
          <form
            onSubmit={handleRejectSubmit}
            className="w-full max-w-lg border-t-2 border-[#9B2219] bg-white p-6 shadow-xl"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-[#9B2219]">
                  Moderation Decision
                </p>
                <h3 className="mt-1 font-serif text-2xl text-[#181A1C]">Reject Listing</h3>
              </div>
              <button
                type="button"
                onClick={() => setRejectTarget(null)}
                className="p-1 text-[#77746C] hover:text-[#181A1C]"
              >
                <CloseIcon className="h-4 w-4" />
              </button>
            </div>
            <p className="mt-2 text-sm text-[#57595D]">
              Provide a clear reason for rejecting <strong>{rejectTarget.title}</strong>. The
              listing owner will see this feedback.
            </p>
            <textarea
              required
              rows={4}
              value={rejectionReason}
              onChange={(e) => setRejectionReason(e.target.value)}
              placeholder="e.g. Please provide higher-resolution cover photography and clarify total built-up area."
              className="mt-4 w-full rounded-[2px] border border-[#D4CEC0] p-3 text-sm text-[#181A1C] focus:border-[#181A1C] focus:outline-none"
            />
            <div className="mt-5 flex justify-end gap-2">
              <Button type="button" variant="secondary" size="sm" onClick={() => setRejectTarget(null)}>
                Cancel
              </Button>
              <Button
                type="submit"
                variant="danger"
                size="sm"
                loading={moderatingId === rejectTarget._id}
              >
                Confirm Rejection
              </Button>
            </div>
          </form>
        </div>
      )}

      {/* Enquiry Detail & Status Modal */}
      {selectedEnquiry && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#111214]/65 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label="Inspect property enquiry"
        >
          <form
            onSubmit={handleSaveEnquiry}
            className="w-full max-w-xl border-t-2 border-[#181A1C] bg-white p-6 shadow-xl"
          >
            <div className="flex items-start justify-between gap-3 border-b border-[#EBE6DC] pb-4">
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-[#936F2B]">
                  Enquiry Record
                </p>
                <h3 className="mt-1 font-serif text-2xl text-[#181A1C]">{selectedEnquiry.name}</h3>
                <p className="text-xs text-[#57595D]">
                  {selectedEnquiry.email} &middot; {selectedEnquiry.phone}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedEnquiry(null)}
                className="p-1 text-[#77746C] hover:text-[#181A1C]"
              >
                <CloseIcon className="h-4 w-4" />
              </button>
            </div>

            {selectedEnquiry.property && (
              <div className="mt-4 bg-[#FAF8F4] p-3 text-xs">
                <span className="font-semibold text-[#181A1C]">
                  {selectedEnquiry.property.title}
                </span>{' '}
                &middot; {selectedEnquiry.property.location} &middot;{' '}
                {formatPrice(
                  selectedEnquiry.property.price,
                  selectedEnquiry.property.listingType
                )}
              </div>
            )}

            <p className="mt-4 whitespace-pre-line border-b border-[#EBE6DC] pb-4 text-sm leading-relaxed text-[#57595D]">
              {selectedEnquiry.message}
            </p>

            <div className="mt-4 space-y-3">
              <div>
                <label className="mb-1 block text-xs font-semibold uppercase tracking-[0.12em] text-[#181A1C]">
                  Status
                </label>
                <select
                  value={enquiryStatusDraft}
                  onChange={(e) => setEnquiryStatusDraft(e.target.value)}
                  className="w-full rounded-[2px] border border-[#D4CEC0] bg-white px-3 py-2 text-sm text-[#181A1C]"
                >
                  {ENQUIRY_STATUSES.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold uppercase tracking-[0.12em] text-[#181A1C]">
                  Internal Advisory Notes
                </label>
                <textarea
                  rows={3}
                  value={enquiryNoteDraft}
                  onChange={(e) => setEnquiryNoteDraft(e.target.value)}
                  maxLength={1000}
                  placeholder="Optional internal follow-up notes..."
                  className="w-full rounded-[2px] border border-[#D4CEC0] p-2.5 text-sm text-[#181A1C]"
                />
              </div>
            </div>

            <div className="mt-5 flex justify-end gap-2">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => setSelectedEnquiry(null)}
              >
                Close
              </Button>
              <Button type="submit" variant="primary" size="sm" loading={savingEnquiry}>
                Save Update
              </Button>
            </div>
          </form>
        </div>
      )}

      <ConfirmModal
        isOpen={Boolean(deleteTarget)}
        title="Delete Property Listing"
        message={`Are you sure you want to delete "${deleteTarget?.title}"? This action permanently removes the listing from EstateDesk.`}
        confirmLabel="Delete Property"
        loading={deleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />

      <ConfirmModal
        isOpen={Boolean(reviewDeleteTarget)}
        title="Remove Property Review"
        message="Permanently remove this review and recalculate the property's average rating?"
        confirmLabel="Remove Review"
        loading={deletingReview}
        onConfirm={handleDeleteReview}
        onCancel={() => setReviewDeleteTarget(null)}
      />
    </div>
  );
}
