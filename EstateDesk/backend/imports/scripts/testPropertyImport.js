import mongoose from 'mongoose';
import { closeDB, connectDB } from '../../config/db.js';
import { runVitalSpaceDryRunImport } from '../adapters/vitalSpaceAdapter.js';
import ImportedProperty from '../../models/ImportedProperty.js';
import PropertyHistory from '../../models/PropertyHistory.js';
import PropertyImportLog from '../../models/PropertyImportLog.js';
import PropertySource from '../../models/PropertySource.js';

const run = async () => {
  await connectDB();

  await Promise.all([
    ImportedProperty.syncIndexes(),
    PropertySource.syncIndexes(),
    PropertyImportLog.syncIndexes(),
    PropertyHistory.syncIndexes(),
  ]);

  const dryRunResult = await runVitalSpaceDryRunImport({ dryRun: true });
  console.log('Vital Space Adapter Dry-Run Summary:', JSON.stringify(dryRunResult.summary, null, 2));

  await mongoose.connection.close();
  await closeDB();
};

run().catch(async (err) => {
  console.error('Import verification script failed:', err);
  await closeDB();
  process.exit(1);
});
