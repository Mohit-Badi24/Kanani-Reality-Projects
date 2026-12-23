# StockFlow: Technical Architecture & System Planning (Version 2.2)

**Author:** Technical Lead & Senior Software Architect  
**Project:** StockFlow – SMB Inventory & Billing Management System  
**Revision:** Version 2.2 (Final Architecture & Technical Design Specification)  
**Status:** Ready for Review & Implementation Approval  

---

## 1. Executive Summary & Scope Boundary

StockFlow is an Inventory and Billing Management platform designed for small and medium-sized businesses (SMBs). Version 2.2 provides a hardened, transaction-safe architectural specification that strictly aligns financial calculations, stock ledger concurrency, Indian GST classifications, and procurement workflows.

### 1.1 Scope Boundaries: MVP vs. Future Extensions

```
┌────────────────────────────────────────────────────────────────────────┐
│                        MVP SCOPE (Version 2.2)                         │
├────────────────────────────────────────────────────────────────────────┤
│ • Execution Context: Single Business, Single Store                     │
│ • Tax Engine: Contextual Indian GST (Regular, Composition, Unreg)      │
│ • Pricing: Inclusive & Exclusive modes; dynamic product GST rates      │
│ • Financial Engine: Zero-float Integer-Paise Arithmetic                │
│ • Stock Precision: 3-decimal metric quantities (Decimal128 in MongoDB) │
│ • Concurrency: Atomic conditional updates preventing oversell/over-rcv │
│ • Transactions: Official MongoDB withTransaction retry pattern         │
│ • Procurement: Staged PurchaseOrder -> GoodsReceipt inward delivery    │
│ • Vendor Ledgers: Independent SupplierPayment tracking advances & dues │
│ • Returns: Decoupled SalesReturn (Credit Note) & Payment (Refund)      │
│ • Security: Service-layer businessId scoping + Membership verification │
└───────────────────────────────────┬────────────────────────────────────┘
                                    │ Post-MVP Architecture Extensions
                                    ▼
┌────────────────────────────────────────────────────────────────────────┐
│                      FUTURE ENHANCEMENTS (Post-MVP)                     │
├────────────────────────────────────────────────────────────────────────┤
│ • Multi-Store & Multi-Warehouse inter-branch stock transfers           │
│ • Batch, Lot, and Expiry Date tracking                                 │
│ • Direct GSP API Integrations (Automated E-Way Bill & E-Invoicing)     │
│ • Customer Loyalty and Store Wallet subsystem                          │
│ • Automated Bank Reconciliation (Open Banking / Payment Aggregator)    │
└────────────────────────────────────────────────────────────────────────┘
```

---

## 2. System Architecture & Tenant Isolation

```mermaid
graph TD
    subgraph ClientLayer ["Client Layer (React 18 + Vite + Tailwind CSS)"]
        UI["Point of Sale & Store Management UI"]
        State["Zustand / React Query State"]
        Charts["Recharts Analytics"]
    end

    subgraph SecurityGateway ["Security & Middleware Gateway"]
        CORS["CORS & Helmet Security Headers"]
        CSRF["Anti-CSRF (Double-Submit Cookie)"]
        RateLimit["Express Rate Limiting"]
        AuthMid["JWT Authentication Gateway"]
        TenantMid["Membership Verification & Tenant Resolver"]
        RoleGuard["RBAC Authorization Guard"]
        ZodValidator["Zod Schema Validation Runner"]
    end

    subgraph ServiceLayer ["Service Domain Layer (Primary Security & Isolation Barrier)"]
        AuthSvc["Auth & Identity Service"]
        TenantSvc["Business & Context Service"]
        GSTEngine["Contextual GST Calculation Engine"]
        BillingSvc["Billing & Invoice Engine"]
        CustPaySvc["Customer Payment & Refund Service"]
        InventorySvc["Inventory & Stock Ledger Service"]
        ProcureSvc["PurchaseOrder & GoodsReceipt Service"]
        SuppPaySvc["Supplier Payment & Balance Service"]
        ReturnSvc["SalesReturn & CreditNote Service"]
    end

    subgraph PersistenceLayer ["Persistence Layer (MongoDB 6.0+ Replica Set)"]
        SessionMgr["withTransaction Driver Session Manager"]
        Mongoose["15 Mongoose Schemas (timestamps: true)"]
        DB[("MongoDB Replica Set Cluster")]
    end

    UI -->|HTTPS / JSON + Auth Cookie| CORS
    CORS --> CSRF --> RateLimit --> AuthMid --> TenantMid --> RoleGuard --> ZodValidator
    ZodValidator --> ServiceLayer
    ServiceLayer --> SessionMgr
    SessionMgr --> Mongoose
    Mongoose --> DB
```

### 2.1 Primary Tenant Isolation Mechanism
1. **Membership Verification Handshake**:
   - The user authenticates with global credentials (`User`).
   - Before accepting an active business context, the system queries `Membership.findOne({ userId, businessId, isActive: true })`. If absent or inactive, access is aborted with HTTP `403 Forbidden`.
   - The verified business identifier is assigned to `req.businessId`.
2. **Mandatory Service-Layer Scoping**:
   - **Explicit service-layer query filtering is the primary security boundary**. Every database query, update, deletion, and aggregation must explicitly include `{ businessId: req.businessId }`.
   - *Architectural Note*: Mongoose pre/post hooks are maintained strictly as secondary convenience utilities. They do **not** guarantee isolation because native driver operations, `Model.aggregate()`, and bulk write operations bypass Mongoose document middleware.
3. **Information Disclosure Defense**:
   - Resource lookups by identifier must query `{ _id: id, businessId: req.businessId }`. If the entity exists under a different tenant, the service returns HTTP `404 Not Found` rather than `403 Forbidden` to prevent tenant cross-enumeration.

---

## 3. Target Folder Structure

