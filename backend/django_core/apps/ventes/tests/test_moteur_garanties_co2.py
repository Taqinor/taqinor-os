"""M6/M8 — le renderer RÉSIDENTIEL n'invente aucun chiffre (audit du 19/08/2026).

RÈGLE : valeur inconnue ⇒ ``None`` + omission, JAMAIS un forfait.

Comme ``test_moteur_zero_invention`` (moteur legacy), chaque test épingle le
HTML RÉELLEMENT RENDU par le renderer résidentiel redessiné
(``residential.render.build_html``), pas la fonction qui le calcule — c'est le
trou par lequel « 87,4 % » et « 21 kg/arbre » codés en dur sont passés :
tout le monde interrogeait des fonctions, personne ne regardait le document.
Aucune BD, aucun WeasyPrint : ``SimpleTestCase``, rendu HTML pur.

M6 — la carte « Performance garantie » (page 2, ``options.py``) et la bande
« Nos garanties » (page 3, ``trust.py``) doivent toujours porter la MÊME
durée : les deux lisent ``theme.warranties_for(d)``, dérivée de la
composition réelle du devis, jamais un littéral recopié.

CO2SRC (2026-08-26, remplace M8) — le SEUL chiffre d'impact encore imprimé sur
un document client est la tonne ANNUELLE (production réelle du devis ×
``constants.CO2_T_PAR_MWH``). L'équivalence en arbres (22 kg/arbre/an) et le
cumul 25 ans (× 23,5) quittent tout rendu client : aucune source ne les porte.
"""

import datetime
import re

from django.test import SimpleTestCase

from apps.ventes.quote_engine.residential import renderer, render, theme
from apps.ventes.tests import _moteur_fixtures as F


def _ligne(designation, marque="", garantie_mois=None,
           garantie_production_mois=None, quantite=1, prix_unit_ht=100.0,
           taux_tva=20):
    """Ligne d'équipement minimale pour le renderer résidentiel (page 2)."""
    return {"designation": designation, "marque": marque,
            "quantite": quantite, "prix_unit_ht": prix_unit_ht,
            "taux_tva": taux_tva, "garantie_mois": garantie_mois,
            "garantie_production_mois": garantie_production_mois}


# ── Fixtures composition ──────────────────────────────────────────────────
_TABLEAU = _ligne("Tableau De Protection AC/DC", prix_unit_ht=1250)
_STRUCT = _ligne("Structure de fixation aluminium", quantite=8, prix_unit_ht=250)
_INSTALL = _ligne("Installation", prix_unit_ht=4000)


def _html_longi():
    """Même devis que l'échantillon par défaut, panneau LONGI (30 ans produit
    ET performance — mais 88,9 %, jamais tracé dans ce moteur) à la place de
    Canadian Solar, onduleurs SANS donnée produit."""
    base = F.donnees_residentiel()
    longi = _ligne("Panneau Longi 585W", marque="Longi", garantie_mois=144,
                   garantie_production_mois=360, quantite=8,
                   prix_unit_ht=1200, taux_tva=10)
    ond = _ligne("Onduleur réseau Huawei 5kW Monophasé", marque="Huawei",
                 prix_unit_ht=11667)
    ond_h = _ligne("Onduleur hybride Deye 5kW Monophasé", marque="Deye",
                   prix_unit_ht=16667)
    bat = _ligne("Batterie Lithium Dyness 5,12 kWh", marque="Dyness",
                 prix_unit_ht=13333)
    base["sans_items"] = [longi, ond, _TABLEAU, _STRUCT, _INSTALL]
    base["avec_items"] = [longi, ond_h, bat, _TABLEAU, _STRUCT, _INSTALL]
    return render.build_html(renderer._augment(base))


_STAT_CARD_RE = re.compile(
    r'Performance garantie</span>\s*<span class="p2-stat-v">([^<]+)</span>')
_BANDE_PERF_RE = re.compile(r'<b>(\d+) ans</b> — Performance')


