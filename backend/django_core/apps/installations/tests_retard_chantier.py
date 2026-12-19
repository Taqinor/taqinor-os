"""ACHT1000 — règle UNIQUE du retard d'un chantier (``retard_chantier.py``),
servie par ``InstallationSerializer`` en liste ET en détail.

Run :
    python manage.py test apps.installations.tests_retard_chantier -v2
"""
import datetime
import itertools
import json
from pathlib import Path

from django.contrib.auth import get_user_model
from django.test import SimpleTestCase, TestCase
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken

from core.dates import aujourd_hui_local
from apps.installations.models import Installation
from apps.installations.retard_chantier import retard_du_chantier

User = get_user_model()
_seq = itertools.count(1)
BASE = '/api/django/installations/chantiers/'
CONTRATS = Path(__file__).resolve().parent / 'contract_samples'
J = datetime.date(2026, 12, 18)


def _contrat(nom):
    return json.loads((CONTRATS / f'{nom}.json').read_text(encoding='utf-8'))


def _chantier(statut=Installation.Statut.PLANIFIE, debut=None, fin=None,
              annule=False):
    """Chantier EN MÉMOIRE (aucune base) : la règle ne lit que la ligne."""
    return Installation(statut=statut, date_pose_prevue=debut,
                        date_pose_fin_prevue=fin, annule=annule)


class RegleRetardTests(SimpleTestCase):
    def test_fin_prevue_passee_avant_installe_non_annule_en_retard(self):
        """ROUGE sur 50fb017 : module absent. Planifié, pose à J−3 sans fin
        prévue ⇒ en retard de 3 jours."""
        inst = _chantier(debut=J - datetime.timedelta(days=3))
        self.assertEqual(retard_du_chantier(inst, J),
                         {'en_retard': True, 'jours': 3})

    def test_la_fin_prevue_prime_sur_le_debut(self):
        """Mutant « lire date_pose_prevue avant date_pose_fin_prevue » ⇒ échec :
        pose commencée à J−2, fin prévue à J+1 ⇒ pas en retard."""
        inst = _chantier(debut=J - datetime.timedelta(days=2),
                         fin=J + datetime.timedelta(days=1))
        self.assertEqual(retard_du_chantier(inst, J),
                         {'en_retard': False, 'jours': None})
        inst = _chantier(debut=J - datetime.timedelta(days=5),
                         fin=J - datetime.timedelta(days=2))
        self.assertEqual(retard_du_chantier(inst, J),
                         {'en_retard': True, 'jours': 2})

    def test_fin_prevue_aujourdhui_pas_en_retard(self):
        self.assertFalse(retard_du_chantier(_chantier(debut=J), J)['en_retard'])

    def test_installe_annule_ou_sans_date_jamais_en_retard(self):
        passe = J - datetime.timedelta(days=10)
        cas = {
            'installé': _chantier(statut=Installation.Statut.INSTALLE, debut=passe),
            'clôturé': _chantier(statut=Installation.Statut.CLOTURE, debut=passe),
            'hérité posé': _chantier(statut=Installation.Statut.POSE, debut=passe),
            'annulé': _chantier(debut=passe, annule=True),
            'sans date': _chantier(),
        }
        for nom, inst in cas.items():
            with self.subTest(cas=nom):
                self.assertEqual(retard_du_chantier(inst, J),
                                 {'en_retard': False, 'jours': None})

    def test_statut_herite_avant_installe_compte(self):
        inst = _chantier(statut=Installation.Statut.POSE_EN_COURS,
                         debut=J - datetime.timedelta(days=1))
        self.assertEqual(retard_du_chantier(inst, J),
                         {'en_retard': True, 'jours': 1})


class RetardServiTests(TestCase):
    def setUp(self):
        from authentication.models import Company
        n = next(_seq)
        self.company, _ = Company.objects.get_or_create(
            slug=f'acht1000-co-{n}', defaults={'nom': f'ACHT1000 Co {n}'})
        user = User.objects.create_user(
            username=f'acht1000-{n}', password='x', company=self.company,
            role_legacy='responsable')
        self.api = APIClient()
        self.api.credentials(
            HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(user)}')
        self.inst = Installation.objects.create(
            company=self.company, reference=f'CHT-ACHT1000-{n}',
            statut=Installation.Statut.PLANIFIE,
            date_pose_prevue=aujourd_hui_local() - datetime.timedelta(days=3))

    def test_liste_et_detail_portent_le_retard_du_serveur(self):
        attendu = {'en_retard': True, 'jours': 3}
        r = self.api.get(BASE)
        self.assertEqual(r.status_code, 200)
        rows = r.data['results'] if isinstance(r.data, dict) else r.data
        ligne = next(x for x in rows if x['id'] == self.inst.id)
        self.assertEqual(ligne['retard'], attendu)
        r = self.api.get(f'{BASE}{self.inst.id}/')
        self.assertEqual(r.status_code, 200)
        self.assertEqual(r.data['retard'], attendu)

    def test_forme_du_contrat_liste_carte(self):
        contrat = _contrat('chantiers_liste_carte')
        r = self.api.get(BASE)
        rows = r.data['results'] if isinstance(r.data, dict) else r.data
        ligne = next(x for x in rows if x['id'] == self.inst.id)
        for nom in ('exemple', 'exemple_en_retard'):
            with self.subTest(exemple=nom):
                self.assertEqual(set(ligne['retard']),
                                 set(contrat[nom]['retard']))
        self.assertEqual(set(ligne['retard']),
                         set(_contrat('chantier_pret_a_poser')['exemple']['retard']))
