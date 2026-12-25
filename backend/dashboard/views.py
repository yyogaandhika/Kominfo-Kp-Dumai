import json
from math import sqrt
from pathlib import Path

from django.conf import settings
from django.core.cache import cache
from django.db import connection
from django.http import JsonResponse
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import IsAuthenticated

REGIONAL_DATA_CACHE_KEY = "dashboard:regional_data:v6"
REGIONAL_DATA_CACHE_TTL = 300
DASHBOARD_WIDGET_CACHE_TTL = 300

SECTOR_KPI_META = (
    {
        "key": "pendidikan",
        "label": "Pendidikan",
        "color": "blue",
        "default_fokus": "anak tidak sekolah dan putus sekolah",
        "empty_fokus": "indikator pendidikan relatif terkendali",
        "fallback_field": "total_masalah",
    },
    {
        "key": "kesehatan",
        "label": "Kesehatan",
        "color": "rose",
        "default_fokus": "imunisasi dasar, pelayanan balita, dan kepesertaan JKN",
        "empty_fokus": "cakupan layanan kesehatan relatif terjaga",
        "fallback_field": "bayi_imunisasi",
    },
    {
        "key": "ekonomi",
        "label": "Ekonomi",
        "color": "amber",
        "default_fokus": "pendapatan per kapita dan pengeluaran rumah tangga",
        "empty_fokus": "kondisi ekonomi rumah tangga relatif stabil",
        "fallback_field": "belum_bekerja",
    },
    {
        "key": "sosial",
        "label": "Sosial",
        "color": "emerald",
        "default_fokus": "ketersediaan pekerja sosial dan layanan penduduk terlantar",
        "empty_fokus": "layanan kesejahteraan sosial relatif terjaga",
        "fallback_field": "total_bansos",
    },
)

INDICATOR_FOKUS_PHRASES = {
    "pendidikan__rasio_anak_tidak_sekolah_pct": "anak tidak sekolah",
    "pendidikan__rasio_putus_tercatat_pct": "putus sekolah",
    "kesehatan__cakupan_imunisasi_dasar_lengkap_pct": "imunisasi dasar lengkap",
    "kesehatan__cakupan_balita_terlayani_pct": "pelayanan balita",
    "kesehatan__cakupan_jkn_aktif_pct": "kepesertaan JKN aktif",
    "kesehatan__cakupan_anc6_pct": "pemeriksaan ibu hamil (ANC6)",
    "ekonomi__pendapatan_indikator_rp": "pendapatan per kapita rendah",
    "ekonomi__rasio_pengeluaran_pendapatan_pct": "beban pengeluaran rumah tangga",
    "sosial__pekerja_sosial_per_10000_penduduk": "ketersediaan pekerja sosial",
    "sosial__cakupan_layanan_terlantar_pct": "layanan penduduk terlantar",
    "sosial__total_terlantar_per_1000_penduduk": "penduduk terlantar",
    "sosial__disabilitas_tercatat_per_1000_penduduk": "penduduk disabilitas",
}


def _format_wilayah_name(name):
    """Memformat nama wilayah agar konsisten dalam Title Case yang rapi."""
    cleaned = " ".join(str(name or "").strip().split())
    return cleaned.title() if cleaned else "-"


def _extract_rec_fokus_phrase(rec):
    """Mengubah nama indikator atau alasan rekomendasi menjadi frasa fokus bahasa Indonesia."""
    fitur = str(rec.get("fitur") or "").strip()
    if fitur in INDICATOR_FOKUS_PHRASES:
        return INDICATOR_FOKUS_PHRASES[fitur]

    indikator = " ".join(str(rec.get("nama_indikator") or "").strip().split())
    if indikator:
        for prefix in ("Rasio ", "Cakupan ", "Jumlah ", "Total "):
            if indikator.startswith(prefix):
                indikator = indikator[len(prefix):]
                break
        for suffix in (" Tercatat", " per 1.000 Penduduk", " per 10.000 Penduduk"):
            if indikator.endswith(suffix):
                indikator = indikator[: -len(suffix)]
                break
        return indikator.strip().lower()

    alasan = " ".join(str(rec.get("alasan_rekomendasi") or "").strip().split())
    if alasan:
        return alasan.split(".")[0].strip().lower()
    return ""


def _derive_sector_fokus(sector_recs, meta, perlu_perhatian):
    """Menentukan ringkasan fokus indikator paling dominan untuk satu sektor."""
    if not sector_recs:
        return meta["default_fokus"] if perlu_perhatian > 0 else meta["empty_fokus"]

    phrase_stats = {}
    for rec in sector_recs:
        phrase = _extract_rec_fokus_phrase(rec)
        if not phrase:
            continue
        entry = phrase_stats.setdefault(phrase, {"count": 0, "max_score": 0.0})
        entry["count"] += 1
        entry["max_score"] = max(entry["max_score"], number(rec.get("skor_kebutuhan")))

    if not phrase_stats:
        return meta["default_fokus"] if perlu_perhatian > 0 else meta["empty_fokus"]

    ranked = sorted(
        phrase_stats.items(),
        key=lambda item: (-item[1]["count"], -item[1]["max_score"], item[0]),
    )
    top_phrases = [phrase for phrase, _ in ranked[:2]]
    if len(top_phrases) == 1:
        return top_phrases[0]
    connector = " serta " if (" dan " in top_phrases[0] or " dan " in top_phrases[1]) else " dan "
    return f"{top_phrases[0]}{connector}{top_phrases[1]}"


def _fallback_sector_kpi_cards(sector_summary, data):
    """Menyusun kartu KPI sektor fallback dari ringkasan data kecamatan saat analisis kelurahan belum siap."""
    total_kelurahan = 36 if data else 0
    fallback_row_pickers = {
        "pendidikan": lambda r: number(r.get("anak_tidak_sekolah")) + number(r.get("total_putus_sekolah")),
        "kesehatan": lambda r: -number(r.get("total_bayi_terimunisasi")),
        "ekonomi": lambda r: number(r.get("belum_bekerja")),
        "sosial": lambda r: number(r.get("rasio_penerima_bansos")),
    }
    cards = []
    for meta in SECTOR_KPI_META:
        key = meta["key"]
        sec_info = sector_summary.get(key, {})
        has_signal = number(sec_info.get(meta["fallback_field"])) > 0
        wilayah_name = "-"
        if data:
            top_row = max(data, key=fallback_row_pickers[key])
            wilayah_name = _format_wilayah_name(top_row.get("nama") or top_row.get("nama_wilayah"))
        cards.append({
            "key": key,
            "label": meta["label"],
            "color": meta["color"],
            "perlu_perhatian": 0,
            "total_kelurahan": total_kelurahan,
            "persentase": 0.0,
            "is_top_sector": False,
            "fokus": meta["default_fokus"] if has_signal else meta["empty_fokus"],
            "contoh_wilayah": wilayah_name,
            "wilayah_tertinggi": wilayah_name,
            "usulan_program": 0,
        })
    return cards


