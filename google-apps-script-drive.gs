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

function doGet() {
  return jsonResponse({
    ok: true,
    service: 'Bangkom Honor Pelatihan - Google Drive Bridge',
    configured: ROOT_FOLDER_ID && ROOT_FOLDER_ID !== 'GANTI_DENGAN_FOLDER_ID_GOOGLE_DRIVE',
  });
}

function doPost(e) {
  try {
    if (!ROOT_FOLDER_ID || ROOT_FOLDER_ID === 'GANTI_DENGAN_FOLDER_ID_GOOGLE_DRIVE') {
      return jsonResponse({ ok: false, error: 'ROOT_FOLDER_ID belum diisi di Google Apps Script.' });
    }

    const body = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    const action = body.action || 'upload';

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
