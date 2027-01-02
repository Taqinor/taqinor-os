"""Récepteurs de persistance du module Portail (``apps.portail``).

WIR94 — dépôt GED canonique de l'upload portail. Cette orchestration
cross-app vivait d'abord dans ``DocumentClientPortail.save()`` ; elle est
REMONTÉE ici, hors de ``models.py``, parce qu'un modèle ne doit pas orchestrer
d'écriture cross-app : l'import ``portail.models -> ged.services`` tirait tout
le graphe ``ged → notifications → ventes/sav/stock`` dans le module de modèles
et cassait le contrat CI ``portail-models-decoupled`` (``.importlinter``, règle
« Cross-app boundary » de CLAUDE.md). Le contrat est JUSTE — c'était le code
qui était mal placé.

Patron : celui déjà en place dans ``apps/crm/tiers_bridge.py`` (récepteur
``post_save`` à ``sender`` STRING — aucun import de modèle — + import
FONCTION-LOCAL du ``services.py`` de l'app cible, dépôt best-effort). Câblé au
démarrage par ``PortailConfig.ready``.

Le comportement WIR94 est conservé À L'IDENTIQUE, y compris son séquencement :

* ``pre_save`` (émis AVANT que ``FileField.pre_save`` ne commite le fichier au
  stockage objet) lit les octets et le ``content_type`` sur le fichier ENCORE
  EN MÉMOIRE — aucun appel de stockage supplémentaire, et le mime de l'upload
  n'est pas perdu (il n'existe plus une fois le ``FieldFile`` recréé depuis le
  nom stocké) ;
* ``post_save`` (émis HORS du bloc atomique de ``save_base``, exactement là où
  l'ancien code appelait la GED après ``super().save()``) dépose les octets via
  ``ged.services.deposit_document`` puis lie ``document_ged``.

Garanties inchangées : dépôt BEST-EFFORT (un échec GED ne casse jamais
l'enregistrement du document portail), IDEMPOTENT (``source_type``/``source_id``
côté GED, plus le garde-fou ``document_ged_id`` déjà posé côté portail : un
second ``save()`` sans nouveau fichier ne redépose rien), et ``raw=True``
(chargement de fixtures) reste sans effet — comme avant, où ``loaddata``
court-circuitait ``save()``.
"""
from django.db import transaction
from django.db.models.signals import post_save, pre_save
from django.dispatch import receiver
import logging

from core.events import abonne_best_effort, facture_payee, ticket_resolu

logger = logging.getLogger(__name__)

#: Attribut transitoire porté par l'instance entre ``pre_save`` et
#: ``post_save`` (les octets ne sont plus lisibles après le commit du
#: ``FileField``). Jamais persisté.
_CONTENU_ATTR = '_wir94_upload_a_deposer'

SOURCE_TYPE = 'portail.documentclientportail'


@receiver(pre_save, sender='portail.DocumentClientPortail',
          dispatch_uid='portail_document_capture_upload_pour_ged')
def capturer_upload_pour_ged(sender, instance, raw=False, **kwargs):
    """Lit les octets de l'upload AVANT que le ``FileField`` ne soit commité.

    Même garde qu'avant : on ne capture que s'il y a un fichier ET qu'aucun
    document GED n'est encore lié (idempotence). Toute erreur de lecture
    annule silencieusement la capture — le dépôt est best-effort.
    """
    if raw:
        return
    setattr(instance, _CONTENU_ATTR, None)
    if not (instance.fichier and not instance.document_ged_id):
        return
    fichier = getattr(instance.fichier, 'file', None)
    if fichier is None:
        return
    try:
        fichier.seek(0)
        contenu = fichier.read()
        fichier.seek(0)
        mime = getattr(fichier, 'content_type', '') or ''
    except Exception:  # pragma: no cover - défensif (lecture best-effort)
        logger.warning("capturer_upload_pour_ged : erreur absorbée, repli dégradé", exc_info=True)
        return
    if contenu:
        setattr(instance, _CONTENU_ATTR, (contenu, mime))


def _capture_depuis_minio(instance):
    """AUD835 — relit les octets depuis MinIO quand l'upload y est parti.

    Depuis AUD835 le fichier ne transite plus par le ``FileField`` : le
    sérialiseur le téléverse dans MinIO et pose ``fichier_key``. La capture
    ``pre_save`` (octets encore en mémoire) ne peut donc plus rien voir, et le
    dépôt GED canonique (WIR94) serait perdu en silence. On relit alors le
    contenu par sa clé — best-effort, exactement comme le reste du dépôt.
    Rend ``(contenu, mime)`` ou ``None``.
    """
    cle = getattr(instance, 'fichier_key', '') or ''
    if not cle or instance.document_ged_id:
        return None
    try:
        from apps.records.storage import fetch_attachment

        contenu, erreur = fetch_attachment(cle)
    except Exception:  # pragma: no cover - défensif (dépôt best-effort)
        logger.warning("_capture_depuis_minio : erreur absorbée, repli dégradé", exc_info=True)
        return None
    if not contenu or erreur:
        return None
    return contenu, (getattr(instance, 'fichier_mime', '') or '')


