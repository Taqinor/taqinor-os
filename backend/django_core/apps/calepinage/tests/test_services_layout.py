"""CAL13 — enregistrer une conception : empreinte + instantané de version.

Ce qui est prouvé ici :

* deux enregistrements IDENTIQUES → UNE seule version et ``inchange: True``
  (un double-clic ne pollue pas l'historique) ;
* un layout MODIFIÉ → une version de plus, et le NOUVEAU hash est lisible sur
  le pivot ;
* l'empreinte est EXACTEMENT celle de ``apps.ventes.services.layout_hash`` —
  elle n'est pas recodée ici (deux empreintes pour une toiture = deux
  vérités) ;
* seul l'état de la géométrie compte : changer une clé d'interface (``pin``)
  ne crée pas de version ;
* aucun statut de devis n'est écrit (règle #4) ;
* un pivot non enregistré ou un document qui n'est pas un objet sont refusés
  en nommant le champ.

Run :
    python manage.py test apps.calepinage.tests.test_services_layout -v2
"""
import unittest

from django.test import SimpleTestCase, TestCase

from apps.calepinage.models import Calepinage
from apps.calepinage.services import layout
from apps.calepinage.services.besoin_auto import document_a_ranger, document_servi
from apps.calepinage.services.layout import LayoutRefuse, enregistrer_layout
from apps.calepinage.services.pose_pour_moteur import _a_la_main
from apps.calepinage.services.variantes import creer_variante, retenir_variante
from apps.crm.models import Client
from apps.ventes.models import Devis
from apps.ventes.services import layout_hash
from apps.calepinage.views.schemas_calepinages import JETON_MANQUANT
from authentication.models import Company
from core.events import pose_enregistree
from .acal_livrables_helpers import sans_pvgis as setUpModule  # noqa: F401 — aucun appel PVGIS

LAYOUT = {'zones': [{'id': 'z1', 'panels': 12}], 'result': {'kwc': 6.9},
          'panelWatt': 575}
LAYOUT_MODIFIE = {'zones': [{'id': 'z1', 'panels': 14}],
                  'result': {'kwc': 8.05}, 'panelWatt': 575}


class BaseLayout(TestCase):
    def setUp(self):
        self.company = Company.objects.create(nom='Layout Co',
                                              slug='layout-co')
        self.client_a = Client.objects.create(company=self.company,
                                              nom='Bâtiment Atlas')
        self.pivot = Calepinage.objects.create(company=self.company,
                                               client=self.client_a)


