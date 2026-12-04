"""COUVBAT (ordre fondateur, 26/08/2026) — clé ``couverture_batterie`` du
payload public de la proposition (contrat
``apps/ventes/contract_samples/couverture_batterie.json``).

DEUX PROMESSES À ÉPINGLER, ET UNE SEULE SOURCE.

1. COUVERTURE — à chaque cran du curseur « N batteries », la page doit pouvoir
   dire ce que le client CONSOMME et qui le lui fournit, heure par heure. Les
   trois bandes (solaire direct / batterie / réseau) somment donc EXACTEMENT à
   la consommation de l'heure : une bande qui déborderait dessinerait de
   l'énergie que personne ne produit.
2. AUTONOMIE COMPLÈTE — le nombre de batteries qui couvrirait tout le jour ET
   toute la nuit vient du MÊME plafond que le balayage de stockage
   (``déficit maximal ÷ rendement``), et il DIT quand il dépasse ce que ce toit
   remplit chaque jour au lieu de se faire passer pour une offre.

Fixtures calquées sur ``test_payload_paliers_batterie.py`` : Casablanca est
dans la table de référence PVGIS, aucun accès réseau n'est nécessaire.
"""
import json
from decimal import Decimal
from pathlib import Path

from django.contrib.auth import get_user_model
from django.test import SimpleTestCase, TestCase
from rest_framework.test import APIClient

from apps.crm.models import Client, Lead
from apps.stock.models import Produit
from apps.ventes.etude_horaire import (
    BATTERY_ROUNDTRIP,
    _mettre_a_l_echelle,
    jours_types_annee,
    simuler_batterie_jour,
    simuler_batterie_pas_fins,
)
from apps.ventes.horaire.public import (
    COUVERTURE_PACKS_PLAFOND,
    _pas_fins_ventilables,
    couverture_batterie_publique,
)
from apps.ventes.models import Devis, LigneDevis, ShareLink
from apps.ventes.public.payload_batterie import (
    _couverture_batterie_publique,
    _paliers_curseur_batterie,
)
from apps.ventes.services import rafraichir_etude_horaire_devis

User = get_user_model()

CONTRAT = (Path(__file__).resolve().parent.parent / 'contract_samples'
           / 'couverture_batterie.json')

#: Profil de référence des tests purs : villa 8,5 kWc à Casablanca, 900 kWh de
#: consommation par mois. Ces entrées ne sont PAS un chiffre client — ce sont
#: les entrées d'un cas de test, comme les fixtures voisines.
KWC = 8.5
CONSO_12 = [900.0] * 12
CAP_PACK = 4.6

#: Une couche d'équipement DÉCLARÉE (piscine) — c'est elle qui fait basculer le
#: moteur sur sa chronologie FINE (``pas_fins``) pour les mois d'été, dont
#: juillet, l'un des quatre mois publics. Même forme que
#: ``courbes_journalieres._equipements``.
EQUIPEMENTS_PISCINE = {
    'piscine': {
        'kw': 1.1, 'heures': list(range(10, 18)), 'saisons': ['ete'],
        'mode': 'redistribution', 'source': 'fixture_test',
    },
}


def _bloc(nb_packs_max=4, **kwargs):
    return couverture_batterie_publique(
        kwc=KWC, conso_kwh_mensuelles=CONSO_12,
        capacite_utile_pack_kwh=CAP_PACK, nb_packs_max=nb_packs_max,
        ville='Casablanca', **kwargs)


# ═══════════════════════════════════════════════════════════════════════════
# 1. La ventilation horaire du simulateur — additive, jamais un second moteur
# ═══════════════════════════════════════════════════════════════════════════

class VentilationHoraireTests(SimpleTestCase):
    """``simuler_batterie_jour`` rend désormais AUSSI ses 24 heures. Le total
    ne bouge pas d'un centième : c'est la même énergie, simplement gardée
    heure par heure au lieu d'être sommée tout de suite."""

    CONSO = [0.5] * 6 + [1.0] * 6 + [1.2] * 6 + [2.5] * 6
    PROD = [0.0] * 6 + [2.0] * 8 + [0.0] * 10

    def test_les_24_heures_somment_au_total_restitue(self):
        r = simuler_batterie_jour(self.CONSO, self.PROD, 8.0)
        self.assertEqual(len(r['restitue_24h']), 24)
        self.assertEqual(len(r['charge_24h']), 24)
        self.assertAlmostEqual(sum(r['restitue_24h']), r['restitue_kwh'],
                               places=6)
        self.assertAlmostEqual(sum(r['charge_24h']), r['charge_kwh'], places=6)

    def test_la_batterie_ne_restitue_qu_aux_heures_deficitaires(self):
        """Une heure où le soleil couvre déjà tout n'a rien à restituer — la
        bande « batterie » y est nulle, sinon le dessin ferait croire à un
        stockage qui sert en plein midi."""
        r = simuler_batterie_jour(self.CONSO, self.PROD, 8.0)
        for heure in range(24):
            if self.PROD[heure] >= self.CONSO[heure]:
                self.assertEqual(r['restitue_24h'][heure], 0.0)

    def test_capacite_nulle_rend_des_series_de_zeros_jamais_none(self):
        r = simuler_batterie_jour(self.CONSO, self.PROD, 0)
        self.assertEqual(r['restitue_24h'], [0.0] * 24)
        self.assertEqual(r['charge_24h'], [0.0] * 24)

    def test_les_deux_series_sont_des_listes_distinctes(self):
        """``a = b = [...]`` les ferait pointer sur la MÊME liste : une
        modification en place de l'une bougerait l'autre en silence."""
        r = simuler_batterie_jour(self.CONSO, self.PROD, 8.0)
        self.assertIsNot(r['restitue_24h'], r['charge_24h'])

    def test_total_publie_nul_vide_la_ventilation(self):
        """RÉGRESSION (revue du 26/08/2026) — ``_mettre_a_l_echelle`` rendait
        la série INCHANGÉE quand le total publié valait 0 : les barres
        dessinaient une énergie que le compteur annonçait nulle."""
        self.assertEqual(_mettre_a_l_echelle([2.0, 3.0], 5.0, 0.0), [0.0, 0.0])
        self.assertEqual(_mettre_a_l_echelle([2.0, 3.0], 5.0, 2.5), [1.0, 1.5])
        self.assertEqual(_mettre_a_l_echelle([2.0, 3.0], 5.0, 5.0), [2.0, 3.0])


