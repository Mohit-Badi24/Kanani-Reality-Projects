import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import mongoose from 'mongoose';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const backendDir = path.resolve(__dirname, '..');
const resultsDir = path.join(__dirname, 'results');

const LOADTEST_URI = process.env.LOADTEST_MONGODB_URI || 'mongodb://127.0.0.1:27017/estatedesk_loadtest';
const BENCH_PORT = Number(process.env.BENCH_PORT || 5055);
const RATELIMIT_PORT = Number(process.env.RATELIMIT_PORT || 5056);
const K6_BIN = process.env.K6_BIN || 'k6';

const suiteArg = process.argv.find((a) => a.startsWith('--suite='))?.split('=')[1] || 'all';

const assertIsolatedDb = (uri) => {
  const dbName = uri.split('/').pop()?.split('?')[0] || '';
  if (!dbName.toLowerCase().includes('loadtest')) {
    throw new Error(`Refusing to run against non-isolated DB: ${dbName}`);
  }
};

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const waitForHealth = async (baseUrl) => {
  for (let i = 0; i < 40; i += 1) {
    try {
      const res = await fetch(`${baseUrl}/api/health`);
      if (res.ok) return;
    } catch {
      // Wait for server startup
    }
    await sleep(250);
  }
  throw new Error(`Timed out waiting for ${baseUrl}/api/health`);
};

const startServer = async ({ port, rateLimitMax, authRateLimitMax, telemetryFile }) => {
  const env = {
    ...process.env,
    PORT: String(port),
    NODE_ENV: 'development',
    MONGODB_URI: LOADTEST_URI,
    CLIENT_URL: 'http://localhost:5173',
    TRUST_PROXY: 'false',
    COOKIE_SECURE: 'false',
    COOKIE_SAME_SITE: 'lax',
    RATE_LIMIT_WINDOW_MS: '60000',
    RATE_LIMIT_MAX: String(rateLimitMax),
    AUTH_RATE_LIMIT_WINDOW_MS: '900000',
    AUTH_RATE_LIMIT_MAX: String(authRateLimitMax),
    LOADTEST_TELEMETRY_FILE: telemetryFile,
  };

  const child = spawn(
    process.execPath,
    ['--import', './load-tests/telemetry-preload.mjs', 'server.js'],
    {
      cwd: backendDir,
      env,
      stdio: ['ignore', 'pipe', 'pipe'],
    }
  );

  let logs = '';
  child.stdout.on('data', (d) => {
    logs += d.toString();
  });
  child.stderr.on('data', (d) => {
    logs += d.toString();
  });

  try {
    await waitForHealth(`http://127.0.0.1:${port}`);
  } catch (err) {
    child.kill();
    throw new Error(`${err.message}\nServer logs:\n${logs}`);
  }

  return {
    child,
    getLogs: () => logs,
    stop: async () => {
      if (!child.killed) {
        child.kill('SIGTERM');
        await new Promise((resolve) => {
          const timer = setTimeout(() => {
            child.kill();
            resolve();
          }, 3000);
          child.once('exit', () => {
            clearTimeout(timer);
            resolve();
          });
        });
      }
    },
  };
};

const readTelemetrySlice = (filePath, sinceIso) => {
  if (!fs.existsSync(filePath)) return null;
  const lines = fs
    .readFileSync(filePath, 'utf8')
    .trim()
    .split('\n')
    .filter(Boolean)
    .map((line) => JSON.parse(line))
    .filter((sample) => sample.ts >= sinceIso);

  if (lines.length === 0) return null;

  const avg = (arr) => +(arr.reduce((a, b) => a + b, 0) / arr.length).toFixed(2);
  const max = (arr) => +Math.max(...arr).toFixed(2);

  return {
    samples: lines.length,
    cpuPercentAvg: avg(lines.map((s) => s.cpuPercent)),
    cpuPercentPeak: max(lines.map((s) => s.cpuPercent)),
    rssMBPeak: max(lines.map((s) => s.rssMB)),
    heapUsedMBPeak: max(lines.map((s) => s.heapUsedMB)),
    eventLoopP95MaxMs: max(lines.map((s) => s.eventLoopDelayMs.p95)),
    eventLoopMaxMs: max(lines.map((s) => s.eventLoopDelayMs.max)),
  };
};

