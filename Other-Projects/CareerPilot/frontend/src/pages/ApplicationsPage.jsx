import { useCallback, useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import {
  BriefcaseBusiness,
  Columns3,
  Eye,
  Pencil,
  Plus,
  Table2,
  Trash2,
} from "lucide-react";
import api from "../api/client";
import { ApplicationDetailDrawer } from "../components/applications/ApplicationDetailDrawer";
import { ApplicationFormModal } from "../components/applications/ApplicationFormModal";
import { KanbanBoard } from "../components/applications/KanbanBoard";
import { Button } from "../components/ui/Button";
import { ConfirmDialog } from "../components/ui/ConfirmDialog";
import { DataTable } from "../components/ui/DataTable";
import { EmptyState } from "../components/ui/EmptyState";
import { ErrorState } from "../components/ui/ErrorState";
import { FilterBar, FilterSelect } from "../components/ui/FilterBar";
import { Pagination } from "../components/ui/Pagination";
import { SearchInput } from "../components/ui/SearchInput";
import { TableSkeleton } from "../components/ui/Skeleton";
import { StatusBadge } from "../components/ui/StatusBadge";
import { useToast } from "../context/ToastContext";
import {
  APPLICATION_STATUSES,
  EMPLOYMENT_TYPES,
  WORK_MODES,
} from "../utils/constants";
import { formatDate } from "../utils/format";

export function ApplicationsPage() {
  const { showToast } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();

  const [view, setView] = useState("table");
  const [items, setItems] = useState([]);
  const [companies, setCompanies] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, totalPages: 1, total: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [typeFilter, setTypeFilter] = useState("all");
  const [workModeFilter, setWorkModeFilter] = useState("all");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [sortBy, setSortBy] = useState("applicationDate");
  const [sortOrder, setSortOrder] = useState("desc");
  const [page, setPage] = useState(1);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingApp, setEditingApp] = useState(null);
  const [detailAppId, setDetailAppId] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    if (searchParams.get("new") === "1") {
      setEditingApp(null);
      setModalOpen(true);
      searchParams.delete("new");
      setSearchParams(searchParams, { replace: true });
    }
  }, [searchParams, setSearchParams]);

  const loadCompanies = useCallback(async () => {
    try {
      const res = await api.get("/companies?limit=100");
      setCompanies(res.data.data.items || []);
    } catch {
      // Non-blocking for applications view
    }
  }, []);

  const loadApplications = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const params = {
        page: view === "kanban" ? 1 : page,
        limit: view === "kanban" ? 100 : 12,
        sortBy,
        sortOrder,
      };
      if (search.trim()) params.search = search.trim();
      if (statusFilter !== "all") params.status = statusFilter;
      if (typeFilter !== "all") params.employmentType = typeFilter;
      if (workModeFilter !== "all") params.workMode = workModeFilter;
      if (fromDate) params.fromDate = fromDate;
      if (toDate) params.toDate = toDate;

      const res = await api.get("/applications", { params });
      setItems(res.data.data.items || []);
      setPagination(res.data.data.pagination || { page: 1, totalPages: 1, total: 0 });
    } catch (err) {
      setError(err.message || "Failed to load applications");
    } finally {
      setLoading(false);
    }
  }, [
    view,
    page,
    sortBy,
    sortOrder,
    search,
    statusFilter,
    typeFilter,
    workModeFilter,
    fromDate,
    toDate,
  ]);

  useEffect(() => {
    loadCompanies();
  }, [loadCompanies]);

  useEffect(() => {
    const timer = setTimeout(loadApplications, 180);
    return () => clearTimeout(timer);
  }, [loadApplications]);

  const handleSort = (key) => {
    if (sortBy === key) {
      setSortOrder((prev) => (prev === "asc" ? "desc" : "asc"));
    } else {
      setSortBy(key);
      setSortOrder("asc");
    }
    setPage(1);
  };

  const handleStatusChange = async (id, nextStatus) => {
    const previous = items;
    setItems((curr) =>
      curr.map((item) => (item._id === id ? { ...item, status: nextStatus } : item))
    );
    try {
      await api.patch(`/applications/${id}/status`, { status: nextStatus });
      showToast(`Moved to ${nextStatus}`);
    } catch (err) {
      setItems(previous);
      showToast(err.message, "error");
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await api.delete(`/applications/${deleteTarget._id}`);
      showToast("Application deleted");
      if (detailAppId === deleteTarget._id) setDetailAppId(null);
      setDeleteTarget(null);
      loadApplications();
    } catch (err) {
      showToast(err.message, "error");
    } finally {
      setDeleting(false);
    }
  };

  const resetFilters = () => {
    setSearch("");
    setStatusFilter("all");
    setTypeFilter("all");
    setWorkModeFilter("all");
    setFromDate("");
    setToDate("");
    setPage(1);
  };

  const columns = [
    {
      key: "company",
      header: "Role & Company",
      sortable: true,
      sortKey: "companyName",
      render: (row) => (
        <div>
          <p className="font-medium text-zinc-900 dark:text-zinc-100">{row.jobTitle}</p>
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            {row.companyName}
            {row.jobLocation ? ` • ${row.jobLocation}` : ""}
          </p>
        </div>
      ),
    },
    {
      key: "status",
      header: "Status",
      sortable: true,
      sortKey: "status",
      render: (row) => <StatusBadge value={row.status} />,
    },
    {
      key: "type",
      header: "Type / Mode",
      render: (row) => (
        <div className="text-xs">
          <p className="text-zinc-800 dark:text-zinc-200">{row.employmentType}</p>
          <p className="text-zinc-400">{row.workMode}</p>
        </div>
      ),
    },
    {
      key: "salary",
      header: "Package",
      render: (row) => (
        <span className="text-xs text-zinc-600 dark:text-zinc-300">
          {row.salaryOrStipend || "—"}
        </span>
      ),
    },
    {
      key: "applicationDate",
      header: "Applied",
      sortable: true,
      sortKey: "applicationDate",
      render: (row) => (
        <span className="text-xs text-zinc-500 dark:text-zinc-400">
          {formatDate(row.applicationDate)}
        </span>
      ),
    },
    {
      key: "actions",
      header: "",
      className: "text-right",
      render: (row) => (
        <div
          className="flex items-center justify-end gap-1"
          onClick={(e) => e.stopPropagation()}
        >
          <button
            type="button"
            onClick={() => setDetailAppId(row._id)}
            className="rounded-md p-1.5 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
            title="View details"
            aria-label="View details"
          >
            <Eye className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => {
              setEditingApp(row);
              setModalOpen(true);
            }}
            className="rounded-md p-1.5 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
            title="Edit"
            aria-label="Edit application"
          >
            <Pencil className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setDeleteTarget(row)}
            className="rounded-md p-1.5 text-zinc-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/40 dark:hover:text-rose-400"
            title="Delete"
            aria-label="Delete application"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-zinc-900 dark:text-zinc-100">
            Job Applications
          </h2>
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            Manage your pipeline in Table or Kanban board view.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="inline-flex rounded-lg border border-zinc-200 bg-white p-0.5 dark:border-zinc-800 dark:bg-zinc-900">
            <button
              type="button"
              onClick={() => setView("table")}
              className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                view === "table"
                  ? "bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900"
                  : "text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100"
              }`}
            >
              <Table2 className="h-3.5 w-3.5" />
              Table
            </button>
            <button
              type="button"
              onClick={() => setView("kanban")}
              className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                view === "kanban"
                  ? "bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900"
                  : "text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100"
              }`}
            >
              <Columns3 className="h-3.5 w-3.5" />
              Kanban
            </button>
          </div>

          <Button
            size="sm"
            onClick={() => {
              setEditingApp(null);
              setModalOpen(true);
            }}
          >
            <Plus className="h-4 w-4" />
            Add Application
          </Button>
        </div>
      </div>

      <FilterBar>
        <SearchInput
          value={search}
          onChange={(val) => {
            setSearch(val);
            setPage(1);
          }}
          placeholder="Search company, role, location..."
          className="min-w-[210px] flex-1"
        />
        <FilterSelect
          label="Filter by status"
          value={statusFilter}
          onChange={(val) => {
            setStatusFilter(val);
            setPage(1);
          }}
          options={[
            { value: "all", label: "All Statuses" },
            ...APPLICATION_STATUSES.map((s) => ({ value: s, label: s })),
          ]}
        />
        <FilterSelect
          label="Filter by employment type"
          value={typeFilter}
          onChange={(val) => {
            setTypeFilter(val);
            setPage(1);
          }}
          options={[
            { value: "all", label: "All Job Types" },
            ...EMPLOYMENT_TYPES.map((t) => ({ value: t, label: t })),
          ]}
        />
        <FilterSelect
          label="Filter by work mode"
          value={workModeFilter}
          onChange={(val) => {
            setWorkModeFilter(val);
            setPage(1);
          }}
          options={[
            { value: "all", label: "All Work Modes" },
            ...WORK_MODES.map((w) => ({ value: w, label: w })),
          ]}
        />
        <input
          type="date"
          aria-label="From date"
          value={fromDate}
          onChange={(e) => {
            setFromDate(e.target.value);
            setPage(1);
          }}
          className="h-9 rounded-lg border border-zinc-200 bg-white px-2.5 text-xs text-zinc-700 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-200"
        />
        <input
          type="date"
          aria-label="To date"
          value={toDate}
          onChange={(e) => {
            setToDate(e.target.value);
            setPage(1);
          }}
          className="h-9 rounded-lg border border-zinc-200 bg-white px-2.5 text-xs text-zinc-700 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-200"
        />
        {(search ||
          statusFilter !== "all" ||
          typeFilter !== "all" ||
          workModeFilter !== "all" ||
          fromDate ||
          toDate) ? (
          <Button variant="ghost" size="sm" onClick={resetFilters}>
            Reset
          </Button>
        ) : null}
      </FilterBar>

      {loading ? (
        <TableSkeleton />
      ) : error ? (
        <ErrorState message={error} onRetry={loadApplications} />
      ) : items.length === 0 ? (
        <EmptyState
          icon={BriefcaseBusiness}
          title="No job applications found"
          description="Add your first internship or job application to track deadlines, interviews, and progress."
          action={
            <Button
              size="sm"
              onClick={() => {
                setEditingApp(null);
                setModalOpen(true);
              }}
            >
              <Plus className="h-4 w-4" />
              Add Application
            </Button>
          }
        />
      ) : view === "kanban" ? (
        <KanbanBoard
          applications={items}
          onStatusChange={handleStatusChange}
          onSelectApplication={(id) => setDetailAppId(id)}
        />
      ) : (
        <>
          <DataTable
            columns={columns}
            data={items}
            onRowClick={(row) => setDetailAppId(row._id)}
            sortBy={sortBy}
            sortOrder={sortOrder}
            onSort={handleSort}
          />
          <Pagination
            page={pagination.page}
            totalPages={pagination.totalPages}
            total={pagination.total}
            onPageChange={setPage}
          />
        </>
      )}

      <ApplicationFormModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        application={editingApp}
        companies={companies}
        onSaved={loadApplications}
      />

      <ApplicationDetailDrawer
        applicationId={detailAppId}
        onClose={() => setDetailAppId(null)}
        onEdit={(app) => {
          setDetailAppId(null);
          setEditingApp(app);
          setModalOpen(true);
        }}
        onDelete={(app) => setDeleteTarget(app)}
      />

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        loading={deleting}
        title="Delete application?"
        message={`This will permanently remove "${deleteTarget?.jobTitle}" at "${deleteTarget?.companyName}" along with any linked interviews.`}
      />
    </div>
  );
}
