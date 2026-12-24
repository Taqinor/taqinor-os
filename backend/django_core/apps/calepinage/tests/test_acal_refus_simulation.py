"""ACAL126 — chaque refus de simulation est NOMMÉ et ATTEIGNABLE.

Constats C-ACAL-074 / C-ACAL-067. Avant : ``POST simuler/`` rendait 202 pour
une société sans mode météo (la tâche échouait ensuite, en texte libre) ; une
seule température saisie faisait un 500 ; un σ saisi illisible, un horizon
illisible ou PVGIS indisponible pour un pan levaient une exception brute ; et
le job en échec n'avait AUCUNE charge en cache — l'écran ne savait pas quel
champ pointer.

Désormais : pré-vérification 409 (refus d'état) dans la vue par LA fonction de la
simulation (``verifier_simulable``), exceptions d'entrée converties en
``SimulationRefusee``, échec de job structuré ``elements[0] = {statut,
champ, motif}`` servi par ``GET moteur/resultat/<job>/``.

Run :
    python manage.py test apps.calepinage.tests.test_acal_refus_simulation -v2
"""
from __future__ import annotations

import copy
from unittest import mock

from django.core.management import call_command
from django.core.management.base import CommandError
from django.test import SimpleTestCase, TestCase

from apps.calepinage.services import (
    asbuilt, balayage, degagements, export_projet, export_tableur, lidar_ign)
from apps.calepinage.services.documents.libelles_document import (
    LibelleInconnu, libelle)
from apps.calepinage.services.etapes import reglage
from apps.calepinage.services.pvgis_serie import EntreeInvalide
from apps.calepinage.services.simulation import (
    SimulationRefusee, construire_contexte, simuler_calepinage,
)

from .acal_livrables_helpers import sans_pvgis as setUpModule  # noqa: F401 — aucun appel PVGIS
from .test_acal_multi_pans import _layout, _zone
from .test_calx5_simulation import (
    LAYOUT, MATERIEL, REGLAGES, _Calepinage, _ClientRejoue, _reponse_meteo,
)


class _ClientQuiRefuseLeSecondPan:
    """Un client double : le SECOND plan demandé est refusé (horizon
    illisible côté appel), comme ``ClientPvgis`` le ferait."""

    def __init__(self):
        self.demandes = []

    def serie_irradiance(self, **parametres):
        self.demandes.append(parametres)
        if len(self.demandes) > 1:
            raise EntreeInvalide(
                "Profil d'horizon illisible : 12 hauteurs attendues.",
                champ='horizonProfile')
        return _reponse_meteo()


class RefusDuServiceTest(SimpleTestCase):

    def test_sigma_illisible_refus_nomme(self):
        reglages = copy.deepcopy(REGLAGES)
        reglages['simulation']['sigma_modele_pct'] = {
            'valeur': '2,5', 'source': 'societe', 'reference': 'essai'}

        with self.assertRaises(SimulationRefusee) as refus:
            simuler_calepinage(_Calepinage(), client=_ClientRejoue(),
                               materiel=MATERIEL, reglages=reglages,
                               enregistrer=False)
        self.assertEqual(refus.exception.champ, 'sigma_modele_pct')
        self.assertTrue(refus.exception.motif)

    def test_entree_invalide_multi_pans_nommee(self):
        calepinage = _Calepinage(layout=_layout(_zone(1, 8, 90.0),
                                                _zone(2, 8, 270.0)))
        with self.assertRaises(SimulationRefusee) as refus:
            simuler_calepinage(calepinage,
                               client=_ClientQuiRefuseLeSecondPan(),
                               materiel=MATERIEL, reglages=REGLAGES,
                               enregistrer=False)
        self.assertEqual(refus.exception.champ, 'horizonProfile')
        self.assertIn('horizon', refus.exception.motif)

    def test_temperature_partielle_refus_nomme(self):
        calepinage = _Calepinage(resultat={
            'entree_electrique': {'temperature_min_c': -5.0}})
        with self.assertRaises(SimulationRefusee) as refus:
            construire_contexte(calepinage, materiel=MATERIEL,
                                reglages=REGLAGES)
        self.assertEqual(refus.exception.champ, 'temperature_max_c')


def _contrat_simulation():
    import json
    import pathlib

    chemin = (pathlib.Path(__file__).resolve().parents[1] / 'contract_samples'
              / 'calepinage_simulation.json')
    return json.loads(chemin.read_text(encoding='utf-8'))


