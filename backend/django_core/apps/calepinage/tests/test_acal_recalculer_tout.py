"""ACAL134 — « tout recalculer » après un changement de réglage société.

Constat C-ACAL-068 : un réglage société modifié périme TOUTES les
simulations (l'empreinte de simulation porte les réglages, D-ACAL-8), et
rien ne permettait de les relancer autrement qu'une par une.

``POST /api/django/calepinage/parametres/recalculer-simulations/`` soumet,
pour chaque calepinage NON archivé de la société de l'appelant dont le
résultat porte une simulation, le MÊME travail de fond que ``POST simuler/``
(sans forcer : un calcul encore frais se court-circuite).

Base de test réelle, ``core.jobs.submit`` réel (les ``BackgroundJob`` sont
créés) ; seul le transport Celery (``.delay``) est neutralisé — il lancerait
la simulation, qui n'est pas le sujet ici.

Run :
    python manage.py test apps.calepinage.tests.test_acal_recalculer_tout -v2
"""
from __future__ import annotations

import json
import pathlib
from unittest import mock

from django.contrib.auth import get_user_model
from django.core.cache import cache
from django.test import SimpleTestCase, TestCase
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken

from apps.calepinage.models import Calepinage
from apps.crm.models import Lead
from apps.roles.models import Role
from apps.roles.permissions_registre import DIRECTEUR_PERMISSIONS
from authentication.models import Company
from core.models import BackgroundJob

URL = '/api/django/calepinage/parametres/recalculer-simulations/'
SIMULE = {'simulation': {'hash_entree': 'a' * 64,
                         'calcule_le': '2026-10-01T10:00:00Z'}}

CONTRAT_SIMULATION = (pathlib.Path(__file__).resolve().parents[1] / 'contract_samples'
                      / 'calepinage_simulation.json')


