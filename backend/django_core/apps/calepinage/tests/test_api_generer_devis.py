"""CAL24 — « Générer le devis » depuis un calepinage.

Ce qui est prouvé ici :

* le chemin canonique est APPELÉ, pas doublé : ``build_devis_from_layout``
  reçoit le lead/client DU CALEPINAGE, la société et l'auteur côté serveur ;
* le devis créé porte le MÊME ``layout_hash`` que le calepinage, et le
  calepinage lui est rattaché ;
* un SECOND appel rend le MÊME devis (dédup ``lead`` + ``layout_hash``), sans
  rappeler le constructeur ;
* un catalogue invalide remonte le refus du serveur ventes MOT POUR MOT (409) ;
* un calepinage sans conception est refusé en nommant le champ ;
* un calepinage d'une autre société est introuvable (404).

Le constructeur ventes est simulé : ce fichier prouve le PONT, pas la
composition (qui a ses propres tests côté ventes).

Run :
    python manage.py test apps.calepinage.tests.test_api_generer_devis -v2
"""
import copy
import json
import threading
from contextlib import contextmanager
from decimal import Decimal
from functools import lru_cache
from pathlib import Path
from unittest import mock

from django.db import OperationalError, connection, transaction
from django.test import TransactionTestCase

from apps.calepinage.models import Calepinage
from apps.calepinage.services.layout import enregistrer_layout
from apps.crm.models import Client, Lead
from apps.ventes.models import Devis

from apps.roles.models import Role

from .acal_livrables_helpers import sans_pvgis as setUpModule  # noqa: F401 — aucun appel PVGIS
from .test_acal_generer_devis_portes import TOIT
from .test_api_liste import BaseApiCalepinage, User, url_detail

LAYOUT = {'schema_version': 2, 'result': {'panels': 12, 'kwc': 8.64}}


def url_generer(pk):
    return f'{url_detail(pk)}generer-devis/'


class GenererDevisTest(BaseApiCalepinage):
    def setUp(self):
        super().setUp()
        self.client_lie = Client.objects.create(company=self.company,
                                                nom='Bâtiment Atlas 24')
        # ACAL922 — lead DIMENSIONNÉ (taille souhaitée) : aucune question.
        self.lead_lie = Lead.objects.create(company=self.company,
                                            nom='Toiture Anfa 24',
                                            taille_souhaitee_kwc=Decimal('5'))
        from .test_acal_cible_lead import ranger_conception

        # ACAL2091 (D-ACAL-277) — taille décidée : la conception du lead est terminée et rangée.
        ranger_conception(lead=self.lead_lie, nb=9)
        self.calepinage = Calepinage.objects.create(
            company=self.company, lead_id=self.lead_lie.pk,
            titre='Villa Anfa', roof_layout=LAYOUT, layout_hash='c' * 64)
        self.etranger = Calepinage.objects.create(
            company=self.autre, lead_id=3, titre='Chez la voisine')

    def _devis_neuf(self):
        return Devis.objects.create(
            company=self.company, client=self.client_lie, lead=self.lead_lie,
            reference='DEV-202609-2424')

    def test_creation_lie_le_devis_et_porte_la_meme_empreinte(self):
        devis = self._devis_neuf()
        with mock.patch('apps.ventes.services.validate_composition_for_layout',
                        return_value=[]), \
                mock.patch('apps.ventes.services.build_devis_from_layout',
                           return_value=devis) as construire:
            reponse = self.api.post(url_generer(self.calepinage.pk), {},
                                    format='json')
        self.assertEqual(reponse.status_code, 201, reponse.data)
        self.assertTrue(construire.called)
        appel = construire.call_args.kwargs
        self.assertEqual(appel['company'], self.company)
        self.assertEqual(appel['lead'].pk, self.lead_lie.pk)
        self.assertEqual(appel['user'], self.user)
        devis.refresh_from_db()
        self.calepinage.refresh_from_db()
        self.assertEqual(devis.layout_hash, self.calepinage.layout_hash)
        self.assertEqual(self.calepinage.devis_id, devis.pk)
        self.assertFalse(reponse.data['deduplique'])

    def test_second_appel_rend_le_meme_devis(self):
        devis = self._devis_neuf()
        devis.layout_hash = self.calepinage.layout_hash
        devis.save(update_fields=['layout_hash'])
        with mock.patch('apps.ventes.services.validate_composition_for_layout',
                        return_value=[]), \
                mock.patch('apps.ventes.services.build_devis_from_layout'
                           ) as construire:
            reponse = self.api.post(url_generer(self.calepinage.pk), {},
                                    format='json')
        self.assertEqual(reponse.status_code, 200, reponse.data)
        self.assertTrue(reponse.data['deduplique'])
        self.assertEqual(reponse.data['devis'], devis.pk)
        construire.assert_not_called()

    def test_acal1946_meme_cle_pendant_la_generation_ne_cree_pas_un_second_devis(self):
        """ACAL1946 — l'écran a perdu la réponse (délai du client dépassé) et
        renvoie la MÊME demande (même ``Idempotency-Key``) pendant que la
        première tourne encore : le second envoi ne construit rien (409 « en
        cours ») ; arrivé après coup, il rejoue la réponse de la première."""
        devis = self._devis_neuf()
        url = url_generer(self.calepinage.pk)
        renvois = []

        def construire_et_renvoyer(**_kwargs):
            if not renvois:  # le renvoi arrive PENDANT la construction
                renvois.append(self.api.post(url, {}, format='json',
                                             HTTP_IDEMPOTENCY_KEY='cle-acal1946'))
            return devis

        with mock.patch('apps.ventes.services.validate_composition_for_layout',
                        return_value=[]), \
                mock.patch('apps.ventes.services.build_devis_from_layout',
                           side_effect=construire_et_renvoyer) as construire:
            premier = self.api.post(url, {}, format='json',
                                    HTTP_IDEMPOTENCY_KEY='cle-acal1946')
            apres = self.api.post(url, {}, format='json',
                                  HTTP_IDEMPOTENCY_KEY='cle-acal1946')
        self.assertEqual(premier.status_code, 201, premier.data)
        self.assertEqual(construire.call_count, 1)
        self.assertEqual(renvois[0].status_code, 409, renvois[0].data)
        self.assertEqual(renvois[0].data.get('code'), 'idempotency_en_cours')
        self.assertEqual(apres.status_code, 201, apres.data)
        self.assertEqual(apres.data['devis'], premier.data['devis'])
        self.assertFalse(apres.data['deduplique'])

    def test_acal1239_pose_complete_non_simulee_ne_fige_pas_la_ville(self):
        """ACAL1239 — pose complète, simulation pas encore faite : le devis
        aurait figé la production de la ville (``base_de_production`` vide)
        que l'atelier contredit dès la pose simulée. La simulation part, la
        génération est refusée en clair (409, comme le devis automatique) ;
        une fois la pose simulée (« à jour »), le devis est créé."""
        from apps.calepinage.services.devis import MESSAGE_DEVIS_ATTEND_LA_SIMULATION as MESSAGE_SIMULATION_EN_COURS

        lancer = 'apps.calepinage.services.simulation_auto.lancer_simulation_automatique'
        url, devis = url_generer(self.calepinage.pk), self._devis_neuf()
        with mock.patch(lancer, return_value={'etat': 'lancee', 'job_id': None, 'manquants': []}) as lancee, \
                mock.patch('apps.ventes.services.validate_composition_for_layout', return_value=[]), \
                mock.patch('apps.ventes.services.build_devis_from_layout', return_value=devis) as construire:
            refus = self.api.post(url, {}, format='json')
        self.assertEqual(refus.status_code, 409, refus.data)
        self.assertEqual(refus.data['code'], 'simulation_en_cours')
        self.assertEqual(refus.data['detail'], MESSAGE_SIMULATION_EN_COURS)
        self.assertEqual(lancee.call_args.kwargs['user'], self.user)
        construire.assert_not_called()
        self.calepinage.refresh_from_db()
        self.assertIsNone(self.calepinage.devis_id)
        with mock.patch(lancer, return_value={'etat': 'a_jour', 'job_id': None, 'manquants': []}), \
                mock.patch('apps.ventes.services.validate_composition_for_layout', return_value=[]), \
                mock.patch('apps.ventes.services.build_devis_from_layout', return_value=devis):
            cree = self.api.post(url, {}, format='json')
        self.assertEqual(cree.status_code, 201, cree.data)
        self.assertEqual(cree.data['devis'], devis.pk)

    def test_acal2090_pose_incomplete_refus_nomme_le_manque_et_l_etape(self):
        """ACAL2090 (D-ACAL-276, reste 1) — pose posée sans onduleur ni mode météo : la génération
        est refusée (409 ``pose_incomplete``), le refus nomme l'onduleur et l'étape Électrique, le
        mode météo et les Réglages ; aucun chiffre, aucun devis. Mutant : retirer l'étape ⇒ échec."""
        from apps.calepinage.services.manquants_simulation import MOTIF_MODE_METEO_ABSENT
        from apps.calepinage.services.simulation_auto import _ligne_materiel

        manquants = [{'champ': 'parametres.simulation.mode_meteo', 'motif': MOTIF_MODE_METEO_ABSENT,
                      'cible': {'onglet': 'reglages', 'champ': 'calx69-mode_meteo'}},
                     _ligne_materiel('materiel.onduleur', "Aucun onduleur n'est désigné pour cette pose : "
                                     "choisissez l'onduleur.")]
        lancer = 'apps.calepinage.services.simulation_auto.lancer_simulation_automatique'
        with mock.patch(lancer, return_value={'etat': 'incomplete', 'job_id': None, 'manquants': manquants}), \
                mock.patch('apps.ventes.services.validate_composition_for_layout', return_value=[]), \
                mock.patch('apps.ventes.services.build_devis_from_layout') as construire:
            refus = self.api.post(url_generer(self.calepinage.pk), {}, format='json')
        self.assertEqual(refus.status_code, 409, refus.data)
        self.assertEqual(refus.data['code'], 'pose_incomplete')
        self.assertIn("Aucun onduleur n'est désigné pour cette pose : choisissez l'onduleur "
                      "(à l’étape Électrique).", refus.data['detail'])
        self.assertIn('mode météo', refus.data['detail'])
        self.assertIn('(dans les Réglages, section Simulation)', refus.data['detail'])
        self.assertNotRegex(refus.data['detail'], r'\d')  # jamais un chiffre inventé
        self.assertEqual(refus.data['manquants'], manquants)
        construire.assert_not_called()

        # Rien de posé (le manque mène au Toit) : le pré-vol de composition parle, pas cette garde.
        rien = [{'champ': 'plans', 'motif': 'Aucun pan.', 'cible': {'etape': 'toit', 'onglet': '', 'champ': ''}}]
        with mock.patch(lancer, return_value={'etat': 'incomplete', 'job_id': None, 'manquants': rien}), \
                mock.patch('apps.ventes.services.validate_composition_for_layout', return_value=[]), \
                mock.patch('apps.ventes.services.build_devis_from_layout', return_value=self._devis_neuf()):
            passe = self.api.post(url_generer(self.calepinage.pk), {}, format='json')
        self.assertEqual(passe.status_code, 201, passe.data)

    def test_acal2090_appel_d_offres_n_attend_aucune_simulation(self):
        """ACAL2090 (reste 3) — dossier d'appel d'offres (``par_le_moteur`` faux) : aucune
        simulation n'est lancée ni attendue, la génération passe. Mutant : garder la garde pour
        un appel d'offres ⇒ refus ``simulation_en_cours`` sans issue, échec."""
        Calepinage.objects.filter(pk=self.calepinage.pk).update(appel_offre_id=7)
        lancer = 'apps.calepinage.services.simulation_auto.lancer_simulation_automatique'
        with mock.patch(lancer, return_value={'etat': 'lancee', 'job_id': None, 'manquants': []}) as lancee, \
                mock.patch('apps.ventes.services.validate_composition_for_layout', return_value=[]), \
                mock.patch('apps.ventes.services.build_devis_from_layout', return_value=self._devis_neuf()):
            reponse = self.api.post(url_generer(self.calepinage.pk), {}, format='json')
        self.assertNotEqual(reponse.data.get('code'), 'simulation_en_cours', reponse.data)
        self.assertEqual(reponse.status_code, 201, reponse.data)
        lancee.assert_not_called()

    def test_acal2090_les_refus_de_la_garde_sont_au_contrat(self):
        """ACAL2090 (reste 2) — ``simulation_en_cours`` et ``pose_incomplete`` figurent au contrat
        partagé, avec les clés que la garde sert."""
        import json
        from pathlib import Path

        contrat = json.loads((Path(__file__).resolve().parents[1] / 'contract_samples'
                              / 'calepinage_publication.json').read_text(encoding='utf-8'))
        self.assertEqual(contrat['exemple_409_simulation_en_cours']['code'], 'simulation_en_cours')
        self.assertEqual(set(contrat['exemple_409_simulation_en_cours']), {'detail', 'code', 'champ'})
        self.assertEqual(contrat['exemple_409_pose_incomplete']['code'], 'pose_incomplete')
        self.assertEqual(set(contrat['exemple_409_pose_incomplete']), {'detail', 'code', 'champ', 'manquants'})

    def test_catalogue_invalide_remonte_le_refus_mot_pour_mot(self):
        motifs = ['Aucun panneau tarifé au catalogue.']
        with mock.patch('apps.ventes.services.validate_composition_for_layout',
                        return_value=motifs):
            reponse = self.api.post(url_generer(self.calepinage.pk), {},
                                    format='json')
        self.assertEqual(reponse.status_code, 409)
        self.assertEqual(reponse.data['detail'], motifs[0])
        self.assertEqual(reponse.data['errors'], motifs)

    def test_acal2112_pan_marque_existant_refus_dit_ou_decocher_sinon_les_panneaux_comptent(self):
        """R42-17 — 6 panneaux posés sur un pan coché « Modules déjà en place » : 409 qui le DIT (le pan,
        le nombre, où décocher), jamais « aucun panneau » ; décoché, les 6 panneaux sont à chiffrer."""
        from apps.ventes.domain.etape_composer import MSG_AUCUN_PANNEAU

        zone = {'id': 'z1', 'label': 'Pan sud', 'existant': True, 'geometry': {'count': 6, 'kwc': 4.26}}
        self.calepinage.roof_layout = {'schema_version': 2, 'zones': [zone]}
        self.calepinage.save(update_fields=['roof_layout'])
        reponse = self.api.post(url_generer(self.calepinage.pk), {}, format='json')
        self.assertEqual(reponse.status_code, 409, reponse.data)
        detail = reponse.data['detail']
        self.assertIn('Les 6 panneaux posés sont déjà en place (pan existant : « Pan sud »)', detail)
        self.assertIn('décochez « Modules déjà en place »', detail)
        for interdit in ('Aucun panneau', 'layout', 'optimiseur'):
            self.assertNotIn(interdit, detail)
        self.assertFalse(Devis.objects.filter(lead=self.lead_lie).exists())
        # Le même pan, décoché : ses 6 panneaux comptent, plus aucun refus « panneaux ».
        zone.pop('existant')
        self.calepinage.roof_layout = {'schema_version': 2, 'zones': [zone]}
        self.calepinage.save(update_fields=['roof_layout'])
        suite = self.api.post(url_generer(self.calepinage.pk), {}, format='json')
        for erreur in (suite.data.get('errors') or [suite.data.get('detail') or '']):
            self.assertNotIn('déjà en place', erreur)
            self.assertNotEqual(erreur, MSG_AUCUN_PANNEAU)

    def test_sans_conception_refuse_en_nommant_le_champ(self):
        nu = Calepinage.objects.create(
            company=self.company, lead_id=self.lead_lie.pk, titre='Nu')
        reponse = self.api.post(url_generer(nu.pk), {}, format='json')
        self.assertEqual(reponse.status_code, 409)
        self.assertIn('roof_layout', reponse.data)

    def test_autre_societe_introuvable(self):
        reponse = self.api.post(url_generer(self.etranger.pk), {},
                                format='json')
        self.assertEqual(reponse.status_code, 404)

    def test_sans_permission_d_ecriture_403(self):
        reponse = self.api_sans.post(url_generer(self.calepinage.pk), {},
                                     format='json')
        self.assertEqual(reponse.status_code, 403)