```
StockFlow/
├── client/                          # React + Vite Frontend
│   ├── src/
│   │   ├── components/              # Shared UI components
│   │   │   ├── common/              # Button, Input, Modal, Badge, Dropdown, Table
│   │   │   ├── feedback/            # Skeleton, Spinner, Toast, Alert
│   │   │   └── layout/              # Navbar, Sidebar, TenantContextBar
│   │   ├── context/                 # AuthContext, BusinessContext
│   │   ├── features/                # Modular domain features
│   │   │   ├── auth/                # Login, Register, Tenant Switcher
│   │   │   ├── business/            # Profile, Tax Registration, Store Settings
│   │   │   ├── dashboard/           # Metrics, Cash Flow, Alerts
│   │   │   ├── products/            # Catalog, HSN lookup, Decimal Stock Config
│   │   │   ├── inventory/           # Stock levels, Manual Adjustments, Ledger Log
│   │   │   ├── billing/             # POS Checkout, Split Tenders, A4/Thermal Print
│   │   │   ├── sales-returns/       # Credit Note creation, Item Return Modal
│   │   │   ├── purchases/           # PO Generation, Goods Receipt Processing
│   │   │   ├── suppliers/           # Directory, Payment Disbursements, Advances
│   │   │   ├── customers/           # Directory, Statements, Receivables
│   │   │   └── reports/             # GSTR Summaries, Sales Trends, Profit Margins
│   │   ├── hooks/                   # useBarcodeScanner, useCurrency, useDebounce
│   │   ├── lib/                     # Axios instance, money/paise helpers, gstCalc
│   │   ├── routes/                  # ProtectedRoute, TenantGuard, RoleGuard
│   │   └── types/                   # Frontend interfaces
│   ├── tailwind.config.js
│   ├── vite.config.js
│   └── package.json
│
├── server/                          # Node.js + Express Backend
│   ├── src/
│   │   ├── config/                  # DB connection, Environment, Tax tables
│   │   ├── constants/               # Roles, MovementTypes, PaymentMethods, StateCodes
│   │   ├── controllers/             # HTTP Controllers (13 Controllers)
│   │   │   ├── auth.controller.js
│   │   │   ├── business.controller.js
│   │   │   ├── product.controller.js
│   │   │   ├── category.controller.js
│   │   │   ├── inventory.controller.js
│   │   │   ├── invoice.controller.js
│   │   │   ├── payment.controller.js
│   │   │   ├── return.controller.js
│   │   │   ├── purchase.controller.js
│   │   │   ├── goodsReceipt.controller.js
│   │   │   ├── supplier.controller.js
│   │   │   ├── supplierPayment.controller.js
│   │   │   └── report.controller.js
│   │   ├── middleware/              # Cross-cutting middleware
│   │   │   ├── auth.middleware.js   # Verify JWT
│   │   │   ├── tenant.middleware.js # Enforce active membership & businessId
│   │   │   ├── role.middleware.js   # Granular RBAC
│   │   │   ├── csrf.middleware.js   # Double-submit anti-CSRF check
│   │   │   ├── validate.middleware.js # Zod validation schema runner
│   │   │   └── error.middleware.js  # Centralized error handler
│   │   ├── models/                  # Exactly 15 Mongoose Models
│   │   │   ├── Business.js
│   │   │   ├── User.js
│   │   │   ├── Membership.js
│   │   │   ├── Category.js
│   │   │   ├── Product.js
│   │   │   ├── StockMovement.js
│   │   │   ├── Customer.js
│   │   │   ├── Invoice.js
│   │   │   ├── Payment.js           # Customer payments & refunds
│   │   │   ├── SalesReturn.js       # Credit notes & item return records
│   │   │   ├── PurchaseOrder.js     # Commercial order to vendor
│   │   │   ├── GoodsReceipt.js      # Actual inward stock delivery
│   │   │   ├── Supplier.js
│   │   │   ├── SupplierPayment.js   # Vendor disbursements ledger
│   │   │   └── Counter.js           # Tenant-scoped sequence generator
│   │   ├── services/                # Pure business logic & transactional flows
│   │   │   ├── auth.service.js
│   │   │   ├── gst.service.js       # Contextual GST calculation engine
│   │   │   ├── billing.service.js   # Atomic invoice checkout engine
│   │   │   ├── payment.service.js   # Customer payment & refund service
│   │   │   ├── return.service.js    # Item return & credit note workflow
│   │   │   ├── inventory.service.js # Stock reservation & movement ledger
│   │   │   ├── procurement.service.js # PO and GoodsReceipt handling
│   │   │   ├── supplierPayment.service.js # Supplier payment & balance service
│   │   │   └── report.service.js
│   │   ├── utils/
│   │   │   ├── money.js             # Fixed-precision integer paise & scale math
│   │   │   ├── transaction.js       # Official withTransaction retry wrapper
│   │   │   ├── ApiError.js
│   │   │   ├── ApiResponse.js
│   │   │   ├── sequence.js          # FY-based sequence generator
│   │   │   └── logger.js
│   │   ├── validators/              # Zod validation schemas
│   │   ├── app.js
│   │   └── server.js
│   ├── tests/                       # Jest & Supertest Integration Tests
│   │   ├── unit/                    # GST math, fixed-scale paise math, decimal stock
│   │   ├── integration/             # Tenant isolation, ACID rollback, over-receipt check
│   │   └── fixtures/                # Mock seeds
│   ├── .env.example
│   └── package.json
├── e2e/                             # Playwright E2E test suite
│   ├── tests/
│   │   ├── checkout-gst.spec.js
│   │   ├── goods-receipt.spec.js
│   │   └── partial-return-refund.spec.js
│   └── playwright.config.js
└── README.md
```

---

## 4. Complete Database Design (15 Models)

All models explicitly declare `{ timestamps: true }` to support index-driven ordering by `createdAt` / `updatedAt`.

### 4.1 Schema Specifications

