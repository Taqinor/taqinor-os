# -*- coding: utf-8 -*-
"""AGR116 — débit de conception, plafonds et alertes (noyau pur, sans base)."""

import unittest

from core.pompage.conception import (
    alerte_heures_superieures_24, besoin_retenu, comparaison_direct_reservoir,
    conception, controle_conception, controle_pompes_par_variateur,
    heures_pic, pompe_existante,
)
from core.pompage.volumes import _CLEARSKY_HOURLY_SHAPE, bilan_reservoir_journalier

PIC = max(_CLEARSKY_HOURLY_SHAPE)
PROFILS = tuple(tuple(f / PIC * 900 for f in _CLEARSKY_HOURLY_SHAPE)
                for _ in range(12))
H_PIC = heures_pic(PROFILS[0])

FAO_300 = {"m3_jour_mois": [300.0] * 12, "source_et0": "EST.",
           "nature": "agronomique_plein"}


def _codes(resultat):
    return [a["code"] for a in resultat["alertes"]]


class BesoinRetenu(unittest.TestCase):

    def test_declare_120_et_fao_300_conception_sur_120_les_deux_servis(self):
        besoin = besoin_retenu(volume_declare_m3_jour=120,
                               besoin_agronomique=FAO_300)
        self.assertEqual(besoin["nature"], "declare")
        self.assertEqual(besoin["m3_jour_mois"], [120.0] * 12)
        self.assertEqual(besoin["autre_besoin"]["nature"], "agronomique_plein")
        self.assertEqual(besoin["autre_besoin"]["ecart_pointe_m3_jour"], 180.0)
        r = conception(besoin=besoin, profils_horaires=PROFILS,
                       debit_exploitation_m3h=100, niveau_eau_m=30)
        self.assertAlmostEqual(r["conception"]["debit_conception_m3h"],
                               round(120 / H_PIC, 1))

    def test_agm5_heures_superieures_24_alerte_nommee_besoin_inchange(self):
        alerte = alerte_heures_superieures_24(30)
        self.assertEqual(alerte["code"], "heures_superieures_24")
        self.assertEqual(alerte["champ"], "besoin.heures_actuelles_jour")
        self.assertIn("30 h", alerte["message"])
        # Jamais un rognage : le besoin reste calculé tel que saisi.
        besoin = besoin_retenu(debit_actuel_m3h=10, heures_actuelles=30)
        self.assertEqual(besoin["m3_jour_mois"], [300.0] * 12)

    def test_agm5_24_heures_et_moins_aucune_alerte(self):
        for heures in (None, 0, 6, 24, "24"):
            self.assertIsNone(alerte_heures_superieures_24(heures), heures)

    def test_jamais_le_maximum(self):
        besoin = besoin_retenu(volume_declare_m3_jour=400,
                               besoin_agronomique=FAO_300)
        self.assertEqual(besoin["m3_jour_mois"], [400.0] * 12)

    def test_besoin_actuel_debit_par_heures_actuelles(self):
        besoin = besoin_retenu(debit_actuel_m3h=10, heures_actuelles=6)
        self.assertEqual(besoin["m3_jour_mois"], [60.0] * 12)
        self.assertIn("heures actuelles", besoin["provenance"]["detail"])

    def test_repli_fao_nomme_agronomique_plein(self):
        besoin = besoin_retenu(besoin_agronomique=FAO_300)
        self.assertEqual(besoin["nature"], "agronomique_plein")
        self.assertEqual(besoin["source_et0"], "EST.")

    def test_debit_souhaite_seul_fait_un_besoin_par_heures_pic(self):
        """AGQ1 (D-AGQ-1) — débit souhaité seul ⇒ besoin = débit × heures-pic
        du mois, nature ``debit_souhaite`` ; la conception retombe sur ce
        débit."""
        heures = [heures_pic(p) for p in PROFILS]
        besoin = besoin_retenu(debit_souhaite_m3h=20, heures_pic_mois=heures,
                               mois_irrigation=[4, 5, 6])
        self.assertEqual(besoin["nature"], "debit_souhaite")
        self.assertEqual(besoin["m3_jour_mois"][3],
                         round(20 * heures[3], 1))
        self.assertEqual(besoin["m3_jour_mois"][0], 0.0)
        self.assertIn("débit souhaité", besoin["provenance"]["detail"])
        r = conception(besoin=besoin, profils_horaires=PROFILS,
                       debit_exploitation_m3h=50, niveau_eau_m=30)
        self.assertAlmostEqual(r["conception"]["debit_conception_m3h"], 20,
                               places=0)

    def test_debit_souhaite_sans_pvgis_heures_du_reglage_etiquetees(self):
        besoin = besoin_retenu(debit_souhaite_m3h=20, heures_pic_mois=[7] * 12,
                               source_heures_pic="repli")
        self.assertEqual(besoin["m3_jour_mois"], [140.0] * 12)
        self.assertIn("repli", besoin["provenance"]["detail"])

    def test_volume_declare_prime_sur_le_debit_souhaite(self):
        besoin = besoin_retenu(volume_declare_m3_jour=90,
                               debit_souhaite_m3h=20,
                               heures_pic_mois=[7] * 12)
        self.assertEqual(besoin["nature"], "declare")
        self.assertEqual(besoin["m3_jour_mois"], [90.0] * 12)

    def test_mois_d_irrigation_declares(self):
        besoin = besoin_retenu(volume_declare_m3_jour=50,
                               mois_irrigation=[5, 6, 7])
        self.assertEqual(besoin["m3_jour_mois"][4:7], [50.0] * 3)
        self.assertEqual(besoin["m3_jour_mois"][0], 0.0)


