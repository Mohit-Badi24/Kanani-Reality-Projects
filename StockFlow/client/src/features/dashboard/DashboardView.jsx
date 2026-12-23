import { useState, useEffect } from 'react';
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from 'recharts';
import {
  Package,
  IndianRupee,
  TrendingUp,
  AlertTriangle,
  ArrowUpRight,
  Plus,
  Receipt,
  Truck,
  CheckCircle2,
  Clock,
  ExternalLink,
} from 'lucide-react';
import {
  dashboardSummary as initialSummary,
  weeklySalesTrend as initialTrend,
  recentTransactions,
  topSellingProducts,
  lowStockAlerts as initialLowStock,
} from './dashboardData';
import { formatINR, formatNumber } from '../../utils/formatters';
import { reportService } from '../../services/reportService';

// Custom Tooltip for Recharts
function CustomChartTooltip({ active, payload, label }) {
  if (active && payload && payload.length) {
    return (
      <div className="bg-slate-900 border border-slate-700/80 rounded-lg p-3 shadow-xl text-xs space-y-1">
        <p className="font-semibold text-slate-200">{label}</p>
        <p className="text-blue-400 font-medium">
          Sales: {formatINR(payload[0].value, false)}
        </p>
        <p className="text-slate-400">
          Invoices: {payload[0].payload.orders}
        </p>
      </div>
    );
  }
  return null;
}

