"""CAL23 — le calcul lourd en TÂCHE DE FOND (kind `calepinage`).

Ce qui est prouvé ici :

* au-delà du budget synchrone, ``moteur/calculer`` rend 202 avec un ``job_id``
  RÉEL (un ``BackgroundJob`` de kind ``calepinage``), pas une simple consigne ;
* le résultat se relit par le MÊME identifiant sur
  ``moteur/resultat/<job_id>/`` ;
* DEUX exécutions de la tâche sur le même job n'écrivent qu'UN seul résultat
  (idempotence : même entrée ⇒ même empreinte ⇒ même clé) ;
* une soumission MULTIPLE passe par le MÊME kind, et chaque élément réussit ou
  échoue SÉPARÉMENT et NOMMÉMENT ;
* un job d'une AUTRE société est introuvable (404), jamais « interdit ».

Le MOTEUR est simulé : ce fichier prouve la file, pas la géométrie.

Run :
    python manage.py test apps.calepinage.tests.test_moteur_async -v2
"""
import copy
from unittest import mock

from django.test import SimpleTestCase, TestCase, TransactionTestCase

from core.models import BackgroundJob

from .acal_livrables_helpers import sans_pvgis as setUpModule  # noqa: F401 — aucun appel PVGIS
from . import test_calx5_simulation as calx5
from .test_api_liste import BaseApiCalepinage
from .test_api_moteur import DOCUMENT, URL, CoutFactice

RESULTAT = {'schema_version': 1, 'repere': 'SITE-ESSAI', 'total_modules': 12,
            'kwc': 8.64, 'hash_entree': 'a' * 64, 'version_moteur': 'essai'}


def url_resultat(job_id):
    return f'/api/django/calepinage/moteur/resultat/{job_id}/'


class TacheDeFondTest(BaseApiCalepinage):
    def _lancer(self):
        """Force la bascule asynchrone et renvoie la réponse 202."""
        with mock.patch('apps.calepinage.moteur_service.cout_calepinage',
                        return_value=CoutFactice(synchrone=False)), \
                mock.patch('core.jobs.current_app.send_task'), \
                mock.patch('apps.calepinage.tasks.calculer_calepinage.delay'):
            return self.api.post(URL, DOCUMENT, format='json')

    def test_202_porte_un_job_reel(self):
        reponse = self._lancer()
        self.assertEqual(reponse.status_code, 202, reponse.data)
        job = BackgroundJob.objects.get(pk=reponse.data['job_id'])
        self.assertEqual(job.kind, 'calepinage')
        self.assertEqual(job.company_id, self.company.pk)
        self.assertEqual(job.user_id, self.user.pk)
        self.assertIsNone(reponse.data['resultat'])
        self.assertIn('cout_estime', reponse.data)

    def test_le_resultat_se_relit_par_le_meme_identifiant(self):
        from apps.calepinage.tasks import calculer_calepinage

        job_id = self._lancer().data['job_id']
        with mock.patch('apps.calepinage.moteur_service.calepinage_json',
                        return_value=dict(RESULTAT)):
            calculer_calepinage(job_id=job_id, entree=DOCUMENT)
        reponse = self.api.get(url_resultat(job_id))
        self.assertEqual(reponse.status_code, 200, reponse.data)
        self.assertEqual(reponse.data['statut'], BackgroundJob.STATUT_DONE)
        self.assertEqual(reponse.data['resultat']['total_modules'], 12)

    def test_deux_executions_n_ecrivent_qu_un_resultat(self):
        from apps.calepinage.tasks import calculer_calepinage, cle_resultat

        job_id = self._lancer().data['job_id']
        with mock.patch('apps.calepinage.moteur_service.calepinage_json',
                        return_value=dict(RESULTAT)):
            calculer_calepinage(job_id=job_id, entree=DOCUMENT)
            calculer_calepinage(job_id=job_id, entree=DOCUMENT)
        from core import cache as cache_tenant

        cle = cle_resultat(RESULTAT['hash_entree'],
                           RESULTAT['version_moteur'])
        self.assertIsNotNone(cache_tenant.get(self.company.pk, cle))
        self.assertEqual(
            BackgroundJob.objects.filter(kind='calepinage').count(), 1)
        elements = self.api.get(url_resultat(job_id)).data['elements']
        self.assertEqual(len(elements), 1)

    def test_soumission_multiple_meme_kind_issues_separees(self):
        from apps.calepinage.moteur_service import (
            erreurs_moteur_calepinage,
        )
        from apps.calepinage.tasks import calculer_calepinage

        entree_invalide, _ = erreurs_moteur_calepinage()
        job = BackgroundJob.objects.create(
            company=self.company, user=self.user, kind='calepinage')
        bon = dict(DOCUMENT, repere='PAN-A')
        mauvais = dict(DOCUMENT, repere='PAN-B')

        def calcul(document, **kwargs):
            if document.get('repere') == 'PAN-B':
                raise entree_invalide('Surface absente.')
            return dict(RESULTAT)

        with mock.patch('apps.calepinage.moteur_service.calepinage_json',
                        side_effect=calcul):
            calculer_calepinage(job_id=job.pk, entrees=[bon, mauvais])
        reponse = self.api.get(url_resultat(job.pk))
        elements = {e['repere']: e for e in reponse.data['elements']}
        self.assertEqual(elements['PAN-A']['statut'], 'done')
        self.assertEqual(elements['PAN-B']['statut'], 'failed')
        self.assertIn('Surface absente.', elements['PAN-B']['motif'])
        self.assertEqual(
            BackgroundJob.objects.filter(kind='calepinage').count(), 1)

    def test_cache_vide_echec_au_troisieme_passage(self):
        # ACAL1963 — le compte des livraisons est porté par une ligne durable :
        # le cache société vidé entre chaque livraison ne le remet pas à 1.
        # Mutant : revenir au cache seul ⇒ quatre calculs, jamais l'échec.
        from django.core.cache import cache

        from apps.calepinage import tasks
        from apps.calepinage.models import Calepinage

        class _Tue(BaseException):
            pass

        calepinage = Calepinage.objects.create(
            company=self.company, lead_id=self.lead.pk, titre='Tué 1963',
            roof_layout={})
        job = BackgroundJob.objects.create(
            company=self.company, user=self.user, kind='calepinage')
        issues = []
        with mock.patch('apps.calepinage.services.simulation.simuler_calepinage',
                        side_effect=_Tue) as calcul:
            for _ in range(4):
                cache.clear()
                try:
                    issues.append(tasks.simuler_calepinage(
                        job_id=job.pk, company_id=self.company.pk,
                        calepinage_id=calepinage.pk)['statut'])
                except _Tue:
                    issues.append('tue')
        self.assertEqual(issues[:3], ['tue', 'tue', 'failed'])
        self.assertEqual(calcul.call_count, 2)
        job.refresh_from_db()
        self.assertEqual(job.statut, BackgroundJob.STATUT_FAILED)

    def test_compteurs_de_livraison_anciens_supprimes_numerotation_intacte(self):
        # Revue lot 6 (ACAL1963) — la table reste bornée : un compteur de
        # livraison sans livraison depuis 48 h est supprimé à la livraison
        # suivante ; une séquence d'un autre usage n'est jamais touchée.
        import datetime

        from django.utils import timezone

        from core.models import SequenceCounter

        from apps.calepinage import tasks

        vieux = SequenceCounter.objects.create(
            company=self.company, cle=tasks.PREFIXE_COMPTEUR_LIVRAISONS + '1:1', dernier=2)
        autre = SequenceCounter.objects.create(company=self.company, cle='job', dernier=7)
        SequenceCounter.objects.filter(pk__in=[vieux.pk, autre.pk]).update(
            updated_at=timezone.now() - datetime.timedelta(hours=72))
        job = BackgroundJob.objects.create(
            company=self.company, user=self.user, kind='calepinage')
        self.assertEqual(tasks._livraison_de_trop(job), '')
        self.assertFalse(SequenceCounter.objects.filter(pk=vieux.pk).exists())
        self.assertTrue(SequenceCounter.objects.filter(pk=autre.pk).exists())

    def test_job_d_une_autre_societe_introuvable(self):
        job = BackgroundJob.objects.create(
            company=self.autre, user=self.user_autre, kind='calepinage')
        reponse = self.api.get(url_resultat(job.pk))
        self.assertEqual(reponse.status_code, 404)

    def test_sans_permission_403(self):
        job = BackgroundJob.objects.create(
            company=self.company, user=self.user, kind='calepinage')
        reponse = self.api_sans.get(url_resultat(job.pk))
        self.assertEqual(reponse.status_code, 403)

    def test_acal2115_le_suivi_d_un_job_en_cours_est_note_pas_celui_d_un_job_fini(self):
        # Le balayage s'arrête quand l'écran ne l'interroge plus : la lecture d'un job en file
        # ou en cours note son passage ; un job fini, non. Mutant : la note retirée ⇒ échec.
        from apps.calepinage import tasks

        en_cours = BackgroundJob.objects.create(
            company=self.company, user=self.user, kind='calepinage',
            statut=BackgroundJob.STATUT_RUNNING)
        fini = BackgroundJob.objects.create(
            company=self.company, user=self.user, kind='calepinage',
            statut=BackgroundJob.STATUT_DONE)
        for job in (en_cours, fini):
            self.assertEqual(self.api.get(url_resultat(job.pk)).status_code, 200)
        self.assertIsInstance(tasks._dernier_suivi(en_cours), float)
        self.assertIsNone(tasks._dernier_suivi(fini))


