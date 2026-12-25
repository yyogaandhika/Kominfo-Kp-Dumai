import base64
import binascii
import json
import re

from django.contrib.auth import get_user_model
from django.contrib.auth.models import Group
from django.core.cache import cache
from django.core.exceptions import ValidationError
from django.core.validators import validate_email
from django.db import connection, transaction
from django.http import JsonResponse
from django.utils import timezone
from django.views.decorators.csrf import csrf_protect
from django.views.decorators.http import require_http_methods, require_POST
from dashboard.audit import record_activity

from .backends import (
    USERS_COLLECTION_CACHE_KEY,
    get_user_group_names,
    user_has_group,
)
from .lockout import lock_status_payload, reset_lockout_state
from .models import UserProfile

User = get_user_model()

ROLE_MAPPING = {
    "Admin": "admin",
    "Operator": "operator",
    "Viewer": "viewer",
}

REVERSE_ROLE_MAPPING = {
    value: key for key, value in ROLE_MAPPING.items()
}


def json_body(request):
    try:
        data = json.loads(request.body or "{}")
        return data if isinstance(data, dict) else None
    except (json.JSONDecodeError, UnicodeDecodeError):
        return None


def admin_required(request):
    if not request.user.is_authenticated:
        return JsonResponse(
            {"detail": "Silakan login terlebih dahulu."},
            status=401,
        )

    if not (
        request.user.is_superuser
        or user_has_group(request.user, "Admin")
    ):
        return JsonResponse(
            {"detail": "Anda tidak memiliki hak akses untuk mengelola pengguna."},
            status=403,
        )

    return None


def get_role(user):
    groups = get_user_group_names(user)

    for group in groups:
        if group in ROLE_MAPPING:
            return ROLE_MAPPING[group]

    return None


MAX_AVATAR_BYTES = 350 * 1024
DATA_IMAGE_RE = re.compile(
    r"^data:image/(png|jpeg|jpg|webp);base64,([A-Za-z0-9+/=]+)$",
    re.IGNORECASE,
)


def validate_avatar_data(raw_avatar):
    """Validasi data URI gambar profil (PNG/JPG/WebP) dengan batas ukuran aman."""
    if raw_avatar is None or raw_avatar == "":
        return "", None
    if not isinstance(raw_avatar, str):
        return None, "Format foto profil tidak valid."

    cleaned = raw_avatar.strip()
    if not cleaned:
        return "", None

    match = DATA_IMAGE_RE.match(cleaned)
    if not match:
        return None, "Foto profil harus berupa gambar PNG, JPG, atau WebP yang valid."

    try:
        decoded = base64.b64decode(match.group(2), validate=True)
    except (binascii.Error, ValueError):
        return None, "Data foto profil rusak atau tidak valid."

    if len(decoded) > MAX_AVATAR_BYTES:
        return None, "Ukuran foto profil melebihi batas maksimal 350 KB setelah kompresi."

    return cleaned, None


def serialize_user(user):
    profile = getattr(user, "profile", None)
    if profile is None:
        profile, _ = UserProfile.objects.get_or_create(user=user)

    return {
        "id": user.id,
        "username": user.username,
        "name": user.first_name.strip() or user.username,
        "email": user.email,
        "role": get_role(user),
        "instansi": profile.instansi,
        "jabatan": profile.jabatan,
        "is_active": user.is_active,
        **lock_status_payload(profile),
        "password_reset_requested": bool(profile.password_reset_requested),
        "password_reset_requested_at": (
            timezone.localtime(profile.password_reset_requested_at).isoformat()
            if profile.password_reset_requested and profile.password_reset_requested_at
            else None
        ),
        "password_reset_note": profile.password_reset_note if profile.password_reset_requested else "",
        "avatar": profile.avatar_data or "",
    }


def generate_username(email):
    base = email.split("@")[0].lower()
    base = re.sub(r"[^a-z0-9._-]", "", base)
    base = base[:140] or "pengguna"

    username = base
    number = 1

    while User.objects.filter(username=username).exists():
        suffix = str(number)
        username = f"{base[:150 - len(suffix)]}{suffix}"
        number += 1

    return username


