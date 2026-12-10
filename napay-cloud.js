/* Napay Cloud adapter — username/password via Supabase Auth.
   Isi SUPABASE_URL dan SUPABASE_ANON_KEY dari Project Settings > API.
   Jangan pernah memasukkan service_role key ke browser/GitHub. */
(function (global) {
  'use strict';
  const CONFIG = {
    SUPABASE_URL: 'ISI_SUPABASE_PROJECT_URL',
    SUPABASE_ANON_KEY: 'ISI_SUPABASE_ANON_PUBLIC_KEY'
  };
  let client = null;
  const emailFor = username => `${String(username).trim().toLowerCase()}@napay-login.example`;
  const validUser = u => /^[a-z0-9_]{3,20}$/.test(String(u || '').toLowerCase());

  function init() {
    if (client) return client;
    if (!global.supabase || !global.supabase.createClient)
      throw new Error('Library Supabase belum dimuat. Tambahkan CDN supabase-js v2.');
    if (CONFIG.SUPABASE_URL.startsWith('ISI_') || CONFIG.SUPABASE_ANON_KEY.startsWith('ISI_'))
      throw new Error('Isi SUPABASE_URL dan SUPABASE_ANON_KEY di napay-cloud.js.');
    client = global.supabase.createClient(CONFIG.SUPABASE_URL, CONFIG.SUPABASE_ANON_KEY);
    return client;
  }

  async function register(username, password, displayName) {
    const u = String(username || '').trim().toLowerCase();
    if (!validUser(u)) throw new Error('Username 3–20 karakter: huruf kecil, angka, atau _.');
    if (String(password || '').length < 6) throw new Error('Password minimal 6 karakter.');
    const { data, error } = await init().auth.signUp({
      email: emailFor(u), password,
      options: { data: { username: u, display_name: String(displayName || username).slice(0,32) } }
    });
    if (error) throw error;
    if (!data.session) throw new Error('Akun dibuat, tetapi sesi belum aktif. Nonaktifkan Email confirmations di Supabase Authentication > Providers > Email, lalu coba masuk.');
    return { user: data.user, session: data.session, username: u };
  }

  async function login(username, password) {
    const u = String(username || '').trim().toLowerCase();
    if (!validUser(u)) throw new Error('Format username tidak valid.');
    const { data, error } = await init().auth.signInWithPassword({ email: emailFor(u), password });
    if (error) throw new Error('Username atau password salah.');
    const { data: profile, error: pErr } = await init().from('napay_profiles')
      .select('id,username,display_name,tokens,created_at').eq('id', data.user.id).single();
    if (pErr) throw pErr;
    return { user: data.user, session: data.session, profile };
  }

  async function logout() {
    const { error } = await init().auth.signOut();
    if (error) throw error;
  }

  async function currentUser() {
    const { data, error } = await init().auth.getUser();
    if (error) throw error;
    if (!data.user) return null;
    const { data: profile, error: pErr } = await init().from('napay_profiles')
      .select('id,username,display_name,tokens,created_at').eq('id', data.user.id).single();
    if (pErr) throw pErr;
    return { user: data.user, profile };
  }

  async function leaderboard(limit = 50) {
    const { data, error } = await init().rpc('napay_leaderboard', { p_limit: limit });
    if (error) throw error;
    return data || [];
  }

  async function updateDisplayName(name) {
    const c = init();
    const { data: { user }, error: uErr } = await c.auth.getUser();
    if (uErr || !user) throw new Error('Silakan login terlebih dahulu.');
    const { error } = await c.from('napay_profiles').update({ display_name: String(name).slice(0,32), updated_at: new Date().toISOString() }).eq('id', user.id);
    if (error) throw error;
  }

  global.NapayCloud = { register, login, logout, currentUser, leaderboard, updateDisplayName };
})(window);
