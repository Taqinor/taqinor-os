# -*- coding: utf-8 -*-
"""PV35 — protections : les règles sont testées SUR LEURS SEUILS.

Une règle « à partir de 3 chaînes » ne se teste pas avec 1 et 10 : elle se teste
avec 2 et 3. Idem pour le parafoudre « au-delà de 10 m » : 9 m et 11 m. C'est le
seul endroit où une erreur de comparaison (``>`` au lieu de ``>=``) se voit.

Aucune base de données : ``unittest`` pur.
"""

import dataclasses
import random
import re
import unittest

from core.electrique.cables import dimensionner_cables
from core.electrique.chaines import _verdicts_tension, concevoir_chaines
from core.electrique.onduleurs import dimensionner_onduleurs
from core.electrique.protections import (
    MOTIF_REGIME_NON_PRECISE,
    CALIBRES_FUSIBLE_GPV_A,
    FACTEUR_FUSIBLE_MAX,
    FACTEUR_FUSIBLE_MIN,
    LONGUEUR_DC_SANS_PARAFOUDRE_M,
    SENSIBILITE_DDR_MA,
    SEUIL_CHAINES_PARALLELES_FUSIBLE,
    calibre_disjoncteur,
    calibre_fusible_chaine,
    concevoir_protections,
    courant_emploi_ac,
)
from core.electrique.types import (
    EntreeElectrique,
    GroupePan,
    SpecModule,
    SpecOnduleur,
)

NORMES = ("NF C 15-100", "UTE C 15-712-1", "IEC 62548", "IEC 62109",
          "IEC 60269")


def _entree(nb_modules=18, longueur=6, n_mppt=1, dc_m=15.0, ac_m=10.0,
            phases=1, ac_kw=10.0, isc=13.8, **kwargs):
    return EntreeElectrique(
        module=SpecModule(vmp_v=34.0, voc_v=41.0, isc_a=isc, imp_a=13.0,
                          pmax_wc=550.0),
        onduleur=SpecOnduleur(n_mppt=n_mppt, mppt_v_min=120.0,
                              mppt_v_max=850.0, v_max_abs=1000.0,
                              i_max_mppt_a=60.0, ac_kw=ac_kw, phases=phases,
                              v_demarrage_v=90.0),
        groupes=(GroupePan("Sud", nb_modules, 180.0, 15.0),),
        dc_m=dc_m, ac_m=ac_m, phases=phases,
        longueur_chaine_forcee=longueur, **kwargs)


def _protections(entree):
    chaines = concevoir_chaines(entree)
    evaluation = dimensionner_onduleurs(entree)
    return concevoir_protections(entree, chaines, evaluation)


def _repere(resultat, repere):
    for protection in resultat.protections:
        if protection.repere == repere:
            return protection
    return None


