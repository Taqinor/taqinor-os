"""Tour 2 du Planning (G1) — une pose ne se place ni ne se déplace sur une
équipe déclarée absente : UNE garde (``garde_absence``), un test par chemin.

Chemins : création d'une intervention, PATCH d'une intervention (date, puis
équipe : c'est le déplacement du Planning et le créneau proposé accepté),
``confirmer-rdv``, replanification en masse, « planifie la pose » de
l'assistant. Refus : 409 sous ``date_prevue`` qui nomme l'équipe, la date et
le motif ; le Directeur passe outre (409 marqué, puis ligne au journal).

Run :
    powershell -File scripts/test-backend.ps1 -RestoreDb \
        -Modules "apps.installations.tests_garde_absence"
"""
import datetime
from types import SimpleNamespace
from unittest import mock

from django.contrib.auth import get_user_model
from django.test import SimpleTestCase, TestCase
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken

from authentication.models import Company
from core.exceptions import ConflitEtat

from apps.installations import garde_absence, services
from apps.installations.models import (
    Equipe, IndisponibiliteRessource, Installation, Intervention,
)

User = get_user_model()
BASE = '/api/django/installations/interventions'
OUTRE = {'HTTP_X_TAQINOR_PASSE_OUTRE': 'directeur'}


class RaisonSansBaseTests(SimpleTestCase):
    """La phrase du refus et le passe-outre, sans base."""

    JOUR = datetime.date(2026, 12, 29)
    EQUIPE = SimpleNamespace(id=4, nom='Équipe Youssef')
    ABSENCE = {'phrase': 'Équipe Youssef indisponible : véhicule au garage',
               'jusquau': datetime.date(2026, 12, 31)}

    def _raison(self, absence, type_intervention='pose', equipe=EQUIPE):
        with mock.patch.object(garde_absence, 'absence_de_l_equipe',
                               return_value=absence):
            return garde_absence.raison_pose_equipe_absente(
                object(), type_intervention, equipe, self.JOUR)

    def test_la_phrase_nomme_l_equipe_la_date_et_le_motif(self):
        self.assertEqual(
            self._raison(self.ABSENCE),
            "Pose refusée le 29/12/2026 : Équipe Youssef indisponible : "
            "véhicule au garage (jusqu'au 31/12/2026 inclus). Choisissez une "
            "autre date ou une autre équipe.")

    def test_rien_sans_absence_ni_hors_pose(self):
        self.assertIsNone(self._raison(None))
        self.assertIsNone(self._raison(self.ABSENCE, 'controle'))
        self.assertIsNone(garde_absence.absence_de_l_equipe(
            object(), None, self.JOUR))
        self.assertIsNone(garde_absence.absence_de_l_equipe(
            object(), self.EQUIPE, None))

    def test_refus_marque_pour_le_directeur_puis_geste(self):
        def garder(accorde):
            with mock.patch.object(garde_absence, 'absence_de_l_equipe',
                                   return_value=self.ABSENCE), \
                    mock.patch('core.passe_outre.accorde', return_value=accorde):
                return garde_absence.garder_pose(
                    object(), 'pose', self.EQUIPE, self.JOUR)
        with self.assertRaises(ConflitEtat) as ctx:
            garder(False)
        self.assertIn('Équipe Youssef', str(ctx.exception.detail['date_prevue'][0]))
        self.assertEqual(
            garder(True),
            'Pose placée le 29/12/2026 sur Équipe Youssef, déclarée absente '
            'ce jour-là')


