"""ACAL143 — UN sélecteur ``ombrage_servi(devis_id, company)`` adossé à la
fraîcheur SERVIE, qui rend la perte d'ombrage PAR PAN.

Constats C-ACAL-075 / C-ACAL-078 : l'étude bancable du devis
(``apps/ventes/etude.py``) lisait la cascade STOCKÉE et la « validait » en
comparant son ``hash_entree`` à l'en-tête de la MÊME simulation — une
tautologie : une cascade calculée sur un autre toit passait toujours, et
seule la variante retenue était consultée.

Le sélecteur lit le résultat SERVI (``selectors.resultat_servi`` : verdict de
fraîcheur de GET resultat/, empreinte de simulation) et rend
``{perime, motif, par_pan, global}`` — ou ``None`` sans calepinage ou sans
simulation.

Calepinage RÉEL en base de test, simulé par la vraie chaîne (client rejoué),
aucun mock du sélecteur.

Run :
    python manage.py test apps.calepinage.tests.test_acal_ombrage_servi -v2
"""
from __future__ import annotations

import copy
import json
from pathlib import Path

from django.test import SimpleTestCase

from apps.calepinage.models import Calepinage
from apps.calepinage.selectors import ombrage_servi
from apps.calepinage.selectors_devis import (
    MOTIF_SURFACES, contrat_depuis_servi, productible_pose_du_calepinage,
    productible_pose_servi)
from apps.calepinage.services.liens import lier_devis
from apps.calepinage.services.simulation import simuler_calepinage
from apps.ventes.models import Devis

from .acal_livrables_helpers import patch_materiel
from .test_acal_multi_pans import _ClientParOrientation, _layout, _zone
from .test_api_liste import BaseApiCalepinage
from .test_calx5_simulation import (
    LAYOUT, MATERIEL, REGLAGES, _Calepinage, _ClientRejoue)
from .acal_livrables_helpers import sans_pvgis as setUpModule  # noqa: F401 — aucun appel PVGIS


