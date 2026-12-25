"""Tour 2 du Planning (G1) — une pose ne se place ni ne se déplace sur une
équipe déclarée absente : UNE garde (``garde_absence``), un test par chemin.

Chemins : création d'une intervention, PATCH d'une intervention (date, puis
équipe : c'est le déplacement du Planning et le créneau proposé accepté),
``confirmer-rdv``, replanification en masse, « planifie la pose » de
l'assistant, ``deplacer-pose`` (tous les jours d'une pose, ou aucun).
Refus : 409 sous ``date_prevue`` qui nomme l'équipe, la date et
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

    def test_un_motif_fini_par_un_point_n_en_a_pas_deux(self):
        """ACHT1982 — absence d'un seul jour, motif saisi avec son point."""
        raison = self._raison({'phrase': f"{self.ABSENCE['phrase']}.", 'jusquau': self.JOUR})
        self.assertIn('véhicule au garage. Choisissez', raison)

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
            'Pose placée le 29/12/2026 malgré une absence déclarée (Équipe '
            "Youssef indisponible : véhicule au garage (jusqu'au 31/12/2026 "
            'inclus))')

    def test_le_directeur_ne_lit_pas_de_conseil_contraire_a_son_passe_outre(self):
        """T12 (F3) : « Choisissez une autre date » suivi de « La pose sera
        placée ce jour-là » se contredisaient dans le même dialogue."""
        def refus(directeur, garder):
            with mock.patch.object(garde_absence, 'absence_de_l_equipe',
                                   return_value=self.ABSENCE), \
                    mock.patch('apps.installations.garde_acompte.raison',
                               return_value=None), \
                    mock.patch('core.passe_outre.accorde', return_value=False), \
                    mock.patch('core.passe_outre.est_directeur',
                               return_value=directeur), \
                    self.assertRaises(ConflitEtat) as ctx:
                garder()
            corps = ctx.exception.detail
            return str(corps['date_prevue'][0]), str(corps.get('passe_outre_effet', ''))
        for garder in (
                lambda: garde_absence.garder_pose(
                    object(), 'pose', self.EQUIPE, self.JOUR),
                lambda: garde_absence.garder_acompte_et_absence(
                    object(), object(), 'pose', self.EQUIPE, self.JOUR)):
            phrase, effet = refus(True, garder)
            self.assertTrue(phrase.endswith('inclus).'), phrase)
            self.assertIn('malgré cette absence', effet)
            phrase, effet = refus(False, garder)
            self.assertTrue(phrase.endswith(
                'Choisissez une autre date ou une autre équipe.'), phrase)
            self.assertEqual(effet, '')

    def test_une_personne_affectee_absente_refuse(self):
        """Tour 3 (G1) : l'équipe d'arrivée est présente (ou absente de la
        cible) mais la personne choisie est membre d'une équipe absente."""
        hamza = SimpleNamespace(pk=7)
        ligne = SimpleNamespace(
            equipe_id=4, equipe=self.EQUIPE, type_indispo='autre',
            motif='véhicule au garage', date_fin=self.JOUR)
        with mock.patch.object(garde_absence, 'absence_de_l_equipe',
                               return_value=None), \
                mock.patch.object(garde_absence, 'absence_d_une_personne',
                                  return_value=(hamza, ligne)), \
                mock.patch('apps.installations.nom_client.nom_personne',
                           return_value='Hamza Ouazzani'):
            raison = garde_absence.raison_pose_equipe_absente(
                object(), 'pose', None, self.JOUR, [hamza])
        self.assertEqual(
            raison,
            'Pose refusée le 29/12/2026 : Hamza Ouazzani est membre de Équipe '
            'Youssef indisponible : véhicule au garage. Choisissez une autre '
            'date ou une autre personne.')


class DossierReseauMemesMotsTests(SimpleTestCase):
    """Dossier 82-21 : la fiche (``verdict_du_dossier``) et le Planning
    (``avertissement_dossier``) disent la même chose, refus compris."""

    def test_fiche_et_planning_disent_les_memes_mots(self):
        from apps.installations.carte_chantier import (
            avertissement_dossier, verdict_du_dossier)
        for args, fiche, planning in (
                (('non_concerne',), 'à renseigner', 'dossier réseau à renseigner'),
                (('depose',), 'déposé, pas encore approuvé', 'dossier réseau non approuvé'),
                (('depose', True), 'refusé', 'dossier réseau refusé')):
            with self.subTest(args=args):
                ok, detail = verdict_du_dossier(*args)
                self.assertEqual((ok, detail), (False, fiche))
                self.assertEqual(avertissement_dossier(
                    {'dossier_ok': ok, 'dossier_detail': detail}), planning)


