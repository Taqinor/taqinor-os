"""
N14 — Réservation de stock sur chantier puis consommation à « Installé ».

Couvre :
  * la création d'un chantier depuis un devis à BOM réserve les bonnes
    quantités par SKU, et le disponible reflète la réservation ;
  * l'alerte de stock bas / le disponible tiennent compte de la réservation ;
  * le passage à « Installé » crée EXACTEMENT une SORTIE par SKU et décrémente
    le stock ; un second passage par « Installé » ne crée AUCUN mouvement
    supplémentaire (idempotence) et le stock reste inchangé ;
  * l'annulation et la clôture libèrent la réservation restante (le disponible
    revient) ;
  * réservations + mouvements portent la société du chantier (multi-tenant).

Run :
    docker compose exec django_core python manage.py test \
        apps.installations.tests_reservation -v 2
"""
import itertools
import json
import threading
from decimal import Decimal
from pathlib import Path

from django.contrib.auth import get_user_model
from django.db import connection
from django.test import TestCase, TransactionTestCase
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken

from apps.crm.models import Client, Lead
from apps.ventes.models import Devis, LigneDevis
from apps.stock.models import Produit, MouvementStock
from apps.stock.services import (
    reserved_quantity, available_quantity, is_low_stock_available,
)
from apps.installations.models import (
    Installation, InstallationActivity, StockReservation,
)
from apps.installations.services import (
    create_installation_from_devis, seed_reservations,
    consume_reservations, release_reservations,
)

User = get_user_model()

_seq = itertools.count(1)


def make_company(slug='resa-co', nom='Resa Co'):
    from authentication.models import Company
    company, _ = Company.objects.get_or_create(slug=slug, defaults={'nom': nom})
    return company


def auth(user):
    api = APIClient()
    api.credentials(HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(user)}')
    return api


def make_produit(company, nom, stock, seuil=0):
    n = next(_seq)
    return Produit.objects.create(
        company=company, nom=nom, sku=f'SKU-{company.id}-{n}',
        prix_vente=Decimal('100'), quantite_stock=stock, seuil_alerte=seuil)


def make_accepted_devis_with_lines(company, lines):
    """lines = [(produit, quantite), ...]. Crée un devis accepté + ses lignes."""
    n = next(_seq)
    client = Client.objects.create(
        company=company, nom='Site', prenom='Client',
        email=f'resa-{company.id}-{n}@example.invalid')
    lead = Lead.objects.create(
        company=company, nom='Site', prenom='Client', stage='SIGNED',
        type_installation='residentiel')
    devis = Devis.objects.create(
        company=company, reference=f'DEV-RESA-{company.id}-{n}', client=client,
        lead=lead, statut=Devis.Statut.ACCEPTE, taux_tva=Decimal('20'),
        mode_installation='residentiel')
    for produit, qte in lines:
        LigneDevis.objects.create(
            devis=devis, produit=produit, designation=produit.nom,
            quantite=Decimal(str(qte)), prix_unitaire=Decimal('100'))
    return devis


class TestReservationSeeding(TestCase):
    def setUp(self):
        self.company = make_company()
        self.user = User.objects.create_user(
            username='resa_resp', password='x', role_legacy='responsable',
            company=self.company)
        self.panneau = make_produit(self.company, 'Panneau 550W', stock=20)
        self.onduleur = make_produit(self.company, 'Onduleur 5kW', stock=10)

    def test_creation_reserves_quantities_per_sku(self):
        devis = make_accepted_devis_with_lines(
            self.company, [(self.panneau, 12), (self.onduleur, 1)])
        inst, created = create_installation_from_devis(
            devis, self.user, self.company)
        self.assertTrue(created)
        # Une réservation active par SKU, à la quantité du BOM.
        resas = {r.produit_id: r for r in inst.reservations.all()}
        self.assertEqual(resas[self.panneau.id].quantite, 12)
        self.assertEqual(resas[self.onduleur.id].quantite, 1)
        self.assertTrue(all(r.active and not r.consomme
                            for r in resas.values()))
        # Le stock total n'a PAS bougé (réservation ≠ décrément).
        self.panneau.refresh_from_db()
        self.assertEqual(self.panneau.quantite_stock, 20)
        # Disponible reflète la réservation.
        self.assertEqual(reserved_quantity(self.panneau), 12)
        self.assertEqual(available_quantity(self.panneau), 8)
        self.assertEqual(available_quantity(self.onduleur), 9)

    def test_reservations_anterieures_dans_l_ordre_de_creation(self):
        """AAPV70 — A puis B réservent 10 : A voit 0 d'antérieur, B 10, un
        chantier C sans réservation 20 ; inactive/consommée jamais comptée."""
        from apps.installations.selectors import reservations_anterieures_map
        p = make_produit(self.company, 'Produit AAPV70', stock=10)
        a, b, c, d = (Installation.objects.create(
            company=self.company, reference=f'CH-AAPV70-{x}') for x in 'ABCD')
        for inst in (a, b):
            StockReservation.objects.create(
                company=self.company, installation=inst, produit=p, quantite=10)
        StockReservation.objects.create(
            company=self.company, installation=d, produit=p, quantite=7,
            active=False)
        self.assertEqual(reservations_anterieures_map(a), {p.id: 0})
        self.assertEqual(reservations_anterieures_map(b), {p.id: 10})
        self.assertEqual(reservations_anterieures_map(c), {p.id: 20})

    def test_empty_bom_is_robust(self):
        # Devis sans ligne produit → BOM vide → aucune réservation, aucun crash.
        devis = make_accepted_devis_with_lines(self.company, [])
        inst, created = create_installation_from_devis(
            devis, self.user, self.company)
        self.assertTrue(created)
        self.assertEqual(inst.reservations.count(), 0)

    def test_seeding_is_idempotent(self):
        devis = make_accepted_devis_with_lines(
            self.company, [(self.panneau, 5)])
        inst, _ = create_installation_from_devis(devis, self.user, self.company)
        # Réamorcer ne duplique pas et réaligne la quantité.
        seed_reservations(inst)
        seed_reservations(inst)
        self.assertEqual(
            inst.reservations.filter(produit=self.panneau).count(), 1)
        self.assertEqual(
            inst.reservations.get(produit=self.panneau).quantite, 5)

    def test_low_stock_accounts_for_reservation(self):
        # Stock 10, seuil 6 → pas en alerte brute. Réserver 5 → disponible 5
        # ≤ seuil → en alerte sur le disponible.
        produit = make_produit(self.company, 'Câble', stock=10, seuil=6)
        devis = make_accepted_devis_with_lines(
            self.company, [(produit, 5)])
        create_installation_from_devis(devis, self.user, self.company)
        produit.refresh_from_db()
        self.assertFalse(
            produit.seuil_alerte > 0
            and produit.quantite_stock <= produit.seuil_alerte)
        self.assertTrue(is_low_stock_available(produit))
        self.assertEqual(available_quantity(produit), 5)


