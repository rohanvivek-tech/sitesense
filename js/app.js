// SiteSense app core: helpers, routing, shells and global actions.

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => Array.from(el.querySelectorAll(s));
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const view = () => $('#view');
const fmtDate = iso => { try { return new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }); } catch { return iso; } };
const fmtMonth = ym => { if (!ym) return ''; const [y, m] = String(ym).split('-').map(Number); if (!y || !m) return String(ym); return new Date(y, m - 1, 1).toLocaleDateString('en-IN', { month: 'short', year: 'numeric' }); };
const debounce = (fn, ms) => { let t; return (...args) => { clearTimeout(t); t = setTimeout(() => fn(...args), ms); }; };
const saveSoon = debounce(p => Store.touch(p), 300);
const crOrDash = v => isNum(v) ? cr(v) : '<span class="missing">Not recorded</span>';
const psf = (crVal, area) => isNum(crVal) && isNum(area) && area > 0 ? `₹${Math.round(crVal * 1e7 / area).toLocaleString('en-IN')}` : '—';
const pctSigned = (v, d = 1) => isNum(v) ? `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v * 100).toFixed(d)}%` : '—';
const plural = (n, word, pl) => `${n} ${n === 1 ? word : (pl || word + 's')}`;

// ---------- plain-language help ----------
const GLOSSARY = {
  estimate: ['Original budget', 'The budget approved at the start, before any changes.'],
  revised: ['Current budget', 'The original budget plus approved change orders, or a revised budget if the line was re-baselined.'],
  committed: ['Committed', 'Orders and contracts signed, whether or not they have been paid yet. The final cost can’t be lower than this.'],
  actual: ['Spent so far', 'Paid to date, plus any retention held back from contractors. If the work isn’t finished, more is still to come.'],
  forecast: ['Expected final cost', 'Your best estimate of the total for work that isn’t finished yet.'],
  final: ['Final cost', 'What the work cost in the end. For unfinished work it is the forecast, or at least the committed value, and is labelled as such.'],
  variance: ['Difference', 'Final cost minus the original budget. Positive means over budget; a minus sign means under.'],
  irr: ['Return (IRR)', 'The yearly return on the money you put in, taking timing into account.'],
  hurdle: ['Target', 'The lowest return you would accept for this project.'],
  margin: ['Profit margin', 'Profit as a share of revenue.'],
  roi: ['Return on cost', 'Profit as a share of total project cost, including interest and fees.'],
  revenue: ['Revenue', 'What you receive from leasing and selling the building.'],
  benchmark: ['Similar projects', 'Finished projects of the same type, a similar size and the same area basis, used to check a new budget.'],
  reference: ['Typical cost', 'The middle value of what similar projects actually spent, per sq ft, adjusted for inflation to this project’s construction period. Needs at least two projects.'],
  escalation: ['Inflation adjustment', 'Raises older projects’ costs by a yearly rate so they compare fairly with today’s prices. Set it to match a construction cost index.'],
  psf: ['Per square foot', 'Cost divided by area, so projects of different sizes can be compared.'],
  scenario: ['What-if', 'A test such as “construction costs rise 10%”. It shows the effect of an assumption, not a forecast.'],
  reasonStatus: ['How sure', 'Confirmed: checked against evidence. Being checked: under review. Not known yet: no explanation so far.'],
  decision: ['Go, Hold or Re-scope', 'Go: the return meets your target and profit on cost meets your minimum. Hold: close to the target, or the return depends on borrowing. Re-scope: well short. A prompt for review, not a recommendation.'],
};
function help(key) {
  const g = GLOSSARY[key];
  return g ? `<button type="button" class="help" data-help="${key}" aria-label="What does “${esc(g[0])}” mean?">?</button>` : '';
}
function showHelp(btn) {
  hideHelp();
  const g = GLOSSARY[btn.dataset.help];
  const pop = document.createElement('div');
  pop.className = 'help-pop'; pop.id = 'help-pop'; pop.setAttribute('role', 'tooltip');
  pop.innerHTML = `<b>${esc(g[0])}</b><p>${esc(g[1])}</p>`;
  document.body.appendChild(pop);
  const r = btn.getBoundingClientRect();
  const w = Math.min(280, window.innerWidth - 24);
  pop.style.width = `${w}px`;
  pop.style.left = `${Math.max(12, Math.min(window.innerWidth - w - 12, r.left + r.width / 2 - w / 2))}px`;
  const below = r.bottom + 8 + pop.offsetHeight < window.innerHeight;
  pop.style.top = `${(below ? r.bottom + 8 : r.top - pop.offsetHeight - 8) + window.scrollY}px`;
  btn.setAttribute('aria-describedby', 'help-pop');
}
function hideHelp() { const p = $('#help-pop'); if (p) p.remove(); $$('[aria-describedby="help-pop"]').forEach(b => b.removeAttribute('aria-describedby')); }

