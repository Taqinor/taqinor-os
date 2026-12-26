"""CIQ111 — combinaison d'onduleurs C&I : le MOINS d'appareils, puis le coût
de VENTE minimal (fondateur 26/10/2026), sous
contraintes de fiche (fin du plafond de taille par la marche d'onduleur).

Aujourd'hui le résidentiel (et le JS C&I) prend UN modèle : « le plus petit ≥
80 % du kWc, sinon le plus gros × ceil ». Mesuré sur le catalogue seedé :
35 kWc → 1 × 50 kW (DC/AC 0,70) ; 190 kWc → 2 × 150 kW (DC/AC 0,63). Ce
module cherche le MULTI-ENSEMBLE de modèles éligibles dont le prix de vente
total est minimal et qui peut porter le champ :

* chaque appareil porte au plus ``min(kW AC × borne haute DC/AC,
  dc_max_kwc publié)`` kWc ; la combinaison est valide si la somme couvre le
  kWc demandé (``dc_max_kwc`` non publié ⇒ seule la borne DC/AC s'applique,
  dit dans ``hypotheses``) ; D1 (fondateur 17/11/2026) : pour un HYBRIDE
  (``fiche_fait_foi``), ``dc_max_kwc`` publié EST la capacité, nommé dans
  ``hypotheses`` ;
* borne haute = ``bornes_dc_ac`` (réglages société CALX213, sinon
  « convention atelier, non sourcée », publiée telle quelle) ; borne basse non
  saisie = aucun contrôle bas (« non saisie ») ;
* phase DÉCLARÉE, règle C&I STRICTE (plus stricte que PVCOMPAT résidentiel) :
  client tri ⇒ triphasés seuls ; client mono ⇒ monophasés seuls et, s'il n'y
  en a aucun, BLOQUANT nommé (jamais de repli) ; phase inconnue ⇒ alerte
  « raccordement à confirmer ». ``triphase`` arrive DÉJÀ classé par
  l'orchestrateur (``apps.ventes.compatibilites.est_triphase_produit``) — ce
  module ne l'importe pas ;
* un onduleur inéligible (fiche incomplète au verrou PVOND…) ou sans prix
  n'est JAMAIS retenu et il est NOMMÉ dans ``exclus`` ;
* aucune taille n'est bornée par une marche d'onduleur.

Faisabilité des chaînes par ``chaines_ci.concevoir_chaines_ci`` (CMP1, appareil
par appareil, aucun module en réserve) quand les fiches module/onduleur le permettent, sinon alerte « chaînes à
vérifier ».

PUR : ni Django, ni base, ni ``apps.*`` (garde AST du test). Résultat
déterministe (bris d'égalité : nombre d'appareils, puis coût, puis puissance
AC, puis identifiants). Jamais de prix d'achat : ``prix`` est le prix de
VENTE HT du catalogue.
"""
from __future__ import annotations

import dataclasses
import itertools
import math
from decimal import Decimal, InvalidOperation

from core.electrique.onduleurs import bornes_dc_ac as _bornes_par_defaut
from core.electrique.onduleurs import capacite_dc_appareil_kwc
from core.electrique.tensions_dc import tension_integree_commune
from core.electrique.types import TEMP_FROID_DEFAUT_C

from .chaines_ci import (
    capacite_modules, concevoir_chaines_ci, longueur_max_appareil,
)

#: Pas de calcul de la couverture DC (kWc). 0,1 kWc : 1 MWc = 10 000 états.
PAS_KWC = 0.1

PHASE_TRI = 'tri'
PHASE_MONO = 'mono'

SOURCE_RATIO = 'calculée (kWc DC ÷ kW AC)'


def _decimal(valeur):
    if valeur is None or valeur == '':
        return None
    try:
        d = Decimal(str(valeur))
    except (InvalidOperation, ValueError):
        return None
    return d if d.is_finite() else None


def _alerte(code, message, niveau='alerte', champ='onduleurs', interne=True):
    return {'code': code, 'champ': champ, 'message': message,
            'niveau': niveau, 'interne': interne}


#: ADEV86 (D-ACI-3=b) — rôle C&I d'onduleur string → triphasé ?
_ROLE_TRIPHASE = {'onduleur_string_tri': True, 'onduleur_string_mono': False}


def _triphase(c):
    """La phase d'un candidat : ``triphase`` classé par l'orchestrateur,
    sinon ``phases`` publié (1 / 3), sinon son rôle C&I ; ``None`` inconnue."""
    tri = c.get('triphase')
    if isinstance(tri, bool):
        return tri
    phases = c.get('phases')
    if phases in (1, 3):
        return phases == 3
    return _ROLE_TRIPHASE.get(c.get('role_ci'))


