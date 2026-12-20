"""CALX288 — ``GET /api/django/ventes/devis/<pk>/economie/`` en lecture seule.

La forme attendue n'est PAS retapée ici : elle est LUE dans le document
partagé ``apps/ventes/contract_samples/ventes_economie.json`` (CALX280), le
même que le test d'écran de l'onglet « Économie » (CALX289) importera.

Ce qui est prouvé (le « Done » de CALX288) :

* un devis d'une AUTRE société est INTROUVABLE (404, jamais 403) ;
* la réponse valide l'exemple committé (mêmes clés, mêmes formes d'entrées)
  — sans réglage société comme avec (``exemple_vide`` / ``exemple``) ;
* sur le cas de référence, ``economie_pour_devis`` REJOUE l'exemple committé
  (flux, VAN, TRI, LCOE, retours) ;
* aucune clé de la réponse ne contient ``prix``, ``cout`` ni ``marge``, et le
  détecteur de la garde ``apps/calepinage/tests/test_aucun_prix_achat.py``
  ne trouve rien ;
* sans réglage société, rien n'est inventé : flux vide, horizon et taux
  d'actualisation OMIS avec leur motif ;
* un moteur de devis en échec s'OMET (200 + motif ``devis``), jamais un 500 ;
* la route est en LECTURE SEULE (POST refusé) et exige une authentification.

Test ORM — non exécuté localement dans la lane (pas de base), la CI le valide.

Run :
    python manage.py test apps.ventes.tests.test_calx288_api_economie -v2
"""
import json
from pathlib import Path
from unittest import mock

from django.test import TestCase
from rest_framework.test import APIClient

from apps.calepinage.tests.test_aucun_prix_achat import cles_interdites
from apps.ventes.economie import economie_pour_devis
from testkit.factories import CompanyFactory, DevisFactory, UserFactory

#: Le document PARTAGÉ (PACT10) — jamais une charge utile retapée ici.
CONTRAT = (Path(__file__).resolve().parents[1] / 'contract_samples'
           / 'ventes_economie.json')

#: Ce que le moteur de devis rend sur le CAS DE RÉFÉRENCE de l'exemple.
DONNEES_REFERENCE = {
    'scenario': 'Sans batterie',
    'totaux_sans': {'ttc': 100000.0},
    'totaux_avec': {'ttc': 130000.0},
    'eco_s_ann': 12000,
    'eco_a_ann': 15000,
    'prod_kwh': 10000,
    'savings_estimated': False,
}

#: Les réglages société du cas de référence (horizon 10 ans, taux nuls).
REGLAGES_REFERENCE = {
    cle: {'valeur': valeur,
          'source': 'réglage société — Paramètres › Tarification & ROI',
          'saisie_le': '2026-09-23'}
    for cle, valeur in (('horizon_ans', 10), ('taux_actualisation_pct', 0),
                        ('indexation_pct', 0), ('degradation_pct', 0))
}

CONSTRUCTEUR = 'apps.ventes.quote_engine.builder.build_quote_data'


def document():
    return json.loads(CONTRAT.read_text(encoding='utf-8'))


def toutes_les_cles(noeud):
    if isinstance(noeud, dict):
        for cle, valeur in noeud.items():
            yield str(cle)
            yield from toutes_les_cles(valeur)
    elif isinstance(noeud, list):
        for valeur in noeud:
            yield from toutes_les_cles(valeur)


class _Base(TestCase):
    def setUp(self):
        self.company = CompanyFactory()
        self.user = UserFactory(company=self.company,
                                role_legacy='responsable')
        self.devis = DevisFactory(company=self.company,
                                  reference='DEV-CALX288-0001',
                                  created_by=self.user)
        self.api = APIClient()
        self.api.force_authenticate(self.user)

    def url(self, devis=None):
        return f'/api/django/ventes/devis/{(devis or self.devis).pk}/economie/'

    def assert_forme_du_contrat(self, bloc, variante='exemple'):
        exemple = document()[variante]
        self.assertEqual(set(bloc), set(exemple))
        self.assertIsInstance(bloc['flux'], list)
        self.assertIsInstance(bloc['hypotheses'], list)
        self.assertIsInstance(bloc['omissions'], list)
        modele = document()['exemple']
        for ligne in bloc['flux']:
            self.assertEqual(set(ligne), set(modele['flux'][0]))
        for hypothese in bloc['hypotheses']:
            self.assertEqual(set(hypothese), set(modele['hypotheses'][0]))
            self.assertTrue(str(hypothese['source']).strip())
        for omission in bloc['omissions']:
            self.assertEqual(set(omission), set(modele['omissions'][0]))


