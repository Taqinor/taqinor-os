"""YSERV2 — Handoff ticket SAV <-> intervention.

Couvre :
  * un clic crée l'intervention liée (chantier du ticket, technicien) et
    planifie le ticket (NOUVEAU -> PLANIFIE) ;
  * refus propre (400) si le ticket n'a pas de chantier lié ;
  * terminer l'intervention avance le ticket vers RESOLU avec trace, sans
    jamais reculer un statut déjà clos ;
  * clôturer un ticket à intervention ouverte est refusé (400) ;
  * ré-émission du signal = aucun double effet (idempotent).

Run :
    docker compose exec django_core python manage.py test apps.sav.tests_yserv2 -v 2
"""
from django.contrib.auth import get_user_model
from django.test import TestCase
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken

from authentication.models import Company
from apps.crm.models import Client
from apps.installations.models import (
    FicheInterventionChamp, FicheInterventionReleve, FicheInterventionTemplate,
    FicheInterventionValeur, Installation, Intervention, Reserve,
)
from apps.sav.models import CauseDefaillance, RemedeDefaillance, Ticket, TicketActivity
from apps.sav.tests_ydocf1 import cause_et_remede

User = get_user_model()


def make_company(slug='sav-yserv2', nom='Sav Co YSERV2'):
    company, _ = Company.objects.get_or_create(slug=slug, defaults={'nom': nom})
    return company


def auth(user):
    api = APIClient()
    api.credentials(HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(user)}')
    return api