class TempsDepasseSurServiceMeteoTest(SimpleTestCase):
    """Lot 11 (durée) — mesuré le 04/12/2026 : 3 échecs sur 4 à la limite de 120 s tombent
    PENDANT une demande à PVGIS (lecture de la réponse). Le motif le dit en mots — le service
    météo n'a pas répondu à temps, relancez — au lieu de « a dépassé le temps alloué » seul."""

    @staticmethod
    def _limite_pendant(appel):
        from celery.exceptions import SoftTimeLimitExceeded

        try:
            appel()
        except SoftTimeLimitExceeded as erreur:
            return erreur
        raise AssertionError('la limite douce aurait dû tomber')

    def test_limite_pendant_la_demande_pvgis_nomme_le_service_meteo(self):
        from celery.exceptions import SoftTimeLimitExceeded

        from apps.calepinage import tasks
        from apps.calepinage.services import pvgis_serie

        with mock.patch('urllib.request.urlopen', side_effect=SoftTimeLimitExceeded()):
            erreur = self._limite_pendant(
                lambda: pvgis_serie._transport_urllib('https://exemple.invalid/seriescalc', 30))
        champ, motif = tasks._echec_inattendu(erreur)
        self.assertEqual(champ, tasks.CHAMP_TEMPS_DEPASSE)
        self.assertIn('service météo', motif)
        self.assertIn('n’a pas répondu à temps', motif)
        self.assertIn('relancez', motif)
        self.assertNotIn('SoftTimeLimitExceeded', motif)

    def test_limite_hors_service_meteo_garde_le_motif_du_calcul(self):
        from celery.exceptions import SoftTimeLimitExceeded

        from apps.calepinage import tasks

        def calcul():
            raise SoftTimeLimitExceeded()

        champ, motif = tasks._echec_inattendu(self._limite_pendant(calcul))
        self.assertEqual((champ, motif), (tasks.CHAMP_TEMPS_DEPASSE, tasks.MOTIF_TEMPS_DEPASSE))
        self.assertEqual(tasks._echec_inattendu(self._limite_pendant(calcul), balayage=True)[1],
                         tasks.MOTIF_BALAYAGE_TEMPS_DEPASSE)

    def test_la_tache_simuler_porte_sa_limite_propre_et_le_motif_la_cite(self):
        from apps.calepinage import tasks

        tache = tasks.simuler_calepinage
        self.assertEqual(tache.soft_time_limit, tasks.LIMITE_DOUCE_SIMULATION_S)
        self.assertEqual(tache.time_limit, tasks.LIMITE_DURE_SIMULATION_S)
        self.assertEqual((tache.soft_time_limit, tache.time_limit), (170, 180))
        duree = tasks.DUREE_ALLOUEE_TEXTE
        for motif in (tasks.MOTIF_TEMPS_DEPASSE,
                      tasks.MOTIF_TEMPS_DEPASSE_SERVICE_METEO):
            self.assertIn(duree, motif)
            self.assertNotIn('2 minutes', motif)


class ManquantsDeSimulationTest(SimpleTestCase):
    """ACAL940 — TOUS les manques en une fois, dans l'ordre des contrôles.
    Mutant : s'arrêter au premier manque ⇒ une ligne au lieu de trois."""

    def test_reglages_vides_sans_epingle_trois_lignes_dans_l_ordre(self):
        from apps.calepinage.services import manquants_simulation

        attendu = _contrat_simulation()['exemple_refus_manquants']
        lignes = manquants_simulation.manquants_de_simulation(
            {}, {'plans_equipes': 1})
        self.assertEqual(lignes, attendu['manquants'])

    def test_acal1649_le_refus_meteo_se_dit_sans_cle_brute(self):
        from apps.calepinage.services import manquants_simulation

        lignes = manquants_simulation.manquants_de_simulation(
            {'site': {'lat': 33.5, 'lon': -7.6}}, {'plans_equipes': 1})
        self.assertEqual([ligne['champ'] for ligne in lignes],
                         ['parametres.simulation.mode_meteo',
                          'parametres.simulation.fenetre_annees'])
        self.assertEqual(lignes[0]['motif'],
                         'Choisissez le mode météo : année type ou plusieurs années.')
        for ligne in lignes:
            for brut in ('parametres.', 'tmy', 'pluriannuel'):
                self.assertNotIn(brut, ligne['motif'])

    def test_avec_epingle_deux_lignes(self):
        from apps.calepinage.services import manquants_simulation

        lignes = manquants_simulation.manquants_de_simulation(
            {'site': {'lat': 33.5, 'lon': -7.6}}, {'plans_equipes': 1})
        self.assertEqual([ligne['champ'] for ligne in lignes],
                         ['parametres.simulation.mode_meteo',
                          'parametres.simulation.fenetre_annees'])

    def test_verifier_simulable_leve_une_fois_avec_toutes_les_lignes(self):
        from apps.calepinage.services.simulation import verifier_simulable

        attendu = _contrat_simulation()['exemple_refus_manquants']
        with self.assertRaises(SimulationRefusee) as refus:
            verifier_simulable({}, {'plans_equipes': 1})
        self.assertEqual(refus.exception.champ,
                         'parametres.simulation.mode_meteo')
        self.assertEqual(
            {refus.exception.champ: [refus.exception.motif]},
            {k: v for k, v in attendu.items() if k != 'manquants'})
        self.assertEqual(refus.exception.manquants, attendu['manquants'])


class RefusSansPanTest(SimpleTestCase):
    """ACAL771 — « aucun pan équipé » (champ ``plans``) est une ligne de
    ``manquants[]``, entre les réglages et l'épingle. Mutant : placer
    ``plans`` avant les réglages ⇒ l'ordre ci-dessous échoue."""

    REGLAGES = {
        'mode_meteo': {'valeur': 'pluriannuel', 'source': 'societe',
                       'reference': 'essai'},
        'fenetre_annees': {'valeur': '2015-2020', 'source': 'societe',
                           'reference': 'essai'},
    }

    def test_reglages_remplis_epingle_posee_sans_module_une_ligne_plans(self):
        from apps.calepinage.services import manquants_simulation

        attendu = _contrat_simulation()['exemple_refus_sans_pan_equipe']
        contexte = {'reglages_simulation': self.REGLAGES,
                    'site': {'lat': 33.5, 'lon': -7.6}}
        lignes = manquants_simulation.manquants_de_simulation(contexte, {})
        self.assertEqual(lignes, attendu['manquants'])

    def test_acal1639_le_refus_sans_module_mene_a_toit_ou_panneaux(self):
        from apps.calepinage.services import manquants_simulation

        def cible(contexte):
            lignes = manquants_simulation.manquants_de_simulation(
                dict(contexte, reglages_simulation=self.REGLAGES), {})
            return next(ligne for ligne in lignes if ligne['champ'] == 'plans')['cible']

        self.assertEqual(cible({'plans': []})['etape'], 'toit')
        self.assertEqual(cible({'plans': [{'modules': 0}]})['etape'], 'panneaux')
        # des modules posés : pas l'étape Toit ni Panneaux (matériel, côté écran)
        self.assertIsNone(cible({'plans': [{'modules': 4}]}))

    def test_le_409_garde_la_cle_de_tete_plans(self):
        from apps.calepinage.services.simulation import verifier_simulable

        attendu = _contrat_simulation()['exemple_refus_sans_pan_equipe']
        contexte = {'reglages_simulation': self.REGLAGES,
                    'site': {'lat': 33.5, 'lon': -7.6}}
        with self.assertRaises(SimulationRefusee) as refus:
            verifier_simulable(contexte, {})
        self.assertEqual(refus.exception.champ, 'plans')
        self.assertEqual({refus.exception.champ: [refus.exception.motif]},
                         {k: v for k, v in attendu.items()
                          if k != 'manquants'})
        self.assertEqual(refus.exception.manquants, attendu['manquants'])

    def test_reglages_vides_sans_module_ordre_mode_fenetre_plans_epingle(self):
        from apps.calepinage.services import manquants_simulation

        lignes = manquants_simulation.manquants_de_simulation({}, {})
        self.assertEqual([ligne['champ'] for ligne in lignes],
                         ['parametres.simulation.mode_meteo',
                          'parametres.simulation.fenetre_annees',
                          'plans', 'site.pin'])