class OmbrageServiTest(BaseApiCalepinage):

    def setUp(self):
        super().setUp()
        self.devis = Devis.objects.create(
            company=self.company, client=self.client_a, lead=self.lead,
            reference='DEV-202610-1431')
        layout = _layout(_zone(1, 16, 90.0), _zone(2, 8, 270.0))
        # Un accès solaire publié par le constructeur : l'étape « accès
        # module » s'applique, la perte d'ombrage est mesurée.
        layout['solarAccess'] = {'values': [0.9] * 24}
        self.calepinage = Calepinage.objects.create(
            company=self.company, lead_id=self.lead.pk, titre='Ombrage 143',
            roof_layout=layout)
        lier_devis(self.calepinage, self.devis.pk)
        with patch_materiel():
            simuler_calepinage(self.calepinage,
                               client=_ClientParOrientation(),
                               materiel=MATERIEL, enregistrer=True)
        self.calepinage.refresh_from_db()

    def test_frais_rend_la_perte_par_pan(self):
        with patch_materiel():
            servi = ombrage_servi(self.devis.pk, self.company)

        self.assertIsNotNone(servi)
        self.assertFalse(servi['perime'])
        self.assertEqual(sorted(servi['par_pan']), ['PAN-1', 'PAN-2'])
        attendu = {ligne['pan']: ligne['perte_ombrage_pct']
                   for ligne in self.calepinage.resultat['ombrage']
                   ['par_pan']}
        self.assertEqual(servi['par_pan'], attendu)
        self.assertIn('global', servi)

    def test_retouche_sans_resimuler_rend_perime(self):
        layout = copy.deepcopy(self.calepinage.roof_layout)
        layout['zones'][0]['geometry']['count'] = 3
        layout['zones'][0]['obstacles'] = [{'id': 'o1', 'heightM': 2.0}]
        self.calepinage.roof_layout = layout
        self.calepinage.save(update_fields=['roof_layout'])

        with patch_materiel():
            servi = ombrage_servi(self.devis.pk, self.company)

        self.assertTrue(servi['perime'])
        self.assertTrue(servi['motif'])
        self.assertEqual(servi['par_pan'], {})
        self.assertIsNone(servi['global'])

    def test_conception_divergente_du_devis_rend_perime(self):
        """ACON21 — lien direct, empreinte du devis ≠ empreinte du
        calepinage (conception modifiée sans resynchroniser) : périmé,
        aucune perte ; empreintes égales : la perte est servie."""
        from apps.calepinage.selectors import MOTIF_CONCEPTION_DIVERGENTE

        Calepinage.objects.filter(pk=self.calepinage.pk).update(
            layout_hash='b' * 64)
        Devis.objects.filter(pk=self.devis.pk).update(layout_hash='a' * 64)
        with patch_materiel():
            servi = ombrage_servi(self.devis.pk, self.company)
        self.assertEqual(servi, {'perime': True,
                                 'motif': MOTIF_CONCEPTION_DIVERGENTE,
                                 'par_pan': {}, 'global': None})

        Devis.objects.filter(pk=self.devis.pk).update(layout_hash='b' * 64)
        with patch_materiel():
            servi = ombrage_servi(self.devis.pk, self.company)
        self.assertFalse(servi['perime'])
        self.assertEqual(sorted(servi['par_pan']), ['PAN-1', 'PAN-2'])

    def test_autre_societe_none(self):
        with patch_materiel():
            self.assertIsNone(ombrage_servi(self.devis.pk, self.autre))

    def test_jamais_simule_none(self):
        devis = Devis.objects.create(
            company=self.company, client=self.client_a, lead=self.lead,
            reference='DEV-202610-1432')
        calepinage = Calepinage.objects.create(
            company=self.company, lead_id=self.lead_2.pk,
            titre='Jamais simulé', roof_layout=_layout(_zone(1, 8)))
        lier_devis(calepinage, devis.pk)

        with patch_materiel():
            self.assertIsNone(ombrage_servi(devis.pk, self.company))


# ── ACAL997 — le productible de la pose réelle (selectors_devis) ──────────
_CONTRAT_POSE = json.loads(
    (Path(__file__).resolve().parents[1] / 'contract_samples'
     / 'calepinage_productible_pose.json').read_text(encoding='utf-8'))


def _servi_pose(*, complete=True, socle=(), kwc=71.0, p50=98576.0):
    """Un ``resultat_servi`` de la forme de ``calepinage_simulation.json``."""
    mensuel = _CONTRAT_POSE['exemple']['kwh_kwc_mensuel']
    return {
        'simule': True, 'simulation_perimee': False, 'motif': '',
        'calcule_le': '2026-11-21T09:30:00+01:00',
        'production': {
            'total': {'kwc': kwc, 'p50_kwh': p50, 'complete': complete,
                      'socle_manquant': list(socle)},
            'mensuel': [{'mois': i + 1, 'p50_kwh': round(v * kwc, 1)}
                        for i, v in enumerate(mensuel)],
            'par_pan': _CONTRAT_POSE['exemple']['pans'],
        },
        'cascade': {'etapes_omises': list(socle)},
    }