class BalayageEnCoursApiLibreTest(TransactionTestCase):
    """ACAL2115 (rejeu 20, suite) — après un balayage arrêté, l'API n'a pas répondu pendant plus de
    30 s. Ici la VRAIE tâche ``balayer_calepinage`` tourne dans un fil (PVGIS simulé lent : une
    case = ``CASE_S``) sur une vraie base : pendant le balayage puis après son arrêt (l'écran ne
    suit plus), le suivi, le détail et une écriture du MÊME calepinage répondent sans attendre —
    aucun verrou de ligne n'est tenu, aucun calcul ne tourne dans une requête.
    Mutant : la tâche tient ``select_for_update`` sur le calepinage pendant la grille ⇒ échec."""

    CASE_S = 1.5
    _client = staticmethod(BaseApiCalepinage._client)

    def setUp(self):
        BaseApiCalepinage.setUp(self)

    def _patcher(self, *args, **kwargs):
        rustine = mock.patch(*args, **kwargs)
        self.addCleanup(rustine.stop)
        return rustine.start()

    def test_acal2115_pendant_et_apres_le_balayage_l_api_repond_sans_attendre(self):
        import threading
        import time

        from django.db import connections

        from apps.calepinage import tasks
        from apps.calepinage.models import Calepinage

        from .test_calx155_appels_pvgis import (
            CORPS_ECRAN, _client_enregistre, _layout_champ_au_sol, _simuler_avec_mois)

        cal = Calepinage.objects.create(company=self.company, lead_id=self.lead.pk,
                                        titre='Champ 2115', roof_layout=_layout_champ_au_sol())
        job = BackgroundJob.objects.create(company=self.company, user=self.user, kind='calepinage')
        BackgroundJob.objects.filter(pk=job.pk).update(result_file_key=tasks.cle_job(job.pk, cal.pk))
        client, reseau = _client_enregistre()
        en_case, jamais, fils = threading.Event(), threading.Event(), set()

        def case(c, *, variante, client, **_extra):
            fils.add(threading.get_ident())
            en_case.set()
            jamais.wait(self.CASE_S)  # l'appel PVGIS lent
            return _simuler_avec_mois(c, variante=variante, client=client)

        self._patcher('apps.calepinage.services.balayage._simuler_point', side_effect=case)
        self._patcher('apps.calepinage.services.pvgis_serie.ClientPvgis', return_value=client)
        self._patcher('apps.calepinage.tasks.SUIVI_PERDU_S', 1.0)
        issue = {}

        def travail():
            try:
                issue.update(tasks.balayer_calepinage(job_id=job.pk, company_id=self.company.pk,
                                                      calepinage_id=cal.pk, corps=CORPS_ECRAN))
            finally:
                connections.close_all()

        fil = threading.Thread(target=travail, daemon=True)
        fil.start()
        self.addCleanup(fil.join, 60)
        self.assertTrue(en_case.wait(10), 'le balayage n’a pas démarré')
        detail = f'/api/django/calepinage/calepinages/{cal.pk}/'
        durees = {}

        def chrono(nom, appel):
            debut = time.monotonic()
            reponse = appel()
            durees[nom] = round(time.monotonic() - debut, 3)
            self.assertEqual(reponse.status_code, 200, (nom, getattr(reponse, 'data', None)))
            return reponse.data

        def trois_requetes(moment):
            chrono(moment + ' suivi', lambda: self.api.get(url_resultat(job.pk)))
            chrono(moment + ' détail', lambda: self.api.get(detail))
            chrono(moment + ' écriture', lambda: self.api.patch(
                detail, {'titre': 'Champ 2115 ' + moment}, format='json'))

        trois_requetes('pendant')
        limite = time.monotonic() + 20  # l'écran suit jusqu'à deux cases faites, puis se tait
        while time.monotonic() < limite:
            suivi = chrono('suivi', lambda: self.api.get(url_resultat(job.pk)))
            if suivi['progress_pct'] >= 35 or suivi['statut'] not in ('queued', 'running'):
                break
            jamais.wait(0.2)
        fil.join(30)
        self.assertFalse(fil.is_alive(), 'le balayage ne s’est pas arrêté')
        trois_requetes('après')

        lentes = {nom: duree for nom, duree in durees.items() if duree >= self.CASE_S / 2}
        self.assertEqual(lentes, {}, f'requête en attente du balayage : {durees}')
        self.assertEqual(fils, {fil.ident}, 'un calcul a tourné dans une requête')
        self.assertEqual(issue.get('statut'), 'done', issue)
        resultat = self.api.get(url_resultat(job.pk)).data['resultat']
        self.assertEqual((resultat['etat'], resultat['manque']['raison']), ('partiel', 'suivi'))
        self.assertEqual(len(resultat['grille']), len(reseau), 'un appel PVGIS après l’arrêt')


class LivraisonSansBaseTest(SimpleTestCase):
    """Revue lot 6 (ACAL1963) — une erreur de base pendant le compte des
    livraisons est un échec DIT, jamais une exception qui laisse le job « en
    cours » à 5 % ; le compte au-delà de la borne dit l'interruption."""

    def _job(self):
        from types import SimpleNamespace

        return SimpleNamespace(pk=7, company=object(), company_id=3, created_at=None)

    def test_erreur_de_base_echec_dit(self):
        from django.db import DatabaseError

        from apps.calepinage import tasks

        with mock.patch('core.models.SequenceCounter.next',
                        side_effect=DatabaseError('hors ligne')):
            self.assertEqual(tasks._livraison_de_trop(self._job()),
                             tasks.MOTIF_COMPTE_INDISPONIBLE)

    def test_purge_en_echec_la_livraison_reste_acceptee(self):
        # Revue lot 6 — la purge a son propre try : son erreur est journalisée
        # et ne change jamais le verdict du compte (déjà incrémenté).
        from django.db import DatabaseError

        from apps.calepinage import tasks

        with mock.patch('core.models.SequenceCounter.next', side_effect=[1, 3]), \
                mock.patch('core.models.SequenceCounter.objects') as objets:
            objets.filter.return_value.delete.side_effect = DatabaseError('interblocage')
            self.assertEqual(tasks._livraison_de_trop(self._job()), '')
            self.assertEqual(tasks._livraison_de_trop(self._job()), tasks.MOTIF_INTERROMPU)

    def test_au_dela_de_la_borne_interrompu_sinon_rien(self):
        from apps.calepinage import tasks

        with mock.patch('core.models.SequenceCounter.next', side_effect=[1, 3]), \
                mock.patch('core.models.SequenceCounter.objects') as objets:
            self.assertEqual(tasks._livraison_de_trop(self._job()), '')
            self.assertEqual(tasks._livraison_de_trop(self._job()), tasks.MOTIF_INTERROMPU)
        filtre = objets.filter.call_args.kwargs
        self.assertEqual(filtre['cle__startswith'], tasks.PREFIXE_COMPTEUR_LIVRAISONS)
        self.assertEqual(filtre['company_id'], 3)


class LimiteDeTempsDeLaSimulationTest(SimpleTestCase):
    """R27-7 — « Soft time limit (120s) exceeded for calepinage.relancer_moteur » alors que
    l'écran disait « 170 secondes » : la tâche du bouton Simuler n'avait pas de limite propre et
    héritait des 120 s globales. Toute tâche qui simule une pose porte la limite que DIT le
    message, lue de la même constante."""

    def test_r27_7_la_duree_dite_est_celle_appliquee_a_chaque_tache_qui_simule(self):
        from apps.calepinage import tasks

        self.assertIn(f'({tasks.LIMITE_DOUCE_SIMULATION_S} secondes)', tasks.MOTIF_TEMPS_DEPASSE)
        for tache in (tasks.relancer_moteur_calepinage, tasks.simuler_calepinage,
                      tasks.recalculer_pose_calepinage):
            with self.subTest(tache=tache.name):
                self.assertEqual(tache.soft_time_limit, tasks.LIMITE_DOUCE_SIMULATION_S)
                self.assertEqual(tache.time_limit, tasks.LIMITE_DURE_SIMULATION_S)


class CalculerEchecPublieSansBaseTest(SimpleTestCase):
    """ACAL1629 (suite) — sans base : ce que ``calculer_calepinage`` PUBLIE pour un élément en
    échec (``elements[i].motif``, lu par ``refusDepuisJob`` de l'écran, et ``message_erreur``) est
    une phrase en clair (D-ACAL-228) : jamais le texte brut d'une exception ni le code d'un
    garde-fou ; un refus déjà écrit pour l'utilisateur garde son texte."""

    def _publier(self, exception):
        from apps.calepinage import tasks
        from core import models as modeles_core

        job = mock.Mock(pk=11, company=mock.Mock(pk=3), company_id=3)
        publie = {}
        with mock.patch.object(modeles_core.BackgroundJob, 'objects') as jobs, \
                mock.patch.object(tasks, '_livraison_de_trop', return_value=''), \
                mock.patch('apps.calepinage.moteur_service.calepinage_json', side_effect=exception), \
                mock.patch('core.cache.set',
                           side_effect=lambda societe, cle, charge, **_: publie.update(charge)):
            jobs.filter.return_value.first.return_value = job
            issue = tasks.calculer_calepinage(job_id=11, entree=dict(DOCUMENT, repere='PAN-A'))
        (message_erreur,), _ = job.marquer_echec.call_args
        return issue, publie['elements'][0], message_erreur

    def test_erreur_inattendue_dit_une_phrase_jamais_l_exception(self):
        from apps.calepinage import tasks

        issue, element, message = self._publier(KeyError('zones'))
        self.assertEqual((issue['statut'], element['statut']), ('failed', 'failed'))
        self.assertEqual(element['motif'], tasks.MOTIF_CALCUL_ERREUR_INATTENDUE)
        self.assertTrue(element['motif'].startswith(
            'Le calcul du calepinage a échoué sur une erreur inattendue du serveur : relancez-le'))
        self.assertEqual(message, 'PAN-A : ' + element['motif'])
        for texte in (element['motif'], message):
            self.assertNotIn('KeyError', texte)
            self.assertNotIn("'zones'", texte)

    def test_garde_fou_dit_sa_phrase_sans_son_code(self):
        from core.calepinage.exceptions import CalepinageIncoherent

        phrase = 'Le pas entre rangées est plus court que la longueur du module.'
        _, element, message = self._publier(CalepinageIncoherent('echelle', 'K-12', phrase))
        # Le repère (panneau, obstacle) dit OÙ regarder : il reste ; seul le code du garde-fou part.
        self.assertEqual(element['motif'], 'K-12 : ' + phrase)
        self.assertEqual(message, 'PAN-A : K-12 : ' + phrase)
        for texte in (element['motif'], message):
            self.assertNotIn('[echelle]', texte)
        _, sans_repere, _ = self._publier(CalepinageIncoherent('echelle', None, phrase))
        self.assertEqual(sans_repere['motif'], phrase)

    def test_refus_d_entree_garde_sa_phrase(self):
        from apps.calepinage.moteur_service import erreurs_moteur_calepinage

        entree_invalide, _ = erreurs_moteur_calepinage()
        _, element, _ = self._publier(entree_invalide('Surface absente.'))
        self.assertEqual(element['motif'], 'Surface absente.')