class _BaseApi(TestCase):

    def setUp(self):
        from django.contrib.auth import get_user_model
        from rest_framework.test import APIClient
        from rest_framework_simplejwt.tokens import AccessToken

        from apps.calepinage.models import Calepinage
        from apps.crm.models import Lead
        from apps.roles.models import Role
        from apps.roles.permissions_registre import DIRECTEUR_PERMISSIONS
        from authentication.models import Company

        self.societe = Company.objects.create(nom='ACAL126', slug='acal126')
        role = Role.objects.create(company=self.societe, nom='Directeur',
                                   permissions=list(DIRECTEUR_PERMISSIONS))
        self.user = get_user_model().objects.create_user(
            username='acal126', password='x', company=self.societe,
            role=role)
        self.api = APIClient()
        self.api.credentials(
            HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(self.user)}')
        lead = Lead.objects.create(company=self.societe, nom='Toiture 126')
        self.calepinage = Calepinage.objects.create(
            company=self.societe, lead_id=lead.pk, titre='Refus 126',
            roof_layout=copy.deepcopy(LAYOUT))
        self.url = (f'/api/django/calepinage/calepinages/'
                    f'{self.calepinage.pk}/simuler/')

    def _poster(self):
        with mock.patch(
                'apps.calepinage.services.electrique.resoudre_materiel',
                return_value=MATERIEL), \
                mock.patch('core.jobs.submit') as soumettre:
            reponse = self.api.post(self.url, {}, format='json')
        return reponse, soumettre


class PreVerificationApiTest(_BaseApi):

    def test_sans_mode_meteo_409_nomme(self):
        # La société n'a RIEN réglé : aucun mode météo.
        reponse, soumettre = self._poster()

        self.assertEqual(reponse.status_code, 409, reponse.content[:300])
        self.assertIn('parametres.simulation.mode_meteo', reponse.data)
        self.assertTrue(reponse.data['parametres.simulation.mode_meteo'][0])
        soumettre.assert_not_called()

    def test_reglages_vides_un_seul_409_avec_tous_les_manquants(self):
        # ACAL940 — aucun réglage : mode météo ET fenêtre listés d'un coup.
        reponse, _soumettre = self._poster()

        self.assertEqual(reponse.status_code, 409, reponse.content[:300])
        champs = [ligne['champ'] for ligne in reponse.data['manquants']]
        self.assertEqual(champs[:2], ['parametres.simulation.mode_meteo',
                                      'parametres.simulation.fenetre_annees'])
        self.assertEqual(reponse.data['manquants'][0]['cible'],
                         {'onglet': 'reglages', 'champ': 'calx69-mode_meteo'})

    def test_acal1639_calepinage_de_lead_vide_409_vers_l_etape_toit(self):
        # Un calepinage de lead sans aucun document : refus nommé (jamais 500), cible « toit ».
        self.calepinage.roof_layout = None
        self.calepinage.save(update_fields=['roof_layout'])

        reponse, soumettre = self._poster()

        self.assertEqual(reponse.status_code, 409, reponse.content[:300])
        ligne = next(m for m in reponse.data['manquants'] if m['champ'] == 'plans')
        self.assertEqual(ligne['cible']['etape'], 'toit')
        soumettre.assert_not_called()

    def test_acal1639_toit_trace_sans_module_409_vers_l_etape_panneaux(self):
        """ACAL1639 — calepinage EN BASE dont le toit est tracé (un pan à
        sommets, un contour) sans aucun module : la cible du refus est l'étape
        « Panneaux », jamais « Toit ». Le pan non pavé ne survit pas jusqu'à
        ``plans_poses`` (le chaînage ne garde que les pans posés) : c'est le
        DOCUMENT qui dit que le toit est tracé."""
        from apps.calepinage.services import manquants_simulation
        from apps.calepinage.services.simulation import construire_contexte

        sommets = [[0, 0], [10, 0], [10, 6], [0, 6]]
        cas = {
            'pan à sommets, aucun module': {
                'version': 2, 'pin': LAYOUT['pin'],
                'zones': [{'id': 'a', 'label': 'PAN-A', 'vertices': sommets,
                           'facingAzimuthDeg': 180.0, 'pitchDeg': 15.0}]},
            'pan à sommets, pavage vide': {
                'version': 2, 'pin': LAYOUT['pin'],
                'zones': [{'id': 'a', 'label': 'PAN-A', 'vertices': sommets,
                           'geometry': {'panels': [], 'azimuthDeg': 180.0,
                                        'tiltDeg': 15.0}}]},
            'contour tracé, zones vides': {
                'version': 2, 'pin': LAYOUT['pin'], 'outline': sommets,
                'zones': [{'id': 'a', 'vertices': []}]},
        }
        for nom, layout in cas.items():
            with self.subTest(nom):
                self.calepinage.roof_layout = layout
                self.calepinage.save(update_fields=['roof_layout'])
                with mock.patch(
                        'apps.calepinage.services.electrique.resoudre_materiel',
                        return_value=MATERIEL):
                    contexte, meta = construire_contexte(self.calepinage)
                self.assertEqual(contexte['plans_poses'], [])
                ligne = next(m for m in manquants_simulation.manquants_de_simulation(contexte, meta)
                             if m['champ'] == 'plans')
                self.assertEqual(ligne['cible'], {'etape': 'panneaux', 'onglet': '', 'champ': ''})

                reponse, soumettre = self._poster()
                self.assertEqual(reponse.status_code, 409, reponse.content[:300])
                ligne = next(m for m in reponse.data['manquants'] if m['champ'] == 'plans')
                self.assertEqual(ligne['cible']['etape'], 'panneaux')
                soumettre.assert_not_called()

    def test_temperature_partielle_409_pas_500(self):
        self.calepinage.resultat = {
            'entree_electrique': {'temperature_min_c': -5.0}}
        self.calepinage.save(update_fields=['resultat'])

        reponse, soumettre = self._poster()

        self.assertEqual(reponse.status_code, 409, reponse.content[:300])
        self.assertIn('temperature_max_c', reponse.data)
        soumettre.assert_not_called()


