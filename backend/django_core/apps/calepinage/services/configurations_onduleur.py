"""ACAL616 — 2 à 3 configurations d'onduleur COMPARABLES (CAP-D3-01).

L'onduleur RETENU du calepinage (désigné, sinon celui du devis lié — même
résolution que l'entrée électrique) et ses deux voisins de puissance du
catalogue de la SOCIÉTÉ, chacun évalué À CHAUD par le moteur existant :

* verdict, bloquants, alertes, manquantes : ``evaluation_electrique`` avec
  ``entree={'onduleur_produit': id}`` — les textes du moteur, jamais
  réécrits ;
* nombre, puissance AC totale, puissance DC, ratio DC/AC :
  ``chaines.evaluer_onduleurs`` (réglages société de la section
  ``electrique_societe``) ;
* entrées MPPT utilisées (entrées distinctes des chaînes conçues) et
  disponibles (``n_mppt`` de la fiche × nombre).

Un nombre non calculable vaut ``None`` (jamais 0). Lecture PURE : rien n'est
écrit. AUCUN prix (l'argent reste dans ``apps/ventes``). Forme du contrat
``contract_samples/calepinage_configurations_onduleur.json`` (ACAL614).
"""
from __future__ import annotations

__all__ = ['configurations_onduleur']

GESTE_ONDULEUR = ("Aucun onduleur désigné : choisissez un onduleur dans "
                  "l'onglet Matériel électrique pour comparer ses voisins.")
#: Lot 67 — L-TRI : le voisin manque parce que la phase du client écarte ceux du catalogue.
MOTIF_VOISIN_PHASE = ("Aucun onduleur %s %s puissant dans le catalogue de la société "
                      "(client %s : un onduleur %s ne se raccorde pas à son compteur).")
_MOTS_PHASE = {'triphase': ('triphasé', 'monophasé'), 'monophase': ('monophasé', 'triphasé')}


def _libelle(produit):
    return ((getattr(produit, 'nom', '') or '').strip()
            or ('Produit %s' % produit.pk))


def _ac_kw(specs):
    from .valeurs import nombre

    valeur = nombre((specs or {}).get('ac_kw'))
    return valeur if valeur and valeur > 0 else None


def _alerte_du_ratio(calepinage, conception, donnees, calcul, valeur, reglages):
    """ACAL1538 — LE verdict du ratio DC/AC (``ratio_devis.juger_ratio``, la règle unique, mêmes
    bornes que l'étape Électrique : marché, société, règle du devis) : refusé, sa phrase servie ;
    sinon ``''``. La carte ne dit plus « Conforme » quand le reste de l'écran refuse le ratio."""
    from core.electrique.types import fr

    from .electrique import _parametres_electriques
    from .ratio_devis import bornes_du_verdict, bornes_ratio, detail_ratio, juger_ratio

    if valeur is None:
        return ''
    bornes = bornes_du_verdict(bornes_ratio(
        exigence_marche=(donnees or {}).get('exigence_marche'),
        parametres_societe=_parametres_electriques(calepinage), reglages=reglages), calcul, conception)
    if juger_ratio(valeur, bornes, reglages) is not False:
        return ''
    return detail_ratio(fr(valeur, 2), False, bornes, valeur=valeur, reglages=reglages,
                        conception=conception)


def _configuration(calepinage, produit, specs, role, reglages):
    from .chaines import evaluer_onduleurs_raccordes
    from .electrique import conception_du_calepinage, evaluation_electrique
    from .tensions_chaines import conception_cablee, imposee_et_refus
    from .valeurs import nombre

    entree = {'onduleur_produit': produit.pk}
    evaluation = evaluation_electrique(calepinage, entree=entree)
    conception, _materiel, donnees, _document = conception_du_calepinage(calepinage, entree=entree)
    # Lot 22 (reprise du ratio) — puissance DC et ratio des panneaux RACCORDÉS (le câblage effectif
    # que ``evaluation_electrique`` juge pour la même carte), la source du verdict ``ratio_dc_ac`` ;
    # rien de raccordé : ``null`` (« non calculable » à l'écran), jamais le total posé.
    calcul = (None if conception.fiche_incomplete
              else evaluer_onduleurs_raccordes(
                  conception,
                  conception_cablee(conception, imposee_et_refus((donnees or {}).get('affectation_manuelle'))[0]),
                  reglages=reglages))
    nb = calcul.nombre if calcul is not None and calcul.nombre else None
    ratio = getattr(calcul, 'ratio_dc_ac', None) if nb else None
    n_mppt = nombre((specs or {}).get('n_mppt'))
    entrees = {chaine.mppt for chaine in conception.chaines}
    alertes = list(evaluation['alertes'])
    verdict = evaluation['verdict']
    refus_ratio = _alerte_du_ratio(calepinage, conception, donnees, calcul,
                                   getattr(ratio, 'valeur', None), reglages)
    if refus_ratio:
        alertes.append(refus_ratio)
        verdict = 'alerte' if verdict == 'conforme' else verdict
    return {
        'produit_id': produit.pk,
        'libelle': _libelle(produit),
        'marque': (getattr(produit, 'marque', '') or '').strip(),
        'role': role,
        'nombre_onduleurs': nb,
        'puissance_ac_totale_kw': (round(calcul.puissance_ac_kw, 2)
                                   if nb and calcul.ac_kw_unitaire else None),
        'puissance_dc_kwc': (round(calcul.puissance_dc_kwc, 2)
                             if nb and calcul.puissance_dc_kwc else None),
        'ratio_dc_ac': (round(ratio.valeur, 2)
                        if ratio is not None and ratio.valeur is not None
                        else None),
        'mppt_utilises': len(entrees) if nb and entrees else None,
        'mppt_disponibles': (int(n_mppt) * nb if nb and n_mppt else None),
        'verdict': verdict,
        'bloquants': list(evaluation['bloquants']),
        'alertes': alertes,
        'manquantes': list(evaluation['manquantes']),
    }


