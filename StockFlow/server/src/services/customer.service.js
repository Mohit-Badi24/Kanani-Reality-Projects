import { Customer } from '../models/Customer.js';
import { Invoice } from '../models/Invoice.js';
import { Payment } from '../models/Payment.js';
import { ApiError } from '../utils/ApiError.js';

/**
 * Register a new customer under the active business
 */
export const createCustomer = async ({ businessId, ...data }) => {
  if (data.phone) {
    const existing = await Customer.findOne({ businessId, phone: data.phone });
    if (existing) {
      throw ApiError.conflict(`Customer with phone number ${data.phone} already exists`);
    }
  }

  const customer = new Customer({
    businessId,
    ...data,
  });

  return await customer.save();
};

/**
 * Get paginated list of customers with search filters
 */
export const getCustomers = async (businessId, query = {}) => {
  const page = parseInt(query.page) || 1;
  const limit = parseInt(query.limit) || 20;
  const skip = (page - 1) * limit;

  const filter = { businessId };

  if (query.search) {
    filter.$or = [
      { name: { $regex: query.search, $options: 'i' } },
      { phone: { $regex: query.search, $options: 'i' } },
      { gstin: { $regex: query.search, $options: 'i' } },
      { email: { $regex: query.search, $options: 'i' } },
    ];
  }

  const [customers, totalCount] = await Promise.all([
    Customer.find(filter).sort({ name: 1 }).skip(skip).limit(limit).lean(),
    Customer.countDocuments(filter),
  ]);

  return {
    customers,
    meta: {
      page,
      limit,
      totalCount,
      totalPages: Math.ceil(totalCount / limit),
    },
  };
};

/**
 * Get customer profile by ID
 */
export const getCustomerById = async (businessId, customerId) => {
  const customer = await Customer.findOne({ _id: customerId, businessId }).lean();
  if (!customer) {
    throw ApiError.notFound('Customer not found');
  }
  return customer;
};

/**
 * Update customer details
 */
export const updateCustomer = async (businessId, customerId, updateData) => {
  const customer = await Customer.findOneAndUpdate(
    { _id: customerId, businessId },
    { $set: updateData },
    { new: true, runValidators: true }
  );

  if (!customer) {
    throw ApiError.notFound('Customer not found');
  }

  return customer;
};

/**
 * Fetch customer statement (purchases, payments, and running outstanding balance)
 */
export const getCustomerStatement = async (businessId, customerId) => {
  const customer = await Customer.findOne({ _id: customerId, businessId }).lean();
  if (!customer) {
    throw ApiError.notFound('Customer not found');
  }

  const [invoices, payments] = await Promise.all([
    Invoice.find({ businessId, customerId })
      .select('invoiceNumber grandTotalPaise paidAmountPaise paymentStatus status createdAt')
      .sort({ createdAt: -1 })
      .lean(),
    Payment.find({ businessId, customerId })
      .select('invoiceId type method amountPaise referenceNumber createdAt')
      .sort({ createdAt: -1 })
      .lean(),
  ]);

  return {
    customer,
    summary: {
      totalPurchasesPaise: customer.totalPurchasesPaise,
      outstandingBalancePaise: customer.outstandingBalancePaise,
      totalInvoicesCount: invoices.length,
      totalPaymentsCount: payments.length,
    },
    invoices,
    payments,
  };
};
