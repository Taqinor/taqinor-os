"""Option « AVEC BATTERIE » d'un devis C&I (décisions fondateur des 26/10 et
30/10/2026).

Un devis commercial / industriel porte, comme le résidentiel, DEUX options :
« sans batterie » (onduleurs string, la taille de la règle marginale —
``taille.HORIZON_MARGINAL_CI``, ``taille.dimensionner_ci``) et « avec
batterie », calculée ICI :

* onduleurs HYBRIDES basse tension triphasés (Deye SG05LP3) À LA PLACE des
  onduleurs string — la MÊME combinaison ``onduleurs.combiner_onduleurs``
  (le moins d'appareils, puis le moins cher, AC ≤ puissance souscrite), sur
  le vivier des hybrides ;
* banque HOMOGÈNE de modules (jamais deux capacités mêlées) du modèle le
  moins cher par kWh UTILE (fiche ``kwh_usable``, prix de vente publié —
  :func:`choisir_modele_banque`), dimensionnée par la RÈGLE MARGINALE
  (fondateur 30/10/2026, :func:`_monter_banque`) : pour n = 1, 2, 3…
  modules, l'option « avec » à n modules est composée EN ENTIER — champ
  porté jusqu'au remplissage de la banque chaque jour du mois le plus bas
  (règle QJR612 « batteries toujours pleines »), hybrides combinés, coût de
  vente HT, économie annuelle — et le n-ième module n'est gardé que si
  l'investissement qu'il ajoute (module + panneaux tirés + hybride
  supplémentaire) est remboursé en ≤ ``taille.HORIZON_MARGINAL_CI`` par
  l'économie qu'il ajoute (n = 0 : l'option « sans ») ; arrêt au premier
  refus. Jusqu'au 30/10 la banque couvrait TOUTE la consommation hors
  fenêtre solaire d'un jour moyen (:func:`besoin_nocturne_kwh`, encore servi
  à titre d'information) — boulangerie : 15 modules et 144 panneaux, rejetés
  par le fondateur (« the battery should be full… both panels and batteries
  should follow the [same marginal] rule » — horizon C&I tranché à 10 ans le
  30/10, ``taille.HORIZON_MARGINAL_CI``) ;
* panneaux AJOUTÉS (règle QJR612 « batteries toujours pleines ») tant que le
  surplus solaire du jour moyen de CHAQUE mois ne remplit pas la banque —
  bornés par le toit et les bornes de taille existantes ; au toit sans
  remplissage, la banque s'arrête au plus grand nombre de modules qui se
  remplit encore (repli QJR612, « banque réduite au toit ») ;
* au-delà du champ qui remplit la banque retenue, la MÊME règle marginale
  que l'option « sans » (``taille.grimper_avec_regard`` : un palier de
  5 kWc, ou le groupe qu'un palier cher seul forme avec les suivants, se
  rembourse en ≤ ``HORIZON_MARGINAL_CI``), sur le coût et l'économie de
  l'option « avec » (:func:`monter_regle_marginale`) ;
* bilan : le bilan horaire de la taille (``autoconso.bilan_horaire``), puis
  la batterie heure par heure sur chaque jour type par LE simulateur du
  résidentiel (``etude_horaire.simuler_batterie_jour``, INJECTÉ par
  l'orchestrateur — ce paquet reste sans Django : charge sur le surplus,
  restitution sur le déficit, rendement aller-retour, régime établi) — la
  valorisation reste celle du C&I (``economie_ci``).

Aucun prix d'achat, aucune marge : ``prix`` = prix de VENTE HT du catalogue.
Aucun Django ni modèle (garde AST de ``test_ciq107``).
"""
from __future__ import annotations

import math
from decimal import Decimal, InvalidOperation

from apps.ventes.moteur_ci.autoconso import HEURES, bilan_horaire, regime_injection
from apps.ventes.moteur_ci.batterie_ht import (
    borne_port_derivee_kw, grappes_portees, lignes_accessoires, plus_grande_taille,
)

#: Port batterie BASSE TENSION : tension maxi (V) de la fenêtre batterie de
#: l'hybride (famille Deye SG05LP3 : 40–60 V, ``seed_catalogue``
#: ``PLAGE_BATTERIE_ONDULEUR``) — un hybride haute tension (160–700 V) est exclu.
TENSION_PORT_BT_MAX_V = 60.0
SOURCE_DECISION = 'décision fondateur du 26/10/2026 — devis C&I à deux options'
SOURCE_REMPLISSAGE = 'règle QJR612 « batteries toujours pleines » (fondateur 30/09/2026)'
SOURCE_BANQUE = ('règle marginale sur la banque — module + panneaux tirés, horizon '
                 'taille.HORIZON_MARGINAL_CI (fondateur 30/10/2026)')
SOURCE_HORIZON_AVEC = ('règle marginale de la taille C&I (taille.grimper_avec_regard, '
                       'taille.HORIZON_MARGINAL_CI — fondateur 26/10 et 30/10/2026)')
#: Garde de terminaison de la montée de la banque (modules), jamais une
#: taille : la règle marginale, le toit ou les hybrides l'arrêtent bien avant.
MAX_MODULES_BALAYAGE = 500
#: CMP3 (D-CMP-3) — hybrides basse tension en parallèle : borne de fiche.
MAX_HYBRIDES_PARALLELE = 10
SOURCE_PARALLELE = (
    'datasheet Deye SUN-14-20K-SG05LP3-EU-SM2 (2024-06-01) et '
    'SUN-3-12K-SG05LP3-EU-SM2 (2024-09-27) : « Max. 10 pcs parallel »')
#: Seuil (kWh) sous lequel une heure n'a « pas de production solaire ».
EPSILON_KWH = 1e-6


def _f(valeur):
    try:
        x = float(valeur)
    except (TypeError, ValueError):
        return None
    return x if math.isfinite(x) else None


def _d(valeur):
    if valeur is None or valeur == '':
        return None
    try:
        x = Decimal(str(valeur))
    except (InvalidOperation, ValueError):
        return None
    return x if x.is_finite() else None


def _alerte(code, message, niveau='alerte', champ='option_avec'):
    return {'code': code, 'champ': champ, 'message': message,
            'niveau': niveau, 'interne': True}


def _charges(charge_jours_types):
    return {(jt.get('mois'), jt.get('type_jour')): [_f(v) or 0.0 for v in jt.get('charge_kwh') or []]
            for jt in charge_jours_types or [] if isinstance(jt, dict)}