class EnregistrementTest(BaseLayout):
    def test_premier_enregistrement_cree_une_version(self):
        rendu = enregistrer_layout(self.pivot, LAYOUT)
        self.assertFalse(rendu['inchange'])
        self.assertIsNotNone(rendu['version'])
        self.assertEqual(self.pivot.versions.count(), 1)

    def test_deux_enregistrements_identiques_une_seule_version(self):
        enregistrer_layout(self.pivot, LAYOUT)
        rendu = enregistrer_layout(self.pivot, LAYOUT)
        self.assertTrue(rendu['inchange'])
        self.assertIsNone(rendu['version'])
        self.assertEqual(self.pivot.versions.count(), 1)

    def test_layout_modifie_ajoute_une_version(self):
        enregistrer_layout(self.pivot, LAYOUT)
        rendu = enregistrer_layout(self.pivot, LAYOUT_MODIFIE)
        self.assertFalse(rendu['inchange'])
        self.assertEqual(self.pivot.versions.count(), 2)

    def test_nouveau_hash_lisible_sur_le_pivot(self):
        rendu = enregistrer_layout(self.pivot, LAYOUT_MODIFIE)
        relu = Calepinage.objects.get(pk=self.pivot.pk)
        self.assertEqual(relu.layout_hash, rendu['layout_hash'])
        self.assertEqual(relu.roof_layout, LAYOUT_MODIFIE)

    def test_acal1006_une_personne_qui_enregistre_passe_rapide_a_complet_jamais_l_inverse(self):
        """ACAL1006 — une personne qui enregistre passe `rapide` à `complet` ; sans personne, `rapide`."""
        from django.contrib.auth import get_user_model
        personne = get_user_model().objects.create_user(
            username='cal_1006', password='x', company=self.company)
        Calepinage.objects.filter(pk=self.pivot.pk).update(etat_conception='rapide')
        self.pivot.refresh_from_db()
        enregistrer_layout(self.pivot, LAYOUT, user=None)
        self.assertEqual(Calepinage.objects.get(pk=self.pivot.pk).etat_conception, 'rapide')
        enregistrer_layout(self.pivot, LAYOUT_MODIFIE, user=personne)
        self.assertEqual(Calepinage.objects.get(pk=self.pivot.pk).etat_conception, 'complet')
        enregistrer_layout(self.pivot, LAYOUT, user=personne)
        self.assertEqual(Calepinage.objects.get(pk=self.pivot.pk).etat_conception, 'complet')

    def test_la_variante_retenue_suit_la_conception(self):
        # ACON25 (D-ACAL-2) — retenir A puis modifier la conception : A suit,
        # son résultat est périmé ; re-retenir A garde la conception modifiée.
        a = creer_variante(self.pivot, nom='Option A', roof_layout=LAYOUT,
                           resultat={'kwc': 6.9})
        b = creer_variante(self.pivot, nom='Option B',
                           roof_layout={'zones': [{'id': 'z1', 'panels': 4}],
                                        'panelWatt': 575})
        retenir_variante(a)
        a.refresh_from_db()
        self.assertEqual(a.resultat, {'kwc': 6.9})  # retenir : intacte
        enregistrer_layout(self.pivot, LAYOUT_MODIFIE)
        a.refresh_from_db()
        b.refresh_from_db()
        self.assertEqual(a.roof_layout, LAYOUT_MODIFIE)
        self.assertIsNone(a.resultat)
        self.assertEqual(b.roof_layout['zones'][0]['panels'], 4)
        retenir_variante(b)
        retenir_variante(a)
        self.pivot.refresh_from_db()
        self.assertEqual(self.pivot.roof_layout, LAYOUT_MODIFIE)

    def test_sans_variante_retenue_aucune_variante_ecrite(self):
        a = creer_variante(self.pivot, nom='Option A', roof_layout=LAYOUT)
        enregistrer_layout(self.pivot, LAYOUT_MODIFIE)
        a.refresh_from_db()
        self.assertEqual(a.roof_layout, LAYOUT)


class EmpreinteNonRecodeeTest(BaseLayout):
    def test_empreinte_identique_a_celle_des_ventes(self):
        rendu = enregistrer_layout(self.pivot, LAYOUT)
        self.assertEqual(rendu['layout_hash'], layout_hash(LAYOUT))

    def test_etat_d_interface_ne_cree_pas_de_version(self):
        """ACAL39 — ``scene``/``activeAreaId`` sont de l'état d'écran."""
        enregistrer_layout(self.pivot, LAYOUT)
        ecran = dict(LAYOUT, activeAreaId='z1',
                     scene={'sunDay': 172, 'sunHour': 12.0})
        rendu = enregistrer_layout(self.pivot, ecran)
        self.assertTrue(rendu['inchange'])
        self.assertEqual(self.pivot.versions.count(), 1)

    def test_recentrer_l_epingle_cree_une_version(self):
        """ACAL39 / D-ACAL-13 — ``pin`` est DANS l'empreinte document : un
        recentrage est versionné (l'empreinte imprimée, elle, ne bouge pas)."""
        enregistrer_layout(self.pivot, LAYOUT)
        avec_pin = dict(LAYOUT, pin={'lat': 33.57, 'lng': -7.58})
        rendu = enregistrer_layout(self.pivot, avec_pin)
        self.assertFalse(rendu['inchange'])
        self.assertEqual(rendu['layout_hash'], layout_hash(LAYOUT))
        self.assertEqual(self.pivot.versions.count(), 2)


