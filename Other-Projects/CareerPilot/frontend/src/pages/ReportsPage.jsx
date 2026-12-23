import { useCallback, useEffect, useState } from "react";
import { Download, FileSpreadsheet } from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import api from "../api/client";
import { Button } from "../components/ui/Button";
import { Card, CardBody, CardHeader } from "../components/ui/Card";
import { ErrorState } from "../components/ui/ErrorState";
import { FilterBar } from "../components/ui/FilterBar";
import { DashboardSkeleton } from "../components/ui/Skeleton";
import { useToast } from "../context/ToastContext";
import { CHART_COLORS } from "../utils/constants";

const tooltipStyle = {
  backgroundColor: "rgba(24, 24, 27, 0.92)",
  border: "1px solid #3f3f46",
  borderRadius: "8px",
  color: "#f4f4f5",
  fontSize: "12px",
};

export function ReportsPage() {
  const { showToast } = useToast();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [exporting, setExporting] = useState("");

  const loadReports = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const params = {};
      if (fromDate) params.fromDate = fromDate;
      if (toDate) params.toDate = toDate;
      const res = await api.get("/reports", { params });
      setData(res.data.data);
    } catch (err) {
      setError(err.message || "Failed to load analytics report");
    } finally {
      setLoading(false);
    }
  }, [fromDate, toDate]);

  useEffect(() => {
    loadReports();
  }, [loadReports]);

  const downloadCsv = async (endpoint, filename) => {
    setExporting(filename);
    try {
      const params = {};
      if (fromDate) params.fromDate = fromDate;
      if (toDate) params.toDate = toDate;
      const res = await api.get(endpoint, {
        params,
        responseType: "blob",
      });
      const url = URL.createObjectURL(res.data);
      const a = document.createElement("a");
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      showToast(`Exported ${filename}`);
    } catch (err) {
      showToast(err.message || "Export failed", "error");
    } finally {
      setExporting("");
    }
  };

  if (loading) return <DashboardSkeleton />;
  if (error) return <ErrorState message={error} onRetry={loadReports} />;

  const summary = data?.summary || {};
  const statusData = (data?.statusDistribution || []).filter((s) => s.count > 0);
  const monthlyData = data?.monthlyActivity || [];
  const companyData = data?.companyDistribution || [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-zinc-900 dark:text-zinc-100">
            Reports &amp; Analytics
          </h2>
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            Conversion funnels and application metrics calculated from your database records.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="secondary"
            size="sm"
            disabled={Boolean(exporting)}
            onClick={() =>
              downloadCsv("/reports/export/applications", "careerpilot-applications.csv")
            }
          >
            <Download className="h-3.5 w-3.5" />
            Export Applications CSV
          </Button>
          <Button
            size="sm"
            disabled={Boolean(exporting)}
            onClick={() =>
              downloadCsv("/reports/export/summary", "careerpilot-analytics-report.csv")
            }
          >
            <FileSpreadsheet className="h-3.5 w-3.5" />
            Export Report CSV
          </Button>
        </div>
      </div>

      <FilterBar>
        <span className="text-xs font-medium text-zinc-500">Date Range:</span>
        <input
          type="date"
          aria-label="Report start date"
          value={fromDate}
          onChange={(e) => setFromDate(e.target.value)}
          className="h-9 rounded-lg border border-zinc-200 bg-white px-2.5 text-xs text-zinc-700 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-200"
        />
        <span className="text-xs text-zinc-400">to</span>
        <input
          type="date"
          aria-label="Report end date"
          value={toDate}
          onChange={(e) => setToDate(e.target.value)}
          className="h-9 rounded-lg border border-zinc-200 bg-white px-2.5 text-xs text-zinc-700 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-200"
        />
        {(fromDate || toDate) ? (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              setFromDate("");
              setToDate("");
            }}
          >
            Clear Dates
          </Button>
        ) : null}
      </FilterBar>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card className="p-4">
          <p className="text-xs text-zinc-500">Total Applications</p>
          <p className="mt-1 text-2xl font-semibold text-zinc-900 dark:text-zinc-100">
            {summary.totalApplications ?? 0}
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-xs text-zinc-500">Interview Conversion Rate</p>
          <p className="mt-1 text-2xl font-semibold text-amber-600 dark:text-amber-400">
            {summary.interviewConversionRate ?? 0}%
          </p>
          <p className="mt-0.5 text-[11px] text-zinc-400">
            {summary.interviewsReached ?? 0} reached interview stage
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-xs text-zinc-500">Offer Conversion Rate</p>
          <p className="mt-1 text-2xl font-semibold text-emerald-600 dark:text-emerald-400">
            {summary.offerConversionRate ?? 0}%
          </p>
          <p className="mt-0.5 text-[11px] text-zinc-400">
            {summary.offersReceived ?? 0} offers received
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-xs text-zinc-500">Scheduled Interviews</p>
          <p className="mt-1 text-2xl font-semibold text-indigo-600 dark:text-indigo-400">
            {summary.totalInterviewsScheduled ?? 0}
          </p>
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader
            title="Application Status Distribution"
            description="Counts across each pipeline status"
          />
          <CardBody>
            {statusData.length === 0 ? (
              <div className="flex h-60 items-center justify-center text-xs text-zinc-400">
                No applications in selected date range
              </div>
            ) : (
              <div className="h-60 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={statusData}
                    margin={{ top: 8, right: 12, left: -18, bottom: 0 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#e4e4e7" opacity={0.5} />
                    <XAxis dataKey="name" tick={{ fontSize: 11, fill: "#71717a" }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: "#71717a" }} />
                    <Tooltip contentStyle={tooltipStyle} />
                    <Bar dataKey="count" name="Applications" radius={[6, 6, 0, 0]}>
                      {statusData.map((entry, idx) => (
                        <Cell
                          key={entry.name}
                          fill={CHART_COLORS[idx % CHART_COLORS.length]}
                        />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </CardBody>
        </Card>

        <Card>
          <CardHeader
            title="Monthly Application Activity"
            description="Applications submitted per month"
          />
          <CardBody>
            {monthlyData.length === 0 ? (
              <div className="flex h-60 items-center justify-center text-xs text-zinc-400">
                No monthly activity in selected date range
              </div>
            ) : (
              <div className="h-60 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={monthlyData}
                    margin={{ top: 8, right: 12, left: -18, bottom: 0 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#e4e4e7" opacity={0.5} />
                    <XAxis dataKey="name" tick={{ fontSize: 11, fill: "#71717a" }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: "#71717a" }} />
                    <Tooltip contentStyle={tooltipStyle} />
                    <Bar
                      dataKey="count"
                      name="Submitted"
                      fill="#4f46e5"
                      radius={[6, 6, 0, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </CardBody>
        </Card>
      </div>

      <Card>
        <CardHeader
          title="Company-wise Application Distribution"
          description="Applications, interviews, and offers grouped by company"
        />
        <CardBody>
          {companyData.length === 0 ? (
            <p className="py-6 text-center text-xs text-zinc-400">
              No company breakdown available for the selected range.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-zinc-200 text-left text-xs dark:divide-zinc-800">
                <thead>
                  <tr className="text-zinc-500 uppercase">
                    <th className="py-2.5 pr-4 font-medium">Company</th>
                    <th className="px-4 py-2.5 font-medium">Applications</th>
                    <th className="px-4 py-2.5 font-medium">Reached Interview</th>
                    <th className="pl-4 py-2.5 font-medium">Offers</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/80">
                  {companyData.map((row) => (
                    <tr key={row.company}>
                      <td className="py-2.5 pr-4 font-medium text-zinc-900 dark:text-zinc-100">
                        {row.company}
                      </td>
                      <td className="px-4 py-2.5">{row.total}</td>
                      <td className="px-4 py-2.5">{row.interviews}</td>
                      <td className="pl-4 py-2.5">{row.offers}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardBody>
      </Card>
    </div>
  );
}
