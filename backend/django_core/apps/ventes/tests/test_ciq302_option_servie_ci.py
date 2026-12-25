"""CIQ302 — devis C&I à deux options : l'offre RÉSEAU seule est l'offre
principale ; la batterie est une option qui ne montre que la valeur chiffrée
par le moteur.

Avant : ``builder`` faisait de l'option AVEC le tableau, les totaux et
``display_total`` dès qu'il y avait deux options, pendant que la couverture
C&I imprimait l'économie de l'option SANS — couverture et page 3 se
contredisaient (C3-05, C3-VA-03). Le noyau (``option_effective``) suivait la
même règle AVEC.

Après (convention 5) : commercial / industriel → ``option_servie = 'sans'`` ;
``all_items`` / ``totaux_all`` / ``display_total`` décrivent l'offre réseau ;
``option_effective`` = SANS dans le MÊME commit (jumeau, leçon QJR400) ; le
panier batterie part dans ``option_batterie``. L'option acceptée et un
scénario mono déclaré gardent la priorité. Le résidentiel ne bouge pas.

Run:
    docker compose exec django_core python manage.py test \
        apps.ventes.tests.test_ciq302_option_servie_ci -v 2
"""
from decimal import Decimal

from django.test import SimpleTestCase, TestCase

from apps.ventes.tests import test_ciq120_devis_auto_ci as _t120
from apps.ventes.utils import options as opts_mod

LIGNES_DEUX_OPTIONS = [
    ('Onduleur réseau Huawei 10kW Triphasé', '1', '11700'),
    ('Onduleur hybride Deye 10kW Triphasé', '1', '24000'),
    ('Panneau Canadien Solar 710W', '14', '1100'),
    ('Batterie Dyness 10 kWh', '1', '14000'),
    ('Structures acier', '14', '375'),
    ('Installation', '1', '4000'),
]


class _Devis:
    def __init__(self, mode):
        self.mode_installation = mode


class TestRegleDuNoyau(SimpleTestCase):
    """La règle partagée moteur ↔ noyau (aucune BD)."""

    def test_ci_met_en_avant_l_offre_reseau(self):
        for mode in ('commercial', 'industriel', ' Industriel '):
            with self.subTest(mode=mode):
                self.assertEqual(opts_mod.option_mise_en_avant(_Devis(mode)),
                                 opts_mod.SANS_BATTERIE)

    def test_residentiel_et_autres_gardent_avec(self):
        for mode in ('residentiel', 'agricole', '', None):
            with self.subTest(mode=mode):
                self.assertEqual(opts_mod.option_mise_en_avant(_Devis(mode)),
                                 opts_mod.AVEC_BATTERIE)


class TestOptionServieCI(TestCase):
    """``build_quote_data`` RÉEL (jamais mocké) + noyau monnaie."""

    def setUp(self):
        from apps.ventes.tests._quote_engine_common import (
            make_client, make_company, make_user)
        self.company = make_company()
        self.user = make_user(self.company)
        self.client_obj = make_client(self.company)

    def _devis(self, mode, reference, etude=None):
        from apps.ventes.tests._quote_engine_common import (
            DEUX_OPTIONS, make_devis)
        devis = make_devis(self.company, self.user, self.client_obj,
                           LIGNES_DEUX_OPTIONS, reference=reference,
                           etude_params=dict(etude or DEUX_OPTIONS))
        devis.mode_installation = mode
        devis.save(update_fields=['mode_installation'])
        return devis

    def _data(self, devis):
        from apps.ventes.models import Devis
        from apps.ventes.quote_engine.builder import build_quote_data
        return build_quote_data(Devis.objects.get(pk=devis.pk),
                                {'pdf_mode': 'full'})

    @staticmethod
    def _designations(rows):
        return sorted(r['designation'] for r in rows)

    def test_ci_deux_options_sert_le_reseau_seul(self):
        from apps.ventes.models import Devis
        for mode in ('commercial', 'industriel'):
            with self.subTest(mode=mode):
                devis = self._devis(mode, f'DEV-CIQ302-{mode[:3].upper()}')
                data = self._data(devis)
                self.assertTrue(data['deux_options'])
                self.assertEqual(data['option_servie'], 'sans')
                self.assertEqual(data['display_total'],
                                 data['totaux_sans']['ttc'])
                self.assertEqual(data['totaux_all']['ttc'],
                                 data['totaux_sans']['ttc'])
                self.assertEqual(self._designations(data['all_items']),
                                 self._designations(data['sans_items']))
                self.assertFalse(any('Batterie' in r['designation']
                                     for r in data['all_items']))
                ob = data['option_batterie']
                self.assertEqual(ob['totaux'], data['totaux_avec'])
                self.assertTrue(any('Batterie' in r['designation']
                                    for r in ob['lignes']))
                self.assertIsNone(ob['valeur_chiffree'])
                self.assertTrue(ob['motif'])
                # Noyau monnaie : la MÊME option, le MÊME nombre.
                frais = Devis.objects.get(pk=devis.pk)
                self.assertEqual(opts_mod.option_effective(frais),
                                 opts_mod.SANS_BATTERIE)
                self.assertEqual(Decimal(str(frais.total_ttc)),
                                 Decimal(str(data['display_total'])))

    def test_ci_accepte_sur_avec_garde_avec(self):
        from apps.ventes.models import Devis
        devis = self._devis('industriel', 'DEV-CIQ302-ACC')
        Devis.objects.filter(pk=devis.pk).update(
            option_acceptee=opts_mod.AVEC_BATTERIE)
        frais = Devis.objects.get(pk=devis.pk)
        self.assertEqual(opts_mod.option_effective(frais),
                         opts_mod.AVEC_BATTERIE)
        data = self._data(devis)
        self.assertEqual(data['option_servie'], 'avec')
        self.assertEqual(data['display_total'], data['totaux_avec']['ttc'])
        self.assertNotIn('option_batterie', data)

    def test_ci_scenario_mono_avec_garde_la_priorite(self):
        from apps.ventes.models import Devis
        devis = self._devis('commercial', 'DEV-CIQ302-MONO',
                            {'scenario': 'Avec batterie'})
        frais = Devis.objects.get(pk=devis.pk)
        # Le scénario mono décide (QJR400) : jamais l'offre réseau imposée.
        self.assertNotEqual(opts_mod.option_effective(frais),
                            opts_mod.SANS_BATTERIE)
        data = self._data(devis)
        self.assertNotIn('option_servie', data)
        self.assertEqual(data['display_total'], data['totaux_avec']['ttc'])

    def test_residentiel_deux_options_inchange(self):
        """Non-régression : un résidentiel à deux options titre AVEC."""
        from apps.ventes.models import Devis
        devis = self._devis('residentiel', 'DEV-CIQ302-RES')
        data = self._data(devis)
        self.assertTrue(data['deux_options'])
        self.assertNotIn('option_servie', data)
        self.assertNotIn('option_batterie', data)
        self.assertEqual(data['display_total'], data['totaux_avec']['ttc'])
        self.assertEqual(
            opts_mod.option_effective(Devis.objects.get(pk=devis.pk)),
            opts_mod.AVEC_BATTERIE)

    def test_repli_sans_moteur_suit_la_meme_regle(self):
        devis = self._devis('commercial', 'DEV-CIQ302-REPLI')
        data = self._data(devis)
        repli = opts_mod.totaux_affichage_repli(devis)
        self.assertEqual(repli['nb_options'], 2)
        self.assertAlmostEqual(repli['total'],
                               float(data['totaux_sans']['ttc']), places=2)

    def test_echappement_option_batterie_un_seul(self):
        from apps.ventes.quote_engine.builder import echapper_textes_client
        devis = self._devis('industriel', 'DEV-CIQ302-ESC')
        sortie = echapper_textes_client(self._data(devis))
        self.assertIs(sortie['option_batterie']['lignes'],
                      sortie['avec_items'])