def besoin_nocturne_kwh(charge_jours_types, bilan):
    """kWh de déficit (charge − production) HORS de la fenêtre solaire d'une
    journée MOYENNE (jours types pondérés par leur nombre de jours) : tout ce
    qui se situe avant la première heure de surplus et après la dernière (le
    soir à faible production compris). Jour type sans surplus ⇒ 0 (rien ne
    charge la banque)."""
    charges = _charges(charge_jours_types)
    total = jours = 0.0
    for bloc in (bilan or {}).get('horaire') or []:
        charge = charges.get((bloc.get('mois'), bloc.get('type_jour')))
        if not charge or len(charge) != HEURES:
            continue
        nb = _f(bloc.get('nb_jours')) or 0.0
        auto = [_f(a) or 0.0 for a in bloc.get('autoconso_kwh') or []]
        surplus = [_f(s) or 0.0 for s in bloc.get('surplus_kwh') or []]
        heures = [h for h, s in enumerate(surplus) if s > EPSILON_KWH]
        nuit = 0.0
        if heures:
            nuit = sum(max(0.0, c - a) for h, (c, a) in enumerate(zip(charge, auto))
                       if h < heures[0] or h > heures[-1])
        total += nuit * nb
        jours += nb
    return total / jours if jours else 0.0


def surplus_jour_min(bilan):
    """``(kWh, mois)`` : le plus petit surplus solaire du jour MOYEN d'un mois
    (ce qui remplit la batterie), ``(0.0, None)`` sans bilan."""
    cumuls = {}
    for bloc in (bilan or {}).get('horaire') or []:
        nb = _f(bloc.get('nb_jours')) or 0.0
        cumul = cumuls.setdefault(bloc.get('mois'), [0.0, 0.0])
        cumul[0] += sum(_f(s) or 0.0 for s in bloc.get('surplus_kwh') or []) * nb
        cumul[1] += nb
    par_mois = {m: c[0] / c[1] for m, c in cumuls.items() if c[1] > 0}
    if not par_mois:
        return 0.0, None
    mois = min(par_mois, key=lambda m: (par_mois[m], m))
    return par_mois[mois], mois


def choisir_modele_banque(batteries):
    """Le MODÈLE de la banque homogène (fondateur 30/10/2026) : le moins cher
    par kWh UTILE parmi les modèles à prix de vente ET capacité utile publiés,
    puis le prix unitaire le plus bas, puis l'identifiant (déterministe) —
    rendu à ``quantite`` 1 ; la quantité, c'est :func:`_monter_banque` qui la
    décide. ``None`` quand aucun modèle n'est tarifé à capacité publiée."""
    candidats = []
    for b in batteries or []:
        prix, utile = _d(b.get('prix')), _f(b.get('kwh_utile')) or 0.0
        if prix is None or prix <= 0 or not utile > 0:
            continue
        candidats.append(((prix / Decimal(repr(utile)), prix, b.get('produit') or 0), b))
    if not candidats:
        return None
    return dict(min(candidats, key=lambda c: c[0])[1], quantite=1)


def capacite_banque(banque):
    return (_f((banque or {}).get('kwh_utile')) or 0.0) * int((banque or {}).get('quantite') or 0)


def puissance_charge_kw(banque, onduleurs, hybrides):
    """Goulot de CHARGE (kW) : Σ des packs et Σ des ports batterie des
    hybrides, le plus petit des deux PUBLIÉS ; ``None`` si aucun ne l'est."""
    bornes = []
    pack = _f((banque or {}).get('max_charge_kw'))
    if pack:
        bornes.append(pack * int(banque.get('quantite') or 0))
    ports = {h.get('produit'): _f(h.get('bat_max_charge_kw')) for h in hybrides or []}
    unites = [(ports.get(item.get('produit')), int(item.get('quantite') or 0))
              for item in (onduleurs or {}).get('combinaison') or []]
    if unites and all(p for p, _q in unites):
        bornes.append(sum(p * q for p, q in unites))
    derivee = borne_port_derivee_kw(banque, onduleurs, hybrides)   # HT24 — grappe en série
    if derivee:
        bornes.append(derivee)
    return min(bornes) if bornes else None


def puissance_decharge_kw(banque, onduleurs, hybrides):
    """CMP7 — goulot de DÉCHARGE (kW) : Σ des packs (``max_decharge_kw``) et Σ
    des ports batterie des hybrides (``bat_max_decharge_kw``), le plus petit
    des publiés, plafonné par Σ kW AC de la combinaison ; ``None`` si aucune
    borne n'est publiée (comportement d'avant : aucune borne)."""
    bornes = []
    pack = _f((banque or {}).get('max_decharge_kw'))
    if pack and int((banque or {}).get('quantite') or 0):
        bornes.append(pack * int(banque.get('quantite')))
    fiches = {h.get('produit'): h for h in hybrides or []}
    items = [(fiches.get(i.get('produit')) or {}, int(i.get('quantite') or 0))
             for i in (onduleurs or {}).get('combinaison') or []]
    ports = [_f(h.get('bat_max_decharge_kw')) for h, _q in items]
    if items and all(ports):
        bornes.append(sum(p * q for p, (_h, q) in zip(ports, items)))
    derivee = borne_port_derivee_kw(banque, onduleurs, hybrides)   # HT24 — grappe en série
    if derivee:
        bornes.append(derivee)
    if not bornes:
        return None
    ac = [_f(h.get('kw_ac')) for h, _q in items]
    if items and all(ac):
        bornes.append(sum(a * q for a, (_h, q) in zip(ac, items)))
    return min(bornes)


def _batterie_sur_jour(charge, bloc, capacite, rendement, borne_charge, simuler,
                       borne_decharge=None):
    """``(autoconso[24], surplus[24], restitué, chargé)`` d'un jour type avec
    la batterie : déficit = charge non couverte, surplus = production
    non autoconsommée ; LE simulateur résidentiel (``simuler``) tranche."""
    auto = [_f(v) or 0.0 for v in bloc.get('autoconso_kwh') or []]
    surplus = [_f(v) or 0.0 for v in bloc.get('surplus_kwh') or []]
    deficit = [max(0.0, c - a) for c, a in zip(charge, auto)]
    if borne_decharge is not None:       # CMP7 : kW = kWh sur un pas d'une heure
        deficit = [min(d, borne_decharge) for d in deficit]
    sim = simuler(deficit, surplus, capacite, rendement=rendement,
                  puissance_charge_kw=borne_charge)
    auto2 = [a + r for a, r in zip(auto, sim['restitue_24h'])]
    surplus2 = [max(0.0, s - c) for s, c in zip(surplus, sim['charge_24h'])]
    return auto2, surplus2, sim['restitue_kwh'], sim['charge_kwh']


