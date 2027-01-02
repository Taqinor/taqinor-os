"""DT-07 — pièces comptables de la GED : jamais effacées pour de bon par mégarde.

Une facture de vente (avoir, note de débit) ou un justificatif de dépense se
met à la corbeille et se restaure comme tout document ; l'effacement définitif
est refusé, avec la raison. Règle fondateur « le directeur peut tout »
(``docs/claude-memory/directeur-peut-tout.md``) : le refus du geste manuel est
un 409 que seul le Directeur franchit, tracé au journal. La purge automatique et
la destruction par lot n'ont personne pour confirmer : elles passent la pièce.
"""
from django.db import transaction

from core import passe_outre

from .models import DocumentLien

#: Pièces de vente déposées par le routage (``custom_data.routage_source``).
SOURCES_VENTE = {
    'ventes_facture': 'une facture de vente',
    'ventes_avoir': 'un avoir',
    'ventes_note_debit': 'une note de débit',
}
#: Types posés à la main, par la classification (GED34) ou par la lecture du
#: fichier (GED33), sous l'une des ``CLES_TYPE``.
CLES_TYPE = ('type_document', 'type', 'categorie', 'type_piece')
TYPES = {
    'facture': 'une facture',
    'avoir': 'un avoir',
    'facture_fournisseur': 'un justificatif de dépense',
    'justificatif': 'un justificatif de dépense',
    'justificatif_depense': 'un justificatif de dépense',
    'note_frais': 'un justificatif de dépense',
    'recu': 'un justificatif de dépense',
}
#: Fiches dont les documents liés sont des pièces comptables.
CIBLES = {
    ('facturation', 'facture'): 'une pièce de facture',
    ('installations', 'demandeachat'): 'un justificatif de dépense',
}


def nature(document):
    """Ce qu'est la pièce comptable (« une facture de vente »…), ou ``''``."""
    donnees = document.custom_data if isinstance(document.custom_data, dict) else {}
    vente = SOURCES_VENTE.get(str(donnees.get('routage_source') or ''))
    if vente:
        return vente
    # Routée avant que la source soit notée (21/12/2026) : seules les ventes
    # déposaient alors des pièces ainsi (``selectors``, même lecture).
    if donnees.get('routage_reference') and not donnees.get('routage_source'):
        return 'une pièce de vente'
    for cle in CLES_TYPE:
        valeur = str(donnees.get(cle) or '').strip().lower().replace('ç', 'c')
        connue = TYPES.get(valeur.replace(' ', '_').replace('-', '_'))
        if connue:
            return connue
    for cible in DocumentLien.objects.filter(document=document).values_list(
            'content_type__app_label', 'content_type__model'):
        if cible in CIBLES:
            return CIBLES[cible]
    return ''


def garder_les_reperes(document, saisies):
    """Métadonnées à enregistrer : les champs saisis, plus ce que le serveur
    avait posé (routage, source, type lu). Sans cela, remplacer les métadonnées
    effacerait la protection de la pièce."""
    from apps.customfields.models import CustomFieldDef

    avant = document.custom_data if isinstance(document.custom_data, dict) else {}
    modifiables = set(CustomFieldDef.objects.filter(
        company_id=document.company_id, module='document', actif=True,
    ).values_list('code', flat=True))
    reperes = {cle: valeur for cle, valeur in avant.items()
               if cle not in modifiables or cle.startswith(('routage_', 'source_'))}
    return {**saisies, **reperes}


def exiger_effacable(document, request):
    """409 expliqué si ``document`` est une pièce comptable (sauf passe-outre)."""
    quoi = nature(document)
    if quoi:
        passe_outre.franchir(
            {'detail': (
                f'« {document.nom} » est {quoi} : la comptabilité doit la garder, '
                'elle ne se supprime pas définitivement. Elle reste dans la '
                'corbeille et peut être restaurée.')},
            request=request, objet=document, action='delete',
            geste=f'suppression définitive de « {document.nom} » ({quoi})',
            effet='Le fichier sera effacé et ne pourra plus être retrouvé.')


def purger(document, request):
    """Purge manuelle depuis la corbeille, pièce comptable protégée. Archivage
    légal et gel légal, que personne ne franchit, répondent d'abord."""
    from . import services
    with transaction.atomic():
        if not (document.est_archive_legalement or document.est_sous_legal_hold):
            exiger_effacable(document, request)
        services.purger_definitivement(document)


def supprimer_version(version, request):
    """Effacer une version efface son fichier : même garde que la purge."""
    document = version.document
    with transaction.atomic():
        if not (document.est_archive_legalement or document.est_sous_legal_hold):
            exiger_effacable(document, request)
        version.delete()