class RecalculerToutTest(TestCase):

    def setUp(self):
        self.societe = Company.objects.create(nom='ACAL134', slug='acal134')
        self.autre = Company.objects.create(nom='Voisine', slug='acal134-v')
        role = Role.objects.create(company=self.societe, nom='Directeur',
                                   permissions=list(DIRECTEUR_PERMISSIONS))
        self.user = get_user_model().objects.create_user(
            username='acal134', password='x', company=self.societe,
            role=role)
        self.api = APIClient()
        self.api.credentials(
            HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(self.user)}')
        lead = Lead.objects.create(company=self.societe, nom='Toiture 134')
        lead_autre = Lead.objects.create(company=self.autre, nom='Voisin')
        self.simules = [
            Calepinage.objects.create(company=self.societe, lead_id=lead.pk,
                                      titre=f'Simulé {rang}', resultat=SIMULE)
            for rang in range(3)]
        self.jamais = Calepinage.objects.create(
            company=self.societe, lead_id=lead.pk, titre='Jamais simulé')
        self.etranger = Calepinage.objects.create(
            company=self.autre, lead_id=lead_autre.pk, titre='Voisin',
            resultat=SIMULE)

    def _poster(self, corps=None):
        """Lot 40 (D-ACAL-279, un seul moteur) — le travail mis en file est la simulation de la
        POSE TELLE QUELLE par la porte du moteur (``recalculer_pose_calepinage``, file ``bulk``) ;
        ni la relance forcée de la conception ni la tâche de simulation directe ne partent."""
        with mock.patch('apps.calepinage.tasks.recalculer_pose_calepinage.delay') as envoi, \
                mock.patch('apps.calepinage.tasks.relancer_moteur_calepinage.delay') as conception, \
                mock.patch('apps.calepinage.tasks.simuler_calepinage.delay') as directe:
            reponse = self.api.post(URL, corps or {}, format='json')
        self.assertEqual(directe.call_count, 0, 'tout recalculer : jamais la simulation directe')
        self.assertEqual(conception.call_count, 0, 'tout recalculer : jamais la relance de la conception')
        return reponse, envoi

    def _lancer_par_le_service(self, user):
        """D-ACAL-61 (= b) — la ROUTE est réservée à ``calepinage_approuver`` (qui voit toute la
        société) : le Commercial y reçoit 403. La portée ACAL1247 de la réponse reste tenue par
        le SERVICE (défense en profondeur), appelé ici avec le Commercial, mêmes doublures que
        ``_poster``."""
        from apps.calepinage.services.simulation import recalculer_simulations_societe

        refus, _envoi = self._poster()
        self.assertEqual(refus.status_code, 403, refus.content[:300])
        self.assertIn('reglages_societe', refus.data)
        with mock.patch('apps.calepinage.tasks.recalculer_pose_calepinage.delay') as envoi, \
                mock.patch('apps.calepinage.tasks.relancer_moteur_calepinage.delay'), \
                mock.patch('apps.calepinage.tasks.simuler_calepinage.delay'):
            rendu = recalculer_simulations_societe(self.societe, user)
        return rendu, envoi

    def test_soumet_un_job_par_calepinage_simule(self):
        reponse, envoi = self._poster()

        self.assertEqual(reponse.status_code, 202, reponse.content[:300])
        self.assertEqual(reponse.data['soumis'], 3)
        self.assertEqual(reponse.data['reste'], 0)
        self.assertIsNone(reponse.data['suivant'])
        self.assertEqual(sorted(job['calepinage'] for job in
                                reponse.data['jobs']),
                         sorted(c.pk for c in self.simules))
        # Lot 40 — UN job suivi par calepinage simulé (la pose telle quelle, jamais la relance
        # de la conception ni ``simuler_calepinage``), chacun sur SON calepinage, et le job
        # rendu est celui mis en file ; tout tient dans une page : aucun curseur.
        self.assertEqual(envoi.call_count, 3)
        rendus = {job['calepinage']: job['job_id'] for job in reponse.data['jobs']}
        for appel in envoi.call_args_list:
            self.assertEqual(appel.kwargs['nature'], 'simulation')
            self.assertNotIn('variante_id', appel.kwargs)
            self.assertEqual(rendus[appel.kwargs['calepinage_id']],
                             appel.kwargs['job_id'])
        self.assertEqual(sorted(appel.kwargs['calepinage_id']
                                for appel in envoi.call_args_list),
                         sorted(c.pk for c in self.simules))
        self.assertEqual(
            BackgroundJob.objects.filter(company=self.societe).count(), 3)

    def test_la_requete_ne_charge_aucun_resultat_ni_ne_calcule(self):
        """Lot 40 (rejeu) — « Tout recalculer » tombait sur ``statement_timeout`` : la requête
        chargeait ``resultat`` ENTIER de chaque calepinage. L'empreinte est lue par la base,
        aucune requête ne sélectionne la colonne, et le moteur ne tourne jamais dans la
        requête (seule la tâche mise en file le relance)."""
        import re

        from django.db import connection
        from django.test.utils import CaptureQueriesContext

        table = Calepinage._meta.db_table
        colonne_entiere = re.compile(rf'"{table}"\."resultat"\s*(,|$)')
        with mock.patch('apps.calepinage.services.layout.relancer_le_moteur') as moteur, \
                CaptureQueriesContext(connection) as requetes:
            reponse, envoi = self._poster()

        self.assertEqual(reponse.status_code, 202, reponse.content[:300])
        self.assertEqual(envoi.call_count, 3)
        moteur.assert_not_called()
        for requete in requetes.captured_queries:
            selection = requete['sql'].split(' FROM ')[0].strip()
            self.assertIsNone(colonne_entiere.search(selection), requete['sql'][:300])

    def test_calepinage_fige_exclu(self):
        """ACON85 — le calepinage d'un devis ACCEPTÉ n'est jamais soumis :
        aucun job, ``soumis`` ne le compte pas."""
        from apps.crm.models import Client
        from apps.ventes.models import Devis

        client = Client.objects.create(company=self.societe, nom='C ACON85')
        devis = Devis.objects.create(company=self.societe, client=client,
                                     reference='DEV-ACON85-1')
        Devis.objects.filter(pk=devis.pk).update(statut=Devis.Statut.ACCEPTE)
        fige = self.simules[0]
        Calepinage.objects.filter(pk=fige.pk).update(devis=devis)

        reponse, envoi = self._poster()

        self.assertEqual(reponse.status_code, 202, reponse.content[:300])
        self.assertEqual(reponse.data['soumis'], 2)
        self.assertNotIn(fige.pk, {job['calepinage']
                                   for job in reponse.data['jobs']})
        self.assertEqual(envoi.call_count, 2)

    def test_autre_societe_jamais_touchee(self):
        reponse, envoi = self._poster()

        ids = {job['calepinage'] for job in reponse.data['jobs']}
        self.assertNotIn(self.etranger.pk, ids)
        self.assertNotIn(self.jamais.pk, ids)
        self.assertFalse(
            BackgroundJob.objects.filter(company=self.autre).exists())
        for appel in envoi.call_args_list:
            self.assertEqual(appel.kwargs['company_id'], self.societe.pk)

    def test_archive_exclu(self):
        from apps.calepinage.services.archivage import archiver

        archiver(self.simules[0], user=self.user)

        reponse, _envoi = self._poster()

        ids = {job['calepinage'] for job in reponse.data['jobs']}
        self.assertNotIn(self.simules[0].pk, ids)
        self.assertEqual(reponse.data['soumis'], 2)

    def test_commercial_ne_voit_que_les_jobs_de_sa_portee(self):
        """ACAL1247 (D-ALEC-4) — le travail lancé reste toute la société ; la
        réponse et le suivi ne montrent que ce que le rôle lit, un compte
        pour le reste ; le suivi d'un job hors portée répond 404."""
        from core import cache as cache_tenant

        from apps.calepinage.tasks import cle_job
        from apps.roles.permissions_registre import COMMERCIAL_PERMISSIONS

        role = Role.objects.create(company=self.societe, nom='Commercial',
                                   permissions=list(COMMERCIAL_PERMISSIONS))
        rec_b = get_user_model().objects.create_user(
            username='acal1247_b', password='x', company=self.societe,
            role=role)
        lead_b = Lead.objects.create(company=self.societe, nom='De B',
                                     owner=rec_b)
        siens = [Calepinage.objects.create(
            company=self.societe, lead_id=lead_b.pk, titre=f'B {rang}',
            cree_par=rec_b, resultat=SIMULE) for rang in range(2)]
        self.api.credentials(
            HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(rec_b)}')

        rendu, envoi = self._lancer_par_le_service(rec_b)

        self.assertEqual(rendu['soumis'], 5)
        self.assertEqual(rendu['hors_portee'], 3)
        self.assertEqual(sorted(j['calepinage'] for j in rendu['jobs']),
                         sorted(c.pk for c in siens))
        self.assertEqual(envoi.call_count, 5)  # le travail : toute la société
        for rang, appel in enumerate(envoi.call_args_list):
            job = BackgroundJob.objects.get(pk=appel.kwargs['job_id'])
            pk = appel.kwargs['calepinage_id']
            # Succès (résumé) ou échec publié (motif nommé), comme tasks.py.
            charge = ({'elements': [], 'resultat': {'calepinage': pk}}
                      if rang % 2 else
                      {'elements': [{'index': 0, 'repere': str(pk),
                                     'statut': 'failed', 'champ': 'meteo',
                                     'motif': 'Mode météo non saisi.',
                                     'resultat': None}], 'resultat': None})
            cache_tenant.set(self.societe.pk, cle_job(job.pk), charge)
            job.marquer_termine(cle_job(job.pk))
            suivi = self.api.get(
                f'/api/django/calepinage/moteur/resultat/{job.pk}/')
            attendu = 200 if pk in {c.pk for c in siens} else 404
            self.assertEqual(suivi.status_code, attendu, suivi.data)
            self.assertEqual(self.api.get(
                f'/api/django/calepinage/moteur/resultat/{job.pk}/')
                .status_code, attendu, 'relire le suivi : même réponse')

    def _recalcul_par_un_commercial(self):
        """Un Commercial lance « tout recalculer » par le service (la route lui
        répond 403, D-ACAL-61) : ses jobs (en file, le transport Celery
        neutralisé) et l'ensemble des calepinages qu'il lit."""
        from apps.roles.permissions_registre import COMMERCIAL_PERMISSIONS

        role = Role.objects.create(company=self.societe, nom='Commercial',
                                   permissions=list(COMMERCIAL_PERMISSIONS))
        rec_b = get_user_model().objects.create_user(
            username='acal1247_file', password='x', company=self.societe,
            role=role)
        lead_b = Lead.objects.create(company=self.societe, nom='De B',
                                     owner=rec_b)
        siens = {Calepinage.objects.create(
            company=self.societe, lead_id=lead_b.pk, titre='B',
            cree_par=rec_b, resultat=SIMULE).pk}
        self.api.credentials(
            HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(rec_b)}')
        _rendu, envoi = self._lancer_par_le_service(rec_b)
        jobs = {appel.kwargs['calepinage_id']: appel.kwargs['job_id']
                for appel in envoi.call_args_list}
        self.assertEqual(len(jobs), 4)
        return jobs, siens

    def _suivi(self, job_id):
        return self.api.get(f'/api/django/calepinage/moteur/resultat/{job_id}/')

    def test_suivi_en_file_juge_la_portee_des_la_file(self):
        """ACAL1247 — un job EN FILE (aucune charge en cache) d'un calepinage
        hors portée est introuvable (404) ; celui de sa portée répond 200."""
        jobs, siens = self._recalcul_par_un_commercial()
        for calepinage_id, job_id in jobs.items():
            self.assertEqual(BackgroundJob.objects.get(pk=job_id).statut,
                             BackgroundJob.STATUT_QUEUED)
            suivi = self._suivi(job_id)
            if calepinage_id in siens:
                self.assertEqual(suivi.status_code, 200, suivi.data)
                self.assertEqual(suivi.data['statut'], 'queued')
            else:
                self.assertEqual(suivi.status_code, 404, suivi.data)
                self.assertEqual(suivi.data, {
                    'detail': 'Calcul de calepinage introuvable.'})

    def test_suivi_termine_hors_portee_sans_cache_introuvable(self):
        """ACAL1247 — après expiration du cache, le motif d'échec d'un job
        hors portée n'est pas servi : 404 ; dans la portée, 200."""
        jobs, siens = self._recalcul_par_un_commercial()
        for calepinage_id, job_id in jobs.items():
            BackgroundJob.objects.get(pk=job_id).marquer_echec(
                'meteo : Mode météo non saisi.')
            suivi = self._suivi(job_id)
            attendu = 200 if calepinage_id in siens else 404
            self.assertEqual(suivi.status_code, attendu, suivi.data)
            if attendu == 404:
                self.assertNotIn('Mode météo', str(suivi.data))

    def test_suivi_autre_societe_introuvable(self):
        """ACAL1247 — le job d'une autre société : 404, comme un inconnu."""
        jobs, _siens = self._recalcul_par_un_commercial()
        role = Role.objects.create(company=self.autre, nom='Directeur',
                                   permissions=list(DIRECTEUR_PERMISSIONS))
        voisin = get_user_model().objects.create_user(
            username='acal1247_voisin', password='x', company=self.autre,
            role=role)
        self.api.credentials(
            HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(voisin)}')
        for job_id in jobs.values():
            suivi = self._suivi(job_id)
            self.assertEqual(suivi.status_code, 404, suivi.data)
            self.assertEqual(suivi.data, self._suivi(10 ** 9).data)

    def test_plafond_par_appel_dit_ce_qui_reste_et_ou_reprendre(self):
        """Lot 40 — au-delà du plafond, ``suivant`` dit où reprendre : l'appel suivant
        (``apres=suivant``) soumet la SUITE, jamais les mêmes calepinages une seconde fois."""
        from apps.calepinage.services.simulation import (
            recalculer_simulations_societe,
        )

        ordre = sorted(c.pk for c in self.simules)
        with mock.patch('apps.calepinage.tasks.recalculer_pose_calepinage.delay'):
            premier = recalculer_simulations_societe(self.societe, self.user, plafond=2)
            second = recalculer_simulations_societe(self.societe, self.user, plafond=2,
                                                    apres=premier['suivant'])
        self.assertEqual((premier['soumis'], premier['reste'], premier['suivant']), (2, 1, ordre[1]))
        self.assertEqual([job['calepinage'] for job in premier['jobs']], ordre[:2])
        self.assertEqual((second['soumis'], second['reste'], second['suivant']), (1, 0, None))
        self.assertEqual([job['calepinage'] for job in second['jobs']], ordre[2:])

    def test_la_vue_reprend_au_curseur_et_refuse_un_curseur_illisible(self):
        ordre = sorted(c.pk for c in self.simules)
        reponse, envoi = self._poster({'apres': ordre[0]})
        self.assertEqual(reponse.status_code, 202, reponse.content[:300])
        self.assertEqual(sorted(appel.kwargs['calepinage_id'] for appel in envoi.call_args_list), ordre[1:])
        reponse, envoi = self._poster({'apres': 'pas un nombre'})
        self.assertEqual(reponse.status_code, 400, reponse.content[:300])
        self.assertEqual(envoi.call_count, 0)

    def test_les_jobs_de_masse_partent_dans_la_file_bulk(self):
        """Lot 40 — jamais dans ``default``, la file du « Simuler » d'un utilisateur : la file est
        déclarée sur la tâche, et ``apply_async`` (donc ``delay`` de ``core.jobs.submit``) la porte."""
        from apps.calepinage.tasks import recalculer_pose_calepinage

        self.assertEqual(recalculer_pose_calepinage.queue, 'bulk')
        self.assertEqual(recalculer_pose_calepinage._get_exec_options()['queue'], 'bulk')

    def test_second_clic_ne_remet_rien_en_file_et_le_dit(self):
        """Lot 40 (rejeu 8) — un second clic remettait 165 jobs derrière les 165 premiers. Un
        calepinage dont un job est en file OU en cours n'est jamais re-soumis ; la réponse dit
        combien l'étaient déjà, lu en UNE requête pour la page (jamais une par calepinage)."""
        from django.db import connection
        from django.test.utils import CaptureQueriesContext

        premier, _envoi = self._poster()
        self.assertEqual((premier.data['soumis'], premier.data['deja_en_file']), (3, 0))
        BackgroundJob.objects.filter(pk=premier.data['jobs'][0]['job_id']).update(
            statut=BackgroundJob.STATUT_RUNNING)
        with CaptureQueriesContext(connection) as requetes:
            second, envoi = self._poster()
        self.assertEqual(second.status_code, 202, second.content[:300])
        self.assertEqual((second.data['soumis'], second.data['deja_en_file']), (0, 3))
        self.assertEqual(envoi.call_count, 0)
        self.assertEqual(BackgroundJob.objects.filter(company=self.societe).count(), 3)
        table = BackgroundJob._meta.db_table
        self.assertEqual(sum(f'FROM "{table}"' in r['sql'] for r in requetes.captured_queries), 1)
        # Les jobs finis ne retiennent plus rien : le clic suivant remet tout en file.
        BackgroundJob.objects.filter(company=self.societe).update(statut=BackgroundJob.STATUT_DONE)
        troisieme, envoi = self._poster()
        self.assertEqual((troisieme.data['soumis'], troisieme.data['deja_en_file']), (3, 0))
        self.assertEqual(envoi.call_count, 3)

    def test_le_job_de_masse_ne_pose_aucun_marqueur_en_cours(self):
        """Lot 40 (rejeu 8) — le marqueur « simulation en cours » posé dès la SOUMISSION disait
        « en cours » 30 min à l'atelier et laissait passer une génération non simulée : un job
        de masse qui attend sa place n'en pose aucun."""
        from core import cache as cache_tenant

        from apps.calepinage.services.simulation_auto import (
            _cle_marqueur, simulation_automatique_en_cours,
        )

        reponse, envoi = self._poster()
        self.assertEqual(envoi.call_count, 3, reponse.content[:300])
        for calepinage in self.simules:
            self.assertIsNone(cache_tenant.get(self.societe.pk, _cle_marqueur(calepinage)))
            self.assertIsNone(simulation_automatique_en_cours(calepinage))

    def test_simuler_sans_attendre_la_file_part_une_fois_jamais_derriere_la_masse(self):
        """Lot 40 (rejeu 8) — un job de masse EN ATTENTE ne retient pas la simulation demandée
        par « Générer le devis » : elle part par le chemin du « Simuler » (file ``default``),
        une seule fois ; rien ne part si une simulation de ce calepinage TOURNE déjà."""
        from apps.calepinage.services.simulation_auto import simuler_sans_attendre_la_file

        premier, _envoi = self._poster()
        attendu, tourne = self.simules[0], self.simules[1]
        with mock.patch('apps.calepinage.tasks.relancer_moteur_calepinage.delay') as bouton:
            job_id = simuler_sans_attendre_la_file(attendu, user=self.user)
            self.assertIsNotNone(job_id)
            self.assertIsNone(simuler_sans_attendre_la_file(attendu, user=self.user), 'jamais deux fois')
            BackgroundJob.objects.filter(pk__in=[j['job_id'] for j in premier.data['jobs']
                                                 if j['calepinage'] == tourne.pk]).update(
                statut=BackgroundJob.STATUT_RUNNING)
            self.assertIsNone(simuler_sans_attendre_la_file(tourne, user=self.user))
        self.assertEqual([appel.kwargs['calepinage_id'] for appel in bouton.call_args_list], [attendu.pk])
        self.assertEqual(bouton.call_args_list[0].kwargs['job_id'], job_id)

    def test_generer_le_devis_derriere_un_job_de_masse(self):
        """Lot 40 (rejeu 8) — douze 409 « simulation en cours » en 281 s : la relance de la pose
        attendait sa place dans ``bulk`` derrière la masse. Pose à jour ⇒ la génération passe ;
        pose pas encore simulée ⇒ 409, et la simulation part TOUT DE SUITE par le « Simuler »."""
        from apps.calepinage.services import devis, simulation_auto

        self._poster()
        calepinage = self.simules[2]
        with mock.patch.object(simulation_auto, 'par_le_moteur', return_value=True), \
                mock.patch('apps.calepinage.services.layout.jeton_de_la_relance_du_moteur',
                           return_value='jeton'), \
                mock.patch('apps.calepinage.tasks.relancer_moteur_calepinage.delay') as bouton:
            with mock.patch.object(simulation_auto, 'lancer_simulation_automatique',
                                   return_value={'etat': simulation_auto.ETAT_A_JOUR}):
                self.assertIsNone(devis._attendre_la_pose_simulee(calepinage, self.user))
            self.assertEqual(bouton.call_count, 0)
            with mock.patch.object(simulation_auto, 'lancer_simulation_automatique',
                                   return_value={'etat': simulation_auto.ETAT_LANCEE}), \
                    self.assertRaises(devis.DevisRefuse) as refus:
                devis._attendre_la_pose_simulee(calepinage, self.user)
        self.assertEqual((refus.exception.statut, refus.exception.donnees['code']), (409, 'simulation_en_cours'))
        self.assertEqual([appel.kwargs['calepinage_id'] for appel in bouton.call_args_list], [calepinage.pk])


