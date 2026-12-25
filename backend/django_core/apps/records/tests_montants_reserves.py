"""Seuls les PRIX sont réservés au bureau dans `records` : un compte interne
sans le droit lit tout le texte, la mention à la place du seul montant ; son
auteur le lit et le retouche en clair. Par la route et par profil."""
from datetime import date
from types import SimpleNamespace
from unittest import mock

from django.apps import apps
from django.contrib.auth import get_user_model
from django.contrib.contenttypes.models import ContentType
from django.db import connection
from django.test import SimpleTestCase, TestCase
from django.test.utils import CaptureQueriesContext
from rest_framework.test import APIClient

from apps.roles.models import Role
from apps.roles.permissions_registre import (
    RESPONSABLE_PERMISSIONS, TECHNICIEN_PERMISSIONS)
from apps.reporting.insights import _activity_summary
from authentication.models import Company
from core import texte_libre as T

from . import services, views
from .models import Activity, Attachment, Comment
from .selectors import document_reserve_au_bureau
from .serializers import (
    ActivitySerializer, AttachmentSerializer, CommentSerializer)

User = get_user_model()
BASE = '/api/django/records'
TEXTE = 'Onduleur à refixer, retenue de 900 DH'
MASQUE = f'Onduleur à refixer, retenue de {T.MENTION}'
SANS_MONTANT = 'Code portail 4582, sonner à 9 h'
DEVIS = 'devis 45 000 DH.pdf'
DEVIS_MASQUE = f'devis {T.MENTION}.pdf'


def _compte(*codes, **champs):
    return SimpleNamespace(
        is_authenticated=True, is_superuser=False, role_id=1,
        role=SimpleNamespace(permissions=list(codes)), **champs)


TECH = _compte('installation_voir', username='tech', company=None, id=2, pk=2)
BUREAU = _compte('ventes_voir', 'prix_vente_voir', username='bureau',
                 company=None, id=3, pk=3)


class SansBaseTests(SimpleTestCase):
    def setUp(self):
        patch = mock.patch('apps.notifications.services.notify')
        self.notify = patch.start()
        self.addCleanup(patch.stop)

    def test_serialiseurs_seul_le_montant_part(self):
        cible = ContentType(app_label='sav', model='ticket')
        for texte, lu in ((TEXTE, MASQUE), (SANS_MONTANT, SANS_MONTANT)):
            cas = ((CommentSerializer, Comment(content_type=cible, body=texte),
                    ('body',)),
                   (ActivitySerializer, Activity(summary=texte, note=texte),
                    ('summary', 'note')))
            for classe, objet, champs in cas:
                tech = classe(objet, context={'request': SimpleNamespace(user=TECH)}).data
                bureau = classe(objet, context={'request': SimpleNamespace(user=BUREAU)}).data
                for champ in champs:
                    self.assertEqual(tech[champ], lu, classe.__name__)
                    self.assertEqual(bureau[champ], texte, classe.__name__)

    def test_nom_de_piece_jointe(self):
        """(nom, type, déposée par) : ce que lit le technicien, et si le
        fichier lui est refusé ; le bureau lit et reçoit tout."""
        pdf, jpg = 'application/pdf', 'image/jpeg'
        photo = 'reçu 900 DH.jpg'
        for nom, mime, auteur, lu, refuse in (
                (DEVIS, pdf, BUREAU.pk, DEVIS_MASQUE, True),
                (DEVIS, '', None, DEVIS_MASQUE, True),
                (DEVIS, pdf, TECH.pk, DEVIS, False),
                ('acompte_12000.pdf', pdf, BUREAU.pk, f'acompte {T.MENTION}.pdf', True),
                ('slot:panneaux_en_pose|acompte_12000.jpg', jpg, BUREAU.pk,
                 f'slot:panneaux_en_pose|acompte {T.MENTION}.jpg', False),
                ('acompte_12000.pdf', pdf, TECH.pk, 'acompte_12000.pdf', False),
                ('IMG_20261225_143022.pdf', pdf, BUREAU.pk, 'IMG_20261225_143022.pdf', False),
                (photo, jpg, BUREAU.pk, f'reçu {T.MENTION}.jpg', False),
                ('PV-2026-0042.pdf', pdf, BUREAU.pk, 'PV-2026-0042.pdf', False)):
            piece = Attachment(pk=7, filename=nom, mime=mime, uploaded_by_id=auteur)
            piece._state.fields_cache['uploaded_by'] = None
            for user, attendu in ((TECH, (lu, refuse)), (BUREAU, (nom, False))):
                data = AttachmentSerializer(
                    piece, context={'request': SimpleNamespace(user=user)}).data
                self.assertEqual(
                    (data['filename'], document_reserve_au_bureau(piece, user)),
                    attendu, (nom, mime, user.username))

    def test_journal_la_ligne_de_cout_est_retiree(self):
        ligne = SimpleNamespace(kind='modification', field='cout', field_label='Coût',
                                old_value='1200', new_value='1500')
        self.assertNotIn('1500', _activity_summary(ligne, TECH))
        self.assertIn('1500', _activity_summary(ligne, BUREAU))

    def test_notifications_par_destinataire(self):
        abonnements = mock.MagicMock()
        qs = abonnements.objects.filter.return_value.select_related.return_value
        qs.filter.return_value = qs
        qs.__iter__.return_value = iter(
            [SimpleNamespace(user=u, company=None) for u in (TECH, BUREAU)])
        with mock.patch.object(services, 'Follower', abonnements), \
                mock.patch.object(services, '_company_de_la_cible', return_value=1):
            services.notify_followers(
                content_type=None, object_id=1, title='chef a ajouté une note',
                body=TEXTE, limite=200)
        self.assertEqual([a.kwargs['body'] for a in self.notify.call_args_list],
                         [MASQUE, TEXTE])

    def test_reaffectation_et_reveil(self):
        act = SimpleNamespace(
            assigned_to=TECH, assigned_to_id=2, summary=TEXTE, company=None,
            content_type=None, content_type_id=None, object_id=None)
        views._notify_reassignment(act, None)
        services._notifier_reveil_activite(act)
        reaffectation, reveil = self.notify.call_args_list
        self.assertEqual(reaffectation.kwargs['body'], MASQUE)
        self.assertIn(MASQUE, reveil.args[2])


