"""GED25 — Tâches Celery de la GED (purge automatique de la corbeille).

Autodécouvert par `erp_agentique.celery` (`autodiscover_tasks()`), comme
`apps.ventes.tasks`. Toute la logique métier vit dans `services` (testable sans
Celery) ; ces tâches ne sont qu'une fine enveloppe planifiable.

POLITIQUE DE SÛRETÉ (GED25) :
  * DRY-RUN PAR DÉFAUT. La tâche planifiée ne SUPPRIME RIEN tant que
    `settings.GED_PURGE_AUTO_APPLY` n'est pas explicitement vrai. Par défaut
    elle se contente de COMPTER/LOGGER ce qui SERAIT purgé (signal, jamais
    destructif) — exactement l'esprit « dry-run d'abord » du plan.
  * Elle ne purge QUE des documents DÉJÀ en corbeille (GED26) ayant dépassé le
    délai de grâce, et RE-VÉRIFIE les gardes légales (GED23 write-once /
    GED24 legal hold) par document avant tout effacement (jamais une 500).
  * Multi-tenant : chaque société est traitée bornée à ses propres documents.
"""
import logging

from celery import shared_task

logger = logging.getLogger(__name__)


@shared_task(name='ged.purge_corbeille_echue')
def purge_corbeille_echue():
    """GED25 — Purge planifiée de la corbeille échue (DRY-RUN sauf opt-in).

    Délègue à `services.purger_corbeille_toutes_societes`. L'effacement réel
    n'a lieu QUE si `settings.GED_PURGE_AUTO_APPLY` est vrai ; sinon c'est un
    dry-run pur (rien n'est effacé). Idempotent et safe à ré-exécuter. Renvoie
    le dict de synthèse agrégé (sociétés concernées, éligibles, purgés,
    protégés)."""
    from django.conf import settings

    from . import services

    apply = bool(getattr(settings, 'GED_PURGE_AUTO_APPLY', False))
    result = services.purger_corbeille_toutes_societes(apply=apply)
    logger.info(
        'ged.purge_corbeille_echue: dry_run=%s, %d éligible(s), '
        '%d purgé(s), %d protégé(s) (legal/archive)',
        result['dry_run'], result['eligibles'],
        result['purges'], result['proteges'])
    return result


def _relancer(company):
    """Le nombre de signataires relancés ; 0 quand la société a coupé ces
    rappels (TP-48). La demande qu'une personne envoie part toujours."""
    from apps.parametres.selectors import envoi_client_coupe

    from . import services
    if envoi_client_coupe(company, 'document_a_signer'):
        return 0
    return len(services.relancer_signataires_dus(company))


@shared_task(name='ged.signature_relances_expiration')
def signature_relances_expiration():
    """XGED2 — Balayage quotidien : relances de signataires dus + expiration
    des demandes échues (une société à la fois, jamais destructif : n'annule
    QUE des demandes déjà `en_attente` avec `expires_at` dépassée)."""
    from datetime import timedelta

    from django.conf import settings
    from django.utils import timezone

    from authentication.selectors import active_companies
    from apps.notifications.selectors import fenetre_notifications

    from . import services

    total_relances = 0
    total_expirees = 0
    for company in active_companies():  # SCA19 — exclut les tenants suspendus
        try:
            # AMSG73 (D-AMSG-1) — relances dans la fenêtre des messages de la
            # société (jour ouvré) ; hors fenêtre, reprises à son ouverture.
            fenetre = fenetre_notifications(company)
            if fenetre.ouverte:
                total_relances += _relancer(company)
            elif timezone.localdate(fenetre.prochaine_ouverture) == timezone.localdate():
                # AMSG106 — ouverture plus tard le jour même : reprise relais
                # (jamais d'`eta` au-delà du délai de re-livraison du broker),
                # qui relit la fenêtre ; un autre jour : le balayage suivant.
                relancer_signataires_societe.apply_async(
                    args=[company.pk], eta=min(
                        fenetre.prochaine_ouverture, timezone.now() + timedelta(
                            seconds=settings.CELERY_BROKER_TRANSPORT_OPTIONS[
                                'visibility_timeout'] - 600)))
            total_expirees += services.expirer_demandes_echues(company)
        except Exception:  # pragma: no cover - défensif, une société KO
            # n'interrompt jamais les suivantes.
            logger.warning(
                'ged.signature_relances_expiration: échec société %s',
                company.pk, exc_info=True)
    logger.info(
        'ged.signature_relances_expiration: %d relance(s), %d expiration(s)',
        total_relances, total_expirees)
    return {'relances': total_relances, 'expirations': total_expirees}