class YSERV2HandoffTest(TestCase):
    def setUp(self):
        self.company = make_company()
        self.admin = User.objects.create_user(
            username='yserv2_admin', password='x', role_legacy='admin',
            company=self.company)
        self.client_obj = Client.objects.create(
            company=self.company, nom='Client', prenom='YSERV2',
            email='yserv2-client@example.invalid')
        self.inst = Installation.objects.create(
            company=self.company, reference='CHT-YSERV2', client=self.client_obj)

    def _ticket(self, ref='SAV-YSERV2-1', installation=None, statut=Ticket.Statut.NOUVEAU):
        return Ticket.objects.create(
            company=self.company, reference=ref, client=self.client_obj,
            installation=installation, statut=statut, created_by=self.admin,
            **cause_et_remede(self.company))

    def test_planifier_intervention_un_clic(self):
        ticket = self._ticket(installation=self.inst)
        api = auth(self.admin)
        resp = api.post(f'/api/django/sav/tickets/{ticket.pk}/planifier-intervention/')
        self.assertEqual(resp.status_code, 201, resp.data)
        interv = Intervention.objects.get(pk=resp.data['intervention_id'])
        self.assertEqual(interv.installation_id, self.inst.id)
        self.assertEqual(interv.ticket_id, ticket.id)
        ticket.refresh_from_db()
        self.assertEqual(ticket.statut, Ticket.Statut.PLANIFIE)

    def test_planifier_intervention_sans_chantier_refuse(self):
        ticket = self._ticket(installation=None)
        api = auth(self.admin)
        resp = api.post(f'/api/django/sav/tickets/{ticket.pk}/planifier-intervention/')
        self.assertEqual(resp.status_code, 409)

    def test_terminer_intervention_avance_ticket_resolu(self):
        ticket = self._ticket(installation=self.inst, statut=Ticket.Statut.EN_COURS)
        # F5 (installations) bloque désormais toute progression au-delà de
        # « À préparer » (défaut du modèle) sans confirmation « Tout est
        # chargé » — hors périmètre de ce test (handoff SAV<->intervention).
        # On démarre l'intervention à « Sur site », déjà au-delà de la garde.
        interv = Intervention.objects.create(
            company=self.company, installation=self.inst, ticket=ticket,
            type_intervention=Intervention.Type.DEPANNAGE,
            statut=Intervention.Statut.SUR_SITE, created_by=self.admin)
        api = auth(self.admin)
        resp = api.patch(f'/api/django/installations/interventions/{interv.pk}/', {
            'statut': 'terminee',
        }, format='json')
        self.assertEqual(resp.status_code, 200, resp.data)
        ticket.refresh_from_db()
        self.assertEqual(ticket.statut, Ticket.Statut.RESOLU)
        self.assertIsNotNone(ticket.date_resolution)
        notes = TicketActivity.objects.filter(
            ticket=ticket, kind=TicketActivity.Kind.NOTE)
        self.assertTrue(any('automatiquement' in (n.body or '') for n in notes))

    def test_ne_recule_jamais_un_statut_deja_clos(self):
        ticket = self._ticket(installation=self.inst, statut=Ticket.Statut.CLOTURE)
        # F5 (installations) : démarre au-delà de « À préparer » — voir
        # commentaire de test_terminer_intervention_avance_ticket_resolu.
        interv = Intervention.objects.create(
            company=self.company, installation=self.inst, ticket=ticket,
            type_intervention=Intervention.Type.DEPANNAGE,
            statut=Intervention.Statut.SUR_SITE, created_by=self.admin)
        api = auth(self.admin)
        resp = api.patch(f'/api/django/installations/interventions/{interv.pk}/', {
            'statut': 'terminee',
        }, format='json')
        self.assertEqual(resp.status_code, 200, resp.data)
        ticket.refresh_from_db()
        self.assertEqual(ticket.statut, Ticket.Statut.CLOTURE)

    def test_cloture_refusee_intervention_ouverte(self):
        # YDOCF1 — la clôture passe par l'action guardée `cloturer`.
        ticket = self._ticket(installation=self.inst, statut=Ticket.Statut.EN_COURS)
        Intervention.objects.create(
            company=self.company, installation=self.inst, ticket=ticket,
            type_intervention=Intervention.Type.DEPANNAGE, created_by=self.admin)
        api = auth(self.admin)
        resp = api.post(
            f'/api/django/sav/tickets/{ticket.pk}/cloturer/', {}, format='json')
        self.assertEqual(resp.status_code, 409)
        self.assertIn('interventions_ouvertes', resp.data)

    def test_cloture_autorisee_intervention_terminee(self):
        ticket = self._ticket(installation=self.inst, statut=Ticket.Statut.RESOLU)
        Intervention.objects.create(
            company=self.company, installation=self.inst, ticket=ticket,
            type_intervention=Intervention.Type.DEPANNAGE,
            statut=Intervention.Statut.VALIDEE, created_by=self.admin)
        api = auth(self.admin)
        resp = api.post(
            f'/api/django/sav/tickets/{ticket.pk}/cloturer/', {}, format='json')
        self.assertEqual(resp.status_code, 200, resp.data)

    def test_reemission_signal_aucun_double_effet(self):
        """Idempotence : re-déclencher intervention_completed (ex. re-save du
        même statut TERMINEE) ne produit aucune seconde note ni double
        incrément visible."""
        ticket = self._ticket(installation=self.inst, statut=Ticket.Statut.EN_COURS)
        interv = Intervention.objects.create(
            company=self.company, installation=self.inst, ticket=ticket,
            type_intervention=Intervention.Type.DEPANNAGE, created_by=self.admin)
        from core.events import intervention_completed
        intervention_completed.send(
            sender=Intervention, intervention=interv, company=self.company,
            user=self.admin)
        ticket.refresh_from_db()
        self.assertEqual(ticket.statut, Ticket.Statut.RESOLU)
        premiere_date = ticket.date_resolution
        notes_avant = TicketActivity.objects.filter(
            ticket=ticket, kind=TicketActivity.Kind.NOTE).count()
        # Deuxième émission : le ticket est déjà RESOLU (hors OPEN_STATUTS),
        # le récepteur ne doit plus rien faire.
        intervention_completed.send(
            sender=Intervention, intervention=interv, company=self.company,
            user=self.admin)
        ticket.refresh_from_db()
        self.assertEqual(ticket.date_resolution, premiere_date)
        notes_apres = TicketActivity.objects.filter(
            ticket=ticket, kind=TicketActivity.Kind.NOTE).count()
        self.assertEqual(notes_avant, notes_apres)

    def test_planifier_intervention_corps_mal_forme_400(self):
        # api-fuzz-full : un corps ``[]`` levait AttributeError (500).
        ticket = self._ticket(installation=self.inst)
        api = auth(self.admin)
        url = f'/api/django/sav/tickets/{ticket.pk}/planifier-intervention/'
        for corps in ([], {'type_intervention': 12}, {'type_intervention': 'x' * 21}):
            resp = api.post(url, corps, format='json')
            self.assertEqual(resp.status_code, 400, (corps, resp.content))
        self.assertFalse(Intervention.objects.filter(ticket=ticket).exists())


