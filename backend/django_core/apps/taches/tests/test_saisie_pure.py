"""TCH38-TCH40 — analyseur de saisie rapide : la table de test de reference/regles.md §1.11
(86 phrases : A1-A39, E1-E16, pièges P1-P25, captures C1-C6). `analyser` doit rendre
EXACTEMENT les champs listés (vide = nul, 0 ou absent) ; unittest pur, sans base ni horloge.

Repère §0 : mardi 17/11/2026 10:00 ; projets Polydesign (id 3, actif) et Maison (id 5,
actif, étape Achats id 8) ; aucun férié, aucune étiquette existante.
"""
import unittest
import unicodedata
from datetime import date, datetime, time
from pathlib import Path

from apps.taches.saisie.analyseur import analyser, classer_capture
from apps.taches.saisie.collage import decouper_collage, erreurs_limites
from apps.taches.saisie.grammaire import ProjetConnu
from apps.taches.saisie.plan import decouper_plan, erreurs_limites_plan

MARDI = (date(2026, 11, 17), time(10, 0))
PROJETS = (ProjetConnu(3, 'Polydesign', 'actif', 1), ProjetConnu(5, 'Maison', 'actif', 2))
SECTIONS = ((5, 8, 'Achats'),)


def j(jour, mois=11, annee=2026):
    return f'{annee}-{mois:02d}-{jour:02d}'


def rec(frequence, n=1, masque='0000000', jour_du_mois=None, rang=None,
        mode='calendrier'):
    return {'frequence': frequence, 'intervalle': n, 'jours_semaine': masque,
            'jour_du_mois': jour_du_mois, 'rang_dans_mois': rang, 'mode': mode,
            'date_debut': '2026-11-17'}