def _build_sector_kpi_cards(resolved_year, sector_summary, data):
    """Menghitung 4 kartu KPI sektor berbasis hasil analisis kelurahan SITUAH dengan fallback aman."""
    try:
        from prediction.ml_service import run_situah_analysis

        result = run_situah_analysis(tahun=resolved_year)
        analisis_rows = result.get("analisis") or []
        rek_rows = result.get("rekomendasi") or []
        if not analisis_rows:
            return _fallback_sector_kpi_cards(sector_summary, data)

        total_kelurahan = len(analisis_rows)
        recs_by_sector = {}
        for rec in rek_rows:
            sektor_key = str(rec.get("sektor") or "").strip().lower()
            if sektor_key:
                recs_by_sector.setdefault(sektor_key, []).append(rec)

        cards = []
        for meta in SECTOR_KPI_META:
            key = meta["key"]
            score_field = f"skor_kebutuhan_{key}"
            perlu_perhatian = sum(
                1 for row in analisis_rows if number(row.get(score_field)) >= 0.5
            )
            persentase = (
                round(perlu_perhatian / total_kelurahan * 100, 1)
                if total_kelurahan > 0
                else 0.0
            )
            sector_recs = recs_by_sector.get(key, [])
            usulan_program = len(sector_recs)

            if sector_recs:
                top_rec = max(
                    sector_recs,
                    key=lambda r: (
                        number(r.get("skor_kebutuhan")),
                        -int(r.get("peringkat_topsis") or 999),
                    ),
                )
                wilayah_name = _format_wilayah_name(top_rec.get("nama_wilayah"))
            else:
                top_an = max(analisis_rows, key=lambda r: number(r.get(score_field)))
                wilayah_name = _format_wilayah_name(top_an.get("nama_wilayah"))

            fokus = _derive_sector_fokus(sector_recs, meta, perlu_perhatian)
            cards.append({
                "key": key,
                "label": meta["label"],
                "color": meta["color"],
                "perlu_perhatian": int(perlu_perhatian),
                "total_kelurahan": int(total_kelurahan),
                "persentase": float(persentase),
                "is_top_sector": False,
                "fokus": fokus,
                "contoh_wilayah": wilayah_name,
                "wilayah_tertinggi": wilayah_name,
                "usulan_program": int(usulan_program),
            })

        if any(card["perlu_perhatian"] > 0 for card in cards):
            top_idx = max(
                range(len(cards)),
                key=lambda idx: (
                    cards[idx]["perlu_perhatian"],
                    cards[idx]["usulan_program"],
                    -idx,
                ),
            )
            cards[top_idx]["is_top_sector"] = True

        return cards
    except Exception:
        return _fallback_sector_kpi_cards(sector_summary, data)


def _dashboard_cache_version():
    try:
        from prediction.ml_service import get_situah_cache_version

        return get_situah_cache_version()
    except Exception:
        return 1


def fetch_all(sql, params=None):
    """Menjalankan query dan mengembalikan hasil dalam bentuk dictionary."""
    with connection.cursor() as cursor:
        cursor.execute(sql, params or [])
        columns = [column[0] for column in cursor.description]
        return [
            dict(zip(columns, row))
            for row in cursor.fetchall()
        ]


def number(value):
    return float(value or 0)


def _parse_year_param(tahun=None):
    """Mengembalikan integer tahun yang valid jika diberikan, atau None untuk tahun terbaru."""
    if tahun is not None and str(tahun).strip() != "":
        try:
            return int(str(tahun).strip())
        except (TypeError, ValueError):
            return None
    return None


