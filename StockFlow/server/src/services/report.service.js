import mongoose from 'mongoose';
import { Invoice } from '../models/Invoice.js';
import { Product } from '../models/Product.js';

const toObjectId = (id) => new mongoose.Types.ObjectId(id);

/**
 * High-Level Sales & Turnover Summary
 */
export const getSalesSummary = async ({ businessId, startDate, endDate }) => {
  const matchFilter = {
    businessId: toObjectId(businessId),
    status: 'COMPLETED',
  };

  if (startDate || endDate) {
    matchFilter.createdAt = {};
    if (startDate) matchFilter.createdAt.$gte = new Date(startDate);
    if (endDate) matchFilter.createdAt.$lte = new Date(endDate);
  }

  const result = await Invoice.aggregate([
    { $match: matchFilter },
    {
      $group: {
        _id: null,
        totalRevenuePaise: { $sum: '$grandTotalPaise' },
        totalTaxablePaise: { $sum: '$totalTaxableValuePaise' },
        totalTaxPaise: { $sum: '$totalTaxPaise' },
        totalCgstPaise: { $sum: '$totalCgstAmountPaise' },
        totalSgstPaise: { $sum: '$totalSgstAmountPaise' },
        totalIgstPaise: { $sum: '$totalIgstAmountPaise' },
        invoicesCount: { $sum: 1 },
      },
    },
  ]);

  return (
    result[0] || {
      totalRevenuePaise: 0,
      totalTaxablePaise: 0,
      totalTaxPaise: 0,
      totalCgstPaise: 0,
      totalSgstPaise: 0,
      totalIgstPaise: 0,
      invoicesCount: 0,
    }
  );
};

/**
 * Time-Series Sales Trend (Daily or Monthly aggregation)
 */
export const getSalesTrend = async ({ businessId, startDate, endDate, interval = 'day' }) => {
  const matchFilter = {
    businessId: toObjectId(businessId),
    status: 'COMPLETED',
  };

  if (startDate || endDate) {
    matchFilter.createdAt = {};
    if (startDate) matchFilter.createdAt.$gte = new Date(startDate);
    if (endDate) matchFilter.createdAt.$lte = new Date(endDate);
  }

  const dateFormat = interval === 'month' ? '%Y-%m' : '%Y-%m-%d';

  return await Invoice.aggregate([
    { $match: matchFilter },
    {
      $group: {
        _id: { $dateToString: { format: dateFormat, date: '$createdAt' } },
        revenuePaise: { $sum: '$grandTotalPaise' },
        taxPaise: { $sum: '$totalTaxPaise' },
        invoicesCount: { $sum: 1 },
      },
    },
    { $sort: { _id: 1 } },
    {
      $project: {
        _id: 0,
        period: '$_id',
        revenuePaise: 1,
        taxPaise: 1,
        invoicesCount: 1,
      },
    },
  ]);
};

/**
 * Top Selling Products Leaderboard
 */
export const getTopSellingProducts = async ({ businessId, limit = 5, startDate, endDate }) => {
  const matchFilter = {
    businessId: toObjectId(businessId),
    status: 'COMPLETED',
  };

  if (startDate || endDate) {
    matchFilter.createdAt = {};
    if (startDate) matchFilter.createdAt.$gte = new Date(startDate);
    if (endDate) matchFilter.createdAt.$lte = new Date(endDate);
  }

  return await Invoice.aggregate([
    { $match: matchFilter },
    { $unwind: '$items' },
    {
      $group: {
        _id: '$items.productId',
        name: { $first: '$items.nameSnapshot' },
        sku: { $first: '$items.skuSnapshot' },
        unit: { $first: '$items.unitSnapshot' },
        totalUnitsSold: { $sum: '$items.quantity' },
        totalRevenuePaise: { $sum: '$items.lineTotalPaise' },
      },
    },
    { $sort: { totalRevenuePaise: -1 } },
    { $limit: parseInt(limit) },
  ]);
};

/**
 * Profitability & Cost of Goods Sold (COGS) Report
 * Compares actual sale line totals with snapshotted historical purchase costs
 */
