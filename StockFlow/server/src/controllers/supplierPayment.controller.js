import { asyncHandler } from '../utils/asyncHandler.js';
import { ApiResponse } from '../utils/ApiResponse.js';
import * as procurementService from '../services/procurement.service.js';

export const recordSupplierPayment = asyncHandler(async (req, res) => {
  const payment = await procurementService.recordSupplierPayment({
    businessId: req.businessId,
    userId: req.user.id,
    ...req.body,
  });
  return ApiResponse.created(res, payment, 'Supplier payment recorded successfully');
});

export const getSupplierPayments = asyncHandler(async (req, res) => {
  const result = await procurementService.getSupplierPayments(req.businessId, req.query);
  return ApiResponse.success(res, result.payments, 'Supplier payments retrieved successfully', 200, result.meta);
});
