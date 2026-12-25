"""D-CHL5-65 — le journal d'activité général recopie le diff du profil société :
commission et prix cible n'y sont lus que par un Directeur."""
from types import SimpleNamespace
from unittest import mock

from django.contrib.contenttypes.models import ContentType
from django.test import SimpleTestCase, TestCase
from django.utils import timezone
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken

from apps.audit.models import AuditLog
from apps.audit.serializers import (
    AuditLogSerializer, champs_caches, ligne_entierement_cachee, sans_reglages_fermes,
)
from apps.parametres.models import CompanyProfile
from apps.roles.models import Role
from apps.roles.permissions_registre import (
    DIRECTEUR_PERMISSIONS, RESPONSABLE_PERMISSIONS,
)
from authentication.models import Company, CustomUser

LECTEUR = [*RESPONSABLE_PERMISSIONS, 'journal_activite_voir', 'roles_gerer']
COMMISSION = {'field': 'commission_valeur', 'old': '5.00', 'new': '7.25'}
CIBLE = {'field': 'prix_cible_kwc_defaut', 'old': None, 'new': '8123'}
NOM = {'field': 'nom', 'old': 'A', 'new': 'Atlas'}
BASE = '/api/django/audit/'


def compte(permissions):
    return CustomUser(company_id=1, role=Role(pk=1, nom='R', permissions=list(permissions)))


def entree(*changes, modele='companyprofile'):
    ct = ContentType(pk=1, app_label='parametres', model=modele)
    return AuditLog(action='update', content_type=ct, changes=list(changes))


def detail(ligne, user):
    contexte = {'request': SimpleNamespace(user=user)}
    return AuditLogSerializer(context=contexte).get_detail(ligne)


class LigneSansBaseTests(SimpleTestCase):
    def test_une_ligne_mixte_perd_ses_montants(self):
        ligne = entree(NOM, COMMISSION, CIBLE)
        self.assertIn('7.25', detail(ligne, compte(DIRECTEUR_PERMISSIONS)))
        lu = detail(ligne, compte(LECTEUR))
        self.assertIn('Atlas', lu)
        for trace in ('7.25', '8123', 'ommission', 'cible'):
            self.assertNotIn(trace, lu)

    def test_une_ligne_de_montant_seul_est_cachee(self):
        ligne = entree(COMMISSION, CIBLE)
        self.assertTrue(ligne_entierement_cachee(ligne, compte(LECTEUR)))
        self.assertFalse(ligne_entierement_cachee(ligne, compte(DIRECTEUR_PERMISSIONS)))
        self.assertFalse(ligne_entierement_cachee(entree(NOM, CIBLE), compte(LECTEUR)))

    def test_seul_le_profil_societe_est_concerne(self):
        self.assertEqual(
            champs_caches(entree(COMMISSION, modele='tariffsettings'), compte(LECTEUR)), set())

    def test_le_jeu_de_lignes_ecarte_les_seules_lignes_fermees(self):
        lignes = [entree(COMMISSION), entree(NOM, COMMISSION)]
        for pk, ligne in enumerate(lignes, 11):
            ligne.pk = pk
        tout = AuditLog.objects.all()
        with mock.patch.object(AuditLog, 'objects') as gestion:
            gestion.filter.return_value.select_related.return_value = lignes
            self.assertIs(sans_reglages_fermes(tout, compte(DIRECTEUR_PERMISSIONS)), tout)
            sql = str(sans_reglages_fermes(tout, compte(LECTEUR)).query)
        self.assertIn('IN (11)', sql)


class JournalGeneralTests(TestCase):
    """Parcours réel (base requise : joué par la CI)."""

    def setUp(self):
        self.co = Company.objects.create(slug='jrn-general', nom='Jrn G')
        self.directeur = self._api('jg_dir', DIRECTEUR_PERMISSIONS)
        self.lecteur = self._api('jg_lec', LECTEUR)
        self.profil = CompanyProfile.objects.get_or_create(
            company=self.co, defaults={'nom': 'Jrn G'})[0]
        self.ct = ContentType.objects.get_for_model(CompanyProfile)
        AuditLog.objects.filter(company=self.co).delete()
        self.fermee = self._ligne(COMMISSION, CIBLE)
        self.mixte = self._ligne(NOM, COMMISSION)

    def _ligne(self, *changes):
        return AuditLog.objects.create(
            company=self.co, action=AuditLog.Action.UPDATE, content_type=self.ct,
            object_id=str(self.profil.pk), object_repr='Profil',
            changes=list(changes))

    def _api(self, nom, permissions):
        role = Role.objects.create(
            company=self.co, nom=nom, permissions=list(permissions))
        user = CustomUser.objects.create_user(
            username=nom, password='x', company=self.co, role=role)
        api = APIClient()
        api.credentials(HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(user)}')
        return api

    def test_liste_et_detail(self):
        filtre = {'module': 'parametres'}
        ids = {}
        for nom, api in (('d', self.directeur), ('l', self.lecteur)):
            rep = api.get(f'{BASE}entries/', filtre)
            self.assertEqual(rep.status_code, 200)
            ids[nom] = {e['id'] for e in rep.data['results']}
            self.assertEqual('7.25' in str(rep.data), nom == 'd')
        self.assertEqual(ids['d'], {self.fermee.pk, self.mixte.pk})
        self.assertEqual(ids['l'], {self.mixte.pk})
        url = f'{BASE}entries/{self.fermee.pk}/'
        self.assertEqual(self.directeur.get(url).status_code, 200)
        self.assertEqual(self.lecteur.get(url).status_code, 404)

    def test_comptes(self):
        filtre = {'module': 'parametres'}
        self.assertEqual(self.directeur.get(f'{BASE}stats/', filtre).data['total'], 2)
        self.assertEqual(self.lecteur.get(f'{BASE}stats/', filtre).data['total'], 1)
        for api, attendu in ((self.directeur, 2), (self.lecteur, 1)):
            churn = api.get(f'{BASE}analytics/').data['object_churn']
            self.assertEqual([c['count'] for c in churn if
                              c['content_type__model'] == 'companyprofile'], [attendu])

    def test_historique_et_etat_a_une_date(self):
        objet = f'{BASE}objets/parametres.companyprofile/{self.profil.pk}/'
        maintenant = {'date': timezone.now().isoformat()}
        for api, attendu in ((self.directeur, True), (self.lecteur, False)):
            etat = api.get(f'{objet}as-of/', maintenant)
            self.assertEqual(etat.status_code, 200)
            self.assertEqual(etat.data['fields'].get('nom'), 'Atlas')
            self.assertEqual('commission_valeur' in etat.data['fields'], attendu)
            self.assertEqual('prix_cible_kwc_defaut' in etat.data['fields'], attendu)
            histoire = api.get(self._url_historique())
            self.assertEqual(histoire.status_code, 200)
            self.assertEqual(histoire.data['count'], 2 if attendu else 1)
            self.assertEqual('7.25' in str(histoire.data), attendu)

    def _url_historique(self):
        from django.urls import reverse
        return reverse('audit-object-history', kwargs={
            'content_type': 'parametres.companyprofile',
            'object_id': str(self.profil.pk)})