class DossierReseauRefusDEtapeTests(SimpleTestCase):
    """ACHT1982 (RF-9) — le refus de l'étape, la fiche et l'écran Matériel
    disent l'état du dossier 82-21 avec une seule tournure."""

    def test_une_seule_formulation(self):
        from apps.installations.carte_chantier import verdict_du_dossier
        from apps.installations.materiel_chantiers import _avertissement_dossier
        for statut, attendu in (
                ('a_deposer', 'Dossier réseau (loi 82-21) à déposer'),
                ('depose', 'Dossier réseau (loi 82-21) déposé, pas encore approuvé')):
            with self.subTest(statut=statut), mock.patch.object(
                    services, 'etat_dossier_8221', return_value=(statut, False, {})):
                ok, detail = verdict_du_dossier(statut)
                self.assertEqual(_avertissement_dossier({'pret_a_poser': {'points': [
                    {'cle': 'dossier_82_21', 'ok': ok, 'valeur': detail}]}}), attendu)
                self.assertEqual(services._gate_check_dossier(Installation(
                    regime_8221=Installation.Regime8221.ACCORD_RACCORDEMENT)), f'{attendu}.')
        with mock.patch.object(services, 'etat_dossier_8221', return_value=('approuve', False, {})):
            self.assertIsNone(services._gate_check_dossier(Installation(
                regime_8221=Installation.Regime8221.ACCORD_RACCORDEMENT)))


class RemedesDistinctsTests(SimpleTestCase):
    """Tour 3 du Planning (G4) — deux conflits de la semaine ne reçoivent
    jamais le même créneau en remède."""

    def _remede(self, pris, props):
        from apps.installations import planning_semaine
        iv = SimpleNamespace(
            id=1, statut='a_preparer', installation_id=9,
            type_intervention='pose',
            installation=SimpleNamespace(reference='CH-9'))
        with mock.patch.object(planning_semaine.selectors, 'suggerer_creneau',
                               return_value={'propositions': props}) as lu:
            remede = planning_semaine._remede(
                object(), [iv], datetime.date(2026, 12, 28), pris)
        return remede, lu

    def test_le_second_conflit_prend_la_proposition_suivante(self):
        props = [{'technicien_id': 3, 'nom': 'Karim', 'date': '2026-12-30'},
                 {'technicien_id': 5, 'nom': 'Anas', 'date': '2026-12-30'}]
        pris = set()
        premier, _ = self._remede(pris, props[:1])
        second, lu = self._remede(pris, props)
        self.assertEqual((premier['technicien_id'], second['technicien_id']), (3, 5))
        self.assertEqual(lu.call_args.kwargs['n'], 2)   # une de plus que les créneaux pris
        # Plus aucun créneau libre : aucun remède plutôt qu'un doublon.
        troisieme, _ = self._remede(pris, props)
        self.assertIsNone(troisieme)