#### 1. `Business`
Supports regular GST, composition scheme, and unregistered businesses.
```javascript
const BusinessSchema = new mongoose.Schema({
  legalName: { type: String, required: true, trim: true },
  tradeName: { type: String, trim: true },
  registrationType: { 
    type: String, 
    enum: ['REGULAR_GST', 'COMPOSITION_GST', 'UNREGISTERED'], 
    default: 'UNREGISTERED',
    required: true 
  },
  gstin: { 
    type: String, 
    uppercase: true, 
    trim: true,
    required: function() { return this.registrationType !== 'UNREGISTERED'; },
    match: [/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/, 'Invalid GSTIN format']
  },
  stateCode: { type: String, required: true, minLength: 2, maxLength: 2 },
  address: {
    line1: { type: String, required: true },
    line2: { type: String },
    city: { type: String, required: true },
    state: { type: String, required: true },
    pincode: { type: String, required: true, match: [/^[1-9][0-9]{5}$/, 'Invalid Pincode'] }
  },
  phone: { type: String, required: true },
  email: { type: String, lowercase: true, trim: true },
  invoicePrefix: { type: String, default: 'INV', uppercase: true, trim: true },
  currency: { type: String, default: 'INR' },
  isActive: { type: Boolean, default: true }
}, { timestamps: true });

BusinessSchema.index({ gstin: 1 }, { sparse: true });
```

#### 2. `User`
```javascript
const UserSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  password: { type: String, required: true, select: false },
  phone: { type: String, trim: true },
  isActive: { type: Boolean, default: true }
}, { timestamps: true });
```

#### 3. `Membership`
```javascript
const MembershipSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  businessId: { type: mongoose.Schema.Types.ObjectId, ref: 'Business', required: true, index: true },
  role: { 
    type: String, 
    enum: ['OWNER', 'ADMIN', 'MANAGER', 'CASHIER', 'ACCOUNTANT'], 
    default: 'CASHIER',
    required: true 
  },
  isActive: { type: Boolean, default: true }
}, { timestamps: true });

MembershipSchema.index({ userId: 1, businessId: 1 }, { unique: true });
```

#### 4. `Category`
```javascript
const CategorySchema = new mongoose.Schema({
  businessId: { type: mongoose.Schema.Types.ObjectId, ref: 'Business', required: true, index: true },
  name: { type: String, required: true, trim: true },
  description: { type: String, trim: true },
  isActive: { type: Boolean, default: true }
}, { timestamps: true });

CategorySchema.index({ businessId: 1, name: 1 }, { unique: true });
```

#### 5. `Product`
Stores prices in non-negative integer paise. Quantities and thresholds use `Decimal128`.
```javascript
const ProductSchema = new mongoose.Schema({
  businessId: { type: mongoose.Schema.Types.ObjectId, ref: 'Business', required: true, index: true },
  categoryId: { type: mongoose.Schema.Types.ObjectId, ref: 'Category', required: true },
  name: { type: String, required: true, trim: true },
  sku: { type: String, required: true, uppercase: true, trim: true },
  barcode: { type: String, trim: true },
  hsnCode: { type: String, trim: true },
  unit: { 
    type: String, 
    enum: ['PCS', 'KG', 'MTR', 'LTR', 'BOX', 'PACK'], 
    default: 'PCS' 
  },
  purchasePricePaise: { type: Number, required: true, min: 0, validate: Number.isInteger },
  sellingPricePaise: { type: Number, required: true, min: 0, validate: Number.isInteger },
  isTaxInclusive: { type: Boolean, default: false },
  gstRate: { type: Number, required: true, min: 0 },
  currentStock: { type: mongoose.Schema.Types.Decimal128, default: () => mongoose.Types.Decimal128.fromString("0.000") },
  minStockAlert: { type: mongoose.Schema.Types.Decimal128, default: () => mongoose.Types.Decimal128.fromString("5.000") },
  isActive: { type: Boolean, default: true }
}, { timestamps: true });

ProductSchema.index({ businessId: 1, sku: 1 }, { unique: true });
ProductSchema.index({ businessId: 1, barcode: 1 }, { unique: true, sparse: true });
ProductSchema.index({ businessId: 1, name: "text" });
```

#### 6. `StockMovement`
Signed audit ledger. `referenceModel` is `null` for manual stock adjustments, resolving prior model reference mismatches.
```javascript
const StockMovementSchema = new mongoose.Schema({
  businessId: { type: mongoose.Schema.Types.ObjectId, ref: 'Business', required: true, index: true },
  productId: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', required: true, index: true },
  type: { 
    type: String, 
    enum: ['SALE', 'GOODS_RECEIPT', 'ADJUSTMENT', 'CUSTOMER_RETURN', 'SUPPLIER_RETURN'], 
    required: true 
  },
  quantityDelta: { type: mongoose.Schema.Types.Decimal128, required: true },
  balanceAfter: { type: mongoose.Schema.Types.Decimal128, required: true },
  referenceModel: { 
    type: String, 
    enum: ['Invoice', 'GoodsReceipt', 'SalesReturn', null], 
    default: null 
  },
  referenceId: { 
    type: mongoose.Schema.Types.ObjectId, 
    refPath: 'referenceModel',
    default: null 
  },
  reason: { type: String, trim: true },
  performedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true }
}, { timestamps: true });

StockMovementSchema.index({ businessId: 1, productId: 1, createdAt: -1 });
```

#### 7. `Customer`
```javascript
const CustomerSchema = new mongoose.Schema({
  businessId: { type: mongoose.Schema.Types.ObjectId, ref: 'Business', required: true, index: true },
  name: { type: String, required: true, trim: true },
  phone: { type: String, trim: true },
  email: { type: String, lowercase: true, trim: true },
  isGstRegistered: { type: Boolean, default: false },
  gstin: { 
    type: String, 
    uppercase: true, 
    trim: true,
    required: function() { return this.isGstRegistered; },
    match: [/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/, 'Invalid GSTIN'] 
  },
  stateCode: { type: String, minLength: 2, maxLength: 2 },
  billingAddress: { line1: String, city: String, state: String, pincode: String },
  shippingAddress: { line1: String, city: String, state: String, pincode: String },
  totalPurchasesPaise: { type: Number, default: 0, min: 0, validate: Number.isInteger },
  outstandingBalancePaise: { type: Number, default: 0, validate: Number.isInteger }
}, { timestamps: true });

CustomerSchema.index({ businessId: 1, phone: 1 });
```