// ---------- getting-started progress (per browser) ----------
const Guide = {
  get(k) { try { return localStorage.getItem(`sitesense.guide.${k}`) === '1'; } catch { return false; } },
  set(k) { try { localStorage.setItem(`sitesense.guide.${k}`, '1'); } catch { /* storage blocked: guide just won't remember */ } },
  unset(k) { try { localStorage.removeItem(`sitesense.guide.${k}`); } catch { /* ignore */ } },
};

let draft = null;          // feasibility-import draft, not yet saved
let viewCleanup = [];

// ---------- toast ----------
function toast(msg, kind = 'info') {
  const el = document.createElement('div');
  el.className = `toast toast-${kind}`;
  el.setAttribute('role', kind === 'err' ? 'alert' : 'status');
  el.textContent = msg;
  $('#toasts').appendChild(el);
  setTimeout(() => el.classList.add('is-out'), 2800);
  setTimeout(() => el.remove(), 3200);
}

// ---------- confirmation dialog (in-app; browser pop-ups can be blocked silently) ----------
// Close and remove a dialog straight away (don't wait for the async "close" event).
function closeDialog(dlg) { if (dlg.open) dlg.close(); dlg.remove(); }

function askConfirm({ title, message, confirmLabel = 'Confirm', danger = false }) {
  return new Promise(resolve => {
    const dlg = document.createElement('dialog');
    dlg.className = 'dialog dialog-sm';
    dlg.setAttribute('aria-labelledby', 'cf-title');
    dlg.innerHTML = `<div class="dialog-body">
      <h2 id="cf-title" class="h3">${esc(title)}</h2>
      <p class="muted">${esc(message)}</p>
      <div class="dialog-foot"><span></span><div class="btn-row"><button type="button" class="btn btn-quiet" data-cf="no">Cancel</button><button type="button" class="btn ${danger ? 'btn-danger' : 'btn-primary'}" data-cf="yes">${esc(confirmLabel)}</button></div></div>
    </div>`;
    let done = false;
    const finish = v => { if (done) return; done = true; closeDialog(dlg); resolve(v); };
    document.body.appendChild(dlg);
    $('[data-cf="yes"]', dlg).addEventListener('click', () => finish(true));
    $('[data-cf="no"]', dlg).addEventListener('click', () => finish(false));
    dlg.addEventListener('cancel', e => { e.preventDefault(); finish(false); });   // Escape key
    dlg.addEventListener('close', () => finish(false));
    dlg.showModal();
    $('[data-cf="no"]', dlg).focus();
  });
}

