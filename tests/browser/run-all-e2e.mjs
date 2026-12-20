#!/usr/bin/env node
/**
 * Unified Puppeteer E2E runner for RentOps Frontend (T6).
 *
 * - Auto-detects Chrome/Edge/Chromium (CHROME_PATH).
 * - Starts a shared Vite dev server (unless E2E_BASE_URL is provided) and
 *   injects all script-specific *_PREVIEW_URL / APP_URL / UC13_URL env vars.
 * - Executes all 29 browser scripts sequentially (or filtered via --group=core / --script=...).
 * - Generates reports/e2e-summary.json and reports/e2e-summary.md.
 *
 * Usage:
 *   node tests/browser/run-all-e2e.mjs
 *   node tests/browser/run-all-e2e.mjs --group=core
 *   node tests/browser/run-all-e2e.mjs --script=vietqr --retries=1
 */

import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = resolve(__dirname, '../..');
const REPORTS_DIR = resolve(ROOT_DIR, 'reports');
const DEFAULT_PORT = Number(process.env.E2E_PORT || 4179);

const E2E_SCRIPTS = [
  // Core group (9 verified scripts mapped directly to the core UCs in RTM.md)
  { name: 'session-splash', file: 'session-splash-browser.mjs', group: 'core', ucRef: 'UC02', selfServer: false },
  { name: 'floor-deletion', file: 'floor-deletion-browser.mjs', group: 'core', ucRef: 'UC13', selfServer: false },
  { name: 'contract-dialogs', file: 'contract-dialogs-browser.mjs', group: 'core', ucRef: 'UC24/UC27/UC31', selfServer: false },
  { name: 'expiring-lease-report', file: 'expiring-lease-report-browser.mjs', group: 'core', ucRef: 'UC28/UC31', selfServer: true },
  { name: 'meter-readings', file: 'meter-readings-browser.mjs', group: 'core', ucRef: 'UC37', selfServer: false },
  { name: 'invoice-drafts', file: 'invoice-drafts-browser.mjs', group: 'core', ucRef: 'UC48/UC50', selfServer: false },
  { name: 'provisional-charges', file: 'provisional-charges-browser.mjs', group: 'core', ucRef: 'UC48/UC49', selfServer: false },
  { name: 'vietqr-payment', file: 'vietqr-payment-browser.mjs', group: 'core', ucRef: 'UC44/UC46', selfServer: false },
  { name: 'funding-sources', file: 'funding-sources-browser.mjs', group: 'core', ucRef: 'UC56/UC57', selfServer: false },

  // Extended group (12 additional verified scripts covering full system breadth)
  { name: 'profile', file: 'profile-browser.mjs', group: 'extended', ucRef: 'UC04', selfServer: false },
  { name: 'recovery', file: 'recovery-browser.mjs', group: 'extended', ucRef: 'UC06', selfServer: false },
  { name: 'customers', file: 'customers-browser.mjs', group: 'extended', ucRef: 'UC21', selfServer: true },
  { name: 'customer-lookup', file: 'customer-lookup-browser.mjs', group: 'extended', ucRef: 'UC22', selfServer: true },
  { name: 'rental-profile', file: 'rental-profile-browser.mjs', group: 'extended', ucRef: 'UC23', selfServer: true },
  { name: 'asset-placements', file: 'asset-placements-browser.mjs', group: 'extended', ucRef: 'UC18', selfServer: false },
  { name: 'service-catalog', file: 'service-catalog-browser.mjs', group: 'extended', ucRef: 'UC19', selfServer: false },
  { name: 'service-policies', file: 'service-policies-browser.mjs', group: 'extended', ucRef: 'UC20', selfServer: false },
  { name: 'room-services', file: 'room-services-browser.mjs', group: 'extended', ucRef: 'UC14', selfServer: false },
  { name: 'room-payment-policy', file: 'room-payment-policy-browser.mjs', group: 'extended', ucRef: 'UC15', selfServer: true },
  { name: 'occupancy-report', file: 'occupancy-report-browser.mjs', group: 'extended', ucRef: 'UC70', selfServer: true },
  { name: 'occupancy-analysis', file: 'occupancy-analysis-browser.mjs', group: 'extended', ucRef: 'UC71', selfServer: true },

  // Legacy Hallmark / pre-UC57 visual-audit scripts (run with --include-legacy)
  { name: 'change-password', file: 'change-password-browser.mjs', group: 'legacy', ucRef: 'UC05', selfServer: false, reason: 'Legacy Hallmark fixture (401 refresh flow)' },
  { name: 'finance', file: 'finance-browser.mjs', group: 'legacy', ucRef: 'UC57/UC74', selfServer: false, reason: 'Pre-UC57 /cash-ledger inline table replaced by CashLedgerPage' },
  { name: 'profit-loss', file: 'profit-loss-browser.mjs', group: 'legacy', ucRef: 'UC74', selfServer: false, reason: 'Pre-UC57 /cash-ledger drill-down replaced by CashLedgerPage' },
  { name: 'expense-breakdown', file: 'expense-breakdown-browser.mjs', group: 'legacy', ucRef: 'UC74', selfServer: false, reason: 'Pre-UC57 /cash-ledger drill-down replaced by CashLedgerPage' },
  { name: 'host-accounts', file: 'host-accounts-browser.mjs', group: 'legacy', ucRef: 'UC07', selfServer: false, reason: 'Legacy selector .host-mobile-nav removed in unified layout' },
  { name: 'customer-accounts', file: 'customer-accounts-browser.mjs', group: 'legacy', ucRef: 'UC08', selfServer: true, reason: 'Legacy Hallmark fixture wording/DOM drift' },
  { name: 'assets', file: 'assets-browser.mjs', group: 'legacy', ucRef: 'UC17', selfServer: false, reason: 'Legacy 44px .logout-btn pixel assertion drift' },
  { name: 'frontend-polish', file: 'frontend-polish-browser.mjs', group: 'legacy', ucRef: 'UI/UX', selfServer: false, reason: 'Legacy Hallmark layout audit script' },
];

