import { useState, useEffect, useCallback } from 'react';
import {
  Package,
  Plus,
  Search,
  Filter,
  AlertTriangle,
  Barcode,
  Edit,
  Trash2,
  FolderTree,
  X,
  CheckCircle2,
  RefreshCw,
  Info,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { productService } from '../services/productService';
import { categoryService } from '../services/categoryService';
import { formatINR } from '../utils/formatters';

const UNITS = ['PCS', 'KG', 'MTR', 'LTR', 'BOX', 'PACK'];
const GST_RATES = [0, 5, 12, 18, 28];

export default function ProductsPage() {
  const { hasPermission } = useAuth();
  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [successMsg, setSuccessMsg] = useState(null);
  const [modalError, setModalError] = useState(null);
  const [isSubmittingProduct, setIsSubmittingProduct] = useState(false);
  const [isSubmittingCategory, setIsSubmittingCategory] = useState(false);

  // Filters & Pagination
  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('');
  const [lowStockOnly, setLowStockOnly] = useState(false);
  const [page, setPage] = useState(1);
  const [meta, setMeta] = useState({ totalPages: 1, totalCount: 0 });

  // Modals state
  const [showProductModal, setShowProductModal] = useState(false);
  const [editingProduct, setEditingProduct] = useState(null);
  const [showCategoryModal, setShowCategoryModal] = useState(false);
  const [barcodeSearch, setBarcodeSearch] = useState('');

  // Product Form state
  const [productForm, setProductForm] = useState({
    name: '',
    sku: '',
    barcode: '',
    hsnCode: '',
    categoryId: '',
    unit: 'PCS',
    purchasePriceRupees: '',
    sellingPriceRupees: '',
    isTaxInclusive: false,
    gstRate: 18,
    initialStock: 0,
    minStockAlert: 5,
  });

  // Category Form state
  const [newCategoryName, setNewCategoryName] = useState('');
  const [newCategoryDesc, setNewCategoryDesc] = useState('');

  const fetchCategories = useCallback(async () => {
    try {
      const res = await categoryService.getCategories({ limit: 100 });
      if (res?.data) {
        setCategories(res.data);
      }
    } catch (err) {
      console.error('Failed to load categories', err);
    }
  }, []);

  const fetchProducts = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = {
        page,
        limit: 15,
        search: search.trim() || undefined,
        categoryId: selectedCategory || undefined,
        lowStock: lowStockOnly || undefined,
      };
      const res = await productService.getProducts(params);
      if (res?.data) {
        setProducts(res.data);
        if (res.meta) setMeta(res.meta);
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load products');
    } finally {
      setLoading(false);
    }
  }, [page, search, selectedCategory, lowStockOnly]);

  useEffect(() => {
    fetchCategories();
  }, [fetchCategories]);

  useEffect(() => {
    fetchProducts();
  }, [fetchProducts]);

  const handleOpenAddModal = () => {
    setEditingProduct(null);
    setModalError(null);
    setProductForm({
      name: '',
      sku: '',
      barcode: '',
      hsnCode: '',
      categoryId: '',
      unit: 'PCS',
      purchasePriceRupees: '',
      sellingPriceRupees: '',
      isTaxInclusive: false,
      gstRate: 18,
      initialStock: 0,
      minStockAlert: 5,
    });
    setShowProductModal(true);
  };

  const handleOpenEditModal = (p) => {
    setEditingProduct(p);
    setModalError(null);
    setProductForm({
      name: p.name,
      sku: p.sku,
      barcode: p.barcode || '',
      hsnCode: p.hsnCode || '',
      categoryId: p.categoryId?._id || p.categoryId || '',
      unit: p.unit || 'PCS',
      purchasePriceRupees: (p.purchasePricePaise / 100).toFixed(2),
      sellingPriceRupees: (p.sellingPricePaise / 100).toFixed(2),
      isTaxInclusive: !!p.isTaxInclusive,
      gstRate: p.gstRate ?? 18,
      minStockAlert: Number(p.minStockAlert?.$numberDecimal || p.minStockAlert || 5),
    });
    setShowProductModal(true);
  };

  const handleSaveProduct = async (e) => {
    e.preventDefault();
    setModalError(null);
    setError(null);
    setIsSubmittingProduct(true);
    try {
      const purchasePricePaise = Math.round(parseFloat(productForm.purchasePriceRupees || 0) * 100);
      const sellingPricePaise = Math.round(parseFloat(productForm.sellingPriceRupees || 0) * 100);

      const normalizedBarcode = productForm.barcode && productForm.barcode.trim() ? productForm.barcode.trim() : null;
      const normalizedHsn = productForm.hsnCode && productForm.hsnCode.trim() ? productForm.hsnCode.trim() : null;
      const normalizedCategoryId = productForm.categoryId ? productForm.categoryId : null;

      if (editingProduct) {
        await productService.updateProduct(editingProduct._id, {
          name: productForm.name,
          sku: productForm.sku,
          barcode: normalizedBarcode,
          hsnCode: normalizedHsn,
          categoryId: normalizedCategoryId,
          unit: productForm.unit,
          purchasePricePaise,
          sellingPricePaise,
          isTaxInclusive: productForm.isTaxInclusive,
          gstRate: Number(productForm.gstRate),
          minStockAlert: Number(productForm.minStockAlert),
        });
        setSuccessMsg(`Product '${productForm.name}' updated successfully`);
      } else {
        await productService.createProduct({
          name: productForm.name,
          sku: productForm.sku,
          barcode: normalizedBarcode,
          hsnCode: normalizedHsn,
          categoryId: normalizedCategoryId,
          unit: productForm.unit,
          purchasePricePaise,
          sellingPricePaise,
          isTaxInclusive: productForm.isTaxInclusive,
          gstRate: Number(productForm.gstRate),
          initialStock: Number(productForm.initialStock || 0),
          minStockAlert: Number(productForm.minStockAlert || 5),
        });
        setSuccessMsg(`Product '${productForm.name}' registered successfully`);
      }

      setShowProductModal(false);
      fetchProducts();
      setTimeout(() => setSuccessMsg(null), 4000);
    } catch (err) {
      const msg = err.response?.data?.message || err.message || 'Failed to save product';
      setModalError(msg);
      setError(msg);
    } finally {
      setIsSubmittingProduct(false);
    }
  };

  const handleDeleteProduct = async (id, name) => {
    if (!window.confirm(`Are you sure you want to deactivate product '${name}'?`)) return;
    try {
      await productService.deleteProduct(id);
      setSuccessMsg(`Product '${name}' deactivated successfully`);
      fetchProducts();
      setTimeout(() => setSuccessMsg(null), 4000);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to deactivate product');
    }
  };

  const handleAddCategory = async (e) => {
    e.preventDefault();
    if (!newCategoryName.trim()) return;
    setIsSubmittingCategory(true);
    setModalError(null);
    try {
      await categoryService.createCategory({
        name: newCategoryName.trim(),
        description: newCategoryDesc.trim(),
      });
      setNewCategoryName('');
      setNewCategoryDesc('');
      fetchCategories();
      setSuccessMsg('Category created successfully');
      setTimeout(() => setSuccessMsg(null), 3000);
    } catch (err) {
      const msg = err.response?.data?.message || 'Failed to create category';
      setModalError(msg);
      setError(msg);
    } finally {
      setIsSubmittingCategory(false);
    }
  };

  const handleBarcodeLookup = (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      setSearch(barcodeSearch.trim());
      setPage(1);
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-100 flex items-center gap-2">
            <Package className="w-7 h-7 text-indigo-400" /> Product Catalog
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            Manage store SKUs, prices in integer paise, GST tax brackets, and barcode identifiers.
          </p>
        </div>
        <div className="flex items-center gap-3">
          {hasPermission('products:write') && (
            <button
              onClick={() => setShowCategoryModal(true)}
              className="flex items-center gap-2 px-3 py-2 text-sm bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 rounded-lg transition"
            >
              <FolderTree className="w-4 h-4 text-emerald-400" /> Categories ({categories.length})
            </button>
          )}
          {hasPermission('products:write') && (
            <button
              onClick={handleOpenAddModal}
              className="flex items-center gap-2 px-4 py-2 text-sm bg-indigo-600 hover:bg-indigo-500 text-white font-medium rounded-lg shadow-sm transition"
            >
              <Plus className="w-4 h-4" /> Add Product
            </button>
          )}
        </div>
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
      <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 shadow-xs flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-4">
        <div className="flex flex-1 flex-col sm:flex-row items-center gap-3">
          {/* Text Search */}
          <div className="relative w-full sm:w-72">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
            <input
              type="text"
              placeholder="Search by Name, SKU, Barcode, HSN..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              className="w-full pl-9 pr-3 py-2 text-sm bg-slate-950 border border-slate-700 rounded-lg text-slate-100 placeholder-slate-400 focus:outline-none focus:border-indigo-500"
            />
          </div>

          {/* Barcode Quick Scanner */}
          <div className="relative w-full sm:w-56">
            <Barcode className="w-4 h-4 text-indigo-400 absolute left-3 top-3" />
            <input
              type="text"
              placeholder="Scan Barcode (Enter)..."
              value={barcodeSearch}
              onChange={(e) => setBarcodeSearch(e.target.value)}
              onKeyDown={handleBarcodeLookup}
              className="w-full pl-9 pr-3 py-2 text-sm bg-slate-950 border border-indigo-900/60 rounded-lg text-slate-100 placeholder-slate-400 focus:outline-none focus:border-indigo-400"
            />
          </div>

          {/* Category Dropdown */}
          <div className="w-full sm:w-48">
            <select
              value={selectedCategory}
              onChange={(e) => {
                setSelectedCategory(e.target.value);
                setPage(1);
              }}
              className="w-full py-2 px-3 text-sm bg-slate-950 border border-slate-700 rounded-lg text-slate-200 focus:outline-none focus:border-indigo-500"
            >
              <option value="">All Categories</option>
              {categories.map((c) => (
                <option key={c._id} value={c._id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Low Stock Toggle & Refresh */}
        <div className="flex items-center justify-between sm:justify-end gap-3">
          <label className="flex items-center gap-2 text-sm text-amber-300 font-medium cursor-pointer">
            <input
              type="checkbox"
              checked={lowStockOnly}
              onChange={(e) => {
                setLowStockOnly(e.target.checked);
                setPage(1);
              }}
              className="w-4 h-4 accent-amber-500 rounded bg-slate-950 border-slate-700"
            />
            Low Stock Alert Only
          </label>
          <button
            onClick={() => fetchProducts()}
            title="Refresh Catalog"
            className="p-2 text-slate-400 hover:text-slate-200 bg-slate-800 rounded-lg transition"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* Products Data Table */}
      <div className="bg-slate-900 border border-slate-800 rounded-xl overflow-hidden shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm text-slate-300">
            <thead className="bg-slate-800/60 border-b border-slate-800 text-xs font-semibold uppercase text-slate-400 tracking-wider">
              <tr>
                <th className="py-3 px-4">Product Details</th>
                <th className="py-3 px-4">SKU / Barcode</th>
                <th className="py-3 px-4">Category</th>
                <th className="py-3 px-4 text-right">Current Stock</th>
                <th className="py-3 px-4 text-right">Cost Price</th>
                <th className="py-3 px-4 text-right">Selling Price</th>
                <th className="py-3 px-4 text-center">GST %</th>
                <th className="py-3 px-4 text-center">Status</th>
                <th className="py-3 px-4 text-center">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {loading ? (
                <tr>
                  <td colSpan="9" className="py-8 text-center text-slate-400">
                    <RefreshCw className="w-6 h-6 animate-spin mx-auto mb-2 text-indigo-400" />
                    Loading product catalog...
                  </td>
                </tr>
              ) : products.length === 0 ? (
                <tr>
                  <td colSpan="9" className="py-8 text-center text-slate-400">
                    No products found matching the criteria.
                  </td>
                </tr>
              ) : (
                products.map((p) => {
                  const stockNum = parseFloat(p.currentStock?.$numberDecimal || p.currentStock || 0);
                  const minAlertNum = parseFloat(p.minStockAlert?.$numberDecimal || p.minStockAlert || 0);
                  const isLow = stockNum <= minAlertNum;

                  return (
                    <tr key={p._id} className="hover:bg-slate-800/40 transition">
                      <td className="py-3 px-4 font-medium text-slate-100">
                        {p.name}
                        {p.hsnCode && (
                          <span className="block text-xs text-slate-400 font-mono">
                            HSN: {p.hsnCode}
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 font-mono text-xs">
                        <span className="text-indigo-300 font-semibold">{p.sku}</span>
                        {p.barcode && <span className="block text-slate-400">{p.barcode}</span>}
                      </td>
                      <td className="py-3 px-4 text-slate-400">
                        {p.categoryId?.name || 'Uncategorized'}
                      </td>
                      <td className="py-3 px-4 text-right font-medium">
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs font-semibold ${
                            stockNum === 0
                              ? 'bg-rose-950/80 text-rose-300 border border-rose-800'
                              : isLow
                              ? 'bg-amber-950/80 text-amber-300 border border-amber-800'
                              : 'text-slate-200'
                          }`}
                        >
                          {isLow && <AlertTriangle className="w-3 h-3 shrink-0" />}
                          {stockNum.toFixed(3)} {p.unit}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right font-mono text-slate-300">
                        {formatINR(p.purchasePricePaise, true)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono font-semibold text-emerald-400">
                        {formatINR(p.sellingPricePaise, true)}
                      </td>
                      <td className="py-3 px-4 text-center">
                        <span className="px-2 py-0.5 rounded text-xs bg-slate-800 text-slate-300">
                          {p.gstRate}%
                        </span>
                      </td>
                      <td className="py-3 px-4 text-center">
                        <span
                          className={`px-2 py-0.5 rounded-full text-xs font-medium ${
                            p.isActive
                              ? 'bg-emerald-950/80 text-emerald-300 border border-emerald-800'
                              : 'bg-slate-800 text-slate-400'
                          }`}
                        >
                          {p.isActive ? 'Active' : 'Inactive'}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-center">
                        <div className="flex items-center justify-center gap-2">
                          {hasPermission('products:write') && (
                            <button
                              onClick={() => handleOpenEditModal(p)}
                              title="Edit Product"
                              className="p-1.5 text-slate-400 hover:text-indigo-300 hover:bg-slate-800 rounded transition"
                            >
                              <Edit className="w-4 h-4" />
                            </button>
                          )}
                          {hasPermission('products:delete') && (
                            <button
                              onClick={() => handleDeleteProduct(p._id, p.name)}
                              title="Deactivate Product"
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
              Showing Page {meta.page} of {meta.totalPages} ({meta.totalCount} products total)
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

      {/* Add / Edit Product Modal */}
      {showProductModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-xs p-4 overflow-y-auto">
          <div className="bg-slate-900 border border-slate-800 rounded-xl max-w-2xl w-full p-6 shadow-xl relative my-8">
            <div className="flex items-center justify-between pb-4 border-b border-slate-800">
              <h2 className="text-lg font-bold text-slate-100 flex items-center gap-2">
                <Package className="w-5 h-5 text-indigo-400" />
                {editingProduct ? 'Edit Product Details' : 'Register New Product'}
              </h2>
              <button
                disabled={isSubmittingProduct}
                onClick={() => setShowProductModal(false)}
                className="text-slate-400 hover:text-slate-200 disabled:opacity-50"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {modalError && (
              <div className="mt-4 p-3 bg-rose-950/80 border border-rose-800 text-rose-200 text-xs rounded-lg flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
                <span>{modalError}</span>
              </div>
            )}

            <form onSubmit={handleSaveProduct} className="space-y-4 mt-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {editingProduct && (
                  <div className="sm:col-span-2 p-3 bg-indigo-950/40 border border-indigo-800/60 rounded-lg flex items-center gap-3">
                    <Info className="w-5 h-5 text-indigo-400 shrink-0" />
                    <div className="text-xs text-slate-300">
                      <span className="font-semibold text-slate-100">Current Stock Balance:</span>{' '}
                      {Number(editingProduct.currentStock?.$numberDecimal || editingProduct.currentStock || 0).toFixed(3)} {editingProduct.unit}
                      <span className="text-slate-400 block mt-0.5">
                        Stock cannot be modified directly here. Use the <strong>Inventory & Stock Movements</strong> page to record audited adjustments.
                      </span>
                    </div>
                  </div>
                )}

                {/* Product Name */}
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-300 mb-1">
                    Product Title *
                  </label>
                  <input
                    type="text"
                    required
                    value={productForm.name}
                    onChange={(e) => setProductForm({ ...productForm, name: e.target.value })}
                    placeholder="e.g., Amul Taaza Homogenised Toned Milk 1L"
                    className="w-full px-3 py-2 text-sm bg-slate-950 border border-slate-700 rounded-lg text-slate-100 focus:outline-none focus:border-indigo-500"
                  />
                </div>

                {/* SKU */}
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">SKU Code *</label>
                  <input
                    type="text"
                    required
                    value={productForm.sku}
                    onChange={(e) =>
                      setProductForm({ ...productForm, sku: e.target.value.toUpperCase() })
                    }
                    placeholder="e.g., MLK-AML-1L"
                    className="w-full px-3 py-2 text-sm font-mono bg-slate-950 border border-slate-700 rounded-lg text-slate-100 uppercase focus:outline-none focus:border-indigo-500"
                  />
                </div>

                {/* Barcode */}
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">
                    Barcode (EAN / UPC)
                  </label>
                  <input
                    type="text"
                    value={productForm.barcode}
                    onChange={(e) => setProductForm({ ...productForm, barcode: e.target.value })}
                    placeholder="e.g., 8901234567890 (leave empty if none)"
                    className="w-full px-3 py-2 text-sm font-mono bg-slate-950 border border-slate-700 rounded-lg text-slate-100 focus:outline-none focus:border-indigo-500"
                  />
                </div>

                {/* Category */}
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">Category</label>
                  <select
                    value={productForm.categoryId}
                    onChange={(e) => setProductForm({ ...productForm, categoryId: e.target.value })}
                    className="w-full px-3 py-2 text-sm bg-slate-950 border border-slate-700 rounded-lg text-slate-200 focus:outline-none focus:border-indigo-500"
                  >
                    <option value="">-- None / Unassigned --</option>
                    {categories.map((c) => (
                      <option key={c._id} value={c._id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Unit of Measurement */}
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">
                    Unit of Measurement (UOM)
                  </label>
                  <select
                    value={productForm.unit}
                    onChange={(e) => setProductForm({ ...productForm, unit: e.target.value })}
                    className="w-full px-3 py-2 text-sm bg-slate-950 border border-slate-700 rounded-lg text-slate-200 focus:outline-none focus:border-indigo-500"
                  >
                    {UNITS.map((u) => (
                      <option key={u} value={u}>
                        {u}
                      </option>
                    ))}
                  </select>
                </div>

                {/* HSN / SAC Code */}
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">
                    HSN / SAC Code
                  </label>
                  <input
                    type="text"
                    value={productForm.hsnCode}
                    onChange={(e) => setProductForm({ ...productForm, hsnCode: e.target.value })}
                    placeholder="e.g., 0401"
                    className="w-full px-3 py-2 text-sm font-mono bg-slate-950 border border-slate-700 rounded-lg text-slate-100 focus:outline-none focus:border-indigo-500"
                  />
                </div>

                {/* GST Rate */}
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">
                    GST Rate Bracket *
                  </label>
                  <select
                    value={productForm.gstRate}
                    onChange={(e) => setProductForm({ ...productForm, gstRate: e.target.value })}
                    className="w-full px-3 py-2 text-sm bg-slate-950 border border-slate-700 rounded-lg text-slate-200 focus:outline-none focus:border-indigo-500"
                  >
                    {GST_RATES.map((r) => (
                      <option key={r} value={r}>
                        {r}% GST
                      </option>
                    ))}
                  </select>
                </div>

                {/* Purchase Cost (Rupees) */}
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">
                    Purchase Cost Price (₹) *
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    required
                    value={productForm.purchasePriceRupees}
                    onChange={(e) =>
                      setProductForm({ ...productForm, purchasePriceRupees: e.target.value })
                    }
                    placeholder="45.00"
                    className="w-full px-3 py-2 text-sm font-mono bg-slate-950 border border-slate-700 rounded-lg text-slate-100 focus:outline-none focus:border-indigo-500"
                  />
                </div>

                {/* Selling Price (Rupees) */}
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">
                    Selling Retail Price (₹) *
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    required
                    value={productForm.sellingPriceRupees}
                    onChange={(e) =>
                      setProductForm({ ...productForm, sellingPriceRupees: e.target.value })
                    }
                    placeholder="55.00"
                    className="w-full px-3 py-2 text-sm font-mono bg-slate-950 border border-slate-700 rounded-lg text-slate-100 focus:outline-none focus:border-indigo-500"
                  />
                </div>

                {/* Initial Stock (Only for Add) */}
                {!editingProduct && (
                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1">
                      Initial Opening Stock
                    </label>
                    <input
                      type="number"
                      step="0.001"
                      min="0"
                      value={productForm.initialStock}
                      onChange={(e) =>
                        setProductForm({ ...productForm, initialStock: e.target.value })
                      }
                      placeholder="0.000"
                      className="w-full px-3 py-2 text-sm font-mono bg-slate-950 border border-slate-700 rounded-lg text-slate-100 focus:outline-none focus:border-indigo-500"
                    />
                  </div>
                )}

                {/* Minimum Stock Alert */}
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">
                    Min Stock Threshold Alert
                  </label>
                  <input
                    type="number"
                    step="0.001"
                    min="0"
                    value={productForm.minStockAlert}
                    onChange={(e) =>
                      setProductForm({ ...productForm, minStockAlert: e.target.value })
                    }
                    placeholder="5.000"
                    className="w-full px-3 py-2 text-sm font-mono bg-slate-950 border border-slate-700 rounded-lg text-slate-100 focus:outline-none focus:border-indigo-500"
                  />
                </div>
              </div>

              {/* Tax inclusive checkbox */}
              <div className="pt-2">
                <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={productForm.isTaxInclusive}
                    onChange={(e) =>
                      setProductForm({ ...productForm, isTaxInclusive: e.target.checked })
                    }
                    className="w-4 h-4 accent-indigo-600 rounded bg-slate-950 border-slate-700"
                  />
                  Selling price is already inclusive of GST
                </label>
              </div>

              {/* Buttons */}
              <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-800">
                <button
                  type="button"
                  disabled={isSubmittingProduct}
                  onClick={() => setShowProductModal(false)}
                  className="px-4 py-2 text-sm bg-slate-800 hover:bg-slate-700 disabled:opacity-50 text-slate-300 rounded-lg transition"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingProduct}
                  className="flex items-center gap-2 px-5 py-2 text-sm bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 disabled:cursor-not-allowed text-white font-medium rounded-lg shadow-sm transition"
                >
                  {isSubmittingProduct ? (
                    <>
                      <RefreshCw className="w-4 h-4 animate-spin" />
                      <span>{editingProduct ? 'Updating...' : 'Registering...'}</span>
                    </>
                  ) : (
                    <span>{editingProduct ? 'Update Product' : 'Register Product'}</span>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Category Management Drawer Modal */}
      {showCategoryModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-xs p-4">
          <div className="bg-slate-900 border border-slate-800 rounded-xl max-w-lg w-full p-6 shadow-xl relative">
            <div className="flex items-center justify-between pb-3 border-b border-slate-800">
              <h2 className="text-lg font-bold text-slate-100 flex items-center gap-2">
                <FolderTree className="w-5 h-5 text-emerald-400" />
                Category Directory
              </h2>
              <button
                disabled={isSubmittingCategory}
                onClick={() => setShowCategoryModal(false)}
                className="text-slate-400 hover:text-slate-200 disabled:opacity-50"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Add Category Form */}
            <form onSubmit={handleAddCategory} className="my-4 space-y-3">
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">
                  New Category Name *
                </label>
                <input
                  type="text"
                  required
                  value={newCategoryName}
                  onChange={(e) => setNewCategoryName(e.target.value)}
                  placeholder="e.g., Staples, Confectionery, Dairy"
                  className="w-full px-3 py-2 text-sm bg-slate-950 border border-slate-700 rounded-lg text-slate-100 focus:outline-none focus:border-emerald-500"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">
                  Description (Optional)
                </label>
                <input
                  type="text"
                  value={newCategoryDesc}
                  onChange={(e) => setNewCategoryDesc(e.target.value)}
                  placeholder="Short description"
                  className="w-full px-3 py-2 text-sm bg-slate-950 border border-slate-700 rounded-lg text-slate-100 focus:outline-none focus:border-emerald-500"
                />
              </div>
              <button
                type="submit"
                disabled={isSubmittingCategory}
                className="w-full py-2 flex items-center justify-center gap-2 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-medium text-sm rounded-lg transition"
              >
                {isSubmittingCategory ? (
                  <>
                    <RefreshCw className="w-4 h-4 animate-spin" />
                    <span>Creating Category...</span>
                  </>
                ) : (
                  <span>Create Category</span>
                )}
              </button>
            </form>

            {/* Category Listing */}
            <div className="mt-4 border-t border-slate-800 pt-3 max-h-60 overflow-y-auto">
              <h3 className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2">
                Existing Store Categories ({categories.length})
              </h3>
              {categories.length === 0 ? (
                <p className="text-xs text-slate-500 text-center py-4">No categories created yet.</p>
              ) : (
                <div className="space-y-2">
                  {categories.map((cat) => (
                    <div
                      key={cat._id}
                      className="flex items-center justify-between p-2.5 bg-slate-950/60 rounded-lg border border-slate-800/80"
                    >
                      <div>
                        <p className="text-sm font-medium text-slate-200">{cat.name}</p>
                        {cat.description && (
                          <p className="text-xs text-slate-400">{cat.description}</p>
                        )}
                      </div>
                      <span className="text-xs px-2 py-0.5 rounded bg-slate-800 text-slate-400 font-mono">
                        {cat.isActive ? 'Active' : 'Inactive'}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