class VentilationPasFinsTests(SimpleTestCase):
    """La MÊME promesse sur la chronologie FINE : la ventilation horaire des
    pas de cinq minutes somme exactement au total publié."""

    def _pas(self):
        """Un jour à pas fins : heures plates + une heure sous-découpée."""
        pas = []
        for heure in range(24):
            conso_h = 0.5 if heure < 6 else (1.0 if heure < 18 else 2.5)
            prod_h = 2.0 if 6 <= heure < 14 else 0.0
            if heure == 20:  # une heure PORTEUSE, découpée en douze pas
                for _ in range(12):
                    pas.append({'heure': heure, 'duree_h': 1 / 12,
                                'conso_kwh': conso_h / 12, 'prod_kwh': 0.0,
                                'plafond_decharge_kw': conso_h})
                continue
            pas.append({'heure': heure, 'duree_h': 1.0,
                        'conso_kwh': conso_h, 'prod_kwh': prod_h,
                        'plafond_decharge_kw': max(0.0, conso_h - prod_h)})
        return pas

    def test_les_24_heures_somment_au_total_restitue(self):
        r = simuler_batterie_pas_fins(self._pas(), 8.0)
        self.assertAlmostEqual(sum(r['restitue_24h']), r['restitue_kwh'],
                               places=6)
        self.assertAlmostEqual(sum(r['charge_24h']), r['charge_kwh'], places=6)

    def test_un_pas_sans_heure_est_detecte_par_le_garde_fou(self):
        """LE DANGER SILENCIEUX : un pas sans clé ``heure`` compte dans les
        TOTAUX mais dans AUCUNE barre — la bande batterie sortirait trop
        courte et l'écart serait imputé au RÉSEAU. ``_pas_fins_ventilables``
        le refuse en amont, et ``couverture_batterie_publique`` omet alors le
        bloc entier plutôt que de dessiner faux."""
        pas = self._pas()
        self.assertTrue(_pas_fins_ventilables(pas))
        pas[3] = dict(pas[3])
        pas[3].pop('heure')
        self.assertFalse(_pas_fins_ventilables(pas))
        # …et la preuve du danger : sans le garde-fou, la somme décroche.
        r = simuler_batterie_pas_fins(pas, 8.0)
        self.assertLessEqual(sum(r['restitue_24h']), r['restitue_kwh'] + 1e-9)


# ═══════════════════════════════════════════════════════════════════════════
# 2. ``couverture_batterie_publique`` — pur, aucune BD
# ═══════════════════════════════════════════════════════════════════════════