#### 8. `Invoice`
Preserves immutable line snapshots and isolates payment status from return/refund statuses.
```javascript
const InvoiceSchema = new mongoose.Schema({
  businessId: { type: mongoose.Schema.Types.ObjectId, ref: 'Business', required: true, index: true },
  invoiceNumber: { type: String, required: true },
  customerId: { type: mongoose.Schema.Types.ObjectId, ref: 'Customer', default: null },
  customerSnapshot: {
    name: { type: String, required: true },
    phone: { type: String },
    gstin: { type: String },
    placeOfSupplyStateCode: { type: String, required: true },
    billingAddress: Object
  },
  businessSnapshot: {
    legalName: { type: String, required: true },
    tradeName: { type: String },
    registrationType: { type: String, required: true },
    gstin: { type: String },
    stateCode: { type: String, required: true },
    address: Object
  },
  isInterState: { type: Boolean, required: true },
  items: [
    {
      productId: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', required: true },
      nameSnapshot: { type: String, required: true },
      skuSnapshot: { type: String, required: true },
      hsnCodeSnapshot: { type: String },
      unitSnapshot: { type: String, required: true },
      quantity: { type: mongoose.Schema.Types.Decimal128, required: true },
      returnedQuantity: { type: mongoose.Schema.Types.Decimal128, default: () => mongoose.Types.Decimal128.fromString("0.000") },
      unitPricePaise: { type: Number, required: true, min: 0, validate: Number.isInteger },
      purchaseCostPaise: { type: Number, required: true, min: 0, validate: Number.isInteger },
      discountPaise: { type: Number, default: 0, min: 0, validate: Number.isInteger },
      taxableValuePaise: { type: Number, required: true, min: 0, validate: Number.isInteger },
      gstRate: { type: Number, required: true, min: 0 },
      cgstRate: { type: Number, default: 0 },
      cgstAmountPaise: { type: Number, default: 0, min: 0, validate: Number.isInteger },
      sgstRate: { type: Number, default: 0 },
      sgstAmountPaise: { type: Number, default: 0, min: 0, validate: Number.isInteger },
      igstRate: { type: Number, default: 0 },
      igstAmountPaise: { type: Number, default: 0, min: 0, validate: Number.isInteger },
      totalTaxPaise: { type: Number, required: true, min: 0, validate: Number.isInteger },
      lineTotalPaise: { type: Number, required: true, min: 0, validate: Number.isInteger }
    }
  ],
  totalTaxableValuePaise: { type: Number, required: true, min: 0, validate: Number.isInteger },
  totalCgstAmountPaise: { type: Number, default: 0, min: 0, validate: Number.isInteger },
  totalSgstAmountPaise: { type: Number, default: 0, min: 0, validate: Number.isInteger },
  totalIgstAmountPaise: { type: Number, default: 0, min: 0, validate: Number.isInteger },
  totalTaxPaise: { type: Number, required: true, min: 0, validate: Number.isInteger },
  roundOffPaise: { type: Number, default: 0, validate: Number.isInteger },
  grandTotalPaise: { type: Number, required: true, min: 0, validate: Number.isInteger },
  paidAmountPaise: { type: Number, default: 0, min: 0, validate: Number.isInteger },
  refundedAmountPaise: { type: Number, default: 0, min: 0, validate: Number.isInteger },
  
  // Independent Status Fields
  paymentStatus: { 
    type: String, 
    enum: ['UNPAID', 'PARTIALLY_PAID', 'PAID'], 
    default: 'UNPAID' 
  },
  returnStatus: {
    type: String,
    enum: ['NONE', 'PARTIALLY_RETURNED', 'FULLY_RETURNED'],
    default: 'NONE'
  },
  refundStatus: {
    type: String,
    enum: ['NONE', 'PARTIALLY_REFUNDED', 'FULLY_REFUNDED'],
    default: 'NONE'
  },
  status: { 
    type: String, 
    enum: ['COMPLETED', 'CANCELLED'], 
    default: 'COMPLETED' 
  },
  cancellationReason: { type: String, trim: true },
  cancelledAt: { type: Date },
  issuedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true }
}, { timestamps: true });

InvoiceSchema.index({ businessId: 1, invoiceNumber: 1 }, { unique: true });
InvoiceSchema.index({ businessId: 1, createdAt: -1 });
```

#### 9. `Payment` (Customer Tenders & Refunds)
Renamed `receivedBy` to `processedBy` to accurately reflect both inbound receipts and outward refunds.
```javascript
const PaymentSchema = new mongoose.Schema({
  businessId: { type: mongoose.Schema.Types.ObjectId, ref: 'Business', required: true, index: true },
  invoiceId: { type: mongoose.Schema.Types.ObjectId, ref: 'Invoice', required: true, index: true },
  salesReturnId: { type: mongoose.Schema.Types.ObjectId, ref: 'SalesReturn', default: null },
  customerId: { type: mongoose.Schema.Types.ObjectId, ref: 'Customer', default: null },
  type: { type: String, enum: ['PAYMENT', 'REFUND'], default: 'PAYMENT', required: true },
  method: { 
    type: String, 
    enum: ['CASH', 'UPI', 'CARD', 'BANK_TRANSFER'], 
    required: true 
  },
  amountPaise: { type: Number, required: true, min: 1, validate: Number.isInteger },
  referenceNumber: { type: String, trim: true },
  note: { type: String, trim: true },
  processedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true }
}, { timestamps: true });

PaymentSchema.index({ businessId: 1, invoiceId: 1 });
PaymentSchema.index({ businessId: 1, createdAt: -1 });
```

#### 10. `SalesReturn` (Credit Notes)
Links each returned item directly to `invoiceItemId` to preserve historical prices, discounts, and taxes.
```javascript
const SalesReturnSchema = new mongoose.Schema({
  businessId: { type: mongoose.Schema.Types.ObjectId, ref: 'Business', required: true, index: true },
  creditNoteNumber: { type: String, required: true },
  invoiceId: { type: mongoose.Schema.Types.ObjectId, ref: 'Invoice', required: true, index: true },
  customerId: { type: mongoose.Schema.Types.ObjectId, ref: 'Customer' },
  items: [
    {
      invoiceItemId: { type: mongoose.Schema.Types.ObjectId, required: true },
      productId: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', required: true },
      returnedQuantity: { type: mongoose.Schema.Types.Decimal128, required: true },
      unitPricePaise: { type: Number, required: true, min: 0, validate: Number.isInteger },
      unitDiscountPaise: { type: Number, default: 0, min: 0, validate: Number.isInteger },
      taxRate: { type: Number, required: true, min: 0 },
      taxRefundAmountPaise: { type: Number, required: true, min: 0, validate: Number.isInteger },
      totalCreditPaise: { type: Number, required: true, min: 0, validate: Number.isInteger }
    }
  ],
  totalCreditAmountPaise: { type: Number, required: true, min: 0, validate: Number.isInteger },
  refundStatus: { 
    type: String, 
    enum: ['PENDING', 'PARTIALLY_REFUNDED', 'FULLY_REFUNDED'], 
    default: 'PENDING' 
  },
  reason: { type: String, required: true, trim: true },
  processedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true }
}, { timestamps: true });

SalesReturnSchema.index({ businessId: 1, creditNoteNumber: 1 }, { unique: true });
SalesReturnSchema.index({ businessId: 1, invoiceId: 1 });
```

