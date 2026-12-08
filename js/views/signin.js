// Sign-in / create-account page, password reset, and the short guide shown once after a new account.

const SI_BRAND = `
      <section class="si-brand">
        <a class="brand si-logo" href="#/" aria-label="SiteSense home">
          <svg class="brand-mark" viewBox="0 0 32 32" aria-hidden="true"><rect width="32" height="32" rx="7"/><path class="m1" d="M22 9H10v7h12"/><path class="m2" d="M22 16v7H10"/></svg>
          <span>SiteSense</span>
        </a>
        <h1 class="si-title">Stop repeating last project’s cost overruns.</h1>
        <ul class="si-points">
          <li><span aria-hidden="true">🧾</span> See where past projects cost more than planned</li>
          <li><span aria-hidden="true">🔍</span> Check a new budget against similar finished projects</li>
          <li><span aria-hidden="true">💵</span> Test the profit before you commit money</li>
        </ul>
        <a class="btn btn-ghost-light si-demo" href="#/demo">Just looking? Try the sample projects, no sign-up</a>
      </section>`;

function renderSignin(mode = 'create') {
  const existing = Profile.get();
  const real = existing && !existing.guest;
  const login = mode === 'login';
  const fields = login ? PROFILE_FIELDS.filter(f => f.key === 'email') : PROFILE_FIELDS.filter(f => ['name', 'email', 'company'].includes(f.key));
  const touch = {};
  const shared = (() => { try { return localStorage.getItem('sitesense.shared') === '1'; } catch { return false; } })();
  $('#signin').innerHTML = `
    <div class="si-wrap">
      ${SI_BRAND}
      <section class="si-card card" aria-labelledby="si-h">
        ${real ? `
          <h2 id="si-h" class="si-h">Welcome back, ${esc(existing.name.split(' ')[0])}</h2>
          <p class="muted">You’re signed in as <b>${esc(existing.name)}</b>${existing.company ? ` from <b>${esc(existing.company)}</b>` : ''}.</p>
          <div class="si-actions"><a class="btn btn-primary btn-lg btn-block" href="#/overview">Continue</a><button class="btn btn-quiet btn-block" data-si-switch>Not you? Sign out</button></div>` : `
          <div class="si-tabs" role="tablist">
            <button type="button" role="tab" class="si-tab ${login ? '' : 'is-on'}" aria-selected="${!login}" data-si-mode="create">Create account</button>
            <button type="button" role="tab" class="si-tab ${login ? 'is-on' : ''}" aria-selected="${login}" data-si-mode="login">Sign in</button>
          </div>
          <h2 id="si-h" class="si-h">${login ? 'Welcome back' : 'Create your free account'}</h2>
          <p class="muted">${login ? 'Sign in to open your projects.' : 'Free during the pilot. It takes under a minute.'}</p>
          <form id="si-form" novalidate>
            <div id="si-error" class="banner banner-warn" role="alert" hidden></div>
            ${fields.map(f => `
              <div class="field" data-fieldwrap="${f.key}">
                <label class="field-label" for="si-${f.key}">${f.label}${f.optional ? ' <span class="opt">Optional</span>' : ''}</label>
                <input id="si-${f.key}" name="${f.key}" type="${f.type}" ${f.mode ? `inputmode="${f.mode}"` : ''} autocomplete="${f.auto}" placeholder="${esc(f.placeholder)}" aria-describedby="si-m-${f.key}" ${f.optional ? '' : 'required'}>
                <span class="field-msg" id="si-m-${f.key}" data-simsg="${f.key}" aria-live="polite"></span>
              </div>`).join('')}
            <div class="field" data-fieldwrap="password">
              <label class="field-label" for="si-password">Password</label>
              <input id="si-password" name="password" type="password" autocomplete="${login ? 'current-password' : 'new-password'}" placeholder="${login ? 'Your password' : 'At least 8 characters'}" aria-describedby="si-m-password" required>
              <span class="field-msg" id="si-m-password" data-simsg="password" aria-live="polite"></span>
              <div class="si-row"><label class="tiny subtle si-show"><input type="checkbox" id="si-showpw"> Show password</label>${login ? '<button type="button" class="btn btn-quiet btn-sm" data-si-forgot>Forgot password?</button>' : ''}</div>
            </div>
            ${login ? '' : `<div class="field" data-fieldwrap="consent"><label class="check-row small"><input type="checkbox" id="si-consent" name="consent"> I agree to the <a class="link" href="#/privacy" target="_blank" rel="noopener">privacy notice</a></label><span class="field-msg" data-simsg="consent" aria-live="polite"></span></div>`}
            <label class="check-row tiny subtle"><input type="checkbox" id="si-shared" ${shared ? 'checked' : ''}> This is a shared computer: sign me out after 30 minutes without activity</label>
            <button class="btn btn-primary btn-lg btn-block" type="submit">${login ? 'Sign in' : 'Create account'}</button>
            <p class="tiny subtle si-note">🔒 Your projects are saved to your private account, so you can open them on any device. Only you can see them. <a class="link" href="#/privacy">How we handle your data</a></p>
          </form>`}
      </section>
    </div>`;

  const sw = $('[data-si-switch]');
  if (sw) sw.addEventListener('click', async () => { if (await Cloud.signOut()) renderSignin('login'); else toast('Your latest changes could not be saved yet. Please check your internet and try again.', 'err'); });
  $$('[data-si-mode]').forEach(b => b.addEventListener('click', () => renderSignin(b.dataset.siMode)));
  const form = $('#si-form');
  if (!form) return;
  const keys = [...fields.map(f => f.key), 'password'];
  const read = () => Object.fromEntries(keys.map(k => [k, $(`#si-${k}`).value]));
  const check = () => {
    const raw = read();
    const r = checkProfile({ name: 'Aa', ...raw });   // name is a placeholder on the sign-in form
    const errors = {};
    fields.forEach(f => { if (r.errors[f.key]) errors[f.key] = r.errors[f.key]; });
    if (login) { if (!raw.password) errors.password = 'Please enter your password.'; }
    else {
      if (raw.password.length < 8) errors.password = 'Use at least 8 characters.';
      else if (/^(.)\1+$/.test(raw.password) || /^(password|12345678|qwerty)/i.test(raw.password)) errors.password = 'That password is too easy to guess.';
      if (!$('#si-consent').checked) errors.consent = 'Please agree to the privacy notice to continue.';
    }
    return { errors, values: r.values, password: raw.password, ok: !Object.keys(errors).length };
  };
  const allKeys = login ? keys : [...keys, 'consent'];
  const show = (errors, onlyTouched) => allKeys.forEach(k => {
    const msg = errors[k] && (!onlyTouched || touch[k]) ? errors[k] : '';
    const el = $(`[data-simsg="${k}"]`);
    if (!el) return;
    el.textContent = msg; el.className = `field-msg ${msg ? 'is-err' : ''}`;
    const w = $(`[data-fieldwrap="${k}"]`); if (w) w.classList.toggle('has-err', !!msg);
    const inp = $(`#si-${k}`); if (inp) inp.setAttribute('aria-invalid', String(!!msg));
  });
  $('#si-showpw').addEventListener('change', e => { $('#si-password').type = e.target.checked ? 'text' : 'password'; });
  $('#si-shared').addEventListener('change', e => { try { if (e.target.checked) localStorage.setItem('sitesense.shared', '1'); else localStorage.removeItem('sitesense.shared'); } catch { /* ignore */ } });
  const fg = $('[data-si-forgot]');
  if (fg) fg.addEventListener('click', async () => {
    const email = $('#si-email').value.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) { touch.email = true; show({ email: 'Enter your email address above first.' }, false); $('#si-email').focus(); return; }
    fg.disabled = true;
    try { await Cloud.resetPassword(email); $('#si-error').hidden = false; $('#si-error').className = 'banner banner-info'; $('#si-error').textContent = `If ${email} has an account, we’ve sent a link to set a new password. Check your inbox and spam folder.`; }
    catch (ex) { $('#si-error').hidden = false; $('#si-error').textContent = ex.message; }
    finally { fg.disabled = false; }
  });
  form.addEventListener('focusout', e => { const k = e.target.name; if (k) { touch[k] = true; show(check().errors, true); } });
  form.addEventListener('input', e => { if (touch[e.target.name]) show(check().errors, true); });
  form.addEventListener('change', e => { if (e.target.name === 'consent') { touch.consent = true; show(check().errors, true); } });
  form.addEventListener('submit', async e => {
    e.preventDefault();
    allKeys.forEach(k => { touch[k] = true; });
    const r = check();
    show(r.errors, false);
    const err = $('#si-error'); err.hidden = true; err.className = 'banner banner-warn';
    if (!r.ok) { const first = allKeys.find(k => r.errors[k]); const el = $(`#si-${first}`); if (el) el.focus(); return; }
    const btn = $('button[type=submit]', form);
    btn.disabled = true; const label = btn.textContent; btn.textContent = login ? 'Signing in…' : 'Creating account…';
    try {
      if (login) await Cloud.signIn(r.values.email, r.password);
      else {
        const out = await Cloud.signUp(r.values, r.password);
        if (out.needsConfirm) {
          $('#si-form').innerHTML = `<h2 class="si-h">Check your email</h2><p class="muted">We sent a link to <b>${esc(r.values.email)}</b>. Click it to confirm your account and you’ll come straight back here, signed in.</p><p class="tiny subtle">No email after a few minutes? Check your spam folder.</p><a class="btn btn-secondary btn-block" href="#/demo">Explore the sample projects meanwhile</a>`;
          return;
        }
      }
    } catch (ex) {
      err.textContent = ex.message; err.hidden = false;
      btn.disabled = false; btn.textContent = label;
      return;
    }
    const me = Profile.get();
    toast(`Welcome${login ? ' back' : ''}, ${(me ? me.name : r.values.name).split(' ')[0]}!`);
    go(me && me.tourDone ? 'overview' : 'overview/guide');   // a new account sees the short guide once
  });
  $(`#si-${fields[0].key}`).focus();
}