class DernierEchecServiSansBaseTest(SimpleTestCase):
    """Lot 69 — la cause du dernier calcul refusé est servie par ``GET resultat/``
    (``simulation_automatique.dernier_echec``) : un rechargement de page redit le motif et le bon
    bouton, jamais « Calcul en cours ». Servie tant que rien ne tourne et que l'entrée du calcul est
    la même ; partie dès qu'un calcul réussit ou que l'entrée change. Sans base : cache en mémoire."""

    EMPREINTE = 'a' * 64

    def setUp(self):
        import json
        import pathlib

        echantillon = json.loads((pathlib.Path(__file__).resolve().parents[1] / 'contract_samples'
                                  / 'calepinage_resultat.json').read_text(encoding='utf-8'))
        self.attendu = echantillon['lot69_dernier_echec']
        self.cache = {}
        self.en_cours = None
        rustines = [
            mock.patch('core.cache.get', side_effect=lambda societe, cle, defaut=None: self.cache.get(
                (societe, cle), defaut)),
            mock.patch('core.cache.set', side_effect=lambda societe, cle, valeur, **_: self.cache.__setitem__(
                (societe, cle), valeur)),
            mock.patch('core.cache.invalidate', side_effect=lambda societe, cles: [
                self.cache.pop((societe, cle), None) for cle in cles]),
            mock.patch('apps.calepinage.services.simulation_auto.simulation_automatique_en_cours',
                       side_effect=lambda calepinage: self.en_cours),
            mock.patch('apps.calepinage.services.simulation_auto._reprise_de_cette_pose', return_value=None),
            mock.patch('apps.calepinage.services.simulation.construire_contexte',
                       side_effect=lambda calepinage: ({}, {'hash_entree': self.EMPREINTE})),
        ]
        for rustine in rustines:
            rustine.start()
            self.addCleanup(rustine.stop)
        self.calepinage = mock.Mock(pk=41, company_id=3, lead_id=None,
                                    resultat={'simulation': {'hash_entree': 'b' * 64}})

    def _etat(self, empreinte=EMPREINTE):
        from apps.calepinage.services.simulation_auto import etat_simulation_automatique

        return etat_simulation_automatique(self.calepinage, empreinte)

    def _echec_de_la_relance(self):
        from apps.calepinage import tasks

        echec = self.attendu['dernier_echec']
        job = mock.Mock(pk=11, company_id=3)
        with mock.patch.object(tasks, '_publier_echec') as publie:
            tasks._publier_echec_du_calcul(job, self.calepinage, echec['champ'], echec['motif'])
        publie.assert_called_once_with(job, self.calepinage, echec['champ'], echec['motif'])
        return job

    def test_echec_non_suivi_redit_au_chargement_comme_le_contrat(self):
        self.assertIsNone(self._etat()['dernier_echec'])
        self._echec_de_la_relance()
        etat = self._etat()
        self.assertEqual(sorted(etat), sorted(self.attendu))
        # Lot 73 (P87-2) — ``le`` est l'heure réelle de l'échec : présente, et hors de la comparaison au contrat.
        self.assertTrue(etat['dernier_echec'].pop('le'))
        sans_heure = {k: v for k, v in self.attendu['dernier_echec'].items() if k != 'le'}
        attendu = {**self.attendu, 'dernier_echec': sans_heure}
        self.assertEqual(etat, attendu)

    def test_un_calcul_en_cours_ne_redit_pas_l_echec(self):
        self._echec_de_la_relance()
        self.en_cours = 99
        etat = self._etat()
        self.assertTrue(etat['en_cours'])
        self.assertIsNone(etat['dernier_echec'])

    def test_l_entree_changee_ou_la_simulation_a_jour_efface_l_echec(self):
        self._echec_de_la_relance()
        self.assertIsNone(self._etat(empreinte='c' * 64)['dernier_echec'])
        self.calepinage.resultat = {'simulation': {'hash_entree': self.EMPREINTE}}
        self.assertIsNone(self._etat()['dernier_echec'])

    def test_un_calcul_reussi_oublie_l_echec(self):
        from apps.calepinage import tasks

        job = self._echec_de_la_relance()
        self.assertIsNotNone(self._etat()['dernier_echec'])
        job.marquer_termine = mock.Mock()
        tasks._publier_succes(job, self.calepinage, tasks.NATURE_SIMULATION, {}, {'hash_entree': 'd' * 64})
        self.assertIsNone(self._etat()['dernier_echec'])

    def test_l_echec_est_publie_avant_d_etre_range(self):
        # Après la limite douce il reste 10 s : si le rangement (qui reconstruit tout le contexte)
        # passait avant et dépassait, le job resterait « en cours ». Publié d'abord, rangé ensuite.
        from apps.calepinage import tasks
        from apps.calepinage.services import simulation_auto

        ordre = mock.Mock()
        with mock.patch.object(tasks, '_publier_echec', ordre.publie), \
                mock.patch.object(simulation_auto, 'noter_dernier_echec', ordre.range):
            tasks._publier_echec_du_calcul(mock.Mock(pk=11), self.calepinage, 'simulation', 'Refus.')
        self.assertEqual([appel[0] for appel in ordre.mock_calls], ['publie', 'range'])

    def test_un_rangement_qui_leve_ne_change_pas_l_etat_publie(self):
        from apps.calepinage import tasks

        job = mock.Mock(pk=11, company_id=3)
        with mock.patch('apps.calepinage.services.simulation.construire_contexte',
                        side_effect=TimeoutError('trop long')), \
                mock.patch('apps.calepinage.services.simulation_auto.logger'), \
                mock.patch.object(tasks, '_publier_echec') as publie:
            tasks._publier_echec_du_calcul(job, self.calepinage, 'simulation', 'Refus.')
        publie.assert_called_once_with(job, self.calepinage, 'simulation', 'Refus.')
        self.assertEqual(self.cache, {})

    def test_empreinte_illisible_rien_n_est_range(self):
        from apps.calepinage.services import simulation_auto

        with mock.patch('apps.calepinage.services.simulation.construire_contexte', side_effect=ValueError('x')), \
                self.assertLogs('apps.calepinage.services.simulation_auto', level='ERROR'):
            simulation_auto.noter_dernier_echec(self.calepinage, 'simulation', 'Refus.')
        self.assertEqual(self.cache, {})


class EmpreinteOnduleurProposeTest(TestCase):
    """Lot 69 (cœur de la correction de ``pose_pour_moteur.simuler_pose``) — onduleur seulement PROPOSÉ
    (2 dans la conception du moteur, 7 pris par le devis) : la simulation du moteur range l'empreinte
    d'entrée de l'onduleur 7, celle que ``GET resultat/`` recalcule (``construire_contexte``)."""

    def setUp(self):
        from authentication.models import Company

        from apps.calepinage.models import Calepinage
        from apps.crm.models import Lead

        societe = Company.objects.create(nom='Lot69 empreinte', slug='lot69-empreinte')
        lead = Lead.objects.create(company=societe, nom='Toiture empreinte')
        self.calepinage = Calepinage.objects.create(company=societe, lead_id=lead.pk, titre='Pose empreinte',
                                                    roof_layout=calx5.LAYOUT, layout_hash='e' * 64)

    def test_l_empreinte_rangee_est_celle_de_get_resultat(self):
        """Résolution RÉELLE du matériel (``electrique.resoudre_materiel``, ``equipements.materiel_retenu``) ;
        seuls le catalogue, la conception rangée et ``onduleur_du_devis`` sont des doublures."""
        from types import SimpleNamespace

        from apps.calepinage.services import electrique
        from apps.calepinage.services.pose_pour_moteur import simuler_pose

        from .acal_livrables_helpers import _reglages_du_cas

        lus = []

        def produit(_societe, identifiant):
            lus.append(identifiant)
            return SimpleNamespace(pk=identifiant, sku=None)

        def fiche(produit_lu):
            return dict(calx5.MODULE if produit_lu.pk == 1 else calx5.ONDULEUR)

        conception = {'produits': {'module': 1, 'onduleur': 2}, 'nombre_onduleurs': None, 'longueur': None,
                      'avertissements': (), 'sans_fiche': ()}
        # Lot 70 — la conception doublée là où ``resoudre_materiel`` la lit : ``electrique`` l'importe par
        # son nom (``from .equipements import materiel_de_la_conception``) et la passe à ``materiel_retenu`` ;
        # doublée sur ``equipements`` seul, la relecture lisait la VRAIE conception (aucune en base, module
        # absent) quand la simulation recevait le module 1 du moteur : deux matériels, deux empreintes.
        with mock.patch('apps.calepinage.services.electrique.parametres_societe', side_effect=_reglages_du_cas), \
                mock.patch('apps.stock.selectors.get_produit_scoped', side_effect=produit), \
                mock.patch('apps.stock.selectors.specs_for_produit', side_effect=fiche), \
                mock.patch.object(electrique, '_designation', side_effect=lambda p: 'Produit %s' % p.pk), \
                mock.patch.object(electrique, 'famille_de_l_onduleur', return_value=''), \
                mock.patch('apps.calepinage.services.equipements.materiel_de_la_conception',
                           return_value=conception), \
                mock.patch.object(electrique, 'materiel_de_la_conception', return_value=conception), \
                mock.patch('apps.calepinage.services.devis_apercu.onduleur_du_devis', return_value=7), \
                mock.patch('apps.calepinage.services.pose_pour_moteur.onduleur_du_devis', return_value=7):
            sortie = simuler_pose(self.calepinage, materiel={'module': 1, 'onduleur': 2},
                                  client=calx5._ClientRejoue())
            relu = calx5.service.construire_contexte(self.calepinage)[1]['hash_entree']
        self.assertTrue(sortie['complete'])
        self.assertIn(7, lus)
        self.assertNotIn(2, lus)
        self.assertTrue(sortie['hash_entree'])
        self.assertEqual(sortie['hash_entree'], relu)


