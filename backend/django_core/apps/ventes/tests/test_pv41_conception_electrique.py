"""PV41 — l'étude électrique persistée du devis.

Trois garanties :

* la sortie est celle du CONTRAT PARTAGÉ
  ``apps/ventes/contract_samples/conception_electrique.json`` — comparée AU
  FICHIER, jamais à une liste retapée (PACT10/PACT13 : un exemple retapé est
  une deuxième source de vérité, c'est-à-dire l'incident du 03/08/2026) ;
* recalculer aux MÊMES entrées n'écrit rien (idempotence par empreinte, QJ17) ;
* les surcharges font l'aller-retour et ne touchent ni statut, ni ligne, ni
  prix (règle #4).

Run :
    DB_NAME=erp_ventes python manage.py test \
        apps.ventes.tests.test_pv41_conception_electrique -v 2
"""
import copy
import json
from collections import Counter
from decimal import Decimal
from pathlib import Path

from django.contrib.auth import get_user_model
from django.test import SimpleTestCase, TestCase
from rest_framework.test import APIClient

from apps.crm.models import Client
from apps.stock.models import Categorie, FicheTechnique, Produit
from apps.ventes import electrical_service as es
from apps.ventes.models import Devis, LigneDevis
from authentication.models import Company

User = get_user_model()

CONTRAT = json.loads(
    (Path(__file__).resolve().parent.parent / "contract_samples"
     / "conception_electrique.json").read_text(encoding="utf-8"))
CLES_CONTRAT = set(CONTRAT["exemple"])

# Prix SENTINELLES du montage d'endpoint. ``test_aucun_prix_dans_la_reponse``
# cherche ces nombres TELS QUELS dans la réponse : ils doivent donc être
# impossibles à confondre avec une grandeur ÉLECTRIQUE. Le montage précédent
# achetait le panneau 600 MAD — soit exactement la « tension maximale onduleur
# 600,0 V » que la note de calcul écrit en toutes lettres : la garde se
# déclenchait sur sa propre physique, jamais sur une fuite de prix. Ces quatre
# valeurs n'apparaissent dans AUCUNE tension, intensité, section ni longueur.
PRIX_PANNEAU_VENTE = Decimal("314159")
PRIX_PANNEAU_ACHAT = Decimal("271828")
PRIX_ONDULEUR_VENTE = Decimal("161803")
PRIX_ONDULEUR_ACHAT = Decimal("141421")


class _FausseLigne:
    def __init__(self, designation, quantite=1, produit=None):
        self.designation = designation
        self.quantite = Decimal(str(quantite))
        self.produit = produit
        self.produit_id = getattr(produit, 'id', None)
        self.prix_unitaire = Decimal("0")
        self.groupe_index = 0
        self.remise_pct = Decimal("0")
        self.taux_tva = Decimal("20")


class _FaussesLignes:
    def __init__(self, lignes):
        self._lignes = lignes

    def all(self):
        return list(self._lignes)


class _FauxDevis:
    """Devis DUCK-TYPÉ — le service ne lit que ces attributs (calcul pur)."""

    pk = None

    def __init__(self, lignes=(), roof_layout=None, layout_hash=""):
        self.lignes = _FaussesLignes(lignes)
        self.roof_layout = roof_layout
        self.layout_hash = layout_hash
        self.electrical_design = None
        self.electrical_design_hash = None


# ── PVFCH (fondateur 20/08/2026) — « never invent numbers » ─────────────────
# Le montage portait jusqu'ici des lignes NUES (« Onduleur réseau 10 kW
# triphasé ») et le service comblait tout le reste avec les défauts de marché
# de ``solar_design`` : ces tests VALIDAIENT donc l'invention. Ils montent
# désormais de VRAIES fiches techniques — ``specs_for_produit`` ne fait que des
# ``getattr``, aucune base n'est nécessaire.
#
# Les valeurs sont celles du catalogue seedé (Canadian Solar TOPHiKu7 710 Wc et
# un onduleur triphasé 10 kW), pour que le montage ressemble à la production.
class _FausseFiche:
    def __init__(self, type_fiche, **champs):
        self.type_fiche = type_fiche
        for cle, valeur in champs.items():
            setattr(self, cle, valeur)


class _FauxProduit:
    def __init__(self, nom, fiche=None, marque="", description="",
                 garantie=""):
        self.id = None
        self.nom = nom
        self.marque = marque
        self.description = description
        self.garantie = garantie
        self.fiche_technique = fiche


def _produit_panneau():
    return _FauxProduit("Panneau PV 710 Wc mono", marque="Canadien Solar",
                        fiche=_FausseFiche(
                            "module",
                            pmax_wc=Decimal("710.00"),
                            voc_v=Decimal("48.30"),
                            isc_a=Decimal("18.59"),
                            vmp_v=Decimal("40.40"),
                            imp_a=Decimal("17.59"),
                            temp_coeff_voc_pct_c=Decimal("-0.250"),
                            temp_coeff_pmax_pct_c=Decimal("-0.290"),
                            longueur_mm=2384, largeur_mm=1303))


def _produit_onduleur(phases=3, ac_kw="10.00"):
    return _FauxProduit("Onduleur réseau 10 kW", marque="Huawei",
                        fiche=_FausseFiche(
                            "onduleur",
                            ond_ac_kw=Decimal(ac_kw),
                            ond_phases=phases,
                            ond_n_mppt=2,
                            ond_mppt_v_min=Decimal("200.0"),
                            ond_mppt_v_max=Decimal("950.0"),
                            ond_v_max_abs=Decimal("1100.0"),
                            ond_i_max_mppt_a=Decimal("26.0"),
                            ond_rendement_euro_pct=Decimal("98.0"),
                            ond_v_demarrage_v=None,
                            ond_isc_max_mppt_a=None,
                            ond_bat_aucune=True,
                            ond_bat_v_min=None, ond_bat_v_max=None))


def _devis_villa():
    return _FauxDevis(
        lignes=[
            _FausseLigne("Panneau PV 710 Wc mono", 24,
                         produit=_produit_panneau()),
            _FausseLigne("Onduleur réseau 10 kW triphasé", 1,
                         produit=_produit_onduleur()),
        ],
        roof_layout={"_pans_geometry": [
            {"label": "Sud", "nb_panneaux": 16, "azimut_deg": 180,
             "inclinaison_deg": 25},
            {"label": "Est", "nb_panneaux": 8, "azimut_deg": 90,
             "inclinaison_deg": 25},
        ]},
        layout_hash="abc123")