class ContratProductiblePoseTest(SimpleTestCase):
    """ACAL997 — la forme pure, sans base : contrat ACAL996 affirmé."""

    def _contrat(self, servi, kwc_document=71.0):
        return contrat_depuis_servi(servi, kwc_document,
                                    tolerance_kwc_ratio=0.02)

    def test_simule_complet_rend_le_contrat(self):
        rendu = self._contrat(_servi_pose())
        attendu = _CONTRAT_POSE['exemple']
        self.assertEqual(set(rendu), set(attendu))
        self.assertFalse(rendu['perime'])
        self.assertEqual(rendu['source'], 'calepinage_enregistre')
        self.assertEqual(rendu['kwh_kwc_annuel'], 98576.0 / 71.0)
        self.assertAlmostEqual(rendu['kwh_kwc_annuel'], attendu['kwh_kwc_annuel'], delta=0.05)  # ACAL2147 : idem
        # ACAL2029 — sans arrondi : chaque mois au dixième près de l'exemple, la somme au P50 exact.
        for servi_mois, exemple_mois in zip(rendu['kwh_kwc_mensuel'], attendu['kwh_kwc_mensuel']):
            self.assertAlmostEqual(servi_mois, exemple_mois, delta=0.05)
        self.assertAlmostEqual(sum(rendu['kwh_kwc_mensuel']) * 71.0, 98576.0, places=6)
        self.assertTrue(rendu['pertes_et_ombrage_inclus'])
        self.assertTrue(rendu['couvre_toutes_les_surfaces'])
        self.assertEqual(rendu['pans'], attendu['pans'])

    def test_acal2029_douze_mois_rendent_le_p50_servi(self):
        """ACAL2029 — calepinage 1973 de la pile (7 panneaux, 4,97 kWc, P50 8 065,3) : arrondis au
        dixième, les douze kWh/kWc remultipliés par le kWc donnaient 8 066,31 (« 8 066 » à la fiche
        du lead contre « 8 065 » à Résultats). Le devis relit désormais le P50 servi."""
        mensuel = [544.4, 546.5, 686.3, 738.3, 787.0, 765.8, 813.5, 787.2, 708.2, 639.6, 531.3, 517.2]
        servi = _servi_pose(kwc=4.97, p50=8065.3)
        servi['production']['mensuel'] = [{'mois': i + 1, 'p50_kwh': v} for i, v in enumerate(mensuel)]
        rendu = self._contrat(servi, kwc_document=4.97)
        self.assertEqual(round(sum(round(v / 4.97, 1) for v in mensuel) * 4.97, 2), 8066.31)  # l'ancien chemin
        self.assertEqual(round(sum(rendu['kwh_kwc_mensuel']) * 4.97), round(8065.3))
        self.assertAlmostEqual(sum(rendu['kwh_kwc_mensuel']) * 4.97, 8065.3, places=6)

    def test_l67_source_meteo_de_la_pose_servie_au_contrat(self):
        """L67-METEO — la source météo que la simulation a RÉELLEMENT lue (``production.base.source``,
        celle du rapport d'étude) voyage au contrat : le devis ne la devine jamais.
        Mutant : ``meteo_source`` laissé à ``None`` ⇒ rouge."""
        for source in ('fichier', 'pvgis'):
            servi = _servi_pose()
            servi['production']['base'] = {'source': source}
            self.assertEqual(self._contrat(servi)['meteo_source'], source)
        incomplet = _servi_pose(complete=False, socle=('lid',))
        incomplet['production']['base'] = {'source': 'fichier'}
        self.assertEqual(self._contrat(incomplet)['meteo_source'], 'fichier')
        self.assertIsNone(self._contrat(_servi_pose())['meteo_source'])  # aucune base publiée
        inconnue = _servi_pose()
        inconnue['production']['base'] = {'source': 'autre'}
        self.assertIsNone(self._contrat(inconnue)['meteo_source'])
        self.assertIsNone(self._contrat({'simulation_perimee': True, 'motif': 'x'})['meteo_source'])
        self.assertEqual(_CONTRAT_POSE['exemple']['meteo_source'], 'pvgis')
        self.assertIsNone(_CONTRAT_POSE['exemple_perime']['meteo_source'])

    def test_cascade_incomplete_jamais_servie(self):
        rendu = self._contrat(_servi_pose(
            complete=False, socle=('salissure', 'mismatch_fabricant', 'lid')))
        self.assertEqual(set(rendu), set(_CONTRAT_POSE['exemple_incomplet']))
        self.assertTrue(rendu['perime'])
        self.assertEqual(rendu['motif'],
                         _CONTRAT_POSE['exemple_incomplet']['motif'])
        self.assertFalse(rendu['pertes_et_ombrage_inclus'])

    def test_fichier_meteo_de_sept_mois_jamais_servi_comme_annuel(self):
        # Lot 22 (R62) — un fichier météo déposé qui ne couvre que janvier à
        # juillet : la somme des 7 mois n'est JAMAIS servie au devis comme un
        # productible annuel, ni rangée avant la règle (portée
        # « annee_moyenne », complete true), ni rangée après.
        ancien = _servi_pose()
        ancien['meteo'] = {'service': 'fichier'}
        for ligne in ancien['production']['mensuel'][7:]:
            ligne['p50_kwh'] = None
        ancien['production']['total']['portee'] = 'annee_moyenne'
        nouveau = _servi_pose(complete=False)
        nouveau['meteo'] = {'service': 'fichier'}
        nouveau['production']['total'].update(
            portee='periode_partielle', mois_couverts=list(range(1, 8)),
            p50_kwh=None)
        for servi in (ancien, nouveau):
            rendu = self._contrat(servi)
            self.assertEqual(set(rendu), set(_CONTRAT_POSE['exemple']))
            self.assertTrue(rendu['perime'])
            self.assertIn('7 mois (janvier à juillet)', rendu['motif'])
            self.assertNotIn('pertes non renseignées', rendu['motif'])
            self.assertIsNone(rendu['p50_kwh'])
            self.assertIsNone(rendu['kwh_kwc_annuel'])
            self.assertEqual(rendu['kwh_kwc_mensuel'], [])
            self.assertFalse(rendu['complete'])
            self.assertEqual(rendu['kwc_simule'], 71.0)
        # Douze mois sur un fichier : inchangé (servi).
        plein = _servi_pose()
        plein['meteo'] = {'service': 'fichier'}
        self.assertFalse(self._contrat(plein)['perime'])

    def test_kwc_partiels_perime(self):
        rendu = self._contrat(_servi_pose(), kwc_document=80.0)
        self.assertFalse(rendu['couvre_toutes_les_surfaces'])
        self.assertTrue(rendu['perime'])
        self.assertEqual(rendu['motif'], MOTIF_SURFACES)
        # Dans la tolérance passée par l'appelant : servi.
        dans = self._contrat(_servi_pose(), kwc_document=71.5)
        self.assertFalse(dans['perime'])

    def test_acal2023_quatorze_raccordes_sur_quinze_poses_un_seul_chiffre(self):
        """ACAL2023 — replay 20 : 15 panneaux posés, 14 raccordés. Le P50 servi ne compte que
        les raccordés ; le contrat le rapporte au kWc POSÉ (jamais un faux « surface non
        simulée ») : le devis et la fiche du lead remultiplient par le kWc posé et relisent
        le P50 de l'écran, pas le rendement de la ville."""
        servi = _servi_pose(kwc=14 * 0.71, p50=16364.0)
        servi['production']['hors_chaine'] = {'modules': 1, 'p50_kwh': 1100.0}
        rendu = self._contrat(servi, kwc_document=15 * 0.71)
        self.assertFalse(rendu['perime'])
        self.assertEqual(rendu['kwc_simule'], 15 * 0.71)
        self.assertEqual(round(rendu['kwh_kwc_annuel'] * 15 * 0.71), 16364)
        self.assertAlmostEqual(sum(rendu['kwh_kwc_mensuel']) * 15 * 0.71, 16364.0, places=6)
        # Sans panneau hors chaîne, un kWc simulé plus court reste une surface non simulée.
        del servi['production']['hors_chaine']
        self.assertEqual(self._contrat(servi, kwc_document=15 * 0.71)['motif'], MOTIF_SURFACES)

    def test_simulation_perimee_rend_le_contrat_perime(self):
        rendu = self._contrat({'simulation_perimee': True,
                               'motif': 'toit changé'})
        self.assertEqual(set(rendu), set(_CONTRAT_POSE['exemple_perime']))
        self.assertEqual((rendu['perime'], rendu['motif']),
                         (True, 'toit changé'))
        self.assertIsNone(rendu['kwh_kwc_annuel'])

    def test_jamais_simule_none(self):
        self.assertIsNone(self._contrat({'simule': False, 'production': None}))
        self.assertIsNone(self._contrat(None))


