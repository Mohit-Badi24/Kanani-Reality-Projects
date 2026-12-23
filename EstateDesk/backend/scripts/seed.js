import dotenv from 'dotenv';
import mongoose from 'mongoose';
import { connectDB } from '../config/db.js';
import Property, { extractSearchTokens } from '../models/Property.js';
import User from '../models/User.js';

dotenv.config();

const INTERIOR_GALLERY_POOL = [
  {
    url: 'https://images.unsplash.com/photo-1600210492486-724fe5c67fb0?auto=format&fit=crop&w=1200&q=80',
    caption: 'Primary living pavilion with natural daylighting',
  },
  {
    url: 'https://images.unsplash.com/photo-1600566753190-17f0baa2a6c3?auto=format&fit=crop&w=1200&q=80',
    caption: 'Kitchen and dining gallery',
  },
  {
    url: 'https://images.unsplash.com/photo-1600585154526-990dced4db0d?auto=format&fit=crop&w=1200&q=80',
    caption: 'Private bedroom suite',
  },
];

const SAMPLE_PROPERTIES = [
  {
    title: 'The Kensington Glass Penthouse',
    description:
      'Floor-to-ceiling panoramic city views define this corner residence featuring custom oak millwork, a chef-grade marble kitchen, private wraparound terrace, and dedicated concierge access.',
    price: 1850000,
    propertyType: 'Apartment',
    listingType: 'Buy',
    location: 'Downtown Austin, TX',
    bedrooms: 3,
    bathrooms: 3,
    areaSqFt: 2650,
    imageUrl:
      'https://images.unsplash.com/photo-1600585154340-be6161a56a0c?auto=format&fit=crop&w=1200&q=80',
    availabilityStatus: 'Available',
  },
  {
    title: 'Serena Coastal Courtyard Villa',
    description:
      'Mediterranean-inspired contemporary villa with an infinity-edge plunge pool, vaulted limestone living room, private guest casita, and manicured olive courtyard.',
    price: 3450000,
    propertyType: 'Villa',
    listingType: 'Buy',
    location: 'Santa Barbara, CA',
    bedrooms: 5,
    bathrooms: 5,
    areaSqFt: 4820,
    imageUrl:
      'https://images.unsplash.com/photo-1613490493576-7fde63acd811?auto=format&fit=crop&w=1200&q=80',
    availabilityStatus: 'Available',
  },
  {
    title: 'Mercer Street Loft Residence',
    description:
      'Sun-drenched architectural loft with 14-foot ceilings, exposed brick detailing, wide-plank European white oak floors, and private keyed elevator entry.',
    price: 6800,
    propertyType: 'Apartment',
    listingType: 'Rent',
    location: 'SoHo, New York, NY',
    bedrooms: 2,
    bathrooms: 2,
    areaSqFt: 1780,
    imageUrl:
      'https://images.unsplash.com/photo-1502672260266-1c1ef2d93688?auto=format&fit=crop&w=1200&q=80',
    availabilityStatus: 'Available',
  },
  {
    title: 'Cedar Ridge Modern Family Home',
    description:
      'Thoughtfully designed single-family residence situated on a quiet tree-lined street. Includes a double-height foyer, smart climate zoning, and fenced backyard pavilion.',
    price: 945000,
    propertyType: 'House',
    listingType: 'Buy',
    location: 'Bellevue, WA',
    bedrooms: 4,
    bathrooms: 3,
    areaSqFt: 3120,
    imageUrl:
      'https://images.unsplash.com/photo-1600596542815-ffad4c1539a9?auto=format&fit=crop&w=1200&q=80',
    availabilityStatus: 'Available',
  },
  {
    title: 'One Harbor Executive Office Suite',
    description:
      'Turnkey Class-A commercial workspace featuring acoustic glass conference rooms, reception lounge, fiber redundancy, and harborfront views for growing advisory firms.',
    price: 12500,
    propertyType: 'Commercial',
    listingType: 'Rent',
    location: 'Seaport District, Boston, MA',
    bedrooms: 0,
    bathrooms: 3,
    areaSqFt: 4200,
    imageUrl:
      'https://images.unsplash.com/photo-1497366216548-37526070297c?auto=format&fit=crop&w=1200&q=80',
    availabilityStatus: 'Available',
  },
  {
    title: 'Paloma Desert Sanctuary',
    description:
      'Minimalist steel-and-stucco architectural villa overlooking mountain silhouettes, equipped with a shaded outdoor dining loggia, lap pool, and wine cellar.',
    price: 2290000,
    propertyType: 'Villa',
    listingType: 'Buy',
    location: 'Scottsdale, AZ',
    bedrooms: 4,
    bathrooms: 4,
    areaSqFt: 3950,
    imageUrl:
      'https://images.unsplash.com/photo-1600607687939-ce8a6c25118c?auto=format&fit=crop&w=1200&q=80',
    availabilityStatus: 'Pending',
  },
  {
    title: 'Lincoln Park Townhouse',
    description:
      'Classic limestone facade paired with a newly renovated interior, private rooftop deck, radiant heated lower level, and two-car heated garage.',
    price: 7500,
    propertyType: 'House',
    listingType: 'Rent',
    location: 'Lincoln Park, Chicago, IL',
    bedrooms: 4,
    bathrooms: 4,
    areaSqFt: 3300,
    imageUrl:
      'https://images.unsplash.com/photo-1605276374104-dee2a0ed3cd6?auto=format&fit=crop&w=1200&q=80',
    availabilityStatus: 'Rented',
  },
  {
    title: 'Midtown Flagship Retail & Studio',
    description:
      'Prime corner commercial storefront with 45 feet of street frontage, high-bay lighting, storage mezzanine, and dedicated loading access.',
    price: 2750000,
    propertyType: 'Commercial',
    listingType: 'Buy',
    location: 'Midtown, Atlanta, GA',
    bedrooms: 0,
    bathrooms: 2,
    areaSqFt: 5400,
    imageUrl:
      'https://images.unsplash.com/photo-1486406146926-c627a92ad1ab?auto=format&fit=crop&w=1200&q=80',
    availabilityStatus: 'Sold',
  },
];

