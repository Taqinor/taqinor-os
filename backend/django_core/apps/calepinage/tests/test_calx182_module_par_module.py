# -*- coding: utf-8 -*-
"""CALX182 — la simulation MODULE PAR MODULE, et son agrégation.

CE QUI EST PROUVÉ ICI
---------------------
1. **Propriété** : la somme des ``par_module[].p50_kwh`` égale
   ``total.p50_kwh`` à 0,1 kWh près.
2. **Propriété** : un layout de N modules tous à accès 1,0 rend EXACTEMENT
   la même énergie totale que la simulation par pan sur la même fixture —
   simuler module par module ne change pas le total, il le DÉTAILLE.
3. **Le plafond** : au-delà, ``par_module`` est omis AVEC son motif, et
   l'agrégat reste juste. Le plafond se saisit ; à défaut c'est celui que la
   décision fondateur a arrêté, publié avec sa provenance.
4. **Une requête météo par PLAN, jamais par module** : le fournisseur est
   appelé une fois par pan, quel que soit le nombre de modules.
5. **Les modules identiques d'un pan sont calculés une fois** et comptés
   autant de fois qu'ils sont : l'agrégat est exact, jamais échantillonné.
6. **La série agrégée** est cohérente avec le total, heure par heure.
7. **Pureté** : le contexte reçu ne bouge pas — chaque passage tourne sur sa
   copie de travail, parce que ``appliquer_chaine`` écrit dans le contexte
   qu'elle reçoit (CALX59/153/155) — et deux passages rendent le même
   document.
8. **Rien n'est supposé** : sans pan ou sans accès météo, le bloc est publié
   VIDE avec son motif — jamais un 0 kWh.

Aucune base de données, aucun réseau : ``SimpleTestCase``.

Run :
    python manage.py test apps.calepinage.tests.test_calx182_module_par_module
"""
from __future__ import annotations

import copy
import functools
import hashlib
import math
import random
from unittest import mock

import numpy as np
from django.test import SimpleTestCase

from apps.calepinage.services import agregation_electrique
from apps.calepinage.services import (chaine_colonnes, chaine_pertes,
                                      chaine_reprise, etapes, ombrage_chaines,
                                      simulation, simulation_modules)
from apps.calepinage.services.agregation_electrique import agregation_production
from apps.calepinage.services.chaine_pertes import appliquer_chaine
from apps.calepinage.services import thermique as thermique_modele
from apps.calepinage.services.etapes import salissure as etapes_salissure
from apps.calepinage.services.etapes import thermique as etapes_thermique
from apps.calepinage.tests import test_calx389_budget_simulation as budget

GARDE = 'apps.calepinage.services.verrou.devis_garde_le_resultat'

#: La méthode d'accès solaire que le document déclare (CALX158).
METHODE = {'horizon': False, 'rangees': False,
           'nom': 'shadingEngine roofPro11'}

#: Deux heures ensoleillées, composantes séparées et colonne de puissance :
#: le minimum pour qu'une énergie se lise à la sortie de la chaîne.
SERIE = {
    'pas_minutes': 60,
    'colonne_energie': 'p_w',
    'points': [
        {'annee': 2020, 'mois': 6, 'jour': 21, 'heure': 11,
         'gb_i_w_m2': 800.0, 'gd_i_w_m2': 150.0, 'gr_i_w_m2': 50.0,
         'gi_w_m2': 1000.0, 'p_w': 4000.0},
        {'annee': 2020, 'mois': 6, 'jour': 21, 'heure': 12,
         'gb_i_w_m2': 400.0, 'gd_i_w_m2': 100.0, 'gr_i_w_m2': 0.0,
         'gi_w_m2': 500.0, 'p_w': 2000.0},
    ],
}


class Fournisseur:
    """Un fournisseur de séries qui COMPTE ses appels — aucun réseau."""

    def __init__(self, serie=None):
        self.serie = serie or SERIE
        self.appels = []

    def __call__(self, plan):
        self.appels.append(plan.get('cle') if isinstance(plan, dict)
                           else plan)
        return self.serie


def plan_de(cle, modules):
    return {'cle': cle, 'modules': modules,
            'inclinaison_deg': 15.0, 'azimut_pvgis_deg': 0.0}


def zone_de(cle, acces):
    return {'label': cle, 'geometry': {
        'solarAccess': {'values': list(acces), 'method': dict(METHODE)}}}


def affectation_de(cle, nombre, *, chaine=1, premier=1):
    return [{'module': '%s#%d' % (cle, rang), 'pan': cle, 'chaine': chaine,
             'onduleur': 1, 'mppt': 1, 'source': 'automatique'}
            for rang in range(premier, premier + nombre)]


def contexte_de(pans, *, fournisseur=None, affectation=None, **extra):
    """``pans`` : ``[(repère, [accès par module])]``."""
    fournisseur = fournisseur or Fournisseur()
    contexte = {
        'plans': [plan_de(cle, len(acces)) for cle, acces in pans],
        'site': {'lat': 33.5, 'lon': -7.6},
        'meteo': {'service': 'seriescalc',
                  'base_rayonnement': 'PVGIS-SARAH3'},
        # ACAL137 — l'accès (valeurs + méthode) vit dans la géométrie du pan.
        'ombrage': {
            'layout': {'zones': [zone_de(cle, acces) for cle, acces in pans]},
        },
        'obtenir_serie': fournisseur,
    }
    if affectation is not None:
        contexte['affectation'] = affectation
    contexte.update(extra)
    return contexte


class ProprietesDAgregation(SimpleTestCase):
    """Les trois propriétés que la tâche exige, chiffre par chiffre."""

    def test_la_somme_des_modules_est_le_total(self):
        acces = [1.0] * 9 + [0.2]
        bloc = simulation_modules.production_module_par_module(
            contexte_de([('PAN-A', acces)]))
        self.assertEqual(bloc['motif'], '')
        self.assertEqual(len(bloc['par_module']), 10)
        somme = sum(ligne['p50_kwh'] for ligne in bloc['par_module'])
        self.assertAlmostEqual(somme, bloc['total']['p50_kwh'], delta=0.1)

    def test_tous_a_un_rend_le_total_de_la_simulation_par_pan(self):
        bloc = simulation_modules.production_module_par_module(
            contexte_de([('PAN-A', [1.0] * 8)]))
        # La MÊME fixture, la MÊME chaîne, mais en une seule passe de pan —
        # sur un contexte NEUF, puisque la chaîne écrit dans celui qu'elle
        # reçoit (CALX59/155).
        sortie, _cascade = appliquer_chaine(
            SERIE, contexte_de([('PAN-A', [1.0] * 8)]))
        self.assertAlmostEqual(bloc['total']['p50_kwh'],
                               etapes.energie_kwh(sortie), places=6)

    def test_un_module_ombre_produit_moins_que_ses_voisins(self):
        bloc = simulation_modules.production_module_par_module(
            contexte_de([('PAN-A', [1.0] * 9 + [0.2])]))
        lignes = {ligne['module']: ligne for ligne in bloc['par_module']}
        self.assertEqual(lignes['PAN-A#10']['acces_solaire_pct'], 20.0)
        self.assertLess(lignes['PAN-A#10']['p50_kwh'],
                        lignes['PAN-A#1']['p50_kwh'])

    def test_la_serie_agregee_colle_au_total(self):
        bloc = simulation_modules.production_module_par_module(
            contexte_de([('PAN-A', [1.0] * 4 + [0.5] * 2)]))
        agregee = bloc['serie_agregee']
        self.assertIsNotNone(agregee)
        self.assertEqual(bloc['entree']['motif_serie_agregee'], '')
        self.assertAlmostEqual(etapes.energie_kwh(agregee),
                               bloc['total']['p50_kwh'], delta=0.1)
        self.assertEqual(len(agregee['points']), len(SERIE['points']))


