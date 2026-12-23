"""P96-01 — LA batterie du dossier : une seule décision pour tous les documents ET pour la simulation.

Le schéma seul montrait la batterie du devis lié, le schéma embarqué dans le rapport
et le bordereau ne lisaient que la batterie DÉCLARÉE dans l'entrée électrique : deux
règles, donc deux dossiers différents remis au même client. Le document « schéma
électrique » (``services.sld``), l'entrée du moteur électrique (``services.electrique``,
d'où sortent la planche, le rapport et le bordereau) et les fiches annexées au rapport
lisent tous cette décision. P94-02 — la simulation heure par heure aussi
(:func:`batterie_resolue`, par l'adaptateur ``batterie_du_devis``).

La règle : la batterie DÉSIGNÉE à l'étape Électrique, sinon TOUTES les lignes de batterie
que le devis lié VEND — une ligne hors total non activée n'est pas vendue, une installation
retenue « sans batterie » n'en porte aucune, celle de l'option « avec » compte quand cette
option est retenue. Jamais un compte partiel.
"""
from __future__ import annotations


def _sans_batterie_choisie(document):
    """Lot 73 — « Garder le calepinage » : l'installation sans batterie est un CHOIX écrit au document."""
    return (isinstance(document, dict) and document.get('scenario') == 'reseau'
            and document.get('scenarioSource') == 'choix')


def _option_du_dossier(calepinage, document):
    """L'option que le dossier retient quand aucun produit n'est désigné : ``'sans'`` choisi au document, sinon celle
    de la conception rangée (``None`` : aucune conception ne tranche, la ligne du devis décide)."""
    from .devis_retenu import conception_pour_un_dessin, option_retenue
    from .produits_de_page import options_de_la_page

    if _sans_batterie_choisie(document):
        return 'sans'
    lead_id = getattr(calepinage, 'lead_id', None)
    lues = {} if getattr(calepinage, 'appel_offre_id', None) else options_de_la_page(
        getattr(calepinage, 'company', None), lead_id)
    if str(lead_id) in lues:  # page de liste : les conceptions de tous ses leads sont lues ensemble
        return lues[str(lead_id)]
    return option_retenue(conception_pour_un_dessin(calepinage))[0]  # ce dessin ne déclenche jamais de calcul


def devis_et_lignes(calepinage):
    """``(devis, lignes)`` du devis lié ACTIF, ``(None, [])`` sans lui ; lignes comptées de ``arbitrage_devis``. Ce
    que la lecture en cours (page de liste, résultat servi) a déjà chargé n'est pas relu en base."""
    from ..selectors import devis_lu_par_la_page
    from .arbitrage_devis import _lignes_du_devis
    from .devis import _devis_lie_actif
    from .devis_retenu import devis_precharge
    from .equipements import devis_deja_lu
    from .produits_de_page import ranger_les_produits

    if not getattr(calepinage, 'devis_id', None):
        return None, []
    devis = devis_precharge(calepinage)
    lues = list(devis.lignes.all()) if devis is not None else None
    if devis is None:
        devis, lues = devis_deja_lu(calepinage)
    if devis is None:  # liste des devis : celui de la page, avec les lignes qu'elle a préchargées
        devis = devis_lu_par_la_page(calepinage.devis_id, getattr(calepinage, 'company_id', None))
        if 'lignes' in getattr(devis, '_prefetched_objects_cache', {}):
            lues = list(devis.lignes.all())
            ranger_les_produits(devis.company_id, lues)
    if devis is None:
        devis = _devis_lie_actif(calepinage)
    elif not getattr(devis, 'is_active', True):
        return None, []
    if devis is None:
        return None, []
    return devis, _lignes_du_devis(devis) if lues is None else _lignes_du_devis(devis, lues)


def lignes_de_batterie_du_devis(calepinage, donnees, document=None):
    """``(lignes, option)`` : les batteries que le dossier prend au devis lié, ``[{produit, designation, quantite}]`` —
    une par PRODUIT (par désignation pour une ligne libre), quantités additionnées, dans l'ordre du devis.

    Vide quand un produit est DÉSIGNÉ à l'étape Électrique (il l'emporte), quand l'installation retenue est sans
    batterie (une stratégie saisie sans produit n'y change rien) ou sans devis lié actif. Une ligne de la seule
    option « avec » (``variante``) n'est prise que si cette option est retenue. Lecture pure."""
    saisie = donnees.get('batterie') if isinstance(donnees, dict) else None
    if isinstance(saisie, dict) and saisie.get('produit') not in (None, ''):
        return [], None
    option = _option_du_dossier(calepinage, document if document is not None
                                else getattr(calepinage, 'roof_layout', None))
    if option == 'sans':
        return [], option
    ecartee = 'sans' if option == 'avec' else 'avec'
    vendues = {}
    for ligne in devis_et_lignes(calepinage)[1]:
        if ligne.get('element') == 'batterie' and ligne.get('variante') != ecartee:
            produit = ligne.get('produit') or None
            designation = str(ligne.get('designation') or '').strip()
            vendue = vendues.setdefault(produit or designation,
                                        {'produit': produit, 'designation': designation, 'quantite': 0.0})
            vendue['quantite'] += float(ligne.get('quantite') or 0)
    return list(vendues.values()), option


