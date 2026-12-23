import { z } from 'zod';

export const recordSupplierPaymentSchema = z.object({
  body: z.object({
    supplierId: z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid Supplier ID'),
    purchaseOrderId: z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid Purchase Order ID').optional().or(z.literal('')),
    amountPaise: z.number().int('Payment amount must be integer paise').positive('Payment amount must be greater than zero'),
    paymentMethod: z.enum(['CASH', 'UPI', 'BANK_TRANSFER', 'CHEQUE']),
    referenceNumber: z.string().trim().optional(),
    notes: z.string().trim().optional(),
    paymentDate: z.string().datetime().optional().or(z.string().regex(/^\d{4}-\d{2}-\d{2}/).optional()),
  }),
});

export const getSupplierPaymentsQuerySchema = z.object({
  query: z
    .object({
      page: z.coerce.number().int().min(1, 'Page must be at least 1').default(1),
      limit: z.coerce.number().int().min(1, 'Limit must be at least 1').max(100, 'Limit cannot exceed 100').default(20),
      search: z.string().max(100, 'Search query cannot exceed 100 characters').trim().optional(),
      supplierId: z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid Supplier ID').optional(),
      purchaseOrderId: z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid Purchase Order ID').optional(),
    })
    .optional(),
});
