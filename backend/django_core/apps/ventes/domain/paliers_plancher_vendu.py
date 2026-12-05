"""L'échelle des batteries de la PAGE CLIENT, champ vendu en plancher.

Fondateur 04/12/2026 — sorti de ``dimensionnement_devis`` (C20 : la
fonction-mur ``_echelle_paliers_batterie`` ne grossit pas, aucune fonction
neuve au-delà de 60 lignes logiques). ``_echelle_paliers_batterie`` compose et
sonde ; ce module décide des PANNEAUX de chaque palier, de l'ONDULEUR et du
PRIX ancré sur le devis.

L'ONDULEUR (D2, fondateur 04/12/2026) — jamais la règle des 80 %. Un palier
qui ajoute des panneaux garde l'onduleur vendu tant que l'écrêtage SIMULÉ au
champ du palier (bloc ``etude_params.onduleur_ecretage`` de l'option « avec »,
frais seulement — ``domain/ecretage_onduleur``) reste ≤ 2 %. Au-delà :
``onduleur_conserve`` faux, le modèle SUPÉRIEUR est proposé et l'écart
d'onduleur chiffré (convention d'écart de toujours). Aucune donnée
d'écrêtage : ``onduleur_conserve`` ``None`` et AUCUN changement d'onduleur
chiffré.
"""
from __future__ import annotations

import logging
import math
import types

logger = logging.getLogger(__name__)


#: Fondateur 05/12/2026 — la page client montre au moins 8 tailles de batterie.
PALIERS_MONTRES_MIN = 8


def _num(valeur, defaut=0.0):
    from apps.ventes.dimensionnement import _num as num
    return num(valeur, defaut=defaut)


def champ_vendu_du_devis(devis):
    """``(panneaux, watt)`` du champ VENDU par l'option « avec » de ce devis,
    ou ``(None, None)``. Lecture ``panneaux_et_watt_lu`` (celle du moteur de
    devis) sur ``lignes_vendues_de_l_option`` — jamais une seconde
    dérivation ; ``watt`` ``None`` quand il est illisible."""
    from apps.ventes.domain.dimensionnement_devis import lignes_vendues_de_l_option
    try:
        from apps.ventes.quote_engine.lignes_classement import panneaux_et_watt_lu
        panneaux, watt = panneaux_et_watt_lu(lignes_vendues_de_l_option(devis, 'avec'))
    except Exception:  # noqa: BLE001 — un aperçu ne casse jamais un écran (D-ENF22-BLE001)
        logger.warning('champ vendu illisible sur %s',
                       getattr(devis, 'reference', '?'), exc_info=True)
        return None, None
    panneaux = int(panneaux or 0)
    watt = _num(watt)
    return (panneaux if panneaux > 0 else None), (watt if watt > 0 else None)


def champ_plancher(devis, plancher_vendu, panel_watt):
    """``(panneaux_vendus, watt_champ)`` ; ``(None, panel_watt)`` hors page
    client ; ``None`` quand la page client n'a aucun champ vendu lisible."""
    if not plancher_vendu:
        return None, panel_watt
    panneaux, watt = champ_vendu_du_devis(devis)
    if panneaux is None:
        return None
    return panneaux, (watt or panel_watt)


def couts_composition(lignes, taux_tva, company=None):
    """Coûts TTC CATALOGUE d'une composition, par rôle : ``batterie``,
    ``onduleur`` (rôles ``core.product_roles.est_onduleur_devis``) et
    ``total`` — TVA de la ligne (``_facteur_ttc_ligne``), la même que
    ``_lire_composition``."""
    from apps.ventes.dimensionnement import _facteur_ttc_ligne
    from core.product_roles import est_onduleur_devis
    roles = list(getattr(lignes, 'roles', ()) or ())
    couts = {'batterie': 0.0, 'onduleur': 0.0, 'total': 0.0}
    for index, ligne in enumerate(lignes or ()):
        role = roles[index] if index < len(roles) else None
        montant = (_num(getattr(ligne, 'quantite', 0))
                   * _num(getattr(ligne, 'prix_unitaire', 0))
                   * _facteur_ttc_ligne(getattr(ligne, 'produit', None),
                                        getattr(ligne, 'designation', '') or '',
                                        taux_tva, company))
        couts['total'] += montant
        if role == 'batterie':
            couts['batterie'] += montant
        elif est_onduleur_devis(role):
            couts['onduleur'] += montant
    return {cle: round(valeur, 2) for cle, valeur in couts.items()}