#### 11. `PurchaseOrder`
Commercial contract. Does not affect product stock levels.
```javascript
const PurchaseOrderSchema = new mongoose.Schema({
  businessId: { type: mongoose.Schema.Types.ObjectId, ref: 'Business', required: true, index: true },
  supplierId: { type: mongoose.Schema.Types.ObjectId, ref: 'Supplier', required: true, index: true },
  orderNumber: { type: String, required: true },
  items: [
    {
      productId: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', required: true },
      orderedQuantity: { type: mongoose.Schema.Types.Decimal128, required: true },
      totalReceivedQuantity: { type: mongoose.Schema.Types.Decimal128, default: () => mongoose.Types.Decimal128.fromString("0.000") },
      unitCostPaise: { type: Number, required: true, min: 0, validate: Number.isInteger },
      gstRate: { type: Number, default: 0 },
      lineTotalPaise: { type: Number, required: true, min: 0, validate: Number.isInteger }
    }
  ],
  totalAmountPaise: { type: Number, required: true, min: 0, validate: Number.isInteger },
  status: { 
    type: String, 
    enum: ['DRAFT', 'ORDERED', 'PARTIALLY_RECEIVED', 'RECEIVED', 'CANCELLED'], 
    default: 'ORDERED' 
  },
  paymentStatus: {
    type: String,
    enum: ['UNPAID', 'PARTIALLY_PAID', 'PAID'],
    default: 'UNPAID'
  },
  orderedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true }
}, { timestamps: true });

PurchaseOrderSchema.index({ businessId: 1, orderNumber: 1 }, { unique: true });
```

#### 12. `GoodsReceipt`
The definitive document of physical inward delivery. Stock levels increase **only** via `GoodsReceipt`.
```javascript
const GoodsReceiptSchema = new mongoose.Schema({
  businessId: { type: mongoose.Schema.Types.ObjectId, ref: 'Business', required: true, index: true },
  receiptNumber: { type: String, required: true },
  purchaseOrderId: { type: mongoose.Schema.Types.ObjectId, ref: 'PurchaseOrder', required: true, index: true },
  supplierId: { type: mongoose.Schema.Types.ObjectId, ref: 'Supplier', required: true, index: true },
  vendorChallanOrInvoiceNumber: { type: String, trim: true },
  itemsReceived: [
    {
      productId: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', required: true },
      receivedQuantity: { type: mongoose.Schema.Types.Decimal128, required: true },
      unitCostPaise: { type: Number, required: true, min: 0, validate: Number.isInteger },
      totalCostPaise: { type: Number, required: true, min: 0, validate: Number.isInteger }
    }
  ],
  receivedDate: { type: Date, default: Date.now },
  receivedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  notes: { type: String, trim: true }
}, { timestamps: true });

GoodsReceiptSchema.index({ businessId: 1, receiptNumber: 1 }, { unique: true });
GoodsReceiptSchema.index(
  { businessId: 1, supplierId: 1, vendorChallanOrInvoiceNumber: 1 }, 
  { unique: true, sparse: true }
);
```

#### 13. `Supplier`
Tracks vendor account status. Negative balances denote supplier advances/credits.
```javascript
const SupplierSchema = new mongoose.Schema({
  businessId: { type: mongoose.Schema.Types.ObjectId, ref: 'Business', required: true, index: true },
  companyName: { type: String, required: true, trim: true },
  contactPerson: { type: String, trim: true },
  phone: { type: String, required: true },
  email: { type: String, lowercase: true, trim: true },
  isGstRegistered: { type: Boolean, default: false },
  gstin: { 
    type: String, 
    uppercase: true, 
    trim: true,
    required: function() { return this.isGstRegistered; },
    match: [/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/, 'Invalid GSTIN'] 
  },
  stateCode: { type: String, required: true, minLength: 2, maxLength: 2 },
  address: { line1: String, city: String, state: String, pincode: String },
  // Positive: Business owes supplier (Payable). Negative: Business holds advance/credit.
  outstandingBalancePaise: { type: Number, default: 0, validate: Number.isInteger },
  isActive: { type: Boolean, default: true }
}, { timestamps: true });

SupplierSchema.index({ businessId: 1, companyName: 1 });
```

#### 14. `SupplierPayment`
Independent vendor disbursement ledger. Does not require an `invoiceId`.
```javascript
const SupplierPaymentSchema = new mongoose.Schema({
  businessId: { type: mongoose.Schema.Types.ObjectId, ref: 'Business', required: true, index: true },
  paymentNumber: { type: String, required: true },
  supplierId: { type: mongoose.Schema.Types.ObjectId, ref: 'Supplier', required: true, index: true },
  purchaseOrderId: { type: mongoose.Schema.Types.ObjectId, ref: 'PurchaseOrder', default: null, index: true },
  amountPaise: { type: Number, required: true, min: 1, validate: Number.isInteger },
  paymentMethod: { 
    type: String, 
    enum: ['CASH', 'UPI', 'BANK_TRANSFER', 'CHEQUE'], 
    required: true 
  },
  referenceNumber: { type: String, trim: true },
  paymentDate: { type: Date, default: Date.now },
  notes: { type: String, trim: true },
  recordedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true }
}, { timestamps: true });

SupplierPaymentSchema.index({ businessId: 1, paymentNumber: 1 }, { unique: true });
SupplierPaymentSchema.index({ businessId: 1, createdAt: -1 });
```

