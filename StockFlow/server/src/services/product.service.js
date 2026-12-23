import mongoose from 'mongoose';
import { Product } from '../models/Product.js';
import { Category } from '../models/Category.js';
import { StockMovement } from '../models/StockMovement.js';
import { ApiError } from '../utils/ApiError.js';
import { runInTransaction } from '../utils/transaction.js';
import { escapeRegex } from '../utils/regex.js';

export const createProduct = async ({
  businessId,
  userId,
  name,
  sku,
  barcode,
  hsnCode,
  categoryId,
  unit = 'PCS',
  purchasePricePaise,
  sellingPricePaise,
  isTaxInclusive = false,
  gstRate,
  initialStock = 0,
  minStockAlert = 5,
}) => {
  // 1. Check duplicate SKU per store
  const existingSku = await Product.findOne({ businessId, sku: sku.toUpperCase() });
  if (existingSku) {
    throw ApiError.conflict(`Product with SKU '${sku.toUpperCase()}' already exists in this store`);
  }

  // 2. Normalize and check duplicate Barcode if provided
  const normalizedBarcode = (barcode && typeof barcode === 'string' && barcode.trim().length > 0)
    ? barcode.trim()
    : null;

  if (normalizedBarcode) {
    const existingBarcode = await Product.findOne({ businessId, barcode: normalizedBarcode });
    if (existingBarcode) {
      throw ApiError.conflict(`Product with barcode '${normalizedBarcode}' already exists in this store`);
    }
  }

  // 3. Verify category belongs to authenticated business and is active if provided
  const normalizedCategoryId = (categoryId && typeof categoryId === 'string' && categoryId.trim().length > 0)
    ? categoryId.trim()
    : null;

  if (normalizedCategoryId) {
    const category = await Category.findOne({
      _id: normalizedCategoryId,
      businessId,
      isActive: true,
    });
    if (!category) {
      throw ApiError.badRequest('Specified category does not exist or is inactive in this store');
    }
  }

  const stockDecimal = mongoose.Types.Decimal128.fromString(Number(initialStock).toFixed(3));
  const minAlertDecimal = mongoose.Types.Decimal128.fromString(Number(minStockAlert).toFixed(3));

  // If initial stock is positive, create product and initial movement inside transaction
  if (initialStock > 0) {
    return await runInTransaction(async (session) => {
      const product = new Product({
        businessId,
        categoryId: normalizedCategoryId,
        name: name.trim(),
        sku: sku.toUpperCase(),
        barcode: normalizedBarcode,
        hsnCode: hsnCode ? hsnCode.trim() : undefined,
        unit,
        purchasePricePaise,
        sellingPricePaise,
        isTaxInclusive,
        gstRate,
        currentStock: stockDecimal,
        minStockAlert: minAlertDecimal,
      });

      await product.save({ session });

      await StockMovement.create(
        [
          {
            businessId,
            productId: product._id,
            type: 'INITIAL',
            quantityDelta: stockDecimal,
            balanceAfter: stockDecimal,
            referenceModel: null,
            referenceId: null,
            reason: 'Initial stock intake upon product registration',
            performedBy: userId,
          },
        ],
        { session }
      );

      return product;
    });
  }

  // Initial stock 0: create directly
  const product = new Product({
    businessId,
    categoryId: normalizedCategoryId,
    name: name.trim(),
    sku: sku.toUpperCase(),
    barcode: normalizedBarcode,
    hsnCode: hsnCode ? hsnCode.trim() : undefined,
    unit,
    purchasePricePaise,
    sellingPricePaise,
    isTaxInclusive,
    gstRate,
    currentStock: stockDecimal,
    minStockAlert: minAlertDecimal,
  });

  return await product.save();
};