def bilan_avec_batterie(bilan, charge_jours_types, capacite_kwh, *, rendement, simuler,
                        puissance_charge_kw=None, puissance_decharge_kw=None, tension=None,
                        revente_choisie=False):
    """Le bloc ``bilan`` (même forme que ``autoconso.bilan_horaire``) quand la
    batterie déplace le surplus du jour vers le soir et la nuit. La
    production ne change pas ; l'autoconsommation monte, le surplus baisse."""
    from apps.ventes.quote_engine.constants_82_21 import PLAFOND_INJECTION_PCT
    charges = _charges(charge_jours_types)
    horaire, mois_cumul = [], {}
    tot = {'prod': 0.0, 'auto': 0.0, 'surplus': 0.0, 'conso': 0.0, 'rest': 0.0, 'charge': 0.0}
    for bloc in (bilan or {}).get('horaire') or []:
        charge = charges.get((bloc.get('mois'), bloc.get('type_jour'))) or [0.0] * HEURES
        auto, surplus, rest, chg = _batterie_sur_jour(charge, bloc, capacite_kwh, rendement,
                                                      puissance_charge_kw, simuler,
                                                      puissance_decharge_kw)
        nb = _f(bloc.get('nb_jours')) or 0.0
        horaire.append(dict(bloc, autoconso_kwh=[round(v, 3) for v in auto],
                            surplus_kwh=[round(v, 3) for v in surplus]))
        valeurs = (sum(auto) + sum(surplus), sum(charge), sum(auto), sum(surplus))
        cumul = mois_cumul.setdefault(bloc.get('mois'), [0.0, 0.0, 0.0, 0.0])
        for i, v in enumerate(valeurs):
            cumul[i] += v * nb
        for cle, v in zip(('prod', 'conso', 'auto', 'surplus', 'rest', 'charge'),
                          valeurs + (rest, chg)):
            tot[cle] += v * nb
    injecte = 0.0
    if regime_injection(tension, revente_choisie) == 'revente':
        injecte = min(tot['surplus'], tot['prod'] * PLAFOND_INJECTION_PCT / 100.0)
    return dict(
        bilan or {},
        production_kwh=int(round(tot['prod'])), autoconso_kwh=int(round(tot['auto'])),
        surplus_kwh=int(round(tot['surplus'])), injecte_valorise_kwh=int(round(injecte)),
        non_valorise_kwh=int(round(tot['surplus'] - injecte)),
        taux_autoconso=round(tot['auto'] / tot['prod'], 3) if tot['prod'] > 0 else 0.0,
        taux_couverture=round(tot['auto'] / tot['conso'], 3) if tot['conso'] > 0 else 0.0,
        par_mois=[{'mois': m, 'production_kwh': int(round(v[0])),
                   'consommation_kwh': int(round(v[1])), 'autoconso_kwh': int(round(v[2])),
                   'surplus_kwh': int(round(v[3]))} for m, v in sorted(mois_cumul.items())],
        horaire=horaire,
        batterie={'capacite_utile_kwh': round(capacite_kwh, 2),
                  'restitue_kwh_an': int(round(tot['rest'])),
                  'charge_kwh_an': int(round(tot['charge'])), 'rendement': rendement})


# ── Dimensionnement de l'option « avec » ─────────────────────────────────────

def _kwc(n, pmax_wc):
    return round(n * pmax_wc / 1000.0, 6)


def _plus_petit(n_bas, n_haut, accepte):
    """Le plus petit ``n`` de ``[n_bas, n_haut]`` accepté (prédicat monotone,
    ``n_haut`` accepté)."""
    while n_bas < n_haut:
        milieu = (n_bas + n_haut) // 2
        if accepte(milieu):
            n_haut = milieu
        else:
            n_bas = milieu + 1
    return n_haut


def _plus_grand(n_bas, n_haut, accepte):
    """Le plus grand ``n`` de ``[n_bas, n_haut]`` accepté (``n_bas`` accepté)."""
    while n_bas < n_haut:
        milieu = (n_bas + n_haut + 1) // 2
        if accepte(milieu):
            n_bas = milieu
        else:
            n_haut = milieu - 1
    return n_bas


def _combinaison_tenue(onduleurs, ps_kva):
    """La combinaison existe et sa puissance AC tient sous la puissance
    souscrite déclarée (non déclarée ⇒ aucune borne)."""
    from apps.ventes.moteur_ci.taille import _puissance_ac
    if not (onduleurs or {}).get('combinaison'):
        return False
    return ps_kva is None or _puissance_ac(onduleurs) <= ps_kva + 1e-9


#: Fondateur 17/11/2026 (lead « CPE Go Plus », D1) — « un seul 20 kW suffit,
#: pas deux onduleurs » : un panneau de plus quand il évite un hybride.
SOURCE_PANNEAU_CABLAGE = 'décision fondateur du 17/11/2026'


def _unites(onduleurs):
    return sum(int(x.get('quantite') or 0) for x in (onduleurs or {}).get('combinaison') or [])


def _n_cablable(m, n_haut, pmax_wc, combiner, ps_kva):
    """``(n, onduleurs, ajout)`` : ``m`` panneaux et leur combinaison, sauf
    quand ``m + 1`` (sous ``n_haut``, combinaison tenue) se câble sur MOINS
    d'hybrides — un nombre de modules que les chaînes ne découpent pas sur
    l'appareil le moins nombreux (49 × 715 Wc sur 2 entrées × 2 chaînes
    égales). Un seul panneau, vers le haut seulement (la banque reste
    remplie) ; ``ajout`` = ``(m, m + 1, unités à m, unités à m + 1)``."""
    onduleurs = combiner(_kwc(m, pmax_wc)) or {}
    if m + 1 > n_haut or not _combinaison_tenue(onduleurs, ps_kva):
        return m, onduleurs, None
    suivant = combiner(_kwc(m + 1, pmax_wc)) or {}
    if _combinaison_tenue(suivant, ps_kva) and _unites(suivant) < _unites(onduleurs):
        return m + 1, suivant, (m, m + 1, _unites(onduleurs), _unites(suivant))
    return m, onduleurs, None


def _hypothese_cablage(ajout):
    """La phrase claire du panneau ajouté pour le câblage."""
    avant, apres, u_avant, u_apres = ajout
    nombre = 'un seul onduleur hybride câblable' if u_apres == 1 \
        else '%d onduleurs hybrides câblables' % u_apres
    return {'cle': 'panneau_ajoute_cablage', 'valeur': apres, 'statut': 'source',
            'source': '1 panneau ajouté (%d → %d) : %s au lieu de %d — %s' % (
                avant, apres, nombre, u_avant, SOURCE_PANNEAU_CABLAGE)}


