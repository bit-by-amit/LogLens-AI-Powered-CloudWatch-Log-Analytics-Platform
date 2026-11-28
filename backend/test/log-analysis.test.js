const test = require('node:test');
const assert = require('node:assert/strict');
const { analyzeLogs, fingerprint } = require('../src/services/log-analysis.service');
const { sanitizeText } = require('../src/utils/log-sanitizer');
const { makeSampleLogs } = require('../src/services/sample-logs');

test('groups repeated errors and calculates severity counts', () => {
  const report = analyzeLogs([
    { timestamp: '2026-01-01T10:00:00Z', level: 'ERROR', message: 'Database connection timeout after 10 seconds', service: 'auth' },
    { timestamp: '2026-01-01T10:01:00Z', level: 'ERROR', message: 'Database connection timeout after 20 seconds', service: 'auth' },
    { timestamp: '2026-01-01T10:02:00Z', level: 'WARN', message: 'Retry attempt', service: 'auth' }
  ]);
  assert.equal(report.stats.total, 3);
  assert.equal(report.stats.error, 2);
  assert.equal(report.stats.warn, 1);
  assert.equal(report.topPatterns[0].count, 2);
  assert.equal(report.severity, 'MEDIUM');
  assert.ok(report.possibleCauses.some(cause => cause.title.includes('Database')));
});

test('fingerprint normalizes numeric differences', () => {
  assert.equal(fingerprint('request failed after 10 seconds'), fingerprint('request failed after 20 seconds'));
});

test('sanitizer redacts credentials and email addresses', () => {
  const result = sanitizeText('password=hunter2 AKIA1234567890ABCDEF user@example.com Bearer abc.def');
  assert.doesNotMatch(result, /hunter2|AKIA1234567890ABCDEF|user@example.com|Bearer abc\.def/);
  assert.match(result, /REDACTED/);
});


test('sample log stream includes recent auth, payment and catalog events', () => {
  const logs = makeSampleLogs();
  const groups = new Set(logs.map(log => log.logGroup));
  assert.ok(logs.length >= 25);
  assert.ok(groups.has('/aws/application/auth-api'));
  assert.ok(groups.has('/aws/application/payment-api'));
  assert.ok(logs.every(log => Number.isFinite(new Date(log.timestamp).getTime())));
  assert.ok(logs.some(log => log.level === 'ERROR'));
});