# ── CPDF1 / CPDF10 — la synthèse C&I lit les chiffres de l'option SERVIE ────

def _economie_complete(total_mad, retour_ans):
    """Un ``economie_ci`` calculé à la forme complète (base, flux,
    indicateurs) — ce que la page finance lit."""
    return {"statut": "calcule", "base": "ht",
            "economie_annee1": {"total_mad": total_mad,
                                "total_mad_ttc": total_mad * 1.2},
            "flux_ht": [{"annee": 1, "cumul_mad": total_mad}],
            "indicateurs": {"retour_ans": retour_ans},
            "remplacements": []}


def _option_avec(**surcharges):
    """``etude_ci.option_avec`` à la forme servie
    (``domain/etude_ci_batterie._bloc``)."""
    mois = [{"mois": m, "production_kwh": 12000, "consommation_kwh": 15000,
             "autoconso_kwh": 11000, "surplus_kwh": 1000}
            for m in range(1, 13)]
    bloc = {
        "kwc": 80.0, "nb_panneaux": 140,
        "batterie": {"capacite_utile_kwh": 92.2, "besoin_nocturne_kwh": 100},
        "bilan": {"production_kwh": 144000, "autoconso_kwh": 132000,
                  "surplus_kwh": 12000, "injecte_valorise_kwh": 0,
                  "non_valorise_kwh": 12000, "taux_autoconso": 0.917,
                  "taux_couverture": 0.733, "par_mois": mois,
                  "batterie": {"capacite_utile_kwh": 92.2,
                               "restitue_kwh_an": 31000}},
        "economie_ci": _economie_complete(95767.0, 4.2),
        "economie_annuelle_mad": 95767.0,
        "retour_simple_ans": 4.9,
    }
    bloc.update(surcharges)
    return bloc


def _data_ci(option_servie="avec", option_avec=True, **surcharges):
    from apps.ventes.tests.test_ciq303_synthese_ci_coeur import (
        _data, _etude_ci)
    etude = _etude_ci(taille={"retenue_kwc": 55.0})
    etude["bilan"]["par_mois"] = [
        {"mois": m, "production_kwh": 8000, "consommation_kwh": 15000,
         "autoconso_kwh": 5800, "surplus_kwh": 2200} for m in range(1, 13)]
    if option_avec:
        etude["option_avec"] = (_option_avec() if option_avec is True
                                else option_avec)
    data = _data(etude, option_servie=option_servie, sans_ok=True,
                 avec_ok=True, puissance_kwc_sans=55.0,
                 puissance_kwc_avec=80.0, total_sans=157700.0,
                 total_avec=473100.0,
                 economie_ci=_economie_complete(53123.0, 3.0),
                 jalons_paiement=[
                     {"jalon": "commande", "pct": 40, "montant_ttc": 63080.0},
                     {"jalon": "livraison_materiel", "pct": 50,
                      "montant_ttc": 78850.0},
                     {"jalon": "mise_en_service", "pct": 10,
                      "montant_ttc": 15770.0}])
    data.update(surcharges)
    return data


