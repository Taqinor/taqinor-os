"""DT-50 — « Demander une pièce » depuis une fiche : une ligne attendue, un lien de
dépôt pour la personne, et la ligne se solde quand le fichier arrive."""
import re
from datetime import datetime, time

from django.utils import timezone
from django.utils.text import slugify

from .liens import fin_de_lien
from .models import (
    DEMANDE_DOC_ANNULEE, DEMANDE_DOC_EN_ATTENTE, DEMANDE_DOC_SOLDEE, DemandeDocument, DepotPublic, DocumentLien,
)

#: Où arrivent les fichiers demandés (armoire rangée par l'ERP).
DOSSIER_PIECES_RECUES = 'Pièces reçues'


def _fin_du_lien(echeance):
    """Le lien vit trente jours, ou jusqu'au soir de l'échéance si elle est plus loin."""
    fin = fin_de_lien()
    if echeance:
        fin = max(fin, timezone.make_aware(datetime.combine(echeance, time.max)))
    return fin


def demander_une_piece(*, user, cible, libelle, echeance=None):
    """Crée la ligne attendue sur la fiche ``cible`` (type, objet) et son lien."""
    from . import services
    type_de_fiche, objet = cible
    dossier = services.ensure_root_folder(
        user.company, nom=DOSSIER_PIECES_RECUES,
        cabinet=services.ensure_cabinet(user.company, services.CABINET_ROUTAGES_DEFAUT))
    depot = services.create_depot_public(
        folder=dossier, company=user.company, created_by=user,
        message=f'Pièce demandée : {libelle}', expires_at=_fin_du_lien(echeance))
    return DemandeDocument.objects.create(
        company=user.company, folder=dossier, libelle=libelle, echeance=echeance, created_by=user,
        content_type=type_de_fiche, object_id=objet.pk, depot=depot)


def demandes_de_la_fiche(company, type_de_fiche, objet):
    """Ce qui est encore attendu d'abord, puis ce qui est arrivé."""
    return DemandeDocument.objects.filter(
        company=company, content_type=type_de_fiche, object_id=objet.pk,
    ).exclude(statut=DEMANDE_DOC_ANNULEE).select_related('depot', 'created_by').order_by('statut', 'echeance', 'id')


def annuler_demande(demande):
    """Plus rien n'est attendu : la ligne part et son lien est coupé."""
    from .services import revoke_depot_public
    if demande.depot:
        revoke_depot_public(demande.depot)
    demande.statut = DEMANDE_DOC_ANNULEE
    demande.save(update_fields=['statut', 'updated_at'])


def _demande_du_lien(document):
    donnees = document.custom_data if isinstance(document.custom_data, dict) else {}
    depot = donnees.get('depot_public_id')
    if document.created_by_id or not depot:
        return None
    return DemandeDocument.objects.filter(
        company=document.company, depot__in=DepotPublic.objects.filter(pk=depot, folder=document.folder)).first()


def _solder_par_lien(demande, document):
    """Chaque fichier reçu rejoint la fiche ; le premier solde la ligne."""
    DocumentLien.objects.get_or_create(
        document=document, content_type=demande.content_type, object_id=demande.object_id,
        defaults={'company': demande.company})
    if demande.statut == DEMANDE_DOC_EN_ATTENTE:
        demande.statut, demande.document = DEMANDE_DOC_SOLDEE, document
        demande.save(update_fields=['statut', 'document', 'updated_at'])
    return demande


def matcher_depot_demandes(document):
    """XGED8 — Solde automatiquement une `DemandeDocument` en attente sur le
    même dossier quand un document y est déposé (matching best-effort par
    dossier ; le premier « en_attente » du dossier est soldé — un
    rapprochement plus fin par libellé reste possible côté appelant).

    DT-50 — un fichier reçu par le lien d'une demande la solde, quel que soit
    son nom, et se rattache à la fiche qui l'attendait."""
    par_lien = _demande_du_lien(document)
    if par_lien:
        return _solder_par_lien(par_lien, document)
    en_attente = list(
        DemandeDocument.objects
        .filter(company=document.company, folder=document.folder,
                statut=DEMANDE_DOC_EN_ATTENTE, content_type__isnull=True)
        .select_related('exigence')
        .order_by('created_at', 'id'))
    # ADOC12/ADOC177 — le dépôt ne solde que la demande de SA PROPRE pièce :
    # tous les mots du libellé (ou de son exigence) sont des mots entiers du
    # nom, sans accents ni casse. Jamais de sous-chaîne ni de repli. ADOC188 :
    # mots découpés sur TOUT non-alphanumérique (« CIN.pdf » → cin, pdf).

    def mots(texte):
        return set(re.split(r'[^a-z0-9]+', slugify(re.sub(r'[\W_]+', ' ', texte or '')))) - {''}
    mots_nom = mots(document.nom)
    demande = None
    for candidate in en_attente:
        libelles = [candidate.libelle or '']
        if candidate.exigence_id:
            libelles.append(candidate.exigence.libelle or '')
        if any(mots(lib) and mots(lib) <= mots_nom for lib in libelles):
            demande = candidate
            break
    if demande is None:
        return None
    demande.statut = DEMANDE_DOC_SOLDEE
    demande.document = document
    demande.save(update_fields=['statut', 'document', 'updated_at'])
    return demande