#### 15. `Counter`
```javascript
const CounterSchema = new mongoose.Schema({
  businessId: { type: mongoose.Schema.Types.ObjectId, ref: 'Business', required: true },
  name: { type: String, required: true },
  seq: { type: Number, default: 0 }
}, { timestamps: true });

CounterSchema.index({ businessId: 1, name: 1 }, { unique: true });
```

---

## 5. Indian GST Calculation Architecture

### 5.1 Business Tax Registration Classification
The tax calculation pipeline evaluates the `Business.registrationType`:

| Registration Type | Output Tax Charged | Document Issued | Mandatory Legal Caption | Input Tax Credit (ITC) |
| :--- | :---: | :---: | :--- | :---: |
| **`REGULAR_GST`** | CGST + SGST or IGST | Tax Invoice | Rule 46 Tax Invoice details | Eligible on valid tax receipts |
| **`COMPOSITION_GST`** | 0% (Zero Output) | Bill of Supply | *"Composition taxable person, not eligible to collect tax on supplies"* | Ineligible (Tax paid out-of-pocket) |
| **`UNREGISTERED`** | 0% (Zero Output) | Bill of Supply / Cash Memo | *"Unregistered dealer, not entitled to collect tax"* | Ineligible |

> [!IMPORTANT]
> **Distinction Between Unregistered Dealer & Exempt Supply**:
> A supply from an unregistered business is not identical to a statutory "Exempt Supply". An exempt supply (e.g. unbranded fresh food under specific HSN codes) is exempt by statute regardless of who sells it. An unregistered business sells potentially taxable goods, but cannot charge tax purely due to registration status.

### 5.2 Contextual Place of Supply (POS) Engine
For `REGULAR_GST` businesses, the tax engine determines whether a transaction is Intra-State or Inter-State based on transaction context:
- **B2B Supply**: Recipient state is determined by the first two digits of the customer's validated GSTIN or registered branch address.
- **B2C Counter Sale (Over-the-Counter)**: POS is the store location state (goods handed over across counter).
- **B2C Shipped Sale**: POS is the state of destination delivery address where movement of goods terminates.

$$\begin{aligned}
\text{If } \text{POS State} == \text{Business State:} \quad & \text{CGST} = \text{round}\left(\frac{\text{Tax}}{2}\right), \quad \text{SGST} = \text{Tax} - \text{CGST}, \quad \text{IGST} = 0 \\
\text{If } \text{POS State} \ne \text{Business State:} \quad & \text{CGST} = 0, \quad \text{SGST} = 0, \quad \text{IGST} = \text{Tax}
\end{aligned}$$

---

## 6. Financial & Stock Precision Strategy

### 6.1 Fixed-Scale Decimal Multiplication
To eliminate JavaScript floating-point errors (e.g., `1.333 * 25000 = 33325.00000000001`), the engine applies a **Fixed-Scale Metric Scaling** rule:

1. Quantities support a maximum of 3 decimal places (milli-units: grams, millilitres, millimetres).
2. The quantity is scaled to an integer:
   $$Q_{\text{milli}} = \text{Math.round}(Q \times 1000)$$
3. The gross line value in paise is calculated using exact integer division with half-up rounding:
   $$\text{grossPaise} = \left\lfloor \frac{Q_{\text{milli}} \times P_{\text{paise}} + 500}{1000} \right\rfloor$$
4. In JavaScript, this is executed using safe `BigInt` arithmetic:
   ```javascript
   export const multiplyQuantityByPrice = (quantityFloat, pricePaise) => {
     const qMilli = BigInt(Math.round(quantityFloat * 1000));
     const pPaise = BigInt(pricePaise);
     // Integer division with 500 added for half-up rounding:
     return Number((qMilli * pPaise + 500n) / 1000n);
   };
   ```

### 6.2 Decimal128 Database Updates
When updating `Decimal128` stock fields in MongoDB via Mongoose, raw JavaScript floats must never be supplied to `$inc` or `$set`. Values must be explicitly converted:
```javascript
import mongoose from 'mongoose';

// Correct typed usage:
const delta = mongoose.Types.Decimal128.fromString(quantityFloat.toFixed(3));
await Product.updateOne({ _id: productId }, { $inc: { currentStock: delta } });
```

---

## 7. Inventory, Procurement & Billing Workflows

### 7.1 GoodsReceipt: Concurrency & Over-Receipt Safeguards
The creation of a `GoodsReceipt` represents physical intake. Over-receipt is strictly prevented using an atomic update with conditional element matching:

```javascript
// Step 1: Validate in session that all items belong to PO and business
const po = await PurchaseOrder.findOne({ _id: poId, businessId }).session(session);
if (!po) throw new ApiError(404, "Purchase Order not found");

for (const item of itemsReceived) {
  const poItem = po.items.find(i => i.productId.toString() === item.productId);
  if (!poItem) {
    throw new ApiError(422, `Product ${item.productId} is not part of this Purchase Order`);
  }
  
  const currentReceived = parseFloat(poItem.totalReceivedQuantity.toString());
  const ordered = parseFloat(poItem.orderedQuantity.toString());
  if (currentReceived + item.receivedQuantity > ordered) {
    throw new ApiError(422, `Cannot receive more than remaining ordered quantity for product ${item.productId}`);
  }
}

// Step 2: Atomic update on PO items received counter
for (const item of itemsReceived) {
  const qtyDecimal = mongoose.Types.Decimal128.fromString(item.receivedQuantity.toFixed(3));
  const updateResult = await PurchaseOrder.findOneAndUpdate(
    {
      _id: poId,
      businessId,
      items: {
        $elemMatch: {
          productId: item.productId,
          // Guarantee that concurrent receipts cannot push total over orderedQuantity
          $expr: {
            $lte: [{ $add: ["$totalReceivedQuantity", qtyDecimal] }, "$orderedQuantity"]
          }
        }
      }
    },
    { $inc: { "items.$.totalReceivedQuantity": qtyDecimal } },
    { session, new: true }
  );
  if (!updateResult) {
    throw new ApiError(409, `Concurrent update conflict or over-receipt for product ${item.productId}`);
  }
  
  // Step 3: Increment stock and append movement ledger
  await Product.updateOne({ _id: item.productId, businessId }, { $inc: { currentStock: qtyDecimal } }, { session });
  await StockMovement.create([{
    businessId,
    productId: item.productId,
    type: 'GOODS_RECEIPT',
    quantityDelta: qtyDecimal,
    balanceAfter: /* snapshot after */,
    referenceModel: 'GoodsReceipt',
    referenceId: goodsReceiptId,
    performedBy: userId
  }], { session });
}
```

