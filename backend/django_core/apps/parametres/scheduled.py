"""Beats de l'app ``parametres`` — hygiène des données de traduction.

Autodécouvert par ``erp_agentique.celery`` : le nom de module ``scheduled``
fait partie des ``related_name`` explicitement ré-explorés depuis l'incident
prod du 14/09/2026 (une tâche planifiée hors ``tasks.py`` n'était jamais
importée par le worker). Chaque tâche ajoutée ici doit donc AUSSI recevoir son
entrée ``beat_schedule`` et sa route ``scheduled`` — la garde
``core/tests/test_celery_task_routes.py`` refuse toute divergence.

NTI18N38 — purge mensuelle des traductions de CONTENU orphelines.
APAR34 — purge quotidienne de rétention des journaux d'audit.
NTI18N51 — notification hebdomadaire groupée des traductions manquantes.

``core.models.ContentTranslation`` (YHARD4) désigne sa cible par
``content_type`` + ``object_id`` (contenttypes), PAS par une ForeignKey : la
suppression de l'objet source n'emporte donc RIEN. Une désignation produit
traduite en arabe survit indéfiniment à la suppression du produit — volume
mort, et surtout une donnée de contenu (texte saisi par un humain) conservée
au-delà de la vie de son objet, ce que la rétention ne couvre pas.

``parametres.TranslationOverride`` (N94) est hors de cette purge, et ce n'est
pas un oubli : ce modèle ne porte AUCUN pointeur d'objet — ses colonnes sont
``(company, locale, key, value)`` et ``key`` est une clé i18n d'INTERFACE
(``nav.stock``) dont le catalogue vit côté frontend, où le serveur n'impose
volontairement aucune liste blanche (cf. la docstring de
``models_translations``). Il n'existe donc pas de « source supprimée » à
détecter pour ces lignes ; les supprimer sur un autre critère effacerait du
texte saisi par le tenant. Un test garde cette frontière explicitement.

Multi-tenant : boucle par société active (jamais une company lue d'un corps de
requête). Best-effort de bout en bout — une société ou un content type en
échec n'empêche jamais les suivants.
"""
import logging

from celery import shared_task

logger = logging.getLogger(__name__)


def _ids_existants(model, ids_bruts):
    """Sous-ensemble de ``ids_bruts`` (chaînes) qui désigne une ligne VIVANTE.

    ``ContentTranslation.object_id`` est une ``CharField`` : un id qui ne se
    convertit pas au type de la clé primaire du modèle cible ne peut désigner
    aucune ligne (il est donc orphelin), mais il ne doit jamais faire échouer
    la requête d'existence — on l'écarte avant le filtre.
    """
    champ_pk = model._meta.pk
    convertibles = {}
    for brut in ids_bruts:
        try:
            convertibles[champ_pk.to_python(brut)] = brut
        except Exception:  # noqa: BLE001 — id non convertible = orphelin (D-ENF22-BLE001)
            logger.warning("_ids_existants : erreur absorbée, repli dégradé", exc_info=True)
            continue
    if not convertibles:
        return set()
    vivants = model._default_manager.filter(
        pk__in=list(convertibles.keys())).values_list('pk', flat=True)
    return {convertibles[pk] for pk in vivants if pk in convertibles}