def _borne_parallele_mord(combiner, n_haut, pmax_wc):
    """CMP3 — la limite d'appareils en parallèle empêche le champ maximal."""
    res = combiner(_kwc(n_haut, pmax_wc)) or {}
    return any(a.get('code') == 'OND_PARALLELE_MAX' for a in res.get('alertes') or [])


def _sans_option(motif, *, prix=None, alertes=None):
    return {'evaluation': None, 'motif': motif, 'prix_a_renseigner': list(prix or []),
            'alertes': list(alertes or []), 'hypotheses': []}


def _noms_sans_prix(articles):
    return [a.get('nom') for a in articles or [] if not ((_d(a.get('prix')) or 0) > 0)]


def _onduleurs_sans_prix(onduleurs):
    return [x.get('nom') for x in (onduleurs or {}).get('exclus') or []
            if 'prix' in (x.get('motif') or '')]


def evaluer_option_avec(kwc, onduleurs, composition, banque, *, charge, production, tension,
                        revente_choisie, valoriser, simuler, hybrides=(), taux_tva_pct=None):
    """L'évaluation de l'option « avec » à ``kwc`` : bilan horaire AVEC la
    batterie, économie (``valoriser``, la valorisation C&I) et coût de vente
    HT de ``composition`` (``None`` sans composition — rafraîchisseur)."""
    from apps.ventes.moteur_ci.taille import _puissance_ac, cout_vente_ht
    bilan, alertes_bilan = bilan_horaire(charge, production, kwc, tension=tension,
                                         revente_choisie=revente_choisie)
    capacite = capacite_banque(banque)
    nominal = _f(banque.get('kwh_nominal'))
    rendement = _f(banque.get('rendement')) or 1.0
    borne = puissance_charge_kw(banque, onduleurs, hybrides)
    borne_dech = puissance_decharge_kw(banque, onduleurs, hybrides)
    surplus_min, mois_min = surplus_jour_min(bilan)
    bilan_b = bilan_avec_batterie(bilan, charge, capacite, rendement=rendement, simuler=simuler,
                                  puissance_charge_kw=borne, puissance_decharge_kw=borne_dech,
                                  tension=tension,
                                  revente_choisie=revente_choisie)
    economie = valoriser(bilan_b)
    return {
        'kwc': kwc, 'onduleurs': onduleurs, 'composition': composition,
        'bilan': bilan_b, 'alertes_bilan': alertes_bilan,
        'economie': None if economie is None else float(economie),
        'cout': (float(cout_vente_ht(composition, onduleurs, taux_tva_pct=taux_tva_pct))
                 if composition else None),
        'puissance_ac': _puissance_ac(onduleurs),
        'batterie': {
            'produit': banque.get('produit'), 'nom': banque.get('nom'),
            'quantite': int(banque.get('quantite') or 0),
            'kwh_utile_unitaire': _f(banque.get('kwh_utile')),
            'capacite_utile_kwh': round(capacite, 2), 'rendement': rendement,
            # ADNV32 — ce que le client lit (fiche) ; aucun calcul ne le prend.
            'capacite_nominale_kwh': (round(nominal * int(banque.get('quantite') or 0), 2)
                                      if nominal else None),
            'puissance_charge_kw': borne, 'puissance_decharge_kw': borne_dech,
            'surplus_jour_min_kwh': round(surplus_min, 2), 'mois_surplus_min': mois_min,
            'se_remplit_tous_les_jours': round(capacite, 2) <= round(surplus_min, 2),
        },
    }


def _champ_et_banque(banque, *, n_bas, n_haut, bilan_de):
    """QJR612 — ``(n panneaux, banque, réduite?)`` : le plus petit champ de
    ``[n_bas, n_haut]`` dont le surplus du jour moyen de chaque mois remplit
    la banque ; à ``n_haut`` sans remplissage, la plus grande banque du même
    modèle qui s'y remplit (``None`` si aucun module)."""
    def remplit(n, capacite):
        return surplus_jour_min(bilan_de(n))[0] + 1e-9 >= capacite

    capacite = capacite_banque(banque)
    if remplit(n_haut, capacite):
        return _plus_petit(n_bas, n_haut, lambda n: remplit(n, capacite)), banque, False
    unite = _f(banque.get('kwh_utile')) or 0.0
    quantite = min(int(banque['quantite']),
                   int(math.floor(surplus_jour_min(bilan_de(n_haut))[0] / unite + 1e-9)))
    if banque.get('tailles_admissibles'):
        # HT24 — une grappe en série ne se réduit qu'à une taille que le
        # matériel permet (bornes de série, grappes identiques).
        quantite = plus_grande_taille(banque['tailles_admissibles'], quantite)
    if quantite < 1:
        return n_haut, None, True
    reduite = dict(banque, quantite=quantite)
    capacite = capacite_banque(reduite)
    return _plus_petit(n_bas, n_haut, lambda n: remplit(n, capacite)), reduite, True


def _composer_avec(composer, kwc, onduleurs, banque):
    """La composition C&I de l'option « avec » : celle de ``composer`` (les
    hybrides à la place des string, coffrets / protections / câbles par
    appareil, mêmes règles) + la banque de batteries."""
    from apps.ventes.moteur_ci.composition import ligne_batterie, postes_non_chiffres
    composition = dict(composer(kwc, onduleurs) or {})
    article = banque.get('element') or {'id': banque.get('produit'), 'nom': banque.get('nom')}
    composition['lignes'] = list(composition.get('lignes') or []) + [
        ligne_batterie(article, int(banque['quantite']))] + lignes_accessoires(banque)  # HT24
    a_renseigner, visite = postes_non_chiffres(composition['lignes'])
    composition.update(prix_a_renseigner=a_renseigner, a_chiffrer_visite=visite,
                       incomplet=bool(a_renseigner or visite))
    return composition


