const { pool } = require('../db');
const env = require('../config/env');
const { getInvestigationLogs } = require('./log-provider.service');
const { analyzeLogs } = require('./log-analysis.service');
const { enrichWithAI } = require('./ai.service');

async function claimNextInvestigation() {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const selected = await client.query(
      `SELECT * FROM investigations
       WHERE status = 'PENDING'
       ORDER BY created_at ASC
       LIMIT 1 FOR UPDATE SKIP LOCKED`
    );
    if (!selected.rows[0]) {
      await client.query('COMMIT');
      return null;
    }
    const investigation = selected.rows[0];
    await client.query(
      `UPDATE investigations SET status = 'QUERY_RUNNING', progress_message = 'Querying log source', updated_at = NOW() WHERE id = $1`,
      [investigation.id]
    );
    await client.query(
      `INSERT INTO investigation_events (investigation_id, event_type, message) VALUES ($1, 'STATUS', 'Investigation picked up by worker')`,
      [investigation.id]
    );
    await client.query('COMMIT');
    return investigation;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

async function updateProgress(id, status, message, queryId = null) {
  await pool.query(
    `UPDATE investigations
     SET status = $2, progress_message = $3,
         cloudwatch_query_id = COALESCE($4, cloudwatch_query_id), updated_at = NOW()
     WHERE id = $1`,
    [id, status, message, queryId]
  );
  await pool.query(
    `INSERT INTO investigation_events (investigation_id, event_type, message, details)
     VALUES ($1, 'STATUS', $2, $3::jsonb)`,
    [id, message, JSON.stringify({ status })]
  );
}

async function processInvestigation(investigation) {
  try {
    const logs = await getInvestigationLogs(investigation, async queryId => {
      await updateProgress(investigation.id, 'QUERY_RUNNING', 'CloudWatch query started', queryId);
    });
    await updateProgress(investigation.id, 'PROCESSING', `Analyzing ${logs.length} log event(s)`);
    const ruleReport = analyzeLogs(logs);
    await updateProgress(investigation.id, 'AI_ANALYSIS', 'Generating investigation findings');
    const report = await enrichWithAI(ruleReport);
    await pool.query(
      `UPDATE investigations
       SET status = 'COMPLETED', progress_message = 'Investigation completed',
           total_logs = $2, evidence = $3::jsonb, report = $4::jsonb,
           error_message = NULL, updated_at = NOW()
       WHERE id = $1`,
      [investigation.id, logs.length, JSON.stringify(report.evidence), JSON.stringify(report)]
    );
    await pool.query(
      `INSERT INTO investigation_events (investigation_id, event_type, message, details)
       VALUES ($1, 'COMPLETED', 'Investigation report generated', $2::jsonb)`,
      [investigation.id, JSON.stringify({ totalLogs: logs.length, severity: report.severity })]
    );
  } catch (error) {
    const safeMessage = String(error.message || 'Unexpected investigation error').slice(0, 500);
    await pool.query(
      `UPDATE investigations SET status = 'FAILED', progress_message = 'Investigation failed', error_message = $2, updated_at = NOW() WHERE id = $1`,
      [investigation.id, safeMessage]
    );
    await pool.query(
      `INSERT INTO investigation_events (investigation_id, event_type, message) VALUES ($1, 'FAILED', $2)`,
      [investigation.id, safeMessage]
    );
    console.error(`[worker] Investigation ${investigation.id} failed:`, error.message);
  }
}

async function runWorker() {
  console.log(`[worker] Started. Source=${env.logSource}, poll=${env.workerPollIntervalMs}ms`);
  let stopping = false;
  const stop = () => { stopping = true; };
  process.on('SIGINT', stop);
  process.on('SIGTERM', stop);

  while (!stopping) {
    try {
      const job = await claimNextInvestigation();
      if (job) {
        await processInvestigation(job);
      } else {
        await new Promise(resolve => setTimeout(resolve, env.workerPollIntervalMs));
      }
    } catch (error) {
      console.error('[worker] Loop error:', error.message);
      await new Promise(resolve => setTimeout(resolve, env.workerPollIntervalMs));
    }
  }
  console.log('[worker] Stopped.');
}

module.exports = { runWorker, processInvestigation, claimNextInvestigation };