class CouvertureBatteriePubliqueTests(SimpleTestCase):

    def _verifier_conservation(self, bloc, equipements=None):
        """direct + batterie + réseau == consommation, heure par heure.

        TOLÉRANCE EXACTE, PAS APPROXIMATIVE : chaque bande est publiée arrondie
        à 3 décimales, elles sont trois, donc l'écart ne peut PAS dépasser
        1,5 mWh. ``places=3`` (< 0,5 mWh) serait plus serré que l'arrondi
        lui-même et donc voué à clignoter."""
        jours, _av, _src = jours_types_annee(
            kwc=KWC, conso_kwh_mensuelles=CONSO_12, ville='Casablanca',
            equipements=equipements)
        conso_par_mois = {j['mois']: j['conso_24h'] for j in jours}
        for pas in bloc['pas']:
            for mois, courbes in pas['jours_types'].items():
                conso = conso_par_mois[int(mois)]
                for heure in range(24):
                    somme = (courbes['direct_kwh'][heure]
                             + courbes['batterie_kwh'][heure]
                             + courbes['reseau_kwh'][heure])
                    self.assertAlmostEqual(somme, conso[heure], delta=0.0015)

    def test_chaque_heure_somme_exactement_a_la_consommation(self):
        """LA garde centrale, sur le chemin HORAIRE (aucun équipement
        déclaré ⇒ pas de chronologie fine)."""
        self._verifier_conservation(_bloc())

    def test_conservation_sur_le_chemin_A_PAS_FINS(self):
        """LA MÊME garde sur le chemin que le moteur emprunte VRAIMENT dès
        qu'un équipement est déclaré : la chronologie fine de cinq minutes,
        regroupée par heure. C'est le chemin le plus exposé (les rafales sont
        posées et rebornées) et il n'était couvert par aucun test — la revue
        du 26/08/2026 l'a vérifié à la main, ce test le fait à chaque CI."""
        jours, _av, _src = jours_types_annee(
            kwc=KWC, conso_kwh_mensuelles=CONSO_12, ville='Casablanca',
            equipements=EQUIPEMENTS_PISCINE)
        self.assertTrue(any(j.get('pas_fins') for j in jours),
                        'la fixture doit produire une chronologie fine')
        self.assertTrue(
            any(j['mois'] in (1, 4, 7, 11) and j.get('pas_fins')
                for j in jours),
            'au moins un mois PUBLIC doit passer par les pas fins')
        self._verifier_conservation(_bloc(equipements=EQUIPEMENTS_PISCINE),
                                    equipements=EQUIPEMENTS_PISCINE)

    def test_pas_fins_non_ventilables_le_bloc_est_omis(self):
        """Discipline Z2 — une chronologie fine dont un pas ne dit pas son
        heure rendrait toutes les bandes fausses : on omet le bloc entier."""
        from unittest import mock
        jours, _av, _src = jours_types_annee(
            kwc=KWC, conso_kwh_mensuelles=CONSO_12, ville='Casablanca',
            equipements=EQUIPEMENTS_PISCINE)
        for jour in jours:
            if jour.get('pas_fins'):
                jour['pas_fins'] = [dict(p) for p in jour['pas_fins']]
                jour['pas_fins'][0].pop('heure', None)
                break
        with mock.patch('apps.ventes.horaire.public.jours_types_annee',
                        return_value=(jours, [], {})):
            self.assertIsNone(_bloc(equipements=EQUIPEMENTS_PISCINE))

    def test_les_quatre_mois_publics_et_24_valeurs_par_bande(self):
        bloc = _bloc()
        for pas in bloc['pas']:
            self.assertEqual(set(pas['jours_types']), {'1', '4', '7', '11'})
            for courbes in pas['jours_types'].values():
                for bande in ('direct_kwh', 'batterie_kwh', 'reseau_kwh'):
                    self.assertEqual(len(courbes[bande]), 24)
                    self.assertTrue(all(v >= 0 for v in courbes[bande]))

    def test_chaque_jour_type_porte_SON_taux_de_couverture(self):
        """La ligne de chiffres qui entoure le graphe parle du JOUR dessiné :
        elle a donc besoin du taux DE CE JOUR-LÀ, servi. Sans lui, la page
        devrait le calculer elle-même, ou afficher un taux ANNUEL à côté de
        trois kWh JOURNALIERS — deux grandeurs différentes côte à côte."""
        for pas in _bloc()['pas']:
            for courbes in pas['jours_types'].values():
                pct = courbes['couverture_pct']
                self.assertIsInstance(pct, float)
                self.assertGreaterEqual(pct, 0.0)
                self.assertLessEqual(pct, 100.0 + 1e-9)

    def test_le_taux_du_jour_est_bien_celui_de_ses_propres_bandes(self):
        """Il DOIT tomber sur (direct + batterie) ÷ consommation de CE jour :
        un taux servi qui ne correspondrait pas au dessin d'à côté serait
        exactement la contradiction que ce bloc existe pour empêcher."""
        for pas in _bloc()['pas']:
            for courbes in pas['jours_types'].values():
                direct = sum(courbes['direct_kwh'])
                batterie = sum(courbes['batterie_kwh'])
                conso = direct + batterie + sum(courbes['reseau_kwh'])
                attendu = 100.0 * (direct + batterie) / conso
                self.assertAlmostEqual(courbes['couverture_pct'], attendu,
                                       delta=0.15)

    def test_le_taux_du_jour_monte_avec_le_nombre_de_batteries(self):
        for mois in ('1', '4', '7', '11'):
            pcts = [p['jours_types'][mois]['couverture_pct']
                    for p in _bloc()['pas']]
            self.assertEqual(pcts, sorted(pcts))

    def test_la_couverture_monte_avec_le_nombre_de_batteries(self):
        """Une batterie de plus ne peut pas couvrir MOINS : si ce test tombe,
        le curseur raconterait au client l'inverse de la physique."""
        bloc = _bloc()
        couvertures = [p['couverture_pct'] for p in bloc['pas']]
        self.assertEqual(couvertures, sorted(couvertures))
        self.assertLessEqual(couvertures[-1], 100.0)

    def test_zero_batterie_ne_restitue_rien(self):
        pas0 = _bloc()['pas'][0]
        self.assertEqual(pas0['nb_packs'], 0)
        self.assertEqual(pas0['capacite_kwh'], 0.0)
        self.assertEqual(pas0['batterie_annuel_kwh'], 0.0)
        for courbes in pas0['jours_types'].values():
            self.assertEqual(courbes['batterie_kwh'], [0.0] * 24)

    def test_annuel_coherent_direct_plus_batterie_plus_reseau(self):
        bloc = _bloc()
        for pas in bloc['pas']:
            total = (pas['direct_annuel_kwh'] + pas['batterie_annuel_kwh']
                     + pas['reseau_annuel_kwh'])
            self.assertAlmostEqual(total, bloc['conso_annuelle_kwh'], places=1)

    def test_capacite_du_cran_est_n_fois_le_pack_du_devis(self):
        """Le curseur est indexé par NOMBRE DE PACKS et la capacité en découle
        — jamais un module de catalogue codé en dur (règle CAPUTIL)."""
        bloc = _bloc()
        self.assertEqual(bloc['capacite_utile_pack_kwh'], CAP_PACK)
        for pas in bloc['pas']:
            self.assertAlmostEqual(pas['capacite_kwh'],
                                   pas['nb_packs'] * CAP_PACK, places=2)

    def test_le_nominal_de_la_fiche_est_publie_pour_l_affichage_seul(self):
        """04/12/2026 — le client paie 5,12 kWh : le bloc publie le nominal de
        la banque à côté de l'utile ; l'énergie simulée reste celle de l'utile."""
        sans = _bloc()
        avec = _bloc(puissances_par_pack={'capacite_nominale_pack_kwh': 5.12})
        self.assertNotIn('capacite_nominale_pack_kwh', sans)
        self.assertEqual(avec['capacite_nominale_pack_kwh'], 5.12)
        self.assertEqual(avec['capacite_utile_pack_kwh'], CAP_PACK)
        self.assertEqual(avec['pas'], sans['pas'])

    def test_autonomie_complete_est_le_plafond_de_deficit_du_moteur(self):
        """MÊME formule que ``balayer_stockage_horaire.plafond_deficit_kwh`` :
        déficit du jour type le plus gourmand ÷ rendement, arrondi au pack
        supérieur. Deux formules donneraient deux autonomies contradictoires
        sur la même page."""
        bloc = _bloc()
        auto = bloc['autonomie_complete']
        requise = auto['deficit_jour_max_kwh'] / BATTERY_ROUNDTRIP
        self.assertGreaterEqual(auto['capacite_kwh'], requise - 1e-6)
        self.assertLess(auto['capacite_kwh'] - CAP_PACK, requise)
        self.assertIn(auto['mois'], range(1, 13))

    def test_autonomie_hors_remplissage_est_dite_pas_cachee(self):
        """HONNÊTETÉ (contrainte fondateur) : quand l'autonomie complète
        dépasse la plus grosse banque que ce toit remplit chaque jour, le bloc
        le DIT — il ne masque pas le nombre et ne le présente pas comme
        vendable."""
        auto = _bloc()['autonomie_complete']
        if auto['capacite_kwh'] > auto['capacite_remplissable_max_kwh']:
            self.assertFalse(auto['se_remplit_tous_les_jours'])
            self.assertGreater(auto['nb_packs'], 0)
            self.assertLess(auto['nb_packs_remplissables'], auto['nb_packs'])
        else:
            self.assertTrue(auto['se_remplit_tous_les_jours'])

    def test_se_remplit_suit_le_plafond_de_remplissage_cran_par_cran(self):
        bloc = _bloc()
        plafond = bloc['autonomie_complete']['capacite_remplissable_max_kwh']
        for pas in bloc['pas']:
            self.assertEqual(pas['se_remplit_tous_les_jours'],
                             pas['capacite_kwh'] <= plafond)

    def test_le_curseur_va_jusqu_a_l_autonomie_complete(self):
        """ORDRE FONDATEUR (26/08) — « monter à 30-40 kWh avec des modules de
        5 kWh, pas de problème » : le curseur DOIT atteindre le repère
        d'autonomie complète, sinon on montre un repère que personne ne peut
        aller voir. Le plafond demandé par l'appelant ne fait que le PLANCHER."""
        bloc = _bloc(nb_packs_max=1)
        auto = bloc['autonomie_complete']
        self.assertGreaterEqual(bloc['nb_packs_max'],
                                min(auto['nb_packs'],
                                    COUVERTURE_PACKS_PLAFOND))
        self.assertEqual(len(bloc['pas']), bloc['nb_packs_max'] + 1)
        self.assertTrue(auto['dans_le_curseur'])

    def test_couverture_de_l_autonomie_toujours_servie(self):
        """« Autonomie complète : N batteries (≈ X % de votre consommation) »
        reste affichable, y compris si N dépassait le plafond dur des crans."""
        self.assertIsNotNone(
            _bloc(nb_packs_max=1)['autonomie_complete']['couverture_pct'])

    def test_plafond_dur_du_nombre_de_crans(self):
        bloc = _bloc(nb_packs_max=999)
        self.assertEqual(bloc['nb_packs_max'], COUVERTURE_PACKS_PLAFOND)
        self.assertEqual(len(bloc['pas']), COUVERTURE_PACKS_PLAFOND + 1)

    def test_sans_capacite_de_pack_aucun_bloc(self):
        """Sans capacité utile lisible, on OMET — on n'invente pas un module
        « 5 kWh du catalogue » que ce client n'achète pas."""
        self.assertIsNone(couverture_batterie_publique(
            kwc=KWC, conso_kwh_mensuelles=CONSO_12,
            capacite_utile_pack_kwh=0, nb_packs_max=3, ville='Casablanca'))

    def test_sans_kwc_ni_conso_aucun_bloc(self):
        self.assertIsNone(_bloc_avec(kwc=0))
        self.assertIsNone(_bloc_avec(conso_kwh_mensuelles=[]))

    def test_sans_localisation_aucun_bloc_jamais_une_courbe_inventee(self):
        self.assertIsNone(couverture_batterie_publique(
            kwc=KWC, conso_kwh_mensuelles=CONSO_12,
            capacite_utile_pack_kwh=CAP_PACK, nb_packs_max=3,
            ville='Ville-Qui-N-Existe-Pas'))

    def test_aucun_prix_dans_le_bloc(self):
        """RULE #4 — ce bloc ne porte que des kWh et des pourcentages : donc
        a fortiori aucun prix d'achat, aucune marge."""
        blob = json.dumps(_bloc())
        for interdit in ('prix', 'ttc', 'mad', 'marge', 'achat', 'cout'):
            self.assertNotIn(interdit, blob.lower())


