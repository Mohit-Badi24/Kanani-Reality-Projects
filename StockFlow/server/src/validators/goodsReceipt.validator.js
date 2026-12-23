import { z } from 'zod';

const goodsReceiptItemSchema = z.object({
  productId: z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid Product ID'),
  receivedQuantity: z.number().positive('Received quantity must be greater than zero'),
});

export const processGoodsReceiptSchema = z.object({
  body: z.object({
    purchaseOrderId: z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid Purchase Order ID'),
    vendorChallanOrInvoiceNumber: z.string().trim().optional(),
    notes: z.string().trim().optional(),
    itemsReceived: z.array(goodsReceiptItemSchema).min(1, 'At least one item must be received'),
  }),
});

export const getGoodsReceiptsQuerySchema = z.object({
  query: z
    .object({
      page: z.coerce.number().int().min(1, 'Page must be at least 1').default(1),
      limit: z.coerce.number().int().min(1, 'Limit must be at least 1').max(100, 'Limit cannot exceed 100').default(20),
      search: z.string().max(100, 'Search query cannot exceed 100 characters').trim().optional(),
      purchaseOrderId: z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid Purchase Order ID').optional(),
      supplierId: z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid Supplier ID').optional(),
    })
    .optional(),
});
