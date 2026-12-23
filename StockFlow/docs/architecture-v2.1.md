# StockFlow: Technical Architecture & System Planning (Version 2.1)

**Author:** Technical Lead & Senior Software Architect  
**Project:** StockFlow – SMB Inventory & Billing Management System  
**Revision:** Version 2.1 (Architectural Refinement & Compliance Update)  
**Status:** Ready for Review & Implementation Approval  

---

## 1. Executive Summary & Scope Boundary

StockFlow is an Inventory and Billing Management platform designed for small and medium-sized businesses (SMBs). Version 2.1 refines the system architecture to address real-world operational workflows in Indian commerce, with explicit boundaries between the **Minimum Viable Product (MVP)** and **Future Enhancements**.

### 1.1 Scope Boundaries: MVP vs. Future Extensions

```
┌────────────────────────────────────────────────────────────────────────┐
│                        MVP SCOPE (Version 2.1)                         │
├────────────────────────────────────────────────────────────────────────┤
│ • Single Business & Single Store execution context                     │
│ • Flexible Indian GST Engine (Configurable rates, HSN, POS context)    │
│ • Registered & Unregistered business workflows                         │
│ • Integer-Paise Financial Precision (Zero-float arithmetic)            │
│ • Dual-Layer Decimal Stock (currentStock snapshot + signed movement)   │
│ • GoodsReceipt collection for partial/split procurement deliveries     │
│ • Decoupled Customer & Supplier Payment/Refund Ledgers                 │
│ • Distinct Invoice Cancellation, Product Return, and Refund lifecycles │
│ • Service-layer enforced tenant isolation with Membership verification │
│ • MongoDB Replica-Set ACID Multi-Document Transactions                 │
└───────────────────────────────────┬────────────────────────────────────┘
                                    │ Future Architecture Extensions
                                    ▼
┌────────────────────────────────────────────────────────────────────────┐
│                      FUTURE ENHANCEMENTS (Post-MVP)                     │
├────────────────────────────────────────────────────────────────────────┤
│ • Multi-Store & Multi-Warehouse stock transfers                        │
│ • Batch, Lot, and Expiration Date tracking                             │
│ • Automated GSP API integrations (E-Way Bill & E-Invoicing portals)    │
│ • Composite Tax Scheme automated ledgering                             │
│ • Customer Loyalty and Store Credit subsystem                          │
└────────────────────────────────────────────────────────────────────────┘
```

---

## 2. Revised System Architecture

```mermaid
graph TD
    subgraph ClientLayer ["Client Layer (React 18 + Vite + Tailwind CSS)"]
        UI["Point of Sale & Management UI"]
        State["Zustand / React Query State"]
        Charts["Recharts Analytics"]
    end

    subgraph SecurityGateway ["Security & Middleware Gateway"]
        CORS["CORS & Helmet Protection"]
        CSRF["Anti-CSRF (Double-Submit Token)"]
        RateLimit["Rate Limiting"]
        AuthMid["JWT Authentication"]
        TenantMid["Membership Verification & Tenant Resolver"]
        RoleGuard["RBAC Authorization Guard"]
        ZodValidator["Zod Schema Validation"]
    end

    subgraph ServiceLayer ["Service Domain Layer (Primary Security & Business Logic)"]
        AuthSvc["Auth & Membership Service"]
        TenantSvc["Business & Context Service"]
        GSTEngine["Configurable GST Calculation Engine"]
        BillingSvc["Billing & Invoice Engine"]
        CustPaySvc["Customer Payment & Refund Service"]
        InventorySvc["Inventory & Movement Service"]
        ProcureSvc["Purchase & Goods Receipt Service"]
        SuppPaySvc["Supplier Payment Ledger Service"]
        ReturnSvc["Sales Return & Credit Note Service"]
    end

    subgraph PersistenceLayer ["Persistence Layer (MongoDB 6.0+ Replica Set)"]
        SessionMgr["ACID Transaction Session Manager"]
        Mongoose["Mongoose Models & Schemas"]
        DB[("MongoDB Database Cluster")]
    end

    UI -->|HTTPS / JSON + Auth Cookie| CORS
    CORS --> CSRF --> RateLimit --> AuthMid --> TenantMid --> RoleGuard --> ZodValidator
    ZodValidator --> ServiceLayer
    ServiceLayer --> SessionMgr
    SessionMgr --> Mongoose
    Mongoose --> DB
```

### 2.1 Tenant Isolation Architecture
In Version 2.1, **explicit `businessId` scoping at the Service Layer is the primary and mandatory security boundary**.

1. **Membership Verification Handshake**:
   - The user authenticates with global credentials (`User`).
   - Before any business operations are executed, the backend validates that an active, non-revoked `Membership` record exists matching the `{ userId, businessId, isActive: true }` tuple.
   - The active tenant context is injected into `req.businessId`.
2. **Primary Isolation (Service Layer Enforcement)**:
   - Every database query, update, aggregation pipeline, and deletion executed by the service layer must explicitly include `{ businessId: req.businessId }` in its filter criteria.
   - Mongoose plugins/hooks are maintained strictly as a **secondary defense-in-depth convenience**, because certain native MongoDB operations (e.g., `Model.aggregate()`, bulk write operations, direct MongoDB driver calls) bypass Mongoose middleware hooks.
3. **Cross-Tenant Attack Prevention**:
   - Any attempt to query a resource by ID (e.g., `Product.findById(id)`) must be structured as `Product.findOne({ _id: id, businessId: req.businessId })`. Attempted access across business boundaries produces an HTTP `404 Not Found` to prevent entity existence enumeration.