def _orphelines_de_la_societe(company, compteurs=None):
    """Pks des ``ContentTranslation`` de ``company`` dont la cible a disparu.

    Un seul parcours par content type (jamais une requête par ligne) : les
    ids distincts du content type sont testés en UN filtre d'existence.

    APAR35 — un content type dont le modèle est INTROUVABLE
    (``model_class() is None``) n'est plus jamais purgé : une app PARQUÉE
    (``core.parked.APPS_PARQUEES``) garde ses modèles hors du registre mais
    ses objets EXISTENT encore en base (dé-parquage réversible) ; toute autre
    cause est seulement comptée (``compteurs['modele_absent']``) et
    journalisée, jamais supprimée. ``compteurs['ignorees_parquees']`` compte
    les lignes ignorées pour app parquée.
    """
    from django.contrib.contenttypes.models import ContentType

    from core.models import ContentTranslation
    from core.parked import est_parquee

    if compteurs is None:
        compteurs = {}
    compteurs.setdefault('ignorees_parquees', 0)
    compteurs.setdefault('modele_absent', 0)

    lignes = ContentTranslation.objects.filter(company=company).values_list(
        'id', 'content_type_id', 'object_id')
    par_content_type = {}
    for pk, ct_id, object_id in lignes:
        par_content_type.setdefault(ct_id, {}).setdefault(
            object_id, []).append(pk)

    orphelines = []
    for ct_id, par_objet in par_content_type.items():
        try:
            content_type = ContentType.objects.get_for_id(ct_id)
            modele = content_type.model_class()
        except Exception:  # noqa: BLE001 — content type introuvable (D-ENF22-BLE001)
            logger.warning("_orphelines_de_la_societe : erreur absorbée, repli dégradé", exc_info=True)
            content_type, modele = None, None
        if modele is None:
            nombre = sum(len(pks) for pks in par_objet.values())
            if content_type is not None and est_parquee(
                    content_type.app_label):
                compteurs['ignorees_parquees'] += nombre
            else:
                compteurs['modele_absent'] += nombre
                logger.warning(
                    'purger_traductions_orphelines: %s traduction(s) au '
                    'content type %s sans modèle conservée(s) (société %s)',
                    nombre, ct_id, getattr(company, 'id', None))
            continue
        try:
            vivants = _ids_existants(modele, par_objet.keys())
        except Exception:  # noqa: BLE001 — jamais bloquant pour les suivants (D-ENF22-BLE001)
            logger.warning(
                'purger_traductions_orphelines: content type %s illisible '
                'pour la société %s', ct_id, getattr(company, 'id', None),
                exc_info=True)
            continue
        for object_id, pks in par_objet.items():
            if object_id not in vivants:
                orphelines.extend(pks)
    return orphelines


def _journaliser(company, supprimees):
    """Trace la purge dans le journal d'activité (``audit.AuditLog``).

    Action système (``user=None``) : le purgeur n'a pas d'acteur humain.
    Best-effort — ``recorder.record`` ne lève jamais.
    """
    from apps.audit.models import AuditLog
    from apps.audit.recorder import record

    record(
        AuditLog.Action.DELETE,
        company=company,
        user=None,
        actor_username='beat',
        object_repr='Traductions de contenu orphelines',
        detail=f'NTI18N38 — {supprimees} traduction(s) de contenu '
               'orpheline(s) purgée(s) (objet source supprimé).',
    )


@shared_task(name='parametres.purger_traductions_orphelines')
def purger_traductions_orphelines():
    """NTI18N38 — supprime les ``ContentTranslation`` sans objet source.

    Renvoie ``{'societes': n, 'supprimees': m, 'ignorees_parquees': p,
    'modele_absent': q}`` (APAR35). Aucune société n'est
    journalisée quand elle n'avait rien à purger (pas de ligne d'audit vide
    chaque mois).
    """
    from authentication.selectors import active_companies

    from core.models import ContentTranslation

    societes = 0
    total = 0
    compteurs = {'ignorees_parquees': 0, 'modele_absent': 0}
    for company in active_companies():
        societes += 1
        try:
            pks = _orphelines_de_la_societe(company, compteurs)
        except Exception:  # noqa: BLE001 — une société en échec n'arrête rien (D-ENF22-BLE001)
            logger.warning(
                'purger_traductions_orphelines: société %s ignorée',
                getattr(company, 'id', None), exc_info=True)
            continue
        if not pks:
            continue
        supprimees = ContentTranslation.objects.filter(id__in=pks).delete()[0]
        total += supprimees
        if supprimees:
            _journaliser(company, supprimees)
    if compteurs['ignorees_parquees'] or compteurs['modele_absent']:
        logger.info(
            'purger_traductions_orphelines: ignorées (app parquée) : %s ; '
            'modèle introuvable (conservées) : %s',
            compteurs['ignorees_parquees'], compteurs['modele_absent'])
    return {'societes': societes, 'supprimees': total, **compteurs}


# ───────────────────────────────────────────────────────────────────────────
# NTI18N51 — notification HEBDOMADAIRE groupée des traductions manquantes.
#
# ANTI-SPAM PAR CONSTRUCTION : la détection compte (``TraductionManquante``,
# cf. ``traductions_manquantes``) et c'est CETTE tâche — une fois par semaine —
# qui parle. Une clé réclamée 50 fois produit UNE ligne en tête d'UNE
# notification, jamais 50 notifications. Une semaine sans nouveau manque ne
# notifie personne (pas de « rien à signaler » hebdomadaire).
# ───────────────────────────────────────────────────────────────────────────

