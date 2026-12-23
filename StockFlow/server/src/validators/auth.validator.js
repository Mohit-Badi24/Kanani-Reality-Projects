import { z } from 'zod';
import { ALL_ROLES } from '../constants/roles.js';

export const registerSchema = z.object({
  body: z.object({
    // User credentials
    name: z.string().min(2, 'Name must be at least 2 characters').max(100).trim(),
    email: z.string().email('Please provide a valid email address').toLowerCase().trim(),
    password: z
      .string()
      .min(8, 'Password must be at least 8 characters long')
      .regex(/[0-9]/, 'Password must contain at least one number'),
    phone: z.string().trim().optional(),

    // Initial business creation
    business: z.object({
      legalName: z.string().min(2, 'Business legal name must be at least 2 characters').trim(),
      tradeName: z.string().trim().optional(),
      registrationType: z.enum(['REGULAR_GST', 'COMPOSITION_GST', 'UNREGISTERED']).default('UNREGISTERED'),
      gstin: z
        .string()
        .regex(/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/, 'Invalid GSTIN format')
        .toUpperCase()
        .trim()
        .optional(),
      stateCode: z.string().length(2, 'State code must be a 2-digit number e.g. "27"'),
      address: z.object({
        line1: z.string().min(3, 'Address line 1 is required'),
        line2: z.string().optional(),
        city: z.string().min(2, 'City is required'),
        state: z.string().min(2, 'State name is required'),
        pincode: z.string().regex(/^[1-9][0-9]{5}$/, 'Pincode must be 6 digits'),
      }),
      phone: z.string().min(10, 'Business phone must be at least 10 digits'),
      email: z.string().email().optional(),
    }),
  }),
});

export const loginSchema = z.object({
  body: z.object({
    email: z.string().email('Valid email is required').toLowerCase().trim(),
    password: z.string().min(1, 'Password is required'),
  }),
});

export const selectTenantSchema = z.object({
  body: z.object({
    businessId: z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid Business ObjectId'),
  }),
});
