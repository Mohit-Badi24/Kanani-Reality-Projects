import mongoose from 'mongoose';
import Enquiry from '../models/Enquiry.js';
import Favorite from '../models/Favorite.js';
import ImportedProperty from '../models/ImportedProperty.js';
import Property, { extractSearchTokens } from '../models/Property.js';
import PropertyHistory from '../models/PropertyHistory.js';
import PropertyImportLog from '../models/PropertyImportLog.js';
import PropertySource from '../models/PropertySource.js';
import Review from '../models/Review.js';
import Session from '../models/Session.js';
import SyncLock from '../models/SyncLock.js';
import User from '../models/User.js';

const DB_URI = 'mongodb://127.0.0.1:27017/estatedesk_module8_bench';

const summarizePlan = (explainOut) => {
  const stats = explainOut.executionStats || {};
  const stageTree = JSON.stringify(explainOut.queryPlanner?.winningPlan || {});
  const execTree = JSON.stringify(stats.executionStages || {});
  const indexMatch = stageTree.match(/"indexName":"([^"]+)"/);
  const hasCollScan = stageTree.includes('"stage":"COLLSCAN"') || execTree.includes('"stage":"COLLSCAN"');
  const hasInMemorySort = stageTree.includes('"stage":"SORT"') || execTree.includes('"stage":"SORT"');
  return {
    winningStage: explainOut.queryPlanner?.winningPlan?.stage || 'UNKNOWN',
    indexUsed: indexMatch ? indexMatch[1] : hasCollScan ? 'COLLSCAN' : 'NONE',
    hasCollScan,
    hasInMemorySort,
    nReturned: stats.nReturned,
    totalKeysExamined: stats.totalKeysExamined,
    totalDocsExamined: stats.totalDocsExamined,
    executionTimeMillis: stats.executionTimeMillis,
  };
};