def _champ_rempli(initiale, *, n_bas, n_haut, pmax_wc, bilan_de, combiner, ps_kva):
    """QJR612 sous la puissance souscrite : ``(n, banque, réduite?)`` — le
    plus petit champ qui remplit la banque (réduite au toit si besoin), borné
    par la combinaison d'hybrides tenue — ou ``_sans_option`` nommé."""
    n, banque, reduite = _champ_et_banque(initiale, n_bas=n_bas, n_haut=n_haut,
                                          bilan_de=bilan_de)
    onduleurs = combiner(_kwc(n, pmax_wc)) or {}
    if not _combinaison_tenue(onduleurs, ps_kva):
        borne_cmp3 = False
        # La puissance souscrite (ou le vivier d'hybrides) borne le champ.
        if not _combinaison_tenue(combiner(_kwc(n_bas, pmax_wc)), ps_kva) and (
                _borne_parallele_mord(combiner, n_bas, pmax_wc)
                and _combinaison_tenue(combiner(_kwc(1, pmax_wc)), ps_kva)):
            # CMP3 — le départ dépasse ce que 10 hybrides portent : le champ
            # « avec » est le plus grand champ porté, pas une absence d'option.
            n_bas = _plus_grand(1, n_bas, lambda m: _combinaison_tenue(
                combiner(_kwc(m, pmax_wc)), ps_kva))
            n_haut = n_bas
            borne_cmp3 = True
        elif not _combinaison_tenue(combiner(_kwc(n_bas, pmax_wc)), ps_kva):
            return _sans_option(
                "aucune combinaison d'onduleurs hybrides basse tension tarifés ne porte le champ",
                prix=_onduleurs_sans_prix(onduleurs))
        if not borne_cmp3:
            n_haut = _plus_grand(n_bas, max(n, n_bas), lambda m: _combinaison_tenue(
                combiner(_kwc(m, pmax_wc)), ps_kva))
        n, banque, reduite = _champ_et_banque(initiale, n_bas=n_bas, n_haut=n_haut,
                                              bilan_de=bilan_de)
    if banque is None:
        return _sans_option('le surplus solaire du toit ne remplit aucun module de batterie')
    return n, banque, reduite


def monter_regle_marginale(n_depart, n_haut, pmax_wc, evaluer, horizon=None):
    """Au-delà du champ rempli, la règle marginale de l'option « sans »
    (``taille.grimper_avec_regard``, fondateur 26/10/2026 ; ``horizon`` =
    ``taille.HORIZON_MARGINAL_CI``) sur les paliers
    de ``PAS_KWC`` de l'option « avec » : ``evaluer(n)`` rend l'évaluation à
    ``n`` panneaux, ``None`` hors bornes (combinaison, puissance souscrite).
    Balayage arrêté au premier pas sans gain ou après ``PALIERS_REGARDES``
    pas de suite au-delà de l'horizon. Rend l'évaluation retenue (``None`` si
    le départ lui-même n'est pas évaluable)."""
    from apps.ventes.dimensionnement import ratio_pas_marginal
    from apps.ventes.moteur_ci.taille import (
        HORIZON_MARGINAL_CI, MAX_PAS, PALIERS_REGARDES, PAS_KWC, grimper_avec_regard,
    )
    if horizon is None:
        horizon = HORIZON_MARGINAL_CI
    depart = evaluer(n_depart)
    if depart is None:
        return None
    suivants, precedent, refus = [], depart, 0
    rang = int(math.floor(depart['kwc'] / PAS_KWC + 1e-9)) + 1
    for _ in range(MAX_PAS):
        n = int(math.ceil(rang * PAS_KWC * 1000.0 / pmax_wc - 1e-9))
        rang += 1
        e = evaluer(n) if n <= n_haut else None
        if e is None:
            break
        ratio = ratio_pas_marginal(precedent['cout'] or 0.0, precedent['economie'] or 0.0,
                                   e['cout'] or 0.0, e['economie'] or 0.0)
        suivants.append(e)
        precedent = e
        refus = 0 if ratio is not None and ratio <= horizon + 1e-9 else refus + 1
        if ratio is None or refus >= PALIERS_REGARDES:
            break
    return grimper_avec_regard(depart, suivants, horizon,
                               lambda e: e['cout'] or 0.0, lambda e: e['economie'] or 0.0)


def retour_marginal_batterie(cout_sans, economie_sans, cout_avec, economie_avec,
                             remplacement_ht=0.0, annee_remplacement=None):
    """D-CI-BATTERIE-NON-RENTABLE (fondateur 30/10/2026) — années pour
    rembourser le SUPPLÉMENT de l'option « avec » sur l'option « sans » :
    (coût avec − coût sans) ÷ (économie avec − économie sans), le
    remplacement de la batterie (``remplacement_ht`` l'année
    ``annee_remplacement``, celui que le flux 25 ans modélise) compté dès que
    le supplément n'est pas remboursé avant cette année-là. ``None`` sans gain
    annuel. Aucune valeur de secours (aucun coût de coupure déclaré) n'entre
    dans ce retour."""
    gain = (_f(economie_avec) or 0.0) - (_f(economie_sans) or 0.0)
    if gain <= 0:
        return None
    supplement = max(0.0, (_f(cout_avec) or 0.0) - (_f(cout_sans) or 0.0))
    retour = supplement / gain
    remplacement = _f(remplacement_ht) or 0.0
    if remplacement > 0 and annee_remplacement and retour > float(annee_remplacement) - 1:
        retour = (supplement + remplacement) / gain
    return retour


def cout_batterie_ht(composition, taux_tva_pct=None):
    """HT des lignes ``batterie_ci`` d'une composition (prix de palier HT,
    sinon prix unitaire HT) — le montant de SON remplacement dans le flux
    (``economie_ci_options.flux_option_avec``). 0 sans ligne chiffrée."""
    from apps.ventes.moteur_ci.composition import prix_palier_ht
    total = 0.0
    for ligne in (composition or {}).get('lignes') or []:
        if ligne.get('role') != 'batterie_ci' or not ligne.get('prix_connu', True):
            continue
        unitaire = prix_palier_ht(ligne, taux_tva_pct)
        unitaire = _f(ligne.get('prix_unitaire_ht')) if unitaire is None else float(unitaire)
        total += (_f(ligne.get('quantite')) or 0.0) * (unitaire or 0.0)
    return total


def _meilleur_groupe(depart, evals, banques, remplacement):
    """D-CI-BATTERIE-NON-RENTABLE — aucun groupe ne tient dans l'horizon :
    parmi les groupes DÉJÀ évalués par la montée, celui au plus court retour
    du supplément sur l'option « sans », remplacement de la batterie compris
    (``remplacement(evaluation, banque)`` → ``(HT, année)``) ; égalité ⇒ le
    moins de modules. ``None`` si aucun n'apporte de gain."""
    candidats = []
    for e in evals:
        banque = banques[id(e)]
        ht, annee = remplacement(e, banque)
        retour = retour_marginal_batterie(depart['cout'], depart['economie'], e['cout'],
                                          e['economie'], ht, annee)
        if retour is not None:
            candidats.append((round(retour, 6), int(banque['quantite']), e))
    if not candidats:
        return None
    return min(candidats, key=lambda c: (c[0], c[1]))[2]