### 7.2 SalesReturn: Atomic Return Validation
Partial product returns are validated atomically to ensure cumulative returned quantities never exceed sold quantities:

```javascript
const qtyDecimal = mongoose.Types.Decimal128.fromString(returnItem.quantity.toFixed(3));

const updatedInvoice = await Invoice.findOneAndUpdate(
  {
    _id: invoiceId,
    businessId,
    status: 'COMPLETED',
    items: {
      $elemMatch: {
        _id: returnItem.invoiceItemId,
        $expr: {
          $lte: [{ $add: ["$returnedQuantity", qtyDecimal] }, "$quantity"]
        }
      }
    }
  },
  {
    $inc: { "items.$.returnedQuantity": qtyDecimal }
  },
  { session, new: true }
);

if (!updatedInvoice) {
  throw new ApiError(409, `Cumulative return exceeds original sold quantity or concurrent request conflict`);
}
```

### 7.3 Supplier Payments & Advances
- Supplier payments do not require an `invoiceId`.
- Payments apply directly against `Supplier.outstandingBalancePaise`.
- **Advances**: If a payment exceeds current payables, `Supplier.outstandingBalancePaise` becomes negative. This indicates a debit balance / credit with the vendor, which automatically offsets subsequent `GoodsReceipt` billings.

---

## 8. Transaction Management & Concurrency Safeguards

### 8.1 MongoDB Replica-Set Requirement
Multi-document transactions require a replica-set cluster. Development environments must run `mongod --replSet rs0` or an equivalent Docker container.

### 8.2 Official `withTransaction` Retry Strategy
Version 2.2 adopts the official MongoDB driver `withTransaction` pattern. The session is created outside the transaction block and cleanly ended in an outer `finally` block:

```javascript
import mongoose from 'mongoose';

export const executeTransactionWithRetry = async (operationsCallback) => {
  const session = await mongoose.startSession();
  try {
    // withTransaction automatically handles TransientTransactionError 
    // and UnknownTransactionCommitResult retries internally:
    return await session.withTransaction(async () => {
      return await operationsCallback(session);
    }, {
      readConcern: { level: 'snapshot' },
      writeConcern: { w: 'majority' },
      readPreference: 'primary'
    });
  } finally {
    // Guaranteed to end only after all retries or completions:
    await session.endSession();
  }
};
```

---

## 9. Complete REST API Endpoints

All routes are mounted under `/api/v1` and strictly enforce service-level `{ businessId }` scoping.

### 9.1 Authentication & Memberships
| Method | Path | Auth / Roles | Purpose |
| :--- | :--- | :--- | :--- |
| `POST` | `/auth/register` | Public | Initial user profile registration |
| `POST` | `/auth/login` | Public | Global authentication |
| `GET` | `/auth/me` | Authenticated | Fetch active user profile & active membership |
| `POST` | `/auth/select-tenant` | Authenticated | Verify membership & issue tenant-scoped JWT |
| `POST` | `/auth/refresh` | Public (Cookie) | Renew access token via HttpOnly refresh cookie |
| `POST` | `/auth/logout` | Authenticated | Invalidate session cookies |

### 9.2 Business Configuration
| Method | Path | Auth / Roles | Purpose |
| :--- | :--- | :--- | :--- |
| `GET` | `/business/profile` | All Roles | Fetch store profile & tax registration type |
| `PUT` | `/business/profile` | Owner, Admin | Update registration, GSTIN, address, invoice prefix |
| `GET` | `/business/members` | Owner, Admin | List active staff memberships |

### 9.3 Product Catalog & Categories
| Method | Path | Auth / Roles | Purpose |
| :--- | :--- | :--- | :--- |
| `GET` | `/categories` | All Roles | List product categories |
| `POST` | `/categories` | Admin, Manager | Create category |
| `GET` | `/products` | All Roles | Paginated product search |
| `POST` | `/products` | Admin, Manager | Create product (prices in integer paise, unit, HSN) |
| `PUT` | `/products/:id` | Admin, Manager | Update product attributes |
| `DELETE`| `/products/:id` | Admin | Soft-delete product (`isActive: false`) |

### 9.4 Inventory & Movements
| Method | Path | Auth / Roles | Purpose |
| :--- | :--- | :--- | :--- |
| `GET` | `/inventory/summary` | Admin, Manager, Accountant | Stock valuation & low-stock list |
| `GET` | `/inventory/movements`| Admin, Manager, Accountant | Paginated movement ledger |
| `POST` | `/inventory/adjust` | Admin, Manager | Manual stock reconciliation with signed delta |

### 9.5 Customers
| Method | Path | Auth / Roles | Purpose |
| :--- | :--- | :--- | :--- |
| `GET` | `/customers` | All Roles | Paginated customer search |
| `POST` | `/customers` | All Roles | Register customer profile |
| `GET` | `/customers/:id` | All Roles | Fetch customer details |
| `PUT` | `/customers/:id` | Admin, Manager | Update customer profile |
| `GET` | `/customers/:id/statement`| Admin, Manager, Accountant | Ledger statement (invoices & payments) |

### 9.6 Billing, Returns & Customer Payments
| Method | Path | Auth / Roles | Purpose |
| :--- | :--- | :--- | :--- |
| `POST` | `/invoices` | Cashier, Manager, Admin | Atomic sale checkout |
| `GET` | `/invoices` | All Roles | List invoices with date/payment filters |
| `GET` | `/invoices/:id` | All Roles | Retrieve invoice with snapshots |
| `POST` | `/invoices/:id/cancel`| Admin, Manager | Cancel invoice & reverse stock |
| `GET` | `/invoices/:id/returns`| All Roles | List return history for an invoice |
| `POST` | `/returns` | Admin, Manager | Create Sales Return / Credit Note (partial return) |
| `GET` | `/returns` | Admin, Manager, Accountant | List credit notes |
| `GET` | `/returns/:id` | All Roles | Fetch credit note details |
| `POST` | `/payments` | Cashier, Manager, Admin | Post customer payment against invoice |
| `POST` | `/payments/refund` | Admin, Manager | Issue monetary refund against credit note |