class Acal1239CheminReelTest(BaseApiCalepinage):
    """ACAL1239 — chemin RÉEL : calepinage en base, pose complète jamais
    simulée, ``POST generer-devis`` par le client HTTP. Seul ce qui sort de la
    machine est doublé (file de tâches, PVGIS rejoué) et les fiches matériel
    injectées comme dans les tests de ``simulation_auto``."""

    def setUp(self):
        super().setUp()
        from apps.ventes.tests.test_from_layout_endpoint import seed_catalogue

        from .test_calx5_simulation import LAYOUT as LAYOUT_SIMULABLE

        seed_catalogue(self.company)
        from apps.stock.models import Produit
        Produit.objects.create(  # le module posé (710 W) au catalogue : le devis compose la pose dessinée
            company=self.company, nom='Panneau Module essai 710W', sku='PAN710-%s' % self.company.pk,
            prix_vente=Decimal('1400'), prix_achat=Decimal('1'), quantite_stock=100)
        Lead.objects.filter(pk=self.lead.pk).update(
            taille_souhaitee_kwc=Decimal('8'), type_installation='residentiel', ville='Casablanca',
            facture_hiver=Decimal('900'), facture_ete=Decimal('1100'))
        self.calepinage = Calepinage.objects.create(
            company=self.company, lead_id=self.lead.pk, titre='Pose 1239',
            roof_layout=copy.deepcopy(LAYOUT_SIMULABLE))

    @staticmethod
    def _materiel(materiel=None):
        """``patch_materiel`` (fiche à tolérance de puissance : cascade complète) sous la forme
        entière de ``resoudre_materiel`` — le contrôle de compatibilité de la génération lit ``produits``."""
        from .acal_livrables_helpers import _Patches, _reglages_du_cas
        from .test_acal_ombrage_servi import DemarrageRapideResultatCompletTest as Demarrage

        materiel = materiel or dict(Demarrage.MATERIEL_TOLERANCE, produits={}, provenances={})
        return _Patches(
            mock.patch('apps.calepinage.services.electrique.resoudre_materiel', return_value=materiel),
            mock.patch('apps.calepinage.services.electrique.parametres_societe', side_effect=_reglages_du_cas))

    def test_lot66_moteur_pas_encore_passe_le_materiel_absent_ne_refuse_pas(self):
        """Lot 66 (ACAL922, 3e tour) — premier POST sur une pose jamais simulée : le matériel vient de la conception
        du moteur, pas encore faite. « Aucun onduleur n'est désigné » n'est pas la cause : le moteur part (lancée,
        l'écran relance seul). Conception faite sans onduleur : le manque est vrai et reste dit. Mutant : ne plus
        écarter les lignes du matériel ⇒ rouge."""
        from apps.calepinage.services import simulation_auto as auto

        from .test_calx5_simulation import MATERIEL

        sans_onduleur = dict(MATERIEL, onduleur={})
        conception = 'apps.calepinage.services.equipements.materiel_de_la_conception'
        for faite, attendu in ((None, auto.ETAT_LANCEE), ({'produits': {'module': 1}}, auto.ETAT_INCOMPLETE)):
            with self.subTest(conception=faite), self._materiel(sans_onduleur), \
                    mock.patch.object(auto, 'par_le_moteur', return_value=True), \
                    mock.patch(conception, **({'return_value': faite} if faite else {'wraps': lambda c: {}})), \
                    mock.patch('apps.calepinage.services.layout._emettre_pose_enregistree') as emise:
                rendu = auto.lancer_simulation_automatique(self.calepinage, user=self.user)
            self.assertEqual(rendu['etat'], attendu, rendu)
            if attendu == auto.ETAT_INCOMPLETE:
                self.assertIn('materiel.onduleur', [m['champ'] for m in rendu['manquants']])
                emise.assert_not_called()
            else:
                emise.assert_called_once()

    def _generer(self):
        from apps.ventes import tasks as taches_ventes

        with self._materiel(), mock.patch.object(
                taches_ventes.task_relancer_conception, 'apply_async') as relance:
            with self.captureOnCommitCallbacks(execute=True):
                reponse = self.api.post(url_generer(self.calepinage.pk), {}, format='json')
        return reponse, relance

    def _jouer(self, relance, *, tours=5, client=None):
        """Joue les relances du moteur mises en file, et celles qu'elles mettent en file à leur tour
        (``tours`` au plus) — PVGIS rejoué (seul ce qui sort de la machine). Rend le nombre de tours."""
        from apps.ventes import tasks as taches_ventes

        from . import test_calx5_simulation as calx5

        appels = list(relance.call_args_list)
        for tour in range(tours):
            if not appels:
                return tour
            with self._materiel(), mock.patch.object(calx5.service, 'ClientPvgis', client or calx5._ClientRejoue), \
                    mock.patch.object(taches_ventes.task_relancer_conception, 'apply_async') as suite:
                with self.captureOnCommitCallbacks(execute=True):
                    for appel in appels:
                        taches_ventes.task_relancer_conception(**appel.kwargs['kwargs'])
            appels = list(suite.call_args_list)
        return tours if not appels else -1

    def test_acal1239_pose_non_simulee_refus_en_clair_et_simulation_en_file(self):
        from apps.calepinage.services.devis import MESSAGE_DEVIS_ATTEND_LA_SIMULATION as MESSAGE_SIMULATION_EN_COURS

        avant = Devis.objects.filter(company=self.company).count()
        reponse, relance = self._generer()
        self.assertEqual(reponse.status_code, 409, reponse.data)
        self.assertEqual(reponse.data['code'], 'simulation_en_cours')
        self.assertEqual(reponse.data['detail'], MESSAGE_SIMULATION_EN_COURS)
        self.assertEqual(Devis.objects.filter(company=self.company).count(), avant)
        relance.assert_called_once()  # la simulation est en file (relance du moteur, niveau 15)
        self.assertEqual(relance.call_args.kwargs['kwargs']['lead_id'], self.lead.pk)

    def test_lot51_empreinte_inchangee_le_resultat_range_est_reutilise(self):
        """Lot 51 (rejeu 20, clause c) — la pose simulée par la relance du moteur jouée, le job
        « sans attendre la file » parti au premier refus puis la relance de l'écran ne la recalculent
        pas : empreinte inchangée ⇒ le résultat rangé est réutilisé, rien de plus en file, et la
        génération passe. Lead neuf (5502076def, c266f3c634, voulu) : la relance simule la pose, range la
        conception, puis re-simule UNE fois, forcée, sur la consommation de cette conception.
        Mutant : ``empreinte_deja_calculee`` toujours faux ⇒ recalcul et refus."""
        from apps.calepinage import tasks as taches_cal
        from apps.calepinage.services import simulation as sim
        from apps.ventes import tasks as taches_ventes

        from . import test_calx5_simulation as calx5
        from .test_acal_completude_simulation import SOCLE_SAISI

        self._poser_le_module_710()
        Calepinage.objects.filter(pk=self.calepinage.pk).update(pertes=SOCLE_SAISI)  # résultat complet
        with mock.patch.object(taches_cal.relancer_moteur_calepinage, 'delay') as job:
            refus, relance = self._generer()
        self.assertEqual((refus.status_code, job.call_count), (409, 1), refus.data)
        vrai, calculs, forces = sim.simuler_calepinage, [], []

        def compter(*args, **kwargs):  # True : la simulation a calculé ; False : résultat rangé réutilisé
            rendu = vrai(*args, **kwargs)
            calculs.append(not (rendu or {}).get('deja_calcule'))
            forces.append(bool(kwargs.get('forcer')))
            return rendu
        p = mock.patch.object(sim, 'simuler_calepinage', compter)
        p.start()
        self.addCleanup(p.stop)
        self.assertGreater(self._jouer(relance), 0)  # la file du moteur a simulé la pose
        self.assertEqual((calculs, forces), ([True, True], [False, True]))  # sans, puis sur la conso de la conception
        calculs.clear()
        with self._materiel(), mock.patch.object(calx5.service, 'ClientPvgis', calx5._ClientRejoue), \
                mock.patch.object(taches_ventes.task_relancer_conception, 'apply_async'):
            with self.captureOnCommitCallbacks(execute=True):
                taches_cal.relancer_moteur_calepinage(**job.call_args.kwargs)  # puis le job sans file
        with mock.patch.object(taches_cal.relancer_moteur_calepinage, 'delay') as rejob:
            reponse, apres = self._generer()  # la relance de l'écran
        self.assertEqual(reponse.status_code, 201, reponse.data)
        self.assertEqual((calculs.count(True), apres.call_count, rejob.call_count), (0, 0, 0), calculs)

    def _poser_le_module_710(self):
        from django.core.cache import cache

        from apps.calepinage.services.profil_depart import appliquer_profil

        cache.clear()  # marqueurs de relance et travail du moteur : partent vides
        self.addCleanup(cache.clear)
        appliquer_profil(self.company, user=self.user)
        layout = copy.deepcopy(self.calepinage.roof_layout)
        layout['modules'] = [{'id': 'm710', 'libelle': 'Module d essai', 'source': 'fiche',
                              'longueurMm': 2384, 'largeurMm': 1303, 'pmaxWc': 710}]
        for zone in layout['zones']:
            zone['geometry']['moduleId'] = 'm710'
        Calepinage.objects.filter(pk=self.calepinage.pk).update(roof_layout=layout)

    def test_acal2090_pose_simulee_le_devis_fige_la_production_de_la_simulation(self):
        """ACAL1239 / ACAL2090 (reste 4) — la simulation rendue, ``generer-devis`` passe (201) et le
        devis fige la production de LA simulation de sa pose (P50 annuel rangé), jamais la production
        standard de la ville. La conception rangée par la relance ne périme pas la simulation : sa
        consommation n'entre pas dans l'empreinte (décision ACAL2083, voie (a)). Mutant : relire la
        conception dans ``consommation.facture_du_lead_lue`` ⇒ simulation périmée, devis sur la ville."""
        from .test_acal_completude_simulation import SOCLE_SAISI

        self._poser_le_module_710()
        Calepinage.objects.filter(pk=self.calepinage.pk).update(pertes=SOCLE_SAISI)  # résultat complet
        refus, relance = self._generer()
        self.assertEqual(refus.status_code, 409, refus.data)
        self.assertGreater(self._jouer(relance), 0)  # la relance du moteur a tourné (conception rangée)
        self.calepinage.refresh_from_db()
        simule = ((self.calepinage.resultat or {}).get('production') or {}).get('total') or {}
        self.assertTrue(simule.get('p50_kwh'), simule)  # la pose est simulée

        reponse, apres = self._generer()
        self.assertEqual(reponse.status_code, 201, reponse.data)
        self._jouer(apres)  # le recalcul de la conception que la génération met en file
        etude = Devis.objects.get(pk=reponse.data['devis']).etude_params['etude_horaire']
        self.assertEqual(etude.get('base_production', {}).get('source'), 'calepinage_enregistre', sorted(etude))
        self.assertAlmostEqual(float(etude['annuel']['production_kwh']), float(simule['p50_kwh']), delta=1)

    def test_acal2090_simulation_en_echec_le_repli_sur_la_ville_est_dit(self):
        """ACAL2090 (reste 4) — PVGIS en panne pendant la relance du moteur : la pose n'est pas simulée.
        La génération passe (jamais bloquée sans issue), le devis retombe sur la production de la ville,
        et ce repli est DIT par le contrôle « Un seul chiffre de production » (Prêt à envoyer) avec sa
        cause et son geste, jamais silencieux."""
        from apps.calepinage.services.pret_a_envoyer import controle_un_seul_chiffre
        from apps.calepinage.services.pvgis_serie import PvgisIndisponible

        from .test_acal_completude_simulation import SOCLE_SAISI

        class _PvgisEnPanne:
            def serie_irradiance(self, **_parametres):
                raise PvgisIndisponible('service météo injoignable (essai)')

        self._poser_le_module_710()
        Calepinage.objects.filter(pk=self.calepinage.pk).update(pertes=SOCLE_SAISI)
        refus, relance = self._generer()
        self.assertEqual(refus.data.get('code'), 'simulation_en_cours', refus.data)
        self.assertGreater(self._jouer(relance, client=_PvgisEnPanne), 0)
        self.calepinage.refresh_from_db()
        self.assertFalse(((self.calepinage.resultat or {}).get('production') or {}).get('total'))

        reponse, _suite = self._generer()
        self.assertEqual(reponse.status_code, 201, reponse.data)
        etude = Devis.objects.get(pk=reponse.data['devis']).etude_params['etude_horaire']
        self.assertNotIn('base_production', etude)  # la production standard de la ville
        self.calepinage.refresh_from_db()
        with self._materiel():
            controle = controle_un_seul_chiffre(self.calepinage)
        self.assertEqual(controle['valeur_texte'], 'Le devis retombera sur le standard de la ville', controle)
        self.assertEqual(controle['etat'], 'a_regler')
        self.assertTrue(controle['cause'] and controle['geste'], controle)

    def test_acal1239_conception_impossible_la_generation_n_est_pas_refusee_sans_issue(self):
        """ACAL1239 — la relance du moteur ne peut rien simuler (lead sans ville : conception
        refusée) : une fois la relance passée, la génération n'est plus refusée « en cours »."""
        Lead.objects.filter(pk=self.lead.pk).update(ville='')
        self._poser_le_module_710()
        refus, relance = self._generer()
        self.assertEqual(refus.data.get('code'), 'simulation_en_cours', refus.data)
        self.assertGreater(self._jouer(relance), 0)
        self.calepinage.refresh_from_db()
        self.assertFalse((self.calepinage.resultat or {}).get('production'))  # rien n'a été simulé
        reponse, _suite = self._generer()
        self.assertNotEqual(reponse.data.get('code'), 'simulation_en_cours', reponse.data)


