import app from './app.js';
import { closeDB, connectDB } from './config/db.js';
import { env } from './config/env.js';
import { recoverInterruptedSyncJobs } from './imports/services/syncRecoveryService.js';
import { syncSchedulerService } from './imports/services/syncSchedulerService.js';

const startServer = async () => {
  await connectDB();

  // Recover any stale/expired locks cleanly on startup; scheduler stays disabled unless explicitly opted in
  if (env.syncSchedulerEnabled) {
    await syncSchedulerService.start({
      enabled: true,
      tickIntervalMs: env.syncSchedulerTickMs,
      recoverOnStart: true,
    });
  } else {
    await recoverInterruptedSyncJobs({ recoverAllActiveLocksOnStartup: false });
  }

  const server = app.listen(env.port, () => {
    console.log(`EstateDesk backend running in ${env.nodeEnv} mode on http://localhost:${env.port}`);
  });

  // Align keep-alive timeouts above standard reverse-proxy idle limits (60s) and cap hung requests
  server.keepAliveTimeout = 65000;
  server.headersTimeout = 66000;
  server.requestTimeout = 30000;

  let shuttingDown = false;

  const gracefulShutdown = (signal) => {
    if (shuttingDown) return;
    shuttingDown = true;
    console.log(`${signal} received. Closing HTTP server and database connections...`);

    const forceTimer = setTimeout(() => {
      console.error('Forced shutdown after timeout.');
      process.exit(1);
    }, 10000);
    forceTimer.unref();

    server.close(async (closeErr) => {
      if (closeErr) {
        console.error('Error closing HTTP server:', closeErr.message);
      }
      try {
        await syncSchedulerService.stop({ waitForInFlightMs: 4000 });
        await closeDB();
        clearTimeout(forceTimer);
        console.log('Shutdown complete.');
        process.exit(closeErr ? 1 : 0);
      } catch (error) {
        console.error('Error closing MongoDB connection:', error.message);
        clearTimeout(forceTimer);
        process.exit(1);
      }
    });

    if (typeof server.closeIdleConnections === 'function') {
      server.closeIdleConnections();
    }
  };

  process.on('SIGINT', () => gracefulShutdown('SIGINT'));
  process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));

  process.on('unhandledRejection', (reason) => {
    console.error('Unhandled Promise Rejection:', reason);
    gracefulShutdown('unhandledRejection');
  });

  process.on('uncaughtException', (error) => {
    console.error('Uncaught Exception:', error);
    gracefulShutdown('uncaughtException');
  });
};

startServer();