def get_regional_data(tahun=None):
    """
    Mengambil agregat lintas sektor per kecamatan (7 kecamatan) dalam satu query CTE
    untuk tahun tertentu (default: tahun terbaru yang tersedia):
    - Kependudukan (penduduk_jenis_kelamin)
    - Bantuan Sosial (bantuan_sosial)
    - Disabilitas (disabilitas)
    - Tenaga Kerja (pekerjaan_penduduk)
    - Pendidikan SD–SMP–SMA (sekolah + kerusakan_sarana_pendidikan)
    - Fasilitas Kesehatan & Imunisasi (fasilitas_kesehatan + imunisasi)
    Sekaligus mengurutkan peringkat wilayah berdasarkan rasio penerima BANSOS.
    """
    parsed_year = _parse_year_param(tahun)
    cache_key = f"{REGIONAL_DATA_CACHE_KEY}:v{_dashboard_cache_version()}:{parsed_year if parsed_year is not None else 'latest'}"

    cached = cache.get(cache_key)
    if cached is not None:
        return cached

    rows = fetch_all("""
        WITH target AS (
            SELECT COALESCE(
                %s::integer,
                (
                    SELECT p.tahun
                    FROM penduduk_jenis_kelamin p
                    WHERE EXISTS (
                        SELECT 1 FROM pendapatan_penduduk pp WHERE pp.tahun = p.tahun
                    )
                      AND EXISTS (
                        SELECT 1 FROM sekolah s WHERE s.tahun = p.tahun AND COALESCE(s.peserta_didik, 0) > 0
                    )
                    GROUP BY p.tahun
                    ORDER BY p.tahun DESC
                    LIMIT 1
                ),
                (SELECT MAX(tahun) FROM penduduk_jenis_kelamin),
                2026
            ) AS yr
        ),
        pop AS (
            SELECT
                kode_wilayah,
                COALESCE(SUM(jumlah), 0) AS penduduk,
                COALESCE(SUM(laki_laki), 0) AS laki_laki,
                COALESCE(SUM(perempuan), 0) AS perempuan
            FROM penduduk_jenis_kelamin, target
            WHERE tahun = target.yr
            GROUP BY kode_wilayah
        ),
        bansos AS (
            SELECT
                kode_wilayah,
                COALESCE(SUM(jumlah_pbi_jk), 0) AS pbi_jk,
                COALESCE(SUM(jumlah_bansos_pkh), 0) AS pkh,
                COALESCE(SUM(jumlah_bansos_sembako), 0) AS sembako,
                COALESCE(SUM(kemiskinan), 0) AS kemiskinan
            FROM bantuan_sosial, target
            WHERE tahun = target.yr
            GROUP BY kode_wilayah
        ),
        kem_kel AS (
            SELECT
                LEFT(b.kode_wilayah, 6) AS kode_kecamatan,
                COALESCE(SUM(b.kemiskinan), 0) AS kemiskinan_jiwa
            FROM bantuan_sosial b
            CROSS JOIN target
            INNER JOIN wilayah w ON w.kode_wilayah = b.kode_wilayah
            WHERE b.tahun = target.yr
              AND w.tingkat_wilayah = 'KELURAHAN'
            GROUP BY LEFT(b.kode_wilayah, 6)
        ),
        disab AS (
            SELECT
                kode_wilayah,
                COALESCE(SUM(grand_total), 0) AS disabilitas
            FROM disabilitas, target
            WHERE tahun = target.yr
            GROUP BY kode_wilayah
        ),
        kerja AS (
            SELECT
                kode_wilayah,
                COALESCE(SUM(jumlah), 0) AS tenaga_kerja_total,
                COALESCE(SUM(CASE WHEN kategori_pekerjaan = 'Belum/Tidak Bekerja' THEN jumlah ELSE 0 END), 0) AS belum_bekerja,
                COALESCE(SUM(CASE WHEN kategori_pekerjaan NOT IN ('Belum/Tidak Bekerja', 'Pelajar/Mahasiswa', 'Pensiunan') THEN jumlah ELSE 0 END), 0) AS bekerja
            FROM pekerjaan_penduduk, target
            WHERE tahun = target.yr
            GROUP BY kode_wilayah
        ),
        health AS (
            SELECT
                kode_wilayah,
                COALESCE(SUM(rumah_sakit_umum), 0) AS rumah_sakit_umum,
                COALESCE(SUM(rumah_sakit_khusus), 0) AS rumah_sakit_khusus,
                COALESCE(SUM(puskesmas_rawat_inap), 0) AS puskesmas_rawat_inap,
                COALESCE(SUM(puskesmas_non_rawat_inap), 0) AS puskesmas_non_rawat_inap,
                COALESCE(SUM(klinik_pratama), 0) AS klinik_pratama,
                COALESCE(SUM(posyandu), 0) AS posyandu
            FROM fasilitas_kesehatan, target
            WHERE tahun = target.yr
            GROUP BY kode_wilayah
        ),
        imun AS (
            SELECT
                kode_wilayah,
                COALESCE(SUM(jumlah_bayi), 0) AS jumlah_bayi,
                COALESCE(SUM(total_bayi_terimunisasi), 0) AS total_bayi_terimunisasi
            FROM imunisasi, target
            WHERE tahun = target.yr
            GROUP BY kode_wilayah
        ),
        imun_kel AS (
            SELECT
                LEFT(i.kode_wilayah, 6) AS kode_kecamatan,
                COALESCE(SUM(i.jumlah_bayi), 0) AS jumlah_bayi,
                COALESCE(SUM(i.total_bayi_terimunisasi), 0) AS total_bayi_terimunisasi
            FROM imunisasi i
            CROSS JOIN target
            INNER JOIN wilayah w ON w.kode_wilayah = i.kode_wilayah
            WHERE i.tahun = target.yr
              AND w.tingkat_wilayah = 'KELURAHAN'
            GROUP BY LEFT(i.kode_wilayah, 6)
        ),
        putus AS (
            SELECT
                LEFT(ps.kode_wilayah, 6) AS kode_kecamatan,
                COALESCE(SUM(ps.total_putus_sekolah), 0) AS total_putus_sekolah,
                COALESCE(SUM(ps.anak_tidak_sekolah), 0) AS anak_tidak_sekolah,
                COALESCE(SUM(ps.penduduk_usia_7_18), 0) AS penduduk_usia_7_18
            FROM putus_sekolah ps
            CROSS JOIN target
            INNER JOIN wilayah w ON w.kode_wilayah = ps.kode_wilayah
            WHERE ps.tahun = target.yr
              AND w.tingkat_wilayah = 'KELURAHAN'
            GROUP BY LEFT(ps.kode_wilayah, 6)
        ),
        yankes AS (
            SELECT
                LEFT(pk.kode_wilayah, 6) AS kode_kecamatan,
                COALESCE(SUM(pk.balita_terlayani), 0) AS balita_terlayani,
                COALESCE(SUM(pk.jumlah_balita), 0) AS jumlah_balita,
                COALESCE(SUM(pk.ibu_hamil_anc6), 0) AS ibu_hamil_anc6,
                COALESCE(SUM(pk.jumlah_ibu_hamil), 0) AS jumlah_ibu_hamil,
                COALESCE(SUM(pk.peserta_jkn_aktif), 0) AS jkn_aktif
            FROM pelayanan_kesehatan pk
            CROSS JOIN target
            INNER JOIN wilayah w ON w.kode_wilayah = pk.kode_wilayah
            WHERE pk.tahun = target.yr
              AND w.tingkat_wilayah = 'KELURAHAN'
            GROUP BY LEFT(pk.kode_wilayah, 6)
        ),
        terlantar AS (
            SELECT
                LEFT(alt.kode_wilayah, 6) AS kode_kecamatan,
                COALESCE(SUM(alt.total_terlantar), 0) AS total_terlantar,
                COALESCE(SUM(alt.total_terlayani), 0) AS total_terlayani
            FROM anak_lansia_terlantar alt
            CROSS JOIN target
            INNER JOIN wilayah w ON w.kode_wilayah = alt.kode_wilayah
            WHERE alt.tahun = target.yr
              AND w.tingkat_wilayah = 'KELURAHAN'
            GROUP BY LEFT(alt.kode_wilayah, 6)
        ),
        sarkesos AS (
            SELECT
                LEFT(sks.kode_wilayah, 6) AS kode_kecamatan,
                COALESCE(SUM(sks.jumlah_pekerja_sosial), 0) AS pekerja_sosial
            FROM sarana_kesejahteraan_sosial sks
            CROSS JOIN target
            INNER JOIN wilayah w ON w.kode_wilayah = sks.kode_wilayah
            WHERE sks.tahun = target.yr
              AND w.tingkat_wilayah = 'KELURAHAN'
            GROUP BY LEFT(sks.kode_wilayah, 6)
        ),
        pendapatan AS (
            SELECT
                LEFT(pp.kode_wilayah, 6) AS kode_kecamatan,
                COALESCE(AVG(pp.pendapatan_bulan), 0) AS pendapatan_rata_rp,
                COALESCE(AVG(pp.pengeluaran_bulan), 0) AS pengeluaran_rata_rp
            FROM pendapatan_penduduk pp
            CROSS JOIN target
            INNER JOIN wilayah w ON w.kode_wilayah = pp.kode_wilayah
            WHERE pp.tahun = target.yr
              AND w.tingkat_wilayah = 'KELURAHAN'
            GROUP BY LEFT(pp.kode_wilayah, 6)
        ),
        school AS (
            SELECT
                LEFT(kode_wilayah, 6) AS kode_kecamatan,
                COUNT(*) FILTER (WHERE UPPER(TRIM(jenjang_pendidikan)) IN ('SD', 'SMP', 'SMA')) AS jumlah_sekolah,
                COUNT(*) FILTER (WHERE UPPER(TRIM(jenjang_pendidikan)) IN ('SD', 'SMP', 'SMA')) AS jumlah_sekolah_sd_smp,
                COALESCE(SUM(peserta_didik) FILTER (WHERE UPPER(TRIM(jenjang_pendidikan)) IN ('SD', 'SMP', 'SMA')), 0) AS peserta_didik
            FROM sekolah, target
            WHERE kode_wilayah IS NOT NULL
              AND tahun = target.yr
            GROUP BY LEFT(kode_wilayah, 6)
        ),
        kerusakan AS (
            SELECT
                LEFT(s.kode_wilayah, 6) AS kode_kecamatan,
                COALESCE(SUM(COALESCE(k.ruang_kelas_baik, 0)), 0) AS ruang_baik,
                COALESCE(SUM(
                    COALESCE(k.ruang_kelas_rusak_ringan, 0)
                    + COALESCE(k.ruang_kelas_rusak_sedang, 0)
                    + COALESCE(k.ruang_kelas_rusak_berat, 0)
                ), 0) AS ruang_rusak
            FROM kerusakan_sarana_pendidikan k
            CROSS JOIN target
            INNER JOIN sekolah s
                ON TRIM(s.npsn) = TRIM(k.npsn)
               AND s.tahun = k.tahun
            WHERE k.tahun = target.yr
              AND UPPER(TRIM(s.jenjang_pendidikan)) IN ('SD', 'SMP', 'SMA')
            GROUP BY LEFT(s.kode_wilayah, 6)
        )
        SELECT
            target.yr AS tahun,
            w.kode_wilayah,
            w.nama_wilayah,
            COALESCE(pop.penduduk, 0) AS penduduk,
            COALESCE(pop.laki_laki, 0) AS laki_laki,
            COALESCE(pop.perempuan, 0) AS perempuan,
            COALESCE(bansos.pbi_jk, 0) AS pbi_jk,
            COALESCE(bansos.pkh, 0) AS pkh,
            COALESCE(bansos.sembako, 0) AS sembako,
            COALESCE(disab.disabilitas, 0) AS disabilitas,
            COALESCE(kerja.tenaga_kerja_total, 0) AS tenaga_kerja_total,
            COALESCE(kerja.belum_bekerja, 0) AS belum_bekerja,
            COALESCE(kerja.bekerja, 0) AS bekerja,
            COALESCE(health.rumah_sakit_umum, 0) AS rumah_sakit_umum,
            COALESCE(health.rumah_sakit_khusus, 0) AS rumah_sakit_khusus,
            COALESCE(health.puskesmas_rawat_inap, 0) AS puskesmas_rawat_inap,
            COALESCE(health.puskesmas_non_rawat_inap, 0) AS puskesmas_non_rawat_inap,
            COALESCE(health.klinik_pratama, 0) AS klinik_pratama,
            COALESCE(health.posyandu, 0) AS posyandu,
            COALESCE(imun.total_bayi_terimunisasi, imun_kel.total_bayi_terimunisasi, 0) AS total_bayi_terimunisasi,
            COALESCE(imun.jumlah_bayi, imun_kel.jumlah_bayi, 0) AS jumlah_bayi,
            COALESCE(NULLIF(kem_kel.kemiskinan_jiwa, 0), bansos.kemiskinan, 0) AS kemiskinan_jiwa,
            COALESCE(putus.total_putus_sekolah, 0) AS total_putus_sekolah,
            COALESCE(putus.anak_tidak_sekolah, 0) AS anak_tidak_sekolah,
            COALESCE(putus.penduduk_usia_7_18, 0) AS penduduk_usia_7_18,
            COALESCE(yankes.balita_terlayani, 0) AS balita_terlayani,
            COALESCE(yankes.jumlah_balita, 0) AS jumlah_balita,
            COALESCE(yankes.ibu_hamil_anc6, 0) AS ibu_hamil_anc6,
            COALESCE(yankes.jumlah_ibu_hamil, 0) AS jumlah_ibu_hamil,
            COALESCE(yankes.jkn_aktif, 0) AS jkn_aktif,
            COALESCE(terlantar.total_terlantar, 0) AS total_terlantar,
            COALESCE(terlantar.total_terlayani, 0) AS total_terlayani,
            COALESCE(sarkesos.pekerja_sosial, 0) AS pekerja_sosial,
            COALESCE(pendapatan.pendapatan_rata_rp, 0) AS pendapatan_rata_rp,
            COALESCE(pendapatan.pengeluaran_rata_rp, 0) AS pengeluaran_rata_rp,
            COALESCE(school.jumlah_sekolah, 0) AS jumlah_sekolah,
            COALESCE(school.jumlah_sekolah_sd_smp, 0) AS jumlah_sekolah_sd_smp,
            COALESCE(school.peserta_didik, 0) AS peserta_didik,
            COALESCE(kerusakan.ruang_baik, 0) AS ruang_baik,
            COALESCE(kerusakan.ruang_rusak, 0) AS ruang_rusak
        FROM wilayah w
        CROSS JOIN target
        LEFT JOIN pop ON pop.kode_wilayah = w.kode_wilayah
        LEFT JOIN bansos ON bansos.kode_wilayah = w.kode_wilayah
        LEFT JOIN kem_kel ON kem_kel.kode_kecamatan = w.kode_wilayah
        LEFT JOIN disab ON disab.kode_wilayah = w.kode_wilayah
        LEFT JOIN kerja ON kerja.kode_wilayah = w.kode_wilayah
        LEFT JOIN health ON health.kode_wilayah = w.kode_wilayah
        LEFT JOIN imun ON imun.kode_wilayah = w.kode_wilayah
        LEFT JOIN imun_kel ON imun_kel.kode_kecamatan = w.kode_wilayah
        LEFT JOIN putus ON putus.kode_kecamatan = w.kode_wilayah
        LEFT JOIN yankes ON yankes.kode_kecamatan = w.kode_wilayah
        LEFT JOIN terlantar ON terlantar.kode_kecamatan = w.kode_wilayah
        LEFT JOIN sarkesos ON sarkesos.kode_kecamatan = w.kode_wilayah
        LEFT JOIN pendapatan ON pendapatan.kode_kecamatan = w.kode_wilayah
        LEFT JOIN school ON school.kode_kecamatan = w.kode_wilayah
        LEFT JOIN kerusakan ON kerusakan.kode_kecamatan = w.kode_wilayah
        WHERE w.tingkat_wilayah = 'KECAMATAN'
        ORDER BY w.nama_wilayah
    """, [parsed_year])

    result = []

    for item in rows:
        penduduk = number(item.get("penduduk"))
        pbi = number(item.get("pbi_jk"))
        pkh = number(item.get("pkh"))
        sembako = number(item.get("sembako"))
        disabilitas = number(item.get("disabilitas"))

        # Akumulasi penerima program, bukan individu unik.
        total_bansos = pbi + pkh + sembako
        rasio = (total_bansos / penduduk) * 100 if penduduk > 0 else 0
        disabilitas_per_1000 = (disabilitas / penduduk) * 1000 if penduduk > 0 else 0

        kerja_total = number(item.get("tenaga_kerja_total"))
        belum_bekerja = number(item.get("belum_bekerja"))
        bekerja = number(item.get("bekerja"))
        persen_belum_bekerja = (belum_bekerja / kerja_total) * 100 if kerja_total > 0 else 0
        persen_bekerja = (bekerja / kerja_total) * 100 if kerja_total > 0 else 0

        ruang_baik = number(item.get("ruang_baik"))
        ruang_rusak = number(item.get("ruang_rusak"))
        total_ruang = ruang_baik + ruang_rusak
        persen_rusak_sd_smp = (ruang_rusak / total_ruang) * 100 if total_ruang > 0 else 0

        total_fasilitas = sum([
            number(item.get("rumah_sakit_umum")),
            number(item.get("rumah_sakit_khusus")),
            number(item.get("puskesmas_rawat_inap")),
            number(item.get("puskesmas_non_rawat_inap")),
            number(item.get("klinik_pratama")),
            number(item.get("posyandu")),
        ])

        result.append({
            "tahun": int(item["tahun"]) if item.get("tahun") is not None else parsed_year,
            "kode_wilayah": item["kode_wilayah"],
            "id": item["nama_wilayah"].lower().replace(" ", "-"),
            "nama": item["nama_wilayah"],
            "penduduk": penduduk,
            "laki_laki": number(item.get("laki_laki")),
            "perempuan": number(item.get("perempuan")),
            "pbi_jk": pbi,
            "pkh": pkh,
            "sembako": sembako,
            "total_bansos": total_bansos,
            "miskin": total_bansos,
            "disabilitas": disabilitas,
            "disabilitas_per_1000": round(disabilitas_per_1000, 2),
            "persentase": round(rasio, 2),
            "rasio_penerima_bansos": round(rasio, 2),
            "tenaga_kerja_total": kerja_total,
            "belum_bekerja": belum_bekerja,
            "bekerja": bekerja,
            "persen_belum_bekerja": round(persen_belum_bekerja, 2),
            "persen_bekerja": round(persen_bekerja, 2),
            "jumlah_fasilitas_kesehatan": total_fasilitas,
            "total_bayi_terimunisasi": number(item.get("total_bayi_terimunisasi")),
            "bayi_imunisasi": number(item.get("total_bayi_terimunisasi")),
            "jumlah_bayi": number(item.get("jumlah_bayi")),
            "kemiskinan_jiwa": number(item.get("kemiskinan_jiwa")),
            "total_putus_sekolah": number(item.get("total_putus_sekolah")),
            "anak_tidak_sekolah": number(item.get("anak_tidak_sekolah")),
            "penduduk_usia_7_18": number(item.get("penduduk_usia_7_18")),
            "balita_terlayani": number(item.get("balita_terlayani")),
            "jumlah_balita": number(item.get("jumlah_balita")),
            "ibu_hamil_anc6": number(item.get("ibu_hamil_anc6")),
            "jumlah_ibu_hamil": number(item.get("jumlah_ibu_hamil")),
            "jkn_aktif": number(item.get("jkn_aktif")),
            "total_terlantar": number(item.get("total_terlantar")),
            "total_terlayani": number(item.get("total_terlayani")),
            "pekerja_sosial": number(item.get("pekerja_sosial")),
            "pendapatan_rata_rp": round(number(item.get("pendapatan_rata_rp")), 0),
            "pengeluaran_rata_rp": round(number(item.get("pengeluaran_rata_rp")), 0),
            "jumlah_sekolah": number(item.get("jumlah_sekolah")),
            "jumlah_sekolah_sd_smp": number(item.get("jumlah_sekolah_sd_smp")),
            "peserta_didik": number(item.get("peserta_didik")),
            "ruang_rusak_sd_smp": ruang_rusak,
            "total_ruang_sd_smp": total_ruang,
            "persen_rusak_sd_smp": round(persen_rusak_sd_smp, 2),
        })

    # Urutkan peringkat wilayah berdasarkan rasio penerima BANSOS tertinggi.
    if result:
        ranked = sorted(
            result,
            key=lambda r: (-r["rasio_penerima_bansos"], -r["persen_belum_bekerja"]),
        )
        for rank_idx, row in enumerate(ranked, start=1):
            row["prioritas"] = rank_idx
            if rank_idx <= 2:
                row["kategori"] = "Tinggi"
            elif rank_idx <= 5:
                row["kategori"] = "Sedang"
            else:
                row["kategori"] = "Rendah"

    cache.set(cache_key, result, REGIONAL_DATA_CACHE_TTL)

    return result


