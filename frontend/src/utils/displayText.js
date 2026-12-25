/**
 * Utility terpusat untuk merapikan teks mentah dari backend (enum SNAKE_CASE,
 * kode klaster, simbol #, istilah teknis internal, dan nama wilayah kapital semua)
 * menjadi bahasa Indonesia yang jelas dan rapi untuk pengguna pemerintahan.
 * Tidak mengubah payload atau logika backend.
 */

const PRESERVE_UPPER = new Set([
  'SD',
  'SMP',
  'SMA',
  'SMK',
  'PAUD',
  'TK',
  'MI',
  'MTS',
  'MA',
  'OPD',
  'BPS',
  'BKKBN',
  'PKH',
  'PBI',
  'JKN',
  'BPJS',
  'ASN',
  'NIK',
  'KK',
  'RT',
  'RW',
  'UMKM',
  'IKM',
  'SPBE',
  'SITUAH',
  'TOPSIS',
  'BANSOS',
  'PDF',
  'CSV',
  'XLSX',
  'NPSN',
  'ID',
  'ANC6',
  'IDL',
  'AI',
  'ML',
  'GIS',
  'PCA',
  'ARI',
  'DBI',
  'MAE',
  'RMSE',
  'R2',
  'KTP',
  'SIM',
  'NIP',
  'STDI',
  'SK',
  'SDN',
  'SMPN',
  'SMAN',
  'SMKN',
  'SDS',
  'SMPS',
  'SMAS',
  'SMKS',
  'MTSN',
  'MIN',
  'MAN',
  'TKN',
  'RSUD',
  'UPT',
  'UPTD',
  'DPRD',
  'KPK',
  'BPK',
  'UMK',
  'PDRB',
  'IPM',
  'UHH',
  'HLS',
  'RLS',
  'TPK',
  'TPT',
  'TPAK',
  'LPMK',
  'KUB',
  'PBI-JK',
  'II',
  'III',
  'IV',
  'VI',
  'VII',
  'VIII',
  'IX',
  'X',
])

const ENUM_LABELS = {
  USULAN_BELUM_DIVALIDASI_INSTANSI: 'Menunggu validasi instansi',
  BELUM_DIVALIDASI_INSTANSI: 'Menunggu validasi instansi',
  USULAN_PROGRAM: 'Usulan program',
  SIMULASI_TEKNIS: 'Simulasi teknis',
  ANALITIS_BERSYARAT: 'Perlu verifikasi instansi',
  DATA_TERVALIDASI: 'Data tervalidasi',
  TERVALIDASI: 'Tervalidasi',
  BOBOT_SETARA: 'Bobot Setara',
  FOKUS_PENDIDIKAN: 'Fokus Pendidikan',
  FOKUS_KESEHATAN: 'Fokus Kesehatan',
  FOKUS_EKONOMI: 'Fokus Ekonomi',
  FOKUS_SOSIAL: 'Fokus Sosial',
  SANGAT_MENONJOL: 'Sangat menonjol',
  MENONJOL: 'Menonjol',
  PERLU_PERHATIAN: 'Perlu perhatian',
  PERLU_DITINJAU: 'Perlu ditinjau',
  MONITORING: 'Pemantauan',
  NORMAL: 'Normal',
  LAG_PLUS_MEAN_DELTA: 'Tahun sebelumnya + rata-rata perubahan',
  LAG_ONLY_ZERO_DELTA: 'Tahun sebelumnya (tetap)',
  LAG_PLUS_DELTA: 'Tahun sebelumnya + estimasi perubahan',
  SITUAH_RULE_ENGINE_TOPSIS: 'Analisis prioritas SITUAH',
  RULE_BASED_ENGINE_P6: 'Evaluasi indikator prioritas',
  RULE_ENGINE: 'Aturan prioritas SITUAH',
  TOPSIS_BOBOT_SETARA: 'Skenario Bobot Setara',
  KMEANS_PROFILING: 'Pengelompokan wilayah',
  INSIGHT_KMEANS_SEKTORAL: 'Ringkasan analisis sektoral',
  INSIGHT_OTOMATIS: 'Ringkasan analisis otomatis',
  OUTLIER_DETECTION: 'Deteksi indikator ekstrem',
  ZSCORE_OUTLIER: 'Indikator ekstrem',
  DATA_SIMULASI: 'Data simulasi',
  BELUM_DITINDAKLANJUTI: 'Belum ditindaklanjuti',
  SEDANG_DIPROSES: 'Sedang diproses',
  SELESAI: 'Selesai',
  DITUNDA: 'Ditunda',
  GAGAL: 'Gagal',
  BERHASIL: 'Berhasil',
  AKTIF: 'Aktif',
  NONAKTIF: 'Nonaktif',
  TIDAK_AKTIF: 'Tidak aktif',
  TERSEDIA: 'Tersedia',
  TIDAK_TERSEDIA: 'Tidak tersedia',
  BELUM_TERSEDIA: 'Belum tersedia',
  D_RESIDUAL: 'Pengelompokan wilayah',
  LAG_ONLY: 'Tahun sebelumnya (tetap)',
  MEAN_DELTA: 'Rata-rata perubahan',
  PENDIDIKAN_SD_SMP: 'Sarana pendidikan SD–SMP',
  TENAGA_KERJA: 'Tenaga kerja',
  KEMISKINAN: 'Kemiskinan',
  KESEHATAN: 'Kesehatan',
  PENDIDIKAN: 'Pendidikan',
  EKONOMI: 'Ekonomi',
  SOSIAL: 'Sosial',
  KEPENDUDUKAN: 'Kependudukan',
  INFRASTRUKTUR: 'Infrastruktur',
  PENDIDIKAN_GAP: 'Kesenjangan sarana pendidikan',
  OUTLIER_KECAMATAN: 'Anomali tingkat kecamatan',
  OUTLIER_KELURAHAN: 'Anomali tingkat kelurahan',
  C01: 'Klaster 1',
  C1: 'Klaster 1',
  C02: 'Klaster 2',
  C2: 'Klaster 2',
  'C01/C1': 'Klaster 1',
  'C02/C2': 'Klaster 2',
}

