"""ACRM25 (C-ACRM-018) — étiquettes et motifs de perte : amorcés UNE fois,
renommages propagés.

Sonde V_VA LVIEW2-5 : renommer le motif standard « Prix » puis relire la
liste le faisait RESSUSCITER (amorçage à chaque GET) ; une étiquette standard
supprimée revenait de même ; renommer une étiquette EN USAGE laissait les
leads sur l'ancien libellé (``en_usage`` [0]). Désormais : l'amorçage ne
recrée jamais un libellé standard déjà proposé, le renommage suit dans
``Lead.tags`` / ``Lead.motif_perte`` (une ligne « en masse » au chatter), et
la suppression d'un libellé en usage reste refusée (garde L779/L780,
réponse 409 historique conservée).

API réelle ; aucun mock.
"""
from django.contrib.auth import get_user_model
from django.db import connection
from django.test import TestCase
from django.test.utils import CaptureQueriesContext
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken

from authentication.models import Company

from apps.crm.models import (
    Canal, Lead, LeadActivity, LeadTag, MotifPerte, MotifPerteStandardPropose,
)
from apps.crm.referentiels_views import _DEFAULT_MOTIFS_PERTE

User = get_user_model()
TAGS = '/api/django/crm/tags/'
MOTIFS = '/api/django/crm/motifs-perte/'
CANAUX = '/api/django/crm/canaux/'


def _lignes(resp):
    return resp.data['results'] if isinstance(resp.data, dict) else resp.data


class ReferentielsTests(TestCase):

    def setUp(self):
        self.company = Company.objects.create(
            nom='ACRM25 Solaire', slug='acrm25-referentiels')
        self.admin = User.objects.create_user(
            username='acrm25-admin', password='x', company=self.company,
            role_legacy='admin')
        self.api = APIClient()
        self.api.credentials(HTTP_AUTHORIZATION=(
            f'Bearer {AccessToken.for_user(self.admin)}'))
        # Premier chargement : amorçage des deux listes.
        self.assertEqual(self.api.get(TAGS).status_code, 200)
        self.assertEqual(self.api.get(MOTIFS).status_code, 200)

    def _noms(self, url):
        return sorted(r['nom'] for r in _lignes(self.api.get(url)))

    def test_renommage_ne_ressuscite_pas(self):
        prix = MotifPerte.objects.get(company=self.company, nom='Prix')
        resp = self.api.patch(f'{MOTIFS}{prix.pk}/',
                              {'nom': 'Prix trop élevé'}, format='json')
        self.assertEqual(resp.status_code, 200, resp.content)
        premiere = self._noms(MOTIFS)
        self.assertNotIn('Prix', premiere)
        self.assertIn('Prix trop élevé', premiere)
        self.assertEqual(self._noms(MOTIFS), premiere)

    def test_suppression_ne_ressuscite_pas(self):
        tag = LeadTag.objects.get(company=self.company,
                                  nom='Compare les devis')
        resp = self.api.delete(f'{TAGS}{tag.pk}/')
        self.assertEqual(resp.status_code, 204, resp.content)
        premiere = self._noms(TAGS)
        self.assertNotIn('Compare les devis', premiere)
        self.assertEqual(self._noms(TAGS), premiere)

    def test_renommage_propage(self):
        tag = LeadTag.objects.get(company=self.company,
                                  nom='Facilité de paiement')
        lead = Lead.objects.create(
            company=self.company, nom='Porteur',
            tags='Facilité de paiement, VIP')
        resp = self.api.patch(f'{TAGS}{tag.pk}/',
                              {'nom': 'Paiement échelonné'}, format='json')
        self.assertEqual(resp.status_code, 200, resp.content)
        lead.refresh_from_db()
        self.assertEqual(lead.tags, 'Paiement échelonné, VIP')
        ligne = next(r for r in _lignes(self.api.get(TAGS))
                     if r['nom'] == 'Paiement échelonné')
        self.assertEqual(ligne['en_usage'], 1)
        self.assertTrue(LeadActivity.objects.filter(
            lead=lead, field='tags', bulk=True).exists())
        motif = MotifPerte.objects.get(company=self.company,
                                       nom='Concurrent')
        perdu = Lead.objects.create(company=self.company, nom='Perdu',
                                    motif_perte='Concurrent')
        self.api.patch(f'{MOTIFS}{motif.pk}/',
                       {'nom': 'Concurrent moins cher'}, format='json')
        perdu.refresh_from_db()
        self.assertEqual(perdu.motif_perte, 'Concurrent moins cher')

    def test_suppression_en_usage_refusee(self):
        tag = LeadTag.objects.get(company=self.company, nom='En construction')
        Lead.objects.create(company=self.company, nom='Porteur',
                            tags='En construction')
        resp = self.api.delete(f'{TAGS}{tag.pk}/')
        self.assertIn(resp.status_code, (400, 409))
        self.assertTrue(LeadTag.objects.filter(pk=tag.pk).exists())

    def _renommer_puis_enregistrer(self, url, ref, nouveau, lead, champ, tape):
        """L5F-282 — fiche lue, libellé renommé dans les Paramètres, puis la
        fiche (ancienne version) est enregistrée sur le même champ."""
        fiche = f'/api/django/crm/leads/{lead.pk}/'
        vue = self.api.get(fiche).data['lock_version']
        resp = self.api.patch(f'{url}{ref.pk}/', {'nom': nouveau},
                              format='json')
        self.assertEqual(resp.status_code, 200, resp.content)
        lead.refresh_from_db()
        renommee = getattr(lead, champ)
        resp = self.api.patch(fiche, {champ: tape, 'lock_version': vue},
                              format='json')
        self.assertEqual(resp.status_code, 409, resp.content)
        self.assertEqual(resp.json()['code'], 'conflit_version')
        lead.refresh_from_db()
        self.assertEqual(getattr(lead, champ), renommee)
        relue = self.api.get(fiche).data['lock_version']
        resp = self.api.patch(fiche, {champ: tape, 'lock_version': relue},
                              format='json')
        self.assertEqual(resp.status_code, 200, resp.content)
        lead.refresh_from_db()
        self.assertEqual(getattr(lead, champ), tape)

    def test_etiquette_renommee_depasse_la_version_lue(self):
        tag = LeadTag.objects.get(company=self.company,
                                  nom='Facilité de paiement')
        lead = Lead.objects.create(company=self.company, nom='Porteur',
                                   tags='Facilité de paiement, VIP')
        self._renommer_puis_enregistrer(
            TAGS, tag, 'Paiement échelonné', lead, 'tags',
            'Facilité de paiement, VIP, Toiture plate')

    def test_motif_renomme_depasse_la_version_lue(self):
        motif = MotifPerte.objects.get(company=self.company, nom='Concurrent')
        lead = Lead.objects.create(company=self.company, nom='Perdu',
                                   perdu=True, motif_perte='Concurrent')
        self._renommer_puis_enregistrer(
            MOTIFS, motif, 'Concurrent moins cher', lead, 'motif_perte',
            'Prix')