---

## 3. Updated Folder Structure

```
StockFlow/
├── client/                          # React + Vite Frontend
│   ├── src/
│   │   ├── components/              # Shared UI components
│   │   │   ├── common/              # Button, Input, Modal, Badge, Dropdown, Table
│   │   │   ├── feedback/            # Skeleton, Spinner, Toast, Alert
│   │   │   └── layout/              # Navbar, Sidebar, TenantContextBar
│   │   ├── context/                 # AuthContext, BusinessContext
│   │   ├── features/                # Feature-driven modules
│   │   │   ├── auth/                # Login, Membership selection
│   │   │   ├── business/            # Profile, GST config, Store preferences
│   │   │   ├── dashboard/           # Metrics, alerts, daily cash flow
│   │   │   ├── products/            # Catalog, HSN lookup, price config
│   │   │   ├── inventory/           # Stock levels, decimal adjustments, ledger
│   │   │   ├── billing/             # POS checkout, split tenders, invoice preview
│   │   │   ├── sales-returns/       # Partial returns, credit notes
│   │   │   ├── purchases/           # PO creation, goods receipt tracking
│   │   │   ├── suppliers/           # Vendor directory, payment ledger
│   │   │   ├── customers/           # Directory, GSTIN, receivables ledger
│   │   │   └── reports/             # GSTR-1 summaries, sales trends
│   │   ├── hooks/                   # useBarcodeScanner, useCurrency, useDebounce
│   │   ├── lib/                     # Axios instance, money/paise helpers, gstCalc
│   │   ├── routes/                  # ProtectedRoute, TenantGuard, RoleGuard
│   │   └── types/                   # Interface declarations
│   ├── tailwind.config.js
│   ├── vite.config.js
│   └── package.json
│
├── server/                          # Node.js + Express Backend
│   ├── src/
│   │   ├── config/                  # DB, env, GST rate definitions
│   │   ├── constants/               # Roles, MovementTypes, PaymentMethods, StateCodes
│   │   ├── controllers/             # HTTP mapping & serialization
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
│   │   ├── models/                  # 14 Mongoose Schemas
│   │   │   ├── Business.js
│   │   │   ├── User.js
│   │   │   ├── Membership.js
│   │   │   ├── Product.js
│   │   │   ├── Category.js
│   │   │   ├── StockMovement.js
│   │   │   ├── Invoice.js
│   │   │   ├── Payment.js           # Customer payments & refunds
│   │   │   ├── SalesReturn.js       # Credit notes & item return records
│   │   │   ├── PurchaseOrder.js     # Commercial order to vendor
│   │   │   ├── GoodsReceipt.js      # Actual inward stock delivery
│   │   │   ├── Supplier.js
│   │   │   ├── SupplierPayment.js   # Vendor disbursements ledger
│   │   │   ├── Customer.js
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
│   │   │   ├── money.js             # Paise math, rounding, and formatting
│   │   │   ├── ApiError.js
│   │   │   ├── ApiResponse.js
│   │   │   ├── sequence.js          # FY-based sequence generator
│   │   │   └── logger.js
│   │   ├── validators/              # Zod validation schemas
│   │   ├── app.js
│   │   └── server.js
│   ├── tests/                       # Jest & Supertest Integration Tests
│   │   ├── unit/                    # GST math, paise rounding, decimal stock
│   │   ├── integration/             # Tenant isolation, ACID rollback, concurrency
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

## 4. Complete Database Design

### 4.1 Schema Definitions, Indexes & Validation

#### 1. `Business`
Represents the store or operating entity. GST registration is optional to accommodate small dealers below threshold limits (e.g., ₹20L/₹40L under Indian GST).
```javascript
{
  legalName: { type: String, required: true, trim: true },
  tradeName: { type: String, trim: true },
  isGstRegistered: { type: Boolean, default: false },
  gstin: { 
    type: String, 
    uppercase: true, 
    trim: true,
    required: function() { return this.isGstRegistered; },
    match: [/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/, 'Invalid GSTIN format']
  },
  stateCode: { 
    type: String, 
    required: true, // Operating state is mandatory for Place of Supply determination
    minLength: 2, 
    maxLength: 2 
  },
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
}
// Indexes: { gstin: 1 } (sparse)
```

#### 2. `User`
Global identity credentials.
```javascript
{
  name: { type: String, required: true, trim: true },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  password: { type: String, required: true, select: false },
  phone: { type: String, trim: true },
  isActive: { type: Boolean, default: true }
}
```

#### 3. `Membership`
Tenant-user role mapping.
```javascript
{
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  businessId: { type: mongoose.Schema.Types.ObjectId, ref: 'Business', required: true, index: true },
  role: { 
    type: String, 
    enum: ['OWNER', 'ADMIN', 'MANAGER', 'CASHIER', 'ACCOUNTANT'], 
    default: 'CASHIER',
    required: true 
  },
  isActive: { type: Boolean, default: true }
}
// Compound unique index: { userId: 1, businessId: 1 }
```

#### 4. `Category`
```javascript
{
  businessId: { type: mongoose.Schema.Types.ObjectId, ref: 'Business', required: true, index: true },
  name: { type: String, required: true, trim: true },
  description: { type: String, trim: true },
  isActive: { type: Boolean, default: true }
}
// Compound unique index: { businessId: 1, name: 1 }
```

#### 5. `Product`
Decimal stock support for fractional inventory (`kg`, `ltr`), with configurable non-hardcoded GST rates.
```javascript
{
  businessId: { type: mongoose.Schema.Types.ObjectId, ref: 'Business', required: true, index: true },
  categoryId: { type: mongoose.Schema.Types.ObjectId, ref: 'Category', required: true },
  name: { type: String, required: true, trim: true },
  sku: { type: String, required: true, uppercase: true, trim: true },
  barcode: { type: String, trim: true },
  hsnCode: { type: String, trim: true }, // Optional if business is unregistered
  unit: { 
    type: String, 
    enum: ['PCS', 'KG', 'MTR', 'LTR', 'BOX', 'PACK'], 
    default: 'PCS' 
  },
  purchasePricePaise: { type: Number, required: true, min: 0, validate: Number.isInteger },
  sellingPricePaise: { type: Number, required: true, min: 0, validate: Number.isInteger },
  isTaxInclusive: { type: Boolean, default: false },
  gstRate: { type: Number, required: true, min: 0 }, // Configurable percentage (e.g., 0, 5, 12, 18, 28, or custom)
  currentStock: { type: mongoose.Schema.Types.Decimal128, default: 0 },
  minStockAlert: { type: mongoose.Schema.Types.Decimal128, default: 5 }, // Decimal alert threshold
  isActive: { type: Boolean, default: true }
}
// Compound indexes:
// { businessId: 1, sku: 1 } UNIQUE
// { businessId: 1, barcode: 1 } SPARSE UNIQUE
// { businessId: 1, name: "text" }
```

#### 6. `StockMovement` (Immutable Ledger)
Enforces signed quantities: positive ($+$) for additions, negative ($-$) for deductions.
```javascript
{
  businessId: { type: mongoose.Schema.Types.ObjectId, ref: 'Business', required: true, index: true },
  productId: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', required: true, index: true },
  type: { 
    type: String, 
    enum: ['SALE', 'GOODS_RECEIPT', 'ADJUSTMENT', 'CUSTOMER_RETURN', 'SUPPLIER_RETURN'], 
    required: true 
  },
  quantityDelta: { type: mongoose.Schema.Types.Decimal128, required: true }, // Signed (+/-)
  balanceAfter: { type: mongoose.Schema.Types.Decimal128, required: true },
  referenceModel: { 
    type: String, 
    enum: ['Invoice', 'GoodsReceipt', 'SalesReturn', 'ManualAdjustment'], 
    required: true 
  },
  referenceId: { type: mongoose.Schema.Types.ObjectId, refPath: 'referenceModel' },
  reason: { type: String, trim: true },
  performedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true }
}
// Compound index: { businessId: 1, productId: 1, createdAt: -1 }
```

#### 7. `Customer`
```javascript
{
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
}
// Compound index: { businessId: 1, phone: 1 }
```

#### 8. `Invoice` (Sales Document)
```javascript
{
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
    isGstRegistered: { type: Boolean, required: true },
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
      returnedQuantity: { type: mongoose.Schema.Types.Decimal128, default: 0 }, // Tracks partial returns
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
  paymentStatus: { 
    type: String, 
    enum: ['UNPAID', 'PARTIALLY_PAID', 'PAID'], 
    default: 'UNPAID' 
  },
  status: { 
    type: String, 
    enum: ['COMPLETED', 'CANCELLED'], 
    default: 'COMPLETED' 
  },
  cancellationReason: { type: String, trim: true },
  cancelledAt: { type: Date },
  issuedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true }
}
// Compound unique index: { businessId: 1, invoiceNumber: 1 }
// Index: { businessId: 1, createdAt: -1 }
```

#### 9. `Payment` (Customer Tender & Refund Ledger)
Records individual inbound monetary payments or outward monetary refunds associated with invoices.
```javascript
{
  businessId: { type: mongoose.Schema.Types.ObjectId, ref: 'Business', required: true, index: true },
  invoiceId: { type: mongoose.Schema.Types.ObjectId, ref: 'Invoice', required: true, index: true },
  salesReturnId: { type: mongoose.Schema.Types.ObjectId, ref: 'SalesReturn' }, // Linked if refund is triggered by a return
  customerId: { type: mongoose.Schema.Types.ObjectId, ref: 'Customer' },
  type: { type: String, enum: ['PAYMENT', 'REFUND'], default: 'PAYMENT' },
  method: { 
    type: String, 
    enum: ['CASH', 'UPI', 'CARD', 'BANK_TRANSFER'], 
    required: true 
  },
  amountPaise: { type: Number, required: true, min: 1, validate: Number.isInteger },
  referenceNumber: { type: String, trim: true },
  note: { type: String, trim: true },
  receivedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true }
}
// Compound index: { businessId: 1, invoiceId: 1 }
```

#### 10. `SalesReturn` (Credit Note & Physical Return Record)
Distinct from payment refunds. Represents physical merchandise returned by a customer, creating a credit note and adjusting stock.
```javascript
{
  businessId: { type: mongoose.Schema.Types.ObjectId, ref: 'Business', required: true, index: true },
  creditNoteNumber: { type: String, required: true }, // e.g. "CN/26-27/0001"
  invoiceId: { type: mongoose.Schema.Types.ObjectId, ref: 'Invoice', required: true, index: true },
  customerId: { type: mongoose.Schema.Types.ObjectId, ref: 'Customer' },
  items: [
    {
      productId: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', required: true },
      returnedQuantity: { type: mongoose.Schema.Types.Decimal128, required: true },
      unitRefundRatePaise: { type: Number, required: true, min: 0, validate: Number.isInteger },
      taxRefundAmountPaise: { type: Number, required: true, min: 0, validate: Number.isInteger },
      totalCreditPaise: { type: Number, required: true, min: 0, validate: Number.isInteger }
    }
  ],
  totalCreditAmountPaise: { type: Number, required: true, min: 0, validate: Number.isInteger },
  refundStatus: { type: String, enum: ['PENDING', 'PARTIALLY_REFUNDED', 'FULLY_REFUNDED'], default: 'PENDING' },
  reason: { type: String, required: true, trim: true },
  processedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true }
}
// Compound unique index: { businessId: 1, creditNoteNumber: 1 }
```

#### 11. `PurchaseOrder` (Commercial Order to Supplier)
Captures commercial intent. Does **not** modify inventory counters.
```javascript
{
  businessId: { type: mongoose.Schema.Types.ObjectId, ref: 'Business', required: true, index: true },
  supplierId: { type: mongoose.Schema.Types.ObjectId, ref: 'Supplier', required: true, index: true },
  orderNumber: { type: String, required: true }, // e.g. "PO/26-27/0001"
  items: [
    {
      productId: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', required: true },
      orderedQuantity: { type: mongoose.Schema.Types.Decimal128, required: true },
      totalReceivedQuantity: { type: mongoose.Schema.Types.Decimal128, default: 0 },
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
  orderedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true }
}
// Compound unique index: { businessId: 1, orderNumber: 1 }
```

#### 12. `GoodsReceipt` (Physical Inward Stock Intake)
Represents the actual physical delivery of goods from a supplier. Stock counters and stock movement ledgers update **only** upon creation of a `GoodsReceipt`.
```javascript
{
  businessId: { type: mongoose.Schema.Types.ObjectId, ref: 'Business', required: true, index: true },
  receiptNumber: { type: String, required: true }, // e.g. "GRN/26-27/0001"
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
}
// Compound unique index: { businessId: 1, receiptNumber: 1 }
```

#### 13. `Supplier`
```javascript
{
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
  outstandingBalancePaise: { type: Number, default: 0, validate: Number.isInteger }, // Payables owed to supplier
  isActive: { type: Boolean, default: true }
}
// Compound index: { businessId: 1, companyName: 1 }
```

#### 14. `SupplierPayment` (Vendor Disbursements)
Decoupled payment ledger for supplier payables. Does **not** require an `invoiceId`. Can reference an optional `purchaseOrderId` or apply directly to the supplier's balance.
```javascript
{
  businessId: { type: mongoose.Schema.Types.ObjectId, ref: 'Business', required: true, index: true },
  paymentNumber: { type: String, required: true }, // e.g. "SPAY/26-27/0001"
  supplierId: { type: mongoose.Schema.Types.ObjectId, ref: 'Supplier', required: true, index: true },
  purchaseOrderId: { type: mongoose.Schema.Types.ObjectId, ref: 'PurchaseOrder', default: null, index: true },
  amountPaise: { type: Number, required: true, min: 1, validate: Number.isInteger },
  paymentMethod: { 
    type: String, 
    enum: ['CASH', 'UPI', 'BANK_TRANSFER', 'CHEQUE'], 
    required: true 
  },
  referenceNumber: { type: String, trim: true }, // Cheque number, NEFT/RTGS UTR
  paymentDate: { type: Date, default: Date.now },
  notes: { type: String, trim: true },
  recordedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true }
}
// Compound unique index: { businessId: 1, paymentNumber: 1 }
```

#### 15. `Counter` (Atomic Sequence Generator)
```javascript
{
  businessId: { type: mongoose.Schema.Types.ObjectId, ref: 'Business', required: true },
  name: { type: String, required: true }, // e.g. "inv_FY2627", "grn_FY2627", "spay_FY2627"
  seq: { type: Number, default: 0 }
}
// Compound unique index: { businessId: 1, name: 1 }
```

---

## 5. Indian GST Calculation Architecture

### 5.1 Contextual Place of Supply (POS) Determination
Place of Supply determination cannot be reduced to a mechanical string comparison between two state codes. Version 2.1 defines a contextual evaluator:

```mermaid
graph TD
    Start["Invoice Initialization"] --> CheckReg{"Is Business GST Registered?"}
    CheckReg -->|No| Unreg["Zero Tax Output<br/>(Bill of Supply / Exempt Dealer)"]
    CheckReg -->|Yes| CheckTxType{"Transaction Classification"}
    
    CheckTxType -->|B2B Registered Recipient| B2B["POS = State of Recipient GSTIN<br/>(Or designated shipping branch state)"]
    CheckTxType -->|B2C Over-the-Counter| B2C_OTC["POS = Business Location State Code<br/>(Goods handed over at counter)"]
    CheckTxType -->|B2C Shipped Inter-State| B2C_Ship["POS = Destination Delivery Address State<br/>(Where movement terminates)"]
    
    B2B --> ComparePOS{"POS State == Business State?"}
    B2C_OTC --> ComparePOS
    B2C_Ship --> ComparePOS
    
    ComparePOS -->|Yes| Intra["Intra-State Supply<br/>CGST = Rate / 2<br/>SGST = Rate / 2<br/>IGST = 0"]
    ComparePOS -->|No| Inter["Inter-State Supply<br/>CGST = 0<br/>SGST = 0<br/>IGST = Full Rate"]
