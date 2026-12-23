import { Category } from '../models/Category.js';
import { ApiError } from '../utils/ApiError.js';
import { escapeRegex } from '../utils/regex.js';

export const createCategory = async ({ businessId, name, description }) => {
  const safePattern = `^${escapeRegex(name)}$`;
  const existing = await Category.findOne({
    businessId,
    name: { $regex: new RegExp(safePattern, 'i') },
  });

  if (existing) {
    throw ApiError.conflict(`Category '${name}' already exists in this store`);
  }

  const category = new Category({
    businessId,
    name: name.trim(),
    description: description ? description.trim() : '',
  });

  return await category.save();
};

export const getCategories = async (businessId, query = {}) => {
  const page = Math.max(1, parseInt(query.page, 10) || 1);
  const limit = Math.min(100, Math.max(1, parseInt(query.limit, 10) || 50));
  const skip = (page - 1) * limit;

  const filter = { businessId };
  if (query.isActive !== undefined) {
    filter.isActive = query.isActive === 'true' || query.isActive === true;
  }
  if (query.search) {
    filter.name = { $regex: escapeRegex(query.search), $options: 'i' };
  }

  const [categories, totalCount] = await Promise.all([
    Category.find(filter).sort({ name: 1 }).skip(skip).limit(limit).lean(),
    Category.countDocuments(filter),
  ]);

  return {
    categories,
    meta: {
      page,
      limit,
      totalCount,
      totalPages: Math.ceil(totalCount / limit),
    },
  };
};

export const getCategoryById = async (businessId, categoryId) => {
  const category = await Category.findOne({ _id: categoryId, businessId }).lean();
  if (!category) {
    throw ApiError.notFound('Category not found');
  }
  return category;
};

export const updateCategory = async (businessId, categoryId, updateData) => {
  if (updateData.name) {
    const safePattern = `^${escapeRegex(updateData.name)}$`;
    const existing = await Category.findOne({
      _id: { $ne: categoryId },
      businessId,
      name: { $regex: new RegExp(safePattern, 'i') },
    });
    if (existing) {
      throw ApiError.conflict(`Another category named '${updateData.name}' already exists`);
    }
  }

  const category = await Category.findOneAndUpdate(
    { _id: categoryId, businessId },
    { $set: updateData },
    { new: true, runValidators: true }
  );

  if (!category) {
    throw ApiError.notFound('Category not found');
  }

  return category;
};

export const deleteCategory = async (businessId, categoryId) => {
  const category = await Category.findOneAndUpdate(
    { _id: categoryId, businessId },
    { $set: { isActive: false } },
    { new: true }
  );

  if (!category) {
    throw ApiError.notFound('Category not found');
  }

  return category;
};
