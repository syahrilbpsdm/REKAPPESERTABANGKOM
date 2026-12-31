/**
 * Dataset awal diekstrak dari:
 * "REKAP PESERTA PELATIHAN PENGEMBANGAN KOMPETENSI ASN TAHUN 13 OKTOBER 2026.xlsx"
 *
 * Catatan koreksi otomatis dari file Excel sumber:
 * - Sheet "PEMERINTAHAN DAN TEKNIS" sel F54 (=SUM(F7:F51)) melewatkan baris 53
 *   (Pelatihan Statistik Sektoral, 1 angkatan). Di sini dihitung dinamis: 47 angkatan.
 * - Beberapa persentase pada sheet "ALL" tergabung (merged) sehingga tidak akurat
 *   per angkatan (mis. Komunikasi Publik Angk. 51 & Manajemen Stres Lanjutan Angk. 3).
 *   Di aplikasi ini semua persentase dihitung otomatis secara tepat.
 * - Penomoran dan ejaan minor nama pelatihan dirapikan untuk keterbacaan laporan.
 */

window.BANGKOM_META = {
  title: 'Rekap Peserta Pelatihan Pengembangan Kompetensi ASN',
  institution: 'BPSDM · BANGKOM JPPC',
  year: 2026,
  years: [2026, 2027],
  defaultYear: 2026,
  snapshotLabel: '13 Oktober 2026',
  sourceFile: 'REKAP PESERTA PELATIHAN PENGEMBANGAN KOMPETENSI ASN TAHUN 13 OKTOBER 2026.xlsx',
  satpel: [
    {
      id: 'pemerintahan_teknis',
      name: 'Pemerintahan dan Teknis',
      shortName: 'Pem. & Teknis',
      description: 'Satuan Pelaksana Pengembangan Kompetensi Pemerintahan dan Teknis',
      color: '#1d4ed8',
      softBg: '#eff6ff',
      border: '#bfdbfe',
    },
    {
      id: 'sosial_kultural',
      name: 'Sosial Kultural',
      shortName: 'Sosial Kultural',
      description: 'Satuan Pelaksana Pengembangan Kompetensi Sosial Kultural',
      color: '#0d9488',
      softBg: '#f0fdfa',
      border: '#99f6e4',
    },
  ],
  months: [
    { id: 1, name: 'Januari', short: 'Jan' },
    { id: 2, name: 'Februari', short: 'Feb' },
    { id: 3, name: 'Maret', short: 'Mar' },
    { id: 4, name: 'April', short: 'Apr' },
    { id: 5, name: 'Mei', short: 'Mei' },
    { id: 6, name: 'Juni', short: 'Jun' },
    { id: 7, name: 'Juli', short: 'Jul' },
    { id: 8, name: 'Agustus', short: 'Agu' },
    { id: 9, name: 'September', short: 'Sep' },
    { id: 10, name: 'Oktober', short: 'Okt' },
    { id: 11, name: 'November', short: 'Nov' },
    { id: 12, name: 'Desember', short: 'Des' },
  ],
  quarters: [
    { id: 1, label: 'Triwulan I (Jan–Mar)', short: 'TW I', months: [1, 2, 3] },
    { id: 2, label: 'Triwulan II (Apr–Jun)', short: 'TW II', months: [4, 5, 6] },
    { id: 3, label: 'Triwulan III (Jul–Sep)', short: 'TW III', months: [7, 8, 9] },
    { id: 4, label: 'Triwulan IV (Okt–Des)', short: 'TW IV', months: [10, 11, 12] },
  ],
  weeklySatpel: [
    { id: 'sosial_kultural', name: 'Sosial Kultural', shortName: 'Sosial Kultural', color: '#1d4ed8', bg: '#eff6ff', excelBg: '#B4C6E7', border: '#bfdbfe' },
    { id: 'pemerintahan_teknis', name: 'Pemerintahan dan Teknis', shortName: 'Pem. & Teknis', color: '#b45309', bg: '#fffbeb', excelBg: '#F7CAAC', border: '#fde68a' },
    { id: 'hubungan_antar_lembaga', name: 'Hubungan Antar Lembaga', shortName: 'Hub. Antar Lembaga', color: '#15803d', bg: '#f0fdf4', excelBg: '#C5E0B3', border: '#bbf7d0' },
    { id: 'kompetensi_strategis', name: 'Pengembangan Kompetensi Strategis', shortName: 'Komp. Strategis', color: '#4338ca', bg: '#eef2ff', excelBg: '#A4C2F4', border: '#c7d2fe' },
  ],
  weeks: [
    { id: 1, label: 'Minggu Ke-1', ordinal: 'PERTAMA' },
    { id: 2, label: 'Minggu Ke-2', ordinal: 'KEDUA' },
    { id: 3, label: 'Minggu Ke-3', ordinal: 'KETIGA' },
    { id: 4, label: 'Minggu Ke-4', ordinal: 'KEEMPAT' },
    { id: 5, label: 'Minggu Ke-5', ordinal: 'KELIMA' },
  ],
};