def _monter_banque(modele, *, n_bas, n_haut, pmax_wc, bilan_de, combiner, ps_kva, evaluer,
                   cout_depart=None, economie_depart=None, remplacement=None):
    """RÈGLE MARGINALE SUR LA BANQUE (fondateur 30/10/2026) : pour
    q = 1, 2, 3… modules de ``modele``, l'option « avec » à q modules est
    composée en entier — champ porté jusqu'au remplissage de la banque
    (:func:`_champ_rempli`, QJR612), hybrides combinés, coût de vente HT et
    économie (``evaluer(n, banque)``) — et q est gardé si le pas (q−1 → q),
    panneaux tirés et hybrides compris, se rembourse en ≤
    ``taille.HORIZON_MARGINAL_CI`` : (coût(q) − coût(q−1)) ÷ (économie(q) −
    économie(q−1)). q = 0 est l'option « sans » (``cout_depart``,
    ``economie_depart``) ; sans ces deux chiffres, le premier module est admis
    d'office (aucun point de comparaison).

    Le MÊME regard que la taille (``taille.grimper_avec_regard``, fondateur
    26/10/2026 — un palier cher seul est gardé si, avec les suivants,
    l'ensemble se rembourse dans l'horizon) : le PREMIER module porte le
    passage des onduleurs string aux hybrides, un module de plus peut porter
    un hybride de plus — ce coût fixe s'amortit sur les modules qui suivent,
    jamais sur le seul module qui le déclenche. Quand chaque module passe
    seul, c'est la règle stricte « arrêt au premier refus ».

    Le balayage s'arrête au premier pas sans gain, après ``PALIERS_REGARDES``
    refus de suite, au toit (la banque s'arrête au plus grand nombre de
    modules que le champ maximal remplit encore : ``reduite``), à la fiche
    (``max_modules``) ou à la combinaison d'hybrides. Rend ``(evaluation,
    banque, reduite)`` ou ``_sans_option`` nommé.

    D-CI-BATTERIE-NON-RENTABLE (fondateur 30/10/2026, niveau de règles 5) :
    ``remplacement`` fourni et aucun groupe dans l'horizon ⇒ le groupe au
    meilleur retour (:func:`_meilleur_groupe`) au lieu d'aucune option — la
    batterie est MONTRÉE, jamais recommandée ; ``None`` ⇒ l'ancien refus."""
    from apps.ventes.dimensionnement import ratio_pas_marginal
    from apps.ventes.moteur_ci.taille import (
        HORIZON_MARGINAL_CI, PALIERS_REGARDES, grimper_avec_regard,
    )
    maxi = int(modele.get('max_modules') or 0) or MAX_MODULES_BALAYAGE
    depart = None
    if cout_depart is not None and economie_depart is not None:
        depart = {'cout': _f(cout_depart) or 0.0, 'economie': _f(economie_depart) or 0.0}
    evals, banques, reduite, refus = [], {}, False, 0
    # HT24 — une banque haute tension ne monte que par les tailles que le
    # matériel permet (première grappe complète, puis module par module).
    for q in modele.get('tailles_admissibles') or range(1, min(maxi, MAX_MODULES_BALAYAGE) + 1):
        champ = _champ_rempli(dict(modele, quantite=q), n_bas=n_bas, n_haut=n_haut,
                              pmax_wc=pmax_wc, bilan_de=bilan_de, combiner=combiner,
                              ps_kva=ps_kva)
        if isinstance(champ, dict):            # aucune option « avec » à q modules
            if not evals:
                return champ
            break
        n, banque, reduite_q = champ
        if reduite_q and evals and int(banque['quantite']) <= int(banques[id(evals[-1])]['quantite']):
            reduite = True                     # le toit ne remplit pas un module de plus
            break
        e = evaluer(n, banque)
        if e is None:
            if not evals:
                return _sans_option("aucune combinaison d'onduleurs hybrides basse tension "
                                    "tarifés ne porte le champ")
            break
        evals.append(e)
        banques[id(e)] = banque
        if reduite_q:
            reduite = True
            break
        precedent = evals[-2] if len(evals) > 1 else depart
        if precedent is None:
            continue
        ratio = ratio_pas_marginal(precedent['cout'] or 0.0, precedent['economie'] or 0.0,
                                   e['cout'] or 0.0, e['economie'] or 0.0)
        refus = 0 if ratio is not None and ratio <= HORIZON_MARGINAL_CI + 1e-9 else refus + 1
        if ratio is None or refus >= PALIERS_REGARDES:
            break
    if depart is None:
        depart, evals = evals[0], evals[1:]
    retenu = grimper_avec_regard(depart, evals, HORIZON_MARGINAL_CI,
                                 lambda x: x['cout'] or 0.0, lambda x: x['economie'] or 0.0)
    if id(retenu) not in banques and remplacement is not None:
        meilleur = _meilleur_groupe(depart, evals, banques, remplacement)
        if meilleur is not None:
            return meilleur, banques[id(meilleur)], reduite and meilleur is evals[-1]
    if id(retenu) not in banques:              # aucun module ne tient dans l'horizon
        premier = ratio_pas_marginal(depart['cout'] or 0.0, depart['economie'] or 0.0,
                                     evals[0]['cout'] or 0.0, evals[0]['economie'] or 0.0)
        return _sans_option(
            'aucun module de batterie ne se rembourse en %d ans (premier module : %s)'
            % (HORIZON_MARGINAL_CI,
               'aucun gain' if premier is None else '%.1f ans' % premier))
    reduite = reduite and retenu is evals[-1]
    return retenu, banques[id(retenu)], reduite


#: D-HYB-4 / D-HYB-5 (fondateur 17/11/2026, après-midi) — le vendeur choisit
#: 1 ≤ N ≤ R batteries : panneaux redimensionnés pour N, onduleur gardé pour R.
SOURCE_BATTERIES_CHOISIES = 'décision fondateur du 17/11/2026'


def _cablable(onduleurs):
    """Combinaison présente et sans bloquant (chaînes faisables)."""
    return bool((onduleurs or {}).get('combinaison')) and not any(
        a.get('niveau') == 'bloquant' for a in (onduleurs or {}).get('alertes') or [])


def _n_cablable_force(m, n_haut, pmax_wc, combiner, ps_kva):
    """D-HYB-4 — ``(n, onduleurs, None)`` sur la combinaison FORCÉE : ``m``
    panneaux, sauf quand leurs chaînes ne se découpent pas sur les appareils
    gardés et que ``m + 1`` (sous ``n_haut``) se câble — même idée que
    :func:`_n_cablable`, jamais au-delà du toit."""
    onduleurs = combiner(_kwc(m, pmax_wc)) or {}
    if _cablable(onduleurs) or m + 1 > n_haut:
        return m, onduleurs, None
    suivant = combiner(_kwc(m + 1, pmax_wc)) or {}
    if _cablable(suivant) and _combinaison_tenue(suivant, ps_kva):
        return m + 1, suivant, None
    return m, onduleurs, None


