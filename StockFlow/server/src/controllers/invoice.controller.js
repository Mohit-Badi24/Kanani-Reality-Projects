import { asyncHandler } from '../utils/asyncHandler.js';
import { ApiResponse } from '../utils/ApiResponse.js';
import * as billingService from '../services/billing.service.js';

export const createInvoice = asyncHandler(async (req, res) => {
  const result = await billingService.createInvoice({
    businessId: req.businessId,
    userId: req.user.id,
    ...req.body,
  });

  return ApiResponse.created(res, result, 'Invoice generated and stock updated successfully');
});

export const getInvoices = asyncHandler(async (req, res) => {
  const result = await billingService.getInvoices(req.businessId, req.query);
  return ApiResponse.success(res, result.invoices, 'Invoices fetched successfully', 200, result.meta);
});

export const getInvoiceById = asyncHandler(async (req, res) => {
  const invoice = await billingService.getInvoiceById(req.businessId, req.params.id);
  return ApiResponse.success(res, invoice, 'Invoice retrieved successfully');
});
