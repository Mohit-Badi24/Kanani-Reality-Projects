import mongoose from 'mongoose';
import Property, {
  AVAILABILITY_STATUSES,
  LISTING_TYPES,
  PROPERTY_TYPES,
  extractSearchTokens,
} from '../models/Property.js';
import Session from '../models/Session.js';
import User from '../models/User.js';

const DEFAULT_LOADTEST_URI = 'mongodb://127.0.0.1:27017/estatedesk_loadtest';
const mongoUri = process.env.LOADTEST_MONGODB_URI || DEFAULT_LOADTEST_URI;

const assertIsolatedLoadTestDb = (uri) => {
  const dbName = uri.split('/').pop()?.split('?')[0] || '';
  if (!dbName.toLowerCase().includes('loadtest')) {
    throw new Error(
      `Refusing to seed non-isolated database "${dbName}". LOADTEST_MONGODB_URI must target a *_loadtest database.`
    );
  }
  return dbName;
};

const CITIES = [
  'Downtown Austin, TX',
  'Santa Barbara, CA',
  'SoHo, New York, NY',
  'Bellevue, WA',
  'Seaport District, Boston, MA',
  'Scottsdale, AZ',
  'Lincoln Park, Chicago, IL',
  'Midtown, Atlanta, GA',
  'Coral Gables, Miami, FL',
  'Cherry Creek, Denver, CO',
  'La Jolla, San Diego, CA',
  'Buckhead, Atlanta, GA',
];

const ADJECTIVES = [
  'Kensington',
  'Serena',
  'Mercer',
  'Cedar Ridge',
  'Harborview',
  'Paloma',
  'Lincoln',
  'Midtown',
  'Avalon',
  'Summit',
  'Solstice',
  'Belmont',
];

const NOUNS = [
  'Glass Penthouse',
  'Coastal Villa',
  'Architectural Loft',
  'Modern Residence',
  'Executive Suite',
  'Desert Sanctuary',
  'Limestone Townhouse',
  'Corner Studio',
  'Skyline Terrace',
  'Courtyard Estate',
];

const SAMPLE_IMAGES = [
  'https://images.unsplash.com/photo-1600585154340-be6161a56a0c?auto=format&fit=crop&w=1200&q=80',
  'https://images.unsplash.com/photo-1613490493576-7fde63acd811?auto=format&fit=crop&w=1200&q=80',
  'https://images.unsplash.com/photo-1502672260266-1c1ef2d93688?auto=format&fit=crop&w=1200&q=80',
  'https://images.unsplash.com/photo-1600596542815-ffad4c1539a9?auto=format&fit=crop&w=1200&q=80',
  'https://images.unsplash.com/photo-1497366216548-37526070297c?auto=format&fit=crop&w=1200&q=80',
  'https://images.unsplash.com/photo-1600607687939-ce8a6c25118c?auto=format&fit=crop&w=1200&q=80',
];

const TOTAL_PROPERTIES = Number(process.env.LOADTEST_PROPERTY_COUNT) || 2500;
const TOTAL_TEST_USERS = Number(process.env.LOADTEST_USER_COUNT) || 10;
const TEST_USER_PASSWORD = process.env.TEST_USER_PASSWORD || 'LoadTestUser#2026!';
const TEST_ADMIN_EMAIL = (process.env.TEST_ADMIN_EMAIL || 'loadtest.admin@estatedesk.test').toLowerCase();
const TEST_ADMIN_PASSWORD = process.env.TEST_ADMIN_PASSWORD || 'LoadTestAdmin#2026!';

const main = async () => {
  const dbName = assertIsolatedLoadTestDb(mongoUri);
  await mongoose.connect(mongoUri, {
    maxPoolSize: 10,
    serverSelectionTimeoutMS: 5000,
  });

  // Reset only the isolated loadtest collections
  await Promise.all([
    Property.deleteMany({}),
    User.deleteMany({}),
    Session.deleteMany({}),
  ]);

  await Promise.all([
    User.syncIndexes(),
    Property.syncIndexes(),
    Session.syncIndexes(),
  ]);

  const admin = await User.create({
    name: 'LoadTest Admin',
    email: TEST_ADMIN_EMAIL,
    password: TEST_ADMIN_PASSWORD,
    role: 'admin',
  });

  const userDocs = [];
  for (let i = 1; i <= TOTAL_TEST_USERS; i += 1) {
    const u = await User.create({
      name: `LoadTest User ${i}`,
      email: `loadtest.user${i}@estatedesk.test`,
      password: TEST_USER_PASSWORD,
      role: 'user',
    });
    userDocs.push(u);
  }

  const now = Date.now();
  const propertiesBatch = [];
  for (let i = 0; i < TOTAL_PROPERTIES; i += 1) {
    const propertyType = PROPERTY_TYPES[i % PROPERTY_TYPES.length];
    const listingType = LISTING_TYPES[i % LISTING_TYPES.length];
    const availabilityStatus = AVAILABILITY_STATUSES[i % AVAILABILITY_STATUSES.length];
    const location = CITIES[i % CITIES.length];
    const adj = ADJECTIVES[i % ADJECTIVES.length];
    const noun = NOUNS[Math.floor(i / ADJECTIVES.length) % NOUNS.length];
    const title = `${adj} ${noun} #${i + 1}`;
    const bedrooms = propertyType === 'Commercial' ? 0 : (i % 5) + 1;
    const bathrooms = Math.max(1, bedrooms);
    const areaSqFt = 850 + (i % 45) * 110;
    const price =
      listingType === 'Rent'
        ? 2400 + (i % 35) * 450
        : 325000 + (i % 60) * 65000;
    const description = `Synthetic load-test listing ${i + 1} in ${location}. Features custom oak millwork, panoramic lighting, marble kitchen surfaces, private terrace access, and modern HVAC engineering for benchmark testing.`;
    const createdAt = new Date(now - i * 60_000);

    propertiesBatch.push({
      title,
      description,
      price,
      propertyType,
      listingType,
      location,
      bedrooms,
      bathrooms,
      areaSqFt,
      imageUrl: SAMPLE_IMAGES[i % SAMPLE_IMAGES.length],
      availabilityStatus,
      searchTokens: extractSearchTokens({ title, location, description }),
      createdBy: admin._id,
      createdAt,
      updatedAt: createdAt,
    });
  }

  // Insert in chunks of 500 to keep peak memory low during seeding
  for (let i = 0; i < propertiesBatch.length; i += 500) {
    await Property.collection.insertMany(propertiesBatch.slice(i, i + 500));
  }

  const [propCount, userCount, indexes] = await Promise.all([
    Property.countDocuments({}),
    User.countDocuments({}),
    Property.collection.indexes(),
  ]);

  console.log(
    JSON.stringify({
      database: dbName,
      propertiesSeeded: propCount,
      usersSeeded: userCount,
      propertyIndexes: indexes.map((idx) => idx.name),
      adminEmail: TEST_ADMIN_EMAIL,
      testUsersPattern: `loadtest.user1..${TOTAL_TEST_USERS}@estatedesk.test`,
    })
  );

  await mongoose.disconnect();
};

main().catch(async (err) => {
  console.error('Seed error:', err);
  await mongoose.disconnect().catch(() => {});
  process.exit(1);
});