class TestCpdf1OptionAvecServie(SimpleTestCase):
    """CPDF1 — option « avec batterie » servie : production, énergie,
    argent et échéancier de CETTE option, jamais ceux de l'offre sans."""

    def setUp(self):
        # Le drapeau « règles d'avant » est une ContextVar posée sans être retirée :
        # un test antérieur du même processus la laissait vraie (PR 1725, shard 1).
        super().setUp()
        from apps.ventes.quote_engine.montants import poser_regles_origine
        poser_regles_origine(False)

    def _s(self, data):
        from apps.ventes.quote_engine.ci.synthese import synthese_ci
        return synthese_ci(data)

    def test_chiffres_de_l_option_avec(self):
        s = self._s(_data_ci())
        self.assertEqual(s["option_servie"], "avec_batterie")
        self.assertEqual(s["systeme"]["kwc"], 80)
        self.assertEqual(s["systeme"]["production_kwh_an"], 144000)
        self.assertEqual(s["energie"]["taux_autoconso_pct"], 91.7)
        self.assertEqual(s["energie"]["taux_couverture_pct"], 73.3)
        self.assertEqual(s["energie"]["par_mois"][0]["production_kwh"], 12000)
        self.assertEqual(s["energie"]["surplus"]["kwh_an"], 12000)
        self.assertEqual(s["argent"]["economie_annee1"]["total_mad"], 95767.0)
        self.assertEqual(s["argent"]["indicateurs"]["retour_ans"], 4.2)
        self.assertNotIn("53123", str(s["argent"]))

    def test_echeancier_sur_le_total_avec(self):
        ech = self._s(_data_ci())["echeancier"]
        self.assertEqual([j["pct"] for j in ech], [40, 50, 10])
        self.assertEqual([j["montant_ttc"] for j in ech],
                         [189240.0, 236550.0, 47310.0])
        self.assertAlmostEqual(sum(j["montant_ttc"] for j in ech),
                               473100.0, 2)

    def test_sans_economie_de_l_option_argent_omis(self):
        from apps.ventes.quote_engine.ci.synthese import (
            MOTIF_ARGENT_OPTION_AVEC)
        for economie in (None, {"statut": "calcule",
                                "economie_annee1": {"total_mad": 1.0}}):
            with self.subTest(economie=economie):
                s = self._s(_data_ci(option_avec=_option_avec(
                    economie_ci=economie)))
                self.assertNotIn("argent", s)
                motifs = {o["bloc"]: o["motif"] for o in s["omissions"]}
                self.assertEqual(motifs["argent"], MOTIF_ARGENT_OPTION_AVEC)

    def test_argent_avec_economie_ci_et_son_flux_25_ans(self):
        """CMP6 — ``option_avec.economie_ci`` (sortie de ``valoriser`` :
        tarif, économie an 1, sans flux) complété de ``economie_flux``
        (forme ``economie_ci_options.flux_option_avec``)."""
        valorise = {"statut": "calcule", "motifs_omission": [],
                    "tarif": {"origine": "declare_facture"},
                    "economie_annee1": {"total_mad": 95767.0,
                                        "total_mad_ttc": 114920.4},
                    "facture_avant": None, "facture_apres": None,
                    "revente": None, "hypotheses": [],
                    "vue_interne": {"secret": 1}}
        flux = {"base": "ht", "motif_base": "TVA récupérable déclarée",
                "flux_ht": [{"annee": 1, "cumul_mad": -300000.0}],
                "flux_ttc": None, "jalons": [],
                "indicateurs": {"tri_pct": 18.2, "retour_ans": 5,
                                "retour_dixieme_ans": 4.6},
                "remplacements": [{"composant": "batterie", "annee": 12,
                                   "montant_ht_mad": 140000.0,
                                   "montant_ttc_mad": 168000.0,
                                   "source": "fiche"}],
                "om": None, "entretien": None}
        s = self._s(_data_ci(option_avec=_option_avec(
            economie_ci=valorise, economie_flux=flux)))
        argent = s["argent"]
        self.assertEqual(argent["economie_annee1"]["total_mad"], 95767.0)
        self.assertEqual(argent["base"], "ht")
        self.assertEqual(argent["indicateurs"]["retour_dixieme_ans"], 4.6)
        self.assertEqual(argent["remplacements"][0]["composant"], "batterie")
        self.assertEqual(argent["flux_ht"], flux["flux_ht"])
        self.assertNotIn("vue_interne", argent)
        # Le flux seul, sans ``economie_ci`` calculé : argent omis.
        s = self._s(_data_ci(option_avec=_option_avec(
            economie_ci=None, economie_flux=flux)))
        self.assertNotIn("argent", s)

    def test_sous_serie_absente_omise_jamais_empruntee(self):
        avec = _option_avec()
        del avec["bilan"]["par_mois"]
        del avec["bilan"]["surplus_kwh"]
        s = self._s(_data_ci(option_avec=avec))
        self.assertNotIn("par_mois", s["energie"])
        self.assertNotIn("surplus", s["energie"])
        self.assertEqual(s["energie"]["taux_couverture_pct"], 73.3)

    def test_taux_de_l_option_dans_la_valeur_chiffree(self):
        s = self._s(_data_ci(option_servie="sans", option_batterie={
            "totaux": {"ttc": 473100.0}, "valeur_chiffree": None}))
        valeur = s["option_batterie"]["valeur_chiffree"]
        self.assertEqual(valeur["taux_couverture_pct"], 73.3)
        self.assertEqual(valeur["taux_autoconso_pct"], 91.7)

    def test_offre_sans_et_les_deux_inchangees(self):
        s = self._s(_data_ci(option_servie="sans"))
        self.assertEqual(s["systeme"]["production_kwh_an"], 95425)
        self.assertEqual(s["energie"]["taux_couverture_pct"], 46.6)
        self.assertEqual(s["argent"]["economie_annee1"]["total_mad"], 53123.0)
        self.assertEqual([j["montant_ttc"] for j in s["echeancier"]],
                         [63080.0, 78850.0, 15770.0])

    def test_avec_sans_option_avec_servie_inchange(self):
        s = self._s(_data_ci(option_avec=False))
        # L'étude décrit 55 kWc, l'option servie 80 : rien d'emprunté.
        self.assertIsNone(s["systeme"]["production_kwh_an"])
        self.assertNotIn("energie", s)


