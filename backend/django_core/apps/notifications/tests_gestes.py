"""Les gestes d'une personne sur ses notifications : terminer, rouvrir, reporter."""
import datetime

from django.contrib.auth import get_user_model
from django.test import TestCase
from django.utils import timezone
from rest_framework.test import APIClient

from authentication.models import Company

from . import gestes, resume_directeur
from .models import Notification
from .selectors import _CASABLANCA
from .services import livrer_notifications_differees
from .types_evenements import EventType

BASE = '/api/django/notifications/notifications/'


class GestesTests(TestCase):
    def setUp(self):
        self.company = Company.objects.create(nom='Gestes Co')
        self.user = get_user_model().objects.create_user(
            username='gestes', password='pw', company=self.company)
        self.api = APIClient()
        self.api.force_authenticate(self.user)
        self.notif = Notification.objects.create(
            company=self.company, recipient=self.user,
            event_type=EventType.LEAD_ASSIGNED, title='Lead confié')

    def titres(self):
        data = self.api.get(f'{BASE}?vue=a_faire').data
        lignes = data['results'] if isinstance(data, dict) else data
        return [n['title'] for n in lignes]

    def test_termine_quitte_la_cloche_et_se_rouvre(self):
        url = f'{BASE}{self.notif.pk}/'
        self.assertEqual(self.api.post(f'{url}terminer/').status_code, 200)
        self.assertEqual(self.titres(), [])
        compte = self.api.get(f'{BASE}unread-count/').data
        self.assertEqual((compte['unread'], compte['a_faire']), (0, 0))
        self.api.post(f'{url}rouvrir/')
        self.assertEqual(self.titres(), ['Lead confié'])

    def test_reportee_disparait_puis_revient_a_l_heure_dite(self):
        rep = self.api.post(
            f'{BASE}{self.notif.pk}/reporter/', {'report': 'demain'},
            format='json')
        self.assertEqual(rep.status_code, 200, rep.data)
        self.assertEqual(self.titres(), [])
        retour = rep.data['retour']
        avant = retour - datetime.timedelta(minutes=1)
        livrer_notifications_differees(now=avant)
        self.assertEqual(self.titres(), [])
        livrer_notifications_differees(now=retour)
        self.assertEqual(self.titres(), ['Lead confié'])

    def test_une_ligne_du_resume_reportee_revient_aussi(self):
        # Déjà annoncée par le résumé de 7 h 30 : lue, masque levé.
        Notification.objects.filter(pk=self.notif.pk).update(
            au_resume=True, read=True)
        retour = self.api.post(
            f'{BASE}{self.notif.pk}/reporter/', {'report': 'demain'},
            format='json').data['retour']
        self.assertEqual(
            list(resume_directeur.en_attente(self.user, self.company)), [])
        livrer_notifications_differees(now=retour)
        self.assertEqual(self.titres(), ['Lead confié'])
        self.notif.refresh_from_db()
        self.assertFalse(self.notif.read)

    def test_un_report_s_annule_mais_jamais_une_retenue_de_nuit(self):
        url = f'{BASE}{self.notif.pk}/'
        self.api.post(f'{url}reporter/', {'report': 'demain'}, format='json')
        self.assertEqual(self.api.post(f'{url}rouvrir/').status_code, 200)
        self.assertEqual(self.titres(), ['Lead confié'])
        Notification.objects.update(
            programmee_pour=timezone.now() + datetime.timedelta(hours=9))
        self.assertEqual(self.api.post(f'{url}rouvrir/').status_code, 404)

    def test_les_choix_suivent_les_heures_de_la_societe(self):
        def choix(*quand):
            return [(c, q.strftime('%d %H:%M')) for c, _l, q in
                    gestes.choix_de_report(self.company, datetime.datetime(
                        *quand, tzinfo=_CASABLANCA))]
        # Mardi 2 mars 2027, le matin ; puis le soir ; puis vendredi après-midi.
        self.assertEqual(choix(2027, 3, 2, 9, 10), [
            ('plus_tard', '02 14:00'), ('demain', '03 08:30'),
            ('semaine', '08 08:30')])
        self.assertEqual(
            [c for c, _q in choix(2027, 3, 2, 18, 30)], ['demain', 'semaine'])
        self.assertEqual(choix(2027, 3, 5, 14, 20)[0], ('plus_tard', '05 17:00'))

    def test_jamais_la_ligne_d_un_autre(self):
        autre = get_user_model().objects.create_user(
            username='gestes2', password='pw', company=self.company)
        self.api.force_authenticate(autre)
        for geste in ('terminer', 'rouvrir', 'reporter'):
            rep = self.api.post(
                f'{BASE}{self.notif.pk}/{geste}/', {'report': 'demain'},
                format='json')
            self.assertEqual(rep.status_code, 404, geste)