class TestConsumptionIdempotent(TestCase):
    def setUp(self):
        self.company = make_company()
        self.user = User.objects.create_user(
            username='resa_resp2', password='x', role_legacy='responsable',
            company=self.company)
        self.api = auth(self.user)
        self.panneau = make_produit(self.company, 'Panneau X', stock=30)
        self.onduleur = make_produit(self.company, 'Onduleur Y', stock=8)
        devis = make_accepted_devis_with_lines(
            self.company, [(self.panneau, 10), (self.onduleur, 2)])
        self.inst, _ = create_installation_from_devis(
            devis, self.user, self.company)

    def _sortie_count(self, produit):
        return MouvementStock.objects.filter(
            produit=produit,
            type_mouvement=MouvementStock.TypeMouvement.SORTIE,
            reference=self.inst.reference).count()

    def test_installe_consumes_once_then_idempotent_via_service(self):
        n = consume_reservations(self.inst, self.user)
        self.assertEqual(n, 2)  # deux SKU consommés
        self.panneau.refresh_from_db()
        self.onduleur.refresh_from_db()
        self.assertEqual(self.panneau.quantite_stock, 20)  # 30 - 10
        self.assertEqual(self.onduleur.quantite_stock, 6)  # 8 - 2
        self.assertEqual(self._sortie_count(self.panneau), 1)
        self.assertEqual(self._sortie_count(self.onduleur), 1)
        # Réservations marquées consommées.
        self.assertTrue(all(
            r.consomme for r in self.inst.reservations.all()))
        # Disponible = stock (plus de réservation engagée).
        self.assertEqual(available_quantity(self.panneau), 20)

        # Rejouer la consommation : AUCUN mouvement supplémentaire, stock figé.
        again = consume_reservations(self.inst, self.user)
        self.assertEqual(again, 0)
        self.panneau.refresh_from_db()
        self.assertEqual(self.panneau.quantite_stock, 20)
        self.assertEqual(self._sortie_count(self.panneau), 1)
        self.assertEqual(self._sortie_count(self.onduleur), 1)

    def test_installe_via_api_then_reenter_installe_no_double(self):
        url = f'/api/django/installations/chantiers/{self.inst.id}/'
        # ACHT2 — un pas à la fois : le chantier part d'« En cours ».
        Installation.objects.filter(pk=self.inst.pk).update(statut='en_cours')
        # Passe à « Installé » via l'API (déclenche le hook de statut).
        r = self.api.patch(url, {'statut': 'installe'}, format='json')
        self.assertEqual(r.status_code, 200, r.data)
        self.panneau.refresh_from_db()
        self.assertEqual(self.panneau.quantite_stock, 20)
        self.assertEqual(self._sortie_count(self.panneau), 1)

        # Repasser par un autre statut puis de nouveau « Installé ».
        self.api.patch(url, {'statut': 'en_cours'}, format='json')
        r2 = self.api.patch(url, {'statut': 'installe'}, format='json')
        self.assertEqual(r2.status_code, 200, r2.data)
        self.panneau.refresh_from_db()
        # Toujours UNE seule SORTIE, stock inchangé (idempotence).
        self.assertEqual(self.panneau.quantite_stock, 20)
        self.assertEqual(self._sortie_count(self.panneau), 1)
        self.assertEqual(self._sortie_count(self.onduleur), 1)

    def test_company_scoping_on_reservation_and_movement(self):
        consume_reservations(self.inst, self.user)
        for r in self.inst.reservations.all():
            self.assertEqual(r.company_id, self.company.id)
        for mv in MouvementStock.objects.filter(reference=self.inst.reference):
            self.assertEqual(mv.company_id, self.company.id)

    def test_consume_floor_never_drives_stock_negative(self):
        # ERR80 — si une réservation dépasse le stock en main, la consommation
        # ne pilote jamais `quantite_stock` en négatif (bornée à zéro).
        self.onduleur.quantite_stock = 1  # réservé 2, en main 1
        self.onduleur.save(update_fields=['quantite_stock'])
        consume_reservations(self.inst, self.user)
        self.onduleur.refresh_from_db()
        self.assertGreaterEqual(self.onduleur.quantite_stock, 0)

    def test_mise_en_service_stamps_reception_date(self):
        # ERR40 — la mise en service passe désormais par les mêmes aides de
        # transition : elle horodate `date_reception` (« Mise en service » se
        # rabat sur le jalon canonique « Réceptionné »). Avant le correctif le
        # statut était posé brut, sans jamais horodater le jalon.
        url = (f'/api/django/installations/chantiers/'
               f'{self.inst.id}/mise-en-service/')
        self.assertIsNone(self.inst.date_reception)
        # ACHT2 — la mise en service suit « Installé » (un pas à la fois).
        Installation.objects.filter(pk=self.inst.pk).update(statut='installe')
        r = self.api.post(url, {'date_mise_en_service': '2026-06-20'},
                          format='json')
        self.assertEqual(r.status_code, 200, r.data)
        self.inst.refresh_from_db()
        self.assertIsNotNone(self.inst.date_reception)

    def test_mise_en_service_applies_stock_effects(self):
        # ERR40 — quand le chantier était déjà « Installé » (stock consommé), la
        # mise en service route bien par `_apply_stock_statut_effects` sans
        # jamais re-sortir le stock (idempotent) : une seule SORTIE au total.
        url = f'/api/django/installations/chantiers/{self.inst.id}/'
        # ACHT2 — un pas à la fois : le chantier part d'« En cours ».
        Installation.objects.filter(pk=self.inst.pk).update(statut='en_cours')
        self.api.patch(url, {'statut': 'installe'}, format='json')
        self.panneau.refresh_from_db()
        self.assertEqual(self.panneau.quantite_stock, 20)  # 30 - 10
        self.api.post(f'{url}mise-en-service/',
                      {'date_mise_en_service': '2026-06-20'}, format='json')
        self.panneau.refresh_from_db()
        self.assertEqual(self.panneau.quantite_stock, 20)  # pas de double sortie
        self.assertEqual(self._sortie_count(self.panneau), 1)
        self.inst.refresh_from_db()
        self.assertIsNotNone(self.inst.date_reception)


