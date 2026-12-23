import { z } from 'zod';

export const createCustomerSchema = z.object({
  body: z.object({
    name: z.string().min(2, 'Customer name must be at least 2 characters').trim(),
    phone: z
      .string()
      .trim()
      .regex(/^[6-9][0-9]{9}$/, 'Phone number must be a valid 10-digit Indian mobile number')
      .optional()
      .or(z.literal('')),
    email: z.string().email('Invalid email address').toLowerCase().trim().optional().or(z.literal('')),
    isGstRegistered: z.boolean().default(false),
    gstin: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/, 'Invalid GSTIN format')
      .optional()
      .or(z.literal('')),
    stateCode: z.string().length(2, 'State code must be 2 digits').optional().or(z.literal('')),
    billingAddress: z
      .object({
        line1: z.string().optional(),
        city: z.string().optional(),
        state: z.string().optional(),
        pincode: z.string().regex(/^[1-9][0-9]{5}$/, 'Invalid 6-digit Pincode').optional().or(z.literal('')),
      })
      .optional(),
    shippingAddress: z
      .object({
        line1: z.string().optional(),
        city: z.string().optional(),
        state: z.string().optional(),
        pincode: z.string().regex(/^[1-9][0-9]{5}$/, 'Invalid 6-digit Pincode').optional().or(z.literal('')),
      })
      .optional(),
  }),
});

export const updateCustomerSchema = z.object({
  body: createCustomerSchema.shape.body.partial(),
});