class UneRequeteParPlan(SimpleTestCase):
    """CALX155 — une requête météo par PLAN, jamais par module."""

    def test_un_seul_appel_pour_tous_les_modules_dun_pan(self):
        fournisseur = Fournisseur()
        bloc = simulation_modules.production_module_par_module(
            contexte_de([('PAN-A', [1.0] * 12)], fournisseur=fournisseur))
        self.assertEqual(len(fournisseur.appels), 1)
        self.assertEqual(bloc['entree']['series_demandees'], 1)
        self.assertEqual(bloc['entree']['modules_simules'], 12)

    def test_deux_pans_font_deux_appels(self):
        fournisseur = Fournisseur()
        bloc = simulation_modules.production_module_par_module(
            contexte_de([('PAN-A', [1.0, 1.0]), ('PAN-B', [0.6, 0.6])],
                        fournisseur=fournisseur))
        self.assertEqual(fournisseur.appels, ['PAN-A', 'PAN-B'])
        self.assertEqual(bloc['entree']['series_demandees'], 2)
        self.assertEqual(bloc['entree']['pans'], ['PAN-A', 'PAN-B'])
        self.assertEqual(len(bloc['par_module']), 4)

    def test_les_modules_identiques_ne_sont_calcules_quune_fois(self):
        bloc = simulation_modules.production_module_par_module(
            contexte_de([('PAN-A', [1.0] * 9 + [0.2])]))
        # Deux valeurs d'accès distinctes ⇒ deux passages de chaîne, pour
        # dix modules publiés.
        self.assertEqual(bloc['entree']['chaines_executees'], 2)
        self.assertEqual(bloc['entree']['modules_simules'], 10)


class LePlafond(SimpleTestCase):
    """Au-delà du plafond, la liste est omise — et l'agrégat reste juste."""

    def test_plafond_saisi_tronque_la_liste_et_le_dit(self):
        reglages = {simulation_modules.CLE_PLAFOND: {
            'valeur': 3, 'source': 'societe', 'reference': 'Essai'}}
        contexte = contexte_de([('PAN-A', [1.0] * 9 + [0.2])],
                               reglages_simulation=reglages)
        bloc = simulation_modules.production_module_par_module(contexte)
        self.assertEqual(bloc['par_module'], [])
        self.assertTrue(bloc['entree']['par_module_tronque'])
        self.assertIn('3', bloc['entree']['motif_troncature'])
        self.assertIn(simulation_modules.CLE_PLAFOND,
                      bloc['entree']['motif_troncature'])
        self.assertEqual(bloc['entree']['plafond']['valeur'], 3)
        self.assertEqual(bloc['entree']['plafond']['source'],
                         simulation_modules.SOURCE_PLAFOND_SAISI)
        # L'agrégat, lui, n'est pas tronqué.
        self.assertEqual(bloc['total']['modules'], 10)
        sans_plafond = simulation_modules.production_module_par_module(
            contexte_de([('PAN-A', [1.0] * 9 + [0.2])]))
        self.assertAlmostEqual(bloc['total']['p50_kwh'],
                               sans_plafond['total']['p50_kwh'], places=6)

    def test_plafond_par_defaut_est_la_decision_citee(self):
        bloc = simulation_modules.production_module_par_module(
            contexte_de([('PAN-A', [1.0, 1.0])]))
        plafond = bloc['entree']['plafond']
        self.assertEqual(plafond['valeur'],
                         simulation_modules.PLAFOND_DECIDE)
        self.assertEqual(plafond['source'],
                         simulation_modules.SOURCE_PLAFOND_DECIDE)
        self.assertIn('5 000 modules', plafond['reference'])
        self.assertFalse(bloc['entree']['par_module_tronque'])


class AgregationParChaine(SimpleTestCase):
    """La partition RÉELLE, jamais une partition recalculée ici."""

    def test_deux_chaines_publient_leurs_totaux(self):
        acces = [1.0] * 3 + [0.4] * 3
        affectation = (affectation_de('PAN-A', 3, chaine=1)
                       + affectation_de('PAN-A', 3, chaine=2, premier=4))
        bloc = simulation_modules.production_module_par_module(
            contexte_de([('PAN-A', acces)], affectation=affectation,
                        fiche_module={'pmax_w': 550.0}))
        self.assertEqual(len(bloc['par_chaine']), 2)
        une, deux = bloc['par_chaine']
        self.assertEqual((une['chaine'], deux['chaine']), (1, 2))
        self.assertEqual(une['modules'], 3)
        self.assertEqual(une['acces_solaire_min_pct'], 100.0)
        self.assertEqual(deux['acces_solaire_min_pct'], 40.0)
        self.assertEqual(une['ecart_intra_chaine_pct'], 0.0)
        self.assertGreater(une['p50_kwh'], deux['p50_kwh'])
        # Les kWc viennent de la FICHE, jamais d'une puissance supposée.
        self.assertAlmostEqual(une['kwc'], 1.65, places=3)
        self.assertAlmostEqual(bloc['total']['kwc'], 3.3, places=3)
        self.assertAlmostEqual(
            une['p50_kwh'] + deux['p50_kwh'], bloc['total']['p50_kwh'],
            delta=0.1)

    def test_sans_fiche_les_kwc_restent_inconnus(self):
        bloc = simulation_modules.production_module_par_module(
            contexte_de([('PAN-A', [1.0, 1.0])]))
        self.assertIsNone(bloc['total']['kwc'])

    def test_sans_affectation_aucune_chaine_nest_inventee(self):
        bloc = simulation_modules.production_module_par_module(
            contexte_de([('PAN-A', [1.0, 0.5])]))
        self.assertEqual(bloc['par_chaine'], [])
        self.assertTrue(all(ligne['chaine'] is None
                            for ligne in bloc['par_module']))