class FusibleDeChaineAuSeuil(unittest.TestCase):
    def test_deux_chaines_en_parallele_ne_prennent_pas_de_fusible(self):
        resultat = _protections(_entree(nb_modules=24, longueur=12, n_mppt=1))
        self.assertIsNone(_repere(resultat, "F1"))
        self.assertFalse(resultat.fusibles_exiges)
        # La règle examinée sans se déclencher est une JUSTIFICATION (elle va
        # dans la note de calcul), pas une alerte de l'écran.
        self.assertTrue(any("non exigés" in j
                            for j in resultat.justifications))
        self.assertFalse(any("non exigés" in a for a in resultat.alertes))

    def test_trois_chaines_en_parallele_prennent_un_fusible(self):
        resultat = _protections(_entree(nb_modules=18, longueur=6, n_mppt=1))
        fusible = _repere(resultat, "F1")
        self.assertIsNotNone(fusible)
        self.assertTrue(resultat.fusibles_exiges)
        # Deux pôles par chaîne (+ et −) sur 3 chaînes.
        self.assertEqual(fusible.quantite, 6)
        self.assertIn("IEC 62548", fusible.regle_source)

    def test_modules_mixtes_le_calibre_suit_le_plus_fort_isc_pose(self):
        # Lot 15 — toit à modules MIXTES : une chaîne porte un module à Isc
        # plus fort que le module par défaut de l'entrée. Le calibre unique
        # F1 doit tenir ce courant-là, pas celui du défaut.
        from dataclasses import replace
        entree = _entree(nb_modules=18, longueur=6, n_mppt=1)
        chaines = concevoir_chaines(entree)
        fort = 20.0
        mixte = replace(chaines, chaines=(replace(chaines.chaines[0],
                                                  isc_a=fort),)
                        + chaines.chaines[1:])
        resultat = concevoir_protections(entree, mixte,
                                         dimensionner_onduleurs(entree))
        attendu, _motif = calibre_fusible_chaine(fort)
        self.assertNotEqual(attendu,
                            calibre_fusible_chaine(entree.module.isc_a)[0])
        self.assertEqual(resultat.calibre_fusible_a, attendu)
        self.assertIn("%g A / 1000 V DC" % attendu,
                      _repere(resultat, "F1").calibre)
        self.assertFalse(any("module posé le plus faible" in a
                             for a in resultat.alertes))
        # Un module posé si faible que le calibre dépasse SES 2,4 × Isc : dit.
        faible = replace(mixte, chaines=mixte.chaines[:-1] + (replace(
            mixte.chaines[-1], isc_a=attendu / FACTEUR_FUSIBLE_MAX / 2),))
        resultat = concevoir_protections(entree, faible,
                                         dimensionner_onduleurs(entree))
        self.assertTrue(any("module posé le plus faible" in a
                            for a in resultat.alertes))

    def test_mono_module_le_calibre_reste_celui_du_module(self):
        entree = _entree(nb_modules=18, longueur=6, n_mppt=1)
        resultat = _protections(entree)
        self.assertEqual(resultat.calibre_fusible_a,
                         calibre_fusible_chaine(entree.module.isc_a)[0])
        self.assertIn("1,5 × Isc ; 2,4 × Isc", _repere(resultat, "F1")
                      .regle_source)

    def test_le_seuil_est_bien_trois(self):
        self.assertEqual(SEUIL_CHAINES_PARALLELES_FUSIBLE, 3)

    def test_les_chaines_reparties_sur_deux_mppt_ne_sont_pas_en_parallele(self):
        """4 chaînes sur 2 entrées = 2 en parallèle par entrée → pas de fusible."""
        resultat = _protections(_entree(nb_modules=24, longueur=6, n_mppt=2))
        self.assertIsNone(_repere(resultat, "F1"))

    def test_calibre_dans_la_fourchette_1_5_a_2_4_isc(self):
        for isc in (9.0, 11.0, 13.8, 15.5):
            calibre, motif = calibre_fusible_chaine(isc)
            self.assertEqual(motif, "", isc)
            self.assertIn(calibre, [float(c) for c in CALIBRES_FUSIBLE_GPV_A])
            self.assertGreaterEqual(calibre, FACTEUR_FUSIBLE_MIN * isc - 1e-9)
            self.assertLessEqual(calibre, FACTEUR_FUSIBLE_MAX * isc + 1e-9)

    def test_calibre_hors_barreme_est_dit_pas_dissimule(self):
        calibre, motif = calibre_fusible_chaine(0.5)   # 0,75 A … 1,2 A
        self.assertIsNotNone(calibre)
        self.assertIn("2,4 × Isc", motif)

    def test_isc_inconnu_ne_leve_pas(self):
        calibre, motif = calibre_fusible_chaine(0.0)
        self.assertIsNone(calibre)
        self.assertTrue(motif)


