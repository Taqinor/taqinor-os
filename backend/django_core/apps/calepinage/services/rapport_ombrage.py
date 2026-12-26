"""CALX317 — le RAPPORT D'OMBRAGE AUTONOME : par pan, la matrice 12×24, le
profil d'horizon et la carte de chaleur déposée par le navigateur (CALX302).

LE CONSTAT
----------
L'ombrage vit en trois morceaux jamais réunis : la matrice 12×24
(``roof_layout.shading12x24``, exportée en CSV par
``services/export_csv.py:144-166``), l'accès solaire par module
(``roof_layout.zones[].geometry.solarAccess.values``, lu par
``services/ombrage_chaines.py``) et le profil d'horizon
(``views/horizon.py:123-127``) — aucune pièce imprimable ne les rassemble.

CE QUE CE RAPPORT ASSEMBLE — LU, JAMAIS RECALCULÉ
====================================================
Un bloc PAR PAN : kWc, module et nombre (``resultat['pose']['pans']``),
inclinaison et azimut, accès solaire moyen et minimum (LUS dans
``roof_layout.zones[].geometry.solarAccess.values`` via
``services/ombrage_chaines.acces_par_module`` quand le document les porte,
sinon REPLI sur l'accès moyen déjà CALCULÉ par CALX58,
``resultat['ombrage']['par_pan']`` — sans minimum dans ce cas, un minimum
supposé égal à la moyenne mentirait), la chaîne la plus faible du toit
(``resultat['electrique']['chaine_la_plus_faible']``, CALX16) affichée sur
SON pan, et TOF/TSRF (``resultat['production']['par_pan']``, CALX58) ; puis
la matrice 12×24 et ses moyennes MENSUELLES, le profil d'horizon ENREGISTRÉ
(``roof_layout.horizonProfile`` — jamais un nouvel appel PVGIS depuis un
rendu de rapport) et la carte de chaleur déposée (CALX302,
``services/images_document.py``).

LE DIAGRAMME DE COURSE DU SOLEIL (CALX118) N'EST PAS ENCORE LIVRÉ dans ce
dépôt (aucun ``sun_path``/``course du soleil`` trouvé) : la pièce l'omet EN
LE DISANT (``avertissements``), jamais une image inventée à sa place — même
discipline que TOF/TSRF absents.

REFUS SANS MATRICE — LA MÊME PHRASE QUE L'EXPORT CSV
========================================================
``MOTIF_SANS_MATRICE`` est repris MOT POUR MOT de
``services/export_csv.py::_export_ombrage`` (``:270-273``) : deux textes qui
divergeraient pour le même refus tromperaient le lecteur qui compare l'export
et le rapport.

DEUX MÉTHODES QUI NE SE COMPARENT PAS — REFUS EXPLICITE
===========================================================
L'accès solaire d'un pan vient soit d'une MESURE (le document porte
``solarAccess.values`` pour ce pan), soit d'un CALCUL (repli sur
``resultat['ombrage']['par_pan']``, CALX58, quand le document n'a rien
mesuré pour ce pan précis). Un rapport dont les pans mélangent les deux
imprimerait des accès solaires d'origines différentes côte à côte, comme
une seule mesure homogène — il refuse plutôt, EN LE DISANT.

AUCUN MONTANT (D5) — le même pare-feu de coûts que le rapport d'étude
(``services/rapport.verifier_etancheite``, réutilisé, jamais réécrit) est
appliqué au résultat lu ici.
"""
from __future__ import annotations

import datetime
from html import escape

import logging

logger = logging.getLogger(__name__)

__all__ = [
    'CODE_DOCUMENT', 'MOTIF_SANS_MATRICE', 'LIBELLE_METHODE_ACCES',
    'RapportOmbrageRefuse',
    'rendre_rapport_ombrage',
]

CODE_DOCUMENT = 'rapport_ombrage'

#: MOT POUR MOT ``services/export_csv.py::_export_ombrage`` (``:270-273``) —
#: le même refus, jamais un second texte inventé pour ce rapport.
MOTIF_SANS_MATRICE = (
    "Aucune matrice d'ombrage 12 × 24 n'est disponible pour ce "
    'calepinage (aucune ombre tracée, ou matrice incomplète) : '
    "l'export est refusé plutôt que de livrer une grille à moitié "
    'fausse.')