class TestEcheancierMadOptionAvec(SimpleTestCase):
    """ERR-AGNR-ECHEANCIER-CI — jalons calculés sur l'option servie : la tranche
    saisie en MAD garde son montant ; niveau d'avant : ce que le client a reçu."""

    def setUp(self):
        # Le drapeau « règles d'avant » est une ContextVar posée sans être retirée :
        # un test antérieur du même processus la laissait vraie (PR 1725, shard 1).
        super().setUp()
        from apps.ventes.quote_engine.montants import poser_regles_origine
        poser_regles_origine(False)

    JALONS = [
        {"jalon": "commande", "pct": 1.27, "montant_ttc": 6000.0},
        {"jalon": "livraison_materiel", "pct": 50, "montant_ttc": 236550.0},
        {"jalon": "mise_en_service", "pct": 48.73, "montant_ttc": 230550.0}]

    def _montants(self, **surcharges):
        from apps.ventes.quote_engine.ci.synthese import synthese_ci
        s = synthese_ci(_data_ci(jalons_paiement=self.JALONS, **surcharges))
        return [j["montant_ttc"] for j in s["echeancier"]]

    def test_tranche_en_mad_gardee_sur_le_meme_total(self):
        self.assertEqual(self._montants(), [6000.0, 236550.0, 230550.0])

    def test_devis_sous_le_niveau_8_garde_la_repartition_par_pct(self):
        premier, *_reste, dernier = self._montants(regles_echeancier_historique=True)
        self.assertEqual(premier, 6008.37)
        self.assertEqual(dernier, 230541.63)

    def test_total_different_reparti_par_pct(self):
        premier, *_reste = self._montants(total_avec=500000.0)
        self.assertEqual(premier, 6350.0)


class TestCpdf10EcheancierAuReliquat(SimpleTestCase):
    """CPDF10 — pourcentages imprimés = montants : le dernier jalon imprime
    le reliquat quand le réglage ne somme pas à 100."""

    def setUp(self):
        # Le drapeau « règles d'avant » est une ContextVar posée sans être retirée :
        # un test antérieur du même processus la laissait vraie (PR 1725, shard 1).
        super().setUp()
        from apps.ventes.quote_engine.montants import poser_regles_origine
        poser_regles_origine(False)

    def _s(self, data):
        from apps.ventes.quote_engine.ci.synthese import synthese_ci
        return synthese_ci(data)

    def test_jalons_50_39_10_dernier_au_reliquat(self):
        data = _data_ci(option_servie="sans", jalons_paiement=[
            {"jalon": "commande", "pct": 50, "montant_ttc": 78850.0},
            {"jalon": "livraison_materiel", "pct": 39,
             "montant_ttc": 61503.0},
            {"jalon": "mise_en_service", "pct": 10, "montant_ttc": 17347.0}])
        ech = self._s(data)["echeancier"]
        self.assertEqual([j["pct"] for j in ech], [50, 39, 11])
        self.assertEqual([j["montant_ttc"] for j in ech],
                         [78850.0, 61503.0, 17347.0])

    def test_somme_a_cent_inchangee(self):
        ech = self._s(_data_ci(option_servie="sans"))["echeancier"]
        self.assertEqual([j["pct"] for j in ech], [40, 50, 10])

    def test_repli_payment_terms_au_reliquat(self):
        data = _data_ci(option_servie="sans", jalons_paiement=None,
                        payment_terms={"acompte": 50, "materiel": 39,
                                       "solde": 10})
        ech = self._s(data)["echeancier"]
        self.assertEqual([j["pct"] for j in ech], [50, 39, 11])
        self.assertAlmostEqual(ech[-1]["montant_ttc"] / 157700.0 * 100, 11, 6)


class TestCpdfNiveauRegles3(SimpleTestCase):
    """CPDF — les corrections de CHIFFRE du PDF C&I ne touchent que les
    nouveaux rendus (``regles_au_moins(devis, REGLES_CORRIGEES_2710)``) : un
    devis envoyé avant (``data['regles_avant_2710']``, posé par le builder et
    relu par chaque renderer) imprime ce que le client a reçu."""

    def setUp(self):
        from apps.ventes.quote_engine.montants import poser_regles_origine
        poser_regles_origine(False, avant_2710=True)
        self.addCleanup(poser_regles_origine, False)

    def _s(self, data):
        from apps.ventes.quote_engine.ci.synthese import synthese_ci
        return synthese_ci(data)

    def test_option_avec_servie_garde_les_chiffres_imprimes(self):
        s = self._s(_data_ci())
        # Avant CPDF1 : l'étude décrit 55 kWc, l'option servie 80 — production
        # omise (AMOT62), argent et échéancier de l'offre servie au builder.
        self.assertIsNone(s["systeme"]["production_kwh_an"])
        self.assertEqual(s["argent"]["economie_annee1"]["total_mad"], 53123.0)
        self.assertEqual([j["montant_ttc"] for j in s["echeancier"]],
                         [63080.0, 78850.0, 15770.0])

    def test_echeancier_garde_ses_pourcentages(self):
        data = _data_ci(option_servie="sans", jalons_paiement=[
            {"jalon": "commande", "pct": 50, "montant_ttc": 78850.0},
            {"jalon": "livraison_materiel", "pct": 39,
             "montant_ttc": 61503.0},
            {"jalon": "mise_en_service", "pct": 10, "montant_ttc": 17347.0}])
        self.assertEqual([j["pct"] for j in self._s(data)["echeancier"]],
                         [50, 39, 10])

    def test_retour_servi_et_quotient_de_l_option_avec(self):
        from apps.ventes.quote_engine.ci import couverture, mentions
        argent = {"base": "ht", "flux_ht": {"flux": [
            {"annee": 0, "flux_net_mad": -100.0, "cumul_mad": -100.0},
            {"annee": 1, "flux_net_mad": 40.0, "cumul_mad": -60.0},
            {"annee": 2, "flux_net_mad": 40.0, "cumul_mad": -20.0},
            {"annee": 3, "flux_net_mad": 40.0, "cumul_mad": 20.0}]}}
        self.assertEqual(couverture.retour_dixieme(argent, 3), 3)
        self.assertEqual(couverture.ans(3), "3")  # format servi, pas « 3,0 »
        data = _data_ci(option_servie="sans", option_batterie={
            "totaux": {"ht_net": 383000.0}})
        valeur = mentions.valeur_option_avec(data)
        self.assertEqual(valeur["retour_simple_ans"],
                         round(383000.0 / 95767.0, 1))

    def test_phrase_soir_nuit_d_origine(self):
        from apps.ventes.quote_engine.ci import mentions
        data = _data_ci(option_servie="sans", option_batterie={
            "totaux": {"ttc": 473100.0}})
        self.assertIs(mentions._textes_pointe_option_avec(data),
                      mentions.TEXTES_POINTE_SANS_OPTION_AVEC)