class ContratConceptionElectriqueTest(SimpleTestCase):
    """Le service rend EXACTEMENT les clés du contrat committé."""

    def test_cles_de_premier_niveau(self):
        design = es.build_electrical_design(_devis_villa())
        self.assertEqual(set(design), CLES_CONTRAT)

    def test_cles_imbriquees(self):
        exemple = CONTRAT["exemple"]
        design = es.build_electrical_design(_devis_villa())
        self.assertEqual(set(design["conformite"]),
                         set(exemple["conformite"]))
        self.assertEqual(set(design["parametres"]),
                         set(exemple["parametres"]))
        for clef in ("chaines", "protections", "cables", "bom"):
            attendues = set(exemple[clef][0])
            self.assertTrue(design[clef], "%s ne doit pas être vide" % clef)
            for element in design[clef]:
                self.assertEqual(set(element), attendues, clef)

    def test_toutes_les_cles_meme_sans_donnees(self):
        # Devis vide : les listes valent [], jamais une clé absente — l'écran
        # ne peut pas .map() sur undefined.
        design = es.build_electrical_design(_FauxDevis())
        self.assertEqual(set(design), CLES_CONTRAT)
        for clef in ("chaines", "protections", "cables", "bom"):
            self.assertEqual(design[clef], [])
        self.assertEqual(design["conformite"]["bloquants"], [])
        # La NOTE DE CALCUL, elle, existe toujours : elle DIT pourquoi le
        # dossier est vide plutôt que de rendre une page blanche.
        self.assertTrue(design["note"])
        self.assertIn("aucun module à répartir",
                      " ".join(design["conformite"]["alertes"]))

    def test_pans_deviennent_des_groupes_distincts(self):
        design = es.build_electrical_design(_devis_villa())
        self.assertEqual(sorted({c["pan"] for c in design["chaines"]}), [1, 2])
        self.assertEqual(sum(c["nb_modules"] for c in design["chaines"]), 24)

    def test_repli_sur_les_lignes_sans_calepinage(self):
        devis = _FauxDevis(lignes=[
            _FausseLigne("Panneau PV 710 Wc mono", 12,
                         produit=_produit_panneau()),
            _FausseLigne("Onduleur réseau 6 kW", 1,
                         produit=_produit_onduleur(ac_kw="6.00")),
        ])
        design = es.build_electrical_design(devis)
        self.assertEqual(sum(c["nb_modules"] for c in design["chaines"]), 12)
        self.assertEqual({c["pan"] for c in design["chaines"]}, {1})

    def test_aucun_prix_dans_la_sortie(self):
        blob = json.dumps(es.build_electrical_design(_devis_villa()),
                          ensure_ascii=False).lower()
        for interdit in ("prix", "prix_achat", "marge", "montant", "mad"):
            self.assertNotIn(interdit, blob)

    def test_longueur_dc_par_defaut_est_le_forfait_par_paire(self):
        """F2 (fondateur 19/08/2026) : forfait fixe, indépendant du nombre de
        chaînes — seul le nombre de PAIRES MPPT (core.electrique.cables) suit
        les chaînes, pas la longueur elle-même."""
        design = es.build_electrical_design(_devis_villa())
        self.assertEqual(design["parametres"]["dc_m"], es.DC_M_PAR_DEFAUT)
        self.assertEqual(design["parametres"]["ac_m"], es.AC_M_DEFAUT)

    def test_longueur_dc_par_defaut_ne_bouge_pas_avec_le_devis(self):
        villa = es.build_electrical_design(_devis_villa())
        petit = es.build_electrical_design(_FauxDevis(lignes=[
            _FausseLigne("Panneau PV 710 Wc mono", 4,
                         produit=_produit_panneau()),
            _FausseLigne("Onduleur réseau 3 kW", 1,
                         produit=_produit_onduleur(ac_kw="3.00")),
        ]))
        self.assertEqual(villa["parametres"]["dc_m"],
                         petit["parametres"]["dc_m"])

    def test_phases_lues_sur_la_fiche(self):
        """PVFCH — les phases viennent de ``FicheTechnique.ond_phases``.

        La regex historique sur le LIBELLÉ est supprimée : elle retombait en
        monophasé dès que le mot « triphasé » manquait à la ligne, divisant
        tout le courant AC par √3 sans le dire.
        """
        design = es.build_electrical_design(_devis_villa())
        self.assertEqual(design["parametres"]["phases"], 3)
        self.assertEqual(design["parametres"]["regime"], "TT")

    def test_phases_monophase_de_la_fiche_malgre_un_libelle_muet(self):
        devis = _FauxDevis(lignes=[
            _FausseLigne("Panneau PV 710 Wc mono", 8,
                         produit=_produit_panneau()),
            # Le libellé ne dit RIEN des phases : seule la fiche tranche.
            _FausseLigne("Onduleur réseau 5 kW", 1,
                         produit=_produit_onduleur(phases=1, ac_kw="5.00")),
        ])
        design = es.build_electrical_design(devis)
        self.assertEqual(design["parametres"]["phases"], 1)


class FicheIncompleteTest(SimpleTestCase):
    """PVFCH (fondateur 20/08/2026) — « never invent numbers ».

    Une variable d'ÉQUIPEMENT vient de la fiche technique, ou le calcul REFUSE
    en nommant le champ manquant. Aucun défaut de marché, aucune regex sur le
    libellé de la ligne, aucune valeur déduite d'une autre.
    """

    def _devis_sans_fiche(self):
        return _FauxDevis(
            lignes=[
                _FausseLigne("Panneau PV 550 Wc mono", 24),
                _FausseLigne("Onduleur réseau 10 kW triphasé", 1),
            ],
            roof_layout={"_pans_geometry": [
                {"label": "Sud", "nb_panneaux": 24, "azimut_deg": 180,
                 "inclinaison_deg": 25}]},
            layout_hash="sansfiche")

    def test_sans_fiche_aucun_nombre_calcule(self):
        design = es.build_electrical_design(self._devis_sans_fiche())
        # La FORME du contrat reste entière (l'écran ne .map() jamais sur
        # undefined) — mais elle ne porte AUCUN nombre fabriqué.
        self.assertEqual(set(design), CLES_CONTRAT)
        for clef in ("chaines", "protections", "cables", "bom"):
            self.assertEqual(design[clef], [], clef)
        self.assertIsNone(design["ratio_dc_ac"])
        self.assertIsNone(design["ratio_ac_dc"])

    def test_sans_fiche_le_refus_nomme_les_champs_manquants(self):
        design = es.build_electrical_design(self._devis_sans_fiche())
        self.assertFalse(design["conformite"]["conforme"])
        motifs = " ".join(design["conformite"]["bloquants"])
        # Le fondateur doit lire le NOM DU CHAMP à remplir, pas « données
        # insuffisantes » — et l'écran où le remplir.
        for attendu in ("plage MPPT — tension mini (V)",
                        "tension DC maximale (V)",
                        "nombre d'entrées MPPT",
                        "courant court-circuit — Isc (A)",
                        "puissance crête (Wc)",
                        "Stock → Catalogue"):
            self.assertIn(attendu, motifs)

    def test_une_seule_variable_manquante_suffit_a_refuser(self):
        """Le verrou est PAR VARIABLE : une fiche à 99 % refuse quand même."""
        onduleur = _produit_onduleur()
        onduleur.fiche_technique.ond_v_max_abs = None   # la borne BLOQUANTE
        devis = _FauxDevis(
            lignes=[
                _FausseLigne("Panneau PV 710 Wc mono", 12,
                             produit=_produit_panneau()),
                _FausseLigne("Onduleur réseau 10 kW", 1, produit=onduleur),
            ],
            roof_layout={"_pans_geometry": [
                {"label": "Sud", "nb_panneaux": 12, "azimut_deg": 180,
                 "inclinaison_deg": 25}]})
        design = es.build_electrical_design(devis)
        self.assertEqual(design["chaines"], [])
        motifs = " ".join(design["conformite"]["bloquants"])
        self.assertIn("tension DC maximale (V)", motifs)
        # …et RIEN d'autre ne doit être réclamé : les 6 autres variables de
        # l'onduleur et les 7 du panneau sont bien lues sur la fiche.
        self.assertEqual(len(design["conformite"]["bloquants"]), 1)

    def test_un_refus_n_est_pas_une_etude_et_ne_se_persiste_pas(self):
        """Le refus ne doit pas se faire passer pour une étude faite.

        ``Devis.electrical_design`` reste ``None`` : c'est lui qui déclenche
        l'annexe technique du PDF et le bloc public. Le persister ferait sortir
        une annexe portant l'esquisse HISTORIQUE (repli du builder) au-dessus
        d'une nomenclature VIDE — un document d'aspect officiel bâti sur rien.
        """
        devis = self._devis_sans_fiche()
        design = es.build_electrical_design(devis)
        self.assertTrue(design["conformite"]["bloquants"])
        self.assertIsNone(devis.electrical_design)
        self.assertIsNone(devis.electrical_design_hash)

    def test_aucun_schema_unifilaire_sans_fiche(self):
        """Un schéma remis au gestionnaire de réseau ne se dessine JAMAIS avec
        une tension maximale ou un Isc supposés."""
        devis = self._devis_sans_fiche()
        es.build_electrical_design(devis)
        self.assertIsNone(es.rendre_schema_du_devis(devis))

    def test_annexe_sans_esquisse_quand_la_fiche_se_degrade(self):
        """PVFCH-ANNEXE — étude RANGÉE puis fiche redevenue incomplète (le cas
        des études calculées AVANT le verrou PVFCH) : la page client omet le
        schéma (``rendre`` → None) et l'annexe PDF n'imprime PLUS l'esquisse
        historique à cinq blocs à sa place — même trou de fiche, même réponse
        sur les deux surfaces."""
        from apps.ventes.quote_engine.builder import _sld_svg
        onduleur = _produit_onduleur()
        devis = _FauxDevis(
            lignes=[
                _FausseLigne("Panneau PV 710 Wc mono", 24,
                             produit=_produit_panneau()),
                _FausseLigne("Onduleur réseau 10 kW triphasé", 1,
                             produit=onduleur),
            ],
            roof_layout={"_pans_geometry": [
                {"label": "Sud", "nb_panneaux": 16, "azimut_deg": 180,
                 "inclinaison_deg": 25}]},
            layout_hash="fiche-degradee")
        es.build_electrical_design(devis)
        self.assertTrue(devis.electrical_design)
        # La fiche perd une variable APRÈS l'étude (v_max_abs retirée).
        onduleur.fiche_technique.ond_v_max_abs = None
        self.assertIsNone(es.rendre_schema_du_devis(devis))
        self.assertEqual(_sld_svg(devis), "")

    def test_schema_rendu_quand_la_fiche_est_complete(self):
        devis = _devis_villa()
        es.build_electrical_design(devis)
        svg = es.rendre_schema_du_devis(devis)
        self.assertTrue(svg and svg.lstrip().startswith("<svg"))

    def test_fiche_complete_ne_manque_de_rien(self):
        self.assertEqual(es.fiches_manquantes_du_devis(_devis_villa()), [])
        self.assertEqual(es.motifs_fiche_incomplete(_devis_villa()), [])

    def test_devis_sans_materiel_ne_reclame_aucune_fiche(self):
        """Un devis VIDE n'a pas une fiche incomplète : il n'a pas de matériel.
        C'est « aucun module à répartir », que le moteur dit déjà lui-même."""
        self.assertEqual(es.fiches_manquantes_du_devis(_FauxDevis()), [])

    def test_aucun_defaut_de_marche_ne_subsiste_dans_les_specs(self):
        """Garde ANTI-RETOUR : les défauts de ``solar_design`` (450 Wc, 34 V,
        41 V, 2 MPPT, 120-500 V, 600 V, 90 V) ne doivent plus JAMAIS traverser
        ce module. Un futur repli « bien intentionné » rallume ce test."""
        devis = self._devis_sans_fiche()
        module = es.spec_module_du_devis(devis)
        onduleur, phases = es.spec_onduleur_du_devis(devis)
        for valeur in (module.pmax_wc, module.vmp_v, module.voc_v,
                       module.isc_a, module.imp_a,
                       module.temp_coeff_voc_pct_c,
                       module.temp_coeff_pmax_pct_c,
                       onduleur.n_mppt, onduleur.mppt_v_min,
                       onduleur.mppt_v_max, onduleur.v_max_abs,
                       onduleur.i_max_mppt_a, onduleur.ac_kw, phases):
            self.assertEqual(valeur, 0)
        # Isc/Imp ne sont plus DÉDUITS l'un de l'autre ni de Pmax/Vmp.
        self.assertEqual(module.isc_a, 0.0)


