import { asyncHandler } from '../utils/asyncHandler.js';
import { ApiResponse } from '../utils/ApiResponse.js';
import * as procurementService from '../services/procurement.service.js';

export const processGoodsReceipt = asyncHandler(async (req, res) => {
  const receipt = await procurementService.processGoodsReceipt({
    businessId: req.businessId,
    userId: req.user.id,
    ...req.body,
  });
  return ApiResponse.created(res, receipt, 'Goods Receipt processed and inventory updated successfully');
});

export const getGoodsReceipts = asyncHandler(async (req, res) => {
  const result = await procurementService.getGoodsReceipts(req.businessId, req.query);
  return ApiResponse.success(res, result.receipts, 'Goods Receipts retrieved successfully', 200, result.meta);
});

export const getGoodsReceiptById = asyncHandler(async (req, res) => {
  const receipt = await procurementService.getGoodsReceiptById(req.businessId, req.params.id);
  return ApiResponse.success(res, receipt, 'Goods Receipt details fetched');
});