def _vivier(candidats, phase, alertes):
    """Les candidats retenus pour la recherche + les exclus nommés."""
    retenus, exclus = [], []
    for c in sorted(candidats, key=lambda x: (x.get('produit') is None,
                                              x.get('produit') or 0,
                                              x.get('nom') or '')):
        nom = c.get('nom') or ''
        produit = c.get('produit')
        if c.get('eligible_ci') is False:
            exclus.append({'produit': produit, 'nom': nom,
                           'motif': c.get('motif_exclusion')
                           or 'inéligible C&I'})
            continue
        prix = _decimal(c.get('prix'))
        if prix is None or prix <= 0:
            exclus.append({'produit': produit, 'nom': nom,
                           'motif': 'prix de vente non saisi'})
            continue
        try:
            kw = float(c.get('kw_ac'))
        except (TypeError, ValueError):
            kw = 0.0
        if not kw or kw <= 0 or not math.isfinite(kw):
            exclus.append({'produit': produit, 'nom': nom,
                           'motif': 'puissance AC non publiée'})
            continue
        tri = _triphase(c)
        if phase == PHASE_TRI and tri is not True:
            exclus.append({'produit': produit, 'nom': nom, 'motif': (
                'onduleur non triphasé sur un raccordement triphasé'
                if tri is False else 'phase de l\'onduleur non publiée')})
            continue
        if phase == PHASE_MONO and tri is not False:
            exclus.append({'produit': produit, 'nom': nom, 'motif': (
                'onduleur triphasé sur un raccordement monophasé'
                if tri is True else 'phase de l\'onduleur non publiée')})
            continue
        retenus.append({**c, 'kw_ac': kw, 'prix': prix, 'triphase': tri})
    if phase not in (PHASE_TRI, PHASE_MONO):
        alertes.append(_alerte(
            'OND_RACCORDEMENT_A_CONFIRMER',
            'raccordement (mono / tri) à confirmer : la combinaison '
            'd\'onduleurs est indicative tant que la phase n\'est pas '
            'déclarée', champ='raccordement'))
    return retenus, exclus


def _froid(c):
    """ADEV122 — le froid de dimensionnement porté par le candidat (LA règle
    partagée D-ACAL-80, fournie par l'orchestrateur), sinon −5 °C."""
    return c.get('_temp_froid_c', TEMP_FROID_DEFAUT_C)


def _organes(c):
    """Les tensions du matériel DC de la société, portées par le candidat ; ``()`` = le seul
    matériel courant (``core.electrique.tensions_dc``), comme dans l'étude électrique."""
    return c.get('tensions_organes_dc') or ()


def _capacite_modules(module, c):
    return capacite_modules(module, c['spec'], c.get('chaines_max_par_mppt'), _froid(c),
                            tensions_organes_dc=_organes(c))


def _dc_max_fiche(c):
    """La puissance PV maximale lue sur la fiche du candidat (kWc, telle
    quelle), ou ``None`` ; seule une valeur > 0 compte comme publiée."""
    dc_max = c.get('dc_max_kwc')
    if dc_max is None and c.get('spec') is not None:
        dc_max = getattr(c['spec'], 'dc_max_kwc', None)
    try:
        return float(dc_max) if dc_max is not None else None
    except (TypeError, ValueError):
        return None


def _capacite_kwc(c, borne_haute, module=None):
    """kWc DC qu'un appareil peut porter : borne DC/AC, ``dc_max_kwc`` et —
    CMP2, module + fiche connus — ce que ses entrées raccordent (entrées ×
    chaînes par entrée × longueur maxi × Wc). Rend ``(cap, dc_max,
    borne_entrees)`` ; ``borne_entrees`` est le kWc câblable ou ``None``.

    D1 (fondateur 17/11/2026) — candidat marqué ``_fiche_fait_foi`` (hybrides
    de l'option « avec ») : règle D-HYB-1 du noyau (ADEV121,
    ``core.electrique.onduleurs.capacite_dc_appareil_kwc``), la même que le
    calepinage."""
    dc_max = _dc_max_fiche(c)
    cap = capacite_dc_appareil_kwc(c['kw_ac'] * borne_haute, dc_max,
                                   hybride=bool(c.get('_fiche_fait_foi')))
    cable = None
    if module is not None and c.get('spec') is not None:
        nb = _capacite_modules(module, c)
        try:
            cable = nb * float(module.pmax_wc) / 1000.0 if nb else None
        except (AttributeError, TypeError, ValueError):
            cable = None
        if cable is not None:
            cap = min(cap, cable)
    return cap, dc_max, cable