class ProductiblePoseServiTest(BaseApiCalepinage):
    """ACAL997 — calepinage RÉEL simulé par la vraie chaîne (patron
    ``OmbrageServiTest``)."""

    def setUp(self):
        super().setUp()
        self.devis = Devis.objects.create(
            company=self.company, client=self.client_a, lead=self.lead,
            reference='DEV-202611-1997')
        layout = _layout(_zone(1, 16, 90.0), _zone(2, 8, 270.0))
        layout['solarAccess'] = {'values': [0.9] * 24}
        self.calepinage = Calepinage.objects.create(
            company=self.company, lead_id=self.lead.pk, titre='Pose 997',
            roof_layout=layout)
        lier_devis(self.calepinage, self.devis.pk)
        with patch_materiel():
            simuler_calepinage(self.calepinage,
                               client=_ClientParOrientation(),
                               materiel=MATERIEL, enregistrer=True)
        self.calepinage.refresh_from_db()

    def _servi(self, company=None):
        with patch_materiel():
            return productible_pose_servi(
                self.devis.pk, company or self.company,
                tolerance_kwc_ratio=0.02)

    def test_frais_rend_le_contrat_et_egal_sans_devis(self):
        servi = self._servi()
        self.assertEqual(set(servi), set(_CONTRAT_POSE['exemple']))
        total = self.calepinage.resultat['production']['total']
        p50, kwc = float(total['p50_kwh']), float(total['kwc'])
        complet = total['complete'] is True
        self.assertEqual(servi['p50_kwh'], p50)
        self.assertEqual(servi['kwh_kwc_annuel'], p50 / kwc)
        self.assertEqual(servi['pertes_et_ombrage_inclus'], complet)
        self.assertEqual(servi['perime'], not (
            complet and servi['couvre_toutes_les_surfaces']))
        with patch_materiel():
            sans_devis = productible_pose_du_calepinage(
                self.calepinage, tolerance_kwc_ratio=0.02)
        self.assertEqual(sans_devis, servi)

    def test_acal1008_un_calepinage_rapide_n_est_jamais_servi_au_devis(self):
        """ACAL1008 — `productible_pose_servi` d'un calepinage `rapide` rend `None` ; `complet` reste servi."""
        self.assertIsNotNone(self._servi())
        Calepinage.objects.filter(pk=self.calepinage.pk).update(etat_conception='rapide')
        self.assertIsNone(self._servi())
        Calepinage.objects.filter(pk=self.calepinage.pk).update(etat_conception='complet')
        self.assertIsNotNone(self._servi())
        # Conception divergente du devis : le contrat « périmé » est servi à un `complet`, jamais à un `rapide`.
        Calepinage.objects.filter(pk=self.calepinage.pk).update(layout_hash='b' * 64)
        Devis.objects.filter(pk=self.devis.pk).update(layout_hash='a' * 64)
        self.assertTrue(self._servi()['perime'])
        Calepinage.objects.filter(pk=self.calepinage.pk).update(etat_conception='rapide')
        self.assertIsNone(self._servi())

    def test_conception_changee_perime(self):
        from apps.calepinage.selectors import MOTIF_CONCEPTION_DIVERGENTE

        Calepinage.objects.filter(pk=self.calepinage.pk).update(
            layout_hash='b' * 64)
        Devis.objects.filter(pk=self.devis.pk).update(layout_hash='a' * 64)
        servi = self._servi()
        self.assertTrue(servi['perime'])
        self.assertEqual(servi['motif'], MOTIF_CONCEPTION_DIVERGENTE)
        self.assertIsNone(servi['kwh_kwc_annuel'])

    def test_retouche_sans_resimuler_perime(self):
        layout = copy.deepcopy(self.calepinage.roof_layout)
        layout['zones'][0]['geometry']['count'] = 3
        layout['zones'][0]['obstacles'] = [{'id': 'o1', 'heightM': 2.0}]
        self.calepinage.roof_layout = layout
        self.calepinage.save(update_fields=['roof_layout'])
        servi = self._servi()
        self.assertTrue(servi['perime'])
        self.assertTrue(servi['motif'])

    def test_autre_societe_none(self):
        self.assertIsNone(self._servi(self.autre))