#: Les DEUX méthodes d'accès solaire qu'un bloc peut porter — jamais une
#: troisième devinée. Utilisé pour le motif de refus ET l'en-tête de chaque
#: bloc (« méthode qui a produit ce chiffre »).
LIBELLE_METHODE_ACCES = {
    'mesure': 'accès solaire par module mesuré (valeurs mesurées de chaque module)',
    'calcule': 'accès solaire moyen calculé (résultat de simulation)',
}
LIBELLE_METHODE_MATRICE = 'matrice d’ombrage horaire saisie (12 mois × 24 heures)'
LIBELLE_METHODE_HORIZON = 'profil d’horizon PVGIS enregistré'

#: Le diagramme de course du soleil n'est pas encore livré — omis EN LE
#: DISANT, jamais une image inventée.
AVERTISSEMENT_SANS_COURSE_SOLEIL = (
    'Diagramme de course du soleil non disponible : il '
    'n’est pas encore produit par ce rapport.')


#: P102-13 — origines météo qui disent qu'un masque d'horizon est déjà retiré.
_ORIGINES_EMPLOYEES = ('dem_pvgis', 'profil_mesure', 'saisie')


def _etape_du_calcul(resultat, code):
    """P102-13 — ``(appliquée, motif)`` de l'étape ``code`` des cascades servies,
    ``(None, '')`` quand aucune ne la porte (rien ne s'affirme)."""
    resultat = resultat if isinstance(resultat, dict) else {}
    lignes = (resultat.get('ombrage') or {}).get('par_pan') or ()
    cascades = [resultat.get('cascade')] + [
        ligne.get('cascade') for ligne in lignes if isinstance(ligne, dict)]
    etapes = [e for c in cascades if isinstance(c, dict)
              for e in c.get('etapes') or ()
              if isinstance(e, dict) and e.get('etape') == code]
    if any(etape.get('kwh_apres') is not None for etape in etapes):
        return True, ''
    motifs = [e['motif_omission'] for e in etapes if e.get('motif_omission')]
    return (False, str(motifs[0])) if motifs else (None, '')


def horizon_de_la_simulation(resultat):
    """P102-13 — le masque d'horizon que la SIMULATION a employé : son origine
    météo, ``'conception'`` (étape appliquée sur le profil du document),
    ``'aucun'``, ou ``None`` quand le résultat n'en dit rien."""
    meteo = (resultat or {}).get('meteo') if isinstance(resultat, dict) else None
    meteo = meteo if isinstance(meteo, dict) else {}
    origine = str((meteo.get('horizon') or {}).get('origine') or '')
    if origine in _ORIGINES_EMPLOYEES:
        return origine
    appliquee, _motif = _etape_du_calcul(resultat, 'horizon')
    if appliquee:
        return 'conception'
    return 'aucun' if meteo or appliquee is False else None


def _methodes_employees(rapport):
    """P102-13 — les deux libellés (matrice, horizon) et les notes qui disent ce
    que la simulation a fait de ce que la conception porte."""
    from .rapport.champs_lisibles import motif_lisible

    matrice, horizon, notes = LIBELLE_METHODE_MATRICE, LIBELLE_METHODE_HORIZON, {}
    appliquee, motif = rapport.get('matrice_employee') or (None, '')
    if appliquee is False:
        matrice += ' — non employée par la simulation'
        notes['matrice'] = 'La simulation n’a pas employé cette matrice. %s' % (
            motif_lisible(motif) if motif else '')
    employe = rapport.get('horizon_employe')
    if employe in ('aucun', 'dem_pvgis'):
        horizon += ' — non employé par la simulation'
        notes['horizon'] = (
            'La simulation n’a pas employé ce profil : elle a employé le masque du '
            'modèle de terrain de PVGIS.' if employe == 'dem_pvgis' else
            'La simulation n’a employé aucun masque d’horizon.')
    return matrice, horizon, notes


def _note(texte):
    return '<p class="note">%s</p>' % escape(texte.strip()) if texte else ''


class RapportOmbrageRefuse(ValueError):
    """Le rapport refuse de sortir, et il NOMME la donnée en cause."""

    def __init__(self, message, *, champ=''):
        super().__init__(message)
        self.champ = champ


def _matrice_12x24(roof_layout):
    matrice = (roof_layout or {}).get('shading12x24')
    if not (isinstance(matrice, list) and len(matrice) == 12
            and all(isinstance(mois, list) and len(mois) == 24
                    for mois in matrice)):
        return None
    return matrice