class RecalculerLaPoseTelleQuelleTest(TestCase):
    """Lot 40 — la tâche d'UN calepinage : la pose simulée avec SON matériel par la porte du
    moteur (``pose_pour_moteur.simuler_pose``, sans matériel imposé), sans relancer la conception ;
    une simulation CHANGÉE part comme une pose enregistrée (``pose_enregistree``). La porte est
    doublée (la simulation réelle exige PVGIS) ; l'abonné de ventes aussi (``send_robust``)."""

    NEUVE = {'simulation': {'hash_entree': 'b' * 64, 'calcule_le': '2026-12-18T10:00:00Z', 'duree_s': 3}}

    def setUp(self):
        from apps.crm.models import Client
        from apps.ventes.models import Devis

        self.societe = Company.objects.create(nom='Lot 40', slug='lot40-recalcul')
        self.user = get_user_model().objects.create_user(
            username='lot40-recalcul', password='x', company=self.societe)
        client = Client.objects.create(company=self.societe, nom='Client lot 40')
        self.envoye = Devis.objects.create(company=self.societe, client=client, reference='DEV-LOT40-1')
        Devis.objects.filter(pk=self.envoye.pk).update(statut=Devis.Statut.ENVOYE)
        self.calepinage = Calepinage.objects.create(
            company=self.societe, titre='Couple refusé par la conception', resultat=SIMULE,
            client=client, devis=self.envoye)
        Calepinage.objects.filter(pk=self.calepinage.pk).update(layout_hash='c' * 64)
        self.appels = []

    def _simuler(self, change=True):
        def simuler_pose(calepinage, **options):
            self.appels.append(options)
            if change:
                Calepinage.objects.filter(pk=calepinage.pk).update(resultat=self.NEUVE)
            calepinage.refresh_from_db(fields=['resultat'])
            return {'complete': True, 'hash_entree': calepinage.resultat['simulation']['hash_entree']}
        return simuler_pose

    def _lancer(self, simuler_pose):
        from types import SimpleNamespace

        from apps.calepinage.tasks import KIND_CALEPINAGE, recalculer_pose_calepinage
        from apps.ventes.models import Devis
        from core.events import pose_enregistree

        job = BackgroundJob.objects.create(company=self.societe, user=self.user, kind=KIND_CALEPINAGE)
        avant = Devis.objects.filter(pk=self.envoye.pk).values().get()
        refus = SimpleNamespace(refus={'code': 'couple', 'message': 'Couple module / onduleur refusé.'})
        with mock.patch('apps.calepinage.services.pose_pour_moteur.simuler_pose', simuler_pose), \
                mock.patch('apps.calepinage.services.layout.relancer_le_moteur',
                           return_value=refus) as conception, \
                mock.patch.object(pose_enregistree, 'send_robust', return_value=[]) as emission, \
                self.captureOnCommitCallbacks(execute=True):
            recalculer_pose_calepinage(job_id=job.pk, company_id=self.societe.pk,
                                       calepinage_id=self.calepinage.pk)
        conception.assert_not_called()
        self.assertEqual(Devis.objects.filter(pk=self.envoye.pk).values().get(), avant,
                         'la tâche ne touche jamais un devis envoyé')
        job.refresh_from_db()
        return job, emission

    def test_la_pose_est_resimulee_avec_son_materiel_meme_si_la_conception_refuse(self):
        job, emission = self._lancer(self._simuler())

        self.assertEqual(self.appels, [{}], 'aucun matériel imposé : celui du calepinage')
        self.assertEqual(job.statut, BackgroundJob.STATUT_DONE, job.message_erreur)
        self.calepinage.refresh_from_db()
        self.assertEqual(self.calepinage.resultat['simulation']['hash_entree'], 'b' * 64)
        # Résultat changé ⇒ le chiffrage des brouillons repart comme après une pose enregistrée.
        self.assertEqual(emission.call_count, 1)
        self.assertEqual(emission.call_args.kwargs['calepinage_id'], self.calepinage.pk)
        self.assertEqual(emission.call_args.kwargs['empreinte_pose'], 'c' * 64)

    def test_simulation_inchangee_ne_relance_aucun_chiffrage(self):
        job, emission = self._lancer(self._simuler(change=False))

        self.assertEqual(job.statut, BackgroundJob.STATUT_DONE, job.message_erreur)
        emission.assert_not_called()

    def test_lot41_conception_absente_remise_en_file_de_masse(self):
        """Lot 41 — simulation inchangée : le lead SANS conception rangée reçoit son premier calcul
        dans la file ``bulk`` ; une conception déjà rangée (même refusée) n'est pas recalculée."""
        from apps.ventes.models import ConceptionLead

        lead = Lead.objects.create(company=self.societe, nom='Lot 41', prenom='Absente', ville='Casablanca')
        Calepinage.objects.filter(pk=self.calepinage.pk).update(lead_id=lead.pk, client=None)
        with mock.patch('apps.ventes.tasks.task_relancer_conception.apply_async') as file:
            self._lancer(self._simuler(change=False))
        self.assertEqual(file.call_count, 1)
        self.assertEqual(file.call_args.kwargs['queue'], 'bulk')
        self.assertEqual(file.call_args.kwargs['kwargs']['lead_id'], lead.pk)

        cache.clear()  # le marqueur « en file » du premier passage
        ConceptionLead.ranger(lead=lead, etat='refus', marche='residentiel', option_retenue='', valeurs={},
                              refus={'code': 'refus_moteur', 'champ': '', 'message': 'x'}, empreinte='a' * 64,
                              niveau_regles=15, version_moteur='t')
        with mock.patch('apps.ventes.tasks.task_relancer_conception.apply_async') as file:
            self._lancer(self._simuler(change=False))
        file.assert_not_called()

    def test_pose_incomplete_echoue_nommee_sans_rien_relancer(self):
        def incomplete(calepinage, **options):
            return {'complete': False, 'manquants': [{'champ': 'onduleur_produit',
                                                      'motif': 'Aucun onduleur désigné.'}]}

        job, emission = self._lancer(incomplete)

        self.assertEqual(job.statut, BackgroundJob.STATUT_FAILED)
        self.assertEqual(job.message_erreur, 'Aucun onduleur désigné.')
        emission.assert_not_called()


