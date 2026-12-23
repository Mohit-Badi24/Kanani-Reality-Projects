import { asyncHandler } from '../utils/asyncHandler.js';
import { ApiResponse } from '../utils/ApiResponse.js';
import * as paymentService from '../services/payment.service.js';

export const recordPayment = asyncHandler(async (req, res) => {
  const result = await paymentService.recordPayment({
    businessId: req.businessId,
    userId: req.user.id,
    ...req.body,
  });

  return ApiResponse.created(res, result, 'Payment recorded successfully');
});

export const recordRefund = asyncHandler(async (req, res) => {
  const result = await paymentService.recordRefund({
    businessId: req.businessId,
    userId: req.user.id,
    ...req.body,
  });

  return ApiResponse.created(res, result, 'Refund issued and ledger updated successfully');
});

export const getPayments = asyncHandler(async (req, res) => {
  const result = await paymentService.getPayments(req.businessId, req.query);
  return ApiResponse.success(res, result.payments, 'Payments fetched successfully', 200, result.meta);
});