### 9.7 Procurement, Goods Receipts & Supplier Payments
| Method | Path | Auth / Roles | Purpose |
| :--- | :--- | :--- | :--- |
| `GET` | `/suppliers` | Admin, Manager, Accountant | List suppliers |
| `POST` | `/suppliers` | Admin, Manager | Register vendor profile |
| `GET` | `/suppliers/:id` | Admin, Manager, Accountant | Vendor detail & balance |
| `GET` | `/suppliers/:id/payments`| Admin, Manager, Accountant | Payment history for vendor |
| `GET` | `/purchases` | Admin, Manager, Accountant | List purchase orders |
| `POST` | `/purchases` | Admin, Manager | Create Purchase Order (no stock change) |
| `GET` | `/purchases/:id` | Admin, Manager, Accountant | Fetch PO details |
| `GET` | `/purchases/:id/receipts`| Admin, Manager, Accountant | Receipt history for a PO |
| `GET` | `/goods-receipts` | Admin, Manager, Accountant | List goods receipts |
| `GET` | `/goods-receipts/:id` | Admin, Manager, Accountant | Fetch goods receipt details |
| `POST` | `/goods-receipts` | Admin, Manager | Process received delivery (increments stock) |
| `GET` | `/supplier-payments` | Admin, Manager, Accountant | List vendor disbursements |
| `GET` | `/supplier-payments/:id`| Admin, Manager, Accountant | Fetch supplier payment details |
| `POST` | `/supplier-payments` | Admin, Manager | Issue payment/advance to supplier |

### 9.8 Reports & Analytics
| Method | Path | Auth / Roles | Purpose |
| :--- | :--- | :--- | :--- |
| `GET` | `/reports/dashboard` | All Roles | KPIs (Turnover, cash in drawer, alerts) |
| `GET` | `/reports/gst-summary`| Admin, Accountant | Output vs input tax summaries |
| `GET` | `/reports/sales-trend`| Admin, Manager | Time-series data for Recharts |

---

## 10. Error Handling and Validation Strategy

### 10.1 Zod Request Validation
All requests validate against strict Zod schemas ensuring integer paise and valid positive decimal quantities.

```javascript
export const createSalesReturnSchema = z.object({
  body: z.object({
    invoiceId: z.string().regex(/^[0-9a-fA-F]{24}$/, "Invalid Invoice ID"),
    reason: z.string().min(3, "Return reason is required").trim(),
    items: z.array(
      z.object({
        invoiceItemId: z.string().regex(/^[0-9a-fA-F]{24}$/, "Invalid Invoice Item ID"),
        quantity: z.number().positive("Return quantity must be greater than zero")
      })
    ).min(1, "At least one item must be returned")
  })
});
```

### 10.2 Centralized Error Contract
```json
{
  "success": false,
  "statusCode": 422,
  "message": "Cannot receive more than remaining ordered quantity for product 65f2a1...",
  "errors": [],
  "timestamp": "2026-11-18T11:00:00.000Z"
}
```

---

## 11. Testing Strategy

1. **Unit Testing (Jest)**:
   - Fixed-scale BigInt paise multiplication tests covering odd decimal quantities (e.g. `1.123 kg * 3333 paise`).
   - Contextual GST Place of Supply matrix across intra/inter-state scenarios for Regular, Composition, and Unregistered businesses.
2. **Integration Testing (Jest + Supertest + MongoMemoryServer Replica Set)**:
   - Anti-over-receipt test: verify concurrent requests to receive more than PO quantity are rejected.
   - Anti-over-return test: verify cumulative returns exceeding invoice sold quantities are rejected.
   - Transaction retry test: verify simulated `TransientTransactionError` retries seamlessly.
3. **End-to-End Testing (Playwright)**:
   - Full store lifecycle: PO Creation $\rightarrow$ Partial GoodsReceipt $\rightarrow$ Supplier Payment disbursement $\rightarrow$ POS Checkout $\rightarrow$ Partial Return $\rightarrow$ Cash Refund.

---

## 12. Development Roadmap (MVP)

```mermaid
gantt
    title StockFlow v2.2 Development Roadmap (MVP)
    dateFormat  YYYY-MM-DD
    section Phase 1: Core Foundation
    Workspace & Mongo Replica-Set Setup :2026-11-20, 3d
    User, Business & Membership RBAC    :after a1, 4d
    section Phase 2: Catalog & GST
    Product & Category (HSN, Fixed-Scale):after a2, 4d
    Contextual GST Engine & Unit Tests  :after a3, 3d
    section Phase 3: Stock & Procurement
    Decimal Inventory & Movement Ledger :after a4, 3d
    PO & Atomic GoodsReceipt Pipeline   :after a5, 4d
    Supplier Payments & Advances Ledger :after a6, 3d
    section Phase 4: Billing & Returns
    ACID POS Checkout & Sequence Engine :after a7, 5d
    Customer Payments & Split Tenders   :after a8, 3d
    Atomic SalesReturn & Refund Flow    :after a9, 4d
    section Phase 5: Verification & QA
    Reporting, Recharts & Hardening     :after a10, 4d
    Supertest & Playwright E2E Suites   :after a11, 4d
```

---

## 13. Remaining Business Questions & Assumptions

1. **Cheque Clearance & Payment Realization**:
   - *Current assumption*: Supplier payments and customer payments in cheque/bank transfer are considered cleared immediately upon entry in the MVP.
   - *Question*: Is a distinct "Pending Clearance" status required for cheque payments?
2. **Composite Scheme Threshold Alerts**:
   - *Current assumption*: Composition scheme eligibility is manually managed by the business owner.
   - *Question*: Should the system track cumulative annual turnover and alert the user when approaching the ₹1.5 Cr statutory composition limit?

---

*Document saved at `docs/architecture-v2.2.md`. Ready for final review and approval.*
