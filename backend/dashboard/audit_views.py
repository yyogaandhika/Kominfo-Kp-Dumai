import ctypes
import json
import os
import platform
from ctypes import wintypes
from datetime import datetime, timedelta

from django.contrib.auth import get_user_model
from django.core.cache import cache
from django.db import connection
from django.utils import timezone
from rest_framework import status
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from authentication.backends import user_has_group
from .audit import record_system_log
from .models import ActivityLog, Recommendation, Report, SystemLog

User = get_user_model()

ACTIVITY_CACHE_KEY = "audit:activity_logs_base"
ACTIVITY_CACHE_TTL = 300
SYSTEM_LOGS_CACHE_KEY = "system_logs:base:v1"
SYSTEM_LOGS_CACHE_TTL = 10


def _date_group_label(dt) -> str:
    local_date = timezone.localtime(dt).date()
    today = timezone.localdate()
    if local_date == today:
        return "HARI INI"
    if local_date == today - timedelta(days=1):
        return "KEMARIN"
    if local_date >= today - timedelta(days=7):
        return "MINGGU LALU"
    return "LAINNYA"


def _ensure_initial_activity_logs():
    if ActivityLog.objects.exists():
        return
    try:
        from data_management.models import DatasetUpload

        for ds in DatasetUpload.objects.order_by("-created_at")[:5]:
            ActivityLog.objects.create(
                user=None,
                user_name=ds.uploader or "Admin",
                action="memproses data sektoral" if ds.status == "success" else "mengunggah berkas dataset",
                target=ds.name,
                module="Pengolahan Data",
            )
    except Exception:
        pass

    for rep in Report.objects.order_by("-created_at")[:3]:
        ActivityLog.objects.create(
            user=rep.created_by,
            user_name=(
                (rep.created_by.first_name or rep.created_by.username)
                if rep.created_by
                else "Admin SI TUAH"
            ),
            action="menerbitkan dokumen laporan baru",
            target=rep.title,
            module="Laporan",
        )

    for rec in Recommendation.objects.filter(status="diterapkan").order_by("-updated_at")[:3]:
        ActivityLog.objects.create(
            user=None,
            user_name="Admin SI TUAH",
            action="menerapkan rekomendasi kebijakan",
            target=rec.judul,
            module="Rekomendasi",
        )

    if not ActivityLog.objects.exists():
        ActivityLog.objects.create(
            user=None,
            user_name="Sistem SI TUAH",
            action="menginisialisasi modul audit aktivitas SPBE",
            target="Basis Data Kota Dumai",
            module="Pengolahan Data",
        )


