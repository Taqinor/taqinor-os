"""Garde admin — un client ne peut pas être supprimé depuis /admin/.

Le catalogue produits (`stock.Produit`) et le pipeline (`crm.Lead`) sont deux
des données réelles de l'ERP ; `crm.Client` est la troisième. 14 FK PROTECT
(devis, factures, installations, tickets SAV, ventes POS, parrainages…)
bloquent déjà la suppression d'un client qui a de vrais documents. Mais un
client SANS document ("propre") n'est retenu par AUCUNE d'elles — l'admin
Django le supprimait alors SILENCIEUSEMENT, effaçant en cascade son
`crm.SiteProfile` et son `crm.PlanCompte` (13 FK CASCADE au total), et
SET_NULLant le champ `client` de TOUS ses leads (les leads survivent, mais
perdent leur rattachement — 9 FK SET_NULL au total).

Ces tests prouvent :
  * le refus pour un client protégé par une FK PROTECT (un devis) ;
  * le refus pour le client "propre" — le cas silencieux, celui où la
    suppression Django aurait réellement réussi (prouvé dynamiquement via
    NestedObjects, le collecteur qu'utilise l'admin lui-même) ;
  * que SiteProfile/PlanCompte/le rattachement du lead survivent intacts ;
  * que le message français NOMME le chemin supporté (anonymisation RGPD) ;
  * que l'action groupée `delete_selected` a disparu pour cet admin ;
  * que le garde reste CIBLÉ : un utilisateur (donnée jetable) reste
    supprimable depuis le même admin.
"""
from django.apps import apps as django_apps
from django.contrib import admin as django_admin
from django.contrib.admin.utils import NestedObjects
from django.contrib.messages import get_messages
from django.core.exceptions import PermissionDenied
from django.test import Client as DjangoTestClient, RequestFactory, TestCase
from django.urls import reverse

from apps.crm.admin import SUPPRESSION_CLIENT_INTERDITE
from apps.crm.models import Client, PlanCompte, SiteProfile
from testkit.factories import ClientFactory, CompanyFactory, DevisFactory, UserFactory


class ClientAdminDeleteGuardTests(TestCase):
    def setUp(self):
        super().setUp()
        self.company = CompanyFactory(nom='Pipeline Réel', slug='pipeline-reel')

        # Cas A — client "utilisé" : un devis le PROTECT.
        self.client_protege = ClientFactory(
            company=self.company, nom='Client Devis')
        DevisFactory(company=self.company, client=self.client_protege)

        # Cas B — le cas SILENCIEUX : client "propre", aucun document.
        # SiteProfile + PlanCompte (CASCADE) + un lead rattaché (SET_NULL).
        self.client_propre = ClientFactory(
            company=self.company, nom='Client Propre')
        self.site_profile = SiteProfile.objects.create(
            company=self.company, client=self.client_propre,
            conso_mensuelle_kwh=450)
        self.plan_compte = PlanCompte.objects.create(
            company=self.company, client=self.client_propre)
        Lead = django_apps.get_model('crm', 'Lead')
        self.lead = Lead.objects.create(
            company=self.company, nom='Lead Rattaché',
            client=self.client_propre)

        self.superuser = UserFactory(
            company=self.company, username='root-guard-client',
            is_staff=True, is_superuser=True)
        self.http = DjangoTestClient()
        self.http.force_login(self.superuser)
        self.model_admin = django_admin.site._registry[Client]

    def _request(self):
        request = RequestFactory().get('/')
        request.user = self.superuser
        return request

    def _catalogue_intact(self):
        self.assertTrue(Client.objects.filter(pk=self.client_protege.pk).exists())
        self.assertTrue(Client.objects.filter(pk=self.client_propre.pk).exists())
        # SiteProfile/PlanCompte du client "propre" survivent intacts.
        self.assertTrue(
            SiteProfile.objects.filter(pk=self.site_profile.pk).exists())
        self.assertTrue(
            PlanCompte.objects.filter(pk=self.plan_compte.pk).exists())
        # Le lead survit ET garde son rattachement client (pas de SET_NULL).
        self.lead.refresh_from_db()
        self.assertEqual(self.lead.client_id, self.client_propre.pk)

    def test_has_delete_permission_toujours_false(self):
        request = self._request()
        self.assertFalse(self.model_admin.has_delete_permission(request))
        self.assertFalse(self.model_admin.has_delete_permission(
            request, self.client_propre))

    def test_action_groupee_delete_selected_retiree(self):
        self.assertNotIn('delete_selected',
                         self.model_admin.get_actions(self._request()))

    def test_client_protege_refuse_avec_message(self):
        url = reverse('admin:crm_client_delete', args=[self.client_protege.pk])
        response = self.http.get(url)

        self.assertEqual(response.status_code, 302)
        messages = [str(m) for m in get_messages(response.wsgi_request)]
        self.assertEqual(messages, [SUPPRESSION_CLIENT_INTERDITE])
        self.assertIn('anonymize', messages[0])
        self._catalogue_intact()

    def test_client_propre_refuse_aussi(self):
        """Le cas qui détruisait réellement : RIEN ne retient ce client."""
        collector = NestedObjects(using='default')
        collector.collect([self.client_propre])
        self.assertEqual(collector.protected, set())

        url = reverse('admin:crm_client_delete', args=[self.client_propre.pk])
        response = self.http.post(url, {'post': 'yes'}, format='json')

        self.assertEqual(response.status_code, 302)
        messages = [str(m) for m in get_messages(response.wsgi_request)]
        self.assertEqual(messages, [SUPPRESSION_CLIENT_INTERDITE])
        self._catalogue_intact()

    def test_suppression_en_masse_refusee(self):
        url = reverse('admin:crm_client_changelist')
        response = self.http.post(url, {
            'action': 'delete_selected',
            '_selected_action': [str(self.client_protege.pk),
                                 str(self.client_propre.pk)],
            'post': 'yes',
        }, format='json')

        self.assertEqual(response.status_code, 200)
        self._catalogue_intact()

    def test_delete_model_et_delete_queryset_refusent(self):
        request = self._request()
        with self.assertRaises(PermissionDenied):
            self.model_admin.delete_model(request, self.client_propre)
        with self.assertRaises(PermissionDenied):
            self.model_admin.delete_queryset(
                request, Client.objects.filter(pk=self.client_propre.pk))
        self._catalogue_intact()

    def test_garde_cible_une_categorie_reste_supprimable(self):
        """Le garde ne désactive PAS la suppression partout : un objet jetable
        (ici une catégorie de stock ; ASUP22 : un compte ne se supprime plus
        depuis /admin/) part normalement."""
        Categorie = django_apps.get_model('stock', 'Categorie')
        jetable = Categorie.objects.create(company=self.company, nom='Catégorie jetable')
        url = reverse('admin:stock_categorie_delete', args=[jetable.pk])
        response = self.http.post(url, {'post': 'yes'})

        self.assertEqual(response.status_code, 302)
        self.assertFalse(Categorie.objects.filter(pk=jetable.pk).exists())
        self._catalogue_intact()


