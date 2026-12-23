import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import { User } from '../models/User.js';
import { Business } from '../models/Business.js';
import { Membership } from '../models/Membership.js';

const MONGODB_URI =
  process.env.MONGODB_URI ||
  'mongodb://127.0.0.1:27018/stockflow?replicaSet=rs0&directConnection=true';

export const seedE2EUser = async () => {
  await mongoose.connect(MONGODB_URI);

  const email = 'owner@stockflow.com';
  let user = await User.findOne({ email });

  if (!user) {
    const salt = await bcrypt.genSalt(10);
    const passwordHash = await bcrypt.hash('Password@123', salt);

    user = await User.create({
      name: 'StockFlow Owner',
      email,
      password: 'Password@123', // User model pre-save hashes this
      phone: '9876543210',
      isActive: true,
    });
    console.log('Created E2E User:', user.email);
  }

  let business = await Business.findOne({ legalName: 'StockFlow Retail Ltd' });
  if (!business) {
    business = await Business.create({
      legalName: 'StockFlow Retail Ltd',
      tradeName: 'StockFlow Superstore',
      registrationType: 'REGULAR_GST',
      gstin: '29ABCDE1234F1Z5',
      stateCode: '29',
      address: {
        line1: '123 Market Street',
        city: 'Bengaluru',
        state: 'Karnataka',
        pincode: '560001',
      },
      phone: '9876543210',
      email: 'store@stockflow.com',
      isActive: true,
    });
    console.log('Created E2E Business:', business.tradeName);
  }

  let membership = await Membership.findOne({ userId: user._id, businessId: business._id });
  if (!membership) {
    membership = await Membership.create({
      userId: user._id,
      businessId: business._id,
      role: 'OWNER',
      isActive: true,
    });
    console.log('Created E2E Membership: OWNER');
  }

  await mongoose.disconnect();
  console.log('Seed completed successfully.');
};

if (process.argv[1]?.endsWith('seedE2E.js')) {
  seedE2EUser()
    .then(() => process.exit(0))
    .catch((err) => {
      console.error('Seed error:', err);
      process.exit(1);
    });
}