class SurchargesTest(SimpleTestCase):
    def test_aller_retour_des_surcharges(self):
        design = es.build_electrical_design(
            _devis_villa(),
            overrides={"dc_m": 42.5, "ac_m": 7.0, "phases": 1,
                       "regime": "TN"})
        self.assertEqual(design["parametres"],
                         {"dc_m": 42.5, "ac_m": 7.0, "phases": 1,
                          "regime": "TN"})

    def test_longueur_nulle_ou_illisible_vaut_non_saisie(self):
        """Une longueur de 0 m (vide, négative, illisible) n'est pas une mesure : la règle de la
        longueur NON SAISIE s'applique — le forfait, DIT forfait — jamais un câble de 0 m."""
        for brut in (0, 0.0, "0", None, "", -5, "abc", "nan", "inf"):
            for cle, forfait in (("dc_m", es.DC_M_PAR_DEFAUT), ("ac_m", es.AC_M_DEFAUT)):
                with self.subTest(cle=cle, brut=brut):
                    design = es.build_electrical_design(_devis_villa(), overrides={cle: brut})
                    self.assertEqual(design["parametres"][cle], forfait)
                    self.assertEqual(design["source_entree"]["longueurs"], es.SOURCE_DEFAUT)
                    cables = [b for b in design["bom"] if "âble" in b["designation"]]
                    self.assertGreaterEqual(len(cables), 2)
                    self.assertTrue(all(b["quantite"] > 0 for b in cables), cables)

    def test_une_longueur_nulle_ne_defait_pas_l_autre_saisie(self):
        design = es.build_electrical_design(_devis_villa(), overrides={"dc_m": 0, "ac_m": 22})
        self.assertEqual(design["parametres"]["dc_m"], es.DC_M_PAR_DEFAUT)
        self.assertEqual(design["parametres"]["ac_m"], 22.0)
        self.assertEqual(design["source_entree"]["longueurs"], es.SOURCE_SURCHARGE)

    def test_surcharge_inconnue_ignoree_sans_erreur(self):
        design = es.build_electrical_design(
            _devis_villa(), overrides={"prix_achat": 999, "n_importe": "quoi"})
        self.assertEqual(set(design), CLES_CONTRAT)

    def test_regime_invalide_retombe_sur_tt(self):
        design = es.build_electrical_design(
            _devis_villa(), overrides={"regime": "ZZ"})
        self.assertEqual(design["parametres"]["regime"], "TT")

    def test_longueur_de_chaine_imposee_hors_plage_est_bloquante(self):
        design = es.build_electrical_design(
            _devis_villa(), overrides={"longueur_chaine_forcee": 99})
        self.assertFalse(design["conformite"]["conforme"])
        self.assertTrue(design["conformite"]["bloquants"])

    def test_empreinte_change_avec_les_entrees(self):
        devis = _devis_villa()
        entree = es.construire_entree(devis)
        autre = es.construire_entree(devis, {"ac_m": 99.0})
        self.assertNotEqual(es.empreinte_entree(devis, entree),
                            es.empreinte_entree(devis, autre))
        # Deux constructions identiques → MÊME empreinte (aucun horodatage).
        self.assertEqual(
            es.empreinte_entree(devis, es.construire_entree(devis)),
            es.empreinte_entree(devis, entree))

    def test_d_hyb_1_empreinte_d_avant_inchangee(self):
        """D-HYB-1 (26/11/2026) — les champs qui reconnaissent un hybride (``role``, ports
        batterie) n'entrent PAS dans l'empreinte : sinon chaque ``electrical_design`` rangé,
        devis envoyés compris, serait recalculé. Valeur littérale calculée avec le
        ``SpecOnduleur`` d'``origin/main`` (86844ac4d), avant ces champs."""
        import dataclasses

        devis = _devis_villa()
        entree = es.construire_entree(devis)
        self.assertEqual(es.empreinte_entree(devis, entree),
                         'd000cf623a958901cc02ac67fab4bc1ef63425af266b436bf566ea55439e12b2')
        hybride = dataclasses.replace(entree, onduleur=dataclasses.replace(
            entree.onduleur, role='onduleur_hybride', bat_max_charge_kw=25.0, bat_max_decharge_kw=25.0))
        self.assertEqual(es.empreinte_entree(devis, hybride), es.empreinte_entree(devis, entree))
        from core.electrique.types import CHAMPS_SPEC_ONDULEUR_HORS_EMPREINTE, spec_onduleur_pour_empreinte
        self.assertFalse(set(spec_onduleur_pour_empreinte(entree.onduleur)) & set(CHAMPS_SPEC_ONDULEUR_HORS_EMPREINTE))


# ── D-ACAL-139 — chaînes inégales entre entrées MPPT, calculs NEUFS seulement ──
def _panneau_715():
    return _FauxProduit("Panneau PV 715 Wc", fiche=_FausseFiche(
        "module", pmax_wc=Decimal("715"), voc_v=Decimal("49.1"),
        isc_a=Decimal("22.3"), vmp_v=Decimal("41.0"), imp_a=Decimal("17.44"),
        temp_coeff_voc_pct_c=Decimal("-0.25"),
        temp_coeff_pmax_pct_c=Decimal("-0.35"),
        longueur_mm=2384, largeur_mm=1303))


