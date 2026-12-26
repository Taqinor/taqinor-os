"""AUD506 — ``BonCommande.statut`` writable en PATCH, zéro ``perform_update`` :
LIVRE atteignable sans réservation stock ni preuve de livraison.

LE TROU FERMÉ. ``BonCommandeSerializer`` ne verrouillait pas ``statut``
(``fields = '__all__'`` sans ``statut`` en ``read_only_fields``) et
``BonCommandeViewSet`` n'a AUCUN ``perform_update`` (comportement DRF par
défaut : le PATCH écrit tel quel). ``confirmer`` crée la réservation stock,
``marquer_livre`` la consomme et capture ``pv_livraison`` (FG51) — aucune des
deux n'était appelée par un PATCH brut : un BC pouvait passer directement
``en_attente`` → ``livre`` sans qu'aucun mouvement de stock n'existe (même
famille que AUD322).

Ce module prouve : un PATCH {statut: 'livre'} est désormais refusé (le champ
est ignoré, DRF répond 200 sans rien changer — comportement identique aux
autres champs read-only du même sérialiseur, cf. FG51 pv_livraison/
date_livraison_reelle) et le statut ne bouge QUE via les actions dédiées.

Run :
    powershell -File scripts/test-backend.ps1 -RestoreDb \
        -Modules "apps.ventes.tests.test_aud506_bon_commande_statut_dedie"
"""
from decimal import Decimal

from django.contrib.auth import get_user_model
from django.test import TestCase
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken

from authentication.models import Company
from apps.crm.models import Client
from apps.stock.models import Produit, MouvementStock
from apps.ventes.models import BonCommande, Devis, LigneDevis

User = get_user_model()


def _company():
    return Company.objects.get_or_create(
        slug='aud506-co', defaults={'nom': 'AUD506 Co'})[0]


class PatchStatutIgnoreSansMouvementStock(TestCase):
    """Le PATCH brut n'a plus aucun effet sur le statut ni sur le stock."""

    def setUp(self):
        self.company = _company()
        self.user = User.objects.create_user(
            username='aud506_resp', password='x', role_legacy='responsable',
            company=self.company)
        self.api = APIClient()
        self.api.credentials(
            HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(self.user)}')
        self.client_obj = Client.objects.create(
            company=self.company, nom='Client', prenom='AUD506',
            telephone='+212600000506')
        self.produit = Produit.objects.create(
            company=self.company, nom='Panneau AUD506', sku='AUD506-P',
            prix_vente=Decimal('1000'), quantite_stock=20,
            tva=Decimal('20.00'))
        self.devis = Devis.objects.create(
            company=self.company, reference='DEV-AUD506-0001',
            client=self.client_obj, statut=Devis.Statut.ACCEPTE,
            taux_tva=Decimal('20.00'))
        LigneDevis.objects.create(
            devis=self.devis, produit=self.produit, designation='Panneau',
            quantite=Decimal('5'), prix_unitaire=Decimal('1000'),
            taux_tva=Decimal('20.00'))
        self.bc = BonCommande.objects.create(
            company=self.company, reference='BC-AUD506-0001',
            client=self.client_obj, devis=self.devis,
            statut=BonCommande.Statut.EN_ATTENTE)

    def test_patch_statut_livre_est_ignore(self):
        """Avant le fix ce PATCH faisait passer le BC à `livre` (200) sans
        aucune réservation ni mouvement de stock, ni `pv_livraison` — le
        prouver ici en confirmant l'état APRÈS fix : le champ est ignoré."""
        resp = self.api.patch(
            f'/api/django/ventes/bons-commande/{self.bc.id}/',
            {'statut': 'livre'}, format='json')
        self.assertEqual(resp.status_code, 200, resp.data)
        self.bc.refresh_from_db()
        self.assertEqual(self.bc.statut, BonCommande.Statut.EN_ATTENTE)
        self.assertIsNone(self.bc.date_livraison_reelle)
        self.assertFalse(self.bc.has_proof_of_delivery)
        self.assertEqual(MouvementStock.objects.count(), 0)
        self.produit.refresh_from_db()
        self.assertEqual(self.produit.quantite_stock, 20)

    def test_patch_statut_confirme_est_ignore(self):
        resp = self.api.patch(
            f'/api/django/ventes/bons-commande/{self.bc.id}/',
            {'statut': 'confirme'}, format='json')
        self.assertEqual(resp.status_code, 200, resp.data)
        self.bc.refresh_from_db()
        self.assertEqual(self.bc.statut, BonCommande.Statut.EN_ATTENTE)

    def test_booleen_strict_400(self):
        # CI #997 — ``signe_au_domicile: 0`` était converti en ``False``.
        resp = self.api.patch(
            f'/api/django/ventes/bons-commande/{self.bc.id}/',
            {'signe_au_domicile': 0}, format='json')
        self.assertEqual(resp.status_code, 400, resp.data)
        self.assertIn('signe_au_domicile', resp.data)

    def test_le_chemin_dedie_confirmer_fonctionne_toujours(self):
        resp = self.api.post(
            f'/api/django/ventes/bons-commande/{self.bc.id}/confirmer/')
        self.assertEqual(resp.status_code, 200, resp.data)
        self.bc.refresh_from_db()
        self.assertEqual(self.bc.statut, BonCommande.Statut.CONFIRME)

    def test_le_chemin_dedie_marquer_livre_fonctionne_toujours(self):
        self.api.post(
            f'/api/django/ventes/bons-commande/{self.bc.id}/confirmer/')
        resp = self.api.post(
            f'/api/django/ventes/bons-commande/{self.bc.id}/marquer-livre/')
        self.assertEqual(resp.status_code, 200, resp.data)
        self.bc.refresh_from_db()
        self.assertEqual(self.bc.statut, BonCommande.Statut.LIVRE)
        self.assertIsNotNone(self.bc.date_livraison_reelle)
        self.assertEqual(MouvementStock.objects.count(), 1)


