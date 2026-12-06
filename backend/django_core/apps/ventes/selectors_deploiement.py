"""Lot 22 (fondateur 06/12/2026, réponse n° 2) — l'instant RÉEL de mise en
service du retrait des coupures n° 4 (schéma électrique de l'annexe) et n° 7
(ATS, « Compteur SRM »), enregistré par l'ERP, jamais une date écrite d'avance.

L'instant est celui où le code qui porte le retrait a commencé à SERVIR : la
première connexion à la base d'un processus serveur (gunicorn, worker ou beat
celery, runserver : ``core.health.est_processus_serveur``) de ce code écrit la
clé :data:`CLE_RETRAIT_COUPURES` dans la table existante ``core.IdempotencyKey``
(contrainte unique sur ``cle``, ``created_at`` posé à l'insertion). L'écriture
est un « insérer si absente » (``INSERT … ON CONFLICT DO NOTHING``) : atomique,
sûre avec plusieurs workers, jamais réécrite ; la plus ancienne gagne.

Ce n'est PAS l'instant du ``migrate`` : le déploiement (``scripts/auto-deploy.sh``)
migre AVANT ``up -d``, et un retour arrière ramène l'ancien code sans défaire le
schéma. Un retour arrière efface la clé si elle a été écrite pendant le cycle
qui échoue (étape « retour » du script) : l'ancien code sert, rien n'est retiré.

Pas de clé : ``None``, « pas encore retiré » (toute signature compte comme
antérieure, rendu inchangé).

Module FEUILLE : il n'importe que Django et ``core``, pour que
``apps.ventes.domain.regles_calcul`` (importé par ``apps.ventes.models`` et
``apps.facturation.totaux``) puisse le lire sans tirer ``apps.ventes.selectors``
ni aucune autre app (contrats ``.importlinter``).
"""
import logging

from django.db import DatabaseError
from django.db.backends.signals import connection_created
from django.utils import timezone

logger = logging.getLogger(__name__)

#: La clé dont la date de création EST le retrait. Le préfixe ``en-service:``
#: est celui que le retour arrière du déploiement efface (cycle en échec).
CLE_RETRAIT_COUPURES = 'en-service:ventes.retrait_coupures'

#: ``dispatch_uid`` du récepteur : un seul branchement par processus.
UID_MISE_EN_SERVICE = 'ventes_lot22_mise_en_service_retrait_coupures'

#: Cache par processus : l'instant, une fois lu, ne change plus (la clé n'est
#: écrite qu'une fois). Seule une valeur trouvée est gardée : tant que la clé
#: est absente, chaque lecture interroge la base.
_CACHE = {}


def _cles():
    from core.models import IdempotencyKey
    return IdempotencyKey


def instant_retrait_coupures():
    """L'instant (``datetime`` aware, UTC) où le code du retrait a commencé à
    servir, ou ``None`` s'il ne sert pas encore. Une requête au plus par
    processus une fois l'instant trouvé."""
    instant = _CACHE.get(CLE_RETRAIT_COUPURES)
    if instant is not None:
        return instant
    instant = (_cles().objects.filter(cle=CLE_RETRAIT_COUPURES)
               .values_list('created_at', flat=True).first())
    if instant is None:
        return None
    if timezone.is_naive(instant):
        # USE_TZ=False : Django stocke l'heure locale du réglage TIME_ZONE.
        instant = timezone.make_aware(instant)
    _CACHE[CLE_RETRAIT_COUPURES] = instant
    return instant


def marquer_mise_en_service(sender=None, connection=None, **kwargs):
    """Récepteur ``connection_created`` (une fois par processus serveur) : pose
    la clé si elle est absente, puis se débranche. Une erreur (table absente sur
    une base pas encore migrée) est journalisée et retentée à la connexion
    suivante ; jamais bloquante."""
    if connection is not None and getattr(connection, 'alias', 'default') != 'default':
        return
    try:
        modele = _cles()
        modele.objects.bulk_create([modele(cle=CLE_RETRAIT_COUPURES)], ignore_conflicts=True)
    except DatabaseError:
        logger.warning("mise en service du retrait des coupures : clé non posée (réessai)", exc_info=True)
        return
    connection_created.disconnect(dispatch_uid=UID_MISE_EN_SERVICE)


def brancher_mise_en_service(argv=None):
    """Appelé par ``VentesConfig.ready`` : branche :func:`marquer_mise_en_service`
    pour un processus qui SERT seulement (jamais ``migrate``, ``test``,
    ``shell`` ni les ``python -c`` du déploiement)."""
    from core.health import est_processus_serveur
    if not est_processus_serveur(argv):
        return False
    connection_created.connect(marquer_mise_en_service, dispatch_uid=UID_MISE_EN_SERVICE)
    return True


def oublier_instant_retrait_coupures():
    """Vide le cache du processus (tests : poser un autre instant)."""
    _CACHE.clear()