class EmpreinteOnduleurProposeSansBaseTest(SimpleTestCase):
    """Lot 70 — sans base : le matériel que ``simuler_pose`` passe à la simulation (module 1 du moteur,
    onduleur cédé au devis) et celui que relit le verdict de péremption (``electrique.
    _entrees_de_simulation``, l'empreinte comparée à ``resultat.simulation.hash_entree``) donnent la MÊME
    empreinte quand la conception rangée porte ce module. Seuls le catalogue, la conception, l'onduleur
    du devis et la grille horaire de la société sont des doublures ; la résolution est réelle."""

    #: Où la conception est doublée : là où ``electrique.resoudre_materiel`` la lit.
    CONCEPTION = 'apps.calepinage.services.electrique.materiel_de_la_conception'

    def _empreintes(self):
        from types import SimpleNamespace

        from apps.calepinage.services import electrique, pose_pour_moteur
        from apps.calepinage.services.simulation import empreinte_simulation

        pivot = calx5._Calepinage(layout=copy.deepcopy(calx5.LAYOUT))
        pivot.company = SimpleNamespace(pk=1)
        conception = {'produits': {'module': 1, 'onduleur': 2}, 'nombre_onduleurs': None, 'longueur': None,
                      'avertissements': (), 'sans_fiche': ()}
        simules = []

        def arret(_calepinage, materiel=None):
            simules.append(materiel)  # le matériel même que ``simuler_calepinage`` recevrait
            return None, None, [{'champ': 'essai', 'motif': 'arrêt avant la simulation', 'cible': None}]

        with mock.patch('apps.stock.selectors.get_produit_scoped',
                        side_effect=lambda _societe, pk: SimpleNamespace(pk=pk, sku=None)), \
                mock.patch('apps.stock.selectors.specs_for_produit',
                           side_effect=lambda p: dict(calx5.MODULE if p.pk == 1 else calx5.ONDULEUR)), \
                mock.patch.object(electrique, '_designation', side_effect=lambda p: 'Produit %s' % p.pk), \
                mock.patch.object(electrique, 'famille_de_l_onduleur', return_value=''), \
                mock.patch.object(electrique, 'parametres_societe', return_value=calx5.REGLAGES), \
                mock.patch('apps.calepinage.services.batterie.heures_tarif_societe', return_value=None), \
                mock.patch('apps.calepinage.services.site._fuseau_du_profil', return_value=None), \
                mock.patch(self.CONCEPTION, return_value=conception), \
                mock.patch('apps.calepinage.services.devis_apercu.onduleur_du_devis', return_value=7), \
                mock.patch.object(pose_pour_moteur, 'onduleur_du_devis', return_value=7), \
                mock.patch.object(pose_pour_moteur, '_manquants', side_effect=arret):
            pose_pour_moteur.simuler_pose(pivot, materiel={'module': 1, 'onduleur': 2})
            rangee, relue = (
                empreinte_simulation(pivot, document=document, donnees=donnees, materiel=materiel,
                                     reglages=calx5.REGLAGES)
                for donnees, document, materiel, _ in (
                    electrique._entrees_de_simulation(pivot, materiel=simules[0]),
                    electrique._entrees_de_simulation(pivot)))
            relu = electrique.resoudre_materiel(pivot.company, {}, calepinage=pivot)
        return simules[0], relu, rangee, relue

    def test_la_simulation_rangee_n_est_pas_perimee_a_sa_naissance(self):
        simule, relu, rangee, relue = self._empreintes()
        self.assertEqual(simule['produits'], {'module': 1, 'onduleur': 7, 'optimiseur': None})
        self.assertEqual(relu['produits'], simule['produits'])
        self.assertEqual(rangee, relue)


class PoseALaMainSansBaseTest(SimpleTestCase):
    """ACAL2167 (D-ACAL-318) — l'outil n'écrit plus ``neededPanels`` pour un pan automatique : « posé à la
    main » se lit pareil sur le document qui le porte encore et sur celui qui ne le porte plus."""

    @staticmethod
    def _pan(poses, demandes=None, auto=True, marque=None):
        geometrie = {'count': poses}
        if marque is not None:
            geometrie['poseManuelle'] = marque
        pan = {'neededAuto': auto, 'geometry': geometrie}
        if demandes is not None:
            pan['neededPanels'] = demandes
        return pan

    def _lue(self, *pans):
        from apps.calepinage.services.pose_pour_moteur import _a_la_main
        return _a_la_main({'zones': list(pans)}, sum(pan['geometry']['count'] for pan in pans))

    def test_pan_automatique_sans_nombre_a_cote_d_un_pan_a_la_main_d_avant_la_marque(self):
        manuel = self._pan(8, 8, auto=False)
        self.assertIs(self._lue(self._pan(12, 12), manuel), False)  # ancien document
        self.assertIs(self._lue(self._pan(12), manuel), False)  # le même, sans le nombre (l'ancienne somme : vrai)
        self.assertIs(self._lue(self._pan(12, marque=False), manuel), False)  # le pan automatique réédité, marqué
        # Une vraie différence sur le pan réglé à la main se lit toujours, avec ou sans le nombre du pan automatique.
        for automatique in (self._pan(12, 12), self._pan(12)):
            self.assertIs(self._lue(automatique, self._pan(7, 8, auto=False)), True)

    def test_document_ancien_qui_porte_ses_nombres_garde_sa_reponse(self):
        # L'outil le réécrit tel quel tant que le pan n'est pas édité : 10 posés pour 14 demandés reste vrai…
        self.assertIs(self._lue(self._pan(10, 14)), True)
        self.assertIs(self._lue(self._pan(10, 14), self._pan(8, 8)), True)
        self.assertIs(self._lue(self._pan(10, 14), self._pan(8, marque=False)), True)  # …même si l'AUTRE pan est édité
        self.assertIs(self._lue(self._pan(12, 12)), False)

    def test_document_nouveau_la_marque_fait_foi_avec_ou_sans_le_nombre(self):
        for demandes in (None, 14):
            self.assertIs(self._lue(self._pan(10, demandes, marque=False)), False)
            self.assertIs(self._lue(self._pan(10, demandes, marque=False), self._pan(8, marque=True)), True)


class PoseServieKwcTest(BaseApiCalepinage):
    """ACAL2018 — la pose servie au moteur porte le kWc de la fiche du module posé."""

    def test_acal2018_pose_servie_porte_le_kwc_de_la_fiche_du_module(self):
        """ACAL2018 — ``pose_servie`` rend ``kwc`` = modules posés × Pmax de la fiche déclarée / 1000."""
        import copy

        from apps.calepinage.models import Calepinage
        from apps.calepinage.services.pose_pour_moteur import pose_servie

        from .acal_livrables_helpers import patch_materiel

        layout = copy.deepcopy(calx5.LAYOUT)
        layout['modules'] = [{'id': 'm710', 'pmaxWc': 710}]
        layout['zones'][0]['geometry']['moduleId'] = 'm710'
        calepinage = Calepinage.objects.create(company=self.company, lead_id=self.lead.pk, titre='Pose 2018',
                                               roof_layout=layout, layout_hash='e' * 64)
        with patch_materiel():
            pose = pose_servie(self.company, calepinage.pk)
        self.assertEqual(pose['nb_panneaux'], 12)
        self.assertAlmostEqual(pose['kwc'], 12 * 710 / 1000)

    def test_acal2175_un_champ_au_sol_porte_le_compte_de_sa_pose(self):
        """ACAL2175 — un champ au sol (``zones`` vide, pose dans ``poseSurfaces``) n'a aucun compte
        demandé par la facture : sa pose, même incomplète pour la simulation, donne la taille
        (``a_la_main``), avec son compte RÉEL. Sans panneau posé : rien ; un toit garde sa marque."""
        from apps.calepinage.models import Calepinage
        from apps.calepinage.services.pose_pour_moteur import pose_servie

        def servie(poses, zones=()):
            layout = {'version': 2, 'pin': {'lat': 33.5731, 'lng': -7.5898}, 'zones': list(zones), 'poseSurfaces': [{
                'id': 'champ-1', 'kind': 'sol', 'label': 'Champ', 'moduleWc': 710, 'tiltDeg': 20,
                'rowAzimuthDeg': 90, 'engine': {'modules': poses}}]}
            calepinage = Calepinage.objects.create(company=self.company, lead_id=self.lead.pk, titre='Pose 2175',
                                                   roof_layout=layout, layout_hash='e' * 64)
            pose = pose_servie(self.company, calepinage.pk)
            return pose['nb_panneaux'], pose['complete'], pose['a_la_main']

        toit = copy.deepcopy(calx5.LAYOUT)['zones'][0]
        toit['geometry']['poseManuelle'] = False
        self.assertEqual(servie(408), (408, False, True))
        self.assertEqual(servie(0), (0, False, False))
        self.assertEqual(servie(408, [toit]), (420, False, False))  # toit posé par l'outil : sa marque décide

    def test_acal2095_le_couple_est_juge_sur_les_chaines_de_la_pose(self):
        """ACAL2095 — ``refus_du_couple_sur_la_pose`` : aucun refus pour une pose dont les chaînes
        tiennent dans l'onduleur ; le refus bloquant d'une chaîne hors plage ; ``None`` pour un
        autre onduleur que celui de la pose (l'appelant garde son contrôle d'avant)."""
        import copy

        from apps.calepinage.models import Calepinage
        from apps.calepinage.services.pose_pour_moteur import refus_du_couple_sur_la_pose

        from .acal_livrables_helpers import MATERIEL, patch_materiel

        calepinage = Calepinage.objects.create(company=self.company, lead_id=self.lead.pk, titre='Pose 2095',
                                               roof_layout=copy.deepcopy(calx5.LAYOUT), layout_hash='e' * 64)

        def juger(onduleur_produit=2, **fiche):
            materiel = dict(MATERIEL, produits={'module': 1, 'onduleur': 2},
                            onduleur=dict(MATERIEL['onduleur'], **fiche))
            with patch_materiel(), mock.patch('apps.calepinage.services.electrique.resoudre_materiel',
                                              return_value=materiel):
                return refus_du_couple_sur_la_pose(self.company, calepinage.pk, 1, onduleur_produit)

        self.assertEqual(juger(), [])
        self.assertIsNone(juger(onduleur_produit=7))
        self._cablage_de_la_pose(calepinage, dict(MATERIEL, produits={'module': 1, 'onduleur': 2}))
        refus = juger(v_max_abs=45.0)  # un seul module dépasse déjà : aucune chaîne possible
        self.assertEqual(len(refus), 1)
        # La tension par grand froid dépend de la température minimale du site (réglage de la base) : on
        # n'en fige pas la valeur, seulement la phrase lue sur la pose et la limite de l'onduleur.
        self.assertRegex(refus[0], r'^pose relue — par grand froid, la tension des panneaux \(\d+,\d V\) '
                                   r'dépasse ce que cet onduleur supporte \(45,0 V\)$')

    def _cablage_de_la_pose(self, calepinage, materiel):
        """D-ACAL-278 — la même lecture donne le compte posé et les chaînes servies ; un document chiffré
        qui ne porte pas toute la pose (surfaces choisies) donne SON compte, sans chaîne."""
        from apps.calepinage import selectors
        from apps.calepinage.services.mesures import mesures_du_document
        from apps.calepinage.services.pose_pour_moteur import cablage_de_la_pose

        from .acal_livrables_helpers import patch_materiel

        poses = mesures_du_document(calepinage.roof_layout)['modules']
        with patch_materiel(), mock.patch('apps.calepinage.services.electrique.resoudre_materiel',
                                          return_value=materiel):
            pose = cablage_de_la_pose(self.company, calepinage.pk)
            affectation = selectors.resultat_servi(calepinage)['electrique']['affectation']
            partiel = cablage_de_la_pose(self.company, calepinage.pk, {'zones': []})
        raccordes = [(ligne['onduleur'], ligne['chaine']) for ligne in affectation if ligne['chaine'] is not None]
        self.assertTrue(raccordes)
        self.assertEqual((pose['nb_panneaux'], pose['raccordes'], pose['nb_chaines'], pose['jugee']),
                         (poses, len(raccordes), len(set(raccordes)), True))
        self.assertIsNone(partiel)  # aucun panneau chiffré : aucune pose

    def test_lot41_phase_saisie_du_lead(self):
        """Lot 41 — ``phase_saisie_du_lead`` : la phase des Saisies électriques du calepinage OUVERT
        du lead (le plus récent s'il en reste plusieurs, celui que le moteur lit) ; ``None`` sans saisie."""
        from apps.calepinage.models import Calepinage
        from apps.calepinage.selectors_devis import phase_saisie_du_lead

        def calepinage(phases, **champs):
            return Calepinage.objects.create(company=self.company, lead_id=self.lead.pk, titre='Pose phase',
                                             resultat={'entree_electrique': {'phases': phases}}, **champs)

        self.assertIsNone(phase_saisie_du_lead(self.company, self.lead.pk))
        calepinage(None)
        self.assertIsNone(phase_saisie_du_lead(self.company, self.lead.pk))
        premier = calepinage(1)
        self.assertEqual(phase_saisie_du_lead(self.company, self.lead.pk), 'monophase')
        self.assertIsNone(phase_saisie_du_lead(self.autre, self.lead.pk))  # jamais hors de la société
        dernier = calepinage(3)
        self.assertEqual(phase_saisie_du_lead(self.company, self.lead.pk), 'triphase')  # le plus récent
        Calepinage.objects.filter(pk=dernier.pk).delete()
        self.assertEqual(phase_saisie_du_lead(self.company, self.lead.pk), 'monophase')
        Calepinage.objects.filter(pk=premier.pk).delete()
        self.assertIsNone(phase_saisie_du_lead(self.company, self.lead.pk))