def _moyennes_mensuelles(matrice):
    lignes = []
    for rang, mois in enumerate(matrice, start=1):
        valeurs = [v for v in mois if isinstance(v, (int, float))]
        moyenne = (round(sum(valeurs) / len(valeurs), 3)
                   if valeurs else None)
        lignes.append({'mois': rang, 'moyenne_pct': moyenne})
    return lignes


def _en_pourcent(fraction):
    """ACAL1660 — une fraction d'accès solaire en %, une décimale au plus
    (entier quand la décimale est nulle) ; ``None`` reste ``None``."""
    if not isinstance(fraction, (int, float)) or isinstance(fraction, bool):
        return None
    valeur = round(100.0 * fraction, 1)
    return int(valeur) if valeur.is_integer() else valeur


def _bloc_pan(pan_pose, acces_module, ombrage_par_pan, production_par_pan,
              chaine_faible):
    """Un bloc PAR PAN — LU, jamais recalculé (voir docstring du module)."""
    repere = str(pan_pose.get('pan') or '')
    valeurs_mesurees = [v for v in (acces_module.get(repere) or ())
                        if v is not None]
    methode_acces = None
    acces_moyen = None
    acces_min = None
    if valeurs_mesurees:
        # ACAL1660 — ``solarAccess.values`` est une FRACTION [0 ; 1] : publiée
        # en %, à une décimale au plus (« 89 % », jamais « 0,9 »).
        methode_acces = 'mesure'
        acces_moyen = _en_pourcent(sum(valeurs_mesurees) / len(valeurs_mesurees))
        acces_min = _en_pourcent(min(valeurs_mesurees))
    else:
        ligne_ombrage = ombrage_par_pan.get(repere) or {}
        if ligne_ombrage.get('acces_solaire_moyen_pct') is not None:
            methode_acces = 'calcule'
            acces_moyen = ligne_ombrage.get('acces_solaire_moyen_pct')
            # Un CALCUL ne publie qu'une moyenne : un minimum supposé égal
            # à la moyenne mentirait sur la dispersion réelle du pan.
            acces_min = None

    ligne_prod = production_par_pan.get(repere) or {}
    chaine_sur_ce_pan = (
        chaine_faible if isinstance(chaine_faible, dict)
        and str(chaine_faible.get('pan') or '') == repere else None)

    return {
        'pan': repere,
        'modules': pan_pose.get('modules'),
        'kwc': pan_pose.get('kwc'),
        'azimut_deg': pan_pose.get('azimut_deg'),
        'inclinaison_deg': pan_pose.get('inclinaison_deg'),
        'acces_solaire_moyen_pct': acces_moyen,
        'acces_solaire_min_pct': acces_min,
        'methode_acces': methode_acces,
        'tof': ligne_prod.get('tof'),
        'tsrf': ligne_prod.get('tsrf'),
        'motif_omission_tof': str(
            (ombrage_par_pan.get(repere) or {}).get('motif_omission') or ''),
        'chaine_la_plus_faible': chaine_sur_ce_pan,
    }


