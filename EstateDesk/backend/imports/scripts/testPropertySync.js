import '../../config/env.js';
import { closeDB, connectDB } from '../../config/db.js';
import { syncSource } from '../services/propertySyncService.js';
import { syncSchedulerService } from '../services/syncSchedulerService.js';

const run = async () => {
  const dryRun = !process.argv.includes('--persistent-synthetic');
  const sourceSlug = process.argv.includes('--vital-space-dry-run')
    ? 'vital_space'
    : 'synthetic_test';

  await connectDB();
  try {
    console.log(
      `Running Module 3 Property Sync verification script (${sourceSlug}, dryRun=${dryRun})...`
    );
    const result = await syncSource({
      sourceSlug,
      triggerType: dryRun ? 'dry_run_poc' : 'manual_sync',
      dryRun,
    });
    console.log(JSON.stringify(result, null, 2));
  } finally {
    await syncSchedulerService.stop();
    await closeDB();
  }
};

run().catch((err) => {
  console.error('Sync CLI script failed:', err);
  process.exit(1);
});