def _load_activity_base():
    today_str = timezone.localdate().isoformat()
    cached = cache.get(ACTIVITY_CACHE_KEY)
    if cached is not None and cached.get("today") == today_str:
        return cached

    rows = list(
        ActivityLog.objects.order_by("-created_at").values(
            "id",
            "user_id",
            "user_name",
            "action",
            "target",
            "module",
            "created_at",
        )[:200]
    )
    if not rows:
        _ensure_initial_activity_logs()
        rows = list(
            ActivityLog.objects.order_by("-created_at").values(
                "id",
                "user_id",
                "user_name",
                "action",
                "target",
                "module",
                "created_at",
            )[:200]
        )

    user_ids = sorted({r["user_id"] for r in rows if r.get("user_id") is not None})
    avatars_by_uid = {}
    total_logs = len(rows)
    data_modifications = 0
    policies_applied = 0
    active_users = 0

    with connection.cursor() as cursor:
        if user_ids:
            uid_placeholders = ", ".join(["%s"] * len(user_ids))
            cursor.execute(
                f"""
                SELECT
                    (SELECT COUNT(*) FROM dashboard_activity_log) AS total_logs,
                    (SELECT COUNT(*) FROM dashboard_activity_log WHERE module = 'Pengolahan Data') AS data_mods,
                    (SELECT COUNT(*) FROM dashboard_recommendation WHERE status = 'diterapkan') AS policies_applied,
                    (SELECT COUNT(*) FROM auth_user WHERE is_active = TRUE) AS active_users,
                    COALESCE(
                        (
                            SELECT json_object_agg(user_id::text, COALESCE(avatar_data, ''))
                            FROM authentication_userprofile
                            WHERE user_id IN ({uid_placeholders})
                        ),
                        '{{}}'::json
                    ) AS avatars_json
                """,
                user_ids,
            )
        else:
            cursor.execute(
                """
                SELECT
                    (SELECT COUNT(*) FROM dashboard_activity_log) AS total_logs,
                    (SELECT COUNT(*) FROM dashboard_activity_log WHERE module = 'Pengolahan Data') AS data_mods,
                    (SELECT COUNT(*) FROM dashboard_recommendation WHERE status = 'diterapkan') AS policies_applied,
                    (SELECT COUNT(*) FROM auth_user WHERE is_active = TRUE) AS active_users,
                    '{}'::json AS avatars_json
                """
            )
        agg_row = cursor.fetchone()
        if agg_row:
            total_logs = int(agg_row[0] or 0)
            data_modifications = int(agg_row[1] or 0)
            policies_applied = int(agg_row[2] or 0)
            active_users = int(agg_row[3] or 0)
            raw_avatars = agg_row[4]
            if isinstance(raw_avatars, str):
                raw_avatars = json.loads(raw_avatars)
            if isinstance(raw_avatars, dict):
                avatars_by_uid = {int(k): (v or "") for k, v in raw_avatars.items()}

    results = []
    for log in rows:
        created_at = log["created_at"]
        local_dt = timezone.localtime(created_at)
        date_group = _date_group_label(created_at)
        time_str = (
            local_dt.strftime("%H:%M")
            if date_group in {"HARI INI", "KEMARIN"}
            else local_dt.strftime("%d %b %H:%M")
        )
        uid = log.get("user_id")
        avatar = avatars_by_uid.get(uid, "") if uid is not None else ""
        results.append({
            "id": log["id"],
            "dateGroup": date_group,
            "time": time_str,
            "user": log["user_name"],
            "action": log["action"],
            "target": log["target"],
            "module": log["module"],
            "avatar": avatar,
            "createdAt": local_dt.isoformat(),
        })

    payload = {
        "today": today_str,
        "today_count": sum(1 for item in results if item["dateGroup"] == "HARI INI"),
        "results": results,
        "summary": {
            "total": total_logs or len(results),
            "data_modifications": data_modifications,
            "policies_applied": policies_applied,
            "active_users": active_users,
        },
    }
    cache.set(ACTIVITY_CACHE_KEY, payload, timeout=ACTIVITY_CACHE_TTL)
    return payload


@api_view(["GET"])
@permission_classes([IsAuthenticated])
def activity_log_list(request):
    base = _load_activity_base()
    results = base["results"]

    q = (request.GET.get("q") or "").strip().lower()
    module = (request.GET.get("module") or "").strip()
    date_group_filter = (request.GET.get("dateGroup") or "").strip()

    if q or (module and module != "Semua Modul") or (date_group_filter and date_group_filter != "Semua Waktu"):
        filtered = []
        for item in results:
            if q and not (
                q in item["target"].lower()
                or q in item["action"].lower()
                or q in item["user"].lower()
            ):
                continue
            if module and module != "Semua Modul" and item["module"].lower() != module.lower():
                continue
            if date_group_filter and date_group_filter != "Semua Waktu" and item["dateGroup"] != date_group_filter:
                continue
            filtered.append(item)
        results = filtered

    return Response({
        "count": len(results),
        "today": base.get("today") or timezone.localdate().isoformat(),
        "today_count": base.get("today_count", 0),
        "results": results,
        "summary": base["summary"],
    })