class TailleEnCoursDeCalculTest(BaseApiCalepinage):
    """ACAL2091 (D-ACAL-277) — lead À FACTURE dont la conception se calcule encore (aucune version rangée,
    premier calcul en file) : « Générer le devis » ne remplit plus le toit sans rien demander. 409
    ``confirmation_taille`` de motif ``conception_en_cours`` qui dit ce qui manque et le geste ; aucun devis
    créé ; confirmé, il passe ; la taille décidée (conception rangée), il passe sans question, même devis."""

    def setUp(self):
        super().setUp()
        from django.core.cache import cache

        from apps.calepinage.services.layout import enregistrer_layout
        from apps.ventes.tests.test_from_layout_endpoint import seed_catalogue

        from .test_acal_generer_devis_portes import TOIT

        cache.clear()  # marqueurs de relance du moteur : partent vides
        self.addCleanup(cache.clear)
        seed_catalogue(self.company)
        Lead.objects.filter(pk=self.lead.pk).update(facture_hiver=Decimal('1800'))
        self.calepinage = Calepinage.objects.create(
            company=self.company, lead_id=self.lead.pk, titre='QA-ACAL2091')
        enregistrer_layout(self.calepinage, copy.deepcopy(TOIT), user=self.user)

    def _generer(self, corps):
        from apps.ventes import tasks as taches_ventes

        with mock.patch.object(taches_ventes.task_relancer_conception, 'apply_async'):
            return self.api.post(url_generer(self.calepinage.pk), corps, format='json')

    @staticmethod
    def _panneaux(reponse):
        from apps.calepinage.services.devis import _panneaux_du_devis

        return _panneaux_du_devis(Devis.objects.get(pk=reponse.data['devis']))

    def test_acal2091_calcul_en_cours_refus_sans_confirmation(self):
        from apps.calepinage.services.devis_retenu import REFUS_CONCEPTION_EN_COURS

        avant = Devis.objects.filter(company=self.company).count()
        question = self._generer({})
        self.assertEqual(question.status_code, 409, question.data)
        self.assertEqual(question.data['code'], 'confirmation_taille', question.data)
        self.assertEqual(question.data['motif'], 'conception_en_cours')
        self.assertEqual(question.data['champ'], 'confirmer_taille')
        self.assertEqual(question.data['refus'], REFUS_CONCEPTION_EN_COURS)
        self.assertIn('n’est pas encore calculée', question.data['detail'])
        self.assertIn('12 panneaux', question.data['detail'])
        self.assertIn('Attendez la fin du calcul', question.data['detail'])
        self.assertIn('confirmez ce nombre de panneaux', question.data['detail'])
        self.assertEqual(Devis.objects.filter(company=self.company).count(), avant)

    def test_acal2091_calcul_en_cours_accepte_avec_confirmation(self):
        confirme = self._generer({'confirmer_taille': True})
        self.assertEqual(confirme.status_code, 201, confirme.data)
        self.assertEqual(self._panneaux(confirme), 12)  # la pose, telle que dessinée

    def test_acal2091_taille_deja_decidee_devis_inchange_sans_question(self):
        from .test_acal_cible_lead import ranger_conception

        ranger_conception(lead=self.lead, nb=12)
        reponse = self._generer({})
        self.assertEqual(reponse.status_code, 201, reponse.data)
        self.assertEqual(self._panneaux(reponse), 12)


class AvertissementsDuDevisFinalTest(BaseApiCalepinage):
    """Lot 49 (rejeu 15) — chemin RÉEL : pose ENREGISTRÉE de 6 modules 710 W désignés par leur fiche, petit
    onduleur dont la borne de courant refuse le 710 W, ``POST generer-devis`` sans constructeur simulé. Les
    avertissements servis (la boîte « À lire avant d'envoyer ce devis ») décrivent le devis FINAL : aucun
    produit nommé qui ne soit pas sur ses lignes (jamais « … a été composé à la place » d'un panneau que la
    pose a remis), le couple incompatible du devis final restant dit."""

    def setUp(self):
        super().setUp()
        from django.core.cache import cache

        from .test_acal_cible_lead import ranger_conception

        cache.clear()  # marqueurs de relance du moteur : partent vides
        self.addCleanup(cache.clear)

        produit = self._produit

        module = dict(type_fiche='module', noct_c=Decimal('45.0'), temp_coeff_voc_pct_c=Decimal('-0.270'),
                      temp_coeff_pmax_pct_c=Decimal('-0.350'))
        self.p710 = produit('Panneau Canadien Solar 710W', 'P710', '1500', **dict(
            module, pmax_wc=Decimal('710.00'), voc_v=Decimal('48.30'), vmp_v=Decimal('40.40'),
            isc_a=Decimal('18.59'), imp_a=Decimal('17.59')))
        self.p550 = produit('Panneau mono 550W', 'P550', '1100', **dict(
            module, pmax_wc=Decimal('550.00'), voc_v=Decimal('49.90'), vmp_v=Decimal('41.80'),
            isc_a=Decimal('14.02'), imp_a=Decimal('13.16')))
        onduleur = dict(type_fiche='onduleur', ond_phases=1, ond_n_mppt=1, ond_mppt_v_min=Decimal('125.0'),
                        ond_mppt_v_max=Decimal('425.0'), ond_v_max_abs=Decimal('500.0'),
                        ond_v_demarrage_v=Decimal('125.0'), ond_rendement_euro_pct=Decimal('97.0'),
                        ond_bat_aucune=True)
        # Le petit onduleur : 17 A d'Isc au MPPT, sous les 18,59 A du 710 W (couple incompatible).
        self.petit = produit('Onduleur réseau Petit 4kW Monophasé', 'O4', '9000', **dict(
            onduleur, ond_ac_kw=Decimal('4.00'), ond_i_max_mppt_a=Decimal('16.0'),
            ond_isc_max_mppt_a=Decimal('17.0')))
        Lead.objects.filter(pk=self.lead.pk).update(
            taille_souhaitee_kwc=Decimal('4'), type_installation='residentiel')
        ranger_conception(lead=self.lead, nb=6)  # taille décidée : aucune question (ACAL2091)
        self.calepinage = Calepinage.objects.create(
            company=self.company, lead_id=self.lead.pk, titre='Pose L49')

    def _produit(self, nom, sku, prix, **fiche):
        from apps.stock.models import FicheTechnique, Produit

        objet = Produit.objects.create(company=self.company, nom=nom, sku='L49-%s' % sku, prix_vente=Decimal(prix),
                                       prix_achat=Decimal('1'), quantite_stock=100)
        FicheTechnique.objects.create(company=self.company, produit=objet, **fiche)
        return objet

    def _onduleur(self, nom, sku, **fiche):
        base = dict(type_fiche='onduleur', ond_phases=1, ond_n_mppt=2, ond_mppt_v_min=Decimal('125.0'),
                    ond_mppt_v_max=Decimal('500.0'), ond_v_max_abs=Decimal('550.0'),
                    ond_v_demarrage_v=Decimal('125.0'), ond_rendement_euro_pct=Decimal('97.0'),
                    ond_ac_kw=Decimal('6.00'), ond_i_max_mppt_a=Decimal('25.0'), ond_isc_max_mppt_a=Decimal('32.0'),
                    ond_bat_aucune=True)
        return self._produit(nom, sku, '12000', **dict(base, **fiche))

    def _poser(self, entree=None, scenario='reseau'):
        from apps.calepinage.services.layout import enregistrer_layout

        pose = {'scenario': scenario, 'panelWatt': 710,
                'modules': [{'id': 'm710', 'libelle': self.p710.nom, 'source': 'fiche',
                             'produitId': self.p710.pk, 'pmaxWc': 710}],
                'zones': [{'id': 'A', 'label': 'A', 'geometry': {
                    'moduleId': 'm710', 'azimuthDeg': 180, 'tiltDeg': 20,
                    'panels': [{'cx': i, 'cy': 0} for i in range(6)]}}]}
        enregistrer_layout(self.calepinage, pose, user=self.user)
        if entree is not None:
            from apps.calepinage.services.electrique import CLE_ENTREE

            self.calepinage.refresh_from_db()
            resultat = dict(self.calepinage.resultat or {}, **{CLE_ENTREE: entree})
            Calepinage.objects.filter(pk=self.calepinage.pk).update(resultat=resultat)

    def _generer(self, corps=None, statut=201, api=None, **entetes):
        from apps.ventes import tasks as taches_ventes

        lancer = 'apps.calepinage.services.simulation_auto.lancer_simulation_automatique'
        with mock.patch(lancer, return_value={'etat': 'a_jour', 'job_id': None, 'manquants': []}), \
                mock.patch.object(taches_ventes.task_relancer_conception, 'apply_async'):
            reponse = (api or self.api).post(url_generer(self.calepinage.pk), corps or {}, format='json',
                                             **entetes)
        self.assertEqual(reponse.status_code, statut, reponse.data)
        if statut != 201:
            return reponse, None
        return reponse, Devis.objects.get(pk=reponse.data['devis'])

    def _lignes(self, devis, *produits):
        cles = {p.pk for p in produits}
        return {li.produit_id: int(li.quantite) for li in devis.lignes.all()
                if li.produit_id in cles and int(li.quantite or 0)}

    def _sans_produit_absent(self, avertissements, devis):
        self.assertFalse([a for a in avertissements if 'à la place' in a and 'Panneau' in a], avertissements)
        self.assertEqual(self._nommes_hors_devis(avertissements, devis), [], avertissements)

    def _nommes_hors_devis(self, avertissements, devis):
        """Les produits du catalogue de ce test NOMMÉS par un avertissement et absents des lignes du devis."""
        from apps.stock.models import Produit

        vendus = {li.produit_id for li in devis.lignes.all() if int(li.quantite or 0)}
        return sorted({p.nom for p in Produit.objects.filter(company=self.company)
                       for a in avertissements if '« %s »' % p.nom in a and p.pk not in vendus})

    def test_l49_panneau_de_la_pose_aucun_remplacement_intermediaire_dit(self):
        """Mutant : rendre à ``composition_residentielle`` les avertissements du repli PVCOMPAT du panneau
        automatique quand la pose désigne ses modules ⇒ « Panneau remplacé … mono 550W » revient, rouge.
        Rejeu 33 : le contrôle électrique juge l'onduleur que le devis prend (le Petit, 17,0 A d'Isc admis) ; il
        refuse donc sans dérogation, et le devis se génère avec elle."""
        self._poser()
        refus, _ = self._generer(statut=409)
        self.assertIn('(17,0 A)', refus.data['electrique']['bloquants'][0]['libelle'])
        reponse, devis = self._generer({'derogation_electrique': {'motif': 'Couple vérifié sur site par le chef.'}})
        avertissements = list(reponse.data['avertissements'])
        panneaux = {li.produit_id: int(li.quantite) for li in devis.lignes.all()
                    if li.produit_id in (self.p710.pk, self.p550.pk) and int(li.quantite or 0)}
        self.assertEqual(panneaux, {self.p710.pk: 6})  # le devis vend la pose
        self.assertFalse([a for a in avertissements if 'remplacé pour compatibilité' in a], avertissements)
        self.assertEqual(self._nommes_hors_devis(avertissements, devis), [], avertissements)
        # Le couple du devis FINAL, lui, reste dit (il est vrai).
        self.assertTrue([a for a in avertissements if self.p710.nom in a and 'incompatible' in a], avertissements)

    def test_l49_onduleur_designe_aucun_remplacement_intermediaire_dit(self):
        """Onduleur DÉSIGNÉ à l'étape Électrique (le Grand) quand le choix automatique serait le Petit, que le
        710 W ne supporte pas : la désignation court-circuite le choix dans la MÊME composition ; aucune phrase
        ne nomme le Petit ni aucun produit absent du devis."""
        grand = self._onduleur('Onduleur réseau Grand 6kW Monophasé', 'O6')
        self._poser(entree={'onduleur_produit': grand.pk, 'nombre_onduleurs': 1})
        reponse, devis = self._generer()
        avertissements = list(reponse.data['avertissements'])
        self.assertEqual(self._lignes(devis, self.petit, grand), {grand.pk: 1}, avertissements)
        self.assertEqual(self._lignes(devis, self.p710, self.p550), {self.p710.pk: 6})
        self.assertFalse([a for a in avertissements if self.petit.nom in a], avertissements)
        self._sans_produit_absent(avertissements, devis)

    def test_l49_batterie_designee_aucun_remplacement_intermediaire_dit(self):
        """Batterie DÉSIGNÉE (une autre est au vivier) sur une pose hybride : le devis vend la batterie désignée
        et aucune phrase ne nomme une batterie, un onduleur ou un panneau absent du devis."""
        hybride = self._onduleur('Onduleur hybride 6kW Monophasé', 'H6', ond_bat_aucune=False,
                                 ond_bat_v_min=Decimal('40.0'), ond_bat_v_max=Decimal('60.0'))
        batterie = dict(type_fiche='batterie', bat_v_nominal=Decimal('51.2'), bat_dod_pct=Decimal('90.0'),
                        bat_rendement_ar_pct=Decimal('94.0'), bat_max_charge_kw=Decimal('5.0'),
                        bat_max_decharge_kw=Decimal('5.0'))
        b10 = self._produit('Batterie 10 kWh', 'B10', '30000', **dict(batterie, bat_kwh_nominal=Decimal('10.0')))
        b5 = self._produit('Batterie 5 kWh', 'B5', '16000', **dict(batterie, bat_kwh_nominal=Decimal('5.0')))
        self._poser(entree={'batterie': {'produit': b10.pk, 'packs': 1}}, scenario='hybride')
        reponse, devis = self._generer()
        avertissements = list(reponse.data['avertissements'])
        self.assertEqual(self._lignes(devis, b10, b5), {b10.pk: 1}, avertissements)
        self.assertEqual(self._lignes(devis, hybride), {hybride.pk: 1}, avertissements)
        self._sans_produit_absent(avertissements, devis)

    # ── Lot 69 (fondateur, 21/12/2026) — couple panneau + onduleur incompatible : refusé, le Directeur passe outre ──
    def _commercial(self):
        from apps.roles.permissions_registre import COMMERCIAL_PERMISSIONS

        role = Role.objects.create(company=self.company, nom='Commercial L69',
                                   permissions=list(COMMERCIAL_PERMISSIONS))
        compte = User.objects.create_user(username='cal_l69_com', password='x', company=self.company, role=role)
        # Le Commercial lit en portée « les siens » (ACAL295 / ACRM28) : le lead de ce calepinage est LE SIEN,
        # sinon le calepinage lui est invisible (404) et le refus du couple ne serait jamais atteint.
        Lead.objects.filter(pk=self.lead.pk).update(owner=compte)
        return self._client(compte)

    def _journal_passe_outre(self):
        from django.apps import apps as django_apps

        AuditLog = django_apps.get_model('audit', 'AuditLog')
        return AuditLog.objects.filter(detail__startswith='Passe-outre du directeur')

    def test_lot69_couple_incompatible_refus_409_dit_les_valeurs_et_le_champ(self):
        """Onduleur DÉSIGNÉ (le Petit, 17,0 A admis) que le 710 W (18,59 A) dépasse : 409 ``couple_incompatible``
        nommant ``onduleur_produit``, la raison dite mot pour mot, aucun devis écrit ; marqué ``passe_outre`` pour
        le Directeur seulement. Une dérogation électrique ne le lève pas. Rejeu du 21/12 (ACAL2145) : la raison est
        celle de la POSE relue (ses chiffres, ceux de l'étape Électrique), jamais la « configuration supposée » du
        balayage de ventes. Mutant « raisons du verdict de ventes » ⇒ rouge."""
        from apps.calepinage.services.pose_pour_moteur import refus_du_couple_sur_la_pose

        self._poser(entree={'onduleur_produit': self.petit.pk, 'nombre_onduleurs': 1})
        refus_pose = refus_du_couple_sur_la_pose(self.company, self.calepinage.pk, self.p710.pk, self.petit.pk)
        self.assertTrue(refus_pose, refus_pose)
        refus, _ = self._generer({'derogation_electrique': {'motif': 'Vu sur site.'}}, statut=409)
        self.assertEqual(refus.data['code'], 'couple_incompatible', refus.data)
        self.assertEqual(refus.data['champ'], 'onduleur_produit')
        self.assertEqual(refus.data['passe_outre'], 'directeur')
        detail = refus.data['detail']
        for attendu in (self.p710.nom, self.petit.nom, str(refus_pose[0]).rstrip(' .'), 'étape Électrique'):
            self.assertIn(attendu, detail)
        self.assertNotIn('configuration supposée', detail)
        self.assertFalse(Devis.objects.filter(company=self.company, lead_id=self.lead.pk).exists())
        refus, _ = self._generer(statut=409, api=self._commercial())
        self.assertEqual(refus.data['code'], 'couple_incompatible', refus.data)
        self.assertNotIn('passe_outre', refus.data)

    def test_lot69_directeur_avec_l_en_tete_passe_et_le_journal_le_dit(self):
        self._poser(entree={'onduleur_produit': self.petit.pk, 'nombre_onduleurs': 1})
        reponse, devis = self._generer({'derogation_electrique': {'motif': 'Couple vérifié sur site.'}},
                                       HTTP_X_TAQINOR_PASSE_OUTRE='directeur')
        self.assertTrue(reponse.data['devis'])
        ligne = self._journal_passe_outre().get(object_id=str(devis.pk))
        self.assertIn(self.petit.nom, ligne.detail)

    def test_lot69_commercial_avec_l_en_tete_reste_refuse(self):
        self._poser(entree={'onduleur_produit': self.petit.pk, 'nombre_onduleurs': 1})
        refus, _ = self._generer(statut=409, api=self._commercial(), HTTP_X_TAQINOR_PASSE_OUTRE='directeur')
        self.assertEqual(refus.data['code'], 'couple_incompatible', refus.data)
        self.assertNotIn('passe_outre', refus.data)
        self.assertFalse(Devis.objects.filter(company=self.company, lead_id=self.lead.pk).exists())
        self.assertFalse(self._journal_passe_outre().exists())
        # Le couple compatible (le Grand désigné) est inchangé : ``test_l49_onduleur_designe_…`` le génère.

    def test_lot69_couple_juge_sur_la_pose_reelle(self):
        """Critique lot 69, point 5 — le verdict de ventes dit « incompatible » (balayage des
        configurations : sous le seuil bas) ; la pose RÉELLE décide. Aucun panneau posé lu ⇒ aucun refus ;
        petite pose câblée sur un grand onduleur, sans refus bloquant ⇒ aucun refus ; la pose refuse, ou ne
        juge pas encore (chaînes non conçues) ⇒ le refus. Mutant « verdict sans la pose » ⇒ rouge."""
        from apps.calepinage.services.devis import _couple_incompatible

        calepinage = mock.Mock(company=self.company, pk=0)
        verdict = {'panneau_onduleur': {'statut': 'incompatible', 'raisons': ['sous le seuil bas de 1,00']}}
        cas = (({'nb_panneaux': 0}, [], False), (None, None, False), ({'nb_panneaux': 4}, [], False),
               ({'nb_panneaux': 4}, ['la chaîne dépasse'], True), ({'nb_panneaux': 4}, None, True))
        for pose, refus, refuse in cas:
            with self.subTest(pose=pose, refus=refus), \
                    mock.patch('apps.calepinage.services.devis._onduleur_designe', return_value={'produit_id': 0}), \
                    mock.patch('apps.calepinage.services.electrique.entree_stockee', return_value={}), \
                    mock.patch('apps.calepinage.services.electrique.resoudre_materiel',
                               return_value={'produits': {'module': 0}}), \
                    mock.patch('apps.calepinage.services.equipements.compatibilite_du_materiel',
                               return_value=verdict), \
                    mock.patch('apps.calepinage.services.pose_pour_moteur.cablage_de_la_pose', return_value=pose), \
                    mock.patch('apps.calepinage.services.pose_pour_moteur.refus_du_couple_sur_la_pose',
                               return_value=refus):
                couple = _couple_incompatible(calepinage)
                self.assertEqual(couple is not None, refuse, couple)
                if refuse:  # ACAL2145 : la phrase de la pose quand elle juge, sinon celle de ventes
                    self.assertEqual(couple['raison'], 'la chaîne dépasse' if refus else 'sous le seuil bas de 1,00')

    def test_lot70_la_pose_refuse_meme_si_ventes_dit_sous_reserve(self):
        """Lot 70 (R5, B1) — la carte « Prêt à envoyer ? » et la remise à jour jugent la pose d'abord ; la
        génération aussi : un refus bloquant de la pose refuse le couple même quand le balayage de ventes le
        dit « sous réserve » ou « compatible » (sinon seule la dérogation électrique, ouverte à tout rôle,
        restait). Sans jugement de la pose (``None``), ce verdict-là ne refuse pas. Mutant « ventes d'abord »
        ⇒ rouge."""
        from apps.calepinage.services.devis import _couple_incompatible

        calepinage = mock.Mock(company=self.company, pk=0)
        refus_b1 = ['pose relue — tension à vide par grand froid 51,3 V au-dessus de 40,0 V']
        cas = (('reserve', refus_b1, True), ('compatible', refus_b1, True), ('reserve', None, False),
               ('reserve', [], False))
        for statut, refus, refuse in cas:
            verdict = {'panneau_onduleur': {'statut': statut, 'raisons': ['autre configuration']}}
            with self.subTest(statut=statut, refus=refus), \
                    mock.patch('apps.calepinage.services.devis._onduleur_designe', return_value={'produit_id': 0}), \
                    mock.patch('apps.calepinage.services.electrique.entree_stockee', return_value={}), \
                    mock.patch('apps.calepinage.services.electrique.resoudre_materiel',
                               return_value={'produits': {'module': 0}}), \
                    mock.patch('apps.calepinage.services.equipements.compatibilite_du_materiel',
                               return_value=verdict), \
                    mock.patch('apps.calepinage.services.pose_pour_moteur.cablage_de_la_pose',
                               return_value={'nb_panneaux': 12}), \
                    mock.patch('apps.calepinage.services.pose_pour_moteur.refus_du_couple_sur_la_pose',
                               return_value=refus):
                couple = _couple_incompatible(calepinage)
                self.assertEqual(couple is not None, refuse, couple)
                if refuse:
                    self.assertEqual(couple['raison'], refus_b1[0])

    # ── Rejeu du 21/12 (ACAL2145) — le passe-outre du couple couvre ses bloquants de chaîne, rien d'autre ──
    def _verdict_reduit(self, ajout=None):
        """``verdict_de_conception`` RÉEL, réduit à ses bloquants de chaîne (ceux qui jugent le couple), plus
        ``ajout`` : le cas de la pose réelle sans dépendre des autres contrôles de cette fixture."""
        from apps.calepinage.services import electrique
        from apps.calepinage.services.devis import CODES_BLOQUANTS_DU_COUPLE

        reel = electrique.verdict_de_conception
        vus = []

        def lire(calepinage):
            verdict = reel(calepinage)
            du_couple = [b for b in verdict['bloquants'] if b.get('code') in CODES_BLOQUANTS_DU_COUPLE]
            vus.extend(du_couple)
            return dict(verdict, bloquants=du_couple + list(ajout or ()))
        return mock.patch.object(electrique, 'verdict_de_conception', side_effect=lire), vus

    def test_acal2145_directeur_sans_derogation_le_devis_est_cree_et_le_journal_le_dit(self):
        """Le Directeur passe outre le couple SANS saisir de dérogation : les bloquants de chaîne du couple
        (courant au-dessus de l'entrée) sont le même fait ⇒ devis créé, ligne « Passe-outre du directeur » au
        journal. Mutant « la garde électrique ignore le passe-outre » ⇒ 409 « verdict électrique bloquant », rouge."""
        self._poser(entree={'onduleur_produit': self.petit.pk, 'nombre_onduleurs': 1})
        patch, vus = self._verdict_reduit()
        with patch:
            reponse, devis = self._generer(HTTP_X_TAQINOR_PASSE_OUTRE='directeur')
        self.assertTrue(vus, 'la pose de ce test doit porter un bloquant de chaîne du couple')
        self.assertTrue(reponse.data['devis'])
        ligne = self._journal_passe_outre().get(object_id=str(devis.pk))
        self.assertIn(self.petit.nom, ligne.detail)

    def test_acal2145_autre_bloquant_reste_refuse_et_nomme(self):
        """Passe-outre du couple accordé, mais un AUTRE contrôle bloque (terre non justifiée) : 409 qui ne liste
        QUE ce bloquant restant, dit que le passe-outre est accordé ; aucun devis, aucune ligne au journal."""
        autre = {'code': 'TERRE_JUSTIFICATION_MANQUANTE', 'libelle': 'Prise de terre non justifiée.',
                 'detail': 'terre'}
        self._poser(entree={'onduleur_produit': self.petit.pk, 'nombre_onduleurs': 1})
        patch, _ = self._verdict_reduit([autre])
        with patch:
            refus, _ = self._generer(statut=409, HTTP_X_TAQINOR_PASSE_OUTRE='directeur')
        self.assertEqual([b['code'] for b in refus.data['electrique']['bloquants']],
                         ['TERRE_JUSTIFICATION_MANQUANTE'], refus.data)
        self.assertIn('passe-outre', refus.data['detail'])
        self.assertFalse(Devis.objects.filter(company=self.company, lead_id=self.lead.pk).exists())
        self.assertFalse(self._journal_passe_outre().exists())