def _ligne_de_la_designee(calepinage, produit, document):
    """La ligne du devis qui donne le nombre d'unités d'une batterie désignée SANS nombre : la sienne, sinon toutes
    celles que le devis vend ; ``{}`` quand il n'en vend pas."""
    vendues = lignes_de_batterie_du_devis(calepinage, {}, document)[0]
    siennes = [ligne for ligne in vendues if str(ligne['produit']) == str(produit)] or vendues
    return {'produit': produit, 'quantite': sum(ligne['quantite'] for ligne in siennes)} if siennes else {}


def designation_du_parc(lignes):
    """« 2 × A + 3 × B » : le nom d'un parc de plusieurs modèles, ``lignes`` = ``[(unités, désignation)]``."""
    return ' + '.join('%d × %s' % (unites, designation or 'batterie') for unites, designation in lignes)


def batterie_resolue(calepinage, donnees, materiel=None, company=None, document=None):
    """``(batteries, lignes, option)`` — LA décision. ``batteries`` : la batterie déclarée, sinon une par ligne de
    ``lignes`` et dans le même ordre (``chaines.batterie_du_calepinage``), ``None`` à la place d'une ligne sans
    produit du catalogue. Un nombre de packs saisi SANS produit vaut pour l'unique batterie du devis ; à plusieurs,
    il ne dirait pas laquelle : les quantités vendues restent."""
    from .chaines import batterie_du_calepinage

    lignes, option = lignes_de_batterie_du_devis(calepinage, donnees, document)
    saisie = donnees.get('batterie') if isinstance(donnees, dict) else None
    if not lignes:
        designee = isinstance(saisie, dict) and saisie.get('produit') not in (None, '')
        # Un nombre de packs saisi : le devis n'a rien à dire, il n'est pas lu.
        ligne = _ligne_de_la_designee(calepinage, saisie['produit'], document) if designee and not saisie.get(
            'packs') else None
        batterie = batterie_du_calepinage(calepinage, donnees, materiel, company, ligne=ligne) if designee else None
        return [batterie] if batterie else [], lignes, option
    if len(lignes) > 1 and isinstance(saisie, dict) and 'packs' in saisie:
        donnees = dict(donnees, batterie={cle: valeur for cle, valeur in saisie.items() if cle != 'packs'})
    return [batterie_du_calepinage(calepinage, donnees, materiel, company, ligne=ligne)
            if ligne['produit'] else None for ligne in lignes], lignes, option


def _ligne_du_dossier(batterie, ligne):
    """``{designation, unites, capacite_kwh, tension_v}`` d'une batterie. Capacité = ``kwh_nominal`` de la fiche ×
    packs, jamais la capacité utile supposée ; ``None`` quand la fiche ne la publie pas (ou sans fiche)."""
    from apps.stock.selectors import specs_for_produit

    if batterie is None:
        return {'designation': ligne['designation'], 'unites': max(1, int(round(ligne['quantite']))),
                'capacite_kwh': None, 'tension_v': None}
    packs = batterie.get('packs') or 1
    nominal = (((batterie.get('specs') or {}).get('grandeurs') or {})
               .get('kwh_nominal') or {}).get('valeur')
    fiche = specs_for_produit(batterie.get('produit')) or {}
    return {'designation': batterie.get('designation'), 'unites': packs,
            'capacite_kwh': round(float(nominal) * packs, 3) if nominal else None,
            'tension_v': fiche.get('v_nominal') if isinstance(fiche, dict) else None}


def batterie_du_dossier(calepinage, donnees, materiel):
    """SCHEL-B2 — ``(batterie, option)`` : la batterie DÉCLARÉE, sinon TOUTES celles que vend le devis lié
    (:func:`batterie_resolue`), sauf option « sans » retenue. ``batterie`` :
    ``{designation, unites, capacite_kwh, tension_v, lignes}`` ou ``None`` : le parc entier (unités et capacités
    additionnées ; capacité ``None`` dès qu'une fiche ne la publie pas, tension ``None`` si elles diffèrent) et, dans
    ``lignes``, chaque batterie sous la même forme. Lecture seule : l'entrée électrique (et son empreinte) n'est
    pas touchée."""
    batteries, vendues, option = batterie_resolue(calepinage, donnees, materiel)
    if not batteries:
        return None, option
    lignes = [_ligne_du_dossier(batterie, ligne)
              for batterie, ligne in zip(batteries, vendues or [None])]
    if len(lignes) == 1:
        return dict(lignes[0], lignes=lignes), option
    capacites = [ligne['capacite_kwh'] for ligne in lignes]
    tensions = {ligne['tension_v'] for ligne in lignes}
    return {'designation': designation_du_parc((ligne['unites'], ligne['designation']) for ligne in lignes),
            'unites': sum(ligne['unites'] for ligne in lignes),
            'capacite_kwh': None if None in capacites else round(sum(capacites), 3),
            'tension_v': tensions.pop() if len(tensions) == 1 else None, 'lignes': lignes}, option


def fiches_de_batterie(calepinage):
    """``[{produit, designation}]`` : les batteries du dossier dont le rapport joint la fiche, la même décision."""
    from .electrique import entree_stockee

    batteries, vendues, _option = batterie_resolue(calepinage, entree_stockee(calepinage))
    return [{'produit': batterie['produit'], 'designation': (ligne or {}).get('designation') or batterie['designation']}
            for batterie, ligne in zip(batteries, vendues or [None]) if batterie is not None]
