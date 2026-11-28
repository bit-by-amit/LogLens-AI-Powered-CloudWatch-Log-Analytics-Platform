import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity, AlertCircle, AlertTriangle, ArrowDownRight, ArrowUpRight, Bot,
  CheckCircle2, ChevronRight, Clock3, Cloud, FileSearch, Filter, History,
  LayoutDashboard, LoaderCircle, LogOut, Menu, Plus, RefreshCw, Search,
  ShieldCheck, TerminalSquare, X, Zap
} from 'lucide-react';
import { api, clearSession, formatDate, getToken, saveSession, timeAgo, toLocalInputValue } from './api';

const ACTIVE = ['PENDING', 'QUERY_RUNNING', 'PROCESSING', 'AI_ANALYSIS'];

function IconMark() {
  return <div className="brand-mark"><Activity size={19} strokeWidth={2.6} /></div>;
}

function AuthScreen({ onAuthenticated }) {
  const [mode, setMode] = useState('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function submit(event) {
    event.preventDefault(); setBusy(true); setError('');
    try {
      const result = await api(`/auth/${mode}`, { method: 'POST', body: JSON.stringify({ email, password }) });
      saveSession(result.token, result.user);
      onAuthenticated(result.user);
    } catch (err) { setError(err.message); }
    finally { setBusy(false); }
  }
  return (
    <div className="auth-shell">
      <div className="auth-visual">
        <div className="auth-brand"><IconMark /><span>LogLens</span></div>
        <div className="auth-copy">
          <div className="eyebrow"><span className="pulse-dot" /> CLOUD INCIDENT INTELLIGENCE</div>
          <h1>See the signal<br /><em>inside the noise.</em></h1>
          <p>Investigate application logs, connect error patterns and get evidence-backed next steps — in one workspace.</p>
          <div className="mini-terminal">
            <div className="terminal-top"><span /><span /><span /><small>LIVE LOG STREAM</small></div>
            <div className="terminal-line"><b className="t-red">ERROR</b><span>database connection timeout</span><small>10:42:08</small></div>
            <div className="terminal-line"><b className="t-amber">WARN</b><span>connection pool at 92%</span><small>10:42:06</small></div>
            <div className="terminal-line"><b className="t-green">INFO</b><span>health check completed</span><small>10:41:58</small></div>
            <div className="terminal-result"><Bot size={14} /> Pattern detected · database pool pressure</div>
          </div>
        </div>
        <div className="auth-foot">BUILT FOR DEVELOPERS & SRE TEAMS <span>·</span> LOCAL DEMO READY</div>
      </div>
      <div className="auth-panel">
        <div className="auth-card">
          <div className="mobile-auth-brand"><IconMark /><span>LogLens</span></div>
          <div className="auth-kicker">YOUR INVESTIGATION WORKSPACE</div>
          <h2>{mode === 'login' ? 'Welcome back' : 'Create your account'}</h2>
          <p className="muted">{mode === 'login' ? 'Sign in to continue to your workspace.' : 'Set up a local account to save your investigations.'}</p>
          <form onSubmit={submit} className="auth-form">
            <label>Email address<input type="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="you@company.com" required autoComplete="email" /></label>
            <label>Password<input type="password" value={password} onChange={e => setPassword(e.target.value)} placeholder="At least 8 characters" required minLength={8} autoComplete={mode === 'login' ? 'current-password' : 'new-password'} /></label>
            {error && <div className="inline-error"><AlertCircle size={15} />{error}</div>}
            <button className="btn btn-primary btn-full" disabled={busy}>{busy ? <LoaderCircle className="spin" size={17} /> : null}{mode === 'login' ? 'Sign in' : 'Create account'}<ChevronRight size={16} /></button>
          </form>
          <div className="auth-switch">{mode === 'login' ? 'New to LogLens?' : 'Already have an account?'} <button onClick={() => { setMode(mode === 'login' ? 'register' : 'login'); setError(''); }}>{mode === 'login' ? 'Create an account' : 'Sign in'}</button></div>
          <div className="auth-note"><ShieldCheck size={14} /> Demo accounts are stored in your configured PostgreSQL database.</div>
        </div>
      </div>
    </div>
  );
}

