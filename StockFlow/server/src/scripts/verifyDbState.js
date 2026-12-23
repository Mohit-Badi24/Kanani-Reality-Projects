import mongoose from 'mongoose';
import { Product } from '../models/Product.js';
import { Supplier } from '../models/Supplier.js';
import { PurchaseOrder } from '../models/PurchaseOrder.js';
import { GoodsReceipt } from '../models/GoodsReceipt.js';
import { SupplierPayment } from '../models/SupplierPayment.js';
import { StockMovement } from '../models/StockMovement.js';

const MONGODB_URI =
  process.env.MONGODB_URI ||
  'mongodb://127.0.0.1:27018/stockflow?replicaSet=rs0&directConnection=true';

async function verifyState() {
  await mongoose.connect(MONGODB_URI);

  const lastProduct = await Product.findOne().sort({ createdAt: -1 });
  const lastSupplier = await Supplier.findOne().sort({ createdAt: -1 });
  const lastPO = await PurchaseOrder.findOne().sort({ createdAt: -1 });
  const grns = await GoodsReceipt.find({ purchaseOrderId: lastPO._id }).sort({ createdAt: 1 });
  const payments = await SupplierPayment.find({ supplierId: lastSupplier._id }).sort({ createdAt: 1 });
  const movements = await StockMovement.find({ productId: lastProduct._id }).sort({ createdAt: 1 });

  console.log('=== PERSISTED DATABASE AUDIT VERIFICATION ===');
  console.log('Product:', {
    name: lastProduct.name,
    sku: lastProduct.sku,
    currentStock: lastProduct.currentStock.toString(),
  });
  console.log('Supplier:', {
    companyName: lastSupplier.companyName,
    outstandingBalancePaise: lastSupplier.outstandingBalancePaise,
    outstandingBalanceRupees: (lastSupplier.outstandingBalancePaise / 100).toFixed(2),
  });
  console.log('Purchase Order:', {
    orderNumber: lastPO.orderNumber,
    status: lastPO.status,
    paymentStatus: lastPO.paymentStatus,
    totalAmountPaise: lastPO.totalAmountPaise,
    paidAmountPaise: lastPO.paidAmountPaise,
    items: lastPO.items.map((i) => ({
      orderedQuantity: i.orderedQuantity?.toString(),
      totalReceivedQuantity: i.totalReceivedQuantity?.toString(),
    })),
  });
  console.log('Goods Receipts (count: ' + grns.length + '):', grns.map((g) => ({
    receiptNumber: g.receiptNumber,
    items: g.itemsReceived.map((i) => ({
      productName: i.productName,
      received: i.receivedQuantity.toString(),
    })),
  })));
  console.log('Supplier Payments (count: ' + payments.length + '):', payments.map((p) => ({
    amountPaise: p.amountPaise,
    amountRupees: (p.amountPaise / 100).toFixed(2),
    method: p.paymentMethod,
    ref: p.referenceNumber,
  })));
  console.log('Stock Movements (count: ' + movements.length + '):', movements.map((m) => ({
    type: m.type,
    qtyDelta: m.quantityDelta.toString(),
    balanceAfter: m.balanceAfter.toString(),
  })));

  await mongoose.disconnect();
}

verifyState()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error(err);
    process.exit(1);
  });