class ConvertirEnBcTests(TestCase):
    """AMET6 (C-AMET-008) — « Convertir en BC » crée le BC par LA porte
    unique `facturation_ops.creer_bon_commande` (AMET5) : même contrôle
    « BC existant », même message, même événement, émis une seule fois."""

    def setUp(self):
        self.company = _company()
        self.user = User.objects.create_user(
            username='amet6_resp', password='x', role_legacy='responsable',
            company=self.company)
        self.api = APIClient()
        self.api.credentials(
            HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(self.user)}')
        self.client_obj = Client.objects.create(
            company=self.company, nom='Client', prenom='AMET6',
            telephone='+212600000606')
        self.devis = Devis.objects.create(
            company=self.company, reference='DEV-AMET6-0001',
            client=self.client_obj, statut=Devis.Statut.ACCEPTE,
            taux_tva=Decimal('20.00'))

    def test_convertir_en_bc_passe_par_creer_bon_commande(self):
        from unittest import mock
        from apps.ventes.domain import facturation_ops
        from core.events import bon_commande_cree
        recus = []

        def _recepteur(sender, instance=None, **kwargs):
            recus.append(instance.pk)
        bon_commande_cree.connect(_recepteur, weak=False)
        self.addCleanup(bon_commande_cree.disconnect, _recepteur)
        url = f'/api/django/ventes/devis/{self.devis.id}/convertir-bc/'
        with mock.patch.object(
                facturation_ops, 'creer_bon_commande',
                wraps=facturation_ops.creer_bon_commande) as porte:
            r = self.api.post(url)
        self.assertEqual(r.status_code, 201, r.data)
        self.assertEqual(porte.call_count, 1)
        bc = BonCommande.objects.get(devis=self.devis)
        self.assertEqual(r.data['reference'], bc.reference)
        self.assertEqual(bc.company_id, self.company.id)
        self.assertEqual(bc.statut, BonCommande.Statut.EN_ATTENTE)
        self.assertEqual(recus, [bc.pk])  # événement émis une seule fois

        # Doublon : même message par les deux portes, aucun second BC
        # ni second événement.
        message = facturation_ops.MESSAGE_BC_EXISTANT
        r2 = self.api.post(url)
        self.assertEqual(r2.status_code, 409, r2.data)  # CI #997 fuzz : refus d'état, 409
        self.assertEqual(r2.data['detail'], message)
        r3 = self.api.post(
            '/api/django/ventes/bons-commande/',
            {'client': self.client_obj.id, 'devis': self.devis.id},
            format='json')
        self.assertEqual(r3.status_code, 409, r3.data)  # CI #997 (2)
        self.assertIn(message, str(r3.data))
        self.assertEqual(BonCommande.objects.filter(devis=self.devis).count(),
                         1)
        self.assertEqual(recus, [bc.pk])

    def test_put_patch_vers_un_devis_deja_converti_409(self):
        """api-fuzz #1176 — PUT/PATCH conforme re-pointant un AUTRE BC sur un
        devis qui a déjà le sien : refus d'ÉTAT 409 (message de la porte
        unique AMET5), plus le 400 du validateur d'unicité ; le BC garde son
        devis. Re-poser son PROPRE devis reste un 200."""
        from apps.ventes.domain import facturation_ops
        BonCommande.objects.create(
            company=self.company, reference='BC-AMET6-0001',
            client=self.client_obj, devis=self.devis,
            statut=BonCommande.Statut.EN_ATTENTE)
        autre = BonCommande.objects.create(
            company=self.company, reference='BC-AMET6-0002',
            client=self.client_obj, statut=BonCommande.Statut.EN_ATTENTE)
        url = f'/api/django/ventes/bons-commande/{autre.id}/'
        corps = {'client': self.client_obj.id, 'devis': self.devis.id,
                 'note': '', 'signe_au_domicile': False}
        for methode in ('patch', 'put'):
            with self.subTest(methode=methode):
                r = getattr(self.api, methode)(url, corps, format='json')
                self.assertEqual(r.status_code, 409, r.data)
                self.assertIn(facturation_ops.MESSAGE_BC_EXISTANT, str(r.data))
        autre.refresh_from_db()
        self.assertIsNone(autre.devis_id)
        bc = BonCommande.objects.get(devis=self.devis)
        r = self.api.patch(f'/api/django/ventes/bons-commande/{bc.id}/',
                           {'devis': self.devis.id, 'note': 'ok'},
                           format='json')
        self.assertEqual(r.status_code, 200, r.data)

    def test_bc_livre_ne_change_ni_de_devis_ni_de_client(self):
        """ATOT48 — hors « en attente », ``devis`` et ``client`` sont figés
        (409 à valeur changée) ; la note et la re-pose de sa valeur passent."""
        bc = BonCommande.objects.create(
            company=self.company, reference='BC-ATOT48-0001',
            client=self.client_obj, devis=self.devis,
            statut=BonCommande.Statut.EN_ATTENTE)
        BonCommande.objects.filter(pk=bc.pk).update(
            statut=BonCommande.Statut.LIVRE)
        d2 = Devis.objects.create(
            company=self.company, reference='DEV-ATOT48-0002',
            client=self.client_obj, statut=Devis.Statut.ACCEPTE,
            taux_tva=Decimal('20.00'))
        client_b = Client.objects.create(
            company=self.company, nom='Autre', prenom='ATOT48',
            telephone='+212600000648')
        url = f'/api/django/ventes/bons-commande/{bc.id}/'
        for corps in ({'devis': d2.id}, {'client': client_b.id}):
            r = self.api.patch(url, corps, format='json')
            self.assertEqual(r.status_code, 409, r.data)
            self.assertIn('ne change plus de devis ni de client', str(r.data))
        for corps in ({'note': 'x'}, {'devis': self.devis.id}):
            r = self.api.patch(url, corps, format='json')
            self.assertEqual(r.status_code, 200, r.data)
        bc.refresh_from_db()
        self.assertEqual((bc.devis_id, bc.client_id),
                         (self.devis.id, self.client_obj.id))
        attente = BonCommande.objects.create(
            company=self.company, reference='BC-ATOT48-0002',
            client=self.client_obj, statut=BonCommande.Statut.EN_ATTENTE)
        r = self.api.patch(f'/api/django/ventes/bons-commande/{attente.id}/',
                           {'devis': d2.id}, format='json')
        self.assertEqual(r.status_code, 200, r.data)

    def test_delete_bon_commande_refuse_405(self):
        """ASUP19 — un BC facturé ne s'efface pas : le BC et le lien de sa
        facture émise restent intacts. Passe-outre du directeur (03/12/2026)
        — la route DELETE existe pour le Directeur seul (les autres comptes
        gardent le 405, ``PasseOutreBonCommandeTests``) ; une facture en
        dépend : 409 qui la LISTE, jamais franchissable, en-tête ou pas."""
        from apps.roles.models import Role
        from apps.roles.permissions_registre import CANONICAL_SYSTEM_ROLES
        from apps.ventes.models import Facture
        role = Role.objects.create(company=self.company, nom='Directeur',
                                   permissions=dict(CANONICAL_SYSTEM_ROLES)['Directeur'])
        directeur = User.objects.create_user(username='asup19_dir', password='x', company=self.company, role=role)
        api = APIClient()
        api.credentials(HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(directeur)}')
        bc = BonCommande.objects.create(
            company=self.company, reference='BC-ASUP19-0001', client=self.client_obj,
            devis=self.devis, statut=BonCommande.Statut.CONFIRME)
        facture = Facture.objects.create(
            company=self.company, client=self.client_obj, reference='FAC-ASUP19-0001',
            statut=Facture.Statut.EMISE, bon_commande=bc, montant_ttc=Decimal('1200'))
        for entetes in ({}, {'HTTP_X_TAQINOR_PASSE_OUTRE': 'directeur'}):
            r = api.delete(f'/api/django/ventes/bons-commande/{bc.id}/',
                           **entetes)
            self.assertEqual(r.status_code, 409, getattr(r, 'data', r.content))
            self.assertIn('1 facture', r.data['dependances'])
            self.assertNotIn('passe_outre', r.data)
        self.assertTrue(BonCommande.objects.filter(pk=bc.pk).exists())
        facture.refresh_from_db()
        self.assertEqual(facture.bon_commande_id, bc.pk)
        self.assertEqual(self.api.get(f'/api/django/ventes/bons-commande/{bc.id}/').status_code, 200)