# ── Passe-outre du directeur (règle fondateur du 03/12/2026) — API ─────────

ENTETE_PASSE_OUTRE = {'HTTP_X_TAQINOR_PASSE_OUTRE': 'directeur'}


class SuppressionClientPasseOutreApiTests(TestCase):
    """``DELETE crm/clients/{id}/`` — un client qui a des devis : le 409
    d'hier pour l'équipe ; le Directeur le supprime avec ses devis quand RIEN
    d'autre ne le retient (devis sans dépendance), jamais quand une facture,
    un bon de commande… en dépend (refus non franchissable, qui les nomme)."""

    def setUp(self):
        super().setUp()
        from decimal import Decimal

        from rest_framework.test import APIClient
        from rest_framework_simplejwt.tokens import AccessToken

        from apps.roles.models import Role
        from apps.roles.permissions_registre import (
            ADMIN_PERMISSIONS, DIRECTEUR_PERMISSIONS)
        self.Decimal = Decimal
        self.company = CompanyFactory(nom='Client Passe-outre',
                                      slug='client-passe-outre')
        self.apis = {}
        for nom, perms in (('Directeur', DIRECTEUR_PERMISSIONS),
                           ('Administrateur', ADMIN_PERMISSIONS)):
            role = Role.objects.create(
                company=self.company, nom=nom, est_systeme=True,
                permissions=list(perms))
            user = UserFactory(company=self.company, role=role)
            api = APIClient()
            api.credentials(
                HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(user)}')
            self.apis[nom] = api
        self.client_obj = ClientFactory(company=self.company, nom='Client PO')
        self.devis = [
            DevisFactory(company=self.company, client=self.client_obj,
                         reference=f'DEV-CLPO-000{n}') for n in (1, 2)]
        self.url = f'/api/django/crm/clients/{self.client_obj.pk}/'

    def _journal(self):
        AuditLog = django_apps.get_model('audit', 'AuditLog')
        return AuditLog.objects.filter(
            object_id=str(self.client_obj.pk),
            detail__startswith='Passe-outre du directeur')

    def _intact(self):
        Devis = django_apps.get_model('ventes', 'Devis')
        self.assertTrue(Client.objects.filter(pk=self.client_obj.pk).exists())
        self.assertEqual(
            Devis.objects.filter(client_id=self.client_obj.pk).count(), 2)

    def test_sans_entete_409_marque_pour_le_seul_directeur(self):
        r = self.apis['Directeur'].delete(self.url)
        self.assertEqual(r.status_code, 409, r.data)
        self.assertIn('devis liés', r.data['detail'])
        self.assertEqual(r.data['passe_outre'], 'directeur')
        self.assertIn('DEV-CLPO-0001', r.data['passe_outre_effet'])
        self.assertIn('DEV-CLPO-0002', r.data['passe_outre_effet'])
        r = self.apis['Administrateur'].delete(self.url)
        self.assertEqual(r.status_code, 409, r.data)
        self.assertEqual(r.data, {'detail': "Ce client a des devis liés — "
                                            "supprimez ou réassignez ses "
                                            "devis d'abord."})
        self._intact()
        self.assertEqual(self._journal().count(), 0)

    def test_entete_directeur_supprime_client_et_devis_journal(self):
        Devis = django_apps.get_model('ventes', 'Devis')
        r = self.apis['Directeur'].delete(self.url, **ENTETE_PASSE_OUTRE)
        self.assertEqual(r.status_code, 204, getattr(r, 'data', r.content))
        self.assertFalse(Client.objects.filter(pk=self.client_obj.pk).exists())
        self.assertFalse(Devis.objects.filter(
            pk__in=[d.pk for d in self.devis]).exists())
        journal = self._journal()
        self.assertEqual(journal.count(), 1)
        ligne = journal.get()
        self.assertEqual(ligne.action, 'delete')
        self.assertIn('DEV-CLPO-0001', str(ligne.changes))
        self.assertIn('Client PO', str(ligne.changes))

    def test_entete_autre_role_409_inchange(self):
        r = self.apis['Administrateur'].delete(self.url, **ENTETE_PASSE_OUTRE)
        self.assertEqual(r.status_code, 409, r.data)
        self.assertNotIn('passe_outre', r.data)
        self._intact()

    def test_facture_retient_le_client_pour_tous(self):
        Facture = django_apps.get_model('facturation', 'Facture')
        facture = Facture.objects.create(
            company=self.company, reference='FAC-CLPO-0001',
            client=self.client_obj, statut='emise', type_facture='acompte',
            montant_ht=self.Decimal('1000'), montant_tva=self.Decimal('200'),
            montant_ttc=self.Decimal('1200'))
        for entetes in ({}, ENTETE_PASSE_OUTRE):
            r = self.apis['Directeur'].delete(self.url, **entetes)
            self.assertEqual(r.status_code, 409, r.data)
            self.assertNotIn('passe_outre', r.data)
            self.assertTrue(r.data['detail'].startswith('Ce client a des devis liés'))
            self.assertIn('Passe-outre impossible', r.data['detail'])
            self.assertIn(facture.reference, r.data['detail'])
        self._intact()
        self.assertEqual(self._journal().count(), 0)

    def test_bon_de_commande_d_un_devis_retient_le_client_pour_tous(self):
        BonCommande = django_apps.get_model('ventes', 'BonCommande')
        BonCommande.objects.create(
            company=self.company, reference='BC-CLPO-0001',
            client=self.client_obj, devis=self.devis[0],
            statut=BonCommande.Statut.EN_ATTENTE)
        r = self.apis['Directeur'].delete(self.url, **ENTETE_PASSE_OUTRE)
        self.assertEqual(r.status_code, 409, r.data)
        self.assertNotIn('passe_outre', r.data)
        self.assertIn('Passe-outre impossible', r.data['detail'])
        self.assertIn('DEV-CLPO-0001', r.data['detail'])
        self.assertIn('bon de commande', r.data['detail'])
        self._intact()
        self.assertEqual(self._journal().count(), 0)

    def test_coffre_fort_occupe_retient_le_client_pour_tous(self):
        """Le coffre partirait avec le client et son document, détaché,
        deviendrait lisible par tous les rôles : un droit de lecture ne se
        passe jamais outre. Coffre VIDE : il part avec le client."""
        from apps.ged.models import Cabinet, Coffre, Document, Folder
        cabinet = Cabinet.objects.create(company=self.company, nom='Cab')
        dossier = Folder.objects.create(
            company=self.company, cabinet=cabinet, nom='Racine')
        coffre = Coffre.objects.create(
            company=self.company, nom='Coffre Client PO',
            client=self.client_obj)
        doc = Document.objects.create(
            company=self.company, folder=dossier, coffre=coffre,
            nom='cin.pdf')
        for entetes in ({}, ENTETE_PASSE_OUTRE):
            r = self.apis['Directeur'].delete(self.url, **entetes)
            self.assertEqual(r.status_code, 409, r.data)
            self.assertNotIn('passe_outre', r.data)
            self.assertIn('Passe-outre impossible', r.data['detail'])
            self.assertIn('Coffre Client PO', r.data['detail'])
            self.assertIn('1 document', r.data['detail'])
        self._intact()
        doc.refresh_from_db()
        self.assertEqual(doc.coffre_id, coffre.pk)
        self.assertEqual(self._journal().count(), 0)
        doc.delete()
        r = self.apis['Directeur'].delete(self.url, **ENTETE_PASSE_OUTRE)
        self.assertEqual(r.status_code, 204, getattr(r, 'data', r.content))
        self.assertFalse(Coffre.objects.filter(pk=coffre.pk).exists())
