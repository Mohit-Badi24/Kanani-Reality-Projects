import { z } from 'zod';

export const createInvoiceSchema = z.object({
  body: z.object({
    customerId: z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid Customer ID').optional(),
    customerSnapshot: z
      .object({
        name: z.string().min(1, 'Customer name is required'),
        phone: z.string().optional(),
        gstin: z
          .string()
          .regex(/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/, 'Invalid GSTIN')
          .toUpperCase()
          .optional(),
        placeOfSupplyStateCode: z.string().length(2, 'State code must be 2 digits').optional(),
      })
      .optional(),
    items: z
      .array(
        z.object({
          productId: z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid Product ID'),
          quantity: z.number().positive('Quantity must be greater than zero'),
          discountPaise: z.number().int().nonnegative('Discount must be non-negative integer paise').default(0),
        })
      )
      .min(1, 'Invoice must have at least one product item'),
    payments: z
      .array(
        z.object({
          method: z.enum(['CASH', 'UPI', 'CARD', 'BANK_TRANSFER']),
          amountPaise: z.number().int().positive('Payment amount must be positive integer paise'),
          referenceNumber: z.string().trim().optional(),
          note: z.string().trim().optional(),
        })
      )
      .optional(),
  }),
});