class MemeResultatParLesDeuxCheminsTest(TestCase):
    """ACAL2019 — l'enregistrement (file du moteur) et le bouton rendent le même résultat."""

    setUp = calx5.SimulationAutomatiqueTest.setUp
    _enregistrer = calx5.SimulationAutomatiqueTest._enregistrer
    _jobs = calx5.SimulationAutomatiqueTest._jobs
    _niveau = calx5.SimulationParLeMoteurTest._niveau
    _cliquer_simuler = calx5.SimulationParLeMoteurTest._cliquer_simuler
    _hash_servi = calx5.SimulationParLeMoteurTest._hash_servi

    def _enregistrer_puis_executer_la_file(self):
        """Enregistre la pose au niveau 15 puis JOUE la relance que l'enregistrement a mise en file."""
        import contextlib
        from types import SimpleNamespace

        from django.core.cache import cache

        from apps.ventes import tasks as taches_ventes
        from apps.ventes.conception import moteur
        from apps.ventes.domain.taille import AutoDevisError

        from .acal_livrables_helpers import patch_materiel

        base_de_la_pose = moteur._base_de_la_pose

        def calcul_du_marche(resultat, lead, company, entrees, **_options):
            base_de_la_pose(resultat, SimpleNamespace(), company)
            raise AutoDevisError('Calcul du marché hors de cet essai.')

        cache.clear()
        self.addCleanup(cache.clear)
        with contextlib.ExitStack() as pile:
            for gestionnaire in (self._niveau(15), patch_materiel(),
                                 mock.patch.object(calx5.service, 'ClientPvgis', calx5._ClientRejoue),
                                 mock.patch.object(moteur, 'refus_localisation', return_value=None),
                                 mock.patch.object(moteur, '_residentiel', calcul_du_marche),
                                 mock.patch.object(moteur, '_ci', calcul_du_marche)):
                pile.enter_context(gestionnaire)
            relance = pile.enter_context(mock.patch.object(taches_ventes.task_relancer_conception, 'apply_async'))
            self._enregistrer(calx5.LAYOUT)
            relance.assert_called_once()
            taches_ventes.task_relancer_conception(**relance.call_args.kwargs['kwargs'])

    def test_acal2019_enregistrement_et_bouton_rendent_la_meme_simulation_pour_la_meme_pose(self):
        """ACAL2019 — même pose : la relance de l'enregistrement et le bouton écrivent même hash, même production."""
        from apps.calepinage.services.simulation import CLE_SIMULATION

        self._enregistrer_puis_executer_la_file()
        self.calepinage.refresh_from_db()
        par_l_enregistrement = ((self.calepinage.resultat or {}).get(CLE_SIMULATION) or {}).get('hash_entree')
        self.assertTrue(par_l_enregistrement)  # la relance en file a bien simulé la pose
        production = self.calepinage.resultat['production']['total']['p50_kwh']
        self.assertEqual(par_l_enregistrement, self._hash_servi())

        self.calepinage.resultat = {}
        self.calepinage.save(update_fields=['resultat'])
        job, charge = self._cliquer_simuler()
        self.assertEqual(job.statut, job.STATUT_DONE, job.message_erreur)
        # Lot 41 — la pose est simulée, le moteur de cet essai refuse la conception : le job reste
        # « terminé » et le DIT (clé du contrat ``exemple_termine_conception_refusee``).
        self.assertEqual(charge['resultat']['conception_refusee'], {
            'champ': 'conception',
            'motif': "Le moteur n'a pas pu recalculer cette conception : Calcul du marché hors de cet essai."})
        self.calepinage.refresh_from_db()
        self.assertEqual(self.calepinage.resultat[CLE_SIMULATION]['hash_entree'], par_l_enregistrement)
        self.assertEqual(self.calepinage.resultat['production']['total']['p50_kwh'], production)

    def test_lot70_prix_manquant_ne_bloque_pas_la_production(self):
        """Lot 70 (parcours commerciale) — le marché refuse AVANT de simuler la pose (prix C&I à renseigner) :
        la simulation aboutit quand même, même hash et même production que le chemin sain, et le prix
        manquant est dit à part (``conception_refusee``), jamais en échec du calcul."""
        from apps.calepinage.services.simulation import CLE_SIMULATION
        from apps.ventes.conception import moteur
        from apps.ventes.domain.etude_ci import CODE_PRIX_A_RENSEIGNER
        from apps.ventes.domain.taille import AutoDevisError

        self._enregistrer_puis_executer_la_file()
        self.calepinage.refresh_from_db()
        sain = self.calepinage.resultat[CLE_SIMULATION]['hash_entree']
        production = self.calepinage.resultat['production']['total']['p50_kwh']

        def prix_a_renseigner(*_args, **_options):  # sans ``_base_de_la_pose`` : la pose n'est jamais lue
            # Lot 69 (parcours-refus) : le VRAI refus porte son code (``etude_ci.refus_devis_auto_ci``) ;
            # seul ce code laisse simuler la pose.
            raise AutoDevisError('Prix à renseigner avant un devis automatique C&I : Pose des modules.',
                                 code=CODE_PRIX_A_RENSEIGNER)

        self.calepinage.resultat = {}
        self.calepinage.save(update_fields=['resultat'])
        job, charge = self._cliquer_simuler(mock.patch.object(moteur, '_residentiel', prix_a_renseigner),
                                            mock.patch.object(moteur, '_ci', prix_a_renseigner))
        self.assertEqual(job.statut, job.STATUT_DONE, job.message_erreur)
        self.assertIn('Prix à renseigner', charge['resultat']['conception_refusee']['motif'])
        self.calepinage.refresh_from_db()
        self.assertEqual(self.calepinage.resultat[CLE_SIMULATION]['hash_entree'], sain)
        self.assertEqual(self.calepinage.resultat['production']['total']['p50_kwh'], production)
        self.assertEqual(sain, self._hash_servi())

    def test_lot42_reenregistrer_la_meme_pose_ne_perime_pas_la_simulation(self):
        """Lot 42 (R42-6) — « Générer le devis » enregistre la pose avant sa demande : renvoyer la MÊME
        pose (jusqu'à l'état d'écran volatil : pan actif, heure du soleil affichée) ne périme pas la
        simulation rangée, ne remet rien en file et ne réécrit pas le résultat."""
        from apps.calepinage.services.simulation import CLE_SIMULATION
        from apps.ventes import tasks as taches_ventes

        self._enregistrer_puis_executer_la_file()
        self.calepinage.refresh_from_db()
        simulation = dict(self.calepinage.resultat[CLE_SIMULATION])
        production = self.calepinage.resultat['production']['total']['p50_kwh']
        self.assertEqual(simulation['hash_entree'], self._hash_servi())
        renvoyee = dict(calx5.LAYOUT, activeAreaId='pan-affiche', scene={'sunDay': 172, 'sunHour': 12})
        with self._niveau(15), mock.patch.object(taches_ventes.task_relancer_conception, 'apply_async') as relance:
            depart = self._enregistrer(renvoyee)
        relance.assert_not_called()
        depart.assert_not_called()
        self.calepinage.refresh_from_db()
        self.assertEqual(self.calepinage.resultat[CLE_SIMULATION], simulation)
        self.assertEqual(self.calepinage.resultat['production']['total']['p50_kwh'], production)
        self.assertEqual(self._hash_servi(), simulation['hash_entree'])  # « Simulation à jour », toujours

    def test_lot42_un_echec_de_simulation_garde_le_resultat_precedent(self):
        """Lot 42 (S3-1) — un échec PASSAGER de la simulation de la pose (délai dépassé, source météo
        injoignable) n'écrit rien : ni conception de repli (rouge avant : une version de plus, calculée
        sur la production de la ville, qui périmait le résultat servi), ni résultat ; le job dit
        l'échec et ``GET resultat/`` sert toujours la simulation d'avant. Un refus NOMMÉ (saisie
        manquante) garde le comportement d'avant : la conception est rangée."""
        from celery.exceptions import SoftTimeLimitExceeded
        from django.apps import apps as registre

        from apps.calepinage.services.electrique import resultat_calepinage
        from apps.calepinage.services.pvgis_serie import PvgisIndisponible
        from apps.calepinage.services.simulation import CLE_SIMULATION, SimulationRefusee
        from apps.ventes.conception import porte_calepinage

        from .acal_livrables_helpers import patch_materiel

        conceptions = registre.get_model('ventes', 'ConceptionLead').objects.filter(company=self.societe)
        self._enregistrer_puis_executer_la_file()
        self.calepinage.refresh_from_db()
        range_avant = copy.deepcopy(self.calepinage.resultat)
        injoignable = SimulationRefusee('PVGIS est injoignable.', champ='meteo')
        injoignable.__cause__ = PvgisIndisponible('PVGIS est injoignable.')

        def jouer(erreur):
            """« Simuler » quand le moteur juge qu'il doit re-simuler la pose, et que cela échoue."""
            avant = conceptions.count()
            job, _charge = self._cliquer_simuler(
                mock.patch('apps.calepinage.selectors_devis.productible_pose_du_calepinage', return_value=None),
                mock.patch.object(porte_calepinage, 'simuler_la_pose', side_effect=erreur))
            self.assertEqual(job.statut, job.STATUT_FAILED)
            self.assertTrue(job.message_erreur)
            self.calepinage.refresh_from_db()
            self.assertEqual(self.calepinage.resultat, range_avant)
            return conceptions.count() - avant

        for erreur in (SoftTimeLimitExceeded(), injoignable):
            with self.subTest(erreur=type(erreur).__name__):
                self.assertEqual(jouer(erreur), 0)
                with self._niveau(15), patch_materiel():
                    servi = resultat_calepinage(self.calepinage)
                self.assertTrue(servi['simule'])
                self.assertEqual(servi['calcule_le'], range_avant[CLE_SIMULATION]['calcule_le'])
        self.assertEqual(jouer(SimulationRefusee('Le mode météo reste à saisir.', champ='meteo')), 1)

    def test_lot41_conception_refusee_devenue_complete_un_seul_appui_suffit(self):
        """Lot 41 — la relance range une conception COMPLÈTE là où elle était refusée : la pose,
        simulée PENDANT le calcul avec le matériel lu avant ce rangement, est re-simulée dans le MÊME
        job (rouge avant : « La simulation de la pose n'a pas pu être mise à jour », second appui requis)."""
        from types import SimpleNamespace

        from apps.calepinage.services import layout
        from apps.calepinage.services.simulation import CLE_SIMULATION

        from apps.calepinage.services import electrique

        from .acal_livrables_helpers import MATERIEL

        # Aucun remplacement ne survit à l'essai — jugé APRÈS tous ses nettoyages (rouge avant : un
        # second remplacement, posé sous celui de ``_cliquer_simuler`` et retiré après lui, remettait
        # le matériel factice en place pour les essais suivants du même processus).
        self.addCleanup(lambda: self.assertNotIsInstance(electrique.resoudre_materiel, mock.NonCallableMock))
        self._enregistrer_puis_executer_la_file()  # pose simulée, conception REFUSÉE (marché hors essai)
        self.calepinage.refresh_from_db()
        avant = self.calepinage.resultat[CLE_SIMULATION]['hash_entree']
        vraie, appels = layout.relancer_le_moteur, []
        # Ce que le calepinage lit une fois la conception complète rangée : un autre module retenu.
        de_la_conception = {
            **MATERIEL, 'designations': {**MATERIEL['designations'], 'module': 'Module de la conception complète'}}

        def relance_qui_range_complet(calepinage, *, user):
            vraie(calepinage, user=user)  # le moteur simule la pose (si elle est périmée), puis range
            if not appels:  # sur le remplacement déjà posé par ``_cliquer_simuler`` : il repart avec lui
                electrique.resoudre_materiel.return_value = de_la_conception
            appels.append(1)
            return SimpleNamespace(conception=SimpleNamespace(etat='complet'), ecrite=True, resultat=None,
                                   refus=None)

        job, charge = self._cliquer_simuler(
            mock.patch.object(layout, 'relancer_le_moteur', relance_qui_range_complet))
        self.assertEqual(job.statut, job.STATUT_DONE, job.message_erreur)
        self.assertEqual(len(appels), 2)  # une seconde relance dans le même job, jamais une troisième
        self.assertIsNone(charge['resultat']['conception_refusee'])
        self.calepinage.refresh_from_db()
        self.assertNotEqual(self.calepinage.resultat[CLE_SIMULATION]['hash_entree'], avant)  # re-simulée

    _pose_simulee_puis_perimee = calx5.SimulationParLeMoteurTest._pose_simulee_puis_perimee

    def test_lot66_materiel_divergent_a_son_propre_champ(self):
        """Lot 66 / relance (calepinage 2366) — la simulation rangée reste périmée sans manque ni refus
        nommé : le matériel du moteur n'est pas celui que lit le calepinage. Lot 69 (D-ACAL-228) — la
        phrase nomme les DEUX matériels comparés et le geste ; avec un devis lié, champ À LUI (l'écran y
        met « Reprendre le matériel du devis et relancer ») ; sans devis, ``plans`` (« Ouvrir le matériel
        électrique », pas de bouton du devis) ; la pose jamais simulée garde ``simulation``."""
        from types import SimpleNamespace

        from apps.calepinage import tasks

        relance = SimpleNamespace(resultat=None)
        moteur = {'module': 'Module A 550 W', 'onduleur': 'Onduleur hybride 5 kW'}
        for cible, retour in (('apps.calepinage.services.comparaison.simulation_perimee_du_calepinage', True),
                              ('apps.calepinage.services.pose_pour_moteur.pose_servie', {}),
                              ('apps.calepinage.tasks._refus_du_moteur', None),
                              ('apps.calepinage.tasks._designations_lues',
                               {'module': 'Module A 550 W', 'onduleur': 'Onduleur réseau 5 kW'})):
            patch = mock.patch(cible, return_value=retour)
            patch.start()
            self.addCleanup(patch.stop)
        for devis_id, champ, geste in ((12, 'simulation.materiel', tasks.GESTE_MATERIEL_AVEC_DEVIS),
                                       (None, 'plans', tasks.GESTE_MATERIEL_SANS_DEVIS)):
            with self.subTest(devis_id=devis_id):
                calepinage = SimpleNamespace(pk=1, company=None, devis_id=devis_id)
                champ_lu, motif = tasks._refus_de_la_pose(calepinage, relance, {}, {'hash_entree': 'h'},
                                                          materiel_moteur=moteur)
                self.assertEqual(champ_lu, champ)
                self.assertIn("le moteur l'a simulée avec le module « Module A 550 W » et l'onduleur "
                              "« Onduleur hybride 5 kW »", motif)
                self.assertIn("le calepinage lit le module « Module A 550 W » et l'onduleur "
                              "« Onduleur réseau 5 kW » à l'étape Électrique", motif)
                self.assertTrue(motif.endswith(geste))
                # Lot 90, A16 — la simulation rangée est périmée : jamais « reste celle d'avant ».
                self.assertIn("La simulation affichée n'est donc pas à jour.", motif)
                self.assertEqual(tasks._refus_de_la_pose(calepinage, relance, {}, {}),
                                 ('simulation', tasks.MOTIF_POSE_JAMAIS_SIMULEE))

    def test_lot90_la_pose_se_simule_avec_l_onduleur_de_l_option_que_porte_le_devis(self):
        """Lot 90, A16 — devis généré puis « Simuler » : le moteur impose l'hybride de « avec batterie », l'étape
        Électrique lit l'onduleur réseau de l'option que porte la pose. La simulation, périmée dès son écriture,
        échouait à chaque relance. Un onduleur qu'aucune option de la conception ne porte reste imposé."""
        from apps.calepinage.services.pose_pour_moteur import simuler_pose

        from .acal_livrables_helpers import MATERIEL, patch_materiel

        self._enregistrer_puis_executer_la_file()
        conception = {'etat': 'complet', 'option_retenue': 'avec', 'valeurs': {
            'avec': {'onduleur_produit': {'valeur': 2}}, 'sans': {'onduleur_produit': {'valeur': 3}}}}
        for option_portee, moteur, impose in (('sans', 2, None), ('avec', 2, 2), ('sans', 9, 9)):
            with self.subTest(option=option_portee, moteur=moteur):
                entrees = []

                def resoudre(_societe, entree, **_kwargs):
                    entrees.append(dict(entree))
                    return MATERIEL

                with patch_materiel(), \
                        mock.patch('apps.calepinage.services.electrique.resoudre_materiel', side_effect=resoudre), \
                        mock.patch('apps.calepinage.services.devis_retenu.conception_du_calepinage',
                                   return_value=conception), \
                        mock.patch('apps.ventes.selectors_calepinage.option_du_devis_pour_la_pose',
                                   return_value=option_portee), \
                        mock.patch('apps.calepinage.services.pose_pour_moteur.onduleur_du_devis', return_value=None):
                    simuler_pose(self.calepinage, materiel={'module': 1, 'onduleur': moteur},
                                 client=calx5._ClientRejoue())
                self.assertEqual(entrees[0].get('module_produit'), 1)
                self.assertEqual(entrees[0].get('onduleur_produit') or None, impose)

    def test_lot69_verdict_en_erreur_finit_en_echec_jamais_en_cours(self):
        """Lot 69 — la relance a tourné, puis le verdict (lecture de la pose et du matériel) lève, ici la
        limite douce du calcul : le job finit en ÉCHEC avec son motif (rouge avant : « en cours » à 5 %
        pour toujours), et la charge publiée dit l'échec."""
        from celery.exceptions import SoftTimeLimitExceeded

        from apps.calepinage import tasks

        self._enregistrer_puis_executer_la_file()
        verdict = mock.Mock(side_effect=SoftTimeLimitExceeded())
        job, charge = self._cliquer_simuler(mock.patch.object(tasks, '_refus_de_la_pose', verdict))
        self.assertTrue(verdict.called)  # la relance a tourné : l'erreur vient bien du verdict
        self.assertEqual(job.statut, job.STATUT_FAILED)
        self.assertTrue(job.message_erreur)
        self.assertEqual(charge['elements'][0]['statut'], 'failed')
        self.assertEqual(charge['elements'][0]['motif'], job.message_erreur)

    def test_acal2109_materiel_designe_le_premier_simuler_finit_termine(self):
        """ACAL2109 — module ET onduleur désignés à l'étape Électrique, le moteur compose d'autres
        lignes, et la relance que la désignation a mise en file range sa version PENDANT celle du
        bouton (qui n'écrit donc rien, ``ecrite`` faux) : la lecture du calepinage a changé après la
        simulation faite par le moteur. Le PREMIER « Simuler » finit « terminé » (rouge avant : « le
        matériel retenu par le moteur n'est pas celui que lit le calepinage »), relu identique."""
        from types import SimpleNamespace

        from apps.calepinage import tasks
        from apps.calepinage.services import layout
        from apps.calepinage.services.electrique import CLE_ENTREE
        from apps.calepinage.services.simulation import CLE_SIMULATION
        from apps.ventes.conception import moteur
        from apps.ventes.domain.taille import AutoDevisError

        from .acal_livrables_helpers import MATERIEL, _reglages_du_cas

        base_de_la_pose = moteur._base_de_la_pose
        module_designe, onduleur_designe = 987101, 987102
        fiches = {onduleur_designe: ({**calx5.ONDULEUR, 'ac_kw': 6.0}, 'Onduleur désigné')}

        def ligne(produit_id, nom, variante=''):
            return SimpleNamespace(type_ligne='produit', optionnelle=False, produit_id=produit_id,
                                   produit=SimpleNamespace(nom=nom), designation=nom, variante=variante)

        def marche_compose(resultat, lead, company, entrees, **_options):
            resultat.lignes = [ligne(987201, 'Panneau du moteur 550 Wc'), ligne(987202, 'Onduleur du moteur 5 kW')]
            base_de_la_pose(resultat, SimpleNamespace(), company)
            raise AutoDevisError('Calcul du marché hors de cet essai.')

        def resoudre_materiel(company, entree, **_kw):
            fiche, nom = fiches.get(entree.get('onduleur_produit'), (calx5.ONDULEUR, 'Onduleur d essai'))
            return {**MATERIEL, 'onduleur': fiche, 'designations': {**MATERIEL['designations'], 'onduleur': nom}}

        vraie, appels = layout.relancer_le_moteur, []

        def relance_doublee_par_la_file(calepinage, *, user):
            vraie(calepinage, user=user)  # le moteur simule la pose avec la lecture d'avant
            if not appels:  # la version rangée par la relance en file change ce que lit le calepinage
                fiches[onduleur_designe] = ({**calx5.ONDULEUR, 'ac_kw': 7.0}, 'Onduleur désigné')
            appels.append(1)
            return SimpleNamespace(conception=SimpleNamespace(etat='complet'), ecrite=len(appels) > 1,
                                   resultat=None, refus=None)

        lecture = mock.patch('apps.calepinage.services.electrique.resoudre_materiel', side_effect=resoudre_materiel)
        avant = self._pose_simulee_puis_perimee({'batterie': {'strategie': 'autoconso', 'packs': 2, 'couplage': 'ac'}})
        resultat = dict(self.calepinage.resultat)  # la désignation de l'étape Électrique (stock sans base ici)
        resultat[CLE_ENTREE] = {**resultat[CLE_ENTREE], 'module_produit': module_designe,
                                'onduleur_produit': onduleur_designe}
        self.calepinage.resultat = resultat
        self.calepinage.save(update_fields=['resultat'])
        job, charge = self._cliquer_simuler(
            mock.patch.object(moteur, '_residentiel', marche_compose),
            mock.patch('apps.ventes.domain.classe_ligne.role_stocke', return_value=None), lecture,
            mock.patch.object(layout, 'relancer_le_moteur', relance_doublee_par_la_file))
        self.assertEqual(job.statut, job.STATUT_DONE, (job.message_erreur, charge['elements'][0]))
        self.assertEqual(len(appels), 2)  # une seconde relance dans le même job, jamais une troisième
        self.assertFalse(charge['resultat']['deja_calcule'])
        self.calepinage.refresh_from_db()
        rangee = self.calepinage.resultat[CLE_SIMULATION]['hash_entree']
        self.assertNotEqual(rangee, avant['hash_entree'])
        with lecture, mock.patch('apps.calepinage.services.electrique.parametres_societe',
                                 side_effect=_reglages_du_cas):
            servi = calx5.construire_contexte(self.calepinage)[1]['hash_entree']
        self.assertEqual(rangee, servi)  # la simulation rangée EST celle servie
        job.refresh_from_db()  # relire : même issue, même résultat
        self.assertEqual((job.statut, tasks.resultat_du_job(job)), (job.STATUT_DONE, charge))


