import { asyncHandler } from '../utils/asyncHandler.js';
import { ApiResponse } from '../utils/ApiResponse.js';
import * as returnService from '../services/return.service.js';

export const processSalesReturn = asyncHandler(async (req, res) => {
  const result = await returnService.processSalesReturn({
    businessId: req.businessId,
    userId: req.user.id,
    ...req.body,
  });

  return ApiResponse.created(res, result, 'Sales return processed and stock replenished successfully');
});

export const getSalesReturns = asyncHandler(async (req, res) => {
  const result = await returnService.getSalesReturns(req.businessId, req.query);
  return ApiResponse.success(res, result.returns, 'Sales returns fetched successfully', 200, result.meta);
});

export const getSalesReturnById = asyncHandler(async (req, res) => {
  const salesReturn = await returnService.getSalesReturnById(req.businessId, req.params.id);
  return ApiResponse.success(res, salesReturn, 'Sales return details fetched successfully');
});
