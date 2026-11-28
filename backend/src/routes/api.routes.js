const express = require('express');
const { randomUUID } = require('node:crypto');
const { pool } = require('../db');
const env = require('../config/env');
const { listLogGroups, listLogs } = require('../services/log-provider.service');
const { requireAuth } = require('../middleware/auth');
const asyncHandler = require('../utils/async-handler');
const router = express.Router();
router.use(requireAuth);

router.get('/log-groups', asyncHandler(async (_req, res) => {
  const groups = await listLogGroups();
  res.json({ success: true, source: env.logSource, region: env.awsRegion, logGroups: groups });
}));

router.get('/logs', asyncHandler(async (req, res) => {
  const endTime = req.query.endTime || new Date().toISOString();
  const startTime = req.query.startTime || new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString();
  const severity = String(req.query.severity || 'ALL').toUpperCase();
  const startMs = new Date(startTime).getTime();
  const endMs = new Date(endTime).getTime();
  if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || endMs <= startMs) {
    return res.status(400).json({ success: false, message: 'A valid startTime and endTime are required; endTime must be after startTime.' });
  }
  if (endMs - startMs > 7 * 24 * 60 * 60 * 1000) {
    return res.status(400).json({ success: false, message: 'Log explorer time range cannot exceed 7 days.' });
  }
  if (!['ALL', 'INFO', 'WARN', 'ERROR', 'FATAL'].includes(severity)) {
    return res.status(400).json({ success: false, message: 'severity must be ALL, INFO, WARN, ERROR or FATAL.' });
  }
  const logs = await listLogs({
    logGroup: req.query.logGroup,
    startTime,
    endTime,
    severity,
    limit: req.query.limit || 100
  });
  res.json({ success: true, count: logs.length, logs });
}));

router.get('/overview', asyncHandler(async (req, res) => {
  const { rows } = await pool.query(
    `SELECT
       COUNT(*)::int AS total,
       COUNT(*) FILTER (WHERE status = 'COMPLETED')::int AS completed,
       COUNT(*) FILTER (WHERE status IN ('PENDING','QUERY_RUNNING','PROCESSING','AI_ANALYSIS'))::int AS active,
       COUNT(*) FILTER (WHERE status = 'FAILED')::int AS failed,
       COUNT(*) FILTER (WHERE status = 'COMPLETED' AND report->>'severity' IN ('HIGH','CRITICAL'))::int AS high_severity
     FROM investigations WHERE user_id = $1`,
    [req.user.id]
  );
  const recent = await pool.query(
    `SELECT id, title, log_group, status, progress_message, total_logs, created_at, updated_at,
            report->>'severity' AS severity, report->>'summary' AS summary
     FROM investigations WHERE user_id = $1 ORDER BY created_at DESC LIMIT 6`,
    [req.user.id]
  );
  res.json({ success: true, stats: rows[0], recent: recent.rows, source: env.logSource, region: env.awsRegion });
}));

router.post('/investigations', asyncHandler(async (req, res) => {
  const { logGroup, startTime, endTime, title } = req.body || {};
  if (typeof logGroup !== 'string' || !logGroup.trim() || logGroup.length > 512) {
    return res.status(400).json({ success: false, message: 'Select a valid CloudWatch log group.' });
  }
  const start = new Date(startTime);
  const end = new Date(endTime);
  if (!Number.isFinite(start.getTime()) || !Number.isFinite(end.getTime()) || end <= start) {
    return res.status(400).json({ success: false, message: 'A valid start and end time are required; end must be after start.' });
  }
  if (end.getTime() > Date.now() + 60_000) {
    return res.status(400).json({ success: false, message: 'End time cannot be in the future.' });
  }
  if (end.getTime() - start.getTime() > 7 * 24 * 60 * 60 * 1000) {
    return res.status(400).json({ success: false, message: 'For cost control, an investigation can cover at most 7 days.' });
  }
  const id = randomUUID();
  const safeTitle = (typeof title === 'string' && title.trim() ? title.trim() : `Investigation: ${logGroup}`).slice(0, 120);
  const { rows } = await pool.query(
    `INSERT INTO investigations
      (id, user_id, title, source, region, log_group, start_time, end_time, status, progress_message)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,'PENDING','Waiting for a worker')
     RETURNING id, title, source, region, log_group, start_time, end_time, status, progress_message, created_at`,
    [id, req.user.id, safeTitle, env.logSource, env.awsRegion, logGroup.trim(), start.toISOString(), end.toISOString()]
  );
  await pool.query(
    `INSERT INTO investigation_events (investigation_id, event_type, message) VALUES ($1, 'CREATED', 'Investigation request accepted')`,
    [id]
  );
  res.status(202).json({ success: true, investigation: rows[0], message: 'Investigation queued successfully.' });
}));

router.get('/investigations', asyncHandler(async (req, res) => {
  const limit = Math.min(Math.max(Number(req.query.limit) || 20, 1), 100);
  const { rows } = await pool.query(
    `SELECT id, title, source, region, log_group, start_time, end_time, status,
            progress_message, total_logs, error_message, created_at, updated_at,
            report->>'severity' AS severity, report->>'summary' AS summary
     FROM investigations WHERE user_id = $1 ORDER BY created_at DESC LIMIT $2`,
    [req.user.id, limit]
  );
  res.json({ success: true, investigations: rows });
}));

router.get('/investigations/:id', asyncHandler(async (req, res) => {
  const result = await pool.query(
    `SELECT * FROM investigations WHERE id = $1 AND user_id = $2`,
    [req.params.id, req.user.id]
  );
  if (!result.rows[0]) return res.status(404).json({ success: false, message: 'Investigation not found.' });
  const events = await pool.query(
    `SELECT event_type, message, details, created_at FROM investigation_events WHERE investigation_id = $1 ORDER BY created_at ASC`,
    [req.params.id]
  );
  const item = result.rows[0];
  res.json({
    success: true,
    investigation: {
      id: item.id, title: item.title, source: item.source, region: item.region,
      logGroup: item.log_group, startTime: item.start_time, endTime: item.end_time,
      status: item.status, progressMessage: item.progress_message,
      queryId: item.cloudwatch_query_id, totalLogs: item.total_logs,
      errorMessage: item.error_message, evidence: item.evidence,
      report: item.report, createdAt: item.created_at, updatedAt: item.updated_at,
      events: events.rows
    }
  });
}));

router.post('/investigations/:id/cancel', asyncHandler(async (req, res) => {
  const result = await pool.query(
    `UPDATE investigations SET status = 'CANCELLED', progress_message = 'Cancelled by user', updated_at = NOW()
     WHERE id = $1 AND user_id = $2 AND status = 'PENDING'
     RETURNING id, status`,
    [req.params.id, req.user.id]
  );
  if (!result.rows[0]) {
    return res.status(409).json({ success: false, message: 'Only queued investigations can be cancelled. A running CloudWatch query must finish or time out.' });
  }
  res.json({ success: true, investigation: result.rows[0] });
}));

module.exports = router;
