"""Écritures de la fondation identité appelées par ``authentication``."""
from django.utils import timezone


def oublier_appareils_retenus(user, sauf=''):
    """TR-65, TR-68 — le code à 6 chiffres est redemandé partout, sauf sur
    l'appareil qui présente le jeton ``sauf``. Rend le nombre d'appareils."""
    from .models import TrustedDevice
    retenus = TrustedDevice.objects.filter(user=user, revoque_le__isnull=True)
    if sauf:
        retenus = retenus.exclude(device_fingerprint=sauf)
    return retenus.update(revoque_le=timezone.now())