def _construire_rapport_ombrage(calepinage, *, langue=None, resultat=None,
                                site=None, identite=None, styles=None,
                                etat=None):
    """Le rapport, prêt à mettre en page — aucune grandeur recalculée.

    ``resultat``/``site``/``identite``/``styles``/``etat`` : déjà lus par
    l'appelant (essais SANS base — même geste que
    ``services/rapport/__init__.py::construire_rapport``) ; ``None`` (par
    défaut) les lit RÉELLEMENT ici.

    Raises:
        RapportOmbrageRefuse: pas de conception, pas de matrice 12×24, ou
            des blocs dont l'accès solaire vient de méthodes incompatibles.
    """
    from . import ombrage_chaines as _ombrage_chaines
    from .documents.gabarit_document import (
        etat_de_conception, identite_du_calepinage, reference_du_dossier,
        styles_de_societe,
    )
    from .documents.libelles_document import libelle, resolution_langue
    from .electrique import TemperaturesInvalides, resultat_calepinage
    from .etapes.thermique import SURFACES_DITES, SURFACES_DITES_DE
    from .feuille_surface_terrain import genre_sans_toit
    from .rapport import RapportRefuse, verifier_etancheite

    roof_layout = getattr(calepinage, 'roof_layout', None)
    if not isinstance(roof_layout, dict) or not roof_layout:
        raise RapportOmbrageRefuse(
            "Aucune conception enregistrée : le rapport d'ombrage se "
            'compose de la conception et du résultat enregistrés, jamais '
            "d'un calcul reconstitué.", champ='roof_layout')

    matrice = _matrice_12x24(roof_layout)
    if matrice is None:
        raise RapportOmbrageRefuse(MOTIF_SANS_MATRICE, champ='shading12x24')

    if resultat is None:
        try:
            resultat = resultat_calepinage(calepinage)
        except TemperaturesInvalides as refus:
            raise RapportOmbrageRefuse(
                str(refus), champ=refus.champ or 'temperatures') from refus
    try:
        # D5 — même pare-feu de coûts que le rapport d'étude, que
        # ``resultat`` vienne d'un calcul RÉEL ou d'un essai (``resultat=``) :
        # un refus reste TOUJOURS ``RapportOmbrageRefuse`` (celui que la vue
        # attrape), jamais l'exception interne du pare-feu.
        verifier_etancheite(resultat)
    except RapportRefuse as refus:
        raise RapportOmbrageRefuse(
            str(refus), champ=refus.champ or 'resultat') from refus

    pans = [p for p in (resultat.get('pose') or {}).get('pans') or ()
            if isinstance(p, dict)]
    # Un champ au sol ou une ombrière seuls ne sont pas un « toit ».
    genre = genre_sans_toit(roof_layout)
    ce_lieu = SURFACES_DITES.get(genre, 'ce toit')
    de_ce_lieu = SURFACES_DITES_DE.get(genre, 'de ce toit')
    if not pans:
        raise RapportOmbrageRefuse(
            'Aucun pan posé : le rapport d’ombrage se rend par pan, et %s '
            'n’en porte aucun.' % ce_lieu, champ='pose')

    acces_module = _ombrage_chaines.acces_par_module(roof_layout)
    ombrage_par_pan = {
        str(ligne.get('pan') or ''): ligne
        for ligne in (resultat.get('ombrage') or {}).get('par_pan') or ()
        if isinstance(ligne, dict)}
    production_par_pan = {
        str(ligne.get('pan') or ''): ligne
        for ligne in (resultat.get('production') or {}).get('par_pan') or ()
        if isinstance(ligne, dict)}
    chaine_faible = (resultat.get('electrique') or {}).get(
        'chaine_la_plus_faible')

    blocs = [_bloc_pan(pan, acces_module, ombrage_par_pan, production_par_pan,
                       chaine_faible)
             for pan in pans]

    methodes = {b['methode_acces'] for b in blocs if b['methode_acces']}
    if len(methodes) > 1:
        raise RapportOmbrageRefuse(
            "Les pans %s publient leur accès solaire par deux "
            'méthodes qui ne se comparent pas (%s) : le rapport refuse de '
            'les imprimer côte à côte plutôt que de laisser croire à une '
            'mesure homogène.'
            % (de_ce_lieu, ' / '.join(sorted(LIBELLE_METHODE_ACCES.get(m, m)
                                             for m in methodes))),
            champ='methode_acces')

    horizon = roof_layout.get('horizonProfile')
    horizon = horizon if isinstance(horizon, dict) else None

    resolution = resolution_langue(calepinage, langue)
    langue_servie = resolution['langue']
    if identite is None:
        identite = identite_du_calepinage(
            calepinage, titre_document=libelle(CODE_DOCUMENT, langue_servie))
    if styles is None:
        styles = styles_de_societe(getattr(calepinage, 'company', None))
    if etat is None:
        etat = etat_de_conception(calepinage)
    if site is None:
        from .. import selectors

        site = selectors.contexte_geographique(calepinage)
    from .provenance_document import provenance_de_simulation

    return {
        'code': CODE_DOCUMENT,
        'reference_pied': reference_du_dossier(
            calepinage, produit_le=(identite or {}).get('produit_le')),
        'calepinage': getattr(calepinage, 'pk', None),
        'langue': langue_servie,
        'resolution_langue': resolution,
        'identite': dict(identite or {}),
        'site': dict(site or {}),
        'styles': dict(styles or {}),
        'etat': dict(etat or {}),
        # ACAL145 — l'empreinte de la SIMULATION, lue par
        # ``provenance_document`` (jamais une clé racine vide).
        'provenance': provenance_de_simulation(resultat),
        'blocs': blocs,
        'methode_acces': next(iter(methodes), None),
        'matrice_12x24': matrice,
        'moyennes_mensuelles': _moyennes_mensuelles(matrice),
        'horizon': horizon,
        'matrice_employee': _etape_du_calcul(resultat, 'ombrage_proche'),
        'horizon_employe': horizon_de_la_simulation(resultat),
        'avertissements': [AVERTISSEMENT_SANS_COURSE_SOLEIL],
    }