function StatusPill({ status }) {
  const map = {
    COMPLETED: ['success', 'Completed'], FAILED: ['danger', 'Failed'], CANCELLED: ['neutral', 'Cancelled'],
    PENDING: ['pending', 'Queued'], QUERY_RUNNING: ['running', 'Querying logs'],
    PROCESSING: ['running', 'Analyzing logs'], AI_ANALYSIS: ['running', 'AI analysis']
  };
  const [style, label] = map[status] || ['neutral', status || 'Unknown'];
  return <span className={`status-pill ${style}`}>{ACTIVE.includes(status) && <span className="tiny-spinner" />}{label}</span>;
}

function SeverityPill({ severity }) {
  const tone = severity === 'CRITICAL' || severity === 'HIGH' ? 'danger' : severity === 'MEDIUM' ? 'warning' : severity === 'LOW' ? 'info' : 'neutral';
  return <span className={`severity-pill ${tone}`}>{severity || '—'}</span>;
}

function StatCard({ label, value, icon: Icon, tone, foot }) {
  return <div className="stat-card"><div className={`stat-icon ${tone}`}><Icon size={18} /></div><div className="stat-label">{label}</div><div className="stat-value">{value ?? '—'}</div><div className="stat-foot">{foot}</div></div>;
}

function NewInvestigation({ groups, onCreated, source }) {
  const [logGroup, setLogGroup] = useState('');
  const [title, setTitle] = useState('');
  const [startTime, setStartTime] = useState(() => toLocalInputValue(new Date(Date.now() - 2 * 60 * 60 * 1000)));
  const [endTime, setEndTime] = useState(() => toLocalInputValue(new Date()));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => { if (!logGroup && groups.length) setLogGroup(groups[0].logGroupName); }, [groups, logGroup]);
  async function submit(event) {
    event.preventDefault(); setBusy(true); setError('');
    try {
      const result = await api('/investigations', {
        method: 'POST',
        body: JSON.stringify({ logGroup, title, startTime: new Date(startTime).toISOString(), endTime: new Date(endTime).toISOString() })
      });
      setTitle(''); onCreated(result.investigation.id);
    } catch (err) { setError(err.message); }
    finally { setBusy(false); }
  }
  return (
    <section className="panel new-investigation-panel">
      <div className="panel-heading"><div><div className="section-label">START AN INVESTIGATION</div><h3>Investigate a log group</h3><p>Choose a source and a time window. LogLens will analyze matching events.</p></div><div className="panel-icon"><FileSearch size={19} /></div></div>
      <form onSubmit={submit} className="investigation-form">
        <label>CloudWatch log group<select value={logGroup} onChange={e => setLogGroup(e.target.value)} required><option value="" disabled>Select a log group</option>{groups.map(group => <option key={group.logGroupName} value={group.logGroupName}>{group.logGroupName}</option>)}</select></label>
        <label>Investigation title <span className="optional">OPTIONAL</span><input value={title} onChange={e => setTitle(e.target.value)} placeholder="e.g. Auth API latency spike" maxLength={120} /></label>
        <div className="form-grid"><label>Start time<input type="datetime-local" value={startTime} onChange={e => setStartTime(e.target.value)} required /></label><label>End time<input type="datetime-local" value={endTime} onChange={e => setEndTime(e.target.value)} required /></label></div>
        {error && <div className="inline-error"><AlertCircle size={15} />{error}</div>}
        <div className="form-bottom"><div className="source-note"><span className="source-dot" />{source === 'mock' ? 'Using generated demo logs' : 'Connected to AWS CloudWatch'}</div><button className="btn btn-primary" disabled={busy || !groups.length}>{busy ? <LoaderCircle className="spin" size={16} /> : <Zap size={16} />} Start investigation <ChevronRight size={15} /></button></div>
      </form>
    </section>
  );
}