class IsolationTest(_Base):
    def test_devis_d_une_autre_societe_introuvable_404(self):
        autre = DevisFactory(company=CompanyFactory(),
                             reference='DEV-CALX288-AUTRE')
        reponse = self.api.get(self.url(autre))
        self.assertEqual(reponse.status_code, 404)

    def test_le_service_ne_sert_que_la_societe_du_devis(self):
        autre_societe = CompanyFactory()
        with self.assertRaises(self.devis.__class__.DoesNotExist):
            economie_pour_devis(self.devis.pk, autre_societe, reglages={})

    def test_anonyme_refuse(self):
        reponse = APIClient().get(self.url())
        self.assertIn(reponse.status_code, (401, 403))

    def test_lecture_seule(self):
        # POST n'est pas routé sur l'action : DRF vérifie les permissions
        # AVANT de répondre 405 (``get_permissions`` sans action déclarée
        # retombe sur ``IsAdminRole``) — 403 pour un responsable, 405 pour un
        # administrateur ; jamais une écriture.
        reponse = self.api.post(self.url(), {}, format='json')
        self.assertIn(reponse.status_code, (403, 405))


class ContratTest(_Base):
    def test_la_reponse_valide_l_exemple_committe(self):
        with mock.patch(CONSTRUCTEUR, return_value=DONNEES_REFERENCE):
            reponse = self.api.get(self.url())
        self.assertEqual(reponse.status_code, 200, reponse.content)
        self.assert_forme_du_contrat(reponse.data, 'exemple_vide')

    def test_sans_reglage_societe_rien_n_est_invente(self):
        """AMOT54 : sans réglage société, horizon / dégradation / indexation
        sont les hypothèses du DOCUMENT, étiquetées ; le taux d'actualisation,
        lui, n'est jamais inventé."""
        with mock.patch(CONSTRUCTEUR, return_value=DONNEES_REFERENCE):
            bloc = self.api.get(self.url()).data
        self.assertEqual(bloc['horizon_ans'], 25)
        self.assertEqual(len(bloc['flux']), 26)
        self.assertIsNone(bloc['van_mad'])
        omises = {o['cle'] for o in bloc['omissions']}
        self.assertNotIn('horizon_ans', omises)
        self.assertIn('taux_actualisation_pct', omises)
        retenues = {h['cle']: h for h in bloc['hypotheses']}
        for cle in ('horizon_ans', 'degradation_pct', 'indexation_pct'):
            self.assertIn('hypothèse de référence du document',
                          retenues[cle]['source'], cle)
            # R3-07 : aucun nom de module ni de constante dans une source.
            self.assertNotRegex(retenues[cle]['source'], r'quote_engine|[A-Z]{4,}_', cle)
        self.assertEqual(retenues['degradation_pct']['valeur'], 0.5)
        self.assertEqual(retenues['investissement_mad']['valeur'], 100000.0)
        self.assertIn('DEV-CALX288-0001',
                      retenues['investissement_mad']['source'])
        self.assertEqual(retenues['option_devis']['valeur'], 'sans')

    def test_amot54_retour_coherent_avec_le_cashflow_du_pdf(self):
        """Le retour du panneau est l'année entière où le cumul du PDF croise
        zéro (même flux : 25 ans, 0,5 %/an, provision onduleur année 12)."""
        import math
        from apps.ventes.quote_engine.pricing import payback_publiable
        donnees = dict(DONNEES_REFERENCE, cashflow_assumptions={
            'inverter_replace_year': 12, 'inverter_replace_cost': 9000})
        with mock.patch(CONSTRUCTEUR, return_value=donnees):
            bloc = economie_pour_devis(self.devis.pk, self.company)
        pdf = payback_publiable(100000, 12000, cout_onduleur_ttc=9000)
        self.assertEqual(bloc['retour_ans'], math.ceil(pdf['payback_years']))
        self.assertIn('onduleur', ' '.join(
            h['source'] for h in bloc['hypotheses']
            if h['cle'].startswith('remplacements')))

    def test_le_cas_de_reference_rejoue_l_exemple_committe(self):
        exemple = document()['exemple']
        with mock.patch(CONSTRUCTEUR, return_value=DONNEES_REFERENCE):
            bloc = economie_pour_devis(self.devis.pk, self.company,
                                       reglages=REGLAGES_REFERENCE)
        self.assert_forme_du_contrat(bloc)
        self.assertEqual(bloc['flux'], exemple['flux'])
        for cle in ('horizon_ans', 'van_mad', 'tri_pct', 'lcoe_mad_kwh',
                    'retour_ans', 'retour_actualise_ans'):
            self.assertEqual(bloc[cle], exemple[cle], cle)
        self.assertEqual([h['cle'] for h in bloc['hypotheses']],
                         [h['cle'] for h in exemple['hypotheses']])
        self.assertEqual([o['cle'] for o in bloc['omissions']],
                         [o['cle'] for o in exemple['omissions']])

    def test_l_option_avec_batterie_quand_le_devis_la_retient(self):
        donnees = dict(DONNEES_REFERENCE, scenario='Avec batterie')
        with mock.patch(CONSTRUCTEUR, return_value=donnees):
            bloc = economie_pour_devis(self.devis.pk, self.company,
                                       reglages=REGLAGES_REFERENCE)
        retenues = {h['cle']: h['valeur'] for h in bloc['hypotheses']}
        self.assertEqual(retenues['option_devis'], 'avec')
        self.assertEqual(retenues['investissement_mad'], 130000.0)
        self.assertEqual(retenues['economie_annee1_mad'], 15000.0)

    def test_moteur_en_echec_omission_jamais_500(self):
        with mock.patch(CONSTRUCTEUR, side_effect=RuntimeError('illisible')):
            reponse = self.api.get(self.url())
        self.assertEqual(reponse.status_code, 200)
        self.assert_forme_du_contrat(reponse.data, 'exemple_vide')
        self.assertIn('devis', {o['cle'] for o in reponse.data['omissions']})
        self.assertEqual(reponse.data['flux'], [])

    def test_reponse_reelle_sans_patch_a_la_forme_du_contrat(self):
        """Le vrai moteur de devis sur un devis vide : la forme tient."""
        reponse = self.api.get(self.url())
        self.assertEqual(reponse.status_code, 200, reponse.content)
        self.assert_forme_du_contrat(reponse.data, 'exemple_vide')