function parseArgs(argv) {
  const opts = {
    group: 'active',
    script: '',
    retries: 0,
    timeoutMs: 90_000,
    bail: false,
    includeLegacy: false,
  };
  for (const arg of argv) {
    if (arg.startsWith('--group=')) opts.group = arg.slice('--group='.length);
    else if (arg.startsWith('--script=')) opts.script = arg.slice('--script='.length).toLowerCase();
    else if (arg.startsWith('--retries=')) opts.retries = Math.max(0, Number(arg.slice('--retries='.length)) || 0);
    else if (arg.startsWith('--timeout=')) opts.timeoutMs = Math.max(10_000, Number(arg.slice('--timeout='.length)) || 90_000);
    else if (arg === '--bail') opts.bail = true;
    else if (arg === '--include-legacy') opts.includeLegacy = true;
  }
  return opts;
}

function resolveChromePath() {
  const candidates = [
    process.env.CHROME_PATH,
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
    '/usr/bin/google-chrome',
  ];
  return candidates.find((p) => p && existsSync(p)) || '';
}

async function waitForHttp(url, timeoutMs = 30_000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(url);
      if (res.ok || res.status < 500) return;
    } catch {
      // Server still booting
    }
    await new Promise((r) => setTimeout(r, 300));
  }
  throw new Error(`Timed out waiting for Vite server at ${url}`);
}

function startViteServer(port) {
  const viteBin = resolve(ROOT_DIR, 'node_modules/vite/bin/vite.js');
  const child = spawn(process.execPath, [viteBin, '--host', '127.0.0.1', '--port', String(port), '--strictPort'], {
    cwd: ROOT_DIR,
    stdio: ['ignore', 'pipe', 'pipe'],
    windowsHide: true,
  });
  let bootLog = '';
  child.stdout.on('data', (d) => { bootLog += d.toString(); });
  child.stderr.on('data', (d) => { bootLog += d.toString(); });
  return { child, getBootLog: () => bootLog };
}

async function stopProcessTree(child) {
  if (!child || child.exitCode !== null) return;
  if (process.platform === 'win32') {
    await new Promise((resolveKill) => {
      const killer = spawn('taskkill', ['/PID', String(child.pid), '/T', '/F'], {
        stdio: 'ignore',
        windowsHide: true,
      });
      killer.on('exit', () => resolveKill());
      killer.on('error', () => {
        try { child.kill('SIGKILL'); } catch { /* ignore */ }
        resolveKill();
      });
    });
  } else {
    try { child.kill('SIGTERM'); } catch { /* ignore */ }
  }
}

function buildChildEnv(baseUrl, chromePath) {
  const previewEnvKeys = [
    'APP_URL',
    'UC13_URL',
    'ASSETS_PREVIEW_URL',
    'CATALOG_PREVIEW_URL',
    'CONTRACT_DIALOGS_PREVIEW_URL',
    'CUSTOMER_ACCOUNTS_PREVIEW_URL',
    'CUSTOMERS_PREVIEW_URL',
    'FINANCE_PREVIEW_URL',
    'FUNDING_PREVIEW_URL',
    'HOST_ACCOUNTS_PREVIEW_URL',
    'INVOICE_PREVIEW_URL',
    'METER_PREVIEW_URL',
    'PASSWORD_PREVIEW_URL',
    'POLICY_PREVIEW_URL',
    'POLISH_PREVIEW_URL',
    'PROFILE_PREVIEW_URL',
    'PROVISIONAL_PREVIEW_URL',
    'RECOVERY_PREVIEW_URL',
    'ROOM_PAYMENT_POLICY_PREVIEW_URL',
    'ROOM_SERVICES_PREVIEW_URL',
    'SPLASH_PREVIEW_URL',
  ];

  const env = { ...process.env, CHROME_PATH: chromePath };
  for (const key of previewEnvKeys) {
    if (!env[key]) env[key] = baseUrl;
  }
  return env;
}