def equipement_vendu(devis, taux_tva):
    """Ce que l'option « avec » VEND, lu sur ses lignes : coûts TTC BRUTS
    (quantité × P.U. × TVA de la ligne, avant remise) des batteries et des
    onduleurs."""
    from apps.ventes.dimensionnement import _facteur_ttc_ligne
    from apps.ventes.domain.classe_ligne import est
    from apps.ventes.domain.dimensionnement_devis import lignes_vendues_de_l_option
    from apps.ventes.solar_classification import is_any_inverter, is_battery
    vendu = {'batterie_ttc': 0.0, 'onduleur_ttc': 0.0}
    for ligne in lignes_vendues_de_l_option(devis, 'avec'):
        designation = getattr(ligne, 'designation', '') or ''
        montant = (_num(ligne.quantite) * _num(ligne.prix_unitaire)
                   * _facteur_ttc_ligne(getattr(ligne, 'produit', None), designation,
                                        taux_tva, getattr(devis, 'company', None)))
        # L'onduleur d'abord : « Onduleur hybride … compatible batterie » est
        # aussi lu batterie par ``is_battery`` (mots-clés).
        if est(ligne, is_any_inverter, lambda d=designation: is_any_inverter(d), devis=devis):
            vendu['onduleur_ttc'] += montant
        elif est(ligne, is_battery, lambda d=designation: is_battery(d), devis=devis):
            vendu['batterie_ttc'] += montant
    return {cle: round(valeur, 2) for cle, valeur in vendu.items()}


def prix_ancre_sur_le_devis(ttc_offert, facteur, ecart_catalogue):
    """Prix d'un palier de la page client : le TTC de l'option « avec » +
    facteur de remise du devis × écart CATALOGUE des seules lignes qui
    changent, arrondi au dirham (moitié vers le haut) — la formule de
    ``public.payload_batterie._ancrer_paliers_sur_le_devis``. Écart nul ⇒ le
    TTC tel quel. ``None`` si le TTC est illisible ou le prix ≤ 0."""
    from decimal import ROUND_HALF_UP, Decimal
    try:
        total = float(ttc_offert)
    except (TypeError, ValueError):
        return None
    if not math.isfinite(total) or total <= 0:
        return None
    if abs(_num(ecart_catalogue)) < 0.005:
        return total
    prix = float(Decimal(str(total + float(facteur or 1.0) * _num(ecart_catalogue))
                         ).quantize(Decimal('1'), rounding=ROUND_HALF_UP))
    return prix if prix > 0 else None


def toit_accueille(panneaux, contenance):
    """``True``/``False`` : ce champ tient-il dans la contenance MESURÉE du
    toit ? ``None`` sans contenance connue — jamais inventé."""
    if not contenance:
        return None
    return int(panneaux) <= int(contenance)


def ecretage_du_devis(devis):
    """``(ecretage(kwc) -> pct | None, superieur | None)`` lus sur le bloc
    d'écrêtage FRAIS de l'option « avec » ; ``(None, None)`` sans donnée."""
    from apps.ventes.domain.ecretage_onduleur import bloc_frais, ecretage_au_champ
    option = ((bloc_frais(devis) or {}).get('options') or {}).get('avec') or {}
    if not option.get('histogramme'):
        return None, None

    def ecretage(kwc):
        return (ecretage_au_champ(option, kwc) or {}).get('pct')

    superieur = option.get('superieur') or None
    if superieur:
        superieur = {'designation': superieur.get('designation'),
                     'prix_ttc': _num(superieur.get('prix_ttc')),
                     'quantite': int((option.get('onduleur') or {}).get('quantite') or 1)}
    return ecretage, superieur


