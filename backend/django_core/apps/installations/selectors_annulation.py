"""Sélecteurs cross-app des annulations : le blocage d'une annulation
d'acceptation par le chantier, et le matériel d'une vente déjà revenu au stock
par un retour de chantier (module à part : ``selectors.py`` est un fichier mur,
garde C20)."""


def blocage_annulation_acceptation(devis_id, company):
    """Décision fondateur (08/10/2026) — le chantier né de l'acceptation du
    devis ``devis_id`` empêche-t-il d'annuler cette acceptation ?

    Raison en français, ou ``None`` si chaque chantier non annulé est INITIAL :
    « Signé », ni pose, ni intervention DATÉE (ACSV90), ni stock SORTI, ni BCF envoyé ou
    reçu tant qu'il n'est pas annulé (D-ADVS-5, ACSV6). Une réservation non consommée est libérée par l'annulation.
    Lecture seule, bornée à ``company`` (jamais de fuite cross-tenant)."""
    from apps.achats.selectors import bcf_du_chantier
    from .models import Installation
    from .services import MOTIF_ANNULATION_DESACCEPTATION
    # ACSV7 — un chantier annulé À LA MAIN reste examiné pour ses suites réelles
    # (stock sorti, BCF envoyé ou reçu) ; seul l'annulé par désacceptation est ignoré.
    qs = Installation.objects.filter(devis_id=devis_id).exclude(
        annule=True, motif_annulation=MOTIF_ANNULATION_DESACCEPTATION[:255])
    if company is not None:
        qs = qs.filter(company=company)
    for inst in qs.order_by('pk'):
        if not inst.annule and (Installation.canonical_statut(inst.statut)
                                != Installation.Statut.SIGNE):
            return (f'le chantier {inst.reference} est déjà à l’étape '
                    f'« {inst.get_statut_display()} ».')
        if not inst.annule and inst.date_pose_prevue is not None:
            return (f'la pose du chantier {inst.reference} est déjà '
                    'planifiée.')
        nb = 0 if inst.annule else inst.interventions.filter(
            annulee=False, date_prevue__isnull=False).count()
        if nb:
            return (f'le chantier {inst.reference} a déjà {nb} '
                    "intervention(s) planifiée(s). Annulez-les d'abord.")
        if inst.reservations.filter(consomme=True).exists():
            return (f'du stock a déjà été sorti pour le chantier '
                    f'{inst.reference}.')
        for bon in bcf_du_chantier(inst):
            if bon['statut'] in ('envoye', 'recu'):
                etat = 'reçu' if bon['statut'] == 'recu' else 'envoyé'
                return (f"le bon de commande fournisseur {bon['reference']} "
                        f"est {etat} : annulez-le d'abord.")
    return None


def retours_valides_de_la_vente(devis_id, company):
    """Passe-outre du directeur (vague 2, annulation d'un bon de commande
    livré) — ``{produit_id: Decimal}`` : le matériel de la vente DÉJÀ REVENU au
    stock par un retour de matériel VALIDÉ sur un chantier né du devis
    (chantier annulé compris ; l'entrée est posée sous ``RETOUR-<chantier>``,
    hors des références de la vente). Qui rend le stock d'une vente le déduit,
    pour ne jamais rendre deux fois le même matériel. Lecture seule, bornée à
    ``company``."""
    from django.db.models import Sum
    from .models_retour_materiel import RetourMateriel, RetourMaterielLigne
    qs = RetourMaterielLigne.objects.filter(
        retour__installation__devis_id=devis_id, produit_id__isnull=False,
        retour__statut=RetourMateriel.Statut.VALIDE)
    if company is not None:
        qs = qs.filter(retour__installation__company=company)
    return dict(qs.order_by().values_list('produit_id')
                .annotate(total=Sum('quantite')))