class EchecDeJobStructureTest(_BaseApi):

    def _job(self):
        from core.models import BackgroundJob

        from apps.calepinage.tasks import KIND_CALEPINAGE

        return BackgroundJob.objects.create(
            company=self.societe, user=self.user, kind=KIND_CALEPINAGE,
            statut=BackgroundJob.STATUT_QUEUED)

    def test_sigma_illisible_echec_structure_avec_champ(self):
        from apps.calepinage.tasks import simuler_calepinage as tache

        job = self._job()
        reglages = copy.deepcopy(REGLAGES)
        reglages['simulation']['sigma_modele_pct'] = {
            'valeur': '2,5', 'source': 'societe', 'reference': 'essai'}
        with mock.patch(
                'apps.calepinage.services.electrique.resoudre_materiel',
                return_value=MATERIEL), \
                mock.patch(
                    'apps.calepinage.services.electrique.parametres_societe',
                    return_value=reglages), \
                mock.patch('apps.calepinage.services.simulation.ClientPvgis',
                           return_value=_ClientRejoue()):
            issue = tache(job_id=job.pk, company_id=self.societe.pk,
                          calepinage_id=self.calepinage.pk, forcer=True)

        job.refresh_from_db()
        self.assertEqual(issue['statut'], 'failed')
        self.assertEqual(issue['champ'], 'sigma_modele_pct')
        self.assertEqual(job.statut, job.STATUT_FAILED)
        from apps.calepinage.tasks import resultat_du_job

        element = resultat_du_job(job)['elements'][0]
        self.assertEqual(element['statut'], 'failed')
        self.assertEqual(element['champ'], 'sigma_modele_pct')
        self.assertTrue(element['motif'])

    def test_suivi_job_expose_champ_et_motif(self):
        from apps.calepinage.tasks import simuler_calepinage as tache

        job = self._job()
        with mock.patch(
                'apps.calepinage.services.electrique.resoudre_materiel',
                return_value=MATERIEL):
            tache(job_id=job.pk, company_id=self.societe.pk,
                  calepinage_id=self.calepinage.pk, forcer=True)

        reponse = self.api.get(
            f'/api/django/calepinage/moteur/resultat/{job.pk}/')
        self.assertEqual(reponse.status_code, 200, reponse.content[:300])
        self.assertEqual(reponse.data['statut'], 'failed')
        element = reponse.data['elements'][0]
        self.assertEqual(element['statut'], 'failed')
        self.assertEqual(element['champ'],
                         'parametres.simulation.mode_meteo')
        self.assertTrue(element['motif'])

    def _echouer_sur(self, exception):
        from apps.calepinage.tasks import resultat_du_job
        from apps.calepinage.tasks import simuler_calepinage as tache

        job = self._job()
        with mock.patch(
                'apps.calepinage.services.simulation.simuler_calepinage',
                side_effect=exception):
            issue = tache(job_id=job.pk, company_id=self.societe.pk,
                          calepinage_id=self.calepinage.pk, forcer=True)
        job.refresh_from_db()
        return issue, job, resultat_du_job(job)['elements'][0]

    def test_t4_v1_012_temps_depasse_dit_en_francais_quoi_faire(self):
        """Au-delà de la limite douce de Celery, le serveur publiait
        ``str(SoftTimeLimitExceeded())`` — « SoftTimeLimitExceeded() » à
        l'écran, sans phrase ni nouvel essai."""
        from celery.exceptions import SoftTimeLimitExceeded

        issue, job, element = self._echouer_sur(SoftTimeLimitExceeded())
        self.assertEqual(issue['statut'], 'failed')
        self.assertEqual(element['champ'],
                         'parametres.simulation.fenetre_annees')
        self.assertTrue(element['motif'].startswith(
            'La simulation a dépassé le temps alloué'))
        self.assertIn('relancez-la', element['motif'])
        self.assertIn('Fenêtre d’années météo', element['motif'])
        for texte in (element['motif'], job.message_erreur, issue['motif']):
            self.assertNotIn('SoftTimeLimitExceeded', texte)

    def test_t4_v1_012_erreur_inattendue_jamais_le_nom_de_l_exception(self):
        issue, job, element = self._echouer_sur(KeyError('zones'))
        self.assertEqual(element['champ'], '')
        self.assertTrue(element['motif'].startswith('La simulation a échoué'))
        for texte in (element['motif'], job.message_erreur, issue['motif']):
            self.assertNotIn('KeyError', texte)
            self.assertNotIn("'zones'", texte)

    def _echouer_balayage(self, exception):
        from apps.calepinage.tasks import balayer_calepinage as tache
        from apps.calepinage.tasks import resultat_du_job

        job = self._job()
        with mock.patch('apps.calepinage.services.balayage.balayer',
                        side_effect=exception):
            issue = tache(job_id=job.pk, company_id=self.societe.pk,
                          calepinage_id=self.calepinage.pk,
                          corps={'pan': 'p1', 'axes': {}})
        job.refresh_from_db()
        return issue, job, resultat_du_job(job)['elements'][0]

    def test_acal1629_balayage_temps_depasse_dit_de_reduire_la_grille(self):
        from celery.exceptions import SoftTimeLimitExceeded

        issue, job, element = self._echouer_balayage(SoftTimeLimitExceeded())
        self.assertEqual(issue['statut'], 'failed')
        self.assertIn('Le balayage a dépassé le temps permis : réduisez la '
                      'grille', element['motif'])
        for texte in (element['motif'], job.message_erreur, issue['motif']):
            self.assertNotIn('SoftTimeLimitExceeded', texte)

    def test_r4219_temps_depasse_sans_reprise_a_grille_reduite(self):
        """R42-19 — CONSTAT (pourquoi rien ne s'est relancé au rejeu) : la tâche
        n'a pas de limite propre (la limite douce GLOBALE de 120 s s'applique,
        sous les 170 s d'UNE simulation) et, le temps dépassé, elle publie
        l'échec SANS relancer de grille réduite : ACAL1629 n'a changé que le
        motif. Une reprise automatique est à poser dans ``tasks.py``."""
        from celery.exceptions import SoftTimeLimitExceeded
        from django.conf import settings

        from apps.calepinage import tasks

        # Lot 66 : la tâche porte désormais SA limite (celle d'une simulation), au-dessus de la
        # limite douce globale ; le temps dépassé reste publié sans reprise à grille réduite.
        self.assertEqual(tasks.balayer_calepinage.soft_time_limit, tasks.LIMITE_DOUCE_SIMULATION_S)
        self.assertLess(settings.CELERY_TASK_SOFT_TIME_LIMIT, tasks.LIMITE_DOUCE_SIMULATION_S)
        job = self._job()
        with mock.patch('apps.calepinage.services.balayage.balayer',
                        side_effect=SoftTimeLimitExceeded()) as balayer:
            issue = tasks.balayer_calepinage(
                job_id=job.pk, company_id=self.societe.pk, calepinage_id=self.calepinage.pk,
                corps={'pan': 'p1', 'axes': {}})
        self.assertEqual(balayer.call_count, 1)
        self.assertEqual(issue['motif'], tasks.MOTIF_BALAYAGE_TEMPS_DEPASSE)

    def test_acal1629_balayage_meteo_indecise_dit_la_fenetre(self):
        # La chaîne lève ``MeteoIndecise`` (une ValueError, PAS une SimulationRefusee) pour une
        # série horizontale : le balayage dit la fenêtre à un an, jamais « erreur inattendue ».
        from apps.calepinage.services import chaine_pertes as cp
        from apps.calepinage.tasks import MOTIF_BALAYAGE_METEO

        issue, job, element = self._echouer_balayage(
            cp.MeteoIndecise(cp.MOTIF_TMY_HORIZONTAL, champ='meteo.gi_w_m2'))
        self.assertEqual(issue['statut'], 'failed')
        self.assertEqual(element['motif'], MOTIF_BALAYAGE_METEO)
        for texte in (element['motif'], job.message_erreur, issue.get('motif') or ''):
            for cle in ('gh_w_m2', 'gi_w_m2', 'meteo.'):
                self.assertNotIn(cle, texte)

    def test_acal1629_balayage_meteo_refusee_sans_cle_technique(self):
        refus = SimulationRefusee(
            "La série météo ne porte que l'irradiance HORIZONTALE "
            "(« gh_w_m2 ») : elle se transpose sur le PLAN (« gi_w_m2 »).",
            champ='meteo.gi_w_m2')
        issue, job, element = self._echouer_balayage(refus)
        self.assertEqual(issue['statut'], 'failed')
        self.assertIn("L'optimisation demande une année type ou une série "
                      'horaire : passez la fenêtre météo à un an',
                      element['motif'])
        for cle in ('gh_w_m2', 'gi_w_m2', 'mode_meteo'):
            self.assertNotIn(cle, element['motif'])


