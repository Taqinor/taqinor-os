"""ASAV9 — remplacer un équipement en UN geste serveur : le neuf entre au parc
(même chantier / client), le registre des contrats est substitué, la garantie
repart à la date du remplacement (au moins la fin restante de l'ancien).

Run :
    python manage.py test apps.sav.tests_asav9_remplacement -v2
"""
from datetime import timedelta

from django.contrib.auth import get_user_model
from django.test import TestCase
from django.utils import timezone
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken

from authentication.models import Company
from apps.crm.models import Client
from apps.installations.models import Installation
from apps.sav.dateutils import add_months
from apps.sav.models import (
    ContratMaintenance, Equipement, Ticket, WarrantyClaim)
from apps.stock.models import Produit

User = get_user_model()


class RemplacementTests(TestCase):

    def setUp(self):
        self.company, _ = Company.objects.get_or_create(
            slug='asav9-co', defaults={'nom': 'ASAV9 Co'})
        self.user = User.objects.create_user(
            username='asav9_admin', password='x', role_legacy='admin',
            company=self.company)
        self.api = APIClient()
        self.api.credentials(
            HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(self.user)}')
        self.client_obj = Client.objects.create(
            company=self.company, nom='Client', prenom='ASAV9')
        self.inst = Installation.objects.create(
            company=self.company, reference='CHT-ASAV9',
            client=self.client_obj)
        self.produit = Produit.objects.create(
            company=self.company, nom='Onduleur', sku='OND-ASAV9',
            prix_achat=0, prix_vente=5000, garantie_mois=60)
        self.today = timezone.localdate()
        self.ancien = Equipement.objects.create(
            company=self.company, produit=self.produit,
            installation=self.inst, numero_serie='SN-A',
            date_pose=add_months(self.today, -6))
        self.ancien.recompute_garanties()
        self.ancien.save(update_fields=[
            'date_fin_garantie', 'date_fin_garantie_production'])
        self.contrat = ContratMaintenance.objects.create(
            company=self.company, client=self.client_obj,
            installation=self.inst, actif=True,
            date_debut=self.today - timedelta(days=30))
        self.contrat.equipements.add(self.ancien)
        self.ticket = Ticket.objects.create(
            company=self.company, reference='SAV-A9-1',
            client=self.client_obj, installation=self.inst,
            type=Ticket.Type.CORRECTIF, created_by=self.user,
            date_ouverture=self.today)

    def _post(self, **extra):
        corps = {'produit': self.produit.id, 'numero_serie': 'SN-A',
                 'destination': 'rebut', 'serie_neuve': 'SN-A2', **extra}
        return self.api.post(
            f'/api/django/sav/tickets/{self.ticket.pk}/pieces-retirees/',
            corps, format='json')

    def test_neuf_entre_au_parc(self):
        r = self._post()
        self.assertEqual(r.status_code, 201, r.content)
        self.assertEqual(r.data['equipement_neuf']['numero_serie'], 'SN-A2')
        neuf = Equipement.objects.get(company=self.company,
                                      numero_serie='SN-A2')
        self.assertEqual(neuf.statut, Equipement.Statut.EN_SERVICE)
        self.assertEqual(neuf.installation_id, self.inst.id)
        self.ancien.refresh_from_db()
        self.assertEqual(self.ancien.statut, Equipement.Statut.REMPLACE)

    def test_neuf_sert_fin_garantie(self):
        """ASAV119 — la réponse sert la fin de garantie effective du neuf,
        identique à la fiche de l'équipement au parc."""
        r = self._post()
        self.assertEqual(r.status_code, 201, r.content)
        neuf = Equipement.objects.get(company=self.company,
                                      numero_serie='SN-A2')
        attendu = neuf.date_fin_garantie_effective
        self.assertIsNotNone(attendu)
        self.assertEqual(r.data['equipement_neuf']['fin_garantie'],
                         attendu.isoformat())
        fiche = self.api.get(f'/api/django/sav/equipements/{neuf.pk}/')
        self.assertEqual(fiche.status_code, 200, fiche.content)
        self.assertEqual(str(fiche.data['date_fin_garantie_effective']),
                         attendu.isoformat())

    def test_registre_contrat_substitue(self):
        self._post()
        neuf = Equipement.objects.get(numero_serie='SN-A2')
        self.assertTrue(self.contrat.couvre_equipement(neuf))
        self.assertFalse(
            self.contrat.equipements.filter(pk=self.ancien.pk).exists())

    def test_horloges_selon_decision(self):
        self._post()
        neuf = Equipement.objects.get(numero_serie='SN-A2')
        self.assertEqual(neuf.date_pose, self.today)
        # Durée du neuf (60 mois) depuis le remplacement, au moins la fin
        # restante de l'ancien.
        self.assertGreaterEqual(neuf.date_fin_garantie,
                                self.ancien.date_fin_garantie_effective)
        self.assertEqual(neuf.date_fin_garantie,
                         add_months(self.today, 60))

    def test_serie_neuve_doublon_409(self):
        r = self._post(serie_neuve='SN-A')
        self.assertEqual(r.status_code, 409, r.content)  # ENF11 : état du parc
        self.assertIn('serie_neuve', r.data)
        self.ancien.refresh_from_db()
        self.assertEqual(self.ancien.statut, Equipement.Statut.EN_SERVICE)

    def test_sans_serie_neuve_comportement_asav8(self):
        r = self.api.post(
            f'/api/django/sav/tickets/{self.ticket.pk}/pieces-retirees/',
            {'produit': self.produit.id, 'numero_serie': 'SN-A',
             'destination': 'rebut'}, format='json')
        self.assertEqual(r.status_code, 201, r.content)
        self.assertIsNone(r.data['equipement_neuf'])
        self.assertEqual(Equipement.objects.filter(
            company=self.company).count(), 1)

    def test_recyclage_sans_stock_occasion_publie_et_refuse(self):
        """3e drainage api-fuzz : la règle « recyclage => stock_occasion » est
        publiée (``anyOf``) ET toujours tenue par le serveur (400)."""
        import jsonschema

        from apps.sav.champs_corps import CORPS_PIECE_RETIREE

        regle = CORPS_PIECE_RETIREE['x-corps-resserre']
        valides = ({'produit': 1}, {'produit': 1, 'operation': 'retrait'},
                   {'produit': 1, 'operation': 'recyclage',
                    'destination': 'stock_occasion'})
        refuses = ({'produit': 1, 'operation': 'recyclage'},
                   {'produit': 1, 'operation': 'recyclage',
                    'destination': 'rebut'})
        for corps in valides:
            jsonschema.validate(corps, regle)
        for corps in refuses:
            with self.assertRaises(jsonschema.ValidationError, msg=corps):
                jsonschema.validate(corps, regle)
            r = self.api.post(
                f'/api/django/sav/tickets/{self.ticket.pk}/pieces-retirees/',
                {**corps, 'produit': self.produit.id}, format='json')
            self.assertEqual(r.status_code, 400, r.content)

    def test_rma_resolue_remplacement_fait_entrer_le_neuf(self):
        """ASAV123 — PATCH de la RMA : le neuf entre au parc et au contrat."""
        r = self.api.post(
            f'/api/django/sav/tickets/{self.ticket.pk}/pieces-retirees/',
            {'produit': self.produit.id, 'numero_serie': 'SN-A',
             'destination': 'retour_fournisseur'}, format='json')
        self.assertEqual(r.status_code, 201, r.content)
        rma = WarrantyClaim.objects.get(ticket=self.ticket)
        url = f'/api/django/sav/warranty-claims/{rma.pk}/'
        corps = {'statut': 'resolu', 'resolution': 'remplacement'}
        # réclamation pas encore résolue par remplacement : refus d'état
        r = self.api.patch(url, {'serie_neuve': 'SN-A2'}, format='json')
        self.assertEqual(r.status_code, 409, r.content)
        self.assertIn('serie_neuve', r.data)
        # série déjà au parc : 409, rien écrit
        r = self.api.patch(url, {**corps, 'serie_neuve': 'SN-A'},
                           format='json')
        self.assertEqual(r.status_code, 409, r.content)
        self.assertIn('serie_neuve', r.data)
        rma.refresh_from_db()
        self.assertNotEqual(rma.statut, 'resolu')
        # série neuve : le neuf est en service au parc et au contrat
        r = self.api.patch(url, {**corps, 'serie_neuve': 'SN-A2'},
                           format='json')
        self.assertEqual(r.status_code, 200, r.content)
        neuf = Equipement.objects.get(company=self.company,
                                      numero_serie='SN-A2')
        self.assertEqual(neuf.statut, Equipement.Statut.EN_SERVICE)
        self.assertEqual(neuf.installation_id, self.inst.id)
        self.assertTrue(self.contrat.couvre_equipement(neuf))
        self.assertFalse(
            self.contrat.equipements.filter(pk=self.ancien.pk).exists())
        # sans serie_neuve : comportement inchangé
        r = self.api.patch(url, {'rma_ref': 'RMA-9'}, format='json')
        self.assertEqual(r.status_code, 200, r.content)
        self.assertEqual(Equipement.objects.filter(
            company=self.company, numero_serie='SN-A2').count(), 1)

    def test_plancher_survit_aux_recalculs(self):
        """ACSV55 : le plancher D-ASAV-1 du neuf survit au retour en
        Réceptionné (balayage du parc) et à la correction de sa date de pose."""
        from apps.sav.services import _balayer_produit
        longue = Produit.objects.create(
            company=self.company, nom='Pompe', sku='POMPE-ACSV55',
            prix_achat=0, prix_vente=900, garantie_mois=120)
        court = Produit.objects.create(
            company=self.company, nom='Pompe neuve', sku='POMPE-N-ACSV55',
            prix_achat=0, prix_vente=900, garantie_mois=12)
        ancien = Equipement.objects.create(
            company=self.company, produit=longue, installation=self.inst,
            numero_serie='SN-L', date_pose=add_months(self.today, -6))
        ancien.recompute_garanties()
        ancien.save(update_fields=[
            'date_fin_garantie', 'date_fin_garantie_production'])
        r = self._post(
            produit=longue.id, numero_serie='SN-L', serie_neuve='SN-L2',
            produit_neuf=court.id)
        self.assertEqual(r.status_code, 201, r.content)
        neuf = Equipement.objects.get(
            company=self.company, numero_serie='SN-L2')
        self.assertEqual(neuf.garantie_plancher, ancien.date_fin_garantie)
        self.assertGreaterEqual(neuf.date_fin_garantie, ancien.date_fin_garantie)
        _balayer_produit(
            company=self.company, installation=self.inst, produit=court,
            quantite_ligne=1, date_pose=add_months(self.today, -18),
            created_by=self.user)
        neuf.refresh_from_db()
        self.assertEqual(neuf.date_pose, self.today)
        r = self.api.patch(
            f'/api/django/sav/equipements/{neuf.pk}/',
            {'date_pose': (self.today - timedelta(days=1)).isoformat()},
            format='json')
        self.assertEqual(r.status_code, 200, r.content)
        neuf.refresh_from_db()
        self.assertGreaterEqual(neuf.date_fin_garantie, ancien.date_fin_garantie)