const SKENARIO_WEIGHT_NOTES = {
  BOBOT_SETARA: '25% tiap sektor',
  FOKUS_PENDIDIKAN: 'prioritas 40%',
  FOKUS_KESEHATAN: 'prioritas 40%',
  FOKUS_EKONOMI: 'prioritas 40%',
  FOKUS_SOSIAL: 'prioritas 40%',
}

const KNOWN_KECAMATAN_WORDS = new Set([
  'DUMAI',
  'BUKIT',
  'MEDANG',
  'SUNGAI',
  'KOTA',
  'BARAT',
  'TIMUR',
  'SELATAN',
  'UTARA',
  'KAPUR',
  'BATREM',
  'KAMPAI',
  'SEMBILAN',
  'BUMI',
  'AYU',
  'BATU',
  'TERITIP',
  'PANGKALAN',
  'SESAI',
  'PURNAMA',
  'JAYAMUKTI',
  'JAYA',
  'MUKTI',
  'DATUK',
  'RATU',
  'SIMA',
  'TELUK',
  'BINJAI',
  'MAKMUR',
  'BULUH',
  'KASAP',
  'BINTAN',
  'RIMBA',
  'SEKAMPUNG',
  'LAKSAMANA',
  'TANJUNG',
  'PALAS',
  'PENYEMBAL',
  'MUNDAM',
  'GUNTUNG',
  'PELINTUNG',
  'BANGSAL',
  'ACEH',
  'LUBUK',
  'GAUNG',
  'BASILAM',
  'BARU',
  'KAMPUNG',
  'BAGAN',
  'BESAR',
  'KELADI',
  'NENAS',
  'TIMAH',
  'GURUN',
  'PANJANG',
  'MEKAR',
  'SARI',
  'SIMPANG',
  'TETAP',
  'DARUL',
  'ICHSAN',
  'SUKAJADI',
  'KAYU',
  'GENIOT',
])

const NON_REGION_UPPER_PHRASES = new Set([
  'KOTA DUMAI', // ditangani khusus ke "Kota Dumai"
])

