const templates = [
  { mins: 2, level: 'ERROR', service: 'auth-api', message: 'Database connection timeout while acquiring connection from pool', requestId: 'req-a102' },
  { mins: 3, level: 'WARN', service: 'auth-api', message: 'Database retry attempt 1 of 3', requestId: 'req-a102' },
  { mins: 4, level: 'ERROR', service: 'auth-api', message: 'Database connection timeout while acquiring connection from pool', requestId: 'req-a103' },
  { mins: 5, level: 'ERROR', service: 'auth-api', message: 'Database connection timeout while acquiring connection from pool', requestId: 'req-a104' },
  { mins: 6, level: 'INFO', service: 'auth-api', message: 'Health check completed successfully', requestId: 'req-health-1' },
  { mins: 8, level: 'WARN', service: 'auth-api', message: 'Database pool utilization reached 92 percent', requestId: 'req-metrics-1' },
  { mins: 9, level: 'ERROR', service: 'auth-api', message: 'POST /api/login returned HTTP 500', requestId: 'req-a105' },
  { mins: 10, level: 'ERROR', service: 'auth-api', message: 'Database connection timeout while acquiring connection from pool', requestId: 'req-a106' },
  { mins: 12, level: 'INFO', service: 'auth-api', message: 'Application started on port 4000', requestId: 'req-start-1' },
  { mins: 14, level: 'ERROR', service: 'payment-api', message: 'Upstream payment provider returned HTTP 502', requestId: 'req-p201' },
  { mins: 15, level: 'WARN', service: 'payment-api', message: 'Payment provider response latency exceeded 2500ms', requestId: 'req-p201' },
  { mins: 17, level: 'ERROR', service: 'auth-api', message: 'Database connection timeout while acquiring connection from pool', requestId: 'req-a107' },
  { mins: 19, level: 'ERROR', service: 'auth-api', message: 'JWT signature verification failed for incoming request', requestId: 'req-a108' },
  { mins: 22, level: 'INFO', service: 'catalog-api', message: 'GET /api/products returned HTTP 200', requestId: 'req-c301' },
  { mins: 24, level: 'ERROR', service: 'payment-api', message: 'Upstream payment provider returned HTTP 502', requestId: 'req-p202' },
  { mins: 28, level: 'WARN', service: 'auth-api', message: 'Database pool utilization reached 89 percent', requestId: 'req-metrics-2' },
  { mins: 31, level: 'ERROR', service: 'auth-api', message: 'Database connection timeout while acquiring connection from pool', requestId: 'req-a109' },
  { mins: 35, level: 'INFO', service: 'catalog-api', message: 'Cache refresh completed', requestId: 'req-c302' },
  { mins: 38, level: 'ERROR', service: 'payment-api', message: 'Upstream payment provider returned HTTP 502', requestId: 'req-p203' },
  { mins: 42, level: 'WARN', service: 'auth-api', message: 'Slow request detected: POST /api/login took 3200ms', requestId: 'req-a110' },
  { mins: 45, level: 'ERROR', service: 'auth-api', message: 'Database connection timeout while acquiring connection from pool', requestId: 'req-a111' },
  { mins: 49, level: 'INFO', service: 'catalog-api', message: 'GET /api/categories returned HTTP 200', requestId: 'req-c303' },
  { mins: 53, level: 'ERROR', service: 'auth-api', message: 'Database connection timeout while acquiring connection from pool', requestId: 'req-a112' },
  { mins: 57, level: 'WARN', service: 'payment-api', message: 'Provider retry attempt 1 of 2', requestId: 'req-p204' },
  { mins: 61, level: 'ERROR', service: 'payment-api', message: 'Upstream payment provider returned HTTP 502', requestId: 'req-p204' },
  { mins: 66, level: 'INFO', service: 'auth-api', message: 'User session refreshed', requestId: 'req-a113' },
  { mins: 72, level: 'ERROR', service: 'auth-api', message: 'Database connection timeout while acquiring connection from pool', requestId: 'req-a114' },
  { mins: 78, level: 'INFO', service: 'catalog-api', message: 'Inventory sync completed', requestId: 'req-c304' },
  { mins: 84, level: 'ERROR', service: 'auth-api', message: 'Database connection timeout while acquiring connection from pool', requestId: 'req-a115' },
  { mins: 90, level: 'WARN', service: 'auth-api', message: 'Database pool utilization reached 86 percent', requestId: 'req-metrics-3' },
  { mins: 96, level: 'ERROR', service: 'auth-api', message: 'Database connection timeout while acquiring connection from pool', requestId: 'req-a116' },
  { mins: 103, level: 'INFO', service: 'payment-api', message: 'Payment reconciliation job completed', requestId: 'req-p205' }
];

function makeSampleLogs() {
  const now = Date.now();
  return templates.map((item, index) => ({
    timestamp: new Date(now - item.mins * 60_000).toISOString(),
    level: item.level,
    service: item.service,
    message: item.message,
    requestId: item.requestId,
    logStream: `${item.service}/instance-${index % 3}`,
    logGroup: `/aws/application/${item.service}`
  }));
}

module.exports = { makeSampleLogs };
