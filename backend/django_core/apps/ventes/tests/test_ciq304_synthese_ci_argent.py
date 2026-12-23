"""CIQ304 — ``synthese_ci(data)`` (2/2) : le bloc ``argent`` recopie le bloc
PUBLIC ``economie_ci`` tel quel (contrat CIQ3), sans calcul ; base HT / TTC
dite ; VAN, LCOE et sensibilités en industriel seulement (D-CIQ-10) ; un seul
payback ; sans bloc moteur, ``argent`` est ABSENT et ``omissions`` dit ce que
le client peut fournir.

Tests PURS (``SimpleTestCase``) sur les exemples du contrat partagé
``contract_samples/economie_ci.json``.
"""
import copy
import json
from pathlib import Path

from django.test import SimpleTestCase

from apps.ventes.economie_ci import (
    BASE_DEUX,
    BASE_HT,
    BASE_TTC,
    MOTIF_BASE_HT,
    MOTIF_BASE_TTC,
    economie_ci_publique,
)
from apps.ventes.quote_engine.ci.synthese import (
    MOTIF_ARGENT_BT,
    MOTIF_ARGENT_CONTRAT,
    MOTIF_ARGENT_HORAIRES,
    MOTIF_ARGENT_MT,
    synthese_ci,
)
from apps.ventes.tests.test_ciq303_synthese_ci_coeur import _data, _etude_ci

CONTRAT = json.loads(
    (Path(__file__).resolve().parents[1] / "contract_samples"
     / "economie_ci.json").read_text(encoding="utf-8"))


def _economie(nom="exemple"):
    return copy.deepcopy(CONTRAT[nom])


def _cles_recursives(valeur):
    if isinstance(valeur, dict):
        for k, v in valeur.items():
            yield k
            yield from _cles_recursives(v)
    elif isinstance(valeur, list):
        for v in valeur:
            yield from _cles_recursives(v)


class TestSyntheseCiArgent(SimpleTestCase):

    def _industriel(self, economie):
        return synthese_ci(_data(_etude_ci(), mode_installation="industriel",
                                 economie_ci=economie))

    def test_bloc_complet_recopie_au_centime_en_industriel(self):
        economie = _economie()
        s = self._industriel(economie)
        # Égal au bloc PUBLIC, clé par clé, valeur par valeur : aucun calcul.
        self.assertEqual(s["argent"], economie_ci_publique(economie))
        self.assertEqual(s["argent"]["economie_annee1"]["total_mad"],
                         economie["economie_annee1"]["total_mad"])
        self.assertEqual(s["argent"]["flux_ht"]["flux"],
                         economie["flux_ht"]["flux"])
        self.assertNotIn("vue_interne", s["argent"])
        self.assertNotIn("alertes_internes", s["argent"])
        self.assertNotIn("argent", {o["bloc"] for o in s["omissions"]})

    def test_industriel_garde_van_lcoe_et_sensibilites(self):
        s = self._industriel(_economie())
        self.assertIn("lcoe_mad_kwh", s["argent"]["indicateurs"])
        self.assertIn("van_mad", s["argent"]["indicateurs"])
        self.assertIn("sensibilites", s["argent"])

    def test_commercial_ni_van_ni_lcoe(self):
        economie = _economie()
        s = synthese_ci(_data(_etude_ci(), economie_ci=economie))
        cles = set(_cles_recursives(s["argent"]))
        for interdite in ("van_mad", "van_motif", "lcoe_mad_kwh",
                          "lcoe_actualise", "retour_actualise_ans"):
            self.assertNotIn(interdite, cles)
        # AMOT97 (D-ACI-15=a) — les sensibilités servies restent (scénario
        # prudent imprimé sur le commercial).
        self.assertEqual(s["argent"]["sensibilites"],
                         economie["sensibilites"])
        omissions = [o.get("cle") for o in s["argent"]["omissions"]]
        self.assertNotIn("van_mad", omissions)
        # Le reste est recopié tel quel.
        self.assertEqual(s["argent"]["economie_annee1"],
                         economie["economie_annee1"])
        self.assertEqual(s["argent"]["indicateurs"]["tri_pct"],
                         economie["indicateurs"]["tri_pct"])
        # L'entrée n'est jamais modifiée (fonction pure).
        self.assertEqual(economie, _economie())

    def test_base_ht_ttc_inconnue_et_motif(self):
        for base, motif in ((BASE_HT, MOTIF_BASE_HT),
                            (BASE_TTC, MOTIF_BASE_TTC)):
            economie = _economie()
            economie["base"], economie["motif_base"] = base, motif
            s = self._industriel(economie)
            self.assertEqual(s["argent"]["base"], base)
            self.assertEqual(s["argent"]["motif_base"], motif)
        s = self._industriel(_economie())
        self.assertEqual(s["argent"]["base"], BASE_DEUX)
        self.assertEqual(s["argent"]["motif_base"],
                         CONTRAT["exemple"]["motif_base"])

    def test_bloc_absent_ou_omis_motif_bt(self):
        # AMOT116 — sous le niveau 9 (drapeau) ou consommation non résolue :
        # la demande des 12 factures reste.
        for economie in (None, _economie("exemple_omis")):
            for data in (_data(_etude_ci(), economie_ci=economie,
                               regles_ecarts_0111_historique=True),
                         _data(_etude_ci(entrees_resolues={}), economie_ci=economie)):
                s = synthese_ci(data)
                self.assertNotIn("argent", s)
                self.assertIn({"bloc": "argent", "motif": MOTIF_ARGENT_BT},
                              s["omissions"])

    def test_bloc_absent_motif_mt(self):
        etude = _etude_ci()
        etude["entrees_resolues"]["tension"]["valeur"] = "mt"
        s = synthese_ci(_data(etude, mode_installation="industriel"))
        self.assertNotIn("argent", s)
        self.assertIn({"bloc": "argent", "motif": MOTIF_ARGENT_MT},
                      s["omissions"])
        for o in s["omissions"]:
            self.assertNotIn("répartition horaire", o["motif"])

    def test_un_seul_payback_celui_du_flux(self):
        for segment in ("commercial", "industriel"):
            s = synthese_ci(_data(_etude_ci(), mode_installation=segment,
                                  economie_ci=_economie()))
            cles = list(_cles_recursives(s))
            self.assertNotIn("payback", cles)
            self.assertNotIn("roi", cles)
            argent = s["argent"]
            self.assertEqual(argent["indicateurs"]["retour_ans"],
                             argent["flux_ht"]["retour_ans"])
            if segment == "commercial":
                self.assertNotIn("retour_actualise_ans", cles)

    def test_aucun_prix_achat(self):
        s = self._industriel(_economie())
        self.assertNotIn("prix_achat", json.dumps(s, ensure_ascii=False))


