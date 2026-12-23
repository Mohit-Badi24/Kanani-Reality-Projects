import { asyncHandler } from '../utils/asyncHandler.js';
import { ApiResponse } from '../utils/ApiResponse.js';
import * as supplierService from '../services/supplier.service.js';

export const createSupplier = asyncHandler(async (req, res) => {
  const supplier = await supplierService.createSupplier({
    businessId: req.businessId,
    ...req.body,
  });
  return ApiResponse.created(res, supplier, 'Supplier created successfully');
});

export const getSuppliers = asyncHandler(async (req, res) => {
  const result = await supplierService.getSuppliers(req.businessId, req.query);
  return ApiResponse.success(res, result.suppliers, 'Suppliers retrieved successfully', 200, result.meta);
});

export const getSupplierById = asyncHandler(async (req, res) => {
  const supplier = await supplierService.getSupplierById(req.businessId, req.params.id);
  return ApiResponse.success(res, supplier, 'Supplier details fetched');
});

export const updateSupplier = asyncHandler(async (req, res) => {
  const supplier = await supplierService.updateSupplier(req.businessId, req.params.id, req.body);
  return ApiResponse.success(res, supplier, 'Supplier updated successfully');
});

export const deleteSupplier = asyncHandler(async (req, res) => {
  const supplier = await supplierService.deleteSupplier(req.businessId, req.params.id);
  return ApiResponse.success(res, supplier, 'Supplier deactivated successfully');
});
