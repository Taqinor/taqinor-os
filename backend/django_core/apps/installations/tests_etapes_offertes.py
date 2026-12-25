"""Étapes offertes au compte sur la fiche chantier (``etapes_offertes``).

``EtapesOffertesTests`` : sans base. ``EtapesOffertesParLaRouteTests`` : par la
vraie route, chaque étape offerte est comparée à ce que le PATCH répond."""
import json
from pathlib import Path
from types import SimpleNamespace
from unittest import mock

from django.contrib.auth import get_user_model
from django.core.management import call_command
from django.test import SimpleTestCase, TestCase
from rest_framework.test import APIClient

from apps.crm.models import Client
from apps.installations.etapes_offertes import etapes_offertes
from apps.installations.models import Installation
from apps.installations.serializers_droits import DroitsDuDetailMixin
from apps.roles.models import Role
from authentication.models import Company

S = Installation.Statut
CONTRAT = json.loads((Path(__file__).resolve().parent / 'contract_samples'
                      / 'chantier_etapes_offertes.json').read_text(encoding='utf-8'))


def _compte(directeur):
    return SimpleNamespace(is_authenticated=True, is_superuser=directeur,
                           role_id=None, is_admin_role=False)


def _chantier(statut, annule=False):
    return SimpleNamespace(statut=statut, annule=annule, company=None,
                           reference='CH-1', pk=1)


class EtapesOffertesTests(SimpleTestCase):
    def _offertes(self, chantier, directeur, ordre=None, bon=True):
        with mock.patch('apps.installations.services._ordre_statuts_effectif',
                        return_value=ordre or list(Installation.STATUT_ORDER)), \
                mock.patch('apps.installations.regles_etape.bon_envoye_existe',
                           return_value=bon):
            return etapes_offertes(chantier, _compte(directeur))

    def _egal(self, cle, *args, **kwargs):
        self.assertEqual(self._offertes(*args, **kwargs),
                         CONTRAT[cle]['etapes_offertes'], cle)

    def test_materiel_commande_equipe_puis_directeur(self):
        self._egal('exemple_equipe', _chantier(S.MATERIEL_COMMANDE), False)
        self._egal('exemple', _chantier(S.MATERIEL_COMMANDE), True)

    def test_signe_sans_bon_envoye(self):
        """« Matériel commandé » sans bon : passe-outre du seul Directeur."""
        self._egal('exemple_signe_sans_bon_envoye_equipe',
                   _chantier(S.SIGNE), False, bon=False)
        self._egal('exemple_signe_sans_bon_envoye_directeur',
                   _chantier(S.SIGNE), True, bon=False)
        self.assertEqual(self._offertes(_chantier(S.SIGNE), False), [
            {'statut': 'materiel_commande', 'passe_outre': False,
             'motif_reouverture': False}])

    def test_cloture_reouverte_par_le_seul_directeur(self):
        self._egal('exemple_cloture_equipe', _chantier(S.CLOTURE), False)
        self._egal('exemple_cloture_directeur', _chantier(S.CLOTURE), True)

    def test_annule_rien_pour_personne(self):
        for statut in Installation.STATUT_ORDER:
            for directeur in (False, True):
                self._egal('exemple_annule', _chantier(statut, annule=True), directeur)

    def test_compte_non_connecte_ou_statut_inconnu_rien(self):
        self.assertEqual(etapes_offertes(
            _chantier(S.SIGNE), SimpleNamespace(is_authenticated=False)), [])
        self.assertEqual(self._offertes(_chantier('inconnu'), True), [])

    def test_entonnoir_de_la_societe_sans_planifie(self):
        """Le cycle sans « Planifié » : « En cours » est à UN pas, offert à
        l'équipe sans passe-outre."""
        ordre = [s for s in Installation.STATUT_ORDER if s != S.PLANIFIE]
        servi = {e['statut']: e['passe_outre'] for e in self._offertes(
            _chantier(S.MATERIEL_COMMANDE), False, ordre=ordre)}
        self.assertIs(servi.get('en_cours'), False)
        self.assertNotIn('installe', servi)

    def test_entonnoir_lu_une_seule_fois(self):
        with mock.patch('apps.installations.services._ordre_statuts_effectif',
                        return_value=list(Installation.STATUT_ORDER)) as lu:
            etapes_offertes(_chantier(S.PLANIFIE), _compte(True))
        self.assertEqual(lu.call_count, 1)

    def test_cle_du_detail_suit_le_droit_de_modifier(self):
        """La clé servie : la règle du PATCH portée par la vue, sinon vide."""
        for permis, cle in ((True, 'exemple'), (False, 'exemple_annule')):
            vue = SimpleNamespace(peut_modifier_le_chantier=lambda c, p=permis: p,
                                  request=SimpleNamespace(user=_compte(True)))
            with mock.patch('apps.installations.services._ordre_statuts_effectif',
                            return_value=list(Installation.STATUT_ORDER)):
                servi = DroitsDuDetailMixin(
                    context={'view': vue}).get_etapes_offertes(
                        _chantier(S.MATERIEL_COMMANDE))
            self.assertEqual(servi, CONTRAT[cle]['etapes_offertes'])
        self.assertEqual(DroitsDuDetailMixin(context={}).get_etapes_offertes(
            _chantier(S.SIGNE)), [])


class EtapesOffertesParLaRouteTests(TestCase):
    BASE = '/api/django/installations/chantiers/'

    def setUp(self):
        self.company = Company.objects.create(slug='etapes-off', nom='Étapes')
        call_command('init_roles', verbosity=0)
        self.client_fiche = Client.objects.create(
            company=self.company, nom='Bennani', telephone='0612345678')

    def _api(self, nom):
        api = APIClient()
        api.force_authenticate(get_user_model().objects.create_user(
            username=f'eo-{nom}', password='x', company=self.company,
            role=Role.objects.get(company=self.company, nom=nom)))
        return api

    def _chantier(self, reference, statut):
        return Installation.objects.create(
            company=self.company, reference=reference,
            client=self.client_fiche, statut=statut)

    def test_le_detail_sert_les_etapes_et_la_liste_non(self):
        inst = self._chantier('CHT-EO-1', S.MATERIEL_COMMANDE)
        for nom, cle in (('Directeur', 'exemple'), ('Responsable', 'exemple_equipe')):
            api = self._api(nom)
            r = api.get(f'{self.BASE}{inst.pk}/')
            self.assertEqual(r.status_code, 200, r.data)
            self.assertEqual(json.loads(json.dumps(r.data['etapes_offertes'])),
                             CONTRAT[cle]['etapes_offertes'], nom)
            r = api.get(self.BASE)
            lignes = r.data['results'] if isinstance(r.data, dict) else r.data
            self.assertTrue(lignes)
            self.assertNotIn('etapes_offertes', lignes[0])

    def test_le_patch_marque_exactement_les_etapes_en_passe_outre(self):
        """La marque servie est celle du PATCH : 409 marqué ⇔ ``passe_outre``."""
        api = self._api('Directeur')
        inst = self._chantier('CHT-EO-2', S.EN_COURS)
        offertes = api.get(f'{self.BASE}{inst.pk}/').data['etapes_offertes']
        self.assertEqual(len(offertes), 6)
        for etape in offertes:
            Installation.objects.filter(pk=inst.pk).update(statut=S.EN_COURS)
            r = api.patch(f'{self.BASE}{inst.pk}/', {'statut': etape['statut']},
                          format='json')
            self.assertIs('passe_outre' in r.data if r.status_code == 409 else False,
                          etape['passe_outre'], (etape, r.status_code))