def pearson_correlation(x_values, y_values):
    """Menghitung korelasi Pearson tanpa library tambahan."""
    if len(x_values) < 2 or len(y_values) < 2:
        return 0

    x_mean = sum(x_values) / len(x_values)
    y_mean = sum(y_values) / len(y_values)

    numerator = sum(
        (x - x_mean) * (y - y_mean)
        for x, y in zip(x_values, y_values)
    )

    x_denominator = sqrt(sum((x - x_mean) ** 2 for x in x_values))
    y_denominator = sqrt(sum((y - y_mean) ** 2 for y in y_values))

    denominator = x_denominator * y_denominator

    if denominator == 0:
        return 0

    return numerator / denominator


@api_view(["GET"])
@permission_classes([IsAuthenticated])
def dashboard_summary(request):
    tahun = request.GET.get("tahun")
    parsed_year_val = _parse_year_param(tahun)
    cache_key = f"dashboard:summary:v7:v{_dashboard_cache_version()}:{parsed_year_val or 'latest'}"
    cached_summary = cache.get(cache_key)
    if cached_summary is not None:
        return JsonResponse(cached_summary)

    data = get_regional_data(tahun=tahun)

    total_penduduk = sum(row["penduduk"] for row in data)
    total_pbi = sum(row["pbi_jk"] for row in data)
    total_pkh = sum(row["pkh"] for row in data)
    total_sembako = sum(row["sembako"] for row in data)
    total_bansos = total_pbi + total_pkh + total_sembako
    total_fasilitas = sum(row["jumlah_fasilitas_kesehatan"] for row in data)
    total_sekolah = sum(row["jumlah_sekolah"] for row in data)
    total_peserta_didik = sum(row["peserta_didik"] for row in data)
    total_kerja = sum(row["tenaga_kerja_total"] for row in data)
    total_bekerja = sum(row["bekerja"] for row in data)
    total_belum_bekerja = sum(row["belum_bekerja"] for row in data)
    persen_bekerja = (total_bekerja / total_kerja * 100) if total_kerja > 0 else 0
    persen_belum_bekerja = (total_belum_bekerja / total_kerja * 100) if total_kerja > 0 else 0
    total_ruang_rusak = sum(row["ruang_rusak_sd_smp"] for row in data)
    total_ruang = sum(row["total_ruang_sd_smp"] for row in data)
    persen_rusak_sd_smp = (total_ruang_rusak / total_ruang * 100) if total_ruang > 0 else 0
    total_disabilitas = sum(row.get("disabilitas", 0) for row in data)
    total_bayi_imunisasi = sum(row.get("total_bayi_terimunisasi", 0) for row in data)
    total_kemiskinan_jiwa = sum(row.get("kemiskinan_jiwa", 0) for row in data)
    total_putus_sekolah = sum(row.get("total_putus_sekolah", 0) for row in data)
    total_anak_tidak_sekolah = sum(row.get("anak_tidak_sekolah", 0) for row in data)
    total_balita_terlayani = sum(row.get("balita_terlayani", 0) for row in data)
    total_ibu_hamil_anc6 = sum(row.get("ibu_hamil_anc6", 0) for row in data)
    total_jkn_aktif = sum(row.get("jkn_aktif", 0) for row in data)
    total_terlantar = sum(row.get("total_terlantar", 0) for row in data)
    total_terlayani = sum(row.get("total_terlayani", 0) for row in data)
    total_pekerja_sosial = sum(row.get("pekerja_sosial", 0) for row in data)
    pendapatan_vals = [row.get("pendapatan_rata_rp", 0) for row in data if row.get("pendapatan_rata_rp", 0) > 0]
    pengeluaran_vals = [row.get("pengeluaran_rata_rp", 0) for row in data if row.get("pengeluaran_rata_rp", 0) > 0]
    avg_pendapatan_rp = round(sum(pendapatan_vals) / len(pendapatan_vals)) if pendapatan_vals else 0
    avg_pengeluaran_rp = round(sum(pengeluaran_vals) / len(pengeluaran_vals)) if pengeluaran_vals else 0

    sector_summary = {
        "pendidikan": {
            "label": "Pendidikan",
            "jumlah_sekolah": int(total_sekolah),
            "peserta_didik": int(total_peserta_didik),
            "ruang_rusak": int(total_ruang_rusak),
            "total_ruang": int(total_ruang),
            "persen_ruang_rusak": round(persen_rusak_sd_smp, 2),
            "putus_sekolah": int(total_putus_sekolah),
            "anak_tidak_sekolah": int(total_anak_tidak_sekolah),
            "total_masalah": int(total_anak_tidak_sekolah + total_putus_sekolah),
            "indikator": [
                {"key": "jumlah_sekolah", "label": "Jumlah Sekolah (SD–SMP–SMA)", "value": int(total_sekolah), "unit": "sekolah"},
                {"key": "peserta_didik", "label": "Peserta Didik", "value": int(total_peserta_didik), "unit": "siswa"},
                {"key": "ruang_rusak", "label": "Ruang Kelas Rusak", "value": int(total_ruang_rusak), "unit": "ruang"},
                {"key": "anak_tidak_sekolah", "label": "Anak Tidak Sekolah", "value": int(total_anak_tidak_sekolah), "unit": "anak"},
                {"key": "putus_sekolah", "label": "Putus Sekolah", "value": int(total_putus_sekolah), "unit": "siswa"},
            ],
        },
        "kesehatan": {
            "label": "Kesehatan",
            "fasilitas_kesehatan": int(total_fasilitas),
            "bayi_imunisasi": int(total_bayi_imunisasi),
            "jkn_aktif": int(total_jkn_aktif),
            "balita_terlayani": int(total_balita_terlayani),
            "ibu_hamil_anc6": int(total_ibu_hamil_anc6),
            "indikator": [
                {"key": "fasilitas_kesehatan", "label": "Fasilitas Kesehatan Aktif", "value": int(total_fasilitas), "unit": "unit"},
                {"key": "bayi_imunisasi", "label": "Bayi Terimunisasi", "value": int(total_bayi_imunisasi), "unit": "bayi"},
                {"key": "jkn_aktif", "label": "Peserta JKN Aktif", "value": int(total_jkn_aktif), "unit": "jiwa"},
                {"key": "balita_terlayani", "label": "Balita Terlayani", "value": int(total_balita_terlayani), "unit": "balita"},
                {"key": "ibu_hamil_anc6", "label": "Ibu Hamil ANC6", "value": int(total_ibu_hamil_anc6), "unit": "ibu"},
            ],
        },
        "ekonomi": {
            "label": "Ekonomi & Tenaga Kerja",
            "tenaga_kerja_total": int(total_kerja),
            "bekerja": int(total_bekerja),
            "belum_bekerja": int(total_belum_bekerja),
            "persen_bekerja": round(persen_bekerja, 2),
            "persen_belum_bekerja": round(persen_belum_bekerja, 2),
            "pendapatan_rata_rp": int(avg_pendapatan_rp),
            "pengeluaran_rata_rp": int(avg_pengeluaran_rp),
            "indikator": [
                {"key": "bekerja", "label": "Penduduk Bekerja", "value": int(total_bekerja), "unit": "jiwa"},
                {"key": "belum_bekerja", "label": "Belum / Tidak Bekerja", "value": int(total_belum_bekerja), "unit": "jiwa"},
                {"key": "pendapatan_rata_rp", "label": "Rata-Rata Pendapatan/Bulan", "value": int(avg_pendapatan_rp), "unit": "Rp"},
                {"key": "pengeluaran_rata_rp", "label": "Rata-Rata Pengeluaran/Bulan", "value": int(avg_pengeluaran_rp), "unit": "Rp"},
            ],
        },
        "sosial": {
            "label": "Sosial & Kemiskinan",
            "total_bansos": int(total_bansos),
            "pbi_jk": int(total_pbi),
            "pkh": int(total_pkh),
            "sembako": int(total_sembako),
            "kemiskinan_jiwa": int(total_kemiskinan_jiwa),
            "kemiskinan_tersedia": bool(total_kemiskinan_jiwa > 0),
            "disabilitas": int(total_disabilitas),
            "total_terlantar": int(total_terlantar),
            "total_terlayani": int(total_terlayani),
            "pekerja_sosial": int(total_pekerja_sosial),
            "indikator": [
                {"key": "total_bansos", "label": "Total Penerima Bansos", "value": int(total_bansos), "unit": "jiwa"},
                {"key": "pbi_jk", "label": "Penerima PBI-JK", "value": int(total_pbi), "unit": "jiwa"},
                {"key": "pkh", "label": "Penerima PKH", "value": int(total_pkh), "unit": "jiwa"},
                {"key": "sembako", "label": "Penerima Sembako", "value": int(total_sembako), "unit": "jiwa"},
                {"key": "kemiskinan_jiwa", "label": "Penduduk Miskin Tercatat", "value": int(total_kemiskinan_jiwa), "unit": "jiwa"},
                {"key": "disabilitas", "label": "Penyandang Disabilitas", "value": int(total_disabilitas), "unit": "jiwa"},
                {"key": "total_terlantar", "label": "Anak & Lansia Terlantar", "value": int(total_terlantar), "unit": "jiwa"},
            ],
        },
    }

    resolved_year = (
        parsed_year_val
        if parsed_year_val is not None
        else (next((r.get("tahun") for r in data if r.get("tahun") is not None), None) or 2026)
    )
    sector_kpi_cards = _build_sector_kpi_cards(resolved_year, sector_summary, data)

    payload = {
        "tahun": resolved_year,
        "kpi": [
            {
                "id": "bansos",
                "icon": "users",
                "color": "rose",
                "title": "Penerima Bansos",
                "value": f"{int(total_bansos):,}".replace(",", "."),
                "change": f"{(total_bansos / total_penduduk * 100):.1f}%".replace(".", ",") if total_penduduk else None,
                "changeType": "neutral",
                "changeLabel": "PBI-JK, PKH & Sembako",
            },
            {
                "id": "pendidikan",
                "icon": "book-open",
                "color": "blue",
                "title": "Pendidikan (SD–SMP–SMA)",
                "value": f"{int(total_peserta_didik):,}".replace(",", "."),
                "change": f"{persen_rusak_sd_smp:.1f}%".replace(".", ","),
                "changeType": "negative" if persen_rusak_sd_smp > 50 else "neutral",
                "changeLabel": f"Ruang kelas SD–SMP–SMA rusak ({int(total_sekolah)} sekolah)",
            },
            {
                "id": "tenaga-kerja",
                "icon": "briefcase",
                "color": "emerald",
                "title": "Tenaga Kerja",
                "value": f"{persen_bekerja:.1f}%".replace(".", ","),
                "change": f"{int(total_bekerja):,}".replace(",", "."),
                "changeType": "positive",
                "changeLabel": f"Bekerja • {persen_belum_bekerja:.1f}%".replace(".", ",") + " belum/tidak bekerja",
            },
            {
                "id": "kesehatan",
                "icon": "heart",
                "color": "amber",
                "title": "Kesehatan",
                "value": f"{int(total_fasilitas):,}".replace(",", "."),
                "change": f"{len(data)} Kec",
                "changeType": "neutral",
                "changeLabel": "Total fasilitas kesehatan aktif",
            },
        ],
        "total_penduduk": total_penduduk,
        "total_penerima_pbi_jk": total_pbi,
        "total_penerima_pkh": total_pkh,
        "total_penerima_sembako": total_sembako,
        "total_bansos": total_bansos,
        "total_fasilitas_kesehatan": total_fasilitas,
        "total_sekolah": total_sekolah,
        "total_peserta_didik": total_peserta_didik,
        "total_ruang_rusak": total_ruang_rusak,
        "total_tenaga_kerja_bekerja": total_bekerja,
        "total_tenaga_kerja_belum_bekerja": total_belum_bekerja,
        "total_disabilitas": total_disabilitas,
        "total_bayi_imunisasi": total_bayi_imunisasi,
        "total_kemiskinan_jiwa": total_kemiskinan_jiwa,
        "total_anak_tidak_sekolah": total_anak_tidak_sekolah,
        "total_putus_sekolah": total_putus_sekolah,
        "total_jkn_aktif": total_jkn_aktif,
        "total_terlantar": total_terlantar,
        "persen_bekerja": round(persen_bekerja, 2),
        "persen_belum_bekerja": round(persen_belum_bekerja, 2),
        "jumlah_kecamatan": len(data),
        "sector_summary": sector_summary,
        "sector_kpi_cards": sector_kpi_cards,
    }
    if data:
        cache.set(cache_key, payload, REGIONAL_DATA_CACHE_TTL)
    return JsonResponse(payload)


