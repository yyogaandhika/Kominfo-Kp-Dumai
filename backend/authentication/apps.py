from django.apps import AppConfig


class AuthenticationConfig(AppConfig):
    name = 'authentication'

    def ready(self):
        from .backends import register_auth_cache_signals

        register_auth_cache_signals()