class TestConsumptionManqueTrace(TestCase):
    """CHT5 — une consommation partielle (stock en main insuffisant) trace
    désormais le manque dans UNE note chatter agrégée, jamais une par SKU."""

    def setUp(self):
        self.company = make_company()
        self.user = User.objects.create_user(
            username='resa_resp4', password='x', role_legacy='responsable',
            company=self.company)
        self.produit = make_produit(self.company, 'Onduleur rare', stock=1)
        devis = make_accepted_devis_with_lines(
            self.company, [(self.produit, 5)])
        self.inst, _ = create_installation_from_devis(
            devis, self.user, self.company)

    def _notes(self):
        return InstallationActivity.objects.filter(
            installation=self.inst, kind=InstallationActivity.Kind.NOTE)

    def test_manque_trace_dans_une_note_agregee(self):
        n = consume_reservations(self.inst, self.user)
        self.assertEqual(n, 1)
        self.produit.refresh_from_db()
        self.assertEqual(self.produit.quantite_stock, 0)
        resa = self.inst.reservations.get(produit=self.produit)
        self.assertTrue(resa.consomme)
        notes = self._notes()
        self.assertEqual(notes.count(), 1)
        self.assertIn(self.produit.sku, notes.first().body)
        self.assertIn('manque 4', notes.first().body)

    def test_quarantaine_non_consommee_et_tracee(self):
        """ASTK249 — stock 15 dont 10 en quarantaine, réservation 12 :
        sortie de 5 seulement, les 10 bloqués restent, note nommant le manque."""
        from apps.stock.models import MouvementStock
        from apps.stock.services import mettre_en_quarantaine
        self.produit.quantite_stock = 15
        self.produit.save(update_fields=['quantite_stock'])
        resa = self.inst.reservations.get(produit=self.produit)
        resa.quantite = 12
        resa.save(update_fields=['quantite'])
        mettre_en_quarantaine(
            company=self.company, produit=self.produit, quantite=10)
        n = consume_reservations(self.inst, self.user)
        self.assertEqual(n, 1)
        self.produit.refresh_from_db()
        self.assertEqual(self.produit.quantite_stock, 10)
        resa.refresh_from_db()
        self.assertTrue(resa.consomme)
        mvt = MouvementStock.objects.get(
            produit=self.produit, reference=self.inst.reference)
        self.assertEqual(mvt.quantite, 5)
        notes = self._notes()
        self.assertEqual(notes.count(), 1)
        self.assertIn('manque 7, dont 7 en quarantaine', notes.first().body)
        # Idempotent : repasser ne crée rien.
        consume_reservations(self.inst, self.user)
        self.assertEqual(self._notes().count(), 1)
        self.produit.refresh_from_db()
        self.assertEqual(self.produit.quantite_stock, 10)

    def test_consommation_complete_aucune_note_de_manque(self):
        self.produit.quantite_stock = 5
        self.produit.save(update_fields=['quantite_stock'])
        consume_reservations(self.inst, self.user)
        self.assertEqual(self._notes().count(), 0)


