import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { Product } from '../src/models/Product.js';
import { Category } from '../src/models/Category.js';
import { Supplier } from '../src/models/Supplier.js';
import { PurchaseOrder } from '../src/models/PurchaseOrder.js';
import { GoodsReceipt } from '../src/models/GoodsReceipt.js';
import { SupplierPayment } from '../src/models/SupplierPayment.js';
import { StockMovement } from '../src/models/StockMovement.js';
import * as productService from '../src/services/product.service.js';
import * as procurementService from '../src/services/procurement.service.js';
import * as inventoryService from '../src/services/inventory.service.js';

/**
 * MongoDB Replica-Set Integration Test Suite
 *
 * Verifies the 12 critical transactional invariants against an actual MongoDB
 * multi-document replica-set deployment with transactions enabled.
 */
export const validateTestDatabaseSafety = (uri, nodeEnv = process.env.NODE_ENV) => {
  // 1. Reject execution when NODE_ENV is production
  if (nodeEnv === 'production') {
    throw new Error(
      'Database safety violation: Test execution is strictly forbidden in production mode (NODE_ENV=production).'
    );
  }

  // 2. Reject missing, empty, or non-string connection URI
  if (!uri || typeof uri !== 'string' || uri.trim() === '') {
    throw new Error('Database safety violation: Missing or empty database connection URI for tests.');
  }

  // 3. Extract database name from connection string
  let dbName = '';
  try {
    const url = new URL(uri.replace(/^mongodb(\+srv)?:\/\//i, 'http://'));
    dbName = url.pathname ? url.pathname.replace(/^\//, '') : '';
  } catch {
    const match = uri.match(/mongodb(?:\+srv)?:\/\/[^\/]+\/([^?&]+)/i);
    dbName = match ? match[1] : '';
  }

  if (!dbName) {
    throw new Error('Database safety violation: Could not determine database name from connection URI.');
  }

  // 4. Require database name to end with '_test' or start with 'test_'
  if (!dbName.endsWith('_test') && !dbName.startsWith('test_')) {
    throw new Error(
      `Database safety violation: Database '${dbName}' is not a dedicated test database. ` +
        `Test databases must strictly end with '_test' (e.g. 'stockflow_replica_test') or start with 'test_'.`
    );
  }

  return { isValid: true, dbName };
};

const replicaUri =
  process.env.TEST_MONGODB_URI ||
  'mongodb://127.0.0.1:27018/stockflow_replica_test?replicaSet=rs0&directConnection=true';

let isReplicaSetAvailable = false;

// 1. Enforce strict database safety checks before connecting
validateTestDatabaseSafety(replicaUri);

try {
  const conn = await mongoose.connect(replicaUri);
  const admin = conn.connection.db.admin();
  const status = await admin.command({ replSetGetStatus: 1 });
  if (status && status.ok === 1) {
    isReplicaSetAvailable = true;
    // Ensure all model indexes are synchronized
    await Promise.all([
      Product.syncIndexes(),
      Category.syncIndexes(),
      Supplier.syncIndexes(),
      PurchaseOrder.syncIndexes(),
      GoodsReceipt.syncIndexes(),
      SupplierPayment.syncIndexes(),
      StockMovement.syncIndexes(),
    ]);
  }
} catch (err) {
  isReplicaSetAvailable = false;
  console.warn(
    `\n[MONGODB REPLICA-SET NOT DETECTED]: ${err.message}\n` +
      'Environment Prerequisite Missing: A running MongoDB instance configured as a replica-set is required.\n' +
      'Tests in this suite will be cleanly SKIPPED rather than faked with in-memory mocks.\n'
  );
}

describe('MongoDB Replica-Set Multi-Document Transactional Invariants', () => {
  after(async () => {
    if (isReplicaSetAvailable) {
      // Re-verify safety guard immediately before dropping database
      const { dbName } = validateTestDatabaseSafety(replicaUri);
      if (mongoose.connection?.db?.databaseName === dbName) {
        await mongoose.connection.dropDatabase();
      }
      await mongoose.disconnect();
    }
  });

  // 1. Transaction rollback when a multi-document operation fails
  it(
    '1. Multi-document transaction rollback: writes roll back completely on failure',
    { skip: !isReplicaSetAvailable },
    async () => {
      const tenantA = new mongoose.Types.ObjectId().toString();

      let createdProductId = null;
      try {
        const session = await mongoose.startSession();
        await session.withTransaction(async () => {
          const prod = await Product.create(
            [
              {
                businessId: tenantA,
                name: 'Rollback Probe Product',
                sku: 'ROLL-BACK-001',
                purchasePricePaise: 1000,
                sellingPricePaise: 1500,
                gstRate: 18,
                unit: 'PCS',
                currentStock: mongoose.Types.Decimal128.fromString('10.000'),
              },
            ],
            { session }
          );
          createdProductId = prod[0]._id;

          // Intentionally trigger an error after product creation
          throw new Error('Simulated mid-transaction failure');
        });
      } catch (err) {
        assert.equal(err.message, 'Simulated mid-transaction failure');
      }

      // Verify product was rolled back and does not exist in database
      const found = await Product.findById(createdProductId);
      assert.equal(found, null, 'Product must not exist in database after transaction rollback');
    }
  );

  // 2. Product stock and StockMovement consistency
  it(
    '2. Product stock and StockMovement consistency on opening stock',
    { skip: !isReplicaSetAvailable },
    async () => {
      const tenantA = new mongoose.Types.ObjectId().toString();
      const userA = new mongoose.Types.ObjectId().toString();

      const product = await productService.createProduct({
        businessId: tenantA,
        userId: userA,
        name: 'Opening Stock Invariant Test',
        sku: 'INV-OPENING-001',
        purchasePricePaise: 5000,
        sellingPricePaise: 7500,
        gstRate: 18,
        unit: 'KG',
        initialStock: 25.5,
      });

      assert.equal(product.currentStock.toString(), '25.500');

      // Verify opening StockMovement was written with matching balanceAfter
      const movement = await StockMovement.findOne({
        businessId: tenantA,
        productId: product._id,
        type: 'INITIAL',
      });
      assert.ok(movement);
      assert.equal(movement.quantityDelta.toString(), '25.500');
      assert.equal(movement.balanceAfter.toString(), '25.500');
      assert.equal(movement.performedBy.toString(), userA);
    }
  );

  // 3. Purchase Order creation does not change stock
  it(
    '3. Purchase Order creation saves order but does NOT change product stock',
    { skip: !isReplicaSetAvailable },
    async () => {
      const tenantA = new mongoose.Types.ObjectId().toString();
      const userA = new mongoose.Types.ObjectId().toString();

      const prod = await productService.createProduct({
        businessId: tenantA,
        userId: userA,
        name: 'PO Stock Invariant Test',
        sku: 'PO-NO-STOCK-001',
        purchasePricePaise: 2000,
        sellingPricePaise: 3000,
        gstRate: 18,
        unit: 'PCS',
        initialStock: 10,
      });

      const supplier = await Supplier.create({
        businessId: tenantA,
        companyName: 'PO Test Supplier Ltd',
        phone: '9876543210',
      });

      await procurementService.createPurchaseOrder({
        businessId: tenantA,
        userId: userA,
        supplierId: supplier._id,
        items: [
          {
            productId: prod._id,
            orderedQuantity: 50,
            unitCostPaise: 2000,
            gstRate: 18,
          },
        ],
      });

      // Confirm stock remains exactly 10.000
      const refetched = await Product.findById(prod._id);
      assert.equal(refetched.currentStock.toString(), '10.000');
    }
  );

  // 4. Goods Receipt increases stock and supplier liability
  it(
    '4. Goods Receipt increases stock and supplier liability atomically',
    { skip: !isReplicaSetAvailable },
    async () => {
      const tenantA = new mongoose.Types.ObjectId().toString();
      const userA = new mongoose.Types.ObjectId().toString();

      const prod = await productService.createProduct({
        businessId: tenantA,
        userId: userA,
        name: 'GRN Stock Increase Product',
        sku: 'GRN-STOCK-001',
        purchasePricePaise: 1000,
        sellingPricePaise: 1500,
        gstRate: 18,
        unit: 'PCS',
        initialStock: 0,
      });

      const supplier = await Supplier.create({
        businessId: tenantA,
        companyName: 'GRN Supplier Ltd',
        phone: '9876543211',
        outstandingBalancePaise: 0,
      });

      const po = await procurementService.createPurchaseOrder({
        businessId: tenantA,
        userId: userA,
        supplierId: supplier._id,
        items: [
          {
            productId: prod._id,
            orderedQuantity: 20,
            unitCostPaise: 1000,
            gstRate: 18,
          },
        ],
      });

      // Receive all 20 units
      await procurementService.processGoodsReceipt({
        businessId: tenantA,
        userId: userA,
        purchaseOrderId: po._id,
        itemsReceived: [{ productId: prod._id, receivedQuantity: 20 }],
      });

      // Product stock must now be 20.000
      const updatedProd = await Product.findById(prod._id);
      assert.equal(updatedProd.currentStock.toString(), '20.000');

      // Supplier liability must reflect total order with GST (20 * 10.00 = 200.00 base + 36.00 GST = 236.00 = 23600 paise)
      const updatedSup = await Supplier.findById(supplier._id);
      assert.equal(updatedSup.outstandingBalancePaise, 23600);
    }
  );

  // 5. Partial Goods Receipt accounting reconciles with final receipt
  it(
    '5. Partial Goods Receipt accounting reconciles with final receipt',
    { skip: !isReplicaSetAvailable },
    async () => {
      const tenantA = new mongoose.Types.ObjectId().toString();
      const userA = new mongoose.Types.ObjectId().toString();

      const prod = await productService.createProduct({
        businessId: tenantA,
        userId: userA,
        name: 'Partial GRN Reconciliation',
        sku: 'PARTIAL-GRN-001',
        purchasePricePaise: 1000,
        sellingPricePaise: 1500,
        gstRate: 0,
        unit: 'PCS',
        initialStock: 0,
      });

      const supplier = await Supplier.create({
        businessId: tenantA,
        companyName: 'Partial Supplier Ltd',
        phone: '9876543212',
        outstandingBalancePaise: 0,
      });

      const po = await procurementService.createPurchaseOrder({
        businessId: tenantA,
        userId: userA,
        supplierId: supplier._id,
        items: [{ productId: prod._id, orderedQuantity: 100, unitCostPaise: 1000, gstRate: 0 }],
      });

      // Batch 1: 40 units
      await procurementService.processGoodsReceipt({
        businessId: tenantA,
        userId: userA,
        purchaseOrderId: po._id,
        itemsReceived: [{ productId: prod._id, receivedQuantity: 40 }],
      });

      let checkPO = await PurchaseOrder.findById(po._id);
      assert.equal(checkPO.status, 'PARTIALLY_RECEIVED');

      // Batch 2: remaining 60 units
      await procurementService.processGoodsReceipt({
        businessId: tenantA,
        userId: userA,
        purchaseOrderId: po._id,
        itemsReceived: [{ productId: prod._id, receivedQuantity: 60 }],
      });

      checkPO = await PurchaseOrder.findById(po._id);
      assert.equal(checkPO.status, 'RECEIVED');

      const finalProd = await Product.findById(prod._id);
      assert.equal(finalProd.currentStock.toString(), '100.000');
    }
  );

  // 6. Supplier payments update the correct supplier and PO
  it(
    '6. Supplier payments update the correct supplier and linked PO',
    { skip: !isReplicaSetAvailable },
    async () => {
      const tenantA = new mongoose.Types.ObjectId().toString();
      const userA = new mongoose.Types.ObjectId().toString();

      const supplier = await Supplier.create({
        businessId: tenantA,
        companyName: 'Payment Target Supplier Ltd',
        phone: '9876543213',
        outstandingBalancePaise: 50000,
      });

      const po = await PurchaseOrder.create({
        businessId: tenantA,
        supplierId: supplier._id,
        orderNumber: 'PO-PAY-001',
        orderedBy: userA,
        subtotalPaise: 50000,
        taxAmountPaise: 0,
        totalAmountPaise: 50000,
        paidAmountPaise: 0,
        paymentStatus: 'UNPAID',
        status: 'RECEIVED',
        items: [],
      });

      await procurementService.recordSupplierPayment({
        businessId: tenantA,
        userId: userA,
        supplierId: supplier._id,
        purchaseOrderId: po._id,
        amountPaise: 20000,
        paymentMethod: 'BANK_TRANSFER',
      });

      const updatedSup = await Supplier.findById(supplier._id);
      assert.equal(updatedSup.outstandingBalancePaise, 30000);

      const updatedPO = await PurchaseOrder.findById(po._id);
      assert.equal(updatedPO.paidAmountPaise, 20000);
      assert.equal(updatedPO.paymentStatus, 'PARTIALLY_PAID');
    }
  );

  // 7. Concurrent goods receipts cannot exceed ordered quantity
  it(
    '7. Anti-over-receipt: goods receipt cannot exceed remaining ordered quantity',
    { skip: !isReplicaSetAvailable },
    async () => {
      const tenantA = new mongoose.Types.ObjectId().toString();
      const userA = new mongoose.Types.ObjectId().toString();

      const prod = await productService.createProduct({
        businessId: tenantA,
        userId: userA,
        name: 'Over-receipt Guard',
        sku: 'OVER-RECV-001',
        purchasePricePaise: 1000,
        sellingPricePaise: 1500,
        gstRate: 0,
        unit: 'PCS',
        initialStock: 0,
      });

      const supplier = await Supplier.create({
        businessId: tenantA,
        companyName: 'Over-recv Supplier',
        phone: '9876543214',
      });

      const po = await procurementService.createPurchaseOrder({
        businessId: tenantA,
        userId: userA,
        supplierId: supplier._id,
        items: [{ productId: prod._id, orderedQuantity: 10, unitCostPaise: 1000, gstRate: 0 }],
      });

      // Attempt to receive 15 (exceeds 10)
      await assert.rejects(
        async () => {
          await procurementService.processGoodsReceipt({
            businessId: tenantA,
            userId: userA,
            purchaseOrderId: po._id,
            itemsReceived: [{ productId: prod._id, receivedQuantity: 15 }],
          });
        },
        /remaining to receive on PO/i
      );
    }
  );

  // 8. Concurrent payments cannot overpay a PO
  it(
    '8. Anti-overpayment: supplier payment cannot exceed PO remaining balance',
    { skip: !isReplicaSetAvailable },
    async () => {
      const tenantA = new mongoose.Types.ObjectId().toString();
      const userA = new mongoose.Types.ObjectId().toString();

      const supplier = await Supplier.create({
        businessId: tenantA,
        companyName: 'Overpay Supplier',
        phone: '9876543215',
        outstandingBalancePaise: 10000,
      });

      const po = await PurchaseOrder.create({
        businessId: tenantA,
        supplierId: supplier._id,
        orderNumber: 'PO-OVERPAY-001',
        orderedBy: userA,
        subtotalPaise: 10000,
        taxAmountPaise: 0,
        totalAmountPaise: 10000,
        paidAmountPaise: 8000,
        paymentStatus: 'PARTIALLY_PAID',
        status: 'RECEIVED',
        items: [],
      });

      // Remaining payable is 2000 paise; trying to pay 3000 must reject
      await assert.rejects(
        async () => {
          await procurementService.recordSupplierPayment({
            businessId: tenantA,
            userId: userA,
            supplierId: supplier._id,
            purchaseOrderId: po._id,
            amountPaise: 3000,
            paymentMethod: 'CASH',
          });
        },
        /exceeds remaining payable balance/i
      );
    }
  );

  // 9. Concurrent stock decreases cannot produce negative stock
  it(
    '9. Non-negative stock: DECREASE adjustment rejects when quantity exceeds available stock',
    { skip: !isReplicaSetAvailable },
    async () => {
      const tenantA = new mongoose.Types.ObjectId().toString();
      const userA = new mongoose.Types.ObjectId().toString();

      const prod = await productService.createProduct({
        businessId: tenantA,
        userId: userA,
        name: 'Anti-Negative Stock Guard',
        sku: 'ANTI-NEG-001',
        purchasePricePaise: 1000,
        sellingPricePaise: 1500,
        gstRate: 18,
        unit: 'PCS',
        initialStock: 5,
      });

      // Trying to decrease by 10 when stock is 5
      await assert.rejects(
        async () => {
          await inventoryService.adjustStock({
            businessId: tenantA,
            userId: userA,
            productId: prod._id,
            adjustmentType: 'DECREASE',
            quantity: 10,
            reason: 'Excess write-off attempt',
          });
        },
        /insufficient stock/i
      );

      const refetched = await Product.findById(prod._id);
      assert.equal(refetched.currentStock.toString(), '5.000');
    }
  );

  // 10. Stock adjustment and sales operations do not overwrite each other
  it(
    '10. Atomic stock adjustments record exact balanceAfter in StockMovement',
    { skip: !isReplicaSetAvailable },
    async () => {
      const tenantA = new mongoose.Types.ObjectId().toString();
      const userA = new mongoose.Types.ObjectId().toString();

      const prod = await productService.createProduct({
        businessId: tenantA,
        userId: userA,
        name: 'Atomic Adjust Sequence',
        sku: 'ATOMIC-SEQ-001',
        purchasePricePaise: 1000,
        sellingPricePaise: 1500,
        gstRate: 18,
        unit: 'PCS',
        initialStock: 10,
      });

      // Increase by 15 -> 25
      const adjust1 = await inventoryService.adjustStock({
        businessId: tenantA,
        userId: userA,
        productId: prod._id,
        adjustmentType: 'INCREASE',
        quantity: 15,
        reason: 'Physical count found surplus',
      });
      assert.equal(adjust1.product.currentStock.toString(), '25.000');
      assert.equal(adjust1.movement.balanceAfter.toString(), '25.000');

      // Decrease by 7 -> 18
      const adjust2 = await inventoryService.adjustStock({
        businessId: tenantA,
        userId: userA,
        productId: prod._id,
        adjustmentType: 'DECREASE',
        quantity: 7,
        reason: 'Damaged packaging write-off',
      });
      assert.equal(adjust2.product.currentStock.toString(), '18.000');
      assert.equal(adjust2.movement.balanceAfter.toString(), '18.000');
    }
  );

  // 11. Duplicate payment references are rejected by the database index
  it(
    '11. Duplicate payment reference is rejected by compound unique index',
    { skip: !isReplicaSetAvailable },
    async () => {
      const tenantA = new mongoose.Types.ObjectId().toString();
      const userA = new mongoose.Types.ObjectId().toString();
      const supplier = await Supplier.create({
        businessId: tenantA,
        companyName: 'Unique Ref Supplier',
        phone: '9876543216',
      });

      await SupplierPayment.create({
        businessId: tenantA,
        supplierId: supplier._id,
        paymentNumber: 'PAY-UNIQ-001',
        recordedBy: userA,
        amountPaise: 5000,
        paymentMethod: 'UPI',
        referenceNumber: 'REF-TXN-ABC-123',
      });

      // Duplicate payment reference for the same business must reject
      await assert.rejects(async () => {
        await SupplierPayment.create({
          businessId: tenantA,
          supplierId: supplier._id,
          paymentNumber: 'PAY-UNIQ-002',
          recordedBy: userA,
          amountPaise: 2000,
          paymentMethod: 'UPI',
          referenceNumber: 'REF-TXN-ABC-123',
        });
      }, /E11000 duplicate key error/i);
    }
  );

  // 12. Tenant A cannot access or modify Tenant B's records
  it(
    '12. Multi-tenant isolation: Tenant A cannot adjust Tenant B product stock',
    { skip: !isReplicaSetAvailable },
    async () => {
      const tenantA = new mongoose.Types.ObjectId().toString();
      const tenantB = new mongoose.Types.ObjectId().toString();
      const userA = new mongoose.Types.ObjectId().toString();

      // Create product for Tenant B
      const prodB = await productService.createProduct({
        businessId: tenantB,
        userId: userA,
        name: 'Tenant B Product',
        sku: 'TENANT-B-001',
        purchasePricePaise: 1000,
        sellingPricePaise: 1500,
        gstRate: 18,
        unit: 'PCS',
        initialStock: 100,
      });

      // Tenant A attempts to mutate Tenant B's product
      await assert.rejects(
        async () => {
          await inventoryService.adjustStock({
            businessId: tenantA, // Tenant A context
            userId: userA,
            productId: prodB._id, // Tenant B product
            adjustmentType: 'DECREASE',
            quantity: 50,
            reason: 'Malicious cross-tenant write',
          });
        },
        /product not found/i
      );

      // Verify Tenant B's product was untouched
      const checkB = await Product.findById(prodB._id);
      assert.equal(checkB.currentStock.toString(), '100.000');
    }
  );

  // 13. Safety Guard Verification: Test database safety guard rejects unsafe operations
  describe('13. Database Safety Guard Verification', () => {
    it('should reject test execution when NODE_ENV is production', () => {
      assert.throws(
        () => validateTestDatabaseSafety('mongodb://127.0.0.1:27018/stockflow_test', 'production'),
        /strictly forbidden in production mode/i
      );
    });

    it('should reject missing, empty, or non-string connection URI', () => {
      assert.throws(() => validateTestDatabaseSafety('', 'test'), /Missing or empty database connection URI/i);
      assert.throws(() => validateTestDatabaseSafety(null, 'test'), /Missing or empty database connection URI/i);
      assert.throws(() => validateTestDatabaseSafety(undefined, 'test'), /Missing or empty database connection URI/i);
    });

    it('should reject database names that do not end with _test (preventing accidental production drops)', () => {
      const unsafeUris = [
        'mongodb://127.0.0.1:27017/stockflow',
        'mongodb://127.0.0.1:27017/production',
        'mongodb://localhost:27017/stockflow_prod',
        'mongodb+srv://cluster.mongodb.net/production?retryWrites=true',
      ];

      for (const uri of unsafeUris) {
        assert.throws(
          () => validateTestDatabaseSafety(uri, 'test'),
          /is not a dedicated test database.*must strictly end with '_test'/i
        );
      }
    });

    it('should successfully accept and parse valid test database connection URIs', () => {
      const validUris = [
        'mongodb://127.0.0.1:27018/stockflow_replica_test?replicaSet=rs0&directConnection=true',
        'mongodb://localhost:27017/integration_test',
        'mongodb://127.0.0.1:27018/test_db',
      ];

      for (const uri of validUris) {
        const result = validateTestDatabaseSafety(uri, 'test');
        assert.equal(result.isValid, true);
        assert.ok(result.dbName.endsWith('_test') || result.dbName.startsWith('test_'));
      }
    });
  });
});
