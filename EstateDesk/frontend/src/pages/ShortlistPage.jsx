import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { EmptyState } from '../components/EmptyState';
import { HeartIcon, TrashIcon } from '../components/Icons';
import { PropertyCard } from '../components/PropertyCard';
import { Breadcrumbs } from '../components/ui/Breadcrumbs';
import { Button } from '../components/ui/Button';
import { PropertyGridSkeleton } from '../components/ui/Skeletons';
import { buttonStyles } from '../components/ui/buttonStyles';
import { useAuth } from '../context/useAuth';
import { useShortlist } from '../context/useShortlist';
import { useToast } from '../context/useToast';
import { isCanceledError } from '../services/api';
import { propertyService } from '../services/propertyService';

export function ShortlistPage() {
  const { isAuthenticated } = useAuth();
  const { savedIds, savedProperties, loading, clearSaved } = useShortlist();
  const { notify } = useToast();

  const [guestProperties, setGuestProperties] = useState([]);
  const [loadedGuestKey, setLoadedGuestKey] = useState('');

  const guestKey = !isAuthenticated && savedIds.length > 0 ? savedIds.join(',') : '';
  const guestLoading = Boolean(guestKey) && loadedGuestKey !== guestKey;

  useEffect(() => {
    if (!guestKey) return undefined;

    const controller = new AbortController();
    let active = true;

    Promise.allSettled(
      savedIds.map((id) =>
        propertyService
          .getPropertyById(id, { signal: controller.signal })
          .then((res) => res.property)
      )
    )
      .then((results) => {
        if (!active) return;
        const resolved = results
          .filter((r) => r.status === 'fulfilled' && r.value)
          .map((r) => r.value);
        setGuestProperties(resolved);
        setLoadedGuestKey(guestKey);
      })
      .catch((err) => {
        if (!isCanceledError(err) && active) {
          setGuestProperties([]);
          setLoadedGuestKey(guestKey);
        }
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, [guestKey, savedIds]);

  const items = isAuthenticated
    ? savedProperties
    : savedIds.length === 0
    ? []
    : guestProperties;
  const isFetching = isAuthenticated ? loading : guestLoading;

  const handleClearAll = async () => {
    await clearSaved();
    notify({
      type: 'info',
      title: 'Shortlist cleared',
      message: 'All saved residences were removed from your shortlist.',
    });
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      <Breadcrumbs items={[{ label: 'Home', to: '/' }, { label: 'My Shortlist' }]} />

      <div className="mt-5 flex flex-col gap-4 border-b border-[#DED8CA] pb-8 md:flex-row md:items-end md:justify-between">
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-[0.24em] text-[#936F2B]">
            Curated Selection
          </p>
          <h1 className="mt-1.5 font-serif text-3xl font-normal text-[#181A1C] sm:text-5xl">
            My <span className="italic">Shortlist</span>
          </h1>
          <p className="mt-2 max-w-xl text-sm text-[#57595D]">
            {isAuthenticated
              ? 'Your favorites are securely synced to your EstateDesk account across sessions and devices.'
              : 'Your selections are stored temporarily in this browser. Sign in to persist them across devices.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {!isAuthenticated && savedIds.length > 0 && (
            <Link to="/login" className={buttonStyles({ variant: 'gold', size: 'sm' })}>
              Sign In to Sync Shortlist
            </Link>
          )}
          {items.length > 0 && (
            <Button variant="secondary" size="sm" onClick={handleClearAll}>
              <TrashIcon className="h-3.5 w-3.5" />
              Clear Shortlist
            </Button>
          )}
        </div>
      </div>

      <div className="mt-10">
        {isFetching ? (
          <PropertyGridSkeleton count={3} />
        ) : items.length === 0 ? (
          <EmptyState
            icon={<HeartIcon className="h-7 w-7 text-[#B38B41]" />}
            title="Your shortlist is empty"
            description="Browse the EstateDesk collection and click the heart icon on any property to save it here."
            action={
              <Link to="/properties" className={buttonStyles({ variant: 'primary', size: 'md' })}>
                Browse Residences
              </Link>
            }
          />
        ) : (
          <div className="grid gap-x-8 gap-y-12 sm:grid-cols-2 lg:grid-cols-3">
            {items.map((property) => (
              <PropertyCard key={property._id} property={property} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