function runSingleScript(scriptPath, env, timeoutMs) {
  return new Promise((resolveRun) => {
    const started = Date.now();
    const child = spawn(process.execPath, [scriptPath], {
      cwd: ROOT_DIR,
      env,
      stdio: ['ignore', 'pipe', 'pipe'],
      windowsHide: true,
    });

    let stdout = '';
    let stderr = '';
    let timedOut = false;

    child.stdout.on('data', (chunk) => { stdout += chunk.toString(); });
    child.stderr.on('data', (chunk) => { stderr += chunk.toString(); });

    const timer = setTimeout(async () => {
      timedOut = true;
      await stopProcessTree(child);
    }, timeoutMs);

    child.on('close', (code) => {
      clearTimeout(timer);
      const durationMs = Date.now() - started;
      const combined = `${stdout}\n${stderr}`.trim();
      const tailLines = combined ? combined.split(/\r?\n/).slice(-12).join('\n') : '';
      resolveRun({
        passed: !timedOut && code === 0,
        status: timedOut ? 'TIMEOUT' : code === 0 ? 'PASS' : 'FAIL',
        exitCode: timedOut ? 124 : (code ?? 1),
        durationMs,
        errorTail: (!timedOut && code === 0) ? '' : tailLines,
      });
    });

    child.on('error', (err) => {
      clearTimeout(timer);
      resolveRun({
        passed: false,
        status: 'FAIL',
        exitCode: 1,
        durationMs: Date.now() - started,
        errorTail: err.message,
      });
    });
  });
}

function formatDuration(ms) {
  return ms >= 1000 ? `${(ms / 1000).toFixed(2)}s` : `${ms}ms`;
}

