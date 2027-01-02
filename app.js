(() => {
  'use strict';

  const LEGACY_STORAGE_KEY = 'bangkom_jppc_2026_records_v1';
  const STORAGE_KEY = 'bangkom_jppc_records_by_year_v2';
  const WEEKLY_STORAGE_KEY = 'bangkom_jppc_weekly_by_year_v1';
  const ANNUAL_TARGETS_KEY = 'bangkom_jppc_annual_targets_v1';
  const YEARS_KEY = 'bangkom_jppc_years_v1';
  const ACTIVE_YEAR_KEY = 'bangkom_jppc_active_year_v1';
  const NOTICE_KEY = 'bangkom_jppc_2026_notice_dismissed_v1';
  const AUTH_CONFIG_KEY = 'bangkom_jppc_admin_auth_v1'; // legacy single-admin key (migrated automatically)
  const AUTH_ACCOUNTS_KEY = 'bangkom_jppc_admin_accounts_v1';
  const AUTH_SESSION_KEY = 'bangkom_jppc_admin_session_v1';
  const DEFAULT_ADMIN_USER = 'admin';
  // SHA-256("jppc2026") — password default awal, bisa diubah dari menu Ubah Password Admin
  const DEFAULT_ADMIN_PASS_HASH = '6906b60dbfb4d77aa31332fdd53fcefb437feabe9414b850ab5019be2c219a46';
  const FIREBASE_CONFIG = {
    apiKey: 'AIzaSyAbCm68nv2jAIejW6uYU6_VaJrWZ15N2hM',
    authDomain: 'bangkom-dan-kegiatan-jppc.firebaseapp.com',
    projectId: 'bangkom-dan-kegiatan-jppc',
    storageBucket: 'bangkom-dan-kegiatan-jppc.firebasestorage.app',
    messagingSenderId: '423673611217',
    appId: '1:423673611217:web:1d2858d39e1dcfa531d6f0',
  };
  const META = window.BANGKOM_META;
  const DEFAULT_YEARS = Array.isArray(META.years) && META.years.length ? META.years : [2026, 2027];

  const SATPEL_MAP = Object.fromEntries(META.satpel.map((s) => [s.id, s]));
  const MONTH_MAP = Object.fromEntries(META.months.map((m) => [m.id, m]));
  const QUARTERS = Array.isArray(META.quarters) && META.quarters.length
    ? META.quarters
    : [
        { id: 1, label: 'Triwulan I (Jan–Mar)', short: 'TW I', months: [1, 2, 3] },
        { id: 2, label: 'Triwulan II (Apr–Jun)', short: 'TW II', months: [4, 5, 6] },
        { id: 3, label: 'Triwulan III (Jul–Sep)', short: 'TW III', months: [7, 8, 9] },
        { id: 4, label: 'Triwulan IV (Okt–Des)', short: 'TW IV', months: [10, 11, 12] },
      ];
  const QUARTER_MAP = Object.fromEntries(QUARTERS.map((q) => [q.id, q]));
  const WEEKLY_SATPEL = Array.isArray(META.weeklySatpel) && META.weeklySatpel.length
    ? META.weeklySatpel
    : [
        { id: 'sosial_kultural', name: 'Sosial Kultural', shortName: 'Sosial Kultural', color: '#1d4ed8', bg: '#eff6ff', excelBg: '#B4C6E7', border: '#bfdbfe' },
        { id: 'pemerintahan_teknis', name: 'Pemerintahan dan Teknis', shortName: 'Pem. & Teknis', color: '#b45309', bg: '#fffbeb', excelBg: '#F7CAAC', border: '#fde68a' },
        { id: 'hubungan_antar_lembaga', name: 'Hubungan Antar Lembaga', shortName: 'Hub. Antar Lembaga', color: '#15803d', bg: '#f0fdf4', excelBg: '#C5E0B3', border: '#bbf7d0' },
        { id: 'kompetensi_strategis', name: 'Pengembangan Kompetensi Strategis', shortName: 'Komp. Strategis', color: '#4338ca', bg: '#eef2ff', excelBg: '#A4C2F4', border: '#c7d2fe' },
      ];
  const WEEKLY_SATPEL_MAP = Object.fromEntries(WEEKLY_SATPEL.map((s) => [s.id, s]));
  const WEEKS = Array.isArray(META.weeks) && META.weeks.length
    ? META.weeks
    : [
        { id: 1, label: 'Minggu Ke-1', ordinal: 'PERTAMA' },
        { id: 2, label: 'Minggu Ke-2', ordinal: 'KEDUA' },
        { id: 3, label: 'Minggu Ke-3', ordinal: 'KETIGA' },
        { id: 4, label: 'Minggu Ke-4', ordinal: 'KEEMPAT' },
        { id: 5, label: 'Minggu Ke-5', ordinal: 'KELIMA' },
      ];
  const WEEK_MAP = Object.fromEntries(WEEKS.map((w) => [w.id, w]));

  function quarterOfMonth(bulan) {
    const m = Math.min(12, Math.max(1, Number(bulan) || 1));
    return Math.ceil(m / 3);
  }

  // Application State
  const initialRecords = loadRecordsByYear();
  const initialWeekly = loadWeeklyByYear();
  const initialAnnualTargets = loadAnnualTargets();
  const initialYears = loadYears(initialRecords);
  const state = {
    years: initialYears,
    recordsByYear: initialRecords,
    weeklyByYear: initialWeekly,
    annualTargetsByYear: initialAnnualTargets,
    activeYear: loadActiveYear(initialYears),
    view: 'overview', // overview | all | pemerintahan_teknis | sosial_kultural | grouped | tidak_lulus | jadwal_mingguan
    tableMode: 'angkatan', // angkatan | pelatihan
    search: '',
    filterSatpel: 'all',
    filterTriwulan: 'all',
    filterBulan: 'all',
    filterStatus: 'all', // all | lulus_penuh | ada_tidak_lulus
    filterEval: 'all', // all | sudah | belum
    sortKey: 'default',
    sortDir: 'asc',
    expandedGroups: new Set(),
    // Weekly schedule filters
    wSearch: '',
    wSatpel: 'all',
    wBulan: 'all',
    wMinggu: 'all',
    wGroupBySatpel: true,
    lastDeleted: null,
    noticeDismissed: localStorage.getItem(NOTICE_KEY) === '1',
    session: loadAuthSession(),
    pendingAfterLogin: null,
  };

  // ==================== AUTH (SHA-256 OFFLINE-SAFE) ====================
  function sha256Hex(ascii) {
    // Pure JS SHA-256 so hashing works even under file:// where crypto.subtle may be unavailable
    const rightRotate = (value, amount) => (value >>> amount) | (value << (32 - amount));
    const maxWord = Math.pow(2, 32);
    const bytes = new TextEncoder().encode(String(ascii));
    let str = '';
    for (let i = 0; i < bytes.length; i++) str += String.fromCharCode(bytes[i]);
    const lengthProperty = 'length';
    let i, j;
    let result = '';
    const words = [];
    const bitLength = str[lengthProperty] * 8;
    const hash = [
      0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a,
      0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19,
    ];
    const k = [
      0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
      0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
      0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
      0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
      0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
      0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
      0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
      0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
    ];
    str += '\x80';
    while ((str[lengthProperty] % 64) - 56) str += '\x00';
    for (i = 0; i < str[lengthProperty]; i++) {
      j = str.charCodeAt(i);
      words[i >> 2] |= j << (((3 - i) % 4) * 8);
    }
    words[words[lengthProperty]] = (bitLength / maxWord) | 0;
    words[words[lengthProperty]] = bitLength | 0;
    for (j = 0; j < words[lengthProperty]; ) {
      const w = words.slice(j, (j += 16));
      const oldHash = hash.slice(0);
      for (i = 0; i < 64; i++) {
        const w15 = w[i - 15], w2 = w[i - 2];
        const a = hash[0], e = hash[4];
        const temp1 =
          hash[7] +
          (rightRotate(e, 6) ^ rightRotate(e, 11) ^ rightRotate(e, 25)) +
          ((e & hash[5]) ^ (~e & hash[6])) +
          k[i] +
          (w[i] =
            i < 16
              ? w[i]
              : (w[i - 16] +
                  (rightRotate(w15, 7) ^ rightRotate(w15, 18) ^ (w15 >>> 3)) +
                  w[i - 7] +
                  (rightRotate(w2, 17) ^ rightRotate(w2, 19) ^ (w2 >>> 10))) |
                0);
        const temp2 =
          (rightRotate(a, 2) ^ rightRotate(a, 13) ^ rightRotate(a, 22)) +
          ((a & hash[1]) ^ (a & hash[2]) ^ (hash[1] & hash[2]));
        hash.unshift((temp1 + temp2) | 0);
        hash[4] = (hash[4] + temp1) | 0;
        hash.pop();
      }
      for (i = 0; i < 8; i++) hash[i] = (hash[i] + oldHash[i]) | 0;
    }
    for (i = 0; i < 8; i++) {
      for (j = 3; j + 1; j--) {
        const b = (hash[i] >> (j * 8)) & 255;
        result += (b < 16 ? '0' : '') + b.toString(16);
      }
    }
    return result;
  }

  function loadAuthAccounts() {
    const defaultAdmin = {
      username: DEFAULT_ADMIN_USER,
      displayName: 'Administrator',
      role: 'Admin Utama',
      passwordHash: DEFAULT_ADMIN_PASS_HASH,
      isPrimary: true,
      createdAt: new Date().toISOString(),
    };
    const defaultBendahara = {
      username: 'bendahara',
      displayName: 'Bendahara Pengeluaran',
      role: 'Bendahara',
      passwordHash: sha256Hex('bendahara2026'),
      isPrimary: false,
      createdAt: new Date().toISOString(),
    };
    const defaultKasubagTU = {
      username: 'kasubagtu',
      displayName: 'Kasubag TU UPT PPKKP',
      role: 'Kasubag TU',
      passwordHash: sha256Hex('kasubagtu2026'),
      isPrimary: false,
      createdAt: new Date().toISOString(),
    };
    const ensureBendahara = (list) => {
      const seededFlag = 'bangkom_bendahara_seeded_v1';
      if (localStorage.getItem(seededFlag) !== '1') {
        if (!list.some((a) => String(a.role || '').toLowerCase() === 'bendahara' || String(a.username || '').toLowerCase() === 'bendahara')) {
          list.push(defaultBendahara);
        }
        try { localStorage.setItem(seededFlag, '1'); } catch (e) { /* ignore */ }
      }
      const seededKasubagFlag = 'bangkom_kasubag_seeded_v1';
      if (localStorage.getItem(seededKasubagFlag) !== '1') {
        if (!list.some((a) => String(a.role || '').toLowerCase().includes('kasubag') || String(a.username || '').toLowerCase() === 'kasubagtu')) {
          list.push(defaultKasubagTU);
        }
        try { localStorage.setItem(seededKasubagFlag, '1'); } catch (e) { /* ignore */ }
      }
      return list;
    };
    try {
      const raw = localStorage.getItem(AUTH_ACCOUNTS_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length > 0) {
          return ensureBendahara(parsed.map((a) => ({
            username: String(a.username || '').trim(),
            displayName: String(a.displayName || a.username || '').trim(),
            role: String(a.role || 'Admin').trim(),
            passwordHash: String(a.passwordHash || ''),
            isPrimary: Boolean(a.isPrimary || String(a.username).toLowerCase() === DEFAULT_ADMIN_USER),
            createdAt: a.createdAt || new Date().toISOString(),
          })));
        }
      }
      // Migrasi otomatis dari konfigurasi single-admin sebelumnya jika ada
      const legacyRaw = localStorage.getItem(AUTH_CONFIG_KEY);
      if (legacyRaw) {
        const legacy = JSON.parse(legacyRaw);
        if (legacy && legacy.username && legacy.passwordHash) {
          const migrated = ensureBendahara([{
            ...defaultAdmin,
            username: legacy.username,
            passwordHash: legacy.passwordHash,
          }]);
          localStorage.setItem(AUTH_ACCOUNTS_KEY, JSON.stringify(migrated));
          return migrated;
        }
      }
    } catch (e) { /* ignore */ }
    return [defaultAdmin, defaultBendahara, defaultKasubagTU];
  }

  function saveAuthAccounts(list) {
    localStorage.setItem(AUTH_ACCOUNTS_KEY, JSON.stringify(list));
    scheduleCloudPush();
  }

  function loadAuthSession() {
    try {
      const sRaw = sessionStorage.getItem(AUTH_SESSION_KEY);
      if (sRaw) return JSON.parse(sRaw);
      const lRaw = localStorage.getItem(AUTH_SESSION_KEY);
      if (lRaw) return JSON.parse(lRaw);
    } catch (e) { /* ignore */ }
    return null;
  }

  function isAuthenticated() {
    return Boolean(state.session && state.session.username);
  }

  function isAdminRole() {
    const r = String(state.session?.role || '').trim().toLowerCase();
    return r === 'admin utama' || r === 'admin' || r === 'super admin';
  }

  function getSessionLockedSatpel() {
    if (isAdminRole()) return null;
    const r = String(state.session?.role || '').trim().toLowerCase();
    if (r.includes('pemerintahan') && r.includes('teknis')) return 'pemerintahan_teknis';
    if (r.includes('sosial') && r.includes('kultural')) return 'sosial_kultural';
    if (r.includes('hubungan') || r.includes('lembaga')) return 'hubungan_antar_lembaga';
    if (r.includes('strategis')) return 'kompetensi_strategis';
    return null;
  }

  function isSatpelOrAdminRole() {
    if (isAdminRole()) return true;
    const r = String(state.session?.role || '').trim().toLowerCase();
    return (r.includes('pemerintahan') && r.includes('teknis')) || (r.includes('sosial') && r.includes('kultural'));
  }

  function canAddDataInCurrentView() {
    if (!isAuthenticated()) return false;
    if (state.view === 'honor_pelatihan' || state.view === 'persuratan') return false;
    if (state.view === 'jadwal_mingguan') return true;
    return isSatpelOrAdminRole();
  }

  function updateAuthUI() {
    const authed = isAuthenticated();
    const isAdmin = authed && isAdminRole();
    document.body.classList.toggle('readonly-mode', !authed);
    if (el.authStatusWrap) {
      if (authed) {
        const label = state.session.displayName || state.session.username;
        el.authStatusWrap.innerHTML = `
          <div class="auth-badge-wrap">
            <span class="auth-badge-dot"></span>
            ${
              isAdmin
                ? `<button type="button" id="btnOpenAccountsChip" title="Klik untuk kelola / buat akun admin" style="border:0;background:transparent;color:inherit;font-weight:700;font-size:12px;cursor:pointer;padding:0">${esc(label)}</button>`
                : `<span style="font-weight:700;font-size:12px">${esc(label)}</span>`
            }
            <button type="button" class="auth-logout-btn" id="btnLogout" title="Keluar dari akun">Keluar</button>
          </div>`;
        if (isAdmin) {
          document.getElementById('btnOpenAccountsChip')?.addEventListener('click', openAccountsModal);
        }
        document.getElementById('btnLogout')?.addEventListener('click', handleLogout);
      } else {
        el.authStatusWrap.innerHTML = `
          <button type="button" class="btn btn-auth-login" id="btnOpenLogin" title="Masuk untuk menambah atau mengedit data">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="11" width="18" height="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>
            <span class="btn-label-hide-sm">Login</span>
          </button>`;
        document.getElementById('btnOpenLogin')?.addEventListener('click', () => openLoginModal());
      }
    }
    const canDeleteYear = authed && state.years.length > 1 && state.activeYear !== 2026;
    if (el.btnDeleteYear) {
      el.btnDeleteYear.hidden = !canDeleteYear;
      if (canDeleteYear) el.deleteYearMenuLabel.textContent = `Hapus Tahun ${state.activeYear}`;
    }
    const manageAccBtn = document.getElementById('btnManageAccountsMenu');
    if (manageAccBtn) {
      manageAccBtn.hidden = !isAdmin;
    }
    const btnAdd = document.getElementById('btnAdd');
    if (btnAdd) {
      const showAdd = canAddDataInCurrentView();
      btnAdd.hidden = !showAdd;
      btnAdd.style.display = showAdd ? '' : 'none';
    }
    if (window.HonorModule) {
      window.HonorModule.updateBadges();
    }
    if (window.PersuratanModule) {
      window.PersuratanModule.updateBadges();
    }
  }

  function requireAuth(reason, onAllowed) {
    if (isAuthenticated()) {
      return true;
    }
    openLoginModal(reason, onAllowed || null);
    return false;
  }

  function openLoginModal(reason = '', afterLogin = null) {
    el.loginFormError.classList.remove('visible');
    el.loginFormError.textContent = '';
    el.loginReason.textContent =
      reason || 'Masuk sebagai admin untuk menambah, mengedit, atau menghapus data pelatihan.';
    state.pendingAfterLogin = afterLogin;
    el.loginForm.reset();
    el.loginPassword.type = 'password';
    el.loginUsername.value = '';
    el.loginModal.classList.add('open');
    setTimeout(() => el.loginUsername.focus(), 80);
  }

  function closeLoginModal() {
    el.loginModal.classList.remove('open');
    state.pendingAfterLogin = null;
  }

  function handleLoginSubmit(e) {
    e.preventDefault();
    const u = el.loginUsername.value.trim().toLowerCase();
    const p = el.loginPassword.value;
    const pHash = sha256Hex(p);
    const accounts = loadAuthAccounts();
    const matched = accounts.find(
      (a) => a.username.toLowerCase() === u && a.passwordHash === pHash
    );
    if (!matched) {
      el.loginFormError.textContent = 'Username atau password salah. Silakan coba lagi.';
      el.loginFormError.classList.add('visible');
      el.loginPassword.select();
      return;
    }
    const session = {
      username: matched.username,
      displayName: matched.displayName,
      role: matched.role,
      loginAt: new Date().toISOString(),
    };
    state.session = session;
    try {
      sessionStorage.setItem(AUTH_SESSION_KEY, JSON.stringify(session));
      if (el.loginRemember.checked) {
        localStorage.setItem(AUTH_SESSION_KEY, JSON.stringify(session));
      } else {
        localStorage.removeItem(AUTH_SESSION_KEY);
      }
    } catch (err) { /* ignore */ }
    const nextAction = state.pendingAfterLogin;
    closeLoginModal();
    render();
    toast(`Berhasil login sebagai ${matched.displayName} (@${matched.username}).`, 'success');
    if (nextAction) nextAction();
  }

  function handleLogout() {
    state.session = null;
    try {
      sessionStorage.removeItem(AUTH_SESSION_KEY);
      localStorage.removeItem(AUTH_SESSION_KEY);
    } catch (err) { /* ignore */ }
    if (state.view === 'honor_pelatihan') {
      state.view = 'overview';
      if (window.HonorModule) window.HonorModule.clearHash();
    }
    if (state.view === 'persuratan') {
      state.view = 'overview';
      if (window.PersuratanModule) window.PersuratanModule.clearHash();
    }
    render();
    toast('Anda keluar. Dashboard kembali ke mode lihat saja.', 'info');
  }

  function openAccountsModal() {
    if (!requireAuth('Login sebagai admin untuk mengelola atau membuat akun.', openAccountsModal)) return;
    if (!isAdminRole()) {
      toast('Fitur Kelola / Buat Akun hanya tersedia untuk role Admin.', 'warning');
      return;
    }
    el.accountFormError.classList.remove('visible');
    el.accountFormError.textContent = '';
    el.createAccountForm.reset();
    renderAccountList();
    el.accountsModal.classList.add('open');
    setTimeout(() => el.accFullName.focus(), 80);
  }

  function closeAccountsModal() {
    el.accountsModal.classList.remove('open');
  }

  function renderAccountList() {
    const accounts = loadAuthAccounts();
    const curUser = (state.session?.username || '').toLowerCase();
    el.accountListTitle.textContent = `Daftar Akun Terdaftar (${accounts.length})`;
    el.accountList.innerHTML = accounts
      .map((a) => {
        const isCurrent = a.username.toLowerCase() === curUser;
        const canDelete = !a.isPrimary && !isCurrent;
        const initials = (a.displayName || a.username)
          .split(/\s+/)
          .slice(0, 2)
          .map((w) => w[0]?.toUpperCase() || '')
          .join('');
        return `
          <div class="account-row">
            <div class="account-info">
              <div class="account-avatar">${esc(initials || 'A')}</div>
              <div class="account-meta">
                <strong>
                  <span>${esc(a.displayName)}</span>
                  ${a.isPrimary ? '<span class="badge neutral">Utama</span>' : ''}
                  ${isCurrent ? '<span class="badge ok">Sedang Login</span>' : ''}
                </strong>
                <span>@${esc(a.username)} · ${esc(a.role)}</span>
              </div>
            </div>
            ${
              canDelete
                ? `<button type="button" class="btn btn-sm" data-delete-account="${esc(a.username)}" style="color:var(--danger);border-color:var(--danger-border)">Hapus</button>`
                : ''
            }
          </div>`;
      })
      .join('');

    el.accountList.querySelectorAll('[data-delete-account]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const target = btn.dataset.deleteAccount;
        openConfirm(
          `Hapus Akun @${target}?`,
          `Akun "@${target}" tidak akan bisa digunakan lagi untuk login.`,
          () => {
            const updated = loadAuthAccounts().filter(
              (a) => a.username.toLowerCase() !== target.toLowerCase()
            );
            try {
              saveAuthAccounts(updated);
              renderAccountList();
              toast(`Akun @${target} berhasil dihapus.`, 'danger');
            } catch (err) {
              toast('Gagal menyimpan perubahan akun.', 'danger');
            }
          }
        );
      });
    });
  }

  function handleCreateAccountSubmit(e) {
    e.preventDefault();
    const displayName = el.accFullName.value.trim();
    const username = el.accUsername.value.trim().toLowerCase();
    const role = el.accRole.value || 'Admin';
    const pw = el.accPassword.value;
    const pwConf = el.accPasswordConfirm.value;

    const showAccErr = (msg) => {
      el.accountFormError.textContent = msg;
      el.accountFormError.classList.add('visible');
    };

    if (!displayName || !username) {
      showAccErr('Nama lengkap dan username wajib diisi.');
      return;
    }
    if (username.length < 3 || !/^[a-z0-9._-]+$/.test(username)) {
      showAccErr('Username minimal 3 karakter dan hanya boleh huruf, angka, titik, _, atau -.');
      return;
    }
    if (pw.length < 6) {
      showAccErr('Password minimal 6 karakter.');
      return;
    }
    if (pw !== pwConf) {
      showAccErr('Ulangi password tidak cocok.');
      return;
    }

    const accounts = loadAuthAccounts();
    if (accounts.some((a) => a.username.toLowerCase() === username)) {
      showAccErr(`Username "@${username}" sudah dipakai. Gunakan username lain.`);
      return;
    }

    accounts.push({
      username,
      displayName,
      role,
      passwordHash: sha256Hex(pw),
      isPrimary: false,
      createdAt: new Date().toISOString(),
    });

    try {
      saveAuthAccounts(accounts);
    } catch (err) {
      showAccErr('Gagal menyimpan akun baru di browser.');
      return;
    }

    el.accountFormError.classList.remove('visible');
    el.createAccountForm.reset();
    renderAccountList();
    toast(`Akun baru "@${username}" berhasil dibuat.`, 'success');
  }

  function openPasswordModal() {
    if (!requireAuth('Login terlebih dahulu untuk mengubah password.')) return;
    el.passwordFormError.classList.remove('visible');
    el.passwordFormError.textContent = '';
    el.passwordForm.reset();
    el.passwordModal.classList.add('open');
    setTimeout(() => el.oldPassword.focus(), 80);
  }

  function closePasswordModal() {
    el.passwordModal.classList.remove('open');
  }

  function handlePasswordSubmit(e) {
    e.preventDefault();
    const accounts = loadAuthAccounts();
    const curUser = (state.session?.username || DEFAULT_ADMIN_USER).toLowerCase();
    const idx = accounts.findIndex((a) => a.username.toLowerCase() === curUser);
    if (idx === -1) {
      el.passwordFormError.textContent = 'Akun aktif tidak ditemukan.';
      el.passwordFormError.classList.add('visible');
      return;
    }
    const oldP = el.oldPassword.value;
    const newP = el.newPassword.value;
    const confP = el.confirmNewPassword.value;
    if (sha256Hex(oldP) !== accounts[idx].passwordHash) {
      el.passwordFormError.textContent = 'Password lama tidak sesuai.';
      el.passwordFormError.classList.add('visible');
      return;
    }
    if (newP.length < 6) {
      el.passwordFormError.textContent = 'Password baru minimal 6 karakter.';
      el.passwordFormError.classList.add('visible');
      return;
    }
    if (newP !== confP) {
      el.passwordFormError.textContent = 'Ulangi password baru tidak cocok.';
      el.passwordFormError.classList.add('visible');
      return;
    }
    accounts[idx].passwordHash = sha256Hex(newP);
    try {
      saveAuthAccounts(accounts);
    } catch (err) {
      el.passwordFormError.textContent = 'Gagal menyimpan password di browser.';
      el.passwordFormError.classList.add('visible');
      return;
    }
    closePasswordModal();
    toast(`Password untuk @${accounts[idx].username} berhasil diperbarui.`, 'success');
  }

  function getYearRecords(year = state.activeYear) {
    if (!Array.isArray(state.recordsByYear[year])) {
      state.recordsByYear[year] = [];
    }
    return state.recordsByYear[year];
  }

  function getWeeklyRecords(year = state.activeYear) {
    if (!Array.isArray(state.weeklyByYear[year])) {
      state.weeklyByYear[year] = [];
    }
    return state.weeklyByYear[year];
  }

  function normalizeWeeklyRecord(r, fallbackYear = state?.activeYear || 2026) {
    const parsedYear = Number(r.tahun);
    const tahun = Number.isInteger(parsedYear) && parsedYear >= 2000 && parsedYear <= 2100 ? parsedYear : fallbackYear;
    const bulan = Math.min(12, Math.max(1, Number(r.bulan) || inferMonth(r.tanggal)));
    const minggu = Math.min(5, Math.max(1, Number(r.minggu) || 1));
    const satpel = WEEKLY_SATPEL_MAP[r.satpel] ? r.satpel : 'sosial_kultural';
    const pesertaRaw = r.peserta === '' || r.peserta === null || r.peserta === undefined ? null : Math.max(0, Number(r.peserta) || 0);
    return {
      id: String(r.id || genId()),
      tahun,
      satpel,
      bulan,
      minggu,
      namaKegiatan: String(r.namaKegiatan || '').trim(),
      angkatan: String(r.angkatan || '').trim(),
      tanggal: String(r.tanggal || '').trim(),
      waktu: String(r.waktu || '').trim(),
      lokasi: String(r.lokasi || '').trim(),
      peserta: pesertaRaw,
      linkedRecordId: r.linkedRecordId || null,
    };
  }

  function loadWeeklyByYear() {
    const out = {};
    try {
      const raw = localStorage.getItem(WEEKLY_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') {
          Object.keys(parsed).forEach((k) => {
            const yr = Number(k);
            if (Number.isInteger(yr) && yr >= 2000 && yr <= 2100 && Array.isArray(parsed[k])) {
              out[yr] = parsed[k].map((r) => normalizeWeeklyRecord(r, yr));
            }
          });
        }
      }
    } catch (e) {
      console.warn('Gagal membaca jadwal mingguan.', e);
    }
    return out;
  }

  function saveWeeklyRecords() {
    try {
      localStorage.setItem(WEEKLY_STORAGE_KEY, JSON.stringify(state.weeklyByYear));
      scheduleCloudPush();
    } catch (e) { /* ignore */ }
  }

  // DOM References
  const el = {
    sidebar: document.getElementById('sidebar'),
    sidebarBackdrop: document.getElementById('sidebarBackdrop'),
    menuBtn: document.getElementById('menuBtn'),
    pageTitle: document.getElementById('pageTitle'),
    pageSubtitle: document.getElementById('pageSubtitle'),
    printTitle: document.getElementById('printTitle'),
    printSubtitle: document.getElementById('printSubtitle'),
    printDate: document.getElementById('printDate'),
    viewRoot: document.getElementById('viewRoot'),
    storageStatus: document.getElementById('storageStatus'),
    cloudSyncBadge: document.getElementById('cloudSyncBadge'),
    tooltip: document.getElementById('chartTooltip'),
    toastContainer: document.getElementById('toastContainer'),
    dataMenuDropdown: document.getElementById('dataMenuDropdown'),
    importFileInput: document.getElementById('importFileInput'),
    // Nav counts & year UI
    brandYearSub: document.getElementById('brandYearSub'),
    sidebarYearSwitcher: document.getElementById('sidebarYearSwitcher'),
    topbarYearPill: document.getElementById('topbarYearPill'),
    resetMenuLabel: document.getElementById('resetMenuLabel'),
    btnDeleteYear: document.getElementById('btnDeleteYear'),
    deleteYearMenuLabel: document.getElementById('deleteYearMenuLabel'),
    // Year modal
    yearModal: document.getElementById('yearModal'),
    yearForm: document.getElementById('yearForm'),
    fieldNewYear: document.getElementById('fieldNewYear'),
    yearFormError: document.getElementById('yearFormError'),
    navCountAll: document.getElementById('navCountAll'),
    navCountTrainings: document.getElementById('navCountTrainings'),
    navCountPT: document.getElementById('navCountPT'),
    navCountSK: document.getElementById('navCountSK'),
    navCountFail: document.getElementById('navCountFail'),
    navCountWeekly: document.getElementById('navCountWeekly'),
    // Weekly modal
    weeklyModal: document.getElementById('weeklyModal'),
    weeklyModalTitle: document.getElementById('weeklyModalTitle'),
    weeklyForm: document.getElementById('weeklyForm'),
    wFieldId: document.getElementById('wFieldId'),
    wFieldTahun: document.getElementById('wFieldTahun'),
    wFieldSatpel: document.getElementById('wFieldSatpel'),
    wFieldBulan: document.getElementById('wFieldBulan'),
    wFieldMinggu: document.getElementById('wFieldMinggu'),
    wFieldNama: document.getElementById('wFieldNama'),
    wFieldAngkatan: document.getElementById('wFieldAngkatan'),
    wFieldTanggal: document.getElementById('wFieldTanggal'),
    wFieldWaktu: document.getElementById('wFieldWaktu'),
    wFieldLokasi: document.getElementById('wFieldLokasi'),
    wFieldPeserta: document.getElementById('wFieldPeserta'),
    wBtnToggleCalendar: document.getElementById('wBtnToggleCalendar'),
    wCalendarPanel: document.getElementById('wCalendarPanel'),
    wCalStartChip: document.getElementById('wCalStartChip'),
    wCalStartText: document.getElementById('wCalStartText'),
    wCalEndChip: document.getElementById('wCalEndChip'),
    wCalEndText: document.getElementById('wCalEndText'),
    wCalStepHint: document.getElementById('wCalStepHint'),
    wCalPrevMonth: document.getElementById('wCalPrevMonth'),
    wCalNextMonth: document.getElementById('wCalNextMonth'),
    wCalMonthSelect: document.getElementById('wCalMonthSelect'),
    wCalYearSelect: document.getElementById('wCalYearSelect'),
    wCalDaysGrid: document.getElementById('wCalDaysGrid'),
    wCalClearBtn: document.getElementById('wCalClearBtn'),
    wCalTodayBtn: document.getElementById('wCalTodayBtn'),
    wCalDoneBtn: document.getElementById('wCalDoneBtn'),
    weeklyFormError: document.getElementById('weeklyFormError'),
    weeklyActivityList: document.getElementById('weeklyActivityList'),
    // Record modal
    recordModal: document.getElementById('recordModal'),
    recordModalTitle: document.getElementById('recordModalTitle'),
    recordForm: document.getElementById('recordForm'),
    recordFormError: document.getElementById('recordFormError'),
    fieldId: document.getElementById('fieldId'),
    fieldTahun: document.getElementById('fieldTahun'),
    fieldSatpel: document.getElementById('fieldSatpel'),
    fieldTriwulan: document.getElementById('fieldTriwulan'),
    fieldBulan: document.getElementById('fieldBulan'),
    fieldNama: document.getElementById('fieldNama'),
    fieldAngkatan: document.getElementById('fieldAngkatan'),
    fieldJadwal: document.getElementById('fieldJadwal'),
    fieldLokasi: document.getElementById('fieldLokasi'),
    fieldPeserta: document.getElementById('fieldPeserta'),
    fieldLulus: document.getElementById('fieldLulus'),
    fieldTarget: document.getElementById('fieldTarget'),
    fieldKeterangan: document.getElementById('fieldKeterangan'),
    fieldEvaluasi: document.getElementById('fieldEvaluasi'),
    // Calendar picker
    btnToggleCalendar: document.getElementById('btnToggleCalendar'),
    scheduleCalendarPanel: document.getElementById('scheduleCalendarPanel'),
    calStartChip: document.getElementById('calStartChip'),
    calStartText: document.getElementById('calStartText'),
    calEndChip: document.getElementById('calEndChip'),
    calEndText: document.getElementById('calEndText'),
    calStepHint: document.getElementById('calStepHint'),
    calPrevMonth: document.getElementById('calPrevMonth'),
    calNextMonth: document.getElementById('calNextMonth'),
    calMonthSelect: document.getElementById('calMonthSelect'),
    calYearSelect: document.getElementById('calYearSelect'),
    calDaysGrid: document.getElementById('calDaysGrid'),
    calClearBtn: document.getElementById('calClearBtn'),
    calTodayBtn: document.getElementById('calTodayBtn'),
    calDoneBtn: document.getElementById('calDoneBtn'),
    previewTidakLulus: document.getElementById('previewTidakLulus'),
    previewPersentase: document.getElementById('previewPersentase'),
    previewCapaian: document.getElementById('previewCapaian'),
    previewStatus: document.getElementById('previewStatus'),
    trainingNameList: document.getElementById('trainingNameList'),
    // Confirm modal
    confirmModal: document.getElementById('confirmModal'),
    confirmTitle: document.getElementById('confirmTitle'),
    confirmMessage: document.getElementById('confirmMessage'),
    okConfirmModal: document.getElementById('okConfirmModal'),
    annualTargetModal: document.getElementById('annualTargetModal'),
    annualTargetModalTitle: document.getElementById('annualTargetModalTitle'),
    annualTargetYearLabel: document.getElementById('annualTargetYearLabel'),
    annualTargetForm: document.getElementById('annualTargetForm'),
    fieldAnnualTarget: document.getElementById('fieldAnnualTarget'),
    annualTargetFormError: document.getElementById('annualTargetFormError'),
    // Auth UI
    authStatusWrap: document.getElementById('authStatusWrap'),
    loginModal: document.getElementById('loginModal'),
    loginForm: document.getElementById('loginForm'),
    loginReason: document.getElementById('loginReason'),
    loginUsername: document.getElementById('loginUsername'),
    loginPassword: document.getElementById('loginPassword'),
    loginRemember: document.getElementById('loginRemember'),
    loginFormError: document.getElementById('loginFormError'),
    btnToggleLoginEye: document.getElementById('btnToggleLoginEye'),
    passwordModal: document.getElementById('passwordModal'),
    passwordForm: document.getElementById('passwordForm'),
    oldPassword: document.getElementById('oldPassword'),
    newPassword: document.getElementById('newPassword'),
    confirmNewPassword: document.getElementById('confirmNewPassword'),
    passwordFormError: document.getElementById('passwordFormError'),
    // Account management modal
    accountsModal: document.getElementById('accountsModal'),
    createAccountForm: document.getElementById('createAccountForm'),
    accFullName: document.getElementById('accFullName'),
    accUsername: document.getElementById('accUsername'),
    accRole: document.getElementById('accRole'),
    accPassword: document.getElementById('accPassword'),
    accPasswordConfirm: document.getElementById('accPasswordConfirm'),
    accountFormError: document.getElementById('accountFormError'),
    accountListTitle: document.getElementById('accountListTitle'),
    accountList: document.getElementById('accountList'),
  };

  let confirmCallback = null;

  // ==================== HELPERS ====================
  function loadYears(recordsByYear) {
    const set = new Set(DEFAULT_YEARS);
    try {
      const raw = localStorage.getItem(YEARS_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          parsed.forEach((y) => {
            const n = Number(y);
            if (Number.isInteger(n) && n >= 2000 && n <= 2100) set.add(n);
          });
        }
      }
    } catch (e) { /* ignore */ }
    if (recordsByYear && typeof recordsByYear === 'object') {
      Object.keys(recordsByYear).forEach((k) => {
        const n = Number(k);
        if (Number.isInteger(n) && n >= 2000 && n <= 2100) set.add(n);
      });
    }
    return Array.from(set).sort((a, b) => a - b);
  }

  function saveYears() {
    try {
      localStorage.setItem(YEARS_KEY, JSON.stringify(state.years));
      scheduleCloudPush();
    } catch (e) { /* ignore */ }
  }

  function loadActiveYear(availableYears = DEFAULT_YEARS) {
    try {
      const saved = Number(localStorage.getItem(ACTIVE_YEAR_KEY));
      if (availableYears.includes(saved)) return saved;
    } catch (e) { /* ignore */ }
    return availableYears.includes(META.defaultYear) ? META.defaultYear : availableYears[0] || 2026;
  }

  function loadRecordsByYear() {
    const fallback = {
      2026: (window.INITIAL_TRAINING_DATA_BY_YEAR?.[2026] || window.INITIAL_TRAINING_DATA || []).map((r) => normalizeRecord(r, 2026)),
      2027: (window.INITIAL_TRAINING_DATA_BY_YEAR?.[2027] || []).map((r) => normalizeRecord(r, 2027)),
    };
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') {
          const out = { ...fallback };
          Object.keys(parsed).forEach((k) => {
            const yr = Number(k);
            if (Number.isInteger(yr) && yr >= 2000 && yr <= 2100 && Array.isArray(parsed[k])) {
              out[yr] = parsed[k].map((r) => normalizeRecord(r, yr));
            }
          });
          return out;
        }
      }
      // Migrasi otomatis dari penyimpanan lama (khusus 2026) bila ada
      const legacyRaw = localStorage.getItem(LEGACY_STORAGE_KEY);
      if (legacyRaw) {
        const legacy = JSON.parse(legacyRaw);
        if (Array.isArray(legacy) && legacy.length > 0) {
          return {
            2026: legacy.map((r) => normalizeRecord(r, 2026)),
            2027: [],
          };
        }
      }
    } catch (e) {
      console.warn('Gagal membaca localStorage, memakai data awal.', e);
    }
    return fallback;
  }

  function saveRecords() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state.recordsByYear));
      const now = new Date();
      const timeStr = now.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
      const activeCount = getYearRecords().length;
      el.storageStatus.textContent = `TA ${state.activeYear} disimpan ${timeStr} (${activeCount} angkatan)`;
      scheduleCloudPush();
    } catch (e) {
      el.storageStatus.textContent = 'Gagal menyimpan lokal';
    }
  }

  // ==================== FIREBASE REAL-TIME CLOUD SYNC ====================
  let cloudDocRef = null;
  let cloudPushTimer = null;
  let isApplyingRemote = false;
  let cloudReady = false;

  function setCloudBadge(mode, label, title = '') {
    if (!el.cloudSyncBadge) return;
    el.cloudSyncBadge.className = `sync-pill ${mode}`;
    el.cloudSyncBadge.textContent = label;
    el.cloudSyncBadge.title = title || label;
  }

  function loadAnnualTargets() {
    const defaults = { 2026: 2628 };
    try {
      const raw = localStorage.getItem(ANNUAL_TARGETS_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') {
          const out = { ...defaults };
          Object.keys(parsed).forEach((k) => {
            const yr = Number(k);
            const val = Math.max(0, Math.round(Number(parsed[k]) || 0));
            if (Number.isInteger(yr) && yr >= 2000 && yr <= 2100) out[yr] = val;
          });
          return out;
        }
      }
    } catch (e) { /* ignore */ }
    return defaults;
  }

  function getAnnualTarget(year = state.activeYear) {
    const val = Number(state.annualTargetsByYear?.[year]);
    return val > 0 ? val : 0;
  }

  function isUnfilteredFullYearView() {
    if (state.view === 'overview') return true;
    return (
      ['all', 'grouped'].includes(state.view) &&
      state.search.trim() === '' &&
      state.filterSatpel === 'all' &&
      state.filterTriwulan === 'all' &&
      state.filterBulan === 'all' &&
      state.filterStatus === 'all' &&
      state.filterEval === 'all'
    );
  }

  function getFooterTarget(stats) {
    const annualTarget = getAnnualTarget(state.activeYear);
    if (isUnfilteredFullYearView() && annualTarget > 0) {
      return {
        target: annualTarget,
        pct: fmtPct(stats.peserta, annualTarget, 2),
      };
    }
    return {
      target: stats.targetTahunan,
      pct: stats.targetTahunan > 0 ? fmtPct(stats.peserta, stats.targetTahunan, 2) : '-',
    };
  }

  function saveAnnualTargets() {
    try {
      localStorage.setItem(ANNUAL_TARGETS_KEY, JSON.stringify(state.annualTargetsByYear));
      scheduleCloudPush();
    } catch (e) { /* ignore */ }
  }

  function openAnnualTargetModal() {
    const y = state.activeYear;
    if (!requireAuth(`Login sebagai admin untuk mengatur target tahunan ${y}.`, openAnnualTargetModal)) return;
    el.annualTargetFormError.classList.remove('visible');
    el.annualTargetFormError.textContent = '';
    el.annualTargetModalTitle.textContent = `Atur Target Tahunan (${y})`;
    el.annualTargetYearLabel.textContent = String(y);
    const cur = getAnnualTarget(y);
    el.fieldAnnualTarget.value = cur > 0 ? String(cur) : '';
    el.annualTargetModal.classList.add('open');
    setTimeout(() => {
      el.fieldAnnualTarget.focus();
      el.fieldAnnualTarget.select();
    }, 80);
  }

  function closeAnnualTargetModal() {
    el.annualTargetModal.classList.remove('open');
  }

  function handleAnnualTargetSubmit(e) {
    e.preventDefault();
    const val = Number(el.fieldAnnualTarget.value);
    if (!Number.isInteger(val) || val < 0) {
      el.annualTargetFormError.textContent = 'Target harus bilangan bulat 0 atau lebih.';
      el.annualTargetFormError.classList.add('visible');
      return;
    }
    state.annualTargetsByYear[state.activeYear] = val;
    saveAnnualTargets();
    closeAnnualTargetModal();
    render();
    toast(`Target Tahunan ${state.activeYear} disimpan (${fmtNum(val)} peserta).`, 'success');
  }

  function buildCloudPayload() {
    return {
      years: state.years.slice(),
      recordsByYear: state.recordsByYear,
      weeklyByYear: state.weeklyByYear,
      annualTargetsByYear: state.annualTargetsByYear,
      accounts: loadAuthAccounts(),
      honorData: window.HonorModule ? window.HonorModule.getExportData() : null,
      persuratanData: window.PersuratanModule ? window.PersuratanModule.getExportData() : null,
      updatedAt: new Date().toISOString(),
      updatedBy: state.session?.username || 'system',
    };
  }

  function scheduleCloudPush() {
    if (isApplyingRemote || !cloudDocRef || !cloudReady) return;
    clearTimeout(cloudPushTimer);
    cloudPushTimer = setTimeout(() => {
      pushCloudState();
    }, 150);
  }

  function pushCloudState() {
    if (!cloudDocRef) return;
    setCloudBadge('connecting', 'Menyimpan...', 'Mengirim perubahan ke server cloud');
    const payload = buildCloudPayload();
    cloudDocRef
      .set(payload)
      .then(() => {
        const timeStr = new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
        setCloudBadge('online', 'Real-Time', `Tersinkron ke Firebase Cloud pukul ${timeStr}`);
      })
      .catch((err) => {
        console.warn('Cloud push gagal:', err);
        setCloudBadge('offline', 'Lokal Only', `Gagal sinkron ke Cloud: ${err.message}`);
      });
  }

  function applyRemoteState(data) {
    if (!data || typeof data !== 'object') return;
    isApplyingRemote = true;
    try {
      if (Array.isArray(data.years) && data.years.length > 0) {
        const validYears = data.years
          .map(Number)
          .filter((n) => Number.isInteger(n) && n >= 2000 && n <= 2100);
        if (validYears.length > 0) {
          state.years = Array.from(new Set(validYears)).sort((a, b) => a - b);
          localStorage.setItem(YEARS_KEY, JSON.stringify(state.years));
          if (!state.years.includes(state.activeYear)) {
            state.activeYear = state.years[0];
          }
        }
      }

      if (data.recordsByYear && typeof data.recordsByYear === 'object') {
        const nextRecords = {};
        state.years.forEach((yr) => {
          const arr = data.recordsByYear[yr] || data.recordsByYear[String(yr)];
          nextRecords[yr] = Array.isArray(arr) ? arr.map((r) => normalizeRecord(r, yr)) : [];
        });
        state.recordsByYear = nextRecords;
        localStorage.setItem(STORAGE_KEY, JSON.stringify(state.recordsByYear));
      }

      if (data.weeklyByYear && typeof data.weeklyByYear === 'object') {
        const nextWeekly = {};
        state.years.forEach((yr) => {
          const arr = data.weeklyByYear[yr] || data.weeklyByYear[String(yr)];
          nextWeekly[yr] = Array.isArray(arr) ? arr.map((r) => normalizeWeeklyRecord(r, yr)) : [];
        });
        state.weeklyByYear = nextWeekly;
        localStorage.setItem(WEEKLY_STORAGE_KEY, JSON.stringify(state.weeklyByYear));
      }

      if (data.annualTargetsByYear && typeof data.annualTargetsByYear === 'object') {
        const nextTargets = { 2026: 2628 };
        Object.keys(data.annualTargetsByYear).forEach((k) => {
          const yr = Number(k);
          if (Number.isInteger(yr) && yr >= 2000 && yr <= 2100) {
            nextTargets[yr] = Math.max(0, Math.round(Number(data.annualTargetsByYear[k]) || 0));
          }
        });
        state.annualTargetsByYear = nextTargets;
        localStorage.setItem(ANNUAL_TARGETS_KEY, JSON.stringify(state.annualTargetsByYear));
      }

      if (Array.isArray(data.accounts) && data.accounts.length > 0) {
        localStorage.setItem(AUTH_ACCOUNTS_KEY, JSON.stringify(data.accounts));
        if (el.accountsModal?.classList.contains('open')) {
          renderAccountList();
        }
      }

      if (data.honorData && window.HonorModule) {
        window.HonorModule.applyRemoteData(data.honorData);
      }

      if (data.persuratanData && window.PersuratanModule) {
        window.PersuratanModule.applyRemoteData(data.persuratanData);
      }

      populateCalendarSelects();
      render();
    } finally {
      isApplyingRemote = false;
    }
  }

  function initCloudSync() {
    if (typeof window.firebase === 'undefined' || !window.firebase.firestore) {
      setCloudBadge('offline', 'Offline', 'SDK Firebase tidak termuat (mode lokal)');
      return;
    }
    try {
      const app = window.firebase.apps.length
        ? window.firebase.app()
        : window.firebase.initializeApp(FIREBASE_CONFIG);
      const db = app.firestore();
      cloudDocRef = db.collection('bangkom_jppc').doc('shared_state');

      setCloudBadge('connecting', 'Menyambungkan...', 'Menghubungkan ke Firebase Firestore');
      cloudDocRef.onSnapshot(
        (doc) => {
          cloudReady = true;
          if (!doc.exists) {
            // Seed awal ke Firestore dari data lokal saat ini
            pushCloudState();
            return;
          }
          const data = doc.data();
          const timeStr = new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
          setCloudBadge('online', 'Real-Time', `Terhubung Real-Time (update ${timeStr})`);
          if (!doc.metadata.hasPendingWrites) {
            applyRemoteState(data);
          }
        },
        (err) => {
          cloudReady = false;
          console.warn('Firestore snapshot error:', err);
          setCloudBadge('offline', 'Cloud Nonaktif', `Periksa Firestore / Rules: ${err.message}`);
        }
      );
    } catch (err) {
      console.warn('Inisialisasi Firebase gagal:', err);
      setCloudBadge('offline', 'Lokal Only', err.message);
    }
  }

  function normalizeRecord(r, fallbackYear = state?.activeYear || 2026) {
    const peserta = Math.max(0, Number(r.peserta) || 0);
    const lulus = Math.min(peserta, Math.max(0, Number(r.lulus) || 0));
    const parsedYear = Number(r.tahun);
    const validParsed = Number.isInteger(parsedYear) && parsedYear >= 2000 && parsedYear <= 2100;
    const tahun = validParsed ? parsedYear : fallbackYear;
    const rawTarget = Math.max(0, Math.round(Number(r.targetTahunan) || 0));
    const targetTahunan = rawTarget > 0 ? rawTarget : (tahun === 2026 ? 30 : 0);
    const bulan = Math.min(12, Math.max(1, Number(r.bulan) || inferMonth(r.jadwal)));
    const parsedTw = Number(r.triwulan);
    const triwulan = parsedTw >= 1 && parsedTw <= 4 ? parsedTw : quarterOfMonth(bulan);
    return {
      id: String(r.id || genId()),
      tahun,
      satpel: r.satpel === 'sosial_kultural' ? 'sosial_kultural' : 'pemerintahan_teknis',
      no: Number(r.no) || 0,
      namaPelatihan: String(r.namaPelatihan || '').trim(),
      angkatan: String(r.angkatan ?? '').trim(),
      jadwal: String(r.jadwal || '').trim(),
      lokasi: String(r.lokasi || '').trim(),
      bulan,
      triwulan,
      peserta,
      lulus,
      targetTahunan,
      keterangan: String(r.keterangan || '').trim(),
      sudahEvaluasi: Boolean(r.sudahEvaluasi),
    };
  }

  function setActiveYear(year) {
    const target = Number(year);
    if (!state.years.includes(target) || target === state.activeYear) return;
    state.activeYear = target;
    try {
      localStorage.setItem(ACTIVE_YEAR_KEY, String(target));
    } catch (e) { /* ignore */ }
    state.expandedGroups.clear();
    state.sortKey = 'default';
    state.sortDir = 'asc';
    if (state.view === 'honor_pelatihan' && window.HonorModule) {
      window.HonorModule.openHome();
    }
    render();
    toast(`Beralih ke data Tahun ${target}.`, 'info');
  }

  function renderYearSwitchers() {
    el.sidebarYearSwitcher.innerHTML = state.years
      .map((yr) => {
        const active = yr === state.activeYear;
        const cnt = getYearRecords(yr).length;
        return `<button type="button" class="year-btn ${active ? 'active' : ''}" data-year="${yr}" role="tab" aria-selected="${active}">
          <span class="year-num">${yr}</span>
          <span class="year-count">${fmtNum(cnt)} angk.</span>
        </button>`;
      })
      .join('');

    el.topbarYearPill.innerHTML = state.years
      .map((yr) => {
        const active = yr === state.activeYear;
        return `<button type="button" class="topbar-year-btn ${active ? 'active' : ''}" data-year="${yr}">${yr}</button>`;
      })
      .join('');

    document.querySelectorAll('.year-btn[data-year], .topbar-year-btn[data-year]').forEach((btn) => {
      btn.addEventListener('click', () => {
        setActiveYear(btn.dataset.year);
        el.sidebar.classList.remove('open');
        el.sidebarBackdrop.classList.remove('open');
      });
    });

    // Sync Tahun dropdown inside Add/Edit modal
    const prevVal = el.fieldTahun.value;
    el.fieldTahun.innerHTML = state.years
      .map((yr) => `<option value="${yr}">${yr}</option>`)
      .join('');
    el.fieldTahun.value = state.years.includes(Number(prevVal)) ? prevVal : String(state.activeYear);

    // Show/hide delete year menu item for non-2026 years when >1 year exists & logged in
    const canDeleteYear = isAuthenticated() && state.years.length > 1 && state.activeYear !== 2026;
    el.btnDeleteYear.hidden = !canDeleteYear;
    if (canDeleteYear) {
      el.deleteYearMenuLabel.textContent = `Hapus Tahun ${state.activeYear}`;
    }
  }

  function openYearModal() {
    if (!requireAuth('Login sebagai admin untuk menambahkan tahun anggaran baru.', openYearModal)) return;
    el.yearFormError.classList.remove('visible');
    el.yearFormError.textContent = '';
    const maxYear = Math.max(...state.years, 2026);
    el.fieldNewYear.value = String(maxYear + 1);
    el.yearModal.classList.add('open');
    setTimeout(() => {
      el.fieldNewYear.focus();
      el.fieldNewYear.select();
    }, 80);
  }

  function closeYearModal() {
    el.yearModal.classList.remove('open');
  }

  function handleYearSubmit(e) {
    e.preventDefault();
    const yr = Number(el.fieldNewYear.value);
    if (!Number.isInteger(yr) || yr < 2000 || yr > 2100) {
      el.yearFormError.textContent = 'Masukkan tahun yang valid (antara 2000 sampai 2100).';
      el.yearFormError.classList.add('visible');
      return;
    }
    if (state.years.includes(yr)) {
      el.yearFormError.textContent = `Tahun ${yr} sudah ada. Silakan pilih di menu Tahun Anggaran atau masukkan tahun lain.`;
      el.yearFormError.classList.add('visible');
      return;
    }

    state.years.push(yr);
    state.years.sort((a, b) => a - b);
    state.recordsByYear[yr] = [];
    state.activeYear = yr;
    saveYears();
    saveRecords();
    try { localStorage.setItem(ACTIVE_YEAR_KEY, String(yr)); } catch (err) { /* ignore */ }
    populateCalendarSelects();
    closeYearModal();
    render();
    toast(`Tahun ${yr} berhasil ditambahkan dan siap diisi!`, 'success');
  }

  function promptDeleteActiveYear() {
    if (!requireAuth('Login sebagai admin untuk menghapus tahun anggaran.', promptDeleteActiveYear)) return;
    const yr = state.activeYear;
    if (yr === 2026 || state.years.length <= 1) return;
    const count = getYearRecords(yr).length;
    openConfirm(
      `Hapus Tahun ${yr}?`,
      count > 0
        ? `Tahun ${yr} memiliki ${fmtNum(count)} data angkatan. Menghapus tahun ini akan menghapus seluruh data Tahun ${yr}. Tahun lain tidak berubah.`
        : `Hapus menu Tahun ${yr} yang masih kosong?`,
      () => {
        state.years = state.years.filter((y) => y !== yr);
        delete state.recordsByYear[yr];
        state.activeYear = state.years[state.years.length - 1];
        saveYears();
        saveRecords();
        try { localStorage.setItem(ACTIVE_YEAR_KEY, String(state.activeYear)); } catch (err) { /* ignore */ }
        render();
        toast(`Tahun ${yr} telah dihapus.`, 'danger');
      }
    );
  }

  function genId() {
    return 'rec-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 7);
  }

  function inferMonth(jadwal) {
    const s = String(jadwal || '').toLowerCase();
    const map = [
      ['jan', 1], ['feb', 2], ['mar', 3], ['apr', 4], ['mei', 5], ['may', 5],
      ['jun', 6], ['jul', 7], ['agu', 8], ['ags', 8], ['aug', 8], ['sep', 9],
      ['okt', 10], ['oct', 10], ['nov', 11], ['des', 12], ['dec', 12],
    ];
    for (const [k, v] of map) {
      if (s.includes(k)) return v;
    }
    return 1;
  }

  function esc(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function fmtNum(n) {
    return new Intl.NumberFormat('id-ID').format(Math.round(n || 0));
  }

  function fmtPct(lulus, peserta, digits = 2) {
    if (!peserta) return '0%';
    const val = (lulus / peserta) * 100;
    if (Math.abs(val - 100) < 1e-9) return '100%';
    if (Math.abs(val - Math.round(val)) < 1e-9) return `${Math.round(val)}%`;
    return `${val.toFixed(digits).replace('.', ',')}%`;
  }

  function pctValue(lulus, peserta) {
    return peserta > 0 ? (lulus / peserta) * 100 : 0;
  }

  function pctColor(pct) {
    if (pct >= 99.99) return 'var(--success)';
    if (pct >= 95) return 'var(--warning)';
    return 'var(--danger)';
  }

  function pctBadgeClass(pct) {
    if (pct >= 99.99) return 'ok';
    if (pct >= 95) return 'warn';
    return 'fail';
  }

  function computeStats(rows) {
    const uniqueTrainings = new Set(rows.map((r) => `${r.satpel}::${r.namaPelatihan.toLowerCase()}`)).size;
    let peserta = 0;
    let lulus = 0;
    let targetTahunan = 0;
    let evaluasi = 0;
    let adaTidakLulus = 0;
    for (const r of rows) {
      peserta += r.peserta;
      lulus += r.lulus;
      targetTahunan += r.targetTahunan || 0;
      if (r.sudahEvaluasi) evaluasi++;
      if (r.peserta - r.lulus > 0) adaTidakLulus++;
    }
    const tidakLulus = peserta - lulus;
    const pct = pctValue(lulus, peserta);
    const capaianPct = targetTahunan > 0 ? (peserta / targetTahunan) * 100 : 0;
    return {
      trainings: uniqueTrainings,
      angkatan: rows.length,
      peserta,
      lulus,
      tidakLulus,
      targetTahunan,
      capaianPct,
      pct,
      evaluasi,
      adaTidakLulus,
    };
  }

  function groupByTraining(rows) {
    const map = new Map();
    for (const r of rows) {
      const key = `${r.satpel}::${r.namaPelatihan.toLowerCase()}`;
      if (!map.has(key)) {
        map.set(key, {
          key,
          satpel: r.satpel,
          namaPelatihan: r.namaPelatihan,
          items: [],
          peserta: 0,
          lulus: 0,
          targetTahunan: 0,
          evaluasiCount: 0,
        });
      }
      const g = map.get(key);
      g.items.push(r);
      g.peserta += r.peserta;
      g.lulus += r.lulus;
      g.targetTahunan += r.targetTahunan || 0;
      if (r.sudahEvaluasi) g.evaluasiCount++;
    }
    const arr = Array.from(map.values()).map((g) => ({
      ...g,
      angkatanCount: g.items.length,
      tidakLulus: g.peserta - g.lulus,
      pct: pctValue(g.lulus, g.peserta),
      capaianPct: g.targetTahunan > 0 ? (g.peserta / g.targetTahunan) * 100 : 0,
      firstMonth: Math.min(...g.items.map((x) => x.bulan)),
    }));
    return arr;
  }

  function getFilteredRecords() {
    let rows = getYearRecords().slice();

    // View-level scope
    if (state.view === 'pemerintahan_teknis') {
      rows = rows.filter((r) => r.satpel === 'pemerintahan_teknis');
    } else if (state.view === 'sosial_kultural') {
      rows = rows.filter((r) => r.satpel === 'sosial_kultural');
    } else if (state.view === 'tidak_lulus') {
      rows = rows.filter((r) => r.peserta - r.lulus > 0);
    }

    // Toolbar filters
    if (['overview', 'all', 'grouped', 'tidak_lulus'].includes(state.view) && state.filterSatpel !== 'all') {
      rows = rows.filter((r) => r.satpel === state.filterSatpel);
    }
    if (state.filterTriwulan !== 'all') {
      const tw = Number(state.filterTriwulan);
      rows = rows.filter((r) => (r.triwulan || quarterOfMonth(r.bulan)) === tw);
    }
    if (state.filterBulan !== 'all') {
      const b = Number(state.filterBulan);
      rows = rows.filter((r) => r.bulan === b);
    }
    if (state.view !== 'tidak_lulus') {
      if (state.filterStatus === 'lulus_penuh') {
        rows = rows.filter((r) => r.peserta - r.lulus === 0);
      } else if (state.filterStatus === 'ada_tidak_lulus') {
        rows = rows.filter((r) => r.peserta - r.lulus > 0);
      }
    }
    if (state.filterEval === 'sudah') {
      rows = rows.filter((r) => r.sudahEvaluasi);
    } else if (state.filterEval === 'belum') {
      rows = rows.filter((r) => !r.sudahEvaluasi);
    }

    const q = state.search.trim().toLowerCase();
    if (q) {
      rows = rows.filter(
        (r) =>
          r.namaPelatihan.toLowerCase().includes(q) ||
          r.angkatan.toLowerCase().includes(q) ||
          r.jadwal.toLowerCase().includes(q) ||
          r.keterangan.toLowerCase().includes(q) ||
          SATPEL_MAP[r.satpel].name.toLowerCase().includes(q) ||
          MONTH_MAP[r.bulan].name.toLowerCase().includes(q) ||
          QUARTER_MAP[r.triwulan || quarterOfMonth(r.bulan)].short.toLowerCase().includes(q) ||
          QUARTER_MAP[r.triwulan || quarterOfMonth(r.bulan)].label.toLowerCase().includes(q)
      );
    }

    // Sort
    if (state.sortKey !== 'default') {
      const dir = state.sortDir === 'desc' ? -1 : 1;
      rows.sort((a, b) => {
        let va, vb;
        switch (state.sortKey) {
          case 'nama':
            return a.namaPelatihan.localeCompare(b.namaPelatihan, 'id') * dir;
          case 'angkatan':
            return ((parseFloat(a.angkatan) || 0) - (parseFloat(b.angkatan) || 0)) * dir;
          case 'bulan':
            return (a.bulan - b.bulan) * dir;
          case 'peserta':
            return (a.peserta - b.peserta) * dir;
          case 'lulus':
            return (a.lulus - b.lulus) * dir;
          case 'tidakLulus':
            return ((a.peserta - a.lulus) - (b.peserta - b.lulus)) * dir;
          case 'pct':
            return (pctValue(a.lulus, a.peserta) - pctValue(b.lulus, b.peserta)) * dir;
          case 'target':
            return ((a.targetTahunan || 0) - (b.targetTahunan || 0)) * dir;
          case 'capaian': {
            const ca = a.targetTahunan > 0 ? a.peserta / a.targetTahunan : -1;
            const cb = b.targetTahunan > 0 ? b.peserta / b.targetTahunan : -1;
            return (ca - cb) * dir;
          }
          case 'satpel':
            return a.satpel.localeCompare(b.satpel) * dir;
          default:
            return 0;
        }
      });
    } else if (state.view === 'tidak_lulus') {
      rows.sort((a, b) => (b.peserta - b.lulus) - (a.peserta - a.lulus) || pctValue(a.lulus, a.peserta) - pctValue(b.lulus, b.peserta));
    }

    return rows;
  }

  function updateNavCounts() {
    const activeRows = getYearRecords();
    const pt = activeRows.filter((r) => r.satpel === 'pemerintahan_teknis');
    const sk = activeRows.filter((r) => r.satpel === 'sosial_kultural');
    const allStats = computeStats(activeRows);
    el.brandYearSub.textContent = `Rekap Pelatihan ASN ${state.activeYear}`;
    el.resetMenuLabel.textContent =
      state.activeYear === 2026
        ? 'Reset Data Tahun 2026 (Excel)'
        : `Kosongkan Data Tahun ${state.activeYear}`;
    el.navCountAll.textContent = fmtNum(activeRows.length);
    el.navCountTrainings.textContent = fmtNum(allStats.trainings);
    el.navCountPT.textContent = fmtNum(pt.length);
    el.navCountSK.textContent = fmtNum(sk.length);
    el.navCountFail.textContent = fmtNum(allStats.tidakLulus);
    if (el.navCountWeekly) el.navCountWeekly.textContent = fmtNum(getWeeklyRecords().length);
    renderYearSwitchers();
  }

  function updateHeader() {
    const y = state.activeYear;
    const headers = {
      overview: {
        title: `Ringkasan & Grafik (${y})`,
        sub: `Perbandingan 2 Satuan Pelaksana & Statistik Kelulusan ASN Tahun ${y}`,
        printT: `REKAPITULASI PESERTA PELATIHAN PENGEMBANGAN KOMPETENSI ASN ${y}`,
        printS: 'Gabungan Satpel Pemerintahan & Teknis serta Sosial Kultural',
      },
      all: {
        title: `Semua Data — Tahun ${y}`,
        sub: `Data lengkap seluruh angkatan dari 2 Satpel Tahun ${y}`,
        printT: `REKAP KESELURUHAN DATA PESERTA PELATIHAN ASN TAHUN ${y}`,
        printS: 'Satpel Pemerintahan dan Teknis & Satpel Sosial Kultural',
      },
      grouped: {
        title: `Rekap per Jenis Pelatihan (${y})`,
        sub: 'Ringkasan terkelompok per nama pelatihan (klik baris untuk membuka rincian angkatan)',
        printT: `REKAP DATA PESERTA PER JENIS PELATIHAN TAHUN ${y}`,
        printS: 'Gabungan 2 Satuan Pelaksana',
      },
      pemerintahan_teknis: {
        title: `Pemerintahan & Teknis (${y})`,
        sub: `Satuan Pelaksana Pengembangan Kompetensi Pemerintahan dan Teknis · TA ${y}`,
        printT: `REKAP DATA PESERTA PELATIHAN PEMERINTAHAN DAN TEKNIS TAHUN ${y}`,
        printS: 'Satuan Pelaksana Pemerintahan dan Teknis',
      },
      sosial_kultural: {
        title: `Sosial Kultural (${y})`,
        sub: `Satuan Pelaksana Pengembangan Kompetensi Sosial Kultural · TA ${y}`,
        printT: `REKAP DATA PESERTA PELATIHAN SOSIAL KULTURAL TAHUN ${y}`,
        printS: 'Satuan Pelaksana Sosial Kultural',
      },
      tidak_lulus: {
        title: `Peserta Tidak Lulus (${y})`,
        sub: `Daftar angkatan Tahun ${y} yang memiliki peserta tidak lulus beserta alasan/keterangan`,
        printT: `LAPORAN KETIDAKLULUSAN PESERTA PELATIHAN ASN TAHUN ${y}`,
        printS: 'Daftar Angkatan dengan Peserta Tidak Lulus / Mengundurkan Diri',
      },
      jadwal_mingguan: {
        title: `Jadwal Kegiatan Mingguan UPT (${y})`,
        sub: `UPT. Pusat Pengembangan Kompetensi dan Kebijakan Publik · BPSDM Provinsi DKI Jakarta`,
        printT: `JADWAL KEGIATAN UPT. PUSAT PENGEMBANGAN KOMPETENSI DAN KEBIJAKAN PUBLIK`,
        printS: `BPSDM PROVINSI DKI JAKARTA · TAHUN ${y}`,
      },
      honor_pelatihan: {
        title: `Administrasi Anggaran Bangkom`,
        sub: `Pengelolaan Honor Narasumber, PPh Pasal 21, Mamin, Verifikasi Dokumen & Bukti Transfer`,
        printT: `ADMINISTRASI HONOR PELATIHAN — JPPC BPSDM`,
        printS: `Satpel Pemerintahan & Teknis · Satpel Sosial Kultural · Bendahara`,
      },
      persuratan: {
        title: `Administrasi Persuratan`,
        sub: `Pengajuan Surat Satuan Pelaksana & Pemeriksaan oleh Kasubag TU UPT PPKKP`,
        printT: `ADMINISTRASI PERSURATAN — UPT PPKKP BPSDM`,
        printS: `Pengajuan Surat Satuan Pelaksana & Verifikasi Kasubag TU`,
      },
    };
    const h = headers[state.view] || headers.overview;
    el.pageTitle.textContent = h.title;
    el.pageSubtitle.textContent = h.sub;
    el.printTitle.textContent = h.printT;
    el.printSubtitle.textContent = h.printS;
    el.printDate.textContent = `Dicetak pada ${new Date().toLocaleDateString('id-ID', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    })}`;

    document.querySelectorAll('.nav-item[data-view]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.view === state.view);
    });
  }

  // ==================== TOOLTIP ====================
  function showTooltip(evt, html) {
    el.tooltip.innerHTML = html;
    el.tooltip.classList.add('visible');
    moveTooltip(evt);
  }

  function moveTooltip(evt) {
    const pad = 14;
    let x = evt.clientX + pad;
    let y = evt.clientY + pad;
    const rect = el.tooltip.getBoundingClientRect();
    if (x + rect.width > window.innerWidth - 10) x = evt.clientX - rect.width - pad;
    if (y + rect.height > window.innerHeight - 10) y = evt.clientY - rect.height - pad;
    el.tooltip.style.left = `${x}px`;
    el.tooltip.style.top = `${y}px`;
  }

  function hideTooltip() {
    el.tooltip.classList.remove('visible');
  }

  function toast(message, type = 'info', undoAction = null) {
    const div = document.createElement('div');
    div.className = `toast ${type}`;
    const span = document.createElement('span');
    span.textContent = message;
    div.appendChild(span);
    if (undoAction) {
      const btn = document.createElement('button');
      btn.textContent = 'Urungkan';
      btn.addEventListener('click', () => {
        undoAction();
        div.remove();
      });
      div.appendChild(btn);
    }
    el.toastContainer.appendChild(div);
    setTimeout(() => {
      div.style.opacity = '0';
      div.style.transform = 'translateY(8px)';
      div.style.transition = 'all 0.2s ease';
      setTimeout(() => div.remove(), 220);
    }, undoAction ? 6000 : 3200);
  }

  // ==================== RENDERERS ====================
  function render() {
    updateAuthUI();
    updateNavCounts();
    updateHeader();
    refreshTrainingDatalist();

    if (state.view === 'honor_pelatihan') {
      if (!isAuthenticated()) {
        state.view = 'overview';
        if (window.HonorModule) window.HonorModule.clearHash();
        updateHeader();
        renderOverview();
        openLoginModal('Silakan login terlebih dahulu untuk mengakses Administrasi Anggaran Bangkom.', () => {
          state.view = 'honor_pelatihan';
          render();
        });
        return;
      }
      if (window.HonorModule) {
        window.HonorModule.renderPage(el.viewRoot);
      }
      return;
    }

    if (state.view === 'persuratan') {
      if (!isAuthenticated()) {
        state.view = 'overview';
        if (window.PersuratanModule) window.PersuratanModule.clearHash();
        updateHeader();
        renderOverview();
        openLoginModal('Silakan login terlebih dahulu untuk mengakses Administrasi Persuratan.', () => {
          state.view = 'persuratan';
          render();
        });
        return;
      }
      if (window.PersuratanModule) {
        window.PersuratanModule.renderPage(el.viewRoot);
      }
      return;
    }

    if (state.view === 'overview') {
      renderOverview();
    } else if (state.view === 'jadwal_mingguan') {
      renderWeeklyPage();
    } else if (state.view === 'grouped') {
      state.tableMode = 'pelatihan';
      renderDataPage();
    } else {
      renderDataPage();
    }
  }

  function renderKpiStrip(stats, showSatpelSub = false) {
    const activeRows = getYearRecords();
    const ptStats = computeStats(activeRows.filter((r) => r.satpel === 'pemerintahan_teknis'));
    const skStats = computeStats(activeRows.filter((r) => r.satpel === 'sosial_kultural'));
    const subPeserta = showSatpelSub
      ? `Pem & Teknis: ${fmtNum(ptStats.peserta)} · Soskul: ${fmtNum(skStats.peserta)}`
      : `${fmtNum(stats.evaluasi)}/${fmtNum(stats.angkatan)} angkatan sudah evaluasi`;
    const failPct = stats.peserta > 0 ? ((stats.tidakLulus / stats.peserta) * 100).toFixed(2).replace('.', ',') + '%' : '0%';
    return `
      <section class="kpi-grid">
        <div class="kpi-card">
          <div class="kpi-top">
            <span class="kpi-label">Jenis Pelatihan</span>
            <div class="kpi-icon navy">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/></svg>
            </div>
          </div>
          <div class="kpi-value tabular">${fmtNum(stats.trainings)}</div>
          <div class="kpi-foot">${fmtNum(stats.angkatan)} total angkatan</div>
        </div>

        <div class="kpi-card">
          <div class="kpi-top">
            <span class="kpi-label">Total Peserta</span>
            <div class="kpi-icon blue">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>
            </div>
          </div>
          <div class="kpi-value tabular">${fmtNum(stats.peserta)}</div>
          <div class="kpi-foot">${subPeserta}</div>
        </div>

        <div class="kpi-card">
          <div class="kpi-top">
            <span class="kpi-label">Peserta Lulus</span>
            <div class="kpi-icon green">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg>
            </div>
          </div>
          <div class="kpi-value green tabular">${fmtNum(stats.lulus)}</div>
          <div class="kpi-foot">dari ${fmtNum(stats.peserta)} peserta</div>
        </div>

        <div class="kpi-card">
          <div class="kpi-top">
            <span class="kpi-label">Tidak Lulus</span>
            <div class="kpi-icon red">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><line x1="15" y1="9" x2="9" y2="15"/><line x1="9" y1="9" x2="15" y2="15"/></svg>
            </div>
          </div>
          <div class="kpi-value red tabular">${fmtNum(stats.tidakLulus)}</div>
          <div class="kpi-foot">${failPct} · pada ${fmtNum(stats.adaTidakLulus)} angkatan</div>
        </div>

        <div class="kpi-card">
          <div class="kpi-top">
            <span class="kpi-label">Persentase Kelulusan</span>
            <div class="kpi-icon teal">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="19" y1="5" x2="5" y2="19"/><circle cx="6.5" cy="6.5" r="2.5"/><circle cx="17.5" cy="17.5" r="2.5"/></svg>
            </div>
          </div>
          <div class="kpi-value tabular" style="color:${pctColor(stats.pct)}">${fmtPct(stats.lulus, stats.peserta, 2)}</div>
          <div class="kpi-progress"><div style="width:${Math.min(100, stats.pct).toFixed(2)}%;background:${pctColor(stats.pct)}"></div></div>
        </div>
      </section>
    `;
  }

  function renderAnnualTargetCard(allStats, ptStats, skStats) {
    const y = state.activeYear;
    const target = getAnnualTarget(y);
    const realisasi = allStats.peserta;
    const selisih = realisasi - target;
    const hasTarget = target > 0;
    const capPct = hasTarget ? (realisasi / target) * 100 : 0;
    const capColor = !hasTarget
      ? 'var(--text-muted)'
      : capPct >= 100
      ? 'var(--success)'
      : capPct >= 75
      ? 'var(--warning)'
      : 'var(--danger)';
    const capText = hasTarget ? fmtPct(realisasi, target, 2) : '-';
    const selisihText = !hasTarget
      ? '-'
      : selisih >= 0
      ? `+${fmtNum(selisih)}`
      : `${fmtNum(selisih)}`;
    const selisihSub = !hasTarget
      ? 'Target tahunan belum diatur'
      : selisih >= 0
      ? 'Melampaui target tahunan'
      : `Kurang ${fmtNum(Math.abs(selisih))} dari target`;

    return `
      <section class="target-summary-card">
        <div class="target-summary-head">
          <div class="target-summary-title">
            <h2>Target &amp; Realisasi Peserta Tahun ${y}</h2>
            <span>Gabungan Satpel Pemerintahan &amp; Teknis + Sosial Kultural</span>
          </div>
          ${
            isAuthenticated()
              ? `<button type="button" class="btn btn-sm no-print" id="btnEditAnnualTarget">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>
                  <span>${hasTarget ? 'Ubah Target' : 'Atur Target'}</span>
                </button>`
              : ''
          }
        </div>
        <div class="target-summary-grid">
          <div class="target-stat">
            <div class="target-stat-label">Target Tahunan (${y})</div>
            <div class="target-stat-val tabular">${hasTarget ? fmtNum(target) : 'Belum Diatur'}</div>
            <div class="target-stat-sub">peserta target</div>
          </div>
          <div class="target-stat">
            <div class="target-stat-label">Realisasi Peserta</div>
            <div class="target-stat-val tabular" style="color:var(--satpel-pt)">${fmtNum(realisasi)}</div>
            <div class="target-stat-sub">Pemtek: ${fmtNum(ptStats.peserta)} + Soskul: ${fmtNum(skStats.peserta)}</div>
          </div>
          <div class="target-stat">
            <div class="target-stat-label">Selisih Target</div>
            <div class="target-stat-val tabular" style="color:${!hasTarget ? 'var(--text-muted)' : selisih >= 0 ? 'var(--success)' : 'var(--danger)'}">${selisihText}</div>
            <div class="target-stat-sub">${selisihSub}</div>
          </div>
          <div class="target-stat">
            <div class="target-stat-label">Persentase Capaian Realisasi</div>
            <div class="target-stat-val tabular" style="color:${capColor}">${capText}</div>
            <div class="target-bar-track">
              <div class="target-bar-fill" style="width:${hasTarget ? Math.min(100, capPct).toFixed(2) : 0}%;background:${capColor}"></div>
            </div>
          </div>
        </div>
      </section>
    `;
  }

  function renderOverview() {
    const y = state.activeYear;
    const yearRows = getYearRecords();

    if (yearRows.length === 0) {
      const allStats = computeStats(yearRows);
      const ptStats = computeStats([]);
      const skStats = computeStats([]);
      const otherYear = state.years.find((yr) => yr !== y && getYearRecords(yr).length > 0) || state.years.find((yr) => yr !== y);
      const otherCount = otherYear ? getYearRecords(otherYear).length : 0;
      el.viewRoot.innerHTML = `
        ${renderKpiStrip(allStats, true)}
        ${renderAnnualTargetCard(allStats, ptStats, skStats)}
        <section class="year-empty-card">
          <div class="year-empty-icon">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="18" rx="2" ry="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/><line x1="12" y1="14" x2="12" y2="18"/><line x1="10" y1="16" x2="14" y2="16"/></svg>
          </div>
          <h2>Ruang Data Tahun ${y} Siap Digunakan</h2>
          <p>Belum ada data pelatihan untuk Tahun Anggaran <strong>${y}</strong>. Tambahkan data angkatan pertama untuk Satpel <strong>Pemerintahan &amp; Teknis</strong> atau <strong>Sosial Kultural</strong>, atau import dari file CSV / JSON. ${otherCount > 0 ? `Data Tahun ${otherYear} (${fmtNum(otherCount)} angkatan) tetap tersimpan terpisah.` : ''}</p>
          <div class="year-empty-actions">
            ${
              canAddDataInCurrentView()
                ? `<button type="button" class="btn btn-primary" id="emptyAddBtn">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
                    <span>Tambah Data Tahun ${y}</span>
                  </button>
                  <button type="button" class="btn" id="emptyImportBtn">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></svg>
                    <span>Import CSV / JSON</span>
                  </button>`
                : !isAuthenticated()
                ? `<button type="button" class="btn btn-primary" id="emptyLoginBtn">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>
                    <span>Login untuk Input Data ${y}</span>
                  </button>`
                : ''
            }
            ${otherCount > 0 ? `<button type="button" class="btn" id="emptyBackBtn">Lihat Data Tahun ${otherYear}</button>` : ''}
          </div>
        </section>

        <section class="satpel-banner-grid">
          <div class="satpel-card pt" data-goto="pemerintahan_teknis">
            <div class="satpel-card-head">
              <div>
                <span class="satpel-pill pt">Satpel 1 · TA ${y}</span>
                <h3>Pemerintahan dan Teknis</h3>
                <div class="satpel-sub">Belum ada angkatan ditambahkan</div>
              </div>
              <div class="satpel-rate"><div class="big tabular">0%</div><small>Kelulusan</small></div>
            </div>
            <div class="satpel-metrics">
              <div class="satpel-metric"><span>Peserta</span><strong class="tabular">0</strong></div>
              <div class="satpel-metric"><span>Lulus</span><strong class="ok tabular">0</strong></div>
              <div class="satpel-metric"><span>Tidak Lulus</span><strong class="fail tabular">0</strong></div>
              <div class="satpel-metric"><span>Angkatan</span><strong class="tabular">0</strong></div>
            </div>
          </div>
          <div class="satpel-card sk" data-goto="sosial_kultural">
            <div class="satpel-card-head">
              <div>
                <span class="satpel-pill sk">Satpel 2 · TA ${y}</span>
                <h3>Sosial Kultural</h3>
                <div class="satpel-sub">Belum ada angkatan ditambahkan</div>
              </div>
              <div class="satpel-rate"><div class="big tabular">0%</div><small>Kelulusan</small></div>
            </div>
            <div class="satpel-metrics">
              <div class="satpel-metric"><span>Peserta</span><strong class="tabular">0</strong></div>
              <div class="satpel-metric"><span>Lulus</span><strong class="ok tabular">0</strong></div>
              <div class="satpel-metric"><span>Tidak Lulus</span><strong class="fail tabular">0</strong></div>
              <div class="satpel-metric"><span>Angkatan</span><strong class="tabular">0</strong></div>
            </div>
          </div>
        </section>
      `;

      document.getElementById('emptyAddBtn')?.addEventListener('click', () => openRecordModal(null));
      document.getElementById('emptyImportBtn')?.addEventListener('click', () => el.importFileInput.click());
      document.getElementById('emptyLoginBtn')?.addEventListener('click', () => openLoginModal(`Login sebagai admin untuk mengisi data Tahun ${y}.`));
      document.getElementById('emptyBackBtn')?.addEventListener('click', () => setActiveYear(otherYear));
      document.getElementById('btnEditAnnualTarget')?.addEventListener('click', openAnnualTargetModal);
      el.viewRoot.querySelectorAll('.satpel-card[data-goto]').forEach((card) => {
        card.addEventListener('click', () => {
          state.view = card.dataset.goto;
          state.tableMode = 'angkatan';
          state.filterSatpel = 'all';
          render();
        });
      });
      return;
    }

    const activeRows = getFilteredRecords();
    const allStats = computeStats(activeRows);
    const ptRows = activeRows.filter((r) => r.satpel === 'pemerintahan_teknis');
    const skRows = activeRows.filter((r) => r.satpel === 'sosial_kultural');
    const ptStats = computeStats(ptRows);
    const skStats = computeStats(skRows);
    const yearAllStats = computeStats(yearRows);
    const yearPtStats = computeStats(yearRows.filter((r) => r.satpel === 'pemerintahan_teknis'));
    const yearSkStats = computeStats(yearRows.filter((r) => r.satpel === 'sosial_kultural'));

    // Monthly data
    const monthly = META.months.map((m) => {
      const mPT = ptRows.filter((r) => r.bulan === m.id);
      const mSK = skRows.filter((r) => r.bulan === m.id);
      const sPT = computeStats(mPT);
      const sSK = computeStats(mSK);
      return {
        month: m,
        pt: sPT.peserta,
        sk: sSK.peserta,
        total: sPT.peserta + sSK.peserta,
        lulus: sPT.lulus + sSK.lulus,
        tidakLulus: sPT.tidakLulus + sSK.tidakLulus,
        angkatan: sPT.angkatan + sSK.angkatan,
      };
    });

    // Top trainings with failures
    const failGroups = groupByTraining(activeRows)
      .filter((g) => g.tidakLulus > 0)
      .sort((a, b) => b.tidakLulus - a.tidakLulus || a.pct - b.pct)
      .slice(0, 7);

    const noticeHtml =
      state.noticeDismissed || y !== 2026
        ? ''
        : `
        <div class="notice-banner no-print">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/></svg>
          <div>
            <strong>Data Awal Dimuat dari Excel (${esc(META.snapshotLabel)}).</strong>
            Semua persentase kelulusan dan total angkatan dihitung otomatis — termasuk koreksi rumus jumlah angkatan Pemerintahan &amp; Teknis menjadi <strong>47 angkatan</strong> (sebelumnya 46 di Excel karena baris 53 terlewat). Anda dapat menambah, mengubah, atau menghapus data langsung di sini.
          </div>
          <button id="dismissNotice" title="Tutup info">✕</button>
        </div>
      `;

    el.viewRoot.innerHTML = `
      ${noticeHtml}
      ${renderKpiStrip(allStats, true)}
      ${renderAnnualTargetCard(yearAllStats, yearPtStats, yearSkStats)}

      <section class="card no-print" style="margin-bottom:18px">
        <div class="toolbar">
          <div class="search-box">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
            <input type="text" id="ovSearchInput" value="${esc(state.search)}" placeholder="Filter ringkasan &amp; grafik: cari pelatihan, angkatan, jadwal..." />
          </div>

          <select class="filter-select" id="ovFilterSatpel">
            <option value="all" ${state.filterSatpel === 'all' ? 'selected' : ''}>Semua Satpel</option>
            <option value="pemerintahan_teknis" ${state.filterSatpel === 'pemerintahan_teknis' ? 'selected' : ''}>Pemerintahan &amp; Teknis</option>
            <option value="sosial_kultural" ${state.filterSatpel === 'sosial_kultural' ? 'selected' : ''}>Sosial Kultural</option>
          </select>

          <select class="filter-select" id="ovFilterTriwulan">
            <option value="all" ${state.filterTriwulan === 'all' ? 'selected' : ''}>Semua Triwulan</option>
            ${QUARTERS.map(
              (q) =>
                `<option value="${q.id}" ${String(state.filterTriwulan) === String(q.id) ? 'selected' : ''}>${q.label}</option>`
            ).join('')}
          </select>

          <select class="filter-select" id="ovFilterBulan">
            <option value="all" ${state.filterBulan === 'all' ? 'selected' : ''}>Semua Bulan</option>
            ${META.months
              .filter((m) => state.filterTriwulan === 'all' || quarterOfMonth(m.id) === Number(state.filterTriwulan))
              .map(
                (m) =>
                  `<option value="${m.id}" ${String(state.filterBulan) === String(m.id) ? 'selected' : ''}>${m.name}</option>`
              )
              .join('')}
          </select>

          <select class="filter-select" id="ovFilterStatus">
            <option value="all" ${state.filterStatus === 'all' ? 'selected' : ''}>Semua Status</option>
            <option value="lulus_penuh" ${state.filterStatus === 'lulus_penuh' ? 'selected' : ''}>100% Lulus</option>
            <option value="ada_tidak_lulus" ${state.filterStatus === 'ada_tidak_lulus' ? 'selected' : ''}>Ada Tidak Lulus</option>
          </select>

          <select class="filter-select" id="ovFilterEval">
            <option value="all" ${state.filterEval === 'all' ? 'selected' : ''}>Evaluasi: Semua</option>
            <option value="sudah" ${state.filterEval === 'sudah' ? 'selected' : ''}>Sudah Evaluasi</option>
            <option value="belum" ${state.filterEval === 'belum' ? 'selected' : ''}>Belum Evaluasi</option>
          </select>

          ${hasActiveFilters() ? `<button type="button" class="btn btn-sm" id="ovClearFilters">Reset Filter</button>` : ''}
        </div>
        ${hasActiveFilters() ? `
          <div class="info-bar">
            <div>
              Filter aktif: menampilkan <strong>${fmtNum(allStats.angkatan)}</strong> angkatan dari <strong>${fmtNum(allStats.trainings)}</strong> jenis pelatihan
              · Total <strong>${fmtNum(allStats.peserta)}</strong> peserta
            </div>
          </div>
        ` : ''}
      </section>

      <section class="satpel-banner-grid">
        <div class="satpel-card pt" data-goto="pemerintahan_teknis">
          <div class="satpel-card-head">
            <div>
              <span class="satpel-pill pt">Satpel 1</span>
              <h3>Pemerintahan dan Teknis</h3>
              <div class="satpel-sub">${fmtNum(ptStats.trainings)} jenis pelatihan · ${fmtNum(ptStats.angkatan)} angkatan</div>
            </div>
            <div class="satpel-rate">
              <div class="big tabular" style="color:${pctColor(ptStats.pct)}">${fmtPct(ptStats.lulus, ptStats.peserta, 2)}</div>
              <small>Kelulusan</small>
            </div>
          </div>
          <div class="satpel-metrics">
            <div class="satpel-metric"><span>Peserta</span><strong class="tabular">${fmtNum(ptStats.peserta)}</strong></div>
            <div class="satpel-metric"><span>Lulus</span><strong class="ok tabular">${fmtNum(ptStats.lulus)}</strong></div>
            <div class="satpel-metric"><span>Tidak Lulus</span><strong class="fail tabular">${fmtNum(ptStats.tidakLulus)}</strong></div>
            <div class="satpel-metric"><span>Angkatan</span><strong class="tabular">${fmtNum(ptStats.angkatan)}</strong></div>
          </div>
          <div class="satpel-bar-track"><div class="satpel-bar-fill" style="width:${ptStats.pct.toFixed(2)}%;background:var(--satpel-pt)"></div></div>
        </div>

        <div class="satpel-card sk" data-goto="sosial_kultural">
          <div class="satpel-card-head">
            <div>
              <span class="satpel-pill sk">Satpel 2</span>
              <h3>Sosial Kultural</h3>
              <div class="satpel-sub">${fmtNum(skStats.trainings)} jenis pelatihan · ${fmtNum(skStats.angkatan)} angkatan</div>
            </div>
            <div class="satpel-rate">
              <div class="big tabular" style="color:${pctColor(skStats.pct)}">${fmtPct(skStats.lulus, skStats.peserta, 2)}</div>
              <small>Kelulusan</small>
            </div>
          </div>
          <div class="satpel-metrics">
            <div class="satpel-metric"><span>Peserta</span><strong class="tabular">${fmtNum(skStats.peserta)}</strong></div>
            <div class="satpel-metric"><span>Lulus</span><strong class="ok tabular">${fmtNum(skStats.lulus)}</strong></div>
            <div class="satpel-metric"><span>Tidak Lulus</span><strong class="fail tabular">${fmtNum(skStats.tidakLulus)}</strong></div>
            <div class="satpel-metric"><span>Angkatan</span><strong class="tabular">${fmtNum(skStats.angkatan)}</strong></div>
          </div>
          <div class="satpel-bar-track"><div class="satpel-bar-fill" style="width:${skStats.pct.toFixed(2)}%;background:var(--satpel-sk)"></div></div>
        </div>
      </section>

      <section class="charts-grid-top">
        <div class="card">
          <div class="card-header">
            <div>
              <h2>Distribusi Peserta per Bulan (${y})</h2>
              <p>Jumlah peserta gabungan per bulan berdasarkan bulan mulai pelaksanaan</p>
            </div>
            <div class="chart-legend">
              <span class="legend-item"><span class="legend-swatch" style="background:var(--satpel-pt)"></span>Pem. &amp; Teknis</span>
              <span class="legend-item"><span class="legend-swatch" style="background:var(--satpel-sk)"></span>Sosial Kultural</span>
            </div>
          </div>
          <div class="card-body">
            <div class="chart-wrap" id="monthlyChartBox"></div>
          </div>
        </div>

        <div class="card">
          <div class="card-header">
            <div>
              <h2>Komposisi Kelulusan Keseluruhan</h2>
              <p>Proporsi peserta lulus dibanding tidak lulus</p>
            </div>
          </div>
          <div class="card-body">
            <div class="donut-layout" id="donutChartBox"></div>
          </div>
        </div>
      </section>

      <section class="charts-grid-bottom">
        <div class="card">
          <div class="card-header">
            <div>
              <h2>Perbandingan Antar Satpel</h2>
              <p>Perbandingan peserta, lulus, dan tidak lulus pada kedua bagian pelaksana</p>
            </div>
            <div class="chart-legend">
              <span class="legend-item"><span class="legend-swatch" style="background:#3b82f6"></span>Total Peserta</span>
              <span class="legend-item"><span class="legend-swatch" style="background:#10b981"></span>Lulus</span>
              <span class="legend-item"><span class="legend-swatch" style="background:#ef4444"></span>Tidak Lulus</span>
            </div>
          </div>
          <div class="card-body">
            <div class="chart-wrap" id="compareChartBox"></div>
          </div>
        </div>

        <div class="card">
          <div class="card-header">
            <div>
              <h2>Pelatihan dengan Tidak Lulus Terbanyak</h2>
              <p>Klik baris untuk melihat detail angkatan</p>
            </div>
            <button class="btn btn-sm no-print" id="btnSeeAllFail">Lihat Semua</button>
          </div>
          <div class="card-body">
            ${renderFailureBars(failGroups)}
          </div>
        </div>
      </section>
    `;

    // Bind overview interactions
    document.getElementById('btnEditAnnualTarget')?.addEventListener('click', openAnnualTargetModal);
    document.getElementById('ovSearchInput')?.addEventListener('input', (e) => {
      state.search = e.target.value;
      renderOverview();
      const inp = document.getElementById('ovSearchInput');
      if (inp) {
        inp.focus();
        inp.setSelectionRange(state.search.length, state.search.length);
      }
    });
    document.getElementById('ovFilterSatpel')?.addEventListener('change', (e) => {
      state.filterSatpel = e.target.value;
      renderOverview();
    });
    document.getElementById('ovFilterTriwulan')?.addEventListener('change', (e) => {
      state.filterTriwulan = e.target.value;
      if (state.filterTriwulan !== 'all' && state.filterBulan !== 'all') {
        if (quarterOfMonth(Number(state.filterBulan)) !== Number(state.filterTriwulan)) {
          state.filterBulan = 'all';
        }
      }
      renderOverview();
    });
    document.getElementById('ovFilterBulan')?.addEventListener('change', (e) => {
      state.filterBulan = e.target.value;
      if (state.filterBulan !== 'all') {
        state.filterTriwulan = String(quarterOfMonth(Number(state.filterBulan)));
      }
      renderOverview();
    });
    document.getElementById('ovFilterStatus')?.addEventListener('change', (e) => {
      state.filterStatus = e.target.value;
      renderOverview();
    });
    document.getElementById('ovFilterEval')?.addEventListener('change', (e) => {
      state.filterEval = e.target.value;
      renderOverview();
    });
    document.getElementById('ovClearFilters')?.addEventListener('click', () => {
      state.search = '';
      state.filterSatpel = 'all';
      state.filterTriwulan = 'all';
      state.filterBulan = 'all';
      state.filterStatus = 'all';
      state.filterEval = 'all';
      renderOverview();
    });
    const dismiss = document.getElementById('dismissNotice');
    if (dismiss) {
      dismiss.addEventListener('click', () => {
        state.noticeDismissed = true;
        localStorage.setItem(NOTICE_KEY, '1');
        renderOverview();
      });
    }

    el.viewRoot.querySelectorAll('.satpel-card[data-goto]').forEach((card) => {
      card.addEventListener('click', () => {
        state.view = card.dataset.goto;
        state.tableMode = 'angkatan';
        state.filterSatpel = 'all';
        render();
      });
    });

    const seeAllFail = document.getElementById('btnSeeAllFail');
    if (seeAllFail) {
      seeAllFail.addEventListener('click', () => {
        state.view = 'tidak_lulus';
        state.tableMode = 'angkatan';
        render();
      });
    }

    el.viewRoot.querySelectorAll('.hbar-item[data-search]').forEach((item) => {
      item.addEventListener('click', () => {
        state.view = 'tidak_lulus';
        state.tableMode = 'angkatan';
        state.search = item.dataset.search;
        render();
      });
    });

    renderMonthlyChart(document.getElementById('monthlyChartBox'), monthly);
    renderDonutChart(document.getElementById('donutChartBox'), allStats);
    renderCompareChart(document.getElementById('compareChartBox'), ptStats, skStats);
  }

  function renderMonthlyChart(container, data) {
    const W = 680;
    const H = 265;
    const pad = { top: 20, right: 16, bottom: 38, left: 46 };
    const plotW = W - pad.left - pad.right;
    const plotH = H - pad.top - pad.bottom;
    const maxVal = Math.max(100, ...data.map((d) => d.total));
    const ceilMax = Math.ceil(maxVal / 100) * 100;
    const ticks = 4;

    let grid = '';
    for (let i = 0; i <= ticks; i++) {
      const v = (ceilMax / ticks) * i;
      const y = pad.top + plotH - (v / ceilMax) * plotH;
      grid += `<line x1="${pad.left}" y1="${y}" x2="${W - pad.right}" y2="${y}" stroke="#e2e8f0" stroke-dasharray="${i === 0 ? '' : '3 3'}"/>`;
      grid += `<text x="${pad.left - 8}" y="${y + 4}" text-anchor="end" font-size="11" fill="#64748b">${fmtNum(v)}</text>`;
    }

    const slotW = plotW / data.length;
    const barW = Math.min(34, slotW * 0.6);

    let bars = '';
    data.forEach((d, idx) => {
      const x = pad.left + slotW * idx + (slotW - barW) / 2;
      const hPT = (d.pt / ceilMax) * plotH;
      const hSK = (d.sk / ceilMax) * plotH;
      const yPT = pad.top + plotH - hPT;
      const ySK = yPT - hSK;

      bars += `<g class="m-bar" data-idx="${idx}" style="cursor:pointer">`;
      bars += `<rect x="${pad.left + slotW * idx}" y="${pad.top}" width="${slotW}" height="${plotH}" fill="transparent"/>`;
      if (d.pt > 0) {
        bars += `<rect x="${x}" y="${yPT}" width="${barW}" height="${hPT}" rx="${d.sk > 0 ? 0 : 4}" fill="#1d4ed8"/>`;
      }
      if (d.sk > 0) {
        bars += `<rect x="${x}" y="${ySK}" width="${barW}" height="${hSK}" rx="4" fill="#0d9488"/>`;
      }
      if (d.total > 0) {
        bars += `<text x="${x + barW / 2}" y="${ySK - 5}" text-anchor="middle" font-size="10.5" font-weight="700" fill="#334155">${fmtNum(d.total)}</text>`;
      }
      bars += `<text x="${x + barW / 2}" y="${H - 14}" text-anchor="middle" font-size="11.5" font-weight="600" fill="#475569">${d.month.short}</text>`;
      bars += `</g>`;
    });

    container.innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Grafik Peserta per Bulan">${grid}${bars}</svg>`;

    container.querySelectorAll('.m-bar').forEach((g) => {
      const d = data[Number(g.dataset.idx)];
      g.addEventListener('mouseenter', (e) => {
        showTooltip(
          e,
          `<strong>${d.month.name} ${state.activeYear}</strong>
           <div>Total Peserta: <b>${fmtNum(d.total)}</b> (${d.angkatan} angkatan)</div>
           <div>Pem. &amp; Teknis: ${fmtNum(d.pt)}</div>
           <div>Sosial Kultural: ${fmtNum(d.sk)}</div>
           <div>Kelulusan: ${fmtPct(d.lulus, d.total, 2)}</div>`
        );
      });
      g.addEventListener('mousemove', moveTooltip);
      g.addEventListener('mouseleave', hideTooltip);
      g.addEventListener('click', () => {
        if (d.total === 0) return;
        state.view = 'all';
        state.tableMode = 'angkatan';
        state.filterBulan = String(d.month.id);
        render();
      });
    });
  }

  function renderDonutChart(container, stats) {
    const r = 70;
    const cx = 92;
    const cy = 92;
    const circ = 2 * Math.PI * r;
    const passFrac = stats.peserta > 0 ? stats.lulus / stats.peserta : 0;
    const failFrac = 1 - passFrac;
    const passLen = circ * passFrac;
    const failLen = Math.max(failFrac > 0 ? 4 : 0, circ * failFrac);

    container.innerHTML = `
      <div class="donut-svg-wrap">
        <svg viewBox="0 0 184 184" width="185" height="185">
          <circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="#f1f5f9" stroke-width="20"/>
          <circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="#10b981" stroke-width="20"
            stroke-dasharray="${passLen} ${circ}" transform="rotate(-90 ${cx} ${cy})"
            id="donutPassSeg" style="cursor:pointer;transition:stroke-dasharray 0.4s ease"/>
          ${stats.tidakLulus > 0 ? `<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="#ef4444" stroke-width="20"
            stroke-dasharray="${failLen} ${circ}" stroke-dashoffset="${-passLen}"
            transform="rotate(-90 ${cx} ${cy})" id="donutFailSeg" style="cursor:pointer"/>` : ''}
          <text x="${cx}" y="${cy - 4}" text-anchor="middle" font-size="24" font-weight="800" fill="#0f2942">${fmtPct(stats.lulus, stats.peserta, 2)}</text>
          <text x="${cx}" y="${cy + 16}" text-anchor="middle" font-size="11.5" font-weight="600" fill="#64748b">Tingkat Lulus</text>
        </svg>
      </div>
      <div class="donut-stats">
        <div class="donut-stat-row">
          <div class="donut-stat-left">
            <span class="legend-swatch" style="background:#10b981"></span>
            <span>Peserta Lulus</span>
          </div>
          <div class="donut-stat-right">
            <strong class="tabular">${fmtNum(stats.lulus)}</strong>
            <small>${fmtPct(stats.lulus, stats.peserta, 2)}</small>
          </div>
        </div>
        <div class="donut-stat-row">
          <div class="donut-stat-left">
            <span class="legend-swatch" style="background:#ef4444"></span>
            <span>Tidak Lulus</span>
          </div>
          <div class="donut-stat-right">
            <strong class="tabular">${fmtNum(stats.tidakLulus)}</strong>
            <small>${stats.peserta > 0 ? ((stats.tidakLulus / stats.peserta) * 100).toFixed(2).replace('.', ',') + '%' : '0%'}</small>
          </div>
        </div>
        <div class="donut-stat-row">
          <div class="donut-stat-left">
            <span class="legend-swatch" style="background:#1d4ed8"></span>
            <span>Total Peserta</span>
          </div>
          <div class="donut-stat-right">
            <strong class="tabular">${fmtNum(stats.peserta)}</strong>
            <small>${fmtNum(stats.angkatan)} angkatan</small>
          </div>
        </div>
      </div>
    `;

    const passEl = document.getElementById('donutPassSeg');
    if (passEl) {
      passEl.addEventListener('mouseenter', (e) => {
        showTooltip(e, `<strong>Peserta Lulus</strong><div>${fmtNum(stats.lulus)} orang (${fmtPct(stats.lulus, stats.peserta, 2)})</div>`);
      });
      passEl.addEventListener('mousemove', moveTooltip);
      passEl.addEventListener('mouseleave', hideTooltip);
    }
    const failEl = document.getElementById('donutFailSeg');
    if (failEl) {
      failEl.addEventListener('mouseenter', (e) => {
        showTooltip(e, `<strong>Peserta Tidak Lulus</strong><div>${fmtNum(stats.tidakLulus)} orang (${((stats.tidakLulus / stats.peserta) * 100).toFixed(2).replace('.', ',')}%)</div>`);
      });
      failEl.addEventListener('mousemove', moveTooltip);
      failEl.addEventListener('mouseleave', hideTooltip);
    }
  }

  function renderCompareChart(container, ptStats, skStats) {
    const groups = [
      { label: 'Pemerintahan & Teknis', stats: ptStats },
      { label: 'Sosial Kultural', stats: skStats },
    ];
    const W = 540;
    const H = 250;
    const pad = { top: 26, right: 20, bottom: 42, left: 52 };
    const plotW = W - pad.left - pad.right;
    const plotH = H - pad.top - pad.bottom;
    const maxVal = Math.max(200, ptStats.peserta, skStats.peserta);
    const ceilMax = Math.ceil(maxVal / 250) * 250;

    let grid = '';
    for (let i = 0; i <= 4; i++) {
      const v = (ceilMax / 4) * i;
      const y = pad.top + plotH - (v / ceilMax) * plotH;
      grid += `<line x1="${pad.left}" y1="${y}" x2="${W - pad.right}" y2="${y}" stroke="#e2e8f0" stroke-dasharray="${i === 0 ? '' : '3 3'}"/>`;
      grid += `<text x="${pad.left - 8}" y="${y + 4}" text-anchor="end" font-size="11" fill="#64748b">${fmtNum(v)}</text>`;
    }

    const groupW = plotW / groups.length;
    const barW = 46;
    const gap = 12;
    let body = '';

    groups.forEach((g, idx) => {
      const cx = pad.left + groupW * idx + groupW / 2;
      const series = [
        { name: 'Total Peserta', val: g.stats.peserta, color: '#3b82f6' },
        { name: 'Lulus', val: g.stats.lulus, color: '#10b981' },
        { name: 'Tidak Lulus', val: g.stats.tidakLulus, color: '#ef4444' },
      ];
      const totalWidth = series.length * barW + (series.length - 1) * gap;
      const startX = cx - totalWidth / 2;

      series.forEach((s, si) => {
        const bx = startX + si * (barW + gap);
        const bh = s.val > 0 ? Math.max(4, (s.val / ceilMax) * plotH) : 0;
        const by = pad.top + plotH - bh;
        body += `<rect class="c-bar" data-group="${esc(g.label)}" data-name="${s.name}" data-val="${s.val}" data-pct="${fmtPct(g.stats.lulus, g.stats.peserta, 2)}"
          x="${bx}" y="${by}" width="${barW}" height="${bh}" rx="5" fill="${s.color}" style="cursor:pointer"/>`;
        body += `<text x="${bx + barW / 2}" y="${by - 6}" text-anchor="middle" font-size="11" font-weight="700" fill="#1e293b">${fmtNum(s.val)}</text>`;
      });

      body += `<text x="${cx}" y="${H - 20}" text-anchor="middle" font-size="12" font-weight="700" fill="#0f2942">${esc(g.label)}</text>`;
      body += `<text x="${cx}" y="${H - 5}" text-anchor="middle" font-size="11" fill="#64748b">Kelulusan: ${fmtPct(g.stats.lulus, g.stats.peserta, 2)}</text>`;
    });

    container.innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Perbandingan Antar Satpel">${grid}${body}</svg>`;
    container.querySelectorAll('.c-bar').forEach((rect) => {
      rect.addEventListener('mouseenter', (e) => {
        showTooltip(
          e,
          `<strong>${rect.dataset.group}</strong>
           <div>${rect.dataset.name}: <b>${fmtNum(Number(rect.dataset.val))}</b> peserta</div>
           <div>Persentase Kelulusan Satpel: ${rect.dataset.pct}</div>`
        );
      });
      rect.addEventListener('mousemove', moveTooltip);
      rect.addEventListener('mouseleave', hideTooltip);
    });
  }

  function renderFailureBars(failGroups) {
    if (failGroups.length === 0) {
      return `<div class="empty-state" style="padding:26px 10px;">
        <h3>Semua Peserta Lulus 100%!</h3>
        <p style="margin:0">Tidak ada peserta yang tidak lulus pada data saat ini.</p>
      </div>`;
    }
    const maxFail = Math.max(...failGroups.map((g) => g.tidakLulus), 1);
    return `<div class="hbar-list">
      ${failGroups
        .map(
          (g) => `
        <div class="hbar-item" data-search="${esc(g.namaPelatihan)}">
          <div class="hbar-top">
            <span class="hbar-title" title="${esc(g.namaPelatihan)}">${esc(g.namaPelatihan)}</span>
            <span class="hbar-val tabular">${fmtNum(g.tidakLulus)} tidak lulus</span>
          </div>
          <div class="hbar-track">
            <div class="hbar-fill" style="width:${(g.tidakLulus / maxFail) * 100}%"></div>
          </div>
          <div class="hbar-meta">${esc(SATPEL_MAP[g.satpel].shortName)} · ${fmtNum(g.lulus)}/${fmtNum(g.peserta)} lulus (${fmtPct(g.lulus, g.peserta, 1)}) · ${g.angkatanCount} angkatan</div>
        </div>`
        )
        .join('')}
    </div>`;
  }

  // ==================== WEEKLY SCHEDULE (JADWAL MINGGUAN UPT) ====================
  function getFilteredWeeklyRecords() {
    let rows = getWeeklyRecords().slice();
    if (state.wSatpel !== 'all') {
      rows = rows.filter((r) => r.satpel === state.wSatpel);
    }
    if (state.wBulan !== 'all') {
      rows = rows.filter((r) => r.bulan === Number(state.wBulan));
    }
    if (state.wMinggu !== 'all') {
      rows = rows.filter((r) => r.minggu === Number(state.wMinggu));
    }
    const q = state.wSearch.trim().toLowerCase();
    if (q) {
      rows = rows.filter(
        (r) =>
          r.namaKegiatan.toLowerCase().includes(q) ||
          r.tanggal.toLowerCase().includes(q) ||
          r.waktu.toLowerCase().includes(q) ||
          r.lokasi.toLowerCase().includes(q) ||
          WEEKLY_SATPEL_MAP[r.satpel].name.toLowerCase().includes(q)
      );
    }
    // Sort by Satpel canonical order, then Bulan, then Minggu
    const satpelOrder = Object.fromEntries(WEEKLY_SATPEL.map((s, idx) => [s.id, idx]));
    rows.sort(
      (a, b) =>
        (satpelOrder[a.satpel] ?? 99) - (satpelOrder[b.satpel] ?? 99) ||
        a.bulan - b.bulan ||
        a.minggu - b.minggu
    );
    return rows;
  }

  function getWeeklyPeriodLabel() {
    const y = state.activeYear;
    const mLabel = state.wBulan !== 'all' ? MONTH_MAP[Number(state.wBulan)].name.toUpperCase() : '';
    const wLabel = state.wMinggu !== 'all' ? `MINGGU ${WEEK_MAP[Number(state.wMinggu)].ordinal}` : '';
    if (wLabel && mLabel) return `${wLabel} BULAN ${mLabel} ${y}`;
    if (mLabel) return `BULAN ${mLabel} ${y}`;
    if (wLabel) return `${wLabel} · TAHUN ${y}`;
    return `REKAP SEMUA MINGGU · TAHUN ${y}`;
  }

  function renderWeeklyPage() {
    const filtered = getFilteredWeeklyRecords();
    const authed = isAuthenticated();
    const periodLabel = getWeeklyPeriodLabel();
    el.printSubtitle.textContent = `BPSDM PROVINSI DKI JAKARTA · ${periodLabel}`;

    const satpelCardsHtml = WEEKLY_SATPEL.map((s) => {
      const sub = filtered.filter((r) => r.satpel === s.id);
      const activeCard = state.wSatpel === s.id;
      return `
        <div class="weekly-satpel-card" data-wsatpel-card="${s.id}" style="border-left-color:${s.color};${activeCard ? `background:${s.bg};border-color:${s.border}` : ''}">
          <div class="w-title">${esc(s.name)}</div>
          <div class="w-nums">
            <strong class="tabular">${fmtNum(sub.length)}</strong>
            <span>kegiatan</span>
          </div>
        </div>
      `;
    }).join('');

    let tableBodyHtml = '';
    if (filtered.length === 0) {
      const totalYear = getWeeklyRecords().length;
      tableBodyHtml = `
        <div class="empty-state">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>
          <h3>${totalYear === 0 ? `Belum ada Jadwal Mingguan Tahun ${state.activeYear}` : 'Tidak ada kegiatan yang cocok'}</h3>
          <p style="margin:0">${totalYear === 0 ? 'Login sebagai admin lalu klik "Tambah Data" untuk menginput jadwal kegiatan mingguan masing-masing Satuan Pelaksana.' : 'Ubah filter bulan, minggu, atau kata kunci pencarian.'}</p>
        </div>`;
    } else if (state.wGroupBySatpel) {
      // Grouped by Satuan Pelaksana with rowspan (like official Excel)
      let rowNum = 0;
      let tbody = '';
      WEEKLY_SATPEL.forEach((s) => {
        const items = filtered.filter((r) => r.satpel === s.id);
        if (items.length === 0) return;
        items.forEach((r, idx) => {
          rowNum++;
          tbody += `
            <tr class="wsatpel-row-${s.id}">
              <td class="center tabular satpel-tint" style="width:46px;font-weight:700">${rowNum}</td>
              ${
                idx === 0
                  ? `<td rowspan="${items.length}" class="satpel-tint" style="vertical-align:middle;font-weight:700;color:${s.color};border-right:1px solid var(--border);min-width:165px">
                      <span class="wsatpel-chip" style="background:#fff;color:${s.color};border-color:${s.border}">${esc(s.name)}</span>
                    </td>`
                  : ''
              }
              <td class="satpel-tint">
                <span style="font-weight:600;color:var(--navy)">${esc(r.namaKegiatan)}</span>
                ${r.angkatan && !/angkatan/i.test(r.namaKegiatan) ? ` <span style="font-size:11.5px;font-weight:600;color:var(--satpel-pt)">(Angkatan ${esc(r.angkatan.replace(/^angkatan\s+/i, ''))})</span>` : ''}
                <div style="font-size:11px;color:var(--text-muted);margin-top:2px">${esc(MONTH_MAP[r.bulan].name)} · ${esc(WEEK_MAP[r.minggu].label)}</div>
              </td>
              <td class="satpel-tint" style="min-width:155px;font-size:12.5px">${esc(r.tanggal)}</td>
              <td class="satpel-tint" style="min-width:125px;font-size:12.5px">${esc(r.waktu)}</td>
              <td class="satpel-tint" style="min-width:165px;font-size:12.5px">${esc(r.lokasi)}</td>
              <td class="center tabular satpel-tint" style="font-weight:700">${r.peserta !== null && r.peserta > 0 ? fmtNum(r.peserta) : '-'}</td>
              ${
                authed
                  ? `<td class="center col-actions no-print satpel-tint">
                      <div class="row-actions">
                        <button class="btn-icon" data-w-edit="${esc(r.id)}" title="Edit kegiatan">
                          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>
                        </button>
                        <button class="btn-icon delete" data-w-delete="${esc(r.id)}" title="Hapus kegiatan">
                          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/></svg>
                        </button>
                      </div>
                    </td>`
                  : ''
              }
            </tr>
          `;
        });
      });

      tableBodyHtml = `
        <table class="data-table">
          <thead>
            <tr>
              <th class="center">No</th>
              <th>Satuan Pelaksana</th>
              <th>Nama Kegiatan</th>
              <th>Tanggal Kegiatan</th>
              <th>Waktu</th>
              <th>Lokasi</th>
              <th class="center">Jumlah Peserta</th>
              ${authed ? '<th class="center col-actions no-print">Aksi</th>' : ''}
            </tr>
          </thead>
          <tbody>${tbody}</tbody>
        </table>
      `;
    } else {
      const tbody = filtered
        .map((r, i) => {
          const s = WEEKLY_SATPEL_MAP[r.satpel];
          return `
            <tr>
              <td class="center tabular" style="width:46px;color:var(--text-muted)">${i + 1}</td>
              <td><span class="wsatpel-chip" style="background:${s.bg};color:${s.color};border-color:${s.border}">${esc(s.shortName)}</span></td>
              <td>
                <span style="font-weight:600;color:var(--navy)">${esc(r.namaKegiatan)}</span>
                ${r.angkatan && !/angkatan/i.test(r.namaKegiatan) ? ` <span style="font-size:11.5px;font-weight:600;color:var(--satpel-pt)">(Angkatan ${esc(r.angkatan.replace(/^angkatan\s+/i, ''))})</span>` : ''}
                <div style="font-size:11px;color:var(--text-muted);margin-top:2px">${esc(MONTH_MAP[r.bulan].name)} · ${esc(WEEK_MAP[r.minggu].label)}</div>
              </td>
              <td style="font-size:12.5px">${esc(r.tanggal)}</td>
              <td style="font-size:12.5px">${esc(r.waktu)}</td>
              <td style="font-size:12.5px">${esc(r.lokasi)}</td>
              <td class="center tabular" style="font-weight:700">${r.peserta !== null && r.peserta > 0 ? fmtNum(r.peserta) : '-'}</td>
              ${
                authed
                  ? `<td class="center col-actions no-print">
                      <div class="row-actions">
                        <button class="btn-icon" data-w-edit="${esc(r.id)}" title="Edit kegiatan">
                          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>
                        </button>
                        <button class="btn-icon delete" data-w-delete="${esc(r.id)}" title="Hapus kegiatan">
                          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/></svg>
                        </button>
                      </div>
                    </td>`
                  : ''
              }
            </tr>
          `;
        })
        .join('');

      tableBodyHtml = `
        <table class="data-table">
          <thead>
            <tr>
              <th class="center">No</th>
              <th>Satuan Pelaksana</th>
              <th>Nama Kegiatan</th>
              <th>Tanggal Kegiatan</th>
              <th>Waktu</th>
              <th>Lokasi</th>
              <th class="center">Jumlah Peserta</th>
              ${authed ? '<th class="center col-actions no-print">Aksi</th>' : ''}
            </tr>
          </thead>
          <tbody>${tbody}</tbody>
        </table>
      `;
    }

    el.viewRoot.innerHTML = `
      ${
        !authed
          ? `<div class="readonly-banner no-print">
              <div class="readonly-banner-left">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>
                <span><strong>Mode Lihat Saja</strong> — Login sebagai admin untuk menambah, mengedit, atau menghapus jadwal kegiatan mingguan.</span>
              </div>
              <button type="button" class="btn btn-sm btn-auth-login" id="btnBannerLogin">Login</button>
            </div>`
          : ''
      }

      <section class="weekly-banner">
        <div>
          <h2>JADWAL KEGIATAN UPT. PUSAT PENGEMBANGAN KOMPETENSI DAN KEBIJAKAN PUBLIK</h2>
          <p>BPSDM Provinsi DKI Jakarta · Rekap Kegiatan Mingguan per Satuan Pelaksana</p>
        </div>
        <div class="weekly-period-pill">${esc(periodLabel)}</div>
      </section>

      <section class="weekly-satpel-grid">${satpelCardsHtml}</section>

      <section class="card">
        <div class="toolbar no-print">
          <div class="search-box">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
            <input type="text" id="wSearchInput" value="${esc(state.wSearch)}" placeholder="Cari nama kegiatan, lokasi, waktu, atau satuan pelaksana..." />
          </div>

          <select class="filter-select" id="wFilterSatpel">
            <option value="all" ${state.wSatpel === 'all' ? 'selected' : ''}>Semua Satuan Pelaksana</option>
            ${WEEKLY_SATPEL.map((s) => `<option value="${s.id}" ${state.wSatpel === s.id ? 'selected' : ''}>${esc(s.name)}</option>`).join('')}
          </select>

          <select class="filter-select" id="wFilterBulan">
            <option value="all" ${state.wBulan === 'all' ? 'selected' : ''}>Semua Bulan</option>
            ${META.months.map((m) => `<option value="${m.id}" ${String(state.wBulan) === String(m.id) ? 'selected' : ''}>${m.name}</option>`).join('')}
          </select>

          <select class="filter-select" id="wFilterMinggu">
            <option value="all" ${state.wMinggu === 'all' ? 'selected' : ''}>Semua Minggu</option>
            ${WEEKS.map((w) => `<option value="${w.id}" ${String(state.wMinggu) === String(w.id) ? 'selected' : ''}>${w.label}</option>`).join('')}
          </select>

          <div class="view-toggle">
            <button type="button" data-wmode="grouped" class="${state.wGroupBySatpel ? 'active' : ''}">Grup Satpel</button>
            <button type="button" data-wmode="flat" class="${!state.wGroupBySatpel ? 'active' : ''}">Tabel Biasa</button>
          </div>
          ${authed ? `<button type="button" class="btn btn-sm" id="btnSyncWeeklyFromTraining" title="Tarik seluruh data pelatihan tahun ${state.activeYear} ke Jadwal Mingguan UPT">Sinkronkan dari Pelatihan</button>` : ''}
        </div>

        <div class="info-bar">
          <div>Menampilkan <strong>${fmtNum(filtered.length)}</strong> kegiatan untuk <strong>${esc(periodLabel)}</strong></div>
          ${
            state.wSearch || state.wSatpel !== 'all' || state.wBulan !== 'all' || state.wMinggu !== 'all'
              ? `<button class="btn btn-sm no-print" id="wClearFilters">Reset Filter</button>`
              : ''
          }
        </div>

        <div class="table-wrap">${tableBodyHtml}</div>
      </section>
    `;

    // Bind weekly controls
    document.getElementById('btnBannerLogin')?.addEventListener('click', () => openLoginModal());
    document.getElementById('btnSyncWeeklyFromTraining')?.addEventListener('click', () => {
      const records = getYearRecords(state.activeYear);
      if (!records.length) {
        toast(`Belum ada data pelatihan pada Tahun ${state.activeYear}.`, 'warning');
        return;
      }
      records.forEach((rec) => syncWeeklyFromTrainingRecord(rec));
      render();
      toast(`${fmtNum(records.length)} data pelatihan Tahun ${state.activeYear} disinkronkan ke Jadwal Mingguan UPT.`, 'success');
    });
    el.viewRoot.querySelectorAll('.weekly-satpel-card[data-wsatpel-card]').forEach((card) => {
      card.addEventListener('click', () => {
        const sid = card.dataset.wsatpelCard;
        state.wSatpel = state.wSatpel === sid ? 'all' : sid;
        renderWeeklyPage();
      });
    });

    const wSearch = document.getElementById('wSearchInput');
    if (wSearch) {
      let timer;
      wSearch.addEventListener('input', (e) => {
        clearTimeout(timer);
        const val = e.target.value;
        timer = setTimeout(() => {
          state.wSearch = val;
          const pos = e.target.selectionStart;
          renderWeeklyPage();
          const nw = document.getElementById('wSearchInput');
          if (nw) {
            nw.focus();
            nw.setSelectionRange(pos, pos);
          }
        }, 120);
      });
    }

    document.getElementById('wFilterSatpel')?.addEventListener('change', (e) => {
      state.wSatpel = e.target.value;
      renderWeeklyPage();
    });
    document.getElementById('wFilterBulan')?.addEventListener('change', (e) => {
      state.wBulan = e.target.value;
      renderWeeklyPage();
    });
    document.getElementById('wFilterMinggu')?.addEventListener('change', (e) => {
      state.wMinggu = e.target.value;
      renderWeeklyPage();
    });
    document.getElementById('wClearFilters')?.addEventListener('click', () => {
      state.wSearch = '';
      state.wSatpel = 'all';
      state.wBulan = 'all';
      state.wMinggu = 'all';
      renderWeeklyPage();
    });
    el.viewRoot.querySelectorAll('.view-toggle button[data-wmode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.wGroupBySatpel = btn.dataset.wmode === 'grouped';
        renderWeeklyPage();
      });
    });
    el.viewRoot.querySelectorAll('[data-w-edit]').forEach((btn) => {
      btn.addEventListener('click', () => openWeeklyModal(btn.dataset.wEdit));
    });
    el.viewRoot.querySelectorAll('[data-w-delete]').forEach((btn) => {
      btn.addEventListener('click', () => promptDeleteWeekly(btn.dataset.wDelete));
    });
  }

  function refreshWeeklyDatalist() {
    const names = [];
    state.years.forEach((yr) => {
      getWeeklyRecords(yr).forEach((r) => names.push(r.namaKegiatan));
    });
    const uniq = Array.from(new Set(names)).sort((a, b) => a.localeCompare(b, 'id'));
    if (el.weeklyActivityList) {
      el.weeklyActivityList.innerHTML = uniq.map((n) => `<option value="${esc(n)}"></option>`).join('');
    }
  }

  function openWeeklyModal(id = null) {
    if (!requireAuth(id ? 'Login sebagai admin untuk mengedit jadwal mingguan.' : 'Login sebagai admin untuk menambah jadwal mingguan.', () => openWeeklyModal(id))) return;
    el.weeklyFormError.classList.remove('visible');
    el.weeklyFormError.textContent = '';
    refreshWeeklyDatalist();

    el.wFieldTahun.innerHTML = state.years.map((yr) => `<option value="${yr}">${yr}</option>`).join('');
    el.wFieldBulan.innerHTML = META.months.map((m) => `<option value="${m.id}">${m.name}</option>`).join('');

    if (id) {
      const rec = getWeeklyRecords().find((r) => r.id === id);
      if (!rec) return;
      el.weeklyModalTitle.textContent = `Edit Jadwal Kegiatan (${rec.tahun})`;
      el.wFieldId.value = rec.id;
      el.wFieldTahun.value = String(rec.tahun);
      el.wFieldSatpel.value = rec.satpel;
      el.wFieldBulan.value = String(rec.bulan);
      el.wFieldMinggu.value = String(rec.minggu);
      el.wFieldNama.value = rec.namaKegiatan;
      if (el.wFieldAngkatan) el.wFieldAngkatan.value = rec.angkatan || '';
      el.wFieldTanggal.value = rec.tanggal;
      el.wFieldWaktu.value = rec.waktu;
      el.wFieldLokasi.value = rec.lokasi;
      el.wFieldPeserta.value = rec.peserta !== null ? rec.peserta : '';
    } else {
      el.weeklyModalTitle.textContent = `Tambah Jadwal Kegiatan (${state.activeYear})`;
      el.weeklyForm.reset();
      el.wFieldId.value = '';
      el.wFieldTahun.value = String(state.activeYear);
      el.wFieldSatpel.value = state.wSatpel !== 'all' ? state.wSatpel : 'sosial_kultural';
      el.wFieldBulan.value = state.wBulan !== 'all' ? state.wBulan : String(new Date().getMonth() + 1);
      el.wFieldMinggu.value = state.wMinggu !== 'all' ? state.wMinggu : '1';
      if (el.wFieldAngkatan) el.wFieldAngkatan.value = '';
      el.wFieldWaktu.value = '07.30 – 16.15 WIB';
    }
    const lockedSatpel = getSessionLockedSatpel();
    if (lockedSatpel) {
      el.wFieldSatpel.value = lockedSatpel;
      el.wFieldSatpel.disabled = true;
    } else {
      el.wFieldSatpel.disabled = false;
    }
    closeWCalendarPanel();
    el.weeklyModal.classList.add('open');
    setTimeout(() => el.wFieldNama.focus(), 80);
  }

  function closeWeeklyModal() {
    closeWCalendarPanel();
    el.weeklyModal.classList.remove('open');
  }

  function parseWeeklyNameAndAngkatan(namaKegiatan, angkatanField) {
    const rawName = String(namaKegiatan || '').trim();
    let ang = String(angkatanField || '').trim().replace(/^angkatan\s+/i, '');
    let base = rawName;
    const m = rawName.match(/(?:\(|,|\s)?\b(?:angkatan|angk\.?)\s*([a-z0-9./-]+)\)?\s*$/i);
    if (m) {
      if (!ang) ang = m[1].trim();
      base = rawName.slice(0, m.index).trim();
    }
    return {
      base: base.toLowerCase().replace(/\s+/g, ' '),
      ang: ang.toLowerCase().replace(/^angkatan\s+/i, '').trim(),
    };
  }

  function handleWeeklySubmit(e) {
    e.preventDefault();
    const nama = el.wFieldNama.value.trim();
    const angkatan = el.wFieldAngkatan ? el.wFieldAngkatan.value.trim().replace(/^angkatan\s+/i, '') : '';
    const tanggal = el.wFieldTanggal.value.trim();
    const waktu = el.wFieldWaktu.value.trim();
    const lokasi = el.wFieldLokasi.value.trim();
    const pesertaStr = el.wFieldPeserta.value.trim();

    if (!nama || !tanggal || !waktu || !lokasi) {
      el.weeklyFormError.textContent = 'Nama kegiatan, tanggal, waktu, dan lokasi wajib diisi.';
      el.weeklyFormError.classList.add('visible');
      return;
    }

    const targetYear = state.years.includes(Number(el.wFieldTahun.value))
      ? Number(el.wFieldTahun.value)
      : state.activeYear;

    const lockedSatpel = getSessionLockedSatpel();
    const payload = normalizeWeeklyRecord(
      {
        tahun: targetYear,
        satpel: lockedSatpel || el.wFieldSatpel.value,
        bulan: Number(el.wFieldBulan.value),
        minggu: Number(el.wFieldMinggu.value),
        namaKegiatan: nama,
        angkatan,
        tanggal,
        waktu,
        lokasi,
        peserta: pesertaStr === '' ? null : Number(pesertaStr),
      },
      targetYear
    );

    const id = el.wFieldId.value;
    if (id) {
      const oldList = getWeeklyRecords(state.activeYear);
      const idx = oldList.findIndex((r) => r.id === id);
      if (idx !== -1) {
        payload.linkedRecordId = oldList[idx].linkedRecordId || null;
        if (targetYear !== state.activeYear) {
          oldList.splice(idx, 1);
          getWeeklyRecords(targetYear).push({ ...payload, id });
          state.activeYear = targetYear;
          try { localStorage.setItem(ACTIVE_YEAR_KEY, String(targetYear)); } catch (err) { /* ignore */ }
          toast(`Jadwal dipindahkan ke Tahun ${targetYear}.`, 'success');
        } else {
          oldList[idx] = { ...payload, id };
          toast('Jadwal kegiatan berhasil diperbarui.', 'success');
        }
      }
    } else {
      const list = getWeeklyRecords(targetYear);
      const newKey = parseWeeklyNameAndAngkatan(payload.namaKegiatan, payload.angkatan);
      const dupIdx = newKey.ang
        ? list.findIndex((w) => {
            if (w.satpel !== payload.satpel || w.bulan !== payload.bulan || w.minggu !== payload.minggu) return false;
            const wk = parseWeeklyNameAndAngkatan(w.namaKegiatan, w.angkatan);
            return wk.base === newKey.base && wk.ang === newKey.ang;
          })
        : -1;
      if (dupIdx !== -1) {
        list[dupIdx] = { ...list[dupIdx], ...payload, id: list[dupIdx].id, linkedRecordId: list[dupIdx].linkedRecordId || null };
        toast('Pelatihan & angkatan yang sama sudah ada di minggu ini — jadwal diperbarui.', 'info');
      } else {
        list.push(payload);
        toast('Jadwal kegiatan mingguan berhasil ditambahkan.', 'success');
      }
      if (targetYear !== state.activeYear) {
        state.activeYear = targetYear;
        try { localStorage.setItem(ACTIVE_YEAR_KEY, String(targetYear)); } catch (err) { /* ignore */ }
      }
    }

    saveWeeklyRecords();
    closeWeeklyModal();
    render();
  }

  function promptDeleteWeekly(id) {
    if (!requireAuth('Login sebagai admin untuk menghapus jadwal mingguan.', () => promptDeleteWeekly(id))) return;
    const yr = state.activeYear;
    const list = getWeeklyRecords(yr);
    const rec = list.find((r) => r.id === id);
    if (!rec) return;
    openConfirm(
      'Hapus Jadwal Kegiatan?',
      `Anda akan menghapus "${rec.namaKegiatan}" (${rec.tanggal}).`,
      () => {
        const idx = list.findIndex((r) => r.id === id);
        if (idx === -1) return;
        const [removed] = list.splice(idx, 1);
        saveWeeklyRecords();
        render();
        toast(`"${removed.namaKegiatan}" dihapus.`, 'danger', () => {
          getWeeklyRecords(yr).splice(idx, 0, removed);
          saveWeeklyRecords();
          render();
          toast('Jadwal berhasil dikembalikan.', 'success');
        });
      }
    );
  }

  function exportWeeklyExcel() {
    const rows = getFilteredWeeklyRecords();
    const periodLabel = getWeeklyPeriodLabel();
    let rowNum = 0;
    let bodyHtml = '';
    WEEKLY_SATPEL.forEach((s) => {
      const items = rows.filter((r) => r.satpel === s.id);
      if (items.length === 0) return;
      items.forEach((r, idx) => {
        rowNum++;
        bodyHtml += `<tr style="background:${s.excelBg}">
          <td style="text-align:center">${rowNum}</td>
          ${idx === 0 ? `<td rowspan="${items.length}" style="vertical-align:middle;font-weight:bold">${esc(s.name)}</td>` : ''}
          <td>${esc(r.namaKegiatan)}</td>
          <td>${esc(r.tanggal)}</td>
          <td>${esc(r.waktu)}</td>
          <td>${esc(r.lokasi)}</td>
          <td style="text-align:center">${r.peserta !== null && r.peserta > 0 ? r.peserta : ''}</td>
        </tr>`;
      });
    });

    const doc = `
      <html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel" xmlns="http://www.w3.org/TR/REC-html40">
      <head><meta charset="UTF-8"><style>
        table { border-collapse: collapse; font-family: Calibri, Arial, sans-serif; font-size: 11pt; }
        th, td { border: 1px solid #334155; padding: 6px 8px; }
        th { background: #FFFF00; color: #000000; font-weight: bold; text-align: center; }
        h2, h3 { font-family: Calibri, Arial, sans-serif; text-align: center; margin: 2px 0; }
      </style></head>
      <body>
        <h2>JADWAL KEGIATAN UPT. PUSAT PENGEMBANGAN KOMPETENSI DAN KEBIJAKAN PUBLIK</h2>
        <h3>BPSDM PROVINSI DKI JAKARTA</h3>
        <h3>${esc(periodLabel)}</h3>
        <br/>
        <table>
          <thead>
            <tr>
              <th>NO</th>
              <th>SATUAN PELAKSANA</th>
              <th>NAMA KEGIATAN</th>
              <th>TANGGAL KEGIATAN</th>
              <th>WAKTU</th>
              <th>LOKASI</th>
              <th>JUMLAH PESERTA</th>
            </tr>
          </thead>
          <tbody>${bodyHtml}</tbody>
        </table>
      </body></html>
    `;

    downloadBlob(
      new Blob(['\ufeff', doc], { type: 'application/vnd.ms-excel;charset=utf-8' }),
      `jadwal-kegiatan-upt-ppkkp-${state.activeYear}.xls`
    );
    toast('Jadwal Kegiatan Mingguan (.xls) berhasil diunduh.', 'success');
  }

  // ==================== DATA TABLE PAGE ====================
  function renderDataPage() {
    const filtered = getFilteredRecords();
    const stats = computeStats(filtered);
    const showSatpelFilter = ['all', 'grouped', 'tidak_lulus'].includes(state.view);
    const showStatusFilter = state.view !== 'tidak_lulus';
    const isGroupedMode = state.view === 'grouped' || state.tableMode === 'pelatihan';
    const showAnnualTargetCard = ['all', 'grouped'].includes(state.view);
    let annualTargetHtml = '';
    if (showAnnualTargetCard) {
      const activeRows = getYearRecords();
      const allYearStats = computeStats(activeRows);
      const ptYearStats = computeStats(activeRows.filter((r) => r.satpel === 'pemerintahan_teknis'));
      const skYearStats = computeStats(activeRows.filter((r) => r.satpel === 'sosial_kultural'));
      annualTargetHtml = renderAnnualTargetCard(allYearStats, ptYearStats, skYearStats);
    }

    el.viewRoot.innerHTML = `
      ${
        !isAuthenticated()
          ? `<div class="readonly-banner no-print">
              <div class="readonly-banner-left">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>
                <span><strong>Mode Lihat Saja</strong> — Login sebagai admin untuk menambah, mengedit, atau menghapus data.</span>
              </div>
              <button type="button" class="btn btn-sm btn-auth-login" id="btnBannerLogin">Login</button>
            </div>`
          : ''
      }
      ${renderKpiStrip(stats, false)}
      ${annualTargetHtml}

      <section class="card">
        <div class="toolbar no-print">
          <div class="search-box">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
            <input type="text" id="searchInput" value="${esc(state.search)}" placeholder="Cari nama pelatihan, angkatan, jadwal, atau keterangan..." />
          </div>

          ${
            showSatpelFilter
              ? `<select class="filter-select" id="filterSatpel">
                  <option value="all" ${state.filterSatpel === 'all' ? 'selected' : ''}>Semua Satpel</option>
                  <option value="pemerintahan_teknis" ${state.filterSatpel === 'pemerintahan_teknis' ? 'selected' : ''}>Pemerintahan &amp; Teknis</option>
                  <option value="sosial_kultural" ${state.filterSatpel === 'sosial_kultural' ? 'selected' : ''}>Sosial Kultural</option>
                </select>`
              : ''
          }

          <select class="filter-select" id="filterTriwulan">
            <option value="all" ${state.filterTriwulan === 'all' ? 'selected' : ''}>Semua Triwulan</option>
            ${QUARTERS.map(
              (q) =>
                `<option value="${q.id}" ${String(state.filterTriwulan) === String(q.id) ? 'selected' : ''}>${q.label}</option>`
            ).join('')}
          </select>

          <select class="filter-select" id="filterBulan">
            <option value="all" ${state.filterBulan === 'all' ? 'selected' : ''}>Semua Bulan</option>
            ${META.months
              .filter((m) => state.filterTriwulan === 'all' || quarterOfMonth(m.id) === Number(state.filterTriwulan))
              .map(
                (m) =>
                  `<option value="${m.id}" ${String(state.filterBulan) === String(m.id) ? 'selected' : ''}>${m.name}</option>`
              )
              .join('')}
          </select>

          ${
            showStatusFilter
              ? `<select class="filter-select" id="filterStatus">
                  <option value="all" ${state.filterStatus === 'all' ? 'selected' : ''}>Semua Status</option>
                  <option value="lulus_penuh" ${state.filterStatus === 'lulus_penuh' ? 'selected' : ''}>100% Lulus</option>
                  <option value="ada_tidak_lulus" ${state.filterStatus === 'ada_tidak_lulus' ? 'selected' : ''}>Ada Tidak Lulus</option>
                </select>`
              : ''
          }

          <select class="filter-select" id="filterEval">
            <option value="all" ${state.filterEval === 'all' ? 'selected' : ''}>Evaluasi: Semua</option>
            <option value="sudah" ${state.filterEval === 'sudah' ? 'selected' : ''}>Sudah Evaluasi</option>
            <option value="belum" ${state.filterEval === 'belum' ? 'selected' : ''}>Belum Evaluasi</option>
          </select>

          ${
            state.view !== 'grouped'
              ? `<div class="view-toggle">
                  <button type="button" data-mode="angkatan" class="${!isGroupedMode ? 'active' : ''}">Per Angkatan</button>
                  <button type="button" data-mode="pelatihan" class="${isGroupedMode ? 'active' : ''}">Per Pelatihan</button>
                </div>`
              : `<button type="button" class="btn btn-sm" id="btnExpandAll">${
                  state.expandedGroups.size > 0 ? 'Tutup Semua' : 'Buka Semua'
                }</button>`
          }
        </div>

        <div class="info-bar">
          <div>
            Menampilkan <strong>${fmtNum(stats.angkatan)}</strong> angkatan dari <strong>${fmtNum(stats.trainings)}</strong> jenis pelatihan
            · Total <strong>${fmtNum(stats.peserta)}</strong> peserta
            (Lulus: <strong style="color:var(--success)">${fmtNum(stats.lulus)}</strong>, Tidak Lulus: <strong style="color:var(--danger)">${fmtNum(stats.tidakLulus)}</strong>)
          </div>
          ${
            hasActiveFilters()
              ? `<button class="btn btn-sm no-print" id="btnClearFilters">Reset Filter</button>`
              : ''
          }
        </div>

        <div class="table-wrap">
          ${isGroupedMode ? renderGroupedTable(filtered, stats) : renderFlatTable(filtered, stats)}
        </div>
      </section>
    `;

    bindTableControls(filtered);
  }

  function hasActiveFilters() {
    return (
      state.search.trim() !== '' ||
      state.filterSatpel !== 'all' ||
      state.filterTriwulan !== 'all' ||
      state.filterBulan !== 'all' ||
      state.filterStatus !== 'all' ||
      state.filterEval !== 'all' ||
      state.sortKey !== 'default'
    );
  }

  function sortArrow(key) {
    if (state.sortKey !== key) return '<span class="sort-indicator">↕</span>';
    return `<span class="sort-indicator">${state.sortDir === 'asc' ? '▲' : '▼'}</span>`;
  }

  function renderFlatTable(rows, stats) {
    if (rows.length === 0) {
      return `<div class="empty-state">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
        <h3>${getYearRecords().length === 0 ? `Belum ada data untuk Tahun ${state.activeYear}` : 'Tidak ada data yang cocok'}</h3>
        <p style="margin:0">${getYearRecords().length === 0 ? 'Klik tombol "Tambah Data" di atas untuk menambahkan data pelatihan tahun ini.' : 'Ubah kata kunci pencarian atau filter, atau tambahkan data pelatihan baru.'}</p>
      </div>`;
    }

    const showSatpelCol = ['all', 'tidak_lulus'].includes(state.view);
    const authed = isAuthenticated();

    const body = rows
      .map((r, i) => {
        const tidakLulus = r.peserta - r.lulus;
        const pct = pctValue(r.lulus, r.peserta);
        const target = r.targetTahunan || 0;
        const cap = target > 0 ? (r.peserta / target) * 100 : null;
        const capBadge = cap === null ? 'neutral' : cap >= 100 ? 'ok' : cap >= 75 ? 'warn' : 'fail';
        const sMeta = SATPEL_MAP[r.satpel];
        return `
          <tr>
            <td class="center tabular" style="color:var(--text-muted);width:48px">${i + 1}</td>
            <td>
              <span class="training-name">${esc(r.namaPelatihan)}</span>
              ${showSatpelCol ? `<span class="satpel-chip ${r.satpel === 'pemerintahan_teknis' ? 'pt' : 'sk'}" style="margin-top:4px">${esc(sMeta.shortName)}</span>` : ''}
            </td>
            <td class="center tabular"><strong>${esc(r.angkatan)}</strong></td>
            <td class="jadwal-cell">${esc(r.jadwal)}<div><span class="tw-chip">${QUARTER_MAP[r.triwulan || quarterOfMonth(r.bulan)].short}</span></div></td>
            <td class="num tabular"><strong>${fmtNum(r.peserta)}</strong></td>
            <td class="num tabular" style="color:${target > 0 ? 'var(--navy)' : 'var(--text-muted)'};font-weight:${target > 0 ? '700' : '500'}">${target > 0 ? fmtNum(target) : '-'}</td>
            <td class="num tabular">
              ${cap !== null ? `<span class="badge ${capBadge} tabular">${fmtPct(r.peserta, target, 1)}</span>` : '<span style="color:var(--text-muted)">-</span>'}
            </td>
            <td class="num tabular" style="color:var(--success);font-weight:700">${fmtNum(r.lulus)}</td>
            <td class="num tabular" style="color:${tidakLulus > 0 ? 'var(--danger)' : 'var(--text-muted)'};font-weight:${tidakLulus > 0 ? '700' : '500'}">${fmtNum(tidakLulus)}</td>
            <td class="num pct-cell">
              <div class="pct-row">
                <div class="pct-bar"><div style="width:${pct.toFixed(1)}%;background:${pctColor(pct)}"></div></div>
                <span class="badge ${pctBadgeClass(pct)} tabular">${fmtPct(r.lulus, r.peserta, 1)}</span>
              </div>
            </td>
            <td style="max-width:190px;font-size:12px;color:${tidakLulus > 0 ? 'var(--danger)' : 'var(--text-muted)'}">${esc(r.keterangan || '-')}</td>
            <td class="center no-print">
              ${
                authed
                  ? `<button class="eval-toggle ${r.sudahEvaluasi ? 'done' : ''}" data-toggle-eval="${esc(r.id)}" title="Klik untuk ubah status evaluasi">
                      ${r.sudahEvaluasi ? '✓ Sudah' : 'Belum'}
                    </button>`
                  : `<span class="eval-static ${r.sudahEvaluasi ? 'done' : ''}">${r.sudahEvaluasi ? '✓ Sudah' : 'Belum'}</span>`
              }
            </td>
            ${
              authed
                ? `<td class="center col-actions no-print">
                    <div class="row-actions">
                      <button class="btn-icon" data-edit="${esc(r.id)}" title="Edit data">
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>
                      </button>
                      <button class="btn-icon delete" data-delete="${esc(r.id)}" title="Hapus data">
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/></svg>
                      </button>
                    </div>
                  </td>`
                : ''
            }
          </tr>
        `;
      })
      .join('');

    return `
      <table class="data-table">
        <thead>
          <tr>
            <th class="center">No</th>
            <th class="sortable ${state.sortKey === 'nama' ? 'sorted' : ''}" data-sort="nama">Nama Pelatihan ${sortArrow('nama')}</th>
            <th class="center sortable ${state.sortKey === 'angkatan' ? 'sorted' : ''}" data-sort="angkatan">Angk. ${sortArrow('angkatan')}</th>
            <th class="sortable ${state.sortKey === 'bulan' ? 'sorted' : ''}" data-sort="bulan">Jadwal Pelaksanaan ${sortArrow('bulan')}</th>
            <th class="num sortable ${state.sortKey === 'peserta' ? 'sorted' : ''}" data-sort="peserta">Peserta ${sortArrow('peserta')}</th>
            <th class="num sortable ${state.sortKey === 'target' ? 'sorted' : ''}" data-sort="target">Target ${sortArrow('target')}</th>
            <th class="num th-wrap sortable ${state.sortKey === 'capaian' ? 'sorted' : ''}" data-sort="capaian">Capaian<br>Target ${sortArrow('capaian')}</th>
            <th class="num sortable ${state.sortKey === 'lulus' ? 'sorted' : ''}" data-sort="lulus">Lulus ${sortArrow('lulus')}</th>
            <th class="num th-wrap sortable ${state.sortKey === 'tidakLulus' ? 'sorted' : ''}" data-sort="tidakLulus">Tidak<br>Lulus ${sortArrow('tidakLulus')}</th>
            <th class="num sortable ${state.sortKey === 'pct' ? 'sorted' : ''}" data-sort="pct">Persentase ${sortArrow('pct')}</th>
            <th>Keterangan</th>
            <th class="center no-print">Evaluasi</th>
            ${authed ? '<th class="center col-actions no-print">Aksi</th>' : ''}
          </tr>
        </thead>
        <tbody>${body}</tbody>
        <tfoot>
          <tr>
            <td colspan="4">TOTAL (${fmtNum(stats.trainings)} Jenis Pelatihan · ${fmtNum(stats.angkatan)} Angkatan)</td>
            <td class="num tabular">${fmtNum(stats.peserta)}</td>
            <td class="num tabular">${getFooterTarget(stats).target > 0 ? fmtNum(getFooterTarget(stats).target) : '-'}</td>
            <td class="num tabular">${getFooterTarget(stats).pct}</td>
            <td class="num tabular">${fmtNum(stats.lulus)}</td>
            <td class="num tabular">${fmtNum(stats.tidakLulus)}</td>
            <td class="num tabular">${fmtPct(stats.lulus, stats.peserta, 2)}</td>
            <td colspan="${authed ? 3 : 2}"></td>
          </tr>
        </tfoot>
      </table>
    `;
  }

  function renderGroupedTable(rows, stats) {
    const groups = groupByTraining(rows);
    if (groups.length === 0) {
      return `<div class="empty-state">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
        <h3>${getYearRecords().length === 0 ? `Belum ada data untuk Tahun ${state.activeYear}` : 'Tidak ada pelatihan yang cocok'}</h3>
        <p style="margin:0">${getYearRecords().length === 0 ? 'Klik tombol "Tambah Data" di atas untuk menambahkan data pelatihan tahun ini.' : 'Ubah kata kunci pencarian atau filter Anda.'}</p>
      </div>`;
    }

    if (state.sortKey !== 'default') {
      const dir = state.sortDir === 'desc' ? -1 : 1;
      groups.sort((a, b) => {
        if (state.sortKey === 'nama') return a.namaPelatihan.localeCompare(b.namaPelatihan, 'id') * dir;
        if (state.sortKey === 'peserta') return (a.peserta - b.peserta) * dir;
        if (state.sortKey === 'lulus') return (a.lulus - b.lulus) * dir;
        if (state.sortKey === 'tidakLulus') return (a.tidakLulus - b.tidakLulus) * dir;
        if (state.sortKey === 'pct') return (a.pct - b.pct) * dir;
        if (state.sortKey === 'target') return ((a.targetTahunan || 0) - (b.targetTahunan || 0)) * dir;
        if (state.sortKey === 'capaian') {
          const ca = a.targetTahunan > 0 ? a.peserta / a.targetTahunan : -1;
          const cb = b.targetTahunan > 0 ? b.peserta / b.targetTahunan : -1;
          return (ca - cb) * dir;
        }
        if (state.sortKey === 'angkatan') return (a.angkatanCount - b.angkatanCount) * dir;
        return 0;
      });
    }

    let body = '';
    groups.forEach((g, idx) => {
      const expanded = state.expandedGroups.has(g.key);
      const sMeta = SATPEL_MAP[g.satpel];
      const gCapBadge = g.targetTahunan <= 0 ? 'neutral' : g.capaianPct >= 100 ? 'ok' : g.capaianPct >= 75 ? 'warn' : 'fail';
      body += `
        <tr class="group-row ${expanded ? 'expanded' : ''}" data-group-toggle="${esc(g.key)}">
          <td class="center tabular" style="color:var(--text-muted);width:48px">${idx + 1}</td>
          <td>
            <button type="button" class="expand-btn no-print" aria-label="Buka rincian">${expanded ? '−' : '+'}</button>
            <span class="training-name" style="display:inline">${esc(g.namaPelatihan)}</span>
            <div style="margin-top:4px;padding-left:29px">
              <span class="satpel-chip ${g.satpel === 'pemerintahan_teknis' ? 'pt' : 'sk'}">${esc(sMeta.shortName)}</span>
            </div>
          </td>
          <td class="center tabular"><span class="badge neutral">${fmtNum(g.angkatanCount)} angkatan</span></td>
          <td class="num tabular"><strong>${fmtNum(g.peserta)}</strong></td>
          <td class="num tabular" style="color:${g.targetTahunan > 0 ? 'var(--navy)' : 'var(--text-muted)'};font-weight:${g.targetTahunan > 0 ? '700' : '500'}">${g.targetTahunan > 0 ? fmtNum(g.targetTahunan) : '-'}</td>
          <td class="num tabular">
            ${g.targetTahunan > 0 ? `<span class="badge ${gCapBadge} tabular">${fmtPct(g.peserta, g.targetTahunan, 1)}</span>` : '<span style="color:var(--text-muted)">-</span>'}
          </td>
          <td class="num tabular" style="color:var(--success);font-weight:700">${fmtNum(g.lulus)}</td>
          <td class="num tabular" style="color:${g.tidakLulus > 0 ? 'var(--danger)' : 'var(--text-muted)'};font-weight:${g.tidakLulus > 0 ? '700' : '500'}">${fmtNum(g.tidakLulus)}</td>
          <td class="num pct-cell">
            <div class="pct-row">
              <div class="pct-bar"><div style="width:${g.pct.toFixed(1)}%;background:${pctColor(g.pct)}"></div></div>
              <span class="badge ${pctBadgeClass(g.pct)} tabular">${fmtPct(g.lulus, g.peserta, 1)}</span>
            </div>
          </td>
          <td class="center tabular no-print" style="font-size:12px;color:var(--text-muted)">${g.evaluasiCount}/${g.angkatanCount}</td>
        </tr>
      `;

      if (expanded) {
        g.items.forEach((item) => {
          const tl = item.peserta - item.lulus;
          const p = pctValue(item.lulus, item.peserta);
          const itTarget = item.targetTahunan || 0;
          const itCap = itTarget > 0 ? (item.peserta / itTarget) * 100 : null;
          const itCapBadge = itCap === null ? 'neutral' : itCap >= 100 ? 'ok' : itCap >= 75 ? 'warn' : 'fail';
          body += `
            <tr class="child-row">
              <td></td>
              <td>
                <div style="font-weight:600;color:var(--text-secondary)">Angkatan ${esc(item.angkatan)}</div>
                <div style="font-size:11.5px;color:var(--text-muted)">${esc(item.jadwal)} <span class="tw-chip" style="margin-left:4px">${QUARTER_MAP[item.triwulan || quarterOfMonth(item.bulan)].short}</span></div>
                ${item.keterangan ? `<div style="font-size:11.5px;color:${tl > 0 ? 'var(--danger)' : 'var(--text-muted)'};margin-top:2px">Ket: ${esc(item.keterangan)}</div>` : ''}
              </td>
              <td class="center tabular" style="font-size:12px;color:var(--text-muted)">Angk. ${esc(item.angkatan)}</td>
              <td class="num tabular">${fmtNum(item.peserta)}</td>
              <td class="num tabular" style="color:${itTarget > 0 ? 'var(--navy)' : 'var(--text-muted)'}">${itTarget > 0 ? fmtNum(itTarget) : '-'}</td>
              <td class="num tabular">${itCap !== null ? `<span class="badge ${itCapBadge} tabular">${fmtPct(item.peserta, itTarget, 1)}</span>` : '<span style="color:var(--text-muted)">-</span>'}</td>
              <td class="num tabular" style="color:var(--success)">${fmtNum(item.lulus)}</td>
              <td class="num tabular" style="color:${tl > 0 ? 'var(--danger)' : 'var(--text-muted)'}">${fmtNum(tl)}</td>
              <td class="num"><span class="badge ${pctBadgeClass(p)} tabular">${fmtPct(item.lulus, item.peserta, 1)}</span></td>
              <td class="center no-print">
                ${
                  isAuthenticated()
                    ? `<div class="row-actions">
                        <button class="btn-icon" data-edit="${esc(item.id)}" title="Edit angkatan">
                          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>
                        </button>
                        <button class="btn-icon delete" data-delete="${esc(item.id)}" title="Hapus angkatan">
                          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/></svg>
                        </button>
                      </div>`
                    : `<span class="eval-static ${item.sudahEvaluasi ? 'done' : ''}">${item.sudahEvaluasi ? '✓ Sudah' : 'Belum'}</span>`
                }
              </td>
            </tr>
          `;
        });
      }
    });

    return `
      <table class="data-table">
        <thead>
          <tr>
            <th class="center">No</th>
            <th class="sortable ${state.sortKey === 'nama' ? 'sorted' : ''}" data-sort="nama">Nama Pelatihan ${sortArrow('nama')}</th>
            <th class="center sortable ${state.sortKey === 'angkatan' ? 'sorted' : ''}" data-sort="angkatan">Jml<br>Angkatan ${sortArrow('angkatan')}</th>
            <th class="center sortable ${state.sortKey === 'peserta' ? 'sorted' : ''}" data-sort="peserta">Total<br>Peserta ${sortArrow('peserta')}</th>
            <th class="center sortable ${state.sortKey === 'target' ? 'sorted' : ''}" data-sort="target">Target ${sortArrow('target')}</th>
            <th class="center sortable ${state.sortKey === 'capaian' ? 'sorted' : ''}" data-sort="capaian">Capaian<br>Target ${sortArrow('capaian')}</th>
            <th class="center sortable ${state.sortKey === 'lulus' ? 'sorted' : ''}" data-sort="lulus">Total<br>Lulus ${sortArrow('lulus')}</th>
            <th class="center sortable ${state.sortKey === 'tidakLulus' ? 'sorted' : ''}" data-sort="tidakLulus">Tidak<br>Lulus ${sortArrow('tidakLulus')}</th>
            <th class="center sortable ${state.sortKey === 'pct' ? 'sorted' : ''}" data-sort="pct">Persentase ${sortArrow('pct')}</th>
            <th class="center no-print">Evaluasi /<br>Aksi</th>
          </tr>
        </thead>
        <tbody>${body}</tbody>
        <tfoot>
          <tr>
            <td colspan="2">TOTAL (${fmtNum(groups.length)} Jenis Pelatihan)</td>
            <td class="center tabular">${fmtNum(stats.angkatan)} angkatan</td>
            <td class="num tabular">${fmtNum(stats.peserta)}</td>
            <td class="num tabular">${getFooterTarget(stats).target > 0 ? fmtNum(getFooterTarget(stats).target) : '-'}</td>
            <td class="num tabular">${getFooterTarget(stats).pct}</td>
            <td class="num tabular">${fmtNum(stats.lulus)}</td>
            <td class="num tabular">${fmtNum(stats.tidakLulus)}</td>
            <td class="num tabular">${fmtPct(stats.lulus, stats.peserta, 2)}</td>
            <td class="no-print"></td>
          </tr>
        </tfoot>
      </table>
    `;
  }

  function bindTableControls(filteredRows) {
    document.getElementById('btnBannerLogin')?.addEventListener('click', () => openLoginModal());
    document.getElementById('btnEditAnnualTarget')?.addEventListener('click', openAnnualTargetModal);
    const searchInput = document.getElementById('searchInput');
    if (searchInput) {
      let timer;
      searchInput.addEventListener('input', (e) => {
        clearTimeout(timer);
        const val = e.target.value;
        timer = setTimeout(() => {
          state.search = val;
          const pos = e.target.selectionStart;
          renderDataPage();
          const newInput = document.getElementById('searchInput');
          if (newInput) {
            newInput.focus();
            newInput.setSelectionRange(pos, pos);
          }
        }, 120);
      });
    }

    const bindSelect = (id, key) => {
      const node = document.getElementById(id);
      if (node) {
        node.addEventListener('change', (e) => {
          state[key] = e.target.value;
          renderDataPage();
        });
      }
    };
    bindSelect('filterSatpel', 'filterSatpel');
    const twFilter = document.getElementById('filterTriwulan');
    if (twFilter) {
      twFilter.addEventListener('change', (e) => {
        state.filterTriwulan = e.target.value;
        if (state.filterTriwulan !== 'all' && state.filterBulan !== 'all') {
          if (quarterOfMonth(state.filterBulan) !== Number(state.filterTriwulan)) {
            state.filterBulan = 'all';
          }
        }
        renderDataPage();
      });
    }
    bindSelect('filterBulan', 'filterBulan');
    bindSelect('filterStatus', 'filterStatus');
    bindSelect('filterEval', 'filterEval');

    const clearBtn = document.getElementById('btnClearFilters');
    if (clearBtn) {
      clearBtn.addEventListener('click', () => {
        state.search = '';
        state.filterSatpel = 'all';
        state.filterTriwulan = 'all';
        state.filterBulan = 'all';
        state.filterStatus = 'all';
        state.filterEval = 'all';
        state.sortKey = 'default';
        state.sortDir = 'asc';
        renderDataPage();
      });
    }

    el.viewRoot.querySelectorAll('.view-toggle button[data-mode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.tableMode = btn.dataset.mode;
        renderDataPage();
      });
    });

    const expandAllBtn = document.getElementById('btnExpandAll');
    if (expandAllBtn) {
      expandAllBtn.addEventListener('click', () => {
        if (state.expandedGroups.size > 0) {
          state.expandedGroups.clear();
        } else {
          groupByTraining(filteredRows).forEach((g) => state.expandedGroups.add(g.key));
        }
        renderDataPage();
      });
    }

    el.viewRoot.querySelectorAll('th.sortable[data-sort]').forEach((th) => {
      th.addEventListener('click', () => {
        const key = th.dataset.sort;
        if (state.sortKey === key) {
          state.sortDir = state.sortDir === 'asc' ? 'desc' : 'asc';
        } else {
          state.sortKey = key;
          state.sortDir = ['peserta', 'lulus', 'tidakLulus'].includes(key) ? 'desc' : 'asc';
        }
        renderDataPage();
      });
    });

    el.viewRoot.querySelectorAll('tr[data-group-toggle]').forEach((tr) => {
      tr.addEventListener('click', () => {
        const key = tr.dataset.groupToggle;
        if (state.expandedGroups.has(key)) state.expandedGroups.delete(key);
        else state.expandedGroups.add(key);
        renderDataPage();
      });
    });

    el.viewRoot.querySelectorAll('[data-toggle-eval]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        if (!requireAuth('Login sebagai admin untuk mengubah status evaluasi.')) return;
        const rec = getYearRecords().find((r) => r.id === btn.dataset.toggleEval);
        if (!rec) return;
        rec.sudahEvaluasi = !rec.sudahEvaluasi;
        saveRecords();
        renderDataPage();
      });
    });

    el.viewRoot.querySelectorAll('[data-edit]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        openRecordModal(btn.dataset.edit);
      });
    });

    el.viewRoot.querySelectorAll('[data-delete]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        promptDelete(btn.dataset.delete);
      });
    });
  }

  // ==================== CRUD MODAL ====================
  function refreshTrainingDatalist() {
    const allNames = [];
    state.years.forEach((yr) => {
      getYearRecords(yr).forEach((r) => allNames.push(r.namaPelatihan));
    });
    const names = Array.from(new Set(allNames)).sort((a, b) => a.localeCompare(b, 'id'));
    el.trainingNameList.innerHTML = names.map((n) => `<option value="${esc(n)}"></option>`).join('');
  }

  function updateFormPreview() {
    const p = Number(el.fieldPeserta.value) || 0;
    const l = Number(el.fieldLulus.value) || 0;
    const t = Math.max(0, Number(el.fieldTarget.value) || 0);
    const tl = p - l;
    el.previewTidakLulus.textContent = p > 0 && tl >= 0 ? fmtNum(tl) : '-';
    el.previewTidakLulus.className = 'tabular ' + (tl > 0 ? 'fail' : '');

    if (t > 0 && p > 0) {
      const cap = (p / t) * 100;
      el.previewCapaian.textContent = fmtPct(p, t, 2);
      el.previewCapaian.style.color = cap >= 100 ? 'var(--success)' : cap >= 75 ? 'var(--warning)' : 'var(--danger)';
    } else {
      el.previewCapaian.textContent = '-';
      el.previewCapaian.style.color = 'var(--text-muted)';
    }

    if (p > 0 && l >= 0 && l <= p) {
      const pct = pctValue(l, p);
      el.previewPersentase.textContent = fmtPct(l, p, 2);
      el.previewPersentase.className = 'tabular';
      el.previewPersentase.style.color = pctColor(pct);
      el.previewStatus.textContent = tl === 0 ? 'Lulus 100%' : 'Ada Tidak Lulus';
      el.previewStatus.style.color = tl === 0 ? 'var(--success)' : 'var(--danger)';
    } else {
      el.previewPersentase.textContent = '-';
      el.previewPersentase.style.color = 'var(--text-muted)';
      el.previewStatus.textContent = l > p ? 'Tidak Valid' : '-';
      el.previewStatus.style.color = l > p ? 'var(--danger)' : 'var(--text-muted)';
    }
  }

  function openRecordModal(id = null) {
    if (!requireAuth(id ? 'Login sebagai admin untuk mengedit data pelatihan.' : 'Login sebagai admin untuk menambahkan data pelatihan.', () => openRecordModal(id))) return;
    el.recordFormError.classList.remove('visible');
    el.recordFormError.textContent = '';

    if (id) {
      const rec = getYearRecords().find((r) => r.id === id);
      if (!rec) return;
      el.recordModalTitle.textContent = `Edit Data Pelatihan (${rec.tahun})`;
      el.fieldId.value = rec.id;
      el.fieldTahun.value = String(rec.tahun);
      el.fieldSatpel.value = rec.satpel;
      el.fieldBulan.value = String(rec.bulan);
      el.fieldTriwulan.value = String(rec.triwulan || quarterOfMonth(rec.bulan));
      el.fieldNama.value = rec.namaPelatihan;
      el.fieldAngkatan.value = rec.angkatan;
      el.fieldJadwal.value = rec.jadwal;
      if (el.fieldLokasi) el.fieldLokasi.value = rec.lokasi || '';
      el.fieldPeserta.value = rec.peserta;
      el.fieldLulus.value = rec.lulus;
      el.fieldTarget.value = rec.targetTahunan > 0 ? rec.targetTahunan : '';
      el.fieldKeterangan.value = rec.keterangan;
      el.fieldEvaluasi.checked = rec.sudahEvaluasi;
    } else {
      el.recordModalTitle.textContent = `Tambah Data Pelatihan (${state.activeYear})`;
      el.recordForm.reset();
      el.fieldId.value = '';
      el.fieldTahun.value = String(state.activeYear);
      el.fieldSatpel.value =
        state.view === 'sosial_kultural' ? 'sosial_kultural' : 'pemerintahan_teknis';
      const defaultMonth =
        state.filterBulan !== 'all'
          ? Number(state.filterBulan)
          : state.filterTriwulan !== 'all'
          ? QUARTER_MAP[Number(state.filterTriwulan)].months[0]
          : new Date().getMonth() + 1;
      el.fieldBulan.value = String(defaultMonth);
      el.fieldTriwulan.value = String(quarterOfMonth(defaultMonth));
      if (el.fieldLokasi) el.fieldLokasi.value = '';
      el.fieldPeserta.value = 30;
      el.fieldLulus.value = 30;
      el.fieldTarget.value = 30;
      el.fieldEvaluasi.checked = false;
    }
    const lockedSatpel = getSessionLockedSatpel();
    if (lockedSatpel && (lockedSatpel === 'pemerintahan_teknis' || lockedSatpel === 'sosial_kultural')) {
      el.fieldSatpel.value = lockedSatpel;
      el.fieldSatpel.disabled = true;
    } else {
      el.fieldSatpel.disabled = false;
    }
    updateFormPreview();
    closeCalendarPanel();
    el.recordModal.classList.add('open');
    setTimeout(() => el.fieldNama.focus(), 80);
  }

  function closeRecordModal() {
    closeCalendarPanel();
    el.recordModal.classList.remove('open');
  }

  // ==================== INTERACTIVE CALENDAR PICKER ====================
  const calState = {
    open: false,
    viewYear: 2026,
    viewMonth: 0, // 0-indexed (0 = Jan)
    startDate: null, // Date (local midnight)
    endDate: null,
    hoverDate: null,
  };

  function makeLocalDate(y, m, d) {
    return new Date(y, m, d, 0, 0, 0, 0);
  }

  function sameDay(a, b) {
    return a && b && a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
  }

  function dateTime(d) {
    return d ? makeLocalDate(d.getFullYear(), d.getMonth(), d.getDate()).getTime() : 0;
  }

  function monthIdFromIndoName(name) {
    if (!name) return null;
    const s = String(name).toLowerCase().trim();
    const map = [
      ['jan', 0], ['feb', 1], ['mar', 2], ['apr', 3], ['mei', 4], ['may', 4],
      ['jun', 5], ['jul', 6], ['agu', 7], ['ags', 7], ['aug', 7], ['sep', 8],
      ['okt', 9], ['oct', 9], ['nov', 10], ['des', 11], ['dec', 11],
    ];
    for (const [k, v] of map) {
      if (s.startsWith(k)) return v;
    }
    return null;
  }

  function formatShortDate(d) {
    if (!d) return 'Pilih tanggal';
    return `${d.getDate()} ${MONTH_MAP[d.getMonth() + 1].short} ${d.getFullYear()}`;
  }

  function formatIndonesianSchedule(start, end) {
    if (!start) return '';
    const sd = start.getDate();
    const sm = MONTH_MAP[start.getMonth() + 1].name;
    const sy = start.getFullYear();
    if (!end || sameDay(start, end)) {
      return `${sd} ${sm} ${sy}`;
    }
    const ed = end.getDate();
    const em = MONTH_MAP[end.getMonth() + 1].name;
    const ey = end.getFullYear();
    if (sy === ey && start.getMonth() === end.getMonth()) {
      return `${sd} s.d. ${ed} ${sm} ${sy}`;
    }
    if (sy === ey) {
      return `${sd} ${sm} s.d. ${ed} ${em} ${sy}`;
    }
    return `${sd} ${sm} ${sy} s.d. ${ed} ${em} ${ey}`;
  }

  function parseScheduleText(text, fallbackYear) {
    const s = String(text || '').trim();
    if (!s) return { startDate: null, endDate: null };
    const monthRe = '(Januari|Februari|Maret|April|Mei|Juni|Juli|Agustus|September|Oktober|November|Novemer|Desember|Jan|Feb|Mar|Apr|Jun|Jul|Agu|Ags|Sep|Okt|Nov|Des)';
    const sepRe = '(?:s\\.d\\.?|sd|sampai|-|–|—)';
    // 1. "28 Desember 2026 s.d. 3 Januari 2027"
    const reFull = new RegExp(`(\\d{1,2})\\s+${monthRe}\\s+(\\d{4})\\s*${sepRe}\\s*(\\d{1,2})\\s+${monthRe}\\s+(\\d{4})`, 'i');
    let m = s.match(reFull);
    if (m) {
      const m1 = monthIdFromIndoName(m[2]);
      const m2 = monthIdFromIndoName(m[5]);
      if (m1 !== null && m2 !== null) {
        return {
          startDate: makeLocalDate(Number(m[3]), m1, Number(m[1])),
          endDate: makeLocalDate(Number(m[6]), m2, Number(m[4])),
        };
      }
    }
    // 2. "27 April s.d. 5 Mei 2026" (optional year)
    const reDiffMonth = new RegExp(`(\\d{1,2})\\s+${monthRe}\\s*${sepRe}\\s*(\\d{1,2})\\s+${monthRe}(?:\\s+(\\d{4}))?`, 'i');
    m = s.match(reDiffMonth);
    if (m) {
      const m1 = monthIdFromIndoName(m[2]);
      const m2 = monthIdFromIndoName(m[4]);
      const yr = Number(m[5]) || fallbackYear;
      if (m1 !== null && m2 !== null) {
        return {
          startDate: makeLocalDate(yr, m1, Number(m[1])),
          endDate: makeLocalDate(yr, m2, Number(m[3])),
        };
      }
    }
    // 3. "3 s.d. 5 Februari 2026" (optional year)
    const reSameMonth = new RegExp(`(\\d{1,2})\\s*${sepRe}\\s*(\\d{1,2})\\s+${monthRe}(?:\\s+(\\d{4}))?`, 'i');
    m = s.match(reSameMonth);
    if (m) {
      const m1 = monthIdFromIndoName(m[3]);
      const yr = Number(m[4]) || fallbackYear;
      if (m1 !== null) {
        return {
          startDate: makeLocalDate(yr, m1, Number(m[1])),
          endDate: makeLocalDate(yr, m1, Number(m[2])),
        };
      }
    }
    // 4. Single date "15 Januari 2027"
    const reSingle = new RegExp(`(\\d{1,2})\\s+${monthRe}(?:\\s+(\\d{4}))?`, 'i');
    m = s.match(reSingle);
    if (m) {
      const m1 = monthIdFromIndoName(m[2]);
      const yr = Number(m[3]) || fallbackYear;
      if (m1 !== null) {
        const d = makeLocalDate(yr, m1, Number(m[1]));
        return { startDate: d, endDate: d };
      }
    }
    return { startDate: null, endDate: null };
  }

  function populateCalendarSelects() {
    const monthOpts = META.months
      .map((m, idx) => `<option value="${idx}">${m.name}</option>`)
      .join('');
    const yearSet = new Set([2025, 2026, 2027, 2028, 2029, ...state.years]);
    state.years.forEach((y) => {
      yearSet.add(y - 1);
      yearSet.add(y + 1);
    });
    const years = Array.from(yearSet).sort((a, b) => a - b);
    const yearOpts = years.map((y) => `<option value="${y}">${y}</option>`).join('');
    el.calMonthSelect.innerHTML = monthOpts;
    el.calYearSelect.innerHTML = yearOpts;
    if (el.wCalMonthSelect) el.wCalMonthSelect.innerHTML = monthOpts;
    if (el.wCalYearSelect) el.wCalYearSelect.innerHTML = yearOpts;
  }

  const wCalState = {
    open: false,
    viewYear: 2026,
    viewMonth: 0,
    startDate: null,
    endDate: null,
    hoverDate: null,
  };

  function openWCalendarPanel() {
    const formYear = Number(el.wFieldTahun.value) || state.activeYear;
    const formMonthIdx = Math.max(0, Math.min(11, (Number(el.wFieldBulan.value) || 1) - 1));
    const parsed = parseScheduleText(el.wFieldTanggal.value, formYear);
    wCalState.startDate = parsed.startDate;
    wCalState.endDate = parsed.endDate;
    wCalState.hoverDate = null;

    if (parsed.startDate) {
      wCalState.viewYear = parsed.startDate.getFullYear();
      wCalState.viewMonth = parsed.startDate.getMonth();
    } else {
      wCalState.viewYear = formYear;
      wCalState.viewMonth = formMonthIdx;
    }

    wCalState.open = true;
    el.wCalendarPanel.hidden = false;
    el.wBtnToggleCalendar.classList.add('active');
    el.wBtnToggleCalendar.setAttribute('aria-expanded', 'true');
    renderWCalendar();
    setTimeout(() => {
      el.wCalendarPanel.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }, 30);
  }

  function closeWCalendarPanel() {
    wCalState.open = false;
    if (el.wCalendarPanel) el.wCalendarPanel.hidden = true;
    if (el.wBtnToggleCalendar) {
      el.wBtnToggleCalendar.classList.remove('active');
      el.wBtnToggleCalendar.setAttribute('aria-expanded', 'false');
    }
    wCalState.hoverDate = null;
  }

  function renderWCalendar() {
    if (!wCalState.open) return;

    if (![...el.wCalYearSelect.options].some((o) => Number(o.value) === wCalState.viewYear)) {
      const opt = document.createElement('option');
      opt.value = String(wCalState.viewYear);
      opt.textContent = String(wCalState.viewYear);
      el.wCalYearSelect.appendChild(opt);
    }
    el.wCalMonthSelect.value = String(wCalState.viewMonth);
    el.wCalYearSelect.value = String(wCalState.viewYear);

    el.wCalStartText.textContent = formatShortDate(wCalState.startDate);
    el.wCalEndText.textContent = wCalState.endDate
      ? formatShortDate(wCalState.endDate)
      : wCalState.startDate
      ? formatShortDate(wCalState.startDate)
      : 'Pilih tanggal';
    el.wCalStartChip.classList.toggle('active', Boolean(wCalState.startDate));
    el.wCalEndChip.classList.toggle('active', Boolean(wCalState.endDate));

    if (!wCalState.startDate) {
      el.wCalStepHint.textContent = 'Klik tanggal mulai';
    } else if (!wCalState.endDate) {
      el.wCalStepHint.textContent = 'Klik tanggal selesai';
    } else {
      el.wCalStepHint.textContent = sameDay(wCalState.startDate, wCalState.endDate)
        ? '1 hari dipilih'
        : `${Math.round((dateTime(wCalState.endDate) - dateTime(wCalState.startDate)) / 86400000) + 1} hari dipilih`;
    }

    const firstOfMonth = makeLocalDate(wCalState.viewYear, wCalState.viewMonth, 1);
    const startOffset = (firstOfMonth.getDay() + 6) % 7;
    const gridStart = makeLocalDate(wCalState.viewYear, wCalState.viewMonth, 1 - startOffset);
    const today = new Date();
    const todayLocal = makeLocalDate(today.getFullYear(), today.getMonth(), today.getDate());
    const startMs = dateTime(wCalState.startDate);
    const endMs = dateTime(wCalState.endDate);
    const hoverMs = dateTime(wCalState.hoverDate);

    let html = '';
    for (let i = 0; i < 42; i++) {
      const d = makeLocalDate(gridStart.getFullYear(), gridStart.getMonth(), gridStart.getDate() + i);
      const ms = d.getTime();
      const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      const cls = ['cal-day'];
      if (d.getMonth() !== wCalState.viewMonth) cls.push('other-month');
      const dow = d.getDay();
      if (dow === 0 || dow === 6) cls.push('weekend');
      if (sameDay(d, todayLocal)) cls.push('today');

      const hasFullRange = wCalState.startDate && wCalState.endDate && startMs !== endMs;
      if (wCalState.startDate && ms === startMs) {
        cls.push('selected-start');
        if (hasFullRange) cls.push('has-range');
      }
      if (wCalState.endDate && ms === endMs) {
        cls.push('selected-end');
        if (hasFullRange) cls.push('has-range');
      }
      if (hasFullRange && ms > startMs && ms < endMs) {
        cls.push('in-range');
      } else if (wCalState.startDate && !wCalState.endDate && wCalState.hoverDate) {
        const lo = Math.min(startMs, hoverMs);
        const hi = Math.max(startMs, hoverMs);
        if (ms > lo && ms < hi) cls.push('in-range-preview');
      }

      html += `<button type="button" class="${cls.join(' ')}" data-date="${iso}">${d.getDate()}</button>`;
    }
    el.wCalDaysGrid.innerHTML = html;

    el.wCalDaysGrid.querySelectorAll('.cal-day').forEach((btn) => {
      btn.addEventListener('click', () => {
        const [yy, mm, dd] = btn.dataset.date.split('-').map(Number);
        const picked = makeLocalDate(yy, mm - 1, dd);

        if (!wCalState.startDate || (wCalState.startDate && wCalState.endDate)) {
          wCalState.startDate = picked;
          wCalState.endDate = null;
          wCalState.hoverDate = null;
        } else {
          if (dateTime(picked) < dateTime(wCalState.startDate)) {
            wCalState.endDate = wCalState.startDate;
            wCalState.startDate = picked;
          } else {
            wCalState.endDate = picked;
          }
          wCalState.hoverDate = null;
        }

        el.wFieldTanggal.value = formatIndonesianSchedule(wCalState.startDate, wCalState.endDate || wCalState.startDate);
        el.wFieldBulan.value = String(wCalState.startDate.getMonth() + 1);
        el.wFieldMinggu.value = String(getCalendarWeekOfMonth(wCalState.startDate));
        if (picked.getMonth() !== wCalState.viewMonth || picked.getFullYear() !== wCalState.viewYear) {
          wCalState.viewMonth = picked.getMonth();
          wCalState.viewYear = picked.getFullYear();
        }
        renderWCalendar();
      });

      btn.addEventListener('mouseenter', () => {
        if (wCalState.startDate && !wCalState.endDate) {
          const [yy, mm, dd] = btn.dataset.date.split('-').map(Number);
          wCalState.hoverDate = makeLocalDate(yy, mm - 1, dd);
          el.wCalDaysGrid.querySelectorAll('.cal-day').forEach((cell) => {
            const [cy, cm, cd] = cell.dataset.date.split('-').map(Number);
            const cms = makeLocalDate(cy, cm - 1, cd).getTime();
            const lo = Math.min(dateTime(wCalState.startDate), dateTime(wCalState.hoverDate));
            const hi = Math.max(dateTime(wCalState.startDate), dateTime(wCalState.hoverDate));
            cell.classList.toggle('in-range-preview', cms > lo && cms < hi);
          });
        }
      });
    });
  }

  function openCalendarPanel() {
    const formYear = Number(el.fieldTahun.value) || state.activeYear;
    const formMonthIdx = Math.max(0, Math.min(11, (Number(el.fieldBulan.value) || 1) - 1));
    const parsed = parseScheduleText(el.fieldJadwal.value, formYear);
    calState.startDate = parsed.startDate;
    calState.endDate = parsed.endDate;
    calState.hoverDate = null;

    if (parsed.startDate) {
      calState.viewYear = parsed.startDate.getFullYear();
      calState.viewMonth = parsed.startDate.getMonth();
    } else {
      calState.viewYear = formYear;
      calState.viewMonth = formMonthIdx;
    }

    calState.open = true;
    el.scheduleCalendarPanel.hidden = false;
    el.btnToggleCalendar.classList.add('active');
    el.btnToggleCalendar.setAttribute('aria-expanded', 'true');
    renderCalendar();
    setTimeout(() => {
      el.scheduleCalendarPanel.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }, 30);
  }

  function closeCalendarPanel() {
    calState.open = false;
    el.scheduleCalendarPanel.hidden = true;
    el.btnToggleCalendar.classList.remove('active');
    el.btnToggleCalendar.setAttribute('aria-expanded', 'false');
    calState.hoverDate = null;
  }

  function renderCalendar() {
    if (!calState.open) return;

    // Ensure year option exists
    if (![...el.calYearSelect.options].some((o) => Number(o.value) === calState.viewYear)) {
      const opt = document.createElement('option');
      opt.value = String(calState.viewYear);
      opt.textContent = String(calState.viewYear);
      el.calYearSelect.appendChild(opt);
    }
    el.calMonthSelect.value = String(calState.viewMonth);
    el.calYearSelect.value = String(calState.viewYear);

    // Hint chips
    el.calStartText.textContent = formatShortDate(calState.startDate);
    el.calEndText.textContent = calState.endDate
      ? formatShortDate(calState.endDate)
      : calState.startDate
      ? formatShortDate(calState.startDate)
      : 'Pilih tanggal';
    el.calStartChip.classList.toggle('active', Boolean(calState.startDate));
    el.calEndChip.classList.toggle('active', Boolean(calState.endDate));

    if (!calState.startDate) {
      el.calStepHint.textContent = 'Klik tanggal mulai';
    } else if (!calState.endDate) {
      el.calStepHint.textContent = 'Klik tanggal selesai';
    } else {
      el.calStepHint.textContent = sameDay(calState.startDate, calState.endDate)
        ? '1 hari dipilih'
        : `${Math.round((dateTime(calState.endDate) - dateTime(calState.startDate)) / 86400000) + 1} hari dipilih`;
    }

    // Build 42-day grid (Monday first)
    const firstOfMonth = makeLocalDate(calState.viewYear, calState.viewMonth, 1);
    const startOffset = (firstOfMonth.getDay() + 6) % 7; // Mon=0 ... Sun=6
    const gridStart = makeLocalDate(calState.viewYear, calState.viewMonth, 1 - startOffset);
    const today = new Date();
    const todayLocal = makeLocalDate(today.getFullYear(), today.getMonth(), today.getDate());

    const startMs = dateTime(calState.startDate);
    const endMs = dateTime(calState.endDate);
    const hoverMs = dateTime(calState.hoverDate);

    let html = '';
    for (let i = 0; i < 42; i++) {
      const d = makeLocalDate(gridStart.getFullYear(), gridStart.getMonth(), gridStart.getDate() + i);
      const ms = d.getTime();
      const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      const cls = ['cal-day'];
      if (d.getMonth() !== calState.viewMonth) cls.push('other-month');
      const dow = d.getDay();
      if (dow === 0 || dow === 6) cls.push('weekend');
      if (sameDay(d, todayLocal)) cls.push('today');

      const hasFullRange = calState.startDate && calState.endDate && startMs !== endMs;
      if (calState.startDate && ms === startMs) {
        cls.push('selected-start');
        if (hasFullRange) cls.push('has-range');
      }
      if (calState.endDate && ms === endMs) {
        cls.push('selected-end');
        if (hasFullRange) cls.push('has-range');
      }
      if (hasFullRange && ms > startMs && ms < endMs) {
        cls.push('in-range');
      } else if (calState.startDate && !calState.endDate && calState.hoverDate) {
        const lo = Math.min(startMs, hoverMs);
        const hi = Math.max(startMs, hoverMs);
        if (ms > lo && ms < hi) cls.push('in-range-preview');
      }

      html += `<button type="button" class="${cls.join(' ')}" data-date="${iso}">${d.getDate()}</button>`;
    }
    el.calDaysGrid.innerHTML = html;

    el.calDaysGrid.querySelectorAll('.cal-day').forEach((btn) => {
      btn.addEventListener('click', () => {
        const [yy, mm, dd] = btn.dataset.date.split('-').map(Number);
        const picked = makeLocalDate(yy, mm - 1, dd);

        if (!calState.startDate || (calState.startDate && calState.endDate)) {
          calState.startDate = picked;
          calState.endDate = null;
          calState.hoverDate = null;
        } else {
          if (dateTime(picked) < dateTime(calState.startDate)) {
            calState.endDate = calState.startDate;
            calState.startDate = picked;
          } else {
            calState.endDate = picked;
          }
          calState.hoverDate = null;
        }

        // Sync directly to input, Bulan & Triwulan dropdown
        el.fieldJadwal.value = formatIndonesianSchedule(calState.startDate, calState.endDate || calState.startDate);
        const startMonth = calState.startDate.getMonth() + 1;
        el.fieldBulan.value = String(startMonth);
        el.fieldTriwulan.value = String(quarterOfMonth(startMonth));
        if (picked.getMonth() !== calState.viewMonth || picked.getFullYear() !== calState.viewYear) {
          calState.viewMonth = picked.getMonth();
          calState.viewYear = picked.getFullYear();
        }
        renderCalendar();
      });

      btn.addEventListener('mouseenter', () => {
        if (calState.startDate && !calState.endDate) {
          const [yy, mm, dd] = btn.dataset.date.split('-').map(Number);
          calState.hoverDate = makeLocalDate(yy, mm - 1, dd);
          el.calDaysGrid.querySelectorAll('.cal-day').forEach((cell) => {
            const [cy, cm, cd] = cell.dataset.date.split('-').map(Number);
            const cms = makeLocalDate(cy, cm - 1, cd).getTime();
            const lo = Math.min(dateTime(calState.startDate), dateTime(calState.hoverDate));
            const hi = Math.max(dateTime(calState.startDate), dateTime(calState.hoverDate));
            cell.classList.toggle('in-range-preview', cms > lo && cms < hi);
          });
        }
      });
    });
  }

  function getCalendarWeekOfMonth(d) {
    const firstOfMonth = makeLocalDate(d.getFullYear(), d.getMonth(), 1);
    const startOffset = (firstOfMonth.getDay() + 6) % 7; // Senin=0 .. Minggu=6
    return Math.min(5, Math.floor((d.getDate() - 1 + startOffset) / 7) + 1);
  }

  function datesOverlap(aStart, aEnd, bStart, bEnd) {
    if (!aStart || !aEnd || !bStart || !bEnd) return false;
    return dateTime(aStart) <= dateTime(bEnd) && dateTime(bStart) <= dateTime(aEnd);
  }

  function syncWeeklyFromTrainingRecord(record) {
    if (!record || !record.id) return;
    // Remove previous auto-synced weekly entries for this training record
    Object.keys(state.weeklyByYear).forEach((yr) => {
      if (Array.isArray(state.weeklyByYear[yr])) {
        state.weeklyByYear[yr] = state.weeklyByYear[yr].filter((w) => w.linkedRecordId !== record.id);
      }
    });

    const angNum = String(record.angkatan || '').trim().replace(/^angkatan\s+/i, '');
    const angStr = `Angkatan ${angNum}`;
    const namaKegiatan = `${record.namaPelatihan} (${angStr})`;
    const lokasi = record.lokasi || '-';
    const recKey = parseWeeklyNameAndAngkatan(record.namaPelatihan, angNum);
    const { startDate, endDate } = parseScheduleText(record.jadwal, record.tahun);

    const upsertWeeklyBucket = (yr, mo, wk, tanggalStr, bStart, bEnd) => {
      const list = getWeeklyRecords(yr);
      // Cek apakah sudah ada jadwal (manual/sebelumnya) dengan pelatihan & angkatan yang sama di bulan yang sama
      const existingIdx = list.findIndex((w) => {
        if (w.satpel !== record.satpel || w.bulan !== mo) return false;
        const wkKey = parseWeeklyNameAndAngkatan(w.namaKegiatan, w.angkatan);
        if (wkKey.base !== recKey.base || wkKey.ang !== recKey.ang) return false;
        if (w.minggu === wk) return true;
        if (String(w.tanggal || '').trim().toLowerCase() === String(tanggalStr || '').trim().toLowerCase()) return true;
        const wParsed = parseScheduleText(w.tanggal, yr);
        return datesOverlap(wParsed.startDate, wParsed.endDate, bStart, bEnd);
      });

      if (existingIdx !== -1) {
        const cur = list[existingIdx];
        list[existingIdx] = normalizeWeeklyRecord({
          ...cur,
          minggu: wk,
          angkatan: cur.angkatan || angNum,
          lokasi: cur.lokasi && cur.lokasi !== '-' ? cur.lokasi : lokasi,
          peserta: cur.peserta !== null && cur.peserta > 0 ? cur.peserta : record.peserta,
          linkedRecordId: record.id,
        }, yr);
        return;
      }

      list.push(
        normalizeWeeklyRecord({
          tahun: yr,
          satpel: record.satpel,
          bulan: mo,
          minggu: wk,
          namaKegiatan,
          angkatan: angNum,
          tanggal: tanggalStr,
          waktu: '07.30 – 16.15 WIB',
          lokasi,
          peserta: record.peserta,
          linkedRecordId: record.id,
        }, yr)
      );
    };

    const buckets = new Map();
    if (startDate && endDate && dateTime(endDate) >= dateTime(startDate)) {
      const totalDays = Math.min(180, Math.round((dateTime(endDate) - dateTime(startDate)) / 86400000) + 1);
      for (let i = 0; i < totalDays; i++) {
        const d = makeLocalDate(startDate.getFullYear(), startDate.getMonth(), startDate.getDate() + i);
        const yr = d.getFullYear();
        const mo = d.getMonth() + 1;
        const wk = getCalendarWeekOfMonth(d);
        const key = `${yr}-${mo}-${wk}`;
        if (!buckets.has(key)) {
          buckets.set(key, { tahun: yr, bulan: mo, minggu: wk, start: d, end: d });
        } else {
          buckets.get(key).end = d;
        }
      }
    }

    if (buckets.size === 0) {
      const yr = Number(record.tahun) || state.activeYear;
      const mo = Number(record.bulan) || 1;
      upsertWeeklyBucket(yr, mo, 1, record.jadwal, null, null);
    } else {
      buckets.forEach((b) => {
        upsertWeeklyBucket(b.tahun, b.bulan, b.minggu, formatIndonesianSchedule(b.start, b.end), b.start, b.end);
      });
    }

    saveWeeklyRecords();
  }

  function handleRecordSubmit(e) {
    e.preventDefault();
    const peserta = Number(el.fieldPeserta.value);
    const lulus = Number(el.fieldLulus.value);
    const targetRaw = el.fieldTarget.value.trim();
    const targetTahunan = targetRaw === '' ? 0 : Math.max(0, Math.round(Number(targetRaw) || 0));
    const nama = el.fieldNama.value.trim();
    const angkatan = el.fieldAngkatan.value.trim();
    const jadwal = el.fieldJadwal.value.trim();

    if (!nama || !angkatan || !jadwal) {
      showFormError('Nama pelatihan, angkatan, dan jadwal wajib diisi.');
      return;
    }
    if (!Number.isInteger(peserta) || peserta <= 0) {
      showFormError('Jumlah peserta harus bilangan bulat lebih dari 0.');
      return;
    }
    if (!Number.isInteger(lulus) || lulus < 0 || lulus > peserta) {
      showFormError('Jumlah peserta lulus harus antara 0 sampai jumlah peserta.');
      return;
    }

    const id = el.fieldId.value;
    const targetYear = state.years.includes(Number(el.fieldTahun.value))
      ? Number(el.fieldTahun.value)
      : state.activeYear;
    const lockedSatpel = getSessionLockedSatpel();
    const satpelVal = (lockedSatpel && (lockedSatpel === 'pemerintahan_teknis' || lockedSatpel === 'sosial_kultural'))
      ? lockedSatpel
      : el.fieldSatpel.value;
    const payload = {
      tahun: targetYear,
      satpel: satpelVal,
      triwulan: Number(el.fieldTriwulan.value) || quarterOfMonth(el.fieldBulan.value),
      bulan: Number(el.fieldBulan.value),
      namaPelatihan: nama,
      angkatan,
      jadwal,
      lokasi: el.fieldLokasi ? el.fieldLokasi.value.trim() : '',
      peserta,
      lulus,
      targetTahunan,
      keterangan: el.fieldKeterangan.value.trim(),
      sudahEvaluasi: el.fieldEvaluasi.checked,
    };

    let savedRecord = null;
    if (id) {
      const oldList = getYearRecords(state.activeYear);
      const idx = oldList.findIndex((r) => r.id === id);
      if (idx !== -1) {
        const updated = { ...oldList[idx], ...payload };
        savedRecord = updated;
        if (targetYear !== state.activeYear) {
          oldList.splice(idx, 1);
          getYearRecords(targetYear).push(updated);
          state.activeYear = targetYear;
          try { localStorage.setItem(ACTIVE_YEAR_KEY, String(targetYear)); } catch (err) { /* ignore */ }
          toast(`Data dipindahkan ke Tahun ${targetYear}.`, 'success');
        } else {
          oldList[idx] = updated;
          toast('Data pelatihan berhasil diperbarui.', 'success');
        }
      }
    } else {
      savedRecord = { id: genId(), no: 0, ...payload };
      getYearRecords(targetYear).push(savedRecord);
      if (targetYear !== state.activeYear) {
        state.activeYear = targetYear;
        try { localStorage.setItem(ACTIVE_YEAR_KEY, String(targetYear)); } catch (err) { /* ignore */ }
      }
      toast(`Data pelatihan Tahun ${targetYear} berhasil ditambahkan & disinkronkan ke Anggaran Bangkom serta Jadwal Mingguan UPT.`, 'success');
    }

    if (savedRecord && window.HonorModule && typeof window.HonorModule.syncFromTrainingRecord === 'function') {
      window.HonorModule.syncFromTrainingRecord({
        recordId: savedRecord.id,
        namaPelatihan: savedRecord.namaPelatihan,
        satpel: savedRecord.satpel,
        angkatan: savedRecord.angkatan,
        jadwal: savedRecord.jadwal,
        tahun: savedRecord.tahun,
      });
    }
    if (savedRecord) {
      syncWeeklyFromTrainingRecord(savedRecord);
    }

    saveRecords();
    closeRecordModal();
    render();
  }

  function showFormError(msg) {
    el.recordFormError.textContent = msg;
    el.recordFormError.classList.add('visible');
  }

  function promptDelete(id) {
    if (!requireAuth('Login sebagai admin untuk menghapus data pelatihan.', () => promptDelete(id))) return;
    const yearAtDelete = state.activeYear;
    const list = getYearRecords(yearAtDelete);
    const rec = list.find((r) => r.id === id);
    if (!rec) return;
    openConfirm(
      'Hapus Data Angkatan?',
      `Anda akan menghapus "${rec.namaPelatihan}" Angkatan ${rec.angkatan} (${fmtNum(rec.peserta)} peserta) dari Tahun ${yearAtDelete}.`,
      () => {
        const idx = list.findIndex((r) => r.id === id);
        if (idx === -1) return;
        const [removed] = list.splice(idx, 1);
        Object.keys(state.weeklyByYear).forEach((yr) => {
          if (Array.isArray(state.weeklyByYear[yr])) {
            state.weeklyByYear[yr] = state.weeklyByYear[yr].filter((w) => w.linkedRecordId !== removed.id);
          }
        });
        saveWeeklyRecords();
        saveRecords();
        render();
        toast(`"${removed.namaPelatihan}" Angk. ${removed.angkatan} dihapus.`, 'danger', () => {
          getYearRecords(yearAtDelete).splice(idx, 0, removed);
          saveRecords();
          render();
          toast('Data berhasil dikembalikan.', 'success');
        });
      }
    );
  }

  function openConfirm(title, message, onConfirm) {
    el.confirmTitle.textContent = title;
    el.confirmMessage.textContent = message;
    confirmCallback = onConfirm;
    el.confirmModal.style.zIndex = '130';
    el.confirmModal.classList.add('open');
  }

  function closeConfirm() {
    el.confirmModal.classList.remove('open');
    confirmCallback = null;
  }

  // ==================== EXPORT & IMPORT ====================
  function getExportRows() {
    if (state.view === 'overview') return getYearRecords();
    return getFilteredRecords();
  }

  function exportExcel() {
    if (state.view === 'jadwal_mingguan') {
      exportWeeklyExcel();
      return;
    }
    const rows = getExportRows();
    const stats = computeStats(rows);
    const title = el.printTitle.textContent;
    const htmlRows = rows
      .map((r, i) => {
        const tl = r.peserta - r.lulus;
        const pct = pctValue(r.lulus, r.peserta).toFixed(2) + '%';
        return `<tr>
          <td style="text-align:center">${i + 1}</td>
          <td>${esc(SATPEL_MAP[r.satpel].name)}</td>
          <td>${esc(r.namaPelatihan)}</td>
          <td style="text-align:center">${esc(r.angkatan)}</td>
          <td>${esc(r.jadwal)}</td>
          <td style="text-align:center">${esc(MONTH_MAP[r.bulan].name)}</td>
          <td style="text-align:center">${esc(QUARTER_MAP[r.triwulan || quarterOfMonth(r.bulan)].short)}</td>
          <td style="text-align:right">${r.peserta}</td>
          <td style="text-align:right">${r.targetTahunan > 0 ? r.targetTahunan : '-'}</td>
          <td style="text-align:right">${r.targetTahunan > 0 ? fmtPct(r.peserta, r.targetTahunan, 2) : '-'}</td>
          <td style="text-align:right">${r.lulus}</td>
          <td style="text-align:right">${tl}</td>
          <td style="text-align:right">${pct.replace('.', ',')}</td>
          <td>${esc(r.keterangan)}</td>
          <td style="text-align:center">${r.sudahEvaluasi ? 'Sudah' : 'Belum'}</td>
        </tr>`;
      })
      .join('');

    const doc = `
      <html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel" xmlns="http://www.w3.org/TR/REC-html40">
      <head><meta charset="UTF-8"><style>
        table { border-collapse: collapse; font-family: Calibri, Arial, sans-serif; font-size: 11pt; }
        th, td { border: 1px solid #94a3b8; padding: 6px 8px; }
        th { background: #0f2942; color: #ffffff; font-weight: bold; }
        .total td { background: #d1fae5; font-weight: bold; }
        h2 { font-family: Calibri, Arial, sans-serif; margin: 0 0 8px; }
      </style></head>
      <body>
        <h2>${esc(title)}</h2>
        <table>
          <thead>
            <tr>
              <th>NO</th>
              <th>SATUAN PELAKSANA</th>
              <th>NAMA PELATIHAN</th>
              <th>ANGKATAN</th>
              <th>JADWAL PELAKSANAAN</th>
              <th>BULAN</th>
              <th>TRIWULAN</th>
              <th>JUMLAH PESERTA</th>
              <th>TARGET</th>
              <th>CAPAIAN TARGET</th>
              <th>PESERTA LULUS</th>
              <th>TIDAK LULUS</th>
              <th>PERSENTASE KELULUSAN</th>
              <th>KETERANGAN</th>
              <th>EVALUASI</th>
            </tr>
          </thead>
          <tbody>${htmlRows}</tbody>
          <tfoot>
            <tr class="total">
              <td colspan="7">TOTAL (${stats.trainings} Jenis Pelatihan · ${stats.angkatan} Angkatan)</td>
              <td style="text-align:right">${stats.peserta}</td>
              <td style="text-align:right">${getFooterTarget(stats).target > 0 ? getFooterTarget(stats).target : '-'}</td>
              <td style="text-align:right">${getFooterTarget(stats).pct}</td>
              <td style="text-align:right">${stats.lulus}</td>
              <td style="text-align:right">${stats.tidakLulus}</td>
              <td style="text-align:right">${fmtPct(stats.lulus, stats.peserta, 2)}</td>
              <td colspan="2"></td>
            </tr>
          </tfoot>
        </table>
      </body></html>
    `;

    downloadBlob(
      new Blob(['\ufeff', doc], { type: 'application/vnd.ms-excel;charset=utf-8' }),
      `rekap-bangkom-jppc-${state.activeYear}-${state.view}.xls`
    );
    toast(`File Excel Tahun ${state.activeYear} (.xls) berhasil diunduh.`, 'success');
  }

  function exportCsv() {
    const rows = getExportRows();
    const header = [
      'no', 'satpel', 'namaPelatihan', 'angkatan', 'jadwal', 'bulan', 'triwulan',
      'peserta', 'targetTahunan', 'capaianTarget', 'lulus', 'tidakLulus', 'persentase', 'keterangan', 'sudahEvaluasi',
    ];
    const csvCell = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const lines = [header.join(';')];
    rows.forEach((r, i) => {
      const tl = r.peserta - r.lulus;
      lines.push(
        [
          i + 1,
          SATPEL_MAP[r.satpel].name,
          r.namaPelatihan,
          r.angkatan,
          r.jadwal,
          MONTH_MAP[r.bulan].name,
          QUARTER_MAP[r.triwulan || quarterOfMonth(r.bulan)].short,
          r.peserta,
          r.targetTahunan > 0 ? r.targetTahunan : '',
          r.targetTahunan > 0 ? fmtPct(r.peserta, r.targetTahunan, 2) : '',
          r.lulus,
          tl,
          fmtPct(r.lulus, r.peserta, 2),
          r.keterangan,
          r.sudahEvaluasi ? 'Sudah' : 'Belum',
        ]
          .map(csvCell)
          .join(';')
      );
    });
    downloadBlob(
      new Blob(['\ufeff', lines.join('\r\n')], { type: 'text/csv;charset=utf-8' }),
      `rekap-bangkom-jppc-${state.activeYear}-${state.view}.csv`
    );
    toast(`File CSV Tahun ${state.activeYear} berhasil diunduh.`, 'success');
  }

  function exportJson() {
    const recordsByYear = {};
    const weeklyByYear = {};
    state.years.forEach((yr) => {
      recordsByYear[yr] = getYearRecords(yr);
      weeklyByYear[yr] = getWeeklyRecords(yr);
    });
    const payload = {
      app: 'BANGKOM JPPC',
      years: state.years.slice(),
      exportedAt: new Date().toISOString(),
      recordsByYear,
      weeklyByYear,
      annualTargetsByYear: state.annualTargetsByYear,
    };
    downloadBlob(
      new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json;charset=utf-8' }),
      `backup-bangkom-jppc-multi-tahun-${new Date().toISOString().slice(0, 10)}.json`
    );
    toast(`Backup JSON (${state.years.join(', ')}) berhasil diunduh.`, 'success');
  }

  function downloadBlob(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function handleImportFile(file) {
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const text = String(reader.result || '').replace(/^\ufeff/, '');
        let imported = [];
        if (file.name.toLowerCase().endsWith('.json')) {
          const parsed = JSON.parse(text);
          if (parsed && typeof parsed === 'object' && parsed.recordsByYear && typeof parsed.recordsByYear === 'object') {
            const incomingKeys = Object.keys(parsed.recordsByYear)
              .map(Number)
              .filter((n) => Number.isInteger(n) && n >= 2000 && n <= 2100)
              .sort((a, b) => a - b);
            const summaryParts = [];
            let totalFound = 0;
            const cleaned = {};
            incomingKeys.forEach((yr) => {
              const arr = Array.isArray(parsed.recordsByYear[yr])
                ? parsed.recordsByYear[yr].map((r) => normalizeRecord(r, yr)).filter((r) => r.namaPelatihan)
                : [];
              cleaned[yr] = arr;
              totalFound += arr.length;
              summaryParts.push(`${yr}: ${fmtNum(arr.length)}`);
            });
            if (totalFound === 0) throw new Error('Tidak ada baris data yang valid.');
            openConfirm(
              'Restore Backup Multi-Tahun?',
              `Ditemukan data (${summaryParts.join(', ')}) dari "${file.name}". Data tahun terkait akan diperbarui.`,
              () => {
                const yearSet = new Set([...state.years, ...incomingKeys]);
                state.years = Array.from(yearSet).sort((a, b) => a - b);
                incomingKeys.forEach((yr) => {
                  state.recordsByYear[yr] = cleaned[yr];
                  if (parsed.weeklyByYear && Array.isArray(parsed.weeklyByYear[yr])) {
                    state.weeklyByYear[yr] = parsed.weeklyByYear[yr].map((r) => normalizeWeeklyRecord(r, yr)).filter((r) => r.namaKegiatan);
                  }
                  if (parsed.annualTargetsByYear && parsed.annualTargetsByYear[yr] !== undefined) {
                    state.annualTargetsByYear[yr] = Math.max(0, Math.round(Number(parsed.annualTargetsByYear[yr]) || 0));
                  }
                });
                saveYears();
                saveRecords();
                saveWeeklyRecords();
                saveAnnualTargets();
                populateCalendarSelects();
                render();
                toast(`Backup berhasil dipulihkan (${summaryParts.join(', ')}).`, 'success');
              }
            );
            return;
          }
          const list = Array.isArray(parsed) ? parsed : parsed.records;
          if (!Array.isArray(list)) throw new Error('Format JSON tidak valid.');
          imported = list.map((r) => normalizeRecord(r, state.activeYear)).filter((r) => r.namaPelatihan);
        } else {
          imported = parseCsvRecords(text, state.activeYear);
        }
        if (imported.length === 0) throw new Error('Tidak ada baris data yang valid.');

        const targetYear = state.activeYear;
        openConfirm(
          `Import Data ke Tahun ${targetYear}?`,
          `Ditemukan ${fmtNum(imported.length)} baris data dari "${file.name}". Data Tahun ${targetYear} akan diganti dengan data yang diimport (tahun lain tidak berubah).`,
          () => {
            state.recordsByYear[targetYear] = imported;
            saveRecords();
            render();
            toast(`${fmtNum(imported.length)} data berhasil diimport ke Tahun ${targetYear}.`, 'success');
          }
        );
      } catch (err) {
        toast(`Gagal import: ${err.message}`, 'danger');
      }
    };
    reader.readAsText(file, 'utf-8');
  }

  function parseCsvRecords(text, targetYear = state.activeYear) {
    const lines = text.split(/\r?\n/).filter((l) => l.trim());
    if (lines.length < 2) return [];
    const sep = lines[0].includes(';') ? ';' : ',';
    const splitLine = (line) => {
      const out = [];
      let cur = '';
      let inQ = false;
      for (let i = 0; i < line.length; i++) {
        const ch = line[i];
        if (ch === '"') {
          if (inQ && line[i + 1] === '"') { cur += '"'; i++; }
          else inQ = !inQ;
        } else if (ch === sep && !inQ) {
          out.push(cur.trim());
          cur = '';
        } else {
          cur += ch;
        }
      }
      out.push(cur.trim());
      return out;
    };
    const headers = splitLine(lines[0]).map((h) => h.toLowerCase());
    const idx = (names) => headers.findIndex((h) => names.some((n) => h.includes(n)));
    const iSatpel = idx(['satpel', 'satuan']);
    const iNama = idx(['namapelatihan', 'nama']);
    const iAngk = idx(['angkatan']);
    const iJadwal = idx(['jadwal']);
    const iBulan = idx(['bulan']);
    const iTw = idx(['triwulan', 'tw', 'kuartal']);
    const iPeserta = idx(['peserta']);
    const iLulus = idx(['lulus']);
    const iTarget = idx(['target']);
    const iKet = idx(['ket']);
    const iEval = idx(['eval']);

    const monthNameToId = (val) => {
      const n = Number(val);
      if (n >= 1 && n <= 12) return n;
      return inferMonth(val);
    };

    const records = [];
    for (let i = 1; i < lines.length; i++) {
      const cols = splitLine(lines[i]);
      const nama = iNama >= 0 ? cols[iNama] : '';
      if (!nama) continue;
      const satpelRaw = (iSatpel >= 0 ? cols[iSatpel] : '').toLowerCase();
      const satpel = satpelRaw.includes('sosial') || satpelRaw.includes('kultural')
        ? 'sosial_kultural'
        : 'pemerintahan_teknis';
      const jadwal = iJadwal >= 0 ? cols[iJadwal] : '';
      const bulan = iBulan >= 0 ? monthNameToId(cols[iBulan]) : inferMonth(jadwal);
      const rawTw = iTw >= 0 ? String(cols[iTw] || '').toUpperCase() : '';
      let triwulan = quarterOfMonth(bulan);
      if (/IV|4/.test(rawTw)) triwulan = 4;
      else if (/III|3/.test(rawTw)) triwulan = 3;
      else if (/II|2/.test(rawTw)) triwulan = 2;
      else if (/I|1/.test(rawTw)) triwulan = 1;
      records.push(
        normalizeRecord(
          {
            tahun: targetYear,
            satpel,
            namaPelatihan: nama,
            angkatan: iAngk >= 0 ? cols[iAngk] : '',
            jadwal,
            bulan,
            triwulan,
            peserta: iPeserta >= 0 ? Number(cols[iPeserta]) : 0,
            lulus: iLulus >= 0 ? Number(cols[iLulus]) : 0,
            targetTahunan: iTarget >= 0 ? Number(cols[iTarget]) : 0,
            keterangan: iKet >= 0 ? cols[iKet] : '',
            sudahEvaluasi: iEval >= 0 ? /sudah|ya|true|1/i.test(cols[iEval]) : false,
          },
          targetYear
        )
      );
    }
    return records;
  }

  // ==================== INIT ====================
  function init() {
    // Populate month dropdown inside modal
    el.fieldBulan.innerHTML = META.months
      .map((m) => `<option value="${m.id}">${m.name}</option>`)
      .join('');
    populateCalendarSelects();

    // Interactive Calendar Picker events
    el.btnToggleCalendar.addEventListener('click', () => {
      if (calState.open) closeCalendarPanel();
      else openCalendarPanel();
    });
    el.calPrevMonth.addEventListener('click', () => {
      calState.viewMonth--;
      if (calState.viewMonth < 0) {
        calState.viewMonth = 11;
        calState.viewYear--;
      }
      renderCalendar();
    });
    el.calNextMonth.addEventListener('click', () => {
      calState.viewMonth++;
      if (calState.viewMonth > 11) {
        calState.viewMonth = 0;
        calState.viewYear++;
      }
      renderCalendar();
    });
    el.calMonthSelect.addEventListener('change', (e) => {
      calState.viewMonth = Number(e.target.value);
      renderCalendar();
    });
    el.calYearSelect.addEventListener('change', (e) => {
      calState.viewYear = Number(e.target.value);
      renderCalendar();
    });
    el.calClearBtn.addEventListener('click', () => {
      calState.startDate = null;
      calState.endDate = null;
      calState.hoverDate = null;
      el.fieldJadwal.value = '';
      renderCalendar();
    });
    el.calTodayBtn.addEventListener('click', () => {
      const now = new Date();
      calState.viewYear = now.getFullYear();
      calState.viewMonth = now.getMonth();
      renderCalendar();
    });
    el.calDoneBtn.addEventListener('click', closeCalendarPanel);
    el.calDaysGrid.addEventListener('mouseleave', () => {
      if (calState.startDate && !calState.endDate) {
        calState.hoverDate = null;
        el.calDaysGrid.querySelectorAll('.in-range-preview').forEach((cell) => cell.classList.remove('in-range-preview'));
      }
    });

    // Add custom year triggers & modal events
    document.getElementById('btnAddYearSidebar').addEventListener('click', openYearModal);
    document.getElementById('btnAddYearTopbar').addEventListener('click', openYearModal);
    document.getElementById('btnAddYearMenu').addEventListener('click', openYearModal);
    document.getElementById('btnManageAccountsMenu').addEventListener('click', openAccountsModal);
    document.getElementById('btnChangePassMenu').addEventListener('click', openPasswordModal);
    document.getElementById('btnDeleteYear').addEventListener('click', promptDeleteActiveYear);

    // Accounts modal events
    document.getElementById('closeAccountsModal').addEventListener('click', closeAccountsModal);
    document.getElementById('doneAccountsModal').addEventListener('click', closeAccountsModal);
    el.accountsModal.addEventListener('click', (e) => {
      if (e.target === el.accountsModal) closeAccountsModal();
    });
    el.createAccountForm.addEventListener('submit', handleCreateAccountSubmit);

    // Login & Change Password modal events
    document.getElementById('closeLoginModal').addEventListener('click', closeLoginModal);
    document.getElementById('cancelLoginModal').addEventListener('click', closeLoginModal);
    el.loginModal.addEventListener('click', (e) => {
      if (e.target === el.loginModal) closeLoginModal();
    });
    el.loginForm.addEventListener('submit', handleLoginSubmit);
    el.btnToggleLoginEye.addEventListener('click', () => {
      el.loginPassword.type = el.loginPassword.type === 'password' ? 'text' : 'password';
    });

    document.getElementById('closePasswordModal').addEventListener('click', closePasswordModal);
    document.getElementById('cancelPasswordModal').addEventListener('click', closePasswordModal);
    el.passwordModal.addEventListener('click', (e) => {
      if (e.target === el.passwordModal) closePasswordModal();
    });
    el.passwordForm.addEventListener('submit', handlePasswordSubmit);

    // Weekly Schedule modal events
    document.getElementById('closeWeeklyModal').addEventListener('click', closeWeeklyModal);
    document.getElementById('cancelWeeklyModal').addEventListener('click', closeWeeklyModal);
    el.weeklyModal.addEventListener('click', (e) => {
      if (e.target === el.weeklyModal) closeWeeklyModal();
    });
    el.weeklyForm.addEventListener('submit', handleWeeklySubmit);
    el.wBtnToggleCalendar.addEventListener('click', () => {
      if (wCalState.open) closeWCalendarPanel();
      else openWCalendarPanel();
    });
    el.wCalPrevMonth.addEventListener('click', () => {
      wCalState.viewMonth--;
      if (wCalState.viewMonth < 0) {
        wCalState.viewMonth = 11;
        wCalState.viewYear--;
      }
      renderWCalendar();
    });
    el.wCalNextMonth.addEventListener('click', () => {
      wCalState.viewMonth++;
      if (wCalState.viewMonth > 11) {
        wCalState.viewMonth = 0;
        wCalState.viewYear++;
      }
      renderWCalendar();
    });
    el.wCalMonthSelect.addEventListener('change', (e) => {
      wCalState.viewMonth = Number(e.target.value);
      renderWCalendar();
    });
    el.wCalYearSelect.addEventListener('change', (e) => {
      wCalState.viewYear = Number(e.target.value);
      renderWCalendar();
    });
    el.wCalClearBtn.addEventListener('click', () => {
      wCalState.startDate = null;
      wCalState.endDate = null;
      wCalState.hoverDate = null;
      el.wFieldTanggal.value = '';
      renderWCalendar();
    });
    el.wCalTodayBtn.addEventListener('click', () => {
      const now = new Date();
      wCalState.viewYear = now.getFullYear();
      wCalState.viewMonth = now.getMonth();
      renderWCalendar();
    });
    el.wCalDoneBtn.addEventListener('click', closeWCalendarPanel);
    el.wCalDaysGrid.addEventListener('mouseleave', () => {
      if (wCalState.startDate && !wCalState.endDate) {
        wCalState.hoverDate = null;
        el.wCalDaysGrid.querySelectorAll('.in-range-preview').forEach((cell) => cell.classList.remove('in-range-preview'));
      }
    });
    document.querySelectorAll('.preset-chip[data-wtime]').forEach((chip) => {
      chip.addEventListener('click', () => {
        el.wFieldWaktu.value = chip.dataset.wtime;
      });
    });
    document.getElementById('closeYearModal').addEventListener('click', closeYearModal);
    document.getElementById('cancelYearModal').addEventListener('click', closeYearModal);
    el.yearModal.addEventListener('click', (e) => {
      if (e.target === el.yearModal) closeYearModal();
    });
    el.yearForm.addEventListener('submit', handleYearSubmit);

    document.getElementById('closeAnnualTargetModal').addEventListener('click', closeAnnualTargetModal);
    document.getElementById('cancelAnnualTargetModal').addEventListener('click', closeAnnualTargetModal);
    el.annualTargetModal.addEventListener('click', (e) => {
      if (e.target === el.annualTargetModal) closeAnnualTargetModal();
    });
    el.annualTargetForm.addEventListener('submit', handleAnnualTargetSubmit);

    // Sidebar nav
    document.querySelectorAll('.nav-item[data-view]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const targetView = btn.dataset.view;
        if (targetView === 'honor_pelatihan') {
          if (!isAuthenticated()) {
            el.sidebar.classList.remove('open');
            el.sidebarBackdrop.classList.remove('open');
            toast('Untuk mengakses menu Administrasi Anggaran Bangkom, silakan login terlebih dahulu.', 'warning');
            openLoginModal('Untuk mengakses menu Administrasi Anggaran Bangkom, silakan login terlebih dahulu.', () => {
              state.view = 'honor_pelatihan';
              if (window.HonorModule) window.HonorModule.openHome();
              render();
            });
            return;
          }
          if (window.HonorModule && !window.HonorModule.getUserAccess(state.session).allowed) {
            el.sidebar.classList.remove('open');
            el.sidebarBackdrop.classList.remove('open');
            toast('Menu ini hanya dapat diakses oleh Satpel Bangkom APBN, Bendahara, dan Admin.', 'warning');
            return;
          }
          if (window.HonorModule) window.HonorModule.openHome();
        } else if (targetView === 'persuratan') {
          if (!isAuthenticated()) {
            el.sidebar.classList.remove('open');
            el.sidebarBackdrop.classList.remove('open');
            toast('Untuk mengakses menu Administrasi Persuratan, silakan login terlebih dahulu.', 'warning');
            openLoginModal('Untuk mengakses menu Administrasi Persuratan, silakan login terlebih dahulu.', () => {
              state.view = 'persuratan';
              if (window.PersuratanModule) window.PersuratanModule.openHome();
              render();
            });
            return;
          }
          if (window.PersuratanModule && !window.PersuratanModule.getUserAccess(state.session).allowed) {
            el.sidebar.classList.remove('open');
            el.sidebarBackdrop.classList.remove('open');
            toast('Menu ini hanya dapat diakses oleh Satpel, Kasubag TU, dan Admin.', 'warning');
            return;
          }
          if (window.PersuratanModule) window.PersuratanModule.openHome();
        } else {
          const nextHash = targetView === 'overview' ? (window.location.pathname + window.location.search) : `#${targetView}`;
          if (window.location.hash !== (targetView === 'overview' ? '' : `#${targetView}`)) {
            history.pushState(null, '', nextHash);
          }
        }
        state.view = targetView;
        state.sortKey = 'default';
        state.sortDir = 'asc';
        if (targetView !== 'grouped') state.tableMode = 'angkatan';
        el.sidebar.classList.remove('open');
        el.sidebarBackdrop.classList.remove('open');
        render();
      });
    });

    // Mobile drawer
    el.menuBtn.addEventListener('click', () => {
      el.sidebar.classList.add('open');
      el.sidebarBackdrop.classList.add('open');
    });
    el.sidebarBackdrop.addEventListener('click', () => {
      el.sidebar.classList.remove('open');
      el.sidebarBackdrop.classList.remove('open');
    });

    // Topbar buttons
    document.getElementById('btnAdd').addEventListener('click', () => {
      if (!canAddDataInCurrentView()) {
        toast('Role Anda tidak memiliki akses menambah data pada menu ini.', 'warning');
        return;
      }
      if (state.view === 'jadwal_mingguan') openWeeklyModal(null);
      else openRecordModal(null);
    });
    document.getElementById('btnExportExcel').addEventListener('click', exportExcel);
    document.getElementById('btnPrint').addEventListener('click', () => {
      el.dataMenuDropdown.classList.remove('open');
      hideTooltip();
      updateHeader();
      window.focus();
      window.print();
    });

    // Dropdown menu
    document.getElementById('btnDataMenu').addEventListener('click', (e) => {
      e.stopPropagation();
      el.dataMenuDropdown.classList.toggle('open');
    });
    document.addEventListener('click', () => el.dataMenuDropdown.classList.remove('open'));

    document.getElementById('btnExportCsv').addEventListener('click', exportCsv);
    document.getElementById('btnExportJson').addEventListener('click', exportJson);
    document.getElementById('btnImportTrigger').addEventListener('click', () => {
      if (!requireAuth('Login sebagai admin untuk mengimport data.', () => el.importFileInput.click())) return;
      el.importFileInput.click();
    });
    el.importFileInput.addEventListener('change', (e) => {
      const file = e.target.files[0];
      if (file) handleImportFile(file);
      e.target.value = '';
    });

    document.getElementById('btnResetData').addEventListener('click', () => {
      if (!requireAuth('Login sebagai admin untuk mereset data.')) return;
      const y = state.activeYear;
      const is2026 = y === 2026;
      openConfirm(
        is2026 ? 'Reset Data Tahun 2026?' : `Kosongkan Data Tahun ${y}?`,
        is2026
          ? 'Semua perubahan manual Tahun 2026 akan dikembalikan ke data awal Excel (13 Oktober 2026). Data Tahun 2027 tidak akan berubah.'
          : `Semua data pada Tahun ${y} akan dihapus dan kembali kosong. Data Tahun 2026 tidak akan berubah.`,
        () => {
          state.recordsByYear[y] = is2026
            ? (window.INITIAL_TRAINING_DATA_BY_YEAR?.[2026] || window.INITIAL_TRAINING_DATA || []).map((r) =>
                normalizeRecord(r, 2026)
              )
            : [];
          if (is2026) {
            state.noticeDismissed = false;
            localStorage.removeItem(NOTICE_KEY);
          }
          saveRecords();
          render();
          toast(
            is2026
              ? 'Data Tahun 2026 dikembalikan ke snapshot awal Excel.'
              : `Data Tahun ${y} telah dikosongkan.`,
            'success'
          );
        }
      );
    });

    // Record modal events
    document.getElementById('closeRecordModal').addEventListener('click', closeRecordModal);
    document.getElementById('cancelRecordModal').addEventListener('click', closeRecordModal);
    el.recordModal.addEventListener('click', (e) => {
      if (e.target === el.recordModal) closeRecordModal();
    });
    el.fieldPeserta.addEventListener('input', updateFormPreview);
    el.fieldLulus.addEventListener('input', updateFormPreview);
    el.fieldTarget.addEventListener('input', updateFormPreview);
    el.fieldTriwulan.addEventListener('change', () => {
      const tw = Number(el.fieldTriwulan.value);
      const currentMonth = Number(el.fieldBulan.value);
      if (quarterOfMonth(currentMonth) !== tw) {
        const firstMonth = QUARTER_MAP[tw].months[0];
        el.fieldBulan.value = String(firstMonth);
        if (calState.open && !calState.startDate) {
          calState.viewMonth = firstMonth - 1;
          renderCalendar();
        }
      }
    });
    el.fieldBulan.addEventListener('change', () => {
      const m = Number(el.fieldBulan.value);
      el.fieldTriwulan.value = String(quarterOfMonth(m));
      if (calState.open && !calState.startDate) {
        calState.viewMonth = m - 1;
        renderCalendar();
      }
    });
    el.fieldJadwal.addEventListener('change', () => {
      if (!el.fieldId.value && el.fieldJadwal.value.trim()) {
        const inferred = inferMonth(el.fieldJadwal.value);
        el.fieldBulan.value = String(inferred);
        el.fieldTriwulan.value = String(quarterOfMonth(inferred));
      }
    });
    el.recordForm.addEventListener('submit', handleRecordSubmit);

    // Confirm modal events
    document.getElementById('closeConfirmModal').addEventListener('click', closeConfirm);
    document.getElementById('cancelConfirmModal').addEventListener('click', closeConfirm);
    el.confirmModal.addEventListener('click', (e) => {
      if (e.target === el.confirmModal) closeConfirm();
    });
    el.okConfirmModal.addEventListener('click', () => {
      const cb = confirmCallback;
      closeConfirm();
      if (cb) cb();
    });

    // Escape key closes modals
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        if (calState.open) {
          closeCalendarPanel();
          return;
        }
        if (wCalState.open) {
          closeWCalendarPanel();
          return;
        }
        closeRecordModal();
        closeYearModal();
        closeAnnualTargetModal();
        closeLoginModal();
        closeAccountsModal();
        closePasswordModal();
        closeWeeklyModal();
        closeConfirm();
        el.dataMenuDropdown.classList.remove('open');
      }
    });

    const hasSaved = Boolean(localStorage.getItem(STORAGE_KEY) || localStorage.getItem(LEGACY_STORAGE_KEY));
    const activeCount = getYearRecords().length;
    el.storageStatus.textContent = hasSaved
      ? `Data tersimpan (${state.years.map((yr) => `${yr}: ${getYearRecords(yr).length}`).join(' · ')})`
      : `TA ${state.activeYear}: ${activeCount} angkatan (Excel ${META.snapshotLabel})`;

    if (window.HonorModule) {
      window.HonorModule.init({
        getSession: () => state.session,
        getActiveYear: () => state.activeYear,
        onNavigateHonor: () => {
          if (!isAuthenticated()) {
            state.view = 'overview';
            window.HonorModule.clearHash();
            render();
            openLoginModal('Silakan login terlebih dahulu untuk mengakses Administrasi Anggaran Bangkom.', () => {
              state.view = 'honor_pelatihan';
              render();
            });
            return;
          }
          state.view = 'honor_pelatihan';
          render();
        },
        onStateChanged: () => scheduleCloudPush(),
        toast: (msg, type) => toast(msg, type),
        confirm: (title, msg, cb) => openConfirm(title, msg, cb),
      });

      const hasHonorHash = window.HonorModule.parseHash();
      if (hasHonorHash) {
        if (isAuthenticated()) {
          state.view = 'honor_pelatihan';
        } else {
          state.view = 'overview';
          window.HonorModule.clearHash(true);
          setTimeout(() => {
            openLoginModal('Halaman Administrasi Anggaran Bangkom wajib login terlebih dahulu.', () => {
              state.view = 'honor_pelatihan';
              render();
            });
          }, 120);
        }
      }
    }

    if (window.PersuratanModule) {
      window.PersuratanModule.init({
        getSession: () => state.session,
        getActiveYear: () => state.activeYear,
        onNavigatePersuratan: () => {
          if (!isAuthenticated()) {
            state.view = 'overview';
            window.PersuratanModule.clearHash(true);
            render();
            openLoginModal('Silakan login terlebih dahulu untuk mengakses Administrasi Persuratan.', () => {
              state.view = 'persuratan';
              render();
            });
            return;
          }
          state.view = 'persuratan';
          render();
        },
        onStateChanged: () => scheduleCloudPush(),
        toast: (msg, type) => toast(msg, type),
        confirm: (title, msg, cb) => openConfirm(title, msg, cb),
      });

      const hasPersuratanHash = window.PersuratanModule.parseHash();
      if (hasPersuratanHash) {
        if (isAuthenticated()) {
          state.view = 'persuratan';
        } else {
          state.view = 'overview';
          window.PersuratanModule.clearHash(true);
          setTimeout(() => {
            openLoginModal('Halaman Administrasi Persuratan wajib login terlebih dahulu.', () => {
              state.view = 'persuratan';
              render();
            });
          }, 120);
        }
      }
    }

    const VALID_VIEWS = ['overview', 'all', 'grouped', 'pemerintahan_teknis', 'sosial_kultural', 'tidak_lulus', 'jadwal_mingguan'];
    const applyRouteFromHash = () => {
      const h = window.location.hash || '';
      if (h.startsWith('#persuratan') && window.PersuratanModule) {
        if (!isAuthenticated()) {
          state.view = 'overview';
          window.PersuratanModule.clearHash(true);
          render();
          openLoginModal('Halaman Administrasi Persuratan wajib login terlebih dahulu.', () => {
            state.view = 'persuratan';
            window.PersuratanModule.openHome();
            render();
          });
          return;
        }
        window.PersuratanModule.parseHash();
        state.view = 'persuratan';
        render();
        return;
      }
      if (h.startsWith('#honor') && window.HonorModule) {
        if (!isAuthenticated()) {
          state.view = 'overview';
          window.HonorModule.clearHash(true);
          render();
          openLoginModal('Halaman Administrasi Anggaran Bangkom wajib login terlebih dahulu.', () => {
            state.view = 'honor_pelatihan';
            window.HonorModule.openHome();
            render();
          });
          return;
        }
        window.HonorModule.parseHash();
        state.view = 'honor_pelatihan';
        render();
        return;
      }
      const clean = h.replace(/^#/, '');
      state.view = VALID_VIEWS.includes(clean) ? clean : 'overview';
      state.sortKey = 'default';
      state.sortDir = 'asc';
      if (state.view !== 'grouped') state.tableMode = 'angkatan';
      render();
    };

    window.addEventListener('popstate', applyRouteFromHash);
    window.addEventListener('hashchange', applyRouteFromHash);

    const initCleanHash = (window.location.hash || '').replace(/^#/, '');
    if (VALID_VIEWS.includes(initCleanHash)) {
      state.view = initCleanHash;
    }

    render();
    initCloudSync();
  }

  init();
})();