```

#### Statutory Verification Notice
> [!IMPORTANT]
> The calculations above provide internal computational consistency for standard sales. Full statutory compliance (e.g., specific rules under Section 10/12 of the IGST Act, Special Economic Zones (SEZ) supplies, export zero-rating with/without LUT, and reverse charge under Section 9(3)/9(4) of the CGST Act) requires operational verification and legal qualification before filing returns.

### 5.2 Dynamic Tax Configuration
Tax slabs are **not** permanently hardcoded into application enums. The database and configuration layer allow dynamic tax percentages:
- Product schemas store `gstRate` as a decimal/number (e.g., `0`, `0.1`, `3`, `5`, `12`, `18`, `28`, `40`).
- If tax schedules change statutorily, new rates can be applied to product records without requiring a code deployment or schema migration.

### 5.3 Integer-Paise Tax Formulas

#### Tax-Exclusive Mode:
1. $\text{Taxable Value} = (\text{unitPricePaise} \times \text{quantity}) - \text{discountPaise}$
2. $\text{totalTaxPaise} = \text{round}\left( \frac{\text{Taxable Value} \times \text{gstRate}}{100} \right)$
3. If Intra-State:
   $$\text{cgstAmountPaise} = \text{round}\left(\frac{\text{totalTaxPaise}}{2}\right), \quad \text{sgstAmountPaise} = \text{totalTaxPaise} - \text{cgstAmountPaise}$$
4. If Inter-State:
   $$\text{igstAmountPaise} = \text{totalTaxPaise}, \quad \text{cgstAmountPaise} = 0, \quad \text{sgstAmountPaise} = 0$$
5. $\text{lineTotalPaise} = \text{Taxable Value} + \text{totalTaxPaise}$

#### Tax-Inclusive Mode:
1. $\text{Gross Inward} = (\text{unitPricePaise} \times \text{quantity}) - \text{discountPaise}$
2. $\text{Taxable Value} = \text{round}\left( \frac{\text{Gross Inward} \times 10000}{10000 + (\text{gstRate} \times 100)} \right)$
3. $\text{totalTaxPaise} = \text{Gross Inward} - \text{Taxable Value}$
4. Distribute CGST/SGST or IGST using the identical split rules above.

---

## 6. Financial & Stock Precision Strategy

### 6.1 Integer-Paise Validation Rules
To prevent fractional cent/paisa leaks and floating-point errors:
- Every monetary field in Mongoose and Zod is explicitly defined as `Number.isInteger` and `.nonnegative()` (except roundOff adjustments, which can be negative).
- Currency inputs from UI forms ($\text{INR}$) are multiplied by $100$ and passed through `Math.round()` prior to Zod validation.

### 6.2 Decimal Stock Quantities & Alerts
- Units such as `KG`, `LTR`, and `MTR` require decimal precision.
- **Storage**: MongoDB `Decimal128` stores values with up to 3 decimal places (e.g., `1.750` kg).
- **Stock Alert Threshold**: `Product.minStockAlert` is stored as `Decimal128`, permitting low stock warnings at fractional quantities (e.g., trigger alert when sugar stock falls below `0.500` kg).

### 6.3 Rounding Standards
1. **Half-Up Rounding**: Applied at all division steps:
   $$\text{round}(x) = \lfloor x + 0.5 \rfloor$$
2. **Line-Item Aggregation**: Grand totals and total tax amounts are computed as the exact sum of individual rounded line items, ensuring printed line items match document totals down to the paisa.
3. **Invoice Round-Off**: Final payable totals round to the nearest whole rupee:
   $$\text{roundOffPaise} = (100 - (\text{rawTotal} \pmod{100})) \pmod{100}$$
   Adjusted downward if remainder $< 50$ paise.

---

## 7. Inventory, Procurement & Billing Workflows

### 7.1 Procurement & Goods Receipt Workflow

```mermaid
sequenceDiagram
    autonumber
    actor Manager as Store Manager
    participant API as Procurement Controller
    participant Service as Procurement Service
    participant DB as MongoDB Session (ACID)

    Note over Manager,DB: Stage 1: Commercial Order (No Stock Impact)
    Manager->>API: POST /api/v1/purchases (Supplier, Items, Cost)
    API->>Service: createPurchaseOrder(payload)
    Service->>DB: PurchaseOrder.create(status: 'ORDERED')
    DB-->>Manager: PO Created (PO/26-27/0001)

    Note over Manager,DB: Stage 2: Physical Receipt of Goods (Stock Increases)
    Manager->>API: POST /api/v1/goods-receipts { poId, itemsReceived }
    API->>Service: processGoodsReceipt(payload)
    Service->>DB: session.startTransaction()

    loop For each received item
        Service->>DB: Product.updateOne({ _id: item.productId, businessId }, { $inc: { currentStock: item.qty } })
        Service->>DB: StockMovement.create(type: 'GOODS_RECEIPT', quantityDelta: +item.qty)
        Service->>DB: PurchaseOrder.updateOne(increment totalReceivedQuantity)
    end

    Service->>DB: GoodsReceipt.create(receiptNumber, itemsReceived)
    Service->>DB: Supplier.updateOne({ _id: supplierId }, { $inc: { outstandingBalancePaise: totalCostPaise } })

    Service->>DB: session.commitTransaction()
    DB-->>Manager: Goods Receipt Confirmed (Stock & Payables Updated)