class ConceptionRefuseeDiteTest(SimpleTestCase):
    """Lot 41 — « Simuler » : la simulation de la pose a réussi et la conception est refusée ; le job
    reste « terminé » et porte ``conception_refusee`` (``{champ, motif}``), ``null`` sinon."""

    def _publie(self, relance, sans_lead=False):
        from types import SimpleNamespace

        from apps.calepinage import tasks

        entete = {'hash_entree': 'h', 'calcule_le': '2026-12-18T10:00:00Z', 'duree_s': 2.5}
        job = mock.Mock(pk=3, company_id=1)
        with mock.patch('core.cache.set') as rangee:
            tasks._publier_succes(job, SimpleNamespace(pk=9), tasks.NATURE_SIMULATION, {}, entete,
                                  conception_refusee=tasks._refus_du_moteur(relance, sans_lead=sans_lead))
        job.marquer_termine.assert_called_once()  # jamais un échec : la simulation est faite
        charge = rangee.call_args.args[2]
        self.assertEqual(charge['elements'][0]['statut'], 'done')
        return charge['resultat']['conception_refusee']

    def test_le_refus_de_la_conception_est_porte_par_le_job_termine(self):
        from types import SimpleNamespace

        from apps.calepinage import tasks

        refus = {'code': 'refus_moteur', 'champ': 'panneau_produit_id', 'message': 'Couple incompatible.'}
        attendu = {'champ': 'panneau_produit_id', 'motif': tasks.MOTIF_RELANCE_REFUSEE % 'Couple incompatible.'}
        calcule = SimpleNamespace(conception=None, resultat=SimpleNamespace(refus=refus))
        self.assertEqual(self._publie(calcule), attendu)
        rangee = SimpleNamespace(resultat=None, conception=SimpleNamespace(etat='refus', refus=refus))
        self.assertEqual(self._publie(rangee), attendu)
        complete = SimpleNamespace(resultat=SimpleNamespace(refus=None),
                                   conception=SimpleNamespace(etat='complet', refus=None))
        self.assertIsNone(self._publie(complete))
        with open(CONTRAT_SIMULATION, encoding='utf-8') as fichier:
            exemple = json.load(fichier)['exemple_termine_conception_refusee']
        self.assertEqual(set(exemple['resultat']['conception_refusee']), set(attendu))
        self.assertEqual(exemple['statut'], 'done')

    def test_f28_4_sans_lead_le_refus_de_lieu_est_une_information(self):
        """F28-4 — calepinage SANS lead refusé faute de lieu (``localisation_inconnue``) : le job et ``GET resultat/``
        servent ``nature: 'information'`` et la phrase du moteur seule (contrat ``lot64_conception_sans_lead``) ; avec
        un lead, ou un autre refus sans lead, l'alerte « n'a pas pu » reste, sans ``nature``."""
        from types import SimpleNamespace

        from apps.calepinage import tasks
        from apps.calepinage.services import devis_retenu

        chemin = CONTRAT_SIMULATION.parent / 'calepinage_resultat.json'
        with open(chemin, encoding='utf-8') as fichier:
            attendu = json.load(fichier)['lot64_conception_sans_lead']['conception_refusee']
        alerte = tasks.MOTIF_RELANCE_REFUSEE
        lieu = {'code': 'localisation_inconnue', 'champ': 'ville', 'message': attendu['motif']}
        couple = {'code': 'couple_incompatible', 'champ': 'panneau_produit_id', 'message': 'Couple incompatible.'}
        for refus, sans_lead, servi in (
                (lieu, True, attendu),
                (lieu, False, {'champ': 'ville', 'motif': alerte % attendu['motif']}),
                (couple, True, {'champ': 'panneau_produit_id', 'motif': alerte % 'Couple incompatible.'})):
            with self.subTest(code=refus['code'], sans_lead=sans_lead):
                relance = SimpleNamespace(resultat=None, conception=SimpleNamespace(etat='refus', refus=refus))
                self.assertEqual(self._publie(relance, sans_lead=sans_lead), servi)
                with mock.patch.object(devis_retenu, 'conception_du_calepinage',
                                       return_value={'etat': 'refus', 'refus': refus}):
                    calepinage = SimpleNamespace(lead_id=None if sans_lead else 42)
                    self.assertEqual(devis_retenu.refus_de_la_conception(calepinage), servi)