def _bloc_avec(**remplacements):
    params = dict(kwc=KWC, conso_kwh_mensuelles=CONSO_12,
                  capacite_utile_pack_kwh=CAP_PACK, nb_packs_max=3,
                  ville='Casablanca')
    params.update(remplacements)
    return couverture_batterie_publique(**params)


# ═══════════════════════════════════════════════════════════════════════════
# 3. Le plafond du curseur — la MÊME règle que la page
# ═══════════════════════════════════════════════════════════════════════════

class PlafondCurseurTests(SimpleTestCase):

    def test_sans_balayage_le_plafond_historique_de_trois(self):
        self.assertEqual(_paliers_curseur_batterie(None, 1), 3)

    def test_jamais_sous_les_packs_reellement_au_devis(self):
        self.assertEqual(_paliers_curseur_batterie(None, 5), 5)

    def test_monte_jusqu_au_premier_palier_refuse_inclus(self):
        balayage = {'paliers': [{'nb_packs': 1}, {'nb_packs': 2}],
                    'refuse': {'nb_packs': 3}}
        self.assertEqual(_paliers_curseur_batterie(balayage, 1), 3)

    def test_monte_jusqu_au_dernier_retenu_sans_refuse(self):
        balayage = {'paliers': [{'nb_packs': 1}, {'nb_packs': 6}],
                    'refuse': None}
        self.assertEqual(_paliers_curseur_batterie(balayage, 1), 6)

    # ── A1 (revue adversariale Fable, 26/08/2026) — UNITÉS COMMUNES ─────────
    # ``balayage`` vient d'une recommandation INDÉPENDANTE (calibre 5/10 kWh
    # économique) : ses ``nb_packs`` ne comptent PAS des packs du calibre du
    # devis. Comparer les comptes bruts mélange deux unités et étire le
    # curseur sur des crans qu'il ne peut pas couvrir.

    def test_sans_capacite_pack_repli_ancien_comportement_brut(self):
        """``capacite_utile_pack_kwh`` absent (repli, jamais atteint par
        l'appelant réel) : comportement EXACT d'avant ce correctif."""
        balayage = {'paliers': [{'nb_packs': 3, 'capacite_kwh': 15.0}],
                    'refuse': None}
        self.assertEqual(_paliers_curseur_batterie(balayage, 1), 3)

    def test_capacite_pack_convertit_le_plafond_en_unites_du_devis(self):
        """Le balayage recommande jusqu'à 15 kWh (3 packs de 5 kWh — SON
        calibre à LUI) ; ce devis vend des packs de 16 kWh (Deye BOS-B-Pack16) :
        15 kWh tient dans UN SEUL pack de 16 kWh, jamais « 3 » packs de
        16 kWh (48 kWh, un curseur bien plus large que ce que le balayage a
        réellement recommandé)."""
        balayage = {'paliers': [{'nb_packs': 3, 'capacite_kwh': 15.0}],
                    'refuse': None}
        self.assertEqual(
            _paliers_curseur_batterie(
                balayage, 1, capacite_utile_pack_kwh=16.0),
            1)

    def test_capacite_pack_arrondit_toujours_au_superieur_jamais_un_manque(self):
        """17 kWh recommandés, packs de 16 kWh : 2 packs (32 kWh), jamais 1
        (16 kWh — sous le palier réellement recommandé par le balayage)."""
        balayage = {'paliers': [{'nb_packs': 2, 'capacite_kwh': 17.0}],
                    'refuse': None}
        self.assertEqual(
            _paliers_curseur_batterie(
                balayage, 1, capacite_utile_pack_kwh=16.0),
            2)

    def test_capacite_pack_lit_aussi_le_refuse(self):
        balayage = {'paliers': [{'nb_packs': 1, 'capacite_kwh': 5.0}],
                    'refuse': {'nb_packs': 4, 'capacite_kwh': 20.0}}
        self.assertEqual(
            _paliers_curseur_batterie(
                balayage, 1, capacite_utile_pack_kwh=16.0),
            2)  # ceil(20/16) = 2, jamais le "4" brut du calibre 5 kWh

    def test_capacite_pack_jamais_sous_les_packs_du_devis(self):
        """Le plancher « packs réellement au devis » tient MÊME converti :
        un devis à 5 packs de 16 kWh reste à 5, même si le balayage (calibre
        5 kWh) ne recommande que 20 kWh (1,25 → 2 packs de 16 kWh)."""
        balayage = {'paliers': [{'nb_packs': 4, 'capacite_kwh': 20.0}],
                    'refuse': None}
        self.assertEqual(
            _paliers_curseur_batterie(
                balayage, 5, capacite_utile_pack_kwh=16.0),
            5)


