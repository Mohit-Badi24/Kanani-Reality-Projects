import { asyncHandler } from '../utils/asyncHandler.js';
import { ApiResponse } from '../utils/ApiResponse.js';
import * as inventoryService from '../services/inventory.service.js';

export const getInventorySummary = asyncHandler(async (req, res) => {
  const summary = await inventoryService.getInventorySummary(req.businessId);
  return ApiResponse.success(res, summary, 'Inventory summary retrieved successfully');
});

export const getStockMovements = asyncHandler(async (req, res) => {
  const result = await inventoryService.getStockMovements(req.businessId, req.query);
  return ApiResponse.success(res, result.movements, 'Stock movements retrieved successfully', 200, result.meta);
});

export const adjustStock = asyncHandler(async (req, res) => {
  const result = await inventoryService.adjustStock({
    businessId: req.businessId,
    userId: req.user.id,
    ...req.body,
  });
  return ApiResponse.success(res, result, 'Stock adjusted and ledger recorded successfully');
});
