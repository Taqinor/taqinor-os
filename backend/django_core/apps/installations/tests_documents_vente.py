"""D-CHL5-47 — « Devis accepté » et « Reçu de l'acompte » : au bureau, avec le
droit des montants ; aucun lien sans compte ne les nomme ni ne les ouvre. Sans
base ; les mêmes règles sur de vraies lignes sont dans ``tests_suivi_client``.

Nouveau fichier car : module neuf ``documents_vente.py``."""
import json
from pathlib import Path
from types import SimpleNamespace
from unittest import mock

from django.test import SimpleTestCase
from django.urls import Resolver404, resolve
from rest_framework.test import APIClient, APIRequestFactory, force_authenticate

from authentication.permissions import LectureDuModule

from apps.installations import public_urls, suivi_client
from apps.installations.views.installation import InstallationViewSet

PUBLIC = '/api/django/public/installations/intervention/'
JETON = 'j' * 32
FICHIERS = {'devis_signe': 'devis-signe', 'recu_acompte': 'recu-acompte'}
CONTRAT = json.loads((Path(__file__).resolve().parent / 'contract_samples'
                      / 'chantier_documents_vente.json').read_text(encoding='utf-8'))


class LienSansCompteTests(SimpleTestCase):
    def test_aucune_route_publique_ne_mene_aux_deux_pdf(self):
        for document in FICHIERS.values():
            with self.subTest(document=document):
                with self.assertRaises(Resolver404):
                    resolve(f'{PUBLIC}{JETON}/{document}/')
                r = APIClient().get(f'{PUBLIC}{JETON}/{document}/')
                self.assertEqual(r.status_code, 404)
                self.assertNotIn(b'%PDF', r.content)
        self.assertEqual([str(p.pattern) for p in public_urls.urlpatterns
                          if 'devis' in str(p.pattern) or 'recu' in str(p.pattern)], [])

    def test_la_page_ne_liste_que_les_comptes_rendus(self):
        """Mutant : relire la vente dans ``suivi_client`` ⇒ échec."""
        rendu = [{'libelle': "Compte rendu d'intervention", 'date': None, 'url': '/intervention-rapport/x'}]
        periode = {'en_cours': {}, 'debut': None, 'fin': None, 'periode': None, 'faite': False}
        with mock.patch.multiple(suivi_client, _comptes_rendus=mock.Mock(return_value=rendu),
                                 _etapes=mock.Mock(return_value=(1, [])), **{nom: mock.DEFAULT for nom in (
                                     '_societe', '_salutation', '_duree_jours', '_equipe_sur_place', '_conseiller',
                                     '_prochain_passage', '_equipe_montree', 'nouvelles', 'nouvelle_de_visite',
                                     'garanties', 'debut_reel_de_pose', 'intervention_de_pose')}), \
                mock.patch('apps.installations.periode_pose.periode_de_pose', return_value=periode), \
                mock.patch('apps.installations.confirmation_pose.confirmation_client'), \
                mock.patch('apps.installations.photos_client.nouvelles_du_chantier', return_value=[]), \
                mock.patch('apps.ventes.selectors_portail.documents_du_chantier') as vente:
            servi = suivi_client.suivi_client(mock.MagicMock())
        self.assertEqual(servi['documents'], rendu)
        vente.assert_not_called()


class FichiersDuBureauTests(SimpleTestCase):
    def _lire(self, action, voit=True, lecteur=(b'%PDF-x', 'Doc.pdf'), **chantier):
        inst = SimpleNamespace(**{'pk': 101, 'annule': False, 'devis_id': 4, 'company': None, **chantier})
        requete = APIRequestFactory().get('/')
        force_authenticate(requete, SimpleNamespace(is_authenticated=True, is_active=True, pk=1))
        with mock.patch.object(InstallationViewSet, 'check_permissions'), \
                mock.patch.object(InstallationViewSet, 'get_object', return_value=inst), \
                mock.patch('apps.installations.views.chantier_fiche.voit_montants_vente', return_value=voit), \
                mock.patch(f'apps.ventes.selectors_portail.pdf_{action}', return_value=lecteur) as self.lu:
            return InstallationViewSet.as_view({'get': action})(requete, pk=101)

    def test_ouverts_avec_le_droit_des_montants_seulement(self):
        for action in FICHIERS:
            with self.subTest(action=action):
                r = self._lire(action)
                self.assertEqual((r.status_code, r.content, r['Content-Type']), (200, b'%PDF-x', 'application/pdf'))
                self.assertEqual(r['Cache-Control'], 'private, no-store')
                self.lu.assert_called_once_with(4, None)
                refus = self._lire(action, voit=False)
                self.assertEqual((refus.status_code, refus.data['code']), (403, 'droit_manquant'))
                self.lu.assert_not_called()

    def test_introuvables_sans_document_sans_devis_ou_chantier_annule(self):
        for action in FICHIERS:
            for cas in ({'lecteur': None}, {'devis_id': None}, {'annule': True}):
                with self.subTest(action=action, cas=cas):
                    self.assertEqual(self._lire(action, **cas).status_code, 404)

    def test_garde_et_adresses_du_contrat(self):
        for action, document in FICHIERS.items():
            url = next(d['url'] for d in CONTRAT['exemple']['documents'] if d['url'].endswith(f'{document}/'))
            self.assertEqual(resolve(url).func.actions['get'], action)
            self.assertEqual(getattr(InstallationViewSet, action).kwargs['permission_classes'], [LectureDuModule])
            vue = InstallationViewSet()
            vue.action, vue.request = action, SimpleNamespace(method='GET', user=None)
            self.assertEqual([type(p) for p in vue.get_permissions()], [LectureDuModule])
