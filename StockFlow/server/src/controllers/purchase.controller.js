import { asyncHandler } from '../utils/asyncHandler.js';
import { ApiResponse } from '../utils/ApiResponse.js';
import * as procurementService from '../services/procurement.service.js';

export const createPurchaseOrder = asyncHandler(async (req, res) => {
  const po = await procurementService.createPurchaseOrder({
    businessId: req.businessId,
    userId: req.user.id,
    ...req.body,
  });
  return ApiResponse.created(res, po, 'Purchase Order created successfully');
});

export const getPurchaseOrders = asyncHandler(async (req, res) => {
  const result = await procurementService.getPurchaseOrders(req.businessId, req.query);
  return ApiResponse.success(res, result.orders, 'Purchase Orders retrieved successfully', 200, result.meta);
});

export const getPurchaseOrderById = asyncHandler(async (req, res) => {
  const po = await procurementService.getPurchaseOrderById(req.businessId, req.params.id);
  return ApiResponse.success(res, po, 'Purchase Order details fetched');
});