class Controle(unittest.TestCase):
    """AGQ2 (D-AGQ-2) — contrôle sur CHAQUE mois d'irrigation."""

    BESOIN = [0.0] * 3 + [120.0] * 7 + [0.0] * 2

    def test_mois_critique_recalcule_et_mois_sous_tolerance_listes(self):
        # Sonde C-AGQ-002 : couverture [102, 96, 94, 94, 94, 94, 80] %.
        prod = [0.0] * 3 + [122.4, 115.2, 112.8, 112.8, 112.8, 112.8, 96.0] \
            + [0.0] * 2
        r = conception(besoin=besoin_retenu(volume_declare_m3_jour=120,
                                            mois_irrigation=range(4, 11)),
                       profils_horaires=PROFILS, debit_exploitation_m3h=50,
                       niveau_eau_m=30, production_m3_jour_mois=prod)
        self.assertEqual(r["conception"]["mois_critique"], 10)
        controle = r["controle_conception"]
        self.assertEqual(controle["statut"], "couverture_insuffisante")
        self.assertEqual(controle["couverture_mois_critique_pct"], 80)
        self.assertEqual(controle["mois_sous_tolerance"], [6, 7, 8, 9, 10])

    def test_tous_les_mois_couverts_conforme_liste_vide(self):
        r = conception(besoin=besoin_retenu(volume_declare_m3_jour=120,
                                            mois_irrigation=range(4, 11)),
                       profils_horaires=PROFILS, debit_exploitation_m3h=50,
                       niveau_eau_m=30,
                       production_m3_jour_mois=[130.0] * 12)
        self.assertEqual(r["controle_conception"]["statut"], "conforme")
        self.assertEqual(r["controle_conception"]["mois_sous_tolerance"], [])

    def test_mois_designe_conforme_mais_autre_mois_sous_tolerance(self):
        prod = [100.0] * 12
        prod[9] = 80.0
        controle = controle_conception(self.BESOIN[:3] + [100.0] * 7
                                       + self.BESOIN[10:], prod, 4)
        self.assertEqual(controle["statut"], "couverture_insuffisante")
        self.assertEqual(controle["mois_sous_tolerance"], [10])


