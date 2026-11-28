function sanitizeText(input) {
  return String(input || '')
    .replace(/\bAKIA[0-9A-Z]{16}\b/g, '[REDACTED_AWS_ACCESS_KEY]')
    .replace(/\bBearer\s+[A-Za-z0-9._~+/=-]+/gi, 'Bearer [REDACTED]')
    .replace(/\beyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\b/g, '[REDACTED_JWT]')
    .replace(/((?:password|passwd|secret|api[_-]?key|access[_-]?token)\s*[=:]\s*)[^\s,;]+/gi, '$1[REDACTED]')
    .replace(/([\w.+-]+)@([\w.-]+\.[A-Za-z]{2,})/g, '[REDACTED_EMAIL]');
}

function sanitizeForAI(report) {
  return {
    severity: report.severity,
    summary: sanitizeText(report.summary),
    stats: report.stats,
    affectedServices: report.affectedServices.map(sanitizeText),
    topPatterns: report.topPatterns.slice(0, 8).map(item => ({
      message: sanitizeText(item.message),
      count: item.count,
      level: item.level,
      services: item.services.map(sanitizeText),
      sampleRequestIds: item.sampleRequestIds
    })),
    evidence: report.evidence.slice(0, 20).map(log => ({
      timestamp: log.timestamp,
      level: log.level,
      service: sanitizeText(log.service),
      message: sanitizeText(log.message).slice(0, 500),
      requestId: log.requestId ? sanitizeText(log.requestId) : null
    }))
  };
}

module.exports = { sanitizeText, sanitizeForAI };
