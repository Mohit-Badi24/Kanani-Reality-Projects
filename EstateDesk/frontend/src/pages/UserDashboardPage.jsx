import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { AlertBanner } from '../components/AlertBanner';
import { ConfirmModal } from '../components/ConfirmModal';
import { EmptyState } from '../components/EmptyState';
import {
  ArrowRightIcon,
  BuildingIcon,
  EditIcon,
  HeartIcon,
  PlusIcon,
  SearchIcon,
  ShieldIcon,
  TrashIcon,
  UserIcon,
} from '../components/Icons';
import { PropertyCard } from '../components/PropertyCard';
import { StatCard } from '../components/StatCard';
import { StatusBadge } from '../components/StatusBadge';
import { Button } from '../components/ui/Button';
import { PropertyGridSkeleton, StatGridSkeleton } from '../components/ui/Skeletons';
import { buttonStyles } from '../components/ui/buttonStyles';
import { useAuth } from '../context/useAuth';
import { useShortlist } from '../context/useShortlist';
import { useToast } from '../context/useToast';
import { extractErrorMessage, isCanceledError } from '../services/api';
import { propertyService } from '../services/propertyService';
import {
  FALLBACK_PROPERTY_IMAGE,
  formatDate,
  formatPrice,
  handlePropertyImageError,
} from '../utils/formatters';