// ---------- downloads ----------
// Spreadsheet apps run text that starts with = + - @ as a formula. Prefix such text with an apostrophe
// so a hostile project name or imported cell cannot run anything when the exported CSV is opened.
function csvCell(v) {
  let t = v == null ? '' : String(v);
  if (typeof v === 'string' && /^[=+@\t\r-]/.test(t) && !/^-?\d+(\.\d+)?$/.test(t)) t = "'" + t;
  return /[",\n\r]/.test(t) ? '"' + t.replace(/"/g, '""') + '"' : t;
}
function download(name, content, type) {
  const blob = content instanceof Blob ? content : new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
const slug = s => String(s || 'project').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 50) || 'project';

// ---------- routing ----------
function route() { return location.hash.replace(/^#\/?/, '').split('#')[0].split('/').filter(Boolean).map(decodeURIComponent); }
function go(path) { const h = `#/${path}`; if (location.hash === h) render(); else location.hash = h; }

const NAV = [
  ['overview', 'Overview'], ['projects', 'Projects'], ['benchmarks', 'Benchmarks'], ['insights', 'Variance insights'], ['import', 'Data imports'], ['settings', 'Settings'],
];

let lastRouteKey = '';
let routeChanged = true;
function render() {
  viewCleanup.forEach(fn => fn()); viewCleanup = [];
  const parts = route();
  const [a, b, c, d] = parts;
  const key = location.hash;
  routeChanged = key !== lastRouteKey;
  lastRouteKey = key;
  const keepY = routeChanged ? 0 : window.scrollY;
  // sample tour: explore demo projects without an account (nothing is saved)
  if (a === 'demo') {
    const me = Profile.get();
    if (!me || me.guest) Cloud.startGuest();
    history.replaceState(null, '', '#/overview'); lastRouteKey = '#/overview'; return render();
  }
  const landing = !a || a === 'privacy';
  const signin = a === 'signin' || a === 'reset';
  const me = Profile.get();
  const real = me && !me.guest;
  // every app page needs an account or the sample tour first
  if (!landing && !signin && !me) { history.replaceState(null, '', '#/signin'); lastRouteKey = '#/signin'; return render(); }
  // once signed in, stay signed in: the front page and sign-in page go straight to Home
  if ((!a || a === 'signin') && real) { history.replaceState(null, '', '#/overview'); lastRouteKey = '#/overview'; return render(); }
  $('#landing-shell').hidden = !landing;
  $('#signin-shell').hidden = !signin;
  $('#app-shell').hidden = landing || signin;
  document.body.classList.toggle('is-landing', landing || signin);
  closeMenus();
  if (routeChanged) window.scrollTo(0, 0);
  if (a === 'privacy') return renderPrivacy();
  if (landing) return renderLanding();
  if (a === 'reset') return renderReset();
  if (signin) return renderSignin(b === 'login' ? 'login' : 'create');
  renderUserChip();

  const navKey = a === 'p' ? 'projects' : a;
  $$('.side-nav a').forEach(l => { const on = l.dataset.nav === navKey; l.classList.toggle('is-active', on); if (on) l.setAttribute('aria-current', 'page'); else l.removeAttribute('aria-current'); });
  renderDemoBanner();

  if (a === 'new') return go(b === 'review' ? 'projects/new/review' : 'projects/new');
  if (a === 'overview' || a === 'learn') {
    renderDashboard();
    // the guide opens on top of Home: after first sign-in, or when asked for from the menu
    if (b === 'guide' || a === 'learn') openGuide({ onClose: () => { history.replaceState(null, '', '#/overview'); lastRouteKey = '#/overview'; renderDashboard(); } });
    return;
  }
  if (a === 'projects') {
    if (b === 'new') return c === 'review' ? (draft ? renderReview() : go('projects/new')) : c === 'feasibility' ? renderNewFeasibility() : renderNewProject();
    return renderProjects();
  }
  if (a === 'p') { const p = Store.get(b); if (!p) return renderNotFound(); renderProject(p, c || 'overview', d); if (!routeChanged) window.scrollTo(0, keepY); return; }
  if (a === 'benchmarks') return renderBenchmarksHome();
  if (a === 'insights') return renderInsights();
  if (a === 'import') return renderImport();
  if (a === 'settings') return renderSettings();
  if (a === 'about') return renderAbout();
  renderNotFound();
}

function renderUserChip() {
  const p = Profile.get();
  const el = $('#user-chip');
  if (!el || !p) return;
  const so = $('[data-action="sign-out"]');
  if (so) so.textContent = p.guest ? 'Leave the sample tour' : 'Sign out';
  if (p.guest) { el.innerHTML = '<span class="uc-avatar" aria-hidden="true">?</span><span class="uc-text"><b>Sample tour</b><span class="tiny subtle">Nothing is saved</span></span>'; el.setAttribute('href', '#/signin'); return; }
  el.setAttribute('href', '#/settings');
  const initials = p.name.split(' ').filter(Boolean).slice(0, 2).map(w => w[0].toUpperCase()).join('');
  el.innerHTML = `<span class="uc-avatar" aria-hidden="true">${esc(initials)}</span><span class="uc-text"><b>${esc(p.name)}</b><span class="tiny subtle">${esc(p.company)}</span></span>`;
}

function renderNotFound() {
  view().innerHTML = `<div class="empty card"><h2>Page not found</h2><p class="muted">This project may have been deleted, or it was saved in a different browser.</p><a class="btn btn-primary" href="#/projects">Go to projects</a></div>`;
}

function renderDemoBanner() {
  const el = $('#demo-banner');
  const me = Profile.get();
  if (me && me.guest) {
    el.hidden = false;
    el.innerHTML = `<span><b>You’re exploring sample projects.</b> They’re fictional, and nothing you change is saved. Create a free account to upload your own costs.</span><a class="btn btn-primary btn-sm" href="#/signin">Create free account</a>`;
    return;
  }
  if (Store.hasDemo()) {
    el.hidden = false;
    el.innerHTML = `<span><b>Demonstration data.</b> Projects labelled “Demo” are fictional and illustrative, not real project records.</span><button class="btn btn-quiet btn-sm" data-action="remove-demo">Remove demo data</button>`;
  } else el.hidden = true;
}

function storageBanner() {
  return Store.isPersistent() ? '' : `<div class="banner banner-warn" role="alert">This browser is blocking storage, so changes won't be kept after you close the tab. Export your workspace from Settings to keep your work.</div>`;
}

function pageHead(title, sub = '', actions = '', crumb = '') {
  return `<div class="page-head"><div>${crumb}<h1>${title}</h1>${sub ? `<p class="muted">${sub}</p>` : ''}</div>${actions ? `<div class="head-actions">${actions}</div>` : ''}</div>`;
}

// ---------- menus ----------
function closeMenus() {
  document.body.classList.remove('side-open');
  const t = $('#menu-toggle'); if (t) t.setAttribute('aria-expanded', 'false');
  const ln = $('#landing-nav'); if (ln) ln.classList.remove('nav-open');
  const lt = $('#landing-toggle'); if (lt) lt.setAttribute('aria-expanded', 'false');
}

// ---------- global actions ----------
function currentProject() { const [a, b] = route(); return a === 'p' ? Store.get(b) : null; }

function loadDemo() {
  if (Store.hasDemo()) { toast('Demonstration data is already loaded'); return; }
  Store.addProjects(buildDemoWorkspace());
  toast('Demonstration data loaded');
}

document.addEventListener('click', e => {
  const h = e.target.closest('[data-help]');
  if (h) { e.preventDefault(); e.stopPropagation(); if ($('#help-pop') && h.getAttribute('aria-describedby')) hideHelp(); else showHelp(h); return; }
  if (!e.target.closest('#help-pop')) hideHelp();
  const menu = e.target.closest('details.menu');
  $$('details.menu[open]').forEach(d => { if (d !== menu) d.open = false; });
  if (e.target.closest('.menu-pop button') && menu) menu.open = false;
  if (e.target.closest('[data-guide-show]')) { Guide.unset('hide'); go('overview'); }
  const ed = e.target.closest('[data-edit-project]');
  if (ed) { e.preventDefault(); const p = Store.get(ed.dataset.editProject); if (p) openProjectEditor(p); }
}, true);
window.addEventListener('scroll', hideHelp, { passive: true });

document.addEventListener('click', async e => {
  const el = e.target.closest('[data-action]');
  if (!el || el.tagName === 'INPUT' || el.tagName === 'SELECT') return;
  const act = el.dataset.action;
  const p = el.dataset.id ? Store.get(el.dataset.id) : currentProject();
  switch (act) {
    case 'scroll': { const t = document.getElementById(el.dataset.target); if (t) t.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); closeMenus(); break; }
    case 'menu': { const open = !document.body.classList.contains('side-open'); document.body.classList.toggle('side-open', open); el.setAttribute('aria-expanded', String(open)); break; }
    case 'landing-menu': { const n = $('#landing-nav'); const open = !n.classList.contains('nav-open'); n.classList.toggle('nav-open', open); el.setAttribute('aria-expanded', String(open)); break; }
    case 'load-demo': loadDemo(); go('overview'); break;
    case 'sign-out': {
      const me = Profile.get();
      if (me && me.guest) { Cloud.endGuest(); toast('Left the sample tour'); go(''); break; }
      if (await askConfirm({ title: 'Sign out?', message: 'Your projects stay safe in your account. Signing out also clears them, and your assistant chat, from this browser.', confirmLabel: 'Sign out' })) { if (await Cloud.signOut()) { toast('Signed out'); go('signin/login'); } else toast('Your latest changes could not be saved yet. Please check your internet and try again.', 'err'); }
      break;
    }
    case 'delete-account':
      if (await askConfirm({ title: 'Delete your account?', message: 'Your account, profile and every project in it will be permanently deleted. Download a backup first if you want one. This cannot be undone.', confirmLabel: 'Delete my account', danger: true })) {
        try { await Cloud.deleteAccount(); toast('Your account and data have been deleted'); go(''); } catch (err) { toast(err.message, 'err'); }
      }
      break;
    case 'remove-demo':
      if (await askConfirm({ title: 'Remove the sample data?', message: 'All projects labelled “Demo” will be removed. Your own projects are not affected.', confirmLabel: 'Remove sample data', danger: true })) { Store.removeDemo(); toast('Sample data removed'); render(); }
      break;
    case 'template':
      try { el.disabled = true; await downloadTemplate(); } catch (err) { toast(err.message, 'err'); } finally { el.disabled = false; }
      break;
    case 'cost-template':
      try { el.disabled = true; await downloadCostTemplate(); } catch (err) { toast(err.message, 'err'); } finally { el.disabled = false; }
      break;
    case 'manual': draft = { assumptions: { ...defaultAssumptions(), ...(el.dataset.prefill && p ? p.assumptions : {}) }, sources: null, checksum: { status: 'none' }, mode: 'manual' }; go('projects/new/review'); break;
    case 'dup': { const c = Store.duplicate(el.dataset.id); if (c) { toast('Project duplicated'); render(); } break; }
    case 'delete':
      if (p && await askConfirm({ title: `Delete “${p.meta.name}”?`, message: 'This permanently removes the project and all its costs, reasons and scenarios from your account. It can’t be undone.', confirmLabel: 'Delete project', danger: true })) { Store.remove(p.id); toast('Project deleted'); go('projects'); }
      break;
    case 'export-json': if (p) exportJson(p); break;
    case 'export-csv': if (p) exportCsv(p); break;
    case 'print': if (p) printReport(p); break;
    case 'new-update': if (p) { const u = Store.newUpdate(p, p.meta.status === 'proposed' ? { commit: 'pre', label: `Price check ${p.updates.length + 1}` } : {}); go(`p/${p.id}/reforecast/${u.id}`); } break;
    case 'delete-update':
      if (p && await askConfirm({ title: 'Delete this price update?', message: 'It will be removed for good.', confirmLabel: 'Delete', danger: true })) { p.updates = p.updates.filter(x => x.id !== el.dataset.uid); Store.touch(p); toast('Price update deleted'); render(); }
      break;
    case 'add-scenario': if (p) { Store.newScenario(p, el.dataset.preset ? SCENARIO_PRESETS[el.dataset.preset] : {}); render(); } break;
    case 'del-scenario':
      if (p && await askConfirm({ title: 'Remove this scenario?', message: 'It will be removed from the comparison.', confirmLabel: 'Remove', danger: true })) { p.scenarios = p.scenarios.filter(s => s.id !== el.dataset.sid); Store.touch(p); render(); }
      break;
    case 'export-workspace': download(`sitesense-workspace-${Store.today()}.json`, JSON.stringify(Store.exportWorkspace(), null, 2), 'application/json'); break;
    case 'clear-all':
      if (await askConfirm({ title: 'Delete everything?', message: 'Every project in your account, including your own, will be removed for good. Back up your workspace first if you want a copy.', confirmLabel: 'Delete everything', danger: true })) { Store.clearAll(); toast('All data deleted'); go('overview'); }
      break;
  }
});

document.addEventListener('change', async e => {
  const t = e.target;
  if (t.dataset.action === 'upload-xlsx' && t.files[0]) { handleUpload(t.files[0]); t.value = ''; }
  if (t.dataset.action === 'import-json' && t.files[0]) {
    try {
      const added = Store.importWorkspace(JSON.parse(await t.files[0].text()));
      toast(`Imported ${plural(added.length, 'project')}`);
      go(added.length === 1 ? `p/${added[0].id}` : 'projects');
    } catch (err) { toast(err.message && err.message.includes('SiteSense') ? err.message : 'That file could not be imported.', 'err'); }
    t.value = '';
  }
});

document.addEventListener('keydown', e => { if (e.key === 'Escape') { closeMenus(); hideHelp(); $$('details.menu[open]').forEach(d => { d.open = false; }); } });
window.addEventListener('afterprint', () => { $('#print-root').innerHTML = ''; });
window.addEventListener('hashchange', render);
document.addEventListener('DOMContentLoaded', () => {
  Store.load();
  // email-confirmation and password-reset links arrive with the session in the URL: let Supabase read it first
  if (/access_token=|error_description=|type=(recovery|signup)/.test(location.hash)) {
    const err = /error_description=([^&]+)/.exec(location.hash);
    Cloud.init().then(() => {
      const to = Cloud.isRecovery() ? '#/reset' : Cloud.signedIn() ? '#/overview' : '#/signin/login';
      history.replaceState(null, '', to); render();
      if (err) toast(decodeURIComponent(err[1].replace(/\+/g, ' ')), 'err');
      else if (Cloud.signedIn() && !Cloud.isRecovery()) toast('Your email is confirmed. Welcome!');
    });
    return;
  }
  render();
  Cloud.init().then(changed => { if (changed) render(); });
  startIdleWatch();
});

// Shared computers: sign out after 30 minutes without activity (chosen on the sign-in page).
const IDLE_KEY = 'sitesense.shared';
const isShared = () => { try { return localStorage.getItem(IDLE_KEY) === '1'; } catch { return false; } };
let lastActive = Date.now();
function startIdleWatch() {
  ['click', 'keydown', 'pointermove', 'scroll'].forEach(ev => window.addEventListener(ev, () => { lastActive = Date.now(); }, { passive: true }));
  setInterval(async () => {
    if (!isShared() || !Cloud.signedIn() || Date.now() - lastActive < 30 * 60 * 1000) return;
    await Cloud.signOut({ force: true });
    toast('Signed out after 30 minutes without activity (shared computer).');
    go('signin/login');
  }, 60 * 1000);
}
