import { asyncHandler } from '../utils/asyncHandler.js';
import { ApiResponse } from '../utils/ApiResponse.js';
import * as productService from '../services/product.service.js';

export const createProduct = asyncHandler(async (req, res) => {
  const product = await productService.createProduct({
    businessId: req.businessId,
    userId: req.user.id,
    ...req.body,
  });
  return ApiResponse.created(res, product, 'Product created successfully');
});

export const getProducts = asyncHandler(async (req, res) => {
  const result = await productService.getProducts(req.businessId, req.query);
  return ApiResponse.success(res, result.products, 'Products retrieved successfully', 200, result.meta);
});

export const getProductById = asyncHandler(async (req, res) => {
  const product = await productService.getProductById(req.businessId, req.params.id);
  return ApiResponse.success(res, product, 'Product details fetched');
});

export const updateProduct = asyncHandler(async (req, res) => {
  const product = await productService.updateProduct(req.businessId, req.params.id, req.body);
  return ApiResponse.success(res, product, 'Product updated successfully');
});

export const deleteProduct = asyncHandler(async (req, res) => {
  const product = await productService.deleteProduct(req.businessId, req.params.id);
  return ApiResponse.success(res, product, 'Product deactivated successfully');
});