@receiver(post_save, sender='portail.DocumentClientPortail',
          dispatch_uid='portail_document_depot_ged')
def deposer_upload_dans_ged(sender, instance, raw=False, **kwargs):
    """Dépose l'upload dans la GED canonique et lie ``document_ged``.

    ACEL65 — un fichier en MinIO (``fichier_key``, seul chemin vivant depuis
    AUD835) part APRÈS commit dans la tâche ``portail.deposer_document_ged``,
    relancée en cas d'échec (l'échec définitif est consigné par le récepteur
    ``task_failure``). Seuls les octets legacy encore en mémoire (``FileField``)
    sont déposés ici, best-effort : rien d'autre ne peut les relire.
    """
    if raw:
        return
    capture = getattr(instance, _CONTENU_ATTR, None)
    # Consommé une seule fois : un save() ultérieur sans nouveau fichier ne
    # redépose rien.
    setattr(instance, _CONTENU_ATTR, None)
    if capture:
        try:
            deposer_dans_ged(instance, capture)
        except Exception:  # noqa: BLE001 — legacy best-effort, journalisé (D-ENF22-BLE001)
            logger.warning("deposer_upload_dans_ged : erreur absorbée, repli dégradé", exc_info=True)
        return
    if getattr(instance, 'fichier_key', '') and not instance.document_ged_id:
        from .tasks import deposer_document_ged

        pk = instance.pk
        transaction.on_commit(lambda: deposer_document_ged.delay(pk))


def deposer_dans_ged(instance, capture):
    """Dépose ``(contenu, mime)`` en GED et lie ``document_ged`` ; LÈVE si la GED
    échoue (l'appelant décide : journaliser ou relancer).

    Frontière cross-app : ``ged.services.deposit_document`` (import
    FONCTION-LOCAL, jamais ``apps.ged.models``/``views``), idempotent par
    ``source_type``/``source_id``."""
    contenu, mime = capture
    from apps.ged import services as ged_services

    nom = instance.libelle or instance.get_type_document_display()
    document, _created = ged_services.deposit_document(
        company=instance.company,
        nom=nom,
        source_type=SOURCE_TYPE,
        source_id=instance.pk,
        contenu_bytes=contenu,
        mime=mime,
        description=(
            'Document déposé par le client via le portail '
            f'(WIR94) — {nom}.'),
        cabinet_nom='Portail client',
        folder_nom='Documents clients',
        created_by=None,
    )
    type(instance).objects.filter(pk=instance.pk).update(
        document_ged_id=document.pk)
    instance.document_ged_id = document.pk
    return document.pk


@receiver(ticket_resolu, dispatch_uid='portail_demande_suit_ticket_resolu')
def resoudre_demande_sur_ticket_resolu(sender, ticket, company, **kwargs):
    """ASOC44 — la demande portail prise en charge suit la résolution de son
    ticket SAV (« Résolue » côté client). Best-effort : la résolution du
    ticket est déjà actée côté ``sav``."""
    try:
        from .models import DemandeTicketPortail

        DemandeTicketPortail.objects.filter(
            company=company, ticket_id=ticket.pk,
            statut=DemandeTicketPortail.Statut.PRISE_EN_CHARGE,
        ).update(statut=DemandeTicketPortail.Statut.RESOLUE)
    except Exception:  # noqa: BLE001 — best-effort, ne casse jamais (D-ENF22-BLE001)
        logger.warning('ASOC44 : demande portail non résolue pour ticket #%s',
                       getattr(ticket, 'pk', '?'), exc_info=True)


@receiver(post_save, sender='crm.Client', dispatch_uid='portail_client_anonymise_coupe_l_acces')
def couper_l_acces_du_client_anonymise(sender, instance, raw=False, **kwargs):
    """SEC-4 — effacer un client ferme aussi sa porte (comptes, séances, lien, invitations) et
    SEC-8 — ses adresses et celles de ses collègues en sortent."""
    if raw or not getattr(instance, 'is_anonymized', False):
        return
    try:
        from .services import effacer_identites_portail, revoquer_acces_client
        with transaction.atomic():
            revoquer_acces_client(instance.company, instance.pk)
            effacer_identites_portail(instance.company, instance.pk)
    except Exception:  # noqa: BLE001 — l'effacement légal va à son terme, l'échec est dit (D-ENF22-BLE001)
        logger.error("SEC-4 : accès portail du client anonymisé #%s resté ouvert", instance.pk, exc_info=True)


@receiver(facture_payee, dispatch_uid='portail_facture_payee_ferme_tache_virement')
@abonne_best_effort
def fermer_tache_du_virement(sender, instance, company, user=None, **kwargs):
    """VIR-1 — la facture est réglée : « virement annoncé, à vérifier en banque » n'attend plus."""
    from .avis_virement import fermer_taches
    fermer_taches(company, instance.pk, user)
