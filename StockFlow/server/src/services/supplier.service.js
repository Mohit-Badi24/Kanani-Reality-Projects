import { Supplier } from '../models/Supplier.js';
import { ApiError } from '../utils/ApiError.js';
import { escapeRegex } from '../utils/regex.js';

export const createSupplier = async ({
  businessId,
  companyName,
  contactPerson,
  phone,
  email,
  gstin,
  stateCode,
  address,
}) => {
  const safePattern = `^${escapeRegex(companyName)}$`;
  const existing = await Supplier.findOne({
    businessId,
    companyName: { $regex: new RegExp(safePattern, 'i') },
  });

  if (existing) {
    throw ApiError.conflict(`Supplier with company name '${companyName}' already exists`);
  }

  const supplier = new Supplier({
    businessId,
    companyName: companyName.trim(),
    contactPerson: contactPerson ? contactPerson.trim() : '',
    phone: phone.trim(),
    email: email ? email.trim().toLowerCase() : '',
    gstin: gstin ? gstin.trim().toUpperCase() : '',
    stateCode: stateCode ? stateCode.trim() : (gstin ? gstin.slice(0, 2) : ''),
    address: address || {},
    outstandingBalancePaise: 0,
    isActive: true,
  });

  return await supplier.save();
};

export const getSuppliers = async (businessId, query = {}) => {
  const page = Math.max(1, parseInt(query.page, 10) || 1);
  const limit = Math.min(100, Math.max(1, parseInt(query.limit, 10) || 20));
  const skip = (page - 1) * limit;

  const filter = { businessId };
  if (query.isActive !== undefined) {
    filter.isActive = query.isActive === 'true' || query.isActive === true;
  }

  if (query.search) {
    const s = escapeRegex(query.search);
    filter.$or = [
      { companyName: { $regex: s, $options: 'i' } },
      { contactPerson: { $regex: s, $options: 'i' } },
      { phone: { $regex: s, $options: 'i' } },
      { gstin: { $regex: s, $options: 'i' } },
    ];
  }

  const [suppliers, totalCount] = await Promise.all([
    Supplier.find(filter).sort({ companyName: 1 }).skip(skip).limit(limit).lean(),
    Supplier.countDocuments(filter),
  ]);

  return {
    suppliers,
    meta: {
      page,
      limit,
      totalCount,
      totalPages: Math.ceil(totalCount / limit),
    },
  };
};

export const getSupplierById = async (businessId, supplierId) => {
  const supplier = await Supplier.findOne({ _id: supplierId, businessId }).lean();
  if (!supplier) {
    throw ApiError.notFound('Supplier not found');
  }
  return supplier;
};

export const updateSupplier = async (businessId, supplierId, updateData) => {
  if (updateData.companyName) {
    const safePattern = `^${escapeRegex(updateData.companyName)}$`;
    const existing = await Supplier.findOne({
      _id: { $ne: supplierId },
      businessId,
      companyName: { $regex: new RegExp(safePattern, 'i') },
    });
    if (existing) {
      throw ApiError.conflict(`Another supplier with name '${updateData.companyName}' already exists`);
    }
  }

  // Prevent direct mutation of balance through update API
  if ('outstandingBalancePaise' in updateData) {
    delete updateData.outstandingBalancePaise;
  }

  const supplier = await Supplier.findOneAndUpdate(
    { _id: supplierId, businessId },
    { $set: updateData },
    { new: true, runValidators: true }
  );

  if (!supplier) {
    throw ApiError.notFound('Supplier not found');
  }

  return supplier;
};

export const deleteSupplier = async (businessId, supplierId) => {
  const supplier = await Supplier.findOneAndUpdate(
    { _id: supplierId, businessId },
    { $set: { isActive: false } },
    { new: true }
  );

  if (!supplier) {
    throw ApiError.notFound('Supplier not found');
  }

  return supplier;
};
