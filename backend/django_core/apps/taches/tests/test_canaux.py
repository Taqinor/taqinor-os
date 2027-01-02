"""Aucun titre de tâche d'une personne n'arrive chez une autre, canal par canal (D-TCH-1 ; reference/regles.md
« La confidentialité »).

Karim a un monde complet (celui de `test_meme_proprietaire`) dont chaque texte porte la marque « Intrus-karim » ;
il a allumé les titres de ses notifications, et fait de vrais gestes par l'API (créer, renommer, terminer,
supprimer). Un test par canal : le push du téléphone verrouillé, le récapitulatif du matin et celui de la semaine,
WhatsApp, la cloche, les exports, le journal de l'administrateur — puis TOUTES les pages de l'ERP qui répondent
sans identifiant, lues dans le routeur, ouvertes par un Administrateur et par un Directeur.

Chaque test a son témoin : la marque existe bien là où Karim, lui, doit la voir.
"""
import datetime
import json
from unittest import mock

from django.core import mail
from django.db import transaction
from django.test import TestCase, override_settings, tag
from django.urls import URLPattern, get_resolver
from django.utils import timezone
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken

from apps.adminops import impersonation_service
from apps.adminops.models import SessionImpersonation
from apps.notifications import digests
from apps.notifications.models import (
    Notification, NotificationPreference, NotificationRoutingRule, PushSubscription,
)
from apps.notifications.types_evenements import EventType
from apps.roles.models import Role
from apps.taches import balayage
from apps.taches.models.rythme import ReglagesRythme
from apps.taches.models.taches import Rappel, Tache
from apps.taches.tests import fabriques
from apps.taches.tests import test_meme_proprietaire as meme
from authentication.models import CustomUser
from core import export_registry
from testkit.time import frozen

J = datetime.date(2026, 11, 17)  # mardi, jour ouvré
MARQUE = 'Intrus-karim'
TYPES_TACHES = (EventType.TACHES_PLAN_DU_JOUR, EventType.TACHES_BILAN_SOIR, EventType.TACHES_RELANCE,
                EventType.TACHES_RAPPEL)


def a(heure, minute=0):
    return timezone.make_aware(datetime.datetime.combine(J, datetime.time(heure, minute)))


def porte(contenu):
    """Vrai si la marque de Karim est dans `contenu` (octets, texte ou objet), échappements JSON compris."""
    if isinstance(contenu, bytes):
        contenu = contenu.decode('utf-8', 'replace')
    elif not isinstance(contenu, str):
        contenu = json.dumps(contenu, ensure_ascii=False, default=str)
    return MARQUE.casefold() in contenu.casefold()


def pages_sans_identifiant(resolver=None, prefixe=''):
    """Les adresses GET de tout l'ERP qui ne demandent aucun identifiant, lues dans le routeur : une page neuve
    entre d'elle-même dans le balayage."""
    for motif in (resolver or get_resolver()).url_patterns:
        chemin = prefixe + str(motif.pattern).lstrip('^')
        if not isinstance(motif, URLPattern):
            yield from pages_sans_identifiant(motif, chemin)
            continue
        chemin = chemin.replace('\\Z', '').rstrip('$').replace('\\.', '.')
        actions = getattr(motif.callback, 'actions', None)
        classe = getattr(motif.callback, 'cls', None) or getattr(motif.callback, 'view_class', None)
        sert_get = 'get' in actions if actions else classe is None or hasattr(classe, 'get')
        # `/api/v1/` sert les mêmes vues que `/api/django/`.
        if sert_get and not chemin.startswith('api/v1/') and not any(signe in chemin for signe in '<(['):
            yield '/' + chemin


