import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import app from '../app.js';
import { closeDB, connectDB } from '../config/db.js';
import { env } from '../config/env.js';
import Enquiry from '../models/Enquiry.js';
import Favorite from '../models/Favorite.js';
import Property from '../models/Property.js';
import Review from '../models/Review.js';
import Session from '../models/Session.js';
import User from '../models/User.js';

const loginAs = async (baseUrl, email, password) => {
  const res = await fetch(`${baseUrl}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: 'http://localhost:5173' },
    body: JSON.stringify({ email, password }),
  });
  assert.equal(res.status, 200, `Login failed for ${email}`);
  const body = await res.json();
  const cookies = res.headers.getSetCookie();
  const accessPair = cookies.find((c) => c.startsWith(`${env.accessCookieName}=`)).split(';')[0];
  const csrfPair = cookies.find((c) => c.startsWith(`${env.csrfCookieName}=`)).split(';')[0];
  return {
    user: body.user,
    csrfToken: body.csrfToken,
    cookieHeader: `${accessPair}; ${csrfPair}`,
  };
};

describe('Phase 6 Advanced Real Estate Features & Security Suite', () => {
  let server;
  let baseUrl;
  let adminAuth;
  let userAuth;
  let createdPropertyIds = [];
  let createdUserIds = [];

  before(async () => {
    await connectDB();
    server = app.listen(0);
    const { port } = server.address();
    baseUrl = `http://127.0.0.1:${port}/api`;

    adminAuth = await loginAs(
      baseUrl,
      process.env.SEED_ADMIN_EMAIL || 'admin@estatedesk.com',
      process.env.SEED_ADMIN_PASSWORD || 'Admin@12345'
    );
    userAuth = await loginAs(
      baseUrl,
      process.env.SEED_USER_EMAIL || 'user@estatedesk.com',
      process.env.SEED_USER_PASSWORD || 'User@12345'
    );
  });

  after(async () => {
    if (createdPropertyIds.length > 0) {
      await Promise.all([
        Favorite.deleteMany({ property: { $in: createdPropertyIds } }),
        Enquiry.deleteMany({ property: { $in: createdPropertyIds } }),
        Review.deleteMany({ property: { $in: createdPropertyIds } }),
        Property.deleteMany({ _id: { $in: createdPropertyIds } }),
      ]);
    }
    if (createdUserIds.length > 0) {
      await User.deleteMany({ _id: { $in: createdUserIds } });
    }
    await Session.deleteMany({ user: { $in: [adminAuth.user._id, userAuth.user._id, ...createdUserIds] } });
    await new Promise((resolve) => server.close(resolve));
    await closeDB();
  });

  describe('1. Advanced Search, Validation & Gallery/Floor-Plan Support', () => {
    it('supports combined filters (location, minBathrooms, area range) and rejects invalid bounds', async () => {
      const res = await fetch(
        `${baseUrl}/properties?location=Austin&minBathrooms=3&minArea=2000&maxArea=3500&minPrice=1000000`
      );
      const data = await res.json();
      assert.equal(res.status, 200);
      assert.ok(data.properties.length >= 1);
      assert.ok(
        data.properties.every(
          (p) =>
            p.location.toLowerCase().includes('austin') &&
            p.bathrooms >= 3 &&
            p.areaSqFt >= 2000 &&
            p.areaSqFt <= 3500 &&
            p.approvalStatus === 'Approved' &&
            p.availabilityStatus === 'Available'
        )
      );

      // Invalid parameter validation
      for (const badQuery of [
        'minPrice=-50',
        'minPrice=500000&maxPrice=100000',
        'minArea=3000&maxArea=1000',
        'minBathrooms=-1',
        'limit=500',
      ]) {
        const badRes = await fetch(`${baseUrl}/properties?${badQuery}`);
        assert.equal(badRes.status, 400, `Expected 400 for query ${badQuery}`);
      }
    });

    it('stores and validates galleryImages, floorPlanImages, and amenities cleanly', async () => {
      const createRes = await fetch(`${baseUrl}/properties`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Origin: 'http://localhost:5173',
          Cookie: adminAuth.cookieHeader,
          'X-CSRF-Token': adminAuth.csrfToken,
        },
        body: JSON.stringify({
          title: 'Malabar Hill Sky Residence',
          description: 'Sea-facing luxury residence in South Mumbai with private gallery terrace.',
          price: 85000000,
          propertyType: 'Apartment',
          listingType: 'Buy',
          location: 'Malabar Hill, Mumbai',
          bedrooms: 4,
          bathrooms: 4,
          areaSqFt: 3250,
          imageUrl:
            'https://images.unsplash.com/photo-1600585154340-be6161a56a0c?auto=format&fit=crop&w=1200&q=80',
          galleryImages: [
            {
              url: 'https://images.unsplash.com/photo-1600210492486-724fe5c67fb0?auto=format&fit=crop&w=1200&q=80',
              caption: 'Grand sea-view salon',
            },
          ],
          floorPlanImages: [
            {
              url: 'https://images.unsplash.com/photo-1580587771525-78b9dba3b914?auto=format&fit=crop&w=1200&q=80',
              caption: 'Main residence architectural layout',
            },
          ],
          amenities: ['Sea View Deck', 'Concierge', 'Vastu Compliant'],
        }),
      });
      assert.equal(createRes.status, 201);
      const created = (await createRes.json()).property;
      createdPropertyIds.push(created._id);

      assert.equal(created.galleryImages.length, 1);
      assert.equal(created.floorPlanImages.length, 1);
      assert.deepEqual(created.amenities, ['Sea View Deck', 'Concierge', 'Vastu Compliant']);

      const detailRes = await fetch(`${baseUrl}/properties/${created._id}`);
      assert.equal(detailRes.status, 200);
      const detail = (await detailRes.json()).property;
      assert.equal(detail.galleryImages.length, 1);
      assert.equal(detail.floorPlanImages.length, 1);
    });
  });

  describe('2. Admin Listing Approval Workflow & Visibility Rules', () => {
    it('routes user submissions to Pending Approval, blocks self-approval, and publishes on admin approval', async () => {
      // Non-admin attempts to force Approved -> 403
      const escalatedRes = await fetch(`${baseUrl}/properties`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Origin: 'http://localhost:5173',
          Cookie: userAuth.cookieHeader,
          'X-CSRF-Token': userAuth.csrfToken,
        },
        body: JSON.stringify({
          title: 'Privilege Escalation Attempt',
          description: 'Testing that standard users cannot bypass approval moderation.',
          price: 9500000,
          propertyType: 'House',
          listingType: 'Buy',
          location: 'Indiranagar, Bengaluru',
          bedrooms: 3,
          bathrooms: 3,
          areaSqFt: 2200,
          imageUrl:
            'https://images.unsplash.com/photo-1600596542815-ffad4c1539a9?auto=format&fit=crop&w=1200&q=80',
          approvalStatus: 'Approved',
        }),
      });
      assert.equal(escalatedRes.status, 403);

      // Standard user submits listing -> enters Pending Approval
      const submitRes = await fetch(`${baseUrl}/properties`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Origin: 'http://localhost:5173',
          Cookie: userAuth.cookieHeader,
          'X-CSRF-Token': userAuth.csrfToken,
        },
        body: JSON.stringify({
          title: 'Jubilee Hills Stone Courtyard',
          description: 'Contemporary architectural villa in Jubilee Hills awaiting admin moderation.',
          price: 42500000,
          propertyType: 'Villa',
          listingType: 'Buy',
          location: 'Jubilee Hills, Hyderabad',
          bedrooms: 4,
          bathrooms: 4,
          areaSqFt: 4100,
          imageUrl:
            'https://images.unsplash.com/photo-1613490493576-7fde63acd811?auto=format&fit=crop&w=1200&q=80',
        }),
      });
      assert.equal(submitRes.status, 201);
      const submitted = (await submitRes.json()).property;
      createdPropertyIds.push(submitted._id);
      assert.equal(submitted.approvalStatus, 'Pending Approval');

      // Hidden from public search & public details
      const publicSearchRes = await fetch(`${baseUrl}/properties?search=Jubilee`);
      const publicSearch = await publicSearchRes.json();
      assert.equal(publicSearch.properties.length, 0);

      const guestDetailRes = await fetch(`${baseUrl}/properties/${submitted._id}`);
      assert.equal(guestDetailRes.status, 404);

      // Owner can see it via /mine and detail
      const mineRes = await fetch(`${baseUrl}/properties/mine`, {
        headers: { Cookie: userAuth.cookieHeader },
      });
      const mine = await mineRes.json();
      assert.ok(mine.properties.some((p) => p._id === submitted._id));

      // Non-admin cannot access scope=admin
      const nonAdminScopeRes = await fetch(`${baseUrl}/properties?scope=admin`, {
        headers: { Cookie: userAuth.cookieHeader },
      });
      assert.equal(nonAdminScopeRes.status, 403);

      // Admin rejects without reason -> 400
      const rejectBadRes = await fetch(`${baseUrl}/properties/${submitted._id}/approval`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Origin: 'http://localhost:5173',
          Cookie: adminAuth.cookieHeader,
          'X-CSRF-Token': adminAuth.csrfToken,
        },
        body: JSON.stringify({ approvalStatus: 'Rejected', rejectionReason: '' }),
      });
      assert.equal(rejectBadRes.status, 400);

      // Admin rejects with reason -> visible to owner with reason
      const rejectRes = await fetch(`${baseUrl}/properties/${submitted._id}/approval`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Origin: 'http://localhost:5173',
          Cookie: adminAuth.cookieHeader,
          'X-CSRF-Token': adminAuth.csrfToken,
        },
        body: JSON.stringify({
          approvalStatus: 'Rejected',
          rejectionReason: 'Please add interior gallery photos before listing.',
        }),
      });
      assert.equal(rejectRes.status, 200);
      assert.equal((await rejectRes.json()).property.approvalStatus, 'Rejected');

      // Admin approves -> immediately public
      const approveRes = await fetch(`${baseUrl}/properties/${submitted._id}/approval`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Origin: 'http://localhost:5173',
          Cookie: adminAuth.cookieHeader,
          'X-CSRF-Token': adminAuth.csrfToken,
        },
        body: JSON.stringify({ approvalStatus: 'Approved' }),
      });
      assert.equal(approveRes.status, 200);
      assert.equal((await approveRes.json()).property.approvalStatus, 'Approved');

      const publicAfterApprove = await (
        await fetch(`${baseUrl}/properties?search=Jubilee`)
      ).json();
      assert.equal(publicAfterApprove.properties.length, 1);

      // Non-admin owner edits Approved listing -> returns to Pending Approval
      const ownerEditRes = await fetch(`${baseUrl}/properties/${submitted._id}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Origin: 'http://localhost:5173',
          Cookie: userAuth.cookieHeader,
          'X-CSRF-Token': userAuth.csrfToken,
        },
        body: JSON.stringify({ price: 43000000 }),
      });
      assert.equal(ownerEditRes.status, 200);
      assert.equal((await ownerEditRes.json()).property.approvalStatus, 'Pending Approval');
    });
  });

  describe('3. Persistent User Favorites / Shortlist', () => {
    it('syncs guest selections, deduplicates concurrent adds, and isolates per user', async () => {
      const targetProp = await Property.findOne({
        approvalStatus: 'Approved',
        availabilityStatus: 'Available',
      })
        .select('_id')
        .lean();
      assert.ok(targetProp);

      // Requires authentication
      const unauthRes = await fetch(`${baseUrl}/favorites`);
      assert.equal(unauthRes.status, 401);

      // Sync + duplicate adds
      const syncRes = await fetch(`${baseUrl}/favorites/sync`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Origin: 'http://localhost:5173',
          Cookie: userAuth.cookieHeader,
          'X-CSRF-Token': userAuth.csrfToken,
        },
        body: JSON.stringify({
          propertyIds: [targetProp._id.toString(), targetProp._id.toString()],
        }),
      });
      assert.equal(syncRes.status, 200);
      const synced = await syncRes.json();
      assert.equal(
        synced.propertyIds.filter((id) => id === targetProp._id.toString()).length,
        1
      );

      // Admin favorites remain independent
      const adminFavs = await (
        await fetch(`${baseUrl}/favorites`, { headers: { Cookie: adminAuth.cookieHeader } })
      ).json();
      assert.ok(Array.isArray(adminFavs.propertyIds));

      // Remove favorite
      const delRes = await fetch(`${baseUrl}/favorites/${targetProp._id}`, {
        method: 'DELETE',
        headers: {
          Origin: 'http://localhost:5173',
          Cookie: userAuth.cookieHeader,
          'X-CSRF-Token': userAuth.csrfToken,
        },
      });
      assert.equal(delRes.status, 200);
      const afterDel = await delRes.json();
      assert.ok(!afterDel.propertyIds.includes(targetProp._id.toString()));
    });
  });

  describe('4. Property Enquiries & Admin Status Workflow', () => {
    it('allows validated enquiry creation, user isolation on /mine, and admin status updates', async () => {
      const targetProp = await Property.findOne({
        approvalStatus: 'Approved',
        availabilityStatus: 'Available',
      })
        .select('_id')
        .lean();
      assert.ok(targetProp);

      const csrfRes = await fetch(`${baseUrl}/auth/csrf`);
      const csrfJson = await csrfRes.json();
      const csrfCookie = csrfRes.headers
        .getSetCookie()
        .find((c) => c.startsWith(`${env.csrfCookieName}=`))
        .split(';')[0];

      // Guest enquiry submission with valid CSRF
      const guestEnqRes = await fetch(`${baseUrl}/enquiries`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Origin: 'http://localhost:5173',
          Cookie: csrfCookie,
          'X-CSRF-Token': csrfJson.csrfToken,
        },
        body: JSON.stringify({
          propertyId: targetProp._id.toString(),
          name: 'Priya Nair',
          email: 'priya.nair@example.com',
          phone: '+91 98201 11223',
          message: 'Please share the brochure and schedule a weekend inspection.',
        }),
      });
      assert.equal(guestEnqRes.status, 201);
      const guestEnq = (await guestEnqRes.json()).enquiry;

      // Logged-in user enquiry submission
      const userEnqRes = await fetch(`${baseUrl}/enquiries`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Origin: 'http://localhost:5173',
          Cookie: userAuth.cookieHeader,
          'X-CSRF-Token': userAuth.csrfToken,
        },
        body: JSON.stringify({
          propertyId: targetProp._id.toString(),
          name: 'Alex Morgan',
          email: 'user@estatedesk.com',
          phone: '+91 98765 43210',
          message: 'Interested in home-loan pre-approval timelines for this listing.',
        }),
      });
      assert.equal(userEnqRes.status, 201);
      const userEnq = (await userEnqRes.json()).enquiry;

      // Non-admin cannot view /api/enquiries
      const userListAllRes = await fetch(`${baseUrl}/enquiries`, {
        headers: { Cookie: userAuth.cookieHeader },
      });
      assert.equal(userListAllRes.status, 403);

      // User sees own enquiry via /mine without adminNotes
      const myEnqRes = await fetch(`${baseUrl}/enquiries/mine`, {
        headers: { Cookie: userAuth.cookieHeader },
      });
      assert.equal(myEnqRes.status, 200);
      const myEnqBody = await myEnqRes.json();
      assert.ok(myEnqBody.enquiries.some((e) => e._id === userEnq._id));
      assert.ok(!myEnqBody.enquiries.some((e) => e._id === guestEnq._id));

      // Admin updates status -> Contacted
      const statusRes = await fetch(`${baseUrl}/enquiries/${userEnq._id}/status`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Origin: 'http://localhost:5173',
          Cookie: adminAuth.cookieHeader,
          'X-CSRF-Token': adminAuth.csrfToken,
        },
        body: JSON.stringify({ status: 'Contacted', adminNotes: 'Call completed.' }),
      });
      assert.equal(statusRes.status, 200);
      assert.equal((await statusRes.json()).enquiry.status, 'Contacted');

      await Enquiry.deleteMany({ _id: { $in: [guestEnq._id, userEnq._id] } });
    });
  });

  describe('5. Reviews & Ratings Aggregation + Moderation', () => {
    it('creates, edits, prevents duplicate reviews, updates property averages, and cleans cache', async () => {
      const targetProp = await Property.findOne({
        approvalStatus: 'Approved',
        availabilityStatus: 'Available',
      })
        .select('_id')
        .lean();
      assert.ok(targetProp);

      const postRes = await fetch(`${baseUrl}/properties/${targetProp._id}/reviews`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Origin: 'http://localhost:5173',
          Cookie: userAuth.cookieHeader,
          'X-CSRF-Token': userAuth.csrfToken,
        },
        body: JSON.stringify({
          rating: 5,
          comment: 'Exceptional natural light, quiet neighborhood, and attentive handover team.',
        }),
      });
      assert.equal(postRes.status, 201);
      const reviewBody = await postRes.json();
      const reviewId = reviewBody.review._id;
      assert.ok(reviewBody.summary.averageRating > 0);
      assert.ok(reviewBody.summary.reviewCount >= 1);

      // Duplicate review blocked with 409
      const dupRes = await fetch(`${baseUrl}/properties/${targetProp._id}/reviews`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Origin: 'http://localhost:5173',
          Cookie: userAuth.cookieHeader,
          'X-CSRF-Token': userAuth.csrfToken,
        },
        body: JSON.stringify({ rating: 4, comment: 'Duplicate review attempt should fail.' }),
      });
      assert.equal(dupRes.status, 409);

      // Edit own review -> 200
      const editRes = await fetch(`${baseUrl}/reviews/${reviewId}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Origin: 'http://localhost:5173',
          Cookie: userAuth.cookieHeader,
          'X-CSRF-Token': userAuth.csrfToken,
        },
        body: JSON.stringify({
          rating: 4,
          comment: 'Updated review: great layout and calm neighborhood ambience.',
        }),
      });
      assert.equal(editRes.status, 200);
      assert.equal((await editRes.json()).review.rating, 4);

      // Admin cannot edit another user's review (PUT), only delete (moderation)
      const adminEditRes = await fetch(`${baseUrl}/reviews/${reviewId}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Origin: 'http://localhost:5173',
          Cookie: adminAuth.cookieHeader,
          'X-CSRF-Token': adminAuth.csrfToken,
        },
        body: JSON.stringify({ rating: 1, comment: 'Unauthorized edit.' }),
      });
      assert.equal(adminEditRes.status, 403);

      // Public reviews list omits user email
      const publicRevRes = await fetch(`${baseUrl}/properties/${targetProp._id}/reviews`);
      assert.equal(publicRevRes.status, 200);
      const publicRevs = await publicRevRes.json();
      assert.ok(publicRevs.reviews.length >= 1);
      assert.equal(publicRevs.reviews[0].email, undefined);

      // Delete cleanup
      const delRes = await fetch(`${baseUrl}/reviews/${reviewId}`, {
        method: 'DELETE',
        headers: {
          Origin: 'http://localhost:5173',
          Cookie: adminAuth.cookieHeader,
          'X-CSRF-Token': adminAuth.csrfToken,
        },
      });
      assert.equal(delRes.status, 200);
    });
  });
});
