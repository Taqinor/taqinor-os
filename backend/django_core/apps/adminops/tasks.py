"""apps.adminops.tasks — jobs Celery beat (best-effort, jamais bloquants).
Enregistrés dans `erp_agentique/celery.py::beat_schedule` +
`CELERY_TASK_ROUTES` (settings/base.py)."""
import logging

from celery import shared_task
from django.db import transaction
from django.utils import timezone

logger = logging.getLogger(__name__)


@shared_task(name='adminops.cloner_sandbox')
def cloner_sandbox(sandbox_env_id):
    """NTADM10 — clonage asynchrone déclenché par `sandbox_service.creer_sandbox`."""
    from .sandbox_service import cloner_sandbox_sync
    cloner_sandbox_sync(sandbox_env_id)


@shared_task(name='adminops.purger_sandbox_expires')
def purger_sandbox_expires():
    """NTADM11 — quotidien : un sandbox expiré passe `sandbox_company.actif=False`
    immédiatement, puis est HARD-supprimé après le délai de grâce (défaut 7j,
    réglable par tenant via `AdminOpsSettings`)."""
    from .models import AdminOpsSettings, SandboxEnvironment

    now = timezone.now()
    expires = SandboxEnvironment.objects.filter(
        statut=SandboxEnvironment.Statut.PRET, date_expiration__lte=now)
    for env in expires:
        env.statut = SandboxEnvironment.Statut.EXPIRE
        env.save(update_fields=['statut'])
        if env.sandbox_company is not None:
            env.sandbox_company.actif = False
            env.sandbox_company.save(update_fields=['actif'])

    # Hard-delete après le délai de grâce.
    # ACEL16 — supprimer PUIS détacher, atomiquement et par environnement : un
    # `delete` qui lève garde le lien (jamais d'orpheline) et n'arrête pas la suite.
    a_purger = SandboxEnvironment.objects.filter(
        statut=SandboxEnvironment.Statut.EXPIRE)
    echecs = 0
    for env in a_purger:
        reglage = AdminOpsSettings.get_or_default(env.company)
        grace = timezone.timedelta(days=reglage.sandbox_grace_purge_jours)
        if now >= env.date_expiration + grace and env.sandbox_company_id:
            try:
                with transaction.atomic():
                    env.sandbox_company.delete()
                    SandboxEnvironment.objects.filter(pk=env.pk).update(sandbox_company=None)
            except Exception:  # noqa: BLE001 — journalisé et compté (D-ENF22-BLE001)
                echecs += 1
                logger.exception('adminops.purger_sandbox_expires : env %s non purgé', env.pk)
    return {'echecs': echecs}


@shared_task(name='adminops.rappeler_sandbox_a_expirer')
def rappeler_sandbox_a_expirer():
    """NTADM35 (J-3) + rappel J-48h (NTADM11) — best-effort, dédup par flag."""
    from .models import SandboxEnvironment

    now = timezone.now()
    pret = SandboxEnvironment.objects.filter(
        statut=SandboxEnvironment.Statut.PRET, cree_par__isnull=False)
    for env in pret:
        restant = env.date_expiration - now
        if not env.rappel_j3_envoye and restant <= timezone.timedelta(days=3):
            _notifier_expiration(env, 'dans 3 jours')
            env.rappel_j3_envoye = True
            env.save(update_fields=['rappel_j3_envoye'])
        if not env.rappel_48h_envoye and restant <= timezone.timedelta(hours=48):
            _notifier_expiration(env, 'dans 48 heures')
            env.rappel_48h_envoye = True
            env.save(update_fields=['rappel_48h_envoye'])


def _notifier_expiration(env, delai_txt):
    try:
        # EventType.DIGEST — même repli générique que `apps.credit.tasks`
        # pour un événement cross-app sans type dédié (ajouter un nouveau
        # choix à `EventType` exigerait une migration dans `apps.notifications`,
        # hors périmètre de cette lane).
        from apps.notifications.types_evenements import EventType
        from apps.notifications.services import notify
        notify(
            env.cree_par, EventType.DIGEST,
            'Sandbox bientôt expiré',
            body=f"Votre environnement sandbox expire {delai_txt}.",
            link='/admin/sandbox',
            company=env.company)
    except Exception:  # pragma: no cover - best-effort
        logger.warning('adminops: notification sandbox expiration échouée')


@shared_task(name='adminops.recalculer_health_score_tenants')
def recalculer_health_score_tenants():
    """NTADM36 — recalcule et persiste le score NTADM5 pour chaque tenant actif."""
    from authentication.selectors import active_companies

    from .health_score import calculer_health_score
    from .models import HealthScoreSnapshot

    for company in active_companies():
        resultat = calculer_health_score(company)
        HealthScoreSnapshot.objects.create(
            company=company, score=resultat['score'],
            sous_scores=resultat['sous_scores'])


@shared_task(name='adminops.purger_config_packages_anciens')
def purger_config_packages_anciens():
    """NTADM38 — mensuel : vide le `contenu` JSON (garde la ligne de
    métadonnées) des `ConfigPackage` de plus de 12 mois."""
    from .models import ConfigPackage

    seuil = timezone.now() - timezone.timedelta(days=365)
    ConfigPackage.objects.filter(
        date_creation__lt=seuil, contenu_purge=False).update(
        contenu={}, contenu_purge=True)


@shared_task(name='adminops.perimer_demandes_impersonation')
def perimer_demandes_impersonation():
    """NTADM37 — quotidien : périme les demandes d'impersonation non consenties
    dont l'échéance est passée.

    Une demande périmée ne peut PLUS être autorisée rétroactivement (le service
    `donner_consentement` refuse indépendamment de ce job — celui-ci ne fait
    qu'aligner l'état stocké sur l'état logique, pour que la console et le
    tenant voient « Expirée » sans attendre une lecture).

    Ne touche JAMAIS une demande déjà consentie : une session en cours n'est
    pas interrompue par ce job (elle meurt d'elle-même à son échéance)."""
    from .models import SessionImpersonation

    return SessionImpersonation.objects.filter(
        consentement_donne=False,
        expiree=False,
        expire_le__lte=timezone.now(),
    ).update(expiree=True)


@shared_task(name='adminops.purger_evenements_usage')
def purger_evenements_usage():
    """NTADM16 — purge des `EvenementUsage` au-delà de la rétention configurée
    (défaut 180j, RGPD/CNDP-safe). Rétention par tenant via `AdminOpsSettings`."""
    from authentication.models import Company
    from authentication.selectors import active_companies

    from .models import AdminOpsSettings, EvenementUsage

    # ACEL12 — une société suspendue/fermée garde sa rétention : purgée aussi.
    suspendues = Company.objects.filter(actif=False)
    for company in [*active_companies(), *suspendues]:
        reglage = AdminOpsSettings.get_or_default(company)
        seuil = timezone.now() - timezone.timedelta(
            days=reglage.retention_evenements_usage_jours)
        EvenementUsage.objects.filter(
            company=company, horodatage__lt=seuil).delete()