class ParafoudreDcAuSeuil(unittest.TestCase):
    def test_neuf_metres_ne_declenchent_pas_le_parafoudre(self):
        resultat = _protections(_entree(dc_m=9.0))
        self.assertIsNone(_repere(resultat, "PDC1"))
        self.assertTrue(any("parafoudre DC non exigé" in j
                            for j in resultat.justifications))

    def test_onze_metres_declenchent_le_parafoudre(self):
        resultat = _protections(_entree(dc_m=11.0))
        parafoudre = _repere(resultat, "PDC1")
        self.assertIsNotNone(parafoudre)
        self.assertIn("UTE C 15-712-1", parafoudre.regle_source)
        self.assertIn("11", parafoudre.regle_source)

    def test_le_seuil_est_bien_dix_metres(self):
        self.assertEqual(LONGUEUR_DC_SANS_PARAFOUDRE_M, 10.0)
        self.assertIsNone(_repere(_protections(_entree(dc_m=10.0)), "PDC1"))

    def test_zone_keraunique_impose_le_parafoudre_a_neuf_metres(self):
        resultat = _protections(_entree(dc_m=9.0, zone_keraunique=True))
        parafoudre = _repere(resultat, "PDC1")
        self.assertIsNotNone(parafoudre)
        self.assertIn("kéraunique", parafoudre.regle_source)

    def test_une_longueur_non_relevee_laisse_le_parafoudre_a_confirmer(self):
        # Une longueur inconnue n'est pas 0 m : ni retenu, ni « non exigé ».
        for dc_m in (0, 0.0, None):
            with self.subTest(dc_m=dc_m):
                resultat = _protections(_entree(dc_m=dc_m))
                self.assertIsNone(_repere(resultat, "PDC1"))
                self.assertFalse([j for j in resultat.justifications
                                  if "parafoudre DC" in j])
                self.assertEqual(
                    [organe.texte for organe in resultat.a_confirmer],
                    ["parafoudre DC : à confirmer à la visite — longueur de "
                     "la liaison DC non relevée"])

    def test_une_longueur_relevee_ne_laisse_rien_a_confirmer(self):
        for dc_m in (0.5, 9.0, 10.0, 11.0):
            with self.subTest(dc_m=dc_m):
                self.assertEqual(
                    _protections(_entree(dc_m=dc_m)).a_confirmer, ())

    def test_zone_keraunique_sans_longueur_impose_le_parafoudre(self):
        resultat = _protections(_entree(dc_m=0.0, zone_keraunique=True))
        self.assertIsNotNone(_repere(resultat, "PDC1"))
        self.assertEqual(resultat.a_confirmer, ())


class SectionneurEtDisjoncteur(unittest.TestCase):
    def test_le_sectionneur_dc_est_toujours_la(self):
        for dc_m in (5.0, 25.0):
            resultat = _protections(_entree(dc_m=dc_m))
            self.assertIsNotNone(_repere(resultat, "QDC1"), dc_m)

    def test_courant_d_emploi_mono_et_tri(self):
        self.assertAlmostEqual(courant_emploi_ac(6.0, 1), 6000.0 / 230.0,
                               places=6)
        self.assertAlmostEqual(courant_emploi_ac(20.0, 3),
                               20000.0 / (400.0 * 3 ** 0.5), places=6)
        self.assertEqual(courant_emploi_ac(0.0, 1), 0.0)

    def test_calibre_normalise_immediatement_superieur_a_ib(self):
        self.assertEqual(calibre_disjoncteur(26.1), 32.0)
        self.assertEqual(calibre_disjoncteur(25.0), 25.0)
        self.assertEqual(calibre_disjoncteur(0.5), 6.0)

    def test_disjoncteur_ac_mono(self):
        resultat = _protections(_entree(ac_kw=6.0, phases=1))
        disjoncteur = _repere(resultat, "QAC1")
        self.assertIn("bipolaire", disjoncteur.designation)
        self.assertEqual(resultat.calibre_ac_a, 32.0)   # Ib = 26,1 A
        self.assertGreaterEqual(resultat.calibre_ac_a, resultat.courant_ac_ib_a)

    def test_disjoncteur_ac_tri(self):
        resultat = _protections(_entree(ac_kw=20.0, phases=3))
        disjoncteur = _repere(resultat, "QAC1")
        self.assertIn("tétrapolaire", disjoncteur.designation)
        self.assertIn("400", disjoncteur.calibre)
        self.assertEqual(resultat.calibre_ac_a, 32.0)   # Ib = 28,9 A

    def test_parafoudre_ac_present(self):
        self.assertIsNotNone(_repere(_protections(_entree()), "PAC1"))