```

### 7.2 Supplier Payment Workflow
Supplier payments are independent of sales invoices:
1. Manager issues payment to a supplier via `POST /api/v1/supplier-payments`.
2. Inside an ACID session:
   - Create `SupplierPayment` document (`amountPaise`, `paymentMethod`, `referenceNumber`).
   - Decrement `Supplier.outstandingBalancePaise` by `amountPaise`.
   - If linked to a `purchaseOrderId`, check if order is fully paid and update `PurchaseOrder.paymentStatus`.
3. Commit transaction.

### 7.3 Point of Sale Checkout (Atomic Sales Workflow)
1. Cashier submits cart payload with customer and tender details.
2. Inside an ACID session:
   - **Atomic Stock Check & Decrement**:
     ```javascript
     const updateResult = await Product.findOneAndUpdate(
       { 
         _id: item.productId, 
         businessId: req.businessId, 
         currentStock: { $gte: item.quantity } 
       },
       { $inc: { currentStock: -item.quantity } },
       { session, new: true }
     );
     if (!updateResult) {
       throw new ApiError(409, `Insufficient stock for product ${item.name}`);
     }
     ```
   - Insert `StockMovement` with `type: 'SALE'` and `quantityDelta: -item.quantity`.
   - Generate sequence number from `Counter` (`INV/26-27/XXXX`).
   - Create `Invoice` with immutable item and GST snapshots.
   - For each tender, create a `Payment` record with `type: 'PAYMENT'`.
3. Commit transaction.

### 7.4 Distinct Return, Refund & Cancellation Lifecycles

Version 2.1 strictly separates three distinct operational scenarios:

```
┌────────────────────────────────────────────────────────────────────────┐
│ 1. INVOICE CANCELLATION (Void Error)                                   │
├────────────────────────────────────────────────────────────────────────┤
│ • Triggered when an entire sale was entered by mistake.                │
│ • Full reversal: Stock is returned (+), Invoice status -> CANCELLED.   │
│ • Compensating REFUND Payment record created to balance register cash. │
└────────────────────────────────────────────────────────────────────────┘