# ── D-CIQ-29 + ACAL1231 (fondateur 15/12/2026) — Smart Meter Huawei ─────────
#
# Le moteur C&I ne compose plus de Smart Meter Huawei dans l'option « avec »
# d'un devis à DEUX options dont les hybrides ne sont pas Huawei : la règle
# QJR200 du noyau (``utils.options.retirer_accessoires_huawei``) l'ôtait déjà
# du total et du PDF de ce panier, l'aperçu seul le chiffrait encore
# (investissement « avec » = total du devis + prix du compteur). Lecture
# prudente du « total inchangé » : la règle ne joue que là où QJR200 l'ôtait
# déjà — un devis « avec » SEUL (mono-option, QJR300 : compteur imprimé ET
# facturé) garde son compteur, aucun total client ne bouge.


def _composition_comptage(marque_onduleurs, compteur, *, combinaison=None):
    """``(composition, catalogue, onduleurs)`` du moteur PUR : un onduleur
    50 kW de ``marque_onduleurs`` (nom et marque) et ``compteur`` seul
    article de comptage."""
    from apps.ventes.moteur_ci.composition import composer_ci
    from apps.ventes.tests.test_ciq115_composition_ci import _catalogue, _entrees
    cat = []
    for p in _catalogue():
        if p['role_ci'] == 'onduleur_string_tri':
            p = dict(p, marque=marque_onduleurs,
                     nom=p['nom'].replace('Huawei', marque_onduleurs))
        elif p['role_ci'] in ('compteur_injection', 'controleur_injection'):
            continue
        cat.append(p)
    cat.append(dict({'role_devis': '', 'role_ci': 'compteur_injection',
                     'classement': 'declare', 'type_pose': '', 'fiche': None,
                     'prix_connu': True, 'prix_vente_ht': Decimal('1800'),
                     'eligible_ci': True, 'motif_exclusion': None}, **compteur))
    ondu = next(p for p in cat if p['role_ci'] == 'onduleur_string_tri' and p['kw_ac'] == 50)
    onduleurs = {'combinaison': combinaison if combinaison is not None else [
        {'produit': ondu['id'], 'nom': ondu['nom'], 'kw_ac': 50, 'quantite': 1}]}
    return (composer_ci(60, cat, onduleurs=onduleurs,
                        entrees=_entrees(nb_points_raccordement=None), forfaits={}),
            cat, onduleurs)


SMART_METER_HUAWEI = {'id': 7100, 'nom': 'Smart Meter DTSU666-H', 'marque': 'Huawei'}