@shared_task(name='ged.relancer_signataires_societe', soft_time_limit=540, time_limit=600)
def relancer_signataires_societe(company_id):
    """AMSG73 — relances de signataires d'UNE société, reprises à
    l'ouverture de sa fenêtre des messages (`eta` posé par le balayage)."""
    from datetime import timedelta

    from django.conf import settings
    from django.utils import timezone

    from authentication.selectors import active_companies
    from apps.notifications.selectors import fenetre_notifications

    company = active_companies().filter(pk=company_id).first()
    if not company:
        return 0
    fenetre = fenetre_notifications(company)  # AMSG106 — relit la fenêtre
    if not fenetre.ouverte:
        if timezone.localdate(fenetre.prochaine_ouverture) == timezone.localdate():
            relancer_signataires_societe.apply_async(args=[company_id], eta=min(
                fenetre.prochaine_ouverture, timezone.now() + timedelta(
                    seconds=settings.CELERY_BROKER_TRANSPORT_OPTIONS[
                        'visibility_timeout'] - 600)))
        return 0
    return _relancer(company)


@shared_task(name='ged.verifier_integrite_archives')
def verifier_integrite_archives_task():
    """XGED6 — Contrôle périodique d'intégrité des archives légales (GED23),
    une société à la fois. Journalise chaque contrôle et notifie les admins
    (best-effort) en cas d'altération détectée — jamais destructif."""
    from authentication.selectors import active_companies

    from . import services

    total = {'total': 0, 'ok': 0, 'altere': 0, 'indisponible': 0}
    for company in active_companies():  # SCA19 — exclut les tenants suspendus
        try:
            res = services.verifier_integrite_archives(company)
            for key in total:
                total[key] += res[key]
        except Exception:  # pragma: no cover - défensif, une société KO
            # n'interrompt jamais les suivantes.
            logger.warning(
                'ged.verifier_integrite_archives: échec société %s',
                company.pk, exc_info=True)
    logger.info(
        'ged.verifier_integrite_archives: %d contrôlé(s), %d intègre(s), '
        '%d altéré(s), %d indisponible(s)',
        total['total'], total['ok'], total['altere'], total['indisponible'])
    return total


@shared_task(name='ged.notifier_emetteurs_expiration_signature')
def notifier_emetteurs_expiration_signature():
    """ZGED14 — Balayage quotidien : notifie les ÉMETTEURS de demandes de
    signature `en_attente` dont l'expiration approche (une société à la
    fois, jamais destructif — complète XGED2 qui ne couvre que le SIGNATAIRE).
    Best-effort par société : une société KO n'interrompt jamais les
    suivantes."""
    from authentication.selectors import active_companies

    from . import services

    total = 0
    for company in active_companies():  # SCA19 — exclut les tenants suspendus
        try:
            total += services.notifier_emetteur_expiration_proche(company)
        except Exception:  # pragma: no cover - défensif, une société KO
            # n'interrompt jamais les suivantes.
            logger.warning(
                'ged.notifier_emetteurs_expiration_signature: échec société %s',
                company.pk, exc_info=True)
    logger.info(
        'ged.notifier_emetteurs_expiration_signature: %d notification(s)',
        total)
    return {'notifications': total}