@api_view(["GET"])
@permission_classes([IsAuthenticated])
def dashboard_trend(request):
    parsed_year = _parse_year_param(request.GET.get("tahun"))
    cache_key = f"dashboard:trend:v6:v{_dashboard_cache_version()}:{parsed_year or 'latest'}"
    cached_trend = cache.get(cache_key)
    if cached_trend is not None:
        return JsonResponse(cached_trend)

    years_list = [2023, 2024, 2025, 2026]
    data_latest = get_regional_data(tahun=parsed_year)

    bundle_rows = fetch_all("""
        WITH yrs AS (
            SELECT yr FROM (VALUES (2023::integer), (2024::integer), (2025::integer), (2026::integer)) AS t(yr)
        ),
        kec AS (
            SELECT kode_wilayah FROM wilayah WHERE tingkat_wilayah = 'KECAMATAN'
        ),
        pop_y AS (
            SELECT p.tahun AS yr, COALESCE(SUM(p.jumlah), 0) AS tot_pop
            FROM penduduk_jenis_kelamin p
            INNER JOIN kec ON kec.kode_wilayah = p.kode_wilayah
            WHERE p.tahun IN (2023, 2024, 2025, 2026)
            GROUP BY p.tahun
        ),
        ban_y AS (
            SELECT
                b.tahun AS yr,
                COALESCE(SUM(COALESCE(b.jumlah_pbi_jk, 0) + COALESCE(b.jumlah_bansos_pkh, 0) + COALESCE(b.jumlah_bansos_sembako, 0)), 0) AS tot_ban
            FROM bantuan_sosial b
            INNER JOIN kec ON kec.kode_wilayah = b.kode_wilayah
            WHERE b.tahun IN (2023, 2024, 2025, 2026)
            GROUP BY b.tahun
        ),
        kerja_y AS (
            SELECT
                pk.tahun AS yr,
                COALESCE(SUM(pk.jumlah), 0) AS tot_kerja,
                COALESCE(SUM(CASE WHEN pk.kategori_pekerjaan = 'Belum/Tidak Bekerja' THEN pk.jumlah ELSE 0 END), 0) AS tot_belum
            FROM pekerjaan_penduduk pk
            INNER JOIN kec ON kec.kode_wilayah = pk.kode_wilayah
            WHERE pk.tahun IN (2023, 2024, 2025, 2026)
            GROUP BY pk.tahun
        ),
        rusak_y AS (
            SELECT
                k.tahun AS yr,
                COALESCE(SUM(COALESCE(k.ruang_kelas_baik, 0)), 0) AS tot_baik,
                COALESCE(SUM(
                    COALESCE(k.ruang_kelas_rusak_ringan, 0)
                    + COALESCE(k.ruang_kelas_rusak_sedang, 0)
                    + COALESCE(k.ruang_kelas_rusak_berat, 0)
                ), 0) AS tot_rusak
            FROM kerusakan_sarana_pendidikan k
            INNER JOIN sekolah s
                ON TRIM(s.npsn) = TRIM(k.npsn)
               AND s.tahun = k.tahun
            INNER JOIN kec ON kec.kode_wilayah = LEFT(s.kode_wilayah, 6)
            WHERE k.tahun IN (2023, 2024, 2025, 2026)
              AND UPPER(TRIM(s.jenjang_pendidikan)) IN ('SD', 'SMP', 'SMA')
            GROUP BY k.tahun
        ),
        yearly_summary AS (
            SELECT
                yrs.yr,
                COALESCE(pop_y.tot_pop, 0) AS tot_pop,
                COALESCE(ban_y.tot_ban, 0) AS tot_ban,
                COALESCE(rusak_y.tot_rusak, 0) AS tot_rusak,
                (COALESCE(rusak_y.tot_baik, 0) + COALESCE(rusak_y.tot_rusak, 0)) AS tot_ruang,
                COALESCE(kerja_y.tot_belum, 0) AS tot_belum,
                COALESCE(kerja_y.tot_kerja, 0) AS tot_kerja
            FROM yrs
            LEFT JOIN pop_y ON pop_y.yr = yrs.yr
            LEFT JOIN ban_y ON ban_y.yr = yrs.yr
            LEFT JOIN kerja_y ON kerja_y.yr = yrs.yr
            LEFT JOIN rusak_y ON rusak_y.yr = yrs.yr
            ORDER BY yrs.yr ASC
        ),
        pop_growth AS (
            SELECT
                COALESCE(SUM(p.jumlah_202302), 0) AS penduduk_202302,
                COALESCE(SUM(p.jumlah_202401), 0) AS penduduk_202401
            FROM pertumbuhan_penduduk p
            INNER JOIN wilayah w ON w.kode_wilayah = p.kode_wilayah
            WHERE w.tingkat_wilayah = 'KELURAHAN'
              AND p.tahun = COALESCE(%s::integer, (SELECT MAX(tahun) FROM pertumbuhan_penduduk))
        ),
        kem_trend AS (
            SELECT
                b.tahun AS tahun,
                k.nama_wilayah AS kecamatan,
                COALESCE(SUM(b.kemiskinan), 0) AS kemiskinan_jiwa
            FROM bantuan_sosial b
            INNER JOIN wilayah w ON w.kode_wilayah = b.kode_wilayah
            LEFT JOIN wilayah k ON k.kode_wilayah = LEFT(w.kode_wilayah, 6)
            WHERE w.tingkat_wilayah = 'KELURAHAN'
              AND b.tahun IS NOT NULL
              AND k.nama_wilayah IS NOT NULL
            GROUP BY b.tahun, k.nama_wilayah
            HAVING COALESCE(SUM(b.kemiskinan), 0) > 0
            ORDER BY b.tahun ASC, k.nama_wilayah ASC
        )
        SELECT json_build_object(
            'yearly', COALESCE((SELECT json_agg(row_to_json(yearly_summary) ORDER BY yr ASC) FROM yearly_summary), '[]'::json),
            'pop', COALESCE((SELECT row_to_json(pop_growth) FROM pop_growth LIMIT 1), '{}'::json),
            'kem', COALESCE((SELECT json_agg(row_to_json(kem_trend)) FROM kem_trend), '[]'::json)
        ) AS bundle
    """, [parsed_year])

    bundle_raw = bundle_rows[0].get("bundle") if bundle_rows else {}
    if isinstance(bundle_raw, str):
        bundle_raw = json.loads(bundle_raw)
    bundle = bundle_raw if isinstance(bundle_raw, dict) else {}

    yearly_by_yr = {int(r["yr"]): r for r in (bundle.get("yearly") or []) if r.get("yr") is not None}
    yearly_bansos = []
    yearly_sd = []
    yearly_kerja = []
    for yr in years_list:
        r = yearly_by_yr.get(yr)
        if r:
            tot_pop = number(r.get("tot_pop"))
            tot_ban = number(r.get("tot_ban"))
            tot_rusak = number(r.get("tot_rusak"))
            tot_ruang = number(r.get("tot_ruang"))
            tot_belum = number(r.get("tot_belum"))
            tot_kerja = number(r.get("tot_kerja"))
            yearly_bansos.append(round((tot_ban / tot_pop * 100) if tot_pop > 0 else 0, 2))
            yearly_sd.append(round((tot_rusak / tot_ruang * 100) if tot_ruang > 0 else 0, 2))
            yearly_kerja.append(round((tot_belum / tot_kerja * 100) if tot_kerja > 0 else 0, 2))
        else:
            yearly_bansos.append(0.0)
            yearly_sd.append(0.0)
            yearly_kerja.append(0.0)

    pop_row = bundle.get("pop") or {}
    total_2023 = number(pop_row.get("penduduk_202302"))
    total_2024 = number(pop_row.get("penduduk_202401"))
    pop_pct = ((total_2024 - total_2023) / total_2023 * 100) if total_2023 > 0 else 0
    total_imun = sum(r["total_bayi_terimunisasi"] for r in data_latest)

    latest_bansos = yearly_bansos[-1] if yearly_bansos else 0
    latest_sd = yearly_sd[-1] if yearly_sd else 0
    latest_kerja = yearly_kerja[-1] if yearly_kerja else 0

    kem_rows = bundle.get("kem") or []

    kem_years = sorted({int(r["tahun"]) for r in kem_rows})
    kem_lookup = {}
    kem_names = set()
    for r in kem_rows:
        yr = int(r["tahun"])
        kec_name = str(r["kecamatan"]).strip()
        kem_names.add(kec_name)
        kem_lookup[(kec_name, yr)] = int(number(r.get("kemiskinan_jiwa")))

    kec_palette = [
        "#DC2626",
        "#2563EB",
        "#059669",
        "#D97706",
        "#7C3AED",
        "#0891B2",
        "#BE185D",
    ]
    latest_kem_yr = kem_years[-1] if kem_years else None
    sorted_kem_names = sorted(
        kem_names,
        key=lambda n: kem_lookup.get((n, latest_kem_yr), 0) if latest_kem_yr else 0,
        reverse=True,
    )
    poverty_by_kecamatan = {
        "years": [str(y) for y in kem_years],
        "kecamatan": [
            {
                "nama": name,
                "color": kec_palette[idx % len(kec_palette)],
                "data": [kem_lookup.get((name, y), 0) for y in kem_years],
            }
            for idx, name in enumerate(sorted_kem_names)
        ],
    }

    payload = {
        "years": [str(y) for y in years_list],
        "series": [
            {
                "name": "Rasio Bansos (%)",
                "data": yearly_bansos,
                "color": "#2160A6",
            },
            {
                "name": "Kerusakan SD–SMP–SMA (%)",
                "data": yearly_sd,
                "color": "#F59E0B",
            },
            {
                "name": "Belum/Tidak Bekerja (%)",
                "data": yearly_kerja,
                "color": "#10B981",
            },
        ],
        "summary": [
            {
                "name": "Rasio Bansos (%)",
                "color": "#2160A6",
                "colorLabel": "Garis Biru",
                "direction": "up" if len(yearly_bansos) >= 2 and yearly_bansos[-1] >= yearly_bansos[0] else "down",
                "label": f"2026: {latest_bansos:.1f}% dari penduduk".replace(".", ","),
            },
            {
                "name": "Kerusakan SD–SMP–SMA (%)",
                "color": "#F59E0B",
                "colorLabel": "Garis Kuning",
                "direction": "up" if len(yearly_sd) >= 2 and yearly_sd[-1] >= yearly_sd[0] else "down",
                "label": f"2026: rusak {latest_sd:.1f}%".replace(".", ","),
            },
            {
                "name": "Belum/Tidak Bekerja (%)",
                "color": "#10B981",
                "colorLabel": "Garis Hijau",
                "direction": "up" if len(yearly_kerja) >= 2 and yearly_kerja[-1] >= yearly_kerja[0] else "down",
                "label": f"2026: {latest_kerja:.1f}% tenaga kerja".replace(".", ","),
            },
        ],
        "total_2023": total_2023,
        "total_2024": total_2024,
        "pop_pct": round(pop_pct, 2),
        "total_imunisasi": int(total_imun),
        "poverty_by_kecamatan": poverty_by_kecamatan,
    }
    cache.set(cache_key, payload, DASHBOARD_WIDGET_CACHE_TTL)
    return JsonResponse(payload)


