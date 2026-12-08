// Accounts and cloud saving through Supabase.
// The browser keeps a working copy (Store / Profile) so the app is fast and works offline for a moment;
// this file signs people in and keeps that copy in step with their account. The key below is a
// publishable (public) key. What each person can see is limited by row level security in the database
// (see supabase/schema.sql).

const Cloud = (() => {
  const SUPABASE_URL = 'https://pjkplveiqhtbqsgnspwd.supabase.co';
  const SUPABASE_KEY = 'sb_publishable_gABkxy9ctpEJ0laQv99gZw_ShtwTWwa';
  const CHAT_FUNCTION = 'clever-processor';   // slug of the assistant Edge Function (supabase/functions/chat/index.ts)
  const OWNER_KEY = 'sitesense.owner.v1';     // which account the cached projects belong to ('guest' for the sample tour)

  let sb = null;
  let user = null;
  let recovery = false;   // signed in from a password-reset link: ask for a new password
  let chain = Promise.resolve();
  let syncTimer = null;
  let profTimer = null;
  let failed = false;
  const pushed = new Map();   // project id -> JSON last saved to the account

  function client() {
    if (sb) return sb;
    if (typeof window === 'undefined' || !window.supabase || !window.supabase.createClient) return null;
    // detectSessionInUrl: email confirmation and password-reset links come back with the session in the URL
    sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: 'implicit' } });
    sb.auth.onAuthStateChange(evt => {
      if (evt === 'PASSWORD_RECOVERY') recovery = true;
      if (evt === 'SIGNED_OUT' && user) { user = null; pushed.clear(); clearLocal(); render(); }
    });
    return sb;
  }

  const getOwner = () => { try { return localStorage.getItem(OWNER_KEY); } catch { return null; } };
  const setOwner = id => { try { if (id) localStorage.setItem(OWNER_KEY, id); else localStorage.removeItem(OWNER_KEY); } catch { /* ignore */ } };

  // Everything this browser holds for the person: profile, projects, chat history.
  function clearLocal() {
    Profile.clear(); Store.replaceAll([]); setOwner(null); setStatus('');
    if (typeof Chat !== 'undefined') Chat.reset();
    try { sessionStorage.removeItem('sitesense.chat.v1'); } catch { /* ignore */ }
  }

  function setStatus(kind) {
    const el = document.getElementById('sync-state');
    if (!el) return;
    el.dataset.state = kind;
    el.textContent = kind === 'saving' ? 'Saving…' : kind === 'saved' ? '☁ Saved to your account' : kind === 'error' ? '⚠ Not saved yet. Will retry.' : kind === 'guest' ? 'Sample tour: nothing is saved' : '';
  }

  function friendly(err) {
    const m = String((err && err.message) || err || '');
    if (/invalid login credentials/i.test(m)) return 'That email and password don’t match. Please try again, or use “Forgot password?”.';
    if (/already registered|already been registered/i.test(m)) return 'This email already has an account. Use “Sign in” instead.';
    if (/email not confirmed/i.test(m)) return 'Please confirm your email first. We sent you a link.';
    if (/password/i.test(m) && /(short|least|weak|pwned|leaked|characters)/i.test(m)) return 'Please choose a stronger password: at least 8 characters, not one that has appeared in a data breach.';
    if (/rate limit|too many/i.test(m)) return 'Too many tries. Please wait a few minutes and try again.';
    if (/fetch|network|failed to load/i.test(m)) return 'We can’t reach the server. Please check your internet and try again.';
    return m || 'Something went wrong. Please try again.';
  }

  // ----- profile -----
  async function loadProfile() {
    const meta = user.user_metadata || {};
    const { data } = await sb.from('profiles').select('*').eq('id', user.id).maybeSingle();
    const local = Profile.get() || {};
    const own = local.guest ? {} : local;
    const row = data || {};
    const name = row.name || meta.name || own.name || (user.email || '').split('@')[0] || 'Friend';
    Profile.setLocal({
      name, company: row.company || meta.company || own.company || '', email: row.email || user.email || '',
      phone: row.phone || own.phone || '', address: row.address || own.address || '',
      tourDone: row.tour_done != null ? !!row.tour_done : !!own.tourDone,
    });
    if (!data) await pushProfile();   // the sign-up trigger didn't create a row: make one
  }

  async function pushProfile() {
    const p = Profile.get();
    if (!user || !p || p.guest) return;
    const { error } = await sb.from('profiles').upsert({
      id: user.id, name: p.name, company: p.company || null, email: user.email, phone: p.phone || null, address: p.address || null, tour_done: !!p.tourDone,
    });
    if (error) console.warn('Profile not saved', error.message);
  }

  function queueProfile() {
    if (!user) return;
    clearTimeout(profTimer);
    profTimer = setTimeout(() => { chain = chain.then(pushProfile).catch(() => {}); }, 500);
  }

  // ----- projects -----
  const row = p => ({ id: p.id, user_id: user.id, name: p.meta.name, status: p.meta.status, data: p });

  async function sync() {
    if (!user) return;
    const current = Store.all();
    const changed = current.filter(p => JSON.stringify(p) !== pushed.get(p.id));
    const liveIds = new Set(current.map(p => p.id));
    const gone = [...pushed.keys()].filter(id => !liveIds.has(id));
    if (!changed.length && !gone.length) { failed = false; setStatus('saved'); return; }
    setStatus('saving');
    try {
      for (let i = 0; i < changed.length; i += 10) {
        const batch = changed.slice(i, i + 10);
        const { error } = await sb.from('projects').upsert(batch.map(row), { onConflict: 'id' });
        if (error) throw error;
        batch.forEach(p => pushed.set(p.id, JSON.stringify(p)));
      }
      if (gone.length) {
        const { error } = await sb.from('projects').delete().in('id', gone);
        if (error) throw error;
        gone.forEach(id => pushed.delete(id));
      }
      failed = false; setStatus('saved');
    } catch (err) {
      failed = true; setStatus('error');
      console.warn('Projects not saved', err && err.message);
      clearTimeout(syncTimer); syncTimer = setTimeout(() => queueSync(), 8000);   // try again soon
    }
  }

  function queueSync() {
    if (!user) { if (Profile.get() && Profile.get().guest) setStatus('guest'); return; }
    clearTimeout(syncTimer);
    setStatus('saving');
    syncTimer = setTimeout(() => { chain = chain.then(sync).catch(() => {}); }, 700);
  }

  async function flush() {
    if (!user) return true;
    clearTimeout(syncTimer);
    chain = chain.then(sync).catch(() => {});
    await chain;
    return !failed;
  }

  // Bring the account's projects into the browser. The newer copy of each project wins;
  // projects that exist only here (from before accounts existed) are kept and uploaded.
  async function pull() {
    const { data, error } = await sb.from('projects').select('id,data,updated_at');
    if (error) throw error;
    const local = new Map(Store.all().map(p => [p.id, p]));
    const merged = [];
    for (const r of data || []) {
      const cloud = { ...r.data, id: r.id };
      const mine = local.get(r.id);
      local.delete(r.id);
      if (mine && String(mine.updatedAt || '') > String(cloud.updatedAt || '')) merged.push(mine);
      else { merged.push(cloud); pushed.set(r.id, JSON.stringify(cloud)); }
    }
    local.forEach(p => merged.push(p));
    Store.replaceAll(merged);
    queueSync();
  }

  async function afterLogin() {
    const owner = getOwner();
    if (owner && owner !== user.id) {   // never mix two people's projects, and drop the sample tour
      Store.replaceAll([]);
      if (typeof Chat !== 'undefined') Chat.reset();
    }
    setOwner(user.id);
    pushed.clear();
    await pull();
  }

  // ----- public API -----
  const available = () => !!client();
  const signedIn = () => !!user;
  const isRecovery = () => recovery;

  // Called once when the page opens. Returns true when the screen should be redrawn.
  async function init() {
    if (!client()) return false;
    try {
      const { data } = await sb.auth.getSession();
      if (data && data.session) {
        user = data.session.user;
        await loadProfile();
        await afterLogin();
        return true;
      }
    } catch (err) { console.warn('Could not restore session', err && err.message); return false; }
    const p = Profile.get();
    if (p && !p.guest) { clearLocal(); return true; }   // saved details but no live session: ask to sign in again
    if (p && p.guest) setStatus('guest');
    return false;
  }

  // Explore the sample projects without an account. Nothing is sent anywhere.
  function startGuest() {
    Profile.setLocal({ name: 'Guest', company: 'Sample projects', guest: true, tourDone: true });
    setOwner('guest');
    Store.replaceAll(buildDemoWorkspace());
    setStatus('guest');
  }
  function endGuest() { clearLocal(); }

  async function signUp(values, password) {
    if (!client()) throw new Error('We can’t reach the server. Please check your internet and try again.');
    const { data, error } = await sb.auth.signUp({
      email: values.email, password,
      // only the name and company go into the sign-in token; phone and address stay in the profile table
      options: { data: { name: values.name, company: values.company || '' }, emailRedirectTo: `${location.origin}/` },
    });
    if (error) throw new Error(friendly(error));
    if (data.user && data.user.identities && data.user.identities.length === 0) throw new Error(friendly('User already registered'));
    if (!data.session) return { needsConfirm: true };
    user = data.user;
    Profile.setLocal({ name: values.name, company: values.company || '', email: values.email, phone: '', address: '', tourDone: false });
    await pushProfile();
    await afterLogin();
    return { needsConfirm: false };
  }

  async function signIn(email, password) {
    if (!client()) throw new Error('We can’t reach the server. Please check your internet and try again.');
    const { data, error } = await sb.auth.signInWithPassword({ email, password });
    if (error) throw new Error(friendly(error));
    user = data.user;
    await loadProfile();
    await afterLogin();
  }

  async function resetPassword(email) {
    if (!client()) throw new Error('We can’t reach the server. Please check your internet and try again.');
    const { error } = await sb.auth.resetPasswordForEmail(email, { redirectTo: `${location.origin}/` });
    if (error) throw new Error(friendly(error));
  }

  async function setNewPassword(password) {
    if (!client() || !user) throw new Error('This reset link has expired. Ask for a new one from the sign-in page.');
    const { error } = await sb.auth.updateUser({ password });
    if (error) throw new Error(friendly(error));
    recovery = false;
  }

  // Returns false (and stays signed in) when the latest changes could not be saved yet, unless forced.
  async function signOut({ force = false } = {}) {
    if (user && !force && !(await flush())) return false;
    const was = user;
    user = null; pushed.clear();
    if (sb && was) { try { await sb.auth.signOut(); } catch { /* ignore */ } }
    clearLocal();
    return true;
  }

  // Deletes the account and everything in it (database function delete_my_account in supabase/schema.sql).
  async function deleteAccount() {
    if (!client() || !user) throw new Error('Please sign in first.');
    const { error } = await sb.rpc('delete_my_account');
    if (error) throw new Error(/function|not found|does not exist/i.test(error.message) ? 'Account deletion isn’t switched on yet. Please contact us and we’ll delete it for you.' : friendly(error));
    user = null; pushed.clear();
    try { await sb.auth.signOut(); } catch { /* the user no longer exists */ }
    clearLocal();
  }

  // Ask the assistant (Supabase Edge Function -> Google Gemini). Needs a signed-in person.
  async function chat(messages, context) {
    if (!client() || !user) throw new Error('Create a free account to ask the assistant about your own projects.');
    const wait = new Promise((_, rej) => setTimeout(() => rej(new Error('The assistant is taking too long. Please try again.')), 65000));
    const { data, error } = await Promise.race([sb.functions.invoke(CHAT_FUNCTION, { body: { messages, context } }), wait]);
    if (error) {
      let msg = '';
      try { const j = await error.context.json(); msg = j && j.error; } catch { /* no readable body */ }
      if (!msg) msg = error.name === 'FunctionsFetchError' ? 'We can’t reach the assistant. Check your internet and try again.' : 'The assistant isn’t available right now. Please try again later.';
      throw new Error(msg);
    }
    if (!data || !data.reply) throw new Error('The assistant did not answer. Please try again.');
    return data.reply;
  }

  return { init, available, signedIn, isRecovery, startGuest, endGuest, signUp, signIn, resetPassword, setNewPassword, signOut, deleteAccount, queueSync, queueProfile, flush, setStatus, chat };
})();