const run = async () => {
  await mongoose.connect(DB_URI, { serverSelectionTimeoutMS: 5000 });
  await mongoose.connection.dropDatabase();

  const models = [
    User,
    Session,
    Property,
    Favorite,
    Review,
    Enquiry,
    ImportedProperty,
    PropertySource,
    PropertyImportLog,
    PropertyHistory,
    SyncLock,
  ];

  await Promise.all(models.map((m) => m.syncIndexes()));

  const admin = await User.create({
    name: 'Bench Admin',
    email: 'bench-admin@estatedesk.test',
    password: 'BenchPassword123!',
    role: 'admin',
  });

  const propTypes = ['Apartment', 'Villa', 'House', 'Commercial'];
  const listTypes = ['Buy', 'Rent'];
  const cities = [
    'Bodakdev, Ahmedabad',
    'South Bopal, Ahmedabad',
    'Satellite, Ahmedabad',
    'Thaltej, Ahmedabad',
    'Prahlad Nagar, Ahmedabad',
    'Bandra West, Mumbai',
  ];
  const baseTime = Date.now() - 100 * 86400 * 1000;
  const propsBulk = [];

  for (let i = 0; i < 2600; i += 1) {
    const pType = propTypes[i % propTypes.length];
    const lType = listTypes[i % listTypes.length];
    const loc = cities[i % cities.length];
    const price = lType === 'Rent' ? 25000 + (i % 80) * 1500 : 4500000 + (i % 150) * 350000;
    const areaSqFt = 750 + (i % 50) * 65;
    const title = `${(i % 4) + 1} BHK ${pType} Residence #${i} in ${loc.split(',')[0]}`;
    const description = `Benchmark architectural property ${i} situated in ${loc} with landscaped courtyard and parking.`;
    propsBulk.push({
      title,
      description,
      price,
      propertyType: pType,
      listingType: lType,
      location: loc,
      bedrooms: (i % 4) + 1,
      bathrooms: (i % 3) + 1,
      areaSqFt,
      imageUrl: `https://cdn.example.com/prop-${i % 20}.jpg`,
      amenities: ['Clubhouse', '24x7 Security', 'Power Backup'],
      availabilityStatus: i % 25 === 0 ? 'Sold' : 'Available',
      approvalStatus: i % 30 === 0 ? 'Pending Approval' : 'Approved',
      searchTokens: extractSearchTokens({ title, location: loc, description }),
      createdBy: admin._id,
      createdAt: new Date(baseTime + i * 3000000),
      updatedAt: new Date(baseTime + i * 3000000),
    });
  }
  await Property.collection.insertMany(propsBulk);

  const impBulk = [];
  const reviewStates = ['pending_review', 'approved', 'rejected'];
  const srcStatuses = ['available', 'not_seen', 'pending_verification', 'sold', 'removed'];
  for (let i = 0; i < 1000; i += 1) {
    const city = i % 2 === 0 ? 'Ahmedabad' : 'Surat';
    const locality = cities[i % cities.length].split(',')[0];
    impBulk.push({
      sourceName: 'Synthetic Test',
      sourceSlug: i % 5 === 0 ? 'partner_fixture' : 'synthetic_test',
      sourceListingId: `syn-${i}`,
      sourceUrl: `https://partner.example.com/listing/${i}`,
      sourceRecordKey: `synthetic_test::syn-${i}`,
      firstImportedAt: new Date(baseTime + i * 1000000),
      lastImportedAt: new Date(baseTime + i * 1000000),
      lastSeenAt: new Date(baseTime + i * 1000000),
      lastCheckedAt: new Date(baseTime + i * 1000000),
      importStatus: 'imported',
      sourceStatus: srcStatuses[i % srcStatuses.length],
      adminReviewStatus: reviewStates[i % reviewStates.length],
      normalized: {
        title: `Imported Residence ${i}`,
        listingType: i % 3 === 0 ? 'rental' : 'resale',
        estateDeskPropertyType: propTypes[i % propTypes.length],
        estateDeskListingType: listTypes[i % listTypes.length],
        location: { city, locality },
        specifications: { bhk: (i % 4) + 1, bathrooms: 2, normalizedAreaSqFt: 1400 },
        pricing: { numericPriceInr: 7500000 + (i % 100) * 100000 },
      },
      dataQuality: { score: 85, routingState: 'ready_for_admin_review' },
    });
  }
  await ImportedProperty.collection.insertMany(impBulk);

  console.log('=== INDEX LISTS PER MODEL ===');
  for (const m of models) {
    const idxs = await m.collection.indexes();
    console.log(`\n[${m.modelName}] (${idxs.length} indexes):`);
    for (const idx of idxs) {
      console.log(`  - ${idx.name}: ${JSON.stringify(idx.key)}${idx.unique ? ' [UNIQUE]' : ''}${idx.expireAfterSeconds !== undefined ? ` [TTL=${idx.expireAfterSeconds}]` : ''}`);
    }
  }

  console.log('\n=== EXPLAIN PLANS ON 2,600 PROPERTIES ===');
  const db = mongoose.connection.db;
  const propCol = db.collection('properties');
  const impCol = db.collection('importedproperties');

  const queries = [
    ['1. Public Default List (Approved+Available, sort createdAt:-1, limit 12)', propCol.find({ approvalStatus: 'Approved', availabilityStatus: 'Available' }).sort({ createdAt: -1 }).limit(12)],
    ['2. Public Price Asc (Approved+Available, sort price:1, limit 12)', propCol.find({ approvalStatus: 'Approved', availabilityStatus: 'Available' }).sort({ price: 1 }).limit(12)],
    ['3. Public Buy + Apartment + createdAt:-1', propCol.find({ approvalStatus: 'Approved', availabilityStatus: 'Available', listingType: 'Buy', propertyType: 'Apartment' }).sort({ createdAt: -1 }).limit(12)],
    ['4. Public Buy + Apartment + price range + price:1', propCol.find({ approvalStatus: 'Approved', availabilityStatus: 'Available', listingType: 'Buy', propertyType: 'Apartment', price: { $gte: 5000000, $lte: 20000000 } }).sort({ price: 1 }).limit(12)],
    ['5. Text search ("Bodakdev Villa", Approved+Available)', propCol.find({ approvalStatus: 'Approved', availabilityStatus: 'Available', $text: { $search: 'Bodakdev Villa' } }).limit(12)],
    ['6. Prefix token search ("bodak", Approved+Available, sort createdAt:-1)', propCol.find({ approvalStatus: 'Approved', availabilityStatus: 'Available', searchTokens: { $in: [/^bodak/] } }).sort({ createdAt: -1 }).limit(12)],
    ['7. Location regex filter ("Ahmedabad", Approved+Available, sort createdAt:-1)', propCol.find({ approvalStatus: 'Approved', availabilityStatus: 'Available', location: { $regex: 'Ahmedabad', $options: 'i' } }).sort({ createdAt: -1 }).limit(12)],
    ['8. Public Area Desc (Approved+Available, sort areaSqFt:-1)', propCol.find({ approvalStatus: 'Approved', availabilityStatus: 'Available' }).sort({ areaSqFt: -1 }).limit(12)],
    ['9. Admin Scope All (sort createdAt:-1, skip 120, limit 15)', propCol.find({}).sort({ createdAt: -1 }).skip(120).limit(15)],
    ['10. ImportedProperty Default List (sort lastImportedAt:-1, _id:-1)', impCol.find({}).sort({ lastImportedAt: -1, _id: -1 }).limit(20)],
    ['11. ImportedProperty Review+Source filter (pending_review + available, sort lastImportedAt:-1)', impCol.find({ adminReviewStatus: 'pending_review', sourceStatus: 'available' }).sort({ lastImportedAt: -1, _id: -1 }).limit(20)],
    ['12. ImportedProperty Price Desc filter', impCol.find({ adminReviewStatus: 'approved' }).sort({ 'normalized.pricing.numericPriceInr': -1, lastImportedAt: -1 }).limit(20)],
    ['13. ImportedProperty Pending Verification (no sourceSlug)', impCol.find({ sourceStatus: 'pending_verification' }).sort({ lastCheckedAt: -1 }).limit(15)],
    ['14. Property Pending Approval Queue (admin filter)', propCol.find({ approvalStatus: 'Pending Approval' }).sort({ createdAt: -1 }).limit(15)],
  ];

  for (const [label, cursor] of queries) {
    const exp = await cursor.explain('executionStats');
    console.log(`\n${label}`);
    console.log(' ', JSON.stringify(summarizePlan(exp)));
  }

  await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
};

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