class M6GarantiesResidentiellesTests(SimpleTestCase):
    """M6 — la carte-stat page 2 et la bande page 3 dérivent de la
    composition réelle (theme.warranties_for), jamais d'un littéral."""

    def test_le_devis_par_defaut_canadian_solar_garde_87_4(self):
        html = F.html_residentiel()
        self.assertIn("87,4", html)

    def test_carte_et_bande_donnent_la_meme_duree_sur_le_devis_par_defaut(self):
        html = F.html_residentiel()
        carte = _STAT_CARD_RE.search(html)
        bande = _BANDE_PERF_RE.search(html)
        self.assertIsNotNone(carte, "carte-stat « Performance garantie » absente")
        self.assertIsNotNone(bande, "entrée Performance absente de la bande")
        self.assertEqual(carte.group(1).strip(), f"{bande.group(1)} ans")

    def test_panneau_longi_le_pourcentage_canadian_solar_ne_sort_plus(self):
        # Longi est lui aussi garanti 30 ans — mais à 88,9 %, jamais tracé
        # dans ce moteur : le chiffre Canadian Solar ne doit plus fuiter.
        self.assertNotIn("87,4", _html_longi())

    def test_devis_longi_carte_et_bande_restent_coherentes_entre_elles(self):
        html = _html_longi()
        carte = _STAT_CARD_RE.search(html)
        bande = _BANDE_PERF_RE.search(html)
        self.assertIsNotNone(carte)
        self.assertIsNotNone(bande)
        self.assertEqual(carte.group(1).strip(), f"{bande.group(1)} ans")
        # La vraie donnée saisie (30 ans, garantie_production_mois=360) reste
        # affichée — seul le pourcentage inventé disparaît.
        self.assertEqual(bande.group(1), "30")

    def test_onduleur_sans_donnee_produit_est_omis(self):
        # « 10 ans » est documenté pour Huawei ET Deye à la fois (voir
        # theme._WARRANTY_FALLBACK) : aucune marque n'est LE produit par
        # défaut, donc plus aucun repli — sans donnée saisie, omission.
        html = _html_longi()
        self.assertNotIn("— Onduleur", html)

    def test_onduleur_avec_donnee_produit_reste_affiche(self):
        base = F.donnees_residentiel()
        pan = _ligne("Panneau X 585W", quantite=8, prix_unit_ht=1200,
                     taux_tva=10)
        ond = _ligne("Onduleur réseau 10kW", garantie_mois=96,
                     prix_unit_ht=11667)
        base["sans_items"] = [pan, ond, _TABLEAU, _STRUCT, _INSTALL]
        base["avec_items"] = [pan, ond, _TABLEAU, _STRUCT, _INSTALL]
        html = render.build_html(renderer._augment(base))
        self.assertIn("8 ans</b> — Onduleur", html)

    @staticmethod
    def _mono_donnees(**drapeaux):
        """Lot 22 (défaut QF6) — devis à deux options (onduleur réseau 10 ans,
        hybride 5 ans) rétréci par le builder à la seule option « avec
        batterie » : ``sans_items`` garde le panier non imprimé."""
        base = F.donnees_residentiel()
        pan = _ligne("Panneau X 585W", quantite=8, taux_tva=10)
        ond = _ligne("Onduleur réseau 10kW", garantie_mois=120)
        ond_h = _ligne("Onduleur hybride 5kW", garantie_mois=60)
        bat = _ligne("Batterie Lithium 5 kWh")
        base["sans_items"] = [pan, ond, _TABLEAU, _STRUCT, _INSTALL]
        base["avec_items"] = [pan, ond_h, bat, _TABLEAU, _STRUCT, _INSTALL]
        base.update(scenario="Avec batterie", deux_options=False,
                    sans_ok=False, avec_ok=True, **drapeaux)
        return base

    def _mono_avec_batterie(self, **drapeaux):
        return render.build_html(renderer._augment(self._mono_donnees(**drapeaux)))

    def test_document_mono_lit_la_garantie_de_l_onduleur_rendu(self):
        # Lot 22 : jamais l'onduleur de l'option que le document n'imprime pas.
        html = self._mono_avec_batterie(**{theme.CLE_OPTION_RENDUE: True})
        self.assertIn("5 ans</b> — Onduleur", html)
        self.assertNotIn("10 ans</b> — Onduleur", html)

    def test_acal2063_artefact_deux_onduleurs_dans_la_meme_option_garde_son_omission(self):
        """ACAL2063 : deux onduleurs non optionnels dans la même option : aucune ligne Onduleur, drapeau fermé."""
        base = self._mono_donnees()
        pan = _ligne("Panneau X 585W", quantite=8, taux_tva=10)
        ond = _ligne("Onduleur réseau 10kW", garantie_mois=120)
        ond_h = _ligne("Onduleur hybride 5kW", garantie_mois=60)
        panier = [pan, ond, ond_h, _TABLEAU, _STRUCT, _INSTALL]
        base.update(sans_items=list(panier), avec_items=list(panier), sans_ok=True, avec_ok=True)
        ouvert = dict(base, **{theme.CLE_OPTION_RENDUE: True})
        html = render.build_html(renderer._augment(ouvert))
        self.assertNotIn("— Onduleur", html)
        self.assertNotIn("ans</b> — Onduleur", html)
        self.assertEqual(theme.drapeau_garanties_option_rendue(base, False), {})

    def test_niveaux_1_et_2_mono_lisent_l_onduleur_rendu(self):
        # Lot 22 : aux règles d'origine (niveau 1) et d'avant le 27/10 (niveau
        # 2), la bande lisait le PREMIER onduleur de l'union (« sans »).
        for niveau in ("regles_calcul_origine", "regles_avant_2710"):
            with self.subTest(niveau=niveau):
                html = self._mono_avec_batterie(**{niveau: True, theme.CLE_OPTION_RENDUE: True})
                self.assertIn("5 ans</b> — Onduleur", html)
                self.assertNotIn("10 ans</b> — Onduleur", html)
                self.assertIn("10 ans</b> — Onduleur", self._mono_avec_batterie(**{niveau: True}))

    def test_document_mono_signe_avant_le_retrait_garde_son_rendu(self):
        # D-ACAL-194 : signé électroniquement avant le retrait, aucun drapeau
        # (empreinte inchangée) et l'union lue ; sinon le drapeau OUVERT.
        base = self._mono_donnees()
        self.assertEqual(theme.drapeau_garanties_option_rendue(base, True), {})
        self.assertEqual(theme.drapeau_garanties_option_rendue(base, False),
                         {theme.CLE_OPTION_RENDUE: True})
        self.assertEqual(theme.drapeau_garanties_option_rendue(dict(base, deux_options=True), False), {})
        self.assertNotIn("— Onduleur", self._mono_avec_batterie())

    def test_acal2063_artefact_deux_onduleurs_garde_son_omission_voulue(self):
        # ACAL2063 — les deux options restent servables (``avec_ok == sans_ok``) : deux onduleurs,
        # une garantie par option (10 ans / 5 ans). Aucune option « rendue » ne se désigne : la
        # bande garde l'union et OMET la ligne Onduleur (jamais l'une des deux durées), et le
        # drapeau de rendu n'est pas posé (l'empreinte du PDF ne bouge pas).
        base = self._mono_donnees()
        base.update(sans_ok=True, avec_ok=True)
        self.assertEqual(theme._lignes_option_rendue(base), [])
        self.assertEqual(theme.drapeau_garanties_option_rendue(base, False), {})
        html = render.build_html(renderer._augment(dict(base, **{theme.CLE_OPTION_RENDUE: True})))
        self.assertNotIn("— Onduleur", html)

    def test_acal2063_une_ligne_par_option_duree_de_sa_fiche_y_compris_devis_envoye(self):
        """ACAL2063 (D-ACAL-236, D-ACAL-181) — deux options, onduleur réseau 120 mois et hybride 60 mois :
        « 10 ans — Onduleur (option 1) » et « 5 ans — Onduleur (option 2) », aussi sur un devis ENVOYÉ
        (données passées par ``_avec_regles_pose_reelle``) ; une option dont la fiche ne porte aucune durée
        est omise, jamais la durée de l'autre ; rangé à « Avec batterie » seul et envoyé : « 5 ans — Onduleur »."""
        from types import SimpleNamespace

        from apps.ventes.quote_engine.builder import _avec_regles_pose_reelle
        envoye = SimpleNamespace(statut='envoye', date_envoi=datetime.datetime(2026, 12, 1, 9, 0),
                                 mode_installation='residentiel')
        deux = self._mono_donnees()
        deux.update(scenario="Les deux", deux_options=True, sans_ok=True, avec_ok=True)

        def rendu(donnees):
            return render.build_html(renderer._augment(_avec_regles_pose_reelle(dict(donnees), False, envoye)))

        for html in (render.build_html(renderer._augment(dict(deux))), rendu(deux)):
            self.assertIn("10 ans</b> — Onduleur (option 1)", html)
            self.assertIn("5 ans</b> — Onduleur (option 2)", html)
            self.assertEqual(len(re.findall(r"ans</b> — Onduleur", html)), 2)
        sans_duree = dict(deux, avec_items=[dict(r, garantie_mois=None) if "hybride" in r["designation"] else r
                                            for r in deux["avec_items"]])
        html = rendu(sans_duree)
        self.assertIn("10 ans</b> — Onduleur (option 1)", html)
        self.assertNotIn("Onduleur (option 2)", html)
        self.assertEqual(len(re.findall(r"ans</b> — Onduleur", html)), 1)
        mono = rendu(self._mono_donnees())
        self.assertIn("5 ans</b> — Onduleur", mono)
        self.assertNotIn("10 ans</b> — Onduleur", mono)
        self.assertNotIn("Onduleur (option", mono)

    def test_document_mono_sans_batterie_n_imprime_aucune_garantie_batterie(self):
        # Lot 22 (critique 0612, n. 3) : rétréci à « sans batterie », le
        # document n'imprime jamais la garantie de la batterie du panier non
        # rendu ; sans drapeau (signé avant le retrait), l'union d'avant.
        base = self._mono_donnees()
        base["avec_items"] = [dict(r, garantie_mois=120) if "Batterie" in r.get("designation", "") else r
                              for r in base["avec_items"]]
        base.update(scenario="Sans batterie", sans_ok=True, avec_ok=False)
        self.assertEqual(theme.drapeau_garanties_option_rendue(base, False), {theme.CLE_OPTION_RENDUE: True})
        ouvert = render.build_html(renderer._augment(dict(base, **{theme.CLE_OPTION_RENDUE: True})))
        self.assertNotIn("— Batterie", ouvert)
        self.assertIn("10 ans</b> — Onduleur", ouvert)
        self.assertIn("10 ans</b> — Batterie", render.build_html(renderer._augment(base)))

    def test_drapeau_garanties_option_rendue_deplace_l_empreinte_du_pdf(self):
        # Lot 22 (critique 0612, n. 4) : le drapeau passe par le mécanisme des
        # drapeaux de rendu (``rib_devis_final.drapeaux_rendu``, appelé par
        # ``builder._avec_regles_pose_reelle``) : l'empreinte des données bouge,
        # ``cle_pdf_a_jour`` re-rend ; signé électroniquement avant le retrait,
        # charge utile et empreinte inchangées (``signed_pdf_key`` jamais re-rendu).
        from types import SimpleNamespace
        from unittest import mock

        from apps.ventes.quote_engine.builder import _avec_regles_pose_reelle, empreinte_donnees_pdf
        brouillon = SimpleNamespace(statut='brouillon', date_envoi=None, mode_installation='residentiel')
        base = self._mono_donnees()
        ouvert = _avec_regles_pose_reelle(dict(base), False, brouillon)
        self.assertIs(ouvert.get(theme.CLE_OPTION_RENDUE), True)
        self.assertNotEqual(empreinte_donnees_pdf(ouvert), empreinte_donnees_pdf(
            {k: v for k, v in ouvert.items() if k != theme.CLE_OPTION_RENDUE}))
        # ACAL2063 (D-ACAL-181) — un devis déjà ENVOYÉ prend la ligne à sa prochaine régénération.
        envoye = SimpleNamespace(statut='envoye', date_envoi=datetime.datetime(2026, 12, 1, 9, 0),
                                 mode_installation='residentiel')
        self.assertIs(_avec_regles_pose_reelle(dict(base), False, envoye).get(theme.CLE_OPTION_RENDUE), True)
        with mock.patch('apps.ventes.domain.regles_calcul.signe_avant_retrait_reel', return_value=True):
            signe = _avec_regles_pose_reelle(dict(base), False, brouillon)
        self.assertNotIn(theme.CLE_OPTION_RENDUE, signe)
        # Bande identique sur l'union et l'option rendue (deux options) : aucune clé.
        self.assertNotIn(theme.CLE_OPTION_RENDUE,
                         _avec_regles_pose_reelle(dict(base, deux_options=True), False, brouillon))

    def test_document_mono_lit_la_garantie_des_panneaux_rendus(self):
        # Lot 22 (critique 0612, n. 3) : panneaux (et performance) de l'option
        # RENDUE, jamais le premier panneau de l'union.
        base = self._mono_donnees()
        base["sans_items"] = [dict(r, garantie_mois=144) if "Panneau" in r.get("designation", "") else r
                              for r in base["sans_items"]]
        base["avec_items"] = [dict(r, garantie_mois=300) if "Panneau" in r.get("designation", "") else r
                              for r in base["avec_items"]]
        ouvert = render.build_html(renderer._augment(dict(base, **{theme.CLE_OPTION_RENDUE: True})))
        self.assertIn("25 ans</b> — Panneaux", ouvert)
        self.assertNotIn("12 ans</b> — Panneaux", ouvert)
        self.assertIn("12 ans</b> — Panneaux", render.build_html(renderer._augment(base)))

    def test_panneau_sans_aucune_donnee_omet_carte_et_entree_performance(self):
        base = F.donnees_residentiel()
        pan = _ligne("Panneau X 585W", quantite=8, prix_unit_ht=1200,
                     taux_tva=10)
        ond = _ligne("Onduleur réseau 10kW", prix_unit_ht=11667)
        base["sans_items"] = [pan, ond, _TABLEAU, _STRUCT, _INSTALL]
        base["avec_items"] = [pan, ond, _TABLEAU, _STRUCT, _INSTALL]
        html = render.build_html(renderer._augment(base))
        self.assertNotIn("Performance garantie", html)
        self.assertNotIn("— Performance", html)
        self.assertNotIn("87,4", html)


