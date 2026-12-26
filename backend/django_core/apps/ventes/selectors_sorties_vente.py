"""ASTK257 (C-ASTK-VER4-040) — LA lecture « déjà sorti » d'une vente, lue
par chantiers et stock par la FAÇADE ``apps.ventes.selectors`` (ré-export en
fin de fichier) sans importer ``ventes.domain``. Module PLAT : aucun import
de ``.selectors`` en tête (cycle)."""
from decimal import Decimal


def _signes():
    from apps.stock.services import (
        mouvement_type_entree, mouvement_type_sortie,
    )
    return {mouvement_type_sortie(): 1, mouvement_type_entree(): -1}


def _nettes(lignes, signe):
    """``{produit_id: Decimal}`` des ``(id, produit_id, type, quantité)`` :
    chaque mouvement compté une fois, les ENTRÉES retranchées, borné à 0."""
    vus, sorti = set(), {}
    for mid, pid, typ, qte in lignes:
        if mid not in vus:
            vus.add(mid)
            sorti[pid] = (sorti.get(pid, Decimal('0'))
                          + signe[typ] * Decimal(qte))
    return {pid: q for pid, q in sorti.items() if q > 0}


def sorties_de_la_vente(devis_id, company):
    """``{produit_id: Decimal}`` — Σ des SORTIES sous la référence du devis,
    de ses BC et de son chantier, chaque mouvement compté une fois, NETTES
    des ENTRÉES sous ces références (ASTK262 : stock rendu par l'annulation
    d'une facture), bornées à 0 ; une sortie annulée au magasin ne compte
    pas (``sans_les_annules``). Devis inconnu ou d'une autre société :
    ``{}``. Ne lit jamais ``quantite_deja_sortie_chantier`` (pas de boucle
    avec le chantier). En lot : :func:`sorties_des_ventes`."""
    from apps.installations.selectors import installation_for_devis
    from apps.stock.selectors import mouvements_par_reference
    from apps.stock.selectors_sorties import sans_les_annules
    from .models import BonCommande, Devis
    from .selectors import devis_de_la_societe, devis_predecesseurs_revision_ids
    try:
        devis = devis_de_la_societe(devis_id, company)
    except Devis.DoesNotExist:
        return {}
    inst = installation_for_devis(devis, company=company)
    # ASTK264 — + les versions que la vente REMPLACE par révision (et leurs BC) :
    # la SORTIE d'une facture de V1 reste posée sous ``V1.reference``.
    ventes = [devis.pk, *devis_predecesseurs_revision_ids(devis)]
    refs = {devis.reference, getattr(inst, 'reference', None), *(
        Devis.objects.filter(pk__in=ventes[1:], company=company)
        .values_list('reference', flat=True)), *(
        BonCommande.objects.filter(devis_id__in=ventes, company=company)
        .values_list('reference', flat=True))} - {None, ''}
    signe = _signes()
    return _nettes((ligne for ref in refs for ligne in (
        sans_les_annules(mouvements_par_reference(company, ref))
        .filter(type_mouvement__in=list(signe))
        .values_list('id', 'produit_id', 'type_mouvement', 'quantite'))),
        signe)


def _predecesseurs_en_lot(ids, company):
    """``devis_predecesseurs_revision_ids`` EN LOT : ``({devis_id: [ids des
    versions remplacées]}, {id: référence})``, une requête par NIVEAU de
    révision pour toute la liste (jamais par devis)."""
    from .models import Devis
    avant, reference = {}, {}
    vus, frontiere = set(ids), set(ids)
    while frontiere:
        nouveaux = set()
        for pk, suivant, ref in Devis.objects.filter(
                company=company, superseded_by_id__in=frontiere,
        ).values_list('pk', 'superseded_by_id', 'reference'):
            avant.setdefault(suivant, []).append(pk)
            reference[pk] = ref
            if pk not in vus:
                vus.add(pk)
                nouveaux.add(pk)
        frontiere = nouveaux

    def chaine(pk):
        out, pile, vus_ = [], [pk], {pk}
        while pile:
            for p in avant.get(pile.pop(), ()):
                if p not in vus_:
                    vus_.add(p)
                    out.append(p)
                    pile.append(p)
        return out
    return {pk: chaine(pk) for pk in ids}, reference


def sorties_des_ventes(devis_ids, company):
    """ACHT1424 — :func:`sorties_de_la_vente` EN LOT : ``{devis_id:
    {produit_id: Decimal}}`` pour les devis de ``company`` (un devis inconnu
    ou d'une autre société est absent : l'appelant lit ``{}``). Même règle,
    même chiffre. Requêtes CONSTANTES quel que soit le nombre de devis :
    devis, chantiers, une par niveau de révision (une sans révision), BC,
    mouvements."""
    from apps.installations.selectors_lot import references_chantiers_par_devis
    from apps.stock.selectors_sorties import sans_les_annules
    from apps.stock.selectors_wms import mouvements_par_references
    from .models import BonCommande, Devis
    ids = {i for i in devis_ids if i}
    devis = dict(Devis.objects.filter(pk__in=ids, company=company)
                 .values_list('pk', 'reference')) if ids else {}
    if not devis:
        return {}
    chantiers = references_chantiers_par_devis(devis, company)
    predecesseurs, ref_version = _predecesseurs_en_lot(devis, company)
    ventes = {pk: [pk, *predecesseurs[pk]] for pk in devis}
    bc = {}
    for devis_id, ref in BonCommande.objects.filter(
            devis_id__in={v for vs in ventes.values() for v in vs},
            company=company).values_list('devis_id', 'reference'):
        bc.setdefault(devis_id, []).append(ref)
    refs = {pk: {devis[pk], chantiers.get(pk),
                 *(ref_version.get(v) for v in predecesseurs[pk]),
                 *(r for v in ventes[pk] for r in bc.get(v, ()))} - {None, ''}
            for pk in devis}
    signe = _signes()
    par_ref = {}
    for mid, pid, typ, qte, ref in sans_les_annules(mouvements_par_references(
            company, {r for rs in refs.values() for r in rs},
    )).filter(type_mouvement__in=list(signe)).values_list(
            'id', 'produit_id', 'type_mouvement', 'quantite', 'reference'):
        par_ref.setdefault(ref, []).append((mid, pid, typ, qte))
    return {pk: _nettes((ligne for ref in refs[pk]
                         for ligne in par_ref.get(ref, ())), signe)
            for pk in devis}


def garantie_vendue_du_devis(devis, produit) -> str:
    """D-ACAL-356 — la garantie que ``devis`` imprime pour ``produit``, pour les
    documents d'après-vente des autres apps (dossier de remise). Porte d'entrée :
    le moteur de devis ne s'importe pas hors de ``ventes`` (règle #4)."""
    from .quote_engine.extra_docs import garantie_vendue
    return garantie_vendue(devis, produit)
