import { z } from 'zod';

const purchaseOrderItemSchema = z.object({
  productId: z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid Product ID'),
  orderedQuantity: z.number().positive('Ordered quantity must be greater than zero'),
  unitCostPaise: z.number().int('Unit cost must be integer paise').min(0, 'Unit cost cannot be negative'),
  gstRate: z.number().min(0).max(100).default(0),
});

export const createPurchaseOrderSchema = z.object({
  body: z.object({
    supplierId: z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid Supplier ID'),
    items: z.array(purchaseOrderItemSchema).min(1, 'Purchase order must have at least one line item'),
    expectedDeliveryDate: z.string().datetime().optional().or(z.string().regex(/^\d{4}-\d{2}-\d{2}/).optional()),
    notes: z.string().trim().optional(),
  }),
});

export const getPurchaseOrdersQuerySchema = z.object({
  query: z
    .object({
      page: z.coerce.number().int().min(1, 'Page must be at least 1').default(1),
      limit: z.coerce.number().int().min(1, 'Limit must be at least 1').max(100, 'Limit cannot exceed 100').default(20),
      search: z.string().max(100, 'Search query cannot exceed 100 characters').trim().optional(),
      supplierId: z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid Supplier ID').optional(),
      status: z.enum(['DRAFT', 'ORDERED', 'PARTIALLY_RECEIVED', 'RECEIVED', 'CANCELLED']).optional(),
      paymentStatus: z.enum(['UNPAID', 'PARTIALLY_PAID', 'PAID']).optional(),
    })
    .optional(),
});