class RienNestSuppose(SimpleTestCase):
    """Sans entrée, un bloc VIDE et nommé — jamais un 0 kWh."""

    def test_sans_pan(self):
        bloc = simulation_modules.production_module_par_module(
            {'plans': [], 'obtenir_serie': Fournisseur()})
        self.assertEqual(bloc['motif'], simulation_modules.MOTIF_SANS_PLAN)
        self.assertIsNone(bloc['total']['p50_kwh'])
        self.assertEqual(bloc['par_module'], [])

    def test_sans_acces_meteo(self):
        contexte = contexte_de([('PAN-A', [1.0])])
        contexte.pop('obtenir_serie')
        bloc = simulation_modules.production_module_par_module(contexte)
        self.assertEqual(bloc['motif'], simulation_modules.MOTIF_SANS_METEO)
        self.assertIsNone(bloc['total']['p50_kwh'])

    def test_un_pan_sans_module_est_nomme(self):
        contexte = contexte_de([('PAN-A', [1.0, 1.0])])
        contexte['plans'].append({'cle': 'PAN-VIDE',
                                  'inclinaison_deg': 15.0,
                                  'azimut_pvgis_deg': 0.0})
        bloc = simulation_modules.production_module_par_module(contexte)
        self.assertEqual(bloc['entree']['pans_sans_module'], ['PAN-VIDE'])
        self.assertEqual(bloc['total']['modules'], 2)

    def test_une_energie_illisible_reste_inconnue(self):
        """Une série sans colonne de puissance ne produit pas « zéro »."""
        sans_puissance = {
            'pas_minutes': 60,
            'points': [{'annee': 2020, 'mois': 6, 'jour': 21, 'heure': 11,
                        'gi_w_m2': 1000.0}],
        }
        bloc = simulation_modules.production_module_par_module(
            contexte_de([('PAN-A', [1.0, 1.0])],
                        fournisseur=Fournisseur(sans_puissance)))
        self.assertIsNone(bloc['total']['p50_kwh'])
        self.assertEqual(bloc['entree']['modules_sans_energie'], 2)
        self.assertIn('2', bloc['entree']['motif_energie'])

    def test_un_module_sans_acces_calcule_est_publie_sans_acces(self):
        bloc = simulation_modules.production_module_par_module(
            contexte_de([('PAN-A', [1.0, None])]))
        lignes = {ligne['module']: ligne for ligne in bloc['par_module']}
        self.assertIsNone(lignes['PAN-A#2']['acces_solaire_pct'])
        self.assertEqual(bloc['entree']['modules_sans_acces'], ['PAN-A#2'])


def pose_de(valeurs, *, panneaux=12):
    """Lot 69 (acces-solaire) — une pose ENREGISTRÉE de ``panneaux`` panneaux
    numérotés (``geometry.panels``), câblés en deux chaînes de six, dont le
    document porte la table d'accès ``valeurs`` (peut-être d'une autre pose)."""
    contexte = contexte_de(
        [('PAN-A', valeurs)],
        affectation=(affectation_de('PAN-A', 6, chaine=1)
                     + affectation_de('PAN-A', 6, chaine=2, premier=7)))
    geometrie = contexte['ombrage']['layout']['zones'][0]['geometry']
    geometrie['panels'] = [{'n': n, 'cx': float(n), 'cy': 0.0}
                           for n in range(1, panneaux + 1)]
    contexte['plans'][0].update(modules=panneaux, geometry=geometrie)
    contexte['fiche_module'] = {'pmax_w': 500}
    return contexte