def validate_user_data(data, creating=False):
    name = data.get("name")
    email = data.get("email")
    role = data.get("role")
    instansi = data.get("instansi")
    jabatan = data.get("jabatan")
    password = data.get("password")

    if creating and not password:
        return None, "Password wajib diisi."

    if creating:
        required_fields = {
            "name": name,
            "email": email,
            "role": role,
            "instansi": instansi,
            "jabatan": jabatan,
        }

        missing = [
            field for field, value in required_fields.items()
            if not isinstance(value, str) or not value.strip()
        ]

        if missing:
            return None, (
                f"Data wajib belum lengkap: {', '.join(missing)}."
            )

    if name is not None:
        if not isinstance(name, str) or len(name.strip()) < 3:
            return None, "Nama minimal 3 karakter."

        if len(name.strip()) > 60:
            return None, "Nama maksimal 60 karakter."

    if email is not None:
        if not isinstance(email, str):
            return None, "Format email tidak valid."

        email = email.strip().lower()

        try:
            validate_email(email)
        except ValidationError:
            return None, "Format email tidak valid."

    if role is not None and role not in REVERSE_ROLE_MAPPING:
        return None, "Role harus admin, operator, atau viewer."

    if instansi is not None:
        if not isinstance(instansi, str) or len(instansi.strip()) < 2:
            return None, "Instansi minimal 2 karakter."

    if jabatan is not None:
        if not isinstance(jabatan, str):
            return None, "Format jabatan tidak valid."

        if creating and len(jabatan.strip()) < 2:
            return None, "Jabatan minimal 2 karakter."

    if password is not None and password != "":
        if not isinstance(password, str) or len(password) < 6:
            return None, "Password minimal 6 karakter."

    avatar_cleaned = None
    if "avatar" in data:
        avatar_cleaned, avatar_error = validate_avatar_data(data.get("avatar"))
        if avatar_error:
            return None, avatar_error

    return {
        "name": name.strip() if isinstance(name, str) else name,
        "email": email,
        "role": role,
        "instansi": instansi.strip() if isinstance(instansi, str) else instansi,
        "jabatan": jabatan.strip() if isinstance(jabatan, str) else jabatan,
        "password": password,
        "avatar": avatar_cleaned,
    }, None


@csrf_protect
@require_http_methods(["GET", "POST"])
def users_collection(request):
    denied = admin_required(request)
    if denied:
        return denied

    if request.method == "GET":
        use_cache = not connection.in_atomic_block
        if use_cache:
            cached_payload = cache.get(USERS_COLLECTION_CACHE_KEY)
            if cached_payload is not None:
                return JsonResponse(cached_payload)

        users = list(
            User.objects.select_related("profile")
            .prefetch_related("groups")
            .order_by("id")
        )
        results = [serialize_user(user) for user in users]
        payload = {
            "count": len(results),
            "results": results,
        }
        has_active_timer = any(
            item.get("is_locked") or item.get("in_cooldown")
            for item in results
        )
        if use_cache and not has_active_timer:
            cache.set(USERS_COLLECTION_CACHE_KEY, payload, timeout=60)
        return JsonResponse(payload)

    data = json_body(request)
    if data is None:
        return JsonResponse(
            {"detail": "Format JSON tidak valid."},
            status=400,
        )

    validated, error = validate_user_data(data, creating=True)
    if error:
        return JsonResponse({"detail": error}, status=400)

    required_fields = ["name", "email", "role", "instansi", "jabatan"]
    missing = [
        field for field in required_fields
        if validated.get(field) is None
    ]

    if missing:
        return JsonResponse(
            {"detail": f"Data wajib belum lengkap: {', '.join(missing)}."},
            status=400,
        )

    if User.objects.filter(email__iexact=validated["email"]).exists():
        return JsonResponse(
            {"detail": "Email sudah digunakan."},
            status=400,
        )

    try:
        with transaction.atomic():
            username = generate_username(validated["email"])

            user = User.objects.create_user(
                username=username,
                email=validated["email"],
                password=validated["password"],
                first_name=validated["name"],
            )

            group = Group.objects.get(name=REVERSE_ROLE_MAPPING[validated["role"]])
            user.groups.set([group])

            UserProfile.objects.create(
                user=user,
                instansi=validated["instansi"],
                jabatan=validated["jabatan"],
                avatar_data=validated.get("avatar") or "",
            )

        record_activity(
            request,
            "menambahkan akun pengguna baru",
            f"{user.first_name or user.username} ({validated['role']})",
            "Pengguna",
        )

        return JsonResponse(
            {
                "detail": "Pengguna berhasil dibuat.",
                **serialize_user(user),
            },
            status=201,
        )

    except Group.DoesNotExist:
        return JsonResponse(
            {"detail": "Grup role belum tersedia di database."},
            status=500,
        )