# Lot 69 (version2-fin) : « Générer le devis » et « sync-devis » quand le calepinage est occupé. L'attente du
# verrou est bornée, au-delà 409 ``calepinage_occupe`` sans rien écrire ; la génération est une seule transaction.
SIMULATION_A_JOUR = {'etat': 'a_jour', 'job_id': None, 'manquants': []}


class _ErreurDuPilote(Exception):
    """Ce que psycopg2 attache en ``__cause__`` d'une ``OperationalError`` de Django."""

    def __init__(self, pgcode):
        super().__init__(pgcode)
        self.pgcode = pgcode


def erreur_de_base(pgcode):
    """Une ``OperationalError`` telle que Django la lève : l'erreur du pilote (et son code) en ``__cause__``."""
    erreur = OperationalError('canceling statement due to lock timeout')
    erreur.__cause__ = _ErreurDuPilote(pgcode)
    return erreur


class GenererCalepinageOccupeTest(BaseApiCalepinage):

    def setUp(self):
        super().setUp()
        garde = mock.patch('apps.calepinage.services.simulation_auto.lancer_simulation_automatique',
                           return_value=SIMULATION_A_JOUR)
        garde.start()
        self.addCleanup(garde.stop)
        from apps.ventes.tests.test_from_layout_endpoint import seed_catalogue

        from .test_acal_cible_lead import ranger_conception

        seed_catalogue(self.company)
        Lead.objects.filter(pk=self.lead.pk).update(taille_souhaitee_kwc=Decimal('5'))
        ranger_conception(lead=self.lead, nb=9)
        self.calepinage = Calepinage.objects.create(company=self.company, lead_id=self.lead.pk, titre='V2-FIN')
        enregistrer_layout(self.calepinage, copy.deepcopy(TOIT), user=self.user)

    def _nombre_de_devis(self):
        return Devis.objects.filter(company=self.company).count()

    def test_calepinage_occupe_409_en_clair_rien_ecrit(self):
        """Verrou non obtenu dans l'attente bornée ⇒ 409 ``calepinage_occupe`` qui dit quoi faire ; aucun devis,
        aucun lien. Libéré, le même geste crée le devis. Mutant « verrou sans borne ni refus » ⇒ rouge."""
        avant = self._nombre_de_devis()
        with mock.patch('apps.calepinage.services.devis._verrouiller_le_calepinage',
                        side_effect=erreur_de_base('55P03')):
            occupe = self.api.post(url_generer(self.calepinage.pk), {}, format='json')
        self.assertEqual(occupe.status_code, 409, occupe.data)
        self.assertEqual(occupe.data['code'], 'calepinage_occupe')
        self.assertIn('Une simulation est en cours', occupe.data['detail'])
        self.assertIn('Réessayez dans un instant', occupe.data['detail'])
        self.assertEqual(self._nombre_de_devis(), avant)
        self.assertIsNone(Calepinage.objects.get(pk=self.calepinage.pk).devis_id)

        libre = self.api.post(url_generer(self.calepinage.pk), {}, format='json')
        self.assertEqual(libre.status_code, 201, libre.data)
        self.assertEqual(Calepinage.objects.get(pk=self.calepinage.pk).devis_id, libre.data['devis'])

    def test_interblocage_et_delai_d_instruction_aussi_en_409(self):
        for code in ('40P01', '57014'):
            with self.subTest(code=code), mock.patch('apps.calepinage.services.devis._verrouiller_le_calepinage',
                                                     side_effect=erreur_de_base(code)):
                reponse = self.api.post(url_generer(self.calepinage.pk), {}, format='json')
                self.assertEqual((reponse.status_code, reponse.data['code']), (409, 'calepinage_occupe'))

    def test_autre_erreur_de_base_remonte_telle_quelle(self):
        """Une erreur de base qui n'est PAS une attente de verrou n'est jamais déguisée en « occupé »."""
        from apps.calepinage.services.devis import DevisRefuse, generer_devis

        with mock.patch('apps.calepinage.services.devis._verrouiller_le_calepinage',
                        side_effect=erreur_de_base('08006')):
            with self.assertRaises(OperationalError) as leve:
                generer_devis(Calepinage.objects.get(pk=self.calepinage.pk), user=self.user, journal={})
        self.assertNotIsInstance(leve.exception, DevisRefuse)

    def test_echec_apres_la_creation_ne_laisse_aucun_devis(self):
        """L'ordre des écritures : verrou, devis + lien, trace, dérogation consignée — dans UNE transaction. Un
        échec à la dernière étape défait le devis déjà créé et son lien. Mutant « génération hors transaction
        unique » ⇒ un devis orphelin reste ⇒ rouge."""
        from apps.calepinage.services.devis import generer_devis

        avant = self._nombre_de_devis()
        with mock.patch('apps.calepinage.services.devis._consigner_et_servir',
                        side_effect=erreur_de_base('40P01')):
            with self.assertRaises(OperationalError):
                generer_devis(Calepinage.objects.get(pk=self.calepinage.pk), user=self.user, journal={})
        self.assertEqual(self._nombre_de_devis(), avant)
        self.assertIsNone(Calepinage.objects.get(pk=self.calepinage.pk).devis_id)