def _identite_onduleurs(onduleurs):
    return sorted((x.get('produit'), int(x.get('quantite') or 0))
                  for x in (onduleurs or {}).get('combinaison') or [])


def _resume_onduleur(onduleurs):
    """``{produit, nom, kw_ac, quantite}`` d'une combinaison homogène."""
    items = (onduleurs or {}).get('combinaison') or []
    return {'produit': items[0].get('produit'), 'nom': items[0].get('nom') or '',
            'kw_ac': _f(items[0].get('kw_ac')), 'quantite': _unites(onduleurs)}


def onduleur_extension(garde, suffisant, batteries_max):
    """D-HYB-5 (fondateur 17/11/2026) — ``None`` quand la plus petite
    combinaison qui porte le champ (``suffisant``) est celle gardée (même
    modèle, même nombre) ou n'est pas plus petite ; sinon ``{retenu,
    suffisant, batteries_max}`` (``retenu`` / ``suffisant`` : ``{produit, nom,
    kw_ac, quantite}``) — le devis dit qu'un onduleur plus petit suffirait."""
    from apps.ventes.moteur_ci.taille import _puissance_ac
    ids_g, ids_s = _identite_onduleurs(garde), _identite_onduleurs(suffisant)
    # Hybrides en parallèle d'UN SEUL modèle (CMP11) : une combinaison mêlée
    # ne se dit pas en une phrase « un onduleur de N kW » — rien d'imprimé.
    if len(ids_g) != 1 or len(ids_s) != 1 or ids_g == ids_s:
        return None
    if _unites(suffisant) >= _unites(garde) and _puissance_ac(suffisant) >= _puissance_ac(garde):
        return None
    return {'retenu': _resume_onduleur(garde), 'suffisant': _resume_onduleur(suffisant),
            'batteries_max': int(batteries_max)}


def _hypothese_choix(modules, maxi):
    return {'cle': 'batteries_choisies', 'valeur': modules, 'statut': 'source',
            'source': '%d batterie%s choisie%s sur %d calculées : panneaux redimensionnés pour '
                      '%d batterie%s, onduleur gardé pour %d — %s' % (
                          modules, 's' if modules > 1 else '', 's' if modules > 1 else '',
                          maxi, modules, 's' if modules > 1 else '', maxi,
                          SOURCE_BATTERIES_CHOISIES)}


def _redimensionner(retenu, banque, modules, *, n_bas, n_haut, pmax_wc, bilan_de, ps_kva,
                    combiner_impose, evaluer):
    """D-HYB-4 — l'option « avec » à ``modules`` batteries du modèle de la
    banque maximale (``banque``) : champ le plus petit qui les remplit (jamais
    sous le départ « sans », QJR612), puis la montée des panneaux par la règle
    marginale — chaque champ évalué sur la combinaison FORCÉE au modèle et au
    nombre d'appareils de ``retenu`` (onduleur gardé pour la banque maximale).
    Le choix du vendeur est souverain : aucune règle marginale ne le refuse.
    ``(evaluation, banque)`` ou ``None`` (aucun champ câblable)."""
    items = (retenu.get('onduleurs') or {}).get('combinaison') or []
    if not items or combiner_impose is None:
        return None
    produit, unites = items[0].get('produit'), _unites(retenu.get('onduleurs'))

    def force(kwc):
        return combiner_impose(kwc, produit, unites)
    champ = _champ_rempli(dict(banque, quantite=modules), n_bas=n_bas, n_haut=n_haut,
                          pmax_wc=pmax_wc, bilan_de=bilan_de, combiner=force, ps_kva=ps_kva)
    if isinstance(champ, dict):
        return None
    n, banque_n, _reduite = champ
    evaluation = monter_regle_marginale(
        n, n_haut, pmax_wc, lambda m: evaluer(m, banque_n, force, _n_cablable_force))
    return None if evaluation is None else (evaluation, banque_n)


def _appliquer_choix(evaluation, banque, modules_choisis, combiner, pmax_wc, **ctx):
    """D-HYB-4 / D-HYB-5 — ``(evaluation, banque, choisie?, extension)`` :
    inchangés sans choix ou quand ``modules_choisis`` ≥ la banque calculée ;
    sinon l'option redimensionnée (:func:`_redimensionner`) et l'extension
    (:func:`onduleur_extension`) contre la combinaison LIBRE de son champ."""
    maxi = int(banque['quantite'])
    if modules_choisis is None or not 1 <= int(modules_choisis) < maxi:
        return evaluation, banque, False, None
    # Jamais plus de panneaux que l'option à la banque complète (« le nombre
    # de panneaux réduit » avec moins de batteries).
    ctx['n_haut'] = max(ctx['n_bas'], min(ctx['n_haut'], evaluation['n']))
    reduite = _redimensionner(evaluation, banque, int(modules_choisis), pmax_wc=pmax_wc, **ctx)
    if reduite is None:
        return evaluation, banque, False, None
    choisie, banque_n = reduite
    suffisant = combiner(choisie['kwc']) or {}
    return choisie, banque_n, True, onduleur_extension(choisie['onduleurs'], suffisant, maxi)


