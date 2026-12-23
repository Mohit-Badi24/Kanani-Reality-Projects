import mongoose from 'mongoose';

const DEFAULT_LOADTEST_URI = 'mongodb://127.0.0.1:27017/estatedesk_loadtest';
const mongoUri = process.env.LOADTEST_MONGODB_URI || DEFAULT_LOADTEST_URI;
const dropDatabase = process.argv.includes('--drop');

const main = async () => {
  const dbName = mongoUri.split('/').pop()?.split('?')[0] || '';
  if (!dbName.toLowerCase().includes('loadtest')) {
    throw new Error(
      `Refusing to clean non-isolated database "${dbName}". LOADTEST_MONGODB_URI must target a *_loadtest database.`
    );
  }

  await mongoose.connect(mongoUri, { serverSelectionTimeoutMS: 5000 });

  if (dropDatabase) {
    await mongoose.connection.dropDatabase();
    console.log(JSON.stringify({ action: 'dropped_database', database: dbName }));
  } else {
    const db = mongoose.connection.db;
    const sessionRes = await db.collection('sessions').deleteMany({});
    const tempPropsRes = await db
      .collection('properties')
      .deleteMany({ title: { $regex: /^\[LOADTEST-TEMP\]/ } });
    const tempUsersRes = await db
      .collection('users')
      .deleteMany({ email: { $regex: /^loadtest\.temp\./ } });

    console.log(
      JSON.stringify({
        action: 'cleaned_ephemeral_records',
        database: dbName,
        deletedSessions: sessionRes.deletedCount,
        deletedTempProperties: tempPropsRes.deletedCount,
        deletedTempUsers: tempUsersRes.deletedCount,
      })
    );
  }

  await mongoose.disconnect();
};

main().catch(async (err) => {
  console.error('Cleanup error:', err);
  await mongoose.disconnect().catch(() => {});
  process.exit(1);
});
