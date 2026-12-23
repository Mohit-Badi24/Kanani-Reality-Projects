import { asyncHandler } from '../utils/asyncHandler.js';
import { ApiResponse } from '../utils/ApiResponse.js';
import * as categoryService from '../services/category.service.js';

export const createCategory = asyncHandler(async (req, res) => {
  const category = await categoryService.createCategory({
    businessId: req.businessId,
    ...req.body,
  });
  return ApiResponse.created(res, category, 'Category created successfully');
});

export const getCategories = asyncHandler(async (req, res) => {
  const result = await categoryService.getCategories(req.businessId, req.query);
  return ApiResponse.success(res, result.categories, 'Categories retrieved successfully', 200, result.meta);
});

export const getCategoryById = asyncHandler(async (req, res) => {
  const category = await categoryService.getCategoryById(req.businessId, req.params.id);
  return ApiResponse.success(res, category, 'Category details fetched');
});

export const updateCategory = asyncHandler(async (req, res) => {
  const category = await categoryService.updateCategory(req.businessId, req.params.id, req.body);
  return ApiResponse.success(res, category, 'Category updated successfully');
});

export const deleteCategory = asyncHandler(async (req, res) => {
  const category = await categoryService.deleteCategory(req.businessId, req.params.id);
  return ApiResponse.success(res, category, 'Category deactivated successfully');
});