# ═══════════════════════════════════════════════════════════════════════════
# 4. Le contrat partagé (PACT10)
# ═══════════════════════════════════════════════════════════════════════════

class ContratCouvertureBatterieTests(SimpleTestCase):
    """Le fichier ``contract_samples/couverture_batterie.json`` EST le porteur
    du contrat : ses clés doivent être exactement celles que le moteur rend,
    sinon les deux moitiés repartent en aveugle (incident du 03/08/2026)."""

    def setUp(self):
        self.contrat = json.loads(CONTRAT.read_text(encoding='utf-8'))
        self.exemple = self.contrat['exemple']['couverture_batterie']

    def test_endpoint_et_exemple_presents(self):
        self.assertEqual(self.contrat['endpoint'],
                         'GET /api/django/public/proposal/<token>/data/')
        self.assertIn('pourquoi', self.contrat)
        self.assertIn('couverture_batterie', self.contrat['exemple'])

    def test_cles_de_premier_niveau_identiques_au_moteur(self):
        # 04/12/2026 — `capacite_nominale_pack_kwh` (affichage client) n'est émise
        # que si la banque du devis la porte : l'exemple du contrat la montre.
        nominal = {'capacite_nominale_pack_kwh': 5.12}
        self.assertEqual(set(_bloc(puissances_par_pack=nominal)), set(self.exemple))
        self.assertNotIn('capacite_nominale_pack_kwh', _bloc())

    def test_cles_d_un_cran_identiques_au_moteur(self):
        self.assertEqual(set(_bloc()['pas'][0]), set(self.exemple['pas'][0]))

    def test_cles_des_bandes_horaires_identiques_au_moteur(self):
        moteur = _bloc()['pas'][1]['jours_types']['7']
        contrat = self.exemple['pas'][1]['jours_types']['7']
        self.assertEqual(set(moteur), set(contrat))
        self.assertEqual(len(contrat['direct_kwh']), 24)

    def test_cles_de_l_autonomie_identiques_au_moteur(self):
        self.assertEqual(set(_bloc()['autonomie_complete']),
                         set(self.exemple['autonomie_complete']))

    def test_la_variante_garde_la_meme_forme(self):
        """Un ``exemple_*`` décrit un autre ÉTAT du serveur, jamais une autre
        FORME (README du dossier)."""
        variante = (self.contrat['exemple_autonomie_atteignable']
                    ['couverture_batterie'])
        self.assertEqual(set(variante), set(self.exemple))
        self.assertEqual(set(variante['autonomie_complete']),
                         set(self.exemple['autonomie_complete']))

    def test_l_exemple_raconte_la_meme_histoire_que_le_moteur(self):
        """L'exemple n'est pas décoratif : il a été produit par le MÊME
        algorithme. Ses invariants sont donc ceux du moteur — bandes positives,
        consommation identique d'un cran à l'autre (seule sa RÉPARTITION
        bouge), couverture croissante avec le nombre de batteries."""
        couvertures = [p['couverture_pct'] for p in self.exemple['pas']]
        self.assertEqual(couvertures, sorted(couvertures))
        totaux_par_mois = {}
        for pas in self.exemple['pas']:
            for mois, courbes in pas['jours_types'].items():
                for bande in ('direct_kwh', 'batterie_kwh', 'reseau_kwh'):
                    self.assertEqual(len(courbes[bande]), 24)
                    self.assertTrue(all(v >= 0 for v in courbes[bande]))
                total = sum(courbes['direct_kwh']) + sum(
                    courbes['batterie_kwh']) + sum(courbes['reseau_kwh'])
                totaux_par_mois.setdefault(mois, []).append(total)
        for totaux in totaux_par_mois.values():
            for total in totaux[1:]:
                self.assertAlmostEqual(total, totaux[0], places=2)

    def test_aucun_prix_dans_le_contrat(self):
        exemple_json = json.dumps(self.contrat['exemple']).lower()
        for interdit in ('prix', 'ttc', 'marge', 'achat'):
            self.assertNotIn(interdit, exemple_json)


