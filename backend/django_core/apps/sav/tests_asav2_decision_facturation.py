"""ASAV2 — UNE décision « qui paie » (``services.decision_facturation``) pour
``generer-facture``, ``facturer`` et ``creer-devis``.

Run :
    python manage.py test apps.sav.tests_asav2_decision_facturation -v2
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
from apps.parametres.models import CompanyProfile
from apps.roles.models import Role
from apps.roles.permissions_registre import (
    TECHNICIEN_PERMISSIONS, TECHNICIEN_RESP_PERMISSIONS)
from apps.sav.couverture_journal import ajouter_decision
from apps.sav.models import (
    ContratMaintenance, Equipement, PieceConsommee, Ticket)
from apps.sav.tests_ydocf1 import cause_et_remede
from apps.stock.models import Produit
from apps.ventes.models import Devis, Facture

User = get_user_model()
BASE = '/api/django/sav/tickets'
A_PAYER = {'materiel': 'payant', 'main_oeuvre': 'payant',
           'deplacement': 'couvert'}
OFFERT = {'materiel': 'couvert', 'main_oeuvre': 'couvert',
          'deplacement': 'couvert'}


def trancher(ticket, user=None, **verdicts):
    """Un responsable décide, motif écrit, chaque ligne donnée."""
    for ligne, verdict in verdicts.items():
        ajouter_decision(ticket, user or ticket.created_by, ligne=ligne,
                         verdict=verdict, motif='Accord écrit')
    ticket.refresh_from_db()


class DecisionFacturationTests(TestCase):

    def setUp(self):
        self.company, _ = Company.objects.get_or_create(
            slug='asav2-co', defaults={'nom': 'ASAV2 Co'})
        self.user = User.objects.create_user(
            username='asav2_admin', password='x', role_legacy='admin',
            company=self.company)
        self.api = APIClient()
        self.api.credentials(
            HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(self.user)}')
        self.client_obj = Client.objects.create(
            company=self.company, nom='Client', prenom='ASAV2',
            email='asav2@example.invalid')
        self.inst = Installation.objects.create(
            company=self.company, reference='CHT-ASAV2',
            client=self.client_obj)
        self.produit = Produit.objects.create(
            company=self.company, nom='Onduleur', sku='OND-VSPARC',
            prix_achat=Decimal('2000'), prix_vente=Decimal('5000'))
        self.today = timezone.localdate()

    def _ticket(self, ref, **kw):
        ticket = Ticket.objects.create(
            company=self.company, reference=ref, client=self.client_obj,
            installation=self.inst, type=Ticket.Type.CORRECTIF,
            created_by=self.user, date_ouverture=self.today,
            **cause_et_remede(self.company), **kw)
        PieceConsommee.objects.create(
            company=self.company, ticket=ticket, produit=self.produit,
            quantite=Decimal('1'), created_by=self.user)
        return ticket

    def _contrat(self):
        return ContratMaintenance.objects.create(
            company=self.company, client=self.client_obj,
            installation=self.inst, actif=True,
            date_debut=self.today - timedelta(days=30))

    def _prix_lignes(self, ticket):
        ticket.refresh_from_db()
        facture = Facture.objects.get(pk=ticket.facture_id_ext)
        return [ligne.prix_unitaire for ligne in facture.lignes.all()]

    def test_contrat_zero_deux_portes(self):
        self._contrat()
        for porte, ref in (('generer-facture', 'SAV-A2-1'),
                           ('facturer', 'SAV-A2-2')):
            ticket = self._ticket(ref)
            trancher(ticket, **OFFERT)
            r = self.api.post(f'{BASE}/{ticket.pk}/{porte}/', {},
                              format='json')
            self.assertEqual(r.status_code, 201, r.content)
            self.assertEqual(r.data['couverture'], 'contrat')
            self.assertEqual(self._prix_lignes(ticket), [Decimal('0')])

    def test_couverture_posee_zero_deux_portes(self):
        for porte, ref in (('generer-facture', 'SAV-A2-3'),
                           ('facturer', 'SAV-A2-4')):
            ticket = self._ticket(
                ref, couverture=Ticket.Couverture.GARANTIE)
            trancher(ticket, **OFFERT)
            r = self.api.post(f'{BASE}/{ticket.pk}/{porte}/', {},
                              format='json')
            self.assertEqual(r.status_code, 201, r.content)
            self.assertEqual(self._prix_lignes(ticket), [Decimal('0')])

    def test_recidive_403_deux_portes(self):
        for porte, ref in (('generer-facture', 'SAV-A2-5'),
                           ('facturer', 'SAV-A2-6'),
                           ('creer-devis', 'SAV-A2-7')):
            ticket = self._ticket(ref, non_facturable=True,
                                  est_recidive=True)
            trancher(ticket, **A_PAYER)
            r = self.api.post(f'{BASE}/{ticket.pk}/{porte}/', {},
                              format='json')
            self.assertEqual(r.status_code, 403, (porte, r.content))
            ticket.refresh_from_db()
            self.assertIsNone(ticket.facture_id_ext)
            self.assertIsNone(ticket.devis_id_ext)
        self.assertEqual(Facture.objects.filter(
            company=self.company).count(), 0)
        # Avec override responsable : la création est possible.
        ticket = self._ticket('SAV-A2-8', non_facturable=True,
                              est_recidive=True)
        trancher(ticket, **A_PAYER)
        r = self.api.post(f'{BASE}/{ticket.pk}/facturer/',
                          {'override': True}, format='json')
        self.assertEqual(r.status_code, 201, r.content)
        self.assertEqual(self._prix_lignes(ticket), [Decimal('5000')])

    def test_ligne_decidee_jamais_contredite(self):
        """D3 — une ligne décidée par un responsable arrête la facture ou le
        devis automatique qui la contredirait ; accord : inchangé."""
        def cas(ref, porte, ligne, verdict, **kw):
            ticket = self._ticket(ref, **kw)
            # Les autres lignes vont dans le sens du ticket.
            trancher(ticket, **(OFFERT if 'couverture' in kw else A_PAYER))
            trancher(ticket, **{ligne: verdict})
            return ticket, self.api.post(
                f'{BASE}/{ticket.pk}/{porte}/', {}, format='json')

        heures = {'heures_main_oeuvre': Decimal('2')}
        garantie = {'couverture': Ticket.Couverture.GARANTIE}
        for i, (porte, ligne, verdict, kw) in enumerate((
                ('facturer', 'main_oeuvre', 'couvert', heures),
                ('generer-facture', 'materiel', 'couvert', {}),
                ('facturer', 'materiel', 'payant', garantie),
                ('creer-devis', 'materiel', 'couvert', {}))):
            ticket, r = cas(f'SAV-D3-R{i}', porte, ligne, verdict, **kw)
            self.assertEqual(r.status_code, 409, (porte, ligne, r.content))
            self.assertIn(f'décidé « {verdict} »', r.data['detail'])
            ticket.refresh_from_db()
            self.assertIsNone(ticket.facture_id_ext)
            self.assertIsNone(ticket.devis_id_ext)
        for i, (porte, ligne, verdict, kw) in enumerate((
                ('facturer', 'materiel', 'payant', {}),
                ('facturer', 'materiel', 'couvert', garantie),
                ('facturer', 'main_oeuvre', 'couvert', {}),
                ('facturer', 'deplacement', 'couvert', heures),
                ('creer-devis', 'main_oeuvre', 'couvert', heures))):
            _, r = cas(f'SAV-D3-A{i}', porte, ligne, verdict, **kw)
            self.assertEqual(r.status_code, 201, (porte, ligne, r.content))

    def _decider(self, ticket, **lignes):
        for ligne, verdict in lignes.items():
            r = self.api.post(f'{BASE}/{ticket.pk}/couverture/decider/', {
                'ligne': ligne, 'verdict': verdict, 'motif': 'Accord écrit'},
                format='json')
            self.assertEqual(r.status_code, 200, r.content)
        return r

    def _cloturer(self, ticket, **corps):
        return self.api.post(
            f'{BASE}/{ticket.pk}/cloturer/', corps, format='json')

    def test_cloture_suit_les_lignes_decidees(self):
        """D3 — clôture sans facture : elle passe quand plus aucune ligne à
        facturer ne reste, et elle est refusée dès qu'une ligne est payante."""
        resolu = {'statut': Ticket.Statut.RESOLU}
        heures = {**resolu, 'heures_main_oeuvre': Decimal('2')}
        garantie = {'couverture': Ticket.Couverture.GARANTIE}
        cas = (
            # Facturable : tout ce qui est relevé est décidé « couvert ».
            (200, {'materiel': 'couvert', 'main_oeuvre': 'couvert'}, heures),
            (200, {'materiel': 'couvert'}, resolu),
            # Facturable, décisions mêlées ou incomplètes.
            (409, {'materiel': 'couvert', 'main_oeuvre': 'payant'}, heures),
            (409, {'materiel': 'couvert'}, heures),
            (409, {'materiel': 'couvert', 'deplacement': 'payant'}, resolu),
            # Sous garantie : une ligne décidée « payant » se facture.
            (409, {'materiel': 'payant'}, {**resolu, **garantie}),
            (409, {'deplacement': 'payant'}, {**resolu, **garantie}),
            (200, {'materiel': 'couvert'}, {**resolu, **garantie}),
            # Réglé à distance : aucun déplacement à facturer.
            (200, {'deplacement': 'payant'},
             {**resolu, **garantie, 'canal_resolution': 'a_distance'}),
            # Payant, mais aucune heure relevée : rien à facturer.
            (200, {'main_oeuvre': 'payant'}, {**resolu, **garantie}),
        )
        for i, (attendu, lignes, kw) in enumerate(cas):
            ticket = self._ticket(f'SAV-D3-C{i}', **kw)
            self._decider(ticket, **lignes)
            r = self._cloturer(ticket)
            self.assertEqual(r.status_code, attendu, (lignes, kw, r.content))
            ticket.refresh_from_db()
            if attendu == 200:
                self.assertEqual(ticket.statut, Ticket.Statut.CLOTURE)
                continue
            self.assertEqual(r.data['code'], 'ticket_non_facture')
            self.assertEqual(ticket.statut, Ticket.Statut.RESOLU)

    def test_cloture_decisions_melees_dit_quoi_faire(self):
        """Décisions mêlées : facture automatique refusée, le refus de clôture
        dit quoi faire, et le responsable clôt en écrivant pourquoi."""
        ticket = self._ticket('SAV-D3-M', statut=Ticket.Statut.RESOLU,
                              heures_main_oeuvre=Decimal('2'))
        self._decider(ticket, materiel='couvert', main_oeuvre='payant',
                      deplacement='couvert')
        r = self.api.post(f'{BASE}/{ticket.pk}/facturer/', {}, format='json')
        self.assertEqual(r.status_code, 409, r.content)
        r = self._cloturer(ticket)
        self.assertEqual(r.status_code, 409, r.content)
        texte = str(r.data)
        self.assertIn("(main-d'œuvre à facturer)", texte)
        self.assertIn('Préparez-le à la main dans Ventes', texte)
        self.assertIn('Un responsable peut ensuite clôturer sans facture', texte)
        r = self._cloturer(ticket, sans_facture=True,
                           motif='Facture faite à la main')
        self.assertEqual(r.status_code, 200, r.content)
        self.assertTrue(ticket.activites.filter(
            body='Clôturé sans facture : Facture faite à la main').exists())

    def test_cloture_sans_decision_inchangee(self):
        """Sans décision : même refus mot pour mot, et la garantie passe."""
        ticket = self._ticket('SAV-D3-S1', statut=Ticket.Statut.RESOLU)
        r = self._cloturer(ticket)
        self.assertEqual(r.status_code, 409, r.content)
        self.assertIn(
            "Impossible de clôturer : ticket facturable sans facture (pièces "
            "ou main-d'œuvre à facturer).", str(r.data['detail']))
        self.assertNotIn('Ventes', str(r.data))
        for i, kw in enumerate(({'couverture': Ticket.Couverture.GARANTIE},
                                {'non_facturable': True})):
            ticket = self._ticket(f'SAV-D3-S2{i}',
                                  statut=Ticket.Statut.RESOLU, **kw)
            self.assertEqual(self._cloturer(ticket).status_code, 200)

    def test_deplacement_payant_jamais_facture_a_zero(self):
        """Ticket couvert, déplacement décidé « payant » : la facture
        automatique à 0 DH l'effacerait, elle est refusée."""
        ticket = self._ticket('SAV-D3-D',
                              couverture=Ticket.Couverture.GARANTIE)
        self._decider(ticket, materiel='couvert', main_oeuvre='couvert',
                      deplacement='payant')
        r = self.api.post(f'{BASE}/{ticket.pk}/facturer/', {}, format='json')
        self.assertEqual(r.status_code, 409, r.content)
        self.assertIn('Déplacement : décidé « payant »', r.data['detail'])
        ticket.refresh_from_db()
        self.assertIsNone(ticket.facture_id_ext)

    def test_deplacement_payant_dit_a_la_facturation(self):
        """Facturable : la facture part avec l'avertissement, gardé au fil ;
        s'il n'y a que le déplacement à facturer, pas de facture vide."""
        ticket = self._ticket('SAV-D3-E')
        self._decider(ticket, materiel='payant', main_oeuvre='payant',
                      deplacement='payant')
        r = self.api.post(f'{BASE}/{ticket.pk}/facturer/', {}, format='json')
        self.assertEqual(r.status_code, 201, r.content)
        phrase = 'ne porte pas le déplacement'
        self.assertIn(phrase, r.data['avertissement'])
        self.assertTrue(ticket.activites.filter(body__contains=phrase).exists())
        seul = self._ticket('SAV-D3-E2')
        seul.pieces.all().delete()
        self._decider(seul, materiel='payant', main_oeuvre='payant',
                      deplacement='payant')
        r = self.api.post(f'{BASE}/{seul.pk}/facturer/', {}, format='json')
        self.assertEqual(r.status_code, 409, r.content)
        self.assertIn('La facture serait vide', r.data['detail'])
        # Rien de relevé et déplacement offert : toujours pas de facture vide.
        for verdict in ('payant', 'couvert'):
            self._decider(seul, materiel=verdict, main_oeuvre=verdict,
                          deplacement='couvert')
            r = self.api.post(f'{BASE}/{seul.pk}/facturer/', {}, format='json')
            self.assertEqual(r.status_code, 409, r.content)
            self.assertIn('Aucune pièce ni heure', r.data['detail'])
        self._decider(seul, materiel='payant', main_oeuvre='payant',
                      deplacement='payant')
        # Des heures, mais aucun taux horaire : rien à écrire non plus.
        seul.heures_main_oeuvre = Decimal('2')
        seul.save(update_fields=['heures_main_oeuvre'])
        r = self.api.post(f'{BASE}/{seul.pk}/facturer/', {}, format='json')
        self.assertEqual(r.status_code, 409, r.content)
        self.assertIn('aucun taux horaire', r.data['detail'])
        self.assertFalse(Facture.objects.filter(
            company=self.company, lignes__isnull=True).exists())

    def test_ligne_calculee_jamais_contredite(self):
        """Contrat « pièces à 0 % », garantie finie : la pièce est « payant »
        par calcul ; la facture à 0 DH du contrat est refusée."""
        contrat = self._contrat()
        ContratMaintenance.objects.filter(pk=contrat.pk).update(
            pieces_couvertes_pct=0)
        appareil = Equipement.objects.create(
            company=self.company, produit=self.produit,
            installation=self.inst, numero_serie='SN-D3-C',
            date_fin_garantie=self.today - timedelta(days=1))
        ticket = self._ticket('SAV-D3-C', equipement=appareil)
        trancher(ticket, main_oeuvre='couvert', deplacement='couvert')
        r = self.api.post(f'{BASE}/{ticket.pk}/facturer/', {}, format='json')
        self.assertEqual(r.status_code, 409, r.content)
        self.assertIn('Matériel : noté « payant »', r.data['detail'])

    def test_ligne_a_confirmer_bloque_facture_et_devis(self):
        """Tant qu'une ligne est « à confirmer », rien ne part, même pour un
        administrateur ; appareil hors garantie (A) ou sous garantie (B)."""
        profil = CompanyProfile.get(self.company)
        profil.taux_horaire_sav = Decimal('300')
        profil.save(update_fields=['taux_horaire_sav'])
        for cas, jours, verdict, prix in (
                ('A', -1, 'payant', ['300', '5000']),
                ('B', 365, 'couvert', ['0', '0'])):
            appareil = Equipement.objects.create(
                company=self.company, produit=self.produit,
                installation=self.inst, numero_serie=f'SN-D3-{cas}',
                date_fin_garantie=self.today + timedelta(days=jours))
            ticket = self._ticket(f'SAV-D3-N{cas}', equipement=appareil,
                                  heures_main_oeuvre=Decimal('3'))
            for porte in ('facturer', 'generer-facture', 'creer-devis'):
                r = self.api.post(f'{BASE}/{ticket.pk}/{porte}/', {},
                                  format='json')
                self.assertEqual(r.status_code, 409, (cas, porte, r.content))
                self.assertIn("Main-d'œuvre", r.data['detail'])
                self.assertIn('responsable ou un administrateur',
                              r.data['detail'])
                ticket.refresh_from_db()
                self.assertIsNone(ticket.facture_id_ext)
                self.assertIsNone(ticket.devis_id_ext)
            self.assertFalse(Facture.objects.filter(
                pk=ticket.facture_id_ext).exists())
            self._decider(ticket, main_oeuvre=verdict, deplacement='couvert')
            r = self.api.post(
                f'{BASE}/{ticket.pk}/facturer/', {}, format='json')
            self.assertEqual(r.status_code, 201, (cas, r.content))
            self.assertEqual(sorted(self._prix_lignes(ticket)),
                             [Decimal(p) for p in prix])
        # Réglé à distance : le déplacement seul indécis ne bloque rien.
        ticket = self._ticket(
            'SAV-D3-ND',
            canal_resolution=Ticket.CanalResolution.A_DISTANCE)
        self._decider(ticket, materiel='payant', main_oeuvre='payant')
        r = self.api.post(f'{BASE}/{ticket.pk}/facturer/', {}, format='json')
        self.assertEqual(r.status_code, 201, r.content)

    def test_decision_contraire_a_une_facture_deja_faite(self):
        """La décision est gardée, la réponse avertit, la facture ne bouge
        pas : brouillon, émise, à 0 DH, annulée, ou sans contradiction."""
        garantie = {'couverture': Ticket.Couverture.GARANTIE}
        for i, (statut, verdict, attendus, kw) in enumerate((
                ('brouillon', 'couvert',
                 ('facture en brouillon existe déjà', 'fait payer le matériel'), {}),
                ('emise', 'couvert', ('FAC-D3-1', "n'est pas corrigée"), {}),
                ('emise', 'payant', ('FAC-D3-2', 'ne fait pas payer le matériel'),
                 garantie),
                ('emise', 'payant', (), {}),
                ('emise', 'couvert', (), garantie),
                ('annulee', 'couvert', (), {}))):
            ticket = self._ticket(f'SAV-D3-F{i}', **kw)
            trancher(ticket, **(OFFERT if kw else A_PAYER))
            r = self.api.post(
                f'{BASE}/{ticket.pk}/facturer/', {}, format='json')
            self.assertEqual(r.status_code, 201, r.content)
            facture = Facture.objects.filter(pk=r.data['facture_id'])
            if statut != 'brouillon':
                facture.update(statut=statut, reference=f'FAC-D3-{i}')
            prix = self._prix_lignes(ticket)
            avant = facture.values().get()
            r = self._decider(ticket, materiel=verdict)
            if attendus:
                for attendu in attendus:
                    self.assertIn(attendu, r.data['avertissement'])
            else:
                self.assertEqual(r.data['avertissement'], '')
            self.assertEqual(r.data['lignes'][0]['verdict'], verdict)
            self.assertEqual(facture.values().get(), avant)
            self.assertEqual(self._prix_lignes(ticket), prix)

    def test_creer_devis_refuse_si_contrat(self):
        self._contrat()
        ticket = self._ticket('SAV-A2-9')
        trancher(ticket, **OFFERT)
        r = self.api.post(f'{BASE}/{ticket.pk}/creer-devis/', {},
                          format='json')
        self.assertEqual(r.status_code, 409, r.content)
        self.assertIn('Ticket couvert', r.data['detail'])
        ticket.refresh_from_db()
        self.assertIsNone(ticket.devis_id_ext)
        self.assertEqual(Devis.objects.filter(
            company=self.company).count(), 0)

    def _api_role(self, username, nom, permissions):
        role = Role.objects.create(
            company=self.company, nom=nom, permissions=list(permissions))
        user = User.objects.create_user(
            username=username, password='x', company=self.company,
            role=role)
        api = APIClient()
        api.credentials(
            HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(user)}')
        return user, api

    def test_override_technicien_refuse_trois_portes(self):
        """ASAV104 — l'override d'une récidive non facturable est réservé au
        palier Administrateur/Responsable (``menu_tier``) : le rôle système
        Technicien porte ``sav_gerer`` mais reçoit 403 sur les trois portes."""
        # ACSV62 / D-ACSV-3 — les trois portes exigent `ventes_creer` : ce
        # technicien le porte, seul l'override reste à refuser.
        tech, api_tech = self._api_role(
            'asav104_tech', 'Technicien',
            [*TECHNICIEN_PERMISSIONS, 'ventes_creer'])
        self.assertTrue(tech.is_responsable)
        for porte, ref in (('facturer', 'SAV-A104-1'),
                           ('generer-facture', 'SAV-A104-2'),
                           ('creer-devis', 'SAV-A104-3')):
            ticket = self._ticket(ref, non_facturable=True,
                                  est_recidive=True,
                                  technicien_responsable=tech)
            trancher(ticket, **A_PAYER)
            r = api_tech.post(f'{BASE}/{ticket.pk}/{porte}/',
                              {'override': True}, format='json')
            self.assertEqual(r.status_code, 403, (porte, r.content))
            self.assertIn('override responsable requis', r.data['detail'])
            ticket = Ticket.objects.get(pk=ticket.pk)
            self.assertIsNone(ticket.facture_id_ext)
            self.assertIsNone(ticket.devis_id_ext)
        self.assertEqual(Facture.objects.filter(
            client=self.client_obj).count(), 0)
        self.assertEqual(Devis.objects.filter(
            company=self.company).count(), 0)
        # Palier responsable : l'override passe, une facture à 5000.00.
        resp, api_resp = self._api_role(
            'asav104_resp', 'Technicien responsable',
            TECHNICIEN_RESP_PERMISSIONS + ['ventes_creer'])  # D-ACSV-3 : facturer exige ventes_creer
        self.assertEqual(resp.menu_tier, 'responsable')
        ticket = self._ticket('SAV-A104-4', non_facturable=True,
                              est_recidive=True,
                              technicien_responsable=resp)
        trancher(ticket, **A_PAYER)
        r = api_resp.post(f'{BASE}/{ticket.pk}/facturer/',
                          {'override': True}, format='json')
        self.assertEqual(r.status_code, 201, r.content)
        self.assertEqual(self._prix_lignes(ticket), [Decimal('5000')])
        self.assertEqual(Facture.objects.filter(
            client=self.client_obj).count(), 1)