# (identifiant, saisie, titre attendu, champs attendus hors priorite 0, alertes, repère, porte,
# `dans` de la capture). Repère par défaut : MARDI. Porte par défaut : rapide.
LIGNES = [
    ('A1', 'Appeler Karim demain', 'Appeler Karim', {'jour_prevu': j(18)}),
    ('A2', 'Call Karim tomorrow', 'Call Karim', {'jour_prevu': j(18)}),
    ('A3', 'Envoyer le devis lundi #Polydesign', 'Envoyer le devis',
     {'jour_prevu': j(23), 'projet_id': 3}),
    ('A4', 'Relancer banque lundi prochain', 'Relancer banque', {'jour_prevu': j(23)}),
    ('A5', 'Send invoice next monday', 'Send invoice', {'jour_prevu': j(23)}),
    ('A6', 'Payer CNSS dans 3 jours', 'Payer CNSS', {'jour_prevu': j(20)}),
    ('A7', 'Review contract in 3 days', 'Review contract', {'jour_prevu': j(20)}),
    ('A8', 'Réunion fournisseur 25/11 à 15h', 'Réunion fournisseur',
     {'jour_prevu': j(25), 'heure_debut': '15:00', 'moment': 'apres_midi'}),
    ('A9', 'Rapport TVA fin de mois !!!', 'Rapport TVA',
     {'jour_prevu': j(30), 'priorite': 3}),
    ('A10', 'Rapport TVA pour fin de mois', 'Rapport TVA', {'echeance': j(30)}),
    ('A11', 'Préparer offre ce soir', 'Préparer offre',
     {'jour_prevu': j(17), 'moment': 'soir'}),
    ('A12', 'Lire contrat demain matin', 'Lire contrat',
     {'jour_prevu': j(18), 'moment': 'matin'}),
    ('A13', 'Call supplier at 3pm', 'Call supplier',
     {'jour_prevu': j(17), 'heure_debut': '15:00', 'moment': 'apres_midi'}),
    ('A14', 'Point équipe 9h', 'Point équipe',
     {'jour_prevu': j(18), 'heure_debut': '09:00', 'moment': 'matin'}, ('heure_passee',)),
    ('A15', 'Écrire article 2h', 'Écrire article', {'estimation_minutes': 120}),
    ('A16', 'Trier emails 30 min', 'Trier emails', {'estimation_minutes': 30}),
    ('A17', 'Prepare slides for 2h', 'Prepare slides', {'estimation_minutes': 120}),
    ('A18', 'Dossier subvention pour vendredi', 'Dossier subvention', {'echeance': j(20)}),
    ('A19', 'Finish report due friday 15:00', 'Finish report',
     {'echeance': j(20), 'echeance_heure': '15:00'}),
    ('A20', 'Préparer visite jeudi pour vendredi', 'Préparer visite',
     {'jour_prevu': j(19), 'echeance': j(20)}),
    ('A21', 'Arroser plantes tous les 2 jours', 'Arroser plantes',
     {'jour_prevu': j(17), 'recurrence': rec('quotidien', 2)}),
    ('A22', 'Rapport hebdo chaque lundi #Polydesign', 'Rapport hebdo',
     {'jour_prevu': j(23), 'projet_id': 3, 'recurrence': rec('hebdo', 1, '1000000')}),
    ('A23', 'Check bank every weekday', 'Check bank',
     {'jour_prevu': j(17), 'recurrence': rec('jours_ouvres')}),
    ('A24', 'Payer loyer chaque mois le 5', 'Payer loyer',
     {'jour_prevu': j(5, 12), 'recurrence': rec('mensuel', 1, jour_du_mois=5)}),
    ('A25', 'Changer filtre tous les 3 mois après fait', 'Changer filtre',
     {'jour_prevu': j(17), 'recurrence': rec('mensuel', 3, mode='apres_fait')}),
    ('A26', 'Water plants every! 3 days', 'Water plants',
     {'jour_prevu': j(17), 'recurrence': rec('quotidien', 3, mode='apres_fait')}),
    ('A27', 'Acheter câbles #Maison /Achats %magasin', 'Acheter câbles',
     {'projet_id': 5, 'section_id': 8, 'etiquettes': [{'nom': 'magasin'}]}),
    ('A28', 'Maquette #SiteWeb !!', 'Maquette',
     {'nouveau_projet': {'nom': 'SiteWeb', 'priorite': 2}, 'priorite': 2}),
    ('A29', 'Plan lancement #Nouveau_site p1', 'Plan lancement',
     {'nouveau_projet': {'nom': 'Nouveau site', 'priorite': 2}, 'priorite': 3}),
    ('A30', "Lire « Demain dès l'aube »", "Lire « Demain dès l'aube »", {}),
    ('A31', 'Rappeler Ali 5/6', 'Rappeler Ali', {'jour_prevu': j(5, 6, 2027)}),
    ('A32', 'Meeting 3/1', 'Meeting', {'jour_prevu': j(3, 1, 2027)}),
    ('A33', 'Appeler Karim demain rappel 9h', 'Appeler Karim',
     {'jour_prevu': j(18),
      'rappel': {'ancre': 'jour_prevu', 'decalage_jours': 0, 'heure': '09:00'}}),
    ('A34', 'Envoyer rapport monthly', 'Envoyer rapport monthly', {}),
    ('A35', 'Remise 10% pour facture #12 !', 'Remise 10% pour facture #12 !', {}),
    ('A36', 'Dîner ce soir 9h', 'Dîner',
     {'jour_prevu': j(17), 'heure_debut': '21:00', 'moment': 'soir'}),
    ('A37', "Apprendre l'arabe classique un jour", "Apprendre l'arabe classique",
     {'quelque_jour': True}),
    ('A38', 'Fix bug Nov 25 at 10am', 'Fix bug',
     {'jour_prevu': j(25), 'heure_debut': '10:00', 'moment': 'matin'}),
    ('A39', 'Inventaire ce week-end', 'Inventaire', {'jour_prevu': j(21)}),
    ('E1', 'Email the accountant tomorrow at 9am #Polydesign', 'Email the accountant',
     {'jour_prevu': j(18), 'heure_debut': '09:00', 'moment': 'matin', 'projet_id': 3}),
    ('E2', 'Book flight to London next friday', 'Book flight to London',
     {'jour_prevu': j(20)}),
    ('E3', 'Call Lydec this afternoon', 'Call Lydec',
     {'jour_prevu': j(17), 'moment': 'apres_midi'}),
    ('E4', 'Pay rent every month on the 5', 'Pay rent',
     {'jour_prevu': j(5, 12), 'recurrence': rec('mensuel', 1, jour_du_mois=5)}),
    ('E5', 'Review slides in 2 weeks p2', 'Review slides',
     {'jour_prevu': j(1, 12), 'priorite': 2}),
    ('E6', 'Prepare offer due Nov 30 !!!', 'Prepare offer',
     {'echeance': j(30), 'priorite': 3}),
    ('E7', 'Gym every weekday at 7am', 'Gym',
     {'jour_prevu': j(17), 'heure_debut': '07:00', 'moment': 'matin',
      'recurrence': rec('jours_ouvres')}, ('heure_passee',)),
    ('E8', 'Send quote to Karim by end of week', 'Send quote to Karim',
     {'echeance': j(20)}),
    ('E9', 'Meeting with bank 2026-12-03 at 14:30', 'Meeting with bank',
     {'jour_prevu': j(3, 12), 'heure_debut': '14:30', 'moment': 'apres_midi'}),
    ('E10', 'Appeler Karim tomorrow 10 h', 'Appeler Karim',
     {'jour_prevu': j(18), 'heure_debut': '10:00', 'moment': 'matin'}),
    ('E11', 'Relancer devis Settat tomorrow due friday #Polydesign', 'Relancer devis Settat',
     {'jour_prevu': j(18), 'echeance': j(20), 'projet_id': 3}),
    ('E12', 'Prepare slides for 2h tomorrow morning', 'Prepare slides',
     {'jour_prevu': j(18), 'moment': 'matin', 'estimation_minutes': 120}),
    ('E13', 'Lunch at noon', 'Lunch',
     {'jour_prevu': j(17), 'heure_debut': '12:00', 'moment': 'apres_midi'}),
    ('E14', 'Learn Spanish someday', 'Learn Spanish', {'quelque_jour': True}),
    ('E15', 'Call mum tomorrow remind me at 18:00', 'Call mum',
     {'jour_prevu': j(18),
      'rappel': {'ancre': 'jour_prevu', 'decalage_jours': 0, 'heure': '18:00'}}),
    ('E16', 'Change filter every 3 months', 'Change filter',
     {'jour_prevu': j(17), 'recurrence': rec('mensuel', 3, jour_du_mois=17)}),
    ('P1', 'Réunion 5/6 à 9h', 'Réunion',
     {'jour_prevu': j(5, 6, 2027), 'heure_debut': '09:00', 'moment': 'matin'}),
    ('P2', 'Appel client 15h', 'Appel client',
     {'jour_prevu': j(17), 'heure_debut': '15:00', 'moment': 'apres_midi'}),
    ('P3', 'Réviser 15 min', 'Réviser', {'estimation_minutes': 15}),
    ('P4', 'Atelier pendant 3h', 'Atelier', {'estimation_minutes': 180}),
    ('P5', 'Rapport pour 9h', 'Rapport',
     {'echeance': j(18), 'echeance_heure': '09:00'}, ('heure_passee',)),
    ('P6', 'Rapport pour 6h', 'Rapport', {'estimation_minutes': 360}),
    ('P7', 'Réunion lundi', 'Réunion', {'jour_prevu': j(30)}, (),
     (date(2026, 11, 23), time(10, 0))),
    ('P8', 'Dîner mardi soir', 'Dîner', {'jour_prevu': j(24), 'moment': 'soir'}),
    ('P9', 'Bilan fin de semaine', 'Bilan', {'jour_prevu': j(20)}, (),
     (date(2026, 11, 20), time(10, 0))),
    ('P10', 'Lire Demain dès l\'aube', 'Lire dès l\'aube', {'jour_prevu': j(18)}),
    ('P11', 'Préparer le soir de gala', 'Préparer le soir de gala', {}),
    ('P12', 'Réunion du matin', 'Réunion du matin', {}),
    ('P13', 'Train 6h30 demain', 'Train',
     {'jour_prevu': j(18), 'heure_debut': '06:30', 'moment': 'matin'}),
    ('P14', 'Appel 1h30', 'Appel', {'estimation_minutes': 90}),
    ('P15', 'Appeler aujourd’hui', 'Appeler', {'jour_prevu': j(17)}),
    ('P16', 'Payer le 1er décembre', 'Payer', {'jour_prevu': j(1, 12)}),
    ('P17', 'Payer facture le 31/11', 'Payer facture le 31/11', {}, ('date_invalide',)),
    ('P18', 'Point 10 h 30 demain', 'Point',
     {'jour_prevu': j(18), 'heure_debut': '10:30', 'moment': 'matin'}),
    ('P19', 'Facture #12 pour demain', 'Facture #12', {'echeance': j(18)}),
    ('P20', 'Karim ! demain', 'Karim !', {'jour_prevu': j(18)}),
    ('P21', 'Appeler demain et vendredi', 'Appeler et vendredi',
     {'jour_prevu': j(18)}, ('deux_jour',)),
    ('P22', 'Déjeuner à midi', 'Déjeuner',
     {'jour_prevu': j(17), 'heure_debut': '12:00', 'moment': 'apres_midi'}),
    ('P23', 'Trier emails 2 min', 'Trier emails 2 min', {}, ('duree_hors_bornes',)),
    ('P24', 'Appeler 3pm demain', 'Appeler',
     {'jour_prevu': j(18), 'heure_debut': '15:00', 'moment': 'apres_midi'}),
    ('P25', 'Call May 5', 'Call', {'jour_prevu': j(5, 5, 2027)}),
    ('C1', 'Lait demain #Maison %magasin rappel 9h', 'Lait %magasin rappel',
     {'jour_prevu': j(18), 'heure_debut': '09:00', 'moment': 'matin', 'projet_id': 5},
     (), None, 'capture', 'journee'),
    ('C2', 'Appeler Karim un jour', 'Appeler Karim un jour', {}, (), None, 'capture',
     'a_trier'),
    ('C3', 'Maquette #SiteWeb', 'Maquette #SiteWeb', {}, (), None, 'capture', 'a_trier'),
    ('C4', 'appeler le fournisseur demain 10 h', 'appeler le fournisseur',
     {'jour_prevu': j(18), 'heure_debut': '10:00', 'moment': 'matin'}, (), None,
     'capture', 'journee'),
    ('C5', 'projet Maison acheter du lait demain', 'acheter du lait',
     {'jour_prevu': j(18), 'projet_id': 5}, (), None, 'capture', 'journee'),
    ('C6', 'Rapport pour vendredi', 'Rapport', {'echeance': j(20)}, (), None, 'capture',
     'a_trier'),
    # R2-006 — phrases courantes que F1 et S1 ont tapées et que la grammaire laissait dans le titre
    ('R6a', 'Voir Sami dans une semaine', 'Voir Sami', {'jour_prevu': j(24)}),
    ('R6b', 'Relancer la banque dans un mois', 'Relancer la banque', {'jour_prevu': j(17, 12)}),
    ('R6c', 'Facture fin du mois', 'Facture', {'jour_prevu': j(30)}),
    ('R6d', 'Appeler maman ce midi', 'Appeler maman',
     {'jour_prevu': j(17), 'heure_debut': '12:00', 'moment': 'apres_midi'}),
    ('R6e', 'Appeler le notaire mercredi aprem', 'Appeler le notaire',
     {'jour_prevu': j(18), 'moment': 'apres_midi'}),
    ('R6f', 'Préparer le devis cet aprem', 'Préparer le devis', {'jour_prevu': j(17), 'moment': 'apres_midi'}),
    ('R6g', 'Rapport TVA !haute', 'Rapport TVA', {'priorite': 3}),
    ('R6h', 'Ranger le dépôt !basse', 'Ranger le dépôt', {'priorite': 1}),
    ('R6i', 'Relire le contrat !moyenne', 'Relire le contrat', {'priorite': 2}),
    ('R6j', 'Payer la CNSS avant le 25', 'Payer la CNSS', {'echeance': j(25)}),
    ('R6k', 'Réunion chantier le 25 à 10h', 'Réunion chantier',
     {'jour_prevu': j(25), 'heure_debut': '10:00', 'moment': 'matin'}),
    ('R6l', 'Commander les rails le 15', 'Commander les rails', {'jour_prevu': j(15, 12)}),
    ('R6m', 'Acheter le 25 kg de ciment', 'Acheter le 25 kg de ciment', {}),
    ('R6n', 'Payer le loyer le 31', 'Payer le loyer', {'jour_prevu': j(31, 12)}),
    # ATCH30 — la date complète gagne sur le jour de semaine qui la précède
    ('D1', 'Réunion avec Karim mardi 15 décembre à 10h', 'Réunion avec Karim',
     {'jour_prevu': j(15, 12), 'heure_debut': '10:00', 'moment': 'matin'}),
    ('D1a', 'Réunion le mardi 15/12', 'Réunion', {'jour_prevu': j(15, 12)}),
    ('D1b', 'Réunion lundi 15 décembre', 'Réunion', {'jour_prevu': j(15, 12)}, ('deux_jour',)),
    ('D2', 'Call Monday, Dec 14', 'Call', {'jour_prevu': j(14, 12)}, (), None, 'capture', 'journee'),
    # ATCH31 — le quantième écrit AVANT « de chaque mois »
    ('D3', 'Payer loyer le 1er de chaque mois', 'Payer loyer',
     {'jour_prevu': j(1, 12), 'recurrence': rec('mensuel', 1, jour_du_mois=1)}),
    ('D3a', 'Payer loyer le 10 de chaque mois', 'Payer loyer',
     {'jour_prevu': j(10, 12), 'recurrence': rec('mensuel', 1, jour_du_mois=10)}),
    ('D4', 'Pay rent on the 1st of every month', 'Pay rent',
     {'jour_prevu': j(1, 12), 'recurrence': rec('mensuel', 1, jour_du_mois=1)}),
    # ATCH34 — « du soir / du matin » juste après une heure
    ('D5', 'Rappeler Karim à 8h du soir', 'Rappeler Karim',
     {'jour_prevu': j(17), 'heure_debut': '20:00', 'moment': 'soir'}),
    ('D6', 'Dîner 9h du soir', 'Dîner',
     {'jour_prevu': j(17), 'heure_debut': '21:00', 'moment': 'soir'}),
    # ATCH36 — une heure de 0 à 4 h après « soir » est la nuit qui suit
    # ATCH35 — la date dite avec une récurrence est le départ de la série
    ('D7', 'Anniversaire Karim chaque année le 15 mars', 'Anniversaire Karim',
     {'jour_prevu': j(15, 3, 2027), 'recurrence': {**rec('annuel'), 'date_debut': j(15, 3, 2027)}}),
    ('D7a', 'Rapport chaque lundi à partir du 4 janvier', 'Rapport',
     {'jour_prevu': j(4, 1, 2027),
      'recurrence': {**rec('hebdo', 1, '1000000'), 'date_debut': j(4, 1, 2027)}}),
    ('D7b', 'Payer loyer chaque mois dès le 4 janvier', 'Payer loyer',
     {'jour_prevu': j(4, 1, 2027),
      'recurrence': {**rec('mensuel', jour_du_mois=4), 'date_debut': j(4, 1, 2027)}}),
    ('D7c', 'Payer loyer chaque mois le 10 from january 4', 'Payer loyer',
     {'jour_prevu': j(10, 1, 2027),
      'recurrence': {**rec('mensuel', jour_du_mois=10), 'date_debut': j(4, 1, 2027)}}),
    ('D7d', 'Arroser chaque semaine à partir du 4 janvier', 'Arroser',
     {'jour_prevu': j(4, 1, 2027),
      'recurrence': {**rec('hebdo', 1, '1000000'), 'date_debut': j(4, 1, 2027)}}),
    ('D7e', 'Bilan chaque année le 15 mars 2020', 'Bilan le 15 mars 2020',
     {'jour_prevu': j(17), 'recurrence': rec('annuel')}, ('deux_jour', 'date_passee')),
    ('D8', 'Sauvegarde ce soir à 1h', 'Sauvegarde',
     {'jour_prevu': j(18), 'heure_debut': '01:00', 'moment': 'matin'}),
    ('D9', 'Sauvegarde ce soir à 0h30', 'Sauvegarde',
     {'jour_prevu': j(18), 'heure_debut': '00:30', 'moment': 'matin'}),
    ('D9a', 'Sauvegarde lundi soir à 1h', 'Sauvegarde',
     {'jour_prevu': j(24), 'heure_debut': '01:00', 'moment': 'matin'}),
    # ATCH41 — « à minuit » vaut « à 0h »
    ('D10', 'Envoyer à minuit', 'Envoyer',
     {'jour_prevu': j(18), 'heure_debut': '00:00', 'moment': 'matin'}, ('heure_passee',)),
    ('D10a', 'Call demain at midnight', 'Call',
     {'jour_prevu': j(18), 'heure_debut': '00:00', 'moment': 'matin'}),
    ('D11', 'Préparer la messe de minuit', 'Préparer la messe de minuit', {}),
    # ATCH34 — « du soir » vaut aussi pour l'heure d'une échéance et d'un rappel
    ('D12', 'Rapport pour 9h du soir', 'Rapport', {'echeance': j(17), 'echeance_heure': '21:00'}),
    ('D13', 'Rapport pour vendredi à 9h du soir', 'Rapport', {'echeance': j(20), 'echeance_heure': '21:00'}),
    ('D14', 'Appeler Ali rappelle-moi à 9h du soir', 'Appeler Ali',
     {'jour_prevu': j(17), 'rappel': {'jour': j(17), 'heure': '21:00'}}),
    ('D15', 'Call Ali tomorrow remind me at 9h du soir', 'Call Ali',
     {'jour_prevu': j(18), 'rappel': {'ancre': 'jour_prevu', 'decalage_jours': 0, 'heure': '21:00'}}),
    ('D16', 'Rapport pour 9h ce soir', 'Rapport', {'echeance': j(17), 'echeance_heure': '21:00'}),
    ('D17', 'Appeler Ali rappelle-moi à 9h ce soir', 'Appeler Ali',
     {'jour_prevu': j(17), 'rappel': {'jour': j(17), 'heure': '21:00'}}),
]


