"""XSAV3 — Devis de réparation hors garantie depuis un ticket SAV.

Couvre :
  * création d'un devis brouillon lié au ticket (devis_id_ext posé) ;
  * pré-remplissage des lignes depuis les PieceConsommee, valorisées au prix
    de VENTE catalogue (jamais prix_achat) ;
  * garde : ticket sous garantie (constructeur calculée) → 400, aucun devis ;
  * cross-tenant : ticket d'une autre société → 404 ;
  * note automatique au chatter.

Run :
    docker compose exec django_core python manage.py test apps.sav.tests_xsav3 -v 2
"""
from datetime import date, timedelta
from decimal import Decimal

from django.contrib.auth import get_user_model
from django.test import TestCase
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken

from authentication.models import Company
from apps.crm.models import Client
from apps.stock.models import Produit
from apps.installations.models import (
    ConsommationLigne, Installation, Intervention, MaterielConsommation)
from apps.sav.models import Ticket, PieceConsommee
from apps.sav.pieces_ticket import lignes_devis_reparation
from apps.sav.tests_asav2_decision_facturation import (
    A_PAYER, OFFERT, trancher)
from apps.ventes.models import Devis

User = get_user_model()


def make_company(slug='sav-xsav3', nom='Sav Co XSAV3'):
    company, _ = Company.objects.get_or_create(slug=slug, defaults={'nom': nom})
    return company


def auth(user):
    api = APIClient()
    api.credentials(HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(user)}')
    return api