class ChampsOptionnelsTest(BaseLayout):
    def test_resultat_et_moteur_mis_a_jour(self):
        enregistrer_layout(self.pivot, LAYOUT,
                           resultat={'kwc': 6.9}, version_moteur='v1',
                           roof_image='cle/minio.png')
        relu = Calepinage.objects.get(pk=self.pivot.pk)
        # Le résultat DÉPOSÉ est conservé tel quel…
        self.assertEqual(relu.resultat['kwc'], 6.9)
        # …et ACAL325 : le chemin de layout n'y AJOUTE plus le verdict
        # électrique rejoué (servi à la demande) — la seule clé qu'il puisse
        # ajouter est le fil des écarts de longueur (CAL170), jamais une
        # autre clé inventée.
        self.assertNotIn('verdict_electrique', relu.resultat)
        self.assertLessEqual(set(relu.resultat) - {'kwc'},
                             {'journal_longueur_chaine'})
        self.assertEqual(relu.version_moteur, 'v1')
        self.assertEqual(relu.roof_image, 'cle/minio.png')

    def test_none_laisse_la_valeur_en_place(self):
        enregistrer_layout(self.pivot, LAYOUT, version_moteur='v1')
        enregistrer_layout(self.pivot, LAYOUT_MODIFIE)
        relu = Calepinage.objects.get(pk=self.pivot.pk)
        self.assertEqual(relu.version_moteur, 'v1')

    def test_libelle_porte_par_la_version(self):
        rendu = enregistrer_layout(self.pivot, LAYOUT,
                                   libelle='Après visite')
        self.assertEqual(rendu['version'].libelle, 'Après visite')


class RegleQuatreTest(BaseLayout):
    def test_aucun_statut_de_devis_ecrit(self):
        devis = Devis.objects.create(company=self.company,
                                     client=self.client_a,
                                     reference='DEV-202609-0020')
        pivot = Calepinage.objects.create(company=self.company,
                                          client=self.client_a, devis=devis)
        avant = Devis.objects.get(pk=devis.pk).statut
        enregistrer_layout(pivot, LAYOUT)
        self.assertEqual(Devis.objects.get(pk=devis.pk).statut, avant)


class RefusTest(BaseLayout):
    def test_pivot_non_enregistre(self):
        with self.assertRaises(LayoutRefuse) as capture:
            enregistrer_layout(Calepinage(company=self.company, lead_id=1),
                               LAYOUT)
        self.assertEqual(capture.exception.champ, 'calepinage')

    def test_conception_qui_n_est_pas_un_objet(self):
        with self.assertRaises(LayoutRefuse) as capture:
            enregistrer_layout(self.pivot, ['zones'])
        self.assertEqual(capture.exception.champ, 'roof_layout')


