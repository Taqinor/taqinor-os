"""G5 — commentaires, activités et notifications de ``records`` : aucun
montant écrit n'est lu sans le droit. Sans base."""
from types import SimpleNamespace
from unittest import mock

from django.contrib.contenttypes.models import ContentType
from django.test import SimpleTestCase

from core import texte_libre as T
from core.conflit_etat import ConflitEtat

from . import services, views
from .models import Activity, Comment
from .serializers import (
    ActivitySerializer, ChatterActivitySerializer, CommentSerializer)

TEXTE = 'retenue de 900 DH'
MASQUE = f'retenue de {T.MENTION}'
# La devise chevauche la coupe à 200 caractères : masquer AVANT de couper.
LONG = 'x' * 185 + ' retenue de 900 DH'


def _compte(*codes, **champs):
    return SimpleNamespace(
        is_authenticated=True, is_superuser=False, role_id=1,
        role=SimpleNamespace(permissions=list(codes)), **champs)


TECH = _compte('installation_voir', username='tech', company=None)
BUREAU = _compte('ventes_voir', 'prix_vente_voir', username='bureau',
                 company=None)


def _ctx(user):
    return {'request': SimpleNamespace(user=user)}


class LectureTests(SimpleTestCase):
    def _objets(self):
        ct = ContentType(app_label='installations', model='installation')
        return (
            (CommentSerializer, Comment(content_type=ct, body=TEXTE), ('body',)),
            (ActivitySerializer, Activity(summary=TEXTE, note=TEXTE),
             ('summary', 'note')),
            (ChatterActivitySerializer,
             Activity(content_type=ct, kind='note', body=TEXTE), ('body',)),
        )

    def test_masque_sans_le_droit_entier_avec(self):
        for classe, objet, champs in self._objets():
            masque = classe(objet, context=_ctx(TECH)).data
            entier = classe(objet, context=_ctx(BUREAU)).data
            for champ in champs:
                self.assertEqual(masque[champ], MASQUE, classe.__name__)
                self.assertEqual(entier[champ], TEXTE, classe.__name__)

    def test_texte_masque_jamais_reecrit(self):
        for classe, champ in ((CommentSerializer, 'body'),
                              (ActivitySerializer, 'note')):
            ser = classe(data={champ: MASQUE}, partial=True,
                         context=_ctx(TECH))
            with self.assertRaises(ConflitEtat):
                ser.is_valid()

    def test_retouche_sans_la_mention_refusee_sur_l_original(self):
        """Mention effacée : on juge la valeur en base, rien n'est écrit."""
        ct = ContentType(app_label='installations', model='installation')
        ser = CommentSerializer(
            Comment(content_type=ct, body=TEXTE), data={'body': 'retenue de'},
            partial=True, context=_ctx(TECH))
        with self.assertRaises(ConflitEtat):
            ser.is_valid()


class NotificationTests(SimpleTestCase):
    def setUp(self):
        patch = mock.patch('apps.notifications.services.notify')
        self.notify = patch.start()
        self.addCleanup(patch.stop)

    def _corps(self):
        return {a.args[0].username: a.kwargs['body']
                for a in self.notify.call_args_list}

    def test_mention_selon_le_destinataire(self):
        comptes = {'tech': TECH, 'bureau': BUREAU}

        class Utilisateur:
            DoesNotExist = KeyError
            objects = SimpleNamespace(
                get=lambda username, company: comptes[username])

        with mock.patch('django.contrib.auth.get_user_model',
                        return_value=Utilisateur):
            views._notify_mentions(
                f'@tech @bureau {TEXTE}',
                SimpleNamespace(username='chef'), None)
        corps = self._corps()
        self.assertNotIn('900', corps['tech'])
        self.assertIn(TEXTE, corps['bureau'])

    def test_abonnes_masques_avant_la_coupe(self):
        abonnements = mock.MagicMock()
        qs = abonnements.objects.filter.return_value.select_related.return_value
        qs.filter.return_value = qs
        qs.__iter__.return_value = iter(
            [SimpleNamespace(user=u, company=None) for u in (TECH, BUREAU)])
        with mock.patch.object(services, 'Follower', abonnements), \
                mock.patch.object(services, '_company_de_la_cible',
                                  return_value=1):
            services.notify_followers(
                content_type=None, object_id=1, title=TEXTE, body=LONG,
                limite=200)
        corps = self._corps()
        self.assertNotIn('900', corps['tech'])
        self.assertEqual(corps['bureau'], LONG[:200])
        self.assertEqual([a.args[2] for a in self.notify.call_args_list],
                         [MASQUE, TEXTE])

    def test_reaffectation_et_reveil(self):
        act = SimpleNamespace(
            assigned_to=TECH, assigned_to_id=2, summary=TEXTE, company=None,
            content_type=None, content_type_id=None, object_id=None)
        TECH.id = 2
        views._notify_reassignment(act, None)
        services._notifier_reveil_activite(act)
        reaffectation, reveil = self.notify.call_args_list
        self.assertEqual(reaffectation.kwargs['body'], MASQUE)
        self.assertIn(MASQUE, reveil.args[2])