class RafaleJobJoueTest(TestCase):
    """ACAL2033 — le job resté en file, une fois JOUÉ, simule le DERNIER état enregistré."""

    setUp = calx5.SimulationAutomatiqueTest.setUp
    _enregistrer = calx5.SimulationAutomatiqueTest._enregistrer
    _jobs = calx5.SimulationAutomatiqueTest._jobs

    def test_acal2033_le_job_en_file_joue_simule_la_derniere_pose_de_la_rafale(self):
        """ACAL2033 — dix poses différentes, un job : joué, son résultat relu porte la dernière empreinte."""
        import copy

        from apps.calepinage import tasks
        from apps.calepinage.models import Calepinage
        from apps.calepinage.services.simulation import CLE_SIMULATION, construire_contexte

        from .acal_livrables_helpers import patch_materiel

        premiere = None
        for rang in range(10):
            pose = copy.deepcopy(calx5.LAYOUT)
            pose['zones'][0]['geometry']['count'] += rang
            premiere = premiere or pose
            self._enregistrer(pose)
        self.assertEqual(self._jobs().count(), 1)
        job = self._jobs().get()
        derniere = Calepinage.objects.get(pk=self.calepinage.pk)
        with patch_materiel():
            attendu = construire_contexte(derniere)[1]['hash_entree']
            premier = construire_contexte(Calepinage(company=self.societe, roof_layout=premiere))[1]['hash_entree']
        self.assertNotEqual(attendu, premier)

        with patch_materiel(), mock.patch.object(calx5.service, 'ClientPvgis', calx5._ClientRejoue):
            tasks.simuler_calepinage(job_id=job.pk, company_id=self.societe.pk, calepinage_id=self.calepinage.pk)

        job.refresh_from_db()
        self.assertEqual(job.statut, job.STATUT_DONE, job.message_erreur)
        simulation = Calepinage.objects.get(pk=self.calepinage.pk).resultat[CLE_SIMULATION]
        self.assertEqual(simulation['hash_entree'], attendu)
        modules = derniere.roof_layout['zones'][0]['geometry']['count']
        self.assertEqual(modules, calx5.LAYOUT['zones'][0]['geometry']['count'] + 9)
        production = Calepinage.objects.get(pk=self.calepinage.pk).resultat['production']
        self.assertEqual(len(production['par_module']), modules)