class TestReleaseOnCancelClose(TestCase):
    def setUp(self):
        self.company = make_company()
        self.user = User.objects.create_user(
            username='resa_resp3', password='x', role_legacy='responsable',
            company=self.company)
        self.api = auth(self.user)
        self.produit = make_produit(self.company, 'Structure', stock=15)
        devis = make_accepted_devis_with_lines(
            self.company, [(self.produit, 6)])
        self.inst, _ = create_installation_from_devis(
            devis, self.user, self.company)

    def test_cancel_releases_remaining_reservation(self):
        self.assertEqual(available_quantity(self.produit), 9)  # 15 - 6
        url = f'/api/django/installations/chantiers/{self.inst.id}/annuler/'
        r = self.api.post(url, {'motif': 'Client se désiste'}, format='json')
        self.assertEqual(r.status_code, 200, r.data)
        # Réservation libérée → le disponible revient au stock complet.
        self.assertEqual(reserved_quantity(self.produit), 0)
        self.assertEqual(available_quantity(self.produit), 15)
        self.assertFalse(
            self.inst.reservations.filter(active=True).exists())
        # Le stock total n'a jamais été décrémenté (pas de consommation).
        self.produit.refresh_from_db()
        self.assertEqual(self.produit.quantite_stock, 15)

    def test_close_releases_unconsumed_reservation(self):
        # Clôture SANS être passé par « Installé » → libère le reste.
        n = release_reservations(self.inst)
        self.assertEqual(n, 1)
        self.assertEqual(available_quantity(self.produit), 15)
        # Une réservation déjà consommée n'est pas relâchée.
        StockReservation.objects.filter(installation=self.inst).update(
            active=True, consomme=True)
        self.assertEqual(release_reservations(self.inst), 0)

    def test_close_via_api_after_install_keeps_consumption(self):
        url = f'/api/django/installations/chantiers/{self.inst.id}/'
        # ACHT2 — un pas à la fois : le chantier part d'« En cours ».
        Installation.objects.filter(pk=self.inst.pk).update(statut='en_cours')
        self.api.patch(url, {'statut': 'installe'}, format='json')
        self.produit.refresh_from_db()
        self.assertEqual(self.produit.quantite_stock, 9)  # consommé 6
        # Clôturer ne ré-ajoute pas le stock consommé (ACHT2 : via
        # « Réceptionné », un pas à la fois).
        self.api.patch(url, {'statut': 'receptionne'}, format='json')
        self.api.patch(url, {'statut': 'cloture'}, format='json')
        self.produit.refresh_from_db()
        self.assertEqual(self.produit.quantite_stock, 9)
        self.assertEqual(reserved_quantity(self.produit), 0)