def _relatif(ident, saisie, titre, heure_tache, rappel, moment='matin', jour=18, decalage=0):
    return (ident, saisie, titre, {'jour_prevu': j(jour), 'heure_debut': heure_tache, 'moment': moment,
            'rappel': {'ancre': 'jour_prevu', 'decalage_jours': decalage, 'heure': rappel}})


# C2, C3, F4 — rappels relatifs à l'heure de la tâche (jamais une durée, rien ne reste dans le titre).
LIGNES += [
    _relatif('R1', 'Rappeler Mehdi demain à 10h rappel 15 min avant', 'Rappeler Mehdi', '10:00', '09:45'),
    _relatif('R2', 'Livrer demain 9h rappelle-moi 1h avant', 'Livrer', '09:00', '08:00'),
    _relatif('R3', 'Appeler demain à 10h rappelle-moi 30 min avant', 'Appeler', '10:00', '09:30'),
    _relatif('R4', 'Appeler demain 10h avec un rappel une heure avant', 'Appeler', '10:00', '09:00'),
    _relatif('R5', 'Appeler demain à 10h rappel 15 minutes avant', 'Appeler', '10:00', '09:45'),
    _relatif('R6', 'Rappeler Mehdi Idrissi demain à 10h rappelle-moi', 'Rappeler Mehdi Idrissi', '10:00', '10:00'),
    _relatif('R7', 'Rappelle-moi de rappeler Karim demain à 9h', 'rappeler Karim', '09:00', '09:00'),
    _relatif('R8', "rappelle-moi d'appeler Karim demain à 9h", 'appeler Karim', '09:00', '09:00'),
    _relatif('R9', 'Vol demain à minuit rappel 1h avant', 'Vol', '00:00', '23:00', decalage=-1),
    ('R10', "Rappelle-moi aujourd'hui à 11h de rappeler X", 'rappeler X',
     {'rappel': {'jour': j(17), 'heure': '11:00'}}),
    ('R11', 'Appeler demain rappel 15 min avant', 'Appeler rappel 15 min avant', {'jour_prevu': j(18)}),
    ('R12', 'Appeler demain rappelle-moi', 'Appeler rappelle-moi', {'jour_prevu': j(18)}),
    ('R13', 'Rappelle-moi de payer demain', 'Rappelle-moi de payer', {'jour_prevu': j(18)}),
    ('R14', 'Lait demain 9h rappel 1h avant', 'Lait rappel 1h avant',
     {'jour_prevu': j(18), 'heure_debut': '09:00', 'moment': 'matin'}, (), None, 'capture'),
]


# C14 — « échéance … » se lit comme « avant … » ; pas d'espace avant la virgule. Repère mardi 17/11.
LIGNES += [
    ('X1', 'Préparer le devis Bouazza vendredi, échéance lundi 23', 'Préparer le devis Bouazza',
     {'jour_prevu': j(20), 'echeance': j(23)}),
    ('X2', 'Devis échéance vendredi', 'Devis', {'echeance': j(20)}),
    ('X3', 'Devis échéance le 25', 'Devis', {'echeance': j(25)}),
    ('X4', 'Devis avant lundi 23', 'Devis', {'echeance': j(23)}),
    ('X5', 'Devis échéance lundi 24', 'Devis', {'echeance': j(24)}, ('deux_jour',)),
    ('X6', "Revoir l'échéance demain", "Revoir l'échéance", {'jour_prevu': j(18)}),
    ('X7', 'Appeler Ali demain, puis Sara', 'Appeler Ali, puis Sara', {'jour_prevu': j(18)}),
    # C18 — « lundi 23 » (sans mois) : le prochain 23, sauf si une unité ou un nom suit le nombre.
    ('X8', 'Vérifier onduleur Tazi lundi 23', 'Vérifier onduleur Tazi', {'jour_prevu': j(23)}),
    ('X9', 'Relancer lundi 23 à 10h', 'Relancer', {'jour_prevu': j(23), 'heure_debut': '10:00', 'moment': 'matin'}),
    ('X10', 'Relancer mardi 23', 'Relancer', {'jour_prevu': j(23)}, ('deux_jour',)),
    ('X11', 'Poser lundi 18 panneaux', 'Poser 18 panneaux', {'jour_prevu': j(23)}),
    ('X12', 'Poser lundi 3 rails', 'Poser 3 rails', {'jour_prevu': j(23)}),
    ('X13', 'Poser lundi 18h', 'Poser', {'jour_prevu': j(23), 'heure_debut': '18:00', 'moment': 'soir'}),
    ('X14', 'Vérifier onduleur Tazi lundi 18', 'Vérifier onduleur Tazi',
     {'jour_prevu': '2027-01-18'}, (), (date(2027, 1, 6), MARDI[1])),
]


def _rendre(ligne):
    ident, saisie, titre, champs = ligne[:4]
    alertes = ligne[4] if len(ligne) > 4 else ()
    repere = (ligne[5] if len(ligne) > 5 else None) or MARDI
    porte = ligne[6] if len(ligne) > 6 else 'rapide'
    dans = ligne[7] if len(ligne) > 7 else None
    return ident, saisie, titre, champs, alertes, repere, porte, dans


class TableDeTestTests(unittest.TestCase):
    """Une méthode par ligne de la table (`test_<identifiant>`)."""

    def verifier(self, ligne):
        ident, saisie, titre, champs, alertes, repere, porte, dans = _rendre(ligne)
        analyse = analyser(saisie, repere[0], repere[1], projets=PROJETS,
                           sections=SECTIONS, porte=porte)
        self.assertEqual(analyse.titre, titre, ident)
        self.assertEqual(analyse.champs, {'priorite': 0, **champs}, ident)
        self.assertEqual(set(analyse.alertes), set(alertes), ident)
        self.assertEqual(analyse.erreurs, {}, ident)
        self.verifier_positions(saisie, analyse)
        if dans is not None:
            self.assertEqual(classer_capture(analyse), dans, ident)

    def verifier_positions(self, saisie, analyse):
        """Chaque jeton dit OÙ il a été lu : `debut`/`fin` redonnent `source`, sans chevauchement."""
        fin_precedente = 0
        for jeton in analyse.jetons:
            self.assertEqual(saisie[jeton['debut']:jeton['fin']], jeton['source'])
            self.assertGreaterEqual(jeton['debut'], fin_precedente)
            fin_precedente = jeton['fin']


def _fabriquer(ligne):
    def cas(self):
        self.verifier(ligne)
    cas.__name__ = f'test_{ligne[0]}'
    cas.__doc__ = f'{ligne[0]} — {ligne[1]}'
    return cas


for _ligne in LIGNES:
    setattr(TableDeTestTests, f'test_{_ligne[0]}', _fabriquer(_ligne))


def lire(saisie, repere=MARDI, **kw):
    """`analyser` au repère mardi 17/11/2026 10:00 avec les projets du repère."""
    kw.setdefault('projets', PROJETS)
    kw.setdefault('sections', SECTIONS)
    return analyser(saisie, repere[0], repere[1], **kw)