class TensionAssigneeDuMaterielDc(unittest.TestCase):
    """Jamais un organe ou un câble dont la tension assignée est inférieure au
    Voc à froid d'une chaîne : il est choisi plus haut, ou c'est BLOQUANT."""

    CODE = "CH_VOC_FROID_AU_DESSUS_ORGANES_DC"

    def _dossier(self, voc=49.0, longueur=21, catalogue=(), n_mppt=2,
                 nb_modules=42, froid=4.2, v_max=1100.0, dc_m=15.0):
        return EntreeElectrique(
            module=SpecModule(vmp_v=voc * 0.84, voc_v=voc, isc_a=18.5,
                              imp_a=17.4, pmax_wc=715.0,
                              temp_coeff_voc_pct_c=-0.25,
                              temp_coeff_pmax_pct_c=-0.29),
            onduleur=SpecOnduleur(n_mppt=n_mppt, mppt_v_min=160.0,
                                  mppt_v_max=1000.0, v_max_abs=v_max,
                                  i_max_mppt_a=200.0, ac_kw=30.0, phases=3,
                                  v_demarrage_v=180.0),
            groupes=(GroupePan("Sud", nb_modules, 180.0, 15.0),),
            dc_m=dc_m, ac_m=10.0, phases=3, temp_froid_c=froid,
            longueur_chaine_forcee=longueur, tensions_organes_dc=catalogue)

    def _sorties(self, entree, a_la_main=None):
        chaines = concevoir_chaines(entree)
        if a_la_main:
            chaines = self._cable_a_la_main(entree, chaines, a_la_main)
        protections = concevoir_protections(
            entree, chaines, dimensionner_onduleurs(entree))
        cables = dimensionner_cables(entree, chaines, protections)
        textes = [p.calibre for p in protections.protections
                  if p.repere in ("F1", "PDC1", "QDC1")]
        textes += [c.designation for c in cables.cables if c.repere == "W1"]
        return chaines, textes

    def _bloquant(self, chaines):
        return [v for v in chaines.verdicts if v.code == self.CODE]

    def _cable_a_la_main(self, entree, chaines, nombre):
        """Les mêmes chaînes portées à ``nombre`` panneaux par une saisie dans
        l'atelier, jugées comme il les juge (``_verdicts_tension``)."""
        f, verdicts = chaines.fenetre, []
        posees = tuple(dataclasses.replace(
            c, nb_modules=nombre, voc_froid_v=f.voc_froid_unitaire_v * nombre)
            for c in chaines.chaines)
        bloquants = _verdicts_tension(posees, entree.onduleur, f, [], verdicts)
        return dataclasses.replace(chaines, chaines=posees,
                                   bloquants=tuple(bloquants),
                                   verdicts=tuple(verdicts))

    def test_la_longueur_imposee_de_21_panneaux_est_refusee(self):
        chaines, textes = self._sorties(self._dossier())
        self.assertFalse(chaines.longueur_forcee_acceptee)
        self.assertTrue(any("matériel DC de 1000 V" in b
                            for b in chaines.bloquants), chaines.bloquants)

    def test_le_dimensionnement_automatique_reste_sous_1000_v(self):
        chaines, textes = self._sorties(self._dossier(longueur=None))
        self.assertEqual(self._bloquant(chaines), [])
        self.assertLessEqual(max(c.voc_froid_v for c in chaines.chaines), 1000)
        self.assertEqual(sum(c.nb_modules for c in chaines.chaines), 42)

    def test_21_panneaux_cables_a_la_main_sont_un_bloquant_dit(self):
        entree = self._dossier(longueur=None)
        verdict, = self._bloquant(self._sorties(entree, 21)[0])
        self.assertEqual(verdict.statut, "bloquant")
        for morceau in ("chaînes CH1, CH2, CH3 : 1082,5 V à 4 °C", "1000 V DC",
                        "sectionneur, parafoudre",
                        "réduisez à 19 panneaux par chaîne"):
            self.assertIn(morceau, verdict.libelle)

    def test_le_materiel_du_catalogue_assez_haut_est_choisi(self):
        chaines, textes = self._sorties(self._dossier(catalogue=(
            ("sectionneur", 1500.0), ("sectionneur", 1200.0),
            ("parafoudre", 1500.0))))
        self.assertTrue(chaines.longueur_forcee_acceptee)
        self.assertEqual(self._bloquant(chaines), [])
        self.assertTrue(any(t.startswith("1200 V DC, ") for t in textes))
        self.assertTrue(any("H1Z2Z2-K 1500 V DC" in t for t in textes))

    def test_sous_1000_v_les_textes_ne_changent_pas(self):
        _chaines, textes = self._sorties(self._dossier(
            longueur=14, catalogue=(("sectionneur", 1500.0),)))
        self.assertIn("1000 V DC, In 20 kA, Up ≤ 4 kV", textes)
        self.assertTrue(all("1000 V DC" in t for t in textes), textes)

    def test_propriete_sur_200_chaines(self):
        tirage = random.Random(1071)
        au_dessus = 0
        for _ in range(200):
            entree = self._dossier(
                voc=tirage.uniform(38.0, 53.0),
                longueur=tirage.choice([None] + list(range(8, 30))),
                n_mppt=tirage.choice([1, 2, 3]),
                nb_modules=tirage.randrange(10, 140),
                froid=tirage.uniform(-15.0, 15.0),
                v_max=tirage.choice([0.0, 800.0, 1000.0, 1100.0, 1500.0]),
                dc_m=tirage.choice([0.0, 5.0, 15.0]),
                catalogue=tuple(
                    (organe, tirage.choice([600.0, 1200.0, 1500.0]))
                    for organe in ("sectionneur", "parafoudre", "fusible")
                    if tirage.random() < 0.6))
            nombre = tirage.choice([None] + list(range(8, 40)))
            chaines, textes = self._sorties(entree, nombre)
            voc = max(c.voc_froid_v for c in chaines.chaines)
            au_dessus += voc > 1000.0
            for texte in textes:
                assignee = float(re.search(
                    r"(\d+)(?:,\d+)? V DC", texte.replace("\u202f", "")
                    .replace("\xa0", "")).group(1))
                self.assertGreaterEqual(assignee + 1e-6, voc, texte)
                if "à prévoir" in texte:
                    self.assertTrue(chaines.bloquants, texte)
        self.assertGreater(au_dessus, 80)