┌────────────────────────────────────────────────────────────────────────┐
│ 2. PHYSICAL PRODUCT RETURN (Partial / Full Sales Return)               │
├────────────────────────────────────────────────────────────────────────┤
│ • Customer returns 1 out of 5 items days later.                        │
│ • Creates a SalesReturn (Credit Note) record with its own sequence.   │
│ • Only returned items increment currentStock (+).                      │
│ • Updates Invoice.items[x].returnedQuantity for complete audit trail.  │
│ • Does NOT automatically distribute cash out of the register.          │
└───────────────────────────────────┬────────────────────────────────────┘
                                    │ Generates Credit / Entitlement
                                    ▼
┌────────────────────────────────────────────────────────────────────────┐
│ 3. MONETARY REFUND (Cash / UPI / Ledger Settlement)                    │
├────────────────────────────────────────────────────────────────────────┤
│ • Dedicated payout transaction: POST /api/v1/payments/refund           │
│ • References SalesReturn or Invoice.                                   │
│ • Inserts Payment record with type: 'REFUND' and amountPaise.          │
│ • Decrements store drawer or customer receivable balance.              │
└────────────────────────────────────────────────────────────────────────┘
```

---

## 8. Transaction Management & Concurrency Safeguards

### 8.1 MongoDB Replica-Set Requirement
> [!WARNING]
> Multi-document transactions in MongoDB **require a replica set cluster architecture**. Standalone MongoDB instances (`mongod` without `--replSet`) do not support `session.startTransaction()` and will throw runtime exceptions.

- **Local Development**: Must be executed with a single-node replica set:
  ```bash
  mongod --dbpath /data/db --replSet rs0
  # Initiate replica set in mongo shell:
  rs.initiate()
  ```
  *(Or via Docker Compose with a replica-set entrypoint script).*
- **Staging & Production**: Requires MongoDB Atlas or a self-hosted 3-node replica set cluster.

### 8.2 Transient Transaction Error Handling & Retries
Concurrent transactions targeting the same product documents can encounter write conflicts. The service layer wraps transactional operations in a retry utility:

```javascript
export const executeTransactionWithRetry = async (operationsCallback) => {
  const session = await mongoose.startSession();
  let attempts = 0;
  const maxAttempts = 3;

  while (attempts < maxAttempts) {
    try {
      session.startTransaction({
        readConcern: { level: 'snapshot' },
        writeConcern: { w: 'majority' }
      });
      const result = await operationsCallback(session);
      await session.commitTransaction();
      return result;
    } catch (error) {
      await session.abortTransaction();
      // Retry only on transient write conflicts / network blips
      if (error.hasErrorLabel && error.hasErrorLabel('TransientTransactionError') && attempts < maxAttempts - 1) {
        attempts++;
        continue;
      }
      throw error;
    } finally {
      if (attempts === maxAttempts || !session.inTransaction()) {
        await session.endSession();
      }
    }
  }
};
```

---

## 9. Updated REST API Endpoints

All routes are mounted under `/api/v1`.

### 9.1 Business & Memberships
| Method | Path | Auth / Roles | Purpose |
| :--- | :--- | :--- | :--- |
| `POST` | `/auth/login` | Public | Global authentication |
| `POST` | `/auth/select-tenant` | Authenticated | Validate membership and issue scoped token |
| `GET` | `/business/profile` | All Roles | Fetch store settings and GST profile |
| `PUT` | `/business/profile` | Owner, Admin | Update legal name, address, GSTIN registration |
| `GET` | `/business/members` | Owner, Admin | List users and roles |

### 9.2 Product Catalog
| Method | Path | Auth / Roles | Purpose |
| :--- | :--- | :--- | :--- |
| `GET` | `/categories` | All Roles | List categories |
| `POST` | `/categories` | Admin, Manager | Create category |
| `GET` | `/products` | All Roles | Paginated catalog search |
| `POST` | `/products` | Admin, Manager | Create product (HSN, unit, prices in paise, tax rate) |
| `PUT` | `/products/:id` | Admin, Manager | Update product attributes |
| `DELETE`| `/products/:id` | Admin | Soft-delete product |

### 9.3 Inventory & Stock Movements
| Method | Path | Auth / Roles | Purpose |
| :--- | :--- | :--- | :--- |
| `GET` | `/inventory/summary` | Admin, Manager, Accountant | Stock valuation & low-stock list |
| `GET` | `/inventory/movements`| Admin, Manager, Accountant | Paginated signed movement audit trail |
| `POST` | `/inventory/adjust` | Admin, Manager | Manual stock reconciliation with signed delta |

### 9.4 Billing, Returns & Customer Payments
| Method | Path | Auth / Roles | Purpose |
| :--- | :--- | :--- | :--- |
| `POST` | `/invoices` | Cashier, Manager, Admin | Atomic sale checkout |
| `GET` | `/invoices` | All Roles | List invoices with filters |
| `GET` | `/invoices/:id` | All Roles | Retrieve invoice with snapshots |
| `POST` | `/invoices/:id/cancel`| Admin, Manager | Full invoice cancellation & stock restoration |
| `POST` | `/returns` | Admin, Manager | Create Sales Return / Credit Note (partial return) |
| `POST` | `/payments` | Cashier, Manager, Admin | Post customer payment against invoice |
| `POST` | `/payments/refund` | Admin, Manager | Issue monetary refund against return/invoice |

### 9.5 Procurement, Goods Receipts & Supplier Payments
| Method | Path | Auth / Roles | Purpose |
| :--- | :--- | :--- | :--- |
| `GET` | `/suppliers` | Admin, Manager, Accountant | List suppliers |
| `POST` | `/suppliers` | Admin, Manager | Register supplier profile |
| `GET` | `/purchases` | Admin, Manager, Accountant | List purchase orders |
| `POST` | `/purchases` | Admin, Manager | Create Purchase Order (no stock change) |
| `POST` | `/goods-receipts` | Admin, Manager | Process received delivery (increments stock) |
| `GET` | `/supplier-payments` | Admin, Manager, Accountant | List vendor disbursements |
| `POST` | `/supplier-payments` | Admin, Manager | Issue payment to supplier (reduces payables) |

### 9.6 Reports & Analytics
| Method | Path | Auth / Roles | Purpose |
| :--- | :--- | :--- | :--- |
| `GET` | `/reports/dashboard` | All Roles | KPIs (Turnover, low stock, register status) |
| `GET` | `/reports/gst-summary`| Admin, Accountant | Tax collected breakdown (B2B vs B2C) |
| `GET` | `/reports/sales-trend`| Admin, Manager | Daily/monthly charts for Recharts |

---

## 10. Error Handling and Validation Strategy

### 10.1 Zod Request Validation
All endpoints enforce runtime request validation.

*Example: Goods Receipt Schema*
```javascript
export const createGoodsReceiptSchema = z.object({
  body: z.object({
    purchaseOrderId: z.string().regex(/^[0-9a-fA-F]{24}$/, "Invalid Purchase Order ID"),
    vendorChallanOrInvoiceNumber: z.string().trim().optional(),
    itemsReceived: z.array(
      z.object({
        productId: z.string().regex(/^[0-9a-fA-F]{24}$/, "Invalid Product ID"),
        receivedQuantity: z.number().positive("Received quantity must be positive"),
        unitCostPaise: z.number().int().nonnegative("Unit cost must be non-negative integer paise")
      })
    ).min(1, "At least one item must be received")
  })
});
```

### 10.2 Centralized Error Response Contract
All error responses adhere to a consistent contract:
```json
{
  "success": false,
  "statusCode": 409,
  "message": "Insufficient stock for SKU-WIDGET-01",
  "errors": [
    {
      "field": "items[0].quantity",
      "issue": "Requested 5.000, available 2.500"
    }
  ],
  "timestamp": "2026-11-18T10:45:00.000Z"
}
```

---

## 11. Testing Strategy

```mermaid
graph LR
    subgraph TestingPyramid ["Quality Assurance Pyramid"]
        direction TB
        E2E["Playwright E2E Tests<br/>Complete POS checkout, goods receipt verification, partial return"]
        Integration["Jest + Supertest + MongoMemoryServer (Replica Set)<br/>ACID rollbacks, supplier payments, multi-tenant boundary checks"]
        Unit["Jest Unit Tests<br/>GST Place of Supply logic, paise rounding, decimal conversions"]
    end