class XSAV3CreerDevisTest(TestCase):
    def setUp(self):
        self.company = make_company()
        self.user = User.objects.create_user(
            username='xsav3_admin', password='x', role_legacy='admin',
            company=self.company)
        self.api = auth(self.user)
        self.client_obj = Client.objects.create(
            company=self.company, nom='Client', prenom='Test',
            email='xsav3-client@example.invalid')
        self.inst = Installation.objects.create(
            company=self.company, reference='CHT-XSAV3', client=self.client_obj)
        self.produit = Produit.objects.create(
            company=self.company, nom='Onduleur Y', sku='OND-Y-XSAV3',
            marque='Huawei', prix_achat=Decimal('500'),
            prix_vente=Decimal('900'), garantie_mois=24)
        self.ticket = Ticket.objects.create(
            company=self.company, reference='SAV-XSAV3-1',
            client=self.client_obj, installation=self.inst,
            type=Ticket.Type.CORRECTIF,
            sous_garantie=Ticket.SousGarantie.NON,
            created_by=self.user)

    def test_corps_liste_refuse_en_400(self):
        # ENF11 nocturne (api-fuzz-pr #1005) : un corps JSON LISTE faisait
        # lever request.data.get -> 500 ; refusé en 400 avant toute décision.
        resp = self.api.post(
            f'/api/django/sav/tickets/{self.ticket.pk}/creer-devis/',
            [None, None], format='json')
        self.assertEqual(resp.status_code, 400, resp.content)
        self.assertEqual(Devis.objects.filter(company=self.company).count(), 0)

    def test_creer_devis_hors_garantie(self):
        trancher(self.ticket, **A_PAYER)
        resp = self.api.post(
            f'/api/django/sav/tickets/{self.ticket.pk}/creer-devis/',
            {}, format='json')
        self.assertEqual(resp.status_code, 201, resp.content)
        devis_id = resp.data['devis_id']
        devis = Devis.objects.get(pk=devis_id)
        self.assertEqual(devis.statut, Devis.Statut.BROUILLON)
        self.assertEqual(devis.client_id, self.client_obj.id)
        self.ticket.refresh_from_db()
        self.assertEqual(self.ticket.devis_id_ext, devis.id)
        # Note automatique au chatter.
        self.assertTrue(
            self.ticket.activites.filter(
                body__icontains=devis.reference).exists())

    def test_second_appel_rend_le_devis_existant(self):
        """ACNC33 — un second « Créer un devis » rend le devis déjà lié (200,
        même id), sans second brouillon ni nouveau numéro."""
        trancher(self.ticket, **A_PAYER)
        url = f'/api/django/sav/tickets/{self.ticket.pk}/creer-devis/'
        premier = self.api.post(url, {}, format='json')
        self.assertEqual(premier.status_code, 201, premier.content)
        second = self.api.post(url, {}, format='json')
        self.assertEqual(second.status_code, 200, second.content)
        self.assertEqual(second.data['devis_id'], premier.data['devis_id'])
        self.assertEqual(second.data['devis_reference'], premier.data['devis_reference'])
        self.assertEqual(Devis.objects.filter(
            company=self.company, client=self.client_obj).count(), 1)
        self.ticket.refresh_from_db()
        self.assertEqual(self.ticket.devis_id_ext, premier.data['devis_id'])

    def test_prefill_lignes_depuis_pieces_prix_vente(self):
        trancher(self.ticket, **A_PAYER)
        PieceConsommee.objects.create(
            company=self.company, ticket=self.ticket, produit=self.produit,
            quantite=Decimal('2'), created_by=self.user)
        resp = self.api.post(
            f'/api/django/sav/tickets/{self.ticket.pk}/creer-devis/',
            {}, format='json')
        self.assertEqual(resp.status_code, 201, resp.content)
        devis = Devis.objects.get(pk=resp.data['devis_id'])
        lignes = list(devis.lignes.all())
        self.assertEqual(len(lignes), 1)
        ligne = lignes[0]
        self.assertEqual(ligne.produit_id, self.produit.id)
        self.assertEqual(ligne.quantite, Decimal('2'))
        # Prix de VENTE catalogue — jamais prix_achat.
        self.assertEqual(ligne.prix_unitaire, self.produit.prix_vente)
        self.assertNotEqual(ligne.prix_unitaire, self.produit.prix_achat)

    def test_devis_reprend_les_pieces_de_la_facture(self):
        """ACSV53 — pièces du ticket ET de la fiche d'intervention ; une pièce
        sans prix de vente reste visible à 0, « (prix à compléter) »."""
        trancher(self.ticket, **A_PAYER)
        cable = Produit.objects.create(
            company=self.company, nom='Câble', sku='CAB-XSAV3',
            prix_achat=Decimal('7'), prix_vente=Decimal('0'))
        PieceConsommee.objects.create(
            company=self.company, ticket=self.ticket, produit=self.produit,
            quantite=Decimal('1'), created_by=self.user)
        intervention = Intervention.objects.create(
            company=self.company, installation=self.inst, ticket=self.ticket,
            type_intervention='depannage', created_by=self.user)
        conso = MaterielConsommation.objects.create(
            company=self.company, intervention=intervention, valide=True)
        ConsommationLigne.objects.create(
            company=self.company, consommation=conso, produit=cable,
            designation=cable.nom, quantite_utilisee=Decimal('3'),
            stock_applique=True)
        self.ticket.heures_main_oeuvre = Decimal('2')
        self.ticket.save(update_fields=['heures_main_oeuvre'])
        resp = self.api.post(
            f'/api/django/sav/tickets/{self.ticket.pk}/creer-devis/',
            {}, format='json')
        self.assertEqual(resp.status_code, 201, resp.content)
        devis = Devis.objects.get(pk=resp.data['devis_id'])
        lignes = [(li.produit_id, li.designation, li.quantite, li.prix_unitaire)
                  for li in devis.lignes.order_by('pk')]
        self.assertEqual(lignes, [
            (self.produit.id, 'Onduleur Y', Decimal('1'), Decimal('900')),
            (cable.id, 'Câble (prix à compléter)', Decimal('3'), Decimal('0')),
        ])

    def test_ticket_sous_garantie_bloque_creation(self):
        equip = None
        from apps.sav.models import Equipement
        equip = Equipement.objects.create(
            company=self.company, produit=self.produit,
            installation=self.inst, date_pose=date.today() - timedelta(days=30),
            created_by=self.user)
        equip.recompute_garanties()
        equip.save()
        self.ticket.equipement = equip
        self.ticket.save(update_fields=['equipement'])
        self.assertEqual(
            self.ticket.sous_garantie_calcule, Ticket.SousGarantie.OUI)

        trancher(self.ticket, **OFFERT)
        resp = self.api.post(
            f'/api/django/sav/tickets/{self.ticket.pk}/creer-devis/',
            {}, format='json')
        # ENF11 : refus d'état (ticket couvert) = 409, pas 400.
        self.assertEqual(resp.status_code, 409, resp.content)
        self.assertIn('Ticket couvert', resp.data['detail'])
        self.ticket.refresh_from_db()
        self.assertIsNone(self.ticket.devis_id_ext)

    def test_quantite_invalide_400_sans_devis(self):
        """ASEC80 (C-ASEC-VER4-021) — une quantité « abc » (ou un prix
        négatif) rend 400 ``{lignes: {0: {champ: [msg]}}}`` avant le domaine
        ventes : aucun devis, ``devis_id_ext`` vide ; client inconnu : 404 ;
        lignes valides : 201. Mutant : retirer le contrôle ⇒ échec."""
        trancher(self.ticket, **A_PAYER)
        url = f'/api/django/sav/tickets/{self.ticket.pk}/creer-devis/'
        for champ, valeur in (('quantite', 'abc'), ('prix_unitaire', '-5')):
            ligne = {'produit_id': self.produit.pk, 'quantite': '1',
                     'prix_unitaire': '900', champ: valeur}
            with self.subTest(champ=champ):
                resp = self.api.post(url, {'lignes': [ligne]}, format='json')
                self.assertEqual(resp.status_code, 400, resp.content)
                self.assertIn(champ, resp.data['lignes'][0])
        self.assertEqual(Devis.objects.filter(company=self.company).count(), 0)
        self.ticket.refresh_from_db()
        self.assertFalse(self.ticket.devis_id_ext)
        resp = self.api.post(url, {'client_id': 999999, 'lignes': []},
                             format='json')
        self.assertEqual(resp.status_code, 404, resp.content)
        resp = self.api.post(url, {'lignes': [
            {'produit_id': self.produit.pk, 'quantite': '2'}]}, format='json')
        self.assertEqual(resp.status_code, 201, resp.content)

    def test_cross_tenant_404(self):
        other = make_company(slug='sav-xsav3-other', nom='Other Co')
        other_user = User.objects.create_user(
            username='xsav3_other', password='x', role_legacy='admin',
            company=other)
        other_api = auth(other_user)
        resp = other_api.post(
            f'/api/django/sav/tickets/{self.ticket.pk}/creer-devis/',
            {}, format='json')
        self.assertEqual(resp.status_code, 404)

    def test_aucun_prix_achat_expose_dans_reponse(self):
        trancher(self.ticket, **A_PAYER)
        PieceConsommee.objects.create(
            company=self.company, ticket=self.ticket, produit=self.produit,
            quantite=Decimal('1'), created_by=self.user)
        resp = self.api.post(
            f'/api/django/sav/tickets/{self.ticket.pk}/creer-devis/',
            {}, format='json')
        self.assertEqual(resp.status_code, 201, resp.content)
        # La réponse de l'action ne contient que devis_id/reference.
        self.assertNotIn('prix_achat', str(resp.data))