# ═══════════════════════════════════════════════════════════════════════════
# 5. Bout en bout — vrai pipeline (build_quote_data → proposal_data)
# ═══════════════════════════════════════════════════════════════════════════

class _PayloadBase(TestCase):
    """Fixture calquée sur ``test_payload_paliers_batterie._PayloadBase``."""

    LIGNES = (
        ('Panneau Canadien Solar 710W', '14', '1166.67'),
        ('Onduleur réseau Huawei 10kW Monophasé', '1', '15000.00'),
        ('Onduleur hybride Deye 10kW Monophasé', '1', '23333.33'),
        ('Batterie Dyness 5 kWh', '2', '12500.00'),
    )

    def _company(self, slug):
        from authentication.models import Company
        company = Company.objects.get_or_create(
            slug=slug, defaults={'nom': slug})[0]
        User.objects.get_or_create(
            username=f'{slug}-user',
            defaults={'password': 'x', 'company': company})
        return company

    def _devis(self, slug, *, avec_batterie=True, mode='residentiel',
               scenario='Les deux (Sans + Avec)', ville='Casablanca'):
        company = self._company(slug)
        client_obj = Client.objects.get_or_create(
            company=company, nom=f'Client {slug}', defaults={})[0]
        lead = Lead.objects.create(
            company=company, nom='Lead', prenom=slug,
            telephone='+212600000000', ville=ville,
            facture_hiver=1800, ete_differente=False)
        etude_params = {'scenario': scenario} if scenario else {}
        devis = Devis.objects.create(
            company=company, reference=f'DEV-{slug.upper()}-01',
            client=client_obj, lead=lead, statut='envoye',
            taux_tva=Decimal('20'), mode_installation=mode,
            etude_params=etude_params)
        lignes = list(self.LIGNES)
        if not avec_batterie:
            lignes = lignes[:2]
        for nom, qte, pu in lignes:
            produit = Produit.objects.create(
                company=company, nom=nom, prix_vente=pu, quantite_stock=50)
            LigneDevis.objects.create(
                devis=devis, produit=produit, designation=nom,
                quantite=Decimal(qte), prix_unitaire=Decimal(pu),
                remise=Decimal('0'))
        # LE BLOC HORAIRE EST LA SEULE SOURCE DE ``kwc`` CÔTÉ VUE PUBLIQUE.
        # ``public_views._profil_horaire_pour_devis`` lit la puissance dans
        # ``etude_params['etude_horaire']['kwc']`` — JAMAIS ailleurs. Sans ce
        # bloc, ``kwc`` est None et TOUT ce qui en dépend est omis par
        # construction : ``couverture_batterie``, mais aussi ``jours_types``
        # et ``estimation_conso`` (règle Z2 — on n'invente pas une
        # puissance). Ce fixture n'en posait aucun : les gardes « clé
        # absente » passaient donc pour la MAUVAISE raison, et les épingles
        # « le bloc est servi » ne pouvaient pas passer du tout.
        #
        # On appelle le POSEUR DE PRODUCTION (jamais un bloc écrit à la main
        # à côté des lignes qu'il est censé décrire) : mêmes chemins, mêmes
        # entrées, même table de référence PVGIS pour Casablanca (aucun
        # réseau) — exactement le patron du fixture voisin déjà vert
        # ``test_cj2b_economies_publiques.LBackQuatreClesPubliquesTests``.
        rafraichir_etude_horaire_devis(devis)
        return devis

    def _payload(self, devis, **share_link_kwargs):
        link = ShareLink.objects.create(
            company=devis.company, devis=devis, **share_link_kwargs)
        resp = APIClient().get(
            f'/api/django/public/proposal/{link.token}/data/')
        self.assertEqual(resp.status_code, 200)
        return resp.json()


class GardesPayloadTests(_PayloadBase):

    def test_non_residentiel_aucune_cle(self):
        """Même discriminant que ``paliers_batterie`` — un devis
        industriel/agricole n'a pas ce curseur de batterie domestique."""
        bloc = _couverture_batterie_publique(
            None, {'avec_ok': True}, False, None)
        self.assertIsNone(bloc)

    def test_avec_ok_faux_aucune_cle(self):
        bloc = _couverture_batterie_publique(
            None, {'avec_ok': False}, True, None)
        self.assertIsNone(bloc)

    def test_devis_sans_ligne_batterie_aucune_cle(self):
        """Sans ligne batterie, la capacité utile d'un pack est inconnue :
        la clé est absente du payload (jamais un module inventé)."""
        devis = self._devis('cb-sansbat', avec_batterie=False, scenario=None)
        self.assertNotIn('couverture_batterie', self._payload(devis))

    def test_section_jour_type_decochee_aucune_cle(self):
        """L-SECT — le curseur VIT dans le graphe « Journée type & courbes » :
        décocher cette section doit retirer les DEUX ensemble, jamais laisser
        un curseur orphelin (ou, pire, une couverture servie pour un graphe
        qui n'est pas là)."""
        devis = self._devis('cb-section')
        payload = self._payload(devis, sections={'jour_type': False})
        self.assertNotIn('couverture_batterie', payload)
        self.assertNotIn('courbes_journalieres', payload)
        # Le reste de la page part normalement.
        self.assertIn('quote', payload)

    def test_section_jour_type_cochee_les_deux_partent(self):
        payload = self._payload(self._devis('cb-section-on'),
                                sections={'jour_type': True})
        self.assertIn('couverture_batterie', payload)
        self.assertIn('courbes_journalieres', payload)

    def test_une_erreur_moteur_ne_fait_pas_tomber_la_page(self):
        from unittest import mock
        devis = self._devis('cb-boom')
        with mock.patch(
                'apps.ventes.horaire.public.couverture_batterie_publique',
                side_effect=RuntimeError('boom')):
            payload = self._payload(devis)
        self.assertNotIn('couverture_batterie', payload)
        self.assertIn('quote', payload)