class BalayageEchecPublieSansBaseTest(SimpleTestCase):
    """ACAL1629 — sans base : ce que ``balayer_calepinage`` PUBLIE à l'échec, c'est-à-dire
    la charge du cache que l'écran lit (``elements[0].champ`` / ``elements[0].motif``)
    et ``message_erreur`` : une phrase avec le geste, jamais un nom d'exception ni une clé."""

    def _publier(self, exception):
        from apps.calepinage import models as modeles_calepinage
        from apps.calepinage import tasks
        from core import models as modeles_core

        job = mock.Mock(pk=11, company_id=3)
        publie = {}
        with mock.patch.object(modeles_core.BackgroundJob, 'objects') as jobs, \
                mock.patch.object(modeles_calepinage.Calepinage, 'objects') as calepinages, \
                mock.patch.object(tasks, '_livraison_de_trop', return_value=''), \
                mock.patch('apps.calepinage.services.balayage.balayer', side_effect=exception), \
                mock.patch('core.cache.set',
                           side_effect=lambda societe, cle, charge, **_: publie.update(charge)):
            jobs.filter.return_value.first.return_value = job
            calepinages.filter.return_value.first.return_value = mock.Mock(pk=7)
            issue = tasks.balayer_calepinage(job_id=11, company_id=3, calepinage_id=7,
                                             corps={'pan': 1, 'axes': []})
        (message_erreur,), _ = job.marquer_echec.call_args
        return issue, publie['elements'][0], message_erreur

    def test_depassement_de_temps_dit_de_reduire_la_grille(self):
        from celery.exceptions import SoftTimeLimitExceeded

        from apps.calepinage import tasks

        issue, element, message = self._publier(SoftTimeLimitExceeded())
        self.assertEqual((issue['statut'], element['statut']), ('failed', 'failed'))
        self.assertEqual(element['champ'], '')
        self.assertEqual(element['motif'], tasks.MOTIF_BALAYAGE_TEMPS_DEPASSE)
        self.assertTrue(element['motif'].startswith(
            'Le balayage a dépassé le temps permis : réduisez la grille'))
        self.assertEqual(message, element['motif'])
        for texte in (element['motif'], message, issue['motif']):
            self.assertNotIn('SoftTimeLimitExceeded', texte)

    def test_meteo_pluriannuelle_dit_la_fenetre_a_un_an_sans_cle(self):
        from apps.calepinage import tasks
        from apps.calepinage.services import chaine_pertes as cp

        issue, element, message = self._publier(
            cp.MeteoIndecise(cp.MOTIF_TMY_HORIZONTAL, champ='meteo.gi_w_m2'))
        self.assertEqual(issue['statut'], 'failed')
        self.assertEqual(element['motif'], tasks.MOTIF_BALAYAGE_METEO)
        self.assertTrue(element['motif'].startswith(
            "L'optimisation demande une année type ou une série horaire : passez la "
            'fenêtre météo à un an'))
        for texte in (element['motif'], message):
            for cle in ('gh_w_m2', 'gi_w_m2', 'meteo.', 'mode_meteo', 'MeteoIndecise'):
                self.assertNotIn(cle, texte)

    def test_rejeu18_pvgis_injoignable_phrase_seule_cle_au_journal(self):
        """Rejeu 18 — PVGIS injoignable (``champ='production'``) : la phrase servie et
        ``message_erreur`` ne portent jamais « production : » ; la clé reste au journal."""
        from apps.calepinage.services.simulation import SimulationRefusee

        phrase = 'PVGIS est injoignable ou trop lent à répondre : relancez dans un instant.'
        with self.assertLogs('apps.calepinage.tasks', level='INFO') as journal:
            issue, element, message = self._publier(SimulationRefusee(phrase, champ='production'))
        self.assertEqual(issue['statut'], 'failed')
        self.assertEqual((element['motif'], message), (phrase, phrase))
        self.assertTrue(any('production' in ligne and phrase in ligne for ligne in journal.output))

    def test_erreur_inattendue_jamais_le_nom_de_l_exception(self):
        from apps.calepinage import tasks

        issue, element, message = self._publier(KeyError('zones'))
        # ACAL1629 (suite) — l'onglet Optimiser lit un BALAYAGE : l'ancienne attente
        # (``MOTIF_ERREUR_INATTENDUE``, « La simulation a échoué… ») y figeait le mauvais mot.
        self.assertEqual(element['motif'], tasks.MOTIF_BALAYAGE_ERREUR_INATTENDUE)
        self.assertTrue(element['motif'].startswith(
            'Le balayage a échoué sur une erreur inattendue du serveur : relancez-le'))
        self.assertEqual(message, element['motif'])
        for texte in (element['motif'], message, issue['motif']):
            self.assertNotIn('KeyError', texte)
            self.assertNotIn("'zones'", texte)
            self.assertNotIn('simulation', texte.lower())