class TestLibererUnSeulArticle(TestCase):
    """« Libérer » / « Réserver » un article d'un chantier (magasin)."""

    def setUp(self):
        from apps.roles.models import Role
        self.company = make_company('resa-lib', 'Resa Lib')
        magasin = Role.objects.create(
            company=self.company, nom='Magasin lib',
            permissions=['stock_voir', 'stock_magasin'])
        self.gerant = User.objects.create_user(
            username='lib_gerant', password='x', company=self.company, role=magasin)
        self.panneau = make_produit(self.company, 'Panneau lib', stock=20)
        self.onduleur = make_produit(self.company, 'Onduleur lib', stock=2)
        devis = make_accepted_devis_with_lines(
            self.company, [(self.panneau, 12), (self.onduleur, 1)])
        self.inst, _ = create_installation_from_devis(
            devis, self.gerant, self.company)

    def _post(self, geste, corps, user=None, pk=None, cle=None):
        url = (f'/api/django/installations/chantiers/{pk or self.inst.pk}'
               f'/promesses/{geste}/')
        entetes = {'HTTP_IDEMPOTENCY_KEY': cle} if cle else {}
        return auth(user or self.gerant).post(url, corps, format='json', **entetes)

    def _actives(self):
        return set(self.inst.reservations.filter(active=True)
                   .values_list('produit_id', flat=True))

    def _cles_de_l_echantillon(self):
        chemin = Path(__file__).parent / 'contract_samples' / 'promesses_chantier.json'
        return set(json.loads(chemin.read_text(encoding='utf-8'))['exemple'])

    def test_liberer_un_seul_article(self):
        notes = self.inst.activites.count()
        r = self._post('liberer', {'produit': self.onduleur.id, 'motif': 'urgence'})
        self.assertEqual(r.status_code, 200, r.content)
        self.assertEqual(set(r.data), self._cles_de_l_echantillon())
        self.assertEqual(r.data, {
            'installation_id': self.inst.id, 'produit_id': self.onduleur.id,
            'quantite': 1, 'promis': 0, 'disponible': 2})
        self.assertEqual(self._actives(), {self.panneau.id})
        self.assertEqual(self.inst.activites.count(), notes + 1)
        note = self.inst.activites.order_by('-id').first()
        self.assertEqual(note.user, self.gerant)
        self.assertIn('urgence', note.body)
        self.assertIn('reposée', note.body)
        # Refaire ne change rien.
        r2 = self._post('liberer', {'produit': self.onduleur.id})
        self.assertEqual(r2.status_code, 409, r2.content)
        self.assertEqual(self.inst.activites.count(), notes + 1)

    def test_reserver_le_seul_article_libere(self):
        self._post('liberer', {'produit': self.onduleur.id})
        self._post('liberer', {'produit': self.panneau.id})
        r = self._post('reserver', {'produit': self.onduleur.id})
        self.assertEqual(r.status_code, 200, r.content)
        self.assertEqual(set(r.data), self._cles_de_l_echantillon())
        self.assertEqual((r.data['quantite'], r.data['promis'], r.data['disponible']),
                         (1, 1, 1))
        self.assertEqual(self._actives(), {self.onduleur.id})
        r2 = self._post('reserver', {'produit': self.onduleur.id})
        self.assertEqual(r2.status_code, 409, r2.content)

    def test_un_recalcul_du_chantier_repose_la_promesse_liberee(self):
        self._post('liberer', {'produit': self.onduleur.id})
        seed_reservations(self.inst)
        self.assertIn(self.onduleur.id, self._actives())

    def test_droits_societe_etat_et_corps(self):
        autre = make_company('resa-lib-b', 'Resa Lib B')
        etranger = make_produit(autre, 'Produit étranger', stock=1)
        sans_droit = User.objects.create_user(
            username='lib_resp', password='x', company=self.company,
            role_legacy='normal')
        chez_b = User.objects.create_user(
            username='lib_b', password='x', company=autre, role_legacy='admin')
        corps = {'produit': self.onduleur.id}
        for geste in ('liberer', 'reserver'):
            self.assertEqual(self._post(geste, corps, user=sans_droit).status_code, 403)
            self.assertEqual(self._post(geste, corps, user=chez_b).status_code, 404)
            for mauvais in ({}, {'produit': 'x'}, {'produit': etranger.id}):
                r = self._post(geste, mauvais)
                self.assertEqual(r.status_code, 400, r.content)
                self.assertIn('produit', json.dumps(r.json()))
        Installation.objects.filter(pk=self.inst.pk).update(annule=True)
        for geste in ('liberer', 'reserver'):
            self.assertEqual(self._post(geste, corps).status_code, 409)
        self.assertEqual(self._actives(), {self.panneau.id, self.onduleur.id})

    def test_rejeu_sous_la_meme_cle(self):
        corps = {'produit': self.onduleur.id}
        for geste in ('liberer', 'reserver'):
            notes = self.inst.activites.count()
            un = self._post(geste, corps, cle=f'cle-{geste}')
            deux = self._post(geste, corps, cle=f'cle-{geste}')
            self.assertEqual((un.status_code, deux.status_code), (200, 200), deux.content)
            self.assertEqual(un.json(), deux.json())
            self.assertEqual(self.inst.activites.count(), notes + 1)
            autre = self._post(geste, {'produit': self.panneau.id}, cle=f'cle-{geste}')
            self.assertEqual(autre.status_code, 409, autre.content)

    def test_un_refus_n_est_pas_memorise(self):
        corps = {'produit': self.onduleur.id}
        refus = self._post('reserver', corps, cle='cle-refus')  # déjà couvert
        self.assertEqual(refus.status_code, 409, refus.content)
        self._post('liberer', corps)
        r = self._post('reserver', corps, cle='cle-refus')
        self.assertEqual(r.status_code, 200, r.content)