class DifferentielEtTerre(unittest.TestCase):
    def test_regime_tt_impose_un_ddr_type_a_300_ma(self):
        resultat = _protections(_entree())
        ddr = _repere(resultat, "DDR1")
        self.assertIsNotNone(ddr)
        self.assertIn("type A", ddr.designation)
        self.assertIn("%d mA" % SENSIBILITE_DDR_MA, ddr.calibre)
        self.assertIn("NF C 15-100", ddr.regle_source)

    def test_hors_regime_tt_le_ddr_de_tete_est_remplace_par_une_alerte(self):
        resultat = _protections(_entree(regime="TN"))
        self.assertIsNone(_repere(resultat, "DDR1"))
        self.assertTrue(any("TN" in a for a in resultat.alertes))

    def test_regime_non_precise_aucun_ddr(self):
        """ACAL152 — aucun « TT » supposé : sans régime, pas de DDR1, et
        l'omission est NOMMÉE."""
        for regime in (None, ""):
            with self.subTest(regime=regime):
                resultat = _protections(_entree(regime=regime))
                self.assertIsNone(_repere(resultat, "DDR1"))
                self.assertIn(MOTIF_REGIME_NON_PRECISE, resultat.alertes)

    def test_prise_de_terre_absente_par_defaut_mais_verifiee(self):
        """Décision fondateur 19/08 : la prise de terre n'est plus bundlée.

        La vérification est une JUSTIFICATION (note de calcul), pas une
        alerte d'écran — même discipline que « fusibles NON exigés » : un
        rappel routinier posé sur CHAQUE dossier n'est pas un problème.
        """
        resultat = _protections(_entree())
        self.assertIsNone(_repere(resultat, "T1"))
        self.assertIsNotNone(_repere(resultat, "T2"))
        self.assertTrue(any("continuité de terre existante à vérifier" in j
                            for j in resultat.justifications))
        self.assertTrue(any("100" in j and "Ω" in j
                            for j in resultat.justifications))
        self.assertFalse(any("terre" in a for a in resultat.alertes))

    def test_prise_de_terre_opt_in_devient_service_en_sus(self):
        resultat = _protections(_entree(inclure_prise_terre=True))
        prise = _repere(resultat, "T1")
        self.assertIsNotNone(prise)
        self.assertIn("service en sus", prise.designation)
        self.assertFalse(any("continuité de terre existante à vérifier" in j
                             for j in resultat.justifications))

    def test_le_parc_batterie_ne_prend_aucun_organe_de_protection(self):
        """Décision fondateur 19/08/2026 : pas de fusible/sectionneur batterie
        (« I don't install fuses for batteries ») — vrai avec ou sans parc."""
        self.assertIsNone(_repere(_protections(_entree()), "QBAT1"))
        avec = _protections(_entree(batterie=True))
        self.assertIsNone(_repere(avec, "QBAT1"))