// Arrived from a password-reset email: choose a new password.
function renderReset() {
  $('#signin').innerHTML = `
    <div class="si-wrap">
      ${SI_BRAND}
      <section class="si-card card" aria-labelledby="rs-h">
        ${Cloud.signedIn() ? `
          <h2 id="rs-h" class="si-h">Choose a new password</h2>
          <form id="rs-form" novalidate>
            <div id="rs-error" class="banner banner-warn" role="alert" hidden></div>
            <div class="field"><label class="field-label" for="rs-pw">New password</label><input id="rs-pw" type="password" autocomplete="new-password" placeholder="At least 8 characters" required></div>
            <div class="field"><label class="field-label" for="rs-pw2">Type it again</label><input id="rs-pw2" type="password" autocomplete="new-password" required></div>
            <button class="btn btn-primary btn-lg btn-block" type="submit">Save new password</button>
          </form>` : `
          <h2 id="rs-h" class="si-h">This link has expired</h2>
          <p class="muted">Password-reset links work once and for a limited time. Ask for a new one from the sign-in page.</p>
          <a class="btn btn-primary btn-block" href="#/signin/login">Go to sign in</a>`}
      </section>
    </div>`;
  const form = $('#rs-form');
  if (!form) return;
  form.addEventListener('submit', async e => {
    e.preventDefault();
    const a = $('#rs-pw').value, b = $('#rs-pw2').value, err = $('#rs-error');
    err.hidden = true;
    if (a.length < 8) { err.textContent = 'Use at least 8 characters.'; err.hidden = false; return; }
    if (a !== b) { err.textContent = 'The two passwords don’t match.'; err.hidden = false; return; }
    try { await Cloud.setNewPassword(a); toast('Password changed. You’re signed in.'); go('overview'); }
    catch (ex) { err.textContent = ex.message; err.hidden = false; }
  });
  $('#rs-pw').focus();
}

