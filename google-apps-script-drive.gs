/**
 * GOOGLE APPS SCRIPT — BRIDGE UPLOAD DOKUMEN HONOR PELATIHAN KE GOOGLE DRIVE
 *
 * Cara Pasang:
 * 1. Buka https://script.google.com → New project.
 * 2. Hapus kode bawaan, tempel seluruh kode ini.
 * 3. Buat folder induk di Google Drive (mis. "Dokumen Honor Pelatihan JPPC"),
 *    salin Folder ID dari URL: https://drive.google.com/drive/folders/<FOLDER_ID>
 *    lalu tempel ke variabel ROOT_FOLDER_ID di bawah.
 * 4. Klik Deploy → New deployment → Type: Web app.
 *    - Execute as: Me
 *    - Who has access: Anyone
 * 5. Klik Deploy, izinkan akses Google Drive, lalu salin Web App URL-nya
 *    ke menu "Pengaturan Google Drive" di aplikasi Administrasi Honor Pelatihan.
 */

const ROOT_FOLDER_ID = '1YOLgUihVuNZQQCgnD7P60NbrIU_LwT1S';

// Konfigurasi WhatsApp Gateway (Wablas) untuk notifikasi Administrasi Persuratan
// Isi domain server Wablas Anda (contoh: 'https://pati.wablas.com' atau 'https://solo.wablas.com')
const WABLAS_DOMAIN = 'https://jogja.wablas.com';
const WABLAS_TOKEN = 'I8n1zq4XggdbHEU6vuZD4FGlOYk4NluophelBThFotWa8PdHM9Yux8W';
const WABLAS_SECRET_KEY = 'JWZPxFTZ';
const DEFAULT_KASUBAG_TU_PHONE = ''; // Opsional: isi nomor default Kasubag TU (mis. '6281234567890')

function doGet() {
  return jsonResponse({
    ok: true,
    service: 'Bangkom Honor & Persuratan - Google Drive & Wablas Bridge',
    configured: ROOT_FOLDER_ID && ROOT_FOLDER_ID !== 'GANTI_DENGAN_FOLDER_ID_GOOGLE_DRIVE',
    wablasConfigured: Boolean(WABLAS_TOKEN && WABLAS_TOKEN !== 'GANTI_DENGAN_TOKEN_WABLAS' && !WABLAS_DOMAIN.includes('GANTI_DOMAIN_WABLAS')),
  });
}

function doPost(e) {
  try {
    if (!ROOT_FOLDER_ID || ROOT_FOLDER_ID === 'GANTI_DENGAN_FOLDER_ID_GOOGLE_DRIVE') {
      return jsonResponse({ ok: false, error: 'ROOT_FOLDER_ID belum diisi di Google Apps Script.' });
    }

    const body = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    const action = body.action || 'upload';

    if (action === 'send_wa') {
      return handleSendWablas(body);
    }

    if (action === 'delete') {
      if (body.driveFileId) {
        try {
          DriveApp.getFileById(body.driveFileId).setTrashed(true);
        } catch (err) {
          // Abaikan jika file sudah terhapus
        }
      }
      return jsonResponse({ ok: true });
    }

    const base64Data = body.base64Data;
    const fileName = body.fileName || ('dokumen-' + Date.now());
    const mimeType = body.mimeType || 'application/octet-stream';
    const folderPath = Array.isArray(body.folderPath) ? body.folderPath : [];

    if (!base64Data) {
      return jsonResponse({ ok: false, error: 'Data file kosong.' });
    }

    let targetFolder = DriveApp.getFolderById(ROOT_FOLDER_ID);
    folderPath.forEach(function (segment) {
      const cleanName = String(segment || '').replace(/[\\/:*?"<>|]/g, '-').trim().slice(0, 80);
      if (cleanName) {
        targetFolder = getOrCreateSubfolder(targetFolder, cleanName);
      }
    });

    const bytes = Utilities.base64Decode(base64Data);
    const blob = Utilities.newBlob(bytes, mimeType, fileName);
    const file = targetFolder.createFile(blob);

    // Agar file bisa di-preview & di-download oleh Bendahara/Satpel dari perangkat mana saja
    file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);

    const fileId = file.getId();
    return jsonResponse({
      ok: true,
      driveFileId: fileId,
      previewUrl: 'https://drive.google.com/file/d/' + fileId + '/preview',
      viewUrl: file.getUrl(),
      downloadUrl: 'https://drive.google.com/uc?export=download&id=' + fileId,
      folderUrl: targetFolder.getUrl(),
    });
  } catch (err) {
    return jsonResponse({ ok: false, error: String(err && err.message ? err.message : err) });
  }
}

function handleSendWablas(body) {
  if (!WABLAS_TOKEN || WABLAS_TOKEN === 'GANTI_DENGAN_TOKEN_WABLAS' || WABLAS_DOMAIN.includes('GANTI_DOMAIN_WABLAS')) {
    return jsonResponse({ ok: false, skipped: true, error: 'WABLAS_DOMAIN atau WABLAS_TOKEN belum diisi di Google Apps Script.' });
  }
  const raw = String(body.phone || DEFAULT_KASUBAG_TU_PHONE || '').trim();
  const message = String(body.message || '').trim();
  if (!raw || !message) {
    return jsonResponse({ ok: false, skipped: true, error: 'Nomor/ID Grup WA tujuan atau pesan kosong.' });
  }

  const isGroup = Boolean(body.isGroup) || /@g\.us$/i.test(raw) || /^\d+-\d+$/.test(raw) || /^120363\d{8,}$/.test(raw);
  let target = raw;
  if (!isGroup) {
    const digits = raw.replace(/[^0-9]/g, '');
    target = digits.startsWith('0') ? ('62' + digits.slice(1)) : digits;
  }
  if (!target) {
    return jsonResponse({ ok: false, skipped: true, error: 'Format nomor/ID Grup WA tidak valid.' });
  }

  const endpoint = WABLAS_DOMAIN.replace(/\/+$/, '') + '/api/send-message';
  const payload = {
    phone: target,
    message: message,
  };
  if (isGroup) {
    payload.isGroup = 'true';
  }
  const authHeader = (WABLAS_SECRET_KEY && WABLAS_SECRET_KEY !== 'GANTI_DENGAN_SECRET_KEY_WABLAS')
    ? (WABLAS_TOKEN + '.' + WABLAS_SECRET_KEY)
    : WABLAS_TOKEN;
  const resp = UrlFetchApp.fetch(endpoint, {
    method: 'post',
    headers: {
      Authorization: authHeader,
    },
    payload: payload,
    muteHttpExceptions: true,
  });
  const code = resp.getResponseCode();
  const text = resp.getContentText();
  let parsed = null;
  try { parsed = JSON.parse(text); } catch (err) { /* ignore */ }
  const ok = code >= 200 && code < 300 && (!parsed || parsed.status !== false);
  return jsonResponse({
    ok: ok,
    statusCode: code,
    error: !ok ? ((parsed && (parsed.message || parsed.error)) || text || ('HTTP ' + code)) : '',
    response: parsed || text,
  });
}

function getOrCreateSubfolder(parent, name) {
  const iter = parent.getFoldersByName(name);
  if (iter.hasNext()) return iter.next();
  return parent.createFolder(name);
}

function jsonResponse(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}
