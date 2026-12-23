import { z } from 'zod';

export const recordPaymentSchema = z.object({
  body: z.object({
    invoiceId: z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid Invoice ID'),
    method: z.enum(['CASH', 'UPI', 'CARD', 'BANK_TRANSFER']),
    amountPaise: z.number().int().positive('Payment amount must be positive integer paise'),
    referenceNumber: z.string().trim().optional(),
    note: z.string().trim().optional(),
  }),
});

export const refundPaymentSchema = z.object({
  body: z.object({
    invoiceId: z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid Invoice ID'),
    salesReturnId: z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid SalesReturn ID').optional(),
    method: z.enum(['CASH', 'UPI', 'CARD', 'BANK_TRANSFER']),
    amountPaise: z.number().int().positive('Refund amount must be positive integer paise'),
    referenceNumber: z.string().trim().optional(),
    note: z.string().trim().optional(),
  }),
});
