/* ==================== ADMINISTRASI PERSURATAN MODULE ==================== */
(() => {
  'use strict';

  const PERSURATAN_STORAGE_KEY = 'bangkom_jppc_persuratan_v1';
  const HONOR_STORAGE_KEY = 'bangkom_jppc_honor_v1';
  const IDB_NAME = 'bangkom_persuratan_files_v1';
  const IDB_STORE = 'files';

  const SATPEL_OPTIONS = [
    { id: 'pemerintahan_teknis', name: 'Satuan Pelaksana Pemerintahan dan Teknis', short: 'Pemerintahan & Teknis', cls: 'pt' },
    { id: 'sosial_kultural', name: 'Satuan Pelaksana Sosial Kultural', short: 'Sosial Kultural', cls: 'sk' },
    { id: 'hubungan_antar_lembaga', name: 'Satuan Pelaksana Hubungan Antar Lembaga', short: 'Hub. Antar Lembaga', cls: 'hal' },
    { id: 'kompetensi_strategis', name: 'Satuan Pelaksana Pengembangan Kompetensi Strategis', short: 'Komp. Strategis', cls: 'ks' },
  ];
  const SATPEL_INFO = Object.fromEntries(SATPEL_OPTIONS.map((s) => [s.id, s]));

  const JENIS_SURAT_OPTIONS = [
    'Surat Undangan',
    'Surat Permohonan',
    'Surat Keputusan',
    'Surat Panggilan',
    'Surat Tugas',
    'Surat Pengembalian',
    'DLL',
  ];

  const STATUS_LABELS = {
    draft: 'Draft',
    menunggu_pemeriksaan: 'Menunggu Pemeriksaan',
    perlu_revisi: 'Perlu Revisi',
    disetujui: 'Disetujui',
  };

  // ==================== INDEXEDDB FILE STORE ====================
  let idbPromise = null;
  function openFileDB() {
    if (idbPromise) return idbPromise;
    idbPromise = new Promise((resolve, reject) => {
      if (!window.indexedDB) {
        reject(new Error('Browser tidak mendukung IndexedDB untuk penyimpanan file.'));
        return;
      }
      const req = indexedDB.open(IDB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) {
          db.createObjectStore(IDB_STORE, { keyPath: 'id' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error || new Error('Gagal membuka IndexedDB.'));
    });
    return idbPromise;
  }

  function getSharedDriveUrl() {
    const own = String(data.webAppUrl || '').trim();
    if (own) return own;
    try {
      const hRaw = localStorage.getItem(HONOR_STORAGE_KEY);
      if (hRaw) {
        const hParsed = JSON.parse(hRaw);
        if (hParsed && hParsed.driveWebAppUrl) return String(hParsed.driveWebAppUrl).trim();
      }
    } catch (e) { /* ignore */ }
    return '';
  }

  function isValidDocType(file, kind) {
    if (!file) return false;
    const name = String(file.name || '').toLowerCase();
    const mime = String(file.type || '').toLowerCase();
    if (kind === 'doc') {
      return name.endsWith('.doc') || name.endsWith('.docx') ||
        mime.includes('msword') || mime.includes('wordprocessingml');
    }
    if (kind === 'pdf') {
      return name.endsWith('.pdf') || mime === 'application/pdf';
    }
    // kind === 'any' (untuk file revisi / persetujuan Kasubag TU: doc, docx, pdf, jpg, png)
    return name.endsWith('.doc') || name.endsWith('.docx') || name.endsWith('.pdf') ||
      name.endsWith('.jpg') || name.endsWith('.jpeg') || name.endsWith('.png') ||
      mime.includes('msword') || mime.includes('wordprocessingml') ||
      mime === 'application/pdf' || mime.startsWith('image/');
  }

  async function fileToBase64(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const res = String(reader.result || '');
        const idx = res.indexOf(',');
        resolve(idx >= 0 ? res.slice(idx + 1) : res);
      };
      reader.onerror = () => reject(new Error('Gagal membaca file.'));
      reader.readAsDataURL(file);
    });
  }

  async function uploadToGoogleDrive(file, mime, folderPath = [], targetName = null) {
    const url = getSharedDriveUrl();
    if (!url) return null;
    const base64Data = await fileToBase64(file);
    const resp = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({
        action: 'upload',
        fileName: targetName || file.name,
        mimeType: mime,
        base64Data,
        folderPath,
      }),
    });
    if (!resp.ok) throw new Error(`Google Drive merespons HTTP ${resp.status}.`);
    const json = await resp.json();
    if (!json || !json.ok) throw new Error(json?.error || 'Upload ke Google Drive gagal.');
    return {
      driveFileId: json.driveFileId,
      previewUrl: json.previewUrl,
      viewUrl: json.viewUrl,
      downloadUrl: json.downloadUrl,
      folderUrl: json.folderUrl,
    };
  }

  async function sendWablasNotification(phoneOrGroup, message) {
    const url = getSharedDriveUrl();
    const raw = String(phoneOrGroup || '').trim();
    if (!url || !raw || !message) return { ok: false, skipped: true };
    const isGroup = /@g\.us$/i.test(raw) || /^\d+-\d+$/.test(raw) || /^120363\d{8,}$/.test(raw);
    const target = isGroup ? raw : raw.replace(/[^0-9]/g, '');
    if (!target) return { ok: false, skipped: true };
    try {
      const resp = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({
          action: 'send_wa',
          phone: target,
          isGroup,
          message,
        }),
      });
      const json = await resp.json();
      return json || { ok: false };
    } catch (err) {
      console.warn('WA Wablas gagal:', err);
      return { ok: false, error: err.message };
    }
  }

  async function saveUploadedFile(file, kind, folderPath = [], customFileName = null) {
    if (!isValidDocType(file, kind)) {
      if (kind === 'doc') throw new Error('Format file harus DOC atau DOCX.');
      if (kind === 'pdf') throw new Error('Format file harus PDF.');
      throw new Error('Format file harus DOC, DOCX, PDF, JPG, atau PNG.');
    }
    const maxBytes = 15 * 1024 * 1024;
    if (file.size > maxBytes) {
      throw new Error('Ukuran file maksimal 15 MB.');
    }
    const finalName = customFileName || file.name;
    const lower = finalName.toLowerCase();
    const mime = file.type || (
      lower.endsWith('.pdf') ? 'application/pdf' :
      lower.endsWith('.docx') ? 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' :
      lower.endsWith('.doc') ? 'application/msword' : 'image/png'
    );
    const driveMeta = await uploadToGoogleDrive(file, mime, folderPath, finalName);

    const db = await openFileDB();
    const fileId = `pf-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const record = {
      id: fileId,
      name: finalName,
      mime,
      size: file.size,
      blob: file,
      uploadedAt: new Date().toISOString(),
    };
    await new Promise((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).put(record);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error || new Error('Gagal menyimpan file.'));
    });
    return {
      fileId,
      name: record.name,
      mime: record.mime,
      size: record.size,
      uploadedAt: record.uploadedAt,
      ...(driveMeta || {}),
    };
  }

  async function getStoredFile(fileId) {
    const db = await openFileDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const req = tx.objectStore(IDB_STORE).get(fileId);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => reject(req.error || new Error('Gagal membaca file.'));
    });
  }

  async function deleteStoredFile(fileMeta) {
    if (!fileMeta) return;
    const fileId = typeof fileMeta === 'string' ? fileMeta : fileMeta.fileId;
    const driveFileId = typeof fileMeta === 'object' ? fileMeta.driveFileId : null;
    if (fileId) {
      try {
        const db = await openFileDB();
        await new Promise((resolve) => {
          const tx = db.transaction(IDB_STORE, 'readwrite');
          tx.objectStore(IDB_STORE).delete(fileId);
          tx.oncomplete = () => resolve();
          tx.onerror = () => resolve();
        });
      } catch (e) { /* ignore */ }
    }
    const url = getSharedDriveUrl();
    if (url && driveFileId) {
      fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({ action: 'delete', driveFileId }),
      }).catch(() => {});
    }
  }

  // ==================== HELPERS ====================
  function genId(prefix) {
    return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  }

  function esc(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function fmtDateTime(iso) {
    if (!iso) return '-';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return String(iso);
    return d.toLocaleString('id-ID', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  }

  function fmtBytes(bytes) {
    const b = Number(bytes) || 0;
    if (b < 1024) return `${b} B`;
    if (b < 1024 * 1024) return `${(b / 1024).toFixed(1)} KB`;
    return `${(b / (1024 * 1024)).toFixed(2)} MB`;
  }

  function sanitizeSlug(str, maxLen = 40) {
    return String(str || '')
      .replace(/[\\/:*?"<>|]/g, ' ')
      .replace(/\s+/g, '-')
      .replace(/-+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, maxLen);
  }

  function buildSuratFileName(originalName, prefixLabel, item) {
    const rawName = String(originalName || 'surat');
    const dotIdx = rawName.lastIndexOf('.');
    const ext = dotIdx > 0 ? rawName.slice(dotIdx).toLowerCase() : '';
    const satpel = sanitizeSlug(SATPEL_INFO[item.satpel_id]?.short || item.satpel_id, 24);
    const jenis = sanitizeSlug(item.jenisSurat === 'DLL' && item.jenisSuratLain ? item.jenisSuratLain : item.jenisSurat, 28);
    const judul = sanitizeSlug(item.judulSurat, 40);
    return `${sanitizeSlug(prefixLabel, 24)}_${jenis}_${judul}_${satpel}${ext}`;
  }

  function buildSuratFolderPath(item) {
    const satpelName = SATPEL_INFO[item.satpel_id]?.short || item.satpel_id || 'Satpel';
    return ['Persuratan', satpelName, sanitizeSlug(item.judulSurat, 50) || 'Surat'];
  }

  // ==================== RBAC ====================
  function getUserAccess(session) {
    if (!session || !session.username) {
      return { allowed: false, isGuest: true, isKasubagTU: false, isSatpel: false, isAdmin: false, satpelId: null, roleKey: null, label: 'Tamu' };
    }
    const roleRaw = String(session.role || '').trim();
    const roleLower = roleRaw.toLowerCase();
    if (roleLower.includes('kasubag')) {
      return {
        allowed: true,
        isGuest: false,
        isKasubagTU: true,
        isSatpel: false,
        isAdmin: false,
        satpelId: null,
        roleKey: 'kasubag_tu',
        label: 'Kasubag TU UPT PPKKP',
      };
    }
    if (roleLower.includes('pemerintahan') && roleLower.includes('teknis')) {
      return {
        allowed: true, isGuest: false, isKasubagTU: false, isSatpel: true, isAdmin: false,
        satpelId: 'pemerintahan_teknis', roleKey: 'pemerintahan_teknis', label: SATPEL_INFO.pemerintahan_teknis.name,
      };
    }
    if (roleLower.includes('sosial') && roleLower.includes('kultural')) {
      return {
        allowed: true, isGuest: false, isKasubagTU: false, isSatpel: true, isAdmin: false,
        satpelId: 'sosial_kultural', roleKey: 'sosial_kultural', label: SATPEL_INFO.sosial_kultural.name,
      };
    }
    if (roleLower.includes('hubungan') || roleLower.includes('lembaga')) {
      return {
        allowed: true, isGuest: false, isKasubagTU: false, isSatpel: true, isAdmin: false,
        satpelId: 'hubungan_antar_lembaga', roleKey: 'hubungan_antar_lembaga', label: SATPEL_INFO.hubungan_antar_lembaga.name,
      };
    }
    if (roleLower.includes('strategis')) {
      return {
        allowed: true, isGuest: false, isKasubagTU: false, isSatpel: true, isAdmin: false,
        satpelId: 'kompetensi_strategis', roleKey: 'kompetensi_strategis', label: SATPEL_INFO.kompetensi_strategis.name,
      };
    }
    if (roleLower === 'admin utama' || roleLower === 'admin' || roleLower === 'super admin') {
      return {
        allowed: true, isGuest: false, isKasubagTU: false, isSatpel: false, isAdmin: true,
        satpelId: null, roleKey: 'admin', label: 'Administrator',
      };
    }
    return {
      allowed: false, isGuest: false, isKasubagTU: false, isSatpel: false, isAdmin: false,
      satpelId: null, roleKey: null, label: roleRaw || 'Tidak Memiliki Akses',
    };
  }

  // ==================== STATE & PERSISTENCE ====================
  function emptyState() {
    return {
      letters: [],
      webAppUrl: '',
      kasubagTuPhone: '',
      satpelPhones: {
        pemerintahan_teknis: '',
        sosial_kultural: '',
        hubungan_antar_lembaga: '',
        kompetensi_strategis: '',
      },
    };
  }

  function loadData() {
    try {
      const raw = localStorage.getItem(PERSURATAN_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        return {
          letters: Array.isArray(parsed.letters) ? parsed.letters : [],
          webAppUrl: String(parsed.webAppUrl || ''),
          kasubagTuPhone: String(parsed.kasubagTuPhone || ''),
          satpelPhones: {
            pemerintahan_teknis: String(parsed.satpelPhones?.pemerintahan_teknis || ''),
            sosial_kultural: String(parsed.satpelPhones?.sosial_kultural || ''),
            hubungan_antar_lembaga: String(parsed.satpelPhones?.hubungan_antar_lembaga || ''),
            kompetensi_strategis: String(parsed.satpelPhones?.kompetensi_strategis || ''),
          },
        };
      }
    } catch (e) { /* ignore */ }
    return emptyState();
  }

  let data = loadData();
  let deps = {
    getSession: () => null,
    getActiveYear: () => 2026,
    onNavigatePersuratan: () => {},
    onStateChanged: () => {},
    toast: (msg) => alert(msg),
    confirm: (title, msg, cb) => { if (window.confirm(`${title}\n\n${msg}`)) cb(); },
  };

  const ui = {
    page: 'home', // home | detail
    letterId: null,
    adminMode: 'kasubag_tu',
    search: '',
    filterSatpel: 'all',
    filterStatus: 'all',
    previewObjectUrl: null,
  };

  function persist() {
    try {
      localStorage.setItem(PERSURATAN_STORAGE_KEY, JSON.stringify(data));
    } catch (e) {
      deps.toast('Gagal menyimpan data Persuratan ke browser.', 'danger');
    }
    deps.onStateChanged();
    updateBadges();
  }

  function getExportData() {
    return {
      letters: data.letters,
      webAppUrl: data.webAppUrl || '',
      kasubagTuPhone: data.kasubagTuPhone || '',
      satpelPhones: data.satpelPhones,
    };
  }

  function applyRemoteData(remote) {
    if (!remote || typeof remote !== 'object') return;
    data = {
      letters: Array.isArray(remote.letters) ? remote.letters : [],
      webAppUrl: String(remote.webAppUrl || data.webAppUrl || ''),
      kasubagTuPhone: String(remote.kasubagTuPhone || data.kasubagTuPhone || ''),
      satpelPhones: {
        pemerintahan_teknis: String(remote.satpelPhones?.pemerintahan_teknis || data.satpelPhones?.pemerintahan_teknis || ''),
        sosial_kultural: String(remote.satpelPhones?.sosial_kultural || data.satpelPhones?.sosial_kultural || ''),
        hubungan_antar_lembaga: String(remote.satpelPhones?.hubungan_antar_lembaga || data.satpelPhones?.hubungan_antar_lembaga || ''),
        kompetensi_strategis: String(remote.satpelPhones?.kompetensi_strategis || data.satpelPhones?.kompetensi_strategis || ''),
      },
    };
    try {
      localStorage.setItem(PERSURATAN_STORAGE_KEY, JSON.stringify(data));
    } catch (e) { /* ignore */ }
    updateBadges();
  }

  function getActionableCount(session) {
    const access = getUserAccess(session);
    if (!access.allowed) return 0;
    if (access.isKasubagTU || access.isAdmin) {
      return data.letters.filter((l) => l.status === 'menunggu_pemeriksaan').length;
    }
    if (access.isSatpel) {
      return data.letters.filter((l) => l.satpel_id === access.satpelId && l.status === 'perlu_revisi').length;
    }
    return 0;
  }

  function updateBadges() {
    const session = deps.getSession();
    const access = getUserAccess(session);
    const navBtn = document.getElementById('navPersuratan');
    const navBadge = document.getElementById('navCountPersuratan');
    if (navBtn) navBtn.hidden = false;
    if (navBadge) {
      const cnt = access.allowed ? getActionableCount(session) : 0;
      navBadge.textContent = String(cnt);
      navBadge.classList.toggle('danger', cnt > 0);
      navBadge.hidden = cnt === 0;
    }
  }

  // ==================== HASH ROUTING ====================
  function syncHash(replace = false) {
    const h = ui.page === 'detail' && ui.letterId ? `#persuratan/${ui.letterId}` : '#persuratan';
    if (window.location.hash !== h) {
      if (replace) history.replaceState(null, '', h);
      else history.pushState(null, '', h);
    }
  }

  function clearHash(replace = true) {
    if (window.location.hash.startsWith('#persuratan')) {
      const target = window.location.pathname + window.location.search;
      if (replace) history.replaceState(null, '', target);
      else history.pushState(null, '', target);
    }
  }

  function parseHash() {
    const h = window.location.hash || '';
    if (!h.startsWith('#persuratan')) return false;
    const parts = h.replace(/^#persuratan\/?/, '').split('/').filter(Boolean);
    if (parts[0]) {
      ui.page = 'detail';
      ui.letterId = parts[0];
    } else {
      ui.page = 'home';
      ui.letterId = null;
    }
    return true;
  }

  function openHome() {
    ui.page = 'home';
    ui.letterId = null;
    syncHash();
  }

  function navTo(page, letterId = null) {
    ui.page = page;
    ui.letterId = letterId;
    syncHash();
    renderPage(document.getElementById('viewRoot'));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  // ==================== UI HELPERS ====================
  function ensureModalHost() {
    let host = document.getElementById('persuratanModalHost');
    if (!host) {
      host = document.createElement('div');
      host.id = 'persuratanModalHost';
      document.body.appendChild(host);
    }
    return host;
  }

  function openModal(html, onBind) {
    const host = ensureModalHost();
    host.innerHTML = `<div class="modal-backdrop open" id="persuratanActiveModal">${html}</div>`;
    const backdrop = document.getElementById('persuratanActiveModal');
    const close = () => {
      if (ui.previewObjectUrl) {
        URL.revokeObjectURL(ui.previewObjectUrl);
        ui.previewObjectUrl = null;
      }
      host.innerHTML = '';
    };
    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop) close();
    });
    backdrop.querySelectorAll('[data-p-close]').forEach((b) => b.addEventListener('click', close));
    if (onBind) onBind(backdrop, close);
  }

  function showUploadLoading(title, detail) {
    let el = document.getElementById('honorUploadLoading');
    if (!el) {
      el = document.createElement('div');
      el.id = 'honorUploadLoading';
      el.className = 'h-upload-overlay';
      el.innerHTML = `
        <div class="h-upload-box" role="status" aria-live="polite">
          <div class="h-spinner"></div>
          <div class="h-upload-text">
            <strong id="hUploadLoadTitle"></strong>
            <span id="hUploadLoadDetail"></span>
          </div>
        </div>
      `;
      document.body.appendChild(el);
    }
    el.querySelector('#hUploadLoadTitle').textContent = title || 'Sedang Mengunggah File...';
    el.querySelector('#hUploadLoadDetail').textContent = detail || 'Mohon tunggu hingga proses selesai.';
  }

  function hideUploadLoading() {
    document.getElementById('honorUploadLoading')?.remove();
  }

  function renderSatpelBadge(satpelId) {
    const s = SATPEL_INFO[satpelId] || { name: satpelId, short: satpelId, cls: 'pt' };
    return `<span class="h-badge-satpel ${s.cls}">${esc(s.short)}</span>`;
  }

  function renderStatusBadge(status) {
    return `<span class="h-badge ${esc(status)}">${esc(STATUS_LABELS[status] || status)}</span>`;
  }

  function getJenisLabel(item) {
    if (item.jenisSurat === 'DLL' && item.jenisSuratLain) {
      return `DLL (${item.jenisSuratLain})`;
    }
    return item.jenisSurat || '-';
  }

  async function previewFile(fileMeta) {
    try {
      const rec = fileMeta.fileId ? await getStoredFile(fileMeta.fileId) : null;
      const lower = String(fileMeta.name || '').toLowerCase();
      const isPdf = lower.endsWith('.pdf') || (fileMeta.mime || '').includes('pdf');
      const isImg = lower.endsWith('.jpg') || lower.endsWith('.jpeg') || lower.endsWith('.png') || (fileMeta.mime || '').startsWith('image/');
      let bodyHtml = '';
      let downloadHref = fileMeta.downloadUrl || '#';
      const driveOpenBtn = fileMeta.viewUrl ? `<a class="btn" href="${esc(fileMeta.viewUrl)}" target="_blank" rel="noopener">Buka di Google Drive</a>` : '';

      if (rec && rec.blob && (isPdf || isImg)) {
        const url = URL.createObjectURL(rec.blob);
        ui.previewObjectUrl = url;
        downloadHref = url;
        bodyHtml = isPdf
          ? `<iframe class="h-preview-frame" src="${url}" title="Preview PDF"></iframe>`
          : `<img class="h-preview-img" src="${url}" alt="${esc(rec.name)}" />`;
      } else if (fileMeta.previewUrl) {
        bodyHtml = `<iframe class="h-preview-frame" src="${esc(fileMeta.previewUrl)}" title="Preview Google Drive"></iframe>`;
      } else if (rec && rec.blob) {
        const url = URL.createObjectURL(rec.blob);
        ui.previewObjectUrl = url;
        downloadHref = url;
        bodyHtml = `
          <div class="h-empty-state">
            <h4>Preview DOC/DOCX tidak tersedia secara lokal</h4>
            <p>Silakan klik <strong>Download File</strong> untuk membuka dokumen Word ini di komputer Anda (atau hubungkan Google Drive untuk preview langsung).</p>
          </div>`;
      } else {
        deps.toast('File tidak ditemukan di browser ini dan belum terhubung ke Google Drive.', 'warning');
        return;
      }

      openModal(`
        <div class="modal" style="max-width:860px;width:95vw">
          <div class="modal-header">
            <h3 style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(fileMeta.name)}</h3>
            <button class="btn-icon" data-p-close aria-label="Tutup">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
            </button>
          </div>
          <div class="modal-body">${bodyHtml}</div>
          <div class="modal-footer">
            <button type="button" class="btn" data-p-fullscreen>⛶ Layar Penuh</button>
            ${driveOpenBtn}
            <a class="btn btn-primary" href="${esc(downloadHref)}" ${rec && rec.blob ? `download="${esc(fileMeta.name)}"` : 'target="_blank" rel="noopener"'}>Download File</a>
            <button type="button" class="btn" data-p-close>Tutup</button>
          </div>
        </div>
      `);
      const fsBtn = document.querySelector('[data-p-fullscreen]');
      if (fsBtn) {
        fsBtn.addEventListener('click', () => {
          const modalEl = fsBtn.closest('.modal');
          if (!modalEl) return;
          const isFs = modalEl.classList.toggle('is-fullscreen');
          fsBtn.textContent = isFs ? '↙ Keluar Layar Penuh' : '⛶ Layar Penuh';
        });
      }
    } catch (err) {
      deps.toast(`Gagal membuka preview: ${err.message}`, 'danger');
    }
  }

  async function downloadFile(fileMeta) {
    try {
      const rec = fileMeta.fileId ? await getStoredFile(fileMeta.fileId) : null;
      if (rec && rec.blob) {
        const url = URL.createObjectURL(rec.blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = rec.name || 'surat';
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
        return;
      }
      if (fileMeta.downloadUrl || fileMeta.viewUrl) {
        window.open(fileMeta.downloadUrl || fileMeta.viewUrl, '_blank', 'noopener');
        return;
      }
      deps.toast('File tidak ditemukan di browser ini.', 'warning');
    } catch (err) {
      deps.toast(`Gagal mengunduh file: ${err.message}`, 'danger');
    }
  }

  // ==================== SETTINGS MODAL (WA WABLAS & DRIVE) ====================
  function openWaDriveSettingsModal() {
    const sharedUrl = getSharedDriveUrl();
    openModal(`
      <div class="modal" style="max-width:560px;width:95vw">
        <div class="modal-header">
          <h3>Pengaturan Notifikasi WA (Wablas) &amp; Google Drive</h3>
          <button class="btn-icon" data-p-close aria-label="Tutup">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
          </button>
        </div>
        <form id="pWaSettingsForm">
          <div class="modal-body">
            <div class="p-wa-box">
              Token &amp; Domain <strong>Wablas</strong> disimpan aman di dalam <code>google-apps-script-drive.gs</code>. Di sini Anda cukup mengatur URL Web App dan nomor WhatsApp tujuan.
            </div>
            <div class="form-field" style="margin-bottom:12px">
              <label for="pDriveUrl">URL Web App Google Apps Script</label>
              <input type="url" id="pDriveUrl" value="${esc(sharedUrl)}" placeholder="https://script.google.com/macros/s/.../exec" />
            </div>
            <div class="form-field" style="margin-bottom:12px">
              <label for="pKasubagPhone">Nomor WA Kasubag TU UPT PPKKP <span class="req">*</span></label>
              <input type="text" id="pKasubagPhone" inputmode="numeric" value="${esc(data.kasubagTuPhone || '')}" placeholder="Contoh: 081234567890 atau 6281234567890" />
            </div>
            <div class="form-grid">
              ${SATPEL_OPTIONS.map((s) => `
                <div class="form-field">
                  <label for="pSatPhone-${s.id}">No. WA / ID Grup ${esc(s.short)} (Opsional)</label>
                  <input type="text" id="pSatPhone-${s.id}" value="${esc(data.satpelPhones?.[s.id] || '')}" placeholder="08... atau 120363...@g.us" />
                </div>
              `).join('')}
            </div>
            <small style="color:var(--text-muted);font-size:11.5px;display:block;margin-top:6px">
              Mendukung nomor WA pribadi (<code>08...</code> / <code>628...</code>) maupun ID Grup WhatsApp Wablas (<code>...@g.us</code> atau <code>628...-16...</code>).
            </small>
            <div id="pSettingsStatus" style="font-size:12px;margin-top:8px"></div>
          </div>
          <div class="modal-footer" style="justify-content:space-between">
            <div style="display:flex;gap:6px;flex-wrap:wrap">
              <button type="button" class="btn btn-sm" id="pBtnTestWa">Uji Koneksi</button>
              <button type="button" class="btn btn-sm btn-warning" id="pBtnTestSendWa">Tes Kirim WA</button>
            </div>
            <div style="display:flex;gap:8px">
              <button type="button" class="btn" data-p-close>Batal</button>
              <button type="submit" class="btn btn-primary">Simpan Pengaturan</button>
            </div>
          </div>
        </form>
      </div>
    `, (backdrop, close) => {
      const statusEl = backdrop.querySelector('#pSettingsStatus');
      backdrop.querySelector('#pBtnTestWa').addEventListener('click', async () => {
        const u = backdrop.querySelector('#pDriveUrl').value.trim();
        if (!u) {
          statusEl.innerHTML = '<span style="color:var(--warning)">Masukkan URL Web App terlebih dahulu.</span>';
          return;
        }
        statusEl.innerHTML = '<span style="color:var(--text-muted)">Memeriksa koneksi Google Apps Script &amp; Wablas...</span>';
        try {
          const r = await fetch(u);
          const j = await r.json();
          if (j && j.ok) {
            statusEl.innerHTML = `
              <div style="color:${j.configured ? 'var(--success)' : 'var(--warning)'};font-weight:700">${j.configured ? '✓ Google Drive siap' : '! ROOT_FOLDER_ID belum diisi'}</div>
              <div style="color:${j.wablasConfigured ? 'var(--success)' : 'var(--warning)'};font-weight:700">${j.wablasConfigured ? '✓ Wablas siap mengirim WA' : '! WABLAS_DOMAIN / WABLAS_TOKEN di Apps Script belum diisi'}</div>
            `;
          } else {
            statusEl.innerHTML = '<span style="color:var(--danger)">Respons tidak valid dari Apps Script.</span>';
          }
        } catch (err) {
          statusEl.innerHTML = `<span style="color:var(--danger)">Gagal terhubung: ${esc(err.message)}</span>`;
        }
      });

      backdrop.querySelector('#pBtnTestSendWa').addEventListener('click', async () => {
        const u = backdrop.querySelector('#pDriveUrl').value.trim();
        const phone = backdrop.querySelector('#pKasubagPhone').value.trim();
        if (!u || !phone) {
          statusEl.innerHTML = '<span style="color:var(--warning)">Isi URL Web App dan Nomor WA Kasubag TU terlebih dahulu.</span>';
          return;
        }
        statusEl.innerHTML = '<span style="color:var(--text-muted)">Mengirim pesan WA tes via Wablas...</span>';
        try {
          const resp = await fetch(u, {
            method: 'POST',
            headers: { 'Content-Type': 'text/plain;charset=utf-8' },
            body: JSON.stringify({
              action: 'send_wa',
              phone: phone.replace(/[^0-9]/g, ''),
              isGroup: false,
              message: '*[TES BANGKOM JPPC]* Koneksi WhatsApp Wablas berhasil terhubung.',
            }),
          });
          const j = await resp.json();
          if (j && j.ok) {
            statusEl.innerHTML = '<span style="color:var(--success);font-weight:700">✓ Pesan WA tes berhasil dikirim ke ' + esc(phone) + '!</span>';
          } else {
            const errDetail = j?.error || j?.response?.message || JSON.stringify(j?.response || j);
            statusEl.innerHTML = `<span style="color:var(--danger);font-weight:700">✗ Gagal kirim WA: ${esc(errDetail)}</span>`;
          }
        } catch (err) {
          statusEl.innerHTML = `<span style="color:var(--danger)">✗ Error: ${esc(err.message)}</span>`;
        }
      });

      backdrop.querySelector('#pWaSettingsForm').addEventListener('submit', (e) => {
        e.preventDefault();
        data.webAppUrl = backdrop.querySelector('#pDriveUrl').value.trim();
        data.kasubagTuPhone = backdrop.querySelector('#pKasubagPhone').value.trim().replace(/[^0-9]/g, '');
        SATPEL_OPTIONS.forEach((s) => {
          data.satpelPhones[s.id] = backdrop.querySelector(`#pSatPhone-${s.id}`).value.trim();
        });
        persist();
        close();
        deps.toast('Pengaturan WA Wablas & Google Drive disimpan.', 'success');
        renderPage(document.getElementById('viewRoot'));
      });
    });
  }

  // ==================== CREATE / EDIT LETTER MODAL ====================
  function openLetterModal(existing = null, defaultSatpel = null) {
    const access = getUserAccess(deps.getSession());
    const lockedSatpel = access.isSatpel ? access.satpelId : null;
    const initialSatpel = existing?.satpel_id || lockedSatpel || defaultSatpel || 'pemerintahan_teknis';
    const jenisVal = existing?.jenisSurat || 'Surat Undangan';

    openModal(`
      <div class="modal" style="max-width:620px;width:96vw">
        <div class="modal-header">
          <h3>${existing ? 'Edit Pengajuan Surat' : 'Ajukan Surat Baru'}</h3>
          <button class="btn-icon" data-p-close aria-label="Tutup">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
          </button>
        </div>
        <form id="pLetterForm">
          <div class="modal-body">
            <div class="form-grid">
              <div class="form-field full">
                <label for="pSatpel">Satuan Pelaksana (Satpel) <span class="req">*</span></label>
                <select id="pSatpel" ${lockedSatpel ? 'disabled' : ''} required>
                  ${SATPEL_OPTIONS.map((s) => `<option value="${s.id}" ${s.id === initialSatpel ? 'selected' : ''}>${esc(s.name)}</option>`).join('')}
                </select>
              </div>
              <div class="form-field full">
                <label for="pJenis">Jenis Surat <span class="req">*</span></label>
                <select id="pJenis" required>
                  ${JENIS_SURAT_OPTIONS.map((j) => `<option value="${esc(j)}" ${j === jenisVal ? 'selected' : ''}>${esc(j)}</option>`).join('')}
                </select>
                <input type="text" id="pJenisLain" value="${esc(existing?.jenisSuratLain || '')}" placeholder="Sebutkan jenis surat lainnya..." style="margin-top:6px;${jenisVal === 'DLL' ? '' : 'display:none'}" />
              </div>
              <div class="form-field full">
                <label for="pJudul">Judul Surat <span class="req">*</span></label>
                <input type="text" id="pJudul" value="${esc(existing?.judulSurat || '')}" placeholder="Contoh: Undangan Rapat Persiapan Pelatihan..." required />
              </div>
              <div class="form-field">
                <label for="pFileDoc">Upload Surat (DOC / DOCX) ${existing?.fileDoc ? '' : '<span class="req">*</span>'}</label>
                <input type="file" id="pFileDoc" accept=".doc,.docx,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document" />
                ${existing?.fileDoc ? `<small style="color:var(--success);font-size:11.5px;margin-top:4px;display:block">Saat ini: ${esc(existing.fileDoc.name)}</small>` : ''}
              </div>
              <div class="form-field">
                <label for="pFilePdf">Upload Surat (PDF) ${existing?.filePdf ? '' : '<span class="req">*</span>'}</label>
                <input type="file" id="pFilePdf" accept=".pdf,application/pdf" />
                ${existing?.filePdf ? `<small style="color:var(--success);font-size:11.5px;margin-top:4px;display:block">Saat ini: ${esc(existing.filePdf.name)}</small>` : ''}
              </div>
            </div>
            <div class="form-error" id="pLetterErr"></div>
          </div>
          <div class="modal-footer">
            <button type="button" class="btn" data-p-close>Batal</button>
            <button type="submit" class="btn" data-submit-mode="draft">Simpan Draft</button>
            <button type="submit" class="btn btn-primary" data-submit-mode="submit">${existing?.status === 'perlu_revisi' ? 'Kirim Ulang ke Kasubag TU' : 'Ajukan ke Kasubag TU'}</button>
          </div>
        </form>
      </div>
    `, (backdrop, close) => {
      const jenisEl = backdrop.querySelector('#pJenis');
      const jenisLainEl = backdrop.querySelector('#pJenisLain');
      let submitMode = 'submit';
      backdrop.querySelectorAll('[data-submit-mode]').forEach((b) => {
        b.addEventListener('click', () => { submitMode = b.dataset.submitMode; });
      });
      jenisEl.addEventListener('change', () => {
        jenisLainEl.style.display = jenisEl.value === 'DLL' ? 'block' : 'none';
      });

      backdrop.querySelector('#pLetterForm').addEventListener('submit', async (e) => {
        e.preventDefault();
        const errEl = backdrop.querySelector('#pLetterErr');
        const satpelId = lockedSatpel || backdrop.querySelector('#pSatpel').value;
        const jenisSurat = jenisEl.value;
        const jenisSuratLain = jenisSurat === 'DLL' ? jenisLainEl.value.trim() : '';
        const judulSurat = backdrop.querySelector('#pJudul').value.trim();
        const docFile = backdrop.querySelector('#pFileDoc').files[0] || null;
        const pdfFile = backdrop.querySelector('#pFilePdf').files[0] || null;

        if (!judulSurat) {
          errEl.textContent = 'Judul surat wajib diisi.';
          errEl.classList.add('visible');
          return;
        }
        if (submitMode === 'submit' && ((!docFile && !existing?.fileDoc) || (!pdfFile && !existing?.filePdf))) {
          errEl.textContent = 'Untuk mengajukan ke Kasubag TU, file DOC/DOCX dan file PDF wajib diunggah.';
          errEl.classList.add('visible');
          return;
        }

        const now = new Date().toISOString();
        const session = deps.getSession();
        const tempItem = {
          id: existing?.id || genId('psur'),
          satpel_id: satpelId,
          jenisSurat,
          jenisSuratLain,
          judulSurat,
        };
        const folderPath = buildSuratFolderPath(tempItem);
        const viaDrive = Boolean(getSharedDriveUrl());
        if (docFile || pdfFile) {
          showUploadLoading(
            viaDrive ? 'Mengunggah Surat ke Google Drive...' : 'Menyimpan File Surat...',
            [docFile?.name, pdfFile?.name].filter(Boolean).join(' & ')
          );
        }

        try {
          let newDocMeta = existing?.fileDoc || null;
          let newPdfMeta = existing?.filePdf || null;
          if (docFile) {
            const stdDocName = buildSuratFileName(docFile.name, 'Surat-DOC', tempItem);
            if (existing?.fileDoc) await deleteStoredFile(existing.fileDoc);
            newDocMeta = await saveUploadedFile(docFile, 'doc', folderPath, stdDocName);
          }
          if (pdfFile) {
            const stdPdfName = buildSuratFileName(pdfFile.name, 'Surat-PDF', tempItem);
            if (existing?.filePdf) await deleteStoredFile(existing.filePdf);
            newPdfMeta = await saveUploadedFile(pdfFile, 'pdf', folderPath, stdPdfName);
          }

          const isSubmitting = submitMode === 'submit';
          const wasRevision = Boolean(existing && existing.status === 'perlu_revisi');
          const nextStatus = isSubmitting ? 'menunggu_pemeriksaan' : (existing?.status || 'draft');

          if (existing) {
            Object.assign(existing, {
              satpel_id: satpelId,
              jenisSurat,
              jenisSuratLain,
              judulSurat,
              fileDoc: newDocMeta,
              filePdf: newPdfMeta,
              status: nextStatus,
              submittedAt: isSubmitting ? (existing.submittedAt || now) : existing.submittedAt,
              updatedAt: now,
            });
          } else {
            data.letters.unshift({
              id: tempItem.id,
              satpel_id: satpelId,
              jenisSurat,
              jenisSuratLain,
              judulSurat,
              fileDoc: newDocMeta,
              filePdf: newPdfMeta,
              status: nextStatus,
              revisiNote: '',
              revisiFile: null,
              approvedFile: null,
              approvedAt: null,
              approvedBy: null,
              submittedAt: isSubmitting ? now : null,
              createdBy: session?.username || 'system',
              createdAt: now,
              updatedAt: now,
            });
          }

          persist();
          close();
          hideUploadLoading();

          if (isSubmitting) {
            const waMsg = (wasRevision
              ? [
                  '*[BANGKOM JPPC - SURAT SELESAI DIREVISI]*',
                  `Dari: *${SATPEL_INFO[satpelId]?.name || satpelId}*`,
                  `Jenis: ${getJenisLabel(tempItem)}`,
                  `Judul: *${judulSurat}*`,
                  '',
                  'Surat telah diperbaiki oleh Satpel sesuai catatan revisi. Mohon diperiksa kembali melalui menu Administrasi Persuratan pada dashboard.',
                ]
              : [
                  '*[BANGKOM JPPC - PENGAJUAN SURAT BARU]*',
                  `Dari: *${SATPEL_INFO[satpelId]?.name || satpelId}*`,
                  `Jenis: ${getJenisLabel(tempItem)}`,
                  `Judul: *${judulSurat}*`,
                  '',
                  'Mohon diperiksa melalui menu Administrasi Persuratan pada dashboard.',
                ]
            ).join('\n');
            const waRes = await sendWablasNotification(data.kasubagTuPhone, waMsg);
            if (waRes.ok) {
              deps.toast('Surat diajukan & notifikasi WA terkirim ke Kasubag TU.', 'success');
            } else if (!data.kasubagTuPhone) {
              deps.toast('Surat diajukan (Nomor WA Kasubag TU belum diisi).', 'warning');
            } else {
              deps.toast(`Surat diajukan, namun WA gagal: ${waRes.error || waRes.response?.message || 'periksa pengaturan Wablas'}`, 'warning');
            }
          } else {
            deps.toast('Surat disimpan sebagai Draft.', 'success');
          }
          renderPage(document.getElementById('viewRoot'));
        } catch (err) {
          hideUploadLoading();
          errEl.textContent = err.message;
          errEl.classList.add('visible');
        }
      });
    });
  }

  // ==================== KASUBAG TU: REVISI & SETUJUI MODALS ====================
  function openRevisionModal(item, onDone) {
    openModal(`
      <div class="modal modal-sm">
        <div class="modal-header">
          <h3>Minta Revisi Surat</h3>
          <button class="btn-icon" data-p-close aria-label="Tutup">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
          </button>
        </div>
        <form id="pRevForm">
          <div class="modal-body">
            <p style="margin:0 0 10px;font-size:13px;color:var(--text-secondary)">
              Surat: <strong>${esc(item.judulSurat)}</strong>
            </p>
            <div class="form-field" style="margin-bottom:12px">
              <label for="pRevNote">Catatan Revisi <span class="req">*</span></label>
              <textarea id="pRevNote" rows="3" placeholder="Tuliskan bagian surat yang perlu diperbaiki..." required></textarea>
            </div>
            <div class="form-field">
              <label for="pRevFile">Lampirkan File Revisi (Opsional, boleh lebih dari 1)</label>
              <input type="file" id="pRevFile" accept=".doc,.docx,.pdf,.jpg,.jpeg,.png" multiple />
              <small style="color:var(--text-muted);font-size:11.5px;margin-top:4px;display:block">
                Bebas: DOC, DOCX, PDF, JPG, atau PNG (bisa pilih banyak file sekaligus).
              </small>
            </div>
            <div class="form-error" id="pRevErr"></div>
          </div>
          <div class="modal-footer">
            <button type="button" class="btn" data-p-close>Batal</button>
            <button type="submit" class="btn btn-danger">Kirim Revisi ke Satpel</button>
          </div>
        </form>
      </div>
    `, (backdrop, close) => {
      backdrop.querySelector('#pRevForm').addEventListener('submit', async (e) => {
        e.preventDefault();
        const errEl = backdrop.querySelector('#pRevErr');
        const note = backdrop.querySelector('#pRevNote').value.trim();
        const revFiles = Array.from(backdrop.querySelector('#pRevFile').files || []);
        if (!note) {
          errEl.textContent = 'Catatan revisi wajib diisi.';
          errEl.classList.add('visible');
          return;
        }
        try {
          let nextRevFiles = Array.isArray(item.revisiFiles) ? item.revisiFiles.slice() : (item.revisiFile ? [item.revisiFile] : []);
          if (revFiles.length > 0) {
            for (const oldF of nextRevFiles) await deleteStoredFile(oldF);
            nextRevFiles = [];
            for (let idx = 0; idx < revFiles.length; idx++) {
              const rf = revFiles[idx];
              showUploadLoading(
                revFiles.length > 1 ? `Mengunggah File Revisi (${idx + 1}/${revFiles.length})...` : 'Mengunggah File Revisi...',
                rf.name
              );
              const prefix = revFiles.length > 1 ? `Revisi-KasubagTU-${idx + 1}` : 'Revisi-KasubagTU';
              const stdName = buildSuratFileName(rf.name, prefix, item);
              const meta = await saveUploadedFile(rf, 'any', buildSuratFolderPath(item), stdName);
              nextRevFiles.push(meta);
            }
          }
          const session = deps.getSession();
          item.status = 'perlu_revisi';
          item.revisiNote = note;
          item.revisiFiles = nextRevFiles;
          item.revisiFile = nextRevFiles[0] || null;
          item.revisiBy = session?.username || 'kasubagtu';
          item.revisiAt = new Date().toISOString();
          item.updatedAt = item.revisiAt;
          persist();
          close();
          hideUploadLoading();

          const satpelPhone = data.satpelPhones?.[item.satpel_id] || '';
          if (satpelPhone) {
            const waMsg = [
              '*[BANGKOM JPPC - SURAT PERLU REVISI]*',
              `Judul: *${item.judulSurat}*`,
              `Catatan Kasubag TU: "${note}"`,
              nextRevFiles.length ? `${nextRevFiles.length} file lampiran revisi tersedia di dashboard.` : '',
            ].filter(Boolean).join('\n');
            await sendWablasNotification(satpelPhone, waMsg);
          }

          deps.toast('Permintaan revisi dikirim ke Satpel.', 'warning');
          if (onDone) onDone();
        } catch (err) {
          hideUploadLoading();
          errEl.textContent = err.message;
          errEl.classList.add('visible');
        }
      });
    });
  }

  function openApproveModal(item, onDone) {
    openModal(`
      <div class="modal modal-sm">
        <div class="modal-header">
          <h3>Setujui Pengajuan Surat</h3>
          <button class="btn-icon" data-p-close aria-label="Tutup">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
          </button>
        </div>
        <form id="pAppForm">
          <div class="modal-body">
            <p style="margin:0 0 8px;font-size:13.5px;color:var(--navy);font-weight:700">
              Apakah Anda yakin menyetujui surat untuk proses ke e-Office?
            </p>
            <p style="margin:0;font-size:12.5px;color:var(--text-secondary)">
              Surat: <strong>${esc(item.judulSurat)}</strong> (${esc(SATPEL_INFO[item.satpel_id]?.short || '')}).
              ${item.fileDoc ? '<br />Jika disetujui, file surat versi DOC/DOCX akan otomatis terunduh.' : ''}
            </p>
            <div class="form-error" id="pAppErr"></div>
          </div>
          <div class="modal-footer">
            <button type="button" class="btn" data-p-close>Batal</button>
            <button type="submit" class="btn btn-success">Ya, Setujui</button>
          </div>
        </form>
      </div>
    `, (backdrop, close) => {
      backdrop.querySelector('#pAppForm').addEventListener('submit', async (e) => {
        e.preventDefault();
        const errEl = backdrop.querySelector('#pAppErr');
        try {
          const session = deps.getSession();
          item.status = 'disetujui';
          item.revisiNote = '';
          item.approvedBy = session?.username || 'kasubagtu';
          item.approvedAt = new Date().toISOString();
          item.updatedAt = item.approvedAt;
          persist();
          close();

          if (item.fileDoc) {
            await downloadFile(item.fileDoc);
          }

          const satpelPhone = data.satpelPhones?.[item.satpel_id] || '';
          if (satpelPhone) {
            const waMsg = [
              '*[BANGKOM JPPC - SURAT DISETUJUI]*',
              `Judul: *${item.judulSurat}*`,
              'Surat telah diperiksa & disetujui oleh Kasubag TU untuk proses ke e-Office.',
            ].join('\n');
            await sendWablasNotification(satpelPhone, waMsg);
          }

          deps.toast(
            item.fileDoc ? 'Surat disetujui untuk e-Office & file DOC otomatis diunduh.' : 'Surat disetujui untuk proses ke e-Office.',
            'success'
          );
          if (onDone) onDone();
        } catch (err) {
          hideUploadLoading();
          errEl.textContent = err.message;
          errEl.classList.add('visible');
        }
      });
    });
  }

  // ==================== VIEWS ====================
  function renderRoleBanner(access) {
    const waReady = Boolean(getSharedDriveUrl() && data.kasubagTuPhone);
    const waPill = `<button type="button" class="btn btn-sm ${waReady ? 'btn-success' : 'btn-warning'}" data-open-p-settings style="font-size:11.5px">${waReady ? '✓ WA Wablas & Drive Aktif' : '⚙ Atur WA Wablas & Drive'}</button>`;
    if (access.isKasubagTU) {
      return `
        <div class="h-role-banner bendahara">
          <div><strong>Mode Kasubag TU UPT PPKKP:</strong> Periksa surat yang diajukan oleh keempat Satpel, setujui atau berikan catatan &amp; file revisi.</div>
          <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">${waPill}<span class="h-badge lunas">Semua Satpel</span></div>
        </div>`;
    }
    if (access.isSatpel) {
      return `
        <div class="h-role-banner">
          <div><strong>Mode ${esc(access.label)}:</strong> Ajukan surat (DOC &amp; PDF) untuk diperiksa oleh Kasubag TU UPT PPKKP.</div>
          <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">${waPill}${renderSatpelBadge(access.satpelId)}</div>
        </div>`;
    }
    return `
      <div class="h-role-banner">
        <div>
          <strong>Mode Administrator:</strong>
          ${ui.adminMode === 'kasubag_tu' ? 'Menampilkan Dashboard Kasubag TU UPT PPKKP (semua Satpel).' : `Masuk sebagai tampilan <strong>${esc(SATPEL_INFO[ui.adminMode]?.name || 'Satpel')}</strong>.`}
        </div>
        <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
          <label for="pAdminRoleSwitch" style="font-size:12px;font-weight:700;color:var(--navy)">Masuk Sebagai:</label>
          <select id="pAdminRoleSwitch" style="height:30px;padding:0 10px;border:1px solid var(--border-strong);border-radius:var(--radius-sm);background:#fff;font-size:12px;font-weight:700;color:var(--navy)">
            <option value="kasubag_tu" ${ui.adminMode === 'kasubag_tu' ? 'selected' : ''}>Kasubag TU (Semua Pengajuan)</option>
            ${SATPEL_OPTIONS.map((s) => `<option value="${s.id}" ${ui.adminMode === s.id ? 'selected' : ''}>${esc(s.short)}</option>`).join('')}
          </select>
          ${waPill}
        </div>
      </div>`;
  }

  function renderPage(container) {
    if (!container) return;
    const session = deps.getSession();
    const access = getUserAccess(session);
    if (!access.allowed) {
      container.innerHTML = `
        <div class="h-card">
          <div class="h-empty-state">
            <h4>Akses Dibatasi</h4>
            <p>Menu Administrasi Persuratan hanya dapat diakses oleh Satpel, Kasubag TU, dan Admin.</p>
          </div>
        </div>`;
      return;
    }

    if (ui.page === 'detail' && ui.letterId) {
      renderLetterDetail(container, access);
    } else {
      renderLetterList(container, access);
    }

    container.querySelectorAll('[data-open-p-settings]').forEach((b) => {
      b.addEventListener('click', openWaDriveSettingsModal);
    });
    container.querySelector('#pAdminRoleSwitch')?.addEventListener('change', (e) => {
      ui.adminMode = e.target.value;
      ui.page = 'home';
      ui.letterId = null;
      syncHash(true);
      renderPage(container);
    });
  }

  function renderLetterList(container, access) {
    const isVerifierView = access.isKasubagTU || (access.isAdmin && ui.adminMode === 'kasubag_tu');
    const effectiveSatpel = access.isSatpel ? access.satpelId : (access.isAdmin && ui.adminMode !== 'kasubag_tu' ? ui.adminMode : null);
    const q = ui.search.trim().toLowerCase();

    const baseList = data.letters.filter((l) => {
      if (effectiveSatpel && l.satpel_id !== effectiveSatpel) return false;
      if (isVerifierView && ui.filterSatpel !== 'all' && l.satpel_id !== ui.filterSatpel) return false;
      if (q) {
        const hay = `${l.judulSurat} ${getJenisLabel(l)} ${SATPEL_INFO[l.satpel_id]?.name || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    const counts = {
      all: baseList.length,
      menunggu_pemeriksaan: baseList.filter((l) => l.status === 'menunggu_pemeriksaan').length,
      perlu_revisi: baseList.filter((l) => l.status === 'perlu_revisi').length,
      disetujui: baseList.filter((l) => l.status === 'disetujui').length,
      draft: baseList.filter((l) => l.status === 'draft').length,
    };

    const filtered = baseList
      .filter((l) => ui.filterStatus === 'all' || l.status === ui.filterStatus)
      .sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime());

    const canCreate = access.isSatpel || (access.isAdmin && ui.adminMode !== 'kasubag_tu');

    container.innerHTML = `
      ${renderRoleBanner(access)}
      <div class="h-hero-bar">
        <div class="h-hero-info">
          <h2>Administrasi Persuratan</h2>
          <p>Pengajuan &amp; pemeriksaan surat Satuan Pelaksana oleh Kasubag TU UPT PPKKP.</p>
        </div>
        <div class="h-hero-actions">
          ${canCreate ? `<button type="button" class="btn btn-primary" id="pBtnAddLetter">+ Ajukan Surat Baru</button>` : ''}
        </div>
      </div>

      <div class="h-kpi-grid cols-5">
        <div class="h-kpi-card"><div class="k-label">Total Surat</div><div class="k-value pt">${counts.all}</div></div>
        <div class="h-kpi-card"><div class="k-label">Menunggu Pemeriksaan</div><div class="k-value">${counts.menunggu_pemeriksaan}</div></div>
        <div class="h-kpi-card"><div class="k-label">Perlu Revisi</div><div class="k-value ${counts.perlu_revisi > 0 ? 'danger' : ''}">${counts.perlu_revisi}</div></div>
        <div class="h-kpi-card"><div class="k-label">Disetujui</div><div class="k-value ok">${counts.disetujui}</div></div>
        <div class="h-kpi-card"><div class="k-label">Draft</div><div class="k-value">${counts.draft}</div></div>
      </div>

      <div class="h-filter-bar">
        <input type="search" id="pSearchInput" value="${esc(ui.search)}" placeholder="Cari judul atau jenis surat..." />
        ${isVerifierView ? `
          <select id="pFilterSatpel">
            <option value="all" ${ui.filterSatpel === 'all' ? 'selected' : ''}>Semua Satpel</option>
            ${SATPEL_OPTIONS.map((s) => `<option value="${s.id}" ${ui.filterSatpel === s.id ? 'selected' : ''}>${esc(s.short)}</option>`).join('')}
          </select>
        ` : ''}
        <select id="pFilterStatus">
          <option value="all" ${ui.filterStatus === 'all' ? 'selected' : ''}>Semua Status (${counts.all})</option>
          <option value="menunggu_pemeriksaan" ${ui.filterStatus === 'menunggu_pemeriksaan' ? 'selected' : ''}>Menunggu Pemeriksaan (${counts.menunggu_pemeriksaan})</option>
          <option value="perlu_revisi" ${ui.filterStatus === 'perlu_revisi' ? 'selected' : ''}>Perlu Revisi (${counts.perlu_revisi})</option>
          <option value="disetujui" ${ui.filterStatus === 'disetujui' ? 'selected' : ''}>Disetujui (${counts.disetujui})</option>
          <option value="draft" ${ui.filterStatus === 'draft' ? 'selected' : ''}>Draft (${counts.draft})</option>
        </select>
      </div>

      <div class="h-status-strip" aria-label="Rincian Status Surat">
        <button type="button" class="h-status-pill ${ui.filterStatus === 'all' ? 'active' : ''}" data-p-status-pill="all">
          <span>Semua</span><span class="sp-count">${counts.all}</span>
        </button>
        <button type="button" class="h-status-pill st-menunggu_pemeriksaan ${ui.filterStatus === 'menunggu_pemeriksaan' ? 'active' : ''}" data-p-status-pill="menunggu_pemeriksaan">
          <span class="sp-dot"></span><span>Menunggu Pemeriksaan</span><span class="sp-count">${counts.menunggu_pemeriksaan}</span>
        </button>
        <button type="button" class="h-status-pill st-perlu_revisi ${ui.filterStatus === 'perlu_revisi' ? 'active' : ''}" data-p-status-pill="perlu_revisi">
          <span class="sp-dot"></span><span>Perlu Revisi</span><span class="sp-count">${counts.perlu_revisi}</span>
        </button>
        <button type="button" class="h-status-pill st-disetujui ${ui.filterStatus === 'disetujui' ? 'active' : ''}" data-p-status-pill="disetujui">
          <span class="sp-dot"></span><span>Disetujui</span><span class="sp-count">${counts.disetujui}</span>
        </button>
        <button type="button" class="h-status-pill st-draft ${ui.filterStatus === 'draft' ? 'active' : ''}" data-p-status-pill="draft">
          <span class="sp-dot"></span><span>Draft</span><span class="sp-count">${counts.draft}</span>
        </button>
      </div>

      <div class="h-card">
        ${filtered.length ? `
          <div class="h-table-wrap">
            <table class="h-table">
              <thead>
                <tr>
                  <th>Tanggal</th>
                  <th>Satpel</th>
                  <th>Jenis Surat</th>
                  <th>Judul Surat</th>
                  <th>Lampiran</th>
                  <th>Status</th>
                  <th style="text-align:center">Upload e-Office</th>
                  <th style="text-align:right">Aksi</th>
                </tr>
              </thead>
              <tbody>
                ${filtered.map((l) => {
                  const eofficeDone = Boolean(l.uploadedEoffice);
                  const canToggleEoffice = access.isKasubagTU || access.isAdmin;
                  return `
                  <tr>
                    <td style="white-space:nowrap;font-size:12px">${esc(fmtDateTime(l.createdAt))}</td>
                    <td>${renderSatpelBadge(l.satpel_id)}</td>
                    <td><strong>${esc(getJenisLabel(l))}</strong></td>
                    <td><strong>${esc(l.judulSurat)}</strong></td>
                    <td style="font-size:12px">
                      ${l.fileDoc ? '<span class="badge neutral">DOC</span>' : ''}
                      ${l.filePdf ? '<span class="badge ok">PDF</span>' : ''}
                    </td>
                    <td>${renderStatusBadge(l.status)}</td>
                    <td style="text-align:center">
                      ${canToggleEoffice ? `
                        <button type="button" class="eval-toggle ${eofficeDone ? 'done' : ''}" data-toggle-eoffice="${esc(l.id)}" title="${eofficeDone ? 'Klik untuk ubah ke Belum Upload e-Office' : 'Klik untuk tandai Sudah Upload e-Office'}">
                          ${eofficeDone ? '✓ Sudah' : 'Belum'}
                        </button>
                      ` : `
                        <span class="badge ${eofficeDone ? 'ok' : 'neutral'}">${eofficeDone ? '✓ Sudah' : 'Belum'}</span>
                      `}
                    </td>
                    <td>
                      <div class="h-row-actions">
                        <button type="button" class="btn btn-sm ${l.status === 'menunggu_pemeriksaan' && isVerifierView ? 'btn-primary' : ''}" data-open-letter="${esc(l.id)}">
                          ${l.status === 'menunggu_pemeriksaan' && isVerifierView ? 'Periksa Surat' : 'Detail'}
                        </button>
                        ${canCreate && l.status !== 'disetujui' ? `<button type="button" class="btn btn-sm" style="color:var(--danger);border-color:var(--danger-border)" data-del-letter="${esc(l.id)}">Hapus</button>` : ''}
                      </div>
                    </td>
                  </tr>`;
                }).join('')}
              </tbody>
            </table>
          </div>
        ` : `
          <div class="h-empty-state">
            <h4>Belum ada pengajuan surat</h4>
            <p>${canCreate ? 'Klik <strong>+ Ajukan Surat Baru</strong> untuk mengunggah surat DOC dan PDF ke Kasubag TU.' : 'Belum ada pengajuan surat dari Satuan Pelaksana.'}</p>
          </div>
        `}
      </div>
    `;

    container.querySelector('#pBtnAddLetter')?.addEventListener('click', () => openLetterModal(null, effectiveSatpel));
    container.querySelector('#pSearchInput')?.addEventListener('input', (e) => {
      ui.search = e.target.value;
      renderPage(container);
      const inp = container.querySelector('#pSearchInput');
      if (inp) { inp.focus(); inp.setSelectionRange(ui.search.length, ui.search.length); }
    });
    container.querySelector('#pFilterSatpel')?.addEventListener('change', (e) => {
      ui.filterSatpel = e.target.value;
      renderPage(container);
    });
    container.querySelector('#pFilterStatus')?.addEventListener('change', (e) => {
      ui.filterStatus = e.target.value;
      renderPage(container);
    });
    container.querySelectorAll('[data-p-status-pill]').forEach((b) => {
      b.addEventListener('click', () => {
        ui.filterStatus = b.dataset.pStatusPill;
        renderPage(container);
      });
    });
    container.querySelectorAll('[data-toggle-eoffice]').forEach((b) => {
      b.addEventListener('click', () => {
        const item = data.letters.find((x) => x.id === b.dataset.toggleEoffice);
        if (!item) return;
        item.uploadedEoffice = !item.uploadedEoffice;
        item.uploadedEofficeAt = item.uploadedEoffice ? new Date().toISOString() : null;
        item.updatedAt = new Date().toISOString();
        persist();
        deps.toast(
          item.uploadedEoffice ? `"${item.judulSurat}" ditandai Sudah Upload e-Office.` : `"${item.judulSurat}" ditandai Belum Upload e-Office.`,
          item.uploadedEoffice ? 'success' : 'info'
        );
        renderPage(container);
      });
    });
    container.querySelectorAll('[data-open-letter]').forEach((b) => {
      b.addEventListener('click', () => navTo('detail', b.dataset.openLetter));
    });
    container.querySelectorAll('[data-del-letter]').forEach((b) => {
      b.addEventListener('click', () => {
        const item = data.letters.find((x) => x.id === b.dataset.delLetter);
        if (!item) return;
        deps.confirm('Hapus Pengajuan Surat?', `Surat "${item.judulSurat}" dan filenya akan dihapus.`, async () => {
          await deleteStoredFile(item.fileDoc);
          await deleteStoredFile(item.filePdf);
          const revAll = Array.isArray(item.revisiFiles) ? item.revisiFiles : (item.revisiFile ? [item.revisiFile] : []);
          for (const rf of revAll) await deleteStoredFile(rf);
          await deleteStoredFile(item.approvedFile);
          data.letters = data.letters.filter((x) => x.id !== item.id);
          persist();
          deps.toast('Pengajuan surat dihapus.', 'danger');
          renderPage(container);
        });
      });
    });
  }

  function renderLetterDetail(container, access) {
    const item = data.letters.find((l) => l.id === ui.letterId);
    if (!item || (access.isSatpel && item.satpel_id !== access.satpelId)) {
      container.innerHTML = `<div class="h-card"><div class="h-empty-state"><h4>Surat tidak ditemukan</h4><button type="button" class="btn btn-primary" id="pBackHome">Kembali</button></div></div>`;
      container.querySelector('#pBackHome')?.addEventListener('click', () => navTo('home'));
      return;
    }

    const canEditSatpel = (access.isSatpel || access.isAdmin) && item.status !== 'disetujui';
    const canVerify = (access.isKasubagTU || access.isAdmin) && item.status === 'menunggu_pemeriksaan';
    const canToggleEoffice = access.isKasubagTU || access.isAdmin;
    const eofficeDone = Boolean(item.uploadedEoffice);

    container.innerHTML = `
      <div class="h-breadcrumb">
        <button type="button" data-p-home>Administrasi Persuratan</button>
        <span class="sep">/</span>
        <span class="current">${esc(item.judulSurat)}</span>
      </div>

      <div class="h-hero-bar">
        <div class="h-hero-info">
          <h2>${esc(item.judulSurat)} ${renderStatusBadge(item.status)} ${renderSatpelBadge(item.satpel_id)} <span class="badge ${eofficeDone ? 'ok' : 'neutral'}">e-Office: ${eofficeDone ? '✓ Sudah' : 'Belum'}</span></h2>
          <p>${esc(getJenisLabel(item))} · Diajukan ${esc(fmtDateTime(item.submittedAt || item.createdAt))}</p>
        </div>
        <div class="h-hero-actions">
          ${canToggleEoffice ? `<button type="button" class="eval-toggle ${eofficeDone ? 'done' : ''}" id="pBtnToggleEoffice">${eofficeDone ? '✓ Sudah Upload e-Office' : 'Tandai Sudah e-Office'}</button>` : ''}
          ${canEditSatpel ? `<button type="button" class="btn" id="pBtnEdit">${item.status === 'perlu_revisi' ? 'Perbaiki / Upload Ulang' : 'Edit Surat'}</button>` : ''}
          ${canVerify ? `<button type="button" class="btn btn-success" id="pBtnApprove">Setujui Surat</button>` : ''}
          ${canVerify ? `<button type="button" class="btn btn-danger" id="pBtnRevisi">Revisi</button>` : ''}
        </div>
      </div>

      ${item.status === 'perlu_revisi' && item.revisiNote ? (() => {
        const revList = Array.isArray(item.revisiFiles) && item.revisiFiles.length ? item.revisiFiles : (item.revisiFile ? [item.revisiFile] : []);
        return `
        <div class="h-revisi-note-box" style="margin-bottom:16px">
          <strong>Catatan Revisi dari Kasubag TU:</strong>
          <div style="margin-bottom:8px">${esc(item.revisiNote)}</div>
          ${revList.length ? `
            <div class="h-doc-files">
              ${revList.map((rf, idx) => `
                <span class="h-file-chip">
                  <span>Lampiran Revisi ${revList.length > 1 ? `#${idx + 1}` : ''}: ${esc(rf.name)} (${fmtBytes(rf.size)})</span>
                  <button type="button" data-prev-rev="${idx}">Lihat</button>
                  <button type="button" data-dl-rev="${idx}">Unduh</button>
                </span>
              `).join('')}
            </div>
          ` : ''}
        </div>
      `;
      })() : ''}

      ${item.status === 'disetujui' ? `
        <div class="h-payment-banner">
          <div>
            <strong>Surat Disetujui oleh Kasubag TU</strong>
            <p>Disetujui pada ${esc(fmtDateTime(item.approvedAt))}${item.approvedFile ? ` · Lampiran Final: ${esc(item.approvedFile.name)}` : ''}</p>
          </div>
          ${item.approvedFile ? `
            <div style="display:flex;gap:8px">
              <button type="button" class="btn btn-sm" id="pPrevAppFile">Preview Surat Final</button>
              <button type="button" class="btn btn-sm btn-success" id="pDlAppFile">Download Surat Final</button>
            </div>
          ` : ''}
        </div>
      ` : ''}

      <div class="h-card">
        <div class="h-card-head"><h3>Berkas Surat (DOC &amp; PDF)</h3></div>
        <div class="h-card-body">
          <div class="p-doc-pair">
            <div class="h-doc-row">
              <div class="h-doc-top">
                <div class="h-doc-info">
                  <div class="h-doc-name">File Surat (DOC / DOCX)</div>
                  ${item.fileDoc ? `
                    <div class="h-doc-files">
                      <span class="h-file-chip">
                        <span>${esc(item.fileDoc.name)} (${fmtBytes(item.fileDoc.size)})</span>
                        <button type="button" id="pPrevDoc">Lihat</button>
                        <button type="button" id="pDlDoc">Unduh</button>
                      </span>
                    </div>
                  ` : `<div style="margin-top:4px;font-size:12px;color:var(--text-muted)">Belum ada file DOC diunggah.</div>`}
                </div>
              </div>
            </div>

            <div class="h-doc-row">
              <div class="h-doc-top">
                <div class="h-doc-info">
                  <div class="h-doc-name">File Surat (PDF)</div>
                  ${item.filePdf ? `
                    <div class="h-doc-files">
                      <span class="h-file-chip">
                        <span>${esc(item.filePdf.name)} (${fmtBytes(item.filePdf.size)})</span>
                        <button type="button" id="pPrevPdf">Lihat</button>
                        <button type="button" id="pDlPdf">Unduh</button>
                      </span>
                    </div>
                  ` : `<div style="margin-top:4px;font-size:12px;color:var(--text-muted)">Belum ada file PDF diunggah.</div>`}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    `;

    container.querySelector('[data-p-home]')?.addEventListener('click', () => navTo('home'));
    container.querySelector('#pBtnToggleEoffice')?.addEventListener('click', () => {
      item.uploadedEoffice = !item.uploadedEoffice;
      item.uploadedEofficeAt = item.uploadedEoffice ? new Date().toISOString() : null;
      item.updatedAt = new Date().toISOString();
      persist();
      deps.toast(
        item.uploadedEoffice ? 'Status e-Office ditandai Sudah.' : 'Status e-Office ditandai Belum.',
        item.uploadedEoffice ? 'success' : 'info'
      );
      renderPage(container);
    });
    container.querySelector('#pBtnEdit')?.addEventListener('click', () => openLetterModal(item));
    container.querySelector('#pBtnApprove')?.addEventListener('click', () => openApproveModal(item, () => renderPage(container)));
    container.querySelector('#pBtnRevisi')?.addEventListener('click', () => openRevisionModal(item, () => renderPage(container)));
    container.querySelector('#pPrevDoc')?.addEventListener('click', () => previewFile(item.fileDoc));
    container.querySelector('#pDlDoc')?.addEventListener('click', () => downloadFile(item.fileDoc));
    container.querySelector('#pPrevPdf')?.addEventListener('click', () => previewFile(item.filePdf));
    container.querySelector('#pDlPdf')?.addEventListener('click', () => downloadFile(item.filePdf));
    const revList = Array.isArray(item.revisiFiles) && item.revisiFiles.length ? item.revisiFiles : (item.revisiFile ? [item.revisiFile] : []);
    container.querySelectorAll('[data-prev-rev]').forEach((b) => {
      b.addEventListener('click', () => {
        const rf = revList[Number(b.dataset.prevRev)];
        if (rf) previewFile(rf);
      });
    });
    container.querySelectorAll('[data-dl-rev]').forEach((b) => {
      b.addEventListener('click', () => {
        const rf = revList[Number(b.dataset.dlRev)];
        if (rf) downloadFile(rf);
      });
    });
    container.querySelector('#pPrevAppFile')?.addEventListener('click', () => previewFile(item.approvedFile));
    container.querySelector('#pDlAppFile')?.addEventListener('click', () => downloadFile(item.approvedFile));
  }

  function init(config) {
    deps = { ...deps, ...(config || {}) };
    updateBadges();
  }

  window.PersuratanModule = {
    init,
    getUserAccess,
    updateBadges,
    renderPage,
    openHome,
    parseHash,
    clearHash,
    getExportData,
    applyRemoteData,
  };
})();