class TableDAccesPerimee(SimpleTestCase):
    """Lot 69 (acces-solaire) — une table ``solarAccess.values`` dont la
    longueur ne correspond pas aux panneaux posés est PÉRIMÉE.

    Constat d'avant : 2 valeurs pour 12 panneaux ⇒ 2 modules simulés,
    1,0 kWc au lieu de 6,0, la chaîne 1 portait toute l'énergie du pan et
    l'écran disait « 10 panneaux … absents de la simulation ». 14 valeurs ⇒
    14 modules et 7,0 kWc. Attendu : TOUS les panneaux de la pose simulés,
    sans ombre par panneau, et la phrase qui dit de recalculer l'ombrage.

    Une table de même longueur venue d'un ancien pavage n'est pas
    détectable côté serveur (le document ne signe pas la pose de sa table)."""

    def test_une_table_perimee_n_ampute_plus_la_pose(self):
        reference = simulation_modules.production_module_par_module(
            pose_de([None] * 12))
        for valeurs in ([0.9, 0.8], [0.9] * 14):
            with self.subTest(valeurs=len(valeurs)):
                contexte = pose_de(valeurs)
                bloc = simulation_modules.production_module_par_module(contexte)
                self.assertEqual(bloc['entree']['modules_simules'], 12)
                self.assertEqual(bloc['total']['modules'], 12)
                self.assertEqual(bloc['total']['kwc'], 6.0)
                self.assertEqual(sorted(c['modules'] for c in bloc['par_chaine']),
                                 [6, 6])
                # La table jetée : ni ombre par panneau, ni facteur du pan.
                self.assertEqual(len(bloc['entree']['modules_sans_acces']), 12)
                self.assertEqual(bloc['total']['p50_kwh'],
                                 reference['total']['p50_kwh'])
                layout = contexte['ombrage']['layout']
                self.assertNotIn('PAN-A', ombrage_chaines.acces_par_module(layout))
                self.assertEqual(ombrage_chaines.acces_des_modules(layout), {})
                # Dit, avec le geste — jamais « absents de la simulation ».
                self.assertEqual(bloc['entree']['pans_acces_perime'], ['PAN-A'])
                motif = bloc['entree']['motif_acces_perime']
                self.assertIn('ombrage à recalculer : ouvrez l’étape panneaux et enregistrez', motif.lower())
                self.assertIn('« PAN-A »', motif)
                self.assertIn('%d valeurs pour 12 panneaux' % len(valeurs), motif)
                omissions = agregation_production(bloc, contexte['affectation'])['omissions']
                self.assertFalse([o for o in omissions if 'absent' in o])

    def _range(self, *autres):
        absents = [('PAN-A#%d' % n, 'PAN-A') for n in range(10)]
        return {'avertissements': [agregation_electrique._phrase_absents_de_la_simulation(absents), *autres]}

    def test_p95_12_un_resultat_range_avec_des_panneaux_absents_est_a_relancer(self):
        # Rangé avant le correctif, servi « à jour » alors que la note disait 10 panneaux absents.
        layout = pose_de([0.9, 0.8])['ombrage']['layout']
        with mock.patch(GARDE, return_value=False):
            motif = simulation.motif_resultat_a_relancer(self._range(), layout)
            self.assertIn('« PAN-A »', motif)
            self.assertTrue(motif.startswith('simulation périmée : '))
            # Un calcul d'aujourd'hui dit « Ombrage à recalculer » : jamais redemandé en boucle.
            refait = self._range(ombrage_chaines.motifs_acces_perime(layout)[0])
            self.assertEqual(agregation_electrique.motif_absents_a_relancer(refait, layout), '')
            # Table à la bonne taille, ou aucun absent : cette cause ne joue pas.
            a_jour = pose_de([0.9] * 12)['ombrage']['layout']
            self.assertEqual(agregation_electrique.motif_absents_a_relancer(self._range(), a_jour), '')
            for sain in (None, {}, {'avertissements': None}, {'avertissements': ['Autre phrase.']}):
                self.assertEqual(agregation_electrique.motif_absents_a_relancer(sain, layout), '')
        # Le client a reçu ce chiffre : le résultat est gardé.
        with mock.patch(GARDE, return_value=True):
            self.assertEqual(agregation_electrique.motif_absents_a_relancer(self._range(), layout, object()), '')

    def test_p95_12_une_simulation_partielle_n_est_jamais_dite_a_jour(self):
        from apps.calepinage.services import pret_a_envoyer

        porteur = mock.Mock(resultat={'simulation': {'hash_entree': 'a' * 64}, 'hash_entree': 'a' * 64})
        un_seul = {'avertissements': [
            agregation_electrique._phrase_absents_de_la_simulation([('PAN-A#1', 'PAN-A')])]}
        for servi, etat, dit in ((self._range(), 'a_regler', 'Partielle'), (un_seul, 'a_regler', 'Partielle'),
                                 ({'avertissements': []}, 'ok', 'À jour')):
            with mock.patch.object(pret_a_envoyer, '_resultat', return_value=servi), \
                    mock.patch('apps.calepinage.services.comparaison._hash_de_simulation', return_value='a' * 64), \
                    mock.patch('apps.calepinage.services.comparaison.simulation_perimee_du_calepinage',
                               return_value=False):
                controle = pret_a_envoyer._simulation(porteur)
            self.assertEqual((controle['etat'], controle['valeur_texte']), (etat, dit))
            if etat != 'ok':
                self.assertEqual(controle['cause'], servi['avertissements'][0])

    def test_lot69_sortie_precoce_dit_aussi_ombrage_a_recalculer(self):
        # Sans plan (ou sans météo), le calcul s'arrête tôt : la table périmée est dite quand même.
        contexte = dict(pose_de([0.9, 0.8]), plans=[])
        bloc = simulation_modules.production_module_par_module(contexte)
        self.assertEqual(bloc['entree']['pans_acces_perime'], ['PAN-A'])
        self.assertIn('Ombrage à recalculer', bloc['entree']['motif_acces_perime'])
        a_jour = simulation_modules.production_module_par_module(dict(pose_de([0.9] * 12), plans=[]))
        self.assertEqual((a_jour['entree']['pans_acces_perime'], a_jour['entree']['motif_acces_perime']), ([], ''))

    def test_une_table_a_jour_ne_change_rien(self):
        """Non-régression : 12 valeurs pour 12 panneaux, les chiffres relevés
        AVANT le correctif (sonde du lot 69) — à l'identique."""
        contexte = pose_de([0.9] * 12)
        bloc = simulation_modules.production_module_par_module(contexte)
        self.assertEqual(bloc['total'], {'modules': 12, 'kwc': 6.0, 'p50_kwh': 5.52})
        self.assertEqual([(c['chaine'], c['modules'], c['p50_kwh']) for c in bloc['par_chaine']],
                         [(1, 6, 2.76), (2, 6, 2.76)])
        self.assertEqual(bloc['entree']['modules_sans_acces'], [])
        self.assertEqual(bloc['entree']['pans_acces_perime'], [])
        self.assertEqual(bloc['entree']['motif_acces_perime'], '')
        self.assertEqual(ombrage_chaines.acces_par_module(contexte['ombrage']['layout'])['PAN-A'],
                         [0.9] * 12)
        self.assertEqual(agregation_production(bloc, contexte['affectation'])['omissions'], [])


class PureteEtDeterminisme(SimpleTestCase):
    """Le contexte ne bouge pas, et deux passages rendent le même document.

    ``appliquer_chaine`` ÉCRIT dans le contexte qu'elle reçoit — accès météo
    partagé, ``meteo.appels_pvgis``, ``meteo.heure`` après le recalage
    horaire, verdict ``croisement_horaire`` (CALX59/153/155). Ce pilote ne
    lui donne donc que des COPIES DE TRAVAIL, et ces tests le prouvent des
    deux côtés : rien ne fuit vers l'appelant, et la chaîne a bien écrit.
    """

    def test_le_contexte_recu_nest_pas_modifie(self):
        contexte = contexte_de([('PAN-A', [1.0, 0.5])])
        avant = copy.deepcopy({cle: valeur for cle, valeur
                               in contexte.items()
                               if cle != 'obtenir_serie'})
        simulation_modules.production_module_par_module(contexte)
        apres = {cle: valeur for cle, valeur in contexte.items()
                 if cle != 'obtenir_serie'}
        self.assertEqual(avant, apres)
        self.assertNotIn('plan', contexte)
        self.assertNotIn(chaine_pertes.CLE_METEO_PARTAGEE, contexte)
        self.assertNotIn(chaine_pertes.CLE_CROISEMENT_HORAIRE, contexte)
        self.assertNotIn('heure', contexte['meteo'])
        self.assertNotIn('appels_pvgis', contexte['meteo'])

    def test_ce_que_la_chaine_a_pose_est_republie(self):
        """La copie isole, elle n'escamote pas : le verdict ressort."""
        bloc = simulation_modules.production_module_par_module(
            contexte_de([('PAN-A', [1.0, 0.5])]))
        self.assertIsNotNone(bloc['entree']['croisement_horaire'])
        self.assertIsNotNone(bloc['entree']['meteo_heure'])
        self.assertIn('possible', bloc['entree']['croisement_horaire'])

    def test_deux_passages_rendent_le_meme_document(self):
        pans = [('PAN-A', [1.0] * 3 + [0.3]), ('PAN-B', [0.8, 0.8])]
        premier = simulation_modules.production_module_par_module(
            contexte_de(pans))
        second = simulation_modules.production_module_par_module(
            contexte_de(pans))
        self.assertEqual(premier['par_module'], second['par_module'])
        self.assertEqual(premier['total'], second['total'])

    def test_la_serie_du_pan_nest_pas_modifiee(self):
        fournisseur = Fournisseur()
        simulation_modules.production_module_par_module(
            contexte_de([('PAN-A', [1.0, 0.4])], fournisseur=fournisseur))
        self.assertEqual(
            [point['p_w'] for point in fournisseur.serie['points']],
            [4000.0, 2000.0])


# ═══════════════════════════════════════════════════════════════════════════
# LOT 59 — accélérer SANS changer un seul chiffre (toit à cheminée)
# ═══════════════════════════════════════════════════════════════════════════

