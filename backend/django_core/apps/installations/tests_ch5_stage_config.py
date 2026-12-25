"""
CH5 — Configuration des étapes/gates de chantier (Paramètres, Directeur-only).

Couvre :
  * le Directeur configure le flux d'étapes de SA société (ajout / retrait /
    réordonnancement / bloquant-consultatif / exigences) ;
  * un NON-Directeur (Responsable, Technicien) ne peut pas écrire (403) mais
    peut lire ;
  * une étape système protégée ne se supprime pas (409) — elle se désactive ;
  * scope multi-société (une société ne configure jamais les étapes d'une autre)
    + amorçage à la première consultation.

Run :
    python manage.py test apps.installations.tests_ch5_stage_config -v2
"""
import itertools

from django.contrib.auth import get_user_model
from django.test import TestCase
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken

from apps.installations.models import StageModele

User = get_user_model()
_seq = itertools.count(1)
BASE = '/api/django/installations/etapes-chantier'


def make_company():
    from authentication.models import Company
    n = next(_seq)
    company, _ = Company.objects.get_or_create(
        slug=f'ch5-co-{n}', defaults={'nom': f'CH5 Co {n}'})
    return company


def auth(user):
    api = APIClient()
    api.credentials(HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(user)}')
    return api


def make_directeur(company):
    """Compte Directeur : rôle système « Directeur » (porte le signal
    `passe_outre_directeur`)."""
    from apps.roles.models import Role
    from apps.roles.permissions_registre import DIRECTEUR_PERMISSIONS
    role = Role.objects.create(
        company=company, nom='Directeur', est_systeme=True,
        permissions=list(DIRECTEUR_PERMISSIONS))
    u = User.objects.create_user(
        username=f'ch5-dir-{next(_seq)}', password='x', company=company)
    u.role = role
    u.save(update_fields=['role'])
    return u


def make_responsable(company):
    """Compte NON-Directeur : rôle Technicien responsable (écrit ses chantiers
    mais ne configure pas les gates)."""
    from apps.roles.models import Role
    from apps.roles.permissions_registre import TECHNICIEN_RESP_PERMISSIONS
    role = Role.objects.create(
        company=company, nom='Technicien responsable', est_systeme=True,
        permissions=list(TECHNICIEN_RESP_PERMISSIONS))
    u = User.objects.create_user(
        username=f'ch5-resp-{next(_seq)}', password='x', company=company)
    u.role = role
    u.save(update_fields=['role'])
    return u