def contexte_plancher(devis, sondes, bornes, lecture):
    """Le ``ctx`` de :func:`echelle_plancher_vendu` : ``sondes`` = (cibles,
    sonder, remplit, champ_minimal, rendu) ; ``bornes`` = (panneaux_vendus,
    watt_champ, max_champ, borne_sans_toit, contenance) ; ``lecture`` =
    (capacite_retenue, facteur, ttc_offert, taux_tva)."""
    cibles, sonder, remplit, champ_minimal, rendu = sondes
    vendus, watt_champ, max_champ, borne_sans_toit, contenance = bornes
    capacite_retenue, facteur, ttc_offert, taux_tva = lecture
    ecretage, superieur = ecretage_du_devis(devis)
    return types.SimpleNamespace(
        cibles=cibles, par_cible=lambda n: (sonder(n) or {}).get('par_cible') or {},
        remplit=remplit, champ_minimal=champ_minimal, rendu=rendu,
        panneaux_vendus=vendus, watt_champ=watt_champ, max_champ=max_champ,
        borne_sans_toit=borne_sans_toit,
        contenance=(int(contenance) if contenance else None),
        capacite_retenue=capacite_retenue, facteur=facteur, ttc_offert=ttc_offert,
        vendu=equipement_vendu(devis, taux_tva), ecretage=ecretage, superieur=superieur)


def _palier_choisi(ctx, cible, depart, au_vendu):
    """``(panneaux, remplit, toit, arret, depart)`` pour UNE cible."""
    vendus, retenue = ctx.panneaux_vendus, ctx.capacite_retenue
    entree_vendu = au_vendu.get(cible)
    if (retenue is not None and entree_vendu is not None
            and _num(entree_vendu['capacite_kwh']) <= _num(retenue) + 0.05):
        return (vendus, ctx.remplit(vendus, cible) is True,
                toit_accueille(vendus, ctx.contenance), False, depart)
    besoin = ctx.champ_minimal(cible, depart)
    if besoin is None:
        toit = toit_accueille(ctx.max_champ, ctx.contenance)
        if (ctx.contenance and ctx.borne_sans_toit > ctx.max_champ
                and ctx.remplit(ctx.borne_sans_toit, cible) is True):
            toit = False  # le toit, et lui seul, empêche de remplir
        return ctx.max_champ, False, toit, True, depart
    panneaux = max(vendus, int(besoin))
    return (panneaux, ctx.remplit(panneaux, cible) is True,
            toit_accueille(panneaux, ctx.contenance), False, panneaux)


def choisir_paliers(ctx, au_vendu):
    """PANNEAUX. Banque ≤ banque vendue : le champ vendu tel quel (le palier
    retenu reste exactement le devis). Banque plus grande :
    ``max(vendu, champ_minimal)`` — « chaque batterie se remplit », jamais sous
    le vendu. Si même le champ maximal ne remplit pas, le palier est montré
    au champ maximal, ``remplissage_ok`` faux, puis l'échelle s'arrête."""
    choisis, capacites_vues, depart = [], set(), ctx.panneaux_vendus
    for cible in ctx.cibles:
        panneaux, remplit, toit, arret, depart = _palier_choisi(ctx, cible, depart, au_vendu)
        entree = ctx.par_cible(panneaux).get(cible)
        if entree is not None:
            capacite = round(_num(entree['capacite_kwh']), 2)
            if capacite not in capacites_vues:
                capacites_vues.add(capacite)
                choisis.append((entree, panneaux, remplit, toit))
        # Fondateur 05/12/2026 : passé le premier palier grisé, on montre
        # quand même les tailles jusqu'à 8 batteries (grisées).
        if arret and len(choisis) >= PALIERS_MONTRES_MIN:
            break
    return choisis