def _chercher(retenus, besoin_unites, borne_haute, module=None):
    """Couverture à coût minimal (sac à dos non borné, programmation
    dynamique sur la couverture DC). Rend ``{index: quantité}`` ou None."""
    items = []
    for i, c in enumerate(retenus):
        cap = _capacite_kwc(c, borne_haute, module)[0]
        unites = int(math.floor(cap / PAS_KWC + 1e-9))
        if unites <= 0:
            continue
        cout = int((c['prix'] * 100).to_integral_value())
        items.append((i, unites, cout, c['kw_ac']))
    if not items or besoin_unites <= 0:
        return None
    # meilleur[u] = la combinaison qui couvre AU MOINS u unités avec le MOINS
    # d'onduleurs, puis la moins chère (fondateur 26/10/2026 : 40 kWc → 1 × 50
    # kW, jamais 2 × 15 kW) : (nb appareils, coût, kW AC × 10, tuple trié des
    # index) — l'ordre du tuple EST le bris d'égalité (déterministe).
    meilleur = [None] * (besoin_unites + 1)
    meilleur[0] = (0, 0, 0, ())
    for u in range(1, besoin_unites + 1):
        best = None
        for i, unites, cout, kw in items:
            base = meilleur[max(0, u - unites)]
            if base is None:
                continue
            cand = (base[0] + 1, base[1] + cout,
                    base[2] + int(round(kw * 10)),
                    tuple(sorted(base[3] + (i,))))
            if best is None or cand < best:
                best = cand
        meilleur[u] = best
    choix = meilleur[besoin_unites]
    if choix is None:
        return None
    quantites = {}
    for i in choix[3]:
        quantites[i] = quantites.get(i, 0) + 1
    return quantites


#: Au-delà, la recherche bornée par la puissance AC renonce (perf) et garde
#: la combinaison au moins d'appareils (la taille la bornera alors).
MAX_APPAREILS_BORNES = 10


def _enumerer_combinaisons(retenus, besoin_unites, borne_haute, ac_max_kw,
                           module=None, max_appareils=None):
    """Les multi-ensembles d'appareils qui couvrent ``besoin_unites`` (et dont
    la puissance AC reste <= ``ac_max_kw`` si fourni), rendus dans l'ordre :
    nombre d'appareils, prix de vente total, kW AC, identifiants. Générateur
    de ``{index: quantité}`` (jamais plus de ``MAX_APPAREILS_BORNES``)."""
    items = []
    for i, c in enumerate(retenus):
        unites = int(math.floor(_capacite_kwc(c, borne_haute, module)[0]
                                / PAS_KWC + 1e-9))
        if unites > 0 and (ac_max_kw is None
                           or c['kw_ac'] <= ac_max_kw + 1e-9):
            items.append((i, unites, c['prix'], c['kw_ac']))
    borne = min(MAX_APPAREILS_BORNES, max_appareils or MAX_APPAREILS_BORNES)
    for nb in range(1, borne + 1):
        valides = []
        for combo in itertools.combinations_with_replacement(items, nb):
            if sum(x[1] for x in combo) < besoin_unites:
                continue
            if ac_max_kw is not None \
                    and sum(x[3] for x in combo) > ac_max_kw + 1e-9:
                continue
            valides.append((sum(x[2] for x in combo), sum(x[3] for x in combo),
                            tuple(x[0] for x in combo)))
        for cle in sorted(valides):
            quantites = {}
            for i in cle[2]:
                quantites[i] = quantites.get(i, 0) + 1
            yield quantites


def _chercher_sous_ac(retenus, besoin_unites, borne_haute, ac_max_kw,
                      module=None, max_appareils=None):
    """Le moins d'onduleurs, puis le moins cher, dont la puissance AC totale
    reste <= ``ac_max_kw`` (puissance souscrite) ; ``None`` si aucune."""
    return next(_enumerer_combinaisons(retenus, besoin_unites, borne_haute,
                                       ac_max_kw, module, max_appareils), None)


def _repartir(nb_total, appareils, capacites):
    """Modules par appareil : au prorata des kW AC, plafonné à ce que les
    entrées raccordent (``capacites``, ``None`` = non borné) ; le surplus va
    aux appareils qui ont de la place. Tous les modules sont placés."""
    ac_total = sum(kw for kw in appareils)
    parts = [min(int(round(nb_total * kw / ac_total)), capacites[r] or nb_total)
             for r, kw in enumerate(appareils)]
    reste = nb_total - sum(parts)
    while reste != 0:
        bouge = False
        for r in sorted(range(len(parts)), key=lambda x: -appareils[x]):
            if reste > 0 and (capacites[r] is None or parts[r] < capacites[r]):
                parts[r] += 1
                reste -= 1
                bouge = True
            elif reste < 0 and parts[r] > 0:
                parts[r] -= 1
                reste += 1
                bouge = True
            if reste == 0:
                break
        if not bouge:
            parts[0] += reste     # plus de place nulle part : le bloquant le dira
            break
    return parts