@api_view(["GET"])
@permission_classes([IsAuthenticated])
def dashboard_correlation(request):
    cache_ver = _dashboard_cache_version()
    cache_key = f"dashboard:correlation:v5:v{cache_ver}"
    cached_corr = cache.get(cache_key)
    if cached_corr is not None:
        return JsonResponse(cached_corr)

    try:
        overview_cache_key = f"analysis:overview:v6:v{cache_ver}:2025:BOBOT_SETARA"
        overview = cache.get(overview_cache_key)
        top_rows = None
        if overview:
            q1 = next((q for q in overview.get("dua_belas_pertanyaan", []) if q.get("id") == "P1"), None)
            if q1 and q1.get("tabel"):
                top_rows = q1["tabel"][:5]

        if not top_rows:
            from prediction.situah_questions import compute_p1_top_correlations

            top_rows = compute_p1_top_correlations(top_n=5)

        if top_rows:
            matrix = [
                {
                    "variable": f"{r['indikator']} ({r['sektor']})",
                    "score": f"{float(r['spearman_rho']):+.3f}",
                    "numeric_score": round(float(r["spearman_rho"]), 3),
                }
                for r in top_rows
            ]
            highest = matrix[0]
            payload = {
                "matrix": matrix,
                "highest": {
                    **highest,
                    "description": (
                        "Korelasi Spearman indikator multisektor terhadap rasio kemiskinan (panel referensi SITUAH 2023–2025). "
                        "Korelasi tidak membuktikan hubungan sebab-akibat."
                    ),
                },
            }
            cache.set(cache_key, payload, DASHBOARD_WIDGET_CACHE_TTL)
            return JsonResponse(payload)
    except Exception:
        pass

    data = get_regional_data()
    variables = {
        "Pendidikan (Rusak SD–SMP–SMA)": [row["persen_rusak_sd_smp"] for row in data],
        "Tenaga Kerja (Belum Bekerja)": [row["persen_belum_bekerja"] for row in data],
        "Kesehatan (Faskes)": [row["jumlah_fasilitas_kesehatan"] for row in data],
        "Jumlah Penduduk": [row["penduduk"] for row in data],
    }
    target = [row["rasio_penerima_bansos"] for row in data]
    matrix = []
    for name, values in variables.items():
        score = pearson_correlation(values, target)
        matrix.append({
            "variable": name,
            "score": f"{score:+.2f}",
            "numeric_score": round(score, 3),
        })

    highest = max(matrix, key=lambda item: abs(item["numeric_score"])) if matrix else {
        "variable": "Belum tersedia",
        "score": "0.00",
        "numeric_score": 0,
    }
    return JsonResponse({
        "matrix": matrix,
        "highest": {
            **highest,
            "description": (
                "Korelasi Pearson antar-kecamatan terhadap rasio pencatatan penerima BANSOS. "
                "Menunjukkan hubungan statistik, bukan hubungan sebab-akibat."
            ),
        },
    })