class RefusCalepinageEnFrancaisTests(SimpleTestCase):
    """ACAL2062 — les refus du calepinage parlent métier (D-ACAL-228)."""

    def test_champs_sans_forme_publiee(self):
        from apps.calepinage import champs_entree
        from apps.calepinage.services import electrique
        with mock.patch.object(
                electrique, 'CHAMPS_ENTREE',
                tuple(electrique.CHAMPS_ENTREE) + ('champ_neuf',)):
            with self.assertRaises(RuntimeError) as refus:
                champs_entree.corps_entree_resserre()
        self.assertIn('n\'ont pas de forme publiée : champ_neuf',
                      str(refus.exception))

    def test_ville_sans_coordonnee(self):
        from apps.calepinage.management.commands import (
            enregistrer_banc_validation as commande)
        with mock.patch.object(commande, 'coordonnees_ville',
                               return_value=None):
            with self.assertRaises(CommandError) as refus:
                call_command('enregistrer_banc_validation')
        self.assertIn('dans la liste des villes du Maroc',
                      str(refus.exception))

    def test_saisie_de_pan_non_objet(self):
        with self.assertRaises(asbuilt.PoseRefusee) as refus:
            asbuilt._valider_saisie('x', [])
        self.assertIn('les modules posés, les écarts de position et la date '
                      'du relevé', str(refus.exception))

    def test_objectif_de_balayage(self):
        with self.assertRaises(balayage.BalayageInvalide) as refus:
            balayage.valider_objectif(None, {'objectif': 'x'})
        self.assertIn('critère « couverture » avec sa cible en pourcentage',
                      str(refus.exception))

    def test_allee_non_objet_et_cles_en_trop(self):
        with self.assertRaises(degagements.ReglageInvalide) as refus:
            degagements._allee_circulation_entree('x', 0)
        self.assertIn('avec le pays, la largeur (m), la source et la '
                      'référence', str(refus.exception))
        with self.assertRaises(degagements.ReglageInvalide) as refus:
            degagements._allee_circulation_entree({'zz': 1}, 0)
        self.assertIn('ne porte que le pays, la largeur (m), la source et '
                      'la référence', str(refus.exception))

    def test_allees_non_liste(self):
        with self.assertRaises(degagements.ReglageInvalide) as refus:
            degagements._allees_circulation('x')
        self.assertIn('doit être une liste d\'allées avec le pays',
                      str(refus.exception))

    def test_contraintes_du_site_non_objet(self):
        with self.assertRaises(degagements.ContraintesSiteInvalides) as r:
            degagements.normaliser_contraintes_site('x')
        self.assertIn('Les contraintes du site doivent être un objet',
                      str(r.exception))
        with self.assertRaises(degagements.ContraintesSiteInvalides) as r:
            degagements.normaliser_contraintes_site(
                {'degagements_m': 'x'})
        self.assertIn('Les dégagements et l\'îlot maximal doivent être des '
                      'objets', str(r.exception))
        with self.assertRaises(degagements.ContraintesSiteInvalides) as r:
            degagements.normaliser_contraintes_site({'source': 'x'})
        self.assertIn('La source des contraintes du site doit être un objet',
                      str(r.exception))

    def test_libelle_de_document_inconnu(self):
        with self.assertRaises(LibelleInconnu) as refus:
            libelle('code_qui_n_existe_pas')
        self.assertIn('table des libellés de document, en français ET en '
                      'anglais', str(refus.exception))

    def test_cle_de_reglage_hors_registre(self):
        with self.assertRaises(KeyError) as refus:
            reglage({}, 'cle_qui_n_existe_pas')
        self.assertIn('liste des réglages de simulation', str(refus.exception))

    def test_onduleur_repris_cle_inconnue(self):
        with self.assertRaises(export_projet.ImportProjetRefuse) as refus:
            export_projet._valider_onduleur_repris(
                {'onduleur_produit': 1, 'zz': 1})
        self.assertIn('seuls le calepinage et l\'onduleur du produit sont '
                      'admis', str(refus.exception))

    def test_export_tableur_prix(self):
        with self.assertRaises(export_tableur.ExportRefuse) as refus:
            export_tableur.verifier_absence_de_prix(['Prix unitaire'], [])
        self.assertIn('le prix d\'achat alimente un indicateur',
                      str(refus.exception))

    def test_relief_par_fichier_sans_altimetre(self):
        with self.assertRaises(ValueError) as refus:
            lidar_ign.suggerer_pentes(None, {}, depuis_fichier=True)
        self.assertIn('Un relief fourni par fichier exige l\'altimètre',
                      str(refus.exception))