def _table_blocs(blocs, langue_libelle, du_lieu='du toit'):
    from .rapport import nombre_tel_que_servi, valeur_imprimable

    lignes = []
    for bloc in blocs:
        methode = LIBELLE_METHODE_ACCES.get(bloc['methode_acces'],
                                            'non disponible')
        tof = (nombre_tel_que_servi(bloc['tof'])
               if bloc['tof'] is not None else '—')
        tsrf = (nombre_tel_que_servi(bloc['tsrf'])
                if bloc['tsrf'] is not None else '—')
        note_tof = ('<div class="note">%s</div>' % escape(
            bloc['motif_omission_tof'])
            if bloc['tof'] is None and bloc['motif_omission_tof'] else '')
        chaine = bloc.get('chaine_la_plus_faible')
        bloc_chaine = ''
        if chaine:
            bloc_chaine = (
                '<p class="note">Chaîne la plus faible %s : chaîne %s '
                '— accès solaire %s %% (raison : %s)</p>'
                % (escape(du_lieu),
                   escape(str(chaine.get('chaine_affichee', chaine.get('chaine', '')))),
                   valeur_imprimable(_en_pourcent(chaine.get('acces_solaire'))),
                   escape(str(chaine.get('raison', '')))))
        lignes.append(
            '<section class="bloc-pan"><h3>Pan %s</h3>'
            '<table class="generique">'
            '<tr><th>Modules</th><td>%s</td></tr>'
            '<tr><th>Puissance (kWc)</th><td>%s</td></tr>'
            '<tr><th>Azimut (°)</th><td>%s</td></tr>'
            '<tr><th>Inclinaison (°)</th><td>%s</td></tr>'
            '<tr><th>Accès solaire moyen (%%)</th><td>%s</td></tr>'
            '<tr><th>Accès solaire minimum (%%)</th><td>%s</td></tr>'
            '<tr><th>TOF</th><td>%s%s</td></tr>'
            '<tr><th>TSRF</th><td>%s</td></tr>'
            '<tr><th>Méthode de l’accès solaire</th><td>%s</td></tr>'
            '</table>%s</section>'
            % (escape(bloc['pan']),
               nombre_tel_que_servi(bloc['modules']),
               nombre_tel_que_servi(bloc['kwc']),
               nombre_tel_que_servi(bloc['azimut_deg']),
               nombre_tel_que_servi(bloc['inclinaison_deg']),
               (nombre_tel_que_servi(bloc['acces_solaire_moyen_pct'])
                if bloc['acces_solaire_moyen_pct'] is not None else '—'),
               (nombre_tel_que_servi(bloc['acces_solaire_min_pct'])
                if bloc['acces_solaire_min_pct'] is not None else '—'),
               tof, note_tof, tsrf, escape(methode), bloc_chaine))
    return ''.join(lignes)


def _table_matrice(matrice):
    """ACAL224 — L'UNIQUE table de la matrice 12×24, pour les DEUX rapports
    (rapport d'ombrage autonome et section ombrage du rapport d'étude)."""
    from .rapport import nombre_tel_que_servi

    entete = '<th>Mois</th>' + ''.join(
        '<th>%02dh</th>' % heure for heure in range(24))
    lignes = []
    for rang, mois in enumerate(matrice, start=1):
        cellules = ''.join(
            '<td class="valeur">%s</td>' % (
                nombre_tel_que_servi(round(v, 2))
                if isinstance(v, (int, float)) else '—')
            for v in mois)
        lignes.append('<tr><td>%s</td>%s</tr>' % (rang, cellules))
    return ('<table class="ombrage-matrice generique"><tr>%s</tr>%s</table>'
            % (entete, ''.join(lignes)))


