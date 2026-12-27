"""Déposer le dossier as-built d'un chantier, et dire ce que le bureau peut
encore fournir au pack de remise (contrat ``chantier_dossier_as_built.json``).

Le fichier passe par le stockage des pièces jointes du chantier
(``apps.records``) ; rien n'est écrasé : chaque dépôt AJOUTE une révision datée
du jour. La règle de présence reste celle du pack (``assemble_handover_pieces``)."""
from django.contrib.contenttypes.models import ContentType
from django.db import transaction

from core import passe_outre
from core.dates import aujourd_hui_local

from . import activity
from .models import DocumentProjet, RevisionDocument

#: Les deux documents que le pack accepte comme as-built.
TYPES_AS_BUILT = (DocumentProjet.TypeDoc.SCHEMA_UNIFILAIRE,
                  DocumentProjet.TypeDoc.PLAN_CHAINES)


def _rang(indice):
    """« A » → 1, « Z » → 26, « AA » → 27 ; 0 pour un indice écrit autrement."""
    if not (indice.isascii() and indice.isalpha() and indice.isupper()):
        return 0
    rang = 0
    for lettre in indice:
        rang = rang * 26 + ord(lettre) - 64
    return rang


def indice_suivant(indices):
    """L'indice de révision qui suit le plus haut de ``indices``."""
    rang = max((_rang(i) for i in indices), default=0) + 1
    lettres = ''
    while rang:
        rang, reste = divmod(rang - 1, 26)
        lettres = chr(65 + reste) + lettres
    return lettres


def condition_as_built(installation):
    """La phrase à dire quand un dépôt fait AUJOURD'HUI ne suffirait pas au
    dossier (site pro : révision postérieure à la pose réelle), sinon ``None``."""
    from .services import est_chantier_industriel
    if not est_chantier_industriel(installation):
        return None
    pose = installation.date_pose_reelle
    if pose is None:
        return ("Site professionnel : le document ne compte au dossier qu'une fois "
                "la date de pose réelle renseignée sur la fiche du chantier.")
    if aujourd_hui_local() <= pose:
        return ("Site professionnel : seul un document déposé après le jour de la "
                f"pose réelle ({pose:%d/%m/%Y}) compte au dossier.")
    return None


def deposer_as_built(installation, type_doc, meta, user):
    """Range le fichier déjà stocké (``meta``) sur le chantier et ajoute la
    révision du jour. Le document du type est réutilisé tel quel s'il existe."""
    from apps.records.models import Attachment
    with transaction.atomic():
        # Même verrou que ``services_seed_documents`` : un seul document par
        # type, un seul prochain indice.
        type(installation).objects.select_for_update().filter(
            pk=installation.pk).first()
        document = DocumentProjet.objects.filter(
            installation=installation, type_doc=type_doc).order_by('id').first()
        if document is None:
            document = DocumentProjet.objects.create(
                company=installation.company, installation=installation,
                type_doc=type_doc,
                titre=f'{DocumentProjet.TypeDoc(type_doc).label} (as-built)')
        piece = Attachment.objects.create(
            company=installation.company, object_id=installation.pk,
            content_type=ContentType.objects.get_for_model(type(installation)),
            uploaded_by=user, **meta)
        revision = RevisionDocument.objects.create(
            company=installation.company, document=document,
            indice=indice_suivant(
                document.inst_revisions.values_list('indice', flat=True)),
            date_revision=aujourd_hui_local(), auteur=user, fichier=piece)
        activity.log_note(
            installation, user,
            f'Dossier as-built déposé : {document.get_type_doc_display()}, '
            f'révision {revision.indice} ({piece.filename})')
    return revision


def pieces_a_fournir(installation, user, *, peut_modifier):
    """Le bloc ``pieces_a_fournir`` de la réception : les gestes que le serveur
    acceptera de ``user``, jugés par la route de dépôt et par la mise à jour de
    la fiche (``peut_modifier``), et le dossier 82-21 lié s'il existe."""
    from apps.ventes.selectors_reglementaire import dossier_8221_de_devis

    from .permissions import la_route_ouvre
    from .views.depot_as_built import DepotAsBuiltView
    dossier = dossier_8221_de_devis(installation.company, installation.devis_id)
    return {
        'peut_deposer_as_built': (
            la_route_ouvre(DepotAsBuiltView, 'post', user, installation)
            and (not installation.annule or passe_outre.est_directeur(user))),
        'condition_as_built': condition_as_built(installation),
        'peut_completer_8221': bool(peut_modifier),
        'dossier_8221': dossier.pk if dossier is not None else None,
    }