class Plafonds(unittest.TestCase):

    def test_forage_20_pour_un_besoin_de_32(self):
        volume = 32 * H_PIC
        r = conception(besoin=besoin_retenu(volume_declare_m3_jour=volume),
                       profils_horaires=PROFILS, debit_exploitation_m3h=20,
                       niveau_eau_m=30)
        self.assertEqual(r["conception"]["debit_conception_m3h"], 20)
        self.assertTrue(r["conception"]["plafonds"]["atteint"])
        self.assertIn("plafond_forage", _codes(r))
        message = [x["message"] for x in r["alertes"] if x["code"] == "plafond_forage"][0]
        self.assertIn("n'en donne que 20,0 m³/h", message)  # Lot 69 — virgule décimale

    def test_part_du_reglage_appliquee_si_saisie(self):
        r = conception(besoin=besoin_retenu(volume_declare_m3_jour=32 * H_PIC),
                       profils_horaires=PROFILS, debit_exploitation_m3h=20,
                       part_reglage_pct=80, niveau_eau_m=30)
        self.assertEqual(r["conception"]["plafonds"]["plafond_retenu_m3h"], 16)

    def test_besoin_incouvrable_sous_le_plafond_du_forage(self):
        """AGQ40 (D-AGQ-9) — production plafonnée à 25 × 90 % = 22,5 m³/h :
        un besoin de 320 m³/j devient incouvrable, le contrôle le dit."""
        from core.pompage.volumes import production_mensuelle
        osp_30_13 = {"debits_m3h": [0, 12, 24, 30, 36, 39],
                     "hmt_m": [148, 138, 114, 98, 70, 55]}
        besoin = besoin_retenu(volume_declare_m3_jour=320)
        passe1 = conception(besoin=besoin, profils_horaires=PROFILS,
                            debit_exploitation_m3h=25, part_reglage_pct=90,
                            niveau_eau_m=30)
        plafond = passe1["conception"]["plafonds"]["plafond_retenu_m3h"]
        self.assertEqual(plafond, 22.5)
        prod = production_mensuelle(
            kwc=30, profils_horaires=PROFILS, courbe_pompe=osp_30_13,
            p_plaque_kw=11, hmt_m=70, plafond_m3h=plafond)
        self.assertTrue(prod["plafond_atteint"])
        r = conception(besoin=besoin, profils_horaires=PROFILS,
                       debit_exploitation_m3h=25, part_reglage_pct=90,
                       niveau_eau_m=30,
                       production_m3_jour_mois=prod["m3_jour_mois"])
        self.assertEqual(r["controle_conception"]["statut"],
                         "couverture_insuffisante")
        self.assertIn("plafond_forage", _codes(r))

    def test_besoin_couvert_sous_le_plafond_aucune_alerte_non_couvert(self):
        """Rejeu AGQ du 24/10 — forage 25 m³/h, besoin 250 m³/j couvert en
        pompant plus longtemps (production horaire ≥ besoin) : aucune
        ``plafond_forage`` « le besoin ne sera pas couvert » ; sans
        production (passe 1) l'alerte reste."""
        besoin = besoin_retenu(volume_declare_m3_jour=250,
                               mois_irrigation=[4, 5, 6, 7, 8, 9, 10])
        passe1 = conception(besoin=besoin, profils_horaires=PROFILS,
                            debit_exploitation_m3h=25, niveau_eau_m=30)
        self.assertIn("plafond_forage", _codes(passe1))
        r = conception(besoin=besoin, profils_horaires=PROFILS,
                       debit_exploitation_m3h=25, niveau_eau_m=30,
                       production_m3_jour_mois=[250.0] * 12)
        self.assertEqual(r["controle_conception"]["statut"], "conforme")
        self.assertNotIn("plafond_forage", _codes(r))

    def test_volume_annuel_superieur_a_l_autorise(self):
        r = conception(besoin=besoin_retenu(volume_declare_m3_jour=100),
                       profils_horaires=PROFILS, debit_exploitation_m3h=50,
                       niveau_eau_m=30, volume_autorise_m3_an=10000)
        self.assertIn("volume_autorise_depasse", _codes(r))