def _hybride_deye_20k():
    """Fiche de type « Onduleur hybride Deye 20kW Triphasé » : 2 entrées MPPT,
    Isc 54,0 A publié par entrée, 800 V DC maxi."""
    return _FauxProduit("Onduleur hybride Deye 20kW Triphasé", fiche=_FausseFiche(
        "onduleur", ond_ac_kw=Decimal("20"), ond_phases=3, ond_n_mppt=2,
        ond_mppt_v_min=Decimal("150"), ond_mppt_v_max=Decimal("750"),
        ond_v_max_abs=Decimal("800"), ond_i_max_mppt_a=Decimal("36"),
        ond_rendement_euro_pct=Decimal("97.6"), ond_v_demarrage_v=None,
        ond_isc_max_mppt_a=Decimal("54"), ond_bat_aucune=False,
        ond_bat_v_min=Decimal("160"), ond_bat_v_max=Decimal("800")))


def _devis_deye(nb_modules, *, envoye_le=None, signe=False, lignes=()):
    """Brouillon jamais envoyé, ou devis ENVOYÉ le ``envoye_le`` ; ``signe`` :
    signé électroniquement (D-ACAL-194 : seul ce devis-là garde l'ancien calcul)."""
    devis = _FauxDevis(lignes=[
        _FausseLigne("Panneau PV 715 Wc", nb_modules, produit=_panneau_715()),
        _FausseLigne("Onduleur hybride Deye 20kW Triphasé", 1,
                     produit=_hybride_deye_20k()), *lignes])
    if envoye_le is not None:
        from datetime import datetime

        devis.statut, devis.date_envoi = "envoye", datetime(*envoye_le)
        # Bascule 15 : un devis envoyé avant le go reste au niveau 14 en base
        # (migration 0165 : seuls les brouillons jamais envoyés montent).
        devis.regles_calcul = 14
    if signe:
        devis.signature = object()
    return devis


def _etude_du_moteur(devis, inegales):
    """Le contrat que le MOTEUR rend pour l'entrée du devis, drapeau imposé."""
    import dataclasses

    from core.electrique import concevoir

    entree, source, _lie = es.construire_entree_et_source(devis)
    entree = dataclasses.replace(entree, chaines_inegales_sur_bloquant_seul=inegales)
    return es.projeter_contrat(entree, concevoir(entree), source_entree=source)


class ChainesInegalesDuDevisTest(SimpleTestCase):
    """35 × 715 Wc sur un hybride 2 entrées à 54 A : 12 + 12 | 11 pour un
    calcul NEUF ; l'étude d'avant pour un devis envoyé avant la coupure."""

    def test_calcul_neuf_trois_chaines_et_le_bordereau_du_moteur(self):
        devis = _devis_deye(35)
        design = es.build_electrical_design(devis)
        self.assertEqual([(c["nb_modules"], c["mppt"]) for c in design["chaines"]],
                         [(12, 1), (12, 1), (11, 2)])
        self.assertEqual(design["conformite"]["bloquants"], [])
        # Protections et bordereau : ceux que le moteur calcule pour CES trois
        # chaînes — aucun nombre retapé.
        moteur = _etude_du_moteur(devis, True)
        self.assertEqual(design["protections"], moteur["protections"])
        self.assertEqual(design["cables"], moteur["cables"])
        self.assertEqual(design["bom"], moteur["bom"])
        self.assertNotEqual(design["bom"], _etude_du_moteur(devis, False)["bom"])

    def test_devis_envoye_avant_la_date_prend_le_calcul_neuf(self):
        # D-ACAL-194 (05/12/2026) — coupure retirée : un devis envoyé avant la
        # date, non signé électroniquement, prend les trois chaînes du moteur.
        devis = _devis_deye(35, envoye_le=(2026, 11, 20))
        design = es.build_electrical_design(devis)
        self.assertEqual(design, _etude_du_moteur(devis, True))
        self.assertEqual([(c["nb_modules"], c["mppt"]) for c in design["chaines"]],
                         [(12, 1), (12, 1), (11, 2)])
        self.assertEqual(design["conformite"]["bloquants"], [])

    def test_devis_signe_avant_la_date_garde_le_calcul_d_avant(self):
        devis = _devis_deye(35, envoye_le=(2026, 11, 20), signe=True)
        design = es.build_electrical_design(devis)
        self.assertEqual(design, _etude_du_moteur(devis, False))
        self.assertEqual([c["nb_modules"] for c in design["chaines"]], [7] * 5)
        self.assertTrue(any("66,9 A" in b
                            for b in design["conformite"]["bloquants"]))

    def test_le_drapeau_n_entre_pas_dans_l_empreinte(self):
        import dataclasses

        devis = _devis_deye(35)
        entree = es.construire_entree(devis)
        self.assertTrue(entree.chaines_inegales_sur_bloquant_seul)
        self.assertEqual(es.empreinte_entree(devis, entree), es.empreinte_entree(
            devis, dataclasses.replace(entree,
                                       chaines_inegales_sur_bloquant_seul=False)))

    def test_une_etude_rangee_n_est_jamais_recalculee_pour_ca(self):
        devis = _devis_deye(35)
        rangee = _etude_du_moteur(devis, False)            # l'étude d'hier
        devis.electrical_design = rangee
        devis.electrical_design_hash = es.empreinte_entree(
            devis, es.construire_entree(devis))
        self.assertIs(es.build_electrical_design(devis), rangee)

    def test_une_simple_alerte_d_ecretage_ne_change_pas_le_devis(self):
        """Scope D-ACAL-139 : seule une partition égale BLOQUANTE déclenche
        des chaînes inégales au devis ; 48 modules en 4 × 12 sur une entrée à
        30 A (Imp 34,9 A ⇒ écrêtage, ALERTE, sans Isc publié) ressort à
        l'identique après la coupure (le calepinage, lui, câble autrement)."""
        neuf, avant = (_devis_deye(48), _devis_deye(48, envoye_le=(2026, 11, 20), signe=True))
        for devis in (neuf, avant):
            fiche = devis.lignes.all()[1].produit.fiche_technique
            fiche.ond_i_max_mppt_a, fiche.ond_isc_max_mppt_a = Decimal("30"), None
        design = es.build_electrical_design(neuf)
        self.assertEqual(design, es.build_electrical_design(avant))
        self.assertTrue(any("écrêtage permanent" in a for a in design["conformite"]["alertes"]))
        self.assertEqual([c["nb_modules"] for c in design["chaines"]], [12] * 4)

    def test_une_conception_egale_valide_est_identique(self):
        neuf = es.build_electrical_design(_devis_deye(48))
        avant = es.build_electrical_design(_devis_deye(48, envoye_le=(2026, 11, 20), signe=True))
        self.assertEqual(neuf, avant)
        self.assertEqual([c["nb_modules"] for c in neuf["chaines"]], [12] * 4)

    def test_garde_du_devis_reel_35_x_715_hybride_deye_20k_une_batterie(self):
        """Le devis réel du 26/11/2026 : 35 × 715 Wc, « Onduleur hybride Deye
        20kW Triphasé » (2 entrées, Isc 54,0 A par entrée, 800 V), UNE
        batterie. Après la coupure : aucun bloquant, 12 + 12 | 11. Avant : le
        calcul d'avant, inchangé."""
        batterie = _FausseLigne(
            "Batterie lithium 16 kWh", 1, produit=_FauxProduit(
                "Batterie lithium 16 kWh", fiche=_FausseFiche(
                    "batterie", bat_kwh_nominal=Decimal("16"),
                    bat_kwh_usable=None, bat_dod_pct=None,
                    bat_v_nominal=Decimal("51.2"), bat_max_charge_kw=None)))
        apres = _devis_deye(35, lignes=[batterie])
        design = es.build_electrical_design(apres)
        self.assertTrue(es.construire_entree(apres).batterie)
        self.assertEqual(design["conformite"]["bloquants"], [])
        self.assertEqual([(c["nb_modules"], c["mppt"]) for c in design["chaines"]],
                         [(12, 1), (12, 1), (11, 2)])
        avant = _devis_deye(35, envoye_le=(2026, 11, 26), signe=True, lignes=[batterie])
        self.assertEqual(es.build_electrical_design(avant),
                         _etude_du_moteur(avant, False))
        self.assertEqual([c["nb_modules"] for c in
                          es.build_electrical_design(avant)["chaines"]], [7] * 5)