def _concevoir(module, c, nb):
    return concevoir_chaines_ci(
        module, c['spec'], nb, produit=c.get('produit'), nom=c.get('nom'),
        chaines_max_par_mppt=c.get('chaines_max_par_mppt'), temp_froid_c=_froid(c),
        tensions_organes_dc=_organes(c))


def _rendre_cablable(parts, appareils, retenus, module):
    """Après le prorata : si la découpe d'un appareil échoue, transferts
    déterministes de 1..k modules vers / depuis un autre appareil dont la
    découpe réussit encore (k <= 2 x longueur maxi de chaîne)."""
    memo = {}

    def ok(r, nb):
        if nb < 0:
            return False
        cle = (r, nb)
        if cle not in memo:
            res = _concevoir(module, retenus[appareils[r]], nb)
            memo[cle] = res is not None and not res['bloquants']
        return memo[cle]

    longueurs = [longueur_max_appareil(module, c['spec'], _froid(c), c.get('chaines_max_par_mppt'),
                                       _organes(c))
                 for c in (retenus[i] for i in appareils)]
    parts = list(parts)
    for _ in range(4 * len(parts)):
        ko = [r for r in range(len(parts)) if not ok(r, parts[r])]
        if not ko:
            break
        d = ko[0]
        k_max = 2 * (longueurs[d] or 20)
        trouve = False
        for k in range(1, k_max + 1):
            for delta in (-k, k):           # delta < 0 : d cède k modules
                for o in range(len(parts)):
                    if o == d or not ok(d, parts[d] + delta):
                        continue
                    if ok(o, parts[o] - delta) or not ok(o, parts[o]):
                        parts[d] += delta
                        parts[o] -= delta
                        trouve = True
                        break
                if trouve:
                    break
            if trouve:
                break
        if not trouve:
            break
    return parts


def _protections_communes(combinaison, retenus):
    """``retenus`` où les appareils de ``combinaison`` portent la MÊME tension de
    protections DC intégrées, celle que l'étude retiendra pour eux tous
    (:func:`tension_integree_commune`) : une composition mixte ne vend pas une
    chaîne que l'étude refuse."""
    commune = tension_integree_commune(retenus[i]['spec'] for i in combinaison)
    retenus = list(retenus)
    for i in combinaison:
        spec = retenus[i]['spec']
        if getattr(spec, 'prot_dc_integrees_v', None) not in (None, commune):
            retenus[i] = dict(retenus[i], spec=dataclasses.replace(
                spec, prot_dc_integrees_v=commune))
    return retenus


def _essayer_chaines(kwc, module, combinaison, retenus):
    """Conception des chaînes d'une combinaison : ``(sorties, alertes,
    coupe_ko)``. ``sorties`` None => fiche insuffisante (alerte « à vérifier »).
    ``coupe_ko`` : un bloquant de DÉCOUPE (non de fenêtre de tension)."""
    alertes = []
    specs = [retenus[i].get('spec') for i in combinaison]
    if module is None or any(s is None for s in specs):
        alertes.append(_alerte(
            'OND_CHAINES_A_VERIFIER',
            'chaînes à vérifier : fiche module ou onduleur insuffisante pour '
            'concevoir les chaînes'))
        return None, alertes, False
    retenus = _protections_communes(combinaison, retenus)
    try:
        pmax = float(module.pmax_wc)
        nb_total = int(math.ceil(kwc * 1000.0 / pmax)) if pmax > 0 else 0
    except (AttributeError, TypeError, ValueError):
        alertes.append(_alerte('OND_CHAINES_A_VERIFIER',
                               'chaînes à vérifier : fiche module illisible'))
        return None, alertes, False
    appareils = [i for i, q in sorted(combinaison.items()) for _ in range(q)]
    capacites = [_capacite_modules(module, retenus[i]) for i in appareils]
    parts = _repartir(nb_total, [retenus[i]['kw_ac'] for i in appareils],
                      capacites)
    parts = _rendre_cablable(parts, appareils, retenus, module)
    sorties, coupe_ko = [], False
    for i, nb in zip(appareils, parts):
        c = retenus[i]
        res = _concevoir(module, c, nb)
        if res is None:
            alertes.append(_alerte(
                'OND_CHAINES_A_VERIFIER',
                'chaînes à vérifier : fenêtre de tension ou courant d\'entrée '
                'non vérifiable sur %s' % (c.get('nom') or c.get('produit'))))
            return None, alertes, False
        sorties.append(res)
        if res['bloquants']:
            coupe_ko = coupe_ko or res.get('coupe_impossible', False)
            alertes.append(_alerte(
                'OND_CHAINES_NON_FAISABLES',
                'chaînes non faisables sur %s : %s' % (
                    c.get('nom') or c.get('produit'),
                    ' ; '.join(res['bloquants'])), niveau='bloquant'))
    return sorties, alertes, coupe_ko


