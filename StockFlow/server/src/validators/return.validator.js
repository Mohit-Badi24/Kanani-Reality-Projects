import { z } from 'zod';

export const createSalesReturnSchema = z.object({
  body: z.object({
    invoiceId: z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid Invoice ID'),
    reason: z.string().min(3, 'Return reason must be at least 3 characters').trim(),
    items: z
      .array(
        z.object({
          invoiceItemId: z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid Invoice Item ID'),
          quantity: z.number().positive('Return quantity must be greater than zero'),
        })
      )
      .min(1, 'At least one item must be returned'),
    refundImmediate: z.boolean().default(false),
    refundMethod: z.enum(['CASH', 'UPI', 'CARD', 'BANK_TRANSFER']).optional(),
  }),
});
