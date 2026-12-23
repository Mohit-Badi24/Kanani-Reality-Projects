import { z } from 'zod';

export const createSupplierSchema = z.object({
  body: z.object({
    companyName: z.string().min(2, 'Company name must be at least 2 characters').trim(),
    contactPerson: z.string().trim().optional().or(z.literal('')),
    phone: z.string().min(10, 'Valid contact phone number required').trim(),
    email: z.string().email('Invalid email address').trim().toLowerCase().optional().or(z.literal('')),
    gstin: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/, 'Invalid 15-character GSTIN format')
      .optional()
      .or(z.literal('')),
    stateCode: z.string().trim().optional().or(z.literal('')),
    address: z
      .object({
        street: z.string().trim().optional(),
        city: z.string().trim().optional(),
        state: z.string().trim().optional(),
        postalCode: z.string().trim().optional(),
        country: z.string().trim().default('India'),
      })
      .optional(),
  }),
});

export const updateSupplierSchema = z.object({
  body: z.object({
    companyName: z.string().min(2, 'Company name must be at least 2 characters').trim().optional(),
    contactPerson: z.string().trim().optional().or(z.literal('')),
    phone: z.string().min(10, 'Valid contact phone number required').trim().optional(),
    email: z.string().email('Invalid email address').trim().toLowerCase().optional().or(z.literal('')),
    gstin: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/, 'Invalid 15-character GSTIN format')
      .optional()
      .or(z.literal('')),
    stateCode: z.string().trim().optional().or(z.literal('')),
    address: z
      .object({
        street: z.string().trim().optional(),
        city: z.string().trim().optional(),
        state: z.string().trim().optional(),
        postalCode: z.string().trim().optional(),
        country: z.string().trim().default('India'),
      })
      .optional(),
    isActive: z.boolean().optional(),
  }),
});

export const getSuppliersQuerySchema = z.object({
  query: z
    .object({
      page: z.coerce.number().int().min(1, 'Page must be at least 1').default(1),
      limit: z.coerce.number().int().min(1, 'Limit must be at least 1').max(100, 'Limit cannot exceed 100').default(20),
      search: z.string().max(100, 'Search query cannot exceed 100 characters').trim().optional(),
      isActive: z.enum(['true', 'false']).optional(),
    })
    .optional(),
});
