/* ============================================================
   أبواب — حساب المضيف والأبواب الشخصية (Supabase)
   يتطلّب تحميل vendor/supabase.js قبله.
   لا يخزّن كلمات المرور ولا يعرض تنبيهات عند فشل التحميل الأولي.
   ============================================================ */
(function () {
  'use strict';

  const SUPABASE_URL = 'https://veydmfljebzqwrolvuhe.supabase.co';
  const SUPABASE_KEY = 'sb_publishable_oXDBwGE8QOVhj1sNsjK_rQ_hBva9IPm';

  let client = null;
  let user = null;
  let authPromise = null;
  let currentAccount = null;

  function getClient() {
    if (client) return client;
    if (!window.supabase || typeof window.supabase.createClient !== 'function') return null;
    client = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);
    return client;
  }

  function ensureAuth() {
    const activeClient = getClient();
    if (!activeClient) return Promise.reject(new Error('NO_CLIENT'));
    if (user) return Promise.resolve(user);
    if (authPromise) return authPromise;
    authPromise = (async function () {
      const current = await activeClient.auth.getSession();
      if (current.error) throw current.error;
      let sess = current.data && current.data.session;
      if (!sess || !sess.user) {
        const anon = await activeClient.auth.signInAnonymously();
        if (anon.error) throw anon.error;
        sess = anon.data && anon.data.session;
      }
      if (!sess || !sess.user) throw new Error('AUTH_REQUIRED');
      user = sess.user;
      return user;
    })().catch(function (err) {
      authPromise = null;
      throw err;
    });
    return authPromise;
  }

  function normalizeLevels(levels) {
    const list = (Array.isArray(levels) ? levels : [])
      .map(Number)
      .filter(function (value) { return Number.isFinite(value) && value > 0; });
    const unique = Array.from(new Set(list));
    return unique.length ? unique : [100, 200, 300, 400];
  }

  function addDoors(rawList) {
    if (!Array.isArray(rawList) || !rawList.length) return false;
    if (!Array.isArray(window.JEEM_DOORS)) window.JEEM_DOORS = [];
    let added = false;
    rawList.forEach(function (raw) {
      if (!raw || typeof raw !== 'object') return;
      const id = String(raw.id == null ? '' : raw.id).trim();
      if (!id) return;
      const exists = window.JEEM_DOORS.some(function (door) {
        return door && String(door.id) === id;
      });
      if (exists) return;
      const door = Object.assign({}, raw, {
        id: id,
        name: String(raw.name == null ? '' : raw.name).trim() || id,
        desc: String(raw.desc != null ? raw.desc : (raw.description != null ? raw.description : '')),
        icon: String(raw.icon == null ? '' : raw.icon).trim() || 'general',
        levels: normalizeLevels(raw.levels),
        bank: Array.isArray(raw.bank) ? raw.bank.slice() : []
      });
      window.JEEM_DOORS.push(door);
      added = true;
    });
    return added;
  }

  async function refresh() {
    try {
      const activeClient = getClient();
      if (!activeClient) {
        currentAccount = null;
        return null;
      }
      await ensureAuth();

      const meRes = await activeClient.rpc('abwab_account_me');
      if (meRes.error) throw meRes.error;
      const data = meRes.data && typeof meRes.data === 'object' ? meRes.data : null;
      if (!data || !data.username) {
        currentAccount = null;
        return null;
      }

      const account = {
        username: String(data.username),
        can_host: !!data.can_host
      };

      const doorsRes = await activeClient.rpc('abwab_my_doors');
      if (doorsRes.error) {
        console.warn('[أبواب] تعذّر تحميل الأبواب الشخصية:', doorsRes.error);
      } else if (addDoors(doorsRes.data)) {
        try {
          window.dispatchEvent(new window.CustomEvent('jeem:doors-updated'));
        } catch (err) {
          /* تجاهل */
        }
      }

      currentAccount = account;
      return account;
    } catch (err) {
      console.warn('[أبواب] تعذّر تحميل حساب المضيف:', err);
      currentAccount = null;
      return null;
    }
  }

  async function login(username, password) {
    const activeClient = getClient();
    if (!activeClient) throw new Error('NO_CLIENT');
    await ensureAuth();
    const result = await activeClient.rpc('abwab_account_login', {
      p_username: String(username == null ? '' : username),
      p_password: String(password == null ? '' : password)
    });
    if (result.error) throw result.error;
    return refresh();
  }

  async function logout() {
    try {
      const activeClient = getClient();
      if (activeClient) {
        await ensureAuth();
        const result = await activeClient.rpc('abwab_account_logout');
        if (result.error) console.warn('[أبواب] تعذّر تسجيل الخروج:', result.error);
      }
    } catch (err) {
      console.warn('[أبواب] تعذّر تسجيل الخروج:', err);
    }
    window.location.reload();
  }

  const ready = refresh().then(
    function (account) { return account; },
    function (err) {
      console.warn('[أبواب] تعذّر تجهيز حساب المضيف:', err);
      currentAccount = null;
      return null;
    }
  );

  window.JEEM_ACCOUNT = {
    ready: ready,
    me: function () {
      return currentAccount
        ? { username: currentAccount.username, can_host: !!currentAccount.can_host }
        : null;
    },
    refresh: refresh,
    login: login,
    logout: logout
  };
})();