class ServiPayloadTests(_PayloadBase):

    def test_residentiel_avec_batterie_sert_le_bloc(self):
        payload = self._payload(self._devis('cb-servi'))
        self.assertIn('couverture_batterie', payload)
        bloc = payload['couverture_batterie']
        self.assertGreaterEqual(len(bloc['pas']), 2)
        self.assertEqual(bloc['pas'][0]['nb_packs'], 0)
        self.assertIn('autonomie_complete', bloc)

    def test_le_pack_servi_est_celui_du_devis_pas_du_catalogue(self):
        """Le devis porte DEUX packs de 5 kWh : la capacité par pack servie
        vaut 5 kWh, jamais la capacité totale ni un module du catalogue."""
        bloc = self._payload(self._devis('cb-pack'))['couverture_batterie']
        self.assertAlmostEqual(bloc['capacite_utile_pack_kwh'], 5.0, places=2)

    def test_standard_et_confiance_servent_le_meme_bloc(self):
        devis = self._devis('cb-niveau')
        standard = self._payload(devis, niveau=ShareLink.NIVEAU_STANDARD)
        confiance = self._payload(devis, niveau=ShareLink.NIVEAU_CONFIANCE)
        self.assertIn('couverture_batterie', standard)
        self.assertEqual(standard['couverture_batterie'],
                         confiance['couverture_batterie'])

    def test_aucun_prix_ni_marge_dans_le_bloc_servi(self):
        bloc = self._payload(self._devis('cb-rule4'))['couverture_batterie']
        blob = json.dumps(bloc).lower()
        for interdit in ('prix', 'ttc', 'marge', 'achat', 'mad'):
            self.assertNotIn(interdit, blob)

    def test_aucune_regression_des_cles_voisines(self):
        payload = self._payload(self._devis('cb-voisines'))
        for cle in ('courbes_journalieres', 'dimensionnement_options',
                    'variantes_servables'):
            self.assertIn(cle, payload)


# ═══════════════════════════════════════════════════════════════════════════
# 6. QJR14 — un chiffre publié DÉCRIT CE DEVIS (audit L3 du 29/08/2026)
# ═══════════════════════════════════════════════════════════════════════════

