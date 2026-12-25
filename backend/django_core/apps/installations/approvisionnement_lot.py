"""ACHT1927 — ``selectors.approvisionnement_chantier`` et les séries lus EN LOT
pour l'écran « Matériel » : mêmes valeurs, sans requête par chantier, aucun prix.
Seule exception : une nomenclature jamais gelée se relit sur le devis du
chantier (``services._freeze_bom``)."""
from .carte_chantier import (
    _anterieures, _deja_sorties_en_lot, _lectures_groupees, _livraisons_prevues, _quantites,
)
from .selectors_lot import CHAMPS_RELEVE, raisons_pret_a_poser, series_des_chantiers


def lignes_du_besoin(besoins, produits, fournisseurs):
    """Fonction pure. ``besoins`` = ``{produit_id: (requis, déjà sorti, disponible,
    en commande envoyée)}`` ; le manque est celui de ``compute_besoin_materiel``,
    le fournisseur le moins cher (``fournisseurs``), sinon celui du catalogue."""
    lignes = []
    for pid, (requis, sorti, disponible, envoye) in besoins.items():
        p = produits[pid]
        lignes.append({
            'produit_id': pid, 'designation': p.nom, 'requis': requis,
            'deja_sorti': sorti, 'disponible': disponible, 'en_commande_envoye': envoye,
            'manque': max(max(requis - sorti - disponible, 0) - envoye, 0),
            'fournisseur_nom': fournisseurs.get(pid, p.fournisseur.nom if p.fournisseur_id else None),
            'stock_total': p.quantite_stock})
    return sorted(lignes, key=lambda li: li['designation'].lower())


def _fournisseurs_les_moins_chers(catalogue):
    """``{produit_id: nom}`` : la règle de ``stock.services.cheapest_prix_fournisseur``."""
    from django.db.models import Q
    from django.utils import timezone
    jour, p = timezone.localdate(), 'prix_fournisseurs__'
    # Du plus cher au moins cher : le moins cher, écrit en dernier, reste.
    return dict(catalogue.filter(
        Q(**{p + 'date_debut__isnull': True}) | Q(**{p + 'date_debut__lte': jour}),
        Q(**{p + 'date_fin__isnull': True}) | Q(**{p + 'date_fin__gte': jour}),
        **{p + 'prix_achat__gt': 0, p + 'fournisseur__is_archived': False},
    ).order_by('-' + p + 'prix_achat').values_list('pk', p + 'fournisseur__nom'))


def _sorties_a_la_pose(company, chantiers):
    """``{(pk, produit_id): quantité}`` sortie au passage « Installé » (N14) d'un
    chantier sans devis revenu en arrière : ``_deja_sorties_en_lot`` ne la lit pas."""
    from apps.stock.selectors_wms import mouvements_par_references
    from apps.stock.services import mouvement_type_sortie
    from .services import _note_consommation_n14
    notes = {_note_consommation_n14(c): c for c in chantiers if not c.devis_id}
    total = {}
    for note, ref, pid, quantite in mouvements_par_references(
            company, [c.reference for c in notes.values()]).filter(
            type_mouvement=mouvement_type_sortie(), note__in=list(notes),
    ).values_list('note', 'reference', 'produit_id', 'quantite'):
        if notes[note].reference == ref:
            total[notes[note].pk, pid] = total.get((notes[note].pk, pid), 0) + quantite
    return total


def approvisionnements(company, chantiers, preparations):
    """``{pk: {lignes, bons_commande, resume}}``, les seules clés que lit
    ``materiel_chantiers`` (``bons_commande`` : la prochaine livraison envoyée)."""
    from apps.stock.selectors import produits_qs
    from apps.stock.selectors_prestation import sans_prestations
    quantites = {c.pk: _quantites(c) for c in chantiers}
    ids = {pid for q in quantites.values() for pid in q}
    catalogue = produits_qs(company).filter(pk__in=ids)
    produits = {p.pk: p for p in catalogue.select_related('fournisseur', 'categorie')}
    fournisseurs = _fournisseurs_les_moins_chers(catalogue)
    _stock, reservations, assemblage, envoyes = _lectures_groupees(chantiers, ids)
    sorties = _deja_sorties_en_lot(chantiers, quantites)
    a_la_pose = _sorties_a_la_pose(company, chantiers)
    livraisons = _livraisons_prevues(chantiers)
    out = {}
    for c in chantiers:
        voulus = quantites[c.pk]
        materiel = sans_prestations({pid: produits[pid] for pid in voulus if pid in produits}, c.bom)
        lignes = lignes_du_besoin({pid: (
            voulus[pid], sorties[c.pk][pid] + a_la_pose.get((c.pk, pid), 0),
            max(p.quantite_stock - _anterieures(c.pk, pid, reservations, assemblage), 0),
            envoyes.get((c.pk, pid), 0)) for pid, p in materiel.items()}, produits, fournisseurs)
        pret, _raisons = raisons_pret_a_poser(
            c, lignes, sum(li['manque'] > 0 for li in lignes), preparations[c.pk])
        out[c.pk] = {'lignes': lignes, 'resume': {'pret_a_poser': pret}, 'bons_commande': [
            {'statut': 'envoye', 'date_livraison_prevue': livraisons[c.pk].isoformat()}
        ] if c.pk in livraisons else []}
    return out


def series_relevees(company, chantiers, interventions):
    """``{pk: {releves, attendues} | None}`` des chantiers de ``interventions``
    (``{pk: intervention}``) : le compte de ``serials_attendus_intervention``."""
    from .models import ComponentSerial
    from .selectors import serials_attendus_intervention
    geles = [c for c in chantiers if c.pk in interventions and c.bom]
    releves = {}
    for s in (ComponentSerial.objects
              .filter(company=company, intervention__installation_id__in=[c.pk for c in geles])
              .exclude(numero_serie='').order_by('id')
              .values('intervention__installation_id', *CHAMPS_RELEVE)):
        releves.setdefault(s['intervention__installation_id'], []).append(s)
    out = series_des_chantiers(company, geles, releves)
    for c in chantiers:  # nomenclature non gelée : le lot ne lit pas le devis
        if c.pk in interventions and not c.bom and c.devis_id:
            s = serials_attendus_intervention(interventions[c.pk])
            out[c.pk] = {'releves': s['nb_releves'], 'attendues': s['nb_attendus']}
    return out