class FactureRecaleeTest(_Base):
    """Lot 61 (rejeu 26) — la facture déclarée tombée dans un saut du barème sélectif est DITE à l'Économie : la
    réponse réelle sert ``facture_recalee`` = le relevé du moteur (``etude_horaire.detail_consommation.
    montants_dans_un_saut``, tel quel) et les factures déclarées qui le nomment ; ``null`` hors saut. Aucun chiffre
    du bloc ne change."""

    SAUT = {'montant_declare_mad': 900.0, 'montant_retenu_mad': 831.61,
            'montant_au_dessus_du_saut_mad': 954.59, 'kwh_mensuel': 510.0}  # rejeu 26, réponse réelle du moteur

    def test_saut_servi_avec_la_facture_declaree_sinon_null(self):
        self.assertIsNone(self.api.get(self.url()).data['facture_recalee'])
        avant = {k: v for k, v in self.api.get(self.url()).data.items() if k != 'facture_recalee'}
        self.devis.etude_params = {'factures_hiver_ete': {'hiver_mad': 900, 'ete_mad': None},
                                   'etude_horaire': {'detail_consommation': {
                                       'methode': 'inversion_bareme_tranches', 'montants_dans_un_saut': [self.SAUT]}}}
        self.devis.save(update_fields=['etude_params'])
        reponse = self.api.get(self.url())
        self.assertEqual(reponse.status_code, 200, reponse.content)
        self.assertEqual(reponse.data['facture_recalee'], {
            'detail': {'montants_dans_un_saut': [self.SAUT]}, 'facture_hiver': 900.0, 'facture_ete': None})
        self.assertEqual({k: v for k, v in reponse.data.items() if k != 'facture_recalee'}, avant)
        self.assert_forme_du_contrat(reponse.data, 'exemple_vide')