class GardeChiffresDecrivantCeDevisTests(_PayloadBase):
    """``batterie_regime.remplissage_moyen_pct`` et
    ``tranche_tarifaire.residuel_kwh_mois`` étaient publiés SANS GARDE.

    Le premier vient de ``recommandation_avec`` — la batterie que le moteur
    CONSEILLE — et le second de ``meilleure_falaise`` — une combinaison champ +
    stockage que le balayage a seulement TROUVÉE. Un devis qui vend une AUTRE
    capacité, ou AUCUNE batterie, recevait quand même ces deux chiffres : ils
    décrivaient une installation que le client n'achète pas.

    Règle fondateur « zéro chiffre inventé » : publié seulement si le contexte
    identifiant du bloc égale la configuration vendue — panneaux ET capacité,
    pour les DEUX chiffres depuis QJR233 (31/08/2026) : le remplissage se
    contentait de la capacité alors qu'il est une grandeur PAR NOMBRE DE
    PANNEAUX, une règle plus laxiste que celle que le PDF applique au même
    concept. Sinon la clé est **ABSENTE** — jamais zéro, jamais un repli.

    Chaque bloc porte donc ses trois clés identifiantes (``panneaux``, ``kwc``,
    ``batterie_kwh``), exactement comme les LIGNES du balayage dont le moteur
    les tire (``dimensionnement.choisir_recommandation_avec`` rend une ligne du
    tableau) : un bloc sans ``panneaux`` est illisible, donc non publiable.

    Le devis de référence (``_PayloadBase.LIGNES``) vend 14 panneaux et
    2 × « Batterie Dyness 5 kWh » ⇒ 10 kWh de capacité utile.
    """

    PANNEAUX_VENDUS = 14
    CAPACITE_VENDUE = 10.0
    REMPLISSAGE_MOYEN = 0.734          # ⇒ 73,4 %
    RESIDUEL_KWH_MOIS = 412.3

    FALAISE = {
        'cible_kwh_mois': 500.0,
        'tranche_actuelle': {'rang': 5, 'libelle': 'Tranche 5'},
        'tranche_visee': {'rang': 4, 'libelle': 'Tranche 4'},
    }

    def _poser_dimensionnement(self, devis, *, reco_batterie_kwh,
                               falaise_panneaux, falaise_batterie_kwh,
                               reco_panneaux=None):
        """Écrit un bloc ``dimensionnement`` DÉTERMINISTE sur le devis.

        Même patron que ``test_t4_payload_public_helpers`` : ce sont les
        entrées d'un cas de test, jamais un chiffre client. Le moteur réel
        n'est pas lancé ici — c'est la GARDE de publication qu'on épingle, pas
        le balayage.

        ``reco_panneaux`` vaut par défaut le champ VENDU : c'est le cas normal
        (la recommandation décrit ce devis), et depuis QJR233 le bloc doit
        porter ce compte pour que le remplissage soit publiable."""
        devis.refresh_from_db()
        params = dict(devis.etude_params or {})
        params['dimensionnement'] = {
            'falaise': dict(self.FALAISE),
            'meilleure_falaise': {
                'panneaux': falaise_panneaux,
                'kwc': 9.94,
                'batterie_kwh': falaise_batterie_kwh,
                'residuel_kwh_mois': self.RESIDUEL_KWH_MOIS,
            },
            'recommandation_avec': {
                'panneaux': (self.PANNEAUX_VENDUS if reco_panneaux is None
                             else reco_panneaux),
                'batterie_kwh': reco_batterie_kwh,
                'remplissage': {'moyen': self.REMPLISSAGE_MOYEN},
            },
        }
        devis.etude_params = params
        devis.save(update_fields=['etude_params'])
        return devis

    # ── CAS 1 — la recommandation DÉCRIT le devis : les deux chiffres partent ─
    def test_capacite_egale_les_deux_chiffres_sont_publies(self):
        devis = self._devis('qjr14-egal')
        self._poser_dimensionnement(
            devis, reco_batterie_kwh=self.CAPACITE_VENDUE,
            falaise_panneaux=self.PANNEAUX_VENDUS,
            falaise_batterie_kwh=self.CAPACITE_VENDUE)

        payload = self._payload(devis)
        self.assertEqual(payload['batterie_regime']['remplissage_moyen_pct'],
                         73.4)
        self.assertEqual(payload['tranche_tarifaire']['residuel_kwh_mois'],
                         self.RESIDUEL_KWH_MOIS)

    # ── CAS 2 — une AUTRE capacité : les deux clés disparaissent ─────────────
    def test_capacite_differente_les_deux_cles_sont_absentes(self):
        """Le moteur conseille 15 kWh, le devis en vend 10 : ni le taux de
        remplissage ni le résiduel ne décrivent ce devis."""
        devis = self._devis('qjr14-different')
        self._poser_dimensionnement(
            devis, reco_batterie_kwh=15.0,
            falaise_panneaux=self.PANNEAUX_VENDUS,
            falaise_batterie_kwh=15.0)

        payload = self._payload(devis)
        self.assertNotIn('remplissage_moyen_pct',
                         payload.get('batterie_regime') or {})
        tranche = payload['tranche_tarifaire']
        self.assertNotIn('residuel_kwh_mois', tranche)
        # …et JAMAIS remplacé par un zéro : le reste du pitch tient debout.
        self.assertEqual(tranche['cible_kwh_mois'], 500.0)
        self.assertEqual(tranche['tranche_visee']['libelle'], 'Tranche 4')

    # ── CAS 3 — AUCUNE batterie vendue : les deux clés disparaissent ─────────
    def test_devis_sans_batterie_les_deux_cles_sont_absentes(self):
        """Il n'existait AUCUNE garde de présence de batterie : un devis sans
        stockage publiait le remplissage d'une banque qu'il ne vend pas."""
        devis = self._devis('qjr14-sansbat', avec_batterie=False,
                            scenario=None)
        self._poser_dimensionnement(
            devis, reco_batterie_kwh=self.CAPACITE_VENDUE,
            falaise_panneaux=self.PANNEAUX_VENDUS,
            falaise_batterie_kwh=self.CAPACITE_VENDUE)

        payload = self._payload(devis)
        self.assertNotIn('remplissage_moyen_pct',
                         payload.get('batterie_regime') or {})
        self.assertNotIn('residuel_kwh_mois', payload['tranche_tarifaire'])

    # ── Le résiduel a SA garde propre : panneaux ET capacité ────────────────
    def test_falaise_sur_un_autre_champ_pv_perd_son_residuel(self):
        """La capacité concorde mais la falaise a été trouvée sur 20 panneaux
        (le devis en vend 14) : le résiduel décrit un autre champ, il part —
        le remplissage, lui, reste légitime."""
        devis = self._devis('qjr14-champ')
        self._poser_dimensionnement(
            devis, reco_batterie_kwh=self.CAPACITE_VENDUE,
            falaise_panneaux=20,
            falaise_batterie_kwh=self.CAPACITE_VENDUE)

        payload = self._payload(devis)
        self.assertEqual(payload['batterie_regime']['remplissage_moyen_pct'],
                         73.4)
        self.assertNotIn('residuel_kwh_mois', payload['tranche_tarifaire'])

    def test_falaise_sur_une_autre_banque_perd_son_residuel(self):
        devis = self._devis('qjr14-banque')
        self._poser_dimensionnement(
            devis, reco_batterie_kwh=self.CAPACITE_VENDUE,
            falaise_panneaux=self.PANNEAUX_VENDUS,
            falaise_batterie_kwh=20.0)

        payload = self._payload(devis)
        self.assertNotIn('residuel_kwh_mois', payload['tranche_tarifaire'])

    # ── Les prédicats eux-mêmes ────────────────────────────────────────────
    def test_les_predicats_lisent_la_configuration_reellement_vendue(self):
        from apps.ventes.public.payload_batterie import (
            _capacite_batterie_vendue,
            _panneaux_vendus,
            _remplissage_batterie_publiable,
            _residuel_falaise_publiable,
        )
        devis = self._devis('qjr14-predicats')
        self.assertAlmostEqual(_capacite_batterie_vendue(devis),
                               self.CAPACITE_VENDUE, places=2)
        self.assertEqual(_panneaux_vendus(devis), self.PANNEAUX_VENDUS)

        # Un dimensionnement absent / malformé ne publie rien et ne lève pas.
        for dim in (None, {}, 'oops', {'recommandation_avec': None},
                    {'meilleure_falaise': 'oops'}):
            with self.subTest(dim=dim):
                self.assertFalse(_remplissage_batterie_publiable(dim, devis))
                self.assertFalse(_residuel_falaise_publiable(dim, devis))

    def test_ecart_de_capacite_sous_la_tolerance_reste_publiable(self):
        """MÊME tolérance que le marquage « retenu » des paliers (0,05 kWh) :
        un arrondi amont ne doit pas faire disparaître un chiffre juste."""
        from apps.ventes.public.payload_batterie import _remplissage_batterie_publiable
        devis = self._devis('qjr14-tolerance')
        dim = {'recommandation_avec': {'panneaux': self.PANNEAUX_VENDUS,
                                       'batterie_kwh': 10.02,
                                       'remplissage': {'moyen': 0.5}}}
        self.assertTrue(_remplissage_batterie_publiable(dim, devis))
        dim['recommandation_avec']['batterie_kwh'] = 10.5
        self.assertFalse(_remplissage_batterie_publiable(dim, devis))