class GenererVerrouReelTest(TransactionTestCase):
    """Deux connexions RÉELLES : une simulation tient la ligne du calepinage ; « Générer le devis » rend le 409
    au bout de l'attente bornée (ramenée ici à 300 ms), sans rien écrire — jamais le 500 du délai de 30 s.

    Jamais sauté : la base des tests est toujours PostgreSQL (``erp_agentique/settings/base.py``, aucun autre
    moteur) — ENF23 n'admet de saut que pour un service absent de l'environnement."""

    def setUp(self):
        from django.contrib.auth import get_user_model

        from apps.roles.models import Role
        from apps.roles.permissions_registre import DIRECTEUR_PERMISSIONS
        from apps.ventes.tests.test_from_layout_endpoint import seed_catalogue
        from authentication.models import Company

        from .test_acal_cible_lead import ranger_conception

        garde = mock.patch('apps.calepinage.services.simulation_auto.lancer_simulation_automatique',
                           return_value=SIMULATION_A_JOUR)
        garde.start()
        self.addCleanup(garde.stop)
        self.company = Company.objects.create(nom='V2 fin Co', slug='v2-fin-co')
        role = Role.objects.create(company=self.company, nom='Directeur', permissions=list(DIRECTEUR_PERMISSIONS))
        self.user = get_user_model().objects.create_user(username='v2-fin', password='x', company=self.company,
                                                         role=role)
        self.lead = Lead.objects.create(company=self.company, nom='Toiture V2 fin', taille_souhaitee_kwc=Decimal('5'))
        ranger_conception(lead=self.lead, nb=9)
        seed_catalogue(self.company)
        self.calepinage = Calepinage.objects.create(company=self.company, lead_id=self.lead.pk, titre='V2-FIN')
        enregistrer_layout(self.calepinage, copy.deepcopy(TOIT), user=self.user)

    def test_verrou_tenu_par_une_simulation_409_sans_rien_ecrire(self):
        from apps.calepinage.services.devis import DevisRefuse, generer_devis

        tenu, relacher = threading.Event(), threading.Event()

        def simulation():
            try:
                with transaction.atomic():
                    list(Calepinage.objects.select_for_update().filter(pk=self.calepinage.pk).values_list('pk'))
                    tenu.set()
                    relacher.wait(30)
            finally:
                connection.close()

        fil = threading.Thread(target=simulation)
        fil.start()
        try:
            self.assertTrue(tenu.wait(30))
            with mock.patch('apps.calepinage.services.devis.ATTENTE_VERROU_GENERATION', '300ms'):
                with self.assertRaises(DevisRefuse) as refus:
                    generer_devis(Calepinage.objects.get(pk=self.calepinage.pk), user=self.user, journal={})
        finally:
            relacher.set()
            fil.join(30)
        self.assertEqual((refus.exception.statut, refus.exception.donnees['code']), (409, 'calepinage_occupe'))
        self.assertEqual(Devis.objects.filter(company=self.company).count(), 0)
        self.assertIsNone(Calepinage.objects.get(pk=self.calepinage.pk).devis_id)
        # Libéré : la même génération aboutit (le délai de verrou d'avant est rétabli pour la suite).
        devis, cree = generer_devis(Calepinage.objects.get(pk=self.calepinage.pk), user=self.user, journal={})
        self.assertTrue(cree)
        self.assertEqual(Calepinage.objects.get(pk=self.calepinage.pk).devis_id, devis.pk)


VUE = 'apps.calepinage.views.calepinages.'


class VuesCalepinageOccupeTest(BaseApiCalepinage):

    def setUp(self):
        super().setUp()
        self.calepinage = Calepinage.objects.create(company=self.company, lead_id=self.lead.pk, titre='V2-FIN vues')
        self.urls = {'generer_devis': f'{url_detail(self.calepinage.pk)}generer-devis/',
                     'resynchroniser_devis': f'{url_detail(self.calepinage.pk)}sync-devis/'}

    def test_verrou_ou_interblocage_409_en_clair(self):
        for service, url in self.urls.items():
            for code in ('55P03', '40P01', '57014'):
                with self.subTest(service=service, code=code), \
                        mock.patch(VUE + service, side_effect=erreur_de_base(code)):
                    reponse = self.api.post(url, {}, format='json')
                    self.assertEqual(reponse.status_code, 409, reponse.data)
                    self.assertEqual(reponse.data['code'], 'calepinage_occupe')
                    self.assertIn('Réessayez dans un instant', reponse.data['detail'])

    def test_autre_erreur_de_base_jamais_avalee(self):
        """Une erreur de base qui n'est PAS une attente de verrou est relevée par la vue
        (``refus_calepinage_occupe``) : le gestionnaire d'exceptions du projet (``core.exceptions``) en fait le
        500 ``server_error`` journalisé — jamais un 409 « occupé », jamais un succès. Le client de test ne la
        voit donc pas comme une exception levée."""
        for service, url in self.urls.items():
            with self.subTest(service=service), mock.patch(VUE + service, side_effect=erreur_de_base('08006')):
                reponse = self.api.post(url, {}, format='json')
                self.assertEqual(reponse.status_code, 500)
                self.assertEqual(reponse.data['error']['code'], 'server_error')
                self.assertNotEqual(reponse.data.get('code'), 'calepinage_occupe')


