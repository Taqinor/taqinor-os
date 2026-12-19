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
from decimal import Decimal
from unittest import mock

from apps.calepinage.models import Calepinage
from apps.crm.models import Client, Lead
from apps.ventes.models import Devis

from .test_api_liste import BaseApiCalepinage, url_detail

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
    def _materiel():
        """``patch_materiel`` (fiche à tolérance de puissance : cascade complète) sous la forme
        entière de ``resoudre_materiel`` — le contrôle de compatibilité de la génération lit ``produits``."""
        from .acal_livrables_helpers import _Patches, _reglages_du_cas
        from .test_acal_ombrage_servi import DemarrageRapideResultatCompletTest as Demarrage

        materiel = dict(Demarrage.MATERIEL_TOLERANCE, produits={}, provenances={})
        return _Patches(
            mock.patch('apps.calepinage.services.electrique.resoudre_materiel', return_value=materiel),
            mock.patch('apps.calepinage.services.electrique.parametres_societe', side_effect=_reglages_du_cas))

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