# ── Passe-outre du directeur (règle fondateur du 03/12/2026) ───────────────

ENTETE_PASSE_OUTRE = {'HTTP_X_TAQINOR_PASSE_OUTRE': 'directeur'}


def _role_user(company, username, permissions):
    from apps.roles.models import Role
    role = Role.objects.create(company=company, nom=f'Rôle {username}',
                               est_systeme=True, permissions=list(permissions))
    user = User.objects.create_user(username=username, password='x',
                                    company=company)
    user.role = role
    user.save(update_fields=['role'])
    api = APIClient()
    api.credentials(HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(user)}')
    return api


def _journal_passe_outre(objet_id):
    from django.apps import apps as django_apps
    AuditLog = django_apps.get_model('audit', 'AuditLog')
    return AuditLog.objects.filter(
        object_id=str(objet_id),
        detail__startswith='Passe-outre du directeur')


class PasseOutreBonCommandeTests(TestCase):
    """BC confirmé : changer de devis / client, et supprimer. Règle de
    l'équipe inchangée ; le Directeur passe outre avec l'en-tête tant que
    rien ne dépend du BC (livraison, facture, chantier, mouvement de stock)."""

    def setUp(self):
        from apps.roles.permissions_registre import (
            ADMIN_PERMISSIONS, DIRECTEUR_PERMISSIONS)
        self.company = Company.objects.get_or_create(
            slug='bc-passe-outre', defaults={'nom': 'BC Passe-outre'})[0]
        self.directeur = _role_user(self.company, 'bcpo_dir',
                                    DIRECTEUR_PERMISSIONS)
        self.admin = _role_user(self.company, 'bcpo_adm', ADMIN_PERMISSIONS)
        resp = User.objects.create_user(
            username='bcpo_resp', password='x', role_legacy='responsable',
            company=self.company)
        self.responsable = APIClient()
        self.responsable.credentials(
            HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(resp)}')
        self.client_obj = Client.objects.create(
            company=self.company, nom='Client', prenom='BCPO',
            telephone='+212600000711')
        self.devis = Devis.objects.create(
            company=self.company, reference='DEV-BCPO-0001',
            client=self.client_obj, statut=Devis.Statut.ACCEPTE,
            taux_tva=Decimal('20.00'))
        self.d2 = Devis.objects.create(
            company=self.company, reference='DEV-BCPO-0002',
            client=self.client_obj, statut=Devis.Statut.ACCEPTE,
            taux_tva=Decimal('20.00'))
        self.bc = BonCommande.objects.create(
            company=self.company, reference='BC-BCPO-0001',
            client=self.client_obj, devis=self.devis,
            statut=BonCommande.Statut.CONFIRME)
        self.url = f'/api/django/ventes/bons-commande/{self.bc.id}/'

    def test_la_boite_annonce_des_lignes_seulement_s_il_y_a_un_devis(self):
        r = self.directeur.patch(self.url, {'devis': self.d2.id},
                                 format='json')
        self.assertIn('nouveau devis', r.data['passe_outre_effet'])
        autre = Client.objects.create(
            company=self.company, nom='Autre', prenom='BCPO',
            telephone='+212600000712')
        BonCommande.objects.filter(pk=self.bc.pk).update(devis=None)
        r = self.directeur.patch(self.url, {'client': autre.id},
                                 format='json')
        self.assertEqual(r.status_code, 409, r.data)
        self.assertIn('aucun devis', r.data['passe_outre_effet'])
        self.assertNotIn('nouveau devis', r.data['passe_outre_effet'])

    def test_changer_de_devis_quatre_cas(self):
        r = self.directeur.patch(self.url, {'devis': self.d2.id},
                                 format='json')
        self.assertEqual(r.status_code, 409, r.data)
        self.assertEqual(r.data['passe_outre'], 'directeur')
        self.assertEqual(r.data['champs_refuses'], ['devis'])
        r = self.responsable.patch(self.url, {'devis': self.d2.id},
                                   format='json')
        self.assertEqual(r.status_code, 409, r.data)
        self.assertNotIn('passe_outre', r.data)
        r = self.responsable.patch(self.url, {'devis': self.d2.id},
                                   format='json', **ENTETE_PASSE_OUTRE)
        self.assertEqual(r.status_code, 409, r.data)
        self.bc.refresh_from_db()
        self.assertEqual(self.bc.devis_id, self.devis.id)
        r = self.directeur.patch(self.url, {'devis': self.d2.id},
                                 format='json', **ENTETE_PASSE_OUTRE)
        self.assertEqual(r.status_code, 200, r.data)
        self.bc.refresh_from_db()
        self.assertEqual(self.bc.devis_id, self.d2.id)
        self.assertEqual(_journal_passe_outre(self.bc.id).count(), 1)

    def test_le_motif_ecrit_est_au_journal_du_bon(self):
        r = self.directeur.patch(
            self.url, {'devis': self.d2.id, 'motif_passe_outre': ' Erreur de saisie '},
            format='json', **ENTETE_PASSE_OUTRE)
        self.assertEqual(r.status_code, 200, r.data)
        self.assertTrue(_journal_passe_outre(self.bc.id).get().detail.endswith(
            ' — motif : Erreur de saisie'))

    def test_changer_de_devis_avec_livraison_jamais_franchi(self):
        from datetime import date
        from apps.ventes.models_facturation import LivraisonBC
        LivraisonBC.objects.create(company=self.company, bon_commande=self.bc,
                                   date_livraison=date.today())
        for entetes in ({}, ENTETE_PASSE_OUTRE):
            r = self.directeur.patch(self.url, {'devis': self.d2.id},
                                     format='json', **entetes)
            self.assertEqual(r.status_code, 409, r.data)
            self.assertNotIn('passe_outre', r.data)
            self.assertTrue(r.data['dependances'])
        self.bc.refresh_from_db()
        self.assertEqual(self.bc.devis_id, self.devis.id)

    def test_passe_outre_accorde_puis_refuse_ne_laisse_aucune_ligne(self):
        """Le gel est franchi, puis le geste est refusé pour une AUTRE raison
        (le devis visé porte déjà un bon de commande) : rien ne change, et le
        journal ne dit pas qu'un passe-outre a eu lieu."""
        from apps.ventes.domain import facturation_ops
        BonCommande.objects.create(
            company=self.company, reference='BC-BCPO-0002',
            client=self.client_obj, devis=self.d2,
            statut=BonCommande.Statut.EN_ATTENTE)
        r = self.directeur.patch(self.url, {'devis': self.d2.id},
                                 format='json', **ENTETE_PASSE_OUTRE)
        self.assertEqual(r.status_code, 409, r.data)
        self.assertIn(facturation_ops.MESSAGE_BC_EXISTANT, str(r.data))
        self.assertNotIn('passe_outre', r.data)
        self.bc.refresh_from_db()
        self.assertEqual(self.bc.devis_id, self.devis.id)
        self.assertFalse(_journal_passe_outre(self.bc.id).exists())

    def test_supprimer_quatre_cas(self):
        # Administrateur (palier admin, ``ventes_supprimer``, PAS Directeur) :
        # le 405 d'hier, en-tête ou pas.
        for entetes in ({}, ENTETE_PASSE_OUTRE):
            r = self.admin.delete(self.url, **entetes)
            self.assertEqual(r.status_code, 405,
                             getattr(r, 'data', r.content))
        r = self.directeur.delete(self.url)
        self.assertEqual(r.status_code, 409, r.data)
        self.assertEqual(r.data['passe_outre'], 'directeur')
        self.assertIn('DEV-BCPO-0001', r.data['passe_outre_effet'])
        self.assertTrue(BonCommande.objects.filter(pk=self.bc.pk).exists())
        r = self.directeur.delete(self.url, **ENTETE_PASSE_OUTRE)
        self.assertEqual(r.status_code, 204, getattr(r, 'data', r.content))
        self.assertFalse(BonCommande.objects.filter(pk=self.bc.pk).exists())
        self.assertTrue(Devis.objects.filter(pk=self.devis.pk).exists())
        self.assertEqual(_journal_passe_outre(self.bc.pk).count(), 1)


