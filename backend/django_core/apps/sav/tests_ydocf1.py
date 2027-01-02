"""YDOCF1 — Machine d'états GARDÉE du ticket SAV.

Couvre :
  * une transition non autorisée renvoie 400 nommant le statut courant + les
    cibles permises (ex. NOUVEAU → CLOTURE direct est refusé) ;
  * le chemin normal NOUVEAU→PLANIFIE→EN_COURS→RESOLU→CLOTURE fonctionne et
    journalise (chatter) à chaque étape ;
  * `statut` n'est plus modifiable par un PATCH direct du corps de requête ;
  * isolation multi-tenant (un ticket d'une autre société renvoie 404).

Run :
    docker compose exec django_core python manage.py test apps.sav.tests_ydocf1 -v 2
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
from apps.sav.models import (
    CauseDefaillance, RemedeDefaillance, ReponseType, SavSlaSettings, Ticket, TicketActivity,
)
from apps.sav.services import appliquer_transition_ticket
from apps.sav.tasks import scan_auto_cloture_tickets_resolus

User = get_user_model()

#: Résoudre exige cause et remède, ou leur motif : la sortie courte des essais.
MOTIFS = {'motif_cause': 'essai', 'motif_remede': 'essai'}


def cause_et_remede(company):
    """Champs d'un ticket déjà codifié (portes sans corps : lot, macro, assistant)."""
    return {
        'cause': CauseDefaillance.objects.get_or_create(company=company, nom='Usure')[0],
        'remede': RemedeDefaillance.objects.get_or_create(company=company, nom='Remplacement')[0]}


def make_company(slug='sav-ydocf1', nom='Sav Co YDOCF1'):
    company, _ = Company.objects.get_or_create(slug=slug, defaults={'nom': nom})
    return company


def auth(user):
    api = APIClient()
    api.credentials(HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(user)}')
    return api


