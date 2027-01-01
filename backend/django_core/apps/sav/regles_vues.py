"""Petites règles sorties de ``views.py`` (fichier au plafond de taille, C20).

- ``poser_dates_statut`` : dates d'une réclamation fournisseur (ASAV37).
- ``refus_fusion_doublon_facture`` : texte du refus de fusion d'un doublon
  déjà facturé (ACSV57).
"""
from django.utils import timezone

from core.numbering import est_reference_provisoire

from .models import WarrantyClaim


def poser_dates_statut(claim):
    """ASAV37 — le serveur pose ``date_envoi_fournisseur`` (envoi) et
    ``date_resolution`` (résolu / refusé) à la transition, si vides
    (date locale Maroc). Quitter résolu / refusé vide ``date_resolution``.
    Éditer un autre champ ne les touche pas."""
    champs = []
    aujourdhui = timezone.localdate()
    if (claim.statut == WarrantyClaim.Statut.ENVOYE
            and not claim.date_envoi_fournisseur):
        claim.date_envoi_fournisseur = aujourdhui
        champs.append('date_envoi_fournisseur')
    clos = claim.statut in (WarrantyClaim.Statut.RESOLU,
                            WarrantyClaim.Statut.REFUSE)
    if clos != bool(claim.date_resolution):
        claim.date_resolution = aujourdhui if clos else None
        champs.append('date_resolution')
    if champs:
        claim.save(update_fields=champs)


def refus_fusion_doublon_facture(company, facture_id):
    """ACSV57 — le refus cite la RÉFÉRENCE de la facture du doublon, jamais
    son identifiant interne ; une facture encore en brouillon (référence
    provisoire) ou introuvable n'affiche aucun numéro."""
    from apps.ventes.selectors import get_facture_scoped

    facture = get_facture_scoped(company, facture_id)
    if facture is None:
        precision = ''
    elif est_reference_provisoire(facture.reference):
        precision = ' (facture en brouillon)'
    else:
        precision = f' (facture {facture.reference})'
    return (f'Ce doublon est déjà facturé{precision} : '
            'annulez sa facture avant de fusionner.')