class PasseOutreAnnulationBcLivreTests(TestCase):
    """Vague 2 — « Un BC livré ne peut pas être annulé. » : règle de l'équipe
    inchangée ; le Directeur passe outre avec l'en-tête, le matériel sorti est
    rendu au stock par une entrée. Jamais tant qu'une facture vivante ou un
    chantier vivant dépend du BC."""

    def setUp(self):
        from apps.roles.permissions_registre import DIRECTEUR_PERMISSIONS
        self.company = Company.objects.get_or_create(
            slug='bc-po-livre', defaults={'nom': 'BC Passe-outre livré'})[0]
        self.directeur = _role_user(self.company, 'bcpol_dir',
                                    DIRECTEUR_PERMISSIONS)
        resp = User.objects.create_user(
            username='bcpol_resp', password='x', role_legacy='responsable',
            company=self.company)
        self.responsable = APIClient()
        self.responsable.credentials(
            HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(resp)}')
        self.client_obj = Client.objects.create(
            company=self.company, nom='Client', prenom='BCPOL',
            telephone='+212600000712')
        self.produit = Produit.objects.create(
            company=self.company, nom='Panneau BCPOL', sku='BCPOL-P',
            prix_vente=Decimal('1000'), quantite_stock=20,
            tva=Decimal('20.00'))
        self.devis = Devis.objects.create(
            company=self.company, reference='DEV-BCPOL-0001',
            client=self.client_obj, statut=Devis.Statut.ACCEPTE,
            taux_tva=Decimal('20.00'))
        LigneDevis.objects.create(
            devis=self.devis, produit=self.produit, designation='Panneau',
            quantite=Decimal('5'), prix_unitaire=Decimal('1000'),
            taux_tva=Decimal('20.00'))
        self.bc = BonCommande.objects.create(
            company=self.company, reference='BC-BCPOL-0001',
            client=self.client_obj, devis=self.devis,
            statut=BonCommande.Statut.CONFIRME)
        base = f'/api/django/ventes/bons-commande/{self.bc.id}'
        r = self.responsable.post(f'{base}/marquer-livre/')
        self.assertEqual(r.status_code, 200, r.data)
        self.url = f'{base}/annuler/'

    def _stock(self):
        self.produit.refresh_from_db()
        return self.produit.quantite_stock

    def test_sans_entete_409_marque_pour_le_directeur_seulement(self):
        self.assertEqual(self._stock(), 15)
        for entetes in ({}, ENTETE_PASSE_OUTRE):
            r = self.responsable.post(self.url, **entetes)
            self.assertEqual(r.status_code, 409, r.data)
            self.assertEqual(r.data['detail'],
                             'Un BC livré ne peut pas être annulé.')
            self.assertNotIn('passe_outre', r.data)
        r = self.directeur.post(self.url)
        self.assertEqual(r.status_code, 409, r.data)
        self.assertEqual(r.data['detail'],
                         'Un BC livré ne peut pas être annulé.')
        self.assertEqual(r.data['passe_outre'], 'directeur')
        self.assertIn('5 × Panneau BCPOL', r.data['passe_outre_effet'])
        self.bc.refresh_from_db()
        self.assertEqual(self.bc.statut, BonCommande.Statut.LIVRE)
        self.assertEqual(self._stock(), 15)
        self.assertFalse(_journal_passe_outre(self.bc.pk).exists())

    def test_entete_directeur_annule_et_rend_le_stock(self):
        r = self.directeur.post(self.url, **ENTETE_PASSE_OUTRE)
        self.assertEqual(r.status_code, 200, r.data)
        self.bc.refresh_from_db()
        self.assertEqual(self.bc.statut, BonCommande.Statut.ANNULE)
        self.assertEqual(self._stock(), 20)
        entrees = MouvementStock.objects.filter(
            produit=self.produit, reference=self.bc.reference,
            type_mouvement='entree')
        self.assertEqual(entrees.count(), 1)
        self.assertEqual(entrees.get().quantite, 5)
        ligne = _journal_passe_outre(self.bc.pk).get()
        champs = {c['field']: c for c in ligne.changes}
        self.assertEqual(champs['statut']['old'], 'livre')
        self.assertEqual(champs['statut']['new'], 'annule')

    def test_le_motif_ecrit_pour_annuler_est_au_journal_du_bon(self):
        r = self.directeur.post(self.url, {'motif_passe_outre': 'Client parti'},
                                format='json', **ENTETE_PASSE_OUTRE)
        self.assertEqual(r.status_code, 200, r.data)
        self.assertTrue(_journal_passe_outre(self.bc.pk).get().detail.endswith(
            ' — motif : Client parti'))

    def test_materiel_deja_revenu_par_le_chantier_jamais_rendu_deux_fois(self):
        """Le matériel livré est déjà revenu par un retour de matériel VALIDÉ
        du chantier (annulé depuis) : l'annulation du BC ne le rend pas une
        seconde fois, et le dialogue ne l'annonce pas."""
        from apps.installations.models import (
            Installation, RetourMateriel, RetourMaterielLigne)
        chantier = Installation.objects.create(
            company=self.company, reference='CHT-BCPOL-0002',
            client=self.client_obj, devis=self.devis, annule=True)
        retour = RetourMateriel.objects.create(
            company=self.company, installation=chantier,
            statut=RetourMateriel.Statut.VALIDE)
        RetourMaterielLigne.objects.create(
            retour=retour, produit=self.produit, quantite=Decimal('3'),
            stock_applique=True)
        r = self.directeur.post(self.url)
        self.assertEqual(r.status_code, 409, r.data)
        self.assertIn('2 × Panneau BCPOL', r.data['passe_outre_effet'])
        r = self.directeur.post(self.url, **ENTETE_PASSE_OUTRE)
        self.assertEqual(r.status_code, 200, r.data)
        entrees = MouvementStock.objects.filter(
            produit=self.produit, reference=self.bc.reference,
            type_mouvement='entree')
        self.assertEqual(entrees.get().quantite, 2)
        self.assertEqual(self._stock(), 17)

    def test_livre_en_partie_meme_trio_et_stock_rendu_une_seule_fois(self):
        """BC livré EN PARTIE : même gel, même trio ; seul le matériel sorti
        (2 sur 5) est rendu. Annuler de nouveau le BC déjà annulé ne rend rien
        et n'écrit pas une seconde ligne au journal."""
        devis = Devis.objects.create(
            company=self.company, reference='DEV-BCPOL-0002',
            client=self.client_obj, statut=Devis.Statut.ACCEPTE,
            taux_tva=Decimal('20.00'))
        ligne = LigneDevis.objects.create(
            devis=devis, produit=self.produit, designation='Panneau',
            quantite=Decimal('5'), prix_unitaire=Decimal('1000'),
            taux_tva=Decimal('20.00'))
        bc = BonCommande.objects.create(
            company=self.company, reference='BC-BCPOL-0002',
            client=self.client_obj, devis=devis,
            statut=BonCommande.Statut.CONFIRME)
        base = f'/api/django/ventes/bons-commande/{bc.id}'
        r = self.responsable.post(
            f'{base}/livrer-partiel/',
            {'lignes': [{'ligne_devis': ligne.id, 'quantite': '2'}]},
            format='json')
        self.assertIn(r.status_code, (200, 201), r.data)
        self.assertEqual(self._stock(), 13)
        gel = 'Ce BC a déjà été livré partiellement'
        for entetes in ({}, ENTETE_PASSE_OUTRE):
            r = self.responsable.post(f'{base}/annuler/', **entetes)
            self.assertEqual(r.status_code, 409, r.data)
            self.assertTrue(r.data['detail'].startswith(gel), r.data)
            self.assertNotIn('passe_outre', r.data)
        r = self.directeur.post(f'{base}/annuler/')
        self.assertEqual(r.status_code, 409, r.data)
        self.assertTrue(r.data['detail'].startswith(gel), r.data)
        self.assertEqual(r.data['passe_outre'], 'directeur')
        self.assertIn('2 × Panneau BCPOL', r.data['passe_outre_effet'])
        self.assertEqual(self._stock(), 13)
        self.assertFalse(_journal_passe_outre(bc.pk).exists())
        for _fois in range(2):
            r = self.directeur.post(f'{base}/annuler/', **ENTETE_PASSE_OUTRE)
            self.assertEqual(r.status_code, 200, r.data)
            bc.refresh_from_db()
            self.assertEqual(bc.statut, BonCommande.Statut.ANNULE)
            self.assertEqual(self._stock(), 15)
            self.assertEqual(_journal_passe_outre(bc.pk).count(), 1)

    def test_facture_vivante_bloque_meme_le_directeur(self):
        from apps.ventes.models import Facture
        facture = Facture.objects.create(
            company=self.company, reference='FAC-BCPOL-0001',
            client=self.client_obj, statut='emise', bon_commande=self.bc,
            taux_tva=Decimal('20.00'))
        for entetes in ({}, ENTETE_PASSE_OUTRE):
            r = self.directeur.post(self.url, **entetes)
            self.assertEqual(r.status_code, 409, r.data)
            self.assertTrue(r.data['detail'].startswith(
                'Un BC livré ne peut pas être annulé.'))
            self.assertIn(facture.reference, r.data['detail'])
            self.assertNotIn('passe_outre', r.data)
        self.bc.refresh_from_db()
        self.assertEqual(self.bc.statut, BonCommande.Statut.LIVRE)
        self.assertEqual(self._stock(), 15)

    def test_chantier_vivant_bloque_meme_le_directeur(self):
        from apps.installations.models import Installation
        chantier = Installation.objects.create(
            company=self.company, reference='CHT-BCPOL-0001',
            client=self.client_obj, devis=self.devis)
        for entetes in ({}, ENTETE_PASSE_OUTRE):
            r = self.directeur.post(self.url, **entetes)
            self.assertEqual(r.status_code, 409, r.data)
            self.assertIn(chantier.reference, r.data['detail'])
            self.assertNotIn('passe_outre', r.data)
        self.bc.refresh_from_db()
        self.assertEqual(self.bc.statut, BonCommande.Statut.LIVRE)
        self.assertEqual(self._stock(), 15)
        self.assertFalse(_journal_passe_outre(self.bc.pk).exists())