@api_view(["GET"])
@permission_classes([IsAuthenticated])
def dashboard_top_insight(request):
    parsed_year = _parse_year_param(request.GET.get("tahun")) or 2026
    cache_key = f"dashboard:top_insight:v5:v{_dashboard_cache_version()}:{parsed_year}"
    cached_insight = cache.get(cache_key)
    if cached_insight is not None:
        return JsonResponse(cached_insight)

    try:
        from prediction.ml_service import run_situah_analysis

        res = run_situah_analysis(tahun=parsed_year)
        analisis = res.get("analisis", [])
        if analisis:
            top1 = analisis[0]
            c01_n = sum(1 for r in analisis if r.get("kode_cluster") == "C01")
            c02_n = sum(1 for r in analisis if r.get("kode_cluster") == "C02")
            total_rek = len(res.get("rekomendasi", []))
            payload = {
                "title": f"Top Insight {parsed_year} • Prioritas #1 TOPSIS: {top1['nama_wilayah']}",
                "text": (
                    f"{top1['nama_wilayah']} menempati peringkat #1 prioritas kebutuhan multisektor "
                    f"(nilai preferensi TOPSIS {float(top1['nilai_preferensi']):.4f}, sektor dominan {top1['sektor_dominan']}, "
                    f"{top1['jumlah_rekomendasi']} usulan program). Model SITUAH v1.1.0 mengelompokkan 36 kelurahan ke "
                    f"C01 ({c01_n} kelurahan) dan C02 ({c02_n} kelurahan) dengan total {total_rek} usulan program lintas sektor."
                ),
            }
            cache.set(cache_key, payload, REGIONAL_DATA_CACHE_TTL)
            return JsonResponse(payload)
    except Exception:
        pass

    data = get_regional_data()
    if not data:
        return JsonResponse({
            "title": "Data belum tersedia",
            "text": "Belum ada data sektoral pada tingkat kecamatan yang dapat dibandingkan.",
        })

    top_wilayah = min(data, key=lambda row: row["prioritas"])
    return JsonResponse({
        "title": f"Top Insight • Rasio BANSOS Tertinggi: {top_wilayah['nama']}",
        "text": (
            f"Kecamatan {top_wilayah['nama']} memiliki rasio pencatatan BANSOS tertinggi ({top_wilayah['rasio_penerima_bansos']:.1f}%), "
            f"proporsi belum/tidak bekerja {top_wilayah['persen_belum_bekerja']:.1f}%, dan kerusakan SD–SMP–SMA {top_wilayah['persen_rusak_sd_smp']:.1f}%."
        ),
    })


