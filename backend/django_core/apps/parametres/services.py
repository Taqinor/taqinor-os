"""Écritures de Paramètres offertes aux autres apps (la société est TOUJOURS
passée par l'appelant, qui la tient de ``request.user``)."""
from __future__ import annotations

from django.db import transaction

from .models import CompanyProfile, SettingsAuditLog


def enregistrer_facteur_co2(company, *, g_kwh, date, source, user=None):
    """D-ACAL-374 — pose (ou retire : ``None`` / ``''``) le facteur
    d'émission du réseau de la société ; chaque valeur changée est
    journalisée."""
    if company is None:
        raise ValueError('Aucune société.')
    valeurs = {'facteur_co2_reseau_g_kwh': g_kwh,
               'facteur_co2_reseau_date': date,
               'facteur_co2_reseau_source': source}
    with transaction.atomic():
        profil = CompanyProfile.get(company)
        changes = []
        for champ, nouveau in valeurs.items():
            ancien = getattr(profil, champ)
            if ancien == nouveau:
                continue
            setattr(profil, champ, nouveau)
            changes.append(champ)
            SettingsAuditLog.log_change(
                company=company, user=user, section='profil', field=champ,
                field_label=str(
                    CompanyProfile._meta.get_field(champ).verbose_name),
                old=ancien, new=nouveau)
        if changes:
            profil.save(update_fields=changes + ['updated_at'])