class SortieEtOptionsTests(unittest.TestCase):
    """Ce que la table ne dit pas : jetons, ignorer, existants, rappel, portes, bornes."""

    def test_texte_nfd_lu_comme_nfc(self):
        def nfd(texte):
            return unicodedata.normalize('NFD', texte)
        a = lire(nfd('Relancer après-demain'))
        self.assertEqual((a.titre, a.champs['jour_prevu']), ('Relancer', j(19)))
        a = lire(nfd('Point chaque jour ouvré'))
        self.assertEqual(a.titre, 'Point')
        self.assertIn('recurrence', a.champs)
        apercu = coller(nfd('Réunions\nAppeler après-demain'), taches_ouvertes=[(11, 'Réunions', None)])
        self.assertEqual(titres(apercu), ['Réunions', 'Appeler'])
        self.assertEqual(apercu['lignes'][0]['doublon_de'], 11)

    def test_jetons_disent_ou_et_quoi(self):
        a = lire('Appeler Karim demain #SiteWeb')
        jour, projet = a.jetons
        self.assertEqual((jour['type'], jour['source'], jour['debut'], jour['fin']),
                         ('jour', 'demain', 14, 20))
        self.assertEqual((jour['valeur'], jour['libelle']), ('2026-11-18', 'mer. 18 nov.'))
        self.assertEqual((projet['type'], projet['debut'], projet['fin']), ('projet', 21, 29))
        self.assertEqual(projet['libelle'], 'Nouveau projet : SiteWeb')
        self.assertEqual(projet['valeur']['priorite'], 2)

    def test_une_date_de_l_autre_annee_dit_son_annee(self):
        # « 02/01 » relu en novembre 2026 part en 2027 : la puce le dit ; cette année, l'année se tait
        def puces(texte):
            return [j['libelle'] for j in lire(texte).jetons]
        self.assertEqual(puces('Appeler Tazi 02/01'), ['sam. 2 janv. 2027'])
        self.assertEqual(puces('Appeler Tazi 2 janvier'), ['sam. 2 janv. 2027'])
        self.assertEqual(puces('Appeler Tazi 02/12'), ['mer. 2 déc.'])
        self.assertEqual(puces('Payer Tazi avant le 02/01'), ['échéance sam. 2 janv. 2027'])

    def test_une_date_a_presque_un_an_dit_son_annee(self):
        from apps.taches.saisie.grammaire import libelle_jour
        janvier = datetime(2027, 1, 6).date()
        self.assertEqual(libelle_jour(datetime(2027, 12, 28).date(), janvier), 'mar. 28 déc. 2027')
        self.assertEqual(libelle_jour(datetime(2027, 3, 12).date(), janvier), 'ven. 12 mars')

    def test_jour_de_semaine_puis_le_et_la_date(self):
        for date_ecrite in ('15 décembre', '15/12', '15 décembre 2026', '15/12/2026'):
            for jour in ('mardi', 'lundi'):  # lundi ne concorde pas : la date gagne, `deux_jour`
                avec = lire(f'Relancer Ali {jour} le {date_ecrite}')
                sans = lire(f'Relancer Ali {jour} {date_ecrite}')
                self.assertEqual((avec.titre, avec.champs, avec.alertes), (sans.titre, sans.champs, sans.alertes))
                self.assertEqual((avec.titre, avec.champs['jour_prevu']), ('Relancer Ali', j(15, 12)))

    def test_ignorer_remet_le_jeton_dans_le_titre(self):
        a = lire('Appeler Karim demain', ignorer=[{'type': 'jour', 'source': 'demain'}])
        self.assertEqual((a.titre, a.champs, a.jetons),
                         ('Appeler Karim demain', {'priorite': 0}, ()))

    def test_etiquette_existante_par_cle_nom(self):
        a = lire('Acheter %Ma-Gasin %neuve', etiquettes=((2, 'magasin'),))
        self.assertEqual(a.champs['etiquettes'], [2, {'nom': 'neuve'}])
        self.assertEqual(a.titre, 'Acheter')

    def test_plusieurs_projets_le_premier_par_rang(self):
        projets = (ProjetConnu(7, 'Maison', 'actif', 9), ProjetConnu(5, 'Maison', 'actif', 2))
        a = lire('Lait #maison', projets=projets)
        self.assertEqual(a.champs['projet_id'], 5)
        self.assertEqual(a.alertes, ('plusieurs_projets',))

    # R2-003 — « #Salon » prend « Salon Solaire Expo » : le début d'un mot du nom suffit, sans créer de doublon.
    PROJETS_LONGS = (
        ProjetConnu(11, 'Salon Solaire Expo', 'actif', 1), ProjetConnu(12, 'Chantier Benali 9 kWc', 'actif', 2),
        ProjetConnu(13, 'Site web', 'actif', 3), ProjetConnu(14, 'Site Polydesign', 'en_pause', 4),
        ProjetConnu(15, 'Salle', 'archive', 5))

    def test_r2_003_debut_d_un_mot_d_un_seul_projet_le_prend(self):
        for saisie, attendu in (('Stand #Sal', 11), ('Stand #Salon', 11), ('Stand #solaire', 11),
                                ('Stand #Salon_Sol', 11), ('Visite #Chantier', 12), ('Visite #benali', 12)):
            with self.subTest(saisie=saisie):
                a = lire(saisie, projets=self.PROJETS_LONGS)
                self.assertEqual(a.champs.get('projet_id'), attendu)
                self.assertNotIn('nouveau_projet', a.champs)
                self.assertEqual(a.titre, saisie.split(' #')[0])
                self.assertEqual(a.alertes, ())
        self.assertEqual(lire('Stand #Sal', projets=self.PROJETS_LONGS).jetons[0]['libelle'], '● Salon Solaire Expo')

    def test_r3_047_un_nom_de_projet_avec_ses_espaces_apres_diese(self):
        # le choix de la liste `#` insère le nom tel qu'il s'écrit (« #Chantier Benali 9 kWc ») : lu en entier
        for saisie, attendu, titre in (
                ('Visite #Chantier Benali 9 kWc demain', 12, 'Visite'),
                ('Photos #Site web', 13, 'Photos'),
                ('Stand #salon solaire expo, vite', 11, 'Stand, vite'),
                ('#Site Polydesign relancer', 14, 'relancer')):
            with self.subTest(saisie=saisie):
                a = lire(saisie, projets=self.PROJETS_LONGS)
                self.assertEqual((a.champs.get('projet_id'), a.titre), (attendu, titre))
                projet = next(jt for jt in a.jetons if jt['type'] == 'projet')
                self.assertEqual(projet['source'], saisie[projet['debut']:projet['fin']])
                self.assertTrue(projet['source'].startswith('#'))
        # « demain » après le nom reste un jour ; un nom INCONNU à espaces : seul le premier mot est le projet
        self.assertEqual(lire('Visite #Chantier Benali 9 kWc demain', projets=self.PROJETS_LONGS).champs['jour_prevu'],
                         j(18))
        b = lire('Plan #Nouveau site web', projets=self.PROJETS_LONGS)
        self.assertEqual((b.champs['nouveau_projet']['nom'], b.titre), ('Nouveau', 'Plan site web'))
        # un projet archivé nommé en entier : « Projet archivé », la tâche reste À trier
        c = lire('Ranger #Vieux dossiers', projets=(ProjetConnu(9, 'Vieux dossiers', 'archive', 1),))
        self.assertNotIn('projet_id', c.champs)
        self.assertEqual(c.alertes, ('projet_archive',))

    def test_r2_003_plusieurs_projets_le_premier_par_rang_et_l_alerte(self):
        a = lire('Photos #Site', projets=self.PROJETS_LONGS)
        self.assertEqual(a.champs['projet_id'], 13)
        self.assertEqual(a.alertes, ('plusieurs_projets',))

    def test_r2_003_l_egalite_reste_prioritaire(self):
        projets = (ProjetConnu(21, 'Salon Expo', 'actif', 1), ProjetConnu(22, 'Salon', 'actif', 2))
        a = lire('Stand #Salon', projets=projets)
        self.assertEqual(a.champs['projet_id'], 22)
        self.assertEqual(a.alertes, ())

    def test_r2_003_aucun_debut_de_mot_reste_un_nouveau_projet(self):
        for saisie in ('Plan #Nouveau', 'Plan #alon', 'Plan #Salles'):
            with self.subTest(saisie=saisie):
                a = lire(saisie, projets=self.PROJETS_LONGS)
                self.assertNotIn('projet_id', a.champs)
                self.assertEqual(a.champs['nouveau_projet']['nom'], saisie.split('#')[1])

    def test_r2_003_un_projet_archive_n_est_jamais_pris_par_son_debut(self):
        a = lire('Ranger #Sall', projets=self.PROJETS_LONGS)
        self.assertNotIn('projet_id', a.champs)
        self.assertEqual(a.champs['nouveau_projet']['nom'], 'Sall')

    def test_r2_003_la_porte_capture_est_inchangee(self):
        # capture : jamais de projet par son début (ni par `#`, ni par « projet <nom> » en tête)
        a = lire('Stand #Sal', projets=self.PROJETS_LONGS, porte='capture')
        self.assertNotIn('projet_id', a.champs)
        b = lire('projet Salon stand', projets=self.PROJETS_LONGS, porte='capture')
        self.assertNotIn('projet_id', b.champs)
        c = lire('projet Salon Solaire Expo stand', projets=self.PROJETS_LONGS, porte='capture')
        self.assertEqual(c.champs['projet_id'], 11)

    def test_projet_archive_reste_a_trier(self):
        projets = (ProjetConnu(9, 'Vieux', 'archive', 1),)
        a = lire('Ranger #Vieux', projets=projets)
        self.assertNotIn('projet_id', a.champs)
        self.assertNotIn('nouveau_projet', a.champs)
        self.assertEqual(a.alertes, ('projet_archive',))
        self.assertEqual(a.jetons[0]['libelle'], 'Projet archivé : Vieux')
        self.assertEqual(a.titre, 'Ranger')

    def test_projet_en_pause_est_un_projet_ouvert(self):
        a = lire('Lait #Pause', projets=(ProjetConnu(4, 'Pause', 'en_pause', 1),))
        self.assertEqual(a.champs['projet_id'], 4)

    def test_etape_inconnue_est_creee(self):
        a = lire('Acheter #Maison /Nouvelle')
        self.assertEqual(a.champs['nouvelle_section'], {'nom': 'Nouvelle'})
        self.assertEqual(a.champs['projet_id'], 5)

    def test_etape_sans_projet_reste_du_texte(self):
        a = lire('Acheter /Achats')
        self.assertEqual((a.titre, a.jetons), ('Acheter /Achats', ()))

    def test_titre_vide_est_une_erreur_pas_une_exception(self):
        a = lire('demain')
        self.assertEqual(a.titre, '')
        self.assertEqual(
            a.erreurs, {'titre': ['Le titre est vide une fois la date et le projet retirés.']})

    def test_rappel_avant_dit_en_anglais(self):
        self.assertEqual(lire('Call demain à 10h rappelle-moi 1h30 avant').champs['rappel']['heure'], '08:30')
        for anglais, francais in (('15 min before', '15 min avant'), ('1 hour before', '1 heure avant'),
                                  ('1h30 before', '1h30 avant'),
                                  ('30 minutes before', '30 min avant')):
            for jour in ('Call demain at 10h', 'Call demain'):  # sans heure de tâche : comme le français
                en, fr = lire(f'{jour} remind me {anglais}'), lire(f'{jour} rappelle-moi {francais}')
                self.assertEqual(en.champs, fr.champs, anglais)
                self.assertEqual(en.titre, fr.titre.replace('rappelle-moi', 'remind me').replace(francais, anglais))

    def test_rappel_en_jours_avant(self):
        # semaine simulée (F4) : « la veille » et « 2 jours avant » restaient dans le titre, sans rappel
        for texte, jours, heure, titre, ancre in (
            ('Déposer le dossier vendredi rappelle-moi la veille', -1, '09:00', 'Déposer le dossier', 'jour_prevu'),
            ('Envoyer le contrat vendredi 16h rappel 2 jours avant', -2, '16:00', 'Envoyer le contrat', 'jour_prevu'),
            ('Envoyer le contrat vendredi 16h rappel la veille à 18h', -1, '18:00', 'Envoyer le contrat', 'jour_prevu'),
            ('Payer la CNSS avant le 30/11 rappelle-moi trois jours avant', -3, '09:00', 'Payer la CNSS', 'echeance'),
        ):
            with self.subTest(texte):
                a = lire(texte)
                self.assertEqual(a.champs['rappel'], {'ancre': ancre, 'decalage_jours': jours, 'heure': heure})
                self.assertEqual(a.titre, titre)
        self.assertIn('Rappel jeu. 19 nov. 09:00',
                      [x['libelle'] for x in lire('Déposer le dossier vendredi rappelle-moi la veille').jetons])
        sans_jour = lire('Déposer le dossier rappelle-moi la veille')
        self.assertNotIn('rappel', sans_jour.champs)
        self.assertEqual(sans_jour.titre, 'Déposer le dossier rappelle-moi la veille')

    def test_rappel_avec_sa_propre_date_est_absolu(self):
        a = lire('Appeler Karim rappel demain 9h')
        self.assertEqual(a.champs['rappel'], {'jour': j(18), 'heure': '09:00'})
        self.assertNotIn('jour_prevu', a.champs)
        self.assertEqual(a.titre, 'Appeler Karim')

    def test_la_puce_d_un_rappel_relatif_dit_l_heure_calculee(self):
        puces = [x['libelle'] for x in lire('Appeler demain à 10h rappel 15 min avant').jetons]
        self.assertIn('Rappel 09:45', puces)
        veille = lire('Vol demain à minuit rappel 1h avant').jetons[-1]['libelle']
        self.assertEqual(veille, 'Rappel mar. 17 nov. 23:00')

    def test_rappel_sans_jour_pose_le_jour_prevu(self):
        a = lire('Appeler rappel 9h')
        self.assertEqual(a.champs['rappel'], {'jour': j(18), 'heure': '09:00'})
        self.assertEqual(a.champs['jour_prevu'], j(18))
        b = lire('Appeler rappel 15h')
        self.assertEqual(b.champs['rappel'], {'jour': j(17), 'heure': '15:00'})
        self.assertEqual(b.champs['jour_prevu'], j(17))

    def test_recurrence_prime_sur_le_jour(self):
        a = lire('Appeler demain chaque lundi')
        self.assertEqual(a.champs['jour_prevu'], j(23))
        self.assertEqual(a.titre, 'Appeler')
        self.assertEqual(a.alertes, ())
        self.assertEqual([t['type'] for t in a.jetons], ['jour', 'recurrence'])
        self.assertEqual(a.champs['recurrence']['date_debut'], j(18))

    def test_ignorer_la_recurrence_laisse_le_prefixe_de_depart(self):
        a = lire('Rapport à partir du 4 janvier chaque lundi',
                 ignorer=[{'type': 'recurrence', 'source': 'chaque lundi'}])
        self.assertEqual(a.titre, 'Rapport à partir du chaque lundi')

    def test_recurrence_jours_ouvres_lit_est_ouvre_injecte(self):
        def ferie_aujourdhui(d):
            return d.weekday() < 5 and d != date(2026, 11, 17)
        a = lire('Check bank every weekday', est_ouvre=ferie_aujourdhui)
        self.assertEqual(a.champs['jour_prevu'], j(18))

    def test_recurrence_plusieurs_jours_et_libelle(self):
        a = lire('Gym tous les lundis et jeudis')
        self.assertEqual(a.champs['recurrence']['jours_semaine'], '1001000')
        self.assertEqual(a.jetons[0]['libelle'], 'chaque lundi et jeudi')
        self.assertEqual(a.champs['jour_prevu'], j(19))

    def test_recurrence_rang_dans_le_mois(self):
        a = lire('Revue chaque dernier vendredi')
        self.assertEqual(a.champs['recurrence']['rang_dans_mois'], -1)
        self.assertEqual(a.champs['recurrence']['jours_semaine'], '0000100')
        self.assertEqual(a.champs['jour_prevu'], j(27))

    def test_jusqu_au_finit_la_serie_au_lieu_de_la_commencer(self):
        for saisie, fin in (("Point chaque lundi jusqu'au 1er mars", '2027-03-01'),
                            ('Point chaque lundi jusqu’au 29/03', '2027-03-29'),
                            ("Point jusqu'au 29/03 chaque lundi", '2027-03-29'),
                            ('Point every monday until March 1', '2027-03-01')):
            with self.subTest(saisie=saisie):
                a = lire(saisie)
                self.assertEqual((a.titre, a.champs['jour_prevu'], a.champs['recurrence']['date_fin'], a.alertes),
                                 ('Point', j(23), fin, ()))
                self.assertEqual({t['type']: t['libelle'] for t in a.jetons}, {
                    'recurrence': 'chaque lundi', 'fin_serie': f"jusqu'au {fin[8:]}/{fin[5:7]}/{fin[:4]}"})

    def test_pt14_n_fois_arrete_la_serie(self):
        for saisie, n in (('Point chaque lundi pendant 5 fois', 5), ('Point chaque lundi, 5 fois', 5),
                          ('Point pendant deux fois chaque lundi', 2), ('Point every monday 6 times', 6)):
            with self.subTest(saisie=saisie):
                a = lire(saisie)
                self.assertEqual((a.titre, a.champs['recurrence']['fin_apres'], a.alertes), ('Point', n, ()))
                self.assertEqual({t['type']: t['libelle'] for t in a.jetons},
                                 {'recurrence': 'chaque lundi', 'fin_serie': f'{n} fois'})

    def test_pt14_pendant_n_semaines_finit_a_une_date(self):
        for saisie, fin in (('Point chaque lundi pendant 5 semaines', '2026-12-27'),  # 5 lundis : 23/11 au 21/12
                            ('Point chaque lundi et jeudi pendant trois semaines', '2026-12-09'),
                            ('Point chaque jour pendant 10 jours', '2026-11-26'),
                            ('Point chaque mois le 20 pendant 3 mois', '2027-02-19')):
            with self.subTest(saisie=saisie):
                a = lire(saisie)
                self.assertEqual((a.titre, a.champs['recurrence']['date_fin'], a.alertes), ('Point', fin, ()))

    def test_pt14_n_fois_qui_ne_parle_pas_de_la_serie_reste_dans_le_titre(self):
        for saisie, titre in (('Arroser 3 fois chaque jour', 'Arroser 3 fois'),
                              ('Arroser chaque jour 2 fois', 'Arroser 2 fois'),
                              ('Arroser chaque lundi 3 fois par jour', 'Arroser 3 fois par jour'),
                              ('Appeler Karim 5 fois', 'Appeler Karim 5 fois'),
                              ('Essai pendant 3 semaines', 'Essai pendant 3 semaines')):
            with self.subTest(saisie=saisie):
                a = lire(saisie)
                self.assertEqual(a.titre, titre)
                self.assertNotIn('fin_apres', a.champs.get('recurrence', {}))

    def test_depart_et_fin_de_serie_dans_la_meme_phrase(self):
        a = lire("Point chaque lundi à partir du 4 janvier jusqu'au 29/03 à 9h")
        regle = a.champs['recurrence']
        self.assertEqual((a.titre, a.champs['jour_prevu'], regle['date_debut'], regle['date_fin'],
                          a.champs['heure_debut']), ('Point', '2027-01-04', '2027-01-04', '2027-03-29', '09:00'))

    def test_une_fin_avant_la_premiere_date_reste_dans_le_titre(self):
        a = lire("Point chaque lundi jusqu'au 20/11")  # le premier lundi est le 23
        self.assertEqual((a.titre, a.alertes), ("Point jusqu'au 20/11", ('date_passee',)))
        self.assertNotIn('date_fin', a.champs['recurrence'])

    def test_la_fin_retiree_par_le_x_reste_dans_le_titre(self):
        a = lire("Point chaque lundi jusqu'au 29/03",
                 ignorer=[{'type': 'fin_serie', 'source': "jusqu'au 29/03"}])
        self.assertEqual((a.titre, a.champs['jour_prevu']), ("Point jusqu'au 29/03", j(23)))
        self.assertNotIn('date_fin', a.champs['recurrence'])

    def test_sauf_un_jour_n_est_pas_un_depart(self):
        a = lire('Arroser chaque semaine sauf le 24/11')
        self.assertEqual((a.titre, a.champs['jour_prevu']), ('Arroser sauf le 24/11', j(17)))

    def test_pt16_chaque_week_end_est_samedi_et_dimanche(self):
        for saisie in ('Arroser chaque week-end', 'Arroser tous les weekends', 'Arroser every weekend'):
            with self.subTest(saisie=saisie):
                a = lire(saisie)
                self.assertEqual((a.titre, a.champs['recurrence']['jours_semaine'], a.champs['jour_prevu'],
                                  a.jetons[0]['libelle']), ('Arroser', '0000011', j(21), 'chaque week-end'))

    def test_pt17_les_phrases_qui_restaient_dans_le_titre(self):
        cas = (('une semaine sur deux', 'hebdo', 2, '0100000', None, 'toutes les 2 semaines le mardi', j(17)),
               ('un lundi sur deux', 'hebdo', 2, '1000000', None, 'toutes les 2 semaines le lundi', j(30)),
               ('un jour sur trois', 'quotidien', 3, '0000000', None, 'tous les 3 jours', j(17)),
               ('un mois sur deux', 'mensuel', 2, '0000000', 17, 'tous les 2 mois', j(17)),
               ('chaque trimestre', 'mensuel', 3, '0000000', 17, 'tous les 3 mois', j(17)),
               ('chaque 5 du mois', 'mensuel', 1, '0000000', 5, 'chaque mois le 5', '2026-12-05'),
               ('tous les 5 du mois', 'mensuel', 1, '0000000', 5, 'chaque mois le 5', '2026-12-05'),
               ('chaque jour sauf dimanche', 'hebdo', 1, '1111110', None, 'chaque jour sauf dimanche', j(17)),
               ('tous les jours sauf le week-end', 'hebdo', 1, '1111100', None,
                'chaque lundi, mardi, mercredi, jeudi et vendredi', j(17)))
        for phrase, frequence, n, masque, quantieme, libelle, jour in cas:
            with self.subTest(phrase=phrase):
                a = lire(f'Arroser {phrase}')
                r = a.champs['recurrence']
                self.assertEqual((a.titre, r['frequence'], r['intervalle'], r['jours_semaine'], r['jour_du_mois'],
                                  a.jetons[0]['libelle'], a.champs['jour_prevu'], a.alertes),
                                 ('Arroser', frequence, n, masque, quantieme, libelle, jour, ()))

    def test_pt17_un_depart_dit_regle_la_semaine_sur_deux(self):
        a = lire('Point une semaine sur deux à partir du 4 janvier')
        self.assertEqual((a.titre, a.champs['recurrence']['jours_semaine'], a.champs['jour_prevu']),
                         ('Point', '1000000', '2027-01-04'))

    def test_chaque_week_end_n_est_pas_chaque_semaine(self):
        for saisie in ('Ranger chaque week-end', 'Ranger chaque weekend', 'Ranger every week end'):
            with self.subTest(saisie=saisie):
                self.assertEqual(lire(saisie).champs['recurrence']['jours_semaine'], '0000011')  # point 16

    def test_recurrence_intervalle_hors_1_99_non_lu(self):
        a = lire('Payer tous les 100 jours')
        self.assertEqual((a.titre, a.champs), ('Payer tous les 100 jours', {'priorite': 0}))

    def test_decalage_hors_du_calendrier_non_lu(self):
        # Revue F2 tour 2 #12 : au-delà de l'an 9999, le décalage n'est pas lu (jamais une exception).
        for saisie in ('Ranger dans 999999 semaines', 'Payer dans 99999999999 jours', 'Relire dans 99999999 mois'):
            with self.subTest(saisie=saisie):
                a = lire(saisie)
                self.assertEqual((a.titre, a.champs), (saisie, {'priorite': 0}))
        self.assertEqual(lire('Payer dans 3 jours').champs['jour_prevu'], j(20))  # inchangé dans le calendrier

    def test_r3_047_decalage_en_lettres_de_un_a_trente(self):
        # « dans quinze jours » (F1) : le nombre écrit en lettres se lit comme en chiffres (J+N, regles.md §1.3)
        cas = (('Relancer dans quinze jours', j(2, 12)), ('Relancer dans deux semaines', j(1, 12)),
               ('Relancer dans trois mois', j(17, 2, 2027)), ('Relancer dans dix-sept jours', j(4, 12)),
               ('Relancer dans vingt et un jours', j(8, 12)), ('Relancer dans vingt-deux jours', j(9, 12)),
               ('Relancer dans trente jours', j(17, 12)), ('Relancer dans Huit jours', j(25)))
        for saisie, attendu in cas:
            with self.subTest(saisie=saisie):
                a = lire(saisie)
                self.assertEqual((a.titre, a.champs.get('jour_prevu')), ('Relancer', attendu))
        # au-delà de trente, ou un mot qui n'est pas un nombre : le texte reste
        for saisie in ('Relancer dans trente et un jours', 'Relancer dans quelques jours'):
            with self.subTest(saisie=saisie):
                self.assertNotIn('jour_prevu', lire(saisie).champs)

    def test_capture_ne_lit_ni_recurrence_ni_etape_ni_nouveau_projet(self):
        a = lire('Payer tous les 2 jours #Maison /Achats #Inconnu', porte='capture')
        self.assertEqual(a.titre, 'Payer tous les 2 jours /Achats #Inconnu')
        self.assertEqual(a.champs, {'priorite': 0, 'projet_id': 5})

    def test_capture_projet_en_tete_prend_le_plus_long_nom(self):
        projets = PROJETS + (ProjetConnu(6, 'Maison de campagne', 'actif', 3),)
        a = lire('projet Maison de campagne peindre', projets=projets, porte='capture')
        self.assertEqual((a.titre, a.champs['projet_id']), ('peindre', 6))
        self.assertEqual(a.jetons[0]['source'], 'projet Maison de campagne')

    def test_capture_projet_en_tete_inconnu_reste_du_texte(self):
        a = lire('projet Lune acheter du lait', porte='capture')
        self.assertEqual((a.titre, a.champs), ('projet Lune acheter du lait', {'priorite': 0}))

    def test_rien_n_est_lu_entre_guillemets(self):
        for saisie in ('Lire "demain" tard', 'Lire «demain» tard', 'Lire “demain” tard'):
            with self.subTest(saisie=saisie):
                a = lire(saisie)
                self.assertEqual((a.titre, a.champs, a.jetons), (saisie, {'priorite': 0}, ()))

    def test_une_phrase_incomprise_ne_leve_jamais(self):
        for saisie in ('', ' ', '!!!!', '#', '%', '/', '«', '"demain', '31/02', 'p12 p0',
                       '10%', '#12', '25h', '99:99', 'à 24h', 'x' * 400, 'İ ẞ œ æ demain'):
            with self.subTest(saisie=saisie):
                a = lire(saisie)
                for jeton in a.jetons:
                    self.assertEqual(saisie[jeton['debut']:jeton['fin']], jeton['source'])

    def test_aujourdhui_et_maintenant_sont_des_parametres(self):
        a = analyser('Appeler demain à 9h', date(2030, 5, 3), time(23, 0))
        self.assertEqual(a.champs['jour_prevu'], '2030-05-04')
        self.assertEqual(a.alertes, ())

    def test_maintenant_accepte_un_datetime(self):
        a = analyser('Appel 9h', date(2026, 11, 17), datetime(2026, 11, 17, 10, 0))
        self.assertEqual((a.champs['jour_prevu'], a.alertes), (j(18), ('heure_passee',)))

    def test_date_avec_annee_passee_garde_la_date_et_alerte(self):
        a = lire('Archiver 05/06/2025')
        self.assertEqual(a.champs['jour_prevu'], '2025-06-05')
        self.assertEqual(a.alertes, ('date_passee',))

    def test_heure_passee_aujourdhui_garde_le_jour(self):
        a = lire("Appeler aujourd'hui à 9h")
        self.assertEqual((a.champs['jour_prevu'], a.alertes), (j(17), ('heure_passee',)))

    def test_duree_hors_bornes_pendant_20h(self):
        a = lire('Route pendant 20h')
        self.assertEqual((a.titre, a.alertes), ('Route pendant 20h', ('duree_hors_bornes',)))

    def test_deux_priorites_la_seconde_reste_du_texte(self):
        a = lire('Appeler !! p1')
        self.assertEqual((a.titre, a.champs['priorite'], a.alertes),
                         ('Appeler p1', 2, ('deux_priorite',)))