class _UsageBase(TestCase):
    """L5F-288 — société où rien ne s'amorce : les listes ne contiennent que
    les lignes créées par le test."""

    def setUp(self):
        self.company = Company.objects.create(
            nom='L5F288 Solaire', slug='l5f288-referentiels')
        self.autre = Company.objects.create(
            nom='L5F288 Voisine', slug='l5f288-voisine')
        self.admin = User.objects.create_user(
            username='l5f288-admin', password='x', company=self.company,
            role_legacy='admin')
        self.api = APIClient()
        self.api.credentials(HTTP_AUTHORIZATION=(
            f'Bearer {AccessToken.for_user(self.admin)}'))
        for nom, _junk in _DEFAULT_MOTIFS_PERTE:
            MotifPerteStandardPropose.objects.create(
                company=self.company, nom=nom)

    def _lead(self, company=None, **champs):
        """Un lead dont les valeurs sont écrites TELLES QUELLES en base."""
        lead = Lead.objects.create(company=company or self.company,
                                   nom='Fictif')
        Lead.all_objects.filter(pk=lead.pk).update(**champs)
        return lead


class UsageValeurTests(_UsageBase):
    """L5F-288 — gel : la valeur de ``en_usage`` de chaque liste."""

    def _reponse(self, url, lignes):
        resp = self.api.get(url)
        self.assertEqual(resp.status_code, 200, resp.content)
        self.assertEqual(resp.json(), {
            'count': len(lignes), 'next': None, 'previous': None,
            'results': lignes})

    def _pieges(self, **champs):
        """Les leads qui ne comptent JAMAIS, avec la valeur exacte."""
        self._lead(is_deleted=True, **champs)
        self._lead(exemple=True, **champs)
        self._lead(company=self.autre, **champs)

    def test_motifs(self):
        refs = [MotifPerte.objects.create(company=self.company, nom=nom)
                for nom in ('  Bordé  ', 'Inutilisé', 'Zinc', '   ')]
        self._lead(motif_perte='Zinc')
        self._lead(motif_perte='ZINC')
        self._lead(motif_perte='zinc', is_archived=True)
        self._lead(motif_perte=' Zinc ')
        self._lead(motif_perte='Zinc plus')
        self._lead(motif_perte='BORDÉ')
        self._lead(motif_perte='')
        self._pieges(motif_perte='Zinc')
        attendu = {'   ': 0, '  Bordé  ': 1, 'Inutilisé': 0, 'Zinc': 3}
        noms = list(MotifPerte.objects.filter(company=self.company)
                    .values_list('nom', flat=True))
        par_nom = {r.nom: r for r in refs}
        self._reponse(MOTIFS, [
            {'id': par_nom[n].pk, 'nom': n, 'archived': False,
             'est_junk': False, 'en_usage': attendu[n]} for n in noms])

    def test_etiquettes(self):
        attendu = {
            ' Toiture ': 3, 'Grande Straße': 0, 'Inutile': 0,
            'Kelvin k': 0, 'Vue, mer': 0, 'Étage': 2, 'Ferme': 1,
            'Straße': 1,
        }
        refs = {nom: LeadTag.objects.create(company=self.company, nom=nom)
                for nom in attendu}
        self._lead(tags='Ferme,  toiture ,VIP')
        self._lead(tags='TOITURE, Toiture')
        self._lead(tags='Toiture', is_archived=True)
        self._lead(tags='Toiture plate, Étagère, Vue, mer')
        self._lead(tags='étage')
        self._lead(tags='VIP, ÉTAGE')
        self._lead(tags='GRANDE STRASSE')
        self._lead(tags='straße')
        self._lead(tags='Kelvin \u212a')
        self._lead(tags='')
        self._lead(tags=None)
        self._pieges(tags='Toiture, Inutile')
        noms = list(LeadTag.objects.filter(company=self.company)
                    .values_list('nom', flat=True))
        self._reponse(TAGS, [
            {'id': refs[n].pk, 'nom': n, 'couleur': '', 'archived': False,
             'en_usage': attendu[n]} for n in noms])

    def test_canaux(self):
        attendu = [('site_web', 2), ('inutile', 0), ('Autre', 1),
                   ('bordé ', 0)]
        refs = [Canal.objects.create(company=self.company, cle=cle,
                                     libelle=cle, ordre=i)
                for i, (cle, _n) in enumerate(attendu)]
        self._lead(canal='site_web')
        self._lead(canal='site_web', is_archived=True)
        self._lead(canal='SITE_WEB')
        self._lead(canal=' site_web')
        self._lead(canal='Autre')
        self._lead(canal='bordé')
        self._lead(canal=None)
        self._pieges(canal='site_web')
        self._reponse(CANAUX, [
            {'id': ref.pk, 'cle': ref.cle, 'libelle': ref.libelle,
             'ordre': ref.ordre, 'protege': False, 'archived': False,
             'en_usage': n} for ref, (_cle, n) in zip(refs, attendu)])

    def test_superutilisateur_sans_societe(self):
        """Il voit toutes les sociétés : chaque ligne compte la SIENNE."""
        refs = [Canal.objects.create(company=c, cle='grange', libelle='G')
                for c in (self.company, self.autre)]
        self._lead(canal='grange')
        self._lead(company=self.autre, canal='grange')
        self._lead(company=self.autre, canal='grange')
        plateforme = User.objects.create_superuser(
            username='l5f288-plateforme', password='x', email='p@example.com')
        self.api.credentials(HTTP_AUTHORIZATION=(
            f'Bearer {AccessToken.for_user(plateforme)}'))
        vus = {r['id']: r['en_usage'] for r in _lignes(self.api.get(CANAUX))}
        self.assertEqual((vus[refs[0].pk], vus[refs[1].pk]), (1, 2))

    def test_detail_et_ecritures(self):
        self._lead(tags='Grange, VIP', motif_perte='GRANGE', canal='grange')
        for url, corps in (
                (TAGS, {'nom': 'Grange'}), (MOTIFS, {'nom': 'Grange'}),
                (CANAUX, {'cle': 'grange', 'libelle': 'Grange'})):
            with self.subTest(url=url):
                cree = self.api.post(url, corps, format='json')
                self.assertEqual(cree.status_code, 201, cree.content)
                self.assertEqual(cree.json()['en_usage'], 1)
                fiche = f"{url}{cree.json()['id']}/"
                self.assertEqual(self.api.get(fiche).json()['en_usage'], 1)
                modifie = self.api.patch(fiche, {'archived': True},
                                         format='json')
                self.assertEqual(modifie.json()['en_usage'], 1)