class TestLeRegistreSuitLeNumero(TestCase):
    """Le registre du dépôt dit le même état que la vie du numéro : chargé, posé, rendu."""

    NUMERO = 'HW6K-2611-0410'

    def setUp(self):
        from apps.roles.models import Role
        from apps.roles.permissions_registre import MAGASINIER_PERMISSIONS
        from apps.stock.models import EmplacementStock
        from apps.stock.services import ensure_emplacements
        from apps.installations.models import SerieEntrepot

        self.company = make_company('resa-serie', 'Resa Serie')
        role = Role.objects.create(
            company=self.company, nom='Magasinier', permissions=MAGASINIER_PERMISSIONS)
        self.magasin = User.objects.create_user(
            username='serie_magasin', password='x', company=self.company, role=role)
        self.depot = ensure_emplacements(self.company)
        self.van = EmplacementStock.objects.create(company=self.company, nom='Camionnette Karim', ordre=50)
        self.onduleur = make_produit(self.company, 'Onduleur série', stock=4)
        self.chantier = Installation.objects.create(
            company=self.company, reference='CHT-SERIE-1',
            client=Client.objects.create(company=self.company, nom='Villa Tazi'))
        self.autre = SerieEntrepot.objects.create(
            company=self.company, produit=self.onduleur, numero_serie='HW6K-AUTRE', emplacement=self.depot)
        self.serie = SerieEntrepot.objects.create(
            company=self.company, produit=self.onduleur, numero_serie=self.NUMERO, emplacement=self.depot)

    def lire(self):
        self.serie.refresh_from_db()
        return self.serie.statut, self.serie.installation_id, self.serie.emplacement_id

    def geste(self, nom, **corps):
        reponse = auth(self.magasin).post(f'/api/django/stock/gestes/{nom}/', {
            'installation': self.chantier.pk,
            'lignes': [{'produit': self.onduleur.pk, 'quantite': 1, 'numeros_serie': [self.NUMERO]}],
            **corps}, format='json')
        self.assertEqual(reponse.status_code, 201, reponse.content)
        return reponse.json()

    def charger(self):
        return self.geste('charger', destination=self.van.pk)

    def poser(self):
        from apps.installations.models import ComponentSerial, Intervention
        intervention = Intervention.objects.create(company=self.company, installation=self.chantier)
        return ComponentSerial.objects.create(
            company=self.company, intervention=intervention, produit=self.onduleur,
            numero_serie=self.NUMERO, created_by=self.magasin)

    def test_le_numero_suit_la_pose(self):
        self.charger()
        self.assertEqual(self.lire(), ('reserve', self.chantier.pk, self.van.pk))
        releve = self.poser()
        self.assertEqual(self.lire(), ('pose', self.chantier.pk, None))
        lecteur = User.objects.create_user(username='serie_lecteur', password='x', company=self.company)
        reponse = auth(lecteur).get(
            '/api/django/installations/series-entrepot/', {'produit': self.onduleur.pk})
        self.assertEqual(reponse.status_code, 200, reponse.content)
        servi = reponse.json()
        lignes = servi['results'] if isinstance(servi, dict) else servi
        self.assertIn(('pose', self.chantier.pk),
                      [(x['statut'], x['installation']) for x in lignes if x['numero_serie'] == self.NUMERO])
        releve.delete()
        self.assertEqual(self.lire(), ('reserve', self.chantier.pk, None))
        self.autre.refresh_from_db()
        self.assertEqual(self.autre.statut, 'en_stock')

    def test_rendu_puis_annulation_du_retour(self):
        self.charger()
        rendu = self.geste('rendre', source=self.van.pk, destination=self.depot.pk)
        self.assertEqual(self.lire(), ('en_stock', None, self.depot.pk))
        reponse = auth(self.magasin).post(f"/api/django/stock/gestes/{rendu['id']}/annuler/", {}, format='json')
        self.assertEqual(reponse.status_code, 201, reponse.content)
        self.assertEqual(self.lire()[2], self.van.pk)

    def test_la_serie_saisie_en_lot_est_posee(self):
        from apps.installations.services import enregistrer_series_lot
        resultats = enregistrer_series_lot(
            self.chantier, [{'produit': self.onduleur.pk, 'numero_serie': self.NUMERO}], user=self.magasin)
        self.assertEqual(resultats[0]['statut'], 'cree', resultats)
        self.assertEqual(self.lire(), ('pose', self.chantier.pk, None))

    def responsable(self):
        return User.objects.create_user(
            username='serie_resp', password='x', company=self.company, role_legacy='responsable')

    def test_reserver_et_sortir_passent_par_l_ecrivain(self):
        from unittest import mock
        from apps.installations import series_du_depot
        api = auth(self.responsable())
        url = f'/api/django/installations/series-entrepot/{self.serie.pk}'
        for geste, corps, attendu in (
                ('reserver', {'installation': self.chantier.pk}, ('reserve', self.chantier.pk)),
                ('sortir', {}, ('sorti', self.chantier.pk))):
            ecrivain = getattr(series_du_depot, geste, None)
            with mock.patch.object(series_du_depot, geste, wraps=ecrivain, create=True) as appel:
                reponse = api.post(f'{url}/{geste}/', corps, format='json')
            self.assertEqual(reponse.status_code, 200, reponse.content)
            appel.assert_called_once()
            self.assertEqual((reponse.json()['statut'], reponse.json()['installation']), attendu)
            self.assertEqual(self.lire()[:2], attendu)

    def test_annuler_un_chargement_rend_la_promesse(self):
        promis = Installation.objects.create(
            company=self.company, reference='CHT-SERIE-2', client=self.chantier.client)
        self.serie.statut, self.serie.installation = 'reserve', promis
        self.serie.save()
        charge = self.charger()
        reponse = auth(self.magasin).post(f"/api/django/stock/gestes/{charge['id']}/annuler/", {}, format='json')
        self.assertEqual(reponse.status_code, 201, reponse.content)
        self.assertEqual(self.lire(), ('reserve', promis.pk, self.depot.pk))

    def test_annuler_un_chargement_d_un_numero_libre(self):
        charge = self.charger()
        reponse = auth(self.magasin).post(f"/api/django/stock/gestes/{charge['id']}/annuler/", {}, format='json')
        self.assertEqual(reponse.status_code, 201, reponse.content)
        self.assertEqual(self.lire(), ('en_stock', None, self.depot.pk))

    def test_l_intervention_annulee_defait_la_pose_puis_relevee_la_refait(self):
        from apps.installations.annulation_intervention import annuler_intervention_motivee
        from apps.installations.services import _relever_interventions
        releve = self.poser()
        annuler_intervention_motivee(releve.intervention, self.magasin, 'erreur de chantier')
        self.assertEqual(self.lire(), ('reserve', self.chantier.pk, None))
        _relever_interventions(self.chantier.interventions.all(), self.magasin, 'test')
        self.assertEqual(self.lire(), ('pose', self.chantier.pk, None))

    def test_le_numero_corrige_sur_le_releve_n_est_plus_pose(self):
        releve = self.poser()
        releve.numero_serie = 'HW6K-AUTRE'
        releve.save()
        self.assertEqual(self.lire(), ('reserve', self.chantier.pk, None))
        self.autre.refresh_from_db()
        self.assertEqual(self.autre.statut, 'pose')

    INCONNU = 'HW6K-INCONNU'

    def rangee(self, numero=INCONNU):
        from apps.installations.models import SerieEntrepot
        lignes = SerieEntrepot.objects.filter(company=self.company, produit=self.onduleur, numero_serie=numero)
        return list(lignes.values_list('statut', 'installation_id', 'emplacement_id'))

    def envoyer(self, nom, numero=INCONNU, **corps):
        return auth(self.magasin).post(f'/api/django/stock/gestes/{nom}/', {
            'installation': self.chantier.pk,
            'lignes': [{'produit': self.onduleur.pk, 'quantite': 1, 'numeros_serie': [numero]}],
            **corps}, format='json')

    def test_charger_inscrit_un_numero_inconnu_une_seule_fois(self):
        self.assertEqual(self.envoyer('charger', destination=self.van.pk).status_code, 201)
        second = self.envoyer('charger', destination=self.van.pk)
        self.assertEqual(second.status_code, 409, second.content)
        self.assertEqual(self.rangee(), [('reserve', self.chantier.pk, self.van.pk)])

    def test_un_geste_ne_cite_pas_plus_de_numeros_que_sa_quantite_ni_deux_fois_le_meme(self):
        def ligne(quantite, *numeros):
            return {'produit': self.onduleur.pk, 'quantite': quantite, 'numeros_serie': list(numeros)}

        for lignes in ([ligne(1, 'SN-A', 'SN-B')], [ligne(2, 'SN-A', 'SN-A')], [ligne(1, 'SN-A'), ligne(1, 'SN-A')]):
            with self.subTest(lignes=lignes):
                reponse = self.envoyer('charger', destination=self.van.pk, lignes=lignes)
                self.assertEqual(reponse.status_code, 400, reponse.content)
                self.assertIn('numeros_serie', reponse.json())

    def test_rendre_inscrit_un_numero_inconnu(self):
        self.charger()
        reponse = self.envoyer('rendre', source=self.van.pk, destination=self.depot.pk)
        self.assertEqual(reponse.status_code, 201, reponse.content)
        self.assertEqual(self.rangee(), [('en_stock', None, self.depot.pk)])

    def test_sortir_inscrit_un_numero_inconnu_et_met_a_jour_un_connu(self):
        for numero in (self.INCONNU, self.NUMERO):
            reponse = self.envoyer('sortir', numero, source=self.depot.pk)
            self.assertEqual(reponse.status_code, 201, reponse.content)
            self.assertEqual(self.rangee(numero), [('sorti', self.chantier.pk, self.depot.pk)])
        frise = auth(self.magasin).get('/api/django/stock/series/frise/', {'numero': self.INCONNU}).json()
        self.assertEqual((frise['appareil']['etat'], frise['appareil']['chantier']['nom']), ('sorti', 'Villa Tazi'))
        self.assertEqual(frise['appareil']['frise'][-1]['etape'], 'sorti')

    def test_pose_ailleurs_ou_reparti_chez_le_fournisseur_est_refuse(self):
        ailleurs = Installation.objects.create(
            company=self.company, reference='CHT-SERIE-3', client=self.chantier.client)
        self.chantier, ici = ailleurs, self.chantier
        self.poser()                     # posé sur CHT-SERIE-3
        self.chantier = ici
        self.autre.statut = 'retourne'
        self.autre.save()
        gestes = (('charger', {'destination': self.van.pk}), ('sortir', {'source': self.depot.pk}),
                  ('rendre', {'source': self.van.pk, 'destination': self.depot.pk}))
        self.charger_sans_numero()
        for numero, attendu in ((self.NUMERO, 'CHT-SERIE-3'), ('HW6K-AUTRE', 'fournisseur')):
            avant = self.rangee(numero)
            for nom, corps in gestes:
                with self.subTest(nom=nom, numero=numero):
                    reponse = self.envoyer(nom, numero, **corps)
                    self.assertEqual(reponse.status_code, 409, reponse.content)
                    self.assertIn(attendu, reponse.json()['detail'])
                    self.assertIn(numero, reponse.json()['detail'])
                    self.assertEqual(self.rangee(numero), avant)

    def test_un_numero_releve_ailleurs_sans_etre_au_registre_est_refuse(self):
        ailleurs = Installation.objects.create(
            company=self.company, reference='CHT-SERIE-4', client=self.chantier.client)
        self.chantier, ici = ailleurs, self.chantier
        self.NUMERO = self.INCONNU
        self.poser()
        self.chantier = ici
        reponse = self.envoyer('charger', destination=self.van.pk)
        self.assertEqual(reponse.status_code, 409, reponse.content)
        self.assertIn('CHT-SERIE-4', reponse.json()['detail'])
        self.assertEqual(self.rangee(), [])

    def charger_sans_numero(self):
        reponse = auth(self.magasin).post('/api/django/stock/gestes/charger/', {
            'installation': self.chantier.pk, 'destination': self.van.pk,
            'lignes': [{'produit': self.onduleur.pk, 'quantite': 2}]}, format='json')
        self.assertEqual(reponse.status_code, 201, reponse.content)

    def annuler(self, chemin):
        reponse = auth(self.magasin).post(f'/api/django/stock/{chemin}/annuler/', {}, format='json')
        self.assertEqual(reponse.status_code, 201, reponse.content)

    def test_annuler_le_chargement_qui_l_a_inscrit_le_garde_au_depot(self):
        charge = self.envoyer('charger', destination=self.van.pk).json()
        self.annuler(f"gestes/{charge['id']}")
        self.assertEqual(self.rangee(), [('en_stock', None, self.depot.pk)])

    def test_annuler_le_retour_qui_l_a_inscrit_le_garde_au_depot(self):
        self.charger_sans_numero()
        rendu = self.envoyer('rendre', source=self.van.pk, destination=self.depot.pk).json()
        self.annuler(f"gestes/{rendu['id']}")
        self.assertEqual(self.rangee(), [('en_stock', None, self.depot.pk)])

    def refuser_l_annulation(self, geste):
        avant = self.rangee(self.NUMERO)
        reponse = auth(self.magasin).post(f"/api/django/stock/gestes/{geste['id']}/annuler/", {}, format='json')
        self.assertEqual(reponse.status_code, 409, reponse.content)
        self.assertIn(self.NUMERO, reponse.json()['detail'])
        self.assertEqual(self.rangee(self.NUMERO), avant)

    def autre_chantier(self):
        return Installation.objects.create(
            company=self.company, reference='CHT-SERIE-B', client=self.chantier.client)

    def test_annuler_le_chargement_d_un_numero_pose_depuis_est_refuse(self):
        charge = self.charger()
        self.poser()
        self.refuser_l_annulation(charge)

    def test_annuler_un_geste_apres_un_rechargement_pour_un_autre_est_refuse(self):
        charge = self.charger()
        rendu = self.geste('rendre', source=self.van.pk, destination=self.depot.pk)
        self.geste('charger', destination=self.van.pk, installation=self.autre_chantier().pk)
        self.refuser_l_annulation(charge)
        self.refuser_l_annulation(rendu)

    def test_annuler_le_premier_de_deux_chargements_identiques_est_refuse(self):
        charge = self.charger()
        self.geste('rendre', source=self.van.pk, destination=self.depot.pk)
        self.charger()
        self.refuser_l_annulation(charge)

    def test_annuler_le_retour_rend_la_promesse_qu_il_portait(self):
        promis = self.autre_chantier()
        self.charger_sans_numero()
        self.serie.statut, self.serie.installation = 'reserve', promis
        self.serie.save()
        rendu = self.geste('rendre', source=self.van.pk, destination=self.depot.pk)
        self.annuler(f"gestes/{rendu['id']}")
        self.assertEqual(self.lire(), ('reserve', promis.pk, self.van.pk))

    def test_un_numero_pose_ne_se_recharge_pas_meme_pour_son_chantier(self):
        self.poser()
        for chantier in (self.autre_chantier(), self.chantier):
            with self.subTest(chantier=chantier.reference):
                reponse = self.envoyer('charger', self.NUMERO, destination=self.van.pk, installation=chantier.pk)
                self.assertEqual(reponse.status_code, 409, reponse.content)
                self.assertIn('CHT-SERIE-1', reponse.json()['detail'])
                self.assertEqual(self.lire(), ('pose', self.chantier.pk, None))

    def test_annuler_la_sortie_rend_chaque_numero_a_son_etat(self):
        promis = Installation.objects.create(
            company=self.company, reference='CHT-SERIE-5', client=self.chantier.client)
        self.serie.statut, self.serie.installation = 'reserve', promis
        self.serie.save()
        for numero in (self.INCONNU, self.NUMERO):
            sortie = self.envoyer('sortir', numero, source=self.depot.pk).json()
            self.annuler(f"mouvements/{sortie['mouvements'][0]['id']}")
        self.assertEqual(self.rangee(), [('en_stock', None, self.depot.pk)])
        self.assertEqual(self.rangee(self.NUMERO), [('reserve', promis.pk, self.depot.pk)])
        journal = auth(self.magasin).get('/api/django/stock/journal/')
        self.assertEqual(journal.status_code, 200, journal.content)
        soldes = [s for ligne in journal.json()['results'] for a in ligne['articles'] for s in a['soldes']]
        self.assertTrue(soldes)
        self.assertEqual({tuple(sorted(s)) for s in soldes} - {('emplacement_id', 'nom', 'quantite')}, set())