#: ACAL224 — les trois états de la carte de chaleur imprimée.
MOTIF_CARTE_ABSENTE = ('Aucune carte de chaleur déposée : ouvrez l’atelier '
                       'et joignez l’image depuis le panneau Documents.')
MOTIF_CARTE_PERIMEE = ('Carte de chaleur à rejoindre (conception modifiée '
                       'depuis le {date})')
LEGENDE_CARTE = 'Carte de chaleur déposée le {date} pour cette conception'

#: Les stops de la palette « atelier » (bleu nuit → or, accès 0-1, RVB
#: 0-255), miroir serveur de ``exemple.stops_atelier`` du contrat partagé.
#: Plus lue en production depuis ACAL2161 (le rapport n'imprime plus de rampe,
#: l'échelle est dans l'image) : seul le test de contrat la lit.
STOPS_LEGENDE = ((0, (0x1f, 0x3b, 0x73)), (0.3, (0x2f, 0x8f, 0xa8)),
                 (0.5, (0x5e, 0xc4, 0xb6)), (0.72, (0xf3, 0xd3, 0x6a)),
                 (1, (0xf5, 0x9e, 0x0b)))
#: ACAL2161 — UNE seule échelle sur la page : celle que l'image porte déjà
#: (``composerAvecLegende``, apps/web/src/scripts/roofPro11/legendeAcces.ts,
#: peinte avec la palette ACTIVE qui a teint les modules). Le serveur ne sait
#: pas quelle palette a servi et ne retouche jamais une image déposée : il ne
#: dessine plus de rampe sous l'image, la phrase renvoie à celle de l'image.
LEGENDE_ECHELLE_IMAGE = ('Échelle de couleur : celle imprimée dans l’image, '
                         'sous la carte (fixe, de 0 % à l’ombre à 100 % plein '
                         'soleil ; la couleur se lit en valeur absolue, jamais '
                         'relative à ce pan).')
#: ACAL2161 — l'instant (UTC) de la MISE EN PRODUCTION du lot (05/12/2026
#: 23:24) qui a mis le bandeau d'échelle DANS l'image (ACAL1621,
#: ``ajouterLegendeAuPng``, commit 49b195c1a9). Une
#: image jointe avant (ou sans date) n'a aucune échelle : la phrase ci-dessus
#: mentirait et une rampe dessinée par le serveur pourrait ne pas être la
#: sienne (palette inconnue). Elle n'est pas imprimée : motif daté, à
#: rejoindre. Instant du déploiement, pas du commit : une carte jointe entre
#: les deux l'a été par l'ancien code, sans échelle.
IMAGE_AVEC_ECHELLE_DEPUIS = datetime.datetime(
    2026, 12, 5, 23, 24, tzinfo=datetime.timezone.utc)
MOTIF_CARTE_SANS_ECHELLE = ('Carte de chaleur à rejoindre : celle jointe le '
                            '{date} ne porte pas son échelle de couleur. '
                            'Ouvrez l’atelier et joignez de nouveau l’image '
                            'depuis le panneau Documents.')


def _image_porte_son_echelle(moment):
    if moment is None:
        return False
    if moment.tzinfo is None:
        return moment >= IMAGE_AVEC_ECHELLE_DEPUIS.replace(tzinfo=None)
    return moment >= IMAGE_AVEC_ECHELLE_DEPUIS


def _date_de_depot(moment):
    if moment is None:
        return 'date non enregistrée'
    from django.utils import timezone

    if timezone.is_aware(moment):
        moment = timezone.localtime(moment)
    return moment.strftime('%d/%m/%Y')


#: ACAL2161 — la carte tient ENTIÈRE sur sa page. Bornée en largeur seule,
#: une capture haute débordait du bas de la feuille A4 et son échelle, en pied
#: d'image, n'était pas imprimée. 210 mm : la hauteur utile (297 − 24 − 20 de
#: marges) moins le titre et les deux notes ; les proportions sont gardées.
STYLE_CARTE = 'max-width:100%;max-height:210mm'
#: ACAL2161 — quand le bandeau d'échelle est imprimé à part, la carte lui
#: laisse sa place ; le bandeau prend TOUTE la largeur utile, donc son texte
#: (1,2/60 de la largeur de l'image) s'imprime à environ 10 pt quel que soit le
#: format de la capture, au lieu de rétrécir avec une carte très haute.
STYLE_CARTE_SANS_BANDEAU = 'max-width:100%;max-height:190mm'
STYLE_BANDEAU = 'display:block;width:100%'