class LongueurDeCableAuDevisTest(BaseApiCalepinage):
    """Le câble solaire DC du devis suit la longueur de liaison du calepinage ; sans elle, la règle de
    départ (30 m par sens et par entrée MPPT) reste, et elle est dite avec le champ à remplir."""

    def setUp(self):
        import datetime

        from apps.stock.models import Produit
        from apps.ventes.domain.regles_calcul import COUPURE_LONGUEURS_SAISIES
        from apps.ventes.tests.test_from_layout_endpoint import seed_catalogue

        from .test_acal_cible_lead import ranger_conception

        super().setUp()
        # Les longueurs saisies comptent à partir de leur coupure, au calepinage comme au devis.
        jour = mock.patch('django.utils.timezone.localdate',
                          return_value=datetime.date(*COUPURE_LONGUEURS_SAISIES))
        jour.start()
        self.addCleanup(jour.stop)
        seed_catalogue(self.company)
        Produit.objects.create(
            company=self.company, nom='Câble solaire Nexans 6 mm² (au mètre)', sku='CAB-DC-M',
            prix_vente=Decimal('14.40'), prix_achat=Decimal('1'), quantite_stock=1000)
        self.lead.taille_souhaitee_kwc = Decimal('5')
        self.lead.save(update_fields=['taille_souhaitee_kwc'])
        ranger_conception(lead=self.lead, nb=9)
        self.calepinage = Calepinage.objects.create(company=self.company, lead_id=self.lead.pk, titre='Câble')
        enregistrer_layout(self.calepinage, copy.deepcopy(TOIT), user=self.user)

    def _saisir(self, **entree):
        Calepinage.objects.filter(pk=self.calepinage.pk).update(resultat={'entree_electrique': entree})

    def _generer(self):
        reponse = self.api.post(url_generer(self.calepinage.pk), {}, format='json')
        self.assertEqual(reponse.status_code, 201, reponse.data)
        self.calepinage.refresh_from_db()
        return reponse.data['avertissements']

    def _metres(self):
        return int(Devis.objects.get(pk=self.calepinage.devis_id).lignes.get(
            designation__startswith='Câble solaire').quantite)

    def test_generation_chiffre_la_longueur_saisie(self):
        from apps.ventes.domain.catalogue import PHRASE_LONGUEUR_DC_SUPPOSEE

        self._saisir(dc_m=41.2)
        avertissements = self._generer()
        # 42 m (mètre supérieur) x 2 sens, par entrée MPPT ; la règle de départ compte 60 m par entrée.
        self.assertEqual(self._metres() % 84, 0, self._metres())
        self.assertNotIn(PHRASE_LONGUEUR_DC_SUPPOSEE, avertissements)

    def test_sans_longueur_ou_longueur_absurde_la_regle_de_depart_reste_dite(self):
        from apps.calepinage.selectors_devis import longueurs_de_cable_du_calepinage
        from apps.ventes.domain.catalogue import PHRASE_LONGUEUR_DC_SUPPOSEE

        for absurde in (None, 0, -12, 1000.5, 'long', float('nan')):
            with self.subTest(absurde=absurde):
                self.calepinage.resultat = {'entree_electrique': {'dc_m': absurde, 'ac_m': absurde}}
                self.assertIsNone(longueurs_de_cable_du_calepinage(self.calepinage))
        self._saisir(dc_m=5000)
        self.assertIn(PHRASE_LONGUEUR_DC_SUPPOSEE, self._generer())
        self.assertEqual(self._metres() % 60, 0, self._metres())

    def _apercu(self):
        reponse = self.api.get(f'{url_detail(self.calepinage.pk)}apercu-resync/')
        self.assertEqual(reponse.status_code, 200, reponse.data)
        return reponse.data

    def _confirmer(self, jeton):
        return self.api.post(f'{url_detail(self.calepinage.pk)}sync-devis/',
                             {'apercu_confirme': True, 'jeton_apercu': jeton}, format='json')

    def _resynchroniser(self):
        reponse = self._confirmer(self._apercu()['jeton'])
        self.assertEqual(reponse.status_code, 200, reponse.data)
        return reponse.data

    def test_longueur_changee_apres_l_apercu_la_confirmation_est_refusee(self):
        self._saisir(dc_m=20)
        self._generer()
        depart = self._metres()
        self._saisir(dc_m=41.2)
        jeton = self._apercu()['jeton']
        self._saisir(dc_m=600)
        reponse = self._confirmer(jeton)
        self.assertEqual((reponse.status_code, reponse.data.get('code')), (409, 'apercu_perime'), reponse.data)
        self.assertEqual(self._metres(), depart)
        self.assertEqual(self._confirmer(self._apercu()['jeton']).status_code, 200)
        self.assertEqual(self._metres(), depart // 40 * 1200)

    def _concordance(self):
        from apps.ventes.selectors_calepinage import calepinage_du_devis

        lu = calepinage_du_devis(Devis.objects.get(pk=self.calepinage.devis_id))
        return lu['a_jour'], lu['ecart']

    def test_longueur_seule_changee_le_devis_n_est_plus_a_jour_et_l_apercu_dit_pourquoi(self):
        self._generer()
        depart = self._metres()
        self.assertEqual(self._concordance(), (True, None))
        self._saisir(dc_m=41.2)
        phrase = (f'Câble DC : {depart} m au devis, {depart // 60 * 84} m au calepinage '
                  '(liaison de 41,2 m par sens).')
        self.assertEqual(self._concordance(), (False, phrase))
        apercu = self._apercu()
        self.assertFalse(apercu['inchange'])
        self.assertIn(phrase, apercu['avertissements'])
        self._resynchroniser()
        self.assertEqual(self._concordance(), (True, None))

    def test_sans_apercu_confirme_le_cable_du_brouillon_ne_bouge_pas(self):
        from apps.ventes.domain.cable_dc import PHRASE_CABLE_A_CONFIRMER

        self._generer()
        depart, total = self._metres(), Devis.objects.get(pk=self.calepinage.devis_id).total_ttc
        self._saisir(dc_m=12)
        for empreinte in (None, ''):  # même pose, puis pose à ranger de nouveau (le court-circuit ne joue plus)
            with self.subTest(empreinte=empreinte):
                if empreinte is not None:
                    Devis.objects.filter(pk=self.calepinage.devis_id).update(layout_hash=empreinte)
                reponse = self.api.post(f'{url_detail(self.calepinage.pk)}sync-devis/', {}, format='json')
                self.assertEqual(reponse.status_code, 200, reponse.data)
                self.assertEqual(self._metres(), depart)
                self.assertEqual(Devis.objects.get(pk=self.calepinage.devis_id).total_ttc, total)
                self.assertIn(PHRASE_CABLE_A_CONFIRMER, reponse.data['avertissements'])
                self.assertIs(self._concordance()[0], False)
        self.assertNotIn(PHRASE_CABLE_A_CONFIRMER, self._apercu()['avertissements'])
        self._resynchroniser()
        self.assertEqual(self._metres(), depart // 60 * 24)

    def test_longueur_inhabituelle_avertit_sans_bloquer(self):
        def dits(avertissements):
            return [a for a in avertissements if 'inhabituel' in a]

        self._saisir(dc_m=99)
        self.assertEqual(dits(self._generer()), [])
        depart = self._metres()
        self._saisir(dc_m=900)
        (dit,) = dits(self._apercu()['avertissements'])
        self.assertIn('900 m par sens', dit)
        self.assertIn('« Longueur de liaison DC (m) »', dit)
        self._resynchroniser()  # averti, jamais bloqué
        self.assertEqual(self._metres(), depart // 198 * 1800)

    def test_longueur_inhabituelle_est_dite_a_la_generation(self):
        self._saisir(dc_m=100)
        self.assertEqual(len([a for a in self._generer() if '100 m par sens' in a]), 1)
        self.assertEqual(self._metres() % 200, 0)

    def test_longueur_effacee_revient_a_la_regle_de_depart_et_le_dit(self):
        from apps.ventes.domain.catalogue import PHRASE_LONGUEUR_DC_SUPPOSEE

        self._saisir(dc_m=41.2)
        self._generer()
        depart = self._metres()
        self._saisir()
        neuf = depart // 84 * 60  # ce qu'une génération neuve compte sans longueur
        phrase = (f'Câble DC : {depart} m au devis, {neuf} m à 30 m par sens et par entrée MPPT '
                  '(aucune longueur au calepinage).')
        self.assertEqual(self._concordance(), (False, phrase))
        avertissements = self._apercu()['avertissements']
        self.assertIn(phrase, avertissements)
        self.assertEqual(avertissements.count(PHRASE_LONGUEUR_DC_SUPPOSEE), 1)
        self._resynchroniser()
        self.assertEqual((self._metres(), self._concordance()), (neuf, (True, None)))

    def test_les_variantes_de_taille_suivent_la_longueur_du_calepinage(self):
        self._saisir(dc_m=12)
        self._generer()
        for longueur, par_paire, dit in ((12, 24, None), (120, 240, '120 m par sens'), (None, 60, '30 m par sens')):
            with self.subTest(longueur=longueur):
                self._saisir(**({'dc_m': longueur} if longueur else {}))
                reponse = self.api.post(
                    f'/api/django/ventes/devis/{self.calepinage.devis_id}/dupliquer-variante/',
                    {'scales': [0.8, 1.25]}, format='json')
                self.assertEqual(reponse.status_code, 201, reponse.content)
                for rendue in reponse.data:
                    copie = Devis.objects.get(pk=rendue['id'])
                    metres = int(copie.lignes.get(designation__startswith='Câble solaire').quantite)
                    self.assertIn(metres, (par_paire, 2 * par_paire))
                    notes = ' '.join(copie.activites.values_list('body', flat=True))
                    self.assertIn(dit or '', notes)

    def test_resynchronisation_d_un_brouillon_porte_la_longueur_saisie_apres(self):
        self._generer()
        depart = self._metres()
        total = Devis.objects.get(pk=self.calepinage.devis_id).total_ttc
        self._saisir(dc_m=41.2)
        apercu = self.api.get(f'{url_detail(self.calepinage.pk)}apercu-resync/')
        self.assertEqual(apercu.status_code, 200, apercu.data)
        self.assertIn('Câble solaire', str(apercu.data))
        self.assertEqual(self._metres(), depart)  # l'aperçu n'écrit rien
        self._resynchroniser()
        self.assertEqual(self._metres(), depart // 60 * 84)
        self.assertGreater(Devis.objects.get(pk=self.calepinage.devis_id).total_ttc, total)
        self.assertTrue(self._resynchroniser().get('inchange'))

    def test_resynchronisation_sans_longueur_dit_la_regle_de_depart(self):
        from apps.ventes.domain.catalogue import PHRASE_LONGUEUR_DC_SUPPOSEE

        self._generer()
        depart, devis = self._metres(), Devis.objects.get(pk=self.calepinage.devis_id)
        # Un devis en retard sur la pose : moins de panneaux et moins de câble que le calepinage.
        devis.lignes.filter(designation__icontains='panneau').update(quantite=2, quantite_manuelle=False)
        devis.lignes.filter(designation__startswith='Câble solaire').update(quantite=10)
        Devis.objects.filter(pk=devis.pk).update(layout_hash='')
        self.assertIn(PHRASE_LONGUEUR_DC_SUPPOSEE, self._resynchroniser()['avertissements'])
        self.assertEqual(self._metres(), depart)

    def test_resynchronisation_garde_la_quantite_tapee_par_le_vendeur(self):
        self._generer()
        Devis.objects.get(pk=self.calepinage.devis_id).lignes.filter(
            designation__startswith='Câble solaire').update(quantite=75, quantite_manuelle=True)
        self._saisir(dc_m=41.2)
        self._resynchroniser()
        self.assertEqual(self._metres(), 75)

    def _poser(self, panneaux):
        pose = copy.deepcopy(TOIT)
        pose['result']['panels'] = panneaux
        self.calepinage.refresh_from_db()
        enregistrer_layout(self.calepinage, pose, user=self.user)

    def test_brouillon_une_longueur_inhabituelle_attend_l_apercu_confirme(self):
        from apps.ventes.domain.cable_dc import PHRASE_RIEN_SANS_APERCU

        def etat():
            devis = Devis.objects.get(pk=self.calepinage.devis_id)
            return (devis.total_ttc, devis.layout_hash, devis.etude_params, devis.regles_calcul,
                    list(devis.lignes.order_by('pk').values()))

        self._poser(14)
        self._saisir(dc_m=12)
        self._generer()
        depart = etat()
        for longueur in (100, 600):
            with self.subTest(longueur=longueur):
                self._poser(16)
                self._saisir(dc_m=longueur)
                reponse = self.api.post(f'{url_detail(self.calepinage.pk)}sync-devis/', {}, format='json')
                self.assertEqual((reponse.status_code, reponse.data['inchange']), (200, True), reponse.data)
                self.assertEqual((reponse.data['lignes_modifiees'], reponse.data['lignes_ajoutees']), (0, 0))
                self.assertIn(PHRASE_RIEN_SANS_APERCU, reponse.data['avertissements'])
                self.assertTrue(any(f'{longueur} m par sens' in a for a in reponse.data['avertissements']))
                self.assertEqual(etat(), depart)
                self.assertIs(self._concordance()[0], False)
        apercu = self._apercu()
        self.assertNotIn(PHRASE_RIEN_SANS_APERCU, apercu['avertissements'])
        self.assertEqual(self._confirmer(apercu['jeton']).status_code, 200)
        self.assertEqual(apercu['totaux']['apres']['ttc'], str(etat()[0].quantize(Decimal('0.01'))))

    def test_brouillon_rattache_une_longueur_inhabituelle_reste_a_confirmer(self):
        import datetime

        from apps.ventes.domain.cable_dc import PHRASE_RIEN_SANS_APERCU

        self._poser(14)
        self._saisir(dc_m=12)
        self._generer()
        devis = Devis.objects.get(pk=self.calepinage.devis_id)
        Calepinage.objects.filter(pk=self.calepinage.pk).update(devis=None)
        # Un brouillon libre, né avant le calepinage.
        Devis.objects.filter(pk=devis.pk).update(
            date_creation=self.calepinage.created_at - datetime.timedelta(days=1))
        self._poser(16)
        self._saisir(dc_m=600)
        reponse = self.api.post(url_generer(self.calepinage.pk),
                                {'rattacher_devis': devis.pk, 'confirmer_taille': True}, format='json')
        self.assertIn(reponse.status_code, (200, 201), reponse.data)
        self.assertIn(PHRASE_RIEN_SANS_APERCU, reponse.data['avertissements'])
        self.calepinage.refresh_from_db()
        relu = Devis.objects.get(pk=self.calepinage.devis_id)
        # Rien d'écrit, et le devis ne se dit pas à la pose qu'il n'a pas reçue.
        self.assertEqual((relu.pk, relu.total_ttc, relu.layout_hash), (devis.pk, devis.total_ttc, devis.layout_hash))
        self.assertIs(self._concordance()[0], False)
        apercu = self._apercu()
        self.assertIs(apercu['inchange'], False, apercu)
        self.assertEqual(self._confirmer(apercu['jeton']).status_code, 200)
        self.assertEqual(apercu['totaux']['apres']['ttc'], str(
            Devis.objects.get(pk=devis.pk).total_ttc.quantize(Decimal('0.01'))))

    def test_brouillon_sous_le_seuil_ou_par_l_assistant_s_ecrit_comme_avant(self):
        from apps.calepinage.services.devis import resynchroniser_devis

        self._poser(14)
        self._saisir(dc_m=12)
        self._generer()
        par_paire = self._metres() // 24
        self._poser(16)
        self._saisir(dc_m=99)
        reponse = self.api.post(f'{url_detail(self.calepinage.pk)}sync-devis/', {}, format='json')
        self.assertIs(reponse.data['inchange'], False, reponse.data)
        self.assertEqual(self._metres(), par_paire * 198)
        self._poser(14)
        self._saisir(dc_m=600)  # l'assistant montre l'ancien et le nouveau total avant de publier
        self.calepinage.refresh_from_db()
        self.assertIs(resynchroniser_devis(self.calepinage, user=self.user, version_annoncee=True)['inchange'], False)
        self.assertEqual(self._metres(), par_paire * 1200)

    def test_devis_envoye_le_total_montre_est_le_total_ecrit_dans_la_version_suivante(self):
        import datetime

        envoi = datetime.datetime(2026, 12, 20, tzinfo=datetime.timezone.utc)
        for avant, apres, panneaux in ((12, 12, 16), (12, 24, 16), (12, 120, 16), (12, 600, 16), (None, 80, 16),
                                       (None, None, 16), (12, 600, 14), (12, None, 14), (12, 12, 14)):
            with self.subTest(avant=avant, apres=apres, panneaux=panneaux):
                Devis.objects.filter(lead_id=self.lead.pk).update(is_active=False)
                Calepinage.objects.filter(pk=self.calepinage.pk).update(devis=None)
                self._saisir(**({'dc_m': avant} if avant else {}))
                self._poser(14)
                self._saisir(**({'dc_m': avant} if avant else {}))
                self._generer()
                v1_id = self.calepinage.devis_id
                Devis.objects.filter(pk=v1_id).update(statut='envoye', date_envoi=envoi)
                v1 = Devis.objects.get(pk=v1_id)
                recu = (v1.total_ttc, list(v1.lignes.order_by('pk').values()))
                self._poser(panneaux)
                self._saisir(**({'dc_m': apres} if apres else {}))
                apercu = self._apercu()
                self.calepinage.refresh_from_db()
                self.assertEqual((self.calepinage.devis_id, apercu['devis_id']), (v1_id, v1_id))
                change = panneaux != 14 or avant != apres
                self.assertIs(apercu['inchange'], not change, apercu)
                self.assertIs(bool(apercu['version_creee']), change)
                self.assertEqual(any(a.startswith('Câble DC : ') for a in apercu['avertissements']), avant != apres)
                if avant != apres:  # la ligne de câble est un CHANGEMENT de la ligne reçue, pas un ajout
                    self.assertTrue(any(c['designation_apres'].startswith('Câble solaire')
                                        for c in apercu['changements']), apercu['changements'])
                reponse = self._confirmer(apercu['jeton'])
                self.assertEqual(reponse.status_code, 200, reponse.data)
                self.assertEqual(reponse.data['avertissements'], apercu['avertissements'])
                self.calepinage.refresh_from_db()
                self.assertIs(self.calepinage.devis_id != v1_id, change)
                ecrit = Devis.objects.get(pk=self.calepinage.devis_id)
                self.assertEqual(apercu['totaux']['apres']['ttc'], str(ecrit.total_ttc.quantize(Decimal('0.01'))))
                v1 = Devis.objects.get(pk=v1_id)
                self.assertEqual((v1.total_ttc, list(v1.lignes.order_by('pk').values())), recu)

    def test_micro_onduleurs_seuls_la_longueur_ne_compte_ni_a_la_generation_ni_ensuite(self):
        from apps.calepinage.services.pose_pour_moteur import micro_onduleurs_seuls
        from apps.stock.models import FicheTechnique, Produit

        micro = Produit.objects.create(company=self.company, nom='Micro 800', sku='MICRO-800',
                                       prix_vente=Decimal('1500'), prix_achat=Decimal('1'), quantite_stock=100)
        FicheTechnique.objects.create(
            company=self.company, produit=micro, type_fiche='optimiseur', opt_ac_kw=0.8, opt_ac_tension_v=230.0,
            opt_ac_i_max_a=3.5, opt_ac_unites_max_par_branche=7)
        for longueur in (12, 600):
            with self.subTest(longueur=longueur):
                Devis.objects.filter(lead_id=self.lead.pk).update(is_active=False)
                Calepinage.objects.filter(pk=self.calepinage.pk).update(devis=None)
                self._saisir(dc_m=longueur, optimiseur_produit=micro.pk)
                self.calepinage.refresh_from_db()
                self.assertIs(micro_onduleurs_seuls(self.calepinage), True)
                self._generer()
                self.assertIs(micro_onduleurs_seuls(self.calepinage), True)
                self.assertEqual(self._metres() % 60, 0, self._metres())
                self.assertEqual(self._concordance(), (True, None))
                apercu = self._apercu()
                self.assertIs(apercu['inchange'], True, apercu)
                self.assertEqual(apercu['totaux']['avant'], apercu['totaux']['apres'])

    def test_devis_envoye_ou_accepte_garde_son_cable(self):
        from apps.ventes.domain.cable_dc import liaison_dc_du_devis

        self._generer()
        depart, devis_id = self._metres(), self.calepinage.devis_id
        self._saisir(dc_m=41.2)
        for statut in ('envoye', 'accepte'):
            with self.subTest(statut=statut):
                Devis.objects.filter(pk=devis_id).update(statut=statut)
                devis = Devis.objects.get(pk=devis_id)
                self.assertIsNone(liaison_dc_du_devis(devis))
                self.api.post(f'{url_detail(self.calepinage.pk)}sync-devis/', {}, format='json')
                self.assertEqual(int(devis.lignes.get(designation__startswith='Câble solaire').quantite), depart)

    # ── Les gestes de Ventes qui recomposent un devis lié (taille, valeurs du lead) ──
    def _chiffrer(self, longueur, panneaux=14, scenario=None):
        """Un devis neuf généré à ``panneaux`` panneaux et ``longueur`` mètres par sens, étude horaire rangée."""
        from apps.stock.models import Produit
        from apps.ventes.domain.etudes import rafraichir_etudes_du_devis
        from apps.ventes.serializers import _fallback_taux_tva
        from apps.ventes.tests.test_composition_source_unique import CATALOGUE
        from apps.ventes.tests.test_devis_auto import VILLE_ANCRE

        connus = set(Produit.objects.filter(company=self.company).values_list('nom', flat=True))
        for nom, sku, prix in CATALOGUE + [('Onduleur réseau Huawei 8kW Monophasé', 'R8', '17000'),
                                           ('Onduleur hybride Deye 8kW Monophasé', 'H8', '20800')]:
            if nom not in connus and '710W' not in nom:
                Produit.objects.create(company=self.company, nom=nom, sku=f'C{sku}', prix_vente=Decimal(prix),
                                       prix_achat=Decimal('1'), quantite_stock=1000)
        Lead.objects.filter(pk=self.lead.pk).update(facture_hiver=Decimal('2500'), ville=VILLE_ANCRE)
        Devis.objects.filter(lead_id=self.lead.pk).update(is_active=False)
        Calepinage.objects.filter(pk=self.calepinage.pk).update(devis=None)
        self._poser_a(panneaux, scenario)
        self._saisir(**({'dc_m': longueur} if longueur else {}))
        reponse = self.api.post(url_generer(self.calepinage.pk),
                                {'creer_autre_devis': True, 'confirmer_taille': True}, format='json')
        self.assertEqual(reponse.status_code, 201, reponse.data)
        self.calepinage.refresh_from_db()
        # Le taux de repli est relu en base des milliers de fois par étude : le même taux, lu une fois.
        with mock.patch('urllib.request.urlopen', side_effect=OSError('hors réseau')), \
                mock.patch('apps.ventes.serializers._fallback_taux_tva', lru_cache(_fallback_taux_tva)):
            rafraichir_etudes_du_devis(Devis.objects.get(pk=self.calepinage.devis_id), force=True)
        return Devis.objects.get(pk=self.calepinage.devis_id)

    def _poser_a(self, panneaux, scenario=None):
        pose = copy.deepcopy(TOIT)
        pose['result'].update(panels=panneaux, kwc=round(panneaux * .55, 3))
        if scenario:
            pose.update(scenario=scenario, scenarioSource='choix')
        self.calepinage.refresh_from_db()
        enregistrer_layout(self.calepinage, pose, user=self.user)

    def _ecrit(self, devis):
        relu = Devis.objects.get(pk=devis.pk)
        return relu.total_ttc, relu.etude_params, list(relu.lignes.order_by('pk').values())

    def _appliquer_la_taille(self, devis, panneaux, **corps):
        from apps.ventes.offres_tailles import enregistrer_config

        enregistrer_config(Devis.objects.get(pk=devis.pk), 'recommande', {'nb_panneaux': panneaux})
        return self.api.post(f'/api/django/ventes/devis/{devis.pk}/offres-tailles/appliquer/',
                             {'cle': 'recommande', **corps}, format='json')

    def _reprendre_le_lead(self, devis, **corps):
        """La facture du lead a changé : le moteur recommande un autre compte de panneaux."""
        Lead.objects.filter(pk=self.lead.pk).update(
            facture_hiver=Decimal('1900'), facture_ete=Decimal('2100'), ete_differente=True)
        return self.api.post(f'/api/django/ventes/devis/{devis.pk}/reappliquer-lead/', corps, format='json')

    def test_devis_envoye_chiffre_sur_une_longueur_tracee_aucun_geste_ne_le_recompose_sur_place(self):
        from apps.ventes.domain.taille_assistant import TailleRefusee, mesurer

        # (longueur vendue, longueur du calepinage au moment du geste)
        for longueur, apres in ((600, 600), (12, 12), (None, 600), (600, None)):
            devis = self._chiffrer(longueur)
            Devis.objects.filter(pk=devis.pk).update(statut='envoye')
            self._saisir(**({'dc_m': apres} if apres else {}))
            recu = self._ecrit(devis)
            with self.subTest(geste='taille', longueur=longueur):
                reponse = self._appliquer_la_taille(devis, 16)
                self.assertEqual((reponse.status_code, reponse.data.get('revision_possible')), (409, True),
                                 reponse.data)
                self.assertIn('nouvelle version', reponse.data['detail'])
                self.assertEqual(self._ecrit(devis), recu)
            with self.subTest(geste='lead', longueur=longueur):
                reponse = self._reprendre_le_lead(devis)
                self.assertEqual((reponse.status_code, reponse.data.get('code')), (409, 'devis_fige'), reponse.data)
                self.assertIn('nouvelle version', reponse.data['detail'])
                self.assertEqual(self._ecrit(devis), recu)
            with self.subTest(geste='assistant', longueur=longueur):
                with self.assertRaises(TailleRefusee) as refus:
                    mesurer(Devis.objects.get(pk=devis.pk), 16, utilisateur=self.user)
                self.assertEqual(refus.exception.corps['code'], 'revision_possible')
                self.assertEqual(self._ecrit(devis), recu)

    def test_refus_sur_place_nomme_le_champ_efface_et_dit_ce_que_lit_la_nouvelle_version(self):
        from apps.ventes.domain.revision import relier_calepinage_de_la_revision

        champ = '« Longueur de liaison DC (m) » à l’étape Électrique'
        devis = self._chiffrer(600)
        Devis.objects.filter(pk=devis.pk).update(statut='envoye')
        dit = self._appliquer_la_taille(devis, 16).data['detail']
        self.assertIn('elle relit la longueur de câble du calepinage (600 m par sens)', dit)
        self.assertNotIn(champ, dit)  # rien à corriger au calepinage
        self._saisir()
        for geste, reponse in (('taille', self._appliquer_la_taille(devis, 16)),
                               ('lead', self._reprendre_le_lead(devis))):
            with self.subTest(geste=geste):
                dit = reponse.data['detail']
                self.assertIn(champ, dit)
                self.assertIn('vendu avec 600 m de câble par sens', dit)
                self.assertNotIn('garde la longueur', dit)
        # Ce que le message annonce : la nouvelle version compte 30 m par sens, ou la longueur remplie de nouveau.
        for longueur, par_paire in ((None, 60), (600, 1200)):
            with self.subTest(longueur=longueur), transaction.atomic():
                self._saisir(**({'dc_m': longueur} if longueur else {}))
                revision = self.api.post(f'/api/django/ventes/devis/{devis.pk}/reviser/', {}, format='json')
                self.assertIn(revision.status_code, (200, 201), revision.data)
                version = Devis.objects.get(pk=revision.data['id'])
                # Le même geste que l'abonné d'après commit, qui ne part pas dans un TestCase.
                self.assertTrue(relier_calepinage_de_la_revision(
                    Devis.objects.get(pk=devis.pk), version, user=self.user))
                reponse = self._appliquer_la_taille(version, 16)
                if reponse.status_code == 409:  # longueur inhabituelle : le nouveau total se confirme
                    reponse = self._appliquer_la_taille(version, 16, total_confirme=reponse.data['nouveau_total_ttc'])
                self.assertEqual(reponse.status_code, 200, reponse.data)
                metres = int(version.lignes.get(designation__startswith='Câble solaire').quantite)
                self.assertEqual(metres % par_paire, 0, metres)
                self.assertLess(metres, 1200 if longueur is None else 100000)
                transaction.set_rollback(True)

    def test_devis_envoye_sans_longueur_tracee_se_corrige_sur_place(self):
        """D-QJR5-5 : même lié à un calepinage, tant qu'aucune longueur ne changerait son métré de câble."""
        for geste, longueur, tape in (('taille', None, False), ('taille', 30, False), ('taille', 600, True),
                                      ('lead', None, False), ('assistant', None, False)):
            with self.subTest(geste=geste, longueur=longueur, tape=tape):
                Lead.objects.filter(pk=self.lead.pk).update(facture_ete=None, ete_differente=False)
                devis = self._chiffrer(longueur)
                if tape:
                    devis.lignes.filter(designation__startswith='Câble solaire').update(
                        quantite=75, quantite_manuelle=True)
                Devis.objects.filter(pk=devis.pk).update(statut='envoye')
                avant = self._ecrit(devis)
                if geste == 'assistant':
                    from apps.ventes.domain.taille_assistant import mesurer
                    mesurer(Devis.objects.get(pk=devis.pk), 16, utilisateur=self.user)
                    continue
                reponse = (self._appliquer_la_taille(devis, 16) if geste == 'taille'
                           else self._reprendre_le_lead(devis))
                self.assertEqual(reponse.status_code, 200, reponse.data)
                apres = self._ecrit(devis)
                self.assertNotEqual(apres[2], avant[2])
                self.assertEqual(Devis.objects.get(pk=devis.pk).statut, 'envoye')
                metres = self._metres()
                self.assertTrue(metres == 75 if tape else metres % 60 == 0, metres)

    def test_devis_envoye_corrige_par_la_route_ventes_garde_la_longueur_tracee(self):
        from apps.calepinage.services.devis import resynchroniser_devis

        devis = self._chiffrer(13)
        par_paire = self._metres() // 26
        Devis.objects.filter(pk=devis.pk).update(statut='envoye')
        self._poser_a(16)
        self.calepinage.refresh_from_db()
        resynchroniser_devis(self.calepinage, user=self.user, devis_id=devis.pk, version_si_envoye=False)
        self.assertEqual(self._metres() % 26, 0, self._metres())
        self.assertGreaterEqual(self._metres(), par_paire * 26)

    # ── La page client d'un devis parti : ses cartes de taille et ses paliers de batterie ──
    def _le(self, *jour):
        import datetime

        return mock.patch('django.utils.timezone.localdate', return_value=datetime.date(*jour))

    def _cartes(self, devis):
        """Les cartes de taille du moteur : la page client d'un brouillon n'existe pas."""
        from apps.ventes.offres_tailles import deriver
        from apps.ventes.quote_engine.builder import build_quote_data

        return [(carte['cle'], carte['config']['nb_panneaux'], str(carte['sans']['prix_ttc']))
                for carte in deriver(devis, build_quote_data(devis))['offres']]

    def _prix_du_client(self, devis):
        """Tous les prix des cartes de taille et des paliers de batterie que la page client montre."""
        from django.core.cache import cache
        from rest_framework.test import APIClient

        from apps.ventes.models import ShareLink

        lien, _neuf = ShareLink.objects.get_or_create(company=self.company, devis=devis)
        cache.clear()
        with mock.patch('urllib.request.urlopen', side_effect=OSError('hors réseau')):
            reponse = APIClient().get(f'/api/django/ventes/proposal/{lien.token}/')
        self.assertEqual(reponse.status_code, 200, reponse.data)
        cartes = [(carte['cle'], carte['config']['nb_panneaux'],
                   *(str((carte.get(option) or {}).get('prix_ttc')) for option in ('sans', 'avec')))
                  for carte in reponse.data['offres_tailles']['offres']]
        self.assertGreater(len(cartes), 1)
        return cartes, [{cle: str(valeur) for cle, valeur in palier.items() if 'prix' in cle or 'ttc' in cle}
                        for palier in reponse.data.get('paliers_batterie') or []]

    def _faire_partir(self, devis, comment):
        """``comment`` : le statut seul, l'envoi réel, ou l'envoi réel puis l'acceptation."""
        from apps.ventes.domain.cycle_vie import accept_devis
        from apps.ventes.domain.envoi import mark_devis_sent

        devis = Devis.objects.get(pk=devis.pk)
        if comment in ('envoye', 'accepte'):
            Devis.objects.filter(pk=devis.pk).update(statut=comment)
        else:
            with mock.patch('urllib.request.urlopen', side_effect=OSError('hors réseau')):
                if comment != 'signé sans envoi':
                    mark_devis_sent(devis=devis, user=self.user)
                if comment != 'envoi réel':
                    accept_devis(devis=Devis.objects.get(pk=devis.pk), user=self.user, nom='Client')
        devis = Devis.objects.get(pk=devis.pk)
        self.assertNotEqual(devis.statut, 'brouillon')
        return devis

    @contextmanager
    def _puis_annuler(self):
        """Chaque façon de partir part du même brouillon."""
        try:
            with transaction.atomic():
                yield
                transaction.set_rollback(True)
        finally:
            self.calepinage.refresh_from_db()

    PARTIR = ('envoye', 'accepte', 'envoi réel', 'envoi réel puis signé', 'signé sans envoi')

    def _prix_apres_chaque_longueur(self, devis, attendus, *, vendue):
        for longueur in {600, 12, None} - {vendue}:
            self._saisir(**({'dc_m': longueur} if longueur else {}))
            self.assertEqual(self._prix_du_client(Devis.objects.get(pk=devis.pk)), attendus, longueur)

    def test_devis_parti_ses_cartes_ne_suivent_jamais_la_longueur_du_calepinage(self):
        for longueur, facons in ((600, self.PARTIR), (12, ('envoye', 'envoi réel')), (41.2, ('envoi réel',)),
                                 (None, ('envoye', 'envoi réel'))):
            brouillon = self._chiffrer(longueur)
            cartes = self._cartes(brouillon)
            for comment in facons:
                with self.subTest(longueur=longueur, comment=comment), self._puis_annuler():
                    devis = self._faire_partir(brouillon, comment)
                    self.assertEqual(self._cartes(devis), cartes)
                    self._prix_apres_chaque_longueur(devis, self._prix_du_client(devis), vendue=longueur)

    def test_devis_parti_avant_la_coupure_garde_ses_cartes_apres(self):
        for scenario, facons in (('sans', self.PARTIR), ('les_deux', ('envoye', 'envoi réel'))):
            with self._le(2026, 12, 25):
                brouillon = self._chiffrer(600, scenario=scenario)
            for comment in facons:
                with self.subTest(comment=comment, scenario=scenario), self._puis_annuler():
                    with self._le(2026, 12, 25):
                        devis = self._faire_partir(brouillon, comment)
                        recus = self._prix_du_client(devis)
                    with self._le(2026, 12, 27):
                        self.assertEqual(self._prix_du_client(devis), recus)
                        self._prix_apres_chaque_longueur(devis, recus, vendue=600)

    def test_devis_parti_avec_batterie_ses_paliers_ne_bougent_pas(self):
        for scenario, longueur in (('les_deux', 600), ('les_deux', 12), ('avec_batterie', 600)):
            brouillon = self._chiffrer(longueur, scenario=scenario)
            for comment in ('envoye', 'envoi réel'):
                with self.subTest(scenario=scenario, longueur=longueur, comment=comment), self._puis_annuler():
                    devis = self._faire_partir(brouillon, comment)
                    recus = self._prix_du_client(devis)
                    self.assertTrue(recus[1], 'aucun palier de batterie')
                    self._prix_apres_chaque_longueur(devis, recus, vendue=longueur)

    def test_devis_parti_au_cable_tape_a_la_main_ses_cartes_ne_bougent_pas(self):
        brouillon = self._chiffrer(12)
        brouillon.lignes.filter(designation__startswith='Câble solaire').update(quantite=75, quantite_manuelle=True)
        for comment in self.PARTIR:
            with self.subTest(comment=comment), self._puis_annuler():
                devis = self._faire_partir(brouillon, comment)
                self.assertEqual(self._metres(), 75)
                self._prix_apres_chaque_longueur(devis, self._prix_du_client(devis), vendue=12)

    def test_brouillon_en_retard_sur_son_calepinage_part_a_la_longueur_de_sa_ligne(self):
        brouillon = self._chiffrer(12)
        with self._puis_annuler():
            suivi = self._prix_du_client(self._faire_partir(brouillon, 'envoi réel'))
        self._saisir(dc_m=600)  # saisie après la génération, jamais reportée au devis
        devis = self._faire_partir(brouillon, 'envoi réel')
        self.assertEqual(self._prix_du_client(devis), suivi)
        self._prix_apres_chaque_longueur(devis, suivi, vendue=600)

    def test_devis_parti_corrige_sur_place_ses_cartes_prennent_la_longueur_corrigee(self):
        from apps.calepinage.services.devis import resynchroniser_devis
        from apps.ventes.domain.cable_dc import longueur_vendue

        devis = self._faire_partir(self._chiffrer(13), 'envoi réel')
        self.assertEqual(longueur_vendue(devis), 13)
        self._poser_a(16)
        self._saisir(dc_m=20)
        self.calepinage.refresh_from_db()
        resynchroniser_devis(self.calepinage, user=self.user, devis_id=devis.pk, version_si_envoye=False)
        self.assertEqual(self._metres() % 40, 0, self._metres())
        self.assertEqual(longueur_vendue(Devis.objects.get(pk=devis.pk)), 20)

    def _suivre_la_conception(self, devis, **corps):
        """La conception du lead passe à 16 panneaux, puis « Mettre à jour » sur le brouillon."""
        from apps.ventes.models import ConceptionLead

        from .test_acal_cible_lead import ranger_conception

        version = ConceptionLead.objects.filter(lead_id=self.lead.pk, courante=True).first()
        if version.valeurs['sans']['nb_panneaux']['valeur'] != 16:
            Devis.objects.filter(pk=devis.pk).update(conception_source={'version': version.version})
            ranger_conception(lead=self.lead, nb=16)
        return self.api.post(f'/api/django/ventes/devis/{devis.pk}/mettre-a-jour-conception/', corps, format='json')

    def test_lot90_c14_reviser_sur_la_conception_puis_envoyer_sans_autre_geste(self):
        """Lot 90, C14 — la V2 composée sur la pose courante est « synchronisée » dès sa création ; une conception
        restée à un autre compte que la pose la laisse « à resynchroniser » (409 à l'envoi)."""
        from apps.ventes.domain.composition_imposee import CLE_MARQUEUR
        from core.conflit_etat import ConflitEtat

        from .test_acal_cible_lead import ranger_conception

        for panneaux, part in ((16, True), (18, False)):
            devis = self._faire_partir(self._chiffrer(12), 'envoi réel')
            recu = self._ecrit(devis)
            panneau = devis.lignes.get(designation__startswith='Panneau').produit_id
            self._poser_a(panneaux)
            self._saisir(dc_m=12)
            Devis.objects.filter(pk=devis.pk).update(conception_source=None)
            version = ranger_conception(lead=self.lead, nb=16)
            type(version).objects.filter(pk=version.pk).update(blocs={CLE_MARQUEUR: {'demande': {
                'nb_panneaux': 16, 'panneau_produit_id': panneau}}})
            with self.subTest(panneaux=panneaux):
                reponse = self.api.post(f'/api/django/ventes/devis/{devis.pk}/reviser/', {'sur_la_conception': True},
                                        format='json')
                self.assertEqual(reponse.status_code, 201, reponse.data)
                version = Devis.objects.get(pk=reponse.data['id'])
                self.calepinage.refresh_from_db()
                self.assertEqual(self.calepinage.devis_id, version.pk)
                self.assertEqual(sum(li.quantite for li in version.lignes.filter(designation__icontains='panneau')
                                     if '550' in li.designation), 16)
                self.assertIs(version.layout_hash == self.calepinage.layout_hash, part)
                self.assertEqual(self._ecrit(devis), recu)
                if part:
                    self.assertEqual(self._faire_partir(version, 'envoi réel').statut, 'envoye')
                else:
                    with self.assertRaises(ConflitEtat):
                        self._faire_partir(version, 'envoi réel')

    def test_longueur_inhabituelle_un_geste_de_ventes_montre_le_total_avant_d_ecrire(self):
        gestes = {'taille': lambda devis, **corps: self._appliquer_la_taille(devis, 16, **corps),
                  'lead': self._reprendre_le_lead, 'conception': self._suivre_la_conception}
        for nom, geste in gestes.items():
            with self.subTest(geste=nom):
                devis = self._chiffrer(12)
                avant = self._ecrit(devis)[::2]
                self._saisir(dc_m=600)
                for corps in ({}, {'total_confirme': '1.00'}):
                    reponse = geste(devis, **corps)
                    self.assertEqual((reponse.status_code, reponse.data.get('code')), (409, 'apercu_a_confirmer'),
                                     reponse.data)
                    self.assertIn('600 m', reponse.data['detail'])
                    self.assertEqual(Decimal(reponse.data['ancien_total_ttc']), avant[0])
                    self.assertEqual(self._ecrit(devis)[::2], avant)
                nouveau = reponse.data['nouveau_total_ttc']
                reponse = geste(devis, total_confirme=nouveau)
                self.assertEqual(reponse.status_code, 200, reponse.data)
                self.assertEqual(self._ecrit(devis)[0], Decimal(nouveau))
                self.assertEqual(self._metres() % 1200, 0, self._metres())
                if nom == 'taille':  # même pose, même longueur : le total d'un devis généré au calepinage
                    self.assertEqual(self._chiffrer(600, 16).total_ttc, Decimal(nouveau))

    def test_longueur_inhabituelle_le_brouillon_intact_est_propose_au_lieu_de_suivre_seul(self):
        from apps.ventes.conception.brouillons import (
            MOTIF_TOTAL_A_CONFIRMER, brouillons_a_mettre_a_jour, suivre_la_conception)

        from .test_acal_cible_lead import ranger_conception

        devis = self._chiffrer(12)
        avant = self._ecrit(devis)
        self._saisir(dc_m=600)
        Devis.objects.filter(pk=devis.pk).update(conception_source={'version': 0})
        version = ranger_conception(lead=self.lead, nb=16)
        with self.assertLogs('apps.ventes.conception.brouillons', 'INFO') as journal:
            self.assertEqual(suivre_la_conception(version), [])
        self.assertIn('laissé tel quel', ' '.join(journal.output))
        self.assertEqual(self._ecrit(devis), avant)
        self.assertEqual(brouillons_a_mettre_a_jour(self.company.pk, self.lead.pk, version.version),
                         [{'devis': devis.pk, 'reference': devis.reference, 'motif': MOTIF_TOTAL_A_CONFIRMER}])
        # Une longueur ordinaire : le brouillon suit seul, à la longueur tracée même à un autre compte que la pose.
        self._saisir(dc_m=13)
        self.assertEqual(suivre_la_conception(version), [devis.pk])
        self.assertEqual(self._metres() % 26, 0, self._metres())

    def test_les_cartes_de_taille_montrent_le_prix_du_devis_genere_a_cette_taille(self):
        from apps.ventes.offres_tailles import deriver, enregistrer_config
        from apps.ventes.quote_engine.builder import build_quote_data

        for longueur in (None, 12, 99, 600):
            with self.subTest(longueur=longueur):
                devis = self._chiffrer(longueur)
                enregistrer_config(devis, 'max', {'nb_panneaux': 18})
                devis = Devis.objects.get(pk=devis.pk)
                cartes = {carte['cle']: carte for carte in deriver(devis, build_quote_data(devis))['offres']}
                montre = Decimal(str(cartes['max']['sans']['prix_ttc']))
                # Carte et devis arrondissent chacun à la centaine : 100 DH d'écart au plus, avec ou sans longueur.
                self.assertAlmostEqual(montre, self._chiffrer(longueur, 18).total_ttc, delta=Decimal('100'))

    def _composer_au_generateur(self, devis, panneaux):
        return self.api.post('/api/django/ventes/devis/composition/', {
            'nb_panneaux': panneaux, 'panel_watt': 550, 'scenario': 'sans', 'lead': self.lead.pk, 'devis': devis.pk,
        }, format='json')

    def test_le_generateur_compose_le_kit_du_calepinage_a_la_meme_longueur(self):
        from apps.ventes.domain.catalogue import PHRASE_LONGUEUR_DC_INHABITUELLE

        for panneaux, longueur in ((14, None), (14, 12), (14, 600), (22, 100), (8, 100)):
            with self.subTest(panneaux=panneaux, longueur=longueur):
                devis = self._chiffrer(longueur, panneaux)
                reponse = self._composer_au_generateur(devis, panneaux)
                self.assertEqual(reponse.status_code, 200, reponse.data)
                self.assertEqual(
                    sorted((li['designation'], Decimal(li['quantite']), Decimal(li['prix_unitaire_ht']))
                           for li in reponse.data['lignes']),
                    sorted((li.designation, li.quantite, li.prix_unitaire) for li in devis.lignes.all()))
                self.assertEqual(any(PHRASE_LONGUEUR_DC_INHABITUELLE.split('%')[0] in phrase
                                     for phrase in reponse.data['avertissements']), (longueur or 0) >= 100)

    def test_le_generateur_ne_lit_pas_le_devis_d_une_autre_societe(self):
        devis = self._chiffrer(600)
        Devis.objects.filter(pk=devis.pk).update(company=self.autre)
        reponse = self._composer_au_generateur(devis, 14)
        self.assertEqual((reponse.status_code, reponse.data['detail']), (404, 'Devis inconnu.'))

    def test_lot93_deux_options_plus_petites_que_la_pose_ne_se_disent_jamais_a_jour(self):
        """J1, le cas de la fiche ACAL935 — 10 panneaux sans batterie, 12 avec, pose de 23 : la mise à jour n'augmente
        jamais une option (le toit est un plafond), ne changeait rien et le devis se disait « à jour »."""
        from apps.calepinage.services.equipements import devis_lie_et_pose
        from apps.calepinage.services.pret_a_envoyer import _devis_lie

        devis = self._chiffrer(12, panneaux=23)
        ligne = devis.lignes.filter(designation__startswith='Panneau').get()
        for tapee in (False, True):
            with self.subTest(quantite_tapee=tapee):
                modele = type(ligne).objects
                modele.filter(devis=devis, variante='avec', designation=ligne.designation).delete()
                modele.filter(pk=ligne.pk).update(quantite=10, variante='sans', quantite_manuelle=tapee)
                avec = modele.create(devis=devis, produit=ligne.produit, designation=ligne.designation, variante='avec',
                                     quantite=12, prix_unitaire=ligne.prix_unitaire, ordre=99)
                self.calepinage.refresh_from_db()
                entete = devis_lie_et_pose(self.calepinage)
                pret = {c['code']: c for c in _devis_lie(self.calepinage)}['conception_perimee']
                self.assertIs(entete['a_jour'], False)
                self.assertIn('10 panneaux sans batterie et 12 avec, le calepinage en pose 23', entete['ecart'])
                self.assertEqual((pret['etat'], pret['cause']), ('a_regler', entete['ecart']))
                avant, apercu = self._ecrit(devis), self._apercu()
                self.assertIs(apercu['inchange'], False)  # « rien à changer » cacherait le refus
                self.assertEqual(apercu['refus_confirmation']['code'], 'quantite_a_corriger')
                refus = self._confirmer(apercu['jeton'])
                self.assertEqual((refus.status_code, refus.data['code']), (409, 'quantite_a_corriger'), refus.data)
                self.assertIn('« Quantité »', refus.data['detail'])
                self.assertEqual(self._ecrit(devis), avant)
                # Une option portée à la pose : plus d'écart de panneaux.
                modele.filter(pk=avec.pk).update(quantite=23)
                self.calepinage.refresh_from_db()
                self.assertNotIn('panneaux', devis_lie_et_pose(self.calepinage).get('ecart') or '')
                self.assertEqual(self._confirmer(self._apercu()['jeton']).status_code, 200)
                self.calepinage.refresh_from_db()
                self.assertIs(devis_lie_et_pose(self.calepinage)['a_jour'], True)

    def test_lot93_une_quantite_tapee_contre_la_pose_ne_se_dit_jamais_a_jour(self):
        """J1 — pose de 23 panneaux, ligne du brouillon ramenée à 10 par l'API : l'en-tête disait « Devis à jour »,
        la mise à jour confirmée ne changeait rien, et « Prêt à envoyer ? » disait le contraire."""
        from apps.calepinage.services.equipements import devis_lie_et_pose
        from apps.calepinage.services.pret_a_envoyer import _devis_lie
        from apps.stock.models import Produit

        def verdicts():
            self.calepinage.refresh_from_db()
            pret = {c['code']: c for c in _devis_lie(self.calepinage)}['conception_perimee']
            return devis_lie_et_pose(self.calepinage), pret

        for archive in (False, True):
            with self.subTest(module_hors_catalogue=archive):
                devis = self._chiffrer(12, panneaux=23)
                ligne = devis.lignes.filter(designation__startswith='Panneau').get()
                self.assertEqual(int(ligne.quantite), 23)
                self.assertEqual(verdicts()[1]['etat'], 'ok')
                Produit.objects.filter(pk=ligne.produit_id).update(is_archived=archive)
                reponse = self.api.patch(f'/api/django/ventes/devis-lignes/{ligne.pk}/', {'quantite': '10'},
                                         format='json')
                self.assertEqual(reponse.status_code, 200, reponse.data)
                entete, pret = verdicts()
                self.assertIs(entete['a_jour'], False)
                self.assertIn('chiffre 10 panneaux, le calepinage en pose 23', entete['ecart'])
                self.assertEqual((pret['etat'], pret['cause']), ('a_regler', entete['ecart']))
                apercu = self._apercu()
                self.assertEqual(apercu['refus_confirmation']['code'], 'quantite_a_corriger', apercu)
                avant = self._ecrit(devis)
                refus = self._confirmer(apercu['jeton'])
                self.assertEqual((refus.status_code, refus.data['code']), (409, 'quantite_a_corriger'), refus.data)
                contrat = json.loads((Path(__file__).resolve().parent.parent / 'contract_samples'
                                      / 'calepinage_apercu_resync.json').read_text(encoding='utf-8'))
                self.assertEqual(set(refus.data), set(contrat['reponse_409_quantite_a_corriger']))
                self.assertEqual(refus.data['detail'], apercu['refus_confirmation']['detail'])
                for mot in ('« Quantité »', ligne.designation, '10', '23'):
                    self.assertIn(mot, refus.data['detail'])
                self.assertEqual(self._ecrit(devis), avant)
                self.assertIs(verdicts()[0]['a_jour'], False)
                # Le geste demandé (la quantité corrigée au devis) ferme l'écart, et les deux écrans le disent.
                self.api.patch(f'/api/django/ventes/devis-lignes/{ligne.pk}/', {'quantite': '23'}, format='json')
                entete, pret = verdicts()
                self.assertEqual((entete['a_jour'], pret['etat']), (True, 'ok'), (entete, pret))
                # Une quantité que personne n'a tapée suit la pose, à empreinte égale aussi.
                type(ligne).objects.filter(pk=ligne.pk).update(quantite=10, quantite_manuelle=False)
                self.assertEqual(self._confirmer(self._apercu()['jeton']).status_code, 200)
                ligne.refresh_from_db()
                self.assertEqual(int(ligne.quantite), 23)
                self.assertIs(verdicts()[0]['a_jour'], True)
                # Un devis envoyé garde le verdict d'aujourd'hui.
                type(ligne).objects.filter(pk=ligne.pk).update(quantite=10)
                Devis.objects.filter(pk=devis.pk).update(statut='envoye')
                self.assertIs(verdicts()[0]['a_jour'], True)
                # L93F-7 (D-ACAL-402) — et sa quantité tapée refuse la mise à jour comme un brouillon : aucune version 2.
                type(ligne).objects.filter(pk=ligne.pk).update(quantite_manuelle=True)
                avant, combien, apercu = self._ecrit(devis), Devis.objects.count(), self._apercu()
                refus = self._confirmer(apercu['jeton'])
                self.assertEqual((refus.status_code, refus.data.get('code')), (409, 'quantite_a_corriger'), refus.data)
                self.assertEqual((apercu['version_creee'], apercu['refus_confirmation']['detail']),
                                 (None, refus.data['detail']))
                self.assertIn('« Quantité »', refus.data['detail'])
                self.calepinage.refresh_from_db()
                self.assertEqual((self._ecrit(devis), Devis.objects.count(), self.calepinage.devis_id),
                                 (avant, combien, devis.pk))
                Produit.objects.filter(pk=ligne.produit_id).update(is_archived=False)