class ResolutionAutomatiqueCauseRemedeTest(TestCase):
    """Campagne L5 sav (R1) — un ticket résolu TOUT SEUL (intervention terminée, réserve
    levée) reprend la cause et le remède écrits par le technicien ; ce qui manque est
    servi dans ``a_renseigner``, en liste et sur la fiche."""
    TICKETS = '/api/django/sav/tickets/'

    def setUp(self):
        self.company = make_company('sav-r1', 'Sav Co R1')
        self.admin = User.objects.create_user(
            username='r1_admin', password='x', role_legacy='admin', company=self.company)
        client = Client.objects.create(company=self.company, nom='Client R1')
        self.inst = Installation.objects.create(
            company=self.company, reference='CHT-R1', client=client)
        self.cause = CauseDefaillance.objects.create(company=self.company, nom='Connecteur brûlé')
        self.remede = RemedeDefaillance.objects.create(company=self.company, nom='Remplacement')
        self.ticket = Ticket.objects.create(
            company=self.company, reference='SAV-R1', client=client, installation=self.inst,
            statut=Ticket.Statut.EN_COURS, created_by=self.admin)
        self.api = auth(self.admin)

    def _terminer(self, compte_rendu='', fiche=()):
        interv = Intervention.objects.create(
            company=self.company, installation=self.inst, ticket=self.ticket,
            type_intervention=Intervention.Type.DEPANNAGE, compte_rendu=compte_rendu,
            statut=Intervention.Statut.SUR_SITE, created_by=self.admin)
        if fiche:
            gabarit = FicheInterventionTemplate.objects.create(
                company=self.company, nom='Dépannage', type_intervention=interv.type_intervention)
            releve = FicheInterventionReleve.objects.create(
                company=self.company, intervention=interv, template=gabarit)
            for i, (libelle, valeur) in enumerate(fiche):
                champ = FicheInterventionChamp.objects.create(
                    company=self.company, template=gabarit, cle=f'c{i}', libelle=libelle,
                    type_champ=FicheInterventionChamp.TypeChamp.TEXTE)
                FicheInterventionValeur.objects.create(
                    company=self.company, releve=releve, champ=champ, valeur=valeur)
        resp = self.api.patch(f'/api/django/installations/interventions/{interv.pk}/',
                              {'statut': 'terminee'}, format='json')
        self.assertEqual(resp.status_code, 200, resp.data)
        self._resolu()

    def _resolu(self):
        self.ticket.refresh_from_db()
        self.assertEqual(self.ticket.statut, Ticket.Statut.RESOLU)

    def _servi(self, attendu):
        fiche = self.api.get(f'{self.TICKETS}{self.ticket.pk}/').data
        liste = self.api.get(self.TICKETS, {'statut': 'resolu', 'ouvert': 'tous'}).data
        ligne = next(t for t in liste.get('results', liste) if t['id'] == self.ticket.pk)
        self.assertEqual((fiche['a_renseigner'], ligne['a_renseigner']), (attendu, attendu))

    def _notes(self):
        return '\n'.join(TicketActivity.objects.filter(
            ticket=self.ticket, kind=TicketActivity.Kind.NOTE).values_list('body', flat=True))

    def test_reprise_depuis_le_compte_rendu(self):
        self._terminer('Arrivé à 10 h.\nCause : connecteur brûlé\nRemède : Remplacement')
        self.assertEqual((self.ticket.cause, self.ticket.remede), (self.cause, self.remede))
        self._servi([])
        resp = self.api.post(f'{self.TICKETS}{self.ticket.pk}/cloturer/', {}, format='json')
        self.assertEqual(resp.status_code, 200, resp.data)

    def test_reprise_depuis_la_fiche_a_champs(self):
        self._terminer(fiche=[('Cause de la panne', 'Connecteur brûlé'), ('Remède', '')])
        self.assertEqual((self.ticket.cause, self.ticket.remede), (self.cause, None))
        self._servi(['remede'])

    def test_motif_ecrit_au_compte_rendu_vaut_a_la_cloture(self):
        self._terminer('Cause non trouvée : panne disparue\nSans remède : rien à changer')
        self._servi([])
        resp = self.api.post(f'{self.TICKETS}{self.ticket.pk}/cloturer/', {}, format='json')
        self.assertEqual(resp.status_code, 200, resp.data)

    def test_texte_libre_jamais_interprete(self):
        self._terminer('La cause est sans doute un connecteur brûlé.\nCause : oxydation')
        self.assertIsNone(self.ticket.cause)
        self.assertIn('Cause au compte rendu : oxydation', self._notes())
        self._servi(['cause', 'remede'])

    def test_rien_au_rapport_le_ticket_le_dit_et_la_cloture_refuse(self):
        self._terminer('Réparé.')
        self._servi(['cause', 'remede'])
        url = f'{self.TICKETS}{self.ticket.pk}/'
        self.assertEqual(self.api.post(f'{url}cloturer/', {}, format='json').status_code, 409)
        resp = self.api.patch(url, {'cause': self.cause.pk, 'remede': self.remede.pk}, format='json')
        self.assertEqual((resp.status_code, resp.data['a_renseigner']), (200, []))

    def test_valeur_deja_au_ticket_jamais_remplacee(self):
        autre = CauseDefaillance.objects.create(company=self.company, nom='Usure')
        Ticket.objects.filter(pk=self.ticket.pk).update(cause=autre)
        self._terminer('Cause : Connecteur brûlé')
        self.assertEqual(self.ticket.cause, autre)

    def _lever(self, resolution):
        from apps.installations.services import lever_reserve_chantier
        reserve = Reserve.objects.create(
            company=self.company, installation=self.inst, ticket=self.ticket,
            description='Câble apparent')
        lever_reserve_chantier(reserve, self.admin, resolution=resolution)
        self._resolu()

    def test_reserve_levee_reprend_ce_qui_est_ecrit(self):
        self._lever('Cause : Connecteur brûlé\nRemède : Remplacement')
        self.assertEqual((self.ticket.cause, self.ticket.remede), (self.cause, self.remede))
        self._servi([])

    def test_reserve_levee_sans_cause_ni_remede(self):
        self._lever('Câble fixé.')
        self._servi(['cause', 'remede'])
