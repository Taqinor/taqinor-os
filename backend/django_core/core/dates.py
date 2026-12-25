"""CRX26 — LA date « aujourd'hui » du métier : Africa/Casablanca.

POURQUOI CE MODULE EXISTE
-------------------------
``settings.TIME_ZONE`` valait ``'UTC'`` (avec ``USE_TZ = True``). Or
``django.utils.timezone.localdate()`` rend la date dans le fuseau ACTIF, donc
**la date UTC** — pas la date marocaine. Africa/Casablanca est à UTC+1 la
majeure partie de l'année : entre 23 h 00 et minuit UTC, il est DÉJÀ demain à
Casablanca.

AUD836 a depuis basculé ``settings.TIME_ZONE`` sur ``'Africa/Casablanca'``, si
bien que le fuseau ACTIF et le fuseau MÉTIER coïncident. Ce module reste le
point de passage explicite : il convertit vers ``Africa/Casablanca`` quel que
soit le réglage, donc une décision de date métier ne peut plus être déplacée
d'un jour par un changement d'environnement.

Toute la journée d'un commercial marocain se joue sur cette date : une relance
« due aujourd'hui », un rappel « en retard », un signal d'intérêt « déjà noté
aujourd'hui », le point de départ d'une cadence de relance. Une heure par jour,
ces réponses étaient FAUSSES d'un jour entier — une relance créée à 23 h 30 le
lundi soir partait avec une échéance calculée depuis dimanche.

Ce module est le point de passage UNIQUE. ``core`` reste une couche de
FONDATION : il n'importe aucune app métier (contrat import-linter
``core-foundation-is-a-base-layer``).

API
---
* ``maintenant_local(maintenant=None)`` — l'instant courant converti en heure
  locale marocaine (datetime AWARE).
* ``aujourd_hui_local(maintenant=None)`` — la date du jour à Casablanca.

Les deux acceptent un ``maintenant`` explicite (datetime aware) : c'est ainsi
qu'un test fige l'instant, sans jamais monkeypatcher l'horloge.
"""
from __future__ import annotations

import datetime as _dt
from zoneinfo import ZoneInfo

from django.utils import timezone

#: Fuseau MÉTIER de TAQINOR — celui du terrain, jamais celui du serveur.
FUSEAU_METIER = 'Africa/Casablanca'

#: Instance réutilisable (``ZoneInfo`` est mis en cache par la stdlib, mais un
#: nom unique évite qu'un appelant réinvente la chaîne).
TZ_METIER = ZoneInfo(FUSEAU_METIER)


def maintenant_local(maintenant: _dt.datetime | None = None) -> _dt.datetime:
    """Instant courant EN HEURE LOCALE marocaine (datetime aware).

    ``maintenant`` (optionnel) permet de fournir un instant explicite — un
    datetime NAÏF est interprété dans le fuseau actif de Django avant
    conversion, jamais laissé naïf.
    """
    if maintenant is None:
        maintenant = timezone.now()
    elif timezone.is_naive(maintenant):
        maintenant = timezone.make_aware(maintenant)
    return maintenant.astimezone(TZ_METIER)


def aujourd_hui_local(maintenant: _dt.datetime | None = None) -> _dt.date:
    """Date du jour À CASABLANCA — le « aujourd'hui » du métier.

    Remplace ``timezone.localdate()`` / ``timezone.now().date()`` partout où la
    date sert une décision MÉTIER (échéance, retard, fenêtre du jour, départ
    d'une cadence). Un horodatage technique (journal, audit) garde ``now()``.
    """
    return maintenant_local(maintenant).date()


# --- LOT69 — LE formateur serveur des dates et heures IMPRIMÉES ou AFFICHÉES --------------
#
# Règle (D-ACAL-120) : une heure montrée à quelqu'un est l'heure du Maroc, lue dans le fuseau
# NOMMÉ ``Africa/Casablanca`` — jamais l'UTC brut de la base, jamais le fuseau du processus
# (``TZ`` du conteneur), jamais un décalage codé. Tout PDF, rapport ou libellé de
# ``apps/calepinage`` et ``apps/ventes`` qui écrit une date-heure passe par ``formater_local``
# (ou l'un de ses trois raccourcis) : le même instant donne alors le même texte partout.

FORMAT_DATE = '%d/%m/%Y'
FORMAT_HEURE = '%H:%M'
FORMAT_DATE_HEURE = '%d/%m/%Y %H:%M'


def formater_local(instant, fmt: str = FORMAT_DATE_HEURE, vide: str = '') -> str:
    """``instant`` écrit à l'heure du Maroc selon ``fmt`` (``strftime``).

    * datetime AWARE  → converti dans ``TZ_METIER`` puis formaté ;
    * datetime NAÏF   → interprété dans le fuseau actif de Django (jamais laissé naïf) ;
    * ``date`` pure   → formatée telle quelle (un jour n'a pas de fuseau) ;
    * ``None`` / ''   → ``vide``.
    """
    if instant is None or instant == '':
        return vide
    if isinstance(instant, _dt.datetime):
        return maintenant_local(instant).strftime(fmt)
    if isinstance(instant, _dt.date):
        return instant.strftime(fmt)
    raise TypeError(
        f'formater_local attend une date ou un datetime, reçu {type(instant).__name__}')


def date_locale(instant, vide: str = '') -> str:
    """« 24/12/2026 » — le JOUR marocain de ``instant``."""
    return formater_local(instant, FORMAT_DATE, vide)


def heure_locale(instant, vide: str = '') -> str:
    """« 17:51 » — l'heure marocaine de ``instant``."""
    return formater_local(instant, FORMAT_HEURE, vide)


def date_heure_locale(instant, vide: str = '') -> str:
    """« 24/12/2026 17:51 » — date et heure marocaines de ``instant``."""
    return formater_local(instant, FORMAT_DATE_HEURE, vide)


def date_locale_iso(texte, vide: str = '') -> str:
    """« 24/12/2026 » depuis un horodatage ISO rangé en TEXTE (JSON).

    Un instant avec fuseau (``…Z``, ``…+00:00``) donne son jour MAROCAIN ; un
    jour pur ou un instant sans fuseau donne son jour tel quel ; un texte
    illisible est rendu tel quel (jamais une date inventée) ; vide → ``vide``.
    """
    texte = str(texte or '').strip()
    if not texte:
        return vide
    try:
        instant = _dt.datetime.fromisoformat(texte.replace('Z', '+00:00'))
    except ValueError:
        instant = None
    if instant is not None and instant.tzinfo is not None:
        return date_locale(instant)
    morceaux = texte.split('T', 1)[0].split('-')
    if len(morceaux) == 3 and all(part.isdigit() for part in morceaux):
        return '%s/%s/%s' % (morceaux[2], morceaux[1], morceaux[0])
    return texte
