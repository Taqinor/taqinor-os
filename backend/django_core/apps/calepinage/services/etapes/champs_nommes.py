"""LOT22 — le NOM que l'écran donne à un champ qu'une omission réclame.

Un bloc OMIS (``batterie``, ``hors_reseau``, ``autoconsommation``) porte un
``motif_absence`` que l'écran affiche tel quel (``MotifAbsence.jsx``) et que la
section « autoconsommation » du rapport imprime telle quelle
(``rapport/autoconsommation.py``). Une clé (``seuils.veille_pct``), un chemin
(``batterie.reserve_backup_kwh``) ou un nom de réglage n'y a pas sa place : la
phrase dit le mot que porte le champ à l'écran.

Ce n'est PAS le contrat « Champ manquant : « chemin » » de l'étape de cascade
(``etapes.etape_omise``) : celui-là est une donnée relue par ``a_renseigner.py``
et ne change pas. Aucun code ne relit le motif d'un BLOC ; il ne porte donc
que du français.

Un champ dont l'écran n'a pas de nom (une entrée interne : production, courbe
de charge…) n'est pas nommé : la phrase s'arrête au motif, qui dit déjà ce
qui manque. Jamais la clé à sa place.
"""
from __future__ import annotations

import re

from apps.calepinage.services.groupe_appoint import LIBELLES as LIBELLES_GROUPE
from apps.calepinage.services.hors_reseau import LIBELLES_SEUILS

#: Le mot de l'écran → d'où il vient (une ligne par champ).
_NOMS = {
    # PanneauBatterie.jsx — case « Le site est hors réseau » et champ « Jours d’autonomie ».
    'actif': 'Le site est hors réseau',
    'jours_autonomie': 'Jours d’autonomie',
    # PanneauBatterie.jsx — la liste « Stratégie ».
    'strategie': 'Stratégie',
    # PanneauBatterie.helpers.js::CHAMPS_BATTERIE (sans l'unité entre parenthèses).
    'packs': 'Nombre de packs',
    'seuil_effacement_kw': 'Seuil d’effacement',
    'reserve_backup_kwh': 'Réserve de secours',
    'heures_charge': 'Heures de charge',
    'heures_decharge': 'Heures de décharge',
    # SecoursBatterie.jsx (champ « Durée de coupure à tenir (heures) », légende « Appareils à tenir pendant une
    # coupure »)
    # et FenetresBatterie.jsx (champ « Part de la consommation qu’on accepte d’effacer (%) », sans l'unité).
    'duree_secours_h': 'Durée de coupure à tenir',
    'appareils': 'Appareils à tenir pendant une coupure',
    'part_effacable_pct': 'Part de la consommation qu’on accepte d’effacer',
    'plafond_effacable_kw': 'Puissance effaçable maximale',
    # La fiche produit de la batterie, où l'on saisit ces deux valeurs (ProduitForm.jsx : « Capacité utilisable (kWh) »,
    # « Profondeur de décharge — plage utile (%) », sans l'unité). Le rendement aller-retour n'a AUCUN champ de saisie
    # à l'écran : il n'est pas nommé (jamais un nom inventé, jamais la clé).
    'capacite_utile_kwh': 'Capacité utilisable',
    'dod_pct': 'Profondeur de décharge — plage utile',
    # Raccordement.helpers.js — les libellés de l'écran Raccordement.
    'plafond_injection_kw': 'Plafond d’injection',
    'plafond_injection_justification': 'Justification du plafond',
    'plafond_soutirage_kw': 'Plafond de soutirage',
    'plafond_soutirage_justification': 'Justification du soutirage',
    # TarificationSection.jsx::LIBELLES_CHAMPS.
    'tou_heures': 'Tranche de chaque heure',
}

#: Un réglage de la simulation que l'écran des réglages nomme (``ReglagesSimulation.jsx``) ; l'intitulé
#: est celui du rapport. ``serie.colonne_energie`` (entrée interne) n'a pas de nom : jamais nommé.
_CHEMINS_RAPPORT = ('simulation.resolution_minutes',)

_INDEX = re.compile(r'\[[^\]]*\]')

#: PanneauBatterie.helpers.js::LIBELLES_APPAREIL — « Puissance en marche de l’appareil 2 ».
_LIBELLES_APPAREIL = {
    'nom': 'Nom', 'puissance_continue_kw': 'Puissance en marche',
    'puissance_pointe_kw': 'Puissance au démarrage', 'quantite': 'Quantité',
}
_APPAREIL = re.compile(r'(?:^|\.)appareils\[(\d+)\](?:\.(\w+))?$')
_FENETRE = re.compile(r'(?:^|\.)fenetres\.(charge|decharge)\[(\d+)\]')


def _ordinal(rang):
    return '1re' if rang == 1 else f'{rang}e'


def _nom_du_champ(chemin):
    """Le nom que l'écran donne au champ ``chemin``, ou ``''`` s'il n'en a pas."""
    brut = str(chemin or '').strip()
    appareil = _APPAREIL.search(brut)
    if appareil:
        rang = int(appareil.group(1)) + 1
        mot = _LIBELLES_APPAREIL.get(appareil.group(2) or '')
        return f'{mot} de l’appareil {rang}' if mot else f'L’appareil {rang}'
    fenetre = _FENETRE.search(brut)
    if fenetre:
        genre = 'charge' if fenetre.group(1) == 'charge' else 'décharge'
        return f'La {_ordinal(int(fenetre.group(2)) + 1)} fenêtre de {genre}'
    sans = _INDEX.sub('', brut)
    if not sans:
        return ''
    if sans in _CHEMINS_RAPPORT:
        from apps.calepinage.services.rapport.champs_lisibles import (
            INTITULES_CHEMINS)

        return INTITULES_CHEMINS.get(sans, '')
    morceaux = sans.split('.')
    feuille = morceaux[-1]
    if 'seuils' in morceaux[:-1]:
        return LIBELLES_SEUILS.get(feuille, '')
    if 'groupe' in morceaux[:-1]:
        return LIBELLES_GROUPE.get(feuille, '')
    return _NOMS.get(feuille, '')


def a_renseigner(chemin):
    """``« À renseigner : <nom>. »`` pour le champ nommé, ``''`` sinon."""
    nom = _nom_du_champ(chemin)
    return f'À renseigner : {nom}.' if nom else ''


def avec_champ(motif, chemin):
    """Le motif d'un bloc omis, suivi du NOM du champ à renseigner s'il en a un."""
    texte = str(motif).strip()
    suite = a_renseigner(chemin)
    return f'{texte} {suite}' if suite else texte