class RelanceSansLeadTest(_BaseApi):
    """Lot 53 (calepinages sans lead, grands toits) — « Relancer la simulation » d'un calepinage
    SANS lead finissait sur ``moteur.MESSAGE_LOCALISATION_SANS_LEAD`` : au niveau 15 la vue
    (``simulation_auto.par_le_moteur``) l'envoyait au moteur du LEAD, qui refuse tout porteur
    sans lieu (``moteur.refus_localisation``) AVANT de simuler la pose ; aucun kWh n'était rangé.
    Le geste lance la simulation de la pose, au lieu du calepinage (son épingle). Mutant :
    rendre ``par_le_moteur`` vrai sans lead ⇒ la tâche du moteur part, le premier test rougit."""

    def setUp(self):
        super().setUp()
        from apps.crm.models import Client
        from apps.ventes.domain import regles_calcul as RC

        self.calepinage.client = Client.objects.create(company=self.societe, nom='Client sans lead')
        self.calepinage.lead_id = None
        self.calepinage.save(update_fields=['client', 'lead_id'])
        for faux in (mock.patch.object(RC, 'REGLES_COURANTES', 15),
                     mock.patch('apps.calepinage.services.electrique.resoudre_materiel',
                                return_value=MATERIEL),
                     mock.patch('apps.calepinage.services.electrique.parametres_societe',
                                return_value=REGLAGES),
                     mock.patch('apps.calepinage.services.simulation.ClientPvgis',
                                return_value=_ClientRejoue())):
            faux.start()
            self.addCleanup(faux.stop)

    def _relancer(self):
        """POST ``simuler/`` (forcé, le bouton) puis LA tâche mise en file, jouée comme le worker."""
        from apps.calepinage import tasks

        with mock.patch.object(tasks.simuler_calepinage, 'delay') as directe, \
                mock.patch.object(tasks.relancer_moteur_calepinage, 'delay') as moteur:
            reponse = self.api.post(self.url, {'forcer': True}, format='json')
        if reponse.status_code != 202:
            return reponse, None
        for depart, tache in ((directe, tasks.simuler_calepinage), (moteur, tasks.relancer_moteur_calepinage)):
            if depart.called:
                return reponse, tache(**depart.call_args.kwargs)
        self.fail('aucune tâche mise en file')

    def test_avec_epingle_la_pose_est_simulee_et_le_resultat_range(self):
        self._simulee_et_rangee()

    def test_lieu_du_toit_trace_la_pose_est_simulee_et_le_resultat_range(self):
        # L'épingle que l'atelier pose en traçant le toit sur la carte (provenance ``trace``).
        self.calepinage.roof_layout = dict(copy.deepcopy(LAYOUT), siteLocalise='trace')
        self.calepinage.save(update_fields=['roof_layout'])
        self._simulee_et_rangee()

    def _simulee_et_rangee(self):
        from apps.calepinage.tasks import resultat_du_job
        from apps.ventes.conception.moteur import MESSAGE_LOCALISATION_SANS_LEAD
        from core.models import BackgroundJob

        reponse, issue = self._relancer()
        self.assertEqual(reponse.status_code, 202, reponse.content[:300])
        job = BackgroundJob.objects.get(pk=reponse.data['job_id'])
        element = (resultat_du_job(job) or {'elements': [{}]})['elements'][0]
        self.assertNotIn(MESSAGE_LOCALISATION_SANS_LEAD, str(issue) + (job.message_erreur or '') + str(element))
        self.assertEqual((issue['statut'], job.statut), ('done', BackgroundJob.STATUT_DONE), issue)
        servi = self.api.get(f'/api/django/calepinage/calepinages/{self.calepinage.pk}/resultat/')
        self.assertEqual(servi.status_code, 200, servi.content[:300])
        self.assertTrue(servi.data['simule'])
        self.assertFalse(servi.data['simulation_perimee'])
        total = servi.data['production']['total']
        self.assertGreater(total['p50_kwh'], 0)
        self.assertGreater(total['kwc'], 0)

    def test_sans_aucun_lieu_le_refus_dit_ou_poser_le_site(self):
        layout = copy.deepcopy(LAYOUT)
        del layout['pin']
        self.calepinage.roof_layout = layout
        self.calepinage.save(update_fields=['roof_layout'])

        reponse, issue = self._relancer()
        self.assertEqual(reponse.status_code, 409, reponse.content[:300])
        self.assertIsNone(issue)
        motif = reponse.data['site.pin'][0]
        self.assertIn("épingle du site", motif)
        self.assertNotIn('lead', motif)  # aucun lead à renseigner : jamais « la ville du lead »
        self.assertNotIn('site.pin', motif)


