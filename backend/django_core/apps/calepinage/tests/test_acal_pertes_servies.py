"""ACAL696 — « Du soleil au réseau » : les cinq postes SERVIS par une vraie simulation.

Nouveau fichier car : aucune simulation réelle de bout en bout n'existe dans un
module de test du contrat (``test_calx148_ordre.py`` relit un échantillon écrit,
``test_cal223_contrats.py`` et ``test_calx70_resultat_sert_la_simulation.py``
déposent une cascade recopiée du contrat).

Ici la cascade n'est JAMAIS recopiée : le moteur (``simuler_calepinage``, chaîne
de pertes réelle, météo rejouée de CALX5, socle de pertes saisi d'ACAL49) la
calcule, elle est déposée telle qu'écrite dans ``resultat`` puis relue par le
chemin de ``GET resultat/`` (``resultat_calepinage``). C'est ``cascade.
postes_lisibles`` de CETTE lecture que la carte de l'étape Résultats affiche.

Les valeurs attendues sont écrites ICI, à partir des entrées du cas :

* salissure saisie à 2,0 %, première perte appliquée de la chaîne (aucune ombre
  n'est saisie) ⇒ le poste « Poussière » perd 2,0 % du départ ;
* le modèle spectral est toujours omis ⇒ « Autres pertes » est « partiel » ;
* aucun obstacle saisi ⇒ « Ombres proches » est « non compté », perte à
  ``null`` (jamais 0).

Aucune base, aucun réseau : les températures du site sont SAISIES dans l'entrée
électrique du calepinage d'essai (sans elles, la conception interroge le service
météo), le matériel et les réglages sont injectés.

Run :
    python manage.py test apps.calepinage.tests.test_acal_pertes_servies -v2
"""
from __future__ import annotations

import copy

from django.test import SimpleTestCase

from apps.calepinage.services import simulation as service
from apps.calepinage.services.electrique import CLE_ENTREE, resultat_calepinage
from apps.calepinage.services.simulation import simuler_calepinage

from .test_acal_completude_simulation import REGLAGES_SIGMAS, SOCLE_SAISI
from .test_calx5_simulation import LAYOUT, MATERIEL, _Calepinage, _ClientRejoue

#: Températures SAISIES : la conception électrique n'appelle pas le service météo.
ENTREE = {CLE_ENTREE: {'temperature_min_c': -5.0, 'temperature_max_c': 70.0}}

#: La salissure du socle saisi (``SOCLE_SAISI``), relue ici pour l'oracle.
SALISSURE_SAISIE_PCT = 2.0

ORDRE_DES_POSTES = ['ombres_proches', 'poussiere', 'chaleur',
                    'cables_et_onduleur', 'autres']


class PostesServisParUneSimulationReelleTest(SimpleTestCase):
    """Le moteur calcule, ``GET resultat/`` sert : cinq postes, des nombres."""

    @classmethod
    def setUpClass(cls):
        super().setUpClass()
        calepinage = _Calepinage(layout=copy.deepcopy(LAYOUT),
                                 resultat=copy.deepcopy(ENTREE),
                                 pertes=copy.deepcopy(SOCLE_SAISI))
        rendu = simuler_calepinage(
            calepinage, client=_ClientRejoue(), materiel=MATERIEL,
            reglages=REGLAGES_SIGMAS, enregistrer=False)
        cls.calcule = rendu['blocs']
        # Ce que la simulation ÉCRIT, déposé tel quel à côté de l'entrée saisie.
        calepinage.resultat = {**copy.deepcopy(ENTREE),
                               **copy.deepcopy(cls.calcule)}
        cls.servi = resultat_calepinage(calepinage, materiel=MATERIEL,
                                        reglages=REGLAGES_SIGMAS)
        cls.bloc = cls.servi['cascade']['postes_lisibles']
        cls.postes = {poste['poste']: poste for poste in cls.bloc['postes']}

    def test_la_simulation_est_servie_fraiche(self):
        # Sans cela, tout ce qui suit lirait ``cascade: null``.
        self.assertTrue(self.servi['simule'])
        self.assertFalse(self.servi['simulation_perimee'], self.servi['motif'])
        self.assertEqual(self.servi['calcule_le'],
                         self.calcule[service.CLE_SIMULATION]['calcule_le'])

    def test_cinq_postes_dans_l_ordre_de_lecture(self):
        self.assertEqual([poste['poste'] for poste in self.bloc['postes']],
                         ORDRE_DES_POSTES)
        self.assertEqual(self.bloc['motif_absence'], '')

    def test_la_poussiere_perd_la_salissure_saisie(self):
        saisie = [p['pct'] for p in SOCLE_SAISI if p['poste'] == 'salissure']
        self.assertEqual(saisie, [SALISSURE_SAISIE_PCT])
        poussiere = self.postes['poussiere']
        self.assertIsInstance(poussiere['perte_pct'], float)
        self.assertAlmostEqual(poussiere['perte_pct'], SALISSURE_SAISIE_PCT,
                               places=1)
        # Formule écrite ICI : perte en kWh = départ × pourcentage ÷ 100.
        self.assertAlmostEqual(
            poussiere['perte_kwh'],
            self.bloc['depart_kwh'] * SALISSURE_SAISIE_PCT / 100.0, delta=0.06)

    def test_autres_pertes_est_partiel_et_nomme_le_spectral(self):
        autres = self.postes['autres']
        self.assertEqual(autres['statut'], 'partiel')
        self.assertIsInstance(autres['perte_pct'], float)
        self.assertGreater(autres['perte_pct'], 0.0)
        omises = {etape['etape']: etape for etape in autres['etapes']}
        self.assertIn('spectral', omises)
        for etape in autres['etapes']:
            self.assertTrue(etape['motif_omission'], etape['etape'])
        self.assertIn('modèle spectral', autres['cause'])

    def test_un_poste_non_compte_ne_vaut_jamais_zero(self):
        ombres = self.postes['ombres_proches']
        self.assertEqual(ombres['statut'], 'non_compte')
        self.assertIsNone(ombres['perte_pct'])
        self.assertIsNone(ombres['perte_kwh'])
        self.assertIn('aucun obstacle saisi', ombres['cause'])
        for poste in self.bloc['postes']:
            if poste['statut'] == 'non_compte':
                self.assertIsNone(poste['perte_pct'], poste['poste'])
            else:
                self.assertIsInstance(poste['perte_pct'], float,
                                      poste['poste'])

    def test_le_depart_moins_les_postes_donne_l_arrivee(self):
        # Bilan écrit ICI : départ − somme des pertes comptées = arrivée.
        comptees = [poste['perte_kwh'] for poste in self.bloc['postes']
                    if poste['perte_kwh'] is not None]
        self.assertGreaterEqual(len(comptees), 2)
        self.assertAlmostEqual(self.bloc['depart_kwh'] - sum(comptees),
                               self.bloc['arrivee_kwh'], delta=0.3)
        self.assertAlmostEqual(
            self.bloc['arrivee_pct'],
            100.0 * self.bloc['arrivee_kwh'] / self.bloc['depart_kwh'],
            places=2)
        self.assertLess(self.bloc['arrivee_kwh'], self.bloc['depart_kwh'])

    def test_les_nombres_servis_sont_ceux_que_le_moteur_a_ecrits(self):
        ecrit = {poste['poste']: poste
                 for poste in self.calcule['cascade']['postes_lisibles']['postes']}
        for nom, poste in self.postes.items():
            for cle in ('perte_kwh', 'perte_pct', 'statut'):
                self.assertEqual(poste[cle], ecrit[nom][cle], (nom, cle))