class MainOeuvreAChiffrerTest(TestCase):
    """XS-F12 — le devis de réparation annonce la main-d'œuvre, sans prix."""

    setUp = XSAV3CreerDevisTest.setUp

    def _main_oeuvre(self, heures):
        self.ticket.heures_main_oeuvre = heures
        return [li for li in lignes_devis_reparation(self.ticket)
                if li['designation'].startswith("Main-d'œuvre")]

    def test_temps_releve_sans_prix(self):
        [ligne] = self._main_oeuvre(Decimal('2.00'))
        self.assertEqual(ligne['designation'],
                         "Main-d'œuvre — temps relevé : 2 h — à chiffrer")
        self.assertEqual(ligne['prix_unitaire'], 0)
        [ligne] = self._main_oeuvre(Decimal('1.50'))
        self.assertIn('1,5 h', ligne['designation'])

    def test_temps_inconnu_sans_duree(self):
        for heures in (None, Decimal('0')):
            [ligne] = self._main_oeuvre(heures)
            self.assertEqual(ligne['designation'], "Main-d'œuvre — à chiffrer")

    def test_main_oeuvre_decidee_couverte_rien_a_chiffrer(self):
        from apps.sav.couverture_journal import ajouter_decision
        from apps.sav.pieces_ticket import main_oeuvre_couverte

        ajouter_decision(self.ticket, self.user, ligne='main_oeuvre',
                         verdict='couvert', motif='Garantie de pose')
        self.ticket.refresh_from_db()
        self.assertTrue(main_oeuvre_couverte(self.ticket))
        self.assertEqual(self._main_oeuvre(Decimal('2')), [])

    def test_ligne_absente_du_devis_signalee_au_chatter(self):
        """Les ventes écartent encore une ligne sans article : jamais en
        silence, l'historique du ticket la réclame."""
        trancher(self.ticket, **A_PAYER)
        self.ticket.heures_main_oeuvre = Decimal('2')
        self.ticket.save(update_fields=['heures_main_oeuvre'])
        resp = self.api.post(
            f'/api/django/sav/tickets/{self.ticket.pk}/creer-devis/',
            {}, format='json')
        self.assertEqual(resp.status_code, 201, resp.content)
        devis = Devis.objects.get(pk=resp.data['devis_id'])
        posee = any(li.designation.startswith("Main-d'œuvre")
                    for li in devis.lignes.all())
        notes = ' '.join(self.ticket.activites.values_list('body', flat=True))
        self.assertTrue(
            posee or "à ajouter à la main : Main-d'œuvre — temps relevé : 2 h"
            in notes, notes)
