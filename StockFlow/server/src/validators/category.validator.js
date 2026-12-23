import { z } from 'zod';

export const createCategorySchema = z.object({
  body: z.object({
    name: z.string().min(2, 'Category name must be at least 2 characters').trim(),
    description: z.string().trim().optional(),
  }),
});

export const updateCategorySchema = z.object({
  body: z.object({
    name: z.string().min(2, 'Category name must be at least 2 characters').trim().optional(),
    description: z.string().trim().optional(),
    isActive: z.boolean().optional(),
  }),
});

export const getCategoriesQuerySchema = z.object({
  query: z
    .object({
      page: z.coerce.number().int().min(1, 'Page must be at least 1').default(1),
      limit: z.coerce.number().int().min(1, 'Limit must be at least 1').max(100, 'Limit cannot exceed 100').default(50),
      search: z.string().max(100, 'Search query cannot exceed 100 characters').trim().optional(),
      isActive: z.enum(['true', 'false']).optional(),
    })
    .optional(),
});
