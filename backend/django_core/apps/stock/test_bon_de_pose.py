"""Le bon de pose : ce que le journal dit d'un chantier un jour, sans aucun prix."""
from unittest.mock import patch

from django.contrib.auth import get_user_model
from django.test import TestCase
from django.utils import timezone
from rest_framework.test import APIClient

from apps.crm.models import Client
from apps.installations.models import ComponentSerial, Installation, Intervention
from apps.roles.models import Role
from apps.roles.permissions_registre import SCOPE_SELF
from apps.stock import bon_de_pose
from apps.stock.models import ContexteMouvement, EmplacementStock, MouvementStock, Produit
from authentication.models import Company

User = get_user_model()
URL = '/api/django/stock/bon-de-pose/'


class BonDePoseTests(TestCase):
    def setUp(self):
        self.company = Company.objects.create(nom='Pose Co', slug='pose-co')
        self.magasinier = self._compte('magasinier', ['stock_voir', 'installation_voir'])
        self.depot = EmplacementStock.objects.create(company=self.company, nom='Dépôt principal', is_principal=True)
        client = Client.objects.create(company=self.company, nom='Tazi', prenom='Nadia')
        self.chantier = Installation.objects.create(
            company=self.company, reference='CHT-202612-0031', client=client, site_ville='Rabat')
        self.panneau = self._article('Panneau 710 Wc', unite_stock='u')
        self.cable = self._article('Câble 6 mm2 (12 MAD le m)', unite_stock='m')
        self.onduleur = self._article('Onduleur 6 kW')
        self.jour = timezone.localdate().isoformat()

    def _compte(self, nom, permissions, company=None):
        company = company or self.company
        role = Role.objects.create(company=company, nom=nom, permissions=permissions)
        return User.objects.create_user(
            username=f'pose-{nom}', password='x', company=company, role=role, first_name=nom.title())

    def _article(self, nom, **champs):
        return Produit.objects.create(
            company=self.company, nom=nom, sku=f'POSE-{nom[:8]}', prix_achat='7531.17', prix_vente='9642.83',
            quantite_stock=500, **champs)

    def _pose(self, produit, quantite, **extra):
        extra.setdefault('note', f'Consommation chantier {self.chantier.reference}')
        return MouvementStock.objects.create(
            company=self.company, produit=produit, type_mouvement='sortie', quantite=quantite,
            quantite_avant=500, quantite_apres=500 - quantite, reference=self.chantier.reference,
            created_by=extra.pop('par', self.magasinier), **extra)

    def _lire(self, user=None, **params):
        api = APIClient()
        api.force_authenticate(user or self.magasinier)
        return api.get(URL, {'installation': self.chantier.pk, 'date': self.jour, **params})

    def _html(self):
        with patch.object(bon_de_pose, '_html_to_pdf', side_effect=lambda html: html.encode()):
            reponse = self._lire()
        self.assertEqual(reponse.status_code, 200, reponse.content)
        return reponse.content.decode()

    def test_le_bon_dit_ce_que_le_journal_dit_sans_prix(self):
        intervention = Intervention.objects.create(company=self.company, installation=self.chantier)
        ComponentSerial.objects.create(
            company=self.company, intervention=intervention, produit=self.onduleur, numero_serie='HW6K-0412')
        self._pose(self.onduleur, 1, note=(
            f'Consommation réelle intervention {intervention.pk} ({self.chantier.reference})'))
        self._pose(self.panneau, 12)
        self._pose(self.panneau, 8, par=self._compte('hamza', ['stock_voir']))
        self._pose(self.cable, 80)
        annulee = self._pose(self._article('Rail posé par erreur'), 34)
        retour = MouvementStock.objects.create(
            company=self.company, produit=annulee.produit, type_mouvement='entree', quantite=34,
            quantite_avant=466, quantite_apres=500, created_by=self.magasinier)
        ContexteMouvement.objects.create(company=self.company, mouvement=retour, annulation_de=annulee)
        html = self._html()
        for attendu in ('Bon de pose', self.chantier.reference, 'Nadia Tazi', 'Rabat', 'Magasinier', 'Hamza',
                        'Panneau 710 Wc', '>20<', '>80<', '>m<', 'HW6K-0412', 'Onduleur 6 kW', 'Dépôt principal',
                        "Signature de l'équipe", 'Signature du client',
                        timezone.localdate().strftime('%d/%m/%Y')):
            self.assertIn(attendu, html)
        self.assertEqual(html.count('Panneau 710 Wc'), 1)
        self.assertNotIn('Rail posé', html)
        for prix in ('7531', '7 531', '9642', '9 642', '12 MAD', 'MAD le m', ' DH'):
            self.assertNotIn(prix, html)

    def test_la_reponse_est_un_pdf_en_ligne(self):
        self._pose(self.panneau, 3)
        reponse = self._lire()
        self.assertEqual(reponse.status_code, 200, reponse.content)
        self.assertEqual(reponse['Content-Type'], 'application/pdf')
        self.assertTrue(reponse['Content-Disposition'].startswith('inline'))
        self.assertTrue(reponse.content.startswith(b'%PDF'))

    def test_refus(self):
        self.assertEqual(self._lire().status_code, 404)  # aucune pose ce jour-là
        pose = self._pose(self.panneau, 3)
        for params in ({'installation': ''}, {'installation': 'abc'}, {'date': ''}, {'date': '26/12/2026'}):
            reponse = self._lire(**params)
            self.assertEqual(reponse.status_code, 400, params)
            self.assertIn(list(params)[0], reponse.json())
        inconnu = self._lire(installation=999999)
        self.assertEqual((inconnu.status_code, inconnu.json()['detail']), (404, 'Chantier introuvable.'))
        self.assertEqual(self._lire(date='2000-01-01').status_code, 404)
        technicien = self._compte('technicien', ['stock_voir', 'installation_voir', SCOPE_SELF])
        self.assertEqual(self._lire(technicien).status_code, 404)
        voisin = self._compte('voisin', ['stock_voir'], Company.objects.create(nom='Voisine', slug='pose-voisine'))
        self.assertEqual(self._lire(voisin).status_code, 404)
        ContexteMouvement.objects.create(
            company=self.company, mouvement=MouvementStock.objects.create(
                company=self.company, produit=self.panneau, type_mouvement='entree', quantite=3,
                quantite_avant=497, quantite_apres=500), annulation_de=pose)
        self.assertEqual(self._lire().status_code, 404)  # la seule pose du jour est annulée