def configurations_onduleur(calepinage):
    """``{retenue, configurations[], fiches_incompletes[], motif_vide}``."""
    from apps.stock.selectors import (
        get_produit_scoped, produits_par_type_fiche_qs, specs_for_produit,
    )

    from .chaines import specs_onduleur
    from .electrique import (
        _reglages_electrique_societe, entree_stockee, resoudre_materiel,
    )

    company = getattr(calepinage, 'company', None)
    materiel = resoudre_materiel(company, entree_stockee(calepinage),
                                 calepinage=calepinage)
    vide = {'retenue': None, 'configurations': [], 'fiches_incompletes': [],
            'motif_vide': GESTE_ONDULEUR}
    retenu_id = materiel['produits'].get('onduleur')
    retenu = (get_produit_scoped(company, retenu_id)
              if company is not None and retenu_id else None)
    if retenu is None:
        return vide
    catalogue, incompletes = [], []
    for produit in produits_par_type_fiche_qs(company, 'onduleur'):
        specs = specs_for_produit(produit) or {}
        manquants = specs_onduleur(specs)[1]
        if manquants or _ac_kw(specs) is None:
            incompletes.append({
                'produit_id': produit.pk, 'libelle': _libelle(produit),
                'champs_manquants': list(manquants) or ['puissance AC']})
        elif produit.pk != retenu.pk:
            catalogue.append((produit, specs, _ac_kw(specs)))
    # Lot 67 — L-TRI : les voisins suivent la règle de la composition (jamais un monophasé chez un triphasé).
    from apps.ventes.selectors_calepinage import onduleurs_au_raccordement_du_lead

    gardes, phase = onduleurs_au_raccordement_du_lead(
        company, getattr(calepinage, 'lead_id', None), [c[0] for c in catalogue])
    gardes = {produit.pk for produit in gardes}
    ecartes = [c for c in catalogue if c[0].pk not in gardes]
    catalogue = [c for c in catalogue if c[0].pk in gardes]
    reglages = _reglages_electrique_societe(calepinage)
    specs_retenu = specs_for_produit(retenu) or {}
    lignes = [_configuration(calepinage, retenu, specs_retenu, 'retenue',
                             reglages)]
    puissance = _ac_kw(specs_retenu)
    motifs = []
    if puissance is None:
        motifs.append("Puissance AC de l'onduleur retenu non renseignée : "
                      "aucun voisin de puissance comparable.")
    else:
        dessus = [c for c in catalogue if c[2] > puissance]
        dessous = [c for c in catalogue if c[2] < puissance]
        for role, choix, texte, ecarte in (
                ('plus_puissant', min(dessus, key=lambda c: c[2],
                                      default=None), 'plus',
                 any(c[2] > puissance for c in ecartes)),
                ('moins_puissant', max(dessous, key=lambda c: c[2],
                                       default=None), 'moins',
                 any(c[2] < puissance for c in ecartes))):
            if choix is None and ecarte and phase in _MOTS_PHASE:
                garde, autre = _MOTS_PHASE[phase]
                motifs.append(MOTIF_VOISIN_PHASE % (garde, texte, garde, autre))
            elif choix is None:
                motifs.append("Aucun onduleur %s puissant dans le catalogue "
                              "de la société." % texte)
            else:
                lignes.append(_configuration(calepinage, choix[0], choix[1],
                                             role, reglages))
    # Lot 69 (onduleur-sol) — la provenance de l'onduleur retenu (``explicite`` : désigné ; ``moteur`` : proposé
    # par le calcul) : l'écran ne prend pour une désignation que la première, entrée électrique pas encore lue.
    return {'retenue': {'produit_id': retenu.pk, 'libelle': _libelle(retenu),
                        'provenance': materiel['provenances'].get('onduleur')},
            'configurations': lignes, 'fiches_incompletes': incompletes,
            'motif_vide': ' '.join(motifs) or None}