const getMongoSnapshot = async () => {
  const status = await mongoose.connection.db.admin().serverStatus();
  return {
    connectionsCurrent: status.connections?.current ?? null,
    connectionsAvailable: status.connections?.available ?? null,
    opcounters: {
      query: Number(status.opcounters?.query ?? 0),
      command: Number(status.opcounters?.command ?? 0),
      getmore: Number(status.opcounters?.getmore ?? 0),
      insert: Number(status.opcounters?.insert ?? 0),
      update: Number(status.opcounters?.update ?? 0),
      delete: Number(status.opcounters?.delete ?? 0),
    },
  };
};

const runK6 = ({ scriptName, label, envVars = {}, telemetryFile }) => {
  const summaryPath = path.join(resultsDir, `${label}.summary.json`);
  const scriptPath = path.join(__dirname, scriptName);
  const startIso = new Date().toISOString();

  const args = ['run', '--summary-export', summaryPath];
  for (const [k, v] of Object.entries(envVars)) {
    args.push('-e', `${k}=${v}`);
  }
  args.push(scriptPath);

  const res = spawnSync(K6_BIN, args, {
    cwd: backendDir,
    encoding: 'utf8',
  });

  const telemetry = readTelemetrySlice(telemetryFile, startIso);
  let parsed = null;
  if (fs.existsSync(summaryPath)) {
    parsed = JSON.parse(fs.readFileSync(summaryPath, 'utf8'));
  }

  const metric = (name) => parsed?.metrics?.[name]?.values || parsed?.metrics?.[name] || {};
  const dur = metric('http_req_duration');
  const reqs = metric('http_reqs');
  const failed = metric('http_req_failed');
  const unexpected = metric('unexpected_errors');
  const r429 = metric('rate_limited_responses');
  const r5xx = metric('server_error_responses');
  const timeouts = metric('request_timeouts');

  return {
    label,
    script: scriptName,
    exitCode: res.status,
    rps: +(reqs.rate || 0).toFixed(2),
    totalRequests: reqs.count || 0,
    avgMs: +(dur.avg || 0).toFixed(2),
    p50Ms: +(dur.med || 0).toFixed(2),
    p95Ms: +(dur['p(95)'] || 0).toFixed(2),
    p99Ms: +(dur['p(99)'] || 0).toFixed(2),
    maxMs: +(dur.max || 0).toFixed(2),
    httpReqFailedRate: +(failed.rate ?? failed.value ?? 0).toFixed(4),
    httpReqFailedCount: failed.passes ?? 0,
    unexpectedErrorRate: +(unexpected.rate ?? unexpected.value ?? 0).toFixed(4),
    rateLimited429Count: r429.count || 0,
    serverError5xxCount: r5xx.count || 0,
    timeoutCount: timeouts.count || 0,
    rawMetrics: parsed?.metrics || null,
    telemetry,
    stderrTail: res.status !== 0 ? (res.stderr || '').slice(-400) : '',
  };
};

const runWithMongoDelta = async (fn) => {
  const before = await getMongoSnapshot();
  const result = await fn();
  const after = await getMongoSnapshot();
  return {
    ...result,
    mongo: {
      connectionsPeakObserved: Math.max(before.connectionsCurrent || 0, after.connectionsCurrent || 0),
      queryDelta: after.opcounters.query - before.opcounters.query,
      commandDelta: after.opcounters.command - before.opcounters.command,
      insertDelta: after.opcounters.insert - before.opcounters.insert,
      deleteDelta: after.opcounters.delete - before.opcounters.delete,
    },
  };
};