@shared_task(name='ged.relancer_demandes_document_dues')
def relancer_demandes_document_dues_task():
    """XGED8 (AUDV12/DRAFT165-66) — relance en masse toutes les
    ``DemandeDocument`` en attente, une société à la fois. Le service était
    documenté « à planifier en tâche périodique » (même famille que XGED2/
    ZGED14, tâches sœurs déjà planifiées) mais aucune tâche Celery ne
    l'appelait — seule la relance UNITAIRE était câblée côté écran. Best-effort
    par société : une société KO n'interrompt jamais les suivantes."""
    from authentication.selectors import active_companies

    from . import services

    total = 0
    for company in active_companies():  # SCA19 — exclut les tenants suspendus
        try:
            total += len(services.relancer_demandes_document_dues(company))
        except Exception:  # pragma: no cover - défensif, une société KO
            # n'interrompt jamais les suivantes.
            logger.warning(
                'ged.relancer_demandes_document_dues: échec société %s',
                company.pk, exc_info=True)
    logger.info(
        'ged.relancer_demandes_document_dues: %d relance(s)', total)
    return {'relances': total}


@shared_task(name='ged.notifier_planifications_echues')
def notifier_planifications_echues_task():
    """XGED15 (AUDV12/DRAFT165-69) — notifie les assignés des planifications de
    document échues, une société à la fois. Documenté « à planifier en tâche
    périodique » (même famille que les relances signataires/expiration/
    intégrité archives ci-dessus, toutes déjà planifiées) mais aucune tâche
    Celery ne l'appelait. Best-effort par société."""
    from authentication.selectors import active_companies

    from . import services

    total = 0
    for company in active_companies():  # SCA19 — exclut les tenants suspendus
        try:
            total += len(services.notifier_planifications_echues(company))
        except Exception:  # pragma: no cover - défensif, une société KO
            # n'interrompt jamais les suivantes.
            logger.warning(
                'ged.notifier_planifications_echues: échec société %s',
                company.pk, exc_info=True)
    logger.info(
        'ged.notifier_planifications_echues: %d notification(s)', total)
    return {'notifications': total}


@shared_task(name='ged.migrer_pieces_jointes')
def migrer_pieces_jointes_task():
    """WIR73 — planifie `migrate_attachments_to_ged` (GED7) en récurrent.

    La commande est idempotente et conçue pour être relancée (clé
    d'idempotence : company + file_key — jamais de doublon) mais RIEN ne
    l'exécutait automatiquement jusqu'ici : une pièce jointe créée après le
    dernier import MANUEL n'apparaissait jamais en GED. Hebdomadaire, une
    société à la fois (jamais destructif — importe seulement, ne modifie ni
    ne supprime jamais `records.Attachment`)."""
    from authentication.selectors import active_companies

    from apps.ged.management.commands.migrate_attachments_to_ged import (
        import_attachments,
    )

    total = {'documents': 0, 'liens': 0, 'skipped': 0, 'reserves': 0}
    for company in active_companies():  # SCA19 — exclut les tenants suspendus
        try:
            res = import_attachments(company=company, dry_run=False)
            for key in total:
                total[key] += res[key]
        except Exception:  # pragma: no cover - défensif, une société KO
            # n'interrompt jamais les suivantes.
            logger.warning(
                'ged.migrer_pieces_jointes: échec société %s', company.pk,
                exc_info=True)
    logger.info(
        'ged.migrer_pieces_jointes: %d document(s), %d lien(s), '
        '%d ignoré(s), %d son(s) réservé(s) au bureau non importé(s)',
        total['documents'], total['liens'], total['skipped'],
        total['reserves'])
    return total


@shared_task(name='ged.lire_le_texte_du_pdf', soft_time_limit=60, time_limit=90)
def lire_le_texte_du_pdf(version_id):
    """Les mots d'un PDF qui vient d'arriver entrent dans la recherche."""
    from .texte_pdf import indexer
    return indexer(version_id)
