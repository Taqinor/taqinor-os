"""ASAV11 (D-ASAV-2) — un ticket sans équipement sur un chantier récemment
réceptionné (garantie légale réception + 12 mois, ou garantie de pose) n'est
plus « facturable » d'office : couverture « à déterminer », ``facturer`` 409.

Run :
    python manage.py test apps.sav.tests_asav11_garantie_chantier -v2
"""
from datetime import timedelta
from decimal import Decimal

from django.contrib.auth import get_user_model
from django.test import TestCase
from django.utils import timezone
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken

from authentication.models import Company
from apps.crm.models import Client
from apps.installations.models import Installation
from apps.sav.dateutils import add_months
from apps.sav.models import Equipement, PieceConsommee, Ticket
from apps.sav.tests_asav2_decision_facturation import (
    A_PAYER, trancher)
from apps.stock.models import Produit

User = get_user_model()
A_CONFIRMER = (
    "Matériel, Main-d'œuvre et Déplacement : à confirmer. Avant la facture ou "
    'le devis, un responsable ou un administrateur décide dans « Garantie : '
    'qui paie ? », avec un motif.')


class GarantieChantierTests(TestCase):

    def setUp(self):
        self.company, _ = Company.objects.get_or_create(
            slug='asav11-co', defaults={'nom': 'ASAV11 Co'})
        self.user = User.objects.create_user(
            username='asav11_admin', password='x', role_legacy='admin',
            company=self.company)
        self.api = APIClient()
        self.api.credentials(
            HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(self.user)}')
        self.client_obj = Client.objects.create(
            company=self.company, nom='Client', prenom='ASAV11')
        self.today = timezone.localdate()

    def _chantier(self, ref, mois_reception, pose=None):
        return Installation.objects.create(
            company=self.company, reference=ref, client=self.client_obj,
            date_reception=add_months(self.today, -mois_reception),
            garantie_installation_mois=pose)

    def _ticket(self, ref, chantier, **kw):
        return Ticket.objects.create(
            company=self.company, reference=ref, client=self.client_obj,
            installation=chantier, type=Ticket.Type.CORRECTIF,
            created_by=self.user, date_ouverture=self.today, **kw)

    def test_chantier_recent_pas_facturable(self):
        ticket = self._ticket('SAV-A11-1', self._chantier('CHT-A11-1', 3, 24))
        self.assertEqual(ticket.couverture_calculee(),
                         Ticket.Couverture.A_DETERMINER)
        r = self.api.post(f'/api/django/sav/tickets/{ticket.pk}/facturer/',
                          {}, format='json')
        self.assertEqual(r.status_code, 409, r.content)
        ticket.refresh_from_db()
        self.assertIsNone(ticket.facture_id_ext)

    def test_decision_leve_garantie_de_chantier(self):
        """D3 — les lignes décidées par un responsable remplacent « garantie
        de chantier à confirmer » ; rien de décidé : même refus qu'avant."""
        chantier = self._chantier('CHT-A11-D', 3, 24)
        produit = Produit.objects.create(
            company=self.company, nom='Câble', sku='CAB-A11',
            prix_achat=0, prix_vente=Decimal('100'))
        base = '/api/django/sav/tickets'
        tout_payant = {'materiel': 'payant', 'main_oeuvre': 'payant',
                       'deplacement': 'payant'}
        for i, (porte, heures, decisions, code, detail) in enumerate((
                ('facturer', 0, {}, 409, A_CONFIRMER),
                ('creer-devis', 0, {}, 409, A_CONFIRMER),
                ('facturer', 2, tout_payant, 201, ''),
                ('facturer', 0, A_PAYER, 201, ''),
                ('facturer', 0, {'materiel': 'couvert',
                                 'main_oeuvre': 'couvert',
                                 'deplacement': 'couvert'}, 201, ''),
                ('creer-devis', 0, tout_payant, 201, ''),
                ('facturer', 2, {'materiel': 'payant',
                                 'deplacement': 'couvert'}, 409,
                 A_CONFIRMER.replace(
                     "Matériel, Main-d'œuvre et Déplacement", "Main-d'œuvre")),
                ('creer-devis', 0, {'materiel': 'couvert',
                                    'main_oeuvre': 'couvert',
                                    'deplacement': 'couvert'}, 409, None),
                ('facturer', 2, {'materiel': 'couvert',
                                 'main_oeuvre': 'payant',
                                 'deplacement': 'couvert'}, 409, None))):
            ticket = self._ticket(f'SAV-A11-D{i}', chantier,
                                  heures_main_oeuvre=Decimal(heures))
            PieceConsommee.objects.create(
                company=self.company, ticket=ticket, produit=produit,
                quantite=Decimal('1'), created_by=self.user)
            for ligne, verdict in decisions.items():
                r = self.api.post(
                    f'{base}/{ticket.pk}/couverture/decider/',
                    {'ligne': ligne, 'verdict': verdict, 'motif': 'Accord'},
                    format='json')
                self.assertEqual(r.status_code, 200, r.content)
            r = self.api.post(f'{base}/{ticket.pk}/{porte}/', {},
                              format='json')
            self.assertEqual(r.status_code, code, (i, r.content))
            if code == 409:
                if detail is None:
                    self.assertNotIn('à confirmer', r.data['detail'])
                else:
                    self.assertEqual(r.data['detail'], detail)
            elif porte == 'facturer':
                self.assertEqual(r.data['sous_garantie'],
                                 decisions['materiel'] == 'couvert')
            ticket.refresh_from_db()
            self.assertEqual(ticket.couverture,
                             Ticket.Couverture.A_DETERMINER)

    def test_pose_plus_longue_que_legale(self):
        # Réceptionné il y a 18 mois, garantie de pose 24 mois : encore couvert.
        ticket = self._ticket('SAV-A11-2', self._chantier('CHT-A11-2', 18, 24))
        self.assertEqual(ticket.couverture_calculee(),
                         Ticket.Couverture.A_DETERMINER)

    def test_chantier_ancien_facturable(self):
        ticket = self._ticket('SAV-A11-3', self._chantier('CHT-A11-3', 30))
        self.assertEqual(ticket.couverture_calculee(),
                         Ticket.Couverture.FACTURABLE)

    def test_equipement_prime(self):
        chantier = self._chantier('CHT-A11-4', 3, 24)
        produit = Produit.objects.create(
            company=self.company, nom='Onduleur', sku='OND-A11',
            prix_achat=0, prix_vente=Decimal('1000'))
        eq = Equipement.objects.create(
            company=self.company, produit=produit, installation=chantier,
            numero_serie='A11-SN', date_pose=add_months(self.today, -30))
        eq.recompute_garanties()
        eq.save(update_fields=['date_fin_garantie',
                               'date_fin_garantie_production'])
        ticket = self._ticket('SAV-A11-4', chantier, equipement=eq)
        self.assertEqual(ticket.couverture_calculee(),
                         Ticket.Couverture.FACTURABLE)

    def test_fiche_sert_garantie_a_confirmer(self):
        """ASAV117 (D-ASAV-2 a) — la fiche dit « à confirmer » avant le 409."""
        recent = self._ticket('SAV-A11-5', self._chantier('CHT-A11-5', 3, 24))
        ancien = self._ticket('SAV-A11-6', self._chantier('CHT-A11-6', 30))
        for _ in range(2):  # relue après rechargement ⇒ même mention
            r = self.api.get(f'/api/django/sav/tickets/{recent.pk}/')
            self.assertEqual(r.status_code, 200, r.content)
            self.assertEqual(r.data['sous_garantie_effectif'], 'a_determiner')
            self.assertEqual(r.data['sous_garantie_effectif_display'],
                             'À confirmer (garantie de chantier)')
        Ticket.objects.filter(pk=recent.pk).update(couverture_decisions=[
            {'ligne': ligne, 'verdict': 'payant', 'motif': 'Accord'}
            for ligne in ('materiel', 'main_oeuvre')])
        r = self.api.get(f'/api/django/sav/tickets/{recent.pk}/')
        self.assertEqual(r.data['sous_garantie_effectif_display'],
                         'Décidé, voir « Qui paie ? »')
        # Décidé sur l'appareil plutôt que sur le ticket : même mention.
        decisions = Ticket.objects.get(pk=recent.pk).couverture_decisions
        appareil = Equipement.objects.create(
            company=self.company, installation=recent.installation,
            produit=Produit.objects.create(
                company=self.company, nom='Appareil A11-5', prix_vente=1),
            couverture_decisions=decisions)
        Ticket.objects.filter(pk=recent.pk).update(
            couverture_decisions=[], equipement=appareil)
        r = self.api.get(f'/api/django/sav/tickets/{recent.pk}/')
        self.assertEqual(r.data['sous_garantie_effectif_display'],
                         'Décidé, voir « Qui paie ? »')
        # Décision de l'appareil terminée : de nouveau « à confirmer ».
        fin = (self.today - timedelta(days=60)).isoformat()
        Equipement.objects.filter(pk=appareil.pk).update(couverture_decisions=[
            {**d, 'verdict': 'couvert', 'fin': fin} for d in decisions])
        r = self.api.get(f'/api/django/sav/tickets/{recent.pk}/')
        self.assertEqual(r.data['sous_garantie_effectif_display'],
                         'À confirmer (garantie de chantier)')
        Ticket.objects.filter(pk=recent.pk).update(couverture_decisions=[])
        r = self.api.post(f'/api/django/sav/tickets/{recent.pk}/facturer/',
                          {}, format='json')
        self.assertEqual(r.status_code, 409, r.content)
        r = self.api.get(f'/api/django/sav/tickets/{ancien.pk}/')
        self.assertEqual(r.status_code, 200, r.content)
        self.assertEqual(r.data['sous_garantie_effectif_display'],
                         'À déterminer')

    def test_chantier_installe_non_receptionne_a_confirmer(self):
        """ACSV50 (C-ACSV-060) — chantier en pose ou posé, pas encore
        réceptionné : garantie « à confirmer », ``facturer`` 409 ; chantier
        seulement signé ou ``sous_garantie`` posé « non » : facturable.
        ROUGE AVANT : facturable, 201."""
        def chantier(ref, statut):
            return Installation.objects.create(
                company=self.company, reference=ref, client=self.client_obj,
                statut=statut)
        for i, statut in enumerate(('installe', 'en_cours', 'pose')):
            ticket = self._ticket(f'SAV-ACSV50-{i}', chantier(f'CHT-ACSV50-{i}', statut))
            self.assertEqual(ticket.couverture_calculee(), Ticket.Couverture.A_DETERMINER, statut)
        r = self.api.post(f'/api/django/sav/tickets/{ticket.pk}/facturer/', {}, format='json')
        self.assertEqual(r.status_code, 409, r.content)
        self.assertEqual(r.data['detail'], A_CONFIRMER)
        ticket.refresh_from_db()
        self.assertIsNone(ticket.facture_id_ext)
        signe = self._ticket('SAV-ACSV50-S', chantier('CHT-ACSV50-S', 'signe'))
        self.assertEqual(signe.couverture_calculee(), Ticket.Couverture.FACTURABLE)
        non = self._ticket('SAV-ACSV50-N', chantier('CHT-ACSV50-N', 'installe'),
                           sous_garantie=Ticket.SousGarantie.NON)
        self.assertEqual(non.couverture_calculee(), Ticket.Couverture.FACTURABLE)

    def test_reserve_apres_pose_terminee_409_avant_recidive(self):
        """ACSV109 (C-ACSV-VER1-060) — le ticket né d'une réserve d'un
        chantier posé non réceptionné, marqué récidive (pose terminée < 30 j),
        rend le 409 « à confirmer » et non le 403 récidive ; un chantier
        réceptionné il y a 3 ans garde le 403, levé par l'override."""
        posee = Installation.objects.create(
            company=self.company, reference='CHT-ACSV109-P',
            client=self.client_obj, statut='installe')
        ticket = self._ticket('SAV-ACSV109-P', posee, non_facturable=True,
                              est_recidive=True)
        r = self.api.post(f'/api/django/sav/tickets/{ticket.pk}/facturer/',
                          {}, format='json')
        self.assertEqual(r.status_code, 409)
        self.assertEqual(r.data['detail'], A_CONFIRMER)
        ticket.refresh_from_db()
        self.assertIsNone(ticket.facture_id_ext)
        ancien = self._ticket('SAV-ACSV109-A', self._chantier('CHT-ACSV109-A', 36),
                              non_facturable=True, est_recidive=True)
        produit = Produit.objects.create(
            company=self.company, nom='Onduleur 109', sku='OND-ACSV109',
            prix_achat=0, prix_vente=Decimal('1000'))
        PieceConsommee.objects.create(
            company=self.company, ticket=ancien, produit=produit,
            quantite=Decimal('1'), created_by=self.user)
        trancher(ancien, **A_PAYER)
        url = f'/api/django/sav/tickets/{ancien.pk}/facturer/'
        self.assertEqual(self.api.post(url, {}, format='json').status_code, 403)
        r = self.api.post(url, {'override': True}, format='json')
        self.assertEqual(r.status_code, 201)