function titleCaseWord(word) {
  if (!word) return word
  // Pertahankan tanda baca luar (mis. "(BUMI" atau "AYU),")
  const match = word.match(/^([^A-Za-z0-9]*)([A-Za-z0-9'-]+)([^A-Za-z0-9]*)$/)
  if (!match) return word
  const [, pre, core, post] = match
  const upper = core.toUpperCase()
  if (PRESERVE_UPPER.has(upper)) return `${pre}${upper}${post}`
  if (/^[A-Z0-9-]+$/.test(core) && /\d/.test(core)) return word
  return `${pre}${core.charAt(0).toUpperCase()}${core.slice(1).toLowerCase()}${post}`
}

/**
 * Mengubah nama wilayah kapital semua (mis. "BUMI AYU", "PURNAMA") menjadi Title Case.
 */
export function toTitleCaseRegion(value) {
  if (value === null || value === undefined) return ''
  const raw = String(value).trim()
  if (!raw) return ''
  if (raw !== raw.toUpperCase() || !/[A-Z]{2,}/.test(raw)) return raw
  return raw
    .split(/(\s+|[-/])/)
    .map((part) => (/^\s+$|^[-/]$/.test(part) ? part : titleCaseWord(part)))
    .join('')
}

/**
 * Mengubah kode klaster (C01, C1, C01/C1, C02, C2, C02/C2) menjadi label ramah pengguna.
 */
export function formatClusterLabel(value) {
  const raw = String(value ?? '').trim()
  if (!raw) return '-'
  const upper = raw.toUpperCase().replace(/\s+/g, '')
  if (upper === 'C01' || upper === 'C1' || upper === 'C01/C1' || upper === 'CLUSTERC01(C1)') {
    return 'Klaster 1'
  }
  if (upper === 'C02' || upper === 'C2' || upper === 'C02/C2' || upper === 'CLUSTERC02(C2)') {
    return 'Klaster 2'
  }
  return raw
}

/**
 * Mengubah kode skenario pembobotan (BOBOT_SETARA, FOKUS_*) menjadi label rapi.
 */
export function formatSkenarioLabel(value, { withWeight = false } = {}) {
  const raw = String(value ?? '').trim()
  if (!raw) return '-'
  const upper = raw.toUpperCase()
  const base =
    ENUM_LABELS[upper] ||
    (upper.startsWith('FOKUS_')
      ? `Fokus ${upper
          .slice(6)
          .split('_')
          .map(titleCaseWord)
          .join(' ')}`
      : formatEnumLabel(raw))
  if (withWeight && SKENARIO_WEIGHT_NOTES[upper]) {
    return `${base} (${SKENARIO_WEIGHT_NOTES[upper]})`
  }
  return base
}

/**
 * Mengubah enum SNAKE_CASE atau kode status backend menjadi bahasa Indonesia natural.
 */
export function formatEnumLabel(value) {
  if (value === null || value === undefined) return ''
  const raw = String(value).trim()
  if (!raw) return ''
  const upper = raw.toUpperCase()
  if (ENUM_LABELS[upper]) return ENUM_LABELS[upper]

  // Fallback untuk awalan OUTLIER_ atau format SNAKE_CASE murni (minimal satu underscore)
  if (/^OUTLIER_[A-Z0-9_]+$/.test(upper)) {
    const rest = upper
      .slice(8)
      .split('_')
      .map((w) => (PRESERVE_UPPER.has(w) ? w : w.toLowerCase()))
      .join(' ')
    return `Anomali ${rest}`
  }

  if (/^[A-Z0-9]+(?:_[A-Z0-9]+)+$/.test(raw)) {
    const words = raw.split('_').map((w, idx) => {
      if (PRESERVE_UPPER.has(w)) return w
      const lower = w.toLowerCase()
      return idx === 0 ? lower.charAt(0).toUpperCase() + lower.slice(1) : lower
    })
    return words.join(' ')
  }

  return raw
}

/**
 * Meringkas string model panjang seperti
 * "SITUAH v1.1.0 (KMeans + Profiling + Rule-Based + TOPSIS BOBOT_SETARA)"
 * menjadi badge singkat yang tenang.
 */
export function formatModelBadge(value) {
  const raw = String(value ?? '').trim()
  if (!raw) return 'Metode SITUAH'

  const skenarioMatch = raw.match(/\b(BOBOT_SETARA|FOKUS_[A-Z_]+)\b/i)
  if (skenarioMatch) {
    return `Skenario ${formatSkenarioLabel(skenarioMatch[1])}`
  }
  if (/D_RESIDUAL/i.test(raw)) return 'Pengelompokan Wilayah'
  if (/K-?MEANS|CLUSTERING|PROFILING/i.test(raw) && !/SITUAH/i.test(raw)) {
    return 'Pengelompokan Wilayah'
  }
  if (/SITUAH|RULE[- ]BASED|PCA/i.test(raw)) return 'Metode SITUAH'
  return formatEnumLabel(raw)
}

/**
 * Memformat field `confidence` yang dari backend dapat berupa angka (skor)
 * atau enum status teks (SIMULASI_TEKNIS / ANALITIS_BERSYARAT).
 */
export function formatConfidenceDisplay(value) {
  if (value === null || value === undefined || value === '') return null
  const raw = String(value).trim()
  if (!raw) return null

  const numeric = Number(raw.replace(',', '.'))
  if (Number.isFinite(numeric) && /^[0-9]+(?:[.,][0-9]+)?$/.test(raw)) {
    return {
      isScore: true,
      label: 'Skor',
      value: numeric.toLocaleString('id-ID', { maximumFractionDigits: 2 }),
    }
  }

  const rankMatch = raw.match(/^(?:TOPSIS\s*)?#(\d+)(?:\s*\(([0-9.,]+)\))?$/i)
  if (rankMatch) {
    let scoreText = ''
    if (rankMatch[2]) {
      const normalized = rankMatch[2].replace(',', '.')
      const num = Number(normalized)
      if (Number.isFinite(num)) {
        const decimals = (normalized.split('.')[1] || '').length
        const fracDigits = Math.min(3, Math.max(decimals, 2))
        scoreText = num.toLocaleString('id-ID', {
          minimumFractionDigits: fracDigits,
          maximumFractionDigits: fracDigits,
        })
      } else {
        scoreText = rankMatch[2].replace('.', ',')
      }
    }
    return {
      isScore: false,
      isRank: true,
      label: 'Peringkat',
      value: scoreText ? `Peringkat ${rankMatch[1]} · ${scoreText}` : `Peringkat ${rankMatch[1]}`,
    }
  }

  return {
    isScore: false,
    isRank: false,
    label: 'Status',
    value: formatEnumLabel(raw),
  }
}

/**
 * Membersihkan prosa mentah dari backend tanpa mengubah fakta maupun angka:
 * - menghapus referensi internal file model ("5 PKL")
 * - mengubah enum SNAKE_CASE, kode klaster (C01/C1), simbol #, dan TOPSIS=0,671
 * - merapikan nama kelurahan/kecamatan kapital semua menjadi Title Case
 */
export function humanizeText(value) {
  if (value === null || value === undefined) return ''
  let text = String(value)
  if (!text.trim()) return ''

  // 1. Bersihkan nama model & referensi teknis internal (.pkl, skenario mentah, header ID/Rule)
  text = text.replace(
    /ID Rekomendasi:\s*[A-Za-z0-9_-]+\s*\|\s*Rule:\s*([A-Za-z0-9_-]+)(?:\s*\(([^)]+)\))?/gi,
    (_, _rule, status) =>
      status ? `Status: ${formatEnumLabel(status)}` : ''
  )
  text = text.replace(/\bID\s+Temuan:\s*[A-Za-z0-9_-]+(?:\s*\([^)]*\))?\s*[·|-]?\s*/gi, '')
  text = text.replace(/\bRule:\s*[A-Za-z0-9_-]+\s*/gi, '')
  text = text.replace(
    /SITUAH\s+Engine\s*\(\s*\d+\s*PKL\s*,\s*skenario\s+([A-Z0-9_]+)\s*\)/gi,
    (_, sken) => `Analisis SITUAH (skenario ${formatSkenarioLabel(sken)})`
  )
  text = text.replace(
    /SITUAH\s+Engine\s*\((?:[^()]|\([^()]*\))*\)/gi,
    (full) => {
      const m = full.match(/\b(BOBOT_SETARA|FOKUS_[A-Z_]+)\b/i)
      return m ? `Analisis SITUAH (skenario ${formatSkenarioLabel(m[1])})` : 'Analisis SITUAH'
    }
  )
  text = text.replace(/\(\s*\d+\s*PKL\s*,\s*/gi, '(')
  text = text.replace(/\(\s*\d+\s*PKL\s*\)/gi, '')
  text = text.replace(/,?\s*\d+\s*PKL\b/gi, '')
  text = text.replace(
    /SITUAH\s+v[\d.]+\s*\((?:[^()]|\([^()]*\))*\)/gi,
    (full) => {
      const m = full.match(/\b(BOBOT_SETARA|FOKUS_[A-Z_]+)\b/i)
      return m ? `Analisis SITUAH (${formatSkenarioLabel(m[1])})` : 'Analisis SITUAH'
    }
  )
  text = text.replace(/\bSITUAH\s+v[\d.]+\b/gi, 'SITUAH')
  text = text.replace(/\s*\(SITUAH\s+Profiling\)/gi, '')
  text = text.replace(/\s*\(Pekerjaan\s+Penduduk\)/gi, '')

  // 2. Kode klaster ganda / teknis -> Klaster 1 / Klaster 2
  text = text.replace(/\bCluster\s+C01\s*\(C1\)/gi, 'Klaster 1')
  text = text.replace(/\bCluster\s+C02\s*\(C2\)/gi, 'Klaster 2')
  text = text.replace(/\bKlaster\s+C01\s*\(C1\)/gi, 'Klaster 1')
  text = text.replace(/\bKlaster\s+C02\s*\(C2\)/gi, 'Klaster 2')
  text = text.replace(/\bC01\s*\/\s*C1\b/gi, 'Klaster 1')
  text = text.replace(/\bC02\s*\/\s*C2\b/gi, 'Klaster 2')
  text = text.replace(/\bC01\s*\/\s*C02\b/gi, 'Klaster 1 & 2')
  text = text.replace(/\bC01\b/g, 'Klaster 1')
  text = text.replace(/\bC02\b/g, 'Klaster 2')

  // 3. Frasa teknis -> bahasa pemerintahan yang lugas
  text = text.replace(/\bPrioritas\s+TOPSIS\s*#1\s*[–-]\s*#3\s*\(([^)]+)\):/gi, (_, sken) => {
    return `Tiga kelurahan prioritas teratas (skenario ${formatEnumLabel(sken)}):`
  })
  text = text.replace(/\b3\s+prioritas\s+teratas\s+TOPSIS:/gi, 'Tiga kelurahan prioritas teratas:')
  text = text.replace(/\bRanking\s+#(\d+)\s*[–-]\s*#(\d+)/gi, 'Peringkat $1–$2')
  text = text.replace(/#(\d+)\s*[–-]\s*#(\d+)/g, 'peringkat $1–$2')
  text = text.replace(/\bPrioritas\s*#1\s*TOPSIS\b/gi, 'Prioritas utama')
  text = text.replace(/\bPrioritas\s*#(\d+)/gi, 'Prioritas peringkat $1')
  text = text.replace(/\bTOPSIS\s*#(\d+)/gi, 'Prioritas peringkat $1')
  text = text.replace(/\(#(\d+)\)/g, '(peringkat $1)')
  text = text.replace(/(^|[\s(])#(\d{1,3})(?=[\s).,;–-]|$)/g, (full, pre, num) => {
    return pre === '' ? `Peringkat ${num}` : `${pre}peringkat ${num}`
  })
  text = text.replace(/\bTOPSIS\s*=\s*/gi, 'skor ')
  text = text.replace(/\bSKOR\s*=\s*/gi, 'skor ')
  text = text.replace(/\bZ(?:-Score)?\s*=\s*/gi, 'simpangan ')
  text = text.replace(/\busulan\s+intervensi\s+Rule-Based\s+Engine\b/gi, 'usulan program intervensi')
  text = text.replace(/\bRule-Based\s+Intervensi\s*:/gi, 'Usulan intervensi:')
  text = text.replace(/\bRule-Based(?:\s+Engine)?\b/gi, 'aturan prioritas')
  text = text.replace(/\bRule\s+Terpicu\b/gi, 'Aturan terpicu')
  text = text.replace(/\bKnowledge\s+Base\b/gi, 'basis aturan')
  text = text.replace(/\bSensitivity\s+Analysis\b/gi, 'uji sensitivitas')
  text = text.replace(/\bCluster\s+Profiling\b/gi, 'profil klaster')
  text = text.replace(/\bIndicator\s+Profiling\b/gi, 'profil indikator')
  text = text.replace(/\bNeed\s+Scoring\b/gi, 'skor kebutuhan')
  text = text.replace(/\bK-?Means\b/gi, (m) => (m[0] === 'K' ? 'Klasterisasi' : 'klasterisasi'))
  text = text.replace(/\bKlaster\s+AI\b/gi, 'Klaster wilayah')
  text = text.replace(/\bKlaster\s+&\s+Anomali\s+Indikator\s*:/gi, 'Indikator ekstrem:')
  text = text.replace(/\bZ-Score\s+menonjol\s*\((\d+)\s*flag\)/gi, 'nilai indikator ekstrem ($1 temuan)')
  text = text.replace(/\b(\d+)\s+Flag\s+Z-Score\b/gi, '$1 temuan indikator ekstrem')
  text = text.replace(/\b(\d+)\s+flag\b/gi, '$1 temuan')
  text = text.replace(/\((\d+)\s*flag\)/gi, '($1 temuan)')
  text = text.replace(/\bFlag\s+(?:Z-Score|Outlier|Anomali)\b/gi, 'Temuan indikator ekstrem')
  text = text.replace(/\bflag\b/gi, 'temuan')
  text = text.replace(/\b\|Z-Score\|\s*(?:>=|≥)\s*2[.,]0(?:\s+atau\s+skor\s*(?:>=|≥)\s*2[.,]0)?/gi, 'nilai indikator berbeda jauh dari rata-rata kota')
  text = text.replace(/\bZ-Score\b/gi, 'simpangan indikator')
  text = text.replace(/\bIndikator\s+Outlier\b/gi, 'Indikator ekstrem')
  text = text.replace(/\bOutlier\s+Tingkat\s+/gi, 'Anomali tingkat ')
  text = text.replace(/\bKel\s+Perhatian\b/gi, 'kel. perlu perhatian')
  text = text.replace(/\b(\d+)\s+Kel\b/g, '$1 kelurahan')
  text = text.replace(/([A-Za-z0-9)])\s+&\s+(Klaster\s+2)\b/g, '$1 dan $2')
  text = text.replace(/\(Skor\s+(\d)/g, '(skor $1')
  text = text.replace(/\bSTATUS\s*:\s*/gi, 'Status: ')
  text = text.replace(/\bPref\s*:\s*/gi, 'Skor ')
  text = text.replace(/\s*\|\s*/g, ' · ')

  // 4. Ubah token enum SNAKE_CASE yang tersisa di dalam kalimat (termasuk prefiks 1 huruf seperti D_RESIDUAL)
  text = text.replace(/\b([A-Z]+(?:_[A-Z0-9]+)+)\b/g, (token) => {
    if (token.length < 4 && !ENUM_LABELS[token]) return token
    const label = formatEnumLabel(token)
    return token.startsWith('FOKUS_') || token === 'BOBOT_SETARA'
      ? label
      : label.charAt(0).toLowerCase() + label.slice(1)
  })

  // 5. Ubah "Fokus PENDIDIKAN" -> "Fokus Pendidikan", "berstatus perlu perhatian" tetap rapi
  text = text.replace(/\b(Fokus|sektor|Sektor)\s+([A-Z]{4,})\b/g, (_, prefix, word) => {
    if (PRESERVE_UPPER.has(word)) return `${prefix} ${word}`
    return `${prefix} ${word.charAt(0).toUpperCase()}${word.slice(1).toLowerCase()}`
  })

  // 6. Ubah nama kelurahan/kecamatan kapital semua (2+ kata) menjadi Title Case
  text = text.replace(/\b([A-Z]{3,}(?:\s+[A-Z]{3,}){1,3})\b/g, (phrase) => {
    if (NON_REGION_UPPER_PHRASES.has(phrase)) return toTitleCaseRegion(phrase)
    const words = phrase.split(/\s+/)
    if (words.every((w) => PRESERVE_UPPER.has(w))) return phrase
    if (words.some((w) => KNOWN_KECAMATAN_WORDS.has(w))) {
      return toTitleCaseRegion(phrase)
    }
    return phrase
  })

  // 7. Ubah nama kelurahan satu kata yang jelas berada di konteks wilayah, tanda hubung, atau daftar
  text = text.replace(
    /(^|[,:;(\-–—]\s*|\b(?:di|pada|kelurahan|Kelurahan|kecamatan|Kecamatan|Kel\.|Kec\.)\s+)([A-Z]{4,})\b/g,
    (full, pre, word) => {
      if (PRESERVE_UPPER.has(word) || !KNOWN_KECAMATAN_WORDS.has(word)) return full
      return `${pre}${word.charAt(0).toUpperCase()}${word.slice(1).toLowerCase()}`
    }
  )

  // 7b. Format angka desimal titik ke koma Indonesia tanpa mengganggu versi/tanggal/ribuan
  text = text.replace(/(\d+)\.(\d{1,2})\s*%/g, '$1,$2%')
  text = text.replace(/(\d+,\d+)\s+%/g, '$1%')
  text = text.replace(
    /\b(skor(?:\s+kebutuhan|\s+prioritas)?|ambang)\s+(-?\d+)\.(\d{1,4})\b/gi,
    (_, lbl, intPart, fracPart) => {
      if (fracPart.length >= 3 && lbl.toLowerCase() === 'skor kebutuhan') {
        const rounded = Number(`${intPart}.${fracPart}`).toFixed(2).replace('.', ',')
        return `${lbl} ${rounded}`
      }
      if (fracPart.length > 3) {
        const rounded = Number(`${intPart}.${fracPart}`).toFixed(2).replace('.', ',')
        return `${lbl} ${rounded}`
      }
      return `${lbl} ${intPart},${fracPart}`
    }
  )
  text = text.replace(
    /\b(simpangan(?:\s+indikator)?\s*[:=]\s*)(-?\d+)\.(\d{1,4})\b/gi,
    (_, pre, intPart, fracPart) => {
      const formatted =
        fracPart.length > 2
          ? Number(`${intPart}.${fracPart}`).toFixed(2).replace('.', ',')
          : `${intPart},${fracPart}`
      return `${pre}${formatted}`
    }
  )
  text = text.replace(/(?<![.\d])(-?\d+)\.(\d{4,})(?![.\d])/g, (_, intPart, fracPart) =>
    Number(`${intPart}.${fracPart}`).toFixed(2).replace('.', ',')
  )
  text = text.replace(/(?<![.\d])(0)\.(\d{3})(?![.\d])/g, '$1,$2')
  text = text.replace(/(?<![.\d])(-?\d+)\.(\d{1,2})(?![.\d])/g, '$1,$2')

  // 8. Rapikan spasi, tanda kurung kosong, dan pemisah ganda
  text = text
    .replace(/\(\s*\)/g, '')
    .replace(/\s+,/g, ',')
    .replace(/(?:\s*·\s*){2,}/g, ' · ')
    .replace(/^\s*·\s*|\s*·\s*$/g, '')
    .replace(/\s{2,}/g, ' ')
    .replace(/\(\s+/g, '(')
    .replace(/\s+\)/g, ')')
    .trim()
  return text
}

/**
 * Memecah kalimat daftar prioritas kelurahan bertumpuk kurung menjadi struktur
 * header + array item agar bisa dirender sebagai list bernomor yang rapi.
 */
export function parsePriorityBreakdown(rawText) {
  const cleaned = humanizeText(rawText)
  if (!cleaned) return null

  const match = cleaned.match(/((?:^|\.\s+)([^.]*prioritas teratas[^:]*)):\s*(.+?)\.?$/i)
  if (!match) return null

  const fullSegmentStart = match.index + (match[1].startsWith('. ') ? 2 : 0)
  const intro = cleaned.slice(0, fullSegmentStart).trim()
  const header = match[2].trim()
  const body = match[3].trim()
  const itemPattern = /([^,;()]+?)\s*\(\s*skor\s+([0-9.,]+)\s*,\s*sektor\s+([^)]+)\)/gi
  const items = []
  let m = itemPattern.exec(body)
  while (m !== null) {
    items.push({
      name: toTitleCaseRegion(m[1].trim()),
      score: m[2].trim(),
      sector: formatEnumLabel(m[3].trim()),
    })
    m = itemPattern.exec(body)
  }

  if (items.length < 2) return null

  return {
    intro,
    header,
    items,
  }
}

/**
 * Mengambil inisial formal 2 huruf dari nama atau peran pengguna untuk fallback avatar.
 */
export function getUserInitials(name, role) {
  const words = String(name || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean)
  if (words.length >= 2) {
    return `${words[0][0]}${words[1][0]}`.toUpperCase()
  }
  if (words.length === 1 && words[0].length >= 2) {
    return words[0].slice(0, 2).toUpperCase()
  }
  if (role === 'admin') return 'AD'
  if (role === 'operator') return 'OP'
  if (role === 'viewer') return 'PD'
  return 'PG'
}

/**
 * Mengecek apakah URL/data avatar merupakan foto profil khusus (bukan placeholder dicebear).
 */
export function isCustomAvatarUrl(avatar) {
  const raw = String(avatar || '').trim()
  return Boolean(raw && !/dicebear\.com/i.test(raw))
}

/**
 * Menyederhanakan istilah teknis/statistik (Spearman, Pearson, TOPSIS, K-Means, PCA, Z-Score, dll.)
 * menjadi bahasa Indonesia awam yang langsung dipahami pimpinan daerah & staf non-IT.
 */
export function humanizeForExecutive(rawText) {
  const base = humanizeText(rawText)
  if (!base) return ''

  return base
    .replace(/\(\s*nilai preferensi\s+TOPSIS\s*([0-9.,]+)\s*,?/gi, '(skor prioritas $1,')
    .replace(/\bnilai preferensi\s+TOPSIS\b/gi, 'skor prioritas')
    .replace(/\bnilai preferensi\b/gi, 'skor prioritas')
    .replace(/\bperingkat\s+(?:#?\d+\s+)?prioritas kebutuhan multisektor\b/gi, 'urutan prioritas utama penanganan')
    .replace(/\bModel SITUAH\s+v[0-9.]+\s+mengelompokkan\s+(\d+)\s+kelurahan\s+ke\s+Klaster\s+1\s*\(([^)]+)\)\s*dan\s*Klaster\s+2\s*\(([^)]+)\)/gi,
      'Sistem membagi $1 wilayah ke Kelompok 1 ($2) dan Kelompok 2 ($3)')
    .replace(/\bSpearman(?:\s*(?:ρ|rho))?\b/gi, 'tingkat keterkaitan')
    .replace(/\bPearson(?:\s*r)?\b/gi, 'keterkaitan langsung')
    .replace(/\bUji Signifikansi\s*\(q\)/gi, 'Tingkat Kepastian')
    .replace(/\bq-?FDR\b/gi, 'tingkat kepastian')
    .replace(/\bfixed-effects(?:\s+two-way)?\b/gi, 'perbandingan antarwaktu & wilayah')
    .replace(/\bpanel referensi SITUAH\b/gi, 'data gabungan wilayah')
    .replace(/\bKlasterisasi\b/gi, 'Pengelompokan wilayah')
    .replace(/\bKlaster\s+1\b/gi, 'Kelompok 1')
    .replace(/\bKlaster\s+2\b/gi, 'Kelompok 2')
    .replace(/\bCluster\s+1\b/gi, 'Kelompok 1')
    .replace(/\bCluster\s+2\b/gi, 'Kelompok 2')
    .replace(/\bindikator ekstrem\b/gi, 'kondisi tidak biasa yang perlu diperhatikan')
    .replace(/\boutlier\b/gi, 'kondisi menonjol')
    .replace(/\bsimpangan indikator\b/gi, 'selisih dari rata-rata kota')
    .replace(/\bTOPSIS\b/gi, 'penilaian prioritas')
    .replace(/\bPCA\b/gi, 'peta pengelompokan')
    .replace(/\bRMSE\b/gi, 'rata-rata selisih perkiraan')
    .replace(/\bskor kebutuhan multisektor\b/gi, 'tingkat kebutuhan gabungan')
    .replace(/\bskor kebutuhan\b/gi, 'tingkat kebutuhan')
    .replace(/\busulan program lintas sektor\b/gi, 'usulan program lintas bidang')
    .replace(/\s{2,}/g, ' ')
    .trim()
}
