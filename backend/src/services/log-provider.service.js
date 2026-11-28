const env = require('../config/env');
const { makeSampleLogs } = require('./sample-logs');
const {
  CloudWatchLogsClient,
  DescribeLogGroupsCommand,
  StartQueryCommand,
  GetQueryResultsCommand,
  StopQueryCommand
} = require('@aws-sdk/client-cloudwatch-logs');

const cloudWatchClient = env.logSource === 'cloudwatch'
  ? new CloudWatchLogsClient({ region: env.awsRegion })
  : null;

function toEpochSeconds(value) {
  const milliseconds = new Date(value).getTime();
  if (!Number.isFinite(milliseconds)) throw new Error('Invalid investigation time range.');
  return Math.floor(milliseconds / 1000);
}

async function listLogGroups() {
  if (env.logSource === 'mock') {
    return [...new Set(makeSampleLogs().map(log => log.logGroup))].sort().map(logGroupName => ({
      logGroupName,
      storedBytes: 0,
      source: 'mock'
    }));
  }
  const groups = [];
  let nextToken;
  do {
    const response = await cloudWatchClient.send(new DescribeLogGroupsCommand({ limit: 50, nextToken }));
    groups.push(...(response.logGroups || []));
    nextToken = response.nextToken;
  } while (nextToken);
  return groups.map(group => ({
    logGroupName: group.logGroupName,
    storedBytes: group.storedBytes || 0,
    retentionInDays: group.retentionInDays || null,
    source: 'cloudwatch'
  }));
}

async function listLogs({ logGroup, startTime, endTime, severity = 'ALL', limit = 100 }) {
  const start = toEpochSeconds(startTime);
  const end = toEpochSeconds(endTime);
  const safeLimit = Math.min(Math.max(Number(limit) || 100, 1), 500);

  if (env.logSource === 'mock') {
    let logs = makeSampleLogs().filter(log => {
      const time = new Date(log.timestamp).getTime();
      const inGroup = !logGroup || log.logGroup === logGroup;
      const inWindow = time >= start * 1000 && time <= end * 1000;
      const severityMatch = severity === 'ALL' || log.level === severity;
      return inGroup && inWindow && severityMatch;
    });
    return logs.sort((a, b) => b.timestamp.localeCompare(a.timestamp)).slice(0, safeLimit);
  }

  const queryId = await startCloudWatchQuery({ logGroup, start, end, limit: safeLimit, severity });
  return await waitForCloudWatchQuery(queryId);
}

function buildQuery(severity, limit) {
  const severityFilter = severity && severity !== 'ALL'
    ? `| filter @message like /${severity === 'ERROR' ? 'ERROR|Exception|exception|failed|timeout' : severity}/`
    : '';
  return `fields @timestamp, @message, @logStream\n${severityFilter}\n| sort @timestamp desc\n| limit ${limit}`;
}

async function startCloudWatchQuery({ logGroup, start, end, limit, severity = 'ALL' }) {
  const response = await cloudWatchClient.send(new StartQueryCommand({
    logGroupName: logGroup || env.awsLogGroup,
    startTime: start,
    endTime: end,
    queryString: buildQuery(severity, limit),
    limit
  }));
  if (!response.queryId) throw new Error('CloudWatch did not return a query ID.');
  return response.queryId;
}

function mapCloudWatchRows(rows = []) {
  return rows.map(row => {
    const values = Object.fromEntries((row || []).map(field => [field.field, field.value]));
    const message = values['@message'] || '';
    const level = /\b(fatal|critical)\b/i.test(message) ? 'FATAL'
      : /\b(error|exception|failed|timeout)\b/i.test(message) ? 'ERROR'
      : /\bwarn(ing)?\b/i.test(message) ? 'WARN' : 'INFO';
    return {
      timestamp: values['@timestamp'] || new Date().toISOString(),
      level,
      service: values['@logStream'] || 'cloudwatch',
      message,
      requestId: null,
      logStream: values['@logStream'] || null,
      logGroup: null
    };
  });
}

async function waitForCloudWatchQuery(queryId) {
  const startedAt = Date.now();
  while (Date.now() - startedAt < env.cloudWatchQueryTimeoutMs) {
    const response = await cloudWatchClient.send(new GetQueryResultsCommand({ queryId }));
    if (response.status === 'Complete') return mapCloudWatchRows(response.results);
    if (['Failed', 'Cancelled', 'Timeout', 'Unknown'].includes(response.status)) {
      throw new Error(`CloudWatch query ended with status: ${response.status}`);
    }
    await new Promise(resolve => setTimeout(resolve, 1500));
  }
  try { await cloudWatchClient.send(new StopQueryCommand({ queryId })); } catch { /* best-effort cleanup */ }
  throw new Error('CloudWatch query timed out. Try a shorter time range.');
}

async function getInvestigationLogs(investigation, onQueryStarted) {
  if (env.logSource === 'mock') {
    const logs = makeSampleLogs().filter(log => {
      const at = new Date(log.timestamp).getTime();
      return log.logGroup === investigation.log_group &&
        at >= new Date(investigation.start_time).getTime() &&
        at <= new Date(investigation.end_time).getTime();
    });
    await new Promise(resolve => setTimeout(resolve, 500));
    return logs.sort((a, b) => b.timestamp.localeCompare(a.timestamp)).slice(0, env.cloudWatchQueryLimit);
  }

  const start = await startCloudWatchQuery({
    logGroup: investigation.log_group,
    start: toEpochSeconds(investigation.start_time),
    end: toEpochSeconds(investigation.end_time),
    limit: env.cloudWatchQueryLimit
  });
  if (onQueryStarted) await onQueryStarted(start);
  return waitForCloudWatchQuery(start);
}

module.exports = { listLogGroups, listLogs, getInvestigationLogs };