class JoursAEcrireSansBaseTests(SimpleTestCase):
    """ACHT1935 — quels jours bougent, avant toute écriture."""

    LUNDI, MARDI = datetime.date(2099, 1, 5), datetime.date(2099, 1, 6)

    def _pose(self, pk, statut='a_preparer'):
        return Intervention(pk=pk, statut=statut, type_intervention='pose')

    def test_chaque_jour_retrouve_sa_date_le_premier_en_tete(self):
        from apps.installations.planification_pose import jours_a_ecrire
        poses = [self._pose(1), self._pose(2), self._pose(3, 'terminee')]
        self.assertEqual(
            [(p.pk, d) for p, d in jours_a_ecrire(
                poses, [(1, self.MARDI), (2, self.LUNDI)])],
            [(2, self.LUNDI), (1, self.MARDI)])

    def test_les_jalons_qui_suivent_la_pose_ou_un_refus_du_tout(self):
        from apps.installations.planification_pose import PoseRefusee, jalons_a_ecrire
        raccordement = Intervention(pk=5, statut='prete', type_intervention='raccordement')
        annulee = Intervention(pk=6, type_intervention='mise_en_service', annulee=True)
        lues = [self._pose(1), raccordement, annulee]
        self.assertEqual(jalons_a_ecrire(lues, [(5, self.MARDI)]), [(raccordement, self.MARDI)])
        for pk, code in ((1, 'jalon_introuvable'), (6, 'jalon_introuvable'),
                         (99, 'jalon_introuvable'), (5, 'jalon_en_double')):
            with self.subTest(pk=pk), self.assertRaises(PoseRefusee) as levee:
                jalons_a_ecrire(lues, [(5, self.LUNDI), (pk, self.MARDI)])
            self.assertEqual((levee.exception.statut_http, levee.exception.champ,
                              levee.exception.code), (409, 'jalons', code))

    def test_le_corps_du_contrat_est_accepte_un_jour_en_double_refuse(self):
        import json
        from pathlib import Path

        from apps.installations.views.assistant import DeplacerPoseRequete
        corps = json.loads((Path(__file__).parent / 'contract_samples'
                            / 'chantier_deplacer_pose.json').read_text('utf-8'))['corps_exemple']
        self.assertTrue(DeplacerPoseRequete(data=corps).is_valid())
        self.assertEqual(set(corps), set(DeplacerPoseRequete().fields))
        vide = DeplacerPoseRequete(data={'jours': []})
        self.assertFalse(vide.is_valid())

    def test_le_schema_dit_les_bornes_de_la_liste(self):
        """Fuzz : « jours » vide passait pour conforme au schéma publié."""
        from drf_spectacular.generators import SchemaGenerator
        schema = SchemaGenerator().get_schema(request=None, public=True)
        jours = schema['components']['schemas']['DeplacerPoseRequeteRequest']['properties']['jours']
        self.assertEqual((jours['minItems'], jours['maxItems']), (1, 60))

    def test_un_jour_oublie_refuse_le_tout_et_le_nomme(self):
        """Un collègue a ajouté un jour depuis l'ouverture du planning."""
        from apps.installations.planification_pose import PoseRefusee, jours_a_ecrire
        poses = [self._pose(1), self._pose(2), self._pose(3, 'terminee')]
        poses[1].date_prevue = self.MARDI
        with self.assertRaises(PoseRefusee) as levee:
            jours_a_ecrire(poses, [(1, self.LUNDI)])
        self.assertEqual((levee.exception.statut_http, levee.exception.code),
                         (409, 'jours_manquants'))
        self.assertIn('6 janv', str(levee.exception))

    def test_un_jour_commence_ou_inconnu_refuse_le_tout(self):
        from apps.installations.planification_pose import PoseRefusee, jours_a_ecrire
        poses = [self._pose(1), self._pose(3, 'terminee')]
        for pk, code in ((3, 'pose_commencee'), (99, 'jour_introuvable'), (1, 'jour_en_double')):
            with self.subTest(pk=pk), self.assertRaises(PoseRefusee) as levee:
                jours_a_ecrire(poses, [(1, self.LUNDI), (pk, self.MARDI)])
            self.assertEqual((levee.exception.statut_http, levee.exception.code),
                             (409, code))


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
            detail__contains='absence déclarée')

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

    # ── Tour 3 du Planning : la CIBLE est jugée ─────────────────────────────

    def _hamza(self):
        hamza = User.objects.create_user(
            username='hamza-absence', password='x', company=self.company,
            first_name='Hamza', last_name='Ouazzani', role_legacy='responsable')
        self.equipe.membres.add(hamza)
        return hamza

    def test_g1_patch_confie_a_un_membre_de_l_equipe_absente_refuse(self):
        """ROUGE AVANT (rejeu du tour 3) : pose d'une AUTRE équipe, confiée le
        jour de l'absence à Hamza, membre de l'équipe absente : 200."""
        hamza = self._hamza()
        self.pose.equipe_ref = None
        self.pose.date_prevue = self.JOUR
        self.pose.save(update_fields=['equipe_ref', 'date_prevue'])
        r = self.api.patch(f'{BASE}/{self.pose.id}/',
                           {'technicien': hamza.id}, format='json')
        self.assertEqual(r.status_code, 409, r.data)
        texte = str(r.data['date_prevue'][0])
        for attendu in ('Hamza Ouazzani', 'Équipe Youssef',
                        f'{self.JOUR:%d/%m/%Y}', 'véhicule au garage'):
            self.assertIn(attendu, texte)
        self.pose.refresh_from_db()
        self.assertIsNone(self.pose.technicien_id)

    def test_g1_absence_propre_de_la_personne_refuse(self):
        karim = User.objects.create_user(
            username='karim-absence', password='x', company=self.company,
            first_name='Karim', last_name='Alami', role_legacy='responsable')
        IndisponibiliteRessource.objects.create(
            company=self.company, technicien=karim, type_indispo='conge',
            date_debut=self.JOUR, date_fin=self.JOUR, created_by=self.resp)
        corps = {'installation': self.inst.id, 'type_intervention': 'pose',
                 'technicien': karim.id, 'date_prevue': self.JOUR.isoformat()}
        r = self.api.post(f'{BASE}/', corps, format='json')
        self.assertEqual(r.status_code, 409, r.data)
        self.assertIn('Karim Alami en congé', str(r.data['date_prevue'][0]))

    def test_g1_planifier_pose_confiee_a_un_membre_absent_refuse(self):
        """Le geste exact du rejeu : ``planifier-pose`` avec un technicien,
        pose existante d'une autre équipe ; puis pose à CRÉER."""
        hamza = self._hamza()
        self.pose.equipe_ref = self.autre
        self.pose.save(update_fields=['equipe_ref'])
        url = f'/api/django/installations/chantiers/{self.inst.id}/planifier-pose/'
        corps = {'date_pose_prevue': self.JOUR.isoformat(), 'technicien': hamza.id}
        r = self.api.post(url, corps, format='json')
        self.assertEqual(r.status_code, 409, r.data)
        self.assertIn('Équipe Youssef', str(r.data['date_prevue'][0]))
        self.pose.refresh_from_db()
        self.assertEqual((self.pose.date_prevue, self.pose.equipe_ref_id),
                         (self.LIBRE, self.autre.id))
        # Pose à créer (aucune pose ouverte) : même refus, rien de créé.
        Intervention.objects.filter(pk=self.pose.pk).delete()
        r = self.api.post(url, corps, format='json')
        self.assertEqual(r.status_code, 409, r.data)
        self.assertFalse(Intervention.objects.filter(
            installation=self.inst).exists())

    def test_g2_quitter_l_equipe_absente_n_est_jamais_refuse(self):
        """Le remède de l'écran : la pose est sur l'équipe absente, ce jour-là
        (passe-outre antérieur, ou absence saisie après) ; on change d'équipe."""
        hamza = self._hamza()
        self.pose.date_prevue = self.JOUR
        self.pose.technicien = hamza
        self.pose.save(update_fields=['date_prevue', 'technicien'])
        r = self.api.patch(f'{BASE}/{self.pose.id}/',
                           {'equipe_ref': self.autre.id}, format='json')
        self.assertEqual(r.status_code, 200, r.data)
        self.pose.refresh_from_db()
        self.assertEqual(self.pose.equipe_ref_id, self.autre.id)
        # Par « planifie la pose » : confiée à quelqu'un d'une équipe présente.
        self.pose.equipe_ref = self.equipe
        self.pose.save(update_fields=['equipe_ref'])
        karim = User.objects.create_user(
            username='karim-present', password='x', company=self.company,
            first_name='Karim', last_name='Alami', role_legacy='responsable')
        self.autre.membres.add(karim)
        r = self.api.post(
            f'/api/django/installations/chantiers/{self.inst.id}/planifier-pose/',
            {'date_pose_prevue': self.JOUR.isoformat(), 'technicien': karim.id},
            format='json')
        self.assertEqual(r.status_code, 200, r.data)
        self.pose.refresh_from_db()
        # G3 — la pose va sur l'équipe de la personne choisie.
        self.assertEqual((self.pose.technicien_id, self.pose.equipe_ref_id),
                         (karim.id, self.autre.id))

    # ── ACHT1935 : tous les jours d'une pose, ou aucun ──────────────────────

    def _trois_jours(self):
        jour = datetime.timedelta(days=1)
        poses = [self.pose] + [Intervention.objects.create(
            company=self.company, installation=self.inst, type_intervention='pose',
            created_by=self.resp, equipe_ref=self.equipe,
            date_prevue=self.LIBRE + i * jour) for i in (1, 2)]
        poses[1].rdv_confirme = True
        poses[1].save(update_fields=['rdv_confirme'])
        corps = {'jours': [{'intervention': p.pk, 'date': (self.JOUR + i * jour).isoformat()}
                           for p, i in zip(poses, (-1, 0, 1))]}
        return poses, corps, (
            f'/api/django/installations/chantiers/{self.inst.id}/deplacer-pose/')

    def _dates(self, poses):
        return list(Intervention.objects.filter(pk__in=[p.pk for p in poses])
                    .order_by('pk').values_list('date_prevue', flat=True))

    def test_refus_au_deuxieme_jour_laisse_les_trois_jours_en_place(self):
        poses, corps, url = self._trois_jours()
        avant = self._dates(poses)
        r = self.api.post(url, corps, format='json')
        self._refus(r)
        self.assertEqual(len(r.data['date_prevue']), 1)
        self.assertEqual(self._dates(poses), avant)
        self.inst.refresh_from_db()
        self.assertIsNone(self.inst.date_pose_prevue)
        poses[1].refresh_from_db()
        self.assertTrue(poses[1].rdv_confirme)
        # Le Directeur passe outre : les trois jours bougent, l'absence est inscrite.
        self._refus(self.api_dir.post(url, corps, format='json'), marque=True)
        r = self.api_dir.post(url, corps, format='json', **OUTRE)
        self.assertEqual(r.status_code, 200, r.data)
        self.assertEqual([d.isoformat() for d in self._dates(poses)],
                         [j['date'] for j in corps['jours']])
        self.assertEqual(self._journal().count(), 1)

    def test_les_trois_jours_bougent_ensemble_sur_une_equipe_presente(self):
        poses, corps, url = self._trois_jours()
        r = self.api.post(url, dict(corps, equipe=self.autre.pk), format='json')
        self.assertEqual(r.status_code, 200, r.data)
        self.assertEqual([d.isoformat() for d in self._dates(poses)],
                         [j['date'] for j in corps['jours']])
        for pose in poses:
            pose.refresh_from_db()
            self.assertEqual((pose.equipe_ref_id, pose.rdv_confirme,
                              pose.rdv_reschedule_count), (self.autre.pk, False, 1))
        self.inst.refresh_from_db()
        self.assertEqual(
            [self.inst.date_pose_prevue.isoformat(), self.inst.date_pose_fin_prevue.isoformat()],
            [corps['jours'][0]['date'], corps['jours'][2]['date']])
        # Même jour, équipe absente : la garde juge aussi un simple changement d'équipe.
        r = self.api.post(url, dict(corps, equipe=self.equipe.pk), format='json')
        self.assertEqual(r.status_code, 409, r.data)

    def test_les_jalons_bougent_avec_la_pose_ou_rien_ne_bouge(self):
        """ACHT1935 — l'écran déplaçait le raccordement par un appel à part :
        un refus à ce moment laissait la pose seule à sa nouvelle date."""
        poses, corps, url = self._trois_jours()
        raccordement = Intervention.objects.create(
            company=self.company, installation=self.inst, created_by=self.resp,
            type_intervention='raccordement', rdv_confirme=True,
            date_prevue=self.LIBRE + datetime.timedelta(days=4))
        ailleurs = Intervention.objects.create(
            company=self.company, type_intervention='raccordement', date_prevue=self.LIBRE,
            installation=Installation.objects.create(
                company=self.company, reference='CH-JALON-AILLEURS'))
        avant, vers = self._dates([*poses, raccordement, ailleurs]), self.JOUR.isoformat()
        corps = dict(corps, equipe=self.autre.pk)
        r = self.api.post(url, dict(corps, jalons=[
            {'intervention': raccordement.pk, 'date': vers},
            {'intervention': ailleurs.pk, 'date': vers}]), format='json')
        self.assertEqual((r.status_code, r.data['field'], r.data['code']),
                         (409, 'jalons', 'jalon_introuvable'))
        self.assertEqual(self._dates([*poses, raccordement, ailleurs]), avant)
        # Un jour refusé (équipe absente) : le raccordement ne bouge pas non plus.
        jalons = [{'intervention': raccordement.pk, 'date': vers}]
        self._refus(self.api.post(
            url, dict(corps, equipe=self.equipe.pk, jalons=jalons), format='json'))
        self.assertEqual(self._dates([*poses, raccordement, ailleurs]), avant)
        r = self.api.post(url, dict(corps, jalons=jalons), format='json')
        self.assertEqual(r.status_code, 200, r.data)
        self.assertEqual([d.isoformat() for d in self._dates([*poses, raccordement])],
                         [*(j['date'] for j in corps['jours']), vers])
        raccordement.refresh_from_db()
        self.assertEqual((raccordement.rdv_confirme, raccordement.rdv_reschedule_count),
                         (False, 1))

    def test_deplacer_pose_corps_faux_400_et_jour_d_un_autre_chantier_409(self):
        poses, corps, url = self._trois_jours()
        double = [corps['jours'][0], dict(corps['jours'][1], intervention=poses[0].pk)]
        for faux in ({}, {'jours': []}, dict(corps, motif='x')):
            with self.subTest(corps=faux):
                self.assertEqual(self.api.post(url, faux, format='json').status_code, 400)
        r = self.api.post(url, {'jours': double}, format='json')
        self.assertEqual((r.status_code, r.data['code']), (409, 'jour_en_double'))
        ailleurs = Installation.objects.create(company=self.company, reference='CH-AILLEURS')
        Intervention.objects.filter(pk=poses[2].pk).update(installation=ailleurs)
        r = self.api.post(url, corps, format='json')
        self.assertEqual((r.status_code, r.data['code']), (409, 'jour_introuvable'))

    def test_g3_pose_creee_sur_l_equipe_du_technicien_choisi(self):
        karim = User.objects.create_user(
            username='karim-g3', password='x', company=self.company,
            first_name='Karim', last_name='Alami', role_legacy='responsable')
        self.autre.membres.add(karim)
        Intervention.objects.filter(pk=self.pose.pk).delete()
        r = self.api.post(
            f'/api/django/installations/chantiers/{self.inst.id}/planifier-pose/',
            {'date_pose_prevue': self.LIBRE.isoformat(), 'technicien': karim.id},
            format='json')
        self.assertEqual(r.status_code, 200, r.data)
        pose = Intervention.objects.get(installation=self.inst)
        self.assertEqual((pose.technicien_id, pose.equipe_ref_id),
                         (karim.id, self.autre.id))

    def test_g5_saisir_une_absence_avertit_des_poses_touchees(self):
        """ROUGE AVANT : 201 sans rien dire. L'absence est enregistrée ET la
        réponse liste les poses touchées (avertissement, pas un refus)."""
        hamza = self._hamza()
        confiee = Intervention.objects.create(
            company=self.company, installation=self.inst,
            type_intervention='pose', created_by=self.resp,
            technicien=hamza, date_prevue=self.LIBRE)
        url = f'/api/django/installations/equipes/{self.equipe.id}/indisponibilites/'
        r = self.api.post(url, {'du': self.LIBRE.isoformat(), 'type': 'conge'},
                          format='json')
        self.assertEqual(r.status_code, 201, r.data)
        self.assertEqual(
            [p['intervention_id'] for p in r.data['poses_touchees']],
            [self.pose.id, confiee.id])
        self.assertEqual(
            set(r.data['poses_touchees'][0]),
            {'intervention_id', 'installation_id', 'reference', 'client', 'date'})
        self.assertIn('2 poses tombent sur cette absence', r.data['avertissement'])
        self.assertTrue(IndisponibiliteRessource.objects.filter(
            equipe=self.equipe, date_debut=self.LIBRE).exists())
        # Sans pose touchée : les deux clés sont absentes (forme d'avant).
        loin = self.LIBRE + datetime.timedelta(days=30)
        r = self.api.post(url, {'du': loin.isoformat(), 'type': 'conge'},
                          format='json')
        self.assertEqual(r.status_code, 201, r.data)
        self.assertNotIn('poses_touchees', r.data)
        self.assertNotIn('avertissement', r.data)

    def test_g3_le_chef_d_equipe_appartient_a_son_equipe(self):
        chef = User.objects.create_user(
            username='chef-absence', password='x', company=self.company,
            first_name='Hamza', last_name='Chef', role_legacy='responsable')
        self.autre.chef = chef
        self.autre.save(update_fields=['chef'])
        self.assertEqual(
            garde_absence.equipe_du_technicien(self.company, chef), self.autre)
        # Deux équipes : aucune n'est devinée.
        self.equipe.membres.add(chef)
        self.assertIsNone(garde_absence.equipe_du_technicien(self.company, chef))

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

    JOUR = PoseSurEquipeAbsenteTests.JOUR
    LIBRE = PoseSurEquipeAbsenteTests.LIBRE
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
