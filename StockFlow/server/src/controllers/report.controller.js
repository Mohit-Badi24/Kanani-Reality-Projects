import { asyncHandler } from '../utils/asyncHandler.js';
import { ApiResponse } from '../utils/ApiResponse.js';
import * as reportService from '../services/report.service.js';

export const getSalesSummary = asyncHandler(async (req, res) => {
  const summary = await reportService.getSalesSummary({
    businessId: req.businessId,
    startDate: req.query.startDate,
    endDate: req.query.endDate,
  });
  return ApiResponse.success(res, summary, 'Sales summary generated');
});

export const getSalesTrend = asyncHandler(async (req, res) => {
  const trend = await reportService.getSalesTrend({
    businessId: req.businessId,
    startDate: req.query.startDate,
    endDate: req.query.endDate,
    interval: req.query.interval || 'day',
  });
  return ApiResponse.success(res, trend, 'Sales trend report generated');
});

export const getTopSelling = asyncHandler(async (req, res) => {
  const topProducts = await reportService.getTopSellingProducts({
    businessId: req.businessId,
    limit: req.query.limit || 5,
    startDate: req.query.startDate,
    endDate: req.query.endDate,
  });
  return ApiResponse.success(res, topProducts, 'Top-selling products retrieved');
});

export const getProfitReport = asyncHandler(async (req, res) => {
  const profit = await reportService.getProfitReport({
    businessId: req.businessId,
    startDate: req.query.startDate,
    endDate: req.query.endDate,
  });
  return ApiResponse.success(res, profit, 'Profit & COGS report generated');
});

export const getStockValuation = asyncHandler(async (req, res) => {
  const valuation = await reportService.getStockValuation({
    businessId: req.businessId,
  });
  return ApiResponse.success(res, valuation, 'Inventory stock valuation generated');
});

export const getLowStockReport = asyncHandler(async (req, res) => {
  const lowStock = await reportService.getLowStockProducts({
    businessId: req.businessId,
  });
  return ApiResponse.success(res, lowStock, 'Low stock products retrieved');
});

export const exportSalesCSV = asyncHandler(async (req, res) => {
  const csvData = await reportService.exportInvoicesCSV({
    businessId: req.businessId,
    startDate: req.query.startDate,
    endDate: req.query.endDate,
  });

  const filename = `StockFlow_Sales_${new Date().toISOString().split('T')[0]}.csv`;
  res.setHeader('Content-Type', 'text/csv');
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  return res.status(200).send(csvData);
});