def dimensionner_option_avec(*, kwc_depart, pmax_wc, charge, production, tension,
                             revente_choisie, combiner, composer, valoriser, batteries, simuler,
                             hybrides=(), kwc_max=None, ps_kva=None, taux_tva_pct=None,
                             production_de=None, cout_depart=None, economie_depart=None,
                             remplacement=None, modules_choisis=None, combiner_impose=None,
                             parallele=None):
    """L'option « avec batterie » : banque montée module par module par la
    règle marginale (:func:`_monter_banque`, fondateur 30/10/2026 —
    chaque module avec les panneaux qu'il tire pour se remplir, QJR612), puis,
    au-dessus du champ qui remplit la banque retenue, la montée des panneaux
    par la même règle (:func:`monter_regle_marginale`) dans les bornes,
    hybrides combinés, composition, bilan et économie. ``cout_depart`` /
    ``economie_depart`` : coût de vente HT et économie annuelle de l'option
    « sans » (le point n = 0 de la règle). Rend ``{evaluation, motif,
    prix_a_renseigner, alertes, hypotheses}`` — ``evaluation`` ``None`` ⇒
    ``motif`` nommé (aucune option « avec »). ``remplacement`` : voir
    :func:`_monter_banque` (D-CI-BATTERIE-NON-RENTABLE, niveau 5).
    ``parallele`` (HT24) : ``(appareils, source)`` de la borne de parallèle
    dite par l'alerte ; ``None`` ⇒ celle des hybrides basse tension."""
    if not pmax_wc or not kwc_depart:
        return _sans_option('module sans puissance publiée : option batterie non calculée')
    # La MÊME lecture que la taille (``taille.dimensionner_ci``) : une
    # puissance souscrite nulle ou négative est une saisie fautive, donc « non
    # déclarée » — jamais une borne (lue telle quelle, −12 kVA refusait toute
    # combinaison d'hybrides : « aucune combinaison … ne porte le champ »).
    from apps.ventes.moteur_ci.taille import _pos
    ps_kva = _pos(ps_kva)
    # R1 (P2) — ``production_de(kwc)`` : la production de la pose qui loge
    # ce champ (30° tant qu'il tient, rasante au-delà) ; absent : ``production``.
    prod = production_de if production_de is not None else (lambda _kwc: production)

    def bilan_de(n):
        return bilan_horaire(charge, prod(_kwc(n, pmax_wc)), _kwc(n, pmax_wc), tension=tension,
                             revente_choisie=revente_choisie)[0]

    n_bas = int(math.ceil(kwc_depart * 1000.0 / pmax_wc - 1e-9))
    besoin = besoin_nocturne_kwh(charge, bilan_de(n_bas))
    if besoin <= EPSILON_KWH:
        return _sans_option('aucune consommation hors des heures de production solaire')
    modele = choisir_modele_banque(batteries)
    if modele is None:
        return _sans_option('aucune batterie basse tension tarifée au catalogue',
                            prix=_noms_sans_prix(batteries))
    if not kwc_max:
        from apps.ventes.moteur_ci.taille import MAX_PAS, PAS_KWC
        kwc_max = PAS_KWC * MAX_PAS      # la borne de taille existante (aucun toit)
    n_haut = max(n_bas, int(math.floor(kwc_max * 1000.0 / pmax_wc + 1e-9)))

    def evaluer(m, banque, comb=combiner, cablage=_n_cablable):
        # Fondateur 17/11/2026 — chaque candidat est évalué à son nombre
        # CÂBLABLE (+1 panneau s'il évite un hybride) : coût, économie et
        # composition de la règle marginale sont ceux du champ retenu.
        # D-HYB-4 : ``comb`` / ``cablage`` forcés à l'onduleur gardé.
        m, onduleurs, ajout = cablage(m, n_haut, pmax_wc, comb, ps_kva)
        kwc = _kwc(m, pmax_wc)
        if not _combinaison_tenue(onduleurs, ps_kva) or not grappes_portees(banque, onduleurs, hybrides):
            return None
        e = dict(evaluer_option_avec(
            kwc, onduleurs, _composer_avec(composer, kwc, onduleurs, banque), banque,
            charge=charge, production=prod(kwc), tension=tension,
            revente_choisie=revente_choisie, valoriser=valoriser, simuler=simuler,
            hybrides=hybrides, taux_tva_pct=taux_tva_pct), n=m)
        if ajout:
            e['ajout_cablage'] = ajout
        return e

    montee = _monter_banque(modele, n_bas=n_bas, n_haut=n_haut, pmax_wc=pmax_wc,
                            bilan_de=bilan_de, combiner=combiner, ps_kva=ps_kva,
                            evaluer=evaluer, cout_depart=cout_depart,
                            economie_depart=economie_depart, remplacement=remplacement)
    if isinstance(montee, dict):
        return montee
    depart, banque, reduite = montee
    evaluation = monter_regle_marginale(depart['n'], n_haut, pmax_wc,
                                        lambda m: evaluer(m, banque))
    if evaluation is None:
        evaluation = depart
    maxi = dict(banque)
    evaluation, banque, choisie, extension = _appliquer_choix(
        evaluation, banque, modules_choisis, combiner, pmax_wc, n_bas=n_bas, n_haut=n_haut,
        bilan_de=bilan_de, ps_kva=ps_kva, combiner_impose=combiner_impose, evaluer=evaluer)
    if choisie:
        depart, reduite = {}, False
    mord = _borne_parallele_mord(combiner, evaluation['n'] + 1, pmax_wc)
    appareils, source = parallele or (MAX_HYBRIDES_PARALLELE, SOURCE_PARALLELE)
    borne_parallele = [_alerte('HYBRIDES_PARALLELE_MAX', (
        'Champ « avec batterie » borné à %.1f kWc : le plus grand champ porté par au plus '
        '%d hybrides en parallèle (%s).' % (evaluation['kwc'], appareils, source)))] if mord else []
    n_final = evaluation.pop('n')
    # La montée des panneaux ré-évalue le départ à son nombre DÉJÀ câblable :
    # le panneau ajouté reste celui du départ quand le champ n'a pas bougé.
    ajout = evaluation.pop('ajout_cablage', None) or depart.get('ajout_cablage')
    ajout = ajout if ajout and ajout[1] == n_final else None
    evaluation['batterie'].update(besoin_nocturne_kwh=round(besoin, 2), reduite=reduite,
                                  panneaux_ajoutes=max(0, n_final - n_bas),
                                  panneaux_retires=max(0, n_bas - n_final))
    # D-HYB-5 — toujours présente (None sans choix, banque complète, même onduleur).
    evaluation['onduleur_extension'] = extension
    choix = [_hypothese_choix(int(banque['quantite']), int(maxi['quantite']))] if choisie else []
    return {'evaluation': evaluation, 'motif': None,
            'banque_max': {'produit': maxi.get('produit'), 'nom': maxi.get('nom') or '',
                           'quantite': int(maxi['quantite'])},
            'prix_a_renseigner': list(evaluation['composition'].get('prix_a_renseigner') or []),
            'alertes': borne_parallele + [_alerte('BATTERIE_REDUITE_AU_TOIT', (
                'Banque réduite à %d module(s) : le surplus solaire du champ maximal ne remplit '
                'pas davantage chaque jour (%s).' % (banque['quantite'], SOURCE_REMPLISSAGE)))]
            if reduite else borne_parallele,
            'hypotheses': [{'cle': 'option_avec_batterie', 'valeur': evaluation['kwc'],
                            'statut': 'source',
                            'source': '%s ; %s ; %s ; %s' % (
                                SOURCE_DECISION, SOURCE_BANQUE, SOURCE_REMPLISSAGE,
                                SOURCE_HORIZON_AVEC)}] + (
                                    [_hypothese_cablage(ajout)] if ajout else []) + choix}