def _hauteur_bandeau(largeur):
    """Hauteur en px du bandeau d'échelle sous une image de ``largeur`` px :
    miroir de ``hauteurBandeauLegende`` (``legendeAcces.ts``)."""
    return max(3, int(largeur / 60 + 0.5)) * 5


def _carte_et_bandeau(data_uri):
    """``(carte, bandeau)`` en data-URI : les DEUX morceaux de l'image déposée,
    découpés au bord du bandeau d'échelle — les mêmes pixels, aucune échelle
    redessinée. ``None`` quand l'image ne se découpe pas (illisible, ou pas
    assez haute pour porter une carte et son bandeau) : elle reste entière."""
    import base64
    import io

    from PIL import Image

    try:
        image = Image.open(io.BytesIO(base64.b64decode(data_uri.split(',', 1)[1])))
        largeur, hauteur = image.size
        coupe = hauteur - _hauteur_bandeau(largeur)
        if coupe <= _hauteur_bandeau(largeur):
            return None
        morceaux = []
        for boite in ((0, 0, largeur, coupe), (0, coupe, largeur, hauteur)):
            tampon = io.BytesIO()
            image.crop(boite).save(tampon, format='PNG')
            morceaux.append('data:image/png;base64,' + base64.b64encode(
                tampon.getvalue()).decode('ascii'))
    except (OSError, ValueError, IndexError):
        logger.warning('ACAL2161 : bandeau d’échelle non détaché, image '
                       'imprimée entière', exc_info=True)
        return None
    return tuple(morceaux)


def html_carte_de_chaleur(calepinage):
    """ACAL224 — la carte de chaleur à imprimer, pour les DEUX rapports.

    Embarquée seulement si elle a été déposée pour la conception COURANTE
    (``images_document.derniere_image_encodee`` contrôle l'empreinte) ; une
    carte d'une autre conception n'est JAMAIS imprimée à côté de la matrice
    d'aujourd'hui : un motif DATÉ la remplace. Ne lève jamais : une relecture
    impossible rend le motif d'absence.
    """
    from .images_document import (
        derniere_image_encodee, image_est_fraiche, image_recente,
    )

    try:
        piece = image_recente(calepinage, genre='ombrage')
        if piece is None:
            return '<p class="note">%s</p>' % escape(MOTIF_CARTE_ABSENTE)
        date = _date_de_depot(getattr(piece, 'created_at', None))
        if not image_est_fraiche(piece, calepinage):
            return '<p class="note">%s</p>' % escape(
                MOTIF_CARTE_PERIMEE.format(date=date))
        if not _image_porte_son_echelle(getattr(piece, 'created_at', None)):
            return '<p class="note">%s</p>' % escape(
                MOTIF_CARTE_SANS_ECHELLE.format(date=date))
        data_uri = derniere_image_encodee(calepinage, genre='ombrage')
    except Exception:  # image omise, jamais rapport cassé
        logger.warning("html carte de chaleur : échec ignoré, comportement dégradé", exc_info=True)
        import logging

        logging.getLogger(__name__).warning(
            'ACAL224 : carte de chaleur illisible (calepinage %s)',
            getattr(calepinage, 'pk', None))
        return '<p class="note">%s</p>' % escape(MOTIF_CARTE_ABSENTE)
    if not data_uri:
        return '<p class="note">%s</p>' % escape(MOTIF_CARTE_ABSENTE)
    morceaux = _carte_et_bandeau(data_uri)
    carte, style = ((morceaux[0], STYLE_CARTE_SANS_BANDEAU) if morceaux
                    else (data_uri, STYLE_CARTE))
    html = ('<img class="ombrage-image" style="%s" src="%s" '
            'alt="Carte de chaleur d’ombrage">'
            % (style, escape(carte, quote=True)))
    if morceaux:
        html += ('<img class="ombrage-echelle" style="%s" src="%s" '
                 'alt="Échelle de couleur de la carte">'
                 % (STYLE_BANDEAU, escape(morceaux[1], quote=True)))
    return html + ('<p class="note">%s</p><p class="note">%s</p>'
                   % (escape(LEGENDE_CARTE.format(date=date)),
                      escape(LEGENDE_ECHELLE_IMAGE)))