class ConceptionElectriqueEndpointTest(TestCase):
    def setUp(self):
        self.company = Company.objects.create(nom="Acme", slug="pv41-acme")
        self.other = Company.objects.create(nom="Autre", slug="pv41-autre")
        self.user = User.objects.create_user(
            username="pv41_resp", password="x",
            role_legacy="responsable", company=self.company)
        self.api = APIClient()
        self.api.force_authenticate(self.user)
        self.crm_client = Client.objects.create(
            company=self.company, nom="Client PV41", email="pv41@example.com")

    def _make_devis(self, company):
        devis = Devis.objects.create(
            company=company, reference="DV-PV41-%s" % company.id,
            client=self.crm_client,
            roof_layout={"_pans_geometry": [
                {"label": "Sud", "nb_panneaux": 20, "azimut_deg": 180,
                 "inclinaison_deg": 20}]},
            layout_hash="h-%s" % company.id)
        panneau = Produit.objects.create(
            company=company, nom="Panneau PV 550W mono",
            sku="PV41-PV-%s" % company.id, prix_vente=PRIX_PANNEAU_VENTE,
            prix_achat=PRIX_PANNEAU_ACHAT, quantite_stock=100)
        onduleur = Produit.objects.create(
            company=company, nom="Onduleur réseau 10kW triphasé",
            sku="PV41-OND-%s" % company.id, prix_vente=PRIX_ONDULEUR_VENTE,
            prix_achat=PRIX_ONDULEUR_ACHAT, quantite_stock=10)
        # PVFCH — les deux fiches techniques : sans elles le service REFUSE de
        # calculer (« never invent numbers »), et l'endpoint ne testerait plus
        # que le chemin de refus.
        FicheTechnique.objects.create(
            company=company, produit=panneau, type_fiche="module",
            pmax_wc=Decimal("550.00"), voc_v=Decimal("49.90"),
            isc_a=Decimal("14.02"), vmp_v=Decimal("41.80"),
            imp_a=Decimal("13.16"),
            temp_coeff_voc_pct_c=Decimal("-0.270"),
            temp_coeff_pmax_pct_c=Decimal("-0.350"))
        FicheTechnique.objects.create(
            company=company, produit=onduleur, type_fiche="onduleur",
            ond_ac_kw=Decimal("10.00"), ond_phases=3, ond_n_mppt=2,
            ond_mppt_v_min=Decimal("200.0"), ond_mppt_v_max=Decimal("950.0"),
            ond_v_max_abs=Decimal("1100.0"),
            ond_i_max_mppt_a=Decimal("26.0"),
            ond_rendement_euro_pct=Decimal("98.0"), ond_bat_aucune=True)
        LigneDevis.objects.create(
            devis=devis, produit=panneau, designation="Panneau PV 550W mono",
            quantite=20, prix_unitaire=PRIX_PANNEAU_VENTE)
        LigneDevis.objects.create(
            devis=devis, produit=onduleur,
            designation="Onduleur réseau 10kW triphasé",
            quantite=1, prix_unitaire=PRIX_ONDULEUR_VENTE)
        return devis

    def _url(self, devis):
        return ("/api/django/ventes/devis/%s/conception-electrique/"
                % devis.id)

    def test_post_corps_non_objet_400(self):
        # ENF11 — ``[null, null]`` recalculait l'étude « sans surcharge ».
        devis = self._make_devis(self.company)
        resp = self.api.post(self._url(devis), [None, None], format="json")
        self.assertEqual(resp.status_code, 400, resp.data)
        devis.refresh_from_db()
        self.assertIsNone(devis.electrical_design)

    def test_get_calcule_puis_persiste(self):
        devis = self._make_devis(self.company)
        self.assertIsNone(devis.electrical_design)
        resp = self.api.get(self._url(devis))
        self.assertEqual(resp.status_code, 200)
        self.assertEqual(set(resp.data), CLES_CONTRAT)
        devis.refresh_from_db()
        self.assertIsInstance(devis.electrical_design, dict)
        self.assertEqual(len(devis.electrical_design_hash), 64)

    def test_get_idempotent_par_empreinte(self):
        devis = self._make_devis(self.company)
        self.api.get(self._url(devis))
        devis.refresh_from_db()
        empreinte = devis.electrical_design_hash
        design = dict(devis.electrical_design)
        # Marqueur : si le second appel RÉÉCRIT, il disparaît.
        devis.electrical_design = {**design, "_temoin": True}
        devis.save(update_fields=["electrical_design"])

        resp = self.api.post(self._url(devis), {}, format="json")
        self.assertEqual(resp.status_code, 200)
        devis.refresh_from_db()
        self.assertEqual(devis.electrical_design_hash, empreinte)
        self.assertTrue(devis.electrical_design.get("_temoin"))

    def test_post_avec_surcharges_recalcule(self):
        devis = self._make_devis(self.company)
        self.api.get(self._url(devis))
        devis.refresh_from_db()
        empreinte = devis.electrical_design_hash

        resp = self.api.post(self._url(devis), {"ac_m": 33.0},
                             format="json")
        self.assertEqual(resp.status_code, 200)
        self.assertEqual(resp.data["parametres"]["ac_m"], 33.0)
        devis.refresh_from_db()
        self.assertNotEqual(devis.electrical_design_hash, empreinte)

    def test_etude_a_l_identique_aucune_trace_de_passe_outre(self):
        """C-APOD-008 — accepté : la même étude renvoyée ne trace rien."""
        from apps.ventes.tests.test_ydocf2_devis_freeze import (
            ENTETE_PASSE_OUTRE, make_directeur, traces_passe_outre)
        devis = self._make_devis(self.company)
        self.api.get(self._url(devis))
        Devis.objects.filter(pk=devis.pk).update(statut="accepte")
        api = APIClient()
        api.force_authenticate(make_directeur(self.company, "pv41_dir"))
        for corps, traces in (({}, 0), ({"ac_m": 33.0}, 1),
                              ({"ac_m": 33.0}, 1)):
            resp = api.post(self._url(devis), corps, format="json",
                            **ENTETE_PASSE_OUTRE)
            self.assertEqual(resp.status_code, 200, resp.data)
            self.assertEqual(traces_passe_outre(devis.pk), (traces, traces))

    def _cable_au_catalogue(self):
        categorie = Categorie.objects.create(company=self.company, nom="Câbles")
        for section in ("4", "6", "10"):
            Produit.objects.create(
                company=self.company, categorie=categorie, sku="PV41-CAB-%s" % section,
                nom="Câble solaire H1Z2Z2-K %s mm² (au mètre)" % section,
                prix_vente=Decimal("13"), prix_achat=Decimal("1"), quantite_stock=5000)

    def _boq(self, devis):
        return self.api.post("/api/django/ventes/devis/%s/ajouter-boq-electrique/" % devis.id,
                             {}, format="json")

    def test_surcharge_a_zero_aucune_ligne_de_cable_a_zero_metre(self):
        """De la surcharge à la LIGNE du devis : le câble DC part au métrage du forfait."""
        devis = self._make_devis(self.company)
        self._cable_au_catalogue()
        etude = self.api.post(self._url(devis), {"dc_m": 0}, format="json")
        self.assertEqual(etude.status_code, 200)
        w1 = next(c for c in etude.data["cables"] if c["repere"] == "W1")
        self.assertEqual(self._boq(devis).status_code, 200)
        ligne = devis.lignes.get(designation__contains="H1Z2Z2")
        self.assertEqual(float(ligne.quantite), es.DC_M_PAR_DEFAUT * w1["nb_conducteurs"])

    def test_devis_envoye_ou_accepte_garde_son_etude_et_sa_ligne_a_zero(self):
        """Ce qui est parti ne bouge pas : étude rangée à 0 m et ligne à 0 restent telles quelles."""
        devis = self._make_devis(self.company)
        self._cable_au_catalogue()
        design = copy.deepcopy(self.api.get(self._url(devis)).data)
        design["parametres"]["dc_m"] = 0.0
        design["source_entree"]["longueurs"] = es.SOURCE_SURCHARGE
        cable = next(b for b in design["bom"] if "H1Z2Z2" in b["designation"])
        cable["quantite"] = 0.0
        ligne = LigneDevis.objects.create(
            devis=devis, designation=cable["designation"], quantite=0, prix_unitaire=Decimal("13"),
            produit=Produit.objects.get(company=self.company, sku="PV41-CAB-6"))
        for statut in (Devis.Statut.ENVOYE, Devis.Statut.ACCEPTE):
            with self.subTest(statut=statut):
                Devis.objects.filter(pk=devis.pk).update(
                    statut=statut, electrical_design=design, electrical_design_hash="a" * 64)
                devis = Devis.objects.get(pk=devis.pk)
                total = devis.total_ht
                self.assertEqual(self.api.get(self._url(devis)).data, design)
                es.rendre_schema_du_devis(devis)
                boq = self._boq(devis)
                if statut == Devis.Statut.ACCEPTE:
                    self.assertEqual(boq.status_code, 409)
                    self.assertEqual(self.api.post(self._url(devis), {"dc_m": 0},
                                                   format="json").status_code, 409)
                devis = Devis.objects.get(pk=devis.pk)
                self.assertEqual(devis.electrical_design, design)
                self.assertEqual(devis.electrical_design_hash, "a" * 64)
                self.assertEqual(devis.lignes.get(pk=ligne.pk).quantite, 0)
                self.assertEqual(devis.lignes.filter(designation__contains="H1Z2Z2").count(), 1)
                self.assertEqual(devis.total_ht, total)

    def test_ne_touche_ni_statut_ni_lignes(self):
        devis = self._make_devis(self.company)
        statut, nb_lignes = devis.statut, devis.lignes.count()
        self.api.post(self._url(devis), {"phases": 1}, format="json")
        devis.refresh_from_db()
        self.assertEqual(devis.statut, statut)
        self.assertEqual(devis.lignes.count(), nb_lignes)

    def test_scope_societe(self):
        devis = self._make_devis(self.other)
        resp = self.api.get(self._url(devis))
        self.assertEqual(resp.status_code, 404)

    def test_role_insuffisant_refuse(self):
        devis = self._make_devis(self.company)
        technicien = User.objects.create_user(
            username="pv41_tech", password="x", role_legacy="technicien",
            company=self.company)
        api = APIClient()
        api.force_authenticate(technicien)
        resp = api.get(self._url(devis))
        self.assertIn(resp.status_code, (401, 403))

    def test_aucun_prix_dans_la_reponse(self):
        devis = self._make_devis(self.company)
        resp = self.api.get(self._url(devis))
        blob = json.dumps(resp.data, ensure_ascii=False, default=str).lower()
        interdits = ["prix", "marge"] + [
            str(int(montant)) for montant in (
                PRIX_PANNEAU_VENTE, PRIX_PANNEAU_ACHAT,
                PRIX_ONDULEUR_VENTE, PRIX_ONDULEUR_ACHAT)]
        for interdit in interdits:
            self.assertNotIn(interdit, blob)