export default function DashboardView() {
  const [summary, setSummary] = useState(initialSummary);
  const [trend, setTrend] = useState(initialTrend);
  const [lowStock, setLowStock] = useState(initialLowStock);

  useEffect(() => {
    let isMounted = true;
    async function loadMetrics() {
      try {
        const [sumRes, trendRes, stockRes] = await Promise.allSettled([
          reportService.getSalesSummary(),
          reportService.getSalesTrend({ interval: 'daily' }),
          reportService.getLowStock(),
        ]);

        if (!isMounted) return;

        if (sumRes.status === 'fulfilled' && sumRes.value?.data) {
          const d = sumRes.value.data;
          setSummary((prev) => ({
            ...prev,
            todaySalesPaise: d.todaySalesPaise ?? prev.todaySalesPaise,
            todayInvoicesCount: d.todayInvoicesCount ?? prev.todayInvoicesCount,
            totalStockValuePaise: d.stockValuationPaise ?? prev.totalStockValuePaise,
          }));
        }

        if (trendRes.status === 'fulfilled' && Array.isArray(trendRes.value?.data) && trendRes.value.data.length > 0) {
          setTrend(trendRes.value.data.map(item => ({
            day: item.date || item.day,
            sales: item.totalSalesPaise ? Math.round(item.totalSalesPaise / 100) : (item.sales || 0),
            orders: item.invoicesCount || item.orders || 0,
          })));
        }

        if (stockRes.status === 'fulfilled' && Array.isArray(stockRes.value?.data?.lowStockItems)) {
          setLowStock(stockRes.value.data.lowStockItems);
        }
      } catch {
        // Fallback silently to initial structured seed data
      }
    }

    loadMetrics();
    return () => { isMounted = false; };
  }, []);
  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-white">
            Inventory & Sales Dashboard
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            Real-time stock valuation, daily billing volume, and replenishment alerts.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-200 bg-slate-800 hover:bg-slate-700 border border-slate-700 rounded-lg transition-colors cursor-pointer"
          >
            <Truck className="w-3.5 h-3.5" />
            Receive Stock
          </button>
          <button
            type="button"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-500 rounded-lg shadow-sm shadow-blue-900/30 transition-colors cursor-pointer"
          >
            <Receipt className="w-3.5 h-3.5" />
            New Invoice (POS)
          </button>
        </div>
      </div>

      {/* KPI Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Card 1: Total Products */}
        <div className="bg-slate-900/90 border border-slate-800 rounded-xl p-5 shadow-sm hover:border-slate-700/80 transition-all">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-400 uppercase tracking-wider">
              Total Products
            </span>
            <div className="w-9 h-9 rounded-lg bg-blue-500/10 border border-blue-500/20 flex items-center justify-center text-blue-400">
              <Package className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-3">
            <div className="text-2xl font-bold text-white">
              {formatNumber(summary.totalProducts)}
            </div>
            <div className="flex items-center gap-1 text-xs text-emerald-400 mt-1 font-medium">
              <ArrowUpRight className="w-3.5 h-3.5" />
              <span>{summary.productsGrowth}</span>
            </div>
          </div>
        </div>

        {/* Card 2: Total Stock Value */}
        <div className="bg-slate-900/90 border border-slate-800 rounded-xl p-5 shadow-sm hover:border-slate-700/80 transition-all">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-400 uppercase tracking-wider">
              Total Stock Value
            </span>
            <div className="w-9 h-9 rounded-lg bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-emerald-400">
              <IndianRupee className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-3">
            <div className="text-2xl font-bold text-white">
              {formatINR(summary.totalStockValuePaise, true)}
            </div>
            <div className="flex items-center gap-1 text-xs text-emerald-400 mt-1 font-medium">
              <ArrowUpRight className="w-3.5 h-3.5" />
              <span>{summary.stockValueGrowth}</span>
            </div>
          </div>
        </div>

        {/* Card 3: Today's Sales */}
        <div className="bg-slate-900/90 border border-slate-800 rounded-xl p-5 shadow-sm hover:border-slate-700/80 transition-all">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-400 uppercase tracking-wider">
              Today's Sales
            </span>
            <div className="w-9 h-9 rounded-lg bg-violet-500/10 border border-violet-500/20 flex items-center justify-center text-violet-400">
              <TrendingUp className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-3">
            <div className="text-2xl font-bold text-white">
              {formatINR(summary.todaySalesPaise, true)}
            </div>
            <div className="flex items-center justify-between text-xs mt-1">
              <span className="text-emerald-400 font-medium flex items-center gap-0.5">
                <ArrowUpRight className="w-3.5 h-3.5" />
                {summary.todaySalesGrowth}
              </span>
              <span className="text-slate-400">
                {summary.todayInvoicesCount} invoices
              </span>
            </div>
          </div>
        </div>

        {/* Card 4: Low Stock Alerts */}
        <div className="bg-slate-900/90 border border-slate-800 rounded-xl p-5 shadow-sm hover:border-slate-700/80 transition-all">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-400 uppercase tracking-wider">
              Stock Warnings
            </span>
            <div className="w-9 h-9 rounded-lg bg-amber-500/10 border border-amber-500/20 flex items-center justify-center text-amber-400">
              <AlertTriangle className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-3">
            <div className="text-2xl font-bold text-amber-400">
              {summary.lowStockCount} items
            </div>
            <div className="flex items-center gap-1.5 text-xs mt-1 text-slate-400">
              <span className="inline-block w-2 h-2 rounded-full bg-rose-500 animate-pulse" />
              <span className="text-rose-400 font-medium">
                {summary.criticalStockCount} critical
              </span>
              <span>needs reorder</span>
            </div>
          </div>
        </div>
      </div>

      {/* Middle Row: Sales Chart + Low Stock Alert Panel */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Sales Overview Chart (2 Cols) */}
        <div className="lg:col-span-2 bg-slate-900/90 border border-slate-800 rounded-xl p-5 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-base font-semibold text-white">
                Sales Overview (Last 7 Days)
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Daily billed revenue in Indian Rupees (INR)
              </p>
            </div>
            <span className="text-xs font-semibold px-2.5 py-1 bg-slate-800 text-blue-400 border border-slate-700 rounded-full">
              Weekly Trend
            </span>
          </div>

          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={trend} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id="salesGradient" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.4} />
                    <stop offset="95%" stopColor="#3b82f6" stopOpacity={0.0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" vertical={false} />
                <XAxis
                  dataKey="day"
                  stroke="#64748b"
                  fontSize={11}
                  tickLine={false}
                  axisLine={{ stroke: '#334155' }}
                />
                <YAxis
                  stroke="#64748b"
                  fontSize={11}
                  tickLine={false}
                  axisLine={false}
                  tickFormatter={(val) => `₹${val / 1000}k`}
                />
                <Tooltip content={<CustomChartTooltip />} />
                <Area
                  type="monotone"
                  dataKey="sales"
                  stroke="#3b82f6"
                  strokeWidth={2.5}
                  fillOpacity={1}
                  fill="url(#salesGradient)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Low Stock Alerts (1 Col) */}
        <div className="bg-slate-900/90 border border-slate-800 rounded-xl p-5 shadow-sm flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-400" />
                <h2 className="text-base font-semibold text-white">
                  Low Stock Alerts
                </h2>
              </div>
              <span className="text-xs font-medium text-slate-400">
                Threshold Alerts
              </span>
            </div>

            <div className="divide-y divide-slate-800/80">
              {lowStock.map((item) => (
                <div key={item.id || item._id} className="py-2.5 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-slate-200 truncate">
                      {item.name}
                    </p>
                    <p className="text-[11px] text-slate-400 flex items-center gap-2 mt-0.5">
                      <span>{item.sku}</span>
                      <span>•</span>
                      <span className="text-slate-500">{item.category}</span>
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <span
                      className={`inline-block px-2 py-0.5 text-[10px] font-bold rounded-md uppercase tracking-wider ${
                        item.urgency === 'CRITICAL'
                          ? 'bg-rose-500/10 text-rose-400 border border-rose-500/20'
                          : 'bg-amber-500/10 text-amber-400 border border-amber-500/20'
                      }`}
                    >
                      {item.currentStock} {item.unit}
                    </span>
                    <p className="text-[10px] text-slate-400 mt-0.5">
                      Min: {item.minStockAlert}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="pt-3 border-t border-slate-800 mt-2">
            <button
              type="button"
              className="w-full py-2 text-xs font-semibold text-blue-400 hover:text-blue-300 bg-blue-500/10 hover:bg-blue-500/20 rounded-lg transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <span>View All 14 Low Stock SKUs</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Bottom Row: Recent Transactions Table + Top Selling Products */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Recent Transactions (2 Cols) */}
        <div className="lg:col-span-2 bg-slate-900/90 border border-slate-800 rounded-xl p-5 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-base font-semibold text-white">
                Recent Transactions
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Latest sales invoices generated at the counter
              </p>
            </div>
            <span className="text-xs text-slate-400 font-medium">
              Live Feed
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-800/60 text-slate-400 uppercase font-semibold text-[10px] tracking-wider">
                <tr>
                  <th className="py-2.5 px-3 rounded-l-md">Invoice #</th>
                  <th className="py-2.5 px-3">Customer</th>
                  <th className="py-2.5 px-3">Time</th>
                  <th className="py-2.5 px-3">Payment</th>
                  <th className="py-2.5 px-3 text-right">Amount</th>
                  <th className="py-2.5 px-3 text-right rounded-r-md">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800 text-slate-300">
                {recentTransactions.map((tx) => (
                  <tr key={tx.id} className="hover:bg-slate-800/40 transition-colors">
                    <td className="py-3 px-3 font-semibold text-blue-400">
                      {tx.invoiceNumber}
                    </td>
                    <td className="py-3 px-3">
                      <p className="font-medium text-slate-200">{tx.customerName}</p>
                      <p className="text-[11px] text-slate-400">{tx.customerPhone}</p>
                    </td>
                    <td className="py-3 px-3 text-slate-400">
                      <span className="flex items-center gap-1">
                        <Clock className="w-3 h-3 text-slate-400" />
                        {tx.time}
                      </span>
                    </td>
                    <td className="py-3 px-3">
                      <span className="px-2 py-0.5 text-[10px] font-semibold bg-slate-800 text-slate-300 border border-slate-700 rounded">
                        {tx.paymentMethod}
                      </span>
                    </td>
                    <td className="py-3 px-3 text-right font-semibold text-white">
                      {formatINR(tx.amountPaise, true)}
                    </td>
                    <td className="py-3 px-3 text-right">
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-bold rounded-full ${
                          tx.paymentStatus === 'PAID'
                            ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20'
                            : 'bg-amber-500/10 text-amber-400 border border-amber-500/20'
                        }`}
                      >
                        {tx.paymentStatus === 'PAID' && <CheckCircle2 className="w-3 h-3" />}
                        {tx.paymentStatus}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Top Selling Products (1 Col) */}
        <div className="bg-slate-900/90 border border-slate-800 rounded-xl p-5 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-base font-semibold text-white">
                Top Selling SKUs
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Highest turnover volume this month
              </p>
            </div>
            <TrendingUp className="w-4 h-4 text-emerald-400" />
          </div>

          <div className="space-y-3.5">
            {topSellingProducts.map((prod, index) => (
              <div key={prod.id} className="flex items-center justify-between gap-3 text-xs">
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="w-5 h-5 rounded-full bg-slate-800 text-slate-400 flex items-center justify-center text-[10px] font-bold shrink-0">
                    {index + 1}
                  </span>
                  <div className="min-w-0">
                    <p className="font-semibold text-slate-200 truncate">
                      {prod.name}
                    </p>
                    <p className="text-[11px] text-slate-400">
                      {prod.sku} • {prod.category}
                    </p>
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <p className="font-semibold text-white">
                    {formatINR(prod.revenuePaise, true)}
                  </p>
                  <p className="text-[11px] text-emerald-400 font-medium">
                    {prod.unitsSold} sold
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