```

### 11.1 Unit Testing (Jest)
- **Place of Supply Logic**: Test B2B with registered addresses, B2C counter pickup, B2C inter-state delivery.
- **Integer Arithmetic & Rounding**: Edge cases with 0.1%, 3%, 5%, 18% tax rates on fractional paise line totals.
- **Decimal Stock Conversions**: Validation that metric units preserve 3 decimal places without rounding float errors.

### 11.2 Integration Testing (Jest + Supertest)
- **Tenant Boundary Leak Test**: Attempting to query or modify entities belonging to another `businessId` returns HTTP 404.
- **Goods Receipt Stock Increment Test**: Verifying that creating a PO does *not* alter stock, but completing a `GoodsReceipt` increases stock and logs signed movements.
- **Supplier Payment & Balance Test**: Validating that supplier payments decrement payables without requiring an invoice ID.
- **Concurrency & Anti-Overselling Test**: Simultaneous checkout requests against a product with limited decimal stock (`2.500 kg`).

### 11.3 End-to-End Testing (Playwright)
- End-to-end POS workflow: Login $\rightarrow$ Tenant Context $\rightarrow$ Barcode Scan $\rightarrow$ Tender Split Cash/UPI $\rightarrow$ Print GST Invoice.
- Procurement flow: PO Draft $\rightarrow$ Goods Receipt partial delivery $\rightarrow$ Supplier Payment disbursement.
- Sales Return flow: Partial return of 1 item $\rightarrow$ Credit Note generation $\rightarrow$ Partial monetary refund.

---

## 12. Architectural Decisions & Trade-Offs

| Decision | Selected Approach | Alternative Considered | Architectural Trade-Off & Justification |
| :--- | :--- | :--- | :--- |
| **Tenant Isolation Mechanism** | Explicit Service-Layer Query Filtering | Relying solely on Mongoose pre-hooks | Mongoose hooks do not catch aggregation pipelines or direct driver commands. Service-layer filtering ensures deterministic tenant isolation across all DB operations. |
| **Procurement Receiving** | Dedicated `GoodsReceipt` Collection | Mutating `PurchaseOrder` in place | Direct mutations destroy the audit history of staggered deliveries. `GoodsReceipt` preserves the record of who received what quantity and when. |
| **Supplier Payments** | Independent `SupplierPayment` Collection | Overloading the sales `Payment` collection | Customer payments (tied to sales invoices) and supplier disbursements (tied to vendors and POs) have divergent lifecycles and metadata. Decoupling ensures schema clarity and clean balance tracking. |
| **Sales Returns vs Refunds** | Distinct `SalesReturn` & `Payment` entities | Treating refund as an invoice update | Merging returns and refunds makes it impossible to track store credit, partial returns, or delayed cash payouts. Decoupling preserves complete forensic traceability. |
| **GST Flexibility** | Configurable Rates in Product/DB | Hardcoded Enum `[0, 5, 12, 18, 28]` | Tax rates are statutory variables subject to governmental changes. Storing rates dynamically prevents costly code refactors when tax schedules are updated. |

---

## 13. Updated Development Roadmap

```mermaid
gantt
    title StockFlow v2.1 Development Roadmap (MVP)
    dateFormat  YYYY-MM-DD
    section Phase 1: Core Foundation
    Workspace & Mongo Replica-Set Setup :2026-11-20, 3d
    User, Business & Membership RBAC    :after a1, 4d
    section Phase 2: Catalog & GST
    Product & Category (HSN, Dynamic GST):after a2, 4d
    Contextual GST Engine & Unit Tests  :after a3, 3d
    section Phase 3: Stock & Procurement
    Decimal Inventory & Stock Movements :after a4, 3d
    Purchase Orders & GoodsReceipt Engine:after a5, 4d
    Supplier Payments & Payables Ledger :after a6, 3d
    section Phase 4: Billing & Returns
    ACID POS Checkout & Counter Sequence:after a7, 5d
    Customer Payments & Split Tenders   :after a8, 3d
    Partial Returns & Refund Workflows  :after a9, 4d
    section Phase 5: Verification & QA
    Reporting, Recharts & Hardening     :after a10, 4d
    Supertest & Playwright E2E Suites   :after a11, 4d