from apps.ventes.tests import test_conception_lead as fabriques  # noqa: E402

#: Fabriques d'un vrai devis automatique (C&I et résidentiel), empruntées sans rejouer leurs tests.
_FabriquesDevis = fabriques._emprunt(
    fabriques.FigeageDevisAutoTests, "setUp", "_patcher", "_utilisateur", "_ci", "_fiches_ci",
    "_residentiel", "_fiches_residentielles")


class ChainesDuDevisCITest(_FabriquesDevis, TestCase):
    """D-CMP-1 — le schéma d'un devis C&I dessine les chaînes que le devis VEND. À 200 kWc il en
    dessinait 47 de 6 modules (204 A sur une entrée de 30 A) pour 16 vendues."""

    def _parc(self, company, *puissances):
        """Le catalogue ne propose plus que ces onduleurs (kW), fiches comprises : le 150 kW a
        9 entrées, le 100 kW en a 8, les autres 2 — trois modèles qu'aucun chiffre ne confond."""
        modele = Produit.objects.get(company=company, nom="Onduleur réseau Huawei 50kW Triphasé")
        fiche = modele.fiche_technique
        Produit.objects.filter(pk=modele.pk).update(is_archived=True)
        for kw in puissances:
            produit = Produit.objects.create(
                company=company, nom="Onduleur réseau Huawei %dkW Triphasé" % kw,
                prix_vente=Decimal(kw * 900), prix_achat=Decimal(kw * 600),
                role_devis="onduleur_reseau", garantie="10 ans constructeur")
            FicheTechnique.objects.create(
                company=company, produit=produit, type_fiche="onduleur", ond_ac_kw=Decimal(kw),
                ond_phases=3, ond_n_mppt={150: 9, 100: 8}.get(kw, 2),
                **{champ: getattr(fiche, champ) for champ in (
                    "ond_mppt_v_min", "ond_mppt_v_max", "ond_v_max_abs", "ond_i_max_mppt_a",
                    "ond_rendement_euro_pct")})
        for calibre in (40, 160, 250):
            disjoncteur = Produit.objects.create(
                company=company, nom="Disjoncteur AC %d A 4P" % calibre, role_ci="protection_ac",
                prix_vente=Decimal(calibre * 10), prix_achat=Decimal(calibre * 5))
            FicheTechnique.objects.create(
                company=company, produit=disjoncteur, type_fiche="protection", prot_cote="ac",
                prot_type="disjoncteur", prot_calibre_a=calibre, prot_poles=4)

    def _devis_ci(self, kwc, parc=()):
        """``(devis, découpes)`` : le devis automatique et ce que la composition a conçu en route
        (par nombre de modules et d'onduleurs)."""
        from unittest import mock

        from apps.ventes.moteur_ci import onduleurs
        from apps.ventes.services import build_devis_auto

        company, lead = self._ci(
            conso_mensuelle_kwh=Decimal(kwc) * 200, taille_souhaitee_kwc=Decimal(kwc),
            type_installation="industriel", categorie_commerciale=None,
            jours_ouverture=[1, 2, 3, 4, 5, 6], heure_debut=7, heure_fin=19)
        self._fiches_ci(company)
        if parc:
            self._parc(company, *parc)
        protection = Produit.objects.create(
            company=company, nom="Protection DC C&I", prix_vente=Decimal("500"),
            prix_achat=Decimal("100"), role_ci="protection_dc")
        FicheTechnique.objects.create(
            company=company, produit=protection, type_fiche="protection", prot_cote="dc")
        decoupes, concevoir = {}, onduleurs._combinaison_cablable

        def temoin(*args, **kwargs):
            quantites, sorties, alertes = concevoir(*args, **kwargs)
            if sorties:
                decoupes[sum(c["nb_modules"] for c in sorties), len(sorties)] = sorties
            return quantites, sorties, alertes

        with mock.patch.object(onduleurs, "_combinaison_cablable", temoin):
            devis = build_devis_auto(lead=lead, user=self._utilisateur(company), company=company)
        devis.refresh_from_db()
        return devis, decoupes

    def _quantite(self, devis, **filtre):
        return sum(int(li.quantite) for li in devis.lignes.filter(**filtre))

    def _verifier(self, kwc):
        devis, decoupes = self._devis_ci(kwc)
        design = devis.electrical_design
        chaines = design["chaines"]
        self.assertEqual(len(chaines), self._quantite(devis, designation="Protection DC par chaîne"))
        onduleurs = self._quantite(devis, designation__startswith="Onduleur")
        vendues = [longueur for c in decoupes[design["materiel"]["nb_modules"], onduleurs]
                   for e in c["entrees"] for longueur in [e["longueur"]] * e["nb_chaines"]]
        self.assertEqual(sorted(c["nb_modules"] for c in chaines), sorted(vendues))
        self.assertEqual(design["source_entree"]["chaines"], "devis")
        # Aucune entrée au-dessus de la limite de l'onduleur, aucun refus nouveau.
        limite = devis.lignes.filter(designation__startswith="Onduleur").first(
        ).produit.fiche_technique.ond_i_max_mppt_a
        imp = devis.lignes.filter(designation__startswith="Panneau").first(
        ).produit.fiche_technique.imp_a
        par_entree = Counter(c["mppt"] for c in chaines)
        self.assertLessEqual(max(par_entree.values()) * imp, limite)
        self.assertEqual(design["conformite"]["bloquants"], [])
        self.assertFalse([a for a in design["conformite"]["alertes"] if "écrêtage permanent" in a])
        # Un départ AC par onduleur, comme les disjoncteurs vendus.
        depart = next(p for p in design["protections"] if p["repere"] == "QAC1")
        self.assertEqual((depart["quantite"], depart["calibre"]), (onduleurs, "80 A / 400 V"))
        # Le document nomme l'onduleur et l'entrée de chaque chaîne.
        lues = es.schema_electrique_du_devis(devis)["options"]["sans_batterie"]["chaines"]
        self.assertEqual(len(lues), len(chaines))
        if onduleurs > 1:
            self.assertEqual({c["onduleur"] for c in lues}, set(range(1, onduleurs + 1)))
        return devis

    def test_60_kwc(self):
        self._verifier(60)

    def test_100_kwc(self):
        self._verifier(100)

    def test_200_kwc_seize_chaines_et_le_bordereau_ne_baisse_pas_le_total(self):
        devis = self._verifier(200)
        self.assertEqual(len(devis.electrical_design["chaines"]), 16)
        avant = devis.total_ht
        cables = list(devis.lignes.filter(designation__startswith="Câble").values_list("pk", flat=True))
        self.assertTrue(cables)
        from apps.ventes.domain.bordereau import ajouter_lignes_boq_electrique
        ajouter_lignes_boq_electrique(devis)
        self.assertGreaterEqual(Devis.objects.get(pk=devis.pk).total_ht, avant)
        self.assertEqual(devis.lignes.filter(pk__in=cables).count(), len(cables))

    def test_300_kwc(self):
        self._verifier(300)

    def test_500_kwc(self):
        self._verifier(500)

    def _document(self, devis):
        return es.schema_electrique_du_devis(devis)["options"]["sans_batterie"]

    def _departs(self, document):
        return [(o["clef"], o["repere"], o["calibre"], o["quantite"])
                for o in document["coffret_ac"]["organes"] if o["repere"].startswith("QAC")]

    def test_deux_modeles_chacun_son_onduleur_ses_entrees_son_depart(self):
        """1 × 150 kW + 1 × 100 kW, 17 entrées : le schéma disait « 4 × 150 kW », « 20 entrées ».
        225 kWc : au-delà de 323 modules (17 × 19, matériel DC de 1000 V) il faut 2 × 150 kW."""
        devis, _decoupes = self._devis_ci(225, parc=(100, 150))
        vendus = {li.designation: int(li.quantite)
                  for li in devis.lignes.filter(designation__startswith="Onduleur")}
        self.assertEqual(sorted(vendus.values()), [1, 1], vendus)
        document = self._document(devis)
        self.assertEqual(
            sorted((o["designation"], o["puissance_kw"], o["nombre"], o["nb_entrees"])
                   for o in document["onduleurs"]),
            [("Onduleur réseau Huawei 100kW Triphasé", 100, 1, 8),
             ("Onduleur réseau Huawei 150kW Triphasé", 150, 1, 9)])
        entrees = {o + 1: g["nb_entrees"] for o, g in enumerate(document["onduleurs"])}
        for chaine in document["chaines"]:
            self.assertLessEqual(chaine["entree"], entrees[chaine["onduleur"]])
        self.assertEqual(set(devis.electrical_design["materiel"]["onduleurs"][0]),
                         set(CONTRAT["materiel_facultatif"]["onduleurs"][0]))
        # Ib 216,5 A et 144,3 A : deux calibres, un disjoncteur chacun.
        self.assertEqual(self._departs(document), [
            ("disjoncteur_ac", "QAC1", "250 A / 400 V", 1),
            ("disjoncteur_ac#2", "QAC2", "160 A / 400 V", 1)])
        # Niveau « standard » : aucun calibre, organe ajouté compris.
        masque = es.schema_electrique_du_devis(devis, standard=True)["options"]["sans_batterie"]
        self.assertEqual({o["calibre"] for o in masque["coffret_ac"]["organes"]}, {None})
        self.assertTrue(all(c["conforme"] for c in devis.electrical_design["chaines"]))

    def test_un_seul_modele_un_seul_groupe(self):
        """N × 25 kW : un groupe, les 2 entrées de SA fiche, un disjoncteur par onduleur."""
        devis, _decoupes = self._devis_ci(100, parc=(25,))
        vendus = self._quantite(devis, designation__startswith="Onduleur")
        self.assertGreater(vendus, 2)
        document = self._document(devis)
        self.assertEqual([(o["puissance_kw"], o["nombre"], o["nb_entrees"])
                          for o in document["onduleurs"]], [(25, vendus, 2)])
        self.assertEqual([(calibre, nombre) for _c, _r, calibre, nombre in self._departs(document)],
                         [("40 A / 400 V", vendus)])

    def test_calepinage_lie_ses_chaines_sinon_celles_du_devis(self):
        """D-ACAL-131 / D-ACAL-141 — le calepinage lié EST la conception : même toiture, même
        onduleur, le schéma lit SES chaînes ; sans calepinage lié, celles que le devis vend."""
        from unittest import mock

        from core.electrique.schema_electrique import chaines_colorees
        devis, _decoupes = self._devis_ci(60)
        seul = self._document(devis)
        self.assertEqual(seul["source"], "conception_devis")
        groupe = seul["onduleurs"][0]
        self.assertEqual(groupe["nombre"], 2)
        # Le calepinage sert N × les entrées de l'appareil (``services/chaines.py``).
        plan = dict(seul, source="calepinage", onduleurs=[
            dict(groupe, nb_entrees=groupe["nb_entrees"] * groupe["nombre"])],
            chaines=chaines_colorees([{"numero": 7, "nb_panneaux": 11, "entree": 1}]))
        autre = dict(plan, onduleurs=[dict(plan["onduleurs"][0], designation="Autre")])
        for lie, source in ((plan, "calepinage"), (autre, "conception_devis")):
            with mock.patch("apps.calepinage.selectors.calepinage_du_devis",
                            return_value=object()), \
                    mock.patch("apps.ventes.selectors_calepinage._conception_a_jour",
                               return_value=True), \
                    mock.patch("apps.calepinage.selectors.schema_electrique_du_calepinage",
                               return_value=lie):
                document = self._document(devis)
            self.assertEqual(document["source"], source)
            self.assertEqual(document["chaines"],
                             plan["chaines"] if lie is plan else seul["chaines"])

    def test_ond_1_est_le_premier_onduleur_du_devis(self):
        """« Ond. 1 » suit l'ordre des lignes, jamais l'identifiant du produit au catalogue."""
        devis, _decoupes = self._devis_ci(225, parc=(100, 150))
        for premier, second in ((150, 100), (100, 150)):
            for rang, kw in enumerate((premier, second)):
                devis.lignes.filter(designation="Onduleur réseau Huawei %dkW Triphasé" % kw).update(
                    ordre=rang)
            devis.lignes.exclude(designation__startswith="Onduleur").update(ordre=9)
            devis = Devis.objects.get(pk=devis.pk)
            es.build_electrical_design(devis)
            document = self._document(devis)
            self.assertEqual([o["puissance_kw"] for o in document["onduleurs"]], [premier, second])
            entrees = {c["entree"] for c in document["chaines"] if c["onduleur"] == 1}
            self.assertEqual(max(entrees), {150: 9, 100: 8}[premier])

    def test_le_disjoncteur_de_sortie_n_est_pas_un_onduleur(self):
        """« Disjoncteur AC … — sortie Onduleur … » porte le mot, jamais la fiche."""
        devis, _decoupes = self._devis_ci(60)
        sorties = devis.lignes.filter(designation__contains="sortie Onduleur")
        self.assertTrue(sorties.exists())
        vendus = self._quantite(devis, designation__startswith="Onduleur")
        self.assertEqual([o["nombre"] for o in self._document(devis)["onduleurs"]], [vendus])
        # Le rôle figé par les mots-clés, sans article au catalogue : toujours un organe.
        sorties.update(produit=None, role_devis="onduleur_reseau")
        devis = Devis.objects.get(pk=devis.pk)
        self.assertEqual([o["nombre"] for o in self._document(devis)["onduleurs"]], [vendus])

    def test_signe_avant_la_date_et_saisie_gardent_le_calcul_d_avant(self):
        """D-ACAL-194 : signé électroniquement avant la règle ⇒ l'étude d'hier ; une longueur de
        chaîne SAISIE gagne sur la découpe du devis."""
        from unittest import mock

        devis, _decoupes = self._devis_ci(60)
        self.assertTrue(es.construire_entree(devis).onduleurs_imposes)
        self.assertFalse(es.construire_entree(devis, {"longueur_chaine_forcee": 17}).onduleurs_imposes)
        with mock.patch("apps.ventes.domain.regles_calcul.chaines_inegales_ouvertes",
                        return_value=False):
            self.assertFalse(es.construire_entree(devis).onduleurs_imposes)

    def test_residentiel_ni_chaines_imposees_ni_cle_nouvelle(self):
        from apps.ventes.services import build_devis_auto

        company, lead = self._residentiel(facture_hiver=Decimal("1800"))
        self._fiches_residentielles(company)
        devis = build_devis_auto(lead=lead, user=self._utilisateur(company), company=company)
        devis.refresh_from_db()
        self.assertEqual(es.construire_entree(devis).onduleurs_imposes, ())
        self.assertNotIn("chaines", devis.electrical_design["source_entree"])
        self.assertNotIn("mppt_par_onduleur", devis.electrical_design["materiel"]["onduleur"])