def onduleur_du_palier(ctx, panneaux, ajoutes):
    """D2 — ``(conserve, propose, ecart_onduleur, prix_ok)``. Sans panneau
    ajouté : conservé. Écrêtage simulé ≤ 2 % au champ du palier : conservé.
    Au-delà : le modèle supérieur, son écart catalogue (quantité × TTC − TTC
    brut vendu) ; aucun supérieur tarifé : prix non chiffrable. Aucune
    donnée : ``None``, rien chiffré. JAMAIS la règle des 80 %."""
    from apps.ventes.domain.ecretage_onduleur import SEUIL_PALIER_PCT
    if ajoutes == 0:
        return True, None, 0.0, True
    pct = ctx.ecretage(panneaux * ctx.watt_champ / 1000.0) if ctx.ecretage else None
    if pct is None:
        return None, None, 0.0, True
    if pct <= SEUIL_PALIER_PCT:
        return True, None, 0.0, True
    superieur = ctx.superieur
    if not superieur:
        return False, None, 0.0, False
    quantite = superieur['quantite']
    propose = (superieur['designation'] if quantite <= 1
               else '%d × %s' % (quantite, superieur['designation']))
    ecart = superieur['prix_ttc'] * quantite - _num((ctx.vendu or {}).get('onduleur_ttc'))
    return False, propose, ecart, True


def _references(ctx, choisis, au_vendu):
    """``(batterie_ref, reste_ref)`` : coûts catalogue du palier retenu au
    champ vendu (sinon les lignes vendues) ; ``reste`` = ni batterie ni
    onduleur."""
    retenue = ctx.capacite_retenue
    retenus = [e for e, n, _r, _t in choisis if n == ctx.panneaux_vendus
               and retenue is not None
               and abs(round(_num(e['capacite_kwh']), 2) - _num(retenue)) < 0.05]
    reference = retenus[0] if retenus else next(iter(au_vendu.values()), None)
    batterie_ref = (retenus[0]['couts']['batterie'] if retenus
                    else _num((ctx.vendu or {}).get('batterie_ttc')))
    reste_ref = (None if reference is None else reference['couts']['total']
                 - reference['couts']['batterie'] - reference['couts']['onduleur'])
    return batterie_ref, reste_ref


def _palier_rendu(ctx, choix, refs):
    entree, panneaux, remplit, toit = choix
    batterie_ref, reste_ref = refs
    couts = entree['couts']
    ajoutes = max(0, int(panneaux) - int(ctx.panneaux_vendus))
    conserve, propose, ecart_onduleur, prix_ok = onduleur_du_palier(ctx, panneaux, ajoutes)
    ecart = couts['batterie'] - batterie_ref + ecart_onduleur
    if ajoutes > 0:
        if reste_ref is None:
            prix_ok = False
        else:
            ecart += (couts['total'] - couts['batterie'] - couts['onduleur']) - reste_ref
    return ctx.rendu(
        entree, panneaux, remplit,
        prix=(prix_ancre_sur_le_devis(ctx.ttc_offert, ctx.facteur, ecart) if prix_ok else None),
        extra={'panneaux_ajoutes': ajoutes, 'toit_accueille': toit,
               'onduleur_conserve': conserve, 'onduleur_propose': propose})


def echelle_plancher_vendu(ctx):
    """L'échelle de la PAGE CLIENT (voir l'en-tête du module). CLÉS AJOUTÉES :
    ``panneaux_ajoutes`` (≥ 0) ; ``toit_accueille`` (``None`` sans calepinage
    mesuré) ; ``onduleur_conserve`` / ``onduleur_propose`` (D2,
    :func:`onduleur_du_palier`). PRIX : ``ttc_offert`` + facteur × écart
    CATALOGUE des seules lignes qui changent ; TTC illisible ⇒ prix de la
    composition (repli d'avant)."""
    from apps.ventes.domain.dimensionnement_devis import MAX_PALIERS_ECHELLE
    au_vendu = ctx.par_cible(ctx.panneaux_vendus)
    choisis = choisir_paliers(ctx, au_vendu)
    refs = _references(ctx, choisis, au_vendu)
    echelle, apres_retenu = [], 0
    for choix in choisis:
        palier = _palier_rendu(ctx, choix, refs)
        echelle.append(palier)
        if palier['retenu']:
            apres_retenu = 0
        elif any(p['retenu'] for p in echelle):
            apres_retenu += 1
            if apres_retenu >= MAX_PALIERS_ECHELLE:
                break
        elif len(echelle) >= MAX_PALIERS_ECHELLE + 1:
            break
    return echelle