export function UserDashboardPage() {
  const { user, isAdmin } = useAuth();
  const { savedCount } = useShortlist();
  const { notify } = useToast();
  const location = useLocation();

  const [accessNotice, setAccessNotice] = useState(
    location.state?.accessDenied || location.state?.notice || ''
  );
  const [stats, setStats] = useState(null);
  const [recentListings, setRecentListings] = useState([]);
  const [myListings, setMyListings] = useState([]);
  const [myLoading, setMyLoading] = useState(true);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;

    const loadDashboard = async () => {
      try {
        const [statsRes, listingsRes, mineRes] = await Promise.all([
          propertyService.getPropertyStats({ signal: controller.signal }),
          propertyService.getProperties(
            { limit: 4, sort: 'newest' },
            { signal: controller.signal }
          ),
          propertyService.getMyProperties({ limit: 8 }, { signal: controller.signal }),
        ]);
        if (!active) return;
        setStats(statsRes.stats || null);
        setRecentListings(listingsRes.properties || []);
        setMyListings(mineRes.properties || []);
      } catch (err) {
        if (!active || isCanceledError(err)) return;
        setError(extractErrorMessage(err, 'Unable to load dashboard overview.'));
      } finally {
        if (active) {
          setLoading(false);
          setMyLoading(false);
        }
      }
    };

    loadDashboard();
    return () => {
      active = false;
      controller.abort();
    };
  }, []);

  const handleConfirmDelete = async () => {
    if (!deleteTarget || deleting) return;
    setDeleting(true);
    try {
      await propertyService.deleteProperty(deleteTarget._id);
      setMyListings((prev) => prev.filter((item) => item._id !== deleteTarget._id));
      notify({
        type: 'info',
        title: 'Listing removed',
        message: `"${deleteTarget.title}" was deleted.`,
      });
      setDeleteTarget(null);
    } catch (err) {
      setError(extractErrorMessage(err, 'Could not delete your property listing.'));
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      {/* Masthead */}
      <div className="flex flex-col gap-4 pb-8 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-[0.24em] text-[#936F2B]">
            Member Workspace
          </p>
          <h1 className="mt-1.5 font-serif text-3xl font-normal text-[#181A1C] sm:text-5xl">
            Welcome, <span className="italic">{user?.name}</span>
          </h1>
          <p className="mt-2 text-sm text-[#57595D]">
            Your personal dossier, account shortlist, submitted listings, and enquiries.
          </p>
        </div>

        <div className="flex flex-wrap gap-3">
          <Link to="/properties/new" className={buttonStyles({ variant: 'gold', size: 'md' })}>
            <PlusIcon className="h-3.5 w-3.5" />
            Submit Listing
          </Link>
          <Link to="/properties" className={buttonStyles({ variant: 'primary', size: 'md' })}>
            <SearchIcon className="h-3.5 w-3.5" />
            Browse Residences
          </Link>
          {isAdmin && (
            <Link to="/admin" className={buttonStyles({ variant: 'secondary', size: 'md' })}>
              <ShieldIcon className="h-3.5 w-3.5" />
              Admin Portal
            </Link>
          )}
        </div>
      </div>

      {/* Hairline Portfolio Ledger */}
      {loading && !stats ? (
        <StatGridSkeleton count={4} />
      ) : (
        <div className="grid divide-y divide-[#DED8CA] border-y border-[#DED8CA] py-3 sm:grid-cols-2 sm:divide-x sm:divide-y-0 lg:grid-cols-4">
          <StatCard
            index="01"
            label="Public Available"
            value={stats ? stats.availableCount : '—'}
            subtitle="Approved live marketplace"
            icon={<BuildingIcon className="h-4 w-4" />}
          />
          <StatCard
            index="02"
            label="My Submissions"
            value={myListings.length}
            subtitle="Listings created by you"
          />
          <StatCard
            index="03"
            label="Saved Shortlist"
            value={savedCount}
            subtitle="Synced to your account"
            icon={<HeartIcon filled={savedCount > 0} className="h-4 w-4" />}
          />
          <StatCard
            index="04"
            label="Market Mix"
            value={stats ? `${stats.buyCount} / ${stats.rentCount}` : '—'}
            subtitle="Buy vs Rent inventory"
          />
        </div>
      )}

      {accessNotice && (
        <div className="mt-6">
          <AlertBanner type="info" message={accessNotice} onDismiss={() => setAccessNotice('')} />
        </div>
      )}

      {error && (
        <div className="mt-6">
          <AlertBanner type="error" message={error} onDismiss={() => setError('')} />
        </div>
      )}

      {/* Split Workspace */}
      <div className="mt-10 grid gap-10 lg:grid-cols-12">
        <aside className="space-y-8 lg:col-span-4">
          {/* Account Dossier */}
          <div className="border-t-2 border-[#181A1C] bg-white p-6 shadow-[0_2px_12px_-4px_rgba(24,26,28,0.06)]">
            <div className="flex items-center gap-3.5 border-b border-[#EBE6DC] pb-5">
              <div className="flex h-11 w-11 items-center justify-center rounded-[2px] bg-[#181A1C] text-[#D1B273]">
                <UserIcon className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <p className="truncate font-serif text-xl font-medium text-[#181A1C]">
                  {user?.name}
                </p>
                <div className="mt-1 flex items-center gap-2.5">
                  <StatusBadge value={user?.role || 'user'} minimal />
                  <span className="text-xs text-[#77746C]">Since {formatDate(user?.createdAt)}</span>
                </div>
              </div>
            </div>

            <dl className="mt-5 divide-y divide-[#EBE6DC] text-sm">
              <div className="py-3">
                <dt className="text-[10px] font-semibold uppercase tracking-[0.16em] text-[#77746C]">
                  Email Address
                </dt>
                <dd className="mt-1 break-all font-medium text-[#181A1C]">{user?.email}</dd>
              </div>
              <div className="py-3">
                <dt className="text-[10px] font-semibold uppercase tracking-[0.16em] text-[#77746C]">
                  Permissions
                </dt>
                <dd className="mt-1 text-xs leading-relaxed text-[#57595D]">
                  {isAdmin
                    ? 'Administrator — Full listing moderation, enquiry triage, reviews, and user directory.'
                    : 'Member — Persistent shortlist, property enquiries, reviews, comparison, and listing submissions.'}
                </dd>
              </div>
            </dl>
          </div>

          {/* Quick Directory Links */}
          <div className="border-t border-[#DED8CA] pt-6">
            <p className="text-[10px] font-semibold uppercase tracking-[0.22em] text-[#936F2B]">
              Workspace Shortcuts
            </p>
            <h2 className="mt-1 font-serif text-xl font-normal text-[#181A1C]">
              Direct Views
            </h2>
            <div className="mt-4 divide-y divide-[#DED8CA] border-y border-[#DED8CA]">
              {[
                { label: `My Shortlist (${savedCount})`, to: '/shortlist' },
                { label: 'My Enquiries', to: '/enquiries' },
                { label: 'Submit a Property Listing', to: '/properties/new' },
                { label: 'Compare Properties', to: '/compare' },
                { label: 'INR Home Loan EMI Calculator', to: '/emi-calculator' },
              ].map((shortcut) => (
                <Link
                  key={shortcut.label}
                  to={shortcut.to}
                  className="group flex items-center justify-between py-3.5 text-sm font-medium text-[#181A1C] transition hover:text-[#936F2B]"
                >
                  <span>{shortcut.label}</span>
                  <ArrowRightIcon className="h-3.5 w-3.5 text-[#77746C] transition group-hover:translate-x-1 group-hover:text-[#936F2B]" />
                </Link>
              ))}
            </div>
          </div>
        </aside>

        {/* Main Column: My Submissions + Recently Approved Listings */}
        <div className="space-y-12 lg:col-span-8">
          <section>
            <div className="flex flex-wrap items-end justify-between gap-3 border-b border-[#DED8CA] pb-4">
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-[0.22em] text-[#936F2B]">
                  Listing Moderation Status
                </p>
                <h2 className="mt-1 font-serif text-2xl font-normal text-[#181A1C]">
                  My Submitted Listings
                </h2>
              </div>
              <Link to="/properties/new" className={buttonStyles({ variant: 'secondary', size: 'sm' })}>
                <PlusIcon className="h-3.5 w-3.5" />
                Submit New
              </Link>
            </div>

            <div className="mt-5">
              {myLoading ? (
                <p className="text-sm text-[#77746C]">Loading your listings...</p>
              ) : myListings.length === 0 ? (
                <EmptyState
                  title="No listings submitted yet"
                  description="Submit a property for administrator verification. Once approved, it will appear in the public directory."
                  action={
                    <Link
                      to="/properties/new"
                      className={buttonStyles({ variant: 'primary', size: 'md' })}
                    >
                      Submit Your First Listing
                    </Link>
                  }
                />
              ) : (
                <div className="divide-y divide-[#DED8CA] border border-[#DED8CA] bg-white">
                  {myListings.map((item) => (
                    <div
                      key={item._id}
                      className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="flex min-w-0 items-start gap-3.5">
                        <img
                          src={item.imageUrl || FALLBACK_PROPERTY_IMAGE}
                          alt={item.title}
                          onError={handlePropertyImageError}
                          className="h-16 w-22 shrink-0 rounded-[2px] bg-[#EFEAE0] object-cover"
                        />
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <StatusBadge value={item.approvalStatus || 'Pending Approval'} />
                            <StatusBadge value={item.availabilityStatus} minimal />
                          </div>
                          <Link
                            to={`/properties/${item._id}`}
                            className="mt-1.5 block truncate font-serif text-lg font-medium text-[#181A1C] hover:text-[#936F2B]"
                          >
                            {item.title}
                          </Link>
                          <p className="text-xs text-[#57595D] tabular-nums">
                            {item.location} &middot; {formatPrice(item.price, item.listingType)}
                          </p>
                          {item.approvalStatus === 'Rejected' && item.rejectionReason && (
                            <p className="mt-1.5 text-xs text-[#9B2219]">
                              Reason: {item.rejectionReason}
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="flex shrink-0 items-center gap-2">
                        <Link
                          to={`/properties/${item._id}/edit`}
                          className={buttonStyles({ variant: 'secondary', size: 'xs' })}
                        >
                          <EditIcon className="h-3.5 w-3.5" />
                          Edit
                        </Link>
                        <Button
                          variant="dangerSoft"
                          size="xs"
                          onClick={() => setDeleteTarget(item)}
                        >
                          <TrashIcon className="h-3.5 w-3.5" />
                          Delete
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </section>

          <section>
            <div className="flex flex-wrap items-end justify-between gap-3 border-b border-[#DED8CA] pb-4">
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-[0.22em] text-[#936F2B]">
                  Fresh Inventory
                </p>
                <h2 className="mt-1 font-serif text-2xl font-normal text-[#181A1C]">
                  Recently Listed Residences
                </h2>
              </div>
              <Link
                to="/properties"
                className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.12em] text-[#181A1C] hover:text-[#936F2B]"
              >
                View Full Directory
                <ArrowRightIcon className="h-3.5 w-3.5" />
              </Link>
            </div>

            <div className="mt-7">
              {loading ? (
                <PropertyGridSkeleton count={4} />
              ) : recentListings.length === 0 ? (
                <EmptyState
                  title="No approved properties right now"
                  description="Check back soon for newly curated residences."
                />
              ) : (
                <div className="grid gap-x-8 gap-y-10 sm:grid-cols-2">
                  {recentListings.map((property) => (
                    <PropertyCard key={property._id} property={property} />
                  ))}
                </div>
              )}
            </div>
          </section>
        </div>
      </div>

      <ConfirmModal
        isOpen={Boolean(deleteTarget)}
        title="Delete Your Listing"
        message={`Remove "${deleteTarget?.title}" permanently from EstateDesk?`}
        confirmLabel="Delete Listing"
        loading={deleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
