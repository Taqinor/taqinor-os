"""Confirmation de la date de pose par le client (D-CHL5-3, D-CHL5-16) : la
source ``confirmation_pose.py``, les routes du bureau et la route publique du
lien de suivi, suivant ``contract_samples/chantier_confirmation_date_pose.json``.

Nouveau fichier car : modules neufs ``confirmation_pose.py`` et
``views/confirmation_pose.py``.

Run :
    python manage.py test apps.installations.tests_confirmation_pose -v2
"""
import itertools
import json
from datetime import date, time, timedelta
from decimal import Decimal
from pathlib import Path

from django.contrib.auth import get_user_model
from django.contrib.contenttypes.models import ContentType
from django.core.management import call_command
from django.test import TestCase
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken

from apps.crm.models import Client, Lead
from apps.installations import confirmation_pose
from apps.installations.models import Installation, Intervention, ReponseDatePose
from apps.installations.services import create_installation_from_devis
from apps.records.models import Activity
from apps.roles.models import Role
from apps.ventes.models import Devis

User = get_user_model()
_seq = itertools.count(1)
BASE = '/api/django/installations/chantiers/'
PUBLIC = '/api/django/public/installations/intervention/'
CONTRAT = json.loads((Path(__file__).resolve().parent / 'contract_samples'
                      / 'chantier_confirmation_date_pose.json').read_text(encoding='utf-8'))
NEUTRE = {'detail': 'Lien invalide ou expiré.'}


def _auth(user):
    api = APIClient()
    api.credentials(HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(user)}')
    return api