#: D-HYB-1 — aides du test du ratio côté calepinage, lues par le MODULE (jamais ses classes
#: au niveau du module : le chargeur de tests les rejouerait ici) et jamais recopiées.
from apps.calepinage.services.electrique import SOURCE_BORNE_CAPACITE  # noqa: E402
from apps.calepinage.tests import test_elec_ratio_dc_ac as ratio_calepinage  # noqa: E402

NOM_SANS_HYBRIDE = 'Deye SUN-20K-SG01HP3-EU-AM2'  # référence constructeur, sans le mot « hybride »


class VerdictHybrideCalepinageDevisTest(SimpleTestCase):
    """D-HYB-1 (lead 1742) — déplacés de ``apps/calepinage/tests/test_elec_ratio_dc_ac.py``
    (cliquet ACAL1009 : le calepinage ne lit ventes que par ses portes) : le verdict du
    calepinage comparé au moteur de devis C&I, et la porte du moteur
    (``conception.porte_calepinage``) qui juge une pose sur un autre onduleur — par son NOM
    quand la ligne n'a pas de désignation, par son RÔLE quand le nom ne dit pas « hybride »."""

    def test_meme_verdict_que_le_moteur_de_devis(self):
        """D-HYB-1 (lead 1742) — même module, même compte, même hybride : le calepinage et le
        moteur de devis C&I (``moteur_ci.onduleurs._capacite_kwc``, LA règle du noyau) disent
        tous deux oui ou tous deux non, la capacité publiée au-dessus, au-dessous ou absente."""
        from apps.ventes.moteur_ci.onduleurs import _capacite_kwc
        from core.electrique.onduleurs import bornes_dc_ac

        haute = bornes_dc_ac().borne_usuelle.valeur
        for dc_max, nom, role in ((40.0, 'Onduleur hybride Deye 20 kW', ''), (30.0, 'Onduleur hybride Deye 20 kW', ''),
                                  (None, 'Onduleur hybride Deye 20 kW', ''),
                                  (40.0, 'Deye SUN-20K-SG01HP3', 'onduleur_hybride')):  # D-HYB-1 : le rôle
            fiche = {} if dc_max is None else {'dc_max_kwc': dc_max}
            bloc, _m, verdict, controle = ratio_calepinage.UnSeulVerdictTest._trois(
                self, ratio_calepinage._conception(48, 20.0, designation=nom, role=role, **fiche))
            devis = _capacite_kwc({'kw_ac': 20.0, 'dc_max_kwc': dc_max, '_fiche_fait_foi': True},
                                  haute)[0] >= bloc['puissance_dc_kwc'] - 1e-9
            self.assertEqual(verdict['conforme'], devis, dc_max)
            self.assertEqual(bloc['dans_bornes'], devis, dc_max)
            self.assertEqual(controle['etat'], 'ok' if devis else 'a_regler', dc_max)

    def test_hybride_sans_designation_juge_a_sa_fiche(self):
        from types import SimpleNamespace
        from unittest import mock

        from apps.ventes.conception import porte_calepinage as porte

        design = {'ratio_dc_ac': 1.72, 'chaines': [], 'materiel': {'onduleur': {'designation': None}}}
        lignes = [{'produit': 7, 'designation': None, 'quantite': 1}]
        fiche = {'ac_kw': 20.0, 'dc_max_kwc': 40.0}
        produit = SimpleNamespace(nom='Deye hybride 20 kW', role_devis='')
        with mock.patch.object(porte, '_onduleur_lu', return_value=(fiche, produit)), mock.patch.object(
                porte, '_reglages_electriques', return_value={}):
            verdicts = porte.verdicts_electriques(object(), design, lignes, 34.32)
        self.assertIs(verdicts['ratio_dc_ac']['conforme'], True)
        self.assertEqual(verdicts['ratio_dc_ac']['borne_source'], SOURCE_BORNE_CAPACITE)
        self.assertIn('fiche constructeur : 40 kWc au plus', verdicts['ratio_dc_ac']['detail'])
        self.assertIs(verdicts['capacite_hybride']['conforme'], True)

    def test_lot90_le_ratio_se_lit_sur_tous_les_onduleurs_retenus(self):
        """Lot 90, A14 — 15 × 20 kW et 291,72 kWc : 0,97, jamais 14,59 (le champ entier sur un seul appareil)."""
        from types import SimpleNamespace
        from unittest import mock

        from apps.ventes.conception import porte_calepinage as porte

        fiches = {7: ({'ac_kw': 20.0, 'dc_max_kwc': 40.0}, SimpleNamespace(nom='Hybride 20 kW', role_devis='')),
                  8: ({'ac_kw': 10.0}, SimpleNamespace(nom='Réseau 10 kW', role_devis=''))}

        def ratio(lignes, servi=14.586):
            design = {'ratio_dc_ac': servi, 'chaines': [],
                      'materiel': {'onduleur': {'designation': 'Hybride 20 kW', 'ac_kw': 20.0}}}
            with mock.patch.object(porte, '_onduleur_lu', side_effect=lambda _c, pk: fiches[pk]), mock.patch.object(
                    porte, '_reglages_electriques', return_value={}):
                return porte.verdicts_electriques(object(), design, lignes, 291.72)['ratio_dc_ac']
        quinze = [{'produit': 7, 'designation': 'Hybride 20 kW', 'quantite': 15}]
        juge = ratio(quinze)
        self.assertEqual((juge['valeur'], juge['conforme']), (0.972, True))
        self.assertIn('dans la capacité publiée', juge['detail'])
        self.assertIn('600 kWc au plus', juge['detail'])
        # Deux modèles : la somme de LEURS puissances, jamais celle du premier.
        melange = [dict(quinze[0], quantite=10), {'produit': 8, 'designation': 'Réseau 10 kW', 'quantite': 10}]
        self.assertEqual(ratio(melange)['valeur'], 0.972)
        # Une pose qui ne raccorde qu'une partie du champ garde SON ratio, plus bas.
        self.assertEqual(ratio(quinze, servi=0.5)['valeur'], 0.5)

    def test_pose_sur_un_autre_onduleur_par_son_role(self):
        from types import SimpleNamespace
        from unittest import mock

        from apps.ventes.conception import porte_calepinage as porte

        design = {'ratio_dc_ac': 1.72, 'chaines': [], 'materiel': {'onduleur': {'designation': NOM_SANS_HYBRIDE}}}
        lignes = [{'produit': 7, 'designation': NOM_SANS_HYBRIDE, 'quantite': 1}]
        fiche = {'ac_kw': 20.0, 'dc_max_kwc': 40.0}
        produit = SimpleNamespace(nom=NOM_SANS_HYBRIDE, role_devis='onduleur_hybride')
        with mock.patch.object(porte, '_onduleur_lu', return_value=(fiche, produit)) as lu, mock.patch.object(
                porte, '_reglages_electriques', return_value={}):
            verdicts = porte.verdicts_electriques(object(), design, lignes, 34.32)
        self.assertEqual(lu.call_count, 1)  # une seule lecture du produit (fiche, nom, rôle)
        self.assertIs(verdicts['ratio_dc_ac']['conforme'], True)
        self.assertEqual(verdicts['ratio_dc_ac']['borne_source'], SOURCE_BORNE_CAPACITE)
        self.assertIs(verdicts['capacite_hybride']['conforme'], True)
