"""LOT22 — un bloc omis nomme le champ à renseigner comme l'écran, jamais par sa clé."""
from __future__ import annotations

import re
import unittest

from apps.calepinage.services.etapes.champs_nommes import (a_renseigner,
                                                           avec_champ,
                                                           nom_du_champ)
from apps.calepinage.services.groupe_appoint import LIBELLES as LIBELLES_GROUPE
from apps.calepinage.services.hors_reseau import LIBELLES_SEUILS


class ChampsNommesTest(unittest.TestCase):

    def test_les_seuils_et_le_groupe_prennent_les_libelles_du_serveur(self):
        for cle, libelle in LIBELLES_SEUILS.items():
            self.assertEqual(nom_du_champ(f'seuils.{cle}'), libelle)
            self.assertEqual(nom_du_champ(f'hors_reseau.seuils.{cle}'), libelle)
        for cle, libelle in LIBELLES_GROUPE.items():
            self.assertEqual(nom_du_champ(f'hors_reseau.groupe.{cle}'), libelle)

    def test_les_champs_de_l_ecran_batterie(self):
        self.assertEqual(nom_du_champ('batterie.reserve_backup_kwh'), 'Réserve de secours')
        self.assertEqual(nom_du_champ('batterie.strategie'), 'Stratégie')
        self.assertEqual(nom_du_champ('hors_reseau.jours_autonomie'), 'Jours d’autonomie')
        self.assertEqual(nom_du_champ('batterie.appareils[1].quantite'), 'Quantité de l’appareil 2')
        self.assertEqual(nom_du_champ('batterie.fenetres.charge[0]'), 'La 1re fenêtre de charge')
        self.assertEqual(nom_du_champ('parametres.tou_heures'), 'Tranche de chaque heure')

    def test_un_champ_sans_nom_d_ecran_n_est_jamais_cite_par_sa_cle(self):
        for chemin in ('serie.colonne_energie', 'seuils', 'production', 'batterie.groupes', ''):
            self.assertEqual(nom_du_champ(chemin), '', chemin)
            self.assertEqual(a_renseigner(chemin), '', chemin)
            self.assertEqual(avec_champ(' Motif. ', chemin), 'Motif.', chemin)

    def test_le_motif_suivi_du_nom_ne_porte_ni_cle_ni_chemin(self):
        texte = avec_champ('Un motif.', 'seuils.veille_pct')
        self.assertEqual(texte, f'Un motif. À renseigner : {LIBELLES_SEUILS["veille_pct"]}.')
        self.assertNotIn('Champ manquant', texte)
        self.assertIsNone(re.search(r'[a-z]+_[a-z_]+|\w+\.\w+', texte.replace('Un motif.', '')))