@csrf_protect
@require_http_methods(["GET", "PATCH", "DELETE"])
def user_detail(request, user_id):
    denied = admin_required(request)
    if denied:
        return denied

    try:
        user = User.objects.get(pk=user_id)
    except User.DoesNotExist:
        return JsonResponse(
            {"detail": "Pengguna tidak ditemukan."},
            status=404,
        )

    if request.method == "GET":
        return JsonResponse(serialize_user(user))

    if request.method == "DELETE":
        if user.id == request.user.id:
            return JsonResponse(
                {"detail": "Anda tidak dapat menghapus akun sendiri."},
                status=400,
            )

        if get_role(user) == "admin":
            active_admins = User.objects.filter(
                is_active=True,
                groups__name="Admin",
            ).distinct().count()

            if active_admins <= 1:
                return JsonResponse(
                    {"detail": "Tidak dapat menghapus Admin aktif terakhir."},
                    status=400,
                )

        deleted_label = f"{user.first_name or user.username} ({user.email})"
        user.delete()

        record_activity(
            request,
            "menghapus akun pengguna",
            deleted_label,
            "Pengguna",
        )

        return JsonResponse({
            "detail": "Pengguna berhasil dihapus.",
        })

    data = json_body(request)
    if data is None:
        return JsonResponse(
            {"detail": "Format JSON tidak valid."},
            status=400,
        )

    validated, error = validate_user_data(data)
    if error:
        return JsonResponse({"detail": error}, status=400)

    if "email" in data:
        if not validated["email"]:
            return JsonResponse(
                {"detail": "Email tidak boleh kosong."},
                status=400,
            )

        if User.objects.filter(
            email__iexact=validated["email"]
        ).exclude(pk=user.id).exists():
            return JsonResponse(
                {"detail": "Email sudah digunakan pengguna lain."},
                status=400,
            )

    if user.id == request.user.id and validated.get("role"):
        if validated["role"] != get_role(user):
            return JsonResponse(
                {"detail": "Anda tidak dapat mengubah role akun sendiri."},
                status=400,
            )

    if (
        get_role(user) == "admin"
        and validated.get("role")
        and validated["role"] != "admin"
    ):
        active_admins = User.objects.filter(
            is_active=True,
            groups__name="Admin",
        ).distinct().count()

        if active_admins <= 1:
            return JsonResponse(
                {"detail": "Tidak dapat menurunkan role Admin aktif terakhir."},
                status=400,
            )

    with transaction.atomic():
        if "name" in data:
            user.first_name = validated["name"]

        if "email" in data:
            user.email = validated["email"]

        if validated.get("password"):
            user.set_password(validated["password"])

        user.save()

        if "role" in data:
            group = Group.objects.get(
                name=REVERSE_ROLE_MAPPING[validated["role"]]
            )
            user.groups.set([group])

        profile, _ = UserProfile.objects.get_or_create(user=user)

        if "instansi" in data:
            profile.instansi = validated["instansi"]

        if "jabatan" in data:
            profile.jabatan = validated["jabatan"]

        if "avatar" in data:
            profile.avatar_data = validated.get("avatar") or ""

        if validated.get("password"):
            reset_lockout_state(profile, save=False)
            profile.password_reset_requested = False
            profile.password_reset_requested_at = None
            profile.password_reset_note = ""

        profile.save()

    record_activity(
        request,
        "memperbarui profil/akses pengguna",
        f"{user.first_name or user.username} ({user.email})",
        "Pengguna",
    )

    return JsonResponse({
        "detail": "Data pengguna berhasil diperbarui.",
        **serialize_user(user),
    })


@csrf_protect
@require_POST
def unlock_user_account(request, user_id):
    denied = admin_required(request)
    if denied:
        return denied

    try:
        user = User.objects.get(pk=user_id)
    except User.DoesNotExist:
        return JsonResponse(
            {"detail": "Pengguna tidak ditemukan."},
            status=404,
        )

    profile, _ = UserProfile.objects.get_or_create(user=user)
    reset_lockout_state(profile, save=True)

    record_activity(
        request,
        "memulihkan akun yang dibekukan",
        f"{user.first_name or user.username} ({user.email})",
        "Keamanan",
    )

    return JsonResponse({
        "detail": f"Akun {user.email} berhasil dipulihkan dan dapat login kembali.",
        **serialize_user(user),
    })
