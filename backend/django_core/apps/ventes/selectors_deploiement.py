"""Lot 22 (fondateur 06/12/2026, réponse n° 2) — l'instant RÉEL de mise en
service du retrait des coupures n° 4 (schéma électrique de l'annexe) et n° 7
(ATS, « Compteur SRM »), enregistré par l'ERP, jamais une date écrite d'avance.

Le repère est la migration-marque :data:`MIGRATION_RETRAIT_COUPURES` : la
colonne ``django_migrations.applied`` de sa ligne est l'instant où le
déploiement l'a appliquée. Le déploiement (``scripts/auto-deploy.sh``) migre
AVANT de redémarrer les services : le code qui lit cet instant ne sert jamais
sans la ligne. Pas de ligne (migration non appliquée) : ``None``, « pas encore
retiré ».

Module FEUILLE : il n'importe que Django, pour que
``apps.ventes.domain.regles_calcul`` (importé par ``apps.ventes.models`` et
``apps.facturation.totaux``) puisse le lire sans tirer ``apps.ventes.selectors``
ni aucune autre app (contrats ``.importlinter``).
"""
from django.db.migrations.recorder import MigrationRecorder
from django.utils import timezone

#: La migration dont l'application EST le retrait (app, nom).
MIGRATION_RETRAIT_COUPURES = ('ventes', '0166_marque_retrait_coupures')

#: Cache par processus : l'instant, une fois lu, ne change plus (la ligne n'est
#: écrite qu'une fois). Seule une valeur trouvée est gardée : tant que la
#: migration n'est pas appliquée, chaque lecture interroge la base.
_CACHE = {}


def instant_retrait_coupures():
    """L'instant (``datetime`` aware, UTC) où la migration-marque a été
    appliquée, ou ``None`` si elle ne l'est pas encore. Une requête au plus par
    processus une fois l'instant trouvé."""
    instant = _CACHE.get(MIGRATION_RETRAIT_COUPURES)
    if instant is not None:
        return instant
    app, nom = MIGRATION_RETRAIT_COUPURES
    instant = (MigrationRecorder.Migration.objects
               .filter(app=app, name=nom)
               .values_list('applied', flat=True)
               .first())
    if instant is None:
        return None
    if timezone.is_naive(instant):
        # USE_TZ=False : Django stocke l'heure locale du réglage TIME_ZONE.
        instant = timezone.make_aware(instant)
    _CACHE[MIGRATION_RETRAIT_COUPURES] = instant
    return instant


def oublier_instant_retrait_coupures():
    """Vide le cache du processus (tests : poser un autre instant)."""
    _CACHE.clear()