window.INITIAL_TRAINING_DATA = [
  // =========================================================================
  // SATPEL 1: PEMERINTAHAN DAN TEKNIS (27 Pelatihan, 47 Angkatan, 1.441 Peserta)
  // =========================================================================
  { id: 'pt-01', satpel: 'pemerintahan_teknis', no: 1, namaPelatihan: 'Pelatihan Kesejahteraan Sosial', angkatan: '6', jadwal: '3 s.d. 5 Februari 2026', bulan: 2, peserta: 28, lulus: 27, targetTahunan: 30, keterangan: '1 peserta tidak lulus', sudahEvaluasi: false },

  { id: 'pt-02', satpel: 'pemerintahan_teknis', no: 2, namaPelatihan: 'Pelatihan Kesejahteraan Sosial Tingkat Lanjut', angkatan: '1', jadwal: '6 s.d. 10 Februari 2026', bulan: 2, peserta: 29, lulus: 29, targetTahunan: 30, keterangan: '', sudahEvaluasi: false },
  { id: 'pt-03', satpel: 'pemerintahan_teknis', no: 2, namaPelatihan: 'Pelatihan Kesejahteraan Sosial Tingkat Lanjut', angkatan: '2', jadwal: '11 s.d. 13 Februari 2026', bulan: 2, peserta: 33, lulus: 33, targetTahunan: 30, keterangan: '', sudahEvaluasi: false },

  { id: 'pt-04', satpel: 'pemerintahan_teknis', no: 3, namaPelatihan: 'Pelatihan SMART ASN', angkatan: '3', jadwal: '7 s.d. 13 April 2026', bulan: 4, peserta: 29, lulus: 29, targetTahunan: 30, keterangan: '', sudahEvaluasi: false },
  { id: 'pt-05', satpel: 'pemerintahan_teknis', no: 3, namaPelatihan: 'Pelatihan SMART ASN', angkatan: '4', jadwal: '14 s.d. 20 April 2026', bulan: 4, peserta: 37, lulus: 37, targetTahunan: 30, keterangan: '', sudahEvaluasi: false },

  { id: 'pt-06', satpel: 'pemerintahan_teknis', no: 4, namaPelatihan: 'Pelatihan Strategi Komunikasi Publik', angkatan: '48', jadwal: '22 s.d. 28 April 2026', bulan: 4, peserta: 31, lulus: 31, targetTahunan: 30, keterangan: '', sudahEvaluasi: false },

  { id: 'pt-07', satpel: 'pemerintahan_teknis', no: 5, namaPelatihan: 'Pelatihan Komunikasi Krisis', angkatan: '49', jadwal: '4 s.d. 8 Mei 2026', bulan: 5, peserta: 30, lulus: 30, targetTahunan: 30, keterangan: '', sudahEvaluasi: false },
  { id: 'pt-08', satpel: 'pemerintahan_teknis', no: 5, namaPelatihan: 'Pelatihan Komunikasi Krisis', angkatan: '50', jadwal: '12 s.d. 20 Mei 2026', bulan: 5, peserta: 32, lulus: 32, targetTahunan: 30, keterangan: '', sudahEvaluasi: false },

  { id: 'pt-09', satpel: 'pemerintahan_teknis', no: 6, namaPelatihan: 'Pelatihan Komunikasi Publik', angkatan: '51', jadwal: '21 s.d. 29 Mei 2026', bulan: 5, peserta: 28, lulus: 27, targetTahunan: 30, keterangan: '1 peserta tidak lulus', sudahEvaluasi: false },
  { id: 'pt-10', satpel: 'pemerintahan_teknis', no: 6, namaPelatihan: 'Pelatihan Komunikasi Publik', angkatan: '52', jadwal: '2 s.d. 8 Juni 2026', bulan: 6, peserta: 31, lulus: 31, targetTahunan: 30, keterangan: '', sudahEvaluasi: false },

  { id: 'pt-11', satpel: 'pemerintahan_teknis', no: 7, namaPelatihan: 'Pelatihan Sensitivitas Disabilitas', angkatan: '38', jadwal: '6 s.d. 13 April 2026', bulan: 4, peserta: 29, lulus: 29, targetTahunan: 30, keterangan: '', sudahEvaluasi: false },
  { id: 'pt-12', satpel: 'pemerintahan_teknis', no: 7, namaPelatihan: 'Pelatihan Sensitivitas Disabilitas', angkatan: '39', jadwal: '16 s.d. 23 April 2026', bulan: 4, peserta: 33, lulus: 33, targetTahunan: 30, keterangan: '', sudahEvaluasi: false },

  { id: 'pt-13', satpel: 'pemerintahan_teknis', no: 8, namaPelatihan: 'Pelatihan Sensitivitas Disabilitas Sektor Pendidikan', angkatan: '40', jadwal: '27 April s.d. 5 Mei 2026', bulan: 4, peserta: 31, lulus: 31, targetTahunan: 30, keterangan: '', sudahEvaluasi: false },
  { id: 'pt-14', satpel: 'pemerintahan_teknis', no: 8, namaPelatihan: 'Pelatihan Sensitivitas Disabilitas Sektor Pendidikan', angkatan: '41', jadwal: '11 s.d. 20 Mei 2026', bulan: 5, peserta: 34, lulus: 34, targetTahunan: 30, keterangan: '', sudahEvaluasi: false },
  { id: 'pt-15', satpel: 'pemerintahan_teknis', no: 8, namaPelatihan: 'Pelatihan Sensitivitas Disabilitas Sektor Pendidikan', angkatan: '42', jadwal: '25 Mei s.d. 4 Juni 2026', bulan: 5, peserta: 30, lulus: 29, targetTahunan: 30, keterangan: '1 peserta tidak lulus', sudahEvaluasi: false },

  { id: 'pt-16', satpel: 'pemerintahan_teknis', no: 9, namaPelatihan: 'Pelatihan Komputer Tingkat Dasar', angkatan: '18', jadwal: '8 s.d. 12 Juni 2026', bulan: 6, peserta: 31, lulus: 31, targetTahunan: 30, keterangan: '', sudahEvaluasi: false },
  { id: 'pt-17', satpel: 'pemerintahan_teknis', no: 9, namaPelatihan: 'Pelatihan Komputer Tingkat Dasar', angkatan: '19', jadwal: '15 s.d. 22 Juni 2026', bulan: 6, peserta: 30, lulus: 29, targetTahunan: 30, keterangan: '1 peserta tidak lulus', sudahEvaluasi: false },
  { id: 'pt-18', satpel: 'pemerintahan_teknis', no: 9, namaPelatihan: 'Pelatihan Komputer Tingkat Dasar', angkatan: '20', jadwal: '29 Juni s.d. 3 Juli 2026', bulan: 6, peserta: 29, lulus: 28, targetTahunan: 30, keterangan: '1 peserta tidak lulus', sudahEvaluasi: false },
  { id: 'pt-19', satpel: 'pemerintahan_teknis', no: 9, namaPelatihan: 'Pelatihan Komputer Tingkat Dasar', angkatan: '21', jadwal: '6 s.d. 10 Juli 2026', bulan: 7, peserta: 29, lulus: 28, targetTahunan: 30, keterangan: '1 peserta tidak lulus', sudahEvaluasi: false },

  { id: 'pt-20', satpel: 'pemerintahan_teknis', no: 10, namaPelatihan: 'Pelatihan Manajemen Bencana Tingkat Dasar', angkatan: '28', jadwal: '9 s.d. 15 Juni 2026', bulan: 6, peserta: 32, lulus: 32, targetTahunan: 30, keterangan: '', sudahEvaluasi: false },

  { id: 'pt-21', satpel: 'pemerintahan_teknis', no: 11, namaPelatihan: 'Pelatihan Manajemen Bencana Jitupasna', angkatan: '7', jadwal: '25 Juni s.d. 1 Juli 2026', bulan: 6, peserta: 31, lulus: 31, targetTahunan: 30, keterangan: '', sudahEvaluasi: false },

  { id: 'pt-22', satpel: 'pemerintahan_teknis', no: 12, namaPelatihan: 'Pelatihan Generative Artificial Intelligence', angkatan: '3', jadwal: '23 s.d. 29 Juni 2026', bulan: 6, peserta: 29, lulus: 29, targetTahunan: 30, keterangan: '', sudahEvaluasi: false },
  { id: 'pt-23', satpel: 'pemerintahan_teknis', no: 12, namaPelatihan: 'Pelatihan Generative Artificial Intelligence', angkatan: '4', jadwal: '2 s.d. 8 Juli 2026', bulan: 7, peserta: 30, lulus: 30, targetTahunan: 30, keterangan: '', sudahEvaluasi: false },

  { id: 'pt-24', satpel: 'pemerintahan_teknis', no: 13, namaPelatihan: 'Pelatihan Rencana Kontingensi', angkatan: '1', jadwal: '17 s.d. 23 Juni 2026', bulan: 6, peserta: 30, lulus: 30, targetTahunan: 30, keterangan: '', sudahEvaluasi: false },

  { id: 'pt-25', satpel: 'pemerintahan_teknis', no: 14, namaPelatihan: 'Pelatihan Tourism Hospitality', angkatan: '3', jadwal: '27 s.d. 31 Juli 2026', bulan: 7, peserta: 33, lulus: 32, targetTahunan: 30, keterangan: 'Mengundurkan diri', sudahEvaluasi: false },
  { id: 'pt-26', satpel: 'pemerintahan_teknis', no: 14, namaPelatihan: 'Pelatihan Tourism Hospitality', angkatan: '4', jadwal: '3 s.d. 7 Agustus 2026', bulan: 8, peserta: 33, lulus: 33, targetTahunan: 30, keterangan: '', sudahEvaluasi: false },

  { id: 'pt-27', satpel: 'pemerintahan_teknis', no: 15, namaPelatihan: 'Pelatihan Pelayanan Publik bagi Pamong', angkatan: '8', jadwal: '28 Juli s.d. 5 Agustus 2026', bulan: 7, peserta: 30, lulus: 29, targetTahunan: 30, keterangan: '1 peserta tidak lulus', sudahEvaluasi: false },
  { id: 'pt-28', satpel: 'pemerintahan_teknis', no: 15, namaPelatihan: 'Pelatihan Pelayanan Publik bagi Pamong', angkatan: '9', jadwal: '6 s.d. 14 Agustus 2026', bulan: 8, peserta: 30, lulus: 30, targetTahunan: 30, keterangan: '', sudahEvaluasi: false },
  { id: 'pt-29', satpel: 'pemerintahan_teknis', no: 15, namaPelatihan: 'Pelatihan Pelayanan Publik bagi Pamong', angkatan: '10', jadwal: '19 s.d. 28 Agustus 2026', bulan: 8, peserta: 30, lulus: 29, targetTahunan: 30, keterangan: '1 peserta tidak lulus', sudahEvaluasi: false },
  { id: 'pt-30', satpel: 'pemerintahan_teknis', no: 15, namaPelatihan: 'Pelatihan Pelayanan Publik bagi Pamong', angkatan: '11', jadwal: '31 Agustus s.d. 8 September 2026', bulan: 8, peserta: 30, lulus: 30, targetTahunan: 30, keterangan: '', sudahEvaluasi: false },
  { id: 'pt-31', satpel: 'pemerintahan_teknis', no: 15, namaPelatihan: 'Pelatihan Pelayanan Publik bagi Pamong', angkatan: '12', jadwal: '9 s.d. 17 September 2026', bulan: 9, peserta: 30, lulus: 29, targetTahunan: 30, keterangan: '1 peserta tidak lulus', sudahEvaluasi: false },

  { id: 'pt-32', satpel: 'pemerintahan_teknis', no: 16, namaPelatihan: 'Pelatihan Coaching dan Mentoring', angkatan: '14', jadwal: '10 s.d. 14 Agustus 2026 (Klasikal); Coaching: 8 dan 10 September 2026 (Zoom)', bulan: 8, peserta: 32, lulus: 32, targetTahunan: 30, keterangan: '', sudahEvaluasi: false },
  { id: 'pt-33', satpel: 'pemerintahan_teknis', no: 16, namaPelatihan: 'Pelatihan Coaching dan Mentoring', angkatan: '15', jadwal: '18 s.d. 24 Agustus 2026 (Klasikal); Coaching: 24 September 2026 (Zoom)', bulan: 8, peserta: 31, lulus: 31, targetTahunan: 30, keterangan: '', sudahEvaluasi: false },
  { id: 'pt-34', satpel: 'pemerintahan_teknis', no: 16, namaPelatihan: 'Pelatihan Coaching dan Mentoring', angkatan: '16', jadwal: '26 Agustus s.d. 1 September 2026 (Klasikal); Coaching: 25 September 2026 (Zoom)', bulan: 8, peserta: 32, lulus: 32, targetTahunan: 30, keterangan: '', sudahEvaluasi: false },

  { id: 'pt-35', satpel: 'pemerintahan_teknis', no: 17, namaPelatihan: 'Pelatihan Pelayanan Publik Tingkat Lanjutan (Penguatan Kepemimpinan Kepamongprajaan)', angkatan: '1', jadwal: '14 s.d. 18 September 2026 (Klasikal); Coaching: 29 September 2026 (Zoom)', bulan: 9, peserta: 30, lulus: 30, targetTahunan: 30, keterangan: '', sudahEvaluasi: false },

  { id: 'pt-36', satpel: 'pemerintahan_teknis', no: 18, namaPelatihan: 'Penyusunan dan Perancangan Peraturan Perundang-Undangan Secara Terintegrasi', angkatan: '1', jadwal: '21 s.d. 28 September 2026 (Klasikal); 5 Okt (Zoom Mentoring I); 9 Okt (Coaching I); 14 Okt (Zoom Coaching II); 19 Okt (Seminar Awal); 22 Okt (Coaching III); 27 Okt (Seminar Akhir)', bulan: 9, peserta: 30, lulus: 30, targetTahunan: 30, keterangan: '', sudahEvaluasi: false },

  { id: 'pt-37', satpel: 'pemerintahan_teknis', no: 19, namaPelatihan: 'Pelatihan Komputer Tingkat Lanjutan', angkatan: '1', jadwal: '23 s.d. 29 September 2026', bulan: 9, peserta: 30, lulus: 27, targetTahunan: 30, keterangan: '3 peserta tidak lulus', sudahEvaluasi: false },
  { id: 'pt-38', satpel: 'pemerintahan_teknis', no: 19, namaPelatihan: 'Pelatihan Komputer Tingkat Lanjutan', angkatan: '2', jadwal: '26 s.d. 30 Oktober 2026', bulan: 10, peserta: 31, lulus: 29, targetTahunan: 30, keterangan: '2 peserta tidak lulus', sudahEvaluasi: false },

  { id: 'pt-39', satpel: 'pemerintahan_teknis', no: 20, namaPelatihan: 'Pelatihan Penyusunan Analisis Jabatan dan Analisis Beban Kerja', angkatan: '1', jadwal: '13 s.d. 17 Juli 2026', bulan: 7, peserta: 30, lulus: 30, targetTahunan: 30, keterangan: '', sudahEvaluasi: false },

  { id: 'pt-40', satpel: 'pemerintahan_teknis', no: 21, namaPelatihan: 'Pelatihan Manajemen Perubahan dan Inovasi', angkatan: '1', jadwal: '8 s.d. 10 Juli dan 22 s.d. 23 Juli 2026', bulan: 7, peserta: 30, lulus: 27, targetTahunan: 30, keterangan: '3 peserta tidak lulus', sudahEvaluasi: false },

  { id: 'pt-41', satpel: 'pemerintahan_teknis', no: 22, namaPelatihan: 'Bimbingan Teknis Manajemen Konflik', angkatan: '1', jadwal: '21 s.d. 22 Juli 2026', bulan: 7, peserta: 32, lulus: 32, targetTahunan: 30, keterangan: '', sudahEvaluasi: false },

  { id: 'pt-42', satpel: 'pemerintahan_teknis', no: 23, namaPelatihan: 'Pelatihan Manajemen Pengelolaan Keuangan BLUD', angkatan: '45', jadwal: '19 s.d. 23 Oktober 2026', bulan: 10, peserta: 31, lulus: 31, targetTahunan: 30, keterangan: '', sudahEvaluasi: false },

  { id: 'pt-43', satpel: 'pemerintahan_teknis', no: 24, namaPelatihan: 'Pelatihan Bangunan Gedung Hijau (Tahap Pemanfaatan dan Pelaksanaan Konstruksi) (Corpu)', angkatan: '3', jadwal: '9 s.d. 16 Juli 2026', bulan: 7, peserta: 27, lulus: 27, targetTahunan: 30, keterangan: '', sudahEvaluasi: false },

  { id: 'pt-44', satpel: 'pemerintahan_teknis', no: 25, namaPelatihan: 'Pelatihan Penerapan Standar Pelayanan Minimal', angkatan: '1', jadwal: '1 s.d. 7 Oktober 2026 (Klasikal); 21 Okt Coaching I; 28 Okt Coaching II; 4 Nov Seminar Awal; 12 Nov Coaching III; 17 Nov Seminar Akhir', bulan: 10, peserta: 30, lulus: 28, targetTahunan: 30, keterangan: '2 peserta tidak lulus', sudahEvaluasi: false },

  { id: 'pt-45', satpel: 'pemerintahan_teknis', no: 26, namaPelatihan: 'Pelatihan Manajemen Pengembangan Sumber Daya Manusia', angkatan: '1', jadwal: '9 s.d. 16 Oktober 2026 (Klasikal); 20 Okt (Zoom Meeting); 23 Okt (Presentasi Hasil Penyusunan ICP Reflektif)', bulan: 10, peserta: 30, lulus: 30, targetTahunan: 30, keterangan: '', sudahEvaluasi: false },
  { id: 'pt-46', satpel: 'pemerintahan_teknis', no: 26, namaPelatihan: 'Pelatihan Manajemen Pengembangan Sumber Daya Manusia', angkatan: '2', jadwal: '9 s.d. 16 Oktober 2026 (Klasikal); 20 Okt (Zoom Meeting); 23 Okt (Presentasi Hasil Penyusunan ICP Reflektif)', bulan: 10, peserta: 32, lulus: 32, targetTahunan: 30, keterangan: '', sudahEvaluasi: false },

  { id: 'pt-47', satpel: 'pemerintahan_teknis', no: 27, namaPelatihan: 'Pelatihan Statistik Sektoral', angkatan: '3', jadwal: '23 s.d. 27 November 2026', bulan: 11, peserta: 31, lulus: 31, targetTahunan: 30, keterangan: '', sudahEvaluasi: false },

  // =========================================================================
  // SATPEL 2: SOSIAL KULTURAL (27 Pelatihan, 49 Angkatan, 1.488 Peserta)
  // =========================================================================
  { id: 'sk-01', satpel: 'sosial_kultural', no: 1, namaPelatihan: 'Pelatihan Bendahara Penerimaan', angkatan: '23', jadwal: '2 s.d. 12 Februari 2026', bulan: 2, peserta: 30, lulus: 30, targetTahunan: 30, keterangan: '', sudahEvaluasi: false },
  { id: 'sk-02', satpel: 'sosial_kultural', no: 1, namaPelatihan: 'Pelatihan Bendahara Penerimaan', angkatan: '24', jadwal: '9 s.d. 23 Februari 2026', bulan: 2, peserta: 30, lulus: 30, targetTahunan: 30, keterangan: '', sudahEvaluasi: false },

  { id: 'sk-03', satpel: 'sosial_kultural', no: 2, namaPelatihan: 'Pelatihan Bendahara Pengeluaran', angkatan: '68', jadwal: '4 s.d. 19 Februari 2026', bulan: 2, peserta: 30, lulus: 30, targetTahunan: 30, keterangan: '', sudahEvaluasi: false },
  { id: 'sk-04', satpel: 'sosial_kultural', no: 2, namaPelatihan: 'Pelatihan Bendahara Pengeluaran', angkatan: '69', jadwal: '10 s.d. 25 Februari 2026', bulan: 2, peserta: 30, lulus: 30, targetTahunan: 30, keterangan: '', sudahEvaluasi: false },
  { id: 'sk-05', satpel: 'sosial_kultural', no: 2, namaPelatihan: 'Pelatihan Bendahara Pengeluaran', angkatan: '70', jadwal: '18 Februari s.d. 2 Maret 2026', bulan: 2, peserta: 30, lulus: 28, targetTahunan: 30, keterangan: '2 peserta tidak lulus', sudahEvaluasi: false },
  { id: 'sk-06', satpel: 'sosial_kultural', no: 2, namaPelatihan: 'Pelatihan Bendahara Pengeluaran', angkatan: '71', jadwal: '20 Februari s.d. 4 Maret 2026', bulan: 2, peserta: 30, lulus: 30, targetTahunan: 30, keterangan: '', sudahEvaluasi: false },
  { id: 'sk-07', satpel: 'sosial_kultural', no: 2, namaPelatihan: 'Pelatihan Bendahara Pengeluaran', angkatan: '72', jadwal: '1 s.d. 15 April 2026', bulan: 4, peserta: 32, lulus: 32, targetTahunan: 30, keterangan: '', sudahEvaluasi: false },

  { id: 'sk-08', satpel: 'sosial_kultural', no: 3, namaPelatihan: 'Pelatihan Pengelolaan Barang Daerah', angkatan: '69', jadwal: '3 Februari s.d. 10 Maret 2026', bulan: 2, peserta: 30, lulus: 30, targetTahunan: 30, keterangan: '', sudahEvaluasi: false },
  { id: 'sk-09', satpel: 'sosial_kultural', no: 3, namaPelatihan: 'Pelatihan Pengelolaan Barang Daerah', angkatan: '70', jadwal: '9 Februari s.d. 16 Maret 2026', bulan: 2, peserta: 30, lulus: 30, targetTahunan: 30, keterangan: '', sudahEvaluasi: false },
  { id: 'sk-10', satpel: 'sosial_kultural', no: 3, namaPelatihan: 'Pelatihan Pengelolaan Barang Daerah', angkatan: '71', jadwal: '30 Maret s.d. 30 April 2026', bulan: 3, peserta: 30, lulus: 30, targetTahunan: 30, keterangan: '', sudahEvaluasi: false },

  { id: 'sk-11', satpel: 'sosial_kultural', no: 4, namaPelatihan: 'Pelatihan Bahasa Arab', angkatan: '2', jadwal: '6 s.d. 10 April 2026', bulan: 4, peserta: 32, lulus: 32, targetTahunan: 30, keterangan: '', sudahEvaluasi: false },

  { id: 'sk-12', satpel: 'sosial_kultural', no: 5, namaPelatihan: 'Bimbingan Teknis Pengelolaan Aset', angkatan: '18', jadwal: '21 s.d. 22 April 2026', bulan: 4, peserta: 30, lulus: 30, targetTahunan: 30, keterangan: '', sudahEvaluasi: false },
  { id: 'sk-13', satpel: 'sosial_kultural', no: 5, namaPelatihan: 'Bimbingan Teknis Pengelolaan Aset', angkatan: '19', jadwal: '6 s.d. 7 Mei 2026', bulan: 5, peserta: 30, lulus: 30, targetTahunan: 30, keterangan: '', sudahEvaluasi: false },

  { id: 'sk-14', satpel: 'sosial_kultural', no: 6, namaPelatihan: 'Pelatihan Manajemen Risiko', angkatan: '8', jadwal: '18 s.d. 22 Mei 2026', bulan: 5, peserta: 30, lulus: 30, targetTahunan: 30, keterangan: '', sudahEvaluasi: false },
  { id: 'sk-15', satpel: 'sosial_kultural', no: 6, namaPelatihan: 'Pelatihan Manajemen Risiko', angkatan: '9', jadwal: '29 Juni s.d. 3 Juli 2026', bulan: 6, peserta: 32, lulus: 32, targetTahunan: 30, keterangan: '', sudahEvaluasi: false },
  { id: 'sk-16', satpel: 'sosial_kultural', no: 6, namaPelatihan: 'Pelatihan Manajemen Risiko', angkatan: '10', jadwal: '20 s.d. 24 Juli 2026', bulan: 7, peserta: 31, lulus: 31, targetTahunan: 30, keterangan: '', sudahEvaluasi: false },

  { id: 'sk-17', satpel: 'sosial_kultural', no: 7, namaPelatihan: 'Pelatihan Pembangunan Berkelanjutan', angkatan: '8', jadwal: '7 s.d. 13 Mei 2026', bulan: 5, peserta: 30, lulus: 30, targetTahunan: 30, keterangan: '', sudahEvaluasi: false },

  { id: 'sk-18', satpel: 'sosial_kultural', no: 8, namaPelatihan: 'Pelatihan Bahasa Korea', angkatan: '5', jadwal: '19 s.d. 25 Mei 2026', bulan: 5, peserta: 32, lulus: 32, targetTahunan: 30, keterangan: '', sudahEvaluasi: false },

  { id: 'sk-19', satpel: 'sosial_kultural', no: 9, namaPelatihan: 'Pelatihan Bahasa Mandarin Tingkat Dasar 2', angkatan: '1', jadwal: '2 s.d. 9 Juni 2026', bulan: 6, peserta: 30, lulus: 27, targetTahunan: 30, keterangan: '3 peserta tidak lulus', sudahEvaluasi: false },

  { id: 'sk-20', satpel: 'sosial_kultural', no: 10, namaPelatihan: 'Pelatihan Manajemen Stres Tingkat Dasar', angkatan: '16', jadwal: '3 s.d. 5 Juni 2026', bulan: 6, peserta: 29, lulus: 29, targetTahunan: 30, keterangan: '', sudahEvaluasi: false },
  { id: 'sk-21', satpel: 'sosial_kultural', no: 10, namaPelatihan: 'Pelatihan Manajemen Stres Tingkat Dasar', angkatan: '17', jadwal: '17 s.d. 19 Juni 2026', bulan: 6, peserta: 32, lulus: 32, targetTahunan: 30, keterangan: '', sudahEvaluasi: false },
  { id: 'sk-22', satpel: 'sosial_kultural', no: 10, namaPelatihan: 'Pelatihan Manajemen Stres Tingkat Dasar', angkatan: '18', jadwal: '8 s.d. 10 Juli 2026', bulan: 7, peserta: 31, lulus: 31, targetTahunan: 30, keterangan: '', sudahEvaluasi: false },

  { id: 'sk-23', satpel: 'sosial_kultural', no: 11, namaPelatihan: 'Pelatihan Manajemen Stres Tingkat Lanjutan', angkatan: '3', jadwal: '15 s.d. 17 Juli 2026', bulan: 7, peserta: 28, lulus: 27, targetTahunan: 30, keterangan: '1 peserta tidak lulus', sudahEvaluasi: false },
  { id: 'sk-24', satpel: 'sosial_kultural', no: 11, namaPelatihan: 'Pelatihan Manajemen Stres Tingkat Lanjutan', angkatan: '4', jadwal: '27 s.d. 29 Juli 2026', bulan: 7, peserta: 31, lulus: 31, targetTahunan: 30, keterangan: '', sudahEvaluasi: false },

  { id: 'sk-25', satpel: 'sosial_kultural', no: 12, namaPelatihan: 'Pelatihan Penatausahaan Keuangan Perangkat Daerah/Unit Kerja Perangkat Daerah', angkatan: '37', jadwal: '8 s.d. 12 Juni 2026', bulan: 6, peserta: 31, lulus: 30, targetTahunan: 30, keterangan: 'Tidak memenuhi kualifikasi penilaian', sudahEvaluasi: false },
  { id: 'sk-26', satpel: 'sosial_kultural', no: 12, namaPelatihan: 'Pelatihan Penatausahaan Keuangan Perangkat Daerah/Unit Kerja Perangkat Daerah', angkatan: '38', jadwal: '7 s.d. 11 September 2026', bulan: 9, peserta: 31, lulus: 30, targetTahunan: 30, keterangan: 'Tidak memenuhi kualifikasi penilaian', sudahEvaluasi: false },

  { id: 'sk-27', satpel: 'sosial_kultural', no: 13, namaPelatihan: 'Pelatihan Bahasa Jepang Tingkat Dasar', angkatan: '5', jadwal: '19 s.d. 26 Juni 2026', bulan: 6, peserta: 31, lulus: 31, targetTahunan: 30, keterangan: '', sudahEvaluasi: false },

  { id: 'sk-28', satpel: 'sosial_kultural', no: 14, namaPelatihan: 'Pelatihan Bahasa Inggris untuk Presentasi', angkatan: '4', jadwal: '6 s.d. 14 Juli 2026', bulan: 7, peserta: 29, lulus: 29, targetTahunan: 30, keterangan: '', sudahEvaluasi: false },
  { id: 'sk-29', satpel: 'sosial_kultural', no: 14, namaPelatihan: 'Pelatihan Bahasa Inggris untuk Presentasi', angkatan: '5', jadwal: '7 s.d. 15 September 2026', bulan: 9, peserta: 30, lulus: 30, targetTahunan: 30, keterangan: '', sudahEvaluasi: false },

  { id: 'sk-30', satpel: 'sosial_kultural', no: 15, namaPelatihan: 'Pelatihan Bahasa Prancis Tingkat Dasar', angkatan: '4', jadwal: '30 Juli s.d. 8 Agustus 2026', bulan: 7, peserta: 30, lulus: 30, targetTahunan: 30, keterangan: '', sudahEvaluasi: false },

  { id: 'sk-31', satpel: 'sosial_kultural', no: 16, namaPelatihan: 'Pelatihan Manajemen Strategis', angkatan: '16', jadwal: '10 s.d. 24 Agustus 2026', bulan: 8, peserta: 32, lulus: 30, targetTahunan: 30, keterangan: 'Tidak mengikuti Ujian Akhir', sudahEvaluasi: false },
  { id: 'sk-32', satpel: 'sosial_kultural', no: 16, namaPelatihan: 'Pelatihan Manajemen Strategis', angkatan: '17', jadwal: '19 s.d. 23 Oktober 2026', bulan: 10, peserta: 29, lulus: 29, targetTahunan: 30, keterangan: '', sudahEvaluasi: false },

  { id: 'sk-33', satpel: 'sosial_kultural', no: 17, namaPelatihan: 'Pelatihan Sistem Pengendalian Intern Pemerintah (SPIP)', angkatan: '35', jadwal: '7 s.d. 11 September 2026', bulan: 9, peserta: 30, lulus: 30, targetTahunan: 30, keterangan: '', sudahEvaluasi: false },
  { id: 'sk-34', satpel: 'sosial_kultural', no: 17, namaPelatihan: 'Pelatihan Sistem Pengendalian Intern Pemerintah (SPIP)', angkatan: '36', jadwal: '21 s.d. 25 September 2026', bulan: 9, peserta: 32, lulus: 32, targetTahunan: 30, keterangan: '', sudahEvaluasi: false },

  { id: 'sk-35', satpel: 'sosial_kultural', no: 18, namaPelatihan: 'Pelatihan Manajemen Perencanaan Pembangunan Daerah', angkatan: '10', jadwal: '28 September s.d. 6 Oktober 2026', bulan: 9, peserta: 29, lulus: 29, targetTahunan: 30, keterangan: '', sudahEvaluasi: false },

  { id: 'sk-36', satpel: 'sosial_kultural', no: 19, namaPelatihan: 'Pelatihan Penyusunan Laporan Keuangan Daerah', angkatan: '8', jadwal: '28 September s.d. 6 Oktober 2026', bulan: 9, peserta: 31, lulus: 29, targetTahunan: 30, keterangan: '2 peserta tidak lulus', sudahEvaluasi: false },
  { id: 'sk-37', satpel: 'sosial_kultural', no: 19, namaPelatihan: 'Pelatihan Penyusunan Laporan Keuangan Daerah', angkatan: '9', jadwal: '19 s.d. 27 Oktober 2026', bulan: 10, peserta: 30, lulus: 29, targetTahunan: 30, keterangan: '1 peserta tidak lulus', sudahEvaluasi: false },

  { id: 'sk-38', satpel: 'sosial_kultural', no: 20, namaPelatihan: 'Pelatihan Bekerja Penuh Makna', angkatan: '17', jadwal: '6 s.d. 8 Oktober 2026', bulan: 10, peserta: 32, lulus: 32, targetTahunan: 30, keterangan: '', sudahEvaluasi: false },
  { id: 'sk-39', satpel: 'sosial_kultural', no: 20, namaPelatihan: 'Pelatihan Bekerja Penuh Makna', angkatan: '18', jadwal: '2 s.d. 4 November 2026', bulan: 11, peserta: 30, lulus: 30, targetTahunan: 30, keterangan: '', sudahEvaluasi: false },
  { id: 'sk-40', satpel: 'sosial_kultural', no: 20, namaPelatihan: 'Pelatihan Bekerja Penuh Makna', angkatan: '19', jadwal: '11 s.d. 13 November 2026', bulan: 11, peserta: 31, lulus: 31, targetTahunan: 30, keterangan: '', sudahEvaluasi: false },
  { id: 'sk-41', satpel: 'sosial_kultural', no: 20, namaPelatihan: 'Pelatihan Bekerja Penuh Makna', angkatan: '20', jadwal: '16 s.d. 18 November 2026', bulan: 11, peserta: 31, lulus: 31, targetTahunan: 30, keterangan: '', sudahEvaluasi: false },

  { id: 'sk-42', satpel: 'sosial_kultural', no: 21, namaPelatihan: 'Pelatihan Laporan Akuntabilitas Kinerja Instansi Pemerintah', angkatan: '1', jadwal: '3 s.d. 4 November 2026', bulan: 11, peserta: 27, lulus: 27, targetTahunan: 30, keterangan: '', sudahEvaluasi: false },
  { id: 'sk-43', satpel: 'sosial_kultural', no: 21, namaPelatihan: 'Pelatihan Laporan Akuntabilitas Kinerja Instansi Pemerintah', angkatan: '2', jadwal: '5 s.d. 6 November 2026', bulan: 11, peserta: 31, lulus: 31, targetTahunan: 30, keterangan: '', sudahEvaluasi: false },

  { id: 'sk-44', satpel: 'sosial_kultural', no: 22, namaPelatihan: 'Pelatihan Manajemen Proyek', angkatan: '1', jadwal: '19 November s.d. 4 Desember 2026', bulan: 11, peserta: 27, lulus: 27, targetTahunan: 30, keterangan: '', sudahEvaluasi: false },

  { id: 'sk-45', satpel: 'sosial_kultural', no: 23, namaPelatihan: 'Pelatihan Sosial Kultural Jenjang 1', angkatan: '4', jadwal: '16 s.d. 27 November 2026', bulan: 11, peserta: 29, lulus: 29, targetTahunan: 30, keterangan: '', sudahEvaluasi: false },

  { id: 'sk-46', satpel: 'sosial_kultural', no: 24, namaPelatihan: 'Pelatihan Sosial Kultural Jenjang 2', angkatan: '1', jadwal: '23 November s.d. 7 Desember 2026', bulan: 11, peserta: 30, lulus: 30, targetTahunan: 30, keterangan: '', sudahEvaluasi: false },

  { id: 'sk-47', satpel: 'sosial_kultural', no: 25, namaPelatihan: 'Pelatihan Pembinaan Ideologi Pancasila', angkatan: '3', jadwal: '21 s.d. 25 September 2026', bulan: 9, peserta: 33, lulus: 33, targetTahunan: 30, keterangan: '', sudahEvaluasi: false },

  { id: 'sk-48', satpel: 'sosial_kultural', no: 26, namaPelatihan: 'Pelatihan Professional Development', angkatan: '2', jadwal: '14 s.d. 18 September 2026', bulan: 9, peserta: 30, lulus: 30, targetTahunan: 30, keterangan: '', sudahEvaluasi: false },

  { id: 'sk-49', satpel: 'sosial_kultural', no: 27, namaPelatihan: 'Pelatihan Global Mindset', angkatan: '1', jadwal: '30 November s.d. 11 Desember 2026', bulan: 11, peserta: 32, lulus: 32, targetTahunan: 30, keterangan: '', sudahEvaluasi: false },
];

// Wadah data awal untuk Tahun 2027 (kosong — siap diisi melalui form web atau Import CSV/JSON)
window.INITIAL_TRAINING_DATA_2027 = [];

window.INITIAL_TRAINING_DATA_BY_YEAR = {
  2026: window.INITIAL_TRAINING_DATA,
  2027: window.INITIAL_TRAINING_DATA_2027,
};