export const getProfitReport = async ({ businessId, startDate, endDate }) => {
  const matchFilter = {
    businessId: toObjectId(businessId),
    status: 'COMPLETED',
  };

  if (startDate || endDate) {
    matchFilter.createdAt = {};
    if (startDate) matchFilter.createdAt.$gte = new Date(startDate);
    if (endDate) matchFilter.createdAt.$lte = new Date(endDate);
  }

  const result = await Invoice.aggregate([
    { $match: matchFilter },
    { $unwind: '$items' },
    {
      $project: {
        revenuePaise: '$items.taxableValuePaise',
        // Multiply quantity by purchaseCostPaise
        cogsPaise: {
          $multiply: [
            '$items.purchaseCostPaise',
            { $toDouble: '$items.quantity' },
          ],
        },
      },
    },
    {
      $group: {
        _id: null,
        totalRevenuePaise: { $sum: '$revenuePaise' },
        totalCogsPaise: { $sum: '$cogsPaise' },
      },
    },
    {
      $project: {
        _id: 0,
        totalRevenuePaise: 1,
        totalCogsPaise: { $round: ['$totalCogsPaise', 0] },
        grossProfitPaise: {
          $subtract: ['$totalRevenuePaise', { $round: ['$totalCogsPaise', 0] }],
        },
        profitMarginPercent: {
          $cond: [
            { $eq: ['$totalRevenuePaise', 0] },
            0,
            {
              $round: [
                {
                  $multiply: [
                    {
                      $divide: [
                        { $subtract: ['$totalRevenuePaise', { $round: ['$totalCogsPaise', 0] }] },
                        '$totalRevenuePaise',
                      ],
                    },
                    100,
                  ],
                },
                2,
              ],
            },
          ],
        },
      },
    },
  ]);

  return (
    result[0] || {
      totalRevenuePaise: 0,
      totalCogsPaise: 0,
      grossProfitPaise: 0,
      profitMarginPercent: 0,
    }
  );
};

/**
 * Real-Time Stock Valuation (Inventory asset value at cost vs retail)
 */
export const getStockValuation = async ({ businessId }) => {
  const result = await Product.aggregate([
    { $match: { businessId: toObjectId(businessId), isActive: true } },
    {
      $project: {
        costValuationPaise: {
          $multiply: ['$purchasePricePaise', { $toDouble: '$currentStock' }],
        },
        retailValuationPaise: {
          $multiply: ['$sellingPricePaise', { $toDouble: '$currentStock' }],
        },
        isOutOfStock: {
          $cond: [{ $lte: [{ $toDouble: '$currentStock' }, 0] }, 1, 0],
        },
      },
    },
    {
      $group: {
        _id: null,
        totalProductsCount: { $sum: 1 },
        outOfStockCount: { $sum: '$isOutOfStock' },
        totalCostValuationPaise: { $sum: '$costValuationPaise' },
        totalRetailValuationPaise: { $sum: '$retailValuationPaise' },
      },
    },
    {
      $project: {
        _id: 0,
        totalProductsCount: 1,
        outOfStockCount: 1,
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
      totalCostValuationPaise: 0,
      totalRetailValuationPaise: 0,
      unrealizedProfitPaise: 0,
    }
  );
};

/**
 * Low Stock SKU Audit
 */
export const getLowStockProducts = async ({ businessId }) => {
  return await Product.aggregate([
    {
      $match: {
        businessId: toObjectId(businessId),
        isActive: true,
        $expr: {
          $lte: [{ $toDouble: '$currentStock' }, { $toDouble: '$minStockAlert' }],
        },
      },
    },
    {
      $project: {
        name: 1,
        sku: 1,
        unit: 1,
        currentStock: 1,
        minStockAlert: 1,
        sellingPricePaise: 1,
      },
    },
    { $sort: { currentStock: 1 } },
  ]);
};

/**
 * Export Invoices as RFC-4180 Compliant CSV String
 */
export const exportInvoicesCSV = async ({ businessId, startDate, endDate }) => {
  const matchFilter = {
    businessId: toObjectId(businessId),
    status: 'COMPLETED',
  };

  if (startDate || endDate) {
    matchFilter.createdAt = {};
    if (startDate) matchFilter.createdAt.$gte = new Date(startDate);
    if (endDate) matchFilter.createdAt.$lte = new Date(endDate);
  }

  const invoices = await Invoice.find(matchFilter).sort({ createdAt: -1 }).lean();

  const headers = [
    'Invoice Number',
    'Date',
    'Customer Name',
    'Customer Phone',
    'Customer GSTIN',
    'Taxable Base (INR)',
    'CGST (INR)',
    'SGST (INR)',
    'IGST (INR)',
    'Total Tax (INR)',
    'Round Off (INR)',
    'Grand Total (INR)',
    'Paid (INR)',
    'Payment Status',
  ];

  const escapeCSV = (val) => {
    const str = String(val ?? '');
    if (str.includes(',') || str.includes('"') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };

  const rows = invoices.map((inv) => [
    inv.invoiceNumber,
    new Date(inv.createdAt).toISOString().split('T')[0],
    inv.customerSnapshot?.name || 'Walk-in',
    inv.customerSnapshot?.phone || '',
    inv.customerSnapshot?.gstin || '',
    (inv.totalTaxableValuePaise / 100).toFixed(2),
    (inv.totalCgstAmountPaise / 100).toFixed(2),
    (inv.totalSgstAmountPaise / 100).toFixed(2),
    (inv.totalIgstAmountPaise / 100).toFixed(2),
    (inv.totalTaxPaise / 100).toFixed(2),
    (inv.roundOffPaise / 100).toFixed(2),
    (inv.grandTotalPaise / 100).toFixed(2),
    (inv.paidAmountPaise / 100).toFixed(2),
    inv.paymentStatus,
  ]);

  return [headers.map(escapeCSV).join(','), ...rows.map((r) => r.map(escapeCSV).join(','))].join('\n');
};