class TestDCiq29ReglePure(SimpleTestCase):
    """``moteur_ci.composition.sans_smart_meter_huawei_orphelin`` (module pur)."""

    def _appliquer(self, composition, cat, onduleurs):
        from apps.ventes.moteur_ci.composition import sans_smart_meter_huawei_orphelin
        return sans_smart_meter_huawei_orphelin(
            composition, cat, onduleurs, est_smart_meter=opts_mod._is_smart_meter,
            panier_sert_huawei=opts_mod._panier_sert_huawei)

    @staticmethod
    def _produits(composition):
        return [li.get('produit') for li in composition['lignes']]

    def test_panier_deye_perd_le_smart_meter_huawei_et_ses_alertes(self):
        composition, cat, onduleurs = _composition_comptage('Deye', SMART_METER_HUAWEI)
        self.assertIn(7100, self._produits(composition))           # précondition : composé
        apres = self._appliquer(composition, cat, onduleurs)
        self.assertNotIn(7100, self._produits(apres))
        # Toutes les AUTRES lignes, à l'identique et dans l'ordre.
        self.assertEqual(apres['lignes'], [li for li in composition['lignes']
                                           if li.get('produit') != 7100])
        codes = {a['code'] for a in apres['alertes']}
        # « article actuel gardé » et « un dispositif compté » seraient faux.
        self.assertFalse(codes & {'COMPTAGE_MARQUE_A_CONFIRMER', 'CI_POINTS_RACCORDEMENT',
                                  'COMPTAGE_CALIBRE_A_CONFIRMER'})
        alerte = next(a for a in apres['alertes'] if a['code'] == 'COMPTAGE_HUAWEI_NON_COMPOSE')
        self.assertTrue(alerte['interne'])
        # Texte lu par l'équipe commerciale : aucun code interne de décision.
        self.assertNotRegex(alerte['message'], r'\b(D-)?[A-Z]{2,}-?\d+')
        self.assertNotIn('prix_achat', str(apres))
        # La composition d'entrée n'est pas modifiée (le moteur reste pur).
        self.assertIn(7100, self._produits(composition))

    def test_panier_huawei_garde_son_compteur_a_l_identique(self):
        composition, cat, onduleurs = _composition_comptage('Huawei', SMART_METER_HUAWEI)
        self.assertIn(7100, self._produits(composition))
        self.assertEqual(self._appliquer(composition, cat, onduleurs), composition)

    def test_panier_mixte_comme_qjr200_perd_le_compteur(self):
        # QJR200 : le moindre onduleur non-Huawei du panier retire l'accessoire.
        # La règle lit les onduleurs des LIGNES (comme QJR200 lit le panier du
        # devis) : chaque composition est composée avec sa combinaison.
        _c, _cat, onduleurs = _composition_comptage('Deye', SMART_METER_HUAWEI)
        deye = onduleurs['combinaison'][0]
        huawei = dict(deye, produit=99999, nom='Onduleur réseau Huawei 50KTL')
        composition, cat, mixte = _composition_comptage(
            'Deye', SMART_METER_HUAWEI, combinaison=[huawei, deye])
        self.assertIn(7100, self._produits(composition))
        self.assertNotIn(7100, self._produits(self._appliquer(composition, cat, mixte)))
        composition, cat, seul = _composition_comptage(
            'Deye', SMART_METER_HUAWEI, combinaison=[huawei])
        self.assertIn(7100, self._produits(composition))
        self.assertEqual(self._appliquer(composition, cat, seul), composition)

    def test_compteur_sans_marque_ou_d_une_autre_marque_n_est_plus_compose(self):
        # Correction de l'orchestrateur (relecture B1) : QJR200 ôte du panier
        # non-Huawei TOUTE ligne « Smart Meter », quelle que soit sa marque ;
        # l'aperçu suit la même règle (une définition), sinon aperçu ≠ devis.
        from apps.ventes.moteur_ci.composition import nom_client
        for compteur in ({'id': 7101, 'nom': 'Smart Meter C&I', 'marque': ''},
                         {'id': 7103, 'nom': 'Smart Meter Deye SUN-SM', 'marque': 'Deye'}):
            with self.subTest(compteur=compteur['nom']):
                composition, cat, onduleurs = _composition_comptage('Deye', compteur)
                self.assertIn(compteur['id'], self._produits(composition))
                apres = self._appliquer(composition, cat, onduleurs)
                self.assertNotIn(compteur['id'], self._produits(apres))
                self.assertIn('COMPTAGE_HUAWEI_NON_COMPOSE',
                              {a['code'] for a in apres['alertes']})
                # Même verdict que le noyau sur les mêmes textes de ligne.
                par_id = {p['id']: p for p in cat}

                def classement(li):
                    return opts_mod.texte_classement(
                        nom_client(li['designation']),
                        (par_id.get(li['produit']) or {}).get('nom'))

                def marque(li):
                    article = par_id.get(li['produit']) or {}
                    return opts_mod.texte_marque(nom_client(li['designation']),
                                                 article.get('marque'), article.get('nom'))
                lignes = [li for li in composition['lignes']
                          if li.get('produit') and li.get('prix_connu')]
                garde = opts_mod.retirer_accessoires_huawei(lignes, classement, marque)
                self.assertNotIn(compteur['id'], [li['produit'] for li in garde])

    def test_compteur_huawei_hors_regle_qjr200_reste_compose(self):
        # Lecture prudente : un compteur Huawei que QJR200 ne retire pas (pas
        # « Smart Meter » au nom) est facturé aujourd'hui ; l'ôter changerait
        # le total du devis.
        composition, cat, onduleurs = _composition_comptage(
            'Deye', {'id': 7102, 'nom': 'Compteur DTSU666-H', 'marque': 'Huawei'})
        self.assertEqual(self._appliquer(composition, cat, onduleurs), composition)

    def test_sans_onduleur_rien_ne_bouge(self):
        composition, cat, _ = _composition_comptage('Deye', SMART_METER_HUAWEI)
        for onduleurs in (None, {}, {'combinaison': []}):
            self.assertEqual(self._appliquer(composition, cat, onduleurs), composition)