#: Combinaisons de remplacement essayées au plus quand la découpe échoue.
MAX_ALTERNATIVES_CHAINES = 300


def _combinaison_cablable(kwc, module, quantites, retenus, besoin, haute,
                          ac_max_kw, max_appareils):
    """``(quantites, sorties, alertes)`` : la combinaison choisie si ses
    chaînes passent ; sinon la meilleure suivante (mêmes bornes d'AC et
    d'appareils) qui couvre le kWc ET raccorde tous les modules ; sinon la
    combinaison d'origine avec son bloquant."""
    sorties, alertes, coupe_ko = _essayer_chaines(kwc, module, quantites,
                                                  retenus)
    if not coupe_ko:
        return quantites, sorties, alertes
    ac = float(ac_max_kw) if ac_max_kw else None
    for n, autre in enumerate(_enumerer_combinaisons(
            retenus, besoin, haute, ac, module, max_appareils)):
        if n >= MAX_ALTERNATIVES_CHAINES:
            break
        if autre == quantites:
            continue
        s2, a2, _ko2 = _essayer_chaines(kwc, module, autre, retenus)
        if s2 is not None and not any(
                al['niveau'] == 'bloquant' for al in a2):
            return autre, s2, a2
    return quantites, sorties, alertes


#: CMP11 — manuel Deye SUN-3-12K-SG05LP3-EU-SM2 (2025-11-15, p. 51) : « Enable
#: this function when several same model hybrid inverters are connecting in
#: parallel » : des hybrides en parallèle sont d'UN SEUL modèle.
SOURCE_PARALLELE_MEME_MODELE = ('manuel Deye SUN-3-12K-SG05LP3-EU-SM2 (2025-11-15, p. 51) : '
                                'parallèle entre hybrides du même modèle')


def _combiner_homogene(kwc, candidats, **kw):
    """CMP11 — la meilleure combinaison d'UN SEUL modèle : chaque modèle est
    combiné seul, puis le moins d'appareils, le moins cher, la moindre
    puissance AC, l'identifiant (déterministe)."""
    resultats = []
    for c in candidats or []:
        # HT24 — un hybride haute tension porte SA limite de parallèle
        # (``max_parallele``, fiche du modèle) ; absente : la borne commune.
        r = combiner_onduleurs(kwc, [c], **dict(kw, max_appareils=c.get('max_parallele')
                                                or kw.get('max_appareils')))
        if r.get('combinaison'):
            cle = (sum(int(x['quantite']) for x in r['combinaison']),
                   Decimal(r['prix_vente_total_ht'] or '0'),
                   sum(float(x['kw_ac']) * int(x['quantite']) for x in r['combinaison']),
                   c.get('produit') or 0)
            resultats.append((cle, r))
    if resultats:
        r = min(resultats, key=lambda x: x[0])[1]
    else:
        r = combiner_onduleurs(kwc, candidats, **kw)
        r = dict(r, combinaison=None, motif=r.get('motif') or (
            "aucun modèle d'hybride ne porte seul %.1f kWc" % float(kwc or 0)))
    r['hypotheses'] = list(r.get('hypotheses') or []) + [{
        'cle': 'parallele_meme_modele', 'valeur': True, 'statut': 'source',
        'source': SOURCE_PARALLELE_MEME_MODELE}]
    return r


#: D1 (fondateur 17/11/2026, lead « CPE Go Plus ») — la limite de panneaux
#: d'un hybride est la puissance PV maximale de SA fiche (Deye SG05LP3 basse
#: tension triphasé : « Max. PV access power », deux fois la puissance AC).
SOURCE_FICHE_FAIT_FOI = ('décision fondateur du 17/11/2026 (D1) — la puissance PV maximale de '
                         'la fiche fait foi pour un hybride, au-delà de la borne DC/AC')


def _hypotheses_fiche(retenus):
    """D1 — l'hypothèse qui NOMME la puissance PV maximale retenue, par
    candidat dont la fiche la publie."""
    return [{'cle': 'dc_max_kwc', 'valeur': dc, 'statut': 'source',
             'source': 'puissance PV maximale de la fiche : %g kWc (%s) — %s' % (
                 dc, c.get('nom') or c.get('produit'), SOURCE_FICHE_FAIT_FOI)}
            for c in retenus for dc in [_dc_max_fiche(c)] if dc is not None and dc > 0]