class DemarrageRapideResultatCompletTest(SimpleTestCase):
    """ACAL1968 / ACAL1349 (D-ACAL-82) — « Démarrage rapide » sur une société
    neuve : les quatre pertes que rien ne renseignait (salissure, dégradation
    initiale, indisponibilité, câbles) sortent du profil de départ, la
    simulation de la VRAIE chaîne (météo rejouée) est complète, et le devis
    l'accepte (``base_depuis_servi``). Seules les deux choix de la société
    (mode et fenêtre météo) sont ajoutés à la main, comme au premier jour."""

    QUATRE_POSTES = ('salissure', 'lid', 'ohmique_dc', 'ohmique_ac',
                     'indisponibilite')
    #: La fiche du module d'essai porte la tolérance de puissance du
    #: constructeur (donnée PRODUIT, que le profil de départ ne fournit pas) :
    #: sans elle « qualité module », hors des quatre postes, reste omise.
    MATERIEL_TOLERANCE = dict(MATERIEL, module=dict(
        MATERIEL['module'], tolerance_pmax_min_pct=0.0,
        tolerance_pmax_max_pct=3.0,
        noct_c=45.0))  # D-ACAL-316 : sans Uc ni NOCT, le résultat est incomplet

    def _reglages_du_profil(self, profil=None):
        from apps.calepinage.services.parametres import (
            _normaliser_cles_a_registre)
        from apps.calepinage.services.profil_depart import (
            _saisie_du_profil, charger_profil)

        reglages = copy.deepcopy(REGLAGES)
        for ligne in (profil or charger_profil())['valeurs']:
            section = reglages.setdefault(ligne['section'], {})
            section.update(_normaliser_cles_a_registre(
                ligne['section'],
                {ligne['cle']: _saisie_du_profil(ligne)}))
        return reglages

    def _simuler(self, reglages):
        return simuler_calepinage(
            _Calepinage(layout=copy.deepcopy(LAYOUT)),
            client=_ClientRejoue(), materiel=self.MATERIEL_TOLERANCE,
            reglages=reglages, enregistrer=False)['blocs']

    def _etapes(self, blocs):
        return {etape['etape']: etape for etape in blocs['cascade']['etapes']}

    def test_societe_neuve_sans_profil_reste_incomplete(self):
        blocs = self._simuler(copy.deepcopy(REGLAGES))
        total = blocs['production']['total']
        self.assertFalse(total['complete'])
        for poste in ('salissure', 'ohmique_dc', 'ohmique_ac',
                      'indisponibilite'):
            self.assertIn(poste, total['socle_manquant'])

    def test_profil_applique_donne_un_resultat_complet_accepte_du_devis(self):
        from apps.ventes.horaire.productible_pose import base_depuis_servi

        blocs = self._simuler(self._reglages_du_profil())
        total = blocs['production']['total']
        self.assertEqual(total['socle_manquant'], [])
        self.assertTrue(total['complete'])
        etapes = self._etapes(blocs)
        for poste in self.QUATRE_POSTES:
            self.assertEqual(etapes[poste]['motif_omission'], '', poste)
            self.assertIsNotNone(etapes[poste]['perte_pct'], poste)
        # ACAL1968 — chaque valeur de départ dit « supposé », salissure comprise
        for poste in ('salissure', 'ohmique_dc', 'ohmique_ac', 'indisponibilite', 'lid'):
            self.assertTrue(etapes[poste]['entree']['supposee'], poste)
        servi = {'simule': True, 'simulation_perimee': False,
                 'calcule_le': '2026-11-23T10:00:00+01:00',
                 'production': blocs['production'],
                 'cascade': blocs['cascade']}
        kwc = float(total['kwc'])
        contrat = contrat_depuis_servi(servi, kwc, tolerance_kwc_ratio=0.02)
        self.assertFalse(contrat['perime'], contrat['motif'])
        base, motif = base_depuis_servi(contrat, kwc=kwc)
        self.assertEqual(motif, '')
        self.assertTrue(base['pertes_incluses'])
        self.assertEqual(len(base['kwh_kwc_mensuel']), 12)

    def test_retirer_une_valeur_du_profil_rend_le_resultat_incomplet(self):
        from apps.calepinage.services.profil_depart import charger_profil

        for cle, poste in (('salissure_mensuelle_pct', 'salissure'),
                           ('ohmique_dc_conception_pct', 'ohmique_dc'),
                           ('ohmique_ac_conception_pct', 'ohmique_ac'),
                           ('indisponibilite_forfait_pct', 'indisponibilite'),
                           ('lid_par_techno', 'lid')):
            with self.subTest(cle=cle):
                profil = charger_profil()
                profil['valeurs'] = [ligne for ligne in profil['valeurs']
                                     if ligne['cle'] != cle]
                total = self._simuler(
                    self._reglages_du_profil(profil))['production']['total']
                self.assertFalse(total['complete'])
                self.assertIn(poste, total['socle_manquant'])

    def test_toit_affleurant_publie_la_chaleur_par_la_ligne_par_defaut(self):
        """ACAL1671 (D-ACAL-84) — affleurant ⇒ ligne « dos isolé » du profil,
        châssis ⇒ « pose libre », dites « par défaut — à confirmer »."""
        from apps.calepinage.services.profil_depart import charger_profil

        table = next(ligne['valeur'] for ligne in charger_profil()['valeurs']
                     if ligne['cle'] == 'thermique_par_pose')
        for flush, ligne, dite in ((True, 'dos_isole', 'Dos isolé'),
                                   (False, 'pose_libre', 'Pose libre')):
            with self.subTest(flush=flush):
                layout = copy.deepcopy(LAYOUT)
                layout['zones'][0]['geometry']['flush'] = flush
                blocs = simuler_calepinage(
                    _Calepinage(layout=layout), client=_ClientRejoue(),
                    materiel=self.MATERIEL_TOLERANCE,
                    reglages=self._reglages_du_profil(),
                    enregistrer=False)['blocs']
                etape = self._etapes(blocs)['thermique']
                self.assertEqual(etape['motif_omission'], '')
                self.assertEqual(
                    etape['entree']['parametres']['uc_w_m2k'],
                    table[ligne]['uc_w_m2k'])
                self.assertIn('par défaut — à confirmer',
                              etape['entree']['mention'])
                # Lot 22 (reprise R69) — la ligne est DITE comme à l'écran
                # des réglages, pas par sa clé.
                self.assertIn(f'ligne « {dite} »', etape['entree']['mention'])

    def test_acal1968_chaque_valeur_de_depart_dit_suppose_au_rapport(self):
        """ACAL1968 (C5) — la section « pertes » du rapport d'étude, rendue
        sur la cascade de la VRAIE chaîne, imprime « supposé » sur la ligne de
        chaque valeur de départ, comme l'écran (``MentionEntree``)."""
        import re

        from apps.calepinage.services.rapport.pertes import html_de_section

        blocs = self._simuler(self._reglages_du_profil())
        html = html_de_section({
            'resultat': {'cascade': blocs['cascade']}, 'langue': 'fr',
            'section': {'code': 'pertes', 'motif_si_absent': ''}})
        for poste in ('salissure', 'ohmique_dc', 'ohmique_ac',
                      'indisponibilite', 'lid'):
            with self.subTest(poste=poste):
                ligne = re.search(r'<tr[^>]*data-etape="%s".*?</tr>' % poste,
                                  html, re.S)
                self.assertIsNotNone(ligne, poste)
                self.assertIn('supposé', ligne.group(0))
