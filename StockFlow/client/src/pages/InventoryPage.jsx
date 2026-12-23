import { useState, useEffect, useCallback } from 'react';
import {
  Boxes,
  TrendingUp,
  AlertTriangle,
  History,
  Sliders,
  Search,
  Filter,
  CheckCircle2,
  RefreshCw,
  X,
  ArrowUpRight,
  ArrowDownRight,
  RotateCcw,
  IndianRupee,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { inventoryService } from '../services/inventoryService';
import { productService } from '../services/productService';
import { formatINR, formatDate, formatTime } from '../utils/formatters';

const MOVEMENT_TYPES = [
  'ALL',
  'SALE',
  'GOODS_RECEIPT',
  'ADJUSTMENT',
  'CUSTOMER_RETURN',
  'SUPPLIER_RETURN',
];

const COMMON_REASONS = [
  'Physical audit reconciliation',
  'Damaged / Broken goods written off',
  'Expired product disposal',
  'Inventory shrinkage / theft',
  'Supplier promo sample intake',
  'Data entry correction',
  'Other custom reason',
];

export default function InventoryPage() {
  const { hasPermission } = useAuth();
  const canAdjustStock = hasPermission('inventory:adjust');

  const [activeTab, setActiveTab] = useState('inventory'); // 'inventory' | 'movements'
  const [summary, setSummary] = useState(null);
  const [products, setProducts] = useState([]);
  const [movements, setMovements] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [successMsg, setSuccessMsg] = useState(null);

  // In-flight submission states
  const [isSubmittingAdjust, setIsSubmittingAdjust] = useState(false);
  const [modalError, setModalError] = useState(null);

  // Filters & Pagination for Products
  const [prodSearch, setProdSearch] = useState('');
  const [prodPage, setProdPage] = useState(1);
  const [prodMeta, setProdMeta] = useState({ totalPages: 1, totalCount: 0 });

  // Filters & Pagination for Movements Ledger
  const [movType, setMovType] = useState('ALL');
  const [movPage, setMovPage] = useState(1);
  const [movMeta, setMovMeta] = useState({ totalPages: 1, totalCount: 0 });

  // Stock Adjustment Modal
  const [showAdjustModal, setShowAdjustModal] = useState(false);
  const [selectedProductForAdjust, setSelectedProductForAdjust] = useState(null);
  const [adjustForm, setAdjustForm] = useState({
    productId: '',
    adjustmentType: 'INCREASE',
    quantity: '',
    reasonPreset: COMMON_REASONS[0],
    customReason: '',
  });

  const fetchSummary = useCallback(async () => {
    try {
      const res = await inventoryService.getInventorySummary();
      if (res?.data) {
        setSummary(res.data);
      }
    } catch (err) {
      console.error('Failed to load inventory summary', err);
    }
  }, []);

  const fetchProducts = useCallback(async () => {
    try {
      const res = await productService.getProducts({
        page: prodPage,
        limit: 15,
        search: prodSearch.trim() || undefined,
      });
      if (res?.data) {
        setProducts(res.data);
        if (res.meta) setProdMeta(res.meta);
      }
    } catch (err) {
      console.error('Failed to load products for inventory', err);
    }
  }, [prodPage, prodSearch]);

  const fetchMovements = useCallback(async () => {
    try {
      const res = await inventoryService.getStockMovements({
        page: movPage,
        limit: 20,
        type: movType !== 'ALL' ? movType : undefined,
      });
      if (res?.data) {
        setMovements(res.data);
        if (res.meta) setMovMeta(res.meta);
      }
    } catch (err) {
      console.error('Failed to load stock movements', err);
    }
  }, [movPage, movType]);

  const refreshAll = useCallback(async () => {
    setLoading(true);
    await Promise.all([fetchSummary(), fetchProducts(), fetchMovements()]);
    setLoading(false);
  }, [fetchSummary, fetchProducts, fetchMovements]);

  useEffect(() => {
    refreshAll();
  }, [refreshAll]);

  // Adjust Modal Open
  const handleOpenAdjustModal = (product = null) => {
    setModalError(null);
    const targetProd = product || products[0];
    setSelectedProductForAdjust(targetProd);
    setAdjustForm({
      productId: targetProd?._id || '',
      adjustmentType: 'INCREASE',
      quantity: '',
      reasonPreset: COMMON_REASONS[0],
      customReason: '',
    });
    setShowAdjustModal(true);
  };

  const handleProductSelectChange = (id) => {
    const prod = products.find((p) => p._id === id);
    setSelectedProductForAdjust(prod);
    setAdjustForm((prev) => ({ ...prev, productId: id }));
  };

  const handleSaveAdjustment = async (e) => {
    e.preventDefault();
    if (isSubmittingAdjust) return;
    setModalError(null);
    setError(null);

    if (!adjustForm.productId) {
      setModalError('Please select a valid product to adjust.');
      return;
    }

    const qty = parseFloat(adjustForm.quantity);
    if (isNaN(qty) || qty < 0) {
      setModalError('Please enter a valid non-negative adjustment quantity');
      return;
    }

    const finalReason =
      adjustForm.reasonPreset === 'Other custom reason'
        ? adjustForm.customReason.trim()
        : adjustForm.reasonPreset;

    if (!finalReason) {
      setModalError('A reason must be provided for stock adjustments');
      return;
    }

    setIsSubmittingAdjust(true);
    try {
      await inventoryService.adjustStock({
        productId: adjustForm.productId,
        adjustmentType: adjustForm.adjustmentType,
        quantity: qty,
        reason: finalReason,
      });

      setSuccessMsg(`Stock adjusted successfully for '${selectedProductForAdjust?.name}'`);
      setShowAdjustModal(false);
      refreshAll();
      setTimeout(() => setSuccessMsg(null), 4000);
    } catch (err) {
      const msg = err.response?.data?.message || 'Failed to adjust stock';
      setModalError(msg);
      setError(msg);
    } finally {
      setIsSubmittingAdjust(false);
    }
  };

  // Preview new stock calculation
  const calculatePreviewStock = () => {
    if (!selectedProductForAdjust) return 0;
    const current = parseFloat(
      selectedProductForAdjust.currentStock?.$numberDecimal ||
        selectedProductForAdjust.currentStock ||
        0
    );
    const input = parseFloat(adjustForm.quantity || 0);

    if (adjustForm.adjustmentType === 'INCREASE') return current + input;
    if (adjustForm.adjustmentType === 'DECREASE') return Math.max(0, current - input);
    if (adjustForm.adjustmentType === 'SET') return input;
    return current;
  };

  return (
    <div className="space-y-6">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-100 flex items-center gap-2">
            <Boxes className="w-7 h-7 text-indigo-400" /> Inventory & Stock Ledger
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            Real-time stock monitoring, asset valuation in integer paise, and immutable audit ledger.
          </p>
        </div>
        {canAdjustStock && (
          <div className="flex items-center gap-3">
            <button
              onClick={() => handleOpenAdjustModal()}
              className="flex items-center gap-2 px-4 py-2 text-sm bg-indigo-600 hover:bg-indigo-500 text-white font-medium rounded-lg shadow-sm transition"
            >
              <Sliders className="w-4 h-4" /> Manual Stock Adjustment
            </button>
          </div>
        )}
      </div>

      {/* Alerts */}
      {successMsg && (
        <div className="flex items-center gap-2 p-3 bg-emerald-950/80 border border-emerald-800 text-emerald-200 text-sm rounded-lg">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}
      {error && (
        <div className="flex items-center gap-2 p-3 bg-rose-950/80 border border-rose-800 text-rose-200 text-sm rounded-lg">
          <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* KPI Summary Cards */}
      {summary && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {/* Card 1: Asset Valuation at Cost */}
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 shadow-xs">
            <div className="flex items-center justify-between text-slate-400 text-xs font-semibold uppercase tracking-wider">
              <span>Stock Value (Cost)</span>
              <IndianRupee className="w-4 h-4 text-indigo-400" />
            </div>
            <p className="mt-2 text-xl font-bold font-mono text-slate-100">
              {formatINR(summary.totalCostValuationPaise || 0, true)}
            </p>
            <p className="mt-1 text-xs text-slate-400">Total purchase inventory asset</p>
          </div>

          {/* Card 2: Retail Valuation & Potential Revenue */}
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 shadow-xs">
            <div className="flex items-center justify-between text-slate-400 text-xs font-semibold uppercase tracking-wider">
              <span>Stock Value (Retail)</span>
              <TrendingUp className="w-4 h-4 text-emerald-400" />
            </div>
            <p className="mt-2 text-xl font-bold font-mono text-emerald-400">
              {formatINR(summary.totalRetailValuationPaise || 0, true)}
            </p>
            <p className="mt-1 text-xs text-slate-400">
              Unrealized profit: {formatINR(summary.unrealizedProfitPaise || 0, true)}
            </p>
          </div>

          {/* Card 3: Active Products */}
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 shadow-xs">
            <div className="flex items-center justify-between text-slate-400 text-xs font-semibold uppercase tracking-wider">
              <span>Active SKUs</span>
              <Boxes className="w-4 h-4 text-slate-400" />
            </div>
            <p className="mt-2 text-xl font-bold font-mono text-slate-100">
              {summary.totalProductsCount || 0}
            </p>
            <p className="mt-1 text-xs text-slate-400">Registered catalog lines</p>
          </div>

          {/* Card 4: Low Stock & Out of Stock Alerts */}
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 shadow-xs">
            <div className="flex items-center justify-between text-slate-400 text-xs font-semibold uppercase tracking-wider">
              <span>Attention Required</span>
              <AlertTriangle className="w-4 h-4 text-amber-400" />
            </div>
            <div className="mt-2 flex items-center gap-3">
              <div>
                <span className="text-xl font-bold font-mono text-amber-400">
                  {summary.lowStockCount || 0}
                </span>
                <span className="text-xs text-slate-400 ml-1">Low</span>
              </div>
              <div className="h-4 w-px bg-slate-800" />
              <div>
                <span className="text-xl font-bold font-mono text-rose-400">
                  {summary.outOfStockCount || 0}
                </span>
                <span className="text-xs text-slate-400 ml-1">Out of Stock</span>
              </div>
            </div>
            <p className="mt-1 text-xs text-slate-400">Restock orders recommended</p>
          </div>
        </div>
      )}

      {/* Tabs Switcher */}
      <div className="flex items-center border-b border-slate-800 gap-6">
        <button
          onClick={() => setActiveTab('inventory')}
          className={`pb-3 text-sm font-semibold flex items-center gap-2 border-b-2 transition ${
            activeTab === 'inventory'
              ? 'border-indigo-500 text-indigo-400'
              : 'border-transparent text-slate-400 hover:text-slate-200'
          }`}
        >
          <Boxes className="w-4 h-4" /> Live Stock Levels
        </button>
        <button
          onClick={() => setActiveTab('movements')}
          className={`pb-3 text-sm font-semibold flex items-center gap-2 border-b-2 transition ${
            activeTab === 'movements'
              ? 'border-indigo-500 text-indigo-400'
              : 'border-transparent text-slate-400 hover:text-slate-200'
          }`}
        >
          <History className="w-4 h-4" /> Stock Movements Audit Ledger
        </button>
      </div>

      {/* TAB 1: Live Stock Levels */}
      {activeTab === 'inventory' && (
        <div className="space-y-4">
          {/* Search bar */}
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 shadow-xs flex items-center justify-between gap-4">
            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
              <input
                type="text"
                placeholder="Search stock by SKU, product name..."
                value={prodSearch}
                onChange={(e) => {
                  setProdSearch(e.target.value);
                  setProdPage(1);
                }}
                className="w-full pl-9 pr-3 py-2 text-sm bg-slate-950 border border-slate-700 rounded-lg text-slate-100 placeholder-slate-400 focus:outline-none focus:border-indigo-500"
              />
            </div>
            <button
              onClick={() => refreshAll()}
              className="p-2 text-slate-400 hover:text-slate-200 bg-slate-800 rounded-lg transition"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
          </div>

          {/* Table */}
          <div className="bg-slate-900 border border-slate-800 rounded-xl overflow-hidden shadow-xs">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm text-slate-300">
                <thead className="bg-slate-800/60 border-b border-slate-800 text-xs font-semibold uppercase text-slate-400 tracking-wider">
                  <tr>
                    <th className="py-3 px-4">Product Details</th>
                    <th className="py-3 px-4">SKU</th>
                    <th className="py-3 px-4 text-right">Current Stock</th>
                    <th className="py-3 px-4 text-right">Min Alert</th>
                    <th className="py-3 px-4 text-right">Cost Value</th>
                    <th className="py-3 px-4 text-right">Retail Value</th>
                    <th className="py-3 px-4 text-center">Status</th>
                    <th className="py-3 px-4 text-center">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60">
                  {products.map((p) => {
                    const stock = parseFloat(
                      p.currentStock?.$numberDecimal || p.currentStock || 0
                    );
                    const minAlert = parseFloat(
                      p.minStockAlert?.$numberDecimal || p.minStockAlert || 0
                    );
                    const isLow = stock <= minAlert;
                    const isOut = stock === 0;

                    const costVal = Math.round(stock * p.purchasePricePaise);
                    const retailVal = Math.round(stock * p.sellingPricePaise);

                    return (
                      <tr key={p._id} className="hover:bg-slate-800/40 transition">
                        <td className="py-3 px-4 font-medium text-slate-100">{p.name}</td>
                        <td className="py-3 px-4 font-mono text-xs text-indigo-300">{p.sku}</td>
                        <td className="py-3 px-4 text-right font-mono font-semibold text-slate-100">
                          <span
                            className={`px-2 py-0.5 rounded text-xs inline-flex items-center gap-1 ${
                              isOut
                                ? 'bg-rose-950/80 text-rose-300 border border-rose-800'
                                : isLow
                                ? 'bg-amber-950/80 text-amber-300 border border-amber-800'
                                : 'text-slate-200'
                            }`}
                          >
                            {isLow && <AlertTriangle className="w-3 h-3 shrink-0" />}
                            {stock.toFixed(3)} {p.unit}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right font-mono text-xs text-slate-400">
                          {minAlert.toFixed(3)}
                        </td>
                        <td className="py-3 px-4 text-right font-mono text-xs text-slate-300">
                          {formatINR(costVal, true)}
                        </td>
                        <td className="py-3 px-4 text-right font-mono text-xs font-semibold text-emerald-400">
                          {formatINR(retailVal, true)}
                        </td>
                        <td className="py-3 px-4 text-center">
                          <span
                            className={`px-2 py-0.5 rounded-full text-xs font-medium ${
                              isOut
                                ? 'bg-rose-950 text-rose-400'
                                : isLow
                                ? 'bg-amber-950 text-amber-400'
                                : 'bg-emerald-950 text-emerald-400'
                            }`}
                          >
                            {isOut ? 'Out of Stock' : isLow ? 'Low Stock' : 'Optimal'}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-center">
                          {canAdjustStock ? (
                            <button
                              onClick={() => handleOpenAdjustModal(p)}
                              title="Adjust Stock"
                              className="p-1.5 text-indigo-400 hover:text-indigo-300 hover:bg-slate-800 rounded transition"
                            >
                              <Sliders className="w-4 h-4" />
                            </button>
                          ) : (
                            <span className="text-xs text-slate-500">—</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Pagination */}
            {prodMeta.totalPages > 1 && (
              <div className="p-4 border-t border-slate-800 flex items-center justify-between text-sm text-slate-400">
                <span>
                  Page {prodMeta.page} of {prodMeta.totalPages} ({prodMeta.totalCount} products)
                </span>
                <div className="flex items-center gap-2">
                  <button
                    disabled={prodPage <= 1}
                    onClick={() => setProdPage((p) => Math.max(1, p - 1))}
                    className="px-3 py-1 bg-slate-800 hover:bg-slate-700 disabled:opacity-50 disabled:cursor-not-allowed rounded text-slate-200"
                  >
                    Previous
                  </button>
                  <button
                    disabled={prodPage >= prodMeta.totalPages}
                    onClick={() => setProdPage((p) => p + 1)}
                    className="px-3 py-1 bg-slate-800 hover:bg-slate-700 disabled:opacity-50 disabled:cursor-not-allowed rounded text-slate-200"
                  >
                    Next
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: Movements Audit Ledger */}
      {activeTab === 'movements' && (
        <div className="space-y-4">
          {/* Movement Type Filter */}
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 shadow-xs flex items-center justify-between gap-4">
            <div className="flex items-center gap-2 overflow-x-auto">
              {MOVEMENT_TYPES.map((t) => (
                <button
                  key={t}
                  onClick={() => {
                    setMovType(t);
                    setMovPage(1);
                  }}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition whitespace-nowrap ${
                    movType === t
                      ? 'bg-indigo-600 text-white'
                      : 'bg-slate-800 text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {t.replace('_', ' ')}
                </button>
              ))}
            </div>

            <button
              onClick={() => fetchMovements()}
              className="p-2 text-slate-400 hover:text-slate-200 bg-slate-800 rounded-lg transition"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
          </div>

          {/* Ledger Table */}
          <div className="bg-slate-900 border border-slate-800 rounded-xl overflow-hidden shadow-xs">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm text-slate-300">
                <thead className="bg-slate-800/60 border-b border-slate-800 text-xs font-semibold uppercase text-slate-400 tracking-wider">
                  <tr>
                    <th className="py-3 px-4">Timestamp</th>
                    <th className="py-3 px-4">Product Name & SKU</th>
                    <th className="py-3 px-4 text-center">Movement Type</th>
                    <th className="py-3 px-4 text-right">Quantity Delta</th>
                    <th className="py-3 px-4 text-right">Balance After</th>
                    <th className="py-3 px-4">Audit Reason / Ref</th>
                    <th className="py-3 px-4">Logged By</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60">
                  {movements.length === 0 ? (
                    <tr>
                      <td colSpan="7" className="py-8 text-center text-slate-400">
                        No stock movements recorded.
                      </td>
                    </tr>
                  ) : (
                    movements.map((m) => {
                      const deltaNum = parseFloat(
                        m.quantityDelta?.$numberDecimal || m.quantityDelta || 0
                      );
                      const balNum = parseFloat(
                        m.balanceAfter?.$numberDecimal || m.balanceAfter || 0
                      );
                      const isPositive = deltaNum > 0;

                      return (
                        <tr key={m._id} className="hover:bg-slate-800/40 transition">
                          <td className="py-3 px-4 font-mono text-xs text-slate-400">
                            <div>{formatDate(m.createdAt)}</div>
                            <div className="text-2xs text-slate-400">{formatTime(m.createdAt)}</div>
                          </td>
                          <td className="py-3 px-4">
                            <span className="font-medium text-slate-100">
                              {m.productId?.name || 'Deleted Product'}
                            </span>
                            {m.productId?.sku && (
                              <span className="block text-xs font-mono text-indigo-300">
                                {m.productId.sku}
                              </span>
                            )}
                          </td>
                          <td className="py-3 px-4 text-center">
                            <span
                              className={`px-2 py-0.5 rounded text-xs font-semibold ${
                                m.type === 'GOODS_RECEIPT'
                                  ? 'bg-emerald-950/80 text-emerald-300 border border-emerald-800'
                                  : m.type === 'SALE'
                                  ? 'bg-blue-950/80 text-blue-300 border border-blue-800'
                                  : m.type === 'CUSTOMER_RETURN'
                                  ? 'bg-purple-950/80 text-purple-300 border border-purple-800'
                                  : 'bg-slate-800 text-slate-300'
                              }`}
                            >
                              {m.type.replace('_', ' ')}
                            </span>
                          </td>
                          <td className="py-3 px-4 text-right font-mono font-bold">
                            <span
                              className={`inline-flex items-center gap-0.5 ${
                                isPositive ? 'text-emerald-400' : 'text-rose-400'
                              }`}
                            >
                              {isPositive ? (
                                <ArrowUpRight className="w-3.5 h-3.5" />
                              ) : (
                                <ArrowDownRight className="w-3.5 h-3.5" />
                              )}
                              {isPositive ? `+${deltaNum.toFixed(3)}` : deltaNum.toFixed(3)}
                            </span>
                          </td>
                          <td className="py-3 px-4 text-right font-mono font-semibold text-slate-100">
                            {balNum.toFixed(3)}
                          </td>
                          <td className="py-3 px-4 text-xs text-slate-300 max-w-xs truncate">
                            {m.reason || m.referenceModel || 'Stock adjustment'}
                          </td>
                          <td className="py-3 px-4 text-xs text-slate-400">
                            {m.performedBy?.name || 'System'}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            {/* Pagination */}
            {movMeta.totalPages > 1 && (
              <div className="p-4 border-t border-slate-800 flex items-center justify-between text-sm text-slate-400">
                <span>
                  Page {movMeta.page} of {movMeta.totalPages} ({movMeta.totalCount} total entries)
                </span>
                <div className="flex items-center gap-2">
                  <button
                    disabled={movPage <= 1}
                    onClick={() => setMovPage((p) => Math.max(1, p - 1))}
                    className="px-3 py-1 bg-slate-800 hover:bg-slate-700 disabled:opacity-50 disabled:cursor-not-allowed rounded text-slate-200"
                  >
                    Previous
                  </button>
                  <button
                    disabled={movPage >= movMeta.totalPages}
                    onClick={() => setMovPage((p) => p + 1)}
                    className="px-3 py-1 bg-slate-800 hover:bg-slate-700 disabled:opacity-50 disabled:cursor-not-allowed rounded text-slate-200"
                  >
                    Next
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Manual Stock Adjustment Modal */}
      {showAdjustModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-xs p-4">
          <div className="bg-slate-900 border border-slate-800 rounded-xl max-w-lg w-full p-6 shadow-xl relative">
            <div className="flex items-center justify-between pb-3 border-b border-slate-800">
              <h2 className="text-lg font-bold text-slate-100 flex items-center gap-2">
                <Sliders className="w-5 h-5 text-indigo-400" />
                Manual Stock Adjustment
              </h2>
              <button
                disabled={isSubmittingAdjust}
                onClick={() => !isSubmittingAdjust && setShowAdjustModal(false)}
                className="text-slate-400 hover:text-slate-200 disabled:opacity-50"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {modalError && (
              <div className="flex items-center gap-2 p-3 bg-rose-950/80 border border-rose-800 text-rose-200 text-xs rounded-lg mt-3">
                <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
                <span>{modalError}</span>
              </div>
            )}

            <form onSubmit={handleSaveAdjustment} className="space-y-4 mt-4">
              {/* Product Selector */}
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">
                  Product / SKU *
                </label>
                <select
                  disabled={isSubmittingAdjust}
                  value={adjustForm.productId}
                  onChange={(e) => handleProductSelectChange(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-slate-950 border border-slate-700 rounded-lg text-slate-200 focus:outline-none focus:border-indigo-500 disabled:opacity-50"
                >
                  {products.map((p) => (
                    <option key={p._id} value={p._id}>
                      {p.name} ({p.sku})
                    </option>
                  ))}
                </select>
              </div>

              {/* Current Stock Banner */}
              {selectedProductForAdjust && (
                <div className="p-3 bg-slate-950 border border-slate-800 rounded-lg flex items-center justify-between text-xs">
                  <span className="text-slate-400">Current Recorded Stock:</span>
                  <span className="font-mono font-bold text-slate-200 text-sm">
                    {parseFloat(
                      selectedProductForAdjust.currentStock?.$numberDecimal ||
                        selectedProductForAdjust.currentStock ||
                        0
                    ).toFixed(3)}{' '}
                    {selectedProductForAdjust.unit}
                  </span>
                </div>
              )}

              {/* Adjustment Mode */}
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">
                  Adjustment Mode *
                </label>
                <div className="grid grid-cols-3 gap-2">
                  <button
                    type="button"
                    disabled={isSubmittingAdjust}
                    onClick={() => setAdjustForm({ ...adjustForm, adjustmentType: 'INCREASE' })}
                    className={`py-2 text-xs font-semibold rounded-lg border transition disabled:opacity-50 ${
                      adjustForm.adjustmentType === 'INCREASE'
                        ? 'bg-emerald-950/80 text-emerald-300 border-emerald-600'
                        : 'bg-slate-950 text-slate-400 border-slate-800 hover:text-slate-200'
                    }`}
                  >
                    + Increase
                  </button>
                  <button
                    type="button"
                    disabled={isSubmittingAdjust}
                    onClick={() => setAdjustForm({ ...adjustForm, adjustmentType: 'DECREASE' })}
                    className={`py-2 text-xs font-semibold rounded-lg border transition disabled:opacity-50 ${
                      adjustForm.adjustmentType === 'DECREASE'
                        ? 'bg-rose-950/80 text-rose-300 border-rose-600'
                        : 'bg-slate-950 text-slate-400 border-slate-800 hover:text-slate-200'
                    }`}
                  >
                    - Decrease
                  </button>
                  <button
                    type="button"
                    disabled={isSubmittingAdjust}
                    onClick={() => setAdjustForm({ ...adjustForm, adjustmentType: 'SET' })}
                    className={`py-2 text-xs font-semibold rounded-lg border transition disabled:opacity-50 ${
                      adjustForm.adjustmentType === 'SET'
                        ? 'bg-indigo-950/80 text-indigo-300 border-indigo-600'
                        : 'bg-slate-950 text-slate-400 border-slate-800 hover:text-slate-200'
                    }`}
                  >
                    Set Count
                  </button>
                </div>
              </div>

              {/* Quantity Input */}
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">
                  {adjustForm.adjustmentType === 'SET'
                    ? 'Target Physical Stock Count *'
                    : 'Adjustment Quantity *'}
                </label>
                <input
                  type="number"
                  step="0.001"
                  min="0"
                  required
                  disabled={isSubmittingAdjust}
                  value={adjustForm.quantity}
                  onChange={(e) => setAdjustForm({ ...adjustForm, quantity: e.target.value })}
                  placeholder="e.g., 5.000"
                  className="w-full px-3 py-2 text-sm font-mono bg-slate-950 border border-slate-700 rounded-lg text-slate-100 focus:outline-none focus:border-indigo-500 disabled:opacity-50"
                />
              </div>

              {/* Calculated Stock Preview */}
              {adjustForm.quantity !== '' && (
                <div className="p-2.5 bg-indigo-950/40 border border-indigo-900/60 rounded-lg flex items-center justify-between text-xs">
                  <span className="text-indigo-300">New Balance After Mutation:</span>
                  <span className="font-mono font-bold text-white text-sm">
                    {calculatePreviewStock().toFixed(3)} {selectedProductForAdjust?.unit}
                  </span>
                </div>
              )}

              {/* Reason Presets */}
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">
                  Audit Ledger Reason *
                </label>
                <select
                  disabled={isSubmittingAdjust}
                  value={adjustForm.reasonPreset}
                  onChange={(e) => setAdjustForm({ ...adjustForm, reasonPreset: e.target.value })}
                  className="w-full px-3 py-2 text-sm bg-slate-950 border border-slate-700 rounded-lg text-slate-200 focus:outline-none focus:border-indigo-500 disabled:opacity-50"
                >
                  {COMMON_REASONS.map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </select>
              </div>

              {/* Custom reason text if selected */}
              {adjustForm.reasonPreset === 'Other custom reason' && (
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">
                    Describe Reason *
                  </label>
                  <input
                    type="text"
                    required
                    disabled={isSubmittingAdjust}
                    value={adjustForm.customReason}
                    onChange={(e) =>
                      setAdjustForm({ ...adjustForm, customReason: e.target.value })
                    }
                    placeholder="Enter audit explanation"
                    className="w-full px-3 py-2 text-sm bg-slate-950 border border-slate-700 rounded-lg text-slate-100 focus:outline-none focus:border-indigo-500 disabled:opacity-50"
                  />
                </div>
              )}

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-800">
                <button
                  type="button"
                  disabled={isSubmittingAdjust}
                  onClick={() => setShowAdjustModal(false)}
                  className="px-4 py-2 text-sm bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-lg transition disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingAdjust}
                  className="flex items-center gap-2 px-5 py-2 text-sm bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 disabled:cursor-not-allowed text-white font-medium rounded-lg shadow-sm transition"
                >
                  {isSubmittingAdjust ? (
                    <>
                      <RefreshCw className="w-4 h-4 animate-spin" />
                      Applying Mutation...
                    </>
                  ) : (
                    'Apply Stock Mutation'
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