class Alertes(unittest.TestCase):

    def test_pompe_actuelle_6cv_80m_80m3h_incoherente(self):
        r = conception(besoin=besoin_retenu(debit_actuel_m3h=80,
                                            heures_actuelles=6),
                       profils_horaires=PROFILS, debit_exploitation_m3h=100,
                       niveau_eau_m=60, hmt_m=80, debit_actuel_m3h=80,
                       pompe_actuelle_kw=6 * 0.7355)
        self.assertIn("debit_actuel_incoherent", _codes(r))
        alerte = [a for a in r["alertes"]
                  if a["code"] == "debit_actuel_incoherent"][0]
        self.assertEqual(alerte["champ"], "debit_actuel_m3h")
        # Lot 69 — virgule décimale dans la phrase servie, jamais un point.
        self.assertIn("Débit actuel déclaré 80,0 m³/h à 80 m", alerte["message"])
        self.assertNotRegex(alerte["message"], r"\d\.\d")

    def test_pompe_actuelle_coherente_sans_alerte(self):
        r = conception(besoin=besoin_retenu(debit_actuel_m3h=5,
                                            heures_actuelles=6),
                       profils_horaires=PROFILS, debit_exploitation_m3h=100,
                       niveau_eau_m=60, hmt_m=80, debit_actuel_m3h=5,
                       pompe_actuelle_kw=6 * 0.7355)
        self.assertNotIn("debit_actuel_incoherent", _codes(r))

    def test_niveau_inconnu_releve_requis_d_agr_4(self):
        r = conception(besoin=besoin_retenu(volume_declare_m3_jour=100),
                       profils_horaires=PROFILS, debit_exploitation_m3h=50)
        self.assertIn("releve_point_eau_requis", _codes(r))

    def test_acal1265_aucun_message_servi_ne_porte_un_code_de_decision_ou_de_produit(self):
        # ACAL1265 — le vendeur lit ces messages : jamais « D-AGR-… » ni un code article.
        from core.tests.test_agr119_kit_options import BASE
        from core.pompage.kit import composer_kit
        r = conception(besoin=besoin_retenu(volume_declare_m3_jour=100),
                       profils_horaires=PROFILS, debit_exploitation_m3h=50,
                       niveau_eau_m=None)
        self.assertIn("releve_point_eau_requis", _codes(r))
        existante = pompe_existante(plaque={"cv": 3, "phases": 1}, variateurs=[])
        self.assertIn("kw_plaque_a_relever", [a["code"] for a in existante["alertes"]])
        kit = composer_kit(**BASE)
        messages = ([a["message"] for a in r["alertes"]]
                    + [a["message"] for a in existante["alertes"]]
                    + [existante["variateur"]["motif"] or ""]
                    + [a["message"] for a in kit["alertes"]])
        self.assertTrue(all(isinstance(m, str) for m in messages))
        for message in messages:
            for interdit in ("D-AGR-", "INST-PMP"):
                with self.subTest(interdit=interdit, message=message[:40]):
                    self.assertNotIn(interdit, message)

    def test_acal1265_code_champ_et_interne_inchanges_messages_en_clair(self):
        # ACAL1265 — seuls les TEXTES changent : ``code``, ``champ`` et ``interne``
        # des trois alertes restent ceux d'avant, et le texte dit quoi faire.
        from core.pompage.kit import composer_kit
        from core.tests.test_agr119_kit_options import BASE

        def alerte(resultat, code):
            (trouvee,) = [a for a in resultat["alertes"] if a["code"] == code]
            return trouvee

        besoin = besoin_retenu(volume_declare_m3_jour=100)
        releve = alerte(conception(besoin=besoin, profils_horaires=PROFILS,
                                   debit_exploitation_m3h=50),
                        "releve_point_eau_requis")
        self.assertEqual((releve["champ"], "interne" in releve),
                         ("niveau_eau_m", False))
        self.assertEqual(releve["message"], "Relevé du point d'eau à faire en "
                         "visite avant le devis : niveau d'eau inconnu.")
        sans_debit = alerte(conception(besoin=besoin, profils_horaires=PROFILS,
                                       niveau_eau_m=30),
                            "releve_point_eau_requis")
        self.assertEqual(sans_debit["champ"], "debit_exploitation_m3h")
        existante = pompe_existante(plaque={"cv": 3, "phases": 1}, variateurs=[])
        plaque = alerte(existante, "kw_plaque_a_relever")
        self.assertEqual((plaque["champ"], "interne" in plaque),
                         ("plaque.kw", False))
        self.assertIn("à relever lors de la visite", plaque["message"])
        self.assertEqual(existante["variateur"]["motif"],
                         "kW de plaque à relever lors de la visite du point "
                         "d'eau : variateur non choisi")
        bareme = alerte(composer_kit(**BASE), "bareme_installation_toiture")
        self.assertEqual((bareme["champ"], bareme["interne"]),
                         ("kit.installation", True))
        for message in (releve["message"], plaque["message"], bareme["message"],
                        existante["variateur"]["motif"]):
            self.assertNotRegex(message, r"INST-PMP|D-AGR-|alerte interne")

    def test_acal1265_aucun_message_servi_ne_porte_un_code_de_decision(
            self):
        # Balayage : tous les messages d'alerte produits par la conception, la
        # pompe existante et le kit sont écrits pour un client/une équipe, sans
        # code produit (INST-PMP) ni identifiant de décision « (D-AGR-4) ».
        from core.pompage.conception import pompe_existante
        from core.pompage.kit import composer_kit
        from core.tests.test_agr118_pompe_existante import VARIATEURS
        from core.tests.test_agr119_kit_options import BASE

        besoin = besoin_retenu(volume_declare_m3_jour=100)
        conceptions = [
            conception(besoin=besoin, profils_horaires=PROFILS,
                       debit_exploitation_m3h=50),
            conception(besoin=besoin, profils_horaires=PROFILS),
            conception(besoin=besoin, profils_horaires=PROFILS,
                       debit_exploitation_m3h=50, niveau_eau_m=30,
                       volume_autorise_m3_an=10000),
            conception(besoin=besoin_retenu(debit_actuel_m3h=80,
                                            heures_actuelles=6),
                       profils_horaires=PROFILS, debit_exploitation_m3h=100,
                       niveau_eau_m=60, hmt_m=80, debit_actuel_m3h=80,
                       pompe_actuelle_kw=6 * 0.7355),
            conception(besoin=besoin, profils_horaires=PROFILS,
                       debit_exploitation_m3h=50, niveau_eau_m=30,
                       production_m3_jour_mois=[90] * 12),
            conception(besoin=besoin, profils_horaires=PROFILS,
                       debit_exploitation_m3h=50, niveau_eau_m=30,
                       production_m3_jour_mois=[130] * 12),
        ]
        existantes = [
            pompe_existante(plaque={"cv": 3, "phases": 1},
                            variateurs=VARIATEURS),
            pompe_existante(plaque={"kw": 4, "tension_v": 220, "phases": 1},
                            variateurs=VARIATEURS),
            pompe_existante(plaque={"kw": 2.2, "tension_v": 220, "phases": 1},
                            variateurs=VARIATEURS),
        ]
        kits = [composer_kit(**BASE),
                composer_kit(**dict(BASE, installation_pompage=None))]
        alertes = []
        for resultat in conceptions + existantes + kits:
            alertes.extend(resultat["alertes"])
        codes = {a["code"] for a in alertes}
        for attendu in ("releve_point_eau_requis", "kw_plaque_a_relever",
                        "bareme_installation_toiture"):
            self.assertIn(attendu, codes)
        for a in alertes:
            self.assertNotRegex(
                a["message"], r"INST-PMP|D-AGR-\d|\(D-[A-Z]+-\d+\)",
                "message d'alerte « %s » : jargon interne" % a["code"])

    def test_couverture_90_insuffisante_et_130_surdimensionnement(self):
        besoin = besoin_retenu(volume_declare_m3_jour=100)
        for prod, statut in ((90, "couverture_insuffisante"),
                             (130, "surdimensionnement"),
                             (100, "conforme")):
            r = conception(besoin=besoin, profils_horaires=PROFILS,
                           debit_exploitation_m3h=50, niveau_eau_m=30,
                           production_m3_jour_mois=[prod] * 12)
            self.assertEqual(r["controle_conception"]["statut"], statut)
            if statut != "conforme":
                self.assertIn(statut, _codes(r))

    def test_controle_sans_production_non_verifiable(self):
        self.assertEqual(controle_conception([100] * 12, None, 1)["statut"],
                         "non_verifiable")

    def test_autonomie_reservoir_declare_seulement(self):
        besoin = besoin_retenu(volume_declare_m3_jour=100)
        r = conception(besoin=besoin, profils_horaires=PROFILS)
        self.assertIsNone(r["autonomie_reservoir_jours"]["valeur"])
        r = conception(besoin=besoin, profils_horaires=PROFILS,
                       volume_reservoir_m3=250)
        self.assertEqual(r["autonomie_reservoir_jours"]["valeur"], 2.5)

    def test_sans_profil_ni_reglage_rien_d_invente(self):
        r = conception(besoin=besoin_retenu(volume_declare_m3_jour=100))
        self.assertIsNone(r["conception"]["debit_conception_m3h"])
        self.assertIn("heures_pic_inconnues", _codes(r))


