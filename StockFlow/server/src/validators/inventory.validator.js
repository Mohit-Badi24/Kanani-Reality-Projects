import { z } from 'zod';

export const adjustStockSchema = z.object({
  body: z.object({
    productId: z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid Product ID'),
    adjustmentType: z.enum(['INCREASE', 'DECREASE', 'SET']),
    quantity: z.number().min(0, 'Quantity cannot be negative'),
    reason: z.string().min(3, 'A clear reason for the stock adjustment is required').trim(),
  }),
});

export const getStockMovementsQuerySchema = z.object({
  query: z
    .object({
      page: z.coerce.number().int().min(1, 'Page must be at least 1').default(1),
      limit: z.coerce.number().int().min(1, 'Limit must be at least 1').max(100, 'Limit cannot exceed 100').default(20),
      productId: z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid Product ID').optional(),
      type: z
        .enum([
          'INITIAL',
          'PURCHASE',
          'SALE',
          'GOODS_RECEIPT',
          'CUSTOMER_RETURN',
          'SUPPLIER_RETURN',
          'ADJUSTMENT',
          'TRANSFER',
          'AUDIT',
        ])
        .optional(),
      startDate: z.string().datetime().optional().or(z.string().regex(/^\d{4}-\d{2}-\d{2}/).optional()),
      endDate: z.string().datetime().optional().or(z.string().regex(/^\d{4}-\d{2}-\d{2}/).optional()),
    })
    .optional(),
});
