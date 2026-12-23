import { asyncHandler } from '../utils/asyncHandler.js';
import { ApiResponse } from '../utils/ApiResponse.js';
import * as customerService from '../services/customer.service.js';

export const createCustomer = asyncHandler(async (req, res) => {
  const customer = await customerService.createCustomer({
    businessId: req.businessId,
    ...req.body,
  });
  return ApiResponse.created(res, customer, 'Customer profile registered successfully');
});

export const getCustomers = asyncHandler(async (req, res) => {
  const result = await customerService.getCustomers(req.businessId, req.query);
  return ApiResponse.success(res, result.customers, 'Customers retrieved successfully', 200, result.meta);
});

export const getCustomerById = asyncHandler(async (req, res) => {
  const customer = await customerService.getCustomerById(req.businessId, req.params.id);
  return ApiResponse.success(res, customer, 'Customer details fetched');
});

export const updateCustomer = asyncHandler(async (req, res) => {
  const customer = await customerService.updateCustomer(req.businessId, req.params.id, req.body);
  return ApiResponse.success(res, customer, 'Customer profile updated successfully');
});

export const getCustomerStatement = asyncHandler(async (req, res) => {
  const statement = await customerService.getCustomerStatement(req.businessId, req.params.id);
  return ApiResponse.success(res, statement, 'Customer statement generated successfully');
});