class DirectContreReservoir(unittest.TestCase):
    """ACAL814 — pompage direct contre réservoir déclaré (interne)."""

    BESOIN = [10.0] * 6 + [12.0] + [10.0] * 5
    PROD = [11.0] * 12
    CAS = dict(besoin_m3_jour_mois=BESOIN, heures_pic_mois=[5.0] * 12,
               heures_demande_h=2, production_m3_jour_mois=PROD,
               volume_reservoir_m3=20)

    def test_direct_6_contre_reservoir_2_4_juillet_critique(self):
        r = comparaison_direct_reservoir(**self.CAS)
        self.assertIsNone(r["motif"])
        self.assertEqual(r["direct"]["debit_conception_m3h"], 6.0)
        self.assertEqual(r["avec_reservoir"]["debit_conception_m3h"], 2.4)
        self.assertEqual(r["direct"]["mois_critique"], 7)
        self.assertEqual(r["avec_reservoir"]["mois_critique"], 7)

    def test_jours_de_manque_lus_du_bilan_journalier(self):
        r = comparaison_direct_reservoir(**self.CAS)
        direct = bilan_reservoir_journalier(besoin_m3_jour_mois=self.BESOIN,
                                            production_m3_jour_mois=self.PROD,
                                            volume_reservoir_m3=0)
        reservoir = bilan_reservoir_journalier(besoin_m3_jour_mois=self.BESOIN,
                                               production_m3_jour_mois=self.PROD,
                                               volume_reservoir_m3=20)
        self.assertEqual(r["direct"]["jours_manque"], direct["jours_manque"])
        self.assertEqual(r["avec_reservoir"]["jours_manque"],
                         reservoir["jours_manque"])
        self.assertEqual(r["direct"]["jours_manque"], 31)

    def test_fenetre_absente_ou_reservoir_absent_motif(self):
        r = comparaison_direct_reservoir(**dict(self.CAS, heures_demande_h=None))
        self.assertIsNone(r["direct"])
        self.assertIsNotNone(r["avec_reservoir"])
        self.assertEqual(r["motif"], "fenêtre de demande non saisie")
        r = comparaison_direct_reservoir(**dict(self.CAS, volume_reservoir_m3=None))
        self.assertIsNone(r["avec_reservoir"])
        self.assertEqual(r["motif"], "aucun réservoir déclaré")