def coller(textes, **kw):
    """`decouper_collage` au repère mardi 17/11/2026 10:00 avec les projets du repère."""
    kw.setdefault('projets', PROJETS)
    return decouper_collage(textes, MARDI[0], MARDI[1], **kw)


def titres(apercu):
    return [ligne['titre'] for ligne in apercu['lignes']]


class CollageTests(unittest.TestCase):
    """TCH40 — `decouper_collage` : regles.md §1.10."""

    def test_quatre_notes_apple_un_projet_par_collage(self):
        apercu = coller([
            'Courses\nLait\nPain',
            'Chantier Settat\nCommander câbles\nAppeler le client',
            'Maison\nPeindre le salon\nChanger l’ampoule',
            'Idées\nBlog solaire\nVidéo pose'])
        communs = apercu['projets_communs']
        self.assertEqual([c['collage'] for c in communs], [0, 1, 2, 3])
        self.assertEqual([c['nom'] for c in communs],
                         ['Courses', 'Chantier Settat', 'Maison', 'Idées'])
        self.assertEqual([c['nouveau'] for c in communs], [True, True, False, True])
        self.assertEqual(communs[2]['id'], 5)
        self.assertEqual({c['source'] for c in communs}, {'premiere_ligne'})
        self.assertEqual([c['priorite'] for c in communs if c['nouveau']], [2, 2, 2])
        self.assertEqual(len(apercu['lignes']), 8)
        self.assertEqual([ligne['collage'] for ligne in apercu['lignes']],
                         [0, 0, 1, 1, 2, 2, 3, 3])
        self.assertEqual([ligne['index'] for ligne in apercu['lignes']], list(range(8)))
        self.assertEqual(apercu['lignes'][0]['champs'],
                         {'priorite': 0, 'nouveau_projet': {'nom': 'Courses', 'priorite': 2}})
        self.assertEqual(apercu['lignes'][4]['champs'], {'priorite': 0, 'projet_id': 5})
        self.assertEqual(apercu['projets_nouveaux'],
                         [{'nom': n, 'priorite': 2, 'ressemble_a': None}
                          for n in ('Courses', 'Chantier Settat', 'Idées')])

    def test_une_date_passee_reste_passee_dans_une_liste_seulement(self):
        """Fondateur, 02/01/2027 : 60 jours ; phrase seule, répétition et année écrite : inchangées."""
        le4, dix = date(2027, 1, 4), time(10)

        def lues(texte):
            return [(lig['champs'].get('echeance') or lig['champs'].get('jour_prevu'), 'date_passee' in lig['alertes'])
                    for lig in decouper_collage(texte, le4, dix)['lignes']]
        self.assertEqual(
            lues('- Payer le loyer avant le 03/01\n- Relancer Ali le 28 décembre\n- Visite le 05/11\n- Salon le 04/11\n'
                 '- Appeler le 04/01\n- Assurance chaque année le 03/01\n- Bilan le 03/01/2028'),
            [('2027-01-03', True), ('2026-12-28', True), ('2026-11-05', True), ('2027-11-04', False),
             ('2027-01-04', False), ('2028-01-03', False), ('2028-01-03', False)])
        self.assertEqual(lues('Payer le loyer avant le 03/01'), [('2028-01-03', False)])
        relue = decouper_collage('Payer le loyer avant le 03/01', le4, dix, liste=True)['lignes'][0]
        self.assertEqual(relue['champs']['echeance'], '2027-01-03')

    def test_dix_collages_et_le_onzieme_est_refuse(self):
        dix = [f'Liste {i}\nUne\nDeux' for i in range(10)]
        self.assertEqual(erreurs_limites(dix), {})
        apercu = coller(dix)
        self.assertEqual(len(apercu['projets_communs']), 10)
        self.assertEqual(len(apercu['lignes']), 20)
        self.assertEqual(erreurs_limites(dix + ['Onze\nUne\nDeux']),
                         {'texte': ['10 collages au plus par aperçu.']})

    def test_deux_cents_lignes_et_la_deux_cent_unieme_est_refusee(self):
        texte = '\n'.join(f'Tâche numéro {i}' for i in range(200))
        self.assertEqual(erreurs_limites(texte), {})
        apercu = coller(texte, projet_impose={'id': 5, 'nom': 'Maison', 'nouveau': False})
        self.assertEqual(len(apercu['lignes']), 200)
        self.assertEqual(
            erreurs_limites(texte + '\nEn trop'),
            {'texte': ['Liste trop longue : 200 lignes au plus (ici 201). Colle-la en deux fois.']})
        self.assertEqual(erreurs_limites('x' * 20001),
                         {'texte': ['20 000 caractères au plus.']})

    def test_dix_nouveaux_projets_limite_exposee_par_projets_nouveaux(self):
        apercu = coller([f'Projet {i}\nUne\nDeux' for i in range(3)])
        self.assertEqual(len(apercu['projets_nouveaux']), 3)

    def test_puces_cases_et_deja_faite(self):
        apercu = coller('- [x] Payer loyer\n- [ ] Appeler Karim demain\n1. Envoyer devis\n'
                        '• Réserver\n☑ Imprimer\n☐ Relire\n3.5 kWc à commander',
                        projet_impose={'id': 5, 'nom': 'Maison', 'nouveau': False})
        self.assertEqual(titres(apercu), ['Payer loyer', 'Appeler Karim', 'Envoyer devis',
                                          'Réserver', 'Imprimer', 'Relire',
                                          '3.5 kWc à commander'])
        self.assertEqual([ligne['deja_faite'] for ligne in apercu['lignes']],
                         [True, False, False, False, True, False, False])
        self.assertEqual([ligne['cochee'] for ligne in apercu['lignes']],
                         [False, True, True, True, False, True, True])
        self.assertEqual(apercu['lignes'][1]['champs']['jour_prevu'], '2026-11-18')

    def test_export_whatsapp_horodatage_et_auteur_retires(self):
        apercu = coller('[17/11/2026, 09:14] Reda: appeler Karim demain\n'
                        '[17/11/26, 09:15:02] Reda: envoyer devis lundi\n'
                        '17/11/2026 09:16 - Reda: relancer banque demain')
        self.assertEqual(titres(apercu), ['appeler Karim', 'envoyer devis', 'relancer banque'])
        self.assertEqual([ligne['champs'] for ligne in apercu['lignes']],
                         [{'priorite': 0, 'jour_prevu': jour} for jour in (j(18), j(23), j(18))])
        self.assertEqual([ligne['alertes'] for ligne in apercu['lignes']], [[], [], []])
        self.assertEqual([p['source'] for p in apercu['projets_communs']], [])

    def test_lignes_vides_et_ponctuation_seule_retirees(self):
        apercu = coller('---\n\n***\n  \nPremière tâche\n…\n- \nSeconde tâche',
                        projet_impose={'id': 5, 'nom': 'Maison', 'nouveau': False})
        self.assertEqual(titres(apercu), ['Première tâche', 'Seconde tâche'])
        self.assertEqual(coller('')['lignes'], [])
        self.assertEqual(coller('\n \n---\n')['lignes'], [])

    def test_titre_de_groupe_donne_son_projet_aux_lignes_suivantes(self):
        apercu = coller('Maison :\nPeindre\nPoncer #Polydesign\nBricolage:\nVisser')
        champs = [ligne['champs'] for ligne in apercu['lignes']]
        self.assertEqual(titres(apercu), ['Peindre', 'Poncer', 'Visser'])
        self.assertEqual(champs[0]['projet_id'], 5)
        self.assertEqual(champs[1]['projet_id'], 3)
        self.assertEqual(champs[2]['nouveau_projet'], {'nom': 'Bricolage', 'priorite': 2})
        self.assertEqual(apercu['projets_communs'], [])
        self.assertEqual(apercu['projets_nouveaux'], [{'nom': 'Bricolage', 'priorite': 2, 'ressemble_a': None}])

    def _projets_par_ligne(self, apercu):
        noms = {5: 'Maison', 3: 'Polydesign'}
        sortie = []
        for ligne in apercu['lignes']:
            champs = ligne['champs']
            nom = champs.get('nouveau_projet', {}).get('nom') or noms.get(champs.get('projet_id'))
            sortie.append((ligne['titre'], nom))
        return sortie

    def test_r2_004_liste30_comme_dans_notes_sept_groupes_nommes(self):
        texte = (Path(__file__).parent / 'donnees' / 'liste30.txt').read_text(encoding='utf-8')
        apercu = coller(texte)
        groupes = {}
        for titre, nom in self._projets_par_ligne(apercu):
            groupes.setdefault(nom, []).append(titre)
        self.assertEqual(list(groupes), [
            'Villa Benjelloun Dar Bouazza', 'Hôtel Atlas Marrakech', 'Pompage Ferme Berrechid',
            'Boulangerie Ain Sebaa', 'Admin', 'Recrutement', 'Divers'])
        self.assertEqual([len(t) for t in groupes.values()], [3, 4, 4, 2, 4, 2, 9])
        self.assertEqual(len(apercu['lignes']), 28)
        self.assertNotIn('Recrutement', titres(apercu))  # un titre n'est jamais une tâche
        self.assertTrue(groupes['Admin'][0].startswith('payer la CNSS'))
        self.assertEqual(apercu['projets_communs'], [])
        self.assertEqual(len(apercu['projets_nouveaux']), 7)

    def test_r3_043_un_titre_de_groupe_retrouve_le_projet_qui_commence_ainsi(self):
        # « Recrutement » colle sous « Recrutement technicien » (et pas « Nouveau projet : Recrutement » à côté)
        texte = (Path(__file__).parent / 'donnees' / 'liste30.txt').read_text(encoding='utf-8')
        projets = PROJETS + (ProjetConnu(31, 'Recrutement technicien', 'actif', 3),
                             ProjetConnu(32, 'Administratif', 'actif', 4))
        apercu = coller(texte, projets=projets)
        par_titre = {ligne['titre']: ligne['champs'] for ligne in apercu['lignes']}
        self.assertEqual(par_titre["publier l'annonce technicien"].get('projet_id'), 31)
        cnss = next(champs for titre, champs in par_titre.items() if titre.startswith('payer la CNSS'))
        self.assertEqual(cnss.get('projet_id'), 32)
        noms_nouveaux = [p['nom'] for p in apercu['projets_nouveaux']]
        self.assertNotIn('Recrutement', noms_nouveaux)
        self.assertNotIn('Admin', noms_nouveaux)
        self.assertEqual(len(noms_nouveaux), 5)

    def test_r3_043_la_premiere_ligne_retrouve_aussi_le_projet_par_son_debut(self):
        projets = PROJETS + (ProjetConnu(31, 'Recrutement technicien', 'actif', 3),)
        apercu = coller('Recrutement\npublier l’annonce\nappeler les candidats', projets=projets)
        self.assertEqual([(c['id'], c['nouveau']) for c in apercu['projets_communs']], [(31, False)])
        self.assertEqual(apercu['projets_nouveaux'], [])

    def test_r3_043_un_debut_partage_par_deux_projets_ne_rattache_a_aucun(self):
        # la règle de R2-003 : le préfixe d'UN SEUL projet ouvert ; à deux, le groupe reste un nouveau projet
        projets = PROJETS + (ProjetConnu(31, 'Recrutement technicien', 'actif', 3),
                             ProjetConnu(33, 'Recrutement commercial', 'actif', 5))
        apercu = coller('Recrutement :\npublier l’annonce\nappeler les candidats', projets=projets)
        self.assertEqual({ligne['champs'].get('nouveau_projet', {}).get('nom') for ligne in apercu['lignes']},
                         {'Recrutement'})
        # un projet archivé n'est jamais pris par son début
        archive = coller('Vieux :\nranger\ntrier', projets=PROJETS + (ProjetConnu(9, 'Vieux dossiers', 'archive', 1),))
        self.assertEqual(archive['lignes'][0]['champs'].get('nouveau_projet'), {'nom': 'Vieux', 'priorite': 2})

    def test_r4_26_un_nom_proche_d_un_projet_existant_est_signale_jamais_fusionne(self):
        projets = PROJETS + (ProjetConnu(41, 'Pompage Douar Ouled Saleh', 'actif', 3),)
        apercu = coller('Pompage Ouled Saleh :\nposer la pompe\ntirer le câble', projets=projets)
        # jamais de fusion silencieuse : le groupe reste un NOUVEAU projet…
        self.assertEqual({ligne['champs'].get('nouveau_projet', {}).get('nom') for ligne in apercu['lignes']},
                         {'Pompage Ouled Saleh'})
        # … et l'aperçu dit à quel projet existant il ressemble (l'écran propose « Utiliser »)
        proche = {'id': 41, 'nom': 'Pompage Douar Ouled Saleh'}
        self.assertEqual(apercu['projets_nouveaux'],
                         [{'nom': 'Pompage Ouled Saleh', 'priorite': 2, 'ressemble_a': proche}])
        # la première ligne (projet commun) le dit aussi
        commun = coller('Pompage Ouled Saleh\nposer la pompe\ntirer le câble', projets=projets)['projets_communs'][0]
        self.assertEqual((commun['nouveau'], commun['ressemble_a']), (True, proche))

    def test_r4_26_la_ressemblance_ses_regles(self):
        def ressemble(nom, *existants):
            projets = tuple(ProjetConnu(50 + i, n, s, i) for i, (n, s) in enumerate(existants))
            return coller(f'{nom} :\nune ligne\nune autre', projets=projets)['projets_nouveaux'][0]['ressemble_a']
        # dans l'autre sens (le nouveau a un mot de plus), accents, casse et petits mots ignorés
        self.assertEqual(ressemble('Ecole Al Manar de Salé', ('École Al-Manar', 'actif')),
                         {'id': 50, 'nom': 'École Al-Manar'})
        self.assertEqual(ressemble('Chantier Tazi villa', ('chantier TAZI', 'en_pause')),
                         {'id': 50, 'nom': 'chantier TAZI'})
        # un seul mot en commun : rien (« Villa » n'est pas « Villa Benali »)
        self.assertIsNone(ressemble('Villa Atlas', ('Villa Benali', 'actif')))
        # deux candidats aussi proches : rien (jamais un choix au hasard)
        self.assertIsNone(ressemble('Pompage Ouled', ('Pompage Ouled Saleh', 'actif'), ('Pompage Ouled Ali', 'actif')))
        # le plus proche l'emporte (un nom qui CONTIENT le nouveau d'un seul tenant est déjà pris par R3-043)
        self.assertEqual(ressemble('Pompage Ouled Saleh', ('Pompage Douar Ouled Saleh', 'actif'),
                                   ('Pompage Saleh', 'actif')),
                         {'id': 50, 'nom': 'Pompage Douar Ouled Saleh'})
        # un projet archivé ne se propose jamais
        self.assertIsNone(ressemble('Pompage Ouled Saleh', ('Pompage Douar Ouled Saleh', 'archive')))
        # un nouveau projet sans parent proche : `null`, la clé est toujours là
        self.assertIsNone(ressemble('Bricolage maison', ('Polydesign', 'actif')))

    def test_r2_004_un_titre_sans_deux_points_suivi_de_lignes_a_tiret(self):
        apercu = coller('Villa\n- poser les rails\n- câbler\nHôtel Atlas\n- relancer\n- visiter')
        self.assertEqual(self._projets_par_ligne(apercu), [
            ('poser les rails', 'Villa'), ('câbler', 'Villa'), ('relancer', 'Hôtel Atlas'), ('visiter', 'Hôtel Atlas')])
        self.assertEqual(apercu['projets_communs'], [])

    def test_r2_004_un_titre_precede_d_une_ligne_vide(self):
        apercu = coller('Courses\nlait\npain\n\nBricolage\nvis\nclous')
        self.assertEqual(self._projets_par_ligne(apercu), [
            ('lait', 'Courses'), ('pain', 'Courses'), ('vis', 'Bricolage'), ('clous', 'Bricolage')])

    def test_r2_004_sans_structure_rien_ne_change(self):
        # une marque en majuscule au milieu d'une liste de courses reste une tâche
        apercu = coller('Courses\nlait\nNutella\nbeurre\npain')
        self.assertEqual([c['nom'] for c in apercu['projets_communs']], ['Courses'])
        self.assertEqual(titres(apercu), ['lait', 'Nutella', 'beurre', 'pain'])
        # deux blocs de deux lignes : pas un titre
        bloc = coller('Appeler Karim\nRelancer Salma\n\nPayer\nlait')
        self.assertIn('Payer', titres(bloc))

    def test_r2_004_un_titre_avec_date_ou_puce_reste_une_tache(self):
        apercu = coller('Villa\n- câbler\nRelancer demain\n- devis\n- facture')
        self.assertIn('Relancer', titres(apercu))
        self.assertEqual(self._projets_par_ligne(apercu)[1], ('Relancer', 'Villa'))

    def test_r2_004_les_points_en_retrait_restent_une_check_list(self):
        apercu = coller('Villa\n- câbler\nPréparer la valise\n    - passeport\n    - chargeur')
        self.assertEqual([ligne['etape_de'] for ligne in apercu['lignes']], [None, None, 1, 1])
        self.assertEqual(titres(apercu)[1], 'Préparer la valise')

    def test_derniere_ligne_avec_deux_points_reste_une_tache(self):
        apercu = coller('Une chose\nUne autre\nPenser à :',
                        projet_impose={'id': 5, 'nom': 'Maison', 'nouveau': False})
        self.assertEqual(titres(apercu), ['Une chose', 'Une autre', 'Penser à :'])

    def test_premiere_ligne_pas_un_projet_si_une_condition_manque(self):
        cas = {
            'puce': '- Courses\nLait\nPain',
            'jeton reconnu': 'Appeler demain\nLait\nPain',
            'trop longue': 'C' * 61 + '\nLait\nPain',
            'une seule ligne derrière': 'Courses\nLait',
            'titre de groupe': 'Courses :\nLait\nPain',
        }
        for nom, texte in cas.items():
            with self.subTest(nom):
                self.assertEqual(coller(texte)['projets_communs'], [])

    def test_une_liste_de_taches_sans_titre_ne_perd_pas_sa_premiere(self):
        # semaine simulée : « Demander le devis… » devenait le NOM d'un projet et n'était plus une tâche
        apercu = coller('Demander le devis assurance\nTrier les factures\nAppeler la mairie')
        self.assertEqual(apercu['projets_communs'], [])
        self.assertEqual(titres(apercu), ['Demander le devis assurance', 'Trier les factures', 'Appeler la mairie'])
        for texte in ('Chantier Benali\nAppeler Karim\nTrier les factures',
                      'Préparer le salon\n- Commander le stand\n- Payer la salle',
                      'Préparer le salon\nStand\nKakémonos'):
            with self.subTest(texte):
                self.assertEqual(len(coller(texte)['projets_communs']), 1)

    def test_premiere_ligne_de_60_caracteres_reste_un_projet(self):
        apercu = coller('C' * 60 + '\nLait\nPain')
        self.assertEqual(len(apercu['projets_communs']), 1)

    def test_points_de_check_list_par_retrait(self):
        apercu = coller('Acheter\n    lait\n    pain\nAppeler\n\tKarim\n    suivant',
                        projet_impose={'id': 5, 'nom': 'Maison', 'nouveau': False})
        self.assertEqual([ligne['etape_de'] for ligne in apercu['lignes']],
                         [None, 0, 0, None, 3, 3])

    def test_retrait_d_un_espace_ne_suffit_pas(self):
        apercu = coller('Acheter\n lait',
                        projet_impose={'id': 5, 'nom': 'Maison', 'nouveau': False})
        self.assertEqual([ligne['etape_de'] for ligne in apercu['lignes']], [None, None])

    def test_doublons_avec_une_tache_ouverte_et_dans_la_liste(self):
        apercu = coller('Appeler Karim\nappeler  KARIM\nPayer\npayer',
                        taches_ouvertes=[(11, 'Payer', 5)],
                        projet_impose={'id': 5, 'nom': 'Maison', 'nouveau': False})
        lignes = apercu['lignes']
        self.assertEqual([ligne['doublon_de'] for ligne in lignes], [None, None, 11, 11])
        self.assertEqual([ligne['doublon_de_ligne'] for ligne in lignes], [None, 0, None, None])
        self.assertEqual([ligne['cochee'] for ligne in lignes], [True, False, False, False])

    def test_meme_titre_dans_deux_projets_n_est_pas_un_doublon(self):
        ouvertes = [(11, 'Commander panneaux', 7), (12, 'Lait', 7)]
        apercu = coller('Chantier Benali:\n- Commander panneaux\n- Appeler Ali lundi\n'
                        'Chantier Sami:\n- Commander panneaux\n- Appeler Ali jeudi',
                        taches_ouvertes=ouvertes)
        lignes = apercu['lignes']
        self.assertEqual([ligne['cochee'] for ligne in lignes], [True] * 4)
        self.assertEqual([(ligne['doublon_de'], ligne.get('doublon_de_ligne')) for ligne in lignes],
                         [(None, None)] * 4)
        # Sans projet : le titre seul suffit.
        lait = coller('lait\nlait', taches_ouvertes=ouvertes)['lignes'][-1]
        self.assertEqual((lait['doublon_de'], lait['cochee']), (12, False))

    def test_projet_suggere_sans_ia(self):
        texte = 'Tâche demain\nPeindre la maison\nAppeler Polydesign et la Maison\nRien'
        sans = decouper_collage(texte, MARDI[0], MARDI[1], projets=PROJETS)
        suggeres = [ligne['projet_suggere'] for ligne in sans['lignes']]
        self.assertEqual(suggeres, [None, {'id': 5, 'nom': 'Maison'}, None, None])
        # Un projet déjà posé (ici imposé) supprime toute suggestion.
        pose = decouper_collage(texte, MARDI[0], MARDI[1], projets=PROJETS,
                                projet_impose={'id': 9, 'nom': 'Autre', 'nouveau': False})
        self.assertTrue(all(ligne['projet_suggere'] is None for ligne in pose['lignes']))

    def test_ligne_avec_son_projet_garde_le_sien(self):
        apercu = coller('Courses\nLait #Maison\nPain')
        self.assertEqual(apercu['lignes'][0]['champs']['projet_id'], 5)
        self.assertEqual(apercu['lignes'][1]['champs']['nouveau_projet']['nom'], 'Courses')

    def test_une_ligne_sans_titre_est_decochee_avec_son_erreur(self):
        apercu = coller('demain\nPain\nLait',
                        projet_impose={'id': 5, 'nom': 'Maison', 'nouveau': False})
        premiere = apercu['lignes'][0]
        self.assertEqual((premiere['titre'], premiere['cochee']), ('', False))
        self.assertIn('titre', premiere['erreurs'])

    def test_jetons_et_alertes_de_chaque_ligne(self):
        apercu = coller('Appeler Karim demain #SiteWeb\nPayer facture le 31/11',
                        projet_impose={'id': 5, 'nom': 'Maison', 'nouveau': False})
        self.assertEqual([j_['type'] for j_ in apercu['lignes'][0]['jetons']], ['jour', 'projet'])
        self.assertEqual(apercu['lignes'][1]['alertes'], ['date_invalide'])
        self.assertEqual(apercu['lignes'][0]['champs']['nouveau_projet']['priorite'], 2)

    def test_un_seul_texte_ou_une_liste_de_textes(self):
        self.assertEqual(coller('Courses\nLait\nPain')['projets_communs'][0]['collage'], 0)