class _Canaux(TestCase):
    @classmethod
    def setUpTestData(cls):
        cls.societe = fabriques.societe('canaux')
        cls.karim = fabriques.compte(cls.societe, nom='karim')
        with frozen(a(9)):
            cls.monde = meme._marquer(meme._monde(cls.karim, J))
        ReglagesRythme.objects.filter(proprietaire=cls.karim).update(titres_notifications=True)
        cls.chefs = {nom: CustomUser.objects.create_user(
            username=f'{nom}@canaux', password=None, company=cls.societe, email=f'{nom.lower()}@exemple.ma',
            role=Role.objects.create(
                company=cls.societe, nom=nom, est_systeme=True,
                permissions=Role.objects.filter(nom=nom).values_list('permissions', flat=True).first()
                or [*cls._toutes_les_permissions()]))
            for nom in ('Administrateur', 'Directeur')}

    @staticmethod
    def _toutes_les_permissions():
        from apps.roles.permissions_registre import ADMIN_PERMISSIONS
        return ADMIN_PERMISSIONS

    def setUp(self):
        api = APIClient()
        api.force_authenticate(self.karim)
        with self.captureOnCommitCallbacks(execute=True):
            cree = api.post('/api/django/taches/taches/', {'titre': f'{MARQUE} par l’écran'}, format='json')
            self.assertEqual(cree.status_code, 201, cree.data)
            self.tache = Tache.objects.get(titre=f'{MARQUE} par l’écran')
            adresse = f'/api/django/taches/taches/{self.tache.pk}/'
            for rendu in (api.patch(adresse, {'titre': f'{MARQUE} renommée', 'lock_version': self.tache.lock_version},
                                    format='json'),
                          api.post(f'{adresse}terminer/', {}, format='json'),
                          api.delete(f'/api/django/taches/taches/{self.monde.T3.pk}/')):
                self.assertLess(rendu.status_code, 300, rendu.data)

    def sonner(self):
        """Un rappel de Karim sonne à 16 h, avec le titre (il l'a demandé)."""
        Rappel.objects.create(company=self.societe, proprietaire=self.karim, tache=self.monde.T, jour=J,
                              heure=datetime.time(16, 0))
        with frozen(a(16)), self.captureOnCommitCallbacks(execute=True):
            balayage.executer(a(16))

    def de_karim(self):
        return Notification.objects.filter(recipient=self.karim, event_type__in=TYPES_TACHES)

    def ouvrir(self, chef):
        api = APIClient(raise_request_exception=False)
        api.force_authenticate(self.chefs[chef])
        return api