class TestUnNumeroNePartQuUneFois(TransactionTestCase):
    """Le même numéro ne se charge, ne se rend ni ne sort deux fois, même à la même seconde."""

    NUMERO = TestLeRegistreSuitLeNumero.NUMERO
    setUp, envoyer = TestLeRegistreSuitLeNumero.setUp, TestLeRegistreSuitLeNumero.envoyer
    rangee, geste = TestLeRegistreSuitLeNumero.rangee, TestLeRegistreSuitLeNumero.geste

    def a_la_fois(self, nom, **corps):
        depart, statuts = threading.Barrier(2), []

        def envoyer():
            try:
                depart.wait(30)
                statuts.append(self.envoyer(nom, self.NUMERO, **corps).status_code)
            finally:
                connection.close()

        fils = [threading.Thread(target=envoyer) for _ in range(2)]
        for fil in fils:
            fil.start()
        for fil in fils:
            fil.join(60)
        return sorted(statuts)

    def test_deux_gestes_simultanes_un_seul_passe(self):
        self.assertEqual(self.a_la_fois('charger', destination=self.van.pk), [201, 409])
        self.assertEqual(self.a_la_fois('rendre', source=self.van.pk), [201, 409])
        self.assertEqual(self.a_la_fois('sortir'), [201, 409])

    def test_un_numero_rendu_sans_etre_cite_se_recharge_et_se_rend(self):
        self.geste('charger', destination=self.van.pk)
        sans_numero = [{'produit': self.onduleur.pk, 'quantite': 1}]
        self.geste('rendre', source=self.van.pk, lignes=sans_numero)
        self.geste('charger', destination=self.van.pk)
        self.geste('rendre', source=self.van.pk)
        self.geste('charger', destination=self.van.pk)
        self.geste('rendre', source=self.van.pk)