class PoseSurEquipeAbsenteTests(TestCase):
    JOUR = datetime.date.today() + datetime.timedelta(days=10)
    LIBRE = datetime.date.today() + datetime.timedelta(days=20)

    def setUp(self):
        self.company, _ = Company.objects.get_or_create(
            slug='co-absence', defaults={'nom': 'Co absence'})
        self.resp = User.objects.create_user(
            username='resp-absence', password='x', company=self.company,
            role_legacy='responsable')
        self.directeur = User.objects.create_user(
            username='dir-absence', password='x', company=self.company,
            role_legacy='admin')
        self.api, self.api_dir = (self._api(self.resp), self._api(self.directeur))
        self.equipe = Equipe.objects.create(
            company=self.company, nom='Équipe Youssef')
        self.autre = Equipe.objects.create(
            company=self.company, nom='Équipe Karim')
        IndisponibiliteRessource.objects.create(
            company=self.company, equipe=self.equipe, type_indispo='autre',
            motif='véhicule au garage', date_debut=self.JOUR,
            date_fin=self.JOUR, created_by=self.resp)
        self.inst = Installation.objects.create(
            company=self.company, reference='CH-ABSENCE')
        self.pose = Intervention.objects.create(
            company=self.company, installation=self.inst,
            type_intervention='pose', created_by=self.resp,
            equipe_ref=self.equipe, date_prevue=self.LIBRE)

    def _api(self, user):
        api = APIClient()
        api.credentials(
            HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(user)}')
        return api

    def _refus(self, r, marque=False):
        self.assertEqual(r.status_code, 409, getattr(r, 'data', None))
        texte = str(r.data['date_prevue'][0])
        for attendu in ('Équipe Youssef', f'{self.JOUR:%d/%m/%Y}',
                        'véhicule au garage'):
            self.assertIn(attendu, texte)
        self.assertEqual(r.data.get('passe_outre'),
                         'directeur' if marque else None)
        self.pose.refresh_from_db()
        self.assertEqual(self.pose.date_prevue, self.LIBRE)

    def _journal(self):
        from django.apps import apps as django_apps
        AuditLog = django_apps.get_model('audit', 'AuditLog')
        return AuditLog.objects.filter(
            detail__startswith='Passe-outre du directeur',
            detail__contains='déclarée absente')

    # ── Chemin 1 : création d'une intervention ──────────────────────────────

    def test_creation_d_une_pose_refusee(self):
        corps = {'installation': self.inst.id, 'type_intervention': 'pose',
                 'equipe_ref': self.equipe.id, 'date_prevue': self.JOUR.isoformat()}
        avant = Intervention.objects.count()
        self._refus(self.api.post(f'{BASE}/', corps, format='json'))
        self.assertEqual(Intervention.objects.count(), avant)
        # Une autre équipe, ou un autre jour : accepté.
        r = self.api.post(f'{BASE}/', dict(corps, equipe_ref=self.autre.id),
                          format='json')
        self.assertEqual(r.status_code, 201, r.data)
        # Une intervention qui n'est pas une pose n'est pas concernée.
        r = self.api.post(f'{BASE}/', dict(corps, type_intervention='controle'),
                          format='json')
        self.assertEqual(r.status_code, 201, r.data)

    # ── Chemin 2 : PATCH (déplacement du Planning, créneau accepté) ─────────

    def test_patch_de_la_date_refuse_puis_directeur_passe_outre(self):
        url = f'{BASE}/{self.pose.id}/'
        corps = {'date_prevue': self.JOUR.isoformat()}
        self._refus(self.api.patch(url, corps, format='json'))
        self._refus(self.api_dir.patch(url, corps, format='json'), marque=True)
        self.assertEqual(self._journal().count(), 0)
        r = self.api_dir.patch(url, corps, format='json', **OUTRE)
        self.assertEqual(r.status_code, 200, r.data)
        self.pose.refresh_from_db()
        self.assertEqual(self.pose.date_prevue, self.JOUR)
        self.assertEqual(self._journal().count(), 1)
        # L'en-tête ne sert qu'à un Directeur.
        self.pose.date_prevue = self.LIBRE
        self.pose.save(update_fields=['date_prevue'])
        self._refus(self.api.patch(url, corps, format='json', **OUTRE))

    def test_patch_de_l_equipe_refuse(self):
        self.pose.equipe_ref = self.autre
        self.pose.date_prevue = self.JOUR
        self.pose.save(update_fields=['equipe_ref', 'date_prevue'])
        r = self.api.patch(f'{BASE}/{self.pose.id}/',
                           {'equipe_ref': self.equipe.id}, format='json')
        self.assertEqual(r.status_code, 409, r.data)
        self.assertIn('Équipe Youssef', str(r.data['date_prevue'][0]))
        self.pose.refresh_from_db()
        self.assertEqual(self.pose.equipe_ref_id, self.autre.id)
        # Un PATCH qui ne touche ni date, ni équipe, ni type ne rejoue rien.
        self.pose.equipe_ref = self.equipe
        self.pose.save(update_fields=['equipe_ref'])
        r = self.api.patch(f'{BASE}/{self.pose.id}/',
                           {'compte_rendu': 'RAS'}, format='json')
        self.assertEqual(r.status_code, 200, r.data)

    def test_absence_retiree_ne_bloque_plus(self):
        from django.utils import timezone
        IndisponibiliteRessource.objects.update(retiree_le=timezone.now())
        r = self.api.patch(f'{BASE}/{self.pose.id}/',
                           {'date_prevue': self.JOUR.isoformat()}, format='json')
        self.assertEqual(r.status_code, 200, r.data)

    # ── Chemin 3 : confirmer-rdv ────────────────────────────────────────────

    def test_confirmer_rdv_refuse_puis_directeur(self):
        url = f'{BASE}/{self.pose.id}/confirmer-rdv/'
        corps = {'confirme': True, 'date_prevue': self.JOUR.isoformat()}
        self._refus(self.api.post(url, corps, format='json'))
        r = self.api_dir.post(url, corps, format='json', **OUTRE)
        self.assertEqual(r.status_code, 200, r.data)
        self.assertEqual(self._journal().count(), 1)

    # ── Chemin 4 : replanification en masse (service unique) ────────────────

    def test_replanification_en_masse_laisse_la_pose_non_resolue(self):
        """Critique du serveur (tour 2) : une équipe absente n'annule plus tout
        le lot ; sa pose reste intacte et sort dans ``non_resolues``."""
        libre = Intervention.objects.create(
            company=self.company, installation=self.inst,
            type_intervention='pose', created_by=self.resp,
            equipe_ref=self.autre, date_prevue=self.LIBRE)
        apercu = {'jour': self.LIBRE, 'propositions': [{
            'intervention_id': self.pose.id,
            'proposition': {'date': self.JOUR.isoformat(),
                            'technicien_id': self.resp.id}}, {
            'intervention_id': libre.id,
            'proposition': {'date': self.JOUR.isoformat(),
                            'technicien_id': self.resp.id}}]}
        with mock.patch.object(services, 'previsualiser_replanification_masse',
                               return_value=apercu):
            recu = services.appliquer_replanification_masse(
                self.company, jour=self.LIBRE, motif='pluie', user=self.resp)
        self.assertEqual(recu['non_resolues'], [self.pose.id])
        self.assertEqual([d['intervention_id'] for d in recu['deplacees']],
                         [libre.id])
        self.pose.refresh_from_db()
        libre.refresh_from_db()
        self.assertEqual((self.pose.date_prevue, self.pose.technicien_id),
                         (self.LIBRE, None))
        self.assertEqual(libre.date_prevue, self.JOUR)

    # ── Chemin 5 : « planifie la pose » (assistant) ─────────────────────────

    def test_planifier_pose_refuse_sans_rien_ecrire(self):
        url = f'/api/django/installations/chantiers/{self.inst.id}/planifier-pose/'
        r = self.api.post(url, {'date_pose_prevue': self.JOUR.isoformat()},
                          format='json')
        self._refus(r)
        self.inst.refresh_from_db()
        self.assertIsNone(self.inst.date_pose_prevue)


