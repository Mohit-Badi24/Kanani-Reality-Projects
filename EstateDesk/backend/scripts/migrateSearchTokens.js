import { closeDB, connectDB } from '../config/db.js';
import Property, { extractSearchTokens } from '../models/Property.js';
import Session from '../models/Session.js';
import User from '../models/User.js';

const BATCH_SIZE = 100;

const migrateSearchTokens = async () => {
  await connectDB();

  await Promise.all([User.syncIndexes(), Property.syncIndexes(), Session.syncIndexes()]);
  console.log('Synchronized MongoDB indexes for User, Property, and Session.');

  const cursor = Property.find({})
    .select('_id title location description searchTokens')
    .lean()
    .cursor({ batchSize: BATCH_SIZE });

  let processed = 0;
  let updated = 0;
  let ops = [];

  for await (const doc of cursor) {
    processed += 1;
    const nextTokens = extractSearchTokens(doc);
    const currentTokens = Array.isArray(doc.searchTokens) ? doc.searchTokens : [];
    const changed =
      currentTokens.length !== nextTokens.length ||
      nextTokens.some((tok, idx) => currentTokens[idx] !== tok);

    if (changed) {
      ops.push({
        updateOne: {
          filter: { _id: doc._id },
          update: { $set: { searchTokens: nextTokens } },
        },
      });
    }

    if (ops.length >= BATCH_SIZE) {
      const res = await Property.bulkWrite(ops);
      updated += res.modifiedCount || 0;
      ops = [];
    }
  }

  if (ops.length > 0) {
    const res = await Property.bulkWrite(ops);
    updated += res.modifiedCount || 0;
  }

  console.log(`Search token migration complete: scanned=${processed}, updated=${updated}.`);
  await closeDB();
};

migrateSearchTokens().catch(async (error) => {
  console.error('Search token migration failed:', error);
  await closeDB();
  process.exit(1);
});