#: Nombre de clés listées dans la notification (les plus fréquentes d'abord).
CLES_PAR_NOTIFICATION = 10


def _destinataires_localisation(company):
    """Porteurs de ``localisation_gerer`` (NTI18N40) de la société.

    Repli sur les propriétaires/administrateurs de la société quand aucun rôle
    fin ne porte le code — jamais un prénom en dur : la responsabilité par
    défaut est la société.
    """
    from authentication.models import CustomUser

    from .localisation import PERMISSION_LOCALISATION_GERER

    try:
        candidats = [
            u for u in CustomUser.objects.filter(
                company=company, is_active=True)
            if u.role_id and u.has_erp_permission(
                PERMISSION_LOCALISATION_GERER)
        ]
    except Exception:  # noqa: BLE001 — défensif (D-ENF22-BLE001)
        logger.warning("_destinataires_localisation : erreur absorbée, repli dégradé", exc_info=True)
        candidats = []
    if candidats:
        return candidats
    try:
        return list(CustomUser.admins_actifs_qs(company))
    except Exception:  # noqa: BLE001 — défensif (D-ENF22-BLE001)
        logger.warning("_destinataires_localisation : erreur absorbée, repli dégradé", exc_info=True)
        return []


def _corps_notification(lignes):
    """Texte groupé : une ligne par clé, la plus réclamée en tête."""
    return '\n'.join(
        f'{ligne.cle} [{ligne.langue}] — {ligne.nouvelles_occurrences} fois'
        for ligne in lignes)


@shared_task(name='parametres.notifier_traductions_manquantes_hebdo')
def notifier_traductions_manquantes_hebdo(limite=None):
    """NTI18N51 — UNE notification groupée par société et par semaine.

    Renvoie ``{'societes_notifiees': n, 'cles': m}``. Les clés rapportées sont
    marquées comme notifiées : la semaine suivante ne parle que de ce qui a
    bougé depuis.
    """
    from apps.notifications.models import NotificationReason
    from apps.notifications.types_evenements import EventType
    from apps.notifications.services import notify_many
    from authentication.selectors import active_companies

    from .traductions_manquantes import cles_a_notifier, marquer_notifiees

    plafond = CLES_PAR_NOTIFICATION if limite is None else int(limite)
    societes = 0
    total_cles = 0
    for company in active_companies():
        try:
            lignes = cles_a_notifier(company, limite=plafond)
        except Exception:  # noqa: BLE001 — une société en échec n'arrête rien (D-ENF22-BLE001)
            logger.warning(
                'notifier_traductions_manquantes_hebdo: société %s ignorée',
                getattr(company, 'id', None), exc_info=True)
            continue
        if not lignes:
            continue
        destinataires = _destinataires_localisation(company)
        if not destinataires:
            # Personne à prévenir : on NE marque pas comme notifié, sans quoi
            # la lacune disparaîtrait sans que personne ne l'ait jamais lue.
            continue
        notify_many(
            destinataires,
            EventType.REGLAGES_INFO,
            f'{len(lignes)} traduction(s) manquante(s) cette semaine',
            body=_corps_notification(lignes),
            company=company,
            # Raison FERMÉE (vocabulaire ``NotificationReason``) : le
            # destinataire la reçoit parce qu'il gouverne la localisation de la
            # société, pas parce qu'un enregistrement lui est assigné.
            reason=NotificationReason.MANAGER,
        )
        marquer_notifiees(lignes)
        societes += 1
        total_cles += len(lignes)
    return {'societes_notifiees': societes, 'cles': total_cles}


# ───────────────────────────────────────────────────────────────────────────
# APAR34 — rétention d'audit PLANIFIÉE (D-APAR-3, révisable par le fondateur).
#
# Délègue à l'UNIQUE purgeur ``retention.purge_all_companies`` (le même que la
# commande ``purge_audit_retention`` et l'endpoint admin) : seules les sociétés
# qui ont réglé ``audit_retention_days`` > 0 sont touchées, jamais sous le
# plancher légal de 365 j (``effective_retention_days``), chaque purge
# journalisée par société (section ``audit``, champ ``purge_retention``).
# ───────────────────────────────────────────────────────────────────────────
@shared_task(name='parametres.purge_audit_retention')
def purger_audit():
    """Purge planifiée des journaux d'audit au-delà de la rétention réglée."""
    from .retention import purge_all_companies
    return purge_all_companies()