def _avec_surface(layout, kind, **surface):
    """Lot 58 (rejeu 25) — ``layout`` plus une surface de pose ``kind`` de 8 modules, SANS ``tiltDeg``."""
    surface = dict({'id': 's-%s' % kind, 'label': 'Champ %s' % kind, 'kind': kind,
                    'engine': {'modules': 8}, 'moduleWc': 710.0, 'rowAzimuthDeg': 180.0}, **surface)
    return dict(layout, poseSurfaces=[surface])


class _ClientQuiLitLesAngles(_ClientRejoue):
    """Le client rejoué qui lit les deux angles comme ``ClientPvgis._params_irradiance`` (même fonction)."""

    def serie_irradiance(self, **parametres):
        from apps.calepinage.services.pvgis_serie import _angle

        _angle(parametres.get('inclinaison_deg'), champ='inclinaison_deg', mini=0.0, maxi=90.0)
        _angle(parametres.get('aspect_deg'), champ='aspect_deg', mini=-180.0, maxi=180.0)
        return super().serie_irradiance(**parametres)


class AngleDePanNonRenseigneTest(SimpleTestCase):
    """Lot 58 (rejeu 25, D-ACAL-228) — un pan sans angle ne sert plus « L'angle « inclinaison_deg » est illisible
    (reçu : None) ». Une inclinaison que l'ERP SUPPOSE déjà pour ce genre de pan (toit, champ au sol :
    ``pvgis_profils.angle_suppose_deg``) est supposée et DITE en avertissement, le pan nommé ; sinon (ombrière,
    façade, azimut), un refus en mots qui nomme le pan et mène à l'étape Toit. Mutant : retirer la supposition ou
    la ligne de manque ⇒ ces tests échouent."""

    def setUp(self):
        # Aucun appel au vrai service météo : les températures de dimensionnement ne sont pas l'objet ici.
        from apps.calepinage.services.electrique import enregistrer_fournisseur_temperatures

        precedent = enregistrer_fournisseur_temperatures(lambda lat, lon: None)
        self.addCleanup(enregistrer_fournisseur_temperatures, precedent)

    def _refus(self, layout):
        with self.assertRaises(SimulationRefusee) as refus:
            simuler_calepinage(_Calepinage(layout=layout), client=_ClientQuiLitLesAngles(), materiel=MATERIEL,
                               reglages=REGLAGES, enregistrer=False)
        return refus.exception

    def test_un_champ_au_sol_sans_inclinaison_est_simule_avec_la_supposition_nommee(self):
        from apps.parametres.pvgis_profils import angle_suppose_deg

        client = _ClientQuiLitLesAngles()
        resultat = simuler_calepinage(
            _Calepinage(layout=_avec_surface(_layout(_zone(1, 8), _zone(2, 8, 270.0)), 'sol')),
            client=client, materiel=MATERIEL, reglages=REGLAGES, enregistrer=False)
        self.assertIn(angle_suppose_deg(), [demande['inclinaison_deg'] for demande in client.demandes])
        phrases = [texte for texte in resultat['blocs']['avertissements'] if 'Champ sol' in texte]
        self.assertEqual(len(phrases), 1, resultat['blocs']['avertissements'])
        self.assertIn('au sol', phrases[0])
        self.assertIn('%g°' % angle_suppose_deg(), phrases[0])
        self.assertNotIn('inclinaison_deg', phrases[0])

    def test_une_ombriere_sans_inclinaison_refus_en_mots_qui_nomme_le_pan(self):
        refus = self._refus(_avec_surface(_layout(_zone(1, 8)), 'ombriere'))
        self.assertIn('Champ ombriere', refus.motif)
        self.assertIn("l'étape Toit", refus.motif)
        for technique in ('inclinaison_deg', 'None', 'illisible'):
            self.assertNotIn(technique, refus.motif)
        ligne = next(ligne for ligne in refus.manquants if ligne['champ'] == refus.champ)
        self.assertEqual(ligne['cible']['etape'], 'toit')

    def test_un_azimut_absent_n_est_pas_suppose_le_refus_nomme_le_pan(self):
        refus = self._refus(_avec_surface(_layout(_zone(1, 8)), 'sol', rowAzimuthDeg=None))
        self.assertIn('Champ sol', refus.motif)
        self.assertIn('orientation', refus.motif)
        for technique in ('azimut_deg', 'aspect_deg', 'None', 'illisible'):
            self.assertNotIn(technique, refus.motif)

    def test_des_pans_complets_sont_inchanges(self):
        client = _ClientQuiLitLesAngles()
        resultat = simuler_calepinage(_Calepinage(layout=_layout(_zone(1, 8), _zone(2, 8, 270.0))), client=client,
                                      materiel=MATERIEL, reglages=REGLAGES, enregistrer=False)
        from apps.parametres.pvgis_profils import angle_suppose_deg

        self.assertNotIn(angle_suppose_deg(), [demande['inclinaison_deg'] for demande in client.demandes])
        self.assertFalse([texte for texte in resultat['blocs']['avertissements'] if 'supposés' in texte])