@frozen(a(10))
class CanauxTests(_Canaux):
    @override_settings(VAPID_PUBLIC_KEY='pub', VAPID_PRIVATE_KEY='priv')
    def test_le_push_ne_part_que_sur_les_telephones_de_karim(self):
        for compte in (self.karim, *self.chefs.values()):
            PushSubscription.objects.create(company=self.societe, user=compte, p256dh='k', auth='a',
                                            endpoint=f'https://fcm.googleapis.com/fcm/send/{compte.pk}')
        with mock.patch('pywebpush.webpush') as push, \
                mock.patch('apps.notifications.services._vapid_private_for_push', return_value='priv'):
            self.sonner()
        partis = {appel.kwargs['subscription_info']['endpoint'].rsplit('/', 1)[1]: appel.kwargs['data']
                  for appel in push.call_args_list}
        self.assertEqual(list(partis), [str(self.karim.pk)])
        self.assertTrue(porte(json.loads(partis[str(self.karim.pk)])), 'témoin : Karim a demandé ses titres')

    def test_le_push_de_karim_ne_dit_aucun_titre_tant_qu_il_ne_l_a_pas_demande(self):
        ReglagesRythme.objects.filter(proprietaire=self.karim).update(titres_notifications=False)
        self.sonner()
        self.assertEqual(self.de_karim().count(), 1)
        self.assertFalse(porte([(n.title, n.body, n.objet) for n in self.de_karim()]))

    @override_settings(EMAIL_BACKEND='django.core.mail.backends.locmem.EmailBackend')
    def test_les_recapitulatifs_du_matin_et_de_la_semaine(self):
        self.sonner()
        self.assertTrue(porte([n.body for n in self.de_karim()]), 'témoin')
        NotificationPreference.objects.bulk_create([
            NotificationPreference(company=self.societe, user=compte, event_type=EventType.DIGEST, in_app=True,
                                   email=True, push=True) for compte in (self.karim, *self.chefs.values())])
        for compte in (self.karim, *self.chefs.values()):
            NotificationRoutingRule.objects.create(company=self.societe, event_type=EventType.DIGEST,
                                                   target_user=compte)
            Notification.objects.create(company=self.societe, recipient=compte, title='Nouveau lead',
                                        event_type=EventType.LEAD_ASSIGNED)
        # Celui de la semaine ne compte que les chantiers, devis et paiements : Karim n'en voit aucun.
        for recapitulatif, partis in ((digests.daily_digest, 3), (digests.weekly_digest, 2)):
            with self.subTest(recapitulatif.__name__), self.captureOnCommitCallbacks(execute=True):
                self.assertEqual(recapitulatif(), partis)
        recus = Notification.objects.filter(event_type=EventType.DIGEST)
        # Pas même dans le récapitulatif de Karim : il peut partir par e-mail, Tâches jamais.
        self.assertFalse(porte([(n.title, n.body, n.phrase, n.objet) for n in recus]))
        self.assertFalse(porte([(m.subject, m.body, m.to) for m in mail.outbox]))

    def test_whatsapp_n_est_prepare_que_pour_karim_et_rien_n_est_envoye(self):
        NotificationPreference.objects.bulk_create([
            NotificationPreference(company=self.societe, user=compte, event_type=type_, in_app=True, whatsapp=True)
            for compte in (self.karim, *self.chefs.values()) for type_ in TYPES_TACHES])
        with mock.patch('apps.notifications.services._whatsapp_link') as lien:
            self.sonner()
        self.assertEqual({appel.args[0].pk for appel in lien.call_args_list}, {self.karim.pk})

    def test_la_cloche_d_un_directeur_ou_d_un_administrateur(self):
        self.sonner()
        self.assertTrue(porte([n.body for n in self.de_karim()]), 'témoin')
        for chef, compte in self.chefs.items():
            with self.subTest(chef):
                self.assertFalse(Notification.objects.filter(recipient=compte, event_type__in=TYPES_TACHES).exists())
                self.assertFalse(porte(self.ouvrir(chef).get('/api/django/notifications/').json()))

    def test_les_exports_de_la_societe(self):
        fichiers, _lignes = export_registry.export_all_datasets(self.societe)
        self.assertTrue(fichiers)
        self.assertEqual([nom for nom, contenu in fichiers.items() if porte(contenu)], [])

    def test_le_journal_et_la_corbeille(self):
        from apps.audit.models import AuditLog
        from apps.trash.models import ElementSupprime
        self.sonner()
        for modele in (AuditLog, ElementSupprime):
            with self.subTest(modele.__name__):
                self.assertFalse(porte(list(modele.objects.values())))

    def test_une_session_d_assistance_n_ouvre_pas_les_taches(self):
        """Le support agit sous le nom de Karim avec l'accord de l'Administrateur, pas le sien : rien de Tâches."""
        support = CustomUser.objects.create_user(username='support', password=None, is_taqinor_support=True)
        demande = SessionImpersonation.objects.create(
            company=self.societe, utilisateur_cible=self.karim, initiee_par=support,
            motif='Dépannage', consentement_donne=True, expire_le=timezone.now() + datetime.timedelta(minutes=30))
        for assistance, attendu in ((False, 200), (True, 403)):
            jeton = (impersonation_service.emettre_jeton_impersonation(demande) if assistance
                     else str(AccessToken.for_user(self.karim)))
            api = APIClient()
            api.cookies['access_token'] = jeton
            for page in ('aujourdhui/', 'taches/', 'jetons/'):
                with self.subTest(assistance=assistance, page=page):
                    reponse = api.get(f'/api/django/taches/{page}')
                    self.assertEqual(reponse.status_code, attendu, reponse.content[:200])
                    self.assertFalse(assistance and porte(reponse.content))


@tag('slow')  # deux fois un millier de pages : une minute
class ToutesLesPagesTests(_Canaux):
    """Horloge vraie : une page de santé attend ses services, une horloge figée l'attendrait sans fin."""

    def test_aucune_page_de_l_erp_ouverte_par_un_chef_ne_porte_la_marque(self):
        self.sonner()
        pages = sorted(set(pages_sans_identifiant()))
        self.assertGreater(len(pages), 500, 'balayage vide')
        lui = APIClient()
        lui.force_authenticate(self.karim)
        self.assertTrue(porte(lui.get('/api/django/taches/aujourdhui/').json()), 'témoin')
        for chef in self.chefs:
            api, servies, fuites = self.ouvrir(chef), 0, []
            for page in pages:
                with transaction.atomic():  # une page en panne n'empoisonne pas les suivantes
                    reponse = api.get(page)
                    transaction.set_rollback(True)
                servies += reponse.status_code == 200
                contenu = b''.join(reponse.streaming_content) if reponse.streaming else reponse.content
                if porte(contenu) or porte(contenu.decode('unicode_escape', 'replace')):
                    fuites.append(page)
            with self.subTest(chef):
                self.assertGreater(servies, 200)
                self.assertEqual(fuites, [])