class CoffretDeProtectionAcDc(unittest.TestCase):
    """Le coffret qui héberge les organes DC/AC — jamais la prise de terre."""

    def test_le_coffret_apparait_avec_les_protections(self):
        resultat = _protections(_entree())
        coffret = _repere(resultat, "ARM1")
        self.assertIsNotNone(coffret)
        self.assertIn("IP65", coffret.calibre)

    def test_le_coffret_est_dimensionne_par_le_nombre_d_organes(self):
        # 2 chaînes (pas de fusible), liaison DC de 8 m (pas de parafoudre) :
        # QDC1 seul côté DC ; QAC1, PAC1, DDR1 côté AC.
        resultat = _protections(
            _entree(nb_modules=24, longueur=12, n_mppt=1, dc_m=8.0))
        coffret = _repere(resultat, "ARM1")
        self.assertIn("1 organe(s) DC", coffret.calibre)
        self.assertIn("3 organe(s) AC", coffret.calibre)

    def test_installation_vide_pas_de_coffret(self):
        entree = EntreeElectrique(
            module=SpecModule(vmp_v=34.0, voc_v=41.0, isc_a=13.8, imp_a=13.0,
                              pmax_wc=550.0),
            onduleur=SpecOnduleur(n_mppt=2, mppt_v_min=120.0, mppt_v_max=850.0,
                                  v_max_abs=1000.0, i_max_mppt_a=26.0,
                                  ac_kw=0.0))
        resultat = concevoir_protections(entree, concevoir_chaines(entree),
                                         dimensionner_onduleurs(entree))
        self.assertIsNone(_repere(resultat, "ARM1"))

    def test_le_coffret_ne_loge_jamais_la_prise_de_terre(self):
        """La confusion signalée par le fondateur : T1/T2 ≠ tableau AC/DC."""
        resultat = _protections(_entree(inclure_prise_terre=True))
        coffret = _repere(resultat, "ARM1")
        self.assertNotIn("T1", coffret.calibre)
        self.assertNotIn("terre", coffret.designation.lower())


class ChaqueProtectionPorteSaSource(unittest.TestCase):
    def test_toute_protection_cite_une_norme(self):
        resultat = _protections(_entree(dc_m=20.0, batterie=True))
        self.assertTrue(resultat.protections)
        for protection in resultat.protections:
            self.assertTrue(protection.regle_source, protection.repere)
            self.assertTrue(
                any(norme in protection.regle_source for norme in NORMES),
                "%s ne cite aucune norme : %r"
                % (protection.repere, protection.regle_source))
            self.assertTrue(protection.designation)
            self.assertGreaterEqual(protection.quantite, 1)

    def test_les_reperes_sont_uniques(self):
        resultat = _protections(_entree(dc_m=20.0, batterie=True))
        reperes = [p.repere for p in resultat.protections]
        self.assertEqual(len(reperes), len(set(reperes)))

    def test_installation_vide_ne_leve_pas(self):
        entree = EntreeElectrique(
            module=SpecModule(vmp_v=34.0, voc_v=41.0, isc_a=13.8, imp_a=13.0,
                              pmax_wc=550.0),
            onduleur=SpecOnduleur(n_mppt=2, mppt_v_min=120.0, mppt_v_max=850.0,
                                  v_max_abs=1000.0, i_max_mppt_a=26.0,
                                  ac_kw=0.0))
        resultat = concevoir_protections(entree, concevoir_chaines(entree),
                                         dimensionner_onduleurs(entree))
        self.assertEqual(resultat.protections, ())
