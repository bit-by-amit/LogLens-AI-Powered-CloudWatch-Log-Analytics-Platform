const SEVERITY_RANK = { INFO: 1, WARN: 2, WARNING: 2, ERROR: 3, FATAL: 4, CRITICAL: 4 };

function inferLevel(log) {
  const explicit = String(log.level || '').toUpperCase();
  if (SEVERITY_RANK[explicit]) return explicit === 'WARNING' ? 'WARN' : explicit;
  const message = String(log.message || '');
  if (/\b(fatal|critical)\b/i.test(message)) return 'FATAL';
  if (/\b(error|exception|failed|failure|timeout|timed out|http 5\d\d)\b/i.test(message)) return 'ERROR';
  if (/\b(warn|warning|slow|retry)\b/i.test(message)) return 'WARN';
  return 'INFO';
}

function normalizeLog(log) {
  return {
    timestamp: log.timestamp || log['@timestamp'] || new Date().toISOString(),
    level: inferLevel(log),
    service: log.service || log.logStream || 'unknown-service',
    message: String(log.message || log['@message'] || '').slice(0, 4000),
    requestId: log.requestId || null,
    logStream: log.logStream || null,
    logGroup: log.logGroup || null
  };
}

function fingerprint(message) {
  return message.toLowerCase()
    .replace(/[0-9a-f]{8}-[0-9a-f-]{27,}/gi, '<uuid>')
    .replace(/\b\d+(?:\.\d+)?\b/g, '<n>')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 180);
}

function getPossibleCauses(patterns) {
  const text = patterns.map(item => item.message).join(' ').toLowerCase();
  const causes = [];
  if (/database|sql|connection pool|query/.test(text)) {
    causes.push({
      title: 'Database connectivity or connection-pool pressure',
      confidence: 'medium',
      rationale: 'Repeated database connection or query failures can indicate an unavailable database, exhausted pool, or slow queries.',
      checks: ['Check database availability and connection limits.', 'Inspect pool size, idle timeout and acquisition timeout settings.', 'Review database CPU, connections and slow-query metrics.']
    });
  }
  if (/upstream|http 5\d\d|provider|gateway/.test(text)) {
    causes.push({
      title: 'Upstream dependency failure',
      confidence: 'medium',
      rationale: 'Gateway and upstream errors suggest a dependency may be failing or responding slowly.',
      checks: ['Check the dependency status and latency.', 'Review retry and circuit-breaker configuration.', 'Compare failures across dependent services.']
    });
  }
  if (/jwt|token|signature|unauthorized|forbidden/.test(text)) {
    causes.push({
      title: 'Authentication or token-validation issue',
      confidence: 'low',
      rationale: 'Token and signature errors can arise from expired tokens, mismatched signing keys, or client clock drift.',
      checks: ['Verify token issuer, audience and expiry.', 'Confirm signing keys are consistent across instances.', 'Check client and server clock synchronization.']
    });
  }
  if (/memory|out of memory|heap|killed/.test(text)) {
    causes.push({
      title: 'Memory pressure',
      confidence: 'medium',
      rationale: 'Memory-related messages can indicate heap pressure or an oversized workload.',
      checks: ['Inspect memory utilization and heap metrics.', 'Review recent deployment and workload changes.', 'Capture a heap profile if the issue is reproducible.']
    });
  }
  if (!causes.length && patterns.length) {
    causes.push({
      title: 'Application-level failure requiring code-path inspection',
      confidence: 'low',
      rationale: 'The available log messages show repeated errors but do not establish a specific infrastructure cause.',
      checks: ['Correlate affected request IDs across services.', 'Inspect the stack trace and recent deployment changes.', 'Compare the failing time window with dependency metrics.']
    });
  }
  return causes;
}

function analyzeLogs(inputLogs) {
  const logs = inputLogs.map(normalizeLog).sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));
  const counts = { total: logs.length, info: 0, warn: 0, error: 0, fatal: 0 };
  const groups = new Map();

  for (const log of logs) {
    const key = fingerprint(log.message) || '(empty message)';
    if (log.level === 'INFO') counts.info++;
    else if (log.level === 'WARN') counts.warn++;
    else if (log.level === 'FATAL' || log.level === 'CRITICAL') counts.fatal++;
    else counts.error++;

    const existing = groups.get(key) || {
      fingerprint: key,
      message: log.message,
      count: 0,
      level: log.level,
      services: new Set(),
      firstSeen: log.timestamp,
      lastSeen: log.timestamp,
      sampleRequestIds: []
    };
    existing.count++;
    existing.services.add(log.service);
    if (new Date(log.timestamp) < new Date(existing.firstSeen)) existing.firstSeen = log.timestamp;
    if (new Date(log.timestamp) > new Date(existing.lastSeen)) existing.lastSeen = log.timestamp;
    if (log.requestId && existing.sampleRequestIds.length < 5 && !existing.sampleRequestIds.includes(log.requestId)) {
      existing.sampleRequestIds.push(log.requestId);
    }
    groups.set(key, existing);
  }

  const patterns = [...groups.values()]
    .map(item => ({ ...item, services: [...item.services] }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 8);
  const severity = counts.fatal > 0 ? 'CRITICAL'
    : counts.error >= 10 ? 'HIGH'
    : counts.error > 0 ? 'MEDIUM'
    : counts.warn > 0 ? 'LOW' : 'INFO';
  const evidence = logs.slice(0, 30);
  const causes = getPossibleCauses(patterns);
  const topPattern = patterns[0];
  const summary = logs.length === 0
    ? 'No log events matched this investigation window.'
    : `${counts.error + counts.fatal} error/fatal events and ${counts.warn} warnings were found across ${new Set(logs.map(log => log.service)).size} service(s).${topPattern ? ` The most frequent pattern was "${topPattern.message}" (${topPattern.count} occurrence(s)).` : ''}`;

  return {
    severity,
    summary,
    stats: counts,
    affectedServices: [...new Set(logs.map(log => log.service))],
    topPatterns: patterns,
    possibleCauses: causes,
    recommendations: causes.flatMap(cause => cause.checks).slice(0, 8),
    timeline: buildTimeline(logs),
    evidence,
    generatedBy: 'rules-engine'
  };
}

function buildTimeline(logs) {
  const buckets = new Map();
  for (const log of logs) {
    const date = new Date(log.timestamp);
    if (Number.isNaN(date.getTime())) continue;
    date.setMinutes(Math.floor(date.getMinutes() / 5) * 5, 0, 0);
    const key = date.toISOString();
    const item = buckets.get(key) || { time: key, info: 0, warn: 0, error: 0 };
    if (log.level === 'INFO') item.info++;
    else if (log.level === 'WARN') item.warn++;
    else item.error++;
    buckets.set(key, item);
  }
  return [...buckets.values()].sort((a, b) => a.time.localeCompare(b.time));
}

module.exports = { analyzeLogs, normalizeLog, fingerprint };
