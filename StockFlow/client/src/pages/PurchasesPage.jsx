import { useState, useEffect, useCallback } from 'react';
import {
  ShoppingBag,
  Plus,
  Search,
  AlertTriangle,
  CheckCircle2,
  RefreshCw,
  Eye,
  PackageCheck,
  CreditCard,
  X,
  PlusCircle,
  Trash2,
  Calendar,
  Building,
  Info,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { procurementService } from '../services/procurementService';
import { supplierService } from '../services/supplierService';
import { productService } from '../services/productService';
import { formatINR, formatDate } from '../utils/formatters';

const STATUS_OPTIONS = ['ALL', 'ORDERED', 'PARTIALLY_RECEIVED', 'RECEIVED', 'CANCELLED'];

export default function PurchasesPage() {
  const { hasPermission } = useAuth();
  const canCreatePO = hasPermission('purchases:write');
  const canReceiveGoods = hasPermission('goods:receive');

  const [orders, setOrders] = useState([]);
  const [suppliers, setSuppliers] = useState([]);
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [successMsg, setSuccessMsg] = useState(null);

  // In-flight submission states
  const [isSubmittingPO, setIsSubmittingPO] = useState(false);
  const [isSubmittingGRN, setIsSubmittingGRN] = useState(false);
  const [modalError, setModalError] = useState(null);

  // Filters & Pagination
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [meta, setMeta] = useState({ totalPages: 1, totalCount: 0 });

  // Modals
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showReceiveModal, setShowReceiveModal] = useState(false);
  const [showViewModal, setShowViewModal] = useState(false);
  const [selectedOrder, setSelectedOrder] = useState(null);

  // Create PO Form State
  const [poForm, setPoForm] = useState({
    supplierId: '',
    expectedDeliveryDate: '',
    notes: '',
    items: [],
  });

  // Receive Goods (GRN) Form State
  const [grnForm, setGrnForm] = useState({
    vendorChallanOrInvoiceNumber: '',
    notes: '',
    itemsReceived: [],
  });

  const fetchSuppliersAndProducts = useCallback(async () => {
    try {
      const [supRes, prodRes] = await Promise.all([
        supplierService.getSuppliers({ limit: 100 }),
        productService.getProducts({ limit: 100 }),
      ]);
      if (supRes?.data) setSuppliers(supRes.data);
      if (prodRes?.data) setProducts(prodRes.data);
    } catch (err) {
      console.error('Failed to load suppliers/products', err);
    }
  }, []);

  const fetchOrders = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = {
        page,
        limit: 15,
        status: statusFilter !== 'ALL' ? statusFilter : undefined,
        search: search.trim() || undefined,
      };
      const res = await procurementService.getPurchaseOrders(params);
      if (res?.data) {
        setOrders(res.data);
        if (res.meta) setMeta(res.meta);
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load purchase orders');
    } finally {
      setLoading(false);
    }
  }, [page, statusFilter, search]);

  useEffect(() => {
    fetchSuppliersAndProducts();
  }, [fetchSuppliersAndProducts]);

  useEffect(() => {
    fetchOrders();
  }, [fetchOrders]);

  // Handle PO Creation
  const handleOpenCreateModal = () => {
    setModalError(null);
    setPoForm({
      supplierId: suppliers[0]?._id || '',
      expectedDeliveryDate: '',
      notes: '',
      items: [
        {
          productId: products[0]?._id || '',
          orderedQuantity: 1,
          unitCostRupees: products[0] ? (products[0].purchasePricePaise / 100).toFixed(2) : '10.00',
          gstRate: products[0]?.gstRate ?? 18,
        },
      ],
    });
    setShowCreateModal(true);
  };

  const handleAddItemRow = () => {
    const firstProd = products[0];
    setPoForm((prev) => ({
      ...prev,
      items: [
        ...prev.items,
        {
          productId: firstProd?._id || '',
          orderedQuantity: 1,
          unitCostRupees: firstProd ? (firstProd.purchasePricePaise / 100).toFixed(2) : '10.00',
          gstRate: firstProd?.gstRate ?? 18,
        },
      ],
    }));
  };

  const handleRemoveItemRow = (index) => {
    if (poForm.items.length <= 1) return;
    setPoForm((prev) => ({
      ...prev,
      items: prev.items.filter((_, i) => i !== index),
    }));
  };

  const handleItemChange = (index, field, value) => {
    setPoForm((prev) => {
      const nextItems = [...prev.items];
      nextItems[index] = { ...nextItems[index], [field]: value };

      if (field === 'productId') {
        const prod = products.find((p) => p._id === value);
        if (prod) {
          nextItems[index].unitCostRupees = (prod.purchasePricePaise / 100).toFixed(2);
          nextItems[index].gstRate = prod.gstRate ?? 18;
        }
      }
      return { ...prev, items: nextItems };
    });
  };

  const handleSavePurchaseOrder = async (e) => {
    e.preventDefault();
    if (isSubmittingPO) return;
    setModalError(null);
    setError(null);

    if (suppliers.length === 0 || products.length === 0) {
      setModalError('Cannot create Purchase Order: at least one supplier and one product are required.');
      return;
    }

    if (poForm.items.length === 0) {
      setModalError('At least one item is required in the Purchase Order');
      return;
    }

    for (const item of poForm.items) {
      if (!item.productId) {
        setModalError('Please select a valid product for each item row.');
        return;
      }
      const qty = parseFloat(item.orderedQuantity);
      if (isNaN(qty) || qty <= 0) {
        setModalError('All items must have a quantity greater than zero.');
        return;
      }
      const cost = parseFloat(item.unitCostRupees);
      if (isNaN(cost) || cost < 0) {
        setModalError('Unit cost must be a non-negative number.');
        return;
      }
    }

    setIsSubmittingPO(true);
    try {
      const formattedItems = poForm.items.map((i) => ({
        productId: i.productId,
        orderedQuantity: parseFloat(i.orderedQuantity),
        unitCostPaise: Math.round(parseFloat(i.unitCostRupees) * 100),
        gstRate: Number(i.gstRate),
      }));

      const res = await procurementService.createPurchaseOrder({
        supplierId: poForm.supplierId,
        expectedDeliveryDate: poForm.expectedDeliveryDate || undefined,
        notes: poForm.notes || undefined,
        items: formattedItems,
      });

      setSuccessMsg(`Purchase Order ${res?.data?.orderNumber || ''} created successfully`);
      setShowCreateModal(false);
      fetchOrders();
      setTimeout(() => setSuccessMsg(null), 4000);
    } catch (err) {
      const msg = err.response?.data?.message || 'Failed to create Purchase Order';
      setModalError(msg);
      setError(msg);
    } finally {
      setIsSubmittingPO(false);
    }
  };

  // Handle Goods Receipt (GRN)
  const handleOpenReceiveModal = (order) => {
    setModalError(null);
    setSelectedOrder(order);
    const initialItems = order.items
      .map((item) => {
        const ordered = parseFloat(item.orderedQuantity?.$numberDecimal || item.orderedQuantity);
        const received = parseFloat(
          item.totalReceivedQuantity?.$numberDecimal || item.totalReceivedQuantity || 0
        );
        const remaining = Math.max(0, ordered - received);
        return {
          productId: item.productId?._id || item.productId,
          productName: item.productName,
          unit: item.unit,
          ordered,
          received,
          remaining,
          receivedQuantity: remaining, // default to remaining
        };
      })
      .filter((i) => i.remaining > 0);

    setGrnForm({
      vendorChallanOrInvoiceNumber: '',
      notes: '',
      itemsReceived: initialItems,
    });
    setShowReceiveModal(true);
  };

  const handleSaveGoodsReceipt = async (e) => {
    e.preventDefault();
    if (isSubmittingGRN) return;
    setModalError(null);
    setError(null);

    // Validation
    let hasPositive = false;
    for (const item of grnForm.itemsReceived) {
      const qty = parseFloat(item.receivedQuantity);
      if (isNaN(qty) || qty < 0) {
        setModalError(`Invalid receiving quantity for ${item.productName}. Cannot be negative.`);
        return;
      }
      if (qty > item.remaining) {
        setModalError(
          `Cannot receive ${qty} for ${item.productName}. Maximum remaining to receive is ${item.remaining.toFixed(3)}.`
        );
        return;
      }
      if (qty > 0) {
        hasPositive = true;
      }
    }

    if (!hasPositive) {
      setModalError('Please specify a positive quantity for at least one item to receive.');
      return;
    }

    setIsSubmittingGRN(true);
    try {
      const itemsToReceive = grnForm.itemsReceived
        .filter((item) => parseFloat(item.receivedQuantity) > 0)
        .map((item) => ({
          productId: item.productId,
          receivedQuantity: parseFloat(item.receivedQuantity),
        }));

      const res = await procurementService.processGoodsReceipt({
        purchaseOrderId: selectedOrder._id,
        vendorChallanOrInvoiceNumber: grnForm.vendorChallanOrInvoiceNumber || undefined,
        notes: grnForm.notes || undefined,
        itemsReceived: itemsToReceive,
      });

      setSuccessMsg(
        `Goods Receipt Note ${res?.data?.receiptNumber || ''} generated and inventory updated!`
      );
      setShowReceiveModal(false);
      fetchOrders();
      setTimeout(() => setSuccessMsg(null), 4000);
    } catch (err) {
      const msg = err.response?.data?.message || 'Failed to process goods receipt';
      setModalError(msg);
      setError(msg);
    } finally {
      setIsSubmittingGRN(false);
    }
  };

  const calculateModalTotals = () => {
    let subtotal = 0;
    let tax = 0;
    poForm.items.forEach((item) => {
      const qty = parseFloat(item.orderedQuantity || 0);
      const unitCost = Math.round(parseFloat(item.unitCostRupees || 0) * 100);
      const gst = parseFloat(item.gstRate || 0);
      const base = Math.round(qty * unitCost);
      const lineTax = Math.round(base * (gst / 100));
      subtotal += base;
      tax += lineTax;
    });
    const rawTotal = subtotal + tax;
    const roundOff = Math.round(rawTotal / 100) * 100 - rawTotal;
    const finalTotal = rawTotal + roundOff;
    return { subtotal, tax, roundOff, finalTotal };
  };

  return (
    <div className="space-y-6">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-100 flex items-center gap-2">
            <ShoppingBag className="w-7 h-7 text-indigo-400" /> Purchase Orders & Procurement
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            Track vendor purchase commitments, generate Goods Receipt Notes (GRN), and update stock.
          </p>
        </div>
        {canCreatePO && (
          <button
            onClick={handleOpenCreateModal}
            className="flex items-center gap-2 px-4 py-2 text-sm bg-indigo-600 hover:bg-indigo-500 text-white font-medium rounded-lg shadow-sm transition"
          >
            <Plus className="w-4 h-4" /> Create Purchase Order
          </button>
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

      {/* Filter and Search Bar */}
      <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 shadow-xs flex flex-col sm:flex-row items-center justify-between gap-4">
        <div className="flex items-center gap-2 overflow-x-auto w-full sm:w-auto">
          {STATUS_OPTIONS.map((st) => (
            <button
              key={st}
              onClick={() => {
                setStatusFilter(st);
                setPage(1);
              }}
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition whitespace-nowrap ${
                statusFilter === st
                  ? 'bg-indigo-600 text-white'
                  : 'bg-slate-800 text-slate-400 hover:text-slate-200'
              }`}
            >
              {st.replace('_', ' ')}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-3 w-full sm:w-auto">
          <div className="relative flex-1 sm:w-64">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              placeholder="Search PO Number..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              className="w-full pl-9 pr-3 py-1.5 text-sm bg-slate-950 border border-slate-700 rounded-lg text-slate-100 placeholder-slate-400 focus:outline-none focus:border-indigo-500"
            />
          </div>
          <button
            onClick={() => fetchOrders()}
            className="p-2 text-slate-400 hover:text-slate-200 bg-slate-800 rounded-lg transition"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* Orders Table */}
      <div className="bg-slate-900 border border-slate-800 rounded-xl overflow-hidden shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm text-slate-300">
            <thead className="bg-slate-800/60 border-b border-slate-800 text-xs font-semibold uppercase text-slate-400 tracking-wider">
              <tr>
                <th className="py-3 px-4">PO Number</th>
                <th className="py-3 px-4">Supplier</th>
                <th className="py-3 px-4">Date</th>
                <th className="py-3 px-4 text-center">Items</th>
                <th className="py-3 px-4 text-right">Order Amount</th>
                <th className="py-3 px-4 text-center">Receipt Status</th>
                <th className="py-3 px-4 text-center">Payment Status</th>
                <th className="py-3 px-4 text-center">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {loading ? (
                <tr>
                  <td colSpan="8" className="py-8 text-center text-slate-400">
                    <RefreshCw className="w-6 h-6 animate-spin mx-auto mb-2 text-indigo-400" />
                    Loading purchase orders...
                  </td>
                </tr>
              ) : orders.length === 0 ? (
                <tr>
                  <td colSpan="8" className="py-8 text-center text-slate-400">
                    No purchase orders found.
                  </td>
                </tr>
              ) : (
                orders.map((po) => {
                  const isReceived = po.status === 'RECEIVED';
                  const isPartiallyReceived = po.status === 'PARTIALLY_RECEIVED';

                  return (
                    <tr key={po._id} className="hover:bg-slate-800/40 transition">
                      <td className="py-3 px-4 font-mono font-semibold text-indigo-300">
                        {po.orderNumber}
                      </td>
                      <td className="py-3 px-4 font-medium text-slate-100">
                        {po.supplierId?.companyName || 'Unknown Vendor'}
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-400">
                        {formatDate(po.createdAt)}
                      </td>
                      <td className="py-3 px-4 text-center">
                        <span className="px-2 py-0.5 rounded text-xs bg-slate-800 text-slate-300 font-mono">
                          {po.items?.length || 0} line(s)
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right font-mono font-semibold text-slate-100">
                        {formatINR(po.totalAmountPaise, true)}
                      </td>
                      <td className="py-3 px-4 text-center">
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-xs font-medium ${
                            isReceived
                              ? 'bg-emerald-950/80 text-emerald-300 border border-emerald-800'
                              : isPartiallyReceived
                              ? 'bg-amber-950/80 text-amber-300 border border-amber-800'
                              : 'bg-slate-800 text-slate-400'
                          }`}
                        >
                          {po.status.replace('_', ' ')}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-center">
                        <span
                          className={`px-2 py-0.5 rounded text-xs font-medium ${
                            po.paymentStatus === 'PAID'
                              ? 'text-emerald-400 bg-emerald-950/40'
                              : po.paymentStatus === 'PARTIALLY_PAID'
                              ? 'text-amber-400 bg-amber-950/40'
                              : 'text-slate-400 bg-slate-800'
                          }`}
                        >
                          {po.paymentStatus}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-center">
                        <div className="flex items-center justify-center gap-2">
                          {canReceiveGoods && !isReceived && po.status !== 'CANCELLED' && (
                            <button
                              onClick={() => handleOpenReceiveModal(po)}
                              title="Receive Goods (GRN)"
                              className="px-2.5 py-1 text-xs font-medium bg-emerald-700 hover:bg-emerald-600 text-white rounded transition flex items-center gap-1"
                            >
                              <PackageCheck className="w-3.5 h-3.5" /> Receive
                            </button>
                          )}
                          <button
                            onClick={() => {
                              setSelectedOrder(po);
                              setShowViewModal(true);
                            }}
                            title="View PO Details"
                            className="p-1.5 text-slate-400 hover:text-slate-200 hover:bg-slate-800 rounded transition"
                          >
                            <Eye className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        {meta.totalPages > 1 && (
          <div className="p-4 border-t border-slate-800 flex items-center justify-between text-sm text-slate-400">
            <span>
              Showing Page {meta.page} of {meta.totalPages} ({meta.totalCount} orders total)
            </span>
            <div className="flex items-center gap-2">
              <button
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="px-3 py-1 bg-slate-800 hover:bg-slate-700 disabled:opacity-50 disabled:cursor-not-allowed rounded text-slate-200"
              >
                Previous
              </button>
              <button
                disabled={page >= meta.totalPages}
                onClick={() => setPage((p) => p + 1)}
                className="px-3 py-1 bg-slate-800 hover:bg-slate-700 disabled:opacity-50 disabled:cursor-not-allowed rounded text-slate-200"
              >
                Next
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Create Purchase Order Modal */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-xs p-4 overflow-y-auto">
          <div className="bg-slate-900 border border-slate-800 rounded-xl max-w-4xl w-full p-6 shadow-xl relative my-8">
            <div className="flex items-center justify-between pb-3 border-b border-slate-800">
              <h2 className="text-lg font-bold text-slate-100 flex items-center gap-2">
                <ShoppingBag className="w-5 h-5 text-indigo-400" />
                Draft New Purchase Order
              </h2>
              <button
                disabled={isSubmittingPO}
                onClick={() => !isSubmittingPO && setShowCreateModal(false)}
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

            {(suppliers.length === 0 || products.length === 0) && (
              <div className="flex items-start gap-2 p-3.5 bg-amber-950/60 border border-amber-800/80 text-amber-200 text-xs rounded-lg mt-3">
                <Info className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                <div>
                  <p className="font-semibold text-amber-300">Procurement Setup Required</p>
                  <p className="text-amber-200/90 mt-0.5">
                    {suppliers.length === 0 && products.length === 0
                      ? 'You must add at least one supplier and one catalog product before creating a Purchase Order.'
                      : suppliers.length === 0
                      ? 'No suppliers found. Please register at least one supplier before drafting a Purchase Order.'
                      : 'No products found. Please add products to your catalog before drafting a Purchase Order.'}
                  </p>
                </div>
              </div>
            )}

            <form onSubmit={handleSavePurchaseOrder} className="space-y-4 mt-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">
                    Select Supplier / Vendor *
                  </label>
                  <select
                    required
                    disabled={suppliers.length === 0 || isSubmittingPO}
                    value={poForm.supplierId}
                    onChange={(e) => setPoForm({ ...poForm, supplierId: e.target.value })}
                    className="w-full px-3 py-2 text-sm bg-slate-950 border border-slate-700 rounded-lg text-slate-200 focus:outline-none focus:border-indigo-500 disabled:opacity-50"
                  >
                    {suppliers.map((s) => (
                      <option key={s._id} value={s._id}>
                        {s.companyName} {s.phone ? `(${s.phone})` : ''}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">
                    Expected Delivery Date
                  </label>
                  <input
                    type="date"
                    disabled={isSubmittingPO}
                    value={poForm.expectedDeliveryDate}
                    onChange={(e) =>
                      setPoForm({ ...poForm, expectedDeliveryDate: e.target.value })
                    }
                    className="w-full px-3 py-2 text-sm bg-slate-950 border border-slate-700 rounded-lg text-slate-200 focus:outline-none focus:border-indigo-500 disabled:opacity-50"
                  />
                </div>
              </div>

              {/* Line Items */}
              <div className="border border-slate-800 rounded-lg p-3 bg-slate-950/40">
                <div className="flex items-center justify-between mb-3">
                  <h3 className="text-xs font-semibold text-slate-300 uppercase tracking-wider">
                    Line Items
                  </h3>
                  <button
                    type="button"
                    disabled={products.length === 0 || isSubmittingPO}
                    onClick={handleAddItemRow}
                    className="flex items-center gap-1 text-xs text-indigo-400 hover:text-indigo-300 disabled:opacity-50"
                  >
                    <PlusCircle className="w-3.5 h-3.5" /> Add Item Row
                  </button>
                </div>

                <div className="space-y-3">
                  {poForm.items.map((item, idx) => (
                    <div
                      key={idx}
                      className="grid grid-cols-12 gap-2 items-center bg-slate-900/80 p-2.5 rounded-lg border border-slate-800"
                    >
                      <div className="col-span-12 sm:col-span-5">
                        <label className="block text-2xs text-slate-400 mb-1">Product</label>
                        <select
                          disabled={isSubmittingPO}
                          value={item.productId}
                          onChange={(e) => handleItemChange(idx, 'productId', e.target.value)}
                          className="w-full px-2 py-1.5 text-xs bg-slate-950 border border-slate-700 rounded text-slate-200 disabled:opacity-50"
                        >
                          {products.map((p) => (
                            <option key={p._id} value={p._id}>
                              {p.name} ({p.sku})
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="col-span-4 sm:col-span-2">
                        <label className="block text-2xs text-slate-400 mb-1">Quantity</label>
                        <input
                          type="number"
                          step="0.001"
                          min="0.001"
                          required
                          disabled={isSubmittingPO}
                          value={item.orderedQuantity}
                          onChange={(e) => handleItemChange(idx, 'orderedQuantity', e.target.value)}
                          className="w-full px-2 py-1.5 text-xs font-mono bg-slate-950 border border-slate-700 rounded text-slate-100 disabled:opacity-50"
                        />
                      </div>

                      <div className="col-span-4 sm:col-span-2">
                        <label className="block text-2xs text-slate-400 mb-1">Cost Price (₹)</label>
                        <input
                          type="number"
                          step="0.01"
                          min="0"
                          required
                          disabled={isSubmittingPO}
                          value={item.unitCostRupees}
                          onChange={(e) => handleItemChange(idx, 'unitCostRupees', e.target.value)}
                          className="w-full px-2 py-1.5 text-xs font-mono bg-slate-950 border border-slate-700 rounded text-slate-100 disabled:opacity-50"
                        />
                      </div>

                      <div className="col-span-3 sm:col-span-2">
                        <label className="block text-2xs text-slate-400 mb-1">GST %</label>
                        <select
                          disabled={isSubmittingPO}
                          value={item.gstRate}
                          onChange={(e) => handleItemChange(idx, 'gstRate', e.target.value)}
                          className="w-full px-2 py-1.5 text-xs bg-slate-950 border border-slate-700 rounded text-slate-200 disabled:opacity-50"
                        >
                          {[0, 5, 12, 18, 28].map((r) => (
                            <option key={r} value={r}>
                              {r}%
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="col-span-1 text-center pt-4">
                        {poForm.items.length > 1 && (
                          <button
                            type="button"
                            disabled={isSubmittingPO}
                            onClick={() => handleRemoveItemRow(idx)}
                            className="text-slate-400 hover:text-rose-400 disabled:opacity-50"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Financial Calculation Summary */}
              {(() => {
                const { subtotal, tax, roundOff, finalTotal } = calculateModalTotals();
                return (
                  <div className="bg-slate-950 border border-slate-800 rounded-lg p-3 text-right space-y-1 text-xs">
                    <p className="text-slate-400">
                      Subtotal: <span className="font-mono text-slate-200">{formatINR(subtotal, true)}</span>
                    </p>
                    <p className="text-slate-400">
                      Total GST: <span className="font-mono text-slate-200">{formatINR(tax, true)}</span>
                    </p>
                    {roundOff !== 0 && (
                      <p className="text-slate-400">
                        Round Off: <span className="font-mono text-slate-200">{formatINR(roundOff, true)}</span>
                      </p>
                    )}
                    <p className="text-sm font-bold text-emerald-400 pt-1 border-t border-slate-800">
                      Total PO Amount: <span className="font-mono">{formatINR(finalTotal, true)}</span>
                    </p>
                  </div>
                );
              })()}

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">
                  Procurement Notes
                </label>
                <input
                  type="text"
                  disabled={isSubmittingPO}
                  value={poForm.notes}
                  onChange={(e) => setPoForm({ ...poForm, notes: e.target.value })}
                  placeholder="Payment terms, delivery instructions, etc."
                  className="w-full px-3 py-2 text-sm bg-slate-950 border border-slate-700 rounded-lg text-slate-100 focus:outline-none focus:border-indigo-500 disabled:opacity-50"
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-800">
                <button
                  type="button"
                  disabled={isSubmittingPO}
                  onClick={() => setShowCreateModal(false)}
                  className="px-4 py-2 text-sm bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-lg transition disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingPO || suppliers.length === 0 || products.length === 0}
                  className="flex items-center gap-2 px-5 py-2 text-sm bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 disabled:cursor-not-allowed text-white font-medium rounded-lg shadow-sm transition"
                >
                  {isSubmittingPO ? (
                    <>
                      <RefreshCw className="w-4 h-4 animate-spin" />
                      Creating Order...
                    </>
                  ) : (
                    'Generate Purchase Order'
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Goods Receipt (GRN) Modal */}
      {showReceiveModal && selectedOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-xs p-4 overflow-y-auto">
          <div className="bg-slate-900 border border-slate-800 rounded-xl max-w-2xl w-full p-6 shadow-xl relative my-8">
            <div className="flex items-center justify-between pb-3 border-b border-slate-800">
              <h2 className="text-lg font-bold text-slate-100 flex items-center gap-2">
                <PackageCheck className="w-5 h-5 text-emerald-400" />
                Receive Goods against PO: {selectedOrder.orderNumber}
              </h2>
              <button
                disabled={isSubmittingGRN}
                onClick={() => !isSubmittingGRN && setShowReceiveModal(false)}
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

            <form onSubmit={handleSaveGoodsReceipt} className="space-y-4 mt-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">
                    Vendor Challan / Invoice No.
                  </label>
                  <input
                    type="text"
                    disabled={isSubmittingGRN}
                    value={grnForm.vendorChallanOrInvoiceNumber}
                    onChange={(e) =>
                      setGrnForm({ ...grnForm, vendorChallanOrInvoiceNumber: e.target.value })
                    }
                    placeholder="e.g., INV-2026-908"
                    className="w-full px-3 py-2 text-sm bg-slate-950 border border-slate-700 rounded-lg text-slate-100 focus:outline-none focus:border-emerald-500 disabled:opacity-50"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">
                    Inspection / Receiving Notes
                  </label>
                  <input
                    type="text"
                    disabled={isSubmittingGRN}
                    value={grnForm.notes}
                    onChange={(e) => setGrnForm({ ...grnForm, notes: e.target.value })}
                    placeholder="All packages verified in good condition"
                    className="w-full px-3 py-2 text-sm bg-slate-950 border border-slate-700 rounded-lg text-slate-100 focus:outline-none focus:border-emerald-500 disabled:opacity-50"
                  />
                </div>
              </div>

              <div className="border border-slate-800 rounded-lg overflow-hidden">
                <table className="w-full text-left text-xs text-slate-300">
                  <thead className="bg-slate-800/60 text-slate-400 uppercase">
                    <tr>
                      <th className="py-2 px-3">Item</th>
                      <th className="py-2 px-3 text-right">Ordered</th>
                      <th className="py-2 px-3 text-right">Previously Recv</th>
                      <th className="py-2 px-3 text-right">Remaining</th>
                      <th className="py-2 px-3 text-right">Receiving Now</th>
                      <th className="py-2 px-3 text-center">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/60">
                    {grnForm.itemsReceived.map((item, idx) => {
                      const qty = parseFloat(item.receivedQuantity) || 0;
                      const isOver = qty > item.remaining;
                      const isFull = qty === item.remaining && qty > 0;
                      const isPartial = qty > 0 && qty < item.remaining;
                      const backorderQty = Math.max(0, item.remaining - qty);

                      return (
                        <tr key={item.productId}>
                          <td className="py-2 px-3 font-medium text-slate-200">
                            {item.productName}
                          </td>
                          <td className="py-2 px-3 text-right font-mono">
                            {item.ordered.toFixed(3)} {item.unit}
                          </td>
                          <td className="py-2 px-3 text-right font-mono text-slate-400">
                            {item.received.toFixed(3)}
                          </td>
                          <td className="py-2 px-3 text-right font-mono text-amber-400 font-semibold">
                            {item.remaining.toFixed(3)}
                          </td>
                          <td className="py-2 px-3 text-right">
                            <input
                              type="number"
                              step="0.001"
                              min="0"
                              max={item.remaining}
                              disabled={isSubmittingGRN}
                              value={item.receivedQuantity}
                              onChange={(e) => {
                                const val = e.target.value;
                                setGrnForm((prev) => {
                                  const next = [...prev.itemsReceived];
                                  next[idx] = { ...next[idx], receivedQuantity: val };
                                  return { ...prev, itemsReceived: next };
                                });
                              }}
                              className={`w-24 px-2 py-1 text-xs text-right font-mono bg-slate-950 border rounded text-emerald-400 focus:outline-none ${
                                isOver ? 'border-rose-500 text-rose-400' : 'border-slate-700 focus:border-emerald-400'
                              } disabled:opacity-50`}
                            />
                          </td>
                          <td className="py-2 px-3 text-center text-2xs">
                            {isOver ? (
                              <span className="text-rose-400 font-semibold">Exceeds remaining!</span>
                            ) : isFull ? (
                              <span className="text-emerald-400 font-medium">Complete</span>
                            ) : isPartial ? (
                              <span className="text-amber-400">Backorder: {backorderQty.toFixed(3)}</span>
                            ) : (
                              <span className="text-slate-500">None</span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-800">
                <button
                  type="button"
                  disabled={isSubmittingGRN}
                  onClick={() => setShowReceiveModal(false)}
                  className="px-4 py-2 text-sm bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-lg transition disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingGRN}
                  className="flex items-center gap-2 px-5 py-2 text-sm bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 disabled:cursor-not-allowed text-white font-medium rounded-lg shadow-sm transition"
                >
                  {isSubmittingGRN ? (
                    <>
                      <RefreshCw className="w-4 h-4 animate-spin" />
                      Receiving Goods...
                    </>
                  ) : (
                    'Confirm Goods Receipt (GRN)'
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* View PO Details Modal */}
      {showViewModal && selectedOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-xs p-4">
          <div className="bg-slate-900 border border-slate-800 rounded-xl max-w-2xl w-full p-6 shadow-xl relative">
            <div className="flex items-center justify-between pb-3 border-b border-slate-800">
              <h2 className="text-lg font-bold text-slate-100">
                Purchase Order: {selectedOrder.orderNumber}
              </h2>
              <button
                onClick={() => setShowViewModal(false)}
                className="text-slate-400 hover:text-slate-200"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs mt-3">
              <div>
                <span className="text-slate-400">Vendor:</span>{' '}
                <span className="font-semibold text-slate-200">
                  {selectedOrder.supplierId?.companyName || 'Unknown'}
                </span>
              </div>
              <div>
                <span className="text-slate-400">Status:</span>{' '}
                <span className="font-semibold text-indigo-400">{selectedOrder.status}</span>
              </div>
              <div>
                <span className="text-slate-400">Payment Status:</span>{' '}
                <span className="font-semibold text-slate-200">{selectedOrder.paymentStatus}</span>
              </div>
              <div>
                <span className="text-slate-400">Total Amount:</span>{' '}
                <span className="font-semibold text-emerald-400">
                  {formatINR(selectedOrder.totalAmountPaise, true)}
                </span>
              </div>
            </div>

            <div className="mt-4 border border-slate-800 rounded-lg overflow-hidden">
              <table className="w-full text-left text-xs text-slate-300">
                <thead className="bg-slate-800/60 text-slate-400 uppercase">
                  <tr>
                    <th className="py-2 px-3">Item</th>
                    <th className="py-2 px-3 text-right">Ordered</th>
                    <th className="py-2 px-3 text-right">Received</th>
                    <th className="py-2 px-3 text-right">Cost Price</th>
                    <th className="py-2 px-3 text-right">Line Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60">
                  {selectedOrder.items?.map((item, idx) => {
                    const ordered = parseFloat(
                      item.orderedQuantity?.$numberDecimal || item.orderedQuantity
                    );
                    const received = parseFloat(
                      item.totalReceivedQuantity?.$numberDecimal ||
                        item.totalReceivedQuantity ||
                        0
                    );
                    return (
                      <tr key={idx}>
                        <td className="py-2 px-3 font-medium text-slate-200">{item.productName}</td>
                        <td className="py-2 px-3 text-right font-mono">
                          {ordered.toFixed(3)} {item.unit}
                        </td>
                        <td className="py-2 px-3 text-right font-mono text-emerald-400">
                          {received.toFixed(3)}
                        </td>
                        <td className="py-2 px-3 text-right font-mono">
                          {formatINR(item.unitCostPaise, true)}
                        </td>
                        <td className="py-2 px-3 text-right font-mono font-semibold text-slate-100">
                          {formatINR(item.lineTotalPaise, true)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="flex justify-end pt-4">
              <button
                onClick={() => setShowViewModal(false)}
                className="px-4 py-2 text-sm bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-lg"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