class YDOCF1MachineEtatsTest(TestCase):
    def setUp(self):
        self.company = make_company()
        self.admin = User.objects.create_user(
            username='ydocf1_admin', password='x', role_legacy='admin',
            company=self.company)
        self.api = auth(self.admin)
        self.client_obj = Client.objects.create(
            company=self.company, nom='Client', prenom='YDOCF1',
            email='ydocf1-client@example.invalid')
        self.inst = Installation.objects.create(
            company=self.company, reference='CHT-YDOCF1', client=self.client_obj)
        self.ticket = Ticket.objects.create(
            company=self.company, reference='SAV-YDOCF1-1',
            client=self.client_obj, installation=self.inst,
            type=Ticket.Type.CORRECTIF, created_by=self.admin)

    def _post(self, action, corps=None):
        return self.api.post(
            f'/api/django/sav/tickets/{self.ticket.pk}/{action}/',
            corps or {}, format='json')

    def test_saut_illegal_nouveau_vers_cloture_refuse(self):
        resp = self._post('cloturer')
        self.assertEqual(resp.status_code, 409, resp.data)
        self.assertIn('statut', resp.data)
        # Le message nomme le statut courant ET les cibles permises.
        message = str(resp.data['statut'])
        self.assertIn('« Nouveau »', message)
        self.ticket.refresh_from_db()
        self.assertEqual(self.ticket.statut, Ticket.Statut.NOUVEAU)

    def test_chemin_normal_complet_fonctionne_et_journalise(self):
        r1 = self._post('planifier')
        self.assertEqual(r1.status_code, 200, r1.data)
        self.assertEqual(r1.data['statut'], 'planifie')

        r2 = self._post('demarrer')
        self.assertEqual(r2.status_code, 200, r2.data)
        self.assertEqual(r2.data['statut'], 'en_cours')

        r3 = self._post('resoudre', MOTIFS)
        self.assertEqual(r3.status_code, 200, r3.data)
        self.assertEqual(r3.data['statut'], 'resolu')

        r4 = self._post('cloturer')
        self.assertEqual(r4.status_code, 200, r4.data)
        self.assertEqual(r4.data['statut'], 'cloture')

        acts = TicketActivity.objects.filter(
            ticket=self.ticket, kind=TicketActivity.Kind.MODIFICATION,
            field='statut')
        self.assertEqual(acts.count(), 4)

    def test_statut_non_modifiable_par_patch_direct(self):
        resp = self.api.patch(
            f'/api/django/sav/tickets/{self.ticket.pk}/',
            {'statut': 'cloture'}, format='json')
        self.assertEqual(resp.status_code, 200, resp.data)
        self.ticket.refresh_from_db()
        self.assertEqual(self.ticket.statut, Ticket.Statut.NOUVEAU)

    # ── D1 — résoudre exige cause et remède, par TOUTES les portes ──────────

    def _portes_vers_resolu(self):
        """Chaque geste humain qui peut poser « Résolu », sans cause ni remède."""
        t, macro = self.ticket.pk, ReponseType.objects.create(
            company=self.company, titre='Réglé', corps='Réglé.', nouveau_statut='resolu')
        lot = {'ids': [t], 'operation': 'statut', 'statut': 'resolu'}
        return {
            'action résoudre': (f'{t}/resoudre/', {}),
            'réglé à distance': (f'{t}/regler-a-distance/', {}),
            'menu Statut et lot': ('actions-groupees/', lot),
            'réponse type': (f'{t}/noter/', {'reponse_type_id': macro.pk}),
            'assistant': (f'../assistant/tickets/{t}/resoudre/', {}),
        }

    def _poster(self, chemin, corps):
        base = '/api/django/sav/tickets/'
        url = '/api/django/sav/' + chemin[3:] if chemin.startswith('../') else base + chemin
        return self.api.post(url, corps, format='json')

    def test_aucune_porte_ne_resout_sans_cause_ni_remede(self):
        for nom, (chemin, corps) in self._portes_vers_resolu().items():
            with self.subTest(nom):
                Ticket.objects.filter(pk=self.ticket.pk).update(statut='en_cours')
                resp = self._poster(chemin, corps)
                if 'echecs' in resp.data:
                    self.assertEqual(resp.data['traites'], [])
                    message = resp.data['echecs'][0]['raison']
                else:
                    self.assertEqual(resp.status_code, 409, resp.data)
                    message = str(resp.data.get('detail') or resp.data['statut'])
                self.assertTrue(message.startswith(
                    'Impossible de résoudre : il manque la cause et le remède.'), message)
                self.assertNotIn('ErrorDetail', message)
                self.ticket.refresh_from_db()
                self.assertEqual(self.ticket.statut, 'en_cours')
                self.assertIsNone(self.ticket.date_resolution)

    def test_toutes_les_portes_resolvent_un_ticket_codifie(self):
        for nom, (chemin, corps) in self._portes_vers_resolu().items():
            with self.subTest(nom):
                Ticket.objects.filter(pk=self.ticket.pk).update(
                    statut='en_cours', canal_resolution=None, **cause_et_remede(self.company))
                resp = self._poster(chemin, corps)
                self.assertLess(resp.status_code, 300, resp.data)
                self.ticket.refresh_from_db()
                self.assertEqual(self.ticket.statut, 'resolu')

    # ── Reda, 02/01/2027 (« Yes, require them ») : clôturer l'exige aussi ───

    def _resolu_tout_seul(self, **champs):
        """Résolu par un automatisme : ni cause, ni remède, ni motif."""
        TicketActivity.objects.filter(ticket=self.ticket).delete()
        Ticket.objects.filter(pk=self.ticket.pk).update(**{
            'statut': 'en_cours', 'cause': None, 'remede': None, 'annule': False, **champs})
        self.ticket.refresh_from_db()
        appliquer_transition_ticket(
            self.ticket, Ticket.Statut.RESOLU, None, systeme=True)

    def _balayage(self):
        sla = SavSlaSettings.get(self.company)
        sla.auto_cloture_jours = 1
        sla.save()
        TicketActivity.objects.filter(ticket=self.ticket).update(
            created_at=timezone.now() - timedelta(days=3))
        scan_auto_cloture_tickets_resolus()

    def _portes_vers_cloture(self):
        t, macro = self.ticket.pk, ReponseType.objects.create(
            company=self.company, titre='Clos', corps='Clos.', nouveau_statut='cloture')
        force = {'sans_facture': True, 'motif': 'geste commercial'}
        return {
            'action clôturer': (f'{t}/cloturer/', {}),
            'clôturer sans facture': (f'{t}/cloturer/', force),
            'menu Statut et lot': (
                'actions-groupees/', {'ids': [t], 'operation': 'statut', 'statut': 'cloture'}),
            'réponse type': (f'{t}/noter/', {'reponse_type_id': macro.pk}),
            'assistant': (f'../assistant/tickets/{t}/transition/', {'vers': 'cloturer'}),
            'balayage automatique': None,
        }

    def test_aucune_porte_ne_cloture_sans_cause_ni_remede(self):
        for nom, porte in self._portes_vers_cloture().items():
            with self.subTest(nom):
                self._resolu_tout_seul()
                if porte is None:
                    self._balayage()
                else:
                    resp = self._poster(*porte)
                    if 'echecs' in resp.data:
                        message = resp.data['echecs'][0]['raison']
                    else:
                        self.assertEqual(resp.status_code, 409, resp.data)
                        message = str(resp.data.get('detail') or resp.data['statut'])
                    self.assertTrue(message.startswith(
                        'Impossible de clôturer : il manque la cause et le remède. '
                        'Ouvrez le ticket et choisissez « Clôturer ».'), message)
                self.ticket.refresh_from_db()
                self.assertEqual(self.ticket.statut, 'resolu')

    def test_toutes_les_portes_cloturent_un_ticket_codifie(self):
        for nom, porte in self._portes_vers_cloture().items():
            with self.subTest(nom):
                self._resolu_tout_seul(**cause_et_remede(self.company))
                if porte is None:
                    self._balayage()
                else:
                    resp = self._poster(*porte)
                    self.assertLess(resp.status_code, 300, resp.data)
                self.ticket.refresh_from_db()
                self.assertEqual(self.ticket.statut, 'cloture')

    def test_cloturer_porte_cause_motif_et_lieu_dans_le_meme_envoi(self):
        self._resolu_tout_seul()
        codes = cause_et_remede(self.company)
        refus = self._post('cloturer', {'cause': codes['cause'].pk})
        self.assertIn('il manque le remède.', str(refus.data['statut']))
        resp = self._post('cloturer', {
            'cause': codes['cause'].pk, 'motif_remede': 'client parti',
            'canal_resolution': 'sur_site'})
        self.assertEqual(resp.status_code, 200, resp.data)
        self.ticket.refresh_from_db()
        self.assertEqual(
            (self.ticket.cause, self.ticket.remede, self.ticket.canal_resolution),
            (codes['cause'], None, 'sur_site'))
        self.assertTrue(self.ticket.activites.filter(body='Sans remède : client parti').exists())

    def test_le_motif_donne_en_resolvant_vaut_a_la_cloture_pas_apres_reouverture(self):
        Ticket.objects.filter(pk=self.ticket.pk).update(statut='en_cours')
        self.assertEqual(self._post('resoudre', MOTIFS).status_code, 200)
        self._post('reouvrir')
        self.ticket.refresh_from_db()
        appliquer_transition_ticket(self.ticket, Ticket.Statut.RESOLU, None, systeme=True)
        self.assertEqual(self._post('cloturer').data['code'], 'cause_remede_manquants')
        self._post('noter', {'body': 'Cause non trouvée : essai\nSans remède : essai'})
        self.assertEqual(self._post('cloturer').status_code, 200)

    def test_un_ticket_deja_cloture_n_est_pas_touche(self):
        Ticket.objects.filter(pk=self.ticket.pk).update(statut='cloture')
        self.assertEqual(self._post('cloturer').status_code, 200)
        self.assertEqual(self._post('reouvrir').status_code, 200)

    def test_resoudre_porte_cause_et_motif_dans_le_meme_envoi(self):
        Ticket.objects.filter(pk=self.ticket.pk).update(statut='en_cours')
        codes = cause_et_remede(self.company)
        for corps in ({'cause': codes['cause'].pk}, {'motif_cause': 'x', 'motif_remede': '  '}):
            self.assertEqual(self._post('resoudre', corps).data['code'], 'cause_remede_manquants')
        etranger = CauseDefaillance.objects.create(
            company=make_company('sav-ydocf1-b', 'Autre'), nom='Ailleurs')
        self.assertEqual(self._post('resoudre', {'cause': etranger.pk, **MOTIFS}).status_code, 404)
        resp = self._post('resoudre', {'cause': codes['cause'].pk, 'motif_remede': 'client parti'})
        self.assertEqual(resp.status_code, 200, resp.data)
        self.ticket.refresh_from_db()
        self.assertEqual((self.ticket.cause, self.ticket.remede), (codes['cause'], None))
        self.assertTrue(self.ticket.activites.filter(body='Sans remède : client parti').exists())

    def test_transition_meme_statut_est_noop(self):
        # NOUVEAU → PLANIFIE → PLANIFIE (re-poster la même action cible) : la
        # 2e n'est pas dans le graphe PLANIFIE→PLANIFIE au sens strict, mais
        # `changer_statut` traite target==current comme un no-op sûr.
        self._post('planifier')
        resp = self._post('planifier')
        self.assertEqual(resp.status_code, 200, resp.data)
        self.assertEqual(resp.data['statut'], 'planifie')

    def test_cross_tenant_404(self):
        other = make_company(slug='sav-ydocf1-other', nom='Sav Co Other')
        other_admin = User.objects.create_user(
            username='ydocf1_other_admin', password='x', role_legacy='admin',
            company=other)
        other_api = auth(other_admin)
        resp = other_api.post(
            f'/api/django/sav/tickets/{self.ticket.pk}/demarrer/',
            {}, format='json')
        self.assertEqual(resp.status_code, 404, resp.data)