class _ClientCoupe(calx5._ClientRejoue):
    """R27-1 — le VRAI client PVGIS (ses reprises comprises) devant un transport qui coupe
    (``transport``, sans réseau ; attentes notées dans ``attentes``, jamais dormies), puis la météo rejouée."""

    transport = None
    attentes = None

    def serie_irradiance(self, **parametres):
        from apps.calepinage.services.pvgis_serie import ClientPvgis, _Cache, _Limiteur

        ClientPvgis(type(self).transport, cache=_Cache(), dormir=type(self).attentes.append,
                    limiteur=_Limiteur(dormir=type(self).attentes.append))._appeler('seriescalc', {'lat': 33.5})
        return super().serie_irradiance(**parametres)


class RepriseQuandPvgisCoupeTest(TestCase):
    """R27-1 — PVGIS coupe la simulation de la pose enregistrée : le client retente deux fois, puis
    la simulation est reprise seule (1 min, puis 5 min), une seule fois par pose ; une pose changée
    entre-temps abandonne la reprise."""

    setUp = calx5.SimulationAutomatiqueTest.setUp
    _enregistrer = calx5.SimulationAutomatiqueTest._enregistrer
    _niveau = calx5.SimulationParLeMoteurTest._niveau
    _hash_servi = calx5.SimulationParLeMoteurTest._hash_servi

    def _enregistrer_pendant_que_pvgis(self, *issues):
        """Enregistre la pose au niveau 15 et JOUE la relance en file, PVGIS rendant ``issues``
        dans l'ordre (la dernière ensuite) ; la reprise mise en file est interceptée (``self.reprise``)."""
        import http.client
        from types import SimpleNamespace

        from django.core.cache import cache

        from apps.calepinage import tasks
        from apps.ventes import tasks as taches_ventes
        from apps.ventes.conception import moteur
        from apps.ventes.domain.taille import AutoDevisError

        from .acal_livrables_helpers import patch_materiel
        from .test_pvgis_serie import TransportEnSequence

        base_de_la_pose = moteur._base_de_la_pose

        def calcul_du_marche(resultat, lead, company, entrees, **_options):
            base_de_la_pose(resultat, SimpleNamespace(), company)
            raise AutoDevisError('Calcul du marché hors de cet essai.')

        cache.clear()
        self.addCleanup(cache.clear)
        self.coupure = http.client.RemoteDisconnected('Remote end closed connection without response')
        self.transport = TransportEnSequence(*[self.coupure if issue == 'coupe' else issue for issue in issues])
        self.attentes = []
        client = type('ClientCoupe', (_ClientCoupe,), {'transport': self.transport, 'attentes': self.attentes})
        for gestionnaire in (self._niveau(15), patch_materiel(),
                             mock.patch.object(calx5.service, 'ClientPvgis', client),
                             mock.patch.object(moteur, 'refus_localisation', return_value=None),
                             mock.patch.object(moteur, '_residentiel', calcul_du_marche),
                             mock.patch.object(moteur, '_ci', calcul_du_marche)):
            self.enterContext(gestionnaire)
        self.reprise = self.enterContext(mock.patch.object(tasks.relancer_moteur_calepinage, 'apply_async'))
        relance = self.enterContext(mock.patch.object(taches_ventes.task_relancer_conception, 'apply_async'))
        self._enregistrer(calx5.LAYOUT)
        relance.assert_called_once()
        taches_ventes.task_relancer_conception(**relance.call_args.kwargs['kwargs'])
        self.calepinage.refresh_from_db()

    def _simulee(self):
        from apps.calepinage.services.simulation import CLE_SIMULATION

        self.calepinage.refresh_from_db()
        return ((self.calepinage.resultat or {}).get(CLE_SIMULATION) or {}).get('hash_entree')

    def _etat_reprise(self):
        from apps.calepinage.services.simulation_auto import reprise_pvgis

        return reprise_pvgis(self.societe.pk, self.calepinage.pk)

    def _jouer_la_reprise(self, rang=-1):
        """Joue la reprise mise en file (la dernière par défaut), comme le ferait Celery à l'échéance."""
        from apps.calepinage import tasks

        return tasks.relancer_moteur_calepinage(**self.reprise.call_args_list[rang].kwargs['kwargs'])

    def _delais(self):
        return [appel.kwargs['countdown'] for appel in self.reprise.call_args_list]

    def test_r27_1_coupe_une_fois_puis_repond_simulee_au_deuxieme_essai_sans_reprise(self):
        self._enregistrer_pendant_que_pvgis('coupe', (200, {}))
        self.assertEqual(self._simulee(), self._hash_servi())
        self.assertEqual(self.attentes[:1], [2.0])  # la reprise du client, attente injectée
        self.reprise.assert_not_called()
        self.assertIsNone(self._etat_reprise())

    def test_r27_1_coupe_trois_fois_puis_repond_a_la_reprise_d_une_minute(self):
        self._enregistrer_pendant_que_pvgis('coupe', 'coupe', 'coupe', (200, {}))
        self.assertIsNone(self._simulee())
        self.assertEqual(self.attentes[:2], [2.0, 5.0])
        self.assertEqual(self._delais(), [60])
        kwargs = self.reprise.call_args.kwargs['kwargs']
        self.assertEqual((kwargs['company_id'], kwargs['calepinage_id']), (self.societe.pk, self.calepinage.pk))
        self.assertEqual(kwargs['reprise']['essai'], 1)
        self.assertEqual(self._etat_reprise()['etat'], 'en_attente')

        self.assertEqual(self._jouer_la_reprise(), {'statut': 'done'})
        self.assertEqual(self._simulee(), self._hash_servi())
        self.assertEqual(self._delais(), [60])  # aucune autre reprise
        self.assertIsNone(self._etat_reprise())

    def test_r27_1_coupe_toujours_reprise_a_une_puis_cinq_minutes_puis_abandon(self):
        self._enregistrer_pendant_que_pvgis('coupe')
        self.assertEqual(self._delais(), [60])
        self.assertEqual(self._jouer_la_reprise(), {'statut': 'programmee'})
        self.assertEqual(self._delais(), [60, 300])
        self.assertEqual(self.reprise.call_args.kwargs['kwargs']['reprise']['essai'], 2)
        self.assertEqual(self._jouer_la_reprise(), {'statut': 'abandon'})
        self.assertEqual(self._delais(), [60, 300])
        self.assertEqual(self._etat_reprise()['etat'], 'abandon')
        self.assertIsNone(self._simulee())

    def test_r27_1_un_refus_400_n_est_ni_retente_ni_repris(self):
        self._enregistrer_pendant_que_pvgis((400, {}))
        self.assertEqual(len(self.transport.appels), 1)
        self.assertEqual(self.attentes, [])
        self.reprise.assert_not_called()
        self.assertIsNone(self._etat_reprise())

    def test_r27_1_pose_changee_avant_la_reprise_l_abandonne(self):
        from apps.calepinage.models import Calepinage

        self._enregistrer_pendant_que_pvgis('coupe')
        Calepinage.objects.filter(pk=self.calepinage.pk).update(layout_hash='f' * 64)
        appels = len(self.transport.appels)
        self.assertEqual(self._jouer_la_reprise(), {'statut': 'abandonnee'})
        self.assertEqual(len(self.transport.appels), appels)  # rien n'est simulé pour l'ancienne pose
        self.assertIsNone(self._etat_reprise())

    def test_r27_1_une_reprise_en_double_est_refusee(self):
        from apps.calepinage.services.simulation_auto import programmer_reprise_pvgis

        self._enregistrer_pendant_que_pvgis('coupe')
        jeton = self._etat_reprise()['jeton']
        self.assertEqual(programmer_reprise_pvgis(self.calepinage, 'h'), 'deja_en_file')
        self.assertEqual(self._delais(), [60])
        self.assertEqual(self._etat_reprise()['jeton'], jeton)
        perimee = dict(self.reprise.call_args.kwargs['kwargs'])
        perimee['reprise'] = dict(perimee['reprise'], jeton='autre')
        from apps.calepinage import tasks

        self.assertEqual(tasks.relancer_moteur_calepinage(**perimee), {'statut': 'ignoree'})

    def _etat_servi(self):
        """``simulation_automatique`` tel que ``GET resultat/`` le sert pour la pose actuelle."""
        from apps.calepinage.services.simulation_auto import etat_simulation_automatique

        return etat_simulation_automatique(self.calepinage, self._hash_servi())

    def test_r27_1_resultat_dit_l_attente_avec_sa_raison_puis_la_reprise_reussie(self):
        import json
        import pathlib

        echantillon = json.loads((pathlib.Path(__file__).resolve().parents[1] / 'contract_samples'
                                  / 'calepinage_resultat.json').read_text(encoding='utf-8'))
        self._enregistrer_pendant_que_pvgis('coupe', 'coupe', 'coupe', (200, {}))
        etat = self._etat_servi()
        self.assertEqual(sorted(etat), sorted(echantillon['r27_1_reprise_pvgis']))
        self.assertEqual(etat, echantillon['r27_1_reprise_pvgis'])
        self.assertEqual(etat['raison'], 'PVGIS ne répond pas, nouvel essai automatique dans quelques minutes.')
        self._jouer_la_reprise()
        self.assertEqual(self._etat_servi(), {'en_cours': False, 'job_id': None, 'manquants': [], 'raison': None,
                                              'dernier_echec': None})

    def test_r27_1_resultat_dit_l_abandon_apres_la_derniere_reprise(self):
        self._enregistrer_pendant_que_pvgis('coupe')
        self.assertTrue(self._etat_servi()['en_cours'])
        self._jouer_la_reprise()
        self.assertTrue(self._etat_servi()['en_cours'])
        self._jouer_la_reprise()
        self.assertEqual(self._etat_servi(), {
            'en_cours': False, 'job_id': None, 'raison': None, 'dernier_echec': None, 'manquants': [
                {'champ': 'simulation', 'motif': 'PVGIS ne répond pas. Relancez la simulation dans quelques minutes.',
                 'cible': None}]})

    def test_r27_1_une_reprise_d_une_autre_pose_n_est_pas_dite(self):
        from apps.calepinage.models import Calepinage

        self._enregistrer_pendant_que_pvgis('coupe')
        Calepinage.objects.filter(pk=self.calepinage.pk).update(layout_hash='f' * 64)
        self.assertEqual(self._etat_servi()['raison'], None)