const main = async () => {
  assertIsolatedDb(LOADTEST_URI);
  fs.mkdirSync(resultsDir, { recursive: true });
  await mongoose.connect(LOADTEST_URI, { serverSelectionTimeoutMS: 5000 });

  const report = {
    startedAt: new Date().toISOString(),
    suite: suiteArg,
    runs: [],
  };

  const benchBaseUrl = `http://127.0.0.1:${BENCH_PORT}`;
  const mainTelemetry = path.join(resultsDir, 'server-telemetry-main.jsonl');

  if (suiteArg === 'all' || suiteArg === 'cache') {
    // Restart fresh server before cold-cache vs warm-cache comparison
    const srv = await startServer({
      port: BENCH_PORT,
      rateLimitMax: 1000000,
      authRateLimitMax: 1000000,
      telemetryFile: mainTelemetry,
    });
    try {
      for (const phase of ['cold', 'warm', 'invalidation']) {
        const res = await runWithMongoDelta(() =>
          Promise.resolve(
            runK6({
              scriptName: 'cache-performance.js',
              label: `cache-${phase}`,
              envVars: {
                BASE_URL: benchBaseUrl,
                CACHE_PHASE: phase,
                VUS: phase === 'invalidation' ? '1' : '10',
                ITERATIONS: phase === 'invalidation' ? '1' : '80',
              },
              telemetryFile: mainTelemetry,
            })
          )
        );
        report.runs.push(res);
      }
    } finally {
      await srv.stop();
    }
  }

  if (
    suiteArg === 'all' ||
    suiteArg === 'endpoints' ||
    suiteArg === 'mixed' ||
    suiteArg === 'auth'
  ) {
    const srv = await startServer({
      port: BENCH_PORT,
      rateLimitMax: 1000000,
      authRateLimitMax: 1000000,
      telemetryFile: mainTelemetry,
    });

    try {
      const progressiveVUs = [5, 10, 25, 50, 100];
      const scriptsToRun = [];

      if (suiteArg === 'all' || suiteArg === 'endpoints') {
        scriptsToRun.push(
          { script: 'properties-list.js', name: 'list', hold: '6s' },
          { script: 'property-details.js', name: 'details', hold: '6s' },
          { script: 'property-search.js', name: 'search', hold: '6s' },
          { script: 'property-stats.js', name: 'stats', hold: '6s' }
        );
      }
      if (suiteArg === 'all' || suiteArg === 'mixed') {
        scriptsToRun.push({ script: 'mixed-traffic.js', name: 'mixed', hold: '8s' });
      }
      if (suiteArg === 'all' || suiteArg === 'auth') {
        scriptsToRun.push({ script: 'auth-lifecycle.js', name: 'auth', hold: '6s' });
      }

      for (const spec of scriptsToRun) {
        for (const vus of progressiveVUs) {
          const res = await runWithMongoDelta(() =>
            Promise.resolve(
              runK6({
                scriptName: spec.script,
                label: `${spec.name}-${vus}vu`,
                envVars: {
                  BASE_URL: benchBaseUrl,
                  VUS: String(vus),
                  RAMP_UP: '2s',
                  HOLD: spec.hold,
                  RAMP_DOWN: '1s',
                },
                telemetryFile: mainTelemetry,
              })
            )
          );
          report.runs.push(res);
          // Cool-down briefly between runs so event loop and Mongo connections settle
          await sleep(1000);
        }
      }
    } finally {
      await srv.stop();
    }
  }

  if (suiteArg === 'all' || suiteArg === 'ratelimit') {
    const rlTelemetry = path.join(resultsDir, 'server-telemetry-ratelimit.jsonl');
    const srv = await startServer({
      port: RATELIMIT_PORT,
      rateLimitMax: 120,
      authRateLimitMax: 20,
      telemetryFile: rlTelemetry,
    });
    try {
      const res = await runWithMongoDelta(() =>
        Promise.resolve(
          runK6({
            scriptName: 'rate-limit.js',
            label: 'rate-limit-defaults',
            envVars: {
              BASE_URL: `http://127.0.0.1:${RATELIMIT_PORT}`,
            },
            telemetryFile: rlTelemetry,
          })
        )
      );
      report.runs.push(res);
    } finally {
      await srv.stop();
    }
  }

  report.finishedAt = new Date().toISOString();
  const outFile = path.join(resultsDir, `benchmark-${suiteArg}.json`);
  fs.writeFileSync(outFile, JSON.stringify(report, null, 2));
  console.log(
    JSON.stringify(
      {
        summaryFile: outFile,
        totalRuns: report.runs.length,
        runs: report.runs.map((r) => ({
          label: r.label,
          exitCode: r.exitCode,
          rps: r.rps,
          p50Ms: r.p50Ms,
          p95Ms: r.p95Ms,
          p99Ms: r.p99Ms,
          unexpectedErrorRate: r.unexpectedErrorRate,
          r429: r.rateLimited429Count,
          r5xx: r.serverError5xxCount,
          timeouts: r.timeoutCount,
          mongoQueryDelta: r.mongo?.queryDelta,
          cpuPeak: r.telemetry?.cpuPercentPeak,
          rssPeakMB: r.telemetry?.rssMBPeak,
          elMaxMs: r.telemetry?.eventLoopMaxMs,
        })),
      },
      null,
      2
    )
  );

  await mongoose.disconnect();
};

main().catch(async (err) => {
  console.error('Benchmark runner error:', err);
  await mongoose.disconnect().catch(() => {});
  process.exit(1);
});