class TestDCiq29ApercuEgalDevisCree(_t120._Base):
    """L'aperçu (``POST /ventes/etude-ci/preview/``) et le devis créé
    (``build_devis_auto``) : même composition, même total, par option."""

    URL = '/api/django/ventes/etude-ci/preview/'

    @classmethod
    def setUpTestData(cls):
        from apps.stock.models import Produit
        super().setUpTestData()
        _t120._semer_batterie(cls)
        # Le Smart Meter du jeu CIQ120, MARQUÉ Huawei (comme SMART-MET seedé).
        cls.compteur = Produit.objects.get(company=cls.co, role_ci='compteur_injection')
        Produit.objects.filter(pk=cls.compteur.pk).update(marque='Huawei')

    def _cas(self, **kw):
        from unittest import mock

        from rest_framework.test import APIClient

        from apps.ventes import tarif_ci
        lead = self._lead(categorie_commerciale='boulangerie',
                          jours_ouverture=list(range(1, 8)), heure_debut=7, heure_fin=21,
                          surface_toiture_m2=Decimal('200'),
                          conso_mensuelle_kwh=Decimal('6000'), **kw)
        api = APIClient()
        api.force_authenticate(self.user)
        with mock.patch.object(tarif_ci, 'tarif_applicable', side_effect=_t120._tarif_grille):
            reponse = api.post(self.URL, {'lead': lead.id}, format='json')
        self.assertEqual(reponse.status_code, 200, reponse.data)
        return reponse.data, self._auto(lead)

    @staticmethod
    def _cle(produit, quantite, prix):
        return (produit, Decimal(str(quantite)).normalize(), Decimal(str(prix)).normalize())

    def _apercu(self, composition):
        from apps.ventes.domain.etude_ci import lignes_du_devis_ci
        return sorted(self._cle(li['produit_id'], li['quantite'], li['prix_unitaire'])
                      for li in lignes_du_devis_ci(composition))

    def _panier(self, devis, option):
        """Les lignes produit du panier ``option`` du devis, après QJR200
        (``utils.options.filter_lines_for_option`` : celui du total)."""
        from apps.ventes.utils import options
        lignes = [li for li in options.lignes_avec_produit(devis) if li.type_ligne == 'produit']
        if options.has_two_options(devis):
            lignes = options.filter_lines_for_option(lignes, option, devis=devis)
        return sorted(self._cle(li.produit_id, li.quantite, li.prix_unitaire) for li in lignes)

    @staticmethod
    def _somme(cles):
        return sum((q * p for _id, q, p in cles), Decimal('0'))

    def _option_egale(self, apercu, devis, option):
        from apps.ventes.utils import options
        panier = self._panier(devis, option)
        self.assertEqual(apercu, panier)
        # Le total du devis est celui de CE panier (HT brut, avant remise).
        self.assertEqual(options.option_totaux(devis, option)['ht_brut'],
                         self._somme(panier).quantize(Decimal('0.01')))

    def test_deux_options_avec_deye_sans_smart_meter_apercu_egal_devis(self):
        from apps.ventes.utils import options
        data, devis = self._cas()
        self.assertEqual(devis.etude_params.get('scenario'), 'Les deux (Sans + Avec)')
        avec, sans = self._apercu(data['option_avec']['composition']), self._apercu(
            data['composition'])
        self.assertNotIn(self.compteur.id, {c[0] for c in avec})      # D-CIQ-29
        self.assertIn(self.compteur.id, {c[0] for c in sans})         # Huawei : gardé
        self._option_egale(avec, devis, options.AVEC_BATTERIE)
        self._option_egale(sans, devis, options.SANS_BATTERIE)
        # ACAL1231 — l'investissement « avec » de l'aperçu = ses lignes = le devis.
        self.assertEqual(Decimal(str(data['option_avec']['cout_vente_ht'])),
                         options.option_totaux(devis, options.AVEC_BATTERIE)['ht'])
        # Le compteur ne vit plus que dans l'offre réseau.
        self.assertEqual(set(devis.lignes.filter(produit=self.compteur)
                             .values_list('variante', flat=True)), {options.VARIANTE_SANS})
        self.assertNotIn('prix_achat', str(data['option_avec']))
        # Le devis sans compteur « avec » se rend (moteur de devis réel).
        from apps.ventes.quote_engine.builder import build_quote_data
        self.assertTrue(build_quote_data(devis)['deux_options'])

    def test_smart_meter_sans_marque_ou_deye_apercu_egal_devis(self):
        # Relecture B1 : QJR200 ôte du panier « avec » non-Huawei tout « Smart
        # Meter », quelle que soit sa marque ; l'aperçu ne le chiffre plus non
        # plus. L'offre réseau (onduleurs Huawei) le garde.
        from apps.stock.models import Produit
        from apps.ventes.utils import options
        for marque in ('', 'Deye'):
            with self.subTest(marque=marque):
                Produit.objects.filter(pk=self.compteur.pk).update(marque=marque)
                data, devis = self._cas()
                avec = self._apercu(data['option_avec']['composition'])
                sans = self._apercu(data['composition'])
                self.assertNotIn(self.compteur.id, {c[0] for c in avec})
                self.assertIn(self.compteur.id, {c[0] for c in sans})
                self._option_egale(avec, devis, options.AVEC_BATTERIE)
                self._option_egale(sans, devis, options.SANS_BATTERIE)
                self.assertEqual(Decimal(str(data['option_avec']['cout_vente_ht'])),
                                 options.option_totaux(devis, options.AVEC_BATTERIE)['ht'])

    def test_acal1231_cle_wifi_du_panier_deye_apercu_egal_devis(self):
        # ACAL1231 — QJR200 ôte du panier « avec » non-Huawei le Smart Meter ET
        # la clé wifi (``est_accessoire_huawei``) : l'aperçu suit la même règle,
        # sinon son investissement « avec » dépasse le total du devis de la clé.
        from apps.stock.models import FicheTechnique, Produit
        from apps.ventes.utils import options
        cle = Produit.objects.create(
            company=self.co, nom='Dongle WiFi Deye', marque='Deye', role_ci='logger_supervision',
            prix_vente=Decimal('500'), prix_achat=Decimal('100'))
        FicheTechnique.objects.create(
            company=self.co, produit=cle, type_fiche='logger', log_type='dongle')
        data, devis = self._cas()
        self.assertEqual(devis.etude_params.get('scenario'), 'Les deux (Sans + Avec)')
        avec = self._apercu(data['option_avec']['composition'])
        self.assertIn(cle.id, set(devis.lignes.values_list('produit_id', flat=True)))
        self._option_egale(avec, devis, options.AVEC_BATTERIE)
        self.assertNotIn(cle.id, {c[0] for c in avec})
        self.assertNotIn('une clé wifi par onduleur', str(data['option_avec']['composition']))
        self.assertEqual(Decimal(str(data['option_avec']['cout_vente_ht'])),
                         options.option_totaux(devis, options.AVEC_BATTERIE)['ht'])
        # Persistance : le même lead relu ⇒ même investissement « avec ».
        self.assertEqual(self._cas()[0]['option_avec']['cout_vente_ht'],
                         data['option_avec']['cout_vente_ht'])

    def test_offre_reseau_huawei_seule_garde_son_compteur(self):
        data, devis = self._cas(batterie_souhaitee='sans')
        sans = self._apercu(data['composition'])
        self.assertIn(self.compteur.id, {c[0] for c in sans})
        self.assertIsNone(data['option_avec'])
        self._option_egale(sans, devis, None)

    def test_option_avec_seule_garde_son_compteur_total_inchange(self):
        # Lecture prudente : mono-option « avec », le compteur est imprimé et
        # facturé (QJR300) ; l'ôter baisserait le total du devis.
        data, devis = self._cas(batterie_souhaitee='avec')
        self.assertEqual(devis.etude_params.get('scenario'), 'Avec batterie')
        avec = self._apercu(data['option_avec']['composition'])
        self.assertIn(self.compteur.id, {c[0] for c in avec})
        self._option_egale(avec, devis, None)

    def test_option_avec_seule_garde_tout_smart_meter_total_inchange(self):
        # Relecture B1 : la règle QJR200 élargie (tout « Smart Meter ») ne
        # vaut que pour un devis à DEUX options. En mono-option « avec », un
        # compteur sans marque ou d'une autre marque reste composé, imprimé et
        # facturé : total du devis = somme de l'aperçu, compteur compris.
        from apps.stock.models import Produit
        from apps.ventes.utils import options
        for marque in ('', 'Deye'):
            with self.subTest(marque=marque):
                Produit.objects.filter(pk=self.compteur.pk).update(marque=marque)
                data, devis = self._cas(batterie_souhaitee='avec')
                self.assertEqual(devis.etude_params.get('scenario'), 'Avec batterie')
                avec = self._apercu(data['option_avec']['composition'])
                self.assertIn(self.compteur.id, {c[0] for c in avec})
                self.assertIn(self.compteur.id,
                              set(devis.lignes.values_list('produit_id', flat=True)))
                self._option_egale(avec, devis, None)
                self.assertEqual(Decimal(str(data['option_avec']['cout_vente_ht'])),
                                 options.option_totaux(devis, None)['ht'])

    def test_acal1231_investissement_avec_egal_document_rendu_au_centime(self):
        # ACAL1231 « fini quand » — l'investissement « avec » servi par le
        # générateur égale, au centime, le montant que le PDF IMPRIME sur la
        # carte « Avec batterie » (``options_cote.lignes_avec``, HT net après
        # l'arrondi ARRONDI-100) : une valeur, un chiffre, aucune tolérance.
        from apps.ventes.quote_engine.builder import build_quote_data
        from apps.ventes.quote_engine.ci.options_cote import lignes_avec
        data, devis = self._cas()
        self.assertEqual(devis.etude_params.get('scenario'), 'Les deux (Sans + Avec)')
        document = build_quote_data(devis)
        self.assertEqual(document['option_batterie']['totaux'], document['totaux_avec'])
        totaux = document['totaux_avec']
        # Le palier de 100 MAD joue bel et bien sur ce panier (sinon le test ne prouve rien).
        self.assertNotEqual(Decimal(str(totaux['arrondi'])), 0)
        document['ci_synthese'] = {'argent': {'base': 'ht'}}
        imprime = dict(lignes_avec(document, 'ci', lambda v: str(v),
                                   lambda v: '%.2f' % float(v)))
        texte = next(v for k, v in imprime.items() if 'HT' in str(k))
        imprime_ht = Decimal(texte.split('&#160;')[0])
        self.assertEqual(imprime_ht, Decimal(str(totaux['ht_net'])).quantize(Decimal('0.01')))
        self.assertEqual(Decimal(str(data['option_avec']['cout_vente_ht'])), imprime_ht)
        # Le compteur n'est ni dans le panier « avec » imprimé ni chiffré.
        self.assertNotIn(self.compteur.nom, str(document['avec_items']))

    def test_acal1231_pdf_imprime_le_meme_montant_qu_avant(self):
        # Aucun montant du PDF ne change : le HT net « avec » imprimé reste
        # celui d'``option_totaux`` (lignes du devis, après ARRONDI-100).
        from apps.ventes.quote_engine.builder import build_quote_data
        from apps.ventes.utils import options
        _data, devis = self._cas()
        document = build_quote_data(devis)
        attendu = options.option_totaux(devis, options.AVEC_BATTERIE)
        self.assertEqual(Decimal(str(document['totaux_avec']['ht_net'])), attendu['ht'])
        self.assertEqual(Decimal(str(document['totaux_avec']['ttc'])), attendu['ttc'])
        self.assertEqual(attendu['ttc'] % 100, 0)

    def test_acal1231_devis_existant_lit_ses_lignes(self):
        # Nouveaux aperçus seulement : un devis EXISTANT dont l'option « avec »
        # porte encore un Smart Meter (composé avant D-CIQ-29) n'est pas
        # recomposé ; sa ligne reste, et document comme total lisent ses
        # lignes après QJR200 — ni l'un ni l'autre ne bouge.
        from apps.ventes.models import LigneDevis
        from apps.ventes.quote_engine.builder import build_quote_data
        from apps.ventes.utils import options
        _data, devis = self._cas()
        avant = options.option_totaux(devis, options.AVEC_BATTERIE)
        LigneDevis.objects.create(
            devis=devis, produit=self.compteur, designation=self.compteur.nom,
            quantite=1, prix_unitaire=Decimal('3000'), variante=options.VARIANTE_AVEC,
            type_ligne='produit', ordre=999)
        self.assertTrue(devis.lignes.filter(produit=self.compteur,
                                            variante=options.VARIANTE_AVEC).exists())
        self.assertEqual(options.option_totaux(devis, options.AVEC_BATTERIE), avant)
        self.assertEqual(Decimal(str(build_quote_data(devis)['totaux_avec']['ht_brut'])),
                         avant['ht_brut'])
