import { useState, useEffect, useCallback } from 'react';
import {
  Truck,
  Plus,
  Search,
  AlertTriangle,
  Edit,
  Trash2,
  X,
  CheckCircle2,
  RefreshCw,
  CreditCard,
  Building,
  Phone,
  Mail,
  Receipt,
  FileText,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { supplierService } from '../services/supplierService';
import { procurementService } from '../services/procurementService';
import { formatINR } from '../utils/formatters';

const PAYMENT_METHODS = ['BANK_TRANSFER', 'UPI', 'CASH', 'CHEQUE'];

export default function SuppliersPage() {
  const { hasPermission } = useAuth();
  const [suppliers, setSuppliers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [successMsg, setSuccessMsg] = useState(null);
  const [modalError, setModalError] = useState(null);
  const [isSubmittingSupplier, setIsSubmittingSupplier] = useState(false);
  const [isSubmittingPayment, setIsSubmittingPayment] = useState(false);

  // Search & Pagination
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [meta, setMeta] = useState({ totalPages: 1, totalCount: 0 });

  // Modal States
  const [showSupplierModal, setShowSupplierModal] = useState(false);
  const [editingSupplier, setEditingSupplier] = useState(null);
  const [showPaymentModal, setShowPaymentModal] = useState(false);
  const [selectedSupplierForPayment, setSelectedSupplierForPayment] = useState(null);
  const [unpaidPOs, setUnpaidPOs] = useState([]);
  const [selectedPOId, setSelectedPOId] = useState('');

  // Supplier Form
  const [supplierForm, setSupplierForm] = useState({
    companyName: '',
    contactPerson: '',
    phone: '',
    email: '',
    gstin: '',
    stateCode: '',
    address: {
      street: '',
      city: '',
      state: '',
      postalCode: '',
    },
  });

  // Payment Form
  const [paymentForm, setPaymentForm] = useState({
    amountRupees: '',
    paymentMethod: 'BANK_TRANSFER',
    referenceNumber: '',
    notes: '',
  });

  const fetchSuppliers = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await supplierService.getSuppliers({
        page,
        limit: 15,
        search: search.trim() || undefined,
      });
      if (res?.data) {
        setSuppliers(res.data);
        if (res.meta) setMeta(res.meta);
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load suppliers');
    } finally {
      setLoading(false);
    }
  }, [page, search]);

  useEffect(() => {
    fetchSuppliers();
  }, [fetchSuppliers]);

  const handleOpenAddModal = () => {
    setEditingSupplier(null);
    setModalError(null);
    setSupplierForm({
      companyName: '',
      contactPerson: '',
      phone: '',
      email: '',
      gstin: '',
      stateCode: '',
      address: {
        street: '',
        city: '',
        state: '',
        postalCode: '',
      },
    });
    setShowSupplierModal(true);
  };

  const handleOpenEditModal = (s) => {
    setEditingSupplier(s);
    setModalError(null);
    setSupplierForm({
      companyName: s.companyName,
      contactPerson: s.contactPerson || '',
      phone: s.phone,
      email: s.email || '',
      gstin: s.gstin || '',
      stateCode: s.stateCode || '',
      address: {
        street: s.address?.street || '',
        city: s.address?.city || '',
        state: s.address?.state || '',
        postalCode: s.address?.postalCode || '',
      },
    });
    setShowSupplierModal(true);
  };

  const handleOpenPaymentModal = (s) => {
    setSelectedSupplierForPayment(s);
    setSelectedPOId('');
    setModalError(null);
    setPaymentForm({
      amountRupees: s.outstandingBalancePaise > 0 ? (s.outstandingBalancePaise / 100).toFixed(2) : '',
      paymentMethod: 'BANK_TRANSFER',
      referenceNumber: '',
      notes: '',
    });
    setShowPaymentModal(true);

    // Fetch unpaid / partially paid POs for this specific supplier
    procurementService
      .getPurchaseOrders({ supplierId: s._id, limit: 50 })
      .then((res) => {
        if (res?.data) {
          const pending = res.data.filter(
            (po) => po.paymentStatus !== 'PAID' && po.status !== 'CANCELLED'
          );
          setUnpaidPOs(pending);
        }
      })
      .catch(() => setUnpaidPOs([]));
  };

  const handleSaveSupplier = async (e) => {
    e.preventDefault();
    setModalError(null);
    setError(null);
    setIsSubmittingSupplier(true);
    try {
      if (editingSupplier) {
        await supplierService.updateSupplier(editingSupplier._id, supplierForm);
        setSuccessMsg(`Supplier '${supplierForm.companyName}' updated successfully`);
      } else {
        await supplierService.createSupplier(supplierForm);
        setSuccessMsg(`Supplier '${supplierForm.companyName}' created successfully`);
      }
      setShowSupplierModal(false);
      fetchSuppliers();
      setTimeout(() => setSuccessMsg(null), 4000);
    } catch (err) {
      const msg = err.response?.data?.message || err.message || 'Failed to save supplier';
      setModalError(msg);
      setError(msg);
    } finally {
      setIsSubmittingSupplier(false);
    }
  };

  const handleDeleteSupplier = async (id, name) => {
    if (!window.confirm(`Are you sure you want to deactivate supplier '${name}'?`)) return;
    try {
      await supplierService.deleteSupplier(id);
      setSuccessMsg(`Supplier '${name}' deactivated successfully`);
      fetchSuppliers();
      setTimeout(() => setSuccessMsg(null), 4000);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to deactivate supplier');
    }
  };

  const handleRecordPayment = async (e) => {
    e.preventDefault();
    setModalError(null);
    setError(null);

    const amountPaise = Math.round(parseFloat(paymentForm.amountRupees) * 100);
    if (isNaN(amountPaise) || amountPaise <= 0) {
      setModalError('Payment amount must be greater than zero');
      return;
    }

    if (selectedPOId) {
      const po = unpaidPOs.find((p) => p._id === selectedPOId);
      if (po) {
        const remainingPayablePaise = po.totalAmountPaise - po.paidAmountPaise;
        if (amountPaise > remainingPayablePaise) {
          setModalError(
            `Payment amount (${formatINR(amountPaise, true)}) exceeds remaining balance (${formatINR(remainingPayablePaise, true)}) for ${po.orderNumber}`
          );
          return;
        }
      }
    }

    setIsSubmittingPayment(true);
    try {
      await procurementService.recordSupplierPayment({
        supplierId: selectedSupplierForPayment._id,
        purchaseOrderId: selectedPOId || undefined,
        amountPaise,
        paymentMethod: paymentForm.paymentMethod,
        referenceNumber: paymentForm.referenceNumber ? paymentForm.referenceNumber.trim() : undefined,
        notes: paymentForm.notes ? paymentForm.notes.trim() : undefined,
      });

      setSuccessMsg(
        `Disbursement of ${formatINR(amountPaise, true)} to '${
          selectedSupplierForPayment.companyName
        }' recorded successfully`
      );
      setShowPaymentModal(false);
      fetchSuppliers();
      setTimeout(() => setSuccessMsg(null), 4000);
    } catch (err) {
      const msg = err.response?.data?.message || err.message || 'Failed to record supplier payment';
      setModalError(msg);
      setError(msg);
    } finally {
      setIsSubmittingPayment(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-100 flex items-center gap-2">
            <Truck className="w-7 h-7 text-indigo-400" /> Supplier Directory & Accounts
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            Maintain vendor directories, B2B GSTIN compliance profiles, and payable ledgers.
          </p>
        </div>
        {hasPermission('suppliers:write') && (
          <button
            onClick={handleOpenAddModal}
            className="flex items-center gap-2 px-4 py-2 text-sm bg-indigo-600 hover:bg-indigo-500 text-white font-medium rounded-lg shadow-sm transition"
          >
            <Plus className="w-4 h-4" /> Add Supplier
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

      {/* Search Bar */}
      <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 shadow-xs flex items-center justify-between gap-4">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
          <input
            type="text"
            placeholder="Search by Vendor Name, Contact, Phone, GSTIN..."
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            className="w-full pl-9 pr-3 py-2 text-sm bg-slate-950 border border-slate-700 rounded-lg text-slate-100 placeholder-slate-400 focus:outline-none focus:border-indigo-500"
          />
        </div>
        <button
          onClick={() => fetchSuppliers()}
          title="Refresh List"
          className="p-2 text-slate-400 hover:text-slate-200 bg-slate-800 rounded-lg transition"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
        </button>
      </div>

      {/* Suppliers Table */}
      <div className="bg-slate-900 border border-slate-800 rounded-xl overflow-hidden shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm text-slate-300">
            <thead className="bg-slate-800/60 border-b border-slate-800 text-xs font-semibold uppercase text-slate-400 tracking-wider">
              <tr>
                <th className="py-3 px-4">Supplier / Vendor</th>
                <th className="py-3 px-4">Contact Info</th>
                <th className="py-3 px-4">GSTIN / State</th>
                <th className="py-3 px-4 text-right">Payable Balance</th>
                <th className="py-3 px-4 text-center">Status</th>
                <th className="py-3 px-4 text-center">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {loading ? (
                <tr>
                  <td colSpan="6" className="py-8 text-center text-slate-400">
                    <RefreshCw className="w-6 h-6 animate-spin mx-auto mb-2 text-indigo-400" />
                    Loading suppliers...
                  </td>
                </tr>
              ) : suppliers.length === 0 ? (
                <tr>
                  <td colSpan="6" className="py-8 text-center text-slate-400">
                    No suppliers found matching your query.
                  </td>
                </tr>
              ) : (
                suppliers.map((s) => {
                  const balPaise = s.outstandingBalancePaise || 0;
                  const isPayable = balPaise > 0;
                  const isAdvance = balPaise < 0;

                  return (
                    <tr key={s._id} className="hover:bg-slate-800/40 transition">
                      <td className="py-3 px-4">
                        <div className="font-medium text-slate-100 flex items-center gap-1.5">
                          <Building className="w-4 h-4 text-indigo-400 shrink-0" />
                          {s.companyName}
                        </div>
                        {s.contactPerson && (
                          <span className="block text-xs text-slate-400 ml-5.5">
                            Attn: {s.contactPerson}
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-xs">
                        <div className="flex items-center gap-1 text-slate-300">
                          <Phone className="w-3.5 h-3.5 text-slate-400" />
                          {s.phone}
                        </div>
                        {s.email && (
                          <div className="flex items-center gap-1 text-slate-400 mt-0.5">
                            <Mail className="w-3.5 h-3.5 text-slate-400" />
                            {s.email}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-4 font-mono text-xs">
                        {s.gstin ? (
                          <span className="px-2 py-0.5 rounded bg-slate-800 text-indigo-300">
                            {s.gstin}
                          </span>
                        ) : (
                          <span className="text-slate-400">Unregistered</span>
                        )}
                        {s.stateCode && (
                          <span className="block text-slate-400 mt-0.5">State: {s.stateCode}</span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right font-mono font-semibold">
                        <span
                          className={`inline-block px-2.5 py-1 rounded text-xs ${
                            isPayable
                              ? 'bg-amber-950/80 text-amber-300 border border-amber-800'
                              : isAdvance
                              ? 'bg-emerald-950/80 text-emerald-300 border border-emerald-800'
                              : 'bg-slate-800 text-slate-300'
                          }`}
                        >
                          {isPayable && 'Due: '}
                          {isAdvance && 'Advance: '}
                          {formatINR(Math.abs(balPaise), true)}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-center">
                        <span
                          className={`px-2 py-0.5 rounded-full text-xs font-medium ${
                            s.isActive
                              ? 'bg-emerald-950/80 text-emerald-300 border border-emerald-800'
                              : 'bg-slate-800 text-slate-400'
                          }`}
                        >
                          {s.isActive ? 'Active' : 'Inactive'}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-center">
                        <div className="flex items-center justify-center gap-2">
                          {hasPermission('supplier-payments:write') && (
                            <button
                              onClick={() => handleOpenPaymentModal(s)}
                              title="Disburse / Record Payment"
                              className="p-1.5 text-emerald-400 hover:text-emerald-300 hover:bg-slate-800 rounded transition"
                            >
                              <CreditCard className="w-4 h-4" />
                            </button>
                          )}
                          {hasPermission('suppliers:write') && (
                            <button
                              onClick={() => handleOpenEditModal(s)}
                              title="Edit Supplier"
                              className="p-1.5 text-slate-400 hover:text-indigo-300 hover:bg-slate-800 rounded transition"
                            >
                              <Edit className="w-4 h-4" />
                            </button>
                          )}
                          {hasPermission('suppliers:write') && (
                            <button
                              onClick={() => handleDeleteSupplier(s._id, s.companyName)}
                              title="Deactivate Supplier"
                              className="p-1.5 text-slate-400 hover:text-rose-400 hover:bg-slate-800 rounded transition"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination Footer */}
        {meta.totalPages > 1 && (
          <div className="p-4 border-t border-slate-800 flex items-center justify-between text-sm text-slate-400">
            <span>
              Showing Page {meta.page} of {meta.totalPages} ({meta.totalCount} suppliers total)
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

      {/* Add / Edit Supplier Modal */}
      {showSupplierModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-xs p-4 overflow-y-auto">
          <div className="bg-slate-900 border border-slate-800 rounded-xl max-w-xl w-full p-6 shadow-xl relative my-8">
            <div className="flex items-center justify-between pb-4 border-b border-slate-800">
              <h2 className="text-lg font-bold text-slate-100 flex items-center gap-2">
                <Truck className="w-5 h-5 text-indigo-400" />
                {editingSupplier ? 'Edit Supplier Details' : 'Register New Supplier'}
              </h2>
              <button
                onClick={() => setShowSupplierModal(false)}
                className="text-slate-400 hover:text-slate-200"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveSupplier} className="space-y-4 mt-4">
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">
                  Company / Firm Name *
                </label>
                <input
                  type="text"
                  required
                  value={supplierForm.companyName}
                  onChange={(e) =>
                    setSupplierForm({ ...supplierForm, companyName: e.target.value })
                  }
                  placeholder="e.g., Apex FMCG Distributors LLP"
                  className="w-full px-3 py-2 text-sm bg-slate-950 border border-slate-700 rounded-lg text-slate-100 focus:outline-none focus:border-indigo-500"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">
                    Contact Person Name
                  </label>
                  <input
                    type="text"
                    value={supplierForm.contactPerson}
                    onChange={(e) =>
                      setSupplierForm({ ...supplierForm, contactPerson: e.target.value })
                    }
                    placeholder="e.g., Rajesh Mehta"
                    className="w-full px-3 py-2 text-sm bg-slate-950 border border-slate-700 rounded-lg text-slate-100 focus:outline-none focus:border-indigo-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">
                    Phone Number *
                  </label>
                  <input
                    type="tel"
                    required
                    value={supplierForm.phone}
                    onChange={(e) => setSupplierForm({ ...supplierForm, phone: e.target.value })}
                    placeholder="e.g., 9876543210"
                    className="w-full px-3 py-2 text-sm bg-slate-950 border border-slate-700 rounded-lg text-slate-100 focus:outline-none focus:border-indigo-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">
                    Email Address
                  </label>
                  <input
                    type="email"
                    value={supplierForm.email}
                    onChange={(e) => setSupplierForm({ ...supplierForm, email: e.target.value })}
                    placeholder="e.g., orders@apexfmcg.com"
                    className="w-full px-3 py-2 text-sm bg-slate-950 border border-slate-700 rounded-lg text-slate-100 focus:outline-none focus:border-indigo-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">
                    15-Digit GSTIN
                  </label>
                  <input
                    type="text"
                    value={supplierForm.gstin}
                    onChange={(e) =>
                      setSupplierForm({
                        ...supplierForm,
                        gstin: e.target.value.toUpperCase(),
                        stateCode: e.target.value.slice(0, 2),
                      })
                    }
                    placeholder="e.g., 27AAAAA0000A1Z5"
                    className="w-full px-3 py-2 text-sm font-mono uppercase bg-slate-950 border border-slate-700 rounded-lg text-slate-100 focus:outline-none focus:border-indigo-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">
                  Street Address
                </label>
                <input
                  type="text"
                  value={supplierForm.address.street}
                  onChange={(e) =>
                    setSupplierForm({
                      ...supplierForm,
                      address: { ...supplierForm.address, street: e.target.value },
                    })
                  }
                  placeholder="Plot No. 45, APMC Wholesale Market"
                  className="w-full px-3 py-2 text-sm bg-slate-950 border border-slate-700 rounded-lg text-slate-100 focus:outline-none focus:border-indigo-500"
                />
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">City</label>
                  <input
                    type="text"
                    value={supplierForm.address.city}
                    onChange={(e) =>
                      setSupplierForm({
                        ...supplierForm,
                        address: { ...supplierForm.address, city: e.target.value },
                      })
                    }
                    placeholder="Mumbai"
                    className="w-full px-3 py-2 text-sm bg-slate-950 border border-slate-700 rounded-lg text-slate-100 focus:outline-none focus:border-indigo-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">State</label>
                  <input
                    type="text"
                    value={supplierForm.address.state}
                    onChange={(e) =>
                      setSupplierForm({
                        ...supplierForm,
                        address: { ...supplierForm.address, state: e.target.value },
                      })
                    }
                    placeholder="Maharashtra"
                    className="w-full px-3 py-2 text-sm bg-slate-950 border border-slate-700 rounded-lg text-slate-100 focus:outline-none focus:border-indigo-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">PIN Code</label>
                  <input
                    type="text"
                    value={supplierForm.address.postalCode}
                    onChange={(e) =>
                      setSupplierForm({
                        ...supplierForm,
                        address: { ...supplierForm.address, postalCode: e.target.value },
                      })
                    }
                    placeholder="400705"
                    className="w-full px-3 py-2 text-sm bg-slate-950 border border-slate-700 rounded-lg text-slate-100 focus:outline-none focus:border-indigo-500"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-800">
                <button
                  type="button"
                  disabled={isSubmittingSupplier}
                  onClick={() => setShowSupplierModal(false)}
                  className="px-4 py-2 text-sm bg-slate-800 hover:bg-slate-700 disabled:opacity-50 text-slate-300 rounded-lg transition"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingSupplier}
                  className="flex items-center gap-2 px-5 py-2 text-sm bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 disabled:cursor-not-allowed text-white font-medium rounded-lg shadow-sm transition"
                >
                  {isSubmittingSupplier ? (
                    <>
                      <RefreshCw className="w-4 h-4 animate-spin" />
                      <span>{editingSupplier ? 'Updating...' : 'Registering...'}</span>
                    </>
                  ) : (
                    <span>{editingSupplier ? 'Update Supplier' : 'Register Supplier'}</span>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Pay Supplier Modal */}
      {showPaymentModal && selectedSupplierForPayment && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-xs p-4 overflow-y-auto">
          <div className="bg-slate-900 border border-slate-800 rounded-xl max-w-md w-full p-6 shadow-xl relative my-8">
            <div className="flex items-center justify-between pb-3 border-b border-slate-800">
              <h2 className="text-lg font-bold text-slate-100 flex items-center gap-2">
                <CreditCard className="w-5 h-5 text-emerald-400" />
                Record Supplier Disbursement
              </h2>
              <button
                disabled={isSubmittingPayment}
                onClick={() => setShowPaymentModal(false)}
                className="text-slate-400 hover:text-slate-200 disabled:opacity-50"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {modalError && (
              <div className="mt-3 p-3 bg-rose-950/80 border border-rose-800 text-rose-200 text-xs rounded-lg flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
                <span>{modalError}</span>
              </div>
            )}

            <div className="mt-3 p-3 bg-slate-950 rounded-lg border border-slate-800 space-y-1">
              <div className="flex items-center justify-between">
                <p className="text-xs text-slate-400">Vendor Account:</p>
                <span className="text-xs px-2 py-0.5 rounded bg-slate-800 text-slate-300">
                  {selectedSupplierForPayment.companyName}
                </span>
              </div>
              <div className="flex items-center justify-between pt-1 border-t border-slate-800/60">
                <p className="text-xs text-slate-400">Overall Outstanding Balance:</p>
                <span className="font-mono text-xs font-semibold text-amber-400">
                  {formatINR(selectedSupplierForPayment.outstandingBalancePaise, true)}
                </span>
              </div>
            </div>

            <form onSubmit={handleRecordPayment} className="space-y-4 mt-4">
              {/* Linked Purchase Order Selector */}
              {unpaidPOs.length > 0 && (
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">
                    Link to Purchase Order (Optional)
                  </label>
                  <select
                    value={selectedPOId}
                    onChange={(e) => {
                      const pId = e.target.value;
                      setSelectedPOId(pId);
                      if (pId) {
                        const targetPo = unpaidPOs.find((p) => p._id === pId);
                        if (targetPo) {
                          const rem = targetPo.totalAmountPaise - targetPo.paidAmountPaise;
                          setPaymentForm((prev) => ({
                            ...prev,
                            amountRupees: (rem / 100).toFixed(2),
                          }));
                        }
                      }
                    }}
                    className="w-full px-3 py-2 text-sm bg-slate-950 border border-slate-700 rounded-lg text-slate-200 focus:outline-none focus:border-emerald-500"
                  >
                    <option value="">General Account Credit (No specific PO)</option>
                    {unpaidPOs.map((po) => {
                      const remPaise = po.totalAmountPaise - po.paidAmountPaise;
                      return (
                        <option key={po._id} value={po._id}>
                          {po.orderNumber} (Unpaid: {formatINR(remPaise, true)})
                        </option>
                      );
                    })}
                  </select>

                  {/* Selected PO Summary Badge */}
                  {selectedPOId && (() => {
                    const po = unpaidPOs.find((p) => p._id === selectedPOId);
                    if (!po) return null;
                    const remainingPaise = po.totalAmountPaise - po.paidAmountPaise;
                    return (
                      <div className="mt-2 p-2.5 bg-indigo-950/40 border border-indigo-800/60 rounded-lg text-xs space-y-1">
                        <div className="flex justify-between text-slate-300">
                          <span>PO Total Amount:</span>
                          <span className="font-mono font-medium">{formatINR(po.totalAmountPaise, true)}</span>
                        </div>
                        <div className="flex justify-between text-slate-300">
                          <span>Previously Settled:</span>
                          <span className="font-mono font-medium text-slate-400">{formatINR(po.paidAmountPaise, true)}</span>
                        </div>
                        <div className="flex justify-between text-emerald-300 font-semibold pt-1 border-t border-indigo-900/60">
                          <span>Remaining Payable:</span>
                          <span className="font-mono">{formatINR(remainingPaise, true)}</span>
                        </div>
                      </div>
                    );
                  })()}
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">
                  Disbursement Amount (₹) *
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0.01"
                  required
                  value={paymentForm.amountRupees}
                  onChange={(e) =>
                    setPaymentForm({ ...paymentForm, amountRupees: e.target.value })
                  }
                  placeholder="5000.00"
                  className="w-full px-3 py-2 text-sm font-mono bg-slate-950 border border-slate-700 rounded-lg text-slate-100 focus:outline-none focus:border-emerald-500"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">
                  Payment Mode *
                </label>
                <select
                  value={paymentForm.paymentMethod}
                  onChange={(e) =>
                    setPaymentForm({ ...paymentForm, paymentMethod: e.target.value })
                  }
                  className="w-full px-3 py-2 text-sm bg-slate-950 border border-slate-700 rounded-lg text-slate-200 focus:outline-none focus:border-emerald-500"
                >
                  {PAYMENT_METHODS.map((m) => (
                    <option key={m} value={m}>
                      {m.replace('_', ' ')}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">
                  Reference No. (UTR / Cheque / Txn ID)
                </label>
                <input
                  type="text"
                  value={paymentForm.referenceNumber}
                  onChange={(e) =>
                    setPaymentForm({ ...paymentForm, referenceNumber: e.target.value })
                  }
                  placeholder="e.g., NEFT9823419"
                  className="w-full px-3 py-2 text-sm font-mono bg-slate-950 border border-slate-700 rounded-lg text-slate-100 focus:outline-none focus:border-emerald-500"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">
                  Internal Notes (Optional)
                </label>
                <input
                  type="text"
                  value={paymentForm.notes}
                  onChange={(e) => setPaymentForm({ ...paymentForm, notes: e.target.value })}
                  placeholder="Advance for upcoming batch / clearing invoice"
                  className="w-full px-3 py-2 text-sm bg-slate-950 border border-slate-700 rounded-lg text-slate-100 focus:outline-none focus:border-emerald-500"
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-800">
                <button
                  type="button"
                  disabled={isSubmittingPayment}
                  onClick={() => setShowPaymentModal(false)}
                  className="px-4 py-2 text-sm bg-slate-800 hover:bg-slate-700 disabled:opacity-50 text-slate-300 rounded-lg transition"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingPayment}
                  className="flex items-center gap-2 px-5 py-2 text-sm bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 disabled:cursor-not-allowed text-white font-medium rounded-lg shadow-sm transition"
                >
                  {isSubmittingPayment ? (
                    <>
                      <RefreshCw className="w-4 h-4 animate-spin" />
                      <span>Recording...</span>
                    </>
                  ) : (
                    <span>Record Payment</span>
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
