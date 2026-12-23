import { z } from 'zod';

const UNIT_ENUM = ['PCS', 'KG', 'MTR', 'LTR', 'BOX', 'PACK'];

export const createProductSchema = z.object({
  body: z.object({
    name: z.string().min(2, 'Product name must be at least 2 characters').trim(),
    sku: z.string().min(2, 'SKU must be at least 2 characters').trim().toUpperCase(),
    barcode: z.string().trim().nullable().optional().or(z.literal('')),
    hsnCode: z.string().trim().nullable().optional().or(z.literal('')),
    categoryId: z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid Category ID').nullable().optional().or(z.literal('')),
    unit: z.enum(UNIT_ENUM).default('PCS'),
    purchasePricePaise: z.number().int('Purchase price must be integer paise').min(0, 'Purchase price cannot be negative'),
    sellingPricePaise: z.number().int('Selling price must be integer paise').min(0, 'Selling price cannot be negative'),
    isTaxInclusive: z.boolean().default(false),
    gstRate: z.number().min(0, 'GST rate cannot be negative').max(100, 'GST rate cannot exceed 100%'),
    initialStock: z.number().min(0, 'Initial stock cannot be negative').default(0),
    minStockAlert: z.number().min(0, 'Minimum stock alert cannot be negative').default(5),
  }),
});

export const updateProductSchema = z.object({
  body: z.object({
    name: z.string().min(2, 'Product name must be at least 2 characters').trim().optional(),
    sku: z.string().min(2, 'SKU must be at least 2 characters').trim().toUpperCase().optional(),
    barcode: z.string().trim().nullable().optional().or(z.literal('')),
    hsnCode: z.string().trim().nullable().optional().or(z.literal('')),
    categoryId: z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid Category ID').nullable().optional().or(z.literal('')),
    unit: z.enum(UNIT_ENUM).optional(),
    purchasePricePaise: z.number().int('Purchase price must be integer paise').min(0).optional(),
    sellingPricePaise: z.number().int('Selling price must be integer paise').min(0).optional(),
    isTaxInclusive: z.boolean().optional(),
    gstRate: z.number().min(0).max(100).optional(),
    minStockAlert: z.number().min(0).optional(),
    isActive: z.boolean().optional(),
  }),
});

export const getProductsQuerySchema = z.object({
  query: z
    .object({
      page: z.coerce.number().int().min(1, 'Page must be at least 1').default(1),
      limit: z.coerce.number().int().min(1, 'Limit must be at least 1').max(100, 'Limit cannot exceed 100').default(20),
      search: z.string().max(100, 'Search query cannot exceed 100 characters').trim().optional(),
      categoryId: z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid Category ID').optional(),
      unit: z.enum(UNIT_ENUM).optional(),
      isActive: z.enum(['true', 'false']).optional(),
      lowStock: z.enum(['true', 'false']).optional(),
      sortBy: z.enum(['name', 'sku', 'sellingPricePaise', 'purchasePricePaise', 'currentStock', 'createdAt']).optional(),
      order: z.enum(['asc', 'desc']).optional(),
    })
    .optional(),
});