class PoseEnregistreeEmissionTest(BaseLayout):
    """ACAL2011 — un enregistrement qui change la pose émet UNE fois
    ``pose_enregistree`` après le commit ; un renvoi identique n'émet rien."""

    def setUp(self):
        super().setUp()
        self.capture = _Capture()
        pose_enregistree.connect(self.capture, dispatch_uid='test_acal2011',
                                 weak=False)
        self.addCleanup(pose_enregistree.disconnect,
                        dispatch_uid='test_acal2011')

    def _enregistrer(self, pivot, layout):
        with self.captureOnCommitCallbacks(execute=True):
            return enregistrer_layout(pivot, layout)

    def test_un_geste_un_evenement_puis_aucun_sans_geste(self):
        pivot = Calepinage.objects.create(company=self.company, lead_id=4242)
        self._enregistrer(pivot, LAYOUT)
        self.capture.appels.clear()
        rendu = self._enregistrer(pivot, LAYOUT_MODIFIE)
        self.assertEqual(len(self.capture.appels), 1)
        self.assertEqual(self.capture.appels[0], {
            'signal': pose_enregistree, 'company_id': self.company.pk,
            'calepinage_id': pivot.pk, 'lead_id': 4242,
            'empreinte_pose': layout_hash(LAYOUT_MODIFIE)})
        self.assertEqual(rendu['layout_hash'], layout_hash(LAYOUT_MODIFIE))
        self.capture.appels.clear()
        rendu = self._enregistrer(pivot, LAYOUT_MODIFIE)
        self.assertTrue(rendu['inchange'])
        self.assertEqual(self.capture.appels, [])

    def test_niveau_15_avec_auteur_une_seule_emission(self):
        """ACAL2011 — au niveau 15 avec un auteur, la simulation automatique passe par la
        branche ``par_le_moteur`` (qui émettait aussi) : un geste = exactement UNE émission."""
        from unittest import mock

        from django.contrib.auth import get_user_model

        user = get_user_model().objects.create_user(
            username='acal2011', password='x', company=self.company)
        pivot = Calepinage.objects.create(company=self.company, lead_id=4243)
        sa = 'apps.calepinage.services.simulation_auto'
        with mock.patch(sa + '.par_le_moteur', return_value=True), \
                mock.patch(sa + '._manquants_du_materiel', return_value=[]), \
                mock.patch(sa + '._ranger_le_travail_du_moteur'), \
                mock.patch('apps.calepinage.services.simulation.construire_contexte',
                           return_value=({}, {'hash_entree': 'h-acal2011'})), \
                mock.patch('apps.calepinage.services.simulation.empreinte_deja_calculee',
                           return_value=False), \
                mock.patch('apps.calepinage.services.simulation.fichier_meteo_depose',
                           return_value=None), \
                mock.patch('apps.calepinage.services.manquants_simulation.manquants_de_simulation',
                           return_value=[]):
            with self.captureOnCommitCallbacks(execute=True):
                enregistrer_layout(pivot, LAYOUT, user=user)
        self.assertEqual(len(self.capture.appels), 1)
        self.assertEqual(self.capture.appels[0]['empreinte_pose'], layout_hash(LAYOUT))

    def test_sans_lead_porte_lead_id_none(self):
        self._enregistrer(self.pivot, LAYOUT)
        self.assertEqual(len(self.capture.appels), 1)
        self.assertIsNone(self.capture.appels[0]['lead_id'])

    def test_emission_apres_le_commit_seulement(self):
        with self.captureOnCommitCallbacks(execute=False) as rappels:
            enregistrer_layout(self.pivot, LAYOUT)
        self.assertEqual(self.capture.appels, [])
        for rappel in rappels:
            rappel()
        self.assertEqual(len(self.capture.appels), 1)

    def test_abonne_en_echec_ne_casse_pas_l_enregistrement(self):
        def _casse(sender, **kwargs):
            raise RuntimeError('abonné en échec')
        pose_enregistree.connect(_casse, dispatch_uid='test_acal2011_casse',
                                 weak=False)
        self.addCleanup(pose_enregistree.disconnect,
                        dispatch_uid='test_acal2011_casse')
        with self.assertLogs('apps.calepinage.services.layout', 'WARNING'):
            rendu = self._enregistrer(self.pivot, LAYOUT)
        self.assertFalse(rendu['inchange'])
        self.assertEqual(Calepinage.objects.get(pk=self.pivot.pk).roof_layout,
                         LAYOUT)


class _Capture:
    def __init__(self):
        self.appels = []

    def __call__(self, signal, sender, **kwargs):
        self.appels.append({'signal': signal, **kwargs})