def _haute_fiche(retenus, quantites):
    """D1 — le ratio DC/AC que la fiche autorise au plus sur la combinaison
    (puissance PV maximale ÷ kW AC), ``None`` sans fiche qui fait foi."""
    ratios = [_dc_max_fiche(retenus[i]) / retenus[i]['kw_ac'] for i in quantites
              if retenus[i].get('_fiche_fait_foi') and (_dc_max_fiche(retenus[i]) or 0) > 0]
    return round(max(ratios), 3) if ratios else None


def _marquer_froid(retenus, froid, hypotheses):
    """ADEV122 (D-ACAL-80) — porte le froid de LA règle partagée sur chaque
    candidat retenu et le DIT en hypothèse ; ``froid`` None ⇒ inchangé."""
    if froid is None:
        return retenus
    hypotheses.append({'cle': 'temperature_froid_c', 'valeur': froid.valeur_c,
                       'statut': 'source' if froid.source else 'estimation',
                       'source': froid.detail})
    return [dict(c, _temp_froid_c=froid.valeur_c) for c in retenus]


def combiner_onduleurs(kwc, candidats, *, phase, bornes_dc_ac=None,
                       module=None, ac_max_kw=None, max_appareils=None, homogene=False,
                       fiche_fait_foi=False, froid=None):
    """La combinaison d'onduleurs au coût de vente minimal pour ``kwc``.

    ``candidats`` : ``[{produit, nom, kw_ac, prix (vente HT), triphase,
    role_ci?, phases?, eligible_ci, motif_exclusion, dc_max_kwc?, spec?
    (SpecOnduleur), tensions_organes_dc? (matériel DC du catalogue)}]`` —
    phase du candidat : ``triphase``, sinon ``phases``,
    sinon le rôle (``onduleur_string_tri`` / ``onduleur_string_mono``) ;
    construits par l'orchestrateur depuis ``stock.selectors.produits_ci``.
    ``phase`` : ``'tri'`` | ``'mono'`` | autre (inconnue). ``bornes_dc_ac`` :
    ``core.electrique.onduleurs.BornesDcAc`` (réglages société), sinon les
    bornes par défaut publiées « convention atelier, non sourcée ».
    ``module`` : ``SpecModule`` du module retenu (chaînes), facultatif.
    ``max_appareils`` (CMP3) : nombre maxi d'appareils en parallèle (fiche) ;
    au-delà, ``combinaison`` None + motif nommé. ``homogene`` (CMP11) : un
    seul modèle dans la combinaison (hybrides en parallèle).
    ``fiche_fait_foi`` (D1, hybrides seulement) : la puissance PV maximale
    publiée EST la capacité d'un appareil (``_capacite_kwc``) ; la combinaison
    sert alors ``ratio_dc_ac.bornes.haute_fiche`` (clé ADDITIVE). Faux par
    défaut : les onduleurs réseau gardent la règle d'avant.
    ``froid`` (ADEV122) : ``core.electrique.types.FroidDimensionnement`` du
    site (minimum de l'année type, sinon −5 °C dit), servi en hypothèse
    ``temperature_froid_c`` ; ``None`` ⇒ −5 °C, comme avant.

    Rend ``{combinaison, ratio_dc_ac, chaines, exclus, prix_vente_total_ht,
    motif, alertes, hypotheses}`` ; ``combinaison`` None ⇒ ``motif`` nommé.
    """
    if homogene:
        return _combiner_homogene(kwc, candidats, phase=phase, bornes_dc_ac=bornes_dc_ac,
                                  module=module, ac_max_kw=ac_max_kw,
                                  max_appareils=max_appareils, fiche_fait_foi=fiche_fait_foi,
                                  froid=froid)
    alertes, hypotheses = [], []
    bornes = bornes_dc_ac if bornes_dc_ac is not None else _bornes_par_defaut()
    haute = bornes.borne_usuelle
    basse = bornes.seuil_bas
    bornes_publiees = {
        'haute': haute.valeur, 'source_haute': haute.source,
        'basse': basse.valeur,
        'source_basse': basse.source if basse.valeur is not None
        else 'non saisie',
    }
    hypotheses.append({
        'cle': 'borne_haute_dc_ac', 'valeur': haute.valeur,
        'statut': 'source' if haute.source and 'non sourcée' not in
        haute.source else 'estimation', 'source': haute.source})
    if basse.valeur is None:
        hypotheses.append({'cle': 'borne_basse_dc_ac', 'valeur': None,
                           'statut': 'estimation',
                           'source': 'non saisie — aucun contrôle bas'})

    retenus, exclus = _vivier(candidats, phase, alertes)
    retenus = _marquer_froid(retenus, froid, hypotheses)
    if fiche_fait_foi:
        retenus = [dict(c, _fiche_fait_foi=True) for c in retenus]
        hypotheses.extend(_hypotheses_fiche(retenus))
    vide = {
        'combinaison': None,
        'ratio_dc_ac': {'valeur': None, 'bornes': bornes_publiees,
                        'source': SOURCE_RATIO},
        'chaines': None, 'exclus': exclus, 'prix_vente_total_ht': None,
        'motif': None, 'alertes': alertes, 'hypotheses': hypotheses,
    }
    try:
        kwc = float(kwc)
    except (TypeError, ValueError):
        kwc = 0.0
    if not kwc or kwc <= 0:
        vide['motif'] = 'puissance crête non fournie'
        return vide
    if not retenus:
        if phase == PHASE_MONO:
            motif = ('raccordement monophasé déclaré : aucun onduleur C&I '
                     'monophasé éligible et pricé au catalogue — aucun '
                     'triphasé n\'est proposé à sa place')
        else:
            motif = 'aucun onduleur éligible et pricé au catalogue'
        alertes.append(_alerte('OND_AUCUN_CANDIDAT', motif,
                               niveau='bloquant'))
        vide['motif'] = motif
        return vide
    if any(_capacite_kwc(c, haute.valeur)[1] is None for c in retenus):
        hypotheses.append({
            'cle': 'dc_max_kwc', 'valeur': None, 'statut': 'estimation',
            'source': 'puissance DC maxi non publiée sur la fiche : seule la '
                      'borne DC/AC s\'applique'})

    besoin = int(math.ceil(kwc / PAS_KWC - 1e-9))
    if module is not None and any(
            _capacite_kwc(c, haute.valeur, module)[2] is not None
            and _capacite_kwc(c, haute.valeur, module)[2]
            < _capacite_kwc(c, haute.valeur)[0] - 1e-9 for c in retenus):
        hypotheses.append({
            'cle': 'raccordement_entrees', 'valeur': None,
            'statut': 'estimation',
            'source': 'la capacité d\'un appareil est bornée par ce que ses '
                      'entrées raccordent (entrées × chaînes par entrée × '
                      'longueur maxi de la fenêtre de tension × Wc)'})
    quantites = _chercher(retenus, besoin, haute.valeur, module)
    # Le moins d'appareils ne dépasse jamais la puissance souscrite quand une
    # autre combinaison tient dessous (sinon la taille se bornerait trop tôt).
    if quantites and ac_max_kw and sum(
            retenus[i]['kw_ac'] * q for i, q in quantites.items()) > ac_max_kw + 1e-9:
        quantites = _chercher_sous_ac(retenus, besoin, haute.valeur,
                                      float(ac_max_kw), module,
                                      max_appareils) or quantites
    if quantites and max_appareils and sum(quantites.values()) > max_appareils:
        motif = ('%.1f kWc demandent %d appareils, au-delà des %d appareils '
                 'en parallèle admis par la fiche' % (
                     kwc, sum(quantites.values()), max_appareils))
        alertes.append(_alerte('OND_PARALLELE_MAX', motif, niveau='bloquant'))
        vide['motif'] = motif
        return vide
    if not quantites:
        motif = 'aucune combinaison d\'onduleurs ne porte %.1f kWc' % kwc
        alertes.append(_alerte('OND_AUCUNE_COMBINAISON', motif,
                               niveau='bloquant'))
        vide['motif'] = motif
        return vide

    quantites, sorties, alertes_chaines = _combinaison_cablable(
        kwc, module, quantites, retenus, besoin, haute.valeur, ac_max_kw,
        max_appareils)
    alertes.extend(alertes_chaines)
    ac_total = sum(retenus[i]['kw_ac'] * q for i, q in quantites.items())
    ratio = kwc / ac_total if ac_total else None
    if basse.valeur is not None and ratio is not None and \
            ratio < basse.valeur:
        alertes.append(_alerte(
            'OND_RATIO_SOUS_BORNE_BASSE',
            'ratio DC/AC %.2f sous la borne basse saisie %.2f (%s)' % (
                ratio, basse.valeur, basse.source)))
    total = sum(retenus[i]['prix'] * q for i, q in quantites.items())
    combinaison = [{'produit': retenus[i].get('produit'),
                    'nom': retenus[i].get('nom') or '',
                    'kw_ac': retenus[i]['kw_ac'], 'quantite': q}
                   for i, q in sorted(quantites.items(),
                                      key=lambda kv: (-retenus[kv[0]]['kw_ac'],
                                                      kv[0]))]
    haute_fiche = _haute_fiche(retenus, quantites) if fiche_fait_foi else None
    if haute_fiche is not None:
        bornes_publiees = dict(bornes_publiees, haute_fiche=haute_fiche,
                               source_haute_fiche=SOURCE_FICHE_FAIT_FOI)
    return {
        'combinaison': combinaison,
        'ratio_dc_ac': {'valeur': round(ratio, 3) if ratio else None,
                        'bornes': bornes_publiees, 'source': SOURCE_RATIO},
        'chaines': sorties,
        'exclus': exclus,
        'prix_vente_total_ht': str(total.quantize(Decimal('0.01'))),
        'motif': None,
        'alertes': alertes,
        'hypotheses': hypotheses,
    }