class TestArgentInvestissementNonChiffre(SimpleTestCase):
    """ADEV81 — investissement nul ou incomplet : le payback servi est nul
    (jamais « 0 an » ni « 1 an »), le motif voyage dans ``argent``, les
    économies de l'année 1 restent servies."""

    def _economie(self, investissement, lignes=None, controle=False):
        from apps.ventes import economie_ci as eco
        from apps.ventes.tests.test_ciq210_branchement import _apercu
        return eco.assembler_economie_ci(
            _apercu("mt"), investissement=investissement, lignes=lignes,
            mode_installation="commercial", controle_lignes=controle)

    def test_payback_nul_avec_le_motif(self):
        from apps.ventes.quote_engine.ci.synthese import chiffres_cles
        lignes = [{"designation": "Smart Meter", "ht": 1000.0,
                   "ttc": 1200.0, "optionnelle": False, "onduleur": False,
                   "panneau": False, "role_ci": None}]
        # R92-11 — un devis qui porte un total n'est jamais « non chiffré ».
        cas = ((self._economie({"ht": 0.0, "ttc": 0.0}),
                "investissement non encore chiffré"),
               (self._economie({"ht": 1000.0, "ttc": 1200.0}, lignes, True),
                "investissement incomplet (aucun panneau au devis)"))
        for economie, attendu in cas:
            for segment in ("commercial", "industriel"):
                s = synthese_ci(_data(_etude_ci(), mode_installation=segment,
                                      economie_ci=economie))
                chiffres = chiffres_cles(s)
                self.assertIsNone(chiffres["payback_ans"])
                self.assertIsNotNone(chiffres["economie_annuelle_mad"])
                motifs = {o.get("cle"): o.get("motif")
                          for o in s["argent"]["omissions"]}
                self.assertTrue(motifs.get("investissement_mad", "")
                                .startswith(attendu), motifs)