function InvestigationDetail({ detail, onClose }) {
  if (!detail) return null;
  const report = detail.report;
  const timeline = report?.timeline || [];
  const timelineMax = Math.max(1, ...timeline.map(point => point.info + point.warn + point.error));
  return (
    <div className="detail-overlay" onMouseDown={e => { if (e.target === e.currentTarget) onClose(); }}>
      <aside className="detail-drawer">
        <div className="drawer-head"><div><div className="section-label">INVESTIGATION REPORT</div><h2>{detail.title}</h2></div><button className="icon-btn" onClick={onClose}><X size={18} /></button></div>
        <div className="drawer-meta"><StatusPill status={detail.status} /><span>{detail.logGroup}</span><span>{timeAgo(detail.createdAt)}</span></div>
        {ACTIVE.includes(detail.status) && <div className="progress-card"><LoaderCircle className="spin" size={18} /><div><b>{detail.progressMessage}</b><small>Results will appear automatically when processing completes.</small></div></div>}
        {detail.status === 'FAILED' && <div className="failure-card"><AlertCircle size={18} /><div><b>Investigation failed</b><p>{detail.errorMessage}</p></div></div>}
        {report && <>
          <div className="report-hero"><div className="report-hero-top"><span className="section-label">AI-ASSISTED ASSESSMENT</span><SeverityPill severity={report.severity} /></div><h3>{report.summary}</h3><div className="report-stats"><div><b>{report.stats?.total ?? 0}</b><span>Total events</span></div><div><b>{report.stats?.error ?? 0}</b><span>Errors</span></div><div><b>{report.stats?.warn ?? 0}</b><span>Warnings</span></div></div></div>
          <section className="report-section"><div className="report-section-title"><h4>Possible root causes</h4><span className="subtle-tag">HYPOTHESES</span></div>
            {(report.possibleCauses || []).length ? report.possibleCauses.map((cause, index) => <div className="cause-card" key={`${cause.title}-${index}`}><div className="cause-head"><b>{cause.title}</b><span className={`confidence ${cause.confidence}`}>{cause.confidence} confidence</span></div><p>{cause.rationale}</p><ul>{(cause.checks || []).map(check => <li key={check}>{check}</li>)}</ul></div>) : <p className="empty-inline">No specific root-cause hypothesis was generated.</p>}
          </section>
          <section className="report-section"><div className="report-section-title"><h4>Incident timeline</h4><span className="subtle-tag">5-MINUTE BUCKETS</span></div>
            {timeline.length ? <div className="timeline-chart">{timeline.slice(-24).map((point, index) => { const total = point.info + point.warn + point.error; return <div className="timeline-column" key={`${point.time}-${index}`} title={`${formatDate(point.time)} · ${point.error} errors · ${point.warn} warnings · ${point.info} info`}><div className="timeline-stack" style={{ height: `${Math.max(4, total / timelineMax * 88)}%` }}><i className="tl-error" style={{ flex: point.error || 0.001 }} /><i className="tl-warn" style={{ flex: point.warn || 0.001 }} /><i className="tl-info" style={{ flex: point.info || 0.001 }} /></div><small>{new Date(point.time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</small></div>; })}</div> : <p className="empty-inline">No timestamped events are available for the timeline.</p>}
          </section>
          <section className="report-section"><div className="report-section-title"><h4>Recurring error patterns</h4><span className="subtle-tag">TOP MATCHES</span></div>
            {(report.topPatterns || []).length ? report.topPatterns.map((pattern, index) => <div className="pattern-row" key={`${pattern.fingerprint}-${index}`}><div className="pattern-rank">0{index + 1}</div><div className="pattern-main"><b>{pattern.message}</b><small>{pattern.services?.join(', ')}</small></div><span className="pattern-count">{pattern.count}×</span></div>) : <p className="empty-inline">No recurring patterns found.</p>}
          </section>
          <section className="report-section"><div className="report-section-title"><h4>Recommended next steps</h4><span className="subtle-tag">ACTION PLAN</span></div><div className="recommendations">{(report.recommendations || []).map((item, index) => <div key={item}><span>{index + 1}</span><p>{item}</p></div>)}</div></section>
          <section className="report-section"><div className="report-section-title"><h4>Evidence samples</h4><span className="subtle-tag">{detail.evidence?.length || 0} EVENTS</span></div><div className="evidence-list">{(detail.evidence || []).slice(0, 12).map((log, index) => <div className="evidence-row" key={`${log.timestamp}-${index}`}><span className={`level-dot ${String(log.level).toLowerCase()}`} /><div><b>{log.message}</b><small>{log.service} · {formatDate(log.timestamp)}{log.requestId ? ` · ${log.requestId}` : ''}</small></div></div>)}</div></section>
          <div className="disclaimer"><ShieldCheck size={15} /><p>These are evidence-based hypotheses, not confirmed root causes. Validate recommendations against service metrics, traces and deployment history.</p></div>
          <div className="report-foot">Generated by {report.aiEnabled ? `AI-assisted analysis · ${report.aiModel || 'configured model'}` : 'deterministic rules engine'}{report.aiError ? ` · ${report.aiError}` : ''}</div>
        </>}
        {!report && !ACTIVE.includes(detail.status) && <div className="empty-state"><AlertCircle size={22} /><b>No report available</b><p>This investigation did not produce a report.</p></div>}
      </aside>
    </div>
  );
}

function App() {
  const [token, setToken] = useState(getToken());
  const [user, setUser] = useState(() => { try { return JSON.parse(localStorage.getItem('loglens_user') || 'null'); } catch { return null; } });
  const [view, setView] = useState('overview');
  const [stats, setStats] = useState(null);
  const [recent, setRecent] = useState([]);
  const [historyItems, setHistoryItems] = useState([]);
  const [groups, setGroups] = useState([]);
  const [source, setSource] = useState('mock');
  const [region, setRegion] = useState('ap-south-1');
  const [logs, setLogs] = useState([]);
  const [logFilter, setLogFilter] = useState({ group: '', severity: 'ALL' });
  const [detail, setDetail] = useState(null);
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState('');
  const [mobileNav, setMobileNav] = useState(false);

  const loadOverview = useCallback(async () => {
    const [overview, groupResult] = await Promise.all([api('/overview'), api('/log-groups')]);
    setStats(overview.stats); setRecent(overview.recent); setSource(overview.source); setRegion(overview.region);
    setGroups(groupResult.logGroups);
    setLogFilter(current => ({ ...current, group: current.group || groupResult.logGroups[0]?.logGroupName || '' }));
  }, []);

  useEffect(() => {
    if (!token) return;
    loadOverview().catch(err => setToast(err.message));
  }, [token, loadOverview]);

  useEffect(() => {
    if (!token) return;
    const timer = setInterval(() => {
      loadOverview().catch(() => {});
      if (view === 'history') api('/investigations?limit=100').then(result => setHistoryItems(result.investigations)).catch(() => {});
      if (detail && ACTIVE.includes(detail.status)) {
        api(`/investigations/${detail.id}`).then(result => setDetail(result.investigation)).catch(() => {});
      }
    }, 4000);
    return () => clearInterval(timer);
  }, [token, detail, loadOverview, view]);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(''), 4500);
    return () => clearTimeout(timer);
  }, [toast]);

  async function loadLogs() {
    setBusy(true);
    try {
      const params = new URLSearchParams({
        logGroup: logFilter.group,
        severity: logFilter.severity,
        startTime: new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString(),
        endTime: new Date().toISOString(), limit: '120'
      });
      const result = await api(`/logs?${params.toString()}`);
      setLogs(result.logs); setView('explorer');
    } catch (err) { setToast(err.message); }
    finally { setBusy(false); }
  }

  async function openInvestigation(id) {
    try { const result = await api(`/investigations/${id}`); setDetail(result.investigation); }
    catch (err) { setToast(err.message); }
  }

  async function onCreated(id) {
    setToast('Investigation queued. The worker is picking it up.');
    await loadOverview();
    await openInvestigation(id);
  }

  function signOut() { clearSession(); setToken(null); setUser(null); setDetail(null); }

  if (!token) return <AuthScreen onAuthenticated={authenticatedUser => { setUser(authenticatedUser); setToken(getToken()); }} />;

  const navItems = [
    { id: 'overview', label: 'Overview', icon: LayoutDashboard },
    { id: 'explorer', label: 'Log explorer', icon: TerminalSquare },
    { id: 'history', label: 'Investigation history', icon: History }
  ];
  const allInvestigations = view === 'history' ? historyItems : recent;
  async function showHistory() {
    setView('history'); setMobileNav(false);
    try { const result = await api('/investigations?limit=100'); setHistoryItems(result.investigations); }
    catch (err) { setToast(err.message); }
  }
  const initials = (user?.email || 'U').slice(0, 1).toUpperCase();

  return (
    <div className="app-shell">
      <aside className={`sidebar ${mobileNav ? 'mobile-open' : ''}`}>
        <div className="sidebar-brand"><IconMark /><span>LogLens</span><small>INVESTIGATE</small></div>
        <div className="workspace-label">WORKSPACE</div>
        <nav>{navItems.map(item => <button key={item.id} className={`nav-item ${view === item.id ? 'active' : ''}`} onClick={() => { if (item.id === 'history') showHistory(); else { setView(item.id); setMobileNav(false); } }}><item.icon size={17} /><span>{item.label}</span>{item.id === 'history' && <small>{stats?.total || 0}</small>}</button>)}</nav>
        <div className="sidebar-divider" />
        <div className="sidebar-source"><div className="source-icon"><Cloud size={16} /></div><div><b>{source === 'mock' ? 'Demo log source' : 'AWS CloudWatch'}</b><small>{source === 'mock' ? 'Sample event stream' : region}</small></div><span className="online-indicator" /></div>
        <div className="sidebar-bottom"><div className="sidebar-tip"><div><Zap size={14} /> QUICK TIP</div><p>Start with a short time window to reduce query cost and narrow down the incident.</p></div><button className="user-profile" onClick={signOut}><div className="avatar">{initials}</div><div className="user-meta"><b>{user?.email || 'Signed-in user'}</b><small>Local workspace</small></div><LogOut size={16} /></button></div>
      </aside>

      <main className="main-area">
        <header className="topbar"><div className="topbar-left"><button className="mobile-menu icon-btn" onClick={() => setMobileNav(!mobileNav)}><Menu size={19} /></button><div className="breadcrumb">Workspace <ChevronRight size={14} /> <b>{navItems.find(item => item.id === view)?.label || 'Overview'}</b></div></div><div className="topbar-right"><span className="environment-chip"><span className="source-dot" />{source === 'mock' ? 'DEMO MODE' : 'AWS CONNECTED'}</span><button className="icon-btn" title="Refresh" onClick={() => loadOverview().catch(err => setToast(err.message))}><RefreshCw size={17} /></button><div className="top-avatar">{initials}</div></div></header>

        <div className="page-content">
          {view === 'overview' && <>
            <div className="page-heading"><div><div className="eyebrow dark-eyebrow">OBSERVABILITY WORKSPACE <span>·</span> {region.toUpperCase()}</div><h1>Good to see you, {user?.email?.split('@')[0] || 'there'}.</h1><p>Here’s what’s happening across your log investigations.</p></div><button className="btn btn-quiet" onClick={() => loadOverview().catch(err => setToast(err.message))}><RefreshCw size={15} /> Refresh data</button></div>
            <div className="stats-grid"><StatCard label="Total investigations" value={stats?.total ?? 0} icon={FileSearch} tone="blue" foot="All time in this workspace" /><StatCard label="Completed" value={stats?.completed ?? 0} icon={CheckCircle2} tone="green" foot="Reports generated" /><StatCard label="Currently active" value={stats?.active ?? 0} icon={Activity} tone="purple" foot="Queued or processing" /><StatCard label="High severity" value={stats?.high_severity ?? 0} icon={AlertTriangle} tone="orange" foot="High or critical findings" /></div>
            <div className="overview-grid"><NewInvestigation groups={groups} onCreated={onCreated} source={source} /><section className="panel recent-panel"><div className="panel-heading compact"><div><div className="section-label">YOUR WORK</div><h3>Recent investigations</h3></div><button className="text-btn" onClick={showHistory}>View history <ChevronRight size={14} /></button></div><InvestigationList items={allInvestigations} onSelect={openInvestigation} /></section></div>
            <div className="bottom-info"><div><div className="info-icon"><ShieldCheck size={16} /></div><div><b>Evidence before assumptions</b><p>LogLens highlights likely causes and supporting log evidence. Confirm findings with metrics and traces before making production changes.</p></div></div><span>ANALYSIS ENGINE · {source.toUpperCase()}</span></div>
          </>}

          {view === 'explorer' && <>
            <div className="page-heading"><div><div className="eyebrow dark-eyebrow">RAW EVENT VIEWER</div><h1>Log explorer</h1><p>Inspect recent events from your selected log group.</p></div><button className="btn btn-primary" onClick={() => setView('overview')}><Plus size={16} /> New investigation</button></div>
            <section className="panel explorer-panel"><div className="explorer-filters"><label><span>LOG GROUP</span><select value={logFilter.group} onChange={e => setLogFilter({ ...logFilter, group: e.target.value })}>{groups.map(group => <option value={group.logGroupName} key={group.logGroupName}>{group.logGroupName}</option>)}</select></label><label><span>SEVERITY</span><select value={logFilter.severity} onChange={e => setLogFilter({ ...logFilter, severity: e.target.value })}><option>ALL</option><option>ERROR</option><option>WARN</option><option>INFO</option></select></label><button className="btn btn-primary" onClick={loadLogs} disabled={busy}>{busy ? <LoaderCircle className="spin" size={16} /> : <Search size={16} />} Run query</button></div><div className="log-table-head"><span>LEVEL</span><span>MESSAGE</span><span>SERVICE / STREAM</span><span>TIMESTAMP</span></div>{logs.length ? logs.map((log, index) => <div className="log-table-row" key={`${log.timestamp}-${index}`}><span><i className={`level-dot ${String(log.level).toLowerCase()}`} />{log.level}</span><b>{log.message}</b><span>{log.service}</span><time>{formatDate(log.timestamp)}</time></div>) : <div className="empty-state"><TerminalSquare size={24} /><b>No log events loaded</b><p>Choose a log group and run a query to inspect recent events.</p></div>}</section>
          </>}

          {view === 'history' && <>
            <div className="page-heading"><div><div className="eyebrow dark-eyebrow">INVESTIGATION ARCHIVE</div><h1>Investigation history</h1><p>Review previous investigations and their findings.</p></div><button className="btn btn-primary" onClick={() => setView('overview')}><Plus size={16} /> New investigation</button></div>
            <section className="panel history-panel"><div className="panel-heading compact"><div><div className="section-label">ALL ACTIVITY</div><h3>Recent investigations</h3></div><span className="count-tag">{recent.length} SHOWN</span></div><InvestigationList items={recent} onSelect={openInvestigation} large /></section>
          </>}
        </div>
        <footer className="app-footer"><span>LOGLENS <span className="footer-dot">·</span> CLOUDWATCH LOG INVESTIGATION ASSISTANT</span><span>BUILT FOR CLEARER INCIDENTS</span></footer>
      </main>
      {detail && <InvestigationDetail detail={detail} onClose={() => setDetail(null)} />}
      {toast && <div className="toast"><AlertCircle size={16} />{toast}<button onClick={() => setToast('')}><X size={14} /></button></div>}
    </div>
  );
}

function InvestigationList({ items, onSelect, large = false }) {
  if (!items?.length) return <div className="empty-state small-empty"><FileSearch size={22} /><b>No investigations yet</b><p>Start your first investigation to see reports here.</p></div>;
  return <div className={`investigation-list ${large ? 'large' : ''}`}>{items.map(item => <button className="investigation-row" key={item.id} onClick={() => onSelect(item.id)}><div className="investigation-file"><FileSearch size={17} /></div><div className="investigation-info"><b>{item.title}</b><span>{item.log_group} <i>·</i> {timeAgo(item.created_at || item.createdAt)}</span><small>{item.summary || item.progress_message || item.progressMessage || 'Investigation queued'}</small></div><div className="investigation-trailing"><SeverityPill severity={item.severity} /><StatusPill status={item.status} /><small>{formatDate(item.created_at || item.createdAt)}</small></div><ChevronRight className="row-chevron" size={16} /></button>)}</div>;
}

export default App;