def chaines_des_appareils(nb_modules, module, appareils, temp_froid_c=None):
    """La découpe des ``appareils`` VENDUS (candidats + ``quantite``), un couple ``(appareil,
    chaînes)`` par onduleur : LA conception de la composition (:func:`_essayer_chaines`), rejouée
    pour le schéma. ``[]`` quand une fiche ne permet pas de concevoir."""
    retenus = sorted(appareils, key=lambda c: c.get('produit') or 0)     # l'ordre de ``_vivier``
    if temp_froid_c is not None:
        retenus = [dict(c, _temp_froid_c=temp_froid_c) for c in retenus]
    # ``_essayer_chaines`` arrondit les kWc au panneau supérieur : un demi-panneau de moins
    # redonne exactement ``nb_modules``.
    kwc = (nb_modules - 0.5) * float(module.pmax_wc) / 1000.0
    combinaison = {i: int(c['quantite']) for i, c in enumerate(retenus)}
    sorties, _alertes, _ko = _essayer_chaines(kwc, module, combinaison, retenus)
    vendus = [c for c in retenus for _ in range(int(c['quantite']))]
    return list(zip(vendus, sorties or []))


def combiner_impose(kwc, candidats, produit, quantite, **kw):
    """D-HYB-4 (fondateur 17/11/2026) — LA combinaison FORCÉE à ``quantite``
    appareils du modèle ``produit`` (l'onduleur gardé pour la banque
    maximale) pour porter ``kwc``. La recherche se restreint à ce seul modèle
    (:func:`combiner_onduleurs`, mêmes bornes, mêmes chaînes) ; quand elle en
    demande MOINS, les chaînes sont conçues sur les ``quantite`` appareils
    (``_essayer_chaines`` : un bloquant de découpe y est servi tel quel).
    ``combinaison`` None + motif nommé quand le modèle manque ou que
    ``quantite`` appareils ne portent pas ``kwc``. ``kw`` : ceux de
    :func:`combiner_onduleurs` (``homogene`` sans objet : un seul modèle)."""
    kw = {k: v for k, v in kw.items() if k not in ('homogene', 'max_appareils')}
    modele = [c for c in candidats or [] if c.get('produit') == produit]
    base = combiner_onduleurs(kwc, modele, **kw)
    unites = sum(int(x['quantite']) for x in base.get('combinaison') or [])
    if not base.get('combinaison') or unites == quantite:
        return base
    if unites > quantite:
        return dict(base, combinaison=None, chaines=None, prix_vente_total_ht=None, motif=(
            '%.1f kWc demandent %d appareils, au-delà des %d gardés' % (
                float(kwc), unites, quantite)))
    alertes = [a for a in base.get('alertes') or [] if not a['code'].startswith('OND_CHAINES')]
    retenus, _exclus = _vivier(modele, kw.get('phase'), [])
    retenus = _marquer_froid(retenus, kw.get('froid'), [])
    if kw.get('fiche_fait_foi'):
        retenus = [dict(c, _fiche_fait_foi=True) for c in retenus]
    sorties, alertes_chaines, _ko = _essayer_chaines(
        float(kwc), kw.get('module'), {0: quantite}, retenus)
    c = retenus[0]
    ratio = float(kwc) / (c['kw_ac'] * quantite)
    return dict(base, combinaison=[{'produit': c.get('produit'), 'nom': c.get('nom') or '',
                                    'kw_ac': c['kw_ac'], 'quantite': quantite}],
                ratio_dc_ac=dict(base['ratio_dc_ac'], valeur=round(ratio, 3)),
                chaines=sorties, alertes=alertes + alertes_chaines,
                prix_vente_total_ht=str((c['prix'] * quantite).quantize(Decimal('0.01'))))