// ---------- short guide (4 cards) ----------
const TOUR = [
  { icon: '🧾', title: name => `Welcome, ${name}. Here’s SiteSense in four cards`, text: '<b>Budget vs final cost.</b> Upload a finished project’s costs from Excel. Each category shows the original budget, the final cost and the difference, with the reason your team recorded.', visual: '<div class="tv-row"><span class="chip-static st-over">+₹3 Cr over budget</span><span class="chip-static st-within">−₹1 Cr within budget</span></div>', demo: true },
  { icon: '💡', title: () => 'Lessons across projects', text: 'SiteSense finds the categories that keep running over, across all your finished projects, so you know where the next budget is most at risk.', eg: '“Site overheads went over in 4 of 4 projects, typically +18%.”' },
  { icon: '🔍', title: () => 'Check a new budget', text: 'For a project you’re planning, it picks similar finished projects (same type, size and area basis), adjusts their costs for inflation, and flags any category you’ve budgeted below what they actually spent.' },
  { icon: '📈', title: () => 'Test the profit, then decide', text: 'Drag steel, labour, delay, rent, interest or exit cap rate and watch the return change. Go, Hold or Re-scope is a prompt for review; the decision is always yours.', visual: '<div class="tv-row"><span class="flag flag-go">Go</span><span class="flag flag-hold">Hold</span><span class="flag flag-rescope">Re-scope</span></div>', note: 'Click any ? next to a term for a short definition. You can reopen this guide from the menu.', last: true },
];