class ChecklistDUneLigneTests(unittest.TestCase):
    """Critique serveur n° 1 — les points d'une ligne collée : un point vide (« - demain » une fois la date lue)
    ou de 256 à 280 caractères ne fait plus refuser TOUT le collage (`_checklist` ignore le vide, coupe à 255).
    Le schéma publié dit la même chose (enfant sans `minLength`, `maxLength` 280) : api-fuzz joue `--mode all`."""

    def test_point_vide_ou_long_accepte(self):
        from apps.taches.serializers.saisie import valider_lignes
        [ligne] = valider_lignes([{'titre': 'Chantier Benali', 'checklist': ['poser les rails', '', '  ', 'x' * 280]}])
        self.assertEqual(ligne['checklist'], ['poser les rails', '', '', 'x' * 280])

    def test_point_au_dela_de_280_refuse_sous_la_ligne(self):
        from rest_framework.exceptions import ValidationError

        from apps.taches.serializers.saisie import valider_lignes
        with self.assertRaises(ValidationError) as refus:
            valider_lignes([{'index': 2, 'titre': 'Chantier', 'checklist': ['x' * 281]}])
        self.assertIn('checklist', refus.exception.detail['lignes']['2'])


class PlanCollePlanTests(unittest.TestCase):
    """TCH40 — `decouper_plan` : liste collée de « Planifier le projet » (spec-4 §B)."""

    def test_exemple_de_l_api(self):
        plan = decouper_plan('Études :\nVisite\n- photos\n◆ Mise en service')
        self.assertEqual(plan, {'sections': [{'nom': 'Études', 'taches': [
            {'titre': 'Visite', 'jalon': False, 'sous_taches': ['photos']},
            {'titre': 'Mise en service', 'jalon': True, 'sous_taches': []}]}]})

    def test_jalon_par_mot_et_etoile_comme_tiret(self):
        plan = decouper_plan('Pose:\nJalon: Réception\nCâbler\n* test 1\n* test 2\n\n  \nFinir')
        taches = plan['sections'][0]['taches']
        self.assertEqual([t['titre'] for t in taches], ['Réception', 'Câbler', 'Finir'])
        self.assertEqual([t['jalon'] for t in taches], [True, False, False])
        self.assertEqual(taches[1]['sous_taches'], ['test 1', 'test 2'])

    def test_tirets_sous_une_tache_a_tiret_sont_des_taches_soeurs(self):
        """TT-39 : « Achats: / - Panneaux / - Onduleur » = 2 tâches ; sous une tâche sans tiret, une sous-tâche."""
        plan = decouper_plan('Achats:\n- Panneaux\n- Onduleur\nÉtudes :\n- Plan\nVisite\n- photos')
        self.assertEqual([[(t['titre'], t['sous_taches']) for t in s['taches']] for s in plan['sections']],
                         [[('Panneaux', []), ('Onduleur', [])], [('Plan', []), ('Visite', ['photos'])]])

    def test_plusieurs_etapes_et_taches_avant_la_premiere(self):
        plan = decouper_plan('Réserver le stand\nÉtudes:\nVisite\nMontage :\nPoser')
        self.assertEqual([s['nom'] for s in plan['sections']], [None, 'Études', 'Montage'])
        self.assertEqual(plan['sections'][0]['taches'][0]['titre'], 'Réserver le stand')

    def test_rien_n_est_analyse_en_dates(self):
        plan = decouper_plan('Étape:\nAppeler demain à 15h #Maison')
        self.assertEqual(plan['sections'][0]['taches'][0]['titre'], 'Appeler demain à 15h #Maison')

    def test_vide_et_limite_de_200_lignes(self):
        self.assertEqual(decouper_plan(''), {'sections': []})
        texte = '\n'.join(f'Tâche {i}' for i in range(200))
        self.assertEqual(erreurs_limites_plan(texte), {})
        self.assertEqual(len(decouper_plan(texte)['sections'][0]['taches']), 200)
        self.assertEqual(
            erreurs_limites_plan(texte + '\nde trop'),
            {'texte': ['Liste trop longue : 200 lignes au plus (ici 201). Colle-la en deux fois.']})


if __name__ == '__main__':
    unittest.main()
