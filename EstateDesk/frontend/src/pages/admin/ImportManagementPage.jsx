import { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { AlertBanner } from '../../components/AlertBanner';
import { ShieldIcon } from '../../components/Icons';
import { Breadcrumbs } from '../../components/ui/Breadcrumbs';
import { buttonStyles } from '../../components/ui/buttonStyles';
import { ImportErrorPanel } from '../../components/admin/imports/ImportErrorPanel';
import { ImportOverview } from '../../components/admin/imports/ImportOverview';
import { ImportedPropertyDetails } from '../../components/admin/imports/ImportedPropertyDetails';
import { ImportedPropertyTable } from '../../components/admin/imports/ImportedPropertyTable';
import { PendingVerificationTable } from '../../components/admin/imports/PendingVerificationTable';
import { PropertyChangeHistory } from '../../components/admin/imports/PropertyChangeHistory';
import { SourceManagementPanel } from '../../components/admin/imports/SourceManagementPanel';
import { SyncHistoryTable } from '../../components/admin/imports/SyncHistoryTable';
import { SyncManagementPanel } from '../../components/admin/imports/SyncManagementPanel';
import { useToast } from '../../context/useToast';
import { extractErrorMessage, isCanceledError } from '../../services/api';
import { importService } from '../../services/importService';

const IMPORT_TABS = [
  { id: 'overview', label: 'Overview' },
  { id: 'properties', label: 'Imported Properties' },
  { id: 'sync', label: 'Sync Controls' },
  { id: 'runs', label: 'Sync History' },
  { id: 'history', label: 'Change History' },
  { id: 'verification', label: 'Pending Verification' },
  { id: 'sources', label: 'Sources' },
  { id: 'errors', label: 'Errors & Attention' },
];

const INITIAL_PROP_FILTERS = {
  sourceSlug: 'All',
  propertyType: 'All',
  listingType: 'All',
  sourceStatus: 'All',
  adminReviewStatus: 'All',
  sortBy: 'latest_import',
};

const INITIAL_RUN_FILTERS = {
  sourceSlug: 'All',
  executionStatus: 'All',
  triggerType: 'All',
};

const INITIAL_HISTORY_FILTERS = {
  sourceSlug: 'All',
  changeType: 'All',
  dateFrom: '',
  dateTo: '',
};

export function ImportManagementPage() {
  const { notify } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();
  const requestedTab = searchParams.get('tab');
  const [activeTab, setActiveTab] = useState(
    IMPORT_TABS.some((t) => t.id === requestedTab) ? requestedTab : 'overview'
  );
  const [bannerError, setBannerError] = useState('');

  // Overview & shared system state
  const [overview, setOverview] = useState(null);
  const [overviewError, setOverviewError] = useState('');
  const [overviewRefreshKey, setOverviewRefreshKey] = useState(0);
  const [loadedOverviewKey, setLoadedOverviewKey] = useState(-1);

  // Imported Properties state
  const [properties, setProperties] = useState([]);
  const [propertiesPagination, setPropertiesPagination] = useState({ total: 0, page: 1, totalPages: 1 });
  const [propertiesPage, setPropertiesPage] = useState(1);
  const [propFilters, setPropFilters] = useState(INITIAL_PROP_FILTERS);
  const [propSearchInput, setPropSearchInput] = useState('');
  const [propSearchQuery, setPropSearchQuery] = useState('');
  const [propertiesError, setPropertiesError] = useState('');
  const [propertiesRefreshKey, setPropertiesRefreshKey] = useState(0);
  const [loadedPropKey, setLoadedPropKey] = useState('');

  // Detail modal state
  const [detailId, setDetailId] = useState(null);
  const [detailDoc, setDetailDoc] = useState(null);
  const [detailHistory, setDetailHistory] = useState([]);
  const [detailError, setDetailError] = useState('');
  const [detailRefreshKey, setDetailRefreshKey] = useState(0);
  const [loadedDetailKey, setLoadedDetailKey] = useState('');
  const [detailBusyAction, setDetailBusyAction] = useState('');

  // Sync runs history state
  const [runs, setRuns] = useState([]);
  const [runsPagination, setRunsPagination] = useState({ total: 0, page: 1, totalPages: 1 });
  const [runsPage, setRunsPage] = useState(1);
  const [runFilters, setRunFilters] = useState(INITIAL_RUN_FILTERS);
  const [runsError, setRunsError] = useState('');
  const [runsRefreshKey, setRunsRefreshKey] = useState(0);
  const [loadedRunsKey, setLoadedRunsKey] = useState('');

  // Property change history state
  const [historyRows, setHistoryRows] = useState([]);
  const [historyPagination, setHistoryPagination] = useState({ total: 0, page: 1, totalPages: 1 });
  const [historyPage, setHistoryPage] = useState(1);
  const [historyFilters, setHistoryFilters] = useState(INITIAL_HISTORY_FILTERS);
  const [historySearchInput, setHistorySearchInput] = useState('');
  const [historySearchQuery, setHistorySearchQuery] = useState('');
  const [historyError, setHistoryError] = useState('');
  const [historyRefreshKey, setHistoryRefreshKey] = useState(0);
  const [loadedHistoryKey, setLoadedHistoryKey] = useState('');

  // Pending verification state
  const [pendingProps, setPendingProps] = useState([]);
  const [pendingPagination, setPendingPagination] = useState({ total: 0, page: 1, totalPages: 1 });
  const [pendingPage, setPendingPage] = useState(1);
  const [pendingSourceFilter, setPendingSourceFilter] = useState('All');
  const [pendingError, setPendingError] = useState('');
  const [pendingRefreshKey, setPendingRefreshKey] = useState(0);
  const [loadedPendingKey, setLoadedPendingKey] = useState('');
  const [pendingBusyId, setPendingBusyId] = useState('');

  // Error & attention runs state
  const [errorRuns, setErrorRuns] = useState([]);
  const [errorRunsPagination, setErrorRunsPagination] = useState({ total: 0, page: 1, totalPages: 1 });
  const [errorRunsPage, setErrorRunsPage] = useState(1);
  const [errorRunsError, setErrorRunsError] = useState('');
  const [errorRunsRefreshKey, setErrorRunsRefreshKey] = useState(0);
  const [loadedErrorRunsKey, setLoadedErrorRunsKey] = useState('');

  // Sync / schedule action locks
  const [syncBusyAction, setSyncBusyAction] = useState('');
  const [sourceBusySlug, setSourceBusySlug] = useState('');

  const switchTab = useCallback(
    (tabId) => {
      setActiveTab(tabId);
      setBannerError('');
      setSearchParams(tabId === 'overview' ? {} : { tab: tabId }, { replace: true });
    },
    [setSearchParams]
  );

  // Debounced search terms
  useEffect(() => {
    const timer = setTimeout(() => {
      setPropSearchQuery(propSearchInput.trim());
      setPropertiesPage(1);
    }, 350);
    return () => clearTimeout(timer);
  }, [propSearchInput]);

  useEffect(() => {
    const timer = setTimeout(() => {
      setHistorySearchQuery(historySearchInput.trim());
      setHistoryPage(1);
    }, 350);
    return () => clearTimeout(timer);
  }, [historySearchInput]);

  const propRequestKey = JSON.stringify({
    page: propertiesPage,
    search: propSearchQuery,
    ...propFilters,
    refresh: propertiesRefreshKey,
  });
  const runsRequestKey = JSON.stringify({
    page: runsPage,
    ...runFilters,
    refresh: runsRefreshKey,
  });
  const historyRequestKey = JSON.stringify({
    page: historyPage,
    search: historySearchQuery,
    ...historyFilters,
    refresh: historyRefreshKey,
  });
  const pendingRequestKey = `${pendingPage}|${pendingSourceFilter}|${pendingRefreshKey}`;
  const errorRunsRequestKey = `${errorRunsPage}|${errorRunsRefreshKey}`;
  const detailRequestKey = detailId ? `${detailId}|${detailRefreshKey}` : '';

  const overviewLoading = loadedOverviewKey !== overviewRefreshKey;
  const propertiesLoading = activeTab === 'properties' && loadedPropKey !== propRequestKey;
  const runsLoading = activeTab === 'runs' && loadedRunsKey !== runsRequestKey;
  const historyLoading = activeTab === 'history' && loadedHistoryKey !== historyRequestKey;
  const pendingLoading = activeTab === 'verification' && loadedPendingKey !== pendingRequestKey;
  const errorRunsLoading = activeTab === 'errors' && loadedErrorRunsKey !== errorRunsRequestKey;
  const detailLoading = Boolean(detailId) && loadedDetailKey !== detailRequestKey;

  // Fetch Overview & Registered Source Registry
  useEffect(() => {
    const controller = new AbortController();

    importService
      .getSyncStatus({ signal: controller.signal })
      .then((res) => {
        if (!controller.signal.aborted) {
          setOverview(res);
          setOverviewError('');
        }
      })
      .catch((err) => {
        if (!isCanceledError(err) && !controller.signal.aborted) {
          setOverviewError(extractErrorMessage(err, 'Failed to load import overview metrics.'));
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoadedOverviewKey(overviewRefreshKey);
        }
      });

    return () => controller.abort();
  }, [overviewRefreshKey]);

  // Fetch Imported Properties when tab is active
  useEffect(() => {
    if (activeTab !== 'properties') return undefined;
    const controller = new AbortController();

    importService
      .getImportedProperties(
        {
          page: propertiesPage,
          limit: 12,
          search: propSearchQuery,
          ...propFilters,
        },
        { signal: controller.signal }
      )
      .then((res) => {
        if (!controller.signal.aborted) {
          setProperties(res.properties || []);
          setPropertiesPagination(res.pagination || { total: 0, page: 1, totalPages: 1 });
          setPropertiesError('');
        }
      })
      .catch((err) => {
        if (!isCanceledError(err) && !controller.signal.aborted) {
          setPropertiesError(extractErrorMessage(err, 'Unable to load imported properties.'));
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoadedPropKey(propRequestKey);
        }
      });

    return () => controller.abort();
  }, [activeTab, propertiesPage, propSearchQuery, propFilters, propRequestKey]);

  // Fetch Sync Runs when tab is active
  useEffect(() => {
    if (activeTab !== 'runs') return undefined;
    const controller = new AbortController();

    importService
      .getSyncRuns(
        { page: runsPage, limit: 15, ...runFilters },
        { signal: controller.signal }
      )
      .then((res) => {
        if (!controller.signal.aborted) {
          setRuns(res.runs || []);
          setRunsPagination(res.pagination || { total: 0, page: 1, totalPages: 1 });
          setRunsError('');
        }
      })
      .catch((err) => {
        if (!isCanceledError(err) && !controller.signal.aborted) {
          setRunsError(extractErrorMessage(err, 'Unable to load synchronization history.'));
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoadedRunsKey(runsRequestKey);
        }
      });

    return () => controller.abort();
  }, [activeTab, runsPage, runFilters, runsRequestKey]);

  // Fetch Property Change History when tab is active
  useEffect(() => {
    if (activeTab !== 'history') return undefined;
    const controller = new AbortController();

    importService
      .getImportHistory(
        {
          page: historyPage,
          limit: 15,
          search: historySearchQuery,
          ...historyFilters,
        },
        { signal: controller.signal }
      )
      .then((res) => {
        if (!controller.signal.aborted) {
          setHistoryRows(res.history || []);
          setHistoryPagination(res.pagination || { total: 0, page: 1, totalPages: 1 });
          setHistoryError('');
        }
      })
      .catch((err) => {
        if (!isCanceledError(err) && !controller.signal.aborted) {
          setHistoryError(extractErrorMessage(err, 'Unable to load property change history.'));
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoadedHistoryKey(historyRequestKey);
        }
      });

    return () => controller.abort();
  }, [activeTab, historyPage, historySearchQuery, historyFilters, historyRequestKey]);

  // Fetch Pending Verification records when tab is active
  useEffect(() => {
    if (activeTab !== 'verification') return undefined;
    const controller = new AbortController();

    importService
      .getPendingVerificationProperties(
        {
          page: pendingPage,
          limit: 12,
          sourceSlug: pendingSourceFilter,
        },
        { signal: controller.signal }
      )
      .then((res) => {
        if (!controller.signal.aborted) {
          setPendingProps(res.properties || []);
          setPendingPagination(res.pagination || { total: 0, page: 1, totalPages: 1 });
          setPendingError('');
        }
      })
      .catch((err) => {
        if (!isCanceledError(err) && !controller.signal.aborted) {
          setPendingError(
            extractErrorMessage(err, 'Unable to load pending verification listings.')
          );
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoadedPendingKey(pendingRequestKey);
        }
      });

    return () => controller.abort();
  }, [activeTab, pendingPage, pendingSourceFilter, pendingRequestKey]);

  // Fetch Error / Attention Runs when tab is active
  useEffect(() => {
    if (activeTab !== 'errors') return undefined;
    const controller = new AbortController();

    importService
      .getSyncRuns(
        { page: errorRunsPage, limit: 12, statusGroup: 'attention' },
        { signal: controller.signal }
      )
      .then((res) => {
        if (!controller.signal.aborted) {
          setErrorRuns(res.runs || []);
          setErrorRunsPagination(res.pagination || { total: 0, page: 1, totalPages: 1 });
          setErrorRunsError('');
        }
      })
      .catch((err) => {
        if (!isCanceledError(err) && !controller.signal.aborted) {
          setErrorRunsError(extractErrorMessage(err, 'Unable to load failed synchronization logs.'));
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoadedErrorRunsKey(errorRunsRequestKey);
        }
      });

    return () => controller.abort();
  }, [activeTab, errorRunsPage, errorRunsRequestKey]);

  // Fetch Single Imported Property Details when modal opens
  useEffect(() => {
    if (!detailId) return undefined;
    const controller = new AbortController();

    importService
      .getImportedPropertyById(detailId, { signal: controller.signal })
      .then((res) => {
        if (!controller.signal.aborted) {
          setDetailDoc(res.importedProperty || null);
          setDetailHistory(res.history || []);
          setDetailError('');
        }
      })
      .catch((err) => {
        if (!isCanceledError(err) && !controller.signal.aborted) {
          setDetailError(extractErrorMessage(err, 'Unable to load imported property details.'));
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoadedDetailKey(detailRequestKey);
        }
      });

    return () => controller.abort();
  }, [detailId, detailRequestKey]);

  const refreshAfterMutation = () => {
    setOverviewRefreshKey((k) => k + 1);
    setPropertiesRefreshKey((k) => k + 1);
    setRunsRefreshKey((k) => k + 1);
    setHistoryRefreshKey((k) => k + 1);
    setPendingRefreshKey((k) => k + 1);
    setErrorRunsRefreshKey((k) => k + 1);
  };

  // Review & Link Mutations
  const handleApproveImported = async (id) => {
    if (detailBusyAction) return;
    setDetailBusyAction('approve');
    try {
      const res = await importService.reviewImportedProperty(id, {
        adminReviewStatus: 'approved',
      });
      notify({ type: 'success', title: 'Record approved', message: res.message });
      setDetailRefreshKey((k) => k + 1);
      refreshAfterMutation();
    } catch (err) {
      notify({
        type: 'error',
        title: 'Approval failed',
        message: extractErrorMessage(err, 'Could not approve imported property.'),
      });
    } finally {
      setDetailBusyAction('');
    }
  };

  const handleRejectImported = async (id, rejectionReason) => {
    if (detailBusyAction) return;
    setDetailBusyAction('reject');
    try {
      const res = await importService.reviewImportedProperty(id, {
        adminReviewStatus: 'rejected',
        rejectionReason,
      });
      notify({ type: 'info', title: 'Record rejected', message: res.message });
      setDetailRefreshKey((k) => k + 1);
      refreshAfterMutation();
    } catch (err) {
      notify({
        type: 'error',
        title: 'Rejection failed',
        message: extractErrorMessage(err, 'Could not reject imported property.'),
      });
    } finally {
      setDetailBusyAction('');
    }
  };

  const handleCreateAndLink = async (id) => {
    if (detailBusyAction) return;
    setDetailBusyAction('create_link');
    try {
      const res = await importService.linkImportedProperty(id, { createNewProperty: true });
      notify({ type: 'success', title: 'Published to EstateDesk', message: res.message });
      setDetailRefreshKey((k) => k + 1);
      refreshAfterMutation();
    } catch (err) {
      notify({
        type: 'error',
        title: 'Publishing failed',
        message: extractErrorMessage(err, 'Could not create EstateDesk listing.'),
      });
    } finally {
      setDetailBusyAction('');
    }
  };

  const handleLinkExisting = async (id, existingPropertyId) => {
    if (detailBusyAction) return;
    setDetailBusyAction('existing_link');
    try {
      const res = await importService.linkImportedProperty(id, { existingPropertyId });
      notify({ type: 'success', title: 'Linked listing', message: res.message });
      setDetailRefreshKey((k) => k + 1);
      refreshAfterMutation();
    } catch (err) {
      notify({
        type: 'error',
        title: 'Link failed',
        message: extractErrorMessage(err, 'Could not link to existing EstateDesk property.'),
      });
    } finally {
      setDetailBusyAction('');
    }
  };

  // Manual Pending Verification Status Confirmation
  const handleConfirmPendingStatus = async (id, payload) => {
    if (pendingBusyId) return;
    setPendingBusyId(id);
    setBannerError('');
    try {
      const res = await importService.confirmImportedPropertyStatus(id, payload);
      notify({ type: 'success', title: 'Status confirmed', message: res.message });
      refreshAfterMutation();
    } catch (err) {
      const msg = extractErrorMessage(err, 'Unable to update verification status.');
      setBannerError(msg);
      notify({ type: 'error', title: 'Verification update failed', message: msg });
      throw err;
    } finally {
      setPendingBusyId('');
    }
  };

  // Sync Trigger & Scheduler Configuration
  const handleTriggerSync = async ({ sourceSlug, dryRun }) => {
    const key = `${dryRun ? 'dry' : 'sync'}:${sourceSlug}`;
    if (syncBusyAction) return null;
    setSyncBusyAction(key);
    setBannerError('');
    try {
      const res =
        sourceSlug === 'vital_space' && dryRun
          ? await importService.triggerVitalSpaceDryRun()
          : await importService.triggerSync({ sourceSlug, dryRun });
      notify({
        type: 'success',
        title: dryRun ? 'Dry-run completed' : 'Synchronization finished',
        message: `Completed run for ${sourceSlug}.`,
      });
      refreshAfterMutation();
      return res;
    } catch (err) {
      const msg = extractErrorMessage(err, `Failed to trigger synchronization for ${sourceSlug}.`);
      setBannerError(msg);
      notify({ type: 'error', title: 'Sync failed', message: msg });
      return null;
    } finally {
      setSyncBusyAction('');
    }
  };

  const handleUpdateSchedule = async (sourceSlug, payload) => {
    if (sourceBusySlug || syncBusyAction) return;
    setSourceBusySlug(sourceSlug);
    setBannerError('');
    try {
      await importService.updateSourceSchedule(sourceSlug, payload);
      notify({
        type: 'success',
        title: 'Schedule updated',
        message: `Configuration saved for ${sourceSlug}.`,
      });
      refreshAfterMutation();
    } catch (err) {
      const msg = extractErrorMessage(err, `Could not update schedule for ${sourceSlug}.`);
      setBannerError(msg);
      notify({ type: 'error', title: 'Schedule update blocked', message: msg });
    } finally {
      setSourceBusySlug('');
    }
  };

  const sourceList = overview?.sources || overview?.adapters || [];
  const pendingVerifCount = overview?.countsByStatus?.pending_verification ?? 0;
  const pendingReviewCount = overview?.countsByReviewStatus?.pending_review ?? 0;

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 sm:py-12 lg:px-8">
      <Breadcrumbs
        items={[
          { label: 'Home', to: '/' },
          { label: 'Admin Portal', to: '/admin' },
          { label: 'Property Import & Sync Console' },
        ]}
      />

      {/* Page Header */}
      <div className="mt-5 flex flex-col justify-between gap-4 border-b border-[#DED8CA] pb-7 sm:flex-row sm:items-end">
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-[0.24em] text-[#936F2B]">
            Modules 2 &amp; 3 Administration &middot; INR
          </p>
          <h1 className="mt-1.5 font-serif text-3xl font-normal text-[#181A1C] sm:text-5xl">
            Import <span className="italic">Stewardship</span>
          </h1>
          <p className="mt-2 max-w-2xl text-sm text-[#57595D]">
            Inspect ingested property feeds, approve listings before EstateDesk promotion, track
            INR price &amp; availability history, and control authorized synchronization runs.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <Link to="/admin" className={buttonStyles({ variant: 'secondary', size: 'sm' })}>
            <ShieldIcon className="h-3.5 w-3.5 text-[#936F2B]" />
            Back to Admin Portal
          </Link>
        </div>
      </div>

      {bannerError && (
        <div className="mt-6">
          <AlertBanner type="error" message={bannerError} onDismiss={() => setBannerError('')} />
        </div>
      )}

      {/* Navigation Tabs */}
      <nav
        aria-label="Import management sections"
        className="mt-7 flex gap-2 overflow-x-auto border-b border-[#DED8CA] pb-3"
      >
        {IMPORT_TABS.map((tab) => {
          const isActive = activeTab === tab.id;
          let badgeCount = null;
          if (tab.id === 'properties' && pendingReviewCount > 0) badgeCount = pendingReviewCount;
          if (tab.id === 'verification' && pendingVerifCount > 0) badgeCount = pendingVerifCount;

          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => switchTab(tab.id)}
              className={`shrink-0 rounded-[2px] border px-3.5 py-2 text-xs font-semibold tracking-[0.06em] transition ${
                isActive
                  ? 'border-[#181A1C] bg-[#181A1C] text-[#F8F6F1]'
                  : 'border-[#DED8CA] bg-white text-[#57595D] hover:border-[#181A1C] hover:text-[#181A1C]'
              }`}
            >
              <span>{tab.label}</span>
              {badgeCount !== null && (
                <span
                  className={`ml-2 rounded-[2px] px-1.5 py-0.5 text-[10px] tabular-nums ${
                    isActive
                      ? 'bg-[#B38B41] text-[#181A1C]'
                      : 'bg-[#FBF6EB] text-[#72541D]'
                  }`}
                >
                  {badgeCount}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Active Workspace */}
      <div className="mt-8">
        {activeTab === 'overview' && (
          <ImportOverview
            overview={overview}
            loading={overviewLoading}
            error={overviewError}
            onRetry={() => setOverviewRefreshKey((k) => k + 1)}
            onNavigateTab={switchTab}
            onFilterProperties={(filterPatch) => {
              setPropFilters((prev) => ({ ...prev, ...filterPatch }));
              setPropertiesPage(1);
              switchTab('properties');
            }}
          />
        )}

        {activeTab === 'properties' && (
          <ImportedPropertyTable
            properties={properties}
            pagination={propertiesPagination}
            sources={sourceList}
            filters={propFilters}
            searchInput={propSearchInput}
            onSearchInputChange={setPropSearchInput}
            onFilterChange={(patch) => {
              setPropFilters((prev) => ({ ...prev, ...patch }));
              setPropertiesPage(1);
            }}
            onResetFilters={() => {
              setPropFilters(INITIAL_PROP_FILTERS);
              setPropSearchInput('');
              setPropSearchQuery('');
              setPropertiesPage(1);
            }}
            onPageChange={setPropertiesPage}
            onInspectProperty={(id) => {
              setDetailDoc(null);
              setDetailHistory([]);
              setDetailId(id);
            }}
            loading={propertiesLoading}
            error={propertiesError}
            onRetry={() => setPropertiesRefreshKey((k) => k + 1)}
          />
        )}

        {activeTab === 'sync' && (
          <SyncManagementPanel
            overview={overview}
            loading={overviewLoading}
            error={overviewError}
            onRetry={() => setOverviewRefreshKey((k) => k + 1)}
            onTriggerSync={handleTriggerSync}
            onUpdateSchedule={handleUpdateSchedule}
            onViewRunsForSource={(slug) => {
              setRunFilters((prev) => ({ ...prev, sourceSlug: slug }));
              setRunsPage(1);
              switchTab('runs');
            }}
            busyAction={syncBusyAction || (sourceBusySlug ? `sched:${sourceBusySlug}` : '')}
          />
        )}

        {activeTab === 'runs' && (
          <SyncHistoryTable
            runs={runs}
            pagination={runsPagination}
            sources={sourceList}
            filters={runFilters}
            onFilterChange={(patch) => {
              setRunFilters((prev) => ({ ...prev, ...patch }));
              setRunsPage(1);
            }}
            onResetFilters={() => {
              setRunFilters(INITIAL_RUN_FILTERS);
              setRunsPage(1);
            }}
            onPageChange={setRunsPage}
            loading={runsLoading}
            error={runsError}
            onRetry={() => setRunsRefreshKey((k) => k + 1)}
          />
        )}

        {activeTab === 'history' && (
          <PropertyChangeHistory
            history={historyRows}
            pagination={historyPagination}
            sources={sourceList}
            filters={historyFilters}
            searchInput={historySearchInput}
            onSearchInputChange={setHistorySearchInput}
            onFilterChange={(patch) => {
              setHistoryFilters((prev) => ({ ...prev, ...patch }));
              setHistoryPage(1);
            }}
            onResetFilters={() => {
              setHistoryFilters(INITIAL_HISTORY_FILTERS);
              setHistorySearchInput('');
              setHistorySearchQuery('');
              setHistoryPage(1);
            }}
            onPageChange={setHistoryPage}
            loading={historyLoading}
            error={historyError}
            onRetry={() => setHistoryRefreshKey((k) => k + 1)}
          />
        )}

        {activeTab === 'verification' && (
          <PendingVerificationTable
            properties={pendingProps}
            pagination={pendingPagination}
            sources={sourceList}
            sourceFilter={pendingSourceFilter}
            onSourceFilterChange={(slug) => {
              setPendingSourceFilter(slug);
              setPendingPage(1);
            }}
            onPageChange={setPendingPage}
            onInspectProperty={(id) => {
              setDetailDoc(null);
              setDetailHistory([]);
              setDetailId(id);
            }}
            onConfirmStatus={handleConfirmPendingStatus}
            loading={pendingLoading}
            error={pendingError}
            onRetry={() => setPendingRefreshKey((k) => k + 1)}
            busyId={pendingBusyId}
          />
        )}

        {activeTab === 'sources' && (
          <SourceManagementPanel
            sources={overview?.sources || []}
            adapters={overview?.adapters || []}
            locks={overview?.locks || []}
            loading={overviewLoading}
            error={overviewError}
            onRetry={() => setOverviewRefreshKey((k) => k + 1)}
            onUpdateSchedule={handleUpdateSchedule}
            busySlug={sourceBusySlug}
          />
        )}

        {activeTab === 'errors' && (
          <ImportErrorPanel
            runs={errorRuns}
            pagination={errorRunsPagination}
            sources={sourceList}
            onPageChange={setErrorRunsPage}
            loading={errorRunsLoading}
            error={errorRunsError}
            onRetryLoad={() => setErrorRunsRefreshKey((k) => k + 1)}
            onSafeRetryRun={handleTriggerSync}
            busyAction={syncBusyAction}
          />
        )}
      </div>

      {/* Imported Property Detail & Review Drawer/Modal */}
      <ImportedPropertyDetails
        isOpen={Boolean(detailId)}
        propertyDoc={detailDoc}
        history={detailHistory}
        loading={detailLoading}
        error={detailError}
        busyAction={detailBusyAction}
        onClose={() => setDetailId(null)}
        onRetry={() => setDetailRefreshKey((k) => k + 1)}
        onApprove={handleApproveImported}
        onReject={handleRejectImported}
        onCreateAndLink={handleCreateAndLink}
        onLinkExisting={handleLinkExisting}
      />
    </div>
  );
}