const seedDatabase = async () => {
  await connectDB();

  const adminEmail = (process.env.SEED_ADMIN_EMAIL || 'admin@estatedesk.com').toLowerCase();
  const adminPassword = process.env.SEED_ADMIN_PASSWORD || 'Admin@12345';
  const adminName = process.env.SEED_ADMIN_NAME || 'EstateDesk Admin';

  const userEmail = (process.env.SEED_USER_EMAIL || 'user@estatedesk.com').toLowerCase();
  const userPassword = process.env.SEED_USER_PASSWORD || 'User@12345';
  const userName = process.env.SEED_USER_NAME || 'Alex Morgan';

  let admin = await User.findOne({ email: adminEmail });
  if (!admin) {
    admin = await User.create({
      name: adminName,
      email: adminEmail,
      password: adminPassword,
      role: 'admin',
    });
    console.log(`Created admin account: ${adminEmail}`);
  } else {
    console.log(`Admin account already exists: ${adminEmail}`);
  }

  const existingUser = await User.findOne({ email: userEmail });
  if (!existingUser) {
    await User.create({
      name: userName,
      email: userEmail,
      password: userPassword,
      role: 'user',
    });
    console.log(`Created standard user account: ${userEmail}`);
  } else {
    console.log(`Standard user account already exists: ${userEmail}`);
  }

  const propertyCount = await Property.countDocuments();
  if (propertyCount === 0) {
    const docs = SAMPLE_PROPERTIES.map((item, idx) => ({
      ...item,
      approvalStatus: 'Approved',
      galleryImages: INTERIOR_GALLERY_POOL,
      floorPlanImages: [],
      amenities:
        item.propertyType === 'Commercial'
          ? ['High-Speed Fiber', '24x7 Security', 'Reserved Parking', 'Power Backup', 'Conference Lounge']
          : idx % 2 === 0
          ? ['Private Terrace', 'Concierge Access', 'Covered Parking', 'Smart Climate Control', '24x7 Security']
          : ['Landscaped Courtyard', 'Modular Kitchen', 'Swimming Pool', 'Vastu Compliant', 'Power Backup'],
      searchTokens: extractSearchTokens(item),
      createdBy: admin._id,
    }));
    await Property.insertMany(docs);
    console.log(`Seeded ${docs.length} sample properties.`);
  } else {
    console.log(`Skipped property seed (${propertyCount} properties already exist).`);
  }

  await mongoose.connection.close();
  console.log('Seed complete.');
};

seedDatabase().catch(async (error) => {
  console.error('Seed failed:', error);
  await mongoose.connection.close();
  process.exit(1);
});