class UsageBudgetTests(_UsageBase):
    """L5F-288 — le nombre de requêtes d'une liste ne dépend pas du nombre
    de lignes."""

    def _budget(self, url, creer, plafond):
        self._lead(tags='Ligne 1, Ligne 7', motif_perte='ligne 1',
                   canal='Ligne 1')
        comptes = {}
        for debut, fin in ((0, 5), (5, 50)):
            for i in range(debut, fin):
                creer(i)
            self.api.get(url)  # échauffement
            with CaptureQueriesContext(connection) as requetes:
                resp = self.api.get(url)
            self.assertEqual(len(resp.json()['results']), fin, resp.content)
            self.assertEqual(
                sum(r['en_usage'] for r in resp.json()['results']),
                1 if fin == 5 or url != TAGS else 2)
            comptes[fin] = len(requetes)
        self.assertEqual(comptes[5], comptes[50], comptes)
        self.assertLessEqual(comptes[50], plafond, comptes)

    def test_motifs(self):
        self._budget(MOTIFS, lambda i: MotifPerte.objects.create(
            company=self.company, nom=f'Ligne {i}'), 9)

    def test_etiquettes(self):
        self._budget(TAGS, lambda i: LeadTag.objects.create(
            company=self.company, nom=f'Ligne {i}'), 8)

    def test_canaux(self):
        self._budget(CANAUX, lambda i: Canal.objects.create(
            company=self.company, cle=f'Ligne {i}', libelle=f'Ligne {i}'), 8)