```

### Milestone Deliverables

- **Milestone 1: Identity, Multi-Tenancy & Memberships (Days 1–7)**
  - `User`, `Business` (registered & unregistered), and `Membership` models.
  - Contextual authentication pipeline with active membership validation.
  - Service-layer tenant-filtering standards.

- **Milestone 2: Catalog & Contextual GST Engine (Days 8–14)**
  - Category and Product models with decimal stock thresholds and dynamic GST rates.
  - Contextual Place of Supply calculator (B2B recipient vs B2C counter pickup/shipping).
  - Integer-paise tax inclusive/exclusive math with Jest unit tests.

- **Milestone 3: Decimal Inventory & Procurement Lifecycle (Days 15–24)**
  - Signed `StockMovement` ledger with decimal metric support.
  - `PurchaseOrder` lifecycle and dedicated `GoodsReceipt` receiving workflow.
  - `SupplierPayment` service tracking supplier outstanding balances.

- **Milestone 4: Transactional Billing, Returns & Refunds (Days 25–36)**
  - Concurrency-safe ACID checkout with atomic stock decrement.
  - Decoupled `Payment` ledger (Cash, UPI, Split payments).
  - Dedicated `SalesReturn` (Credit Note) and refund execution pipeline.
  - Thermal receipt and A4 GST invoice view in React.

- **Milestone 5: Verification, Testing & Hardening (Days 37–44)**
  - Comprehensive Jest integration tests (simulated replica-set rollbacks and write conflicts).
  - Playwright E2E suites verifying checkout, goods receipt, and partial returns.
  - Operational audit and documentation sign-off.

---

## 14. Remaining Business Questions & Assumptions

The following operational questions remain open for business validation:

1. **State-Specific Cess & Surcharges**:
   - *Current assumption*: Standard GST (CGST, SGST, IGST) is supported. Compensation Cess (e.g., on luxury items, tobacco, or automobiles) is excluded from the MVP.
   - *Question*: Does your product catalog include goods subject to additional compensation cess?
2. **Composition Scheme Handling**:
   - *Current assumption*: Businesses are either regular GST-registered or unregistered. Composition scheme dealers (who pay flat 1% or 5% turnover tax and cannot collect tax from customers) are treated as non-tax-invoicing entities in the MVP.
   - *Question*: Is formal composition scheme turnover reporting required in the initial milestone?
3. **Credit Notes & Customer Ledger Balances**:
   - *Current assumption*: When a customer returns goods, the credit note can immediately trigger a cash/UPI refund or reduce outstanding balance. Maintaining a persistent "Store Wallet / Store Credit" balance for future purchases is scheduled for Phase 6.
   - *Question*: Should store credit balances be spendable directly in the POS cart for the MVP?

---

*Document saved at `docs/architecture-v2.1.md`. Ready for final review and approval.*