def _tuiles(synthese, cle="com"):
    """Les tuiles d'argent de la couverture C&I (``ci.couverture``), comme
    les pose le renderer, sous la forme « valeur|unité|libellé|clé »."""
    from apps.ventes.quote_engine.ci import couverture
    from apps.ventes.quote_engine.ci.synthese import chiffres_cles
    chiffres = chiffres_cles(synthese)
    d = {f"{cle}_synthese": synthese,
         f"{cle}_economies": chiffres["economie_annuelle_mad"],
         f"{cle}_economie_base": chiffres["base_economie"],
         f"{cle}_payback": chiffres["payback_ans"],
         f"{cle}_motif_argent": chiffres["motif_argent"]}
    tuiles = couverture.tuiles_argent(
        d, cle, lambda v, u, lib, k=None: f"{v}|{u}|{lib}|{k}", str)
    return d, tuiles


class TestAmot80TuilesArgent(SimpleTestCase):
    """AMOT80 (D-ACI-8=a) — la tuile retour dit sa base ; investissement non
    chiffré ⇒ la tuile porte le motif (jamais « 0 an ») ; jamais « vos 12
    dernières factures » quand l'argent est servi."""

    def _economie_nulle(self):
        from apps.ventes import economie_ci as eco
        from apps.ventes.tests.test_ciq210_branchement import _apercu
        return eco.assembler_economie_ci(
            _apercu("mt"), investissement={"ht": 0.0, "ttc": 0.0},
            mode_installation="commercial")

    def test_motif_investissement_dans_les_chiffres_cles(self):
        from apps.ventes.quote_engine.ci.synthese import chiffres_cles
        s = synthese_ci(_data(_etude_ci(), economie_ci=self._economie_nulle()))
        self.assertEqual(chiffres_cles(s)["motif_investissement"],
                         "investissement non encore chiffré (3 articles "
                         "sans prix)")
        complet = synthese_ci(_data(_etude_ci(), economie_ci=_economie()))
        self.assertIsNone(chiffres_cles(complet)["motif_investissement"])

    def test_tuile_retour_remplacee_par_le_motif(self):
        s = synthese_ci(_data(_etude_ci(), economie_ci=self._economie_nulle()))
        _d, tuiles = _tuiles(s)
        texte = " ".join(tuiles)
        self.assertIn("Investissement non encore chiffré (3 articles sans "
                      "prix)", texte)
        self.assertNotIn("|payback_ans", texte)
        self.assertIn("|economie_annuelle", texte)

    def test_tuile_retour_investissement_incomplet(self):
        """R92-11 — total imprimé mais prix manquant AU devis : la tuile dit
        « incomplet », jamais « non encore chiffré » à côté du total."""
        for motif, attendu in (
                ("investissement incomplet (1 article sans prix)",
                 "Investissement incomplet (1 article sans prix)"),
                ("investissement incomplet (3 articles sans prix)",
                 "Investissement incomplet (3 articles sans prix)"),
                ("investissement incomplet (aucun panneau au devis)",
                 "Investissement incomplet (aucun panneau au devis)")):
            economie = self._economie_nulle()
            for omission in economie["omissions"]:
                if omission["cle"] == "investissement_mad":
                    omission["motif"] = motif
            _d, tuiles = _tuiles(synthese_ci(_data(_etude_ci(),
                                                   economie_ci=economie)))
            texte = " ".join(tuiles)
            with self.subTest(motif=motif):
                self.assertIn(attendu, texte)
                self.assertNotIn("non encore chiffré", texte)

    def test_tuile_retour_porte_sa_base(self):
        s = synthese_ci(_data(_etude_ci(), economie_ci=_economie()))
        _d, tuiles = _tuiles(s)
        retour = [t for t in tuiles if t.endswith("|payback_ans")]
        self.assertEqual(len(retour), 1)
        self.assertIn("|Retour estimé (HT)|", retour[0])
        economie = _economie()
        economie["base"] = BASE_TTC
        _d, tuiles = _tuiles(synthese_ci(_data(_etude_ci(),
                                               economie_ci=economie)))
        self.assertIn("|Retour estimé (TTC)|", " ".join(tuiles))

    def test_argent_servi_jamais_les_12_factures(self):
        from apps.ventes.quote_engine.ci import couverture
        s = synthese_ci(_data(_etude_ci(), economie_ci=self._economie_nulle()))
        d, _tuiles_ = _tuiles(s)
        ligne = couverture.ligne_non_chiffre(d, "com", "c1c")
        self.assertNotIn("12 dernières factures", ligne)
        self.assertIn("Investissement non encore chiffré", ligne)
        # Argent absent, devis sous le niveau 9 (drapeau) : la demande reste.
        absent = synthese_ci(_data(_etude_ci(), economie_ci=None,
                                   regles_ecarts_0111_historique=True))
        d, _tuiles_ = _tuiles(absent)
        self.assertIn("vos 12 dernières factures",
                      couverture.ligne_non_chiffre(d, "com", "c1c"))

    def test_conso_connue_motif_du_manque_reel_au_rendu_pdf(self):
        """AMOT116, preuve en direct (03/11) — le PDF rend ``data_rendu`` (bloc
        ``economie_ci`` échappé : « d&#x27;électricité ») : le motif reste reconnu.
        ROUGE AVANT : « non chiffrés à ce stade. » sans « votre contrat »."""
        from apps.ventes import economie_ci as eco
        from apps.ventes.quote_engine.builder import echapper_textes_client
        from apps.ventes.quote_engine.ci import couverture

        etude = _etude_ci()
        economie = eco.assembler_economie_ci(copy.deepcopy(etude), tarif_declare={},
                                             mode_installation="commercial")
        s = synthese_ci(echapper_textes_client(_data(etude, economie_ci=economie)))
        self.assertIn({"bloc": "argent", "motif": MOTIF_ARGENT_CONTRAT}, s["omissions"])
        self.assertIn("communiquez-nous votre contrat d'électricité",
                      couverture.ligne_non_chiffre(_tuiles(s)[0], "com", "c1c"))
        # Matrice horaire absente : même lecture (« l'étude » échappé).
        horaire = dict(_economie("exemple_omis"), motifs_omission=[eco.MOTIF_SANS_HORAIRE])
        s = synthese_ci(echapper_textes_client(_data(_etude_ci(), economie_ci=horaire)))
        self.assertIn({"bloc": "argent", "motif": MOTIF_ARGENT_HORAIRES}, s["omissions"])

    def test_conso_connue_motif_du_manque_reel(self):
        """AMOT116 (C-AMOT-VER-040) — baseline « factures » servie : le motif
        nomme le manque réel, jamais « vos 12 dernières factures »."""
        from apps.ventes import economie_ci as eco
        from apps.ventes.quote_engine.ci import couverture

        def ligne(s):
            return couverture.ligne_non_chiffre(_tuiles(s)[0], "com", "c1c")

        etude = _etude_ci()
        economie = eco.assembler_economie_ci(copy.deepcopy(etude), tarif_declare={},
                                             mode_installation="commercial")
        s = synthese_ci(_data(etude, economie_ci=economie))
        self.assertEqual(s["baseline"]["source"], "factures")
        self.assertIn({"bloc": "argent", "motif": MOTIF_ARGENT_CONTRAT}, s["omissions"])
        texte = ligne(s)
        self.assertIn("votre contrat d'électricité (tarif, puissance souscrite)", texte)
        self.assertNotIn("12 dernières factures", texte)
        # Matrice horaire absente ⇒ les horaires d'activité.
        horaire = dict(_economie("exemple_omis"), motifs_omission=[eco.MOTIF_SANS_HORAIRE])
        s = synthese_ci(_data(_etude_ci(), economie_ci=horaire))
        self.assertIn({"bloc": "argent", "motif": MOTIF_ARGENT_HORAIRES}, s["omissions"])
        self.assertIn("vos horaires d'activité", ligne(s))
        # Bloc absent ⇒ la phrase sans motif, aucune demande.
        texte = ligne(synthese_ci(_data(_etude_ci(), economie_ci=None)))
        self.assertIn("non chiffrés à ce stade.", texte)
        self.assertNotIn("communiquez-nous", texte)
        # Drapeau ⇒ la phrase d'avant le niveau 9 ; MT inchangé.
        s = synthese_ci(_data(etude, economie_ci=economie, regles_ecarts_0111_historique=True))
        self.assertIn("vos 12 dernières factures", ligne(s))
        mt = _etude_ci()
        mt["entrees_resolues"]["tension"]["valeur"] = "mt"
        s = synthese_ci(_data(mt, economie_ci=None))
        self.assertIn({"bloc": "argent", "motif": MOTIF_ARGENT_MT}, s["omissions"])