def _table_moyennes_mensuelles(moyennes):
    from .rapport import nombre_tel_que_servi

    lignes = ''.join(
        '<tr><td>%s</td><td>%s</td></tr>'
        % (m['mois'], nombre_tel_que_servi(_en_pourcent(m['moyenne_pct']))
           if m['moyenne_pct'] is not None else '—')
        for m in moyennes)
    # La matrice sert des facteurs [0 ; 1] (1 = plein soleil) : la clé
    # ``moyenne_pct`` porte une FRACTION ; le tableau l'imprime en % (une
    # décimale au plus, virgule française), sous un titre qui dit « accès ».
    return ('<table class="generique"><tr><th>Mois</th>'
            '<th>Accès solaire moyen (%%)</th></tr>%s</table>' % lignes)


def _table_horizon(horizon):
    points = (horizon or {}).get('points') or []
    if not points:
        return '<p class="note">Aucun profil d’horizon enregistré.</p>'
    from .rapport import nombre_tel_que_servi

    lignes = ''.join(
        '<tr><td>%s</td><td>%s</td></tr>'
        % (nombre_tel_que_servi(p.get('azimuthDeg')),
           nombre_tel_que_servi(p.get('heightDeg')))
        for p in points if isinstance(p, dict))
    return ('<table class="generique"><tr><th>Azimut (°)</th>'
            '<th>Hauteur (°)</th></tr>%s</table>' % lignes)


def _html_du_rapport_ombrage(calepinage, **options):
    """L'UNIQUE mise en page du rapport d'ombrage."""
    from .documents.gabarit_document import document_html, page_de_garde_html
    from .documents.libelles_document import libelle, libelles_de_garde
    from .etapes.thermique import SURFACES_DITES_DE
    from .feuille_surface_terrain import genre_sans_toit

    rapport = _construire_rapport_ombrage(calepinage, **options)
    langue = rapport['langue']

    corps = [page_de_garde_html(
        rapport['identite'], rapport['site'], rapport['provenance'],
        rapport['styles'], libelles=libelles_de_garde(langue))]

    matrice_dite, horizon_dit, notes = _methodes_employees(rapport)
    corps.append(
        '<section><h2>%s</h2><p class="note">Méthode : %s ; matrice : %s ; '
        'horizon : %s.</p>%s</section>'
        % (escape(libelle('ombrage', langue)),
           escape(LIBELLE_METHODE_ACCES.get(rapport['methode_acces'],
                                            'non disponible')),
           escape(matrice_dite), escape(horizon_dit),
           _table_blocs(rapport['blocs'], langue, SURFACES_DITES_DE.get(
               genre_sans_toit(getattr(calepinage, 'roof_layout', None)),
               'du toit'))))

    corps.append('<section><h2>Matrice d’ombrage horaire (12 × 24)</h2>%s%s'
                 '</section>' % (_note(notes.get('matrice')),
                                 _table_matrice(rapport['matrice_12x24'])))
    corps.append('<section><h2>Moyennes mensuelles d’accès solaire</h2>%s'
                 '</section>' % _table_moyennes_mensuelles(
                     rapport['moyennes_mensuelles']))
    corps.append('<section><h2>Profil d’horizon</h2>%s%s</section>'
                 % (_note(notes.get('horizon')), _table_horizon(rapport['horizon'])))

    corps.append('<section><h2>Carte de chaleur</h2>%s</section>'
                 % html_carte_de_chaleur(calepinage))

    if rapport.get('avertissements'):
        corps.append('<section><h2>Avertissements</h2><ul>%s</ul></section>'
                     % ''.join('<li>%s</li>' % escape(a)
                               for a in rapport['avertissements']))

    return document_html(
        ''.join(corps), titre=libelle(CODE_DOCUMENT, langue),
        styles=rapport['styles'], provenance=rapport['provenance'],
        mentions=[rapport['resolution_langue']['mention']],
        reference=rapport.get('reference_pied'), langue=langue, etat=rapport.get('etat'))


def rendre_rapport_ombrage(calepinage, *, company=None, **options):
    """Octets PDF du rapport d'ombrage, via ``core.pdf.render_pdf`` (ARC11)."""
    from core.pdf import render_pdf

    return render_pdf(html=_html_du_rapport_ombrage(calepinage, **options),
                      company=company or getattr(calepinage, 'company',
                                                 None))