class EvenementsDuMoteurUniqueTest(SimpleTestCase):
    """ACAL2010 (D-ACAL-97, contrat d'abord) — les trois signaux du moteur
    unique existent, sont des ``Signal``, sont exportés par ``core.events`` et
    restent réservés sans abonné tant que leurs abonnés n'existent pas
    (ADEV139, ALEA69). La lane calepinage émet ``pose_enregistree`` (ACAL2011)."""

    # Retirés d'``event_coverage.NO_STATIC_EMITTER`` au fil des émetteurs :
    # ALEA68 (lead_entrees_modifiees), ACAL2011 (pose_enregistree).
    # ADEV135 a posé le dernier : ``conception/service.py::relancer``.
    SANS_EMETTEUR_STATIQUE = set()
    # ADEV139 a abonné ventes aux deux premiers ; ALEA69 a abonné le CRM au troisième.
    SANS_ABONNE = set()
    NOMS = {'lead_entrees_modifiees': 'lead', 'pose_enregistree': 'calepinage',
            'conception_recalculee': 'devis'}

    def test_trois_signaux_exportes_par_le_bus(self):
        import importlib

        import django.dispatch

        from core import event_catalog, event_coverage, events

        for nom, module in self.NOMS.items():
            with self.subTest(signal=nom):
                signal = getattr(events, nom)
                self.assertIsInstance(signal, django.dispatch.Signal)
                self.assertIn(nom, events.__all__)
                sous = importlib.import_module(f'core.events.{module}')
                self.assertIs(getattr(sous, nom), signal)
                self.assertIn(nom, sous.__all__)
                if nom in self.SANS_ABONNE:
                    self.assertIn(nom, event_coverage.ALLOWED_UNCONSUMED)
                else:
                    self.assertNotIn(nom, event_coverage.ALLOWED_UNCONSUMED)
                self.assertNotIn(nom, event_coverage.orphan_signals())
                if nom in self.SANS_EMETTEUR_STATIQUE:
                    self.assertIn(nom, event_coverage.NO_STATIC_EMITTER)
                else:
                    self.assertNotIn(nom, event_coverage.NO_STATIC_EMITTER)
                self.assertNotIn(nom, event_coverage.catalog_payload_mismatches())
                self.assertIsNotNone(event_catalog.entry(nom))
        self.assertEqual(
            event_catalog.entry('lead_entrees_modifiees')['payload'],
            ['company_id', 'lead_id', 'champs'])
        self.assertEqual(
            event_catalog.entry('pose_enregistree')['payload'],
            ['company_id', 'calepinage_id', 'lead_id', 'empreinte_pose'])
        self.assertEqual(
            event_catalog.entry('conception_recalculee')['payload'],
            ['company_id', 'lead_id', 'calepinage_id', 'version', 'declencheur'])


# --- LOT22 (refus en clair) : le jeton absent et la zone absente se disent en mots.

class JetonManquantTest(unittest.TestCase):
    def test_une_seule_phrase_pour_le_service_et_la_vue(self):
        self.assertEqual(layout.MESSAGE_JETON_MANQUANT, JETON_MANQUANT)

    def test_aucune_cle_technique_dans_les_phrases(self):
        for phrase in (layout.MESSAGE_JETON_MANQUANT, layout.MESSAGE_ZONE_MANQUANTE):
            for cle in ('base_empreinte', 'zone_id'):
                self.assertNotIn(cle, phrase)


# --- D-ACAL-318 (ACAL2167) : le besoin d'un pan resté en automatique ne se range jamais.

def _document_auto(besoin=17, poses=9, **pan):
    auto = {'id': 'z1', 'neededAuto': True, 'geometry': {'count': poses}, **pan}
    if besoin is not None:
        auto['neededPanels'] = besoin
    return {'zones': [auto, {'id': 'z2', 'neededAuto': False, 'neededPanels': 5, 'geometry': {'count': 4}}]}