class ConsommationInconnueTest(_Base):
    """ACAL976 (D-ACAL-40) — sans consommation connue, l'économie du moteur
    n'est qu'une estimation forfaitaire : ni économie, ni TRI, ni retour."""

    CLES_CHIFFREES = ('tri_pct', 'retour_ans', 'van_mad', 'retour_actualise_ans')

    def _bloc(self, **donnees):
        with mock.patch(CONSTRUCTEUR,
                        return_value=dict(DONNEES_REFERENCE, **donnees)):
            return economie_pour_devis(self.devis.pk, self.company,
                                       reglages=REGLAGES_REFERENCE)

    def test_cle_savings_model_absente_rien_n_est_omis(self):
        reference = self._bloc()
        bloc = self._bloc(conso_annuelle_kwh=None)
        self.assertIn('economie_annee1_mad',
                      {h['cle'] for h in bloc['hypotheses']})
        for cle in self.CLES_CHIFFREES + ('flux',):
            self.assertEqual(bloc[cle], reference[cle], cle)

    def test_sans_consommation_economie_tri_et_retour_omis(self):
        bloc = self._bloc(savings_model='estimation', conso_annuelle_kwh=None,
                          savings_estimated=True)
        self.assertNotIn('economie_annee1_mad',
                         {h['cle'] for h in bloc['hypotheses']})
        omises = [o for o in bloc['omissions']
                  if o['cle'] == 'economie_annee1_mad']
        self.assertEqual(len(omises), 1, bloc['omissions'])
        self.assertEqual(
            omises[0]['motif'],
            'consommation inconnue : renseignez la facture du lead avant de '
            'lire le TRI et le retour')
        self.assertEqual(bloc['flux'], [])
        motifs = {o['cle']: o['motif'] for o in bloc['omissions']}
        for cle in self.CLES_CHIFFREES:
            self.assertIsNone(bloc[cle], cle)
            self.assertIn("l'économie de l'année 1", motifs.get(cle, ''), cle)
            self.assertNotIn('economie_annee1_mad', motifs.get(cle, ''), cle)

    def test_avec_consommation_les_chiffres_ne_changent_pas(self):
        reference = self._bloc()
        bloc = self._bloc(savings_model='estimation', conso_annuelle_kwh=4800)
        self.assertIsNotNone(bloc['tri_pct'])
        for cle in self.CLES_CHIFFREES + ('flux',):
            self.assertEqual(bloc[cle], reference[cle], cle)


class VocabulaireTest(_Base):
    def test_motifs_d_omission_sans_nom_de_cle(self):
        """R3-07 : « horizon_ans non saisi » / « taux non fourni :
        taux_actualisation_pct » passent en intitulés français ; la ``cle``
        de l'omission, elle, ne change pas (contrat CALX280)."""
        with mock.patch(CONSTRUCTEUR, return_value=DONNEES_REFERENCE):
            bloc = self.api.get(self.url()).data
        motifs = {o['cle']: o['motif'] for o in bloc['omissions']}
        for motif in motifs.values():
            self.assertNotRegex(motif, r'[a-z]+_(mad|pct|ans|kwh)\b', motif)
        self.assertIn("le taux d'actualisation", motifs['van_mad'])

    def test_aucune_cle_prix_cout_marge(self):
        with mock.patch(CONSTRUCTEUR, return_value=DONNEES_REFERENCE):
            bloc = economie_pour_devis(self.devis.pk, self.company,
                                       reglages=REGLAGES_REFERENCE)
            reponse = self.api.get(self.url())
        for donnees in (bloc, reponse.data):
            for cle in toutes_les_cles(donnees):
                for mot in ('prix', 'cout', 'marge'):
                    self.assertNotIn(mot, cle.lower(), cle)
            # Le détecteur de la garde du calepinage reste muet.
            self.assertEqual(cles_interdites(donnees), [])