class PoseMalgreLeRefusDuMoteurSansBaseTest(SimpleTestCase):
    """Lot 69 (parcours-refus) — après un refus du moteur de devis, la tâche ne poursuit la
    simulation de la pose QUE pour le refus « prix à renseigner » (``refus_code`` =
    ``CODE_PRIX_A_RENSEIGNER``) : la production est rangée, aucun prix ni économie. Tout autre
    refus (matériel introuvable, incompatibilité, toit sans pan…) garde l'échec d'avant, avec son
    motif, et rien n'est simulé ni rangé. Sans base : la pose simulée est un double."""

    PRODUCTION = {'hash_entree': 'b' * 64, 'production_annuelle_kwh': 18250}

    def _poursuivre(self, refus):
        import json
        from types import SimpleNamespace

        from apps.calepinage import tasks

        calepinage = SimpleNamespace(pk=5, resultat={}, refresh_from_db=lambda **_: None)
        relance = SimpleNamespace(refus=None, resultat=SimpleNamespace(refus=dict(refus), marche='ci'),
                                  conception=None)
        echec = (tasks._refus_du_moteur(relance)['champ'], tasks._refus_du_moteur(relance)['motif'])

        def simuler(cal):
            cal.resultat['simulation'] = dict(self.PRODUCTION)
            return {'complete': True}

        with mock.patch('apps.calepinage.services.pose_pour_moteur.simuler_pose',
                        side_effect=simuler) as simuler_pose, \
                mock.patch.object(tasks, '_refus_de_la_pose', return_value=None), \
                mock.patch.object(tasks, '_entete_de_simulation', return_value={}):
            issue = tasks._pose_malgre_le_refus_du_moteur(calepinage, relance, {}, echec)
        return echec, issue, simuler_pose, json.dumps(calepinage.resultat).lower()

    def test_refus_de_prix_la_simulation_poursuit_production_seule(self):
        from apps.ventes.domain.etude_ci import CODE_PRIX_A_RENSEIGNER, MESSAGE_PRIX_A_RENSEIGNER

        _, issue, simuler_pose, contenu = self._poursuivre({
            'code': 'refus_moteur', 'champ': 'composition', 'refus_code': CODE_PRIX_A_RENSEIGNER,
            'message': MESSAGE_PRIX_A_RENSEIGNER % 'pose'})
        self.assertIsNone(issue)
        simuler_pose.assert_called_once()
        self.assertIn('"production_annuelle_kwh": 18250', contenu)
        for interdit in ('prix', 'econom', 'montant', 'tarif'):
            self.assertNotIn(interdit, contenu)

    def test_autre_refus_du_moteur_echec_garde_son_motif_rien_range(self):
        from apps.ventes.domain.etude_ci import CODE_PRIX_A_RENSEIGNER, MESSAGE_PRIX_A_RENSEIGNER

        for refus in ({'code': 'refus_moteur', 'champ': 'onduleur', 'refus_code': 'materiel_introuvable',
                       'message': "Aucun onduleur compatible n'est au catalogue."},
                      {'code': 'refus_moteur', 'champ': 'toit', 'message': "Le toit n'a aucun pan tracé."},
                      # la phrase du prix SANS son code ne suffit pas : seul le code décide
                      {'code': 'refus_moteur', 'champ': 'composition',
                       'message': MESSAGE_PRIX_A_RENSEIGNER % 'pose'}):
            with self.subTest(champ=refus['champ'], refus_code=refus.get('refus_code')):
                self.assertNotEqual(refus.get('refus_code'), CODE_PRIX_A_RENSEIGNER)
                echec, issue, simuler_pose, contenu = self._poursuivre(refus)
                self.assertEqual(issue, echec)
                self.assertTrue(echec[1])
                simuler_pose.assert_not_called()
                self.assertEqual(contenu, '{}')
