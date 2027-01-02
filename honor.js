/* ==================== ADMINISTRASI HONOR PELATIHAN MODULE ==================== */
(() => {
  'use strict';

  const HONOR_STORAGE_KEY = 'bangkom_jppc_honor_v1';
  const IDB_NAME = 'bangkom_honor_files_v1';
  const IDB_STORE = 'files';

  const SATPEL_OPTIONS = [
    { id: 'pemerintahan_teknis', name: 'Satuan Pelaksana Pemerintahan dan Teknis', short: 'Pemerintahan & Teknis', cls: 'pt' },
    { id: 'sosial_kultural', name: 'Satuan Pelaksana Sosial Kultural', short: 'Sosial Kultural', cls: 'sk' },
  ];
  const SATPEL_INFO = Object.fromEntries(SATPEL_OPTIONS.map((s) => [s.id, s]));

  const PPH_OPTIONS = [
    { id: 'non_pns', label: 'Non-PNS', rate: 0.025, rateLabel: '2,5%' },
    { id: 'gol_3', label: 'Golongan III', rate: 0.05, rateLabel: '5%' },
    { id: 'gol_4', label: 'Golongan IV', rate: 0.15, rateLabel: '15%' },
  ];
  const PPH_INFO = Object.fromEntries(PPH_OPTIONS.map((p) => [p.id, p]));

  const BANK_OPTIONS = [
    'Bank DKI',
    'Bank Mandiri',
    'BCA',
    'BRI',
    'BNI',
    'BSI (Bank Syariah Indonesia)',
    'BTN',
    'CIMB Niaga',
    'Bank Lainnya',
  ];

  const NARASUMBER_DOCS = [
    { key: 'biodata', label: 'Biodata / CV', required: true, multiple: false },
    { key: 'ktp', label: 'KTP', required: true, multiple: false },
    { key: 'npwp', label: 'NPWP', required: true, multiple: false },
    { key: 'buku_tabungan', label: 'Buku Tabungan', required: false, multiple: false },
    { key: 'daftar_hadir', label: 'Daftar Hadir', required: true, multiple: false },
    { key: 'surat_permohonan', label: 'Surat Permohonan Narasumber', required: true, multiple: false },
    { key: 'spj', label: 'SPJ', required: true, multiple: false },
  ];

  const MAMIN_DOCS = [
    { key: 'invoice_kwitansi', label: 'Invoice dan Kwitansi', required: true, multiple: false },
    { key: 'surat_panggilan', label: 'Surat Panggilan Peserta', required: true, multiple: false },
    { key: 'daftar_hadir_peserta', label: 'Daftar Hadir Peserta', required: true, multiple: false },
    { key: 'daftar_hadir_penyelenggara', label: 'Daftar Hadir Penyelenggara', required: true, multiple: false },
    { key: 'daftar_hadir_narasumber', label: 'Daftar Hadir Narasumber', required: true, multiple: false },
    { key: 'foto_kegiatan', label: 'Foto Kegiatan dan Mamin', required: true, multiple: true },
  ];

  const STATUS_LABELS = {
    draft: 'Draft',
    menunggu_verifikasi: 'Menunggu Verifikasi',
    perlu_revisi: 'Perlu Revisi',
    siap_bayar: 'Siap Bayar',
    lunas: 'Dibayar / Lunas',
    terverifikasi: 'Terverifikasi',
    belum_unggah: 'Belum Diunggah',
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

  function isValidDocFile(file) {
    if (!file) return false;
    const allowedMime = ['application/pdf', 'image/jpeg', 'image/jpg', 'image/png'];
    const name = String(file.name || '').toLowerCase();
    const extOk = name.endsWith('.pdf') || name.endsWith('.jpg') || name.endsWith('.jpeg') || name.endsWith('.png');
    return allowedMime.includes(String(file.type || '').toLowerCase()) || extOk;
  }

  async function fileToBase64(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const res = String(reader.result || '');
        const idx = res.indexOf(',');
        resolve(idx >= 0 ? res.slice(idx + 1) : res);
      };
      reader.onerror = () => reject(new Error('Gagal membaca file untuk upload.'));
      reader.readAsDataURL(file);
    });
  }

  async function uploadToGoogleDrive(file, mime, folderPath = [], targetName = null) {
    const url = (data.driveWebAppUrl || '').trim();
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
    if (!resp.ok) {
      throw new Error(`Google Drive merespons HTTP ${resp.status}.`);
    }
    const json = await resp.json();
    if (!json || !json.ok) {
      throw new Error(json?.error || 'Upload ke Google Drive gagal.');
    }
    return {
      driveFileId: json.driveFileId,
      previewUrl: json.previewUrl,
      viewUrl: json.viewUrl,
      downloadUrl: json.downloadUrl,
      folderUrl: json.folderUrl,
    };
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
    el.querySelector('#hUploadLoadTitle').textContent = title || 'Sedang Mengunggah Dokumen...';
    el.querySelector('#hUploadLoadDetail').textContent = detail || 'Mohon tunggu hingga proses selesai.';
  }

  function hideUploadLoading() {
    document.getElementById('honorUploadLoading')?.remove();
  }

  function sanitizeSlug(str, maxLen = 40) {
    return String(str || '')
      .replace(/[\\/:*?"<>|]/g, ' ')
      .replace(/\s+/g, '-')
      .replace(/-+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, maxLen);
  }

  function buildStandardFileName(originalName, docLabel, item, type, suffix = '') {
    const rawName = String(originalName || 'dokumen.pdf');
    const dotIdx = rawName.lastIndexOf('.');
    const ext = dotIdx > 0 ? rawName.slice(dotIdx).toLowerCase() : '.pdf';
    const pel = getPelatihanById(item.pelatihanId);
    const ang = getAngkatanById(item.angkatanId);

    const docPart = sanitizeSlug(docLabel, 35) || 'Dokumen';
    const ownerPart = type === 'narasumber'
      ? sanitizeSlug(item.nama, 32)
      : `Mamin_${sanitizeSlug(fmtDateOnly(item.tanggal), 28)}`;
    const pelPart = sanitizeSlug(pel?.namaPelatihan, 36);
    const angPart = sanitizeSlug(ang?.namaAngkatan, 20);
    const suffixPart = suffix ? `-${suffix}` : '';

    return `${docPart}${suffixPart}_${ownerPart}_${pelPart}_${angPart}${ext}`;
  }

  async function saveUploadedFile(file, folderPath = [], customFileName = null) {
    if (!isValidDocFile(file)) {
      throw new Error('Format file harus PDF, JPG, atau PNG.');
    }
    const maxBytes = 15 * 1024 * 1024;
    if (file.size > maxBytes) {
      throw new Error('Ukuran file maksimal 15 MB.');
    }
    const finalName = customFileName || file.name;
    const mime = file.type || (finalName.toLowerCase().endsWith('.pdf') ? 'application/pdf' : 'image/png');
    const driveMeta = await uploadToGoogleDrive(file, mime, folderPath, finalName);

    const db = await openFileDB();
    const fileId = `hf-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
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

  async function deleteStoredFile(fileMetaOrId) {
    const fileId = typeof fileMetaOrId === 'string' ? fileMetaOrId : fileMetaOrId?.fileId;
    const driveFileId = typeof fileMetaOrId === 'object' ? fileMetaOrId?.driveFileId : null;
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
    const url = (data.driveWebAppUrl || '').trim();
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

  function fmtRp(value) {
    const n = Math.round(Number(value) || 0);
    return `Rp ${n.toLocaleString('id-ID')}`;
  }

  function fmtRpPlain(value) {
    const n = Math.round(Number(value) || 0);
    return n.toLocaleString('id-ID');
  }

  function parseCurrency(str) {
    const cleaned = String(str ?? '').replace(/[^0-9]/g, '');
    return cleaned ? Number(cleaned) : 0;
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

  function fmtDateOnly(ymd) {
    if (!ymd) return '-';
    const parts = String(ymd).split('-');
    if (parts.length !== 3) return ymd;
    const d = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
    if (Number.isNaN(d.getTime())) return ymd;
    return d.toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' });
  }

  function fmtBytes(bytes) {
    const b = Number(bytes) || 0;
    if (b < 1024) return `${b} B`;
    if (b < 1024 * 1024) return `${(b / 1024).toFixed(1)} KB`;
    return `${(b / (1024 * 1024)).toFixed(2)} MB`;
  }

  function emptyDocEntry() {
    return {
      files: [],
      status: 'belum_unggah',
      revisiNote: '',
      verifiedAt: null,
      verifiedBy: null,
    };
  }

  function makeInitialDocs(defs) {
    const out = {};
    defs.forEach((d) => { out[d.key] = emptyDocEntry(); });
    return out;
  }

  function getDocDefs(type) {
    return type === 'mamin' ? MAMIN_DOCS : NARASUMBER_DOCS;
  }

  function getDocEntry(item, key) {
    if (!item.dokumen) item.dokumen = {};
    if (!item.dokumen[key]) item.dokumen[key] = emptyDocEntry();
    return item.dokumen[key];
  }

  function isDocUploaded(entry) {
    return Boolean(entry && Array.isArray(entry.files) && entry.files.length > 0);
  }

  function allRequiredUploaded(item, type) {
    return getDocDefs(type)
      .filter((d) => d.required)
      .every((d) => isDocUploaded(getDocEntry(item, d.key)));
  }

  function allRequiredVerified(item, type) {
    return getDocDefs(type)
      .filter((d) => d.required)
      .every((d) => {
        const entry = getDocEntry(item, d.key);
        return isDocUploaded(entry) && entry.status === 'terverifikasi';
      });
  }

  function recomputeItemStatus(item, type) {
    if (item.pembayaran && item.pembayaran.buktiTransfer) {
      item.status = 'lunas';
      return item.status;
    }
    const defs = getDocDefs(type);
    const hasRevision = defs.some((d) => getDocEntry(item, d.key).status === 'perlu_revisi');
    if (hasRevision) {
      item.status = 'perlu_revisi';
      return item.status;
    }
    if (item.status === 'draft' && !item.submittedAt) {
      return 'draft';
    }
    if (allRequiredVerified(item, type)) {
      item.status = 'siap_bayar';
      return item.status;
    }
    item.status = 'menunggu_verifikasi';
    return item.status;
  }

  function computeHonorCalc(jumlahJP, hargaSatuan, golonganPPh) {
    const jp = Math.max(0, Number(jumlahJP) || 0);
    const rate = Math.max(0, Number(hargaSatuan) || 0);
    const pph = PPH_INFO[golonganPPh] || PPH_INFO.non_pns;
    const honorKotor = Math.round(jp * rate);
    const potonganPPh = Math.round(honorKotor * pph.rate);
    const honorNetto = honorKotor - potonganPPh;
    return {
      jumlahJP: jp,
      hargaSatuan: rate,
      golonganPPh: pph.id,
      tarifPPh: pph.rate,
      rateLabel: pph.rateLabel,
      honorKotor,
      potonganPPh,
      honorNetto,
    };
  }

  function computeMaminCalc(totalNominal) {
    const bruto = Math.max(0, Math.round(Number(totalNominal) || 0));
    const potonganPPh23 = Math.round(bruto * 0.02);
    const totalNetto = bruto - potonganPPh23;
    return {
      bruto,
      tarifPPh23: 0.02,
      potonganPPh23,
      totalNetto,
    };
  }

  function getMaminAmounts(m) {
    const bruto = Math.max(0, Math.round(Number(m?.totalNominal) || 0));
    const potonganPPh23 = typeof m?.potonganPPh23 === 'number' ? m.potonganPPh23 : Math.round(bruto * 0.02);
    const totalNetto = typeof m?.totalNetto === 'number' ? m.totalNetto : (bruto - potonganPPh23);
    return { bruto, potonganPPh23, totalNetto };
  }

  // ==================== RBAC ====================
  function getUserAccess(session) {
    if (!session || !session.username) {
      return { allowed: false, isGuest: true, isBendahara: false, isSatpel: false, isAdmin: false, satpelId: null, roleKey: null, label: 'Tamu' };
    }
    const roleRaw = String(session.role || '').trim();
    const roleLower = roleRaw.toLowerCase();
    if (roleLower === 'bendahara') {
      return {
        allowed: true,
        isGuest: false,
        isBendahara: true,
        isKasubagTU: false,
        isSatpel: false,
        isAdmin: false,
        satpelId: null,
        roleKey: 'bendahara',
        label: 'Bendahara',
      };
    }
    if (roleLower.includes('kasubag')) {
      return {
        allowed: true,
        isGuest: false,
        isBendahara: false,
        isKasubagTU: true,
        isSatpel: false,
        isAdmin: false,
        satpelId: null,
        roleKey: 'kasubag_tu',
        label: 'Kasubag TU',
      };
    }
    if (roleLower.includes('pemerintahan') && roleLower.includes('teknis')) {
      return {
        allowed: true,
        isGuest: false,
        isBendahara: false,
        isSatpel: true,
        isAdmin: false,
        satpelId: 'pemerintahan_teknis',
        roleKey: 'pemerintahan_teknis',
        label: SATPEL_INFO.pemerintahan_teknis.name,
      };
    }
    if (roleLower.includes('sosial') && roleLower.includes('kultural')) {
      return {
        allowed: true,
        isGuest: false,
        isBendahara: false,
        isSatpel: true,
        isAdmin: false,
        satpelId: 'sosial_kultural',
        roleKey: 'sosial_kultural',
        label: SATPEL_INFO.sosial_kultural.name,
      };
    }
    if (roleLower === 'admin utama' || roleLower === 'admin' || roleLower === 'super admin') {
      return {
        allowed: true,
        isGuest: false,
        isBendahara: false,
        isSatpel: false,
        isAdmin: true,
        satpelId: null,
        roleKey: 'admin',
        label: 'Administrator',
      };
    }
    return {
      allowed: false,
      isGuest: false,
      isBendahara: false,
      isSatpel: false,
      isAdmin: false,
      satpelId: null,
      roleKey: null,
      label: roleRaw || 'Tidak Memiliki Akses',
    };
  }

  // ==================== STATE & PERSISTENCE ====================
  function emptyState() {
    return {
      pelatihan: [],
      angkatan: [],
      narasumber: [],
      mamin: [],
      notifications: [],
      driveWebAppUrl: '',
      bendaharaPhone: '',
      satpelPhones: {
        pemerintahan_teknis: '',
        sosial_kultural: '',
      },
    };
  }

  function loadData() {
    try {
      const raw = localStorage.getItem(HONOR_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        return {
          pelatihan: Array.isArray(parsed.pelatihan) ? parsed.pelatihan : [],
          angkatan: Array.isArray(parsed.angkatan) ? parsed.angkatan : [],
          narasumber: Array.isArray(parsed.narasumber) ? parsed.narasumber : [],
          mamin: Array.isArray(parsed.mamin) ? parsed.mamin : [],
          notifications: Array.isArray(parsed.notifications) ? parsed.notifications : [],
          driveWebAppUrl: String(parsed.driveWebAppUrl || ''),
          bendaharaPhone: String(parsed.bendaharaPhone || ''),
          satpelPhones: {
            pemerintahan_teknis: String(parsed.satpelPhones?.pemerintahan_teknis || ''),
            sosial_kultural: String(parsed.satpelPhones?.sosial_kultural || ''),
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
    onNavigateHonor: () => {},
    onRequireLogin: () => {},
    onStateChanged: () => {},
    toast: (msg) => alert(msg),
    confirm: (title, msg, cb) => { if (window.confirm(`${title}\n\n${msg}`)) cb(); },
  };

  const ui = {
    page: 'home', // home | pelatihan_detail | angkatan_detail | detail_narasumber | detail_mamin
    pelatihanId: null,
    angkatanId: null,
    itemId: null,
    angkatanTab: 'narasumber', // narasumber | mamin
    adminMode: 'bendahara', // bendahara | pemerintahan_teknis | sosial_kultural
    search: '',
    filterSatpel: 'all',
    filterStatus: 'all',
    notifOpen: false,
    previewObjectUrl: null,
  };

  function persist() {
    try {
      localStorage.setItem(HONOR_STORAGE_KEY, JSON.stringify(data));
    } catch (e) {
      deps.toast('Gagal menyimpan data Honor Pelatihan ke browser.', 'danger');
    }
    deps.onStateChanged();
    updateBadges();
  }

  function getExportData() {
    return {
      pelatihan: data.pelatihan,
      angkatan: data.angkatan,
      narasumber: data.narasumber,
      mamin: data.mamin,
      notifications: data.notifications,
      driveWebAppUrl: data.driveWebAppUrl || '',
      bendaharaPhone: data.bendaharaPhone || '',
      satpelPhones: data.satpelPhones,
    };
  }

  function applyRemoteData(remote) {
    if (!remote || typeof remote !== 'object') return;
    data = {
      pelatihan: Array.isArray(remote.pelatihan) ? remote.pelatihan : [],
      angkatan: Array.isArray(remote.angkatan) ? remote.angkatan : [],
      narasumber: Array.isArray(remote.narasumber) ? remote.narasumber : [],
      mamin: Array.isArray(remote.mamin) ? remote.mamin : [],
      notifications: Array.isArray(remote.notifications) ? remote.notifications : [],
      driveWebAppUrl: String(remote.driveWebAppUrl || data.driveWebAppUrl || ''),
      bendaharaPhone: String(remote.bendaharaPhone || data.bendaharaPhone || ''),
      satpelPhones: {
        pemerintahan_teknis: String(remote.satpelPhones?.pemerintahan_teknis || data.satpelPhones?.pemerintahan_teknis || ''),
        sosial_kultural: String(remote.satpelPhones?.sosial_kultural || data.satpelPhones?.sosial_kultural || ''),
      },
    };
    try {
      localStorage.setItem(HONOR_STORAGE_KEY, JSON.stringify(data));
    } catch (e) { /* ignore */ }
    updateBadges();
    renderNotifDropdown();
  }

  // ==================== NOTIFICATIONS ====================
  function pushNotification({ targetRole, category, statusLabel, title, message, linkRoute }) {
    const notif = {
      id: genId('hnot'),
      targetRole,
      category: category || 'info', // info | warning | danger | success
      statusLabel: statusLabel || '',
      title,
      message,
      linkRoute,
      readBy: [],
      createdAt: new Date().toISOString(),
    };
    data.notifications.unshift(notif);
    if (data.notifications.length > 150) {
      data.notifications = data.notifications.slice(0, 150);
    }
  }

  function getVisibleNotifications(session) {
    const access = getUserAccess(session);
    if (!access.allowed) return [];
    if (access.isAdmin) return data.notifications;
    return data.notifications.filter((n) => n.targetRole === access.roleKey);
  }

  function isNotifUnread(notif, session) {
    if (!session?.username) return false;
    return !Array.isArray(notif.readBy) || !notif.readBy.includes(session.username.toLowerCase());
  }

  function getUnreadCount(session) {
    return getVisibleNotifications(session).filter((n) => isNotifUnread(n, session)).length;
  }

  function getActionableCount(session) {
    const access = getUserAccess(session);
    if (!access.allowed) return 0;
    const allItems = [
      ...data.narasumber.filter(isItemInActiveYear).map((i) => ({ ...i, _type: 'narasumber' })),
      ...data.mamin.filter(isItemInActiveYear).map((i) => ({ ...i, _type: 'mamin' })),
    ];
    if (access.isBendahara || access.isAdmin) {
      return allItems.filter((i) => i.status === 'menunggu_verifikasi' || i.status === 'siap_bayar').length;
    }
    if (access.isSatpel) {
      return allItems.filter((i) => i.satpel_id === access.satpelId && i.status === 'perlu_revisi').length;
    }
    return 0;
  }

  function markNotifRead(notifId) {
    const session = deps.getSession();
    if (!session?.username) return;
    const uname = session.username.toLowerCase();
    const n = data.notifications.find((x) => x.id === notifId);
    if (!n) return;
    if (!Array.isArray(n.readBy)) n.readBy = [];
    if (!n.readBy.includes(uname)) {
      n.readBy.push(uname);
      persist();
    }
  }

  function markAllNotifsRead() {
    const session = deps.getSession();
    if (!session?.username) return;
    const uname = session.username.toLowerCase();
    let changed = false;
    getVisibleNotifications(session).forEach((n) => {
      if (!Array.isArray(n.readBy)) n.readBy = [];
      if (!n.readBy.includes(uname)) {
        n.readBy.push(uname);
        changed = true;
      }
    });
    if (changed) {
      persist();
      renderNotifDropdown();
      deps.toast('Semua notifikasi telah ditandai dibaca.', 'success');
    }
  }

  function updateBadges() {
    const session = deps.getSession();
    const access = getUserAccess(session);

    // Sidebar menu visibility & badge (selalu terlihat; saat diklik dicek hak aksesnya)
    const navBtn = document.getElementById('navHonorPelatihan');
    const navSection = document.getElementById('navSectionHonor');
    const navBadge = document.getElementById('navCountHonor');
    if (navBtn) navBtn.hidden = false;
    if (navSection) navSection.hidden = false;
    if (navBadge) {
      const actionable = access.allowed ? getActionableCount(session) : 0;
      navBadge.textContent = String(actionable);
      navBadge.classList.toggle('danger', actionable > 0);
      navBadge.hidden = actionable === 0;
    }

    // Notification bell visibility & badge
    const bellWrap = document.getElementById('notifBellWrap');
    const bellBadge = document.getElementById('notifUnreadBadge');
    if (bellWrap) bellWrap.hidden = !access.allowed;
    if (bellBadge) {
      const unread = getUnreadCount(session);
      bellBadge.textContent = unread > 99 ? '99+' : String(unread);
      bellBadge.hidden = unread === 0;
    }
  }

  function renderNotifDropdown() {
    const listEl = document.getElementById('notifList');
    if (!listEl) return;
    const session = deps.getSession();
    const list = getVisibleNotifications(session);
    if (!list.length) {
      listEl.innerHTML = `<div class="notif-empty">Belum ada notifikasi saat ini.</div>`;
      return;
    }
    const iconChar = { info: 'i', danger: '!', warning: 'Rp', success: '✓' };
    listEl.innerHTML = list.slice(0, 40).map((n) => {
      const unread = isNotifUnread(n, session);
      const badgeCls =
        n.category === 'danger' ? 'perlu_revisi' :
        n.category === 'warning' ? 'siap_bayar' :
        n.category === 'success' ? 'lunas' : 'menunggu_verifikasi';
      return `
        <button type="button" class="notif-item ${unread ? 'unread' : ''} cat-${esc(n.category)}" data-notif-id="${esc(n.id)}">
          <div class="notif-icon-circle ${esc(n.category)}">${esc(iconChar[n.category] || 'i')}</div>
          <div class="notif-body">
            <div class="notif-title-row">
              <strong>${esc(n.title)}</strong>
              ${unread ? '<span style="width:7px;height:7px;border-radius:50%;background:#1d4ed8;flex-shrink:0"></span>' : ''}
            </div>
            <div class="notif-msg">${esc(n.message)}</div>
            <div class="notif-meta">
              ${n.statusLabel ? `<span class="h-badge ${badgeCls}" style="padding:1px 7px;font-size:10px">${esc(n.statusLabel)}</span>` : ''}
              <span>${esc(fmtDateTime(n.createdAt))}</span>
            </div>
          </div>
        </button>`;
    }).join('');

    listEl.querySelectorAll('[data-notif-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.notifId;
        const notif = data.notifications.find((x) => x.id === id);
        if (!notif) return;
        markNotifRead(id);
        toggleNotifDropdown(false);
        if (notif.linkRoute) {
          ui.page = notif.linkRoute.page;
          ui.pelatihanId = notif.linkRoute.pelatihanId || null;
          ui.angkatanId = notif.linkRoute.angkatanId || null;
          ui.itemId = notif.linkRoute.itemId || null;
          syncHash();
          deps.onNavigateHonor();
        }
      });
    });
  }

  function toggleNotifDropdown(force) {
    const dd = document.getElementById('notifDropdown');
    if (!dd) return;
    ui.notifOpen = typeof force === 'boolean' ? force : !ui.notifOpen;
    dd.classList.toggle('open', ui.notifOpen);
    if (ui.notifOpen) renderNotifDropdown();
  }

  // ==================== HASH ROUTING ====================
  function syncHash(replace = false) {
    let h = '#honor';
    if (ui.page === 'pelatihan_detail' && ui.pelatihanId) h = `#honor/pelatihan/${ui.pelatihanId}`;
    else if (ui.page === 'angkatan_detail' && ui.angkatanId) h = `#honor/angkatan/${ui.angkatanId}`;
    else if (ui.page === 'detail_narasumber' && ui.itemId) h = `#honor/narasumber/${ui.itemId}`;
    else if (ui.page === 'detail_mamin' && ui.itemId) h = `#honor/mamin/${ui.itemId}`;
    if (window.location.hash !== h) {
      if (replace) history.replaceState(null, '', h);
      else history.pushState(null, '', h);
    }
  }

  function clearHash(replace = true) {
    if (window.location.hash.startsWith('#honor')) {
      const target = window.location.pathname + window.location.search;
      if (replace) history.replaceState(null, '', target);
      else history.pushState(null, '', target);
    }
  }

  function parseHash() {
    const h = window.location.hash || '';
    if (!h.startsWith('#honor')) return false;
    const parts = h.replace(/^#honor\/?/, '').split('/').filter(Boolean);
    if (!parts.length) {
      ui.page = 'home';
      ui.pelatihanId = null;
      ui.angkatanId = null;
      ui.itemId = null;
    } else if (parts[0] === 'pelatihan' && parts[1]) {
      ui.page = 'pelatihan_detail';
      ui.pelatihanId = parts[1];
    } else if (parts[0] === 'angkatan' && parts[1]) {
      ui.page = 'angkatan_detail';
      ui.angkatanId = parts[1];
      const ang = data.angkatan.find((a) => a.id === parts[1]);
      if (ang) ui.pelatihanId = ang.pelatihanId;
    } else if (parts[0] === 'narasumber' && parts[1]) {
      ui.page = 'detail_narasumber';
      ui.itemId = parts[1];
      const nar = data.narasumber.find((n) => n.id === parts[1]);
      if (nar) { ui.angkatanId = nar.angkatanId; ui.pelatihanId = nar.pelatihanId; }
    } else if (parts[0] === 'mamin' && parts[1]) {
      ui.page = 'detail_mamin';
      ui.itemId = parts[1];
      const mam = data.mamin.find((m) => m.id === parts[1]);
      if (mam) { ui.angkatanId = mam.angkatanId; ui.pelatihanId = mam.pelatihanId; }
    }
    return true;
  }

  function openHome() {
    ui.page = 'home';
    ui.pelatihanId = null;
    ui.angkatanId = null;
    ui.itemId = null;
    syncHash();
  }

  function navTo(page, ids = {}) {
    ui.page = page;
    if ('pelatihanId' in ids) ui.pelatihanId = ids.pelatihanId;
    if ('angkatanId' in ids) ui.angkatanId = ids.angkatanId;
    if ('itemId' in ids) ui.itemId = ids.itemId;
    syncHash();
    renderPage(document.getElementById('viewRoot'));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  // ==================== DATA ACCESS HELPERS ====================
  function getPelatihanYear(p) {
    return Number(p?.tahun) || 2027;
  }

  function isItemInActiveYear(item) {
    const activeYr = Number(deps.getActiveYear()) || 2026;
    const pel = getPelatihanById(item?.pelatihanId);
    if (pel) return getPelatihanYear(pel) === activeYr;
    return (Number(item?.tahun) || 2027) === activeYr;
  }

  function getPelatihanById(id) { return data.pelatihan.find((p) => p.id === id) || null; }
  function getAngkatanById(id) { return data.angkatan.find((a) => a.id === id) || null; }
  function getNarasumberById(id) { return data.narasumber.find((n) => n.id === id) || null; }
  function getMaminById(id) { return data.mamin.find((m) => m.id === id) || null; }

  function canAccessSatpel(access, satpelId) {
    if (!access.allowed) return false;
    if (access.isBendahara || access.isKasubagTU || access.isAdmin) return true;
    return access.satpelId === satpelId;
  }

  function computeAngkatanTotals(angkatanId) {
    const narList = data.narasumber.filter((n) => n.angkatanId === angkatanId);
    const mamList = data.mamin.filter((m) => m.angkatanId === angkatanId);
    const bruto = narList.reduce((s, n) => s + (Number(n.honorKotor) || 0), 0);
    const pajak = narList.reduce((s, n) => s + (Number(n.potonganPPh) || 0), 0);
    const netto = narList.reduce((s, n) => s + (Number(n.honorNetto) || 0), 0);
    const maminBruto = mamList.reduce((s, m) => s + getMaminAmounts(m).bruto, 0);
    const maminPajak = mamList.reduce((s, m) => s + getMaminAmounts(m).potonganPPh23, 0);
    const maminTotal = mamList.reduce((s, m) => s + getMaminAmounts(m).totalNetto, 0);
    const allItems = [...narList, ...mamList];
    const lunasCount = allItems.filter((i) => i.status === 'lunas').length;
    const belumLunasCount = allItems.length - lunasCount;
    const revisiCount = allItems.filter((i) => i.status === 'perlu_revisi').length;
    return {
      narCount: narList.length,
      mamCount: mamList.length,
      bruto, pajak, netto, maminBruto, maminPajak, maminTotal,
      grandTotalBruto: bruto + maminBruto,
      grandTotalNetto: netto + maminTotal,
      totalItems: allItems.length,
      lunasCount, belumLunasCount, revisiCount,
    };
  }

  function computePelatihanTotals(pelatihanId) {
    const angList = data.angkatan.filter((a) => a.pelatihanId === pelatihanId);
    return angList.reduce((acc, a) => {
      const t = computeAngkatanTotals(a.id);
      acc.angkatanCount += 1;
      acc.narCount += t.narCount;
      acc.mamCount += t.mamCount;
      acc.bruto += t.bruto;
      acc.pajak += t.pajak;
      acc.netto += t.netto;
      acc.maminBruto += t.maminBruto;
      acc.maminPajak += t.maminPajak;
      acc.maminTotal += t.maminTotal;
      acc.grandTotalBruto += t.grandTotalBruto;
      acc.grandTotalNetto += t.grandTotalNetto;
      acc.lunasCount += t.lunasCount;
      acc.belumLunasCount += t.belumLunasCount;
      acc.revisiCount += t.revisiCount;
      if (t.revisiCount > 0) acc.revisiAngkatanCount += 1;
      return acc;
    }, {
      angkatanCount: 0, narCount: 0, mamCount: 0,
      bruto: 0, pajak: 0, netto: 0, maminBruto: 0, maminPajak: 0, maminTotal: 0,
      grandTotalBruto: 0, grandTotalNetto: 0, lunasCount: 0, belumLunasCount: 0,
      revisiCount: 0, revisiAngkatanCount: 0,
    });
  }

  function renderSatpelBadge(satpelId) {
    const s = SATPEL_INFO[satpelId] || { name: satpelId, short: satpelId, cls: 'pt' };
    return `<span class="h-badge-satpel ${s.cls}">${esc(s.short)}</span>`;
  }

  function renderStatusBadge(status) {
    const label = STATUS_LABELS[status] || status;
    return `<span class="h-badge ${esc(status)}">${esc(label)}</span>`;
  }

  // ==================== MODAL HELPERS (DYNAMICALLY MOUNTED) ====================
  function ensureModalHost() {
    let host = document.getElementById('honorModalHost');
    if (!host) {
      host = document.createElement('div');
      host.id = 'honorModalHost';
      document.body.appendChild(host);
    }
    return host;
  }

  function openModal(html, onBind) {
    const host = ensureModalHost();
    host.innerHTML = `<div class="modal-backdrop open" id="honorActiveModal">${html}</div>`;
    const backdrop = document.getElementById('honorActiveModal');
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
    backdrop.querySelectorAll('[data-h-close]').forEach((b) => b.addEventListener('click', close));
    if (onBind) onBind(backdrop, close);
  }

  function buildItemFolderPath(item, type) {
    const pel = getPelatihanById(item.pelatihanId);
    const ang = getAngkatanById(item.angkatanId);
    const satpelName = SATPEL_INFO[item.satpel_id]?.short || item.satpel_id || 'Satpel';
    const itemFolder = type === 'narasumber'
      ? `Narasumber - ${item.nama || 'Tanpa Nama'}`
      : `Mamin - ${fmtDateOnly(item.tanggal)}`;
    return [satpelName, pel?.namaPelatihan || 'Pelatihan', ang?.namaAngkatan || 'Angkatan', itemFolder];
  }

  async function sendWablasNotification(phoneOrGroup, message) {
    const url = (data.driveWebAppUrl || '').trim();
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

  function openDriveSettingsModal() {
    openModal(`
      <div class="modal" style="max-width:560px;width:95vw">
        <div class="modal-header">
          <h3>Pengaturan Google Drive &amp; WA Notifikasi (Wablas)</h3>
          <button class="btn-icon" data-h-close aria-label="Tutup">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
          </button>
        </div>
        <form id="hDriveForm">
          <div class="modal-body">
            <p style="margin:0 0 12px;font-size:12.5px;color:var(--text-secondary)">
              Hubungkan dengan <strong>Google Apps Script Web App</strong> untuk menyimpan dokumen ke Google Drive sekaligus mengirim notifikasi WA otomatis melalui <strong>Wablas</strong>.
            </p>
            <div class="form-field" style="margin-bottom:12px">
              <label for="hDriveUrl">URL Web App Google Apps Script</label>
              <input type="url" id="hDriveUrl" value="${esc(data.driveWebAppUrl || '')}" placeholder="https://script.google.com/macros/s/.../exec" />
            </div>
            <div class="form-field" style="margin-bottom:12px">
              <label for="hBendaharaPhone">Nomor WA / ID Grup Bendahara <span class="req">*</span></label>
              <input type="text" id="hBendaharaPhone" value="${esc(data.bendaharaPhone || '')}" placeholder="08... atau ID Grup 120363..." />
            </div>
            <div class="form-grid">
              <div class="form-field">
                <label for="hSatPhonePT">No. WA / ID Grup Pem. &amp; Teknis (Opsional)</label>
                <input type="text" id="hSatPhonePT" value="${esc(data.satpelPhones?.pemerintahan_teknis || '')}" placeholder="08... atau 120363..." />
              </div>
              <div class="form-field">
                <label for="hSatPhoneSK">No. WA / ID Grup Sosial Kultural (Opsional)</label>
                <input type="text" id="hSatPhoneSK" value="${esc(data.satpelPhones?.sosial_kultural || '')}" placeholder="08... atau 120363..." />
              </div>
            </div>
            <div id="hDriveTestStatus" style="font-size:12px;margin-top:8px"></div>
          </div>
          <div class="modal-footer" style="justify-content:space-between">
            <div style="display:flex;gap:6px;flex-wrap:wrap">
              <button type="button" class="btn btn-sm" id="hBtnTestDrive">Uji Koneksi</button>
              <button type="button" class="btn btn-sm btn-warning" id="hBtnTestSendWa">Tes Kirim WA</button>
            </div>
            <div style="display:flex;gap:8px">
              <button type="button" class="btn" data-h-close>Batal</button>
              <button type="submit" class="btn btn-primary">Simpan</button>
            </div>
          </div>
        </form>
      </div>
    `, (backdrop, close) => {
      const urlInput = backdrop.querySelector('#hDriveUrl');
      const benInput = backdrop.querySelector('#hBendaharaPhone');
      const ptInput = backdrop.querySelector('#hSatPhonePT');
      const skInput = backdrop.querySelector('#hSatPhoneSK');
      const statusEl = backdrop.querySelector('#hDriveTestStatus');
      backdrop.querySelector('#hBtnTestDrive').addEventListener('click', async () => {
        const u = urlInput.value.trim();
        if (!u) {
          statusEl.innerHTML = '<span style="color:var(--warning)">Masukkan URL Web App terlebih dahulu.</span>';
          return;
        }
        statusEl.innerHTML = '<span style="color:var(--text-muted)">Menguji koneksi ke Google Drive &amp; Wablas...</span>';
        try {
          const r = await fetch(u);
          const j = await r.json();
          if (j && j.ok) {
            statusEl.innerHTML = `
              <div style="color:${j.configured ? 'var(--success)' : 'var(--warning)'};font-weight:700">${j.configured ? '✓ Google Drive siap' : '! ROOT_FOLDER_ID belum diisi'}</div>
              <div style="color:${j.wablasConfigured ? 'var(--success)' : 'var(--warning)'};font-weight:700">${j.wablasConfigured ? '✓ Wablas siap mengirim WA' : '! Konfigurasi Wablas di Apps Script belum lengkap'}</div>
            `;
          } else {
            statusEl.innerHTML = '<span style="color:var(--danger)">Respons tidak valid dari Apps Script.</span>';
          }
        } catch (err) {
          statusEl.innerHTML = `<span style="color:var(--danger)">Gagal terhubung: ${esc(err.message)}</span>`;
        }
      });

      backdrop.querySelector('#hBtnTestSendWa').addEventListener('click', async () => {
        const u = urlInput.value.trim();
        const target = benInput.value.trim();
        if (!u || !target) {
          statusEl.innerHTML = '<span style="color:var(--warning)">Isi URL Web App dan Nomor WA Bendahara terlebih dahulu.</span>';
          return;
        }
        const isGroup = /@g\.us$/i.test(target) || /^\d+-\d+$/.test(target) || /^120363\d{8,}$/.test(target);
        statusEl.innerHTML = '<span style="color:var(--text-muted)">Mengirim pesan WA tes via Wablas...</span>';
        try {
          const resp = await fetch(u, {
            method: 'POST',
            headers: { 'Content-Type': 'text/plain;charset=utf-8' },
            body: JSON.stringify({
              action: 'send_wa',
              phone: isGroup ? target : target.replace(/[^0-9]/g, ''),
              isGroup,
              message: '*[TES BANGKOM JPPC - ANGGARAN]* Koneksi WA Bendahara berhasil terhubung.',
            }),
          });
          const j = await resp.json();
          if (j && j.ok) {
            statusEl.innerHTML = `<span style="color:var(--success);font-weight:700">✓ Pesan WA tes berhasil dikirim ke ${esc(target)}!</span>`;
          } else {
            const errDetail = j?.error || j?.response?.message || JSON.stringify(j?.response || j);
            statusEl.innerHTML = `<span style="color:var(--danger);font-weight:700">✗ Gagal kirim WA: ${esc(errDetail)}</span>`;
          }
        } catch (err) {
          statusEl.innerHTML = `<span style="color:var(--danger)">✗ Error: ${esc(err.message)}</span>`;
        }
      });

      backdrop.querySelector('#hDriveForm').addEventListener('submit', (e) => {
        e.preventDefault();
        data.driveWebAppUrl = urlInput.value.trim();
        data.bendaharaPhone = benInput.value.trim();
        data.satpelPhones.pemerintahan_teknis = ptInput.value.trim();
        data.satpelPhones.sosial_kultural = skInput.value.trim();
        persist();
        close();
        deps.toast('Pengaturan Google Drive & WA Bendahara disimpan.', 'success');
        renderPage(document.getElementById('viewRoot'));
      });
    });
  }

  // ==================== FILE PREVIEW & DOWNLOAD ====================
  async function previewFile(fileMeta) {
    try {
      const rec = fileMeta.fileId ? await getStoredFile(fileMeta.fileId) : null;
      let bodyHtml = '';
      let downloadHref = fileMeta.downloadUrl || '#';
      let downloadName = fileMeta.name || 'dokumen';
      let driveOpenBtn = fileMeta.viewUrl ? `<a class="btn" href="${esc(fileMeta.viewUrl)}" target="_blank" rel="noopener">Buka di Google Drive</a>` : '';

      if (rec && rec.blob) {
        const url = URL.createObjectURL(rec.blob);
        ui.previewObjectUrl = url;
        downloadHref = url;
        const isPdf = (rec.mime || '').includes('pdf') || (rec.name || '').toLowerCase().endsWith('.pdf');
        bodyHtml = isPdf
          ? `<iframe class="h-preview-frame" src="${url}" title="Preview PDF"></iframe>`
          : `<img class="h-preview-img" src="${url}" alt="${esc(rec.name)}" />`;
      } else if (fileMeta.previewUrl) {
        bodyHtml = `<iframe class="h-preview-frame" src="${esc(fileMeta.previewUrl)}" title="Preview Google Drive"></iframe>`;
      } else {
        deps.toast('File tidak ditemukan di browser ini dan belum terhubung ke Google Drive.', 'warning');
        return;
      }

      openModal(`
        <div class="modal" style="max-width:860px;width:95vw">
          <div class="modal-header">
            <h3 style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(downloadName)}</h3>
            <button class="btn-icon" data-h-close aria-label="Tutup">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
            </button>
          </div>
          <div class="modal-body">${bodyHtml}</div>
          <div class="modal-footer">
            <button type="button" class="btn" data-h-fullscreen>⛶ Layar Penuh</button>
            ${driveOpenBtn}
            <a class="btn btn-primary" href="${esc(downloadHref)}" ${rec && rec.blob ? `download="${esc(downloadName)}"` : 'target="_blank" rel="noopener"'}>Download File</a>
            <button type="button" class="btn" data-h-close>Tutup</button>
          </div>
        </div>
      `);
      const fsBtn = document.querySelector('[data-h-fullscreen]');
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
        a.download = rec.name || 'dokumen';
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

  // ==================== FORMS (MODALS) ====================
  function openPelatihanModal(existing = null) {
    const access = getUserAccess(deps.getSession());
    const adminDefaultSatpel = access.isAdmin && ui.adminMode !== 'bendahara' ? ui.adminMode : null;
    const defaultSatpel = existing?.satpel_id || access.satpelId || adminDefaultSatpel || 'pemerintahan_teknis';
    openModal(`
      <div class="modal modal-sm">
        <div class="modal-header">
          <h3>${existing ? 'Edit Pelatihan' : 'Tambah Pelatihan'}</h3>
          <button class="btn-icon" data-h-close aria-label="Tutup">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
          </button>
        </div>
        <form id="hPelatihanForm">
          <div class="modal-body">
            <div class="form-field" style="margin-bottom:12px">
              <label for="hPelNama">Nama Pelatihan <span class="req">*</span></label>
              <input type="text" id="hPelNama" value="${esc(existing?.namaPelatihan || '')}" placeholder="Contoh: Pelatihan Komunikasi Publik" required />
            </div>
            <div class="form-field">
              <label for="hPelSatpel">Satuan Pelaksana (Satpel) <span class="req">*</span></label>
              <select id="hPelSatpel" required ${access.isSatpel ? 'disabled' : ''}>
                ${SATPEL_OPTIONS.map((s) => `<option value="${s.id}" ${s.id === defaultSatpel ? 'selected' : ''}>${esc(s.name)}</option>`).join('')}
              </select>
              <small style="color:var(--text-muted);font-size:11.5px;margin-top:4px;display:block">
                ${access.isSatpel ? 'Otomatis sesuai akun Satpel yang sedang login.' : 'Pilih Satuan Pelaksana pemilik pelatihan.'}
              </small>
            </div>
            <div class="form-error" id="hPelErr"></div>
          </div>
          <div class="modal-footer">
            <button type="button" class="btn" data-h-close>Batal</button>
            <button type="submit" class="btn btn-primary">${existing ? 'Simpan Perubahan' : 'Simpan Pelatihan'}</button>
          </div>
        </form>
      </div>
    `, (backdrop, close) => {
      backdrop.querySelector('#hPelatihanForm').addEventListener('submit', (e) => {
        e.preventDefault();
        const nama = backdrop.querySelector('#hPelNama').value.trim();
        const satpelId = access.isSatpel ? access.satpelId : backdrop.querySelector('#hPelSatpel').value;
        if (!nama) {
          const err = backdrop.querySelector('#hPelErr');
          err.textContent = 'Nama pelatihan wajib diisi.';
          err.classList.add('visible');
          return;
        }
        const session = deps.getSession();
        const now = new Date().toISOString();
        if (existing) {
          existing.namaPelatihan = nama;
          existing.satpel_id = satpelId;
          existing.updatedAt = now;
          deps.toast('Data pelatihan diperbarui.', 'success');
        } else {
          data.pelatihan.unshift({
            id: genId('hpel'),
            namaPelatihan: nama,
            satpel_id: satpelId,
            owner_role: satpelId,
            createdBy: session?.username || 'system',
            tahun: deps.getActiveYear(),
            createdAt: now,
            updatedAt: now,
          });
          deps.toast('Pelatihan baru berhasil ditambahkan.', 'success');
        }
        persist();
        close();
        renderPage(document.getElementById('viewRoot'));
      });
    });
  }

  const INDO_MONTHS = [
    'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
    'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember',
  ];

  function hMakeLocalDate(y, m, d) {
    return new Date(y, m, d, 0, 0, 0, 0);
  }

  function hSameDay(a, b) {
    return Boolean(a && b && a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate());
  }

  function hFormatShortDate(d) {
    if (!d) return 'Pilih tanggal';
    return `${d.getDate()} ${INDO_MONTHS[d.getMonth()].slice(0, 3)} ${d.getFullYear()}`;
  }

  function hFormatScheduleRange(start, end) {
    if (!start) return '';
    if (!end || hSameDay(start, end)) {
      return `${start.getDate()} ${INDO_MONTHS[start.getMonth()]} ${start.getFullYear()}`;
    }
    const sy = start.getFullYear();
    const ey = end.getFullYear();
    const sm = start.getMonth();
    const em = end.getMonth();
    if (sy === ey && sm === em) {
      return `${start.getDate()} s.d. ${end.getDate()} ${INDO_MONTHS[sm]} ${sy}`;
    }
    if (sy === ey) {
      return `${start.getDate()} ${INDO_MONTHS[sm]} s.d. ${end.getDate()} ${INDO_MONTHS[em]} ${sy}`;
    }
    return `${start.getDate()} ${INDO_MONTHS[sm]} ${sy} s.d. ${end.getDate()} ${INDO_MONTHS[em]} ${ey}`;
  }

  function hParseMonthName(name) {
    const lower = String(name || '').trim().toLowerCase();
    return INDO_MONTHS.findIndex((m) => m.toLowerCase() === lower || m.toLowerCase().startsWith(lower.slice(0, 3)));
  }

  function hParseScheduleRange(text, fallbackYear) {
    const s = String(text || '').trim();
    if (!s) return { start: null, end: null };
    const yr = fallbackYear || new Date().getFullYear();
    // 0) ISO YYYY-MM-DD
    let m = s.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (m) {
      const d = hMakeLocalDate(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
      return { start: d, end: d };
    }
    // 1) "12 s.d. 16 Oktober 2026" or "12 - 13 Oktober"
    m = s.match(/(\d{1,2})\s*(?:s\.?d\.?|–|-|sampai)\s*(\d{1,2})\s+([A-Za-z]+)(?:\s+(\d{4}))?/i);
    if (m) {
      const mi = hParseMonthName(m[3]);
      if (mi >= 0) {
        const y = m[4] ? Number(m[4]) : yr;
        return { start: hMakeLocalDate(y, mi, Number(m[1])), end: hMakeLocalDate(y, mi, Number(m[2])) };
      }
    }
    // 2) "29 September s.d. 3 Oktober 2026"
    m = s.match(/(\d{1,2})\s+([A-Za-z]+)(?:\s+(\d{4}))?\s*(?:s\.?d\.?|–|-|sampai)\s*(\d{1,2})\s+([A-Za-z]+)(?:\s+(\d{4}))?/i);
    if (m) {
      const smi = hParseMonthName(m[2]);
      const emi = hParseMonthName(m[5]);
      if (smi >= 0 && emi >= 0) {
        const ey = m[6] ? Number(m[6]) : yr;
        const sy = m[3] ? Number(m[3]) : ey;
        return { start: hMakeLocalDate(sy, smi, Number(m[1])), end: hMakeLocalDate(ey, emi, Number(m[4])) };
      }
    }
    // 3) Single day "12 Oktober 2026"
    m = s.match(/(\d{1,2})\s+([A-Za-z]+)(?:\s+(\d{4}))?/i);
    if (m) {
      const mi = hParseMonthName(m[2]);
      if (mi >= 0) {
        const y = m[3] ? Number(m[3]) : yr;
        const d = hMakeLocalDate(y, mi, Number(m[1]));
        return { start: d, end: d };
      }
    }
    return { start: null, end: null };
  }

  function renderRangeCalendarMarkup(prefix, inputId, initialValue, placeholder, required, activeYr) {
    const parsed = hParseScheduleRange(initialValue, activeYr);
    const viewYear = parsed.start ? parsed.start.getFullYear() : activeYr;
    const yearOpts = [];
    for (let y = activeYr - 2; y <= activeYr + 4; y++) yearOpts.push(y);
    if (!yearOpts.includes(viewYear)) yearOpts.push(viewYear);
    yearOpts.sort((a, b) => a - b);

    return `
      <div class="schedule-input-wrap">
        <input type="text" id="${inputId}" value="${esc(initialValue)}" placeholder="${esc(placeholder)}" ${required ? 'required' : ''} />
        <button type="button" class="btn btn-cal-toggle" id="${prefix}Toggle" title="Buka kalender pilih rentang tanggal" aria-expanded="false" aria-controls="${prefix}Panel">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="18" rx="2" ry="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>
          <span>Pilih Kalender</span>
        </button>
      </div>
      <div class="cal-panel" id="${prefix}Panel" hidden>
        <div class="cal-hint-bar">
          <div class="cal-selected-chip" id="${prefix}StartChip">
            <span>Mulai</span>
            <strong id="${prefix}StartText">Pilih tanggal</strong>
          </div>
          <span class="cal-arrow">→</span>
          <div class="cal-selected-chip" id="${prefix}EndChip">
            <span>Selesai</span>
            <strong id="${prefix}EndText">Pilih tanggal</strong>
          </div>
          <div class="cal-quick-note" id="${prefix}StepHint">Klik tanggal mulai</div>
        </div>
        <div class="cal-nav">
          <button type="button" class="btn-icon" id="${prefix}Prev" aria-label="Bulan sebelumnya">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="15 18 9 12 15 6"/></svg>
          </button>
          <div class="cal-month-selects">
            <select id="${prefix}Month" aria-label="Pilih bulan">
              ${INDO_MONTHS.map((m, i) => `<option value="${i}">${m}</option>`).join('')}
            </select>
            <select id="${prefix}Year" aria-label="Pilih tahun">
              ${yearOpts.map((y) => `<option value="${y}">${y}</option>`).join('')}
            </select>
          </div>
          <button type="button" class="btn-icon" id="${prefix}Next" aria-label="Bulan berikutnya">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 18 15 12 9 6"/></svg>
          </button>
        </div>
        <div class="cal-weekdays">
          <span>Sen</span><span>Sel</span><span>Rab</span><span>Kam</span><span>Jum</span><span class="wknd">Sab</span><span class="wknd">Min</span>
        </div>
        <div class="cal-grid" id="${prefix}Grid"></div>
        <div class="cal-footer">
          <button type="button" class="btn btn-sm" id="${prefix}Clear">Hapus Pilihan</button>
          <div style="display:flex;gap:6px">
            <button type="button" class="btn btn-sm" id="${prefix}Today">Bulan Ini</button>
            <button type="button" class="btn btn-sm btn-primary" id="${prefix}Done">Selesai</button>
          </div>
        </div>
      </div>
    `;
  }

  function bindRangeCalendar(backdrop, prefix, inputEl, initialValue, activeYr) {
    const parsed = hParseScheduleRange(initialValue, activeYr);
    const cal = {
      open: false,
      startDate: parsed.start,
      endDate: parsed.end,
      hoverDate: null,
      viewYear: parsed.start ? parsed.start.getFullYear() : activeYr,
      viewMonth: parsed.start ? parsed.start.getMonth() : new Date().getMonth(),
    };
    const toggleBtn = backdrop.querySelector(`#${prefix}Toggle`);
    const panelEl = backdrop.querySelector(`#${prefix}Panel`);
    const startChip = backdrop.querySelector(`#${prefix}StartChip`);
    const startText = backdrop.querySelector(`#${prefix}StartText`);
    const endChip = backdrop.querySelector(`#${prefix}EndChip`);
    const endText = backdrop.querySelector(`#${prefix}EndText`);
    const hintEl = backdrop.querySelector(`#${prefix}StepHint`);
    const monthSel = backdrop.querySelector(`#${prefix}Month`);
    const yearSel = backdrop.querySelector(`#${prefix}Year`);
    const gridEl = backdrop.querySelector(`#${prefix}Grid`);

    const setCalOpen = (open) => {
      cal.open = open;
      panelEl.hidden = !open;
      toggleBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
      if (open) renderCal();
    };

    const renderCal = () => {
      monthSel.value = String(cal.viewMonth);
      yearSel.value = String(cal.viewYear);
      startText.textContent = hFormatShortDate(cal.startDate);
      endText.textContent = hFormatShortDate(cal.endDate);
      startChip.classList.toggle('active', Boolean(cal.startDate));
      endChip.classList.toggle('active', Boolean(cal.endDate));

      if (!cal.startDate) {
        hintEl.textContent = 'Klik tanggal mulai';
      } else if (!cal.endDate) {
        hintEl.textContent = 'Klik tanggal selesai';
      } else {
        const days = Math.round((cal.endDate.getTime() - cal.startDate.getTime()) / 86400000) + 1;
        hintEl.textContent = hSameDay(cal.startDate, cal.endDate) ? '1 hari dipilih' : `${days} hari dipilih`;
      }

      const firstOfMonth = hMakeLocalDate(cal.viewYear, cal.viewMonth, 1);
      const startOffset = (firstOfMonth.getDay() + 6) % 7;
      const gridStart = hMakeLocalDate(cal.viewYear, cal.viewMonth, 1 - startOffset);
      const today = new Date();
      const todayLocal = hMakeLocalDate(today.getFullYear(), today.getMonth(), today.getDate());
      const startMs = cal.startDate ? cal.startDate.getTime() : 0;
      const endMs = cal.endDate ? cal.endDate.getTime() : 0;
      const hoverMs = cal.hoverDate ? cal.hoverDate.getTime() : 0;

      let html = '';
      for (let i = 0; i < 42; i++) {
        const d = hMakeLocalDate(gridStart.getFullYear(), gridStart.getMonth(), gridStart.getDate() + i);
        const ms = d.getTime();
        const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
        const cls = ['cal-day'];
        if (d.getMonth() !== cal.viewMonth) cls.push('other-month');
        if (d.getDay() === 0 || d.getDay() === 6) cls.push('weekend');
        if (hSameDay(d, todayLocal)) cls.push('today');
        const hasRange = cal.startDate && cal.endDate && startMs !== endMs;
        if (cal.startDate && ms === startMs) {
          cls.push('selected-start');
          if (hasRange) cls.push('has-range');
        }
        if (cal.endDate && ms === endMs) {
          cls.push('selected-end');
          if (hasRange) cls.push('has-range');
        }
        if (hasRange && ms > startMs && ms < endMs) {
          cls.push('in-range');
        } else if (cal.startDate && !cal.endDate && cal.hoverDate) {
          const lo = Math.min(startMs, hoverMs);
          const hi = Math.max(startMs, hoverMs);
          if (ms > lo && ms < hi) cls.push('in-range-preview');
        }
        html += `<button type="button" class="${cls.join(' ')}" data-date="${iso}">${d.getDate()}</button>`;
      }
      gridEl.innerHTML = html;

      gridEl.querySelectorAll('.cal-day').forEach((btn) => {
        btn.addEventListener('click', () => {
          const [yy, mm, dd] = btn.dataset.date.split('-').map(Number);
          const picked = hMakeLocalDate(yy, mm - 1, dd);
          if (!cal.startDate || (cal.startDate && cal.endDate)) {
            cal.startDate = picked;
            cal.endDate = null;
            cal.hoverDate = null;
          } else {
            if (picked.getTime() < cal.startDate.getTime()) {
              cal.endDate = cal.startDate;
              cal.startDate = picked;
            } else {
              cal.endDate = picked;
            }
            cal.hoverDate = null;
          }
          inputEl.value = hFormatScheduleRange(cal.startDate, cal.endDate || cal.startDate);
          if (picked.getMonth() !== cal.viewMonth || picked.getFullYear() !== cal.viewYear) {
            cal.viewMonth = picked.getMonth();
            cal.viewYear = picked.getFullYear();
          }
          renderCal();
        });

        btn.addEventListener('mouseenter', () => {
          if (cal.startDate && !cal.endDate) {
            const [yy, mm, dd] = btn.dataset.date.split('-').map(Number);
            cal.hoverDate = hMakeLocalDate(yy, mm - 1, dd);
            const lo = Math.min(cal.startDate.getTime(), cal.hoverDate.getTime());
            const hi = Math.max(cal.startDate.getTime(), cal.hoverDate.getTime());
            gridEl.querySelectorAll('.cal-day').forEach((cell) => {
              const [cy, cm, cd] = cell.dataset.date.split('-').map(Number);
              const cms = hMakeLocalDate(cy, cm - 1, cd).getTime();
              cell.classList.toggle('in-range-preview', cms > lo && cms < hi);
            });
          }
        });
      });
    };

    toggleBtn.addEventListener('click', () => setCalOpen(!cal.open));
    inputEl.addEventListener('focus', () => { if (!cal.open) setCalOpen(true); });
    backdrop.querySelector(`#${prefix}Prev`).addEventListener('click', () => {
      cal.viewMonth--;
      if (cal.viewMonth < 0) { cal.viewMonth = 11; cal.viewYear--; }
      renderCal();
    });
    backdrop.querySelector(`#${prefix}Next`).addEventListener('click', () => {
      cal.viewMonth++;
      if (cal.viewMonth > 11) { cal.viewMonth = 0; cal.viewYear++; }
      renderCal();
    });
    monthSel.addEventListener('change', (e) => { cal.viewMonth = Number(e.target.value); renderCal(); });
    yearSel.addEventListener('change', (e) => { cal.viewYear = Number(e.target.value); renderCal(); });
    backdrop.querySelector(`#${prefix}Clear`).addEventListener('click', () => {
      cal.startDate = null;
      cal.endDate = null;
      cal.hoverDate = null;
      inputEl.value = '';
      renderCal();
    });
    backdrop.querySelector(`#${prefix}Today`).addEventListener('click', () => {
      const now = new Date();
      cal.viewYear = now.getFullYear();
      cal.viewMonth = now.getMonth();
      renderCal();
    });
    backdrop.querySelector(`#${prefix}Done`).addEventListener('click', () => setCalOpen(false));
    gridEl.addEventListener('mouseleave', () => {
      if (cal.startDate && !cal.endDate) {
        cal.hoverDate = null;
        gridEl.querySelectorAll('.in-range-preview').forEach((cell) => cell.classList.remove('in-range-preview'));
      }
    });
  }

  function openAngkatanModal(pelatihanId, existing = null) {
    const activeYr = deps.getActiveYear() || new Date().getFullYear();
    openModal(`
      <div class="modal" style="max-width:480px;width:95vw">
        <div class="modal-header">
          <h3>${existing ? 'Edit Angkatan' : 'Tambah Angkatan'}</h3>
          <button class="btn-icon" data-h-close aria-label="Tutup">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
          </button>
        </div>
        <form id="hAngForm">
          <div class="modal-body">
            <div class="form-field" style="margin-bottom:12px">
              <label for="hAngNama">Nomor / Nama Angkatan <span class="req">*</span></label>
              <input type="text" id="hAngNama" value="${esc(existing?.namaAngkatan || '')}" placeholder="Contoh: Angkatan I atau Angkatan 51" required />
            </div>
            <div class="form-field">
              <label for="hAngJadwal">Jadwal Pelaksanaan (Opsional)</label>
              ${renderRangeCalendarMarkup('hAngCal', 'hAngJadwal', existing?.jadwal || '', 'Klik kalender atau ketik: 12 s.d. 16 Oktober 2026', false, activeYr)}
            </div>
          </div>
          <div class="modal-footer">
            <button type="button" class="btn" data-h-close>Batal</button>
            <button type="submit" class="btn btn-primary">${existing ? 'Simpan' : 'Tambah Angkatan'}</button>
          </div>
        </form>
      </div>
    `, (backdrop, close) => {
      bindRangeCalendar(backdrop, 'hAngCal', backdrop.querySelector('#hAngJadwal'), existing?.jadwal || '', activeYr);

      backdrop.querySelector('#hAngForm').addEventListener('submit', (e) => {
        e.preventDefault();
        const nama = backdrop.querySelector('#hAngNama').value.trim();
        const jadwal = backdrop.querySelector('#hAngJadwal').value.trim();
        if (!nama) return;
        const now = new Date().toISOString();
        if (existing) {
          existing.namaAngkatan = nama;
          existing.jadwal = jadwal;
          existing.updatedAt = now;
          deps.toast('Data angkatan diperbarui.', 'success');
        } else {
          data.angkatan.push({
            id: genId('hang'),
            pelatihanId,
            namaAngkatan: nama,
            jadwal,
            createdAt: now,
            updatedAt: now,
          });
          deps.toast('Angkatan baru berhasil ditambahkan.', 'success');
        }
        persist();
        close();
        renderPage(document.getElementById('viewRoot'));
      });
    });
  }

  function openNarasumberModal(pelatihan, angkatan, existing = null) {
    const mode = existing?.hargaSatuanMode || '300000';
    const customVal = mode === 'custom' ? existing.hargaSatuan : '';
    const pphVal = existing?.golonganPPh || 'non_pns';
    const bankPreset = existing?.namaBank && BANK_OPTIONS.includes(existing.namaBank) ? existing.namaBank : (existing?.namaBank ? 'Bank Lainnya' : 'Bank DKI');
    const bankCustom = bankPreset === 'Bank Lainnya' ? (existing?.namaBank || '') : '';

    openModal(`
      <div class="modal" style="max-width:680px;width:96vw">
        <div class="modal-header">
          <h3>${existing ? 'Edit Honor Narasumber' : 'Tambah Honor Narasumber'}</h3>
          <button class="btn-icon" data-h-close aria-label="Tutup">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
          </button>
        </div>
        <form id="hNarForm">
          <div class="modal-body">
            <div class="form-grid">
              <div class="form-field full">
                <label for="hnNama">Nama Narasumber <span class="req">*</span></label>
                <input type="text" id="hnNama" value="${esc(existing?.nama || '')}" placeholder="Nama lengkap" required />
              </div>
              <div class="form-field full">
                <label for="hnNPWP">Nomor NPWP</label>
                <input type="text" id="hnNPWP" value="${esc(existing?.noNPWP || '')}" placeholder="Contoh: 09.123.456.7-890.000 atau 16 digit NIK/NPWP" />
              </div>
              <div class="form-field">
                <label for="hnJP">Jumlah JP / OJ <span class="req">*</span></label>
                <input type="number" id="hnJP" step="0.5" min="0.5" value="${esc(existing?.jumlahJP ?? 2)}" required />
              </div>
              <div class="form-field">
                <label for="hnGol">Status / Golongan PPh Pasal 21 <span class="req">*</span></label>
                <select id="hnGol" required>
                  ${PPH_OPTIONS.map((p) => `<option value="${p.id}" ${p.id === pphVal ? 'selected' : ''}>${esc(p.label)} (Tarif ${p.rateLabel})</option>`).join('')}
                </select>
              </div>
              <div class="form-field full">
                <label>Harga Satuan (Rp) <span class="req">*</span></label>
                <div class="h-radio-group">
                  <label class="h-radio-pill"><input type="radio" name="hnRateMode" value="300000" ${mode === '300000' ? 'checked' : ''} /> Rp 300.000</label>
                  <label class="h-radio-pill"><input type="radio" name="hnRateMode" value="1000000" ${mode === '1000000' ? 'checked' : ''} /> Rp 1.000.000</label>
                  <label class="h-radio-pill"><input type="radio" name="hnRateMode" value="custom" ${mode === 'custom' ? 'checked' : ''} /> Nominal Lain</label>
                </div>
                <div id="hnCustomRateWrap" style="margin-top:8px;${mode === 'custom' ? '' : 'display:none'}">
                  <input type="text" id="hnCustomRate" inputmode="numeric" value="${customVal ? fmtRpPlain(customVal) : ''}" placeholder="Masukkan nominal (contoh: 750.000)" />
                </div>
              </div>

              <div class="form-field full">
                <div class="h-calc-box">
                  <div class="h-calc-item">
                    <span>Honor Kotor (Bruto)</span>
                    <strong id="hnCalcBruto">Rp 0</strong>
                  </div>
                  <div class="h-calc-item">
                    <span>Potongan PPh 21 (<em id="hnCalcRate">2,5%</em>)</span>
                    <strong class="tax" id="hnCalcTax">Rp 0</strong>
                  </div>
                  <div class="h-calc-item">
                    <span>Total Diterima (Netto)</span>
                    <strong class="net" id="hnCalcNetto">Rp 0</strong>
                  </div>
                </div>
              </div>

              <div class="form-field">
                <label for="hnBank">Nama Bank <span class="req">*</span></label>
                <select id="hnBank" required>
                  ${BANK_OPTIONS.map((b) => `<option value="${esc(b)}" ${b === bankPreset ? 'selected' : ''}>${esc(b)}</option>`).join('')}
                </select>
                <input type="text" id="hnBankCustom" value="${esc(bankCustom)}" placeholder="Nama bank lainnya" style="margin-top:6px;${bankPreset === 'Bank Lainnya' ? '' : 'display:none'}" />
              </div>
              <div class="form-field">
                <label for="hnRek">Nomor Rekening <span class="req">*</span></label>
                <input type="text" id="hnRek" inputmode="numeric" pattern="[0-9]+" value="${esc(existing?.noRekening || '')}" placeholder="Hanya angka (tanpa spasi/strip)" required />
              </div>
            </div>
            <div class="form-error" id="hnErr"></div>
            <small style="color:var(--text-muted);font-size:12px;display:block;margin-top:8px">
              Kelengkapan 7 dokumen (Biodata/CV, KTP, NPWP, Buku Tabungan opsional, Daftar Hadir, Surat Permohonan, SPJ) diunggah pada halaman detail setelah menyimpan.
            </small>
          </div>
          <div class="modal-footer">
            <button type="button" class="btn" data-h-close>Batal</button>
            <button type="submit" class="btn btn-primary">${existing ? 'Simpan Perubahan' : 'Simpan & Lanjut Upload Dokumen'}</button>
          </div>
        </form>
      </div>
    `, (backdrop, close) => {
      const jpEl = backdrop.querySelector('#hnJP');
      const golEl = backdrop.querySelector('#hnGol');
      const customWrap = backdrop.querySelector('#hnCustomRateWrap');
      const customInput = backdrop.querySelector('#hnCustomRate');
      const bankEl = backdrop.querySelector('#hnBank');
      const bankCustomEl = backdrop.querySelector('#hnBankCustom');
      const rekEl = backdrop.querySelector('#hnRek');

      const getSelectedRate = () => {
        const checked = backdrop.querySelector('input[name="hnRateMode"]:checked');
        const m = checked ? checked.value : '300000';
        if (m === 'custom') return { mode: 'custom', value: parseCurrency(customInput.value) };
        return { mode: m, value: Number(m) };
      };

      const refreshCalc = () => {
        const r = getSelectedRate();
        customWrap.style.display = r.mode === 'custom' ? 'block' : 'none';
        const c = computeHonorCalc(jpEl.value, r.value, golEl.value);
        backdrop.querySelector('#hnCalcBruto').textContent = fmtRp(c.honorKotor);
        backdrop.querySelector('#hnCalcRate').textContent = c.rateLabel;
        backdrop.querySelector('#hnCalcTax').textContent = fmtRp(c.potonganPPh);
        backdrop.querySelector('#hnCalcNetto').textContent = fmtRp(c.honorNetto);
      };

      jpEl.addEventListener('input', refreshCalc);
      golEl.addEventListener('change', refreshCalc);
      backdrop.querySelectorAll('input[name="hnRateMode"]').forEach((r) => r.addEventListener('change', refreshCalc));
      customInput.addEventListener('input', () => {
        const num = parseCurrency(customInput.value);
        customInput.value = num ? fmtRpPlain(num) : '';
        refreshCalc();
      });
      bankEl.addEventListener('change', () => {
        bankCustomEl.style.display = bankEl.value === 'Bank Lainnya' ? 'block' : 'none';
      });
      rekEl.addEventListener('input', () => {
        rekEl.value = rekEl.value.replace(/[^0-9]/g, '');
      });
      refreshCalc();

      backdrop.querySelector('#hNarForm').addEventListener('submit', (e) => {
        e.preventDefault();
        const errEl = backdrop.querySelector('#hnErr');
        const nama = backdrop.querySelector('#hnNama').value.trim();
        const noNPWP = backdrop.querySelector('#hnNPWP').value.trim();
        const r = getSelectedRate();
        const bank = bankEl.value === 'Bank Lainnya' ? bankCustomEl.value.trim() : bankEl.value;
        const rek = rekEl.value.replace(/[^0-9]/g, '');
        if (!nama || r.value <= 0 || !bank || !rek) {
          errEl.textContent = 'Pastikan nama narasumber, harga satuan (> 0), bank, dan nomor rekening terisi lengkap.';
          errEl.classList.add('visible');
          return;
        }
        const calc = computeHonorCalc(jpEl.value, r.value, golEl.value);
        const now = new Date().toISOString();
        const session = deps.getSession();
        if (existing) {
          Object.assign(existing, {
            nama,
            noNPWP,
            jumlahJP: calc.jumlahJP,
            hargaSatuanMode: r.mode,
            hargaSatuan: calc.hargaSatuan,
            golonganPPh: calc.golonganPPh,
            tarifPPh: calc.tarifPPh,
            honorKotor: calc.honorKotor,
            potonganPPh: calc.potonganPPh,
            honorNetto: calc.honorNetto,
            namaBank: bank,
            noRekening: rek,
            updatedAt: now,
          });
          persist();
          close();
          deps.toast('Data honor narasumber diperbarui.', 'success');
          renderPage(document.getElementById('viewRoot'));
        } else {
          const item = {
            id: genId('hnar'),
            pelatihanId: pelatihan.id,
            angkatanId: angkatan.id,
            satpel_id: pelatihan.satpel_id,
            nama,
            noNPWP,
            jumlahJP: calc.jumlahJP,
            hargaSatuanMode: r.mode,
            hargaSatuan: calc.hargaSatuan,
            golonganPPh: calc.golonganPPh,
            tarifPPh: calc.tarifPPh,
            honorKotor: calc.honorKotor,
            potonganPPh: calc.potonganPPh,
            honorNetto: calc.honorNetto,
            namaBank: bank,
            noRekening: rek,
            status: 'draft',
            dokumen: makeInitialDocs(NARASUMBER_DOCS),
            pembayaran: null,
            submittedAt: null,
            createdBy: session?.username || 'system',
            createdAt: now,
            updatedAt: now,
          };
          data.narasumber.push(item);
          persist();
          close();
          deps.toast('Honor narasumber disimpan sebagai Draft. Silakan lengkapi dokumen.', 'success');
          navTo('detail_narasumber', { pelatihanId: pelatihan.id, angkatanId: angkatan.id, itemId: item.id });
        }
      });
    });
  }

  function openMaminModal(pelatihan, angkatan, existing = null) {
    const activeYr = deps.getActiveYear() || new Date().getFullYear();
    const initialTanggal = existing?.tanggal ? fmtDateOnly(existing.tanggal) : '';
    openModal(`
      <div class="modal" style="max-width:480px;width:95vw">
        <div class="modal-header">
          <h3>${existing ? 'Edit Makan & Minum (Mamin)' : 'Tambah Makan & Minum (Mamin)'}</h3>
          <button class="btn-icon" data-h-close aria-label="Tutup">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
          </button>
        </div>
        <form id="hMamForm">
          <div class="modal-body">
            <div class="form-field" style="margin-bottom:12px">
              <label for="hmTanggal">Tanggal Pelaksanaan <span class="req">*</span></label>
              ${renderRangeCalendarMarkup('hMamCal', 'hmTanggal', initialTanggal, 'Klik kalender atau ketik: 23 s.d. 25 Desember 2026', true, activeYr)}
            </div>
            <div class="form-field" style="margin-bottom:12px">
              <label for="hmNominal">Total Nominal Tagihan / Invoice (Rp) <span class="req">*</span></label>
              <input type="text" id="hmNominal" inputmode="numeric" value="${existing?.totalNominal ? fmtRpPlain(existing.totalNominal) : ''}" placeholder="Contoh: 2.500.000" required />
            </div>
            <div class="form-field" style="margin-bottom:12px">
              <div class="h-calc-box" style="margin:0">
                <div class="h-calc-item">
                  <span>Tagihan / Invoice (Bruto)</span>
                  <strong id="hmCalcBruto">Rp 0</strong>
                </div>
                <div class="h-calc-item">
                  <span>Potongan PPh 23 (<em>2%</em>)</span>
                  <strong class="tax" id="hmCalcTax">Rp 0</strong>
                </div>
                <div class="h-calc-item">
                  <span>Total Ditransfer (Netto)</span>
                  <strong class="net" id="hmCalcNetto">Rp 0</strong>
                </div>
              </div>
            </div>
            <div class="form-field">
              <label for="hmKet">Keterangan / Nama Penyedia (Katering)</label>
              <input type="text" id="hmKet" value="${esc(existing?.keterangan || '')}" placeholder="Opsional — mis. Katering Berkah" />
            </div>
            <div class="form-error" id="hmErr"></div>
            <small style="color:var(--text-muted);font-size:12px;display:block;margin-top:8px">
              Kelengkapan 6 dokumen Mamin (termasuk multi-foto kegiatan) diunggah pada halaman detail setelah menyimpan.
            </small>
          </div>
          <div class="modal-footer">
            <button type="button" class="btn" data-h-close>Batal</button>
            <button type="submit" class="btn btn-primary">${existing ? 'Simpan Perubahan' : 'Simpan & Lanjut Upload Dokumen'}</button>
          </div>
        </form>
      </div>
    `, (backdrop, close) => {
      bindRangeCalendar(backdrop, 'hMamCal', backdrop.querySelector('#hmTanggal'), initialTanggal, activeYr);
      const nomEl = backdrop.querySelector('#hmNominal');
      const refreshMaminCalc = () => {
        const c = computeMaminCalc(parseCurrency(nomEl.value));
        backdrop.querySelector('#hmCalcBruto').textContent = fmtRp(c.bruto);
        backdrop.querySelector('#hmCalcTax').textContent = fmtRp(c.potonganPPh23);
        backdrop.querySelector('#hmCalcNetto').textContent = fmtRp(c.totalNetto);
      };
      nomEl.addEventListener('input', () => {
        const val = parseCurrency(nomEl.value);
        nomEl.value = val ? fmtRpPlain(val) : '';
        refreshMaminCalc();
      });
      refreshMaminCalc();
      backdrop.querySelector('#hMamForm').addEventListener('submit', (e) => {
        e.preventDefault();
        const errEl = backdrop.querySelector('#hmErr');
        const tanggal = backdrop.querySelector('#hmTanggal').value.trim();
        const nominal = parseCurrency(nomEl.value);
        const keterangan = backdrop.querySelector('#hmKet').value.trim();
        if (!tanggal || nominal <= 0) {
          errEl.textContent = 'Tanggal pelaksanaan dan nominal tagihan (> 0) wajib diisi.';
          errEl.classList.add('visible');
          return;
        }
        const mCalc = computeMaminCalc(nominal);
        const now = new Date().toISOString();
        const session = deps.getSession();
        if (existing) {
          existing.tanggal = tanggal;
          existing.totalNominal = mCalc.bruto;
          existing.tarifPPh23 = mCalc.tarifPPh23;
          existing.potonganPPh23 = mCalc.potonganPPh23;
          existing.totalNetto = mCalc.totalNetto;
          existing.keterangan = keterangan;
          existing.updatedAt = now;
          persist();
          close();
          deps.toast('Data Mamin diperbarui.', 'success');
          renderPage(document.getElementById('viewRoot'));
        } else {
          const item = {
            id: genId('hmam'),
            pelatihanId: pelatihan.id,
            angkatanId: angkatan.id,
            satpel_id: pelatihan.satpel_id,
            tanggal,
            totalNominal: mCalc.bruto,
            tarifPPh23: mCalc.tarifPPh23,
            potonganPPh23: mCalc.potonganPPh23,
            totalNetto: mCalc.totalNetto,
            keterangan,
            status: 'draft',
            dokumen: makeInitialDocs(MAMIN_DOCS),
            pembayaran: null,
            submittedAt: null,
            createdBy: session?.username || 'system',
            createdAt: now,
            updatedAt: now,
          };
          data.mamin.push(item);
          persist();
          close();
          deps.toast('Item Mamin disimpan sebagai Draft. Silakan lengkapi dokumen.', 'success');
          navTo('detail_mamin', { pelatihanId: pelatihan.id, angkatanId: angkatan.id, itemId: item.id });
        }
      });
    });
  }

  function openRevisionModal(item, type, docDef, onDone) {
    if (item.status === 'draft' && !item.submittedAt) {
      deps.toast('Pengajuan masih berstatus Draft. Tunggu Satpel mengajukan ke Bendahara terlebih dahulu.', 'warning');
      return;
    }
    openModal(`
      <div class="modal modal-sm">
        <div class="modal-header">
          <h3>Minta Revisi Dokumen</h3>
          <button class="btn-icon" data-h-close aria-label="Tutup">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
          </button>
        </div>
        <form id="hRevForm">
          <div class="modal-body">
            <p style="margin:0 0 10px;font-size:13px;color:var(--text-secondary)">
              Dokumen: <strong>${esc(docDef.label)}</strong>
            </p>
            <div class="form-field">
              <label for="hRevNote">Keterangan Revisi <span class="req">*</span></label>
              <textarea id="hRevNote" rows="3" placeholder="Jelaskan alasan revisi agar Satpel dapat memperbaiki dengan tepat..." required></textarea>
            </div>
            <div class="form-error" id="hRevErr"></div>
          </div>
          <div class="modal-footer">
            <button type="button" class="btn" data-h-close>Batal</button>
            <button type="submit" class="btn btn-danger">Kirim Permintaan Revisi</button>
          </div>
        </form>
      </div>
    `, (backdrop, close) => {
      backdrop.querySelector('#hRevForm').addEventListener('submit', (e) => {
        e.preventDefault();
        const note = backdrop.querySelector('#hRevNote').value.trim();
        if (!note) {
          const err = backdrop.querySelector('#hRevErr');
          err.textContent = 'Keterangan revisi wajib diisi.';
          err.classList.add('visible');
          return;
        }
        const entry = getDocEntry(item, docDef.key);
        entry.status = 'perlu_revisi';
        entry.revisiNote = note;
        entry.verifiedAt = null;
        entry.verifiedBy = null;
        item.updatedAt = new Date().toISOString();
        recomputeItemStatus(item, type);

        const pel = getPelatihanById(item.pelatihanId);
        const ang = getAngkatanById(item.angkatanId);
        const itemLabel = type === 'narasumber' ? `Narasumber ${item.nama}` : `Mamin ${fmtDateOnly(item.tanggal)}`;
        pushNotification({
          targetRole: item.satpel_id,
          category: 'danger',
          statusLabel: 'Perlu Revisi',
          title: `Dokumen Perlu Revisi: ${docDef.label}`,
          message: `${itemLabel} (${pel?.namaPelatihan || '-'} · ${ang?.namaAngkatan || '-'}) — Catatan: "${note}"`,
          linkRoute: {
            page: type === 'narasumber' ? 'detail_narasumber' : 'detail_mamin',
            itemId: item.id,
            angkatanId: item.angkatanId,
            pelatihanId: item.pelatihanId,
          },
        });
        persist();
        close();
        const satPhone = data.satpelPhones?.[item.satpel_id] || '';
        if (satPhone) {
          sendWablasNotification(satPhone, [
            '*[BANGKOM JPPC - DOKUMEN PERLU REVISI]*',
            `Item: *${itemLabel}*`,
            `Pelatihan: ${pel?.namaPelatihan || '-'} (${ang?.namaAngkatan || '-'})`,
            `Dokumen: *${docDef.label}*`,
            `Catatan Bendahara: "${note}"`,
          ].join('\n'));
        }
        deps.toast(`Permintaan revisi untuk "${docDef.label}" dikirim ke Satpel.`, 'warning');
        if (onDone) onDone();
      });
    });
  }

  function openPaymentModal(item, type, onDone) {
    const pel = getPelatihanById(item.pelatihanId);
    const ang = getAngkatanById(item.angkatanId);
    const mAmt = type === 'mamin' ? getMaminAmounts(item) : null;
    const amount = type === 'narasumber' ? item.honorNetto : mAmt.totalNetto;
    const pphLabel = type === 'mamin' ? 'PPh 23' : 'PPh 21';
    const today = new Date().toISOString().slice(0, 10);

    openModal(`
      <div class="modal modal-sm">
        <div class="modal-header">
          <h3>Proses Pembayaran &amp; Upload Bukti</h3>
          <button class="btn-icon" data-h-close aria-label="Tutup">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
          </button>
        </div>
        <form id="hPayForm">
          <div class="modal-body">
            <div class="h-calc-box" style="margin-top:0">
              <div class="h-calc-item">
                <span>${type === 'narasumber' ? 'Penerima Honor' : 'Pembayaran Mamin'}</span>
                <strong style="font-size:14px">${esc(type === 'narasumber' ? item.nama : (item.keterangan || fmtDateOnly(item.tanggal)))}</strong>
              </div>
              <div class="h-calc-item">
                <span>Nominal Bersih Transfer</span>
                <strong class="net">${fmtRp(amount)}</strong>
              </div>
            </div>
            ${type === 'mamin' ? `
              <div class="h-info-grid" style="margin-bottom:12px">
                <div class="h-info-cell"><span>Tagihan (Bruto)</span><strong>${fmtRp(mAmt.bruto)}</strong></div>
                <div class="h-info-cell"><span>Potongan PPh 23 (2%)</span><strong style="color:var(--danger)">${fmtRp(mAmt.potonganPPh23)}</strong></div>
              </div>
            ` : ''}
            ${type === 'narasumber' ? `
              <div class="h-info-grid" style="margin-bottom:12px">
                <div class="h-info-cell"><span>Bank</span><strong>${esc(item.namaBank)}</strong></div>
                <div class="h-info-cell"><span>No. Rekening</span><strong>${esc(item.noRekening)}</strong></div>
                <div class="h-info-cell" style="grid-column:1 / -1"><span>No. NPWP</span><strong>${esc(item.noNPWP || '-')}</strong></div>
              </div>
            ` : ''}
            <div class="form-field" style="margin-bottom:12px">
              <label for="hPayDate">Tanggal Transfer <span class="req">*</span></label>
              <input type="date" id="hPayDate" value="${today}" required />
            </div>
            <div class="form-field" style="margin-bottom:12px">
              <label for="hPayFile">Upload Bukti Transfer (PDF/JPG/PNG) <span class="req">*</span></label>
              <input type="file" id="hPayFile" accept=".pdf,.jpg,.jpeg,.png" required />
            </div>
            <div class="form-field">
              <label for="hPayPphFile">Upload Bukti Pembayaran ${pphLabel} (PDF/JPG/PNG)</label>
              <input type="file" id="hPayPphFile" accept=".pdf,.jpg,.jpeg,.png" />
              <small style="color:var(--text-muted);font-size:11.5px;margin-top:4px;display:block">
                Opsional — dapat dilampirkan sekarang (mis. bukti setor/NTPN ${pphLabel}).
              </small>
            </div>
            <div class="form-error" id="hPayErr"></div>
          </div>
          <div class="modal-footer">
            <button type="button" class="btn" data-h-close>Batal</button>
            <button type="submit" class="btn btn-success" id="hPaySubmitBtn">Konfirmasi Lunas &amp; Kirim Bukti</button>
          </div>
        </form>
      </div>
    `, (backdrop, close) => {
      backdrop.querySelector('#hPayForm').addEventListener('submit', async (e) => {
        e.preventDefault();
        const errEl = backdrop.querySelector('#hPayErr');
        const submitBtn = backdrop.querySelector('#hPaySubmitBtn');
        const dateVal = backdrop.querySelector('#hPayDate').value;
        const fileInput = backdrop.querySelector('#hPayFile');
        const pphFileInput = backdrop.querySelector('#hPayPphFile');
        const file = fileInput.files[0];
        const pphFile = pphFileInput ? pphFileInput.files[0] : null;
        if (!dateVal || !file) {
          errEl.textContent = 'Tanggal transfer dan file bukti transfer wajib diisi.';
          errEl.classList.add('visible');
          return;
        }
        const origBtnHtml = submitBtn.innerHTML;
        submitBtn.disabled = true;
        submitBtn.innerHTML = '<span class="h-spinner-sm"></span>Mengunggah...';
        const viaDrive = Boolean((data.driveWebAppUrl || '').trim());
        showUploadLoading(
          viaDrive ? 'Mengunggah Bukti ke Google Drive...' : 'Menyimpan Bukti Pembayaran...',
          pphFile ? `${file.name} & ${pphFile.name}` : file.name
        );
        try {
          const folderPath = buildItemFolderPath(item, type);
          const tfName = buildStandardFileName(file.name, 'Bukti Transfer', item, type);
          const meta = await saveUploadedFile(file, folderPath, tfName);
          const pphFileName = pphFile ? buildStandardFileName(pphFile.name, `Bukti ${pphLabel}`, item, type) : null;
          const pphMeta = pphFile ? await saveUploadedFile(pphFile, folderPath, pphFileName) : null;
          const session = deps.getSession();
          const now = new Date().toISOString();
          item.pembayaran = {
            tanggalTransfer: dateVal,
            buktiTransfer: meta,
            buktiPPh21: pphMeta,
            processedBy: session?.username || 'bendahara',
            processedAt: now,
          };
          item.status = 'lunas';
          item.updatedAt = now;

          const itemLabel = type === 'narasumber' ? `Honor Narasumber ${item.nama}` : `Mamin ${fmtDateOnly(item.tanggal)}`;
          const route = {
            page: type === 'narasumber' ? 'detail_narasumber' : 'detail_mamin',
            itemId: item.id,
            angkatanId: item.angkatanId,
            pelatihanId: item.pelatihanId,
          };
          pushNotification({
            targetRole: 'bendahara',
            category: 'success',
            statusLabel: 'Lunas',
            title: 'Pembayaran Selesai',
            message: `${itemLabel} (${fmtRp(amount)}) telah dibayarkan & bukti transfer terunggah.`,
            linkRoute: route,
          });
          pushNotification({
            targetRole: item.satpel_id,
            category: 'success',
            statusLabel: 'Dibayar / Lunas',
            title: 'Pembayaran Lunas — Bukti Transfer Tersedia',
            message: `${itemLabel} (${pel?.namaPelatihan || '-'} · ${ang?.namaAngkatan || '-'}) sebesar ${fmtRp(amount)} telah lunas. Klik untuk unduh bukti transfer.`,
            linkRoute: route,
          });
          persist();
          close();
          const satPhone = data.satpelPhones?.[item.satpel_id] || '';
          if (satPhone) {
            sendWablasNotification(satPhone, [
              '*[BANGKOM JPPC - PEMBAYARAN LUNAS]*',
              `Item: *${itemLabel}*`,
              `Pelatihan: ${pel?.namaPelatihan || '-'} (${ang?.namaAngkatan || '-'})`,
              `Nominal Transfer: *${fmtRp(amount)}*`,
              `Tanggal Transfer: ${fmtDateOnly(dateVal)}`,
              'Bukti transfer sudah diunggah & dapat diunduh di dashboard.',
            ].join('\n'));
          }
          deps.toast('Pembayaran berhasil dikonfirmasi! Bukti transfer tersinkron ke Satpel.', 'success');
          if (onDone) onDone();
        } catch (err) {
          errEl.textContent = err.message;
          errEl.classList.add('visible');
          submitBtn.disabled = false;
          submitBtn.innerHTML = origBtnHtml;
        } finally {
          hideUploadLoading();
        }
      });
    });
  }

  // ==================== ACTIONS ====================
  function submitToBendahara(item, type) {
    if (!allRequiredUploaded(item, type)) {
      deps.toast('Harap unggah seluruh dokumen wajib sebelum mengajukan ke Bendahara.', 'warning');
      return;
    }
    const now = new Date().toISOString();
    const wasRevision = item.status === 'perlu_revisi';
    item.submittedAt = item.submittedAt || now;
    item.updatedAt = now;
    getDocDefs(type).forEach((d) => {
      const entry = getDocEntry(item, d.key);
      if (isDocUploaded(entry) && (entry.status === 'belum_unggah' || entry.status === 'perlu_revisi')) {
        entry.status = 'menunggu_verifikasi';
        entry.revisiNote = '';
      }
    });
    item.status = 'menunggu_verifikasi';

    const pel = getPelatihanById(item.pelatihanId);
    const ang = getAngkatanById(item.angkatanId);
    const itemLabel = type === 'narasumber' ? `Honor Narasumber ${item.nama}` : `Mamin ${fmtDateOnly(item.tanggal)}`;
    const route = {
      page: type === 'narasumber' ? 'detail_narasumber' : 'detail_mamin',
      itemId: item.id,
      angkatanId: item.angkatanId,
      pelatihanId: item.pelatihanId,
    };

    pushNotification({
      targetRole: 'bendahara',
      category: 'info',
      statusLabel: 'Menunggu Verifikasi',
      title: wasRevision ? 'Pengajuan Selesai Direvisi' : 'Pengajuan Baru Masuk',
      message: `${itemLabel} dari ${SATPEL_INFO[item.satpel_id]?.short || ''} (${pel?.namaPelatihan || '-'} · ${ang?.namaAngkatan || '-'})`,
      linkRoute: route,
    });
    pushNotification({
      targetRole: item.satpel_id,
      category: 'info',
      statusLabel: 'Menunggu Verifikasi',
      title: 'Status Pengajuan Terkirim',
      message: `${itemLabel} telah dikirim ke Bendahara untuk diverifikasi.`,
      linkRoute: route,
    });
    persist();
    if (data.bendaharaPhone) {
      sendWablasNotification(data.bendaharaPhone, [
        wasRevision ? '*[BANGKOM JPPC - PENGAJUAN SELESAI DIREVISI]*' : '*[BANGKOM JPPC - PENGAJUAN ANGGARAN BARU]*',
        `Dari: *${SATPEL_INFO[item.satpel_id]?.name || item.satpel_id}*`,
        `Pelatihan: ${pel?.namaPelatihan || '-'} (${ang?.namaAngkatan || '-'})`,
        `Item: *${itemLabel}*`,
        '',
        'Mohon diverifikasi melalui menu Administrasi Anggaran Bangkom.',
      ].join('\n')).then((res) => {
        if (res.ok) deps.toast('Notifikasi WA terkirim ke Bendahara.', 'success');
      });
    }
    deps.toast('Pengajuan berhasil dikirim ke Bendahara.', 'success');
    renderPage(document.getElementById('viewRoot'));
  }

  function verifySingleDoc(item, type, docDef) {
    if (item.status === 'draft' && !item.submittedAt) {
      deps.toast('Pengajuan masih berstatus Draft. Tunggu Satpel mengajukan ke Bendahara terlebih dahulu.', 'warning');
      return;
    }
    const entry = getDocEntry(item, docDef.key);
    if (!isDocUploaded(entry)) {
      deps.toast('Dokumen belum diunggah.', 'warning');
      return;
    }
    const prevStatus = item.status;
    const session = deps.getSession();
    entry.status = 'terverifikasi';
    entry.revisiNote = '';
    entry.verifiedAt = new Date().toISOString();
    entry.verifiedBy = session?.username || 'bendahara';
    item.updatedAt = entry.verifiedAt;
    const nextStatus = recomputeItemStatus(item, type);

    if (nextStatus === 'siap_bayar' && prevStatus !== 'siap_bayar') {
      const pel = getPelatihanById(item.pelatihanId);
      const ang = getAngkatanById(item.angkatanId);
      const itemLabel = type === 'narasumber' ? `Honor Narasumber ${item.nama}` : `Mamin ${fmtDateOnly(item.tanggal)}`;
      const route = {
        page: type === 'narasumber' ? 'detail_narasumber' : 'detail_mamin',
        itemId: item.id,
        angkatanId: item.angkatanId,
        pelatihanId: item.pelatihanId,
      };
      pushNotification({
        targetRole: 'bendahara',
        category: 'warning',
        statusLabel: 'Siap Bayar',
        title: 'Pengingat Belum Dibayar',
        message: `Seluruh dokumen wajib ${itemLabel} (${pel?.namaPelatihan || '-'} · ${ang?.namaAngkatan || '-'}) sudah terverifikasi. Segera proses transfer.`,
        linkRoute: route,
      });
      pushNotification({
        targetRole: item.satpel_id,
        category: 'warning',
        statusLabel: 'Siap Bayar',
        title: 'Dokumen Terverifikasi — Menunggu Pembayaran',
        message: `Seluruh dokumen wajib ${itemLabel} telah diverifikasi Bendahara dan sedang menunggu proses transfer.`,
        linkRoute: route,
      });
    }

    persist();
    deps.toast(`Dokumen "${docDef.label}" berhasil diverifikasi.`, 'success');
    renderPage(document.getElementById('viewRoot'));
  }

  async function handleDocUpload(item, type, docDef, filesList) {
    if (!filesList || !filesList.length) return;
    const entry = getDocEntry(item, docDef.key);
    const wasRevision = entry.status === 'perlu_revisi';
    const files = Array.from(filesList);
    const viaDrive = Boolean((data.driveWebAppUrl || '').trim());
    const triggerBtn = document.querySelector(`[data-trigger-upload="hFile-${docDef.key}"]`);
    const origBtnHtml = triggerBtn ? triggerBtn.innerHTML : '';
    if (triggerBtn) {
      triggerBtn.disabled = true;
      triggerBtn.innerHTML = '<span class="h-spinner-sm"></span>Mengunggah...';
    }
    showUploadLoading(
      viaDrive ? `Mengunggah "${docDef.label}" ke Google Drive...` : `Menyimpan "${docDef.label}"...`,
      files.length > 1 ? `${files.length} file dipilih` : files[0].name
    );
    try {
      const folderPath = buildItemFolderPath(item, type);
      if (docDef.multiple) {
        for (let idx = 0; idx < files.length; idx++) {
          const f = files[idx];
          if (files.length > 1) {
            showUploadLoading(
              viaDrive ? `Mengunggah "${docDef.label}" (${idx + 1}/${files.length})...` : `Menyimpan "${docDef.label}" (${idx + 1}/${files.length})...`,
              f.name
            );
          }
          const numSuffix = String(entry.files.length + 1);
          const stdName = buildStandardFileName(f.name, docDef.label, item, type, numSuffix);
          const meta = await saveUploadedFile(f, folderPath, stdName);
          entry.files.push(meta);
        }
      } else {
        const stdName = buildStandardFileName(files[0].name, docDef.label, item, type);
        const meta = await saveUploadedFile(files[0], folderPath, stdName);
        for (const old of entry.files) {
          await deleteStoredFile(old);
        }
        entry.files = [meta];
      }
      entry.revisiNote = '';
      if (item.submittedAt || wasRevision) {
        entry.status = 'menunggu_verifikasi';
      } else {
        entry.status = 'menunggu_verifikasi';
      }
      item.updatedAt = new Date().toISOString();

      if (wasRevision) {
        recomputeItemStatus(item, type);
        const pel = getPelatihanById(item.pelatihanId);
        const ang = getAngkatanById(item.angkatanId);
        const itemLabel = type === 'narasumber' ? `Honor Narasumber ${item.nama}` : `Mamin ${fmtDateOnly(item.tanggal)}`;
        pushNotification({
          targetRole: 'bendahara',
          category: 'info',
          statusLabel: 'Menunggu Verifikasi',
          title: 'Pengajuan Selesai Direvisi',
          message: `Satpel mengunggah ulang "${docDef.label}" untuk ${itemLabel} (${pel?.namaPelatihan || '-'} · ${ang?.namaAngkatan || '-'}).`,
          linkRoute: {
            page: type === 'narasumber' ? 'detail_narasumber' : 'detail_mamin',
            itemId: item.id,
            angkatanId: item.angkatanId,
            pelatihanId: item.pelatihanId,
          },
        });
      }

        persist();
      deps.toast(wasRevision ? `Dokumen revisi "${docDef.label}" berhasil diunggah ulang & dikirim ke Bendahara.` : `Dokumen "${docDef.label}" berhasil diunggah.`, 'success');
      if (wasRevision && data.bendaharaPhone) {
        const pel = getPelatihanById(item.pelatihanId);
        const ang = getAngkatanById(item.angkatanId);
        const itemLabel = type === 'narasumber' ? `Honor Narasumber ${item.nama}` : `Mamin ${fmtDateOnly(item.tanggal)}`;
        sendWablasNotification(data.bendaharaPhone, [
          '*[BANGKOM JPPC - DOKUMEN REVISI DIUNGGAH]*',
          `Dari: *${SATPEL_INFO[item.satpel_id]?.short || ''}*`,
          `Pelatihan: ${pel?.namaPelatihan || '-'} (${ang?.namaAngkatan || '-'})`,
          `Item: *${itemLabel}*`,
          `Dokumen diperbaiki: *${docDef.label}*`,
        ].join('\n'));
      }
      renderPage(document.getElementById('viewRoot'));
    } catch (err) {
      deps.toast(err.message, 'danger');
      if (triggerBtn) {
        triggerBtn.disabled = false;
        triggerBtn.innerHTML = origBtnHtml;
      }
    } finally {
      hideUploadLoading();
    }
  }

  // ==================== VIEWS ====================
  function renderPage(container) {
    if (!container) return;
    const session = deps.getSession();
    const access = getUserAccess(session);
    if (!access.allowed) {
      container.innerHTML = `
        <div class="h-card">
          <div class="h-empty-state">
            <h4>Akses Dibatasi</h4>
            <p>Menu Administrasi Anggaran Bangkom hanya dapat diakses oleh Satpel Bangkom APBN, Bendahara, dan Admin.</p>
          </div>
        </div>`;
      return;
    }

    if (ui.page === 'pelatihan_detail') {
      renderPelatihanDetail(container, access);
    } else if (ui.page === 'angkatan_detail') {
      renderAngkatanDetail(container, access);
    } else if (ui.page === 'detail_narasumber') {
      renderItemDetail(container, access, 'narasumber');
    } else if (ui.page === 'detail_mamin') {
      renderItemDetail(container, access, 'mamin');
    } else if (access.isBendahara || access.isKasubagTU || (access.isAdmin && ui.adminMode === 'bendahara')) {
      renderBendaharaDashboard(container, access);
    } else {
      renderSatpelHome(container, access);
    }
    container.querySelectorAll('[data-open-drive-settings]').forEach((b) => {
      b.addEventListener('click', openDriveSettingsModal);
    });
    container.querySelector('#hAdminRoleSwitch')?.addEventListener('change', (e) => {
      ui.adminMode = e.target.value;
      ui.page = 'home';
      ui.pelatihanId = null;
      ui.angkatanId = null;
      ui.itemId = null;
      syncHash(true);
      renderPage(container);
    });
  }

  function renderDrivePill() {
    const connected = Boolean((data.driveWebAppUrl || '').trim());
    return `<button type="button" class="btn btn-sm ${connected ? 'btn-success' : 'btn-warning'}" data-open-drive-settings style="font-size:11.5px">${connected ? '✓ Google Drive Aktif' : '⚙ Hubungkan Google Drive'}</button>`;
  }

  function renderRoleBanner(access) {
    if (access.isKasubagTU) {
      return `
        <div class="h-role-banner">
          <div><strong>Mode Kasubag TU (Lihat Saja):</strong> Memantau seluruh pengajuan honor narasumber &amp; mamin dari kedua Satpel tanpa akses verifikasi, revisi, atau pembayaran.</div>
          <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap"><span class="h-badge menunggu_verifikasi">Hanya Lihat</span><span class="h-badge lunas">Semua Satpel</span></div>
        </div>`;
    }
    if (access.isBendahara) {
      return `
        <div class="h-role-banner bendahara">
          <div><strong>Mode Bendahara:</strong> Verifikasi dokumen dari kedua Satpel, minta revisi bila perlu, dan proses pembayaran beserta bukti transfer.</div>
          <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">${renderDrivePill()}<span class="h-badge lunas">Akses Semua Satpel</span></div>
        </div>`;
    }
    if (access.isSatpel) {
      const cls = access.satpelId === 'sosial_kultural' ? 'sk' : '';
      return `
        <div class="h-role-banner ${cls}">
          <div><strong>Mode ${esc(access.label)}:</strong> Anda hanya mengelola dan melihat data pelatihan, angkatan, narasumber, dan mamin milik satuan pelaksana Anda.</div>
          <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">${renderDrivePill()}${renderSatpelBadge(access.satpelId)}</div>
        </div>`;
    }
    return `
      <div class="h-role-banner">
        <div>
          <strong>Mode Administrator:</strong>
          ${ui.adminMode === 'bendahara' ? 'Menampilkan Dashboard Bendahara (verifikasi & pembayaran semua Satpel).' : `Masuk sebagai tampilan <strong>${esc(SATPEL_INFO[ui.adminMode]?.name || 'Satpel')}</strong>.`}
        </div>
        <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
          <label for="hAdminRoleSwitch" style="font-size:12px;font-weight:700;color:var(--navy)">Masuk Sebagai:</label>
          <select id="hAdminRoleSwitch" style="height:30px;padding:0 10px;border:1px solid var(--border-strong);border-radius:var(--radius-sm);background:#fff;font-size:12px;font-weight:700;color:var(--navy)">
            <option value="bendahara" ${ui.adminMode === 'bendahara' ? 'selected' : ''}>Bendahara (Semua Pengajuan)</option>
            <option value="pemerintahan_teknis" ${ui.adminMode === 'pemerintahan_teknis' ? 'selected' : ''}>Satpel Pemerintahan &amp; Teknis</option>
            <option value="sosial_kultural" ${ui.adminMode === 'sosial_kultural' ? 'selected' : ''}>Satpel Sosial Kultural</option>
          </select>
          ${renderDrivePill()}
          <span class="h-badge terverifikasi">Supervisi Penuh</span>
        </div>
      </div>`;
  }

  function renderSatpelHome(container, access) {
    const activeYr = Number(deps.getActiveYear()) || 2026;
    const effectiveSatpel = access.isSatpel ? access.satpelId : (access.isAdmin && ui.adminMode !== 'bendahara' ? ui.adminMode : null);
    let list = data.pelatihan.filter((p) => getPelatihanYear(p) === activeYr);
    if (effectiveSatpel) {
      list = list.filter((p) => p.satpel_id === effectiveSatpel);
    } else if (ui.filterSatpel !== 'all') {
      list = list.filter((p) => p.satpel_id === ui.filterSatpel);
    }
    if (ui.search.trim()) {
      const q = ui.search.trim().toLowerCase();
      list = list.filter((p) => p.namaPelatihan.toLowerCase().includes(q));
    }
    list.sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime());

    const scopeNar = data.narasumber.filter((n) => isItemInActiveYear(n) && (!effectiveSatpel || n.satpel_id === effectiveSatpel));
    const scopeMam = data.mamin.filter((m) => isItemInActiveYear(m) && (!effectiveSatpel || m.satpel_id === effectiveSatpel));
    const totalBruto = scopeNar.reduce((s, n) => s + (n.honorKotor || 0), 0);
    const totalMaminBruto = scopeMam.reduce((s, m) => s + getMaminAmounts(m).bruto, 0);
    const totalAnggaran = totalBruto + totalMaminBruto;
    const revisiCount = [...scopeNar, ...scopeMam].filter((i) => i.status === 'perlu_revisi').length;

    container.innerHTML = `
      ${renderRoleBanner(access)}
      <div class="h-hero-bar">
        <div class="h-hero-info">
          <h2>Administrasi Anggaran Bangkom</h2>
          <p>Kelola Pelatihan → Angkatan → Honor Narasumber &amp; Makan/Minum (Mamin) secara berjenjang.</p>
        </div>
        <div class="h-hero-actions">
          <button type="button" class="btn btn-primary" id="hBtnAddPelatihan">+ Tambah Pelatihan</button>
        </div>
      </div>

      <div class="h-kpi-grid cols-5">
        <div class="h-kpi-card">
          <div class="k-label">Total Pelatihan</div>
          <div class="k-value pt">${list.length}</div>
          <div class="k-sub">${scopeNar.length} Narasumber · ${scopeMam.length} Mamin</div>
        </div>
        <div class="h-kpi-card">
          <div class="k-label">Total Honor (Kotor)</div>
          <div class="k-value">${fmtRp(totalBruto)}</div>
          <div class="k-sub">${scopeNar.length} narasumber</div>
        </div>
        <div class="h-kpi-card">
          <div class="k-label">Total Mamin (Kotor)</div>
          <div class="k-value">${fmtRp(totalMaminBruto)}</div>
          <div class="k-sub">${scopeMam.length} item mamin</div>
        </div>
        <div class="h-kpi-card">
          <div class="k-label">Jumlah Anggaran</div>
          <div class="k-value ok">${fmtRp(totalAnggaran)}</div>
          <div class="k-sub">Honor Kotor + Mamin Kotor</div>
        </div>
        <div class="h-kpi-card">
          <div class="k-label">Perlu Revisi</div>
          <div class="k-value ${revisiCount > 0 ? 'danger' : ''}">${revisiCount}</div>
          <div class="k-sub">Item perlu perbaikan</div>
        </div>
      </div>

      <div class="h-filter-bar">
        <input type="search" id="hSearchInput" value="${esc(ui.search)}" placeholder="Cari nama pelatihan..." />
        ${access.isAdmin ? `
          <select id="hFilterSatpel">
            <option value="all" ${ui.filterSatpel === 'all' ? 'selected' : ''}>Semua Satpel</option>
            <option value="pemerintahan_teknis" ${ui.filterSatpel === 'pemerintahan_teknis' ? 'selected' : ''}>Pemerintahan dan Teknis</option>
            <option value="sosial_kultural" ${ui.filterSatpel === 'sosial_kultural' ? 'selected' : ''}>Sosial Kultural</option>
          </select>` : ''}
      </div>

      ${list.length ? `
        <div class="h-training-grid">
          ${list.map((p) => {
            const t = computePelatihanTotals(p.id);
            return `
              <div class="h-training-card ${t.revisiCount > 0 ? 'has-revisi' : ''}">
                <div style="display:flex;align-items:center;justify-content:space-between;gap:8px">
                  ${renderSatpelBadge(p.satpel_id)}
                  <span style="font-size:11.5px;color:var(--text-muted)">${t.angkatanCount} Angkatan</span>
                </div>
                <h4>${esc(p.namaPelatihan)}</h4>
                ${t.revisiCount > 0 ? `
                  <div class="h-card-revisi-alert">
                    <span class="h-badge perlu_revisi">Perlu Revisi</span>
                    <span>${t.revisiCount} item (${t.revisiAngkatanCount} angkatan) perlu diperbaiki</span>
                  </div>
                ` : ''}
                <div class="h-training-stats">
                  <div><span>Narasumber</span><strong>${t.narCount} orang</strong></div>
                  <div><span>Mamin</span><strong>${t.mamCount} item</strong></div>
                  <div><span>Lunas</span><strong>${t.lunasCount}/${t.lunasCount + t.belumLunasCount}</strong></div>
                </div>
                <div style="font-size:12.5px;color:var(--text-secondary)">
                  Total Honor + Mamin (Kotor): <strong style="color:var(--navy)">${fmtRp(t.grandTotalBruto)}</strong>
                </div>
                <div class="h-training-footer">
                  <div style="display:flex;gap:6px">
                    <button type="button" class="btn btn-sm" data-edit-pel="${esc(p.id)}">Edit</button>
                    <button type="button" class="btn btn-sm" style="color:var(--danger);border-color:var(--danger-border)" data-del-pel="${esc(p.id)}">Hapus</button>
                  </div>
                  <button type="button" class="btn btn-sm btn-primary" data-open-pel="${esc(p.id)}">Buka Pelatihan →</button>
                </div>
              </div>`;
          }).join('')}
        </div>
      ` : `
        <div class="h-card">
          <div class="h-empty-state">
            <h4>Belum ada data Pelatihan</h4>
            <p>Klik tombol <strong>+ Tambah Pelatihan</strong> untuk mulai mencatat administrasi honor narasumber dan mamin.</p>
            <button type="button" class="btn btn-primary" id="hBtnAddPelEmpty">+ Tambah Pelatihan</button>
          </div>
        </div>
      `}
    `;

    container.querySelector('#hBtnAddPelatihan')?.addEventListener('click', () => openPelatihanModal(null));
    container.querySelector('#hBtnAddPelEmpty')?.addEventListener('click', () => openPelatihanModal(null));
    container.querySelector('#hSearchInput')?.addEventListener('input', (e) => {
      ui.search = e.target.value;
      renderSatpelHome(container, access);
      const inp = container.querySelector('#hSearchInput');
      if (inp) { inp.focus(); inp.setSelectionRange(ui.search.length, ui.search.length); }
    });
    container.querySelector('#hFilterSatpel')?.addEventListener('change', (e) => {
      ui.filterSatpel = e.target.value;
      renderSatpelHome(container, access);
    });
    container.querySelectorAll('[data-open-pel]').forEach((b) => {
      b.addEventListener('click', () => navTo('pelatihan_detail', { pelatihanId: b.dataset.openPel }));
    });
    container.querySelectorAll('[data-edit-pel]').forEach((b) => {
      b.addEventListener('click', () => {
        const p = getPelatihanById(b.dataset.editPel);
        if (p) openPelatihanModal(p);
      });
    });
    container.querySelectorAll('[data-del-pel]').forEach((b) => {
      b.addEventListener('click', () => {
        const p = getPelatihanById(b.dataset.delPel);
        if (!p) return;
        deps.confirm('Hapus Pelatihan?', `Menghapus "${p.namaPelatihan}" juga menghapus seluruh angkatan, narasumber, dan mamin di dalamnya.`, () => {
          data.pelatihan = data.pelatihan.filter((x) => x.id !== p.id);
          data.angkatan = data.angkatan.filter((x) => x.pelatihanId !== p.id);
          data.narasumber = data.narasumber.filter((x) => x.pelatihanId !== p.id);
          data.mamin = data.mamin.filter((x) => x.pelatihanId !== p.id);
          persist();
          deps.toast('Pelatihan berhasil dihapus.', 'danger');
          renderPage(container);
        });
      });
    });
  }

  function renderBendaharaDashboard(container, access) {
    const q = ui.search.trim().toLowerCase();
    const baseMatches = (item, type) => {
      if (ui.filterSatpel !== 'all' && item.satpel_id !== ui.filterSatpel) return false;
      if (q) {
        const pel = getPelatihanById(item.pelatihanId);
        const ang = getAngkatanById(item.angkatanId);
        const hay = `${pel?.namaPelatihan || ''} ${ang?.namaAngkatan || ''} ${type === 'narasumber' ? item.nama : (item.keterangan || '')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    };

    const narBase = data.narasumber.filter((n) => isItemInActiveYear(n) && baseMatches(n, 'narasumber'));
    const mamBase = data.mamin.filter((m) => isItemInActiveYear(m) && baseMatches(m, 'mamin'));
    const allBase = [...narBase, ...mamBase];
    const statusCounts = {
      all: allBase.length,
      menunggu_verifikasi: allBase.filter((i) => i.status === 'menunggu_verifikasi').length,
      perlu_revisi: allBase.filter((i) => i.status === 'perlu_revisi').length,
      siap_bayar: allBase.filter((i) => i.status === 'siap_bayar').length,
      lunas: allBase.filter((i) => i.status === 'lunas').length,
      draft: allBase.filter((i) => i.status === 'draft').length,
    };

    const narFiltered = narBase.filter((item) => ui.filterStatus === 'all' || item.status === ui.filterStatus);
    const mamFiltered = mamBase.filter((item) => ui.filterStatus === 'all' || item.status === ui.filterStatus);
    const bruto = narFiltered.reduce((s, n) => s + (n.honorKotor || 0), 0);
    const pajak = narFiltered.reduce((s, n) => s + (n.potonganPPh || 0), 0);
    const netto = narFiltered.reduce((s, n) => s + (n.honorNetto || 0), 0);
    const maminBrutoSum = mamFiltered.reduce((s, m) => s + getMaminAmounts(m).bruto, 0);
    const maminSum = mamFiltered.reduce((s, m) => s + getMaminAmounts(m).totalNetto, 0);
    const maminPajakSum = mamFiltered.reduce((s, m) => s + getMaminAmounts(m).potonganPPh23, 0);

    // Group by Pelatihan + Angkatan
    const groupMap = new Map();
    const ensureGroup = (item) => {
      const key = `${item.pelatihanId}::${item.angkatanId}`;
      if (!groupMap.has(key)) {
        groupMap.set(key, {
          pelatihan: getPelatihanById(item.pelatihanId),
          angkatan: getAngkatanById(item.angkatanId),
          narasumber: [],
          mamin: [],
        });
      }
      return groupMap.get(key);
    };
    narFiltered.forEach((n) => ensureGroup(n).narasumber.push(n));
    mamFiltered.forEach((m) => ensureGroup(m).mamin.push(m));
    const groups = Array.from(groupMap.values()).sort((a, b) => {
      const pelTimeA = new Date(a.pelatihan?.createdAt || 0).getTime();
      const pelTimeB = new Date(b.pelatihan?.createdAt || 0).getTime();
      if (pelTimeB !== pelTimeA) return pelTimeB - pelTimeA;
      const angTimeA = new Date(a.angkatan?.createdAt || 0).getTime();
      const angTimeB = new Date(b.angkatan?.createdAt || 0).getTime();
      return angTimeB - angTimeA;
    });

    container.innerHTML = `
      ${renderRoleBanner(access)}
      <div class="h-kpi-grid cols-6">
        <div class="h-kpi-card">
          <div class="k-label">Honor Kotor (Bruto)</div>
          <div class="k-value">${fmtRp(bruto)}</div>
          <div class="k-sub">${narFiltered.length} item narasumber</div>
        </div>
        <div class="h-kpi-card">
          <div class="k-label">Total Netto Narasumber</div>
          <div class="k-value ok">${fmtRp(netto)}</div>
          <div class="k-sub">Siap / sudah ditransfer</div>
        </div>
        <div class="h-kpi-card">
          <div class="k-label">Total Kotor Mamin</div>
          <div class="k-value">${fmtRp(maminBrutoSum)}</div>
          <div class="k-sub">${mamFiltered.length} item (sebelum PPh 23)</div>
        </div>
        <div class="h-kpi-card">
          <div class="k-label">Total Netto Mamin</div>
          <div class="k-value pt">${fmtRp(maminSum)}</div>
          <div class="k-sub">${mamFiltered.length} item (setelah PPh 23 2%)</div>
        </div>
        <div class="h-kpi-card">
          <div class="k-label">Total PPh 21 &amp; PPh 23</div>
          <div class="k-value danger">${fmtRp(pajak + maminPajakSum)}</div>
          <div class="k-sub">PPh 21: ${fmtRp(pajak)} · PPh 23: ${fmtRp(maminPajakSum)}</div>
        </div>
        <div class="h-kpi-card">
          <div class="k-label">Total Anggaran Keluar</div>
          <div class="k-value">${fmtRp(bruto + maminBrutoSum)}</div>
          <div class="k-sub">Honor Kotor + Mamin Kotor</div>
        </div>
      </div>

      <div class="h-filter-bar">
        <input type="search" id="hSearchInput" value="${esc(ui.search)}" placeholder="Cari nama pelatihan, angkatan, atau narasumber..." />
        <select id="hFilterSatpel">
          <option value="all" ${ui.filterSatpel === 'all' ? 'selected' : ''}>Semua Satpel</option>
          <option value="pemerintahan_teknis" ${ui.filterSatpel === 'pemerintahan_teknis' ? 'selected' : ''}>Pemerintahan dan Teknis</option>
          <option value="sosial_kultural" ${ui.filterSatpel === 'sosial_kultural' ? 'selected' : ''}>Sosial Kultural</option>
        </select>
        <select id="hFilterStatus">
          <option value="all" ${ui.filterStatus === 'all' ? 'selected' : ''}>Semua Status (${statusCounts.all})</option>
          <option value="menunggu_verifikasi" ${ui.filterStatus === 'menunggu_verifikasi' ? 'selected' : ''}>Menunggu Verifikasi (${statusCounts.menunggu_verifikasi})</option>
          <option value="perlu_revisi" ${ui.filterStatus === 'perlu_revisi' ? 'selected' : ''}>Perlu Revisi (${statusCounts.perlu_revisi})</option>
          <option value="siap_bayar" ${ui.filterStatus === 'siap_bayar' ? 'selected' : ''}>Siap Bayar (${statusCounts.siap_bayar})</option>
          <option value="lunas" ${ui.filterStatus === 'lunas' ? 'selected' : ''}>Lunas (${statusCounts.lunas})</option>
          <option value="draft" ${ui.filterStatus === 'draft' ? 'selected' : ''}>Draft (${statusCounts.draft})</option>
        </select>
      </div>

      <div class="h-status-strip" aria-label="Rincian Status Pengajuan">
        <button type="button" class="h-status-pill ${ui.filterStatus === 'all' ? 'active' : ''}" data-status-pill="all">
          <span>Semua</span><span class="sp-count">${statusCounts.all}</span>
        </button>
        <button type="button" class="h-status-pill st-menunggu_verifikasi ${ui.filterStatus === 'menunggu_verifikasi' ? 'active' : ''}" data-status-pill="menunggu_verifikasi">
          <span class="sp-dot"></span><span>Menunggu Verifikasi</span><span class="sp-count">${statusCounts.menunggu_verifikasi}</span>
        </button>
        <button type="button" class="h-status-pill st-perlu_revisi ${ui.filterStatus === 'perlu_revisi' ? 'active' : ''}" data-status-pill="perlu_revisi">
          <span class="sp-dot"></span><span>Perlu Revisi</span><span class="sp-count">${statusCounts.perlu_revisi}</span>
        </button>
        <button type="button" class="h-status-pill st-siap_bayar ${ui.filterStatus === 'siap_bayar' ? 'active' : ''}" data-status-pill="siap_bayar">
          <span class="sp-dot"></span><span>Siap Bayar</span><span class="sp-count">${statusCounts.siap_bayar}</span>
        </button>
        <button type="button" class="h-status-pill st-lunas ${ui.filterStatus === 'lunas' ? 'active' : ''}" data-status-pill="lunas">
          <span class="sp-dot"></span><span>Lunas</span><span class="sp-count">${statusCounts.lunas}</span>
        </button>
        <button type="button" class="h-status-pill st-draft ${ui.filterStatus === 'draft' ? 'active' : ''}" data-status-pill="draft">
          <span class="sp-dot"></span><span>Draft</span><span class="sp-count">${statusCounts.draft}</span>
        </button>
      </div>

      ${groups.length ? groups.map((g) => {
        const gBruto = g.narasumber.reduce((s, n) => s + (n.honorKotor || 0), 0);
        const gMaminBruto = g.mamin.reduce((s, m) => s + getMaminAmounts(m).bruto, 0);
        const gTotalBruto = gBruto + gMaminBruto;
        return `
          <div class="h-group-block">
            <div class="h-group-header">
              <div>
                <h4>
                  ${esc(g.pelatihan?.namaPelatihan || 'Pelatihan')}
                  <span style="color:var(--text-muted);font-weight:500">· ${esc(g.angkatan?.namaAngkatan || 'Angkatan')}</span>
                  ${g.pelatihan ? renderSatpelBadge(g.pelatihan.satpel_id) : ''}
                </h4>
              </div>
              <div class="h-group-totals">
                <span>Bruto Narsum: <strong>${fmtRp(gBruto)}</strong></span>
                <span>Bruto Mamin: <strong>${fmtRp(gMaminBruto)}</strong></span>
                <span>Total: <strong>${fmtRp(gTotalBruto)}</strong></span>
              </div>
            </div>
            <div class="h-table-wrap">
              <table class="h-table">
                <thead>
                  <tr>
                    <th>Jenis</th>
                    <th>Uraian / Nama</th>
                    <th class="num">Nominal Kotor / Tagihan</th>
                    <th class="num">PPh 21 / 23</th>
                    <th class="num">Total Bersih</th>
                    <th>Status</th>
                    <th style="text-align:right">Aksi</th>
                  </tr>
                </thead>
                <tbody>
                  ${g.narasumber.map((n) => `
                    <tr>
                      <td><strong>Narasumber</strong></td>
                      <td>${esc(n.nama)}<div style="font-size:11.5px;color:var(--text-muted)">${n.jumlahJP} JP · ${esc(PPH_INFO[n.golonganPPh]?.label || '')} (${esc(PPH_INFO[n.golonganPPh]?.rateLabel || '')})</div></td>
                      <td class="num">${fmtRp(n.honorKotor)}</td>
                      <td class="num" style="color:var(--danger)">${fmtRp(n.potonganPPh)}</td>
                      <td class="num"><strong>${fmtRp(n.honorNetto)}</strong></td>
                      <td>${renderStatusBadge(n.status)}</td>
                      <td style="text-align:right">
                        <button type="button" class="btn btn-sm ${access.isKasubagTU || n.status === 'lunas' || n.status === 'draft' ? '' : 'btn-primary'}" data-open-nar="${esc(n.id)}">${access.isKasubagTU ? 'Lihat Detail' : (n.status === 'lunas' ? 'Detail' : (n.status === 'draft' ? 'Lihat Detail' : 'Periksa &amp; Verifikasi'))}</button>
                      </td>
                    </tr>
                  `).join('')}
                  ${g.mamin.map((m) => {
                    const ma = getMaminAmounts(m);
                    return `
                    <tr>
                      <td><strong>Mamin</strong></td>
                      <td>${esc(fmtDateOnly(m.tanggal))}${m.keterangan ? `<div style="font-size:11.5px;color:var(--text-muted)">${esc(m.keterangan)}</div>` : ''}</td>
                      <td class="num">${fmtRp(ma.bruto)}</td>
                      <td class="num" style="color:var(--danger)">${fmtRp(ma.potonganPPh23)}<div style="font-size:10.5px">PPh 23 · 2%</div></td>
                      <td class="num"><strong>${fmtRp(ma.totalNetto)}</strong></td>
                      <td>${renderStatusBadge(m.status)}</td>
                      <td style="text-align:right">
                        <button type="button" class="btn btn-sm ${access.isKasubagTU || m.status === 'lunas' || m.status === 'draft' ? '' : 'btn-primary'}" data-open-mam="${esc(m.id)}">${access.isKasubagTU ? 'Lihat Detail' : (m.status === 'lunas' ? 'Detail' : (m.status === 'draft' ? 'Lihat Detail' : 'Periksa &amp; Verifikasi'))}</button>
                      </td>
                    </tr>`;
                  }).join('')}
                </tbody>
              </table>
            </div>
          </div>`;
      }).join('') : `
        <div class="h-card">
          <div class="h-empty-state">
            <h4>Tidak ada pengajuan ditemukan</h4>
            <p>Ubah filter pencarian/status atau tunggu pengajuan masuk dari Satpel Pemerintahan &amp; Teknis maupun Sosial Kultural.</p>
          </div>
        </div>
      `}
    `;

    container.querySelector('#hSearchInput')?.addEventListener('input', (e) => {
      ui.search = e.target.value;
      renderBendaharaDashboard(container, access);
      const inp = container.querySelector('#hSearchInput');
      if (inp) { inp.focus(); inp.setSelectionRange(ui.search.length, ui.search.length); }
    });
    container.querySelector('#hFilterSatpel')?.addEventListener('change', (e) => {
      ui.filterSatpel = e.target.value;
      renderBendaharaDashboard(container, access);
    });
    container.querySelector('#hFilterStatus')?.addEventListener('change', (e) => {
      ui.filterStatus = e.target.value;
      renderBendaharaDashboard(container, access);
    });
    container.querySelectorAll('[data-status-pill]').forEach((b) => {
      b.addEventListener('click', () => {
        ui.filterStatus = b.dataset.statusPill;
        renderBendaharaDashboard(container, access);
      });
    });
    container.querySelectorAll('[data-open-nar]').forEach((b) => {
      b.addEventListener('click', () => {
        const n = getNarasumberById(b.dataset.openNar);
        if (n) navTo('detail_narasumber', { pelatihanId: n.pelatihanId, angkatanId: n.angkatanId, itemId: n.id });
      });
    });
    container.querySelectorAll('[data-open-mam]').forEach((b) => {
      b.addEventListener('click', () => {
        const m = getMaminById(b.dataset.openMam);
        if (m) navTo('detail_mamin', { pelatihanId: m.pelatihanId, angkatanId: m.angkatanId, itemId: m.id });
      });
    });
  }

  function renderPelatihanDetail(container, access) {
    const pel = getPelatihanById(ui.pelatihanId);
    if (!pel || !canAccessSatpel(access, pel.satpel_id)) {
      container.innerHTML = `<div class="h-card"><div class="h-empty-state"><h4>Pelatihan tidak ditemukan</h4><button type="button" class="btn btn-primary" id="hBackHome">Kembali</button></div></div>`;
      container.querySelector('#hBackHome')?.addEventListener('click', () => navTo('home'));
      return;
    }
    const angList = data.angkatan.filter((a) => a.pelatihanId === pel.id);
    const t = computePelatihanTotals(pel.id);
    const canEdit = access.isSatpel || access.isAdmin;

    container.innerHTML = `
      <div class="h-breadcrumb">
        <button type="button" data-h-home>Administrasi Anggaran Bangkom</button>
        <span class="sep">/</span>
        <span class="current">${esc(pel.namaPelatihan)}</span>
      </div>
      <div class="h-hero-bar">
        <div class="h-hero-info">
          <h2>${esc(pel.namaPelatihan)} ${renderSatpelBadge(pel.satpel_id)}</h2>
          <p>Pilih angkatan untuk mengelola Honor Narasumber &amp; Makan/Minum (Mamin).</p>
        </div>
        <div class="h-hero-actions">
          ${canEdit ? `<button type="button" class="btn" id="hBtnEditPel">Edit Pelatihan</button>` : ''}
          ${canEdit ? `<button type="button" class="btn btn-primary" id="hBtnAddAng">+ Tambah Angkatan</button>` : ''}
        </div>
      </div>

      <div class="h-kpi-grid cols-5">
        <div class="h-kpi-card"><div class="k-label">Jumlah Angkatan</div><div class="k-value pt">${t.angkatanCount}</div></div>
        <div class="h-kpi-card"><div class="k-label">Total Honor (Kotor)</div><div class="k-value">${fmtRp(t.bruto)}</div><div class="k-sub">${t.narCount} narasumber</div></div>
        <div class="h-kpi-card"><div class="k-label">Total Mamin (Kotor)</div><div class="k-value">${fmtRp(t.maminBruto)}</div><div class="k-sub">${t.mamCount} item</div></div>
        <div class="h-kpi-card"><div class="k-label">Jumlah Anggaran</div><div class="k-value ok">${fmtRp(t.bruto + t.maminBruto)}</div><div class="k-sub">Honor Kotor + Mamin Kotor</div></div>
        <div class="h-kpi-card"><div class="k-label">Status Pembayaran</div><div class="k-value">${t.lunasCount}/${t.lunasCount + t.belumLunasCount}</div><div class="k-sub">item telah lunas</div></div>
      </div>

      <div class="h-card">
        <div class="h-card-head">
          <h3>Daftar Angkatan (${angList.length})</h3>
        </div>
        ${angList.length ? `
          <div class="h-table-wrap">
            <table class="h-table">
              <thead>
                <tr>
                  <th>Angkatan</th>
                  <th>Jadwal</th>
                  <th class="num">Narasumber</th>
                  <th class="num">Mamin</th>
                  <th class="num">Total Honor + Mamin (Kotor)</th>
                  <th>Lunas</th>
                  <th style="text-align:right">Aksi</th>
                </tr>
              </thead>
              <tbody>
                ${angList.map((a) => {
                  const at = computeAngkatanTotals(a.id);
                  return `
                    <tr>
                      <td>
                        <strong>${esc(a.namaAngkatan)}</strong>
                        ${at.revisiCount > 0 ? `<span class="h-badge perlu_revisi" style="margin-left:6px">${at.revisiCount} Perlu Revisi</span>` : ''}
                      </td>
                      <td>${esc(a.jadwal || '-')}</td>
                      <td class="num">${at.narCount}</td>
                      <td class="num">${at.mamCount}</td>
                      <td class="num"><strong>${fmtRp(at.grandTotalBruto)}</strong></td>
                      <td>${at.lunasCount}/${at.totalItems}</td>
                      <td>
                        <div class="h-row-actions">
                          ${canEdit ? `<button type="button" class="btn btn-sm" data-edit-ang="${esc(a.id)}">Edit</button>` : ''}
                          ${canEdit ? `<button type="button" class="btn btn-sm" style="color:var(--danger);border-color:var(--danger-border)" data-del-ang="${esc(a.id)}">Hapus</button>` : ''}
                          <button type="button" class="btn btn-sm btn-primary" data-open-ang="${esc(a.id)}">Kelola →</button>
                        </div>
                      </td>
                    </tr>`;
                }).join('')}
              </tbody>
            </table>
          </div>
        ` : `
          <div class="h-empty-state">
            <h4>Belum ada Angkatan</h4>
            <p>Tambahkan angkatan pertama (mis. Angkatan I atau Angkatan 51) untuk pelatihan ini.</p>
            ${canEdit ? `<button type="button" class="btn btn-primary" id="hBtnAddAngEmpty">+ Tambah Angkatan</button>` : ''}
          </div>
        `}
      </div>
    `;

    container.querySelector('[data-h-home]')?.addEventListener('click', () => navTo('home'));
    container.querySelector('#hBtnEditPel')?.addEventListener('click', () => openPelatihanModal(pel));
    container.querySelector('#hBtnAddAng')?.addEventListener('click', () => openAngkatanModal(pel.id, null));
    container.querySelector('#hBtnAddAngEmpty')?.addEventListener('click', () => openAngkatanModal(pel.id, null));
    container.querySelectorAll('[data-open-ang]').forEach((b) => {
      b.addEventListener('click', () => navTo('angkatan_detail', { pelatihanId: pel.id, angkatanId: b.dataset.openAng }));
    });
    container.querySelectorAll('[data-edit-ang]').forEach((b) => {
      b.addEventListener('click', () => {
        const a = getAngkatanById(b.dataset.editAng);
        if (a) openAngkatanModal(pel.id, a);
      });
    });
    container.querySelectorAll('[data-del-ang]').forEach((b) => {
      b.addEventListener('click', () => {
        const a = getAngkatanById(b.dataset.delAng);
        if (!a) return;
        deps.confirm('Hapus Angkatan?', `Menghapus "${a.namaAngkatan}" juga menghapus seluruh narasumber dan mamin di dalamnya.`, () => {
          data.angkatan = data.angkatan.filter((x) => x.id !== a.id);
          data.narasumber = data.narasumber.filter((x) => x.angkatanId !== a.id);
          data.mamin = data.mamin.filter((x) => x.angkatanId !== a.id);
          persist();
          deps.toast('Angkatan berhasil dihapus.', 'danger');
          renderPage(container);
        });
      });
    });
  }

  function renderAngkatanDetail(container, access) {
    const ang = getAngkatanById(ui.angkatanId);
    const pel = ang ? getPelatihanById(ang.pelatihanId) : null;
    if (!ang || !pel || !canAccessSatpel(access, pel.satpel_id)) {
      container.innerHTML = `<div class="h-card"><div class="h-empty-state"><h4>Angkatan tidak ditemukan</h4><button type="button" class="btn btn-primary" id="hBackHome">Kembali</button></div></div>`;
      container.querySelector('#hBackHome')?.addEventListener('click', () => navTo('home'));
      return;
    }

    const t = computeAngkatanTotals(ang.id);
    const narList = data.narasumber.filter((n) => n.angkatanId === ang.id);
    const mamList = data.mamin.filter((m) => m.angkatanId === ang.id);
    const canEdit = access.isSatpel || access.isAdmin;

    container.innerHTML = `
      <div class="h-breadcrumb">
        <button type="button" data-h-home>Administrasi Anggaran Bangkom</button>
        <span class="sep">/</span>
        <button type="button" data-h-pel>${esc(pel.namaPelatihan)}</button>
        <span class="sep">/</span>
        <span class="current">${esc(ang.namaAngkatan)}</span>
      </div>

      <div class="h-hero-bar">
        <div class="h-hero-info">
          <h2>${esc(ang.namaAngkatan)} ${renderSatpelBadge(pel.satpel_id)}</h2>
          <p>${esc(pel.namaPelatihan)}${ang.jadwal ? ` · ${esc(ang.jadwal)}` : ''}</p>
        </div>
        <div class="h-hero-actions">
          ${canEdit ? `<button type="button" class="btn btn-primary" id="hBtnAddNar">+ Tambah Narasumber</button>` : ''}
          ${canEdit ? `<button type="button" class="btn btn-warning" id="hBtnAddMam">+ Tambah Mamin</button>` : ''}
        </div>
      </div>

      <div class="h-kpi-grid">
        <div class="h-kpi-card">
          <div class="k-label">Honor Narasumber (Bruto)</div>
          <div class="k-value">${fmtRp(t.bruto)}</div>
          <div class="k-sub">${t.narCount} narasumber · PPh 21: ${fmtRp(t.pajak)}</div>
        </div>
        <div class="h-kpi-card">
          <div class="k-label">Mamin (Bruto)</div>
          <div class="k-value pt">${fmtRp(t.maminBruto)}</div>
          <div class="k-sub">${t.mamCount} item · PPh 23: ${fmtRp(t.maminPajak)}</div>
        </div>
        <div class="h-kpi-card">
          <div class="k-label">Total Anggaran (Narsum + Mamin) (Kotor)</div>
          <div class="k-value ok">${fmtRp(t.grandTotalBruto)}</div>
          <div class="k-sub">Honor Bruto + Mamin Bruto</div>
        </div>
        <div class="h-kpi-card">
          <div class="k-label">Rekap Lunas / Belum</div>
          <div class="k-value">${t.lunasCount} Lunas / ${t.belumLunasCount} Belum</div>
          <div class="k-sub">Dari ${t.totalItems} total item</div>
        </div>
      </div>

      <div class="h-card">
        <div class="h-tabs">
          <button type="button" class="h-tab ${ui.angkatanTab === 'narasumber' ? 'active' : ''}" data-tab="narasumber">
            Honor Narasumber <span class="tab-count">${narList.length}</span>
          </button>
          <button type="button" class="h-tab ${ui.angkatanTab === 'mamin' ? 'active' : ''}" data-tab="mamin">
            Makan &amp; Minum (Mamin) <span class="tab-count">${mamList.length}</span>
          </button>
        </div>

        ${ui.angkatanTab === 'narasumber' ? (
          narList.length ? `
            <div class="h-table-wrap">
              <table class="h-table">
                <thead>
                  <tr>
                    <th>Nama Narasumber</th>
                    <th class="num">JP / OJ</th>
                    <th class="num">Honor Kotor</th>
                    <th class="num">PPh 21</th>
                    <th class="num">Netto</th>
                    <th>Bank / Rekening</th>
                    <th>Status</th>
                    <th style="text-align:right">Aksi</th>
                  </tr>
                </thead>
                <tbody>
                  ${narList.map((n) => `
                    <tr>
                      <td><strong>${esc(n.nama)}</strong></td>
                      <td class="num">${n.jumlahJP}</td>
                      <td class="num">${fmtRp(n.honorKotor)}</td>
                      <td class="num" style="color:var(--danger)">${fmtRp(n.potonganPPh)}<div style="font-size:10.5px">${esc(PPH_INFO[n.golonganPPh]?.rateLabel || '')}</div></td>
                      <td class="num"><strong>${fmtRp(n.honorNetto)}</strong></td>
                      <td>${esc(n.namaBank)}<div style="font-size:11.5px;color:var(--text-muted)">${esc(n.noRekening)}</div></td>
                      <td>${renderStatusBadge(n.status)}</td>
                      <td>
                        <div class="h-row-actions">
                          <button type="button" class="btn btn-sm btn-primary" data-open-nar="${esc(n.id)}">Detail &amp; Dokumen</button>
                          ${canEdit && n.status !== 'lunas' ? `<button type="button" class="btn btn-sm" style="color:var(--danger);border-color:var(--danger-border)" data-del-nar="${esc(n.id)}">Hapus</button>` : ''}
                        </div>
                      </td>
                    </tr>
                  `).join('')}
                </tbody>
              </table>
            </div>
          ` : `
            <div class="h-empty-state">
              <h4>Belum ada data Narasumber</h4>
              <p>Klik <strong>+ Tambah Narasumber</strong> untuk menambahkan honor narasumber dan kelengkapan 7 dokumen.</p>
            </div>
          `
        ) : (
          mamList.length ? `
            <div class="h-table-wrap">
              <table class="h-table">
                <thead>
                  <tr>
                    <th>Tanggal Pelaksanaan</th>
                    <th>Keterangan / Penyedia</th>
                    <th class="num">Tagihan (Bruto)</th>
                    <th class="num">PPh 23 (2%)</th>
                    <th class="num">Total Ditransfer (Netto)</th>
                    <th>Status</th>
                    <th style="text-align:right">Aksi</th>
                  </tr>
                </thead>
                <tbody>
                  ${mamList.map((m) => {
                    const ma = getMaminAmounts(m);
                    return `
                    <tr>
                      <td><strong>${esc(fmtDateOnly(m.tanggal))}</strong></td>
                      <td>${esc(m.keterangan || '-')}</td>
                      <td class="num">${fmtRp(ma.bruto)}</td>
                      <td class="num" style="color:var(--danger)">${fmtRp(ma.potonganPPh23)}</td>
                      <td class="num"><strong>${fmtRp(ma.totalNetto)}</strong></td>
                      <td>${renderStatusBadge(m.status)}</td>
                      <td>
                        <div class="h-row-actions">
                          <button type="button" class="btn btn-sm btn-primary" data-open-mam="${esc(m.id)}">Detail &amp; Dokumen</button>
                          ${canEdit && m.status !== 'lunas' ? `<button type="button" class="btn btn-sm" style="color:var(--danger);border-color:var(--danger-border)" data-del-mam="${esc(m.id)}">Hapus</button>` : ''}
                        </div>
                      </td>
                    </tr>`;
                  }).join('')}
                </tbody>
              </table>
            </div>
          ` : `
            <div class="h-empty-state">
              <h4>Belum ada data Mamin</h4>
              <p>Klik <strong>+ Tambah Mamin</strong> untuk menambahkan tagihan makan &amp; minum beserta 6 dokumen wajib.</p>
            </div>
          `
        )}
      </div>
    `;

    container.querySelector('[data-h-home]')?.addEventListener('click', () => navTo('home'));
    container.querySelector('[data-h-pel]')?.addEventListener('click', () => navTo('pelatihan_detail', { pelatihanId: pel.id }));
    container.querySelector('#hBtnAddNar')?.addEventListener('click', () => openNarasumberModal(pel, ang, null));
    container.querySelector('#hBtnAddMam')?.addEventListener('click', () => openMaminModal(pel, ang, null));
    container.querySelectorAll('[data-tab]').forEach((b) => {
      b.addEventListener('click', () => {
        ui.angkatanTab = b.dataset.tab;
        renderAngkatanDetail(container, access);
      });
    });
    container.querySelectorAll('[data-open-nar]').forEach((b) => {
      b.addEventListener('click', () => navTo('detail_narasumber', { pelatihanId: pel.id, angkatanId: ang.id, itemId: b.dataset.openNar }));
    });
    container.querySelectorAll('[data-open-mam]').forEach((b) => {
      b.addEventListener('click', () => navTo('detail_mamin', { pelatihanId: pel.id, angkatanId: ang.id, itemId: b.dataset.openMam }));
    });
    container.querySelectorAll('[data-del-nar]').forEach((b) => {
      b.addEventListener('click', () => {
        deps.confirm('Hapus Narasumber?', 'Data honor dan dokumen terkait akan dihapus.', () => {
          data.narasumber = data.narasumber.filter((x) => x.id !== b.dataset.delNar);
          persist();
          renderPage(container);
        });
      });
    });
    container.querySelectorAll('[data-del-mam]').forEach((b) => {
      b.addEventListener('click', () => {
        deps.confirm('Hapus Item Mamin?', 'Data tagihan dan dokumen terkait akan dihapus.', () => {
          data.mamin = data.mamin.filter((x) => x.id !== b.dataset.delMam);
          persist();
          renderPage(container);
        });
      });
    });
  }

  function renderItemDetail(container, access, type) {
    const item = type === 'narasumber' ? getNarasumberById(ui.itemId) : getMaminById(ui.itemId);
    const ang = item ? getAngkatanById(item.angkatanId) : null;
    const pel = item ? getPelatihanById(item.pelatihanId) : null;
    if (!item || !ang || !pel || !canAccessSatpel(access, pel.satpel_id)) {
      container.innerHTML = `<div class="h-card"><div class="h-empty-state"><h4>Data tidak ditemukan</h4><button type="button" class="btn btn-primary" id="hBackHome">Kembali</button></div></div>`;
      container.querySelector('#hBackHome')?.addEventListener('click', () => navTo('home'));
      return;
    }

    const defs = getDocDefs(type);
    const reqComplete = allRequiredUploaded(item, type);
    const reqVerified = allRequiredVerified(item, type);
    const isLunas = item.status === 'lunas' && item.pembayaran?.buktiTransfer;
    const isDraft = item.status === 'draft' && !item.submittedAt;
    const canSatpelEdit = (access.isSatpel || access.isAdmin) && !isLunas;
    const canVerify = access.isBendahara || access.isAdmin;
    const canVerifyDocs = canVerify && !isLunas && !isDraft;

    const infoHtml = type === 'narasumber' ? `
      <div class="h-info-grid">
        <div class="h-info-cell"><span>Nama Narasumber</span><strong>${esc(item.nama)}</strong></div>
        <div class="h-info-cell"><span>Nomor NPWP</span><strong>${esc(item.noNPWP || '-')}</strong></div>
        <div class="h-info-cell"><span>Jumlah JP / OJ</span><strong>${item.jumlahJP} JP × ${fmtRp(item.hargaSatuan)}</strong></div>
        <div class="h-info-cell"><span>Honor Kotor (Bruto)</span><strong>${fmtRp(item.honorKotor)}</strong></div>
        <div class="h-info-cell"><span>PPh 21 (${esc(PPH_INFO[item.golonganPPh]?.label || '')} · ${esc(PPH_INFO[item.golonganPPh]?.rateLabel || '')})</span><strong style="color:var(--danger)">${fmtRp(item.potonganPPh)}</strong></div>
        <div class="h-info-cell"><span>Total Diterima (Netto)</span><strong style="color:var(--success)">${fmtRp(item.honorNetto)}</strong></div>
        <div class="h-info-cell"><span>Bank / Rekening</span><strong>${esc(item.namaBank)} · ${esc(item.noRekening)}</strong></div>
      </div>
    ` : (() => {
      const ma = getMaminAmounts(item);
      return `
      <div class="h-info-grid">
        <div class="h-info-cell"><span>Tanggal Pelaksanaan</span><strong>${esc(fmtDateOnly(item.tanggal))}</strong></div>
        <div class="h-info-cell"><span>Tagihan / Invoice (Bruto)</span><strong>${fmtRp(ma.bruto)}</strong></div>
        <div class="h-info-cell"><span>Potongan PPh Pasal 23 (2%)</span><strong style="color:var(--danger)">${fmtRp(ma.potonganPPh23)}</strong></div>
        <div class="h-info-cell"><span>Total Ditransfer (Netto)</span><strong style="color:var(--success)">${fmtRp(ma.totalNetto)}</strong></div>
        <div class="h-info-cell"><span>Keterangan / Penyedia</span><strong>${esc(item.keterangan || '-')}</strong></div>
      </div>`;
    })();

    container.innerHTML = `
      <div class="h-breadcrumb">
        <button type="button" data-h-home>Administrasi Anggaran Bangkom</button>
        ${!(access.isBendahara || access.isKasubagTU) ? `
          <span class="sep">/</span>
          <button type="button" data-h-pel>${esc(pel.namaPelatihan)}</button>
          <span class="sep">/</span>
          <button type="button" data-h-ang>${esc(ang.namaAngkatan)}</button>
        ` : ''}
        <span class="sep">/</span>
        <span class="current">${type === 'narasumber' ? esc(item.nama) : `Mamin ${esc(fmtDateOnly(item.tanggal))}`}</span>
      </div>

      <div class="h-hero-bar">
        <div class="h-hero-info">
          <h2>
            ${type === 'narasumber' ? esc(item.nama) : `Makan &amp; Minum — ${esc(fmtDateOnly(item.tanggal))}`}
            ${renderStatusBadge(item.status)}
            ${renderSatpelBadge(pel.satpel_id)}
          </h2>
          <p>${esc(pel.namaPelatihan)} · ${esc(ang.namaAngkatan)}</p>
        </div>
        <div class="h-hero-actions">
          ${canSatpelEdit ? `<button type="button" class="btn" id="hBtnEditItem">Edit Data</button>` : ''}
          ${canSatpelEdit && (item.status === 'draft' || item.status === 'perlu_revisi') ? `
            <button type="button" class="btn btn-primary" id="hBtnSubmit" ${reqComplete ? '' : 'disabled'} title="${reqComplete ? '' : 'Lengkapi semua dokumen wajib terlebih dahulu'}">
              ${item.status === 'perlu_revisi' ? 'Kirim Ulang ke Bendahara' : 'Ajukan ke Bendahara'}
            </button>
          ` : ''}
          ${canVerify && !isLunas ? `
            <button type="button" class="btn btn-success" id="hBtnProcessPay" ${reqVerified ? '' : 'disabled'} title="${reqVerified ? '' : 'Seluruh dokumen wajib harus Terverifikasi terlebih dahulu'}">
              Lanjutkan &amp; Proses Pembayaran
            </button>
          ` : ''}
        </div>
      </div>

      ${isLunas ? `
        <div class="h-payment-banner">
          <div>
            <strong>Pembayaran Dibayar / Lunas</strong>
            <p>
              Tanggal Transfer: <strong>${esc(fmtDateOnly(item.pembayaran.tanggalTransfer))}</strong>
              · Bukti Transfer: ${esc(item.pembayaran.buktiTransfer.name)}
              ${item.pembayaran.buktiPPh21 ? `<br />Bukti ${type === 'mamin' ? 'PPh 23' : 'PPh 21'}: ${esc(item.pembayaran.buktiPPh21.name)}` : ''}
            </p>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap">
            <button type="button" class="btn btn-sm" id="hBtnPreviewProof">Preview Bukti Transfer</button>
            <button type="button" class="btn btn-sm btn-success" id="hBtnDownloadProof">Download Bukti Transfer</button>
            ${item.pembayaran.buktiPPh21 ? `
              <button type="button" class="btn btn-sm" id="hBtnPreviewPphProof">Preview Bukti ${type === 'mamin' ? 'PPh 23' : 'PPh 21'}</button>
              <button type="button" class="btn btn-sm btn-success" id="hBtnDownloadPphProof">Download Bukti ${type === 'mamin' ? 'PPh 23' : 'PPh 21'}</button>
            ` : ''}
          </div>
        </div>
      ` : (isDraft && canVerify ? `
        <div class="h-payment-banner pending">
          <div>
            <strong>Pengajuan Masih Berstatus Draft</strong>
            <p>Satpel belum menekan tombol <strong>Ajukan ke Bendahara</strong>. Dokumen belum dapat diverifikasi atau direvisi sebelum diajukan oleh Satpel.</p>
          </div>
        </div>
      ` : (item.status === 'siap_bayar' ? `
        <div class="h-payment-banner pending">
          <div>
            <strong>Seluruh Dokumen Wajib Terverifikasi — Siap Bayar</strong>
            <p>${canVerify ? 'Silakan klik tombol "Lanjutkan & Proses Pembayaran" untuk mengunggah bukti transfer.' : 'Sedang menunggu proses transfer dari Bendahara.'}</p>
          </div>
        </div>
      ` : ''))}

      <div class="h-card">
        <div class="h-card-head"><h3>Ringkasan Informasi ${type === 'narasumber' ? 'Honor Narasumber' : 'Makan & Minum'}</h3></div>
        <div class="h-card-body">${infoHtml}</div>
      </div>

      <div class="h-card">
        <div class="h-card-head">
          <h3>Kelengkapan Dokumen (${defs.length} Item)</h3>
          <span style="font-size:12px;color:var(--text-muted)">Format yang diterima: PDF / JPG / PNG</span>
        </div>
        <div class="h-card-body">
          <div class="h-doc-list">
            ${defs.map((d) => {
              const entry = getDocEntry(item, d.key);
              const uploaded = isDocUploaded(entry);
              const docStatus = uploaded ? entry.status : (entry.status === 'perlu_revisi' ? 'perlu_revisi' : 'belum_unggah');
              const inputId = `hFile-${d.key}`;
              return `
                <div class="h-doc-row status-${esc(docStatus)}">
                  <div class="h-doc-top">
                    <div class="h-doc-info">
                      <div class="h-doc-name">
                        <span>${esc(d.label)}</span>
                        ${d.required ? '<span class="h-req-tag">Wajib</span>' : '<span class="h-opt-tag">Opsional</span>'}
                        ${renderStatusBadge(docStatus)}
                      </div>
                      ${uploaded ? `
                        <div class="h-doc-files">
                          ${entry.files.map((f, idx) => `
                            <span class="h-file-chip">
                              <span>${esc(f.name)} (${fmtBytes(f.size)})</span>
                              <button type="button" data-preview-doc="${esc(d.key)}" data-file-idx="${idx}">Lihat</button>
                              <button type="button" data-download-doc="${esc(d.key)}" data-file-idx="${idx}">Unduh</button>
                              ${canSatpelEdit && docStatus !== 'terverifikasi' ? `<button type="button" class="del" data-remove-file="${esc(d.key)}" data-file-idx="${idx}" title="Hapus file">×</button>` : ''}
                            </span>
                          `).join('')}
                        </div>
                      ` : `<div style="margin-top:4px;font-size:12px;color:var(--text-muted)">Belum ada file diunggah.${d.multiple ? ' (Dapat mengunggah lebih dari 1 foto)' : ''}</div>`}
                    </div>
                    <div class="h-doc-actions">
                      ${canSatpelEdit && docStatus !== 'terverifikasi' ? `
                        <input type="file" id="${inputId}" accept=".pdf,.jpg,.jpeg,.png" ${d.multiple ? 'multiple' : ''} hidden />
                        <button type="button" class="btn btn-sm ${docStatus === 'perlu_revisi' ? 'btn-danger' : ''}" data-trigger-upload="${inputId}">
                          ${docStatus === 'perlu_revisi' ? 'Upload Ulang / Perbaiki' : (uploaded ? (d.multiple ? '+ Tambah Foto' : 'Ganti File') : 'Upload File')}
                        </button>
                      ` : ''}
                      ${canVerifyDocs && uploaded ? `
                        <button type="button" class="btn btn-sm btn-success" data-verify-doc="${esc(d.key)}" ${docStatus === 'terverifikasi' ? 'disabled' : ''}>Verifikasi</button>
                        <button type="button" class="btn btn-sm" style="color:var(--danger);border-color:var(--danger-border)" data-revisi-doc="${esc(d.key)}">Revisi</button>
                      ` : ''}
                    </div>
                  </div>
                  ${docStatus === 'perlu_revisi' && entry.revisiNote ? `
                    <div class="h-revisi-note-box">
                      <strong>Catatan Revisi dari Bendahara:</strong>
                      <div>${esc(entry.revisiNote)}</div>
                    </div>
                  ` : ''}
                </div>`;
            }).join('')}
          </div>
        </div>
      </div>
    `;

    container.querySelector('[data-h-home]')?.addEventListener('click', () => navTo('home'));
    container.querySelector('[data-h-pel]')?.addEventListener('click', () => navTo('pelatihan_detail', { pelatihanId: pel.id }));
    container.querySelector('[data-h-ang]')?.addEventListener('click', () => navTo('angkatan_detail', { pelatihanId: pel.id, angkatanId: ang.id }));
    container.querySelector('#hBtnEditItem')?.addEventListener('click', () => {
      if (type === 'narasumber') openNarasumberModal(pel, ang, item);
      else openMaminModal(pel, ang, item);
    });
    container.querySelector('#hBtnSubmit')?.addEventListener('click', () => submitToBendahara(item, type));
    container.querySelector('#hBtnProcessPay')?.addEventListener('click', () => openPaymentModal(item, type, () => renderPage(container)));
    container.querySelector('#hBtnPreviewProof')?.addEventListener('click', () => previewFile(item.pembayaran.buktiTransfer));
    container.querySelector('#hBtnDownloadProof')?.addEventListener('click', () => downloadFile(item.pembayaran.buktiTransfer));
    container.querySelector('#hBtnPreviewPphProof')?.addEventListener('click', () => previewFile(item.pembayaran.buktiPPh21));
    container.querySelector('#hBtnDownloadPphProof')?.addEventListener('click', () => downloadFile(item.pembayaran.buktiPPh21));

    container.querySelectorAll('[data-trigger-upload]').forEach((b) => {
      b.addEventListener('click', () => {
        const inp = container.querySelector(`#${b.dataset.triggerUpload}`);
        if (inp) inp.click();
      });
    });
    defs.forEach((d) => {
      const inp = container.querySelector(`#hFile-${d.key}`);
      if (inp) {
        inp.addEventListener('change', (e) => {
          handleDocUpload(item, type, d, e.target.files);
          e.target.value = '';
        });
      }
    });
    container.querySelectorAll('[data-preview-doc]').forEach((b) => {
      b.addEventListener('click', () => {
        const entry = getDocEntry(item, b.dataset.previewDoc);
        const f = entry.files[Number(b.dataset.fileIdx)];
        if (f) previewFile(f);
      });
    });
    container.querySelectorAll('[data-download-doc]').forEach((b) => {
      b.addEventListener('click', () => {
        const entry = getDocEntry(item, b.dataset.downloadDoc);
        const f = entry.files[Number(b.dataset.fileIdx)];
        if (f) downloadFile(f);
      });
    });
    container.querySelectorAll('[data-remove-file]').forEach((b) => {
      b.addEventListener('click', async () => {
        const entry = getDocEntry(item, b.dataset.removeFile);
        const idx = Number(b.dataset.fileIdx);
        const f = entry.files[idx];
        if (!f) return;
        await deleteStoredFile(f);
        entry.files.splice(idx, 1);
        if (!entry.files.length) entry.status = 'belum_unggah';
        persist();
        renderPage(container);
      });
    });
    container.querySelectorAll('[data-verify-doc]').forEach((b) => {
      b.addEventListener('click', () => {
        const d = defs.find((x) => x.key === b.dataset.verifyDoc);
        if (d) verifySingleDoc(item, type, d);
      });
    });
    container.querySelectorAll('[data-revisi-doc]').forEach((b) => {
      b.addEventListener('click', () => {
        const d = defs.find((x) => x.key === b.dataset.revisiDoc);
        if (d) openRevisionModal(item, type, d, () => renderPage(container));
      });
    });
  }

  function syncFromTrainingRecord({ recordId, namaPelatihan, satpel, angkatan, jadwal, tahun }) {
    const nama = String(namaPelatihan || '').trim();
    const angRaw = String(angkatan || '').trim();
    const satpelId = satpel === 'sosial_kultural' ? 'sosial_kultural' : (satpel === 'pemerintahan_teknis' ? 'pemerintahan_teknis' : null);
    if (!nama || !angRaw || !satpelId) return;

    const now = new Date().toISOString();
    const session = deps.getSession();
    const yr = Number(tahun) || deps.getActiveYear();

    // Find or create Pelatihan for that year
    let pel = data.pelatihan.find(
      (p) =>
        getPelatihanYear(p) === yr &&
        p.namaPelatihan.trim().toLowerCase() === nama.toLowerCase() &&
        p.satpel_id === satpelId
    );
    if (!pel) {
      pel = {
        id: genId('hpel'),
        namaPelatihan: nama,
        satpel_id: satpelId,
        owner_role: satpelId,
        createdBy: session?.username || 'system',
        tahun: yr,
        createdAt: now,
        updatedAt: now,
      };
      data.pelatihan.unshift(pel);
    }

    // Format angkatan label
    const angLabel = /^angkatan\b/i.test(angRaw) ? angRaw : `Angkatan ${angRaw}`;
    let ang = data.angkatan.find((a) => recordId && a.linkedRecordId === recordId);
    if (!ang) {
      ang = data.angkatan.find(
        (a) =>
          a.pelatihanId === pel.id &&
          (a.namaAngkatan.trim().toLowerCase() === angLabel.toLowerCase() ||
            a.namaAngkatan.trim().toLowerCase() === angRaw.toLowerCase())
      );
    }

    if (ang) {
      ang.pelatihanId = pel.id;
      ang.namaAngkatan = angLabel;
      if (jadwal) ang.jadwal = String(jadwal).trim();
      if (recordId) ang.linkedRecordId = recordId;
      ang.updatedAt = now;
    } else {
      data.angkatan.push({
        id: genId('hang'),
        pelatihanId: pel.id,
        namaAngkatan: angLabel,
        jadwal: String(jadwal || '').trim(),
        linkedRecordId: recordId || null,
        createdAt: now,
        updatedAt: now,
      });
    }

    persist();
  }

  // ==================== PUBLIC API ====================
  function init(config) {
    deps = { ...deps, ...(config || {}) };
    const bellBtn = document.getElementById('btnNotifBell');
    if (bellBtn) {
      bellBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        toggleNotifDropdown();
      });
    }
    const markAllBtn = document.getElementById('btnNotifMarkAll');
    if (markAllBtn) {
      markAllBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        markAllNotifsRead();
      });
    }
    const dd = document.getElementById('notifDropdown');
    if (dd) {
      dd.addEventListener('click', (e) => e.stopPropagation());
    }
    document.addEventListener('click', () => toggleNotifDropdown(false));
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') toggleNotifDropdown(false);
    });
    updateBadges();
  }

  window.HonorModule = {
    init,
    getUserAccess,
    updateBadges,
    renderPage,
    openHome,
    parseHash,
    clearHash,
    getExportData,
    applyRemoteData,
    renderNotifDropdown,
    syncFromTrainingRecord,
  };
})();