def _get_memory_stats():
    """
    Mengukur memori proses Django (RSS) serta memori total sistem host (Windows).
    Menampilkan pemisahan jelas agar tidak tertukar dengan penggunaan RAM aplikasi lain di OS.
    """
    django_mb = None
    total_gb = None
    used_gb = None
    sys_pct = None

    if platform.system() == "Windows":
        try:
            class PROCESS_MEMORY_COUNTERS(ctypes.Structure):
                _fields_ = [
                    ("cb", wintypes.DWORD),
                    ("PageFaultCount", wintypes.DWORD),
                    ("PeakWorkingSetSize", ctypes.c_size_t),
                    ("WorkingSetSize", ctypes.c_size_t),
                    ("QuotaPeakPagedPoolUsage", ctypes.c_size_t),
                    ("QuotaPagedPoolUsage", ctypes.c_size_t),
                    ("QuotaPeakNonPagedPoolUsage", ctypes.c_size_t),
                    ("QuotaNonPagedPoolUsage", ctypes.c_size_t),
                    ("PagefileUsage", ctypes.c_size_t),
                    ("PeakPagefileUsage", ctypes.c_size_t),
                ]

            k32 = ctypes.WinDLL("kernel32", use_last_error=True)
            k32.GetCurrentProcess.restype = wintypes.HANDLE
            k32.K32GetProcessMemoryInfo.argtypes = [
                wintypes.HANDLE,
                ctypes.POINTER(PROCESS_MEMORY_COUNTERS),
                wintypes.DWORD,
            ]
            k32.K32GetProcessMemoryInfo.restype = wintypes.BOOL

            pmc = PROCESS_MEMORY_COUNTERS()
            pmc.cb = ctypes.sizeof(pmc)
            if k32.K32GetProcessMemoryInfo(k32.GetCurrentProcess(), ctypes.byref(pmc), pmc.cb):
                django_mb = pmc.WorkingSetSize / (1024 * 1024)
        except Exception:
            pass

        try:
            class MEMORYSTATUSEX(ctypes.Structure):
                _fields_ = [
                    ("dwLength", ctypes.c_ulong),
                    ("dwMemoryLoad", ctypes.c_ulong),
                    ("ullTotalPhys", ctypes.c_ulonglong),
                    ("ullAvailPhys", ctypes.c_ulonglong),
                    ("ullTotalPageFile", ctypes.c_ulonglong),
                    ("ullAvailPageFile", ctypes.c_ulonglong),
                    ("ullTotalVirtual", ctypes.c_ulonglong),
                    ("ullAvailVirtual", ctypes.c_ulonglong),
                    ("ullAvailExtendedVirtual", ctypes.c_ulonglong),
                ]

            stat = MEMORYSTATUSEX()
            stat.dwLength = ctypes.sizeof(stat)
            if ctypes.windll.kernel32.GlobalMemoryStatusEx(ctypes.byref(stat)):
                total_gb = stat.ullTotalPhys / (1024 ** 3)
                used_gb = (stat.ullTotalPhys - stat.ullAvailPhys) / (1024 ** 3)
                sys_pct = int(stat.dwMemoryLoad)
        except Exception:
            pass

    if django_mb is not None and total_gb:
        django_pct = (django_mb / (total_gb * 1024)) * 100.0
        ram_display = f"{django_mb:.0f} MB"
        ram_percent = f"{django_pct:.1f}%"
        ram_hint = f"OS Host: {used_gb:.1f}/{total_gb:.0f} GB ({sys_pct}%)"
        return ram_display, ram_percent, ram_hint

    if total_gb is not None:
        return (
            f"{used_gb:.1f} / {total_gb:.0f} GB".replace(".", ","),
            f"{sys_pct}%",
            "Memori Sistem Host",
        )

    return "128 MB", "1,6%", "Proses Backend Django"


def _get_db_connections():
    cached = cache.get("system_logs:db_pool")
    if cached is not None:
        return cached
    try:
        with connection.cursor() as cursor:
            cursor.execute(
                """
                SELECT
                    (SELECT count(*) FROM pg_stat_activity WHERE datname = current_database()),
                    current_setting('max_connections')::int
                """
            )
            row = cursor.fetchone()
            res = (int(row[0] or 1), int(row[1] or 60))
            cache.set("system_logs:db_pool", res, timeout=15)
            return res
    except Exception:
        return 1, 60


def _ensure_initial_system_logs():
    if SystemLog.objects.exists():
        return
    record_system_log(
        level="SUCCESS",
        source="Database-PG",
        message="Koneksi basis data PostgreSQL Supabase terverifikasi dan siap melayani kueri sektoral.",
    )
    record_system_log(
        level="INFO",
        source="Policy-Engine",
        message="Modul klaster K-Means & analisis statistik sektoral aktif.",
    )
    record_system_log(
        level="INFO",
        source="Django-Core",
        message="Sistem monitoring telemetri Log Sistem diaktifkan.",
    )


def _is_admin_user(user) -> bool:
    return bool(
        user
        and user.is_authenticated
        and (user.is_superuser or user_has_group(user, "Admin"))
    )


