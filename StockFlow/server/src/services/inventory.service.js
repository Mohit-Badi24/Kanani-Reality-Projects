import mongoose from 'mongoose';
import { Product } from '../models/Product.js';
import { StockMovement } from '../models/StockMovement.js';
import { ApiError } from '../utils/ApiError.js';
import { runInTransaction } from '../utils/transaction.js';

const toObjectId = (id) => new mongoose.Types.ObjectId(id);

export const getInventorySummary = async (businessId) => {
  const result = await Product.aggregate([
    { $match: { businessId: toObjectId(businessId), isActive: true } },
    {
      $project: {
        currentStockNum: { $toDouble: '$currentStock' },
        minStockAlertNum: { $toDouble: '$minStockAlert' },
        costValuationPaise: {
          $multiply: ['$purchasePricePaise', { $toDouble: '$currentStock' }],
        },
        retailValuationPaise: {
          $multiply: ['$sellingPricePaise', { $toDouble: '$currentStock' }],
        },
      },
    },
    {
      $project: {
        costValuationPaise: 1,
        retailValuationPaise: 1,
        isOutOfStock: { $cond: [{ $lte: ['$currentStockNum', 0] }, 1, 0] },
        isLowStock: {
          $cond: [
            {
              $and: [
                { $gt: ['$currentStockNum', 0] },
                { $lte: ['$currentStockNum', '$minStockAlertNum'] },
              ],
            },
            1,
            0,
          ],
        },
      },
    },
    {
      $group: {
        _id: null,
        totalProductsCount: { $sum: 1 },
        outOfStockCount: { $sum: '$isOutOfStock' },
        lowStockCount: { $sum: '$isLowStock' },
        totalCostValuationPaise: { $sum: '$costValuationPaise' },
        totalRetailValuationPaise: { $sum: '$retailValuationPaise' },
      },
    },
    {
      $project: {
        _id: 0,
        totalProductsCount: 1,
        outOfStockCount: 1,
        lowStockCount: 1,
        totalCostValuationPaise: { $round: ['$totalCostValuationPaise', 0] },
        totalRetailValuationPaise: { $round: ['$totalRetailValuationPaise', 0] },
        unrealizedProfitPaise: {
          $subtract: [
            { $round: ['$totalRetailValuationPaise', 0] },
            { $round: ['$totalCostValuationPaise', 0] },
          ],
        },
      },
    },
  ]);

  return (
    result[0] || {
      totalProductsCount: 0,
      outOfStockCount: 0,
      lowStockCount: 0,
      totalCostValuationPaise: 0,
      totalRetailValuationPaise: 0,
      unrealizedProfitPaise: 0,
    }
  );
};

export const getStockMovements = async (businessId, query = {}) => {
  const page = Math.max(1, parseInt(query.page, 10) || 1);
  const limit = Math.min(100, Math.max(1, parseInt(query.limit, 10) || 20));
  const skip = (page - 1) * limit;

  const filter = { businessId };
  if (query.productId) {
    filter.productId = query.productId;
  }
  if (query.type) {
    filter.type = query.type;
  }
  if (query.startDate || query.endDate) {
    filter.createdAt = {};
    if (query.startDate) filter.createdAt.$gte = new Date(query.startDate);
    if (query.endDate) filter.createdAt.$lte = new Date(query.endDate);
  }

  const [movements, totalCount] = await Promise.all([
    StockMovement.find(filter)
      .populate('productId', 'name sku unit currentStock')
      .populate('performedBy', 'name email')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    StockMovement.countDocuments(filter),
  ]);

  return {
    movements,
    meta: {
      page,
      limit,
      totalCount,
      totalPages: Math.ceil(totalCount / limit),
    },
  };
};

export const adjustStock = async ({
  businessId,
  userId,
  productId,
  adjustmentType,
  quantity,
  reason,
}) => {
  return await runInTransaction(async (session) => {
    const product = await Product.findOne({ _id: productId, businessId }).session(session);
    if (!product) {
      throw ApiError.notFound('Product not found in this store');
    }

    const inputQty = Number(Number(quantity).toFixed(3));
    if (isNaN(inputQty)) {
      throw ApiError.badRequest('Invalid quantity value');
    }

    let updatedProduct;
    let deltaDecimal;

    switch (adjustmentType) {
      case 'INCREASE': {
        if (inputQty <= 0) {
          throw ApiError.badRequest('Increase quantity must be greater than zero');
        }
        const incDecimal = mongoose.Types.Decimal128.fromString(inputQty.toFixed(3));
        deltaDecimal = incDecimal;

        // Atomic increment directly on database document
        updatedProduct = await Product.findOneAndUpdate(
          { _id: productId, businessId },
          { $inc: { currentStock: incDecimal } },
          { new: true, session }
        );
        break;
      }

      case 'DECREASE': {
        if (inputQty <= 0) {
          throw ApiError.badRequest('Decrease quantity must be greater than zero');
        }
        const decDecimal = mongoose.Types.Decimal128.fromString((-inputQty).toFixed(3));
        const requiredStockDecimal = mongoose.Types.Decimal128.fromString(inputQty.toFixed(3));
        deltaDecimal = decDecimal;

        // Atomic conditional decrement: query enforces currentStock >= requiredStock
        updatedProduct = await Product.findOneAndUpdate(
          {
            _id: productId,
            businessId,
            currentStock: { $gte: requiredStockDecimal },
          },
          { $inc: { currentStock: decDecimal } },
          { new: true, session }
        );

        if (!updatedProduct) {
          const fresh = await Product.findOne({ _id: productId, businessId }).session(session);
          const current = fresh ? Number(fresh.currentStock.toString()) : 0;
          throw ApiError.badRequest(
            `Insufficient stock for decrease adjustment. Current stock is ${current.toFixed(3)}, requested decrease is ${inputQty.toFixed(3)}`
          );
        }
        break;
      }

      case 'SET': {
        if (inputQty < 0) {
          throw ApiError.badRequest('Physical count adjustment quantity cannot be negative');
        }
        const preReadStock = product.currentStock;
        const setDecimal = mongoose.Types.Decimal128.fromString(inputQty.toFixed(3));
        const deltaNumber = Number((inputQty - Number(preReadStock.toString())).toFixed(3));
        deltaDecimal = mongoose.Types.Decimal128.fromString(deltaNumber.toFixed(3));

        // Optimistic concurrency protection: ensures no concurrent sales or receipts modified stock
        updatedProduct = await Product.findOneAndUpdate(
          {
            _id: productId,
            businessId,
            currentStock: preReadStock,
          },
          { $set: { currentStock: setDecimal } },
          { new: true, session }
        );

        if (!updatedProduct) {
          throw ApiError.conflict(
            'Stock was modified concurrently by another transaction. Please reload current stock and re-verify the physical count.'
          );
        }
        break;
      }

      default:
        throw ApiError.badRequest(`Unsupported adjustment type: ${adjustmentType}`);
    }

    const movement = await StockMovement.create(
      [
        {
          businessId,
          productId,
          type: 'ADJUSTMENT',
          quantityDelta: deltaDecimal,
          balanceAfter: updatedProduct.currentStock,
          referenceModel: null,
          referenceId: null,
          reason: reason ? reason.trim() : 'Stock count adjustment',
          performedBy: userId,
        },
      ],
      { session }
    );

    return {
      product: updatedProduct,
      movement: movement[0],
    };
  });
};
