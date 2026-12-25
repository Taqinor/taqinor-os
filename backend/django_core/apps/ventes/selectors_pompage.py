"""Lectures du devis AGRICOLE pour l'atelier de pose (lecture seule, bornée société)."""


def etat_du_devis_agricole(devis_id, company):
    """``{brouillon, variateur}`` du devis agricole, ou ``None`` hors société.

    ``brouillon`` : ses lignes peuvent encore suivre la pose (un devis envoyé garde les siennes).
    ``variateur`` (P99-16) : une ligne retenue (ni optionnelle, ni variante « avec ») en porte un."""
    from apps.stock.selectors import role_pompage_produit

    from .models import Devis

    devis = Devis.objects.filter(
        pk=devis_id, company=company,
        mode_installation=Devis.ModeInstallation.AGRICOLE).only('pk', 'statut').first()
    if devis is None:
        return None
    lignes = (devis.lignes
              .filter(type_ligne='produit', produit_id__isnull=False, optionnelle=False)
              .exclude(variante='avec').select_related('produit', 'produit__categorie'))
    return {'brouillon': devis.statut == Devis.Statut.BROUILLON,
            'variateur': any(role_pompage_produit(ligne.produit) == 'variateur_pompage'
                             for ligne in lignes)}


def phrase_devis_sans_variateur(lead_id, company):
    """La phrase du devis agricole courant du lead quand il n'a plus de variateur, sinon ``None``."""
    from .domain.pompage import DEVIS_SANS_VARIATEUR
    from .selectors_calepinage import cible_du_devis_agricole_du_lead

    lu = cible_du_devis_agricole_du_lead(lead_id, company)
    etat = etat_du_devis_agricole(lu['devis']['id'], company) if lu else None
    return DEVIS_SANS_VARIATEUR if etat and not etat['variateur'] else None


def pompe_du_devis_lie(devis_id, company):
    """D-ACAL-322 — la pompe du devis ``devis_id`` (``{produit, designation, pompe_kw}``), ou
    ``None`` : devis absent, d'une autre société, ou sans ligne de pompe. Aucun prix."""
    from .models import Devis
    from .selectors_calepinage import _pompe_du_devis

    if not devis_id or company is None:
        return None
    devis = Devis.objects.filter(pk=devis_id, company=company).first()
    return _pompe_du_devis(devis) if devis is not None else None