class BesoinAutomatiqueTest(SimpleTestCase):
    def test_un_nombre_automatique_n_est_pas_range_un_nombre_choisi_l_est(self):
        for besoin in (0, 17):
            with self.subTest(besoin=besoin):
                range_ = document_a_ranger(None, _document_auto(besoin))
                self.assertEqual(range_, _document_auto(None))
                self.assertEqual(range_['zones'][1]['neededPanels'], 5)

    def test_regarder_un_pan_ne_change_pas_un_document_ancien(self):
        ancien = _document_auto(0)
        self.assertEqual(document_a_ranger(ancien, _document_auto(17)), ancien)
        self.assertEqual(document_a_ranger(ancien, _document_auto(None)), ancien)
        # Une vraie retouche range le document sans le nombre.
        self.assertEqual(document_a_ranger(ancien, _document_auto(17, poses=8)), _document_auto(None, poses=8))

    def test_l_atelier_part_des_modules_poses_jamais_du_nombre_range(self):
        for range_ in (_document_auto(17), _document_auto(None)):
            servi = document_servi(range_)
            self.assertEqual([z['neededPanels'] for z in servi['zones']], [9, 5])
            self.assertEqual(document_a_ranger(range_, servi), range_)
        self.assertEqual(document_servi(_document_auto(17, geometry=None))['zones'][0]['neededPanels'], 0)
        self.assertIsNone(document_servi(None))

    def test_un_document_d_avant_la_marque_garde_sa_reponse_de_pose_a_la_main(self):
        def un_pan(besoin):
            return {'zones': [_document_auto(besoin)['zones'][0]]}

        cas = (('17 demandés, 9 posés', un_pan(17), 9, True),
               ('9 demandés, 9 posés', un_pan(9), 9, False),
               ('sans le nombre', un_pan(None), 9, False),
               ('rien de posé', un_pan(17), 0, False),
               ('deux pans, 22 demandés', _document_auto(17), 13, True),
               ('deux pans, 22 demandés et posés', _document_auto(17), 22, False),
               ('deux pans, le nombre choisi seul (5)', _document_auto(None), 13, True))
        for nom, document, poses, attendu in cas:
            with self.subTest(nom):
                self.assertIs(_a_la_main(document, poses), attendu)


class BesoinAutomatiqueEnBaseTest(BaseLayout):
    def test_voir_un_pan_n_ecrit_ni_nombre_ni_version(self):
        enregistrer_layout(self.pivot, _document_auto(0))
        rendu = enregistrer_layout(self.pivot, _document_auto(17))
        self.assertTrue(rendu['inchange'])
        self.assertEqual(Calepinage.objects.get(pk=self.pivot.pk).roof_layout, _document_auto(None))
        self.assertEqual(self.pivot.versions.count(), 1)

    def _retenue_simulee(self, variante, resultat):
        """La conception courante a changé, puis ``variante`` (simulée) est retenue."""
        type(variante).objects.filter(pk=variante.pk).update(resultat=resultat)
        enregistrer_layout(self.pivot, _document_auto(17, poses=8))
        variante.refresh_from_db()
        retenir_variante(variante)
        variante.refresh_from_db()
        return variante

    def test_une_copie_simulee_puis_retenue_garde_son_resultat(self):
        # « Dupliquer » renvoie le document SERVI, qui porte le nombre des pans automatiques.
        resultat = {'production': {'total': {'p50_kwh': 4200}}}
        copie = creer_variante(self.pivot, nom='Copie', roof_layout=document_servi(_document_auto(17)))
        self.assertEqual(copie.roof_layout, _document_auto(None))
        self.assertEqual(self._retenue_simulee(copie, resultat).resultat, resultat)

    def test_une_variante_ancienne_retenue_garde_son_resultat(self):
        resultat = {'production': {'total': {'p50_kwh': 4200}}}
        ancienne = creer_variante(self.pivot, nom='Ancienne', roof_layout=_document_auto(17))
        type(ancienne).objects.filter(pk=ancienne.pk).update(roof_layout=_document_auto(17))
        ancienne = self._retenue_simulee(ancienne, resultat)
        self.assertEqual(ancienne.resultat, resultat)
        # Une vraie retouche périme toujours la variante retenue.
        enregistrer_layout(self.pivot, _document_auto(17, poses=7))
        ancienne.refresh_from_db()
        self.assertIsNone(ancienne.resultat)