class ConfirmationDatePoseTests(TestCase):
    def setUp(self):
        from authentication.models import Company
        n = next(_seq)
        self.company = Company.objects.create(slug=f'conf-pose-{n}', nom=f'Conf pose {n}')
        call_command('init_roles', verbosity=0)
        self.directeur = self._user('Directeur', 'Salma', 'Idrissi')
        self.technicien = self._user('Technicien', 'Hamza', 'Alami')
        self.inst = self._chantier(self.company, self.directeur)
        self.jour_pose = date.today() + timedelta(days=3)
        self.interv = Intervention.objects.create(
            company=self.company, installation=self.inst,
            type_intervention=Intervention.Type.POSE, technicien=self.technicien,
            date_prevue=self.jour_pose, fenetre_debut=time(8, 0), fenetre_fin=time(9, 0))
        self.token = self.interv.ensure_lien_client_token()

    def _user(self, role, prenom='', nom='', company=None):
        company = company or self.company
        return User.objects.create_user(
            username=f'conf-pose-{next(_seq)}', password='x', company=company,
            first_name=prenom, last_name=nom,
            role=Role.objects.get(company=company, nom=role))

    def _chantier(self, company, auteur):
        n = next(_seq)
        client = Client.objects.create(
            company=company, nom='Bennani', prenom='Youssef',
            email=f'conf-pose-{n}@example.invalid')
        lead = Lead.objects.create(company=company, nom='Bennani', prenom='Youssef', stage='SIGNED')
        devis = Devis.objects.create(
            company=company, reference=f'DEV-CONF-{n}', client=client, lead=lead,
            statut=Devis.Statut.ACCEPTE, taux_tva=Decimal('20'), created_by=auteur)
        inst, _ = create_installation_from_devis(devis, auteur, company)
        Installation.objects.filter(pk=inst.pk).update(statut=Installation.Statut.PLANIFIE)
        inst.refresh_from_db()
        return inst

    def _url(self, inst=None):
        return f'{BASE}{(inst or self.inst).pk}/confirmation-date-pose/'

    def _repondre(self, corps, token=None):
        return APIClient().post(f'{PUBLIC}{token or self.token}/date-de-pose/', corps, format='json')

    def _suivi_public(self):
        return APIClient().get(f'{PUBLIC}{self.token}/').json()['suivi_client']['pose']['confirmation_client']

    def _taches(self):
        return Activity.objects.filter(
            company=self.company, object_id=self.inst.pk,
            content_type=ContentType.objects.get_for_model(Installation),
            summary=confirmation_pose.RESUME_TACHE)

    # ── lecture ──────────────────────────────────────────────────────────
    def test_a_confirmer_tant_que_le_client_n_a_pas_repondu(self):
        r = _auth(self.directeur).get(self._url())
        self.assertEqual(r.status_code, 200, r.content)
        self.assertEqual(set(r.json()), set(CONTRAT['exemple']))
        attendu = dict(CONTRAT['exemple_a_confirmer'], installation=self.inst.pk,
                       date=self.jour_pose.isoformat())
        self.assertEqual(r.json(), attendu)
        self.assertEqual(self._suivi_public(), {
            'etat': 'a_confirmer', 'date': self.jour_pose.isoformat(),
            'confirmee_le': None, 'canal': None, 'date_proposee': None})

    def test_rien_a_confirmer_une_fois_la_pose_commencee_ou_la_date_passee(self):
        Installation.objects.filter(pk=self.inst.pk).update(statut=Installation.Statut.EN_COURS)
        r = _auth(self.directeur).get(self._url())
        self.assertEqual(r.json(), dict(CONTRAT['exemple_sans_objet'], installation=self.inst.pk))
        self.assertIsNone(self._suivi_public())
        r = self._repondre({'reponse': 'confirmer', 'date': self.jour_pose.isoformat()})
        self.assertEqual(r.status_code, 409, r.content)
        self.assertEqual(r.json(), {'detail': confirmation_pose.MESSAGE_SANS_OBJET})
        Installation.objects.filter(pk=self.inst.pk).update(statut=Installation.Statut.PLANIFIE)
        Intervention.objects.filter(pk=self.interv.pk).update(
            date_prevue=date.today() - timedelta(days=1))
        self.inst.refresh_from_db()
        self.assertIsNone(confirmation_pose.date_a_confirmer(self.inst))
        self.assertFalse(ReponseDatePose.objects.exists())

    # ── le client répond par son lien ────────────────────────────────────
    def test_le_client_confirme_par_son_lien_et_le_rejeu_n_ecrit_rien_de_plus(self):
        corps = {'reponse': 'confirmer', 'date': self.jour_pose.isoformat()}
        r = self._repondre(corps)
        self.assertEqual(r.status_code, 200, r.content)
        conf = r.json()['confirmation_client']
        self.assertEqual(set(conf), set(CONTRAT['exemple_reponse_publique']['confirmation_client']))
        self.assertEqual((conf['etat'], conf['canal'], conf['date']),
                         ('confirmee', 'lien_client', self.jour_pose.isoformat()))
        self.assertIsNotNone(conf['confirmee_le'])
        self.assertEqual(self._repondre(corps).json()['confirmation_client'], conf)  # rejeu
        self.assertEqual(ReponseDatePose.objects.filter(installation=self.inst).count(), 1)
        self.assertEqual(self._suivi_public(), conf)
        bureau = _auth(self.directeur).get(self._url()).json()
        self.assertEqual((bureau['etat'], bureau['par'], bureau['canal']),
                         ('confirmee', 'le client', 'lien_client'))
        self.assertFalse(self._taches().exists())

    def test_autre_date_cree_une_tache_et_ne_touche_jamais_le_planning(self):
        proposee = self.jour_pose + timedelta(days=5)
        corps = {'reponse': 'autre_date', 'date': self.jour_pose.isoformat(),
                 'date_proposee': proposee.isoformat()}
        r = self._repondre(corps)
        self.assertEqual(r.status_code, 200, r.content)
        self.assertEqual(r.json()['confirmation_client'], {
            'etat': 'autre_date_proposee', 'date': self.jour_pose.isoformat(),
            'confirmee_le': None, 'canal': None, 'date_proposee': proposee.isoformat()})
        self.assertEqual(self._repondre(corps).status_code, 200)  # rejeu
        tache = self._taches().get()  # une seule tâche
        self.assertEqual(tache.assigned_to, self.directeur)  # créateur actif du chantier
        self.assertEqual(tache.due_date, date.today())
        self.assertIn(proposee.strftime('%d/%m/%Y'), tache.note)
        self.interv.refresh_from_db()
        self.inst.refresh_from_db()
        self.assertEqual(self.interv.date_prevue, self.jour_pose)  # planning inchangé
        self.assertEqual(Intervention.objects.filter(installation=self.inst).count(), 1)
        bureau = _auth(self.directeur).get(self._url()).json()
        self.assertEqual((bureau['etat'], bureau['date_proposee'], bureau['tache']),
                         ('autre_date_proposee', proposee.isoformat(), tache.pk))
        self.assertIsNone(bureau['par'])
        # Une AUTRE date proposée : la réponse suit, une tâche de plus (une par date).
        corps['date_proposee'] = (proposee + timedelta(days=1)).isoformat()
        self.assertEqual(self._repondre(corps).status_code, 200)
        self.assertEqual(self._taches().count(), 2)
        self.assertEqual(ReponseDatePose.objects.filter(installation=self.inst).count(), 1)

    def test_corps_public_borne_aucun_champ_libre(self):
        j = self.jour_pose.isoformat()
        plus_tard = (self.jour_pose + timedelta(days=5)).isoformat()
        refuses = [
            ({'reponse': 'confirmer', 'date': j, 'message': 'Bonjour'}, 'detail'),
            ({'reponse': 'peut-etre', 'date': j}, 'reponse'),
            ({'reponse': 'confirmer'}, 'date'),
            ({'reponse': 'confirmer', 'date': '23/12/2026'}, 'date'),
            ({'reponse': 'confirmer', 'date': j, 'date_proposee': plus_tard}, 'date_proposee'),
            ({'reponse': 'autre_date', 'date': j}, 'date_proposee'),
            ({'reponse': 'autre_date', 'date': j, 'date_proposee': j}, 'date_proposee'),
            ({'reponse': 'autre_date', 'date': j,
              'date_proposee': date.today().isoformat()}, 'date_proposee'),
            ({'reponse': 'autre_date', 'date': j,
              'date_proposee': (date.today() + timedelta(days=181)).isoformat()}, 'date_proposee'),
            ([1, 2], 'detail'),
        ]
        echecs = []
        for corps, champ in refuses:
            r = self._repondre(corps)
            if r.status_code != 400 or champ not in r.json():
                echecs.append((corps, r.status_code, r.content))
        self.assertEqual(echecs, [])
        self.assertFalse(ReponseDatePose.objects.exists())
        self.assertFalse(self._taches().exists())

    def test_date_lue_perimee_409_en_clair_et_rien_d_ecrit(self):
        ancienne = self.jour_pose
        nouvelle = self.jour_pose + timedelta(days=1)
        Intervention.objects.filter(pk=self.interv.pk).update(date_prevue=nouvelle)
        r = self._repondre({'reponse': 'confirmer', 'date': ancienne.isoformat()})
        self.assertEqual(r.status_code, 409, r.content)
        self.assertIn(nouvelle.strftime('%d/%m/%Y'), r.json()['detail'])
        self.assertFalse(ReponseDatePose.objects.exists())

    def test_mauvais_jeton_404_neutre_sans_rien_ecrire(self):
        corps = {'reponse': 'confirmer', 'date': self.jour_pose.isoformat()}
        r = self._repondre(corps, token='inconnu-xyz')
        self.assertEqual((r.status_code, r.json()), (404, NEUTRE))
        Installation.objects.filter(pk=self.inst.pk).update(annule=True)
        r = self._repondre(corps)
        self.assertEqual((r.status_code, r.json()), (404, NEUTRE))
        Installation.objects.filter(pk=self.inst.pk).update(annule=False)
        Intervention.objects.filter(pk=self.interv.pk).update(lien_client_token=None)
        r = self._repondre(corps)
        self.assertEqual((r.status_code, r.json()), (404, NEUTRE))
        self.assertFalse(ReponseDatePose.objects.exists())

    def test_une_reponse_ne_vaut_que_pour_sa_date(self):
        self._repondre({'reponse': 'confirmer', 'date': self.jour_pose.isoformat()})
        nouvelle = self.jour_pose + timedelta(days=2)
        Intervention.objects.filter(pk=self.interv.pk).update(date_prevue=nouvelle)
        bureau = _auth(self.directeur).get(self._url()).json()
        self.assertEqual((bureau['etat'], bureau['date'], bureau['confirmee_le']),
                         ('a_confirmer', nouvelle.isoformat(), None))
        self.assertEqual(ReponseDatePose.objects.count(), 1)  # rien d'effacé

    # ── le bureau coche une confirmation reçue par téléphone ─────────────
    def test_le_bureau_coche_la_confirmation_par_telephone(self):
        api = _auth(self.directeur)
        r = api.post(self._url(), {'date': self.jour_pose.isoformat()}, format='json')
        self.assertEqual(r.status_code, 200, r.content)
        corps = r.json()
        self.assertEqual(set(corps), set(CONTRAT['exemple']))
        self.assertEqual((corps['etat'], corps['canal'], corps['par'], corps['peut_confirmer']),
                         ('confirmee', 'telephone', 'Salma Idrissi', True))
        r = api.post(self._url(), {'date': self.jour_pose.isoformat()}, format='json')
        self.assertEqual(r.status_code, 200, r.content)  # recocher : même état
        self.assertEqual(ReponseDatePose.objects.count(), 1)
        self.assertEqual(self._suivi_public()['etat'], 'confirmee')

    def test_cocher_une_date_qui_n_est_plus_la_date_de_pose_409(self):
        api = _auth(self.directeur)
        hier = (self.jour_pose - timedelta(days=1)).isoformat()
        r = api.post(self._url(), {'date': hier}, format='json')
        self.assertEqual(r.status_code, 409, r.content)
        self.assertIn(self.jour_pose.strftime('%d/%m/%Y'), str(r.json()))
        r = api.post(self._url(), {}, format='json')
        self.assertEqual(r.status_code, 400, r.content)
        self.assertIn('date', r.json())
        self.assertFalse(ReponseDatePose.objects.exists())

    def test_le_technicien_ne_coche_pas_403(self):
        r = _auth(self.technicien).post(
            self._url(), {'date': self.jour_pose.isoformat()}, format='json')
        self.assertEqual(r.status_code, 403, r.content)
        self.assertFalse(ReponseDatePose.objects.exists())

    def test_le_lecteur_de_l_etat_ne_lit_pas_403(self):
        commercial = self._user('Commercial', 'Nadia', 'Tazi')
        api = _auth(commercial)
        self.assertEqual(api.get(self._url()).status_code, 403)
        self.assertEqual(api.get(f'{BASE}confirmations-date-pose/').status_code, 403)

    def test_chantier_d_une_autre_societe_404(self):
        from authentication.models import Company
        autre = Company.objects.create(slug=f'conf-pose-x-{next(_seq)}', nom='Autre')
        call_command('init_roles', verbosity=0)
        etranger = self._chantier(autre, self._user('Directeur', company=autre))
        api = _auth(self.directeur)
        self.assertEqual(api.get(self._url(etranger)).status_code, 404)
        r = api.post(self._url(etranger), {'date': self.jour_pose.isoformat()}, format='json')
        self.assertEqual(r.status_code, 404, r.content)
        self.assertFalse(ReponseDatePose.objects.exists())

    # ── en lot (planning, listes) ────────────────────────────────────────
    def test_lot_une_ligne_par_chantier_a_confirmer_les_sans_objet_ecartes(self):
        sans_date = self._chantier(self.company, self.directeur)  # aucune date de pose
        Installation.objects.filter(pk=sans_date.pk).update(date_pose_prevue=None)
        self._repondre({'reponse': 'confirmer', 'date': self.jour_pose.isoformat()})
        r = _auth(self.directeur).get(f'{BASE}confirmations-date-pose/')
        self.assertEqual(r.status_code, 200, r.content)
        lignes = r.json()['confirmations']
        self.assertEqual([ligne['installation'] for ligne in lignes], [self.inst.pk])
        self.assertEqual(set(lignes[0]), set(CONTRAT['exemple_lot']['confirmations'][0]))
        self.assertEqual((lignes[0]['etat'], lignes[0]['par']), ('confirmee', 'le client'))
        seule = _auth(self.directeur).get(self._url()).json()
        self.assertEqual(lignes[0], seule)  # même source, même valeur
