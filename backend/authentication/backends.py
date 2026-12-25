"""Backend autentikasi dengan cache user + profile + groups yang aman terhadap mutasi."""

from django.contrib.auth import get_user_model
from django.contrib.auth.backends import ModelBackend
from django.core.cache import cache, caches
from django.db import connection
from django.db.models.signals import m2m_changed, post_delete, post_save

AUTH_USER_CACHE_ALIAS = "sessions"
AUTH_USER_CACHE_TTL = 60
USERS_COLLECTION_CACHE_KEY = "users:collection:v1"
ACTIVITY_CACHE_KEY = "audit:activity_logs_base"


def _auth_cache():
    try:
        return caches[AUTH_USER_CACHE_ALIAS]
    except Exception:
        return cache


def invalidate_user_auth_cache(user_id=None) -> None:
    if user_id is not None:
        _auth_cache().delete(f"auth:user:v1:{user_id}")


def invalidate_users_list_cache() -> None:
    cache.delete(USERS_COLLECTION_CACHE_KEY)


def get_user_group_names(user) -> list[str]:
    """Ambil daftar nama group user dari prefetch cache jika tersedia, tanpa query tambahan."""
    prefetched = getattr(user, "_prefetched_objects_cache", None)
    if isinstance(prefetched, dict) and "groups" in prefetched:
        return [g.name for g in prefetched["groups"]]
    groups_rel = getattr(user, "groups", None)
    if groups_rel is None:
        return []
    if hasattr(groups_rel, "values_list"):
        return list(groups_rel.values_list("name", flat=True))
    return []


def user_has_group(user, group_name: str) -> bool:
    """Cek keanggotaan group user dengan memanfaatkan prefetch cache terlebih dahulu."""
    prefetched = getattr(user, "_prefetched_objects_cache", None)
    if isinstance(prefetched, dict) and "groups" in prefetched:
        return any(g.name == group_name for g in prefetched["groups"])
    groups_rel = getattr(user, "groups", None)
    if groups_rel is None:
        return False
    return bool(groups_rel.filter(name=group_name).exists())


class CachedModelBackend(ModelBackend):
    """
    Menghidrasi User beserta profile dan groups dalam satu paket dan menyimpannya
    sementara pada cache memori lokal agar request sesi beruntun tidak berulang kali
    melakukan roundtrip ke PostgreSQL remote.
    """

    def get_user(self, user_id):
        user_model = get_user_model()
        use_cache = not connection.in_atomic_block
        cache_key = f"auth:user:v1:{user_id}"

        if use_cache:
            cached_user = _auth_cache().get(cache_key)
            if cached_user is not None:
                return cached_user if self.user_can_authenticate(cached_user) else None

        try:
            user = (
                user_model._default_manager.select_related("profile")
                .prefetch_related("groups")
                .get(pk=user_id)
            )
        except user_model.DoesNotExist:
            return None

        if not self.user_can_authenticate(user):
            return None

        if use_cache:
            _auth_cache().set(cache_key, user, timeout=AUTH_USER_CACHE_TTL)
        return user


_SIGNALS_CONNECTED = False


def register_auth_cache_signals() -> None:
    global _SIGNALS_CONNECTED
    if _SIGNALS_CONNECTED:
        return
    _SIGNALS_CONNECTED = True

    from .models import UserProfile

    user_model = get_user_model()

    def _on_user_changed(sender, instance, **kwargs):
        invalidate_user_auth_cache(instance.pk)
        invalidate_users_list_cache()
        cache.delete(ACTIVITY_CACHE_KEY)

    def _on_profile_changed(sender, instance, **kwargs):
        invalidate_user_auth_cache(instance.user_id)
        invalidate_users_list_cache()
        cache.delete(ACTIVITY_CACHE_KEY)

    def _on_groups_changed(sender, instance, action, reverse, pk_set, **kwargs):
        if action not in ("post_add", "post_remove", "post_clear"):
            return
        if reverse:
            if pk_set:
                for uid in pk_set:
                    invalidate_user_auth_cache(uid)
        else:
            invalidate_user_auth_cache(instance.pk)
        invalidate_users_list_cache()

    post_save.connect(_on_user_changed, sender=user_model, weak=False)
    post_delete.connect(_on_user_changed, sender=user_model, weak=False)
    post_save.connect(_on_profile_changed, sender=UserProfile, weak=False)
    post_delete.connect(_on_profile_changed, sender=UserProfile, weak=False)
    m2m_changed.connect(_on_groups_changed, sender=user_model.groups.through, weak=False)