class PompesParVariateur(unittest.TestCase):
    """ACAL819 — plusieurs pompes sur un même variateur."""

    VAR = {"id": 9, "nom": "VARIATEUR VEICHI SI23 5.5KW 380V", "pompe_kw": "5.5"}

    def _pompes(self, n):
        return [{"nom": "Pompe %d" % i, "kw": 1.1} for i in range(n)]

    def test_quatre_pompes_conformes_dans_les_deux_modes(self):
        ensemble = controle_pompes_par_variateur(
            pompes=self._pompes(4), variateur=self.VAR, mode="ensemble")
        self.assertEqual(ensemble["verdict"], "conforme")
        self.assertEqual(ensemble["kw_demande"], 4.4)
        tour = controle_pompes_par_variateur(
            pompes=self._pompes(4), variateur=self.VAR, mode="a_tour_de_role")
        self.assertEqual(tour["verdict"], "conforme")
        self.assertEqual(tour["kw_demande"], 1.1)
        self.assertEqual(tour["reserve_kw"], 4.4)

    def test_six_pompes_ensemble_depassent(self):
        r = controle_pompes_par_variateur(
            pompes=self._pompes(6), variateur=self.VAR, mode="ensemble")
        self.assertEqual(r["verdict"], "depasse")
        self.assertEqual(r["kw_demande"], 6.6)
        self.assertLess(r["reserve_kw"], 0)
        # Lot 69 — la phrase servie écrit la virgule décimale à la source.
        self.assertEqual(r["motif"], "6,6 kW de pompes au-dessus des 5,5 kW du variateur")

    def test_donnee_absente_non_verifiable(self):
        r = controle_pompes_par_variateur(pompes=self._pompes(4), variateur=self.VAR)
        self.assertEqual(r["verdict"], "non_verifiable")
        self.assertIn("mode de marche non saisi", r["motif"])
        r = controle_pompes_par_variateur(
            pompes=[{"nom": "Pompe 3 CV", "kw": None}], variateur=self.VAR,
            mode="ensemble")
        self.assertEqual(r["verdict"], "non_verifiable")
        self.assertIn("Pompe 3 CV", r["motif"])
        r = controle_pompes_par_variateur(
            pompes=self._pompes(2), variateur={"nom": "SI23 5.5KW"}, mode="ensemble")
        self.assertEqual(r["verdict"], "non_verifiable")