class CreationInterventionTests(TestCase):
    """Critique du serveur (tour 2) — ``POST interventions/`` : le rôle
    Technicien ne crée pas (planifier est un geste du bureau, ACHT1529), et un
    statut refusé ne laisse plus la ligne créée."""

    setUp = PoseSurEquipeAbsenteTests.setUp
    _api = PoseSurEquipeAbsenteTests._api

    def _corps(self, **plus):
        return dict({'installation': self.inst.id, 'type_intervention': 'pose',
                     'date_prevue': PoseSurEquipeAbsenteTests.LIBRE.isoformat()},
                    **plus)

    def test_le_technicien_ne_cree_pas_meme_avec_un_motif(self):
        from apps.roles.models import Role
        from apps.roles.permissions_registre import TECHNICIEN_PERMISSIONS
        tech = User.objects.create_user(
            username='tech-creation', password='x', company=self.company,
            role=Role.objects.create(company=self.company, nom='Technicien',
                                     permissions=list(TECHNICIEN_PERMISSIONS)))
        Installation.objects.filter(pk=self.inst.pk).update(
            technicien_responsable=tech)
        avant = Intervention.objects.count()
        r = self._api(tech).post(
            f'{BASE}/', self._corps(motif_override_acompte='VIP'), format='json')
        self.assertEqual(r.status_code, 403, r.data)
        self.assertIn('réservé au bureau', str(r.data))
        self.assertEqual(Intervention.objects.count(), avant)
        # Le bureau crée toujours.
        r = self.api.post(f'{BASE}/', self._corps(), format='json')
        self.assertEqual(r.status_code, 201, r.data)

    def test_motif_d_acompte_lu_du_bureau_seulement(self):
        from apps.installations.views import intervention_liens
        requete = SimpleNamespace(user=self.resp,
                                  data={'motif_override_acompte': ' VIP '})
        self.assertEqual(intervention_liens.motif_override_acompte(requete), 'VIP')
        with mock.patch('apps.installations.droits_intervention'
                        '.gere_les_interventions', return_value=False):
            self.assertEqual(
                intervention_liens.motif_override_acompte(requete), '')

    def test_statut_refuse_ne_laisse_aucune_ligne(self):
        avant = Intervention.objects.count()
        with mock.patch(
                'apps.installations.services.changer_statut_intervention',
                side_effect=services.TransitionRefusee(['Transition refusée.'])):
            r = self.api.post(f'{BASE}/', self._corps(statut='terminee'),
                              format='json')
        self.assertEqual(r.status_code, 409, r.data)
        self.assertEqual(Intervention.objects.count(), avant)