function openGuide({ onClose } = {}) {
  if ($('#guide-dlg')) return;
  const prof = Profile.get();
  const first = prof ? prof.name.split(' ')[0] : 'there';
  let i = 0;
  const dlg = document.createElement('dialog');
  dlg.id = 'guide-dlg';
  dlg.className = 'dialog guide-dlg';
  dlg.setAttribute('aria-labelledby', 'tour-title');
  document.body.appendChild(dlg);
  const finish = (how) => {
    const pr = Profile.get(); if (pr && !pr.tourDone) Profile.save({ ...pr, tourDone: true });
    closeDialog(dlg);
    if (how === 'done') toast('All set! You can watch the guide again from the menu.');
    if (onClose) onClose(how);
  };
  const draw = () => {
    const s = TOUR[i];
    dlg.innerHTML = `
      <div class="tour">
        <div class="tour-top"><span class="tour-count">Step ${i + 1} of ${TOUR.length}</span><button type="button" class="btn btn-quiet btn-sm" data-tour="skip">Skip guide</button></div>
        <div class="tour-bar" role="progressbar" aria-label="Guide progress" aria-valuemin="1" aria-valuemax="${TOUR.length}" aria-valuenow="${i + 1}"><div style="width:${(i + 1) / TOUR.length * 100}%"></div></div>
        <div class="tour-body" aria-live="polite">
          <span class="tour-icon" aria-hidden="true">${s.icon}</span>
          <h2 id="tour-title" class="tour-title">${esc(s.title(first))}</h2>
          <p class="tour-text">${s.text}</p>
          ${s.visual || ''}
          ${s.eg ? `<p class="tour-eg"><span class="meta-label">For example</span>${s.eg}</p>` : ''}
          ${s.note ? `<p class="tour-note">${s.note}</p>` : ''}
        </div>
        <div class="tour-foot">
          ${i > 0 ? '<button type="button" class="btn btn-secondary" data-tour="back">← Back</button>' : s.demo && !Store.hasDemo() && !(Profile.get() && Profile.get().guest) ? '<button type="button" class="btn btn-secondary" data-tour="demo">Open sample projects</button>' : '<span></span>'}
          ${s.last
            ? `<div class="btn-row">${Store.hasDemo() || (Profile.get() && Profile.get().guest) ? '' : '<button type="button" class="btn btn-secondary" data-tour="demo">Add sample projects</button>'}<button type="button" class="btn btn-primary btn-lg" data-tour="done">Done</button></div>`
            : '<button type="button" class="btn btn-primary btn-lg" data-tour="next">Next →</button>'}
        </div>
      </div>`;
    const focusBtn = $('[data-tour="next"], [data-tour="done"]', dlg);
    if (focusBtn) focusBtn.focus();
  };
  dlg.addEventListener('click', e => {
    const b = e.target.closest('[data-tour]');
    if (!b) return;
    const a = b.dataset.tour;
    if (a === 'next' && i < TOUR.length - 1) { i++; draw(); }
    else if (a === 'back' && i > 0) { i--; draw(); }
    else if (a === 'skip') finish('skip');
    else if (a === 'done') finish('done');
    else if (a === 'demo') { Store.addProjects(buildDemoWorkspace()); finish('done'); toast('Sample buildings added. They are labelled “Demo”.'); }
  });
  dlg.addEventListener('keydown', e => {
    if (e.key === 'ArrowRight' && i < TOUR.length - 1) { i++; draw(); }
    if (e.key === 'ArrowLeft' && i > 0) { i--; draw(); }
  });
  dlg.addEventListener('cancel', e => { e.preventDefault(); finish('skip'); });   // Escape = skip
  draw();
  dlg.showModal();
}