class HistoriqueAppareilTests(TestCase):
    """XS-F15 — tout ce qui a été fait sur un appareil, du plus récent au plus
    ancien."""

    setUp = RemplacementTests.setUp
    _post = RemplacementTests._post

    def _historique(self, api):
        return api.get(
            f'/api/django/sav/equipements/{self.ancien.pk}/historique/')

    def test_quatre_lignes_dans_l_ordre(self):
        self.ticket.date_ouverture = self.today - timedelta(days=5)
        self.ticket.save(update_fields=['date_ouverture'])
        vieux = Ticket.objects.create(
            company=self.company, reference='SAV-A9-0',
            client=self.client_obj, installation=self.inst,
            equipement=self.ancien, type=Ticket.Type.CORRECTIF,
            description='Onduleur en défaut', created_by=self.user,
            date_ouverture=self.today - timedelta(days=30))
        Ticket.objects.filter(pk=self.ticket.pk).update(equipement=self.ancien)
        dossier = WarrantyClaim.objects.create(
            company=self.company, equipement=self.ancien, rma_ref='RMA-9',
            date_signalement=self.today - timedelta(days=10),
            cout_recupere=1234)
        self.assertEqual(self._post().status_code, 201)
        r = self._historique(self.api)
        self.assertEqual(r.status_code, 200, r.content)
        self.assertEqual(
            [(li['type'], li['cible_id']) for li in r.data],
            [('remplacement', self.ticket.pk), ('ticket', self.ticket.pk),
             ('dossier_fabricant', dossier.pk), ('ticket', vieux.pk)])
        self.assertEqual(
            set(r.data[0]),
            {'type', 'date', 'titre', 'reference', 'statut', 'cible_id'})
        self.assertEqual(r.data[3]['titre'], 'Onduleur en défaut')
        self.assertNotIn('1234', str(r.data))

    def test_autre_societe_404(self):
        autre, _ = Company.objects.get_or_create(
            slug='asav9-autre', defaults={'nom': 'Autre'})
        intrus = User.objects.create_user(
            username='asav9_intrus', password='x', role_legacy='admin',
            company=autre)
        api = APIClient()
        api.credentials(
            HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(intrus)}')
        self.assertEqual(self._historique(api).status_code, 404)