@api_view(["GET"])
@permission_classes([IsAuthenticated])
def dashboard_recommendations(request):
    rec_cache_key = f"dashboard:recommendations_top3:v{_dashboard_cache_version()}"
    cached_recs = cache.get(rec_cache_key)
    if cached_recs is not None:
        return JsonResponse(cached_recs, safe=False)

    try:
        from dashboard.models import Recommendation

        top_recs = list(
            Recommendation.objects.filter(source_key__startswith="SITUAH:")
            .order_by("prioritas", "id")[:3]
        )
        if top_recs:
            payload = [
                {
                    "number": idx + 1,
                    "title": rec.judul,
                    "description": f"{rec.lokasi} • {rec.sektor} • OPD: {rec.opd}",
                }
                for idx, rec in enumerate(top_recs)
            ]
            cache.set(rec_cache_key, payload, REGIONAL_DATA_CACHE_TTL)
            return JsonResponse(payload, safe=False)
    except Exception:
        pass

    data = get_regional_data()
    if not data:
        return JsonResponse([], safe=False)

    top_kerja = max(data, key=lambda row: row["persen_belum_bekerja"])
    top_sd = max(data, key=lambda row: row["persen_rusak_sd_smp"])
    top_bansos = max(data, key=lambda row: row["rasio_penerima_bansos"])

    recommendations = [
        {
            "number": 1,
            "title": "Perluas peluang ketenagakerjaan",
            "description": (
                f"Prioritaskan pelatihan kerja dan penyerapan tenaga kerja di {top_kerja['nama']} "
                f"(proporsi belum/tidak bekerja {top_kerja['persen_belum_bekerja']:.1f}%)."
            ),
        },
        {
            "number": 2,
            "title": "Perkuat rehabilitasi sarana SD–SMP–SMA",
            "description": (
                f"Verifikasi kondisi ruang kelas SD–SMP–SMA di {top_sd['nama']} "
                f"(tingkat kerusakan {top_sd['persen_rusak_sd_smp']:.1f}%) bersama Dinas Pendidikan."
            ),
        },
        {
            "number": 3,
            "title": "Validasi data bansos & layanan kesehatan",
            "description": (
                f"Evaluasi pencatatan PBI-JK, PKH, dan Sembako di {top_bansos['nama']} "
                f"(rasio {top_bansos['rasio_penerima_bansos']:.1f}%) serta pemantauan kesehatan kota."
            ),
        },
    ]

    return JsonResponse(recommendations, safe=False)


@api_view(["GET"])
@permission_classes([IsAuthenticated])
def dashboard_map(request):
    parsed_year = _parse_year_param(request.GET.get("tahun"))
    data = get_regional_data(tahun=parsed_year)

    return JsonResponse({
        "tahun": parsed_year or 2026,
        "wilayah": data,
        "indikator": "rasio_penerima_bansos",
        "keterangan": (
            "Peta sebaran rasio penerima BANSOS (PBI-JK, PKH, Sembako) terhadap jumlah penduduk "
            "beserta proporsi tenaga kerja (belum/tidak bekerja), kerusakan SD–SMP–SMA, dan disabilitas per kecamatan."
        ),
    })


GEO_CACHE_KEY = "dashboard:geo_kecamatan:v3"


@api_view(["GET"])
@permission_classes([IsAuthenticated])
def geo_kecamatan(request):
    """Menyajikan batas wilayah GeoJSON 7 kecamatan Kota Dumai."""
    cached = cache.get(GEO_CACHE_KEY)
    if cached is not None:
        return JsonResponse(cached)

    candidates = [
        Path(settings.BASE_DIR).parent / "frontend" / "public" / "geo" / "dumai-kecamatan.geojson",
        Path(settings.BASE_DIR) / "static" / "geo" / "dumai-kecamatan.geojson",
    ]
    geojson_path = next((p for p in candidates if p.exists()), None)
    if geojson_path is None:
        return JsonResponse(
            {"detail": "Berkas GeoJSON kecamatan Kota Dumai tidak ditemukan."},
            status=404,
        )

    with geojson_path.open("r", encoding="utf-8") as fp:
        data = json.load(fp)

    cache.set(GEO_CACHE_KEY, data, timeout=3600)
    return JsonResponse(data)