def _fetch_system_logs_bundle():
    use_cache = not connection.in_atomic_block
    if use_cache:
        cached = cache.get(SYSTEM_LOGS_CACHE_KEY)
        if cached is not None:
            return cached

    def _query_bundle():
        with connection.cursor() as cursor:
            cursor.execute(
                """
                WITH recent AS (
                    SELECT id, level, source, message, created_at
                    FROM dashboard_system_log
                    ORDER BY created_at DESC, id DESC
                    LIMIT 150
                ),
                stats AS (
                    SELECT
                        AVG(duration_ms) AS avg_ms,
                        COUNT(*) FILTER (WHERE level = 'ERROR') AS error_count
                    FROM dashboard_system_log
                )
                SELECT
                    COALESCE(
                        (
                            SELECT json_agg(
                                json_build_object(
                                    'id', id,
                                    'level', level,
                                    'source', source,
                                    'message', message,
                                    'created_at', created_at
                                )
                                ORDER BY created_at DESC, id DESC
                            )
                            FROM recent
                        ),
                        '[]'::json
                    ) AS entries_json,
                    (SELECT avg_ms FROM stats) AS avg_ms,
                    (SELECT error_count FROM stats) AS error_count,
                    (SELECT count(*) FROM pg_stat_activity WHERE datname = current_database()) AS active_conn,
                    current_setting('max_connections')::int AS max_conn
                """
            )
            return cursor.fetchone()

    row = _query_bundle()
    raw_entries = row[0] if row else []
    if isinstance(raw_entries, str):
        raw_entries = json.loads(raw_entries)
    entries = raw_entries or []

    if not entries:
        _ensure_initial_system_logs()
        row = _query_bundle()
        raw_entries = row[0] if row else []
        if isinstance(raw_entries, str):
            raw_entries = json.loads(raw_entries)
        entries = raw_entries or []

    formatted_entries = []
    for entry in entries:
        raw_dt = entry.get("created_at")
        if isinstance(raw_dt, str):
            try:
                parsed_dt = datetime.fromisoformat(raw_dt.replace("Z", "+00:00"))
                time_str = timezone.localtime(parsed_dt).strftime("%H:%M:%S")
            except Exception:
                time_str = raw_dt[11:19] if len(raw_dt) >= 19 else "00:00:00"
        elif raw_dt is not None:
            time_str = timezone.localtime(raw_dt).strftime("%H:%M:%S")
        else:
            time_str = "00:00:00"
        formatted_entries.append({
            "id": entry["id"],
            "time": time_str,
            "level": entry["level"],
            "source": entry["source"],
            "msg": entry["message"],
        })

    avg_ms = row[1] if row else None
    error_count = int(row[2] or 0) if row else 0
    active_conn = int(row[3] or 1) if row else 1
    max_conn = int(row[4] or 60) if row else 60
    cache.set("system_logs:db_pool", (active_conn, max_conn), timeout=15)

    bundle = {
        "entries": formatted_entries,
        "avg_latency": int(round(float(avg_ms))) if avg_ms is not None else 35,
        "error_recent": error_count,
        "active_conn": active_conn,
        "max_conn": max_conn,
    }
    if use_cache:
        cache.set(SYSTEM_LOGS_CACHE_KEY, bundle, timeout=SYSTEM_LOGS_CACHE_TTL)
    return bundle


@api_view(["GET", "DELETE"])
@permission_classes([IsAuthenticated])
def system_logs_view(request):
    if not _is_admin_user(request.user):
        return Response(
            {"detail": "Halaman log sistem hanya dapat diakses oleh Admin."},
            status=status.HTTP_403_FORBIDDEN,
        )

    if request.method == "DELETE":
        SystemLog.objects.all().delete()
        cache.delete(SYSTEM_LOGS_CACHE_KEY)
        record_system_log(
            level="INFO",
            source="Django-Core",
            message=f"Konsol log dibersihkan oleh {request.user.first_name or request.user.username}.",
        )
        return Response({"success": True, "logs": []})

    bundle = _fetch_system_logs_bundle()
    entries = bundle["entries"]

    level = (request.GET.get("level") or "").strip().upper()
    q = (request.GET.get("q") or "").strip().lower()

    if level and level != "ALL" or q:
        logs_payload = [
            entry
            for entry in entries
            if (not level or level == "ALL" or entry["level"] == level)
            and (not q or q in entry["msg"].lower() or q in entry["source"].lower())
        ]
    else:
        logs_payload = entries

    avg_latency = bundle["avg_latency"]
    active_conn = bundle["active_conn"]
    max_conn = bundle["max_conn"]
    ram_display, ram_pct, ram_hint = _get_memory_stats()
    cpu_cores = os.cpu_count() or 4

    error_recent = bundle["error_recent"]
    gateway_val = "200 OK" if error_recent == 0 else f"{error_recent} Err"

    return Response({
        "logs": logs_payload,
        "telemetry": {
            "gateway_status": gateway_val,
            "gateway_hint": f"Rata-rata Latensi {avg_latency}ms",
            "gateway_badge": "Online",
            "db_connections": f"{active_conn} / {max_conn}",
            "db_hint": "Pool Koneksi PostgreSQL",
            "db_badge": "Normal",
            "cpu_value": f"{cpu_cores} Core",
            "cpu_hint": f"{cpu_cores} vCPU Aktif",
            "cpu_badge": "Stabil",
            "ram_display": ram_display,
            "ram_percent": ram_pct,
            "ram_hint": ram_hint,
        },
    })