class ParLaRouteTests(TestCase):
    def setUp(self):
        self.company = Company.objects.create(slug='rec-txt', nom='Rec Txt')
        self.responsable = self._compte('Responsable', RESPONSABLE_PERMISSIONS)
        self.tech = self._compte('Technicien', TECHNICIEN_PERMISSIONS)
        client = apps.get_model('crm', 'Client').objects.create(
            company=self.company, nom='Client', created_by=self.responsable)
        Ticket = apps.get_model('sav', 'Ticket')
        self.ticket = Ticket.objects.create(
            company=self.company, reference='SAV-REC1', client=client,
            type=Ticket.Type.CORRECTIF, created_by=self.responsable,
            technicien_responsable=self.tech)
        self.cible = {'model': 'sav.ticket', 'id': self.ticket.pk}

    def _compte(self, nom, permissions):
        role = Role.objects.create(
            company=self.company, nom=nom, permissions=list(permissions))
        return User.objects.create_user(
            username=f'rec-{nom}', password='x', company=self.company, role=role)

    def _api(self, user):
        api = APIClient()
        api.force_authenticate(user)
        return api

    def _creer(self, user, route, **corps):
        r = self._api(user).post(
            f'{BASE}/{route}/', {**self.cible, **corps}, format='json')
        self.assertEqual(r.status_code, 201, r.data)
        return r.data

    def _lire(self, user, route, pk):
        r = self._api(user).get(f'{BASE}/{route}/', self.cible)
        self.assertEqual(r.status_code, 200, r.data)
        lignes = r.data['results'] if isinstance(r.data, dict) else r.data
        return next(ligne for ligne in lignes if ligne['id'] == pk)

    def _retoucher(self, user, route, pk, **corps):
        r = self._api(user).patch(f'{BASE}/{route}/{pk}/', corps, format='json')
        self.assertEqual(r.status_code, 200, r.data)
        return r.data

    def _activite(self, **corps):
        return self._creer(self.responsable, 'activities',
                           assigned_to=self.tech.pk, **corps)

    def _piece(self, nom, mime, user):
        return Attachment.objects.create(
            company=self.company, object_id=self.ticket.pk, uploaded_by=user,
            content_type=ContentType.objects.get_for_model(self.ticket),
            file_key=f'attachments/{nom}', filename=nom, mime=mime, size=3)

    def _telecharger(self, user, pk):
        with mock.patch('apps.records.views.fetch_attachment',
                        return_value=(b'pdf', None)) as lu:
            r = self._api(user).get(f'{BASE}/attachments/{pk}/download/')
        self.assertEqual(lu.called, r.status_code == 200)
        return r

    def _noms(self, user, pk):
        """Le nom de la pièce, par chacune des routes qui le rendent."""
        api = self._api(user)
        detail = api.get(f'{BASE}/attachments/{pk}/')
        toutes = api.get(f'{BASE}/attachments/all/')
        self.assertEqual((detail.status_code, toutes.status_code), (200, 200))
        return {self._lire(user, 'attachments', pk)['filename'], detail.data['filename'],
                *(p['filename'] for p in toutes.data['results'] if p['id'] == pk)}

    def test_document_reserve_refuse_au_technicien_servi_au_bureau(self):
        devis = self._piece(DEVIS, 'application/pdf', self.responsable).pk
        refus = self._telecharger(self.tech, devis)
        self.assertEqual(refus.status_code, 404)
        # Rien ne distingue ce refus d'une pièce inexistante.
        self.assertEqual(refus.data['detail'],
                         self._telecharger(self.tech, 999999999).data['detail'])
        self.assertEqual(self._noms(self.tech, devis), {DEVIS_MASQUE})
        recu = self._telecharger(self.responsable, devis)
        self.assertEqual((recu.status_code, recu.content), (200, b'pdf'))
        self.assertIn(DEVIS, recu['Content-Disposition'])
        self.assertEqual(self._noms(self.responsable, devis), {DEVIS})

    def test_qui_a_depose_le_document_le_garde(self):
        devis = self._piece(DEVIS, 'application/pdf', self.tech).pk
        recu = self._telecharger(self.tech, devis)
        self.assertEqual(recu.status_code, 200)
        self.assertIn(DEVIS, recu['Content-Disposition'])
        self.assertEqual(self._noms(self.tech, devis), {DEVIS})

    def test_photo_servie_sans_le_montant_de_son_nom(self):
        photo = self._piece('reçu 900 DH.jpg', 'image/jpeg', self.responsable).pk
        recu = self._telecharger(self.tech, photo)
        self.assertEqual(recu.status_code, 200)
        self.assertNotIn('900', recu['Content-Disposition'])
        self.assertEqual(self._noms(self.tech, photo), {f'reçu {T.MENTION}.jpg'})

    def test_liste_des_pieces_sans_requete_par_ligne(self):
        def requetes():
            with CaptureQueriesContext(connection) as lues:
                self._api(self.tech).get(f'{BASE}/attachments/', self.cible)
            return len(lues)
        self._piece(DEVIS, 'application/pdf', self.responsable)
        requetes()   # les caches chauds, la mesure ne compte que la liste
        une = requetes()
        for _ in range(4):
            self._piece(DEVIS, 'application/pdf', self.responsable)
        self.assertEqual(requetes(), une)

    def test_non_auteur_seul_le_montant_part(self):
        com = self._creer(self.responsable, 'comments', body=TEXTE)
        act = self._activite(summary=SANS_MONTANT, note=TEXTE,
                             due_date=str(date(2026, 12, 28)))
        self.assertEqual(self._lire(self.tech, 'comments', com['id'])['body'], MASQUE)
        ligne = self._lire(self.tech, 'activities', act['id'])
        self.assertEqual((ligne['summary'], ligne['note']), (SANS_MONTANT, MASQUE))
        self.assertEqual(self._lire(self.responsable, 'comments', com['id'])['body'], TEXTE)
        self.assertEqual(self._lire(self.responsable, 'activities', act['id'])['note'], TEXTE)
        r = self._api(self.tech).get(f'{BASE}/activities/ma-file/')
        self.assertEqual(r.status_code, 200, r.data)
        self.assertIn(SANS_MONTANT, str(r.data))
        self.assertNotIn('900 DH', str(r.data))

    def test_auteur_en_clair_et_modifiable(self):
        com = self._creer(self.tech, 'comments', body=TEXTE)
        self.assertEqual(com['body'], TEXTE)
        data = self._retoucher(self.tech, 'comments', com['id'], body='devis à 800 DH')
        self.assertEqual(data['body'], 'devis à 800 DH')
        self.assertNotIn('champs_ignores', data)
        self.assertEqual(self._lire(self.tech, 'comments', com['id'])['body'],
                         'devis à 800 DH')

    def test_retouche_d_un_autre_change_le_dernier_auteur(self):
        com = self._creer(self.tech, 'comments', body=SANS_MONTANT)
        self._retoucher(self.responsable, 'comments', com['id'], body=TEXTE)
        self.assertEqual(self._lire(self.tech, 'comments', com['id'])['body'], MASQUE)

    def test_champ_a_montant_ignore_le_reste_enregistre(self):
        act = self._activite(note=TEXTE)
        # Une autre saisie, puis le texte masqué renvoyé tel quel par l'écran.
        for saisie, jour in (('écrasé', 30), (MASQUE, 31)):
            data = self._retoucher(self.tech, 'activities', act['id'],
                                   note=saisie, due_date=f'2026-12-{jour}')
            self.assertEqual(data['champs_ignores'],
                             [{'champ': 'note', 'motif': T.MOTIF_RESERVE}])
            self.assertEqual(data['note'], MASQUE)
            ligne = Activity.objects.get(pk=act['id'])
            self.assertEqual((ligne.note, ligne.due_date), (TEXTE, date(2026, 12, jour)))

    def test_champ_sans_montant_s_ecrit(self):
        act = self._activite(note=SANS_MONTANT)
        data = self._retoucher(self.tech, 'activities', act['id'], note='porte changée')
        self.assertEqual(data['note'], 'porte changée')
        self.assertNotIn('champs_ignores', data)
        self.assertEqual(Activity.objects.get(pk=act['id']).note, 'porte changée')