class M8ImpactCo2ArbresTests(SimpleTestCase):
    """CO2SRC (règle « chiffres vérifiés », 2026-08-26) — remplace la garde M8.

    M8 vérifiait que le nombre d'arbres dérivait bien de 22 et non de 21. La
    vraie question n'était pas l'arrondi : c'était la SOURCE. Deux des trois
    chiffres d'impact ne reposaient sur rien de vérifiable et QUITTENT tout
    rendu client — le PDF résidentiel (pages 1 et rentabilité), le bandeau
    agricole et le site :
      · l'équivalence en ARBRES (22 kg de CO₂/arbre/an — ordre de grandeur de
        vulgarisation, variable d'un facteur 5 selon essence/âge/climat) ;
      · le CUMUL 25 ANS (tonne annuelle × 23,5 — coefficient qu'aucun calcul
        du moteur ne produit, et qui suppose le mix électrique marocain figé
        pendant un quart de siècle).
    Ce qui RESTE, et que ces tests épinglent : la tonne ANNUELLE, dérivée
    d'une production RÉELLE du devis × constants.CO2_T_PAR_MWH.
    """

    def test_la_tonne_annuelle_derive_de_la_production_reelle(self):
        from apps.ventes.quote_engine import constants
        d = renderer._augment(F.donnees_residentiel())
        html = render.build_html(d)
        attendu = d["prod_kwh"] * constants.CO2_T_PAR_MWH / 1000.0
        attendu_txt = (f"{attendu:.1f}".replace(".", ",") if attendu < 10
                       else str(round(attendu)))
        self.assertIn("tonnes de CO<sub>2</sub></b>", html)
        self.assertIn(attendu_txt, html)

    def test_plus_aucune_equivalence_en_arbres_sur_le_document(self):
        for variante in ("deux", "plus10"):
            html = render.build_html(
                renderer._augment(F.donnees_residentiel(variante)))
            self.assertNotIn("arbres", html, variante)

    def test_plus_aucun_cumul_co2_sur_25_ans(self):
        # Le variant « plus10 » déclenche la page rentabilité dédiée
        # (options.py) qui portait les trois cartes d'impact.
        html = render.build_html(
            renderer._augment(F.donnees_residentiel("plus10")))
        self.assertIn("de CO<sub>2</sub> évitées chaque année", html)
        self.assertNotIn("évitées sur", html)
        self.assertNotIn("25 ans</span>", html)

    def test_production_nulle_aucune_mention_de_co2(self):
        # _augment refuse prod_kwh=0 (garde M2) : on l'annule APRÈS
        # augmentation, pour tester la page RÉELLEMENT rendue par cover.py.
        d = renderer._augment(F.donnees_residentiel())
        d["prod_kwh"] = 0
        html = render.build_html(d)
        self.assertNotIn("arbres", html)
        self.assertNotIn("Et pour la planète&nbsp;:", html)