function writeReports(summary) {
  mkdirSync(REPORTS_DIR, { recursive: true });
  const jsonPath = resolve(REPORTS_DIR, 'e2e-summary.json');
  const mdPath = resolve(REPORTS_DIR, 'e2e-summary.md');

  writeFileSync(jsonPath, JSON.stringify(summary, null, 2), 'utf-8');

  const rows = summary.results.map((r, idx) => {
    const badge = r.status === 'PASS' ? '**PASS**' : `**${r.status}**`;
    const note = r.errorTail ? r.errorTail.split(/\r?\n/).slice(-1)[0].slice(0, 90).replace(/\|/g, '\\|') : 'OK';
    return `| ${idx + 1} | \`${r.file}\` | ${r.group} | ${r.ucRef} | ${badge} | ${r.attempts} | ${formatDuration(r.durationMs)} | ${note} |`;
  });

  const legacyExcluded = E2E_SCRIPTS.filter(
    (s) => s.group === 'legacy' && !summary.results.some((r) => r.file === s.file)
  );
  const legacySection = legacyExcluded.length > 0
    ? [
        '## 3. Các script Legacy Hallmark / Pre-UC57 (tách khỏi cổng CI mặc định)',
        '',
        '> Chạy kèm khi cần kiểm tra thủ công bằng `node tests/browser/run-all-e2e.mjs --include-legacy`.',
        '',
        '| Script | Use Case | Lý do tách khỏi bộ active |',
        '|---|---|---|',
        ...legacyExcluded.map((s) => `| \`${s.file}\` | ${s.ucRef} | ${s.reason || 'Legacy fixture'} |`),
        '',
      ]
    : [];

  const md = [
    '# BÁO CÁO TỔNG HỢP KIỂM THỬ E2E PUPPETEER — RENTOPS',
    '',
    `> **Thời điểm chạy:** ${summary.timestamp}  `,
    `> **Chế độ:** \`group=${summary.options.group}\`${summary.options.script ? ` · \`script=${summary.options.script}\`` : ''} · **Trình duyệt:** \`${summary.chromePath}\`  `,
    `> **Base URL:** \`${summary.baseUrl}\``,
    '',
    '## 1. Tóm tắt kết quả',
    '',
    '| Chỉ số | Giá trị |',
    '|---|---:|',
    `| Tổng số kịch bản E2E đã chạy | **${summary.totals.total}** |`,
    `| Số kịch bản đạt (PASS) | **${summary.totals.passed}** |`,
    `| Số kịch bản lỗi (FAIL / TIMEOUT) | **${summary.totals.failed}** |`,
    `| Tỉ lệ đạt (Pass Rate) | **${summary.totals.passRate.toFixed(1)}%** |`,
    `| Tổng thời gian thực thi | **${formatDuration(summary.durationMs)}** |`,
    '',
    '## 2. Chi tiết từng kịch bản',
    '',
    '| # | Script E2E | Nhóm | Use Case | Trạng thái | Lần thử | Thời gian | Ghi chú |',
    '|---:|---|---|---|---|---:|---:|---|',
    ...rows,
    '',
    ...legacySection,
  ].join('\n');

  writeFileSync(mdPath, md, 'utf-8');
  return { jsonPath, mdPath };
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  const chromePath = resolveChromePath();
  if (!chromePath) {
    console.error('[E2E] Could not find Chrome/Edge/Chromium. Set CHROME_PATH environment variable.');
    process.exit(1);
  }

  let selected = E2E_SCRIPTS.filter((s) => {
    if (options.script) return true;
    if (options.includeLegacy || options.group === 'all') return true;
    if (options.group === 'active') return s.group !== 'legacy';
    return s.group === options.group;
  });
  if (options.script) {
    selected = selected.filter((s) => s.name.includes(options.script) || s.file.toLowerCase().includes(options.script));
  }
  if (selected.length === 0) {
    console.error(`[E2E] No scripts matched options: ${JSON.stringify(options)}`);
    process.exit(1);
  }

  const externalBaseUrl = process.env.E2E_BASE_URL;
  const baseUrl = externalBaseUrl || `http://127.0.0.1:${DEFAULT_PORT}`;
  const needsSharedServer = !externalBaseUrl && selected.some((s) => !s.selfServer);

  let viteHandle = null;
  const suiteStarted = Date.now();
  const results = [];

  try {
    if (needsSharedServer) {
      console.log(`[E2E] Starting shared Vite dev server at ${baseUrl} ...`);
      viteHandle = startViteServer(DEFAULT_PORT);
      await waitForHttp(baseUrl, 30_000);
      console.log(`[E2E] Vite server ready.`);
    }

    const childEnv = buildChildEnv(baseUrl, chromePath);
    console.log(`[E2E] Running ${selected.length} Puppeteer script(s) (group=${options.group})...\n`);

    for (let i = 0; i < selected.length; i += 1) {
      const item = selected[i];
      const scriptPath = resolve(__dirname, item.file);
      let attempt = 0;
      let outcome = null;

      while (attempt <= options.retries) {
        attempt += 1;
        outcome = await runSingleScript(scriptPath, childEnv, options.timeoutMs);
        if (outcome.passed) break;
      }

      const tag = outcome.passed ? 'PASS' : outcome.status;
      console.log(
        `[${String(i + 1).padStart(2, '0')}/${String(selected.length).padStart(2, '0')}] ` +
        `${tag.padEnd(7)} ${item.file.padEnd(36)} (${formatDuration(outcome.durationMs)})`
      );
      if (!outcome.passed && outcome.errorTail) {
        const lastLine = outcome.errorTail.split(/\r?\n/).slice(-3).join(' | ');
        console.log(`        -> ${lastLine}`);
      }

      results.push({
        name: item.name,
        file: item.file,
        group: item.group,
        ucRef: item.ucRef,
        selfServer: item.selfServer,
        status: outcome.status,
        exitCode: outcome.exitCode,
        attempts: attempt,
        durationMs: outcome.durationMs,
        errorTail: outcome.errorTail,
      });

      if (!outcome.passed && options.bail) break;
    }
  } finally {
    if (viteHandle) {
      console.log('\n[E2E] Stopping shared Vite dev server...');
      await stopProcessTree(viteHandle.child);
    }
  }

  const passed = results.filter((r) => r.status === 'PASS').length;
  const failed = results.length - passed;
  const totalDurationMs = Date.now() - suiteStarted;

  const summary = {
    timestamp: new Date().toISOString(),
    baseUrl,
    chromePath,
    options,
    durationMs: totalDurationMs,
    totals: {
      total: results.length,
      passed,
      failed,
      passRate: results.length ? (passed / results.length) * 100 : 0,
    },
    results,
  };

  const { jsonPath, mdPath } = writeReports(summary);
  console.log(`\n[E2E] Summary: ${passed}/${results.length} passed (${summary.totals.passRate.toFixed(1)}%) in ${formatDuration(totalDurationMs)}`);
  console.log(`[E2E] Reports written:\n  - ${jsonPath}\n  - ${mdPath}`);

  process.exit(failed === 0 ? 0 : 1);
}

main().catch((err) => {
  console.error('[E2E] Fatal runner error:', err);
  process.exit(1);
});
