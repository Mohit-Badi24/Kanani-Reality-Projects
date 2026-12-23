import fs from 'node:fs';
import { monitorEventLoopDelay } from 'node:perf_hooks';
import path from 'node:path';

const telemetryPath = process.env.LOADTEST_TELEMETRY_FILE;

if (telemetryPath) {
  fs.mkdirSync(path.dirname(telemetryPath), { recursive: true });
  fs.writeFileSync(telemetryPath, '');

  const loopMonitor = monitorEventLoopDelay({ resolution: 10 });
  loopMonitor.enable();

  let prevCpu = process.cpuUsage();
  let prevHr = process.hrtime.bigint();

  const timer = setInterval(() => {
    const nowHr = process.hrtime.bigint();
    const elapsedUs = Number(nowHr - prevHr) / 1000;
    const cpuDelta = process.cpuUsage(prevCpu);
    prevCpu = process.cpuUsage();
    prevHr = nowHr;

    const totalCpuUs = cpuDelta.user + cpuDelta.system;
    const cpuPercent = elapsedUs > 0 ? +((totalCpuUs / elapsedUs) * 100).toFixed(2) : 0;
    const mem = process.memoryUsage();

    const sample = {
      ts: new Date().toISOString(),
      rssMB: +(mem.rss / 1024 / 1024).toFixed(2),
      heapUsedMB: +(mem.heapUsed / 1024 / 1024).toFixed(2),
      heapTotalMB: +(mem.heapTotal / 1024 / 1024).toFixed(2),
      cpuPercent,
      eventLoopDelayMs: {
        p50: +(loopMonitor.percentile(50) / 1e6).toFixed(2),
        p95: +(loopMonitor.percentile(95) / 1e6).toFixed(2),
        p99: +(loopMonitor.percentile(99) / 1e6).toFixed(2),
        max: +(loopMonitor.max / 1e6).toFixed(2),
      },
    };

    loopMonitor.reset();
    fs.appendFileSync(telemetryPath, `${JSON.stringify(sample)}\n`);
  }, 1000);

  timer.unref();
}