export const getProducts = async (businessId, query = {}) => {
  const page = Math.max(1, parseInt(query.page, 10) || 1);
  const limit = Math.min(100, Math.max(1, parseInt(query.limit, 10) || 20));
  const skip = (page - 1) * limit;

  const filter = { businessId };

  if (query.isActive !== undefined) {
    filter.isActive = query.isActive === 'true' || query.isActive === true;
  } else {
    filter.isActive = true; // default active products
  }

  if (query.categoryId) {
    filter.categoryId = query.categoryId;
  }

  if (query.unit) {
    filter.unit = query.unit;
  }

  if (query.search) {
    const s = escapeRegex(query.search);
    filter.$or = [
      { name: { $regex: s, $options: 'i' } },
      { sku: { $regex: s, $options: 'i' } },
      { barcode: { $regex: s, $options: 'i' } },
      { hsnCode: { $regex: s, $options: 'i' } },
    ];
  }

  if (query.lowStock === 'true' || query.lowStock === true) {
    filter.$expr = {
      $lte: [{ $toDouble: '$currentStock' }, { $toDouble: '$minStockAlert' }],
    };
  }

  // Allowlist sort fields to prevent unexpected query behavior
  const ALLOWED_SORT_FIELDS = ['name', 'sku', 'sellingPricePaise', 'purchasePricePaise', 'currentStock', 'createdAt'];
  const sort = {};
  if (query.sortBy && ALLOWED_SORT_FIELDS.includes(query.sortBy)) {
    const order = query.order === 'desc' ? -1 : 1;
    sort[query.sortBy] = order;
  } else {
    sort.name = 1;
  }

  const [products, totalCount] = await Promise.all([
    Product.find(filter)
      .populate('categoryId', 'name')
      .sort(sort)
      .skip(skip)
      .limit(limit)
      .lean(),
    Product.countDocuments(filter),
  ]);

  return {
    products,
    meta: {
      page,
      limit,
      totalCount,
      totalPages: Math.ceil(totalCount / limit),
    },
  };
};

export const getProductById = async (businessId, productId) => {
  const product = await Product.findOne({ _id: productId, businessId })
    .populate('categoryId', 'name')
    .lean();

  if (!product) {
    throw ApiError.notFound('Product not found');
  }

  return product;
};

export const updateProduct = async (businessId, productId, updateData) => {
  // Prevent changing currentStock through regular product edit (must use inventory adjustment ledger!)
  if ('currentStock' in updateData) {
    delete updateData.currentStock;
  }

  // Check duplicate SKU if changed
  if (updateData.sku) {
    const existingSku = await Product.findOne({
      _id: { $ne: productId },
      businessId,
      sku: updateData.sku.toUpperCase(),
    });
    if (existingSku) {
      throw ApiError.conflict(`Another product with SKU '${updateData.sku.toUpperCase()}' already exists`);
    }
    updateData.sku = updateData.sku.toUpperCase();
  }

  // Normalize and check duplicate barcode if changed
  if (updateData.barcode !== undefined) {
    const normalizedBarcode = (updateData.barcode && typeof updateData.barcode === 'string' && updateData.barcode.trim().length > 0)
      ? updateData.barcode.trim()
      : null;

    if (normalizedBarcode) {
      const existingBarcode = await Product.findOne({
        _id: { $ne: productId },
        businessId,
        barcode: normalizedBarcode,
      });
      if (existingBarcode) {
        throw ApiError.conflict(`Another product with barcode '${normalizedBarcode}' already exists`);
      }
    }
    updateData.barcode = normalizedBarcode;
  }

  // Verify and allow unassigning categoryId
  if (updateData.categoryId !== undefined) {
    if (!updateData.categoryId || updateData.categoryId === '') {
      updateData.categoryId = null; // Unassign category
    } else {
      const category = await Category.findOne({
        _id: updateData.categoryId,
        businessId,
        isActive: true,
      });
      if (!category) {
        throw ApiError.badRequest('Specified category does not exist or is inactive in this store');
      }
    }
  }

  // Convert minStockAlert to Decimal128 if provided
  if (updateData.minStockAlert !== undefined) {
    updateData.minStockAlert = mongoose.Types.Decimal128.fromString(
      Number(updateData.minStockAlert).toFixed(3)
    );
  }

  const product = await Product.findOneAndUpdate(
    { _id: productId, businessId },
    { $set: updateData },
    { new: true, runValidators: true }
  ).populate('categoryId', 'name');

  if (!product) {
    throw ApiError.notFound('Product not found');
  }

  return product;
};

export const deleteProduct = async (businessId, productId) => {
  const product = await Product.findOneAndUpdate(
    { _id: productId, businessId },
    { $set: { isActive: false } },
    { new: true }
  );

  if (!product) {
    throw ApiError.notFound('Product not found');
  }

  return product;
};