def toit_a_cheminee(nombre, *, obstacle=True):
    """UN pan de ``nombre`` modules (8 par rangée) au pied d'une cheminée.

    Chaque module a un accès solaire DISTINCT (décroissance exponentielle
    avec la distance à la cheminée, décentrée) : le pire cas de la simulation
    module par module — une passe de chaîne par module. Le reste est le cas
    d'essai CALX389 (météo figée, réglages et postes de TEST).
    ``obstacle=False`` : le même pan SANS cheminée, tous les modules à 1,0.
    """
    acces = [round(1.0 - 0.18 * math.exp(
        -math.hypot(rang % 8 - 3.3, rang // 8 + 1.0) / 2.5), 6)
        if obstacle else 1.0 for rang in range(nombre)]
    document = budget.document(1)
    document['zones'][0]['geometry'].update(
        count=nombre, solarAccess={'values': acces, 'method': dict(METHODE)})
    if obstacle:
        document['zones'][0]['obstacles'] = [
            {'id': 'cheminee', 'kind': 'chimney', 'heightM': 1.2,
             'lengthM': 0.6, 'widthM': 0.6}]
    return document


def simuler_toit(nombre, *, comme_avant=False, obstacle=True,
                 chaine_entiere=False):
    """Les ``blocs`` de la simulation complète (sans ``duree_s``, mesurée).

    ``comme_avant`` rejoue le contrôle d'étape omise d'AVANT le lot 59 :
    ``_executer`` ne reçoit pas l'énergie déjà lue et la relit.
    ``chaine_entiere`` rejoue la simulation module par module d'AVANT la
    mémoire du préfixe : une chaîne ENTIÈRE par groupe de modules.
    """
    reelle = chaine_pertes._executer

    def sans_energie_connue(nom, serie, contexte, energie=None):
        return reelle(nom, serie, contexte)

    executer = sans_energie_connue if comme_avant else reelle
    par_module = (functools.partial(
        simulation_modules.production_module_par_module,
        chaine=chaine_pertes.appliquer_chaine) if chaine_entiere
        else simulation_modules.production_module_par_module)
    with mock.patch.object(chaine_pertes, '_executer', executer), \
            mock.patch.object(simulation, 'production_module_par_module',
                              par_module):
        rendu = simulation.simuler_calepinage(
            budget.CalepinageEssai(toit_a_cheminee(nombre, obstacle=obstacle)),
            client=budget.ClientFixture(), materiel=budget.MATERIEL,
            reglages=budget.REGLAGES, enregistrer=False,
            maintenant=budget.MAINTENANT)
    blocs = rendu['blocs']
    blocs['simulation'].pop('duree_s', None)
    return blocs


def somme_horaire_d_avant(sorties, poids):
    """L'agrégation d'AVANT le lot 59 (``_serie_agregee`` qui gardait toutes
    les séries), réduite au cas aligné : la référence de l'égalité."""
    colonne = etapes.colonne_energie(sorties[0])
    cumul = [0.0] * len(sorties[0]['points'])
    for sortie, nombre in zip(sorties, poids):
        for rang, point in enumerate(sortie['points']):
            valeur = point.get(colonne)
            if valeur is not None:
                cumul[rang] += valeur * nombre
    return cumul


class Lot59MemesChiffresPlusVite(SimpleTestCase):
    """Les accélérations du lot 59 ne changent AUCUN chiffre publié.

    Les valeurs FIGÉES ont été relevées sur le code d'AVANT le lot 59 (tête
    ``db9e8c1a65`` de ``lot59/simulation-rapide``), avec ce même harnais.
    Relevées dans l'image de production (Python 3.11, pvlib 0.16.1) : un autre
    environnement peut donner un autre total.
    """

    #: ``(total, mensuel, par pan, perte d'accès solaire, Σ par module,
    #: modules distincts)`` relevés AVANT, par ``(modules, obstacle)``.
    FIGEES = {
        (8, True): (292.0, [21.3, 24.2, 13.4, 25.5, 20.4, 34.3, 32.6, 32.9,
                            29.0, 21.5, 18.4, 18.5], [292.0], [20.041],
                    304.126, 8),
        (64, True): (1125.5, [83.0, 87.1, 74.8, 101.4, 95.1, 114.1, 110.6,
                              107.5, 101.1, 86.6, 83.8, 80.4], [1125.5],
                     [66.971], 2502.461, 62),
        (200, True): (1272.8, [94.9, 96.5, 103.8, 113.7, 108.7, 125.4, 123.6,
                               117.2, 109.8, 102.4, 89.0, 87.8], [1272.8],
                      [70.529], 7923.028, 109),
        (64, False): (1127.6, [83.1, 87.2, 74.9, 101.5, 95.3, 114.4, 110.7,
                               107.7, 101.3, 86.7, 84.1, 80.7], [1127.6],
                      [0.0], 2552.064, 1),
    }
    #: L'empreinte (SHA-256) des chiffres servis au bit près — chaque
    #: ``p50_kwh`` par module et chaque ligne de la cascade du pan — relevée
    #: sur le code d'AVANT la mémoire du préfixe (tête ``d3699349c5``), avec la
    #: base de fuseaux du paquet ``tzdata`` (``PYTHONTZPATH`` vide, comme
    #: l'image de production).
    EMPREINTES = {
        (8, True): 'c9c6fc12f1e5526a5390e77246b75e89'
                   '3518be3adfe5f862e6a79b502f13c763',
        (64, True): 'cac83765579b6d0cce162ea726d84ec9'
                    '02e1b1903380d872efa8ae21d3fa8595',
        (200, True): '59160e0bceba831a72d2a29268aba3dc'
                     '91aa612d2f2dccaf41cb187ed8f84a19',
        (64, False): 'eff953b40a67c8607ca4a1b51dd7f8d3'
                     '07acbd2b7f96f25da0c0132327a7d275',
    }

    def chiffres(self, blocs):
        production = blocs['production']
        etapes_pan = blocs['ombrage']['par_pan'][0]['cascade']['etapes']
        par_module = [ligne['p50_kwh'] for ligne in production['par_module']]
        servis = repr((par_module, [
            (etape['etape'], etape['kwh_avant'], etape['kwh_apres'],
             etape['perte_kwh'], etape['perte_pct']) for etape in etapes_pan],
            production['total'], production['mensuel'], production['par_pan']))
        return (
            production['total']['p50_kwh'],
            [mois['p50_kwh'] for mois in production['mensuel']],
            [pan['p50_kwh'] for pan in production['par_pan']],
            [etape['perte_kwh'] for etape in etapes_pan
             if etape['etape'] == 'acces_module'],
            round(sum(par_module), 3), len(set(par_module)),
        ), hashlib.sha256(servis.encode('utf-8')).hexdigest()

    #: L'empreinte des énergies BRUTES (``float.hex``, avant tout arrondi)
    #: lues par ``etapes.energie_kwh`` : l'ensemble des valeurs distinctes,
    #: qui ne dépend pas du nombre de lectures. Un chiffre arrondi peut
    #: masquer une somme réordonnée (``np.sum``) ; cette empreinte, non.
    #: Relevée sur le code d'avant (``d3699349c5``), dans le même environnement.
    ENERGIES_BRUTES = {
        (8, True): 'e535d1d44c53bf680aed51778b0b45c1'
                   '7ae1730f60641ee00913c6a07b9eee56',
        (64, True): '6a88ec0438d76dd4418c21428ca422e7'
                    '8039a4c71590c5c3934374920918d3a9',
        (200, True): '85db32852978fbc9b7da1bb6098ee041'
                     '732704ce097e52ccc119eb5c65ba5e35',
        (64, False): '7a5ab5b4177709b3e62d30446874ea3b'
                     '2ad64bf6c04a0ba69017a6aa9f824f58',
    }

    def simuler_et_lire(self, nombre, obstacle):
        lues = set()
        reelle = etapes.energie_kwh

        def lire(serie):
            energie = reelle(serie)
            if energie is not None:
                lues.add(energie.hex())
            return energie

        lecture = mock.patch.object(etapes, 'energie_kwh', side_effect=lire)
        lecture.start()
        self.addCleanup(lecture.stop)
        try:
            blocs = simuler_toit(nombre, obstacle=obstacle)
        finally:
            lecture.stop()
        empreinte = hashlib.sha256('\n'.join(sorted(lues)).encode('ascii'))
        return blocs, empreinte.hexdigest()

    def test_toit_a_cheminee_memes_chiffres_qu_avant(self):
        for nombre, obstacle in self.FIGEES:
            with self.subTest(modules=nombre, obstacle=obstacle):
                blocs, brutes = self.simuler_et_lire(nombre, obstacle)
                self.assertEqual(brutes,
                                 self.ENERGIES_BRUTES[nombre, obstacle])
                self.assertEqual(blocs, simuler_toit(
                    nombre, obstacle=obstacle, chaine_entiere=True))
                self.assertEqual(self.chiffres(blocs), (
                    self.FIGEES[nombre, obstacle],
                    self.EMPREINTES[nombre, obstacle]))

    def test_le_toit_d_avant_le_lot_59_rend_les_memes_blocs(self):
        blocs = simuler_toit(8)
        self.assertEqual(blocs, simuler_toit(8, comme_avant=True))

    def test_le_prefixe_n_est_calcule_qu_une_fois_par_pan(self):
        """Les étapes AVANT l'accès solaire du module (mise en place,
        horizon, ombrage proche) ne dépendent pas du module : UNE passe par
        pan, quel que soit le nombre de groupes de modules."""
        reindexer = mock.patch.object(
            chaine_pertes, '_reindexer_sur_l_heure_du_site',
            wraps=chaine_pertes._reindexer_sur_l_heure_du_site)
        compte = reindexer.start()
        self.addCleanup(reindexer.stop)
        acces = [round(1.0 - 0.18 * math.exp(-rang / 2.5), 6)
                 for rang in range(8)] + [1.0, 1.0]
        contexte = contexte_de([('PAN-A', acces), ('PAN-B', acces[:4])])
        bloc = simulation_modules.production_module_par_module(contexte)
        self.assertEqual(bloc['entree']['chaines_executees'], 9 + 4)
        self.assertEqual(compte.call_count, 2)
        compte.reset_mock()
        self.assertEqual(bloc, simulation_modules.production_module_par_module(
            contexte, chaine=appliquer_chaine))
        self.assertEqual(compte.call_count, 13)

    def test_une_etape_omise_ne_relit_pas_la_serie_inchangee(self):
        """Une étape omise rend la MÊME série : son énergie est celle déjà
        lue (précédent du lot 21), sans nouvelle lecture des 8 760 heures."""
        serie = {'pas_minutes': 60, 'colonne_energie': 'p_w',
                 'points': [dict(point) for point in SERIE['points']]}
        kwh = chaine_pertes._arrondi(etapes.energie_kwh(serie))
        etat = {'courante': serie, 'premiere': kwh, 'dernier_connu': kwh,
                'kwh_apres': kwh, 'publiees': [], 'appliquees': 0}
        lecture = mock.patch.object(etapes, 'energie_kwh',
                                    wraps=etapes.energie_kwh)
        compte = lecture.start()
        self.addCleanup(lecture.stop)
        chaine_reprise.executer_etapes(['neige'], etat, {},
                                       {'neige': 'Pas de neige saisie.'})
        self.assertEqual(compte.call_count, 0)
        self.assertIs(etat['courante'], serie)
        self.assertEqual(etat['publiees'][0]['kwh_avant'], kwh)

    def test_l_energie_deja_lue_n_est_pas_relue(self):
        """Le contrôle d'une étape omise ne relit plus la série d'entrée."""
        lectures = {}
        reelle = etapes.energie_kwh
        for comme_avant in (True, False):
            compte = []

            def lire(serie, compte=compte):
                compte.append(1)
                return reelle(serie)

            with mock.patch.object(etapes, 'energie_kwh', lire):
                simuler_toit(8, comme_avant=comme_avant)
            lectures[comme_avant] = len(compte)
        self.assertLess(lectures[False], lectures[True])

    def test_somme_horaire_identique_a_l_ancienne(self):
        """``serie_agregee`` : chaque heure égale, au bit près, à la somme
        d'avant — alors que seules les énergies des modules sont gardées."""
        serie = {'pas_minutes': 60, 'colonne_energie': 'p_w', 'points': [
            dict(SERIE['points'][rang % 2], heure=rang % 24, jour=1 + rang // 24,
                 p_w=4000.0 * abs(math.sin(rang / 7.0)) + rang / 3.0)
            for rang in range(72)]}
        acces = [round(1.0 - 0.18 * math.exp(-rang / 2.5), 6)
                 for rang in range(8)] + [1.0, 1.0]
        sorties = []

        def chaine(part, travail):
            sortie, cascade = appliquer_chaine(part, travail)
            sorties.append(sortie)
            return sortie, cascade

        bloc = simulation_modules.production_module_par_module(
            contexte_de([('PAN-A', acces)], fournisseur=Fournisseur(serie)),
            chaine=chaine)
        poids = [acces.count(valeur) for valeur in dict.fromkeys(acces)]
        self.assertEqual(len(sorties), len(poids))
        self.assertEqual(
            [point['p_w'] for point in bloc['serie_agregee']['points']],
            somme_horaire_d_avant(sorties, poids))
        self.assertEqual(bloc['entree']['motif_serie_agregee'], '')

    # ── Lot 61 — la reprise en COLONNES, contre le point par point ──────────

    def lire_en_ordre(self, nombre, obstacle, *, colonnes):
        """``(blocs, énergies brutes dans l'ordre de lecture, séquences en
        colonnes créées)`` — ``colonnes=True`` : le calcul de PRODUCTION, tel
        que réglé ; ``colonnes=False`` : la RÉFÉRENCE point par point."""
        lues = []
        creees = []
        reelle = etapes.energie_kwh
        reel_init = chaine_colonnes.PointsColonnes.__init__

        def lire(serie):
            energie = reelle(serie)
            lues.append(None if energie is None else energie.hex())
            return energie

        def creer(sequence, *args, **kwargs):
            creees.append(1)
            reel_init(sequence, *args, **kwargs)

        rustines = []
        a_rapiecer = [(etapes, 'energie_kwh', lire),
                      (chaine_colonnes.PointsColonnes, '__init__', creer)]
        reprendre = chaine_reprise.reprendre

        def reprendre_et_relever(*args, **kwargs):
            # Chaque série REPRISE, point par point, clés dans l'ordre et
            # flottants au bit près (``repr``) — matérialisée si en colonnes.
            serie, cascade = reprendre(*args, **kwargs)
            points = chaine_colonnes.en_liste(serie.get('points'))
            lues.append(('serie', hashlib.sha256(repr(
                [list(point.items()) for point in points]).encode()).hexdigest()))
            return serie, cascade

        a_rapiecer.append((chaine_reprise, 'reprendre', reprendre_et_relever))
        for module, nom in self.CUMULS_BRUTS:
            a_rapiecer.append((module, nom, self.relever(
                getattr(module, nom), lues, nom)))
        if not colonnes:
            a_rapiecer.append(
                (simulation_modules, 'REPRISE_EN_COLONNES', False))
        for cible, nom, valeur in a_rapiecer:
            rustine = mock.patch.object(cible, nom, valeur)
            rustine.start()
            self.addCleanup(rustine.stop)
            rustines.append(rustine)
        try:
            blocs = simuler_toit(nombre, obstacle=obstacle)
        finally:
            for rustine in rustines:
                rustine.stop()
        return blocs, lues, len(creees)

    #: Les cumuls INTERMÉDIAIRES (avant arrondi) relevés en ``float.hex`` à
    #: côté des énergies : une somme réordonnée y change un bit qu'aucun
    #: chiffre arrondi ne montrerait. Colonnes et référence, au même rang.
    CUMULS_BRUTS = (
        (thermique_modele, 'cumuls_point_par_point'),
        (etapes_thermique, '_cumuls_en_colonnes'),
    )

    @staticmethod
    def relever(reelle, lues, nom):
        def releve(*args, **kwargs):
            rendu = reelle(*args, **kwargs)
            lues.append(('cumuls', tuple(
                valeur.hex() if isinstance(valeur, float) else valeur
                for valeur in rendu)))
            return rendu
        return releve

    #: Les calculs en colonnes que le toit à cheminée DOIT traverser.
    ETAPES_EN_COLONNES = (
        (etapes_thermique, '_appliquer_en_colonnes'),
        (etapes_salissure, '_appliquer_en_colonnes'),
    )

    def test_les_colonnes_rendent_les_chiffres_du_point_par_point(self):
        """Chaque énergie BRUTE lue (``float.hex``, dans l'ordre de lecture)
        et chaque bloc publié : identiques en colonnes et point par point —
        et la référence ne passe JAMAIS par les colonnes."""
        for nombre, obstacle in self.FIGEES:
            with self.subTest(modules=nombre, obstacle=obstacle):
                passages = {}
                for module, nom in self.ETAPES_EN_COLONNES:
                    espion = mock.patch.object(
                        module, nom, wraps=getattr(module, nom))
                    passages[nom] = espion.start()
                    self.addCleanup(espion.stop)
                blocs, lues, creees = self.lire_en_ordre(
                    nombre, obstacle, colonnes=True)
                for nom, espion in list(passages.items()):
                    passages[nom] = espion.call_count
                mock.patch.stopall()
                ref_blocs, ref_lues, ref_creees = self.lire_en_ordre(
                    nombre, obstacle, colonnes=False)
                self.assertGreater(creees, 0)
                self.assertEqual(ref_creees, 0)
                for etape, nombre_d_appels in passages.items():
                    # Chaque étape en colonnes a VRAIMENT calculé en colonnes.
                    self.assertGreater(nombre_d_appels, 0, etape)
                self.assertEqual(lues, ref_lues)
                self.assertEqual(blocs, ref_blocs)
                self.assertEqual(self.chiffres(blocs), (
                    self.FIGEES[nombre, obstacle],
                    self.EMPREINTES[nombre, obstacle]))

    def test_la_somme_en_colonnes_est_la_boucle_d_avant(self):
        """``energie_kwh`` en colonnes : la boucle ``total += valeur`` au bit
        près, zéros signés, ``None``, ``inf`` et ``nan`` compris ; une somme
        par paires (``np.sum``) en diffère sur ces mêmes valeurs."""
        tirage = random.Random(61)
        valeurs = [tirage.uniform(-1.0, 1.0) * 10.0 ** tirage.randint(-6, 6)
                   for _ in range(20000)]
        cas = {
            'tirage': valeurs,
            'trous': [None if rang % 7 == 0 else valeur
                      for rang, valeur in enumerate(valeurs)],
            'zeros_negatifs': [-0.0, -0.0, None, -0.0],
            'infini': [1.0, math.inf, 2.0],
            'nan': [1.0, math.nan, 2.0],
            'vide': [None, None],
        }
        for nom, colonne in cas.items():
            with self.subTest(cas=nom):
                points = [{'heure': rang, 'p_w': valeur}
                          for rang, valeur in enumerate(colonne)]
                serie = {'pas_minutes': 60, 'colonne_energie': 'p_w',
                         'points': points}
                en_colonnes = dict(serie, points=chaine_colonnes
                                   .PointsColonnes(points))
                self.assertEqual(etapes.energie_kwh(en_colonnes).hex(),
                                 etapes.energie_kwh(serie).hex())
        # Le garde-fou a des dents : sur ce tirage, la somme par paires de
        # ``np.sum`` ne tombe pas sur les bits de la boucle séquentielle.
        boucle = 0.0
        for valeur in valeurs:
            boucle += valeur
        self.assertNotEqual(float(np.sum(valeurs)).hex(), boucle.hex())

    def test_la_mise_a_l_echelle_en_colonnes_rend_les_memes_points(self):
        """Points matérialisés : mêmes dicts, mêmes clés dans le même ordre,
        mêmes bits — ``None`` et points sans la colonne laissés tels quels."""
        points = [{'heure': 0, 'p_w': 1234.5678}, {'heure': 1, 'p_w': None},
                  {'heure': 2}, {'heure': 3, 'p_w': -0.0, 'z': 1},
                  {'heure': 4, 'p_w': 0.1}]
        serie = {'pas_minutes': 60, 'colonne_energie': 'p_w',
                 'points': points}
        attendue = etapes.mettre_a_l_echelle(
            etapes.mettre_a_l_echelle(serie, 0.97), 1.0 / 3.0)
        with chaine_colonnes.actives():
            rendue = etapes.mettre_a_l_echelle(
                etapes.mettre_a_l_echelle(serie, 0.97), 1.0 / 3.0)
        self.assertIsInstance(rendue['points'], chaine_colonnes.PointsColonnes)
        self.assertEqual(etapes.energie_kwh(rendue).hex(),
                         etapes.energie_kwh(attendue).hex())
        liste = chaine_colonnes.en_liste(rendue['points'])
        self.assertEqual([list(point.items()) for point in liste],
                         [list(point.items()) for point in attendue['points']])
        self.assertEqual([repr(point.get('p_w')) for point in liste],
                         [repr(point.get('p_w')) for point in attendue['points']])
        self.assertIs(liste[1], points[1])
        # Une valeur EXOTIQUE (entier) : la colonne n'est pas mise en
        # colonnes, le point par point s'applique.
        exotique = dict(serie, points=[{'p_w': 3}, {'p_w': 1.5}])
        with chaine_colonnes.actives():
            rendue = etapes.mettre_a_l_echelle(exotique, 2.0)
        self.assertIsInstance(rendue['points'], list)
        self.assertEqual(rendue['points'], [{'p_w': 6.0}, {'p_w': 3.0}])

    def test_la_derate_thermique_en_colonnes_rend_les_memes_points(self):
        """Lot 61 — ``_appliquer_en_colonnes`` contre la référence heure par
        heure : températures arrondies par le ``round`` de Python (2.675 →
        2.67, pas 2.68 comme ``np.round``), énergies au bit près, trous."""
        tirage = random.Random(61)
        points = []
        for heure in range(400):
            point = {'heure': heure, 'p_w': tirage.uniform(0.0, 900.0),
                     'gi_w_m2': tirage.choice((0.0, tirage.uniform(0, 1100))),
                     'gh_w_m2': tirage.uniform(0.0, 1000.0),
                     # Des demis exacts au centième : là où les deux
                     # arrondis divergent.
                     't2m_c': tirage.choice((2.675, 1.005, 0.285, 1.115,
                                             tirage.uniform(-5.0, 45.0))),
                     'ws10m': tirage.choice((0.0, None,
                                             tirage.uniform(0.0, 12.0)))}
            if heure % 37 == 0:
                point['gi_w_m2'] = None
            if heure % 53 == 0:
                point['t2m_c'] = float('nan')
            if heure % 71 == 0:
                point['p_w'] = None
            points.append(point)
        serie = {'pas_minutes': 60, 'colonne_energie': 'p_w',
                 'points': points}
        for modele, parametres in (
                (etapes_thermique.MODELE_FAIMAN,
                 {'uc_w_m2k': 25.0, 'uv_w_m3sk': 6.84}),
                (etapes_thermique.MODELE_NOCT, {'noct_c': 45.0})):
            mesure = {'modele': modele, 'parametres': dict(
                parametres, temp_coeff_pmax_pct_c=-0.35)}
            attendue, sans = etapes_thermique._appliquer_heure_par_heure(
                serie, points, mesure)
            sequence = chaine_colonnes.en_colonnes(points)
            temperatures = etapes_thermique._temperatures_en_colonnes(
                sequence, modele, mesure['parametres'])
            rendue, sans_colonnes = etapes_thermique._appliquer_en_colonnes(
                serie, sequence, temperatures, mesure)
            self.assertEqual(sans_colonnes, sans)
            liste = chaine_colonnes.en_liste(rendue['points'])
            self.assertEqual(
                [repr(list(point.items())) for point in liste],
                [repr(list(point.items())) for point in attendue['points']])

    def test_les_colonnes_du_prefixe_sont_lues_une_fois_par_pan(self):
        """Lot 61 — dans un même ``partage`` (un pan), la même liste de base
        n'est lue qu'une fois ; une autre liste, ou pas de partage, relit."""
        points = [{'p_w': 1.5}, {'p_w': 2.25}]
        autres = [dict(point) for point in points]
        lire = chaine_colonnes._lire_colonne
        espion = mock.patch.object(chaine_colonnes, '_lire_colonne',
                                   side_effect=lire)
        compte = espion.start()
        self.addCleanup(espion.stop)
        partage = {}
        chaine_colonnes.partager(partage, points)
        for _groupe in range(3):
            with chaine_colonnes.actives(partage):
                rendue = chaine_colonnes.mettre_a_l_echelle(points, 'p_w', 0.5)
        self.assertEqual(compte.call_count, 1)
        self.assertEqual(rendue[1]['p_w'], 1.125)
        with chaine_colonnes.actives(partage):
            chaine_colonnes.mettre_a_l_echelle(autres, 'p_w', 0.5)
        self.assertEqual(compte.call_count, 2)
        # Une liste non inscrite (intermédiaire d'un groupe) n'est JAMAIS
        # retenue par le partage : la mémoire d'un pan reste bornée.
        with chaine_colonnes.actives(partage):
            chaine_colonnes.mettre_a_l_echelle(autres, 'p_w', 0.5)
        self.assertEqual(compte.call_count, 3)
        self.assertEqual(list(partage), [id(points)])
        with chaine_colonnes.actives():
            chaine_colonnes.mettre_a_l_echelle(points, 'p_w', 0.5)
        self.assertEqual(compte.call_count, 4)
        self.assertEqual(points, [{'p_w': 1.5}, {'p_w': 2.25}])

    def test_la_salissure_en_colonnes_rend_les_memes_points(self):
        """Lot 61 — le facteur du mois en colonnes contre la référence heure
        par heure ; un mois illisible repasse par la référence."""
        tirage = random.Random(61)
        points = []
        for heure in range(500):
            point = {'heure': heure, 'mois': heure % 12 + 1,
                     'p_w': tirage.choice((None, -0.0, float('inf'),
                                           tirage.uniform(0, 900))),
                     'gi_w_m2': tirage.uniform(0, 1100)}
            if heure % 7:
                point['gb_i_w_m2'] = tirage.uniform(0, 800)
            points.append(point)
        serie = {'pas_minutes': 60, 'colonne_energie': 'p_w',
                 'points': points}
        valeurs = [tirage.uniform(0.0, 9.0) for _mois in range(12)]
        attendue = etapes_salissure._appliquer_par_mois(serie, valeurs)
        with chaine_colonnes.actives():
            rendue = etapes_salissure._appliquer_en_colonnes(
                dict(serie, points=chaine_colonnes.en_colonnes(points)),
                valeurs)
        self.assertIsInstance(rendue['points'], chaine_colonnes.PointsColonnes)
        self.assertEqual(rendue['points'].premier(), attendue['points'][0])
        self.assertEqual(
            [repr(list(point.items())) for point in rendue['points']],
            [repr(list(point.items())) for point in attendue['points']])
        for mois in ('3', 13, True):
            illisible = [dict(points[0], mois=mois)] + points[1:]
            self.assertIsNone(etapes_salissure._appliquer_en_colonnes(
                dict(serie, points=illisible), valeurs))