class StageConfigRoleGateTests(TestCase):
    def setUp(self):
        self.company = make_company()
        self.directeur = make_directeur(self.company)
        self.responsable = make_responsable(self.company)

    def test_lecture_namorce_pas_le_cycle(self):
        # AUD313 — une lecture ne crée plus aucune étape ; c'est l'action
        # d'écriture `amorcer` (Directeur) qui amorce le cycle.
        api = auth(self.responsable)
        r = api.get(f'{BASE}/')
        self.assertEqual(r.status_code, 200)
        rows = r.data['results'] if isinstance(r.data, dict) else r.data
        self.assertEqual(len(rows), 0)
        self.assertEqual(StageModele.objects.filter(
            company=self.company).count(), 0)
        auth(self.directeur).post(f'{BASE}/amorcer/', {}, format='json')
        r2 = api.get(f'{BASE}/')
        rows2 = r2.data['results'] if isinstance(r2.data, dict) else r2.data
        self.assertEqual(len(rows2), 10)  # cycle PV international amorcé

    def test_administrateur_avec_le_journal_refuse(self):
        """APOD10 — « Voir le journal » ne fait plus le Directeur : un
        Administrateur qui le porte ne configure pas les étapes."""
        from apps.roles.models import Role
        from apps.roles.permissions_registre import ADMIN_PERMISSIONS
        role = Role.objects.create(
            company=self.company, nom='Administrateur', est_systeme=True,
            permissions=[*ADMIN_PERMISSIONS, 'journal_activite_voir'])
        admin = User.objects.create_user(
            username=f'ch5-adm-{next(_seq)}', password='x', company=self.company, role=role)
        r = auth(admin).post(f'{BASE}/amorcer/', {}, format='json')
        self.assertEqual(r.status_code, 403, r.content)
        self.assertFalse(StageModele.objects.filter(company=self.company).exists())

    def test_directeur_ajoute_une_etape(self):
        api = auth(self.directeur)
        api.post(f'{BASE}/amorcer/', {}, format='json')  # AUD313 — amorce
        r = api.post(f'{BASE}/', {
            'cle': 'controle_qualite', 'libelle': 'Contrôle qualité',
            'ordre': 5, 'bloquant': True, 'exige_photos': True,
        }, format='json')
        self.assertEqual(r.status_code, 201, r.data)
        self.assertTrue(StageModele.objects.filter(
            company=self.company, cle='controle_qualite').exists())

    def test_directeur_reordonne_et_bascule_bloquant(self):
        api = auth(self.directeur)
        api.post(f'{BASE}/amorcer/', {}, format='json')
        stage = StageModele.objects.get(
            company=self.company, cle='autorisations')
        r = api.patch(f'{BASE}/{stage.id}/',
                      {'ordre': 99, 'bloquant': False}, format='json')
        self.assertEqual(r.status_code, 200, r.data)
        stage.refresh_from_db()
        self.assertEqual(stage.ordre, 99)
        self.assertFalse(stage.bloquant)

    def test_non_directeur_ne_peut_pas_ecrire(self):
        api = auth(self.responsable)
        # AUD313 — `amorcer` est une écriture : refusée à un non-Directeur.
        self.assertEqual(
            api.post(f'{BASE}/amorcer/', {}, format='json').status_code, 403)
        from apps.installations.services import seed_stages
        seed_stages(self.company)
        stage = StageModele.objects.filter(company=self.company).first()
        r = api.patch(f'{BASE}/{stage.id}/', {'ordre': 42}, format='json')
        self.assertEqual(r.status_code, 403, r.data)
        r2 = api.post(f'{BASE}/', {
            'cle': 'x', 'libelle': 'X', 'ordre': 1}, format='json')
        self.assertEqual(r2.status_code, 403)

    def test_la_regle_directeur_est_celle_de_passe_outre(self):
        # APOD10 — plus aucune copie de « qui est Directeur » côté chantier :
        # la garde de configuration et le service lisent
        # `core.passe_outre.est_directeur`. Dès que cette règle dit non (ce que
        # fera APOD1 pour un Administrateur qui ne porte que « Voir le
        # journal »), l'écriture est refusée et rien n'est écrit.
        from unittest import mock

        from core import passe_outre
        from apps.installations import services
        self.assertIs(services.est_directeur, passe_outre.est_directeur)
        api = auth(self.directeur)
        with mock.patch('core.passe_outre.est_directeur',
                        return_value=False) as regle:
            r = api.post(f'{BASE}/', {
                'cle': 'x', 'libelle': 'X', 'ordre': 1}, format='json')
        self.assertEqual(r.status_code, 403, r.data)
        self.assertIn('Configuration réservée au Directeur.', str(r.data))
        self.assertTrue(regle.called)
        self.assertFalse(StageModele.objects.filter(
            company=self.company, cle='x').exists())
        r2 = api.post(f'{BASE}/', {
            'cle': 'x', 'libelle': 'X', 'ordre': 1}, format='json')
        self.assertEqual(r2.status_code, 201, r2.data)

    def test_etape_protegee_ne_se_supprime_pas(self):
        api = auth(self.directeur)
        api.post(f'{BASE}/amorcer/', {}, format='json')
        stage = StageModele.objects.get(
            company=self.company, cle='mise_en_service')
        self.assertTrue(stage.protege)
        r = api.delete(f'{BASE}/{stage.id}/')
        self.assertEqual(r.status_code, 409, r.data)
        # Elle se DÉSACTIVE en revanche.
        r2 = api.patch(f'{BASE}/{stage.id}/', {'actif': False}, format='json')
        self.assertEqual(r2.status_code, 200)
        stage.refresh_from_db()
        self.assertFalse(stage.actif)

    def test_etape_personnalisee_supprimable(self):
        api = auth(self.directeur)
        api.post(f'{BASE}/amorcer/', {}, format='json')
        stage = StageModele.objects.create(
            company=self.company, cle='perso', libelle='Perso', ordre=20)
        r = api.delete(f'{BASE}/{stage.id}/')
        self.assertEqual(r.status_code, 204)


class StageConfigScopeTests(TestCase):
    def setUp(self):
        self.company = make_company()
        self.autre = make_company()
        self.directeur = make_directeur(self.company)

    def test_scope_par_societe(self):
        api = auth(self.directeur)
        # AUD313 — amorce la société du directeur (action d'écriture).
        api.post(f'{BASE}/amorcer/', {}, format='json')
        # Une étape d'une AUTRE société est invisible/inaccessible.
        from apps.installations.services import seed_stages
        seed_stages(self.autre)
        autre_stage = StageModele.objects.filter(company=self.autre).first()
        r = api.get(f'{BASE}/{autre_stage.id}/')
        self.assertEqual(r.status_code, 404)
        r2 = api.patch(f'{BASE}/{autre_stage.id}/',
                       {'ordre': 1}, format='json')
        self.assertEqual(r2.status_code, 404)
