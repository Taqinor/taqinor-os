"""CAL144 — export CSV de la simulation : horaire, mensuel, ombrage 12×24.

LE CONSTAT
----------
Le dépôt n'exporte AUCUNE série : côté calepinage, le seul export existant est
une conversion SVG→PNG côté navigateur. Or l'export CSV de la série horaire est
un standard de tous les outils comparés — c'est ce qui permet à un bureau
d'études de refaire le calcul ailleurs.

LES CHOIX, ET POURQUOI
----------------------
* **Séparateur ``;`` et décimale ``,``** — la convention CSV déjà en place dans
  le dépôt (``apps/compta/services.py``, ``apps/btp_chantier``,
  ``apps/adminops``) et celle qu'attend un Excel français. Les deux vont
  ENSEMBLE : un ``;`` avec un point décimal donnerait des colonnes justes et
  des nombres que le tableur lit comme du texte.
* **BOM UTF-8** (``utf-8-sig``) — sans lui, Excel sous Windows affiche
  « Ã©chauffement » à la place des accents. Même recette que les exports
  existants.
* **Un en-tête de PROVENANCE avant le tableau** — base PVGIS réellement
  utilisée, fenêtre d'années, version du moteur, et la perte passée avec le
  détail de ses postes (CAL238). Un CSV qui circule sans sa provenance devient
  un chiffre orphelin le lendemain.
* **AUCUN PRIX.** Ni prix de vente, ni ``prix_achat``, ni marge : cet export
  décrit de l'énergie. Un test le vérifie sur le texte produit.
* **Série indisponible ⇒ export REFUSÉ**, avec le motif en français. Jamais un
  fichier de zéros : un tableur ne sait pas distinguer « pas simulé » de
  « ne produit rien », mais un refus, si.

CALX313 — colonnes et pas de temps choisis, sur l'export HORAIRE seulement
--------------------------------------------------------------------------
``export_csv(quoi='horaire')`` servait TOUJOURS les mêmes sept colonnes
(renommées, CAL144) au pas horaire, sans sélection possible. Deux paramètres
s'ajoutent, ADDITIFS — un appel sans eux sort EXACTEMENT ce qu'il sortait
(``tests/test_calx142_contrat_serie.py`` le prouve ligne à ligne) :

* ``colonnes`` — un sous-ensemble de ``COLONNES_HORAIRE``, le vocabulaire
  RÉELLEMENT servi par le bloc ``serie_horaire`` (contrat CALX142, W3) : les
  sept colonnes historiques renommées, PLUS les treize colonnes additives à
  plat (``p_ac_kw``, ``charge_kwh``…), plus l'alias ``t`` pour ``heure``.
  Aucune colonne n'est FABRIQUÉE ici : chaque extracteur relit un champ que
  le moteur publie déjà, jamais une valeur dérivée à la volée. Une colonne
  hors de ce vocabulaire est REFUSÉE en la NOMMANT — jamais silencieusement
  ignorée. Le bloc de provenance liste désormais les colonnes retenues (une
  ligne ``Colonnes retenues``), pour que le fichier reste lisible seul.
* ``pas`` — ``horaire`` (défaut), ``jour`` (ACAL755 : une ligne par jour, par
  l'agrégat existant de ``chaine_pertes``) ou ``15min``. Le dernier est REFUSÉ avec son
  motif : la série au pas de 15 minutes n'est pas encore produite par le
  moteur, et ce module n'INTERPOLE JAMAIS une série horaire pour la
  remplacer (même discipline que « série indisponible ⇒ refus », jamais un
  chiffre inventé entre deux heures mesurées).
"""
from __future__ import annotations

import csv
import io

__all__ = ['EXPORTS', 'PAS_DISPONIBLES', 'COLONNES_HORAIRE',
           'DEFAULT_COLONNES_HORAIRE', 'ExportImpossible',
           'NON_CALCULEE', 'NON_PUBLIEE', 'LIBELLE_EMPREINTE_LAYOUT',
           'LIBELLE_EMPREINTE_SIMULATION', 'document_exportable',
           'encoder_pour_tableur', 'export_csv', 'quoi_du_fichier']

NON_CALCULEE = 'non calculée'
NON_PUBLIEE = 'non publiée'
#: ACAL1929 — la perte envoyée au service météo est conservée avec la simulation
#: (``validation.pertes_totales.pvgis_pct``) et publiée ; ce motif ne sert que si
#: la simulation est absente, périmée ou sans comparaison PVcalc. Idem pour les
#: postes de pertes : aucun n'est lu d'une simulation périmée ou absente.
MOTIF_PERTE_NON_CONSERVEE = (
    "non publiée : la perte envoyée au service météo n'est pas conservée "
    'avec la simulation')
MOTIF_POSTES_ABSENTS = (
    "non publiés : aucun poste de pertes n'est servi avec cette simulation")
LIBELLE_EMPREINTE_LAYOUT = 'Empreinte du calepinage'
LIBELLE_EMPREINTE_SIMULATION = "Empreinte d'entrée de la simulation"

#: Les exports du module — toute autre valeur est refusée en la nommant.
EXPORTS = ('horaire', 'mensuel', 'ombrage', 'ombrage_modules')

#: CALX313 — les deux pas de temps ÉNONCÉS. Seul ``horaire`` produit un
#: fichier aujourd'hui ; ``15min`` est un pas RECONNU mais pas encore
#: disponible (refus dédié, jamais une interpolation).
PAS_DISPONIBLES = ('horaire', 'jour', '15min')

SEPARATEUR = ';'
ENCODAGE_TABLEUR = 'utf-8-sig'


class ExportImpossible(ValueError):
    """Un export refusé, avec son motif FRANÇAIS et le champ à pointer."""

    def __init__(self, message, *, champ=''):
        super().__init__(message)
        self.champ = champ
        self.motif = message


def _decimal(valeur, decimales=3):
    """Un nombre à la française (décimale ``,``), ou une cellule VIDE.

    Vide ≠ 0 : une heure sans mesure reste vide, elle ne devient pas un zéro
    de production.
    """
    if valeur is None:
        return ''
    try:
        nombre = float(valeur)
    except (TypeError, ValueError):
        return ''
    return f'{nombre:.{decimales}f}'.replace('.', ',')


def _texte(valeur):
    return '' if valeur is None else str(valeur).strip()


def _points_de_la_serie(serie_horaire):
    """Les points du bloc ``serie_horaire``, ou une liste VIDE.

    Une ancienne simulation avait pu écrire une LISTE sous cette clé : elle
    est acceptée telle quelle, pour qu'un résultat déjà en base continue de
    s'exporter au lieu d'être refusé après un simple déploiement.
    """
    if isinstance(serie_horaire, dict):
        points = serie_horaire.get('points')
        return points if isinstance(points, list) else []
    return serie_horaire if isinstance(serie_horaire, list) else []


def _serie_tronquee(serie_horaire):
    """ACAL1614 — ``(tronquee, motif)`` du bloc stocké : une série DÉJÀ agrégée au jour par la
    borne de persistance (``chaine_pertes._bloc_serie_horaire``) le dit ; une liste d'avant
    CALX4 ou un bloc sans drapeau n'est jamais présumé tronqué."""
    if not isinstance(serie_horaire, dict) or not serie_horaire.get('tronquee'):
        return False, ''
    return True, str(serie_horaire.get('motif_troncature') or '')


def document_exportable(calepinage, avec_points=True):
    """ACAL217 — LE document d'export : une seule composition, résultat SERVI.

    Production et pertes sont lues sur le résultat SERVI par ``GET resultat/``
    (``selectors.resultat_servi``, fraîcheur CALX70 comprise) : une simulation
    périmée ne publie plus de production (``non publiée`` dans l'en-tête) et
    ``simulation_perimee`` / ``motif_perimee`` permettent à l'export de
    refuser en la nommant. La série horaire n'est pas servie (D-CALX 14) : elle
    est lue du STOCKÉ, SEULEMENT quand le verdict dit fraîche (et jamais quand
    ``avec_points`` est faux — la provenance n'en a pas besoin).

    Aucune valeur n'est fabriquée : ce que la simulation n'a pas écrit reste
    absent, et l'exporteur refuse en le disant.
    """
    from .. import selectors
    from .ombrage_chaines import acces_des_modules

    stocke = getattr(calepinage, 'resultat', None)
    stocke = stocke if isinstance(stocke, dict) else {}
    layout = getattr(calepinage, 'roof_layout', None)
    layout = layout if isinstance(layout, dict) else {}
    # Rien n'a jamais été posé : rien n'est servi, et on ne le calcule pas
    # (même règle que ``export_projet.document_de_projet``, CALX312).
    servi = selectors.resultat_servi(calepinage) if layout else {}
    servi = servi if isinstance(servi, dict) else {}
    simulation = stocke.get('simulation')
    simulation = simulation if isinstance(simulation, dict) else {}
    perimee = bool(servi.get('simulation_perimee'))
    tronquee, motif_troncature = _serie_tronquee(stocke.get('serie_horaire'))
    production = servi.get('production')
    pertes = servi.get('pertes')
    pertes_totales = (servi.get('validation') or {}).get('pertes_totales') or {}
    return {
        'production': production if isinstance(production, dict) else {},
        'pertes': pertes if isinstance(pertes, list) else [],
        # CALX193 — ``serie_horaire`` est un BLOC (contrat CALX142), l'exporteur
        # itère une liste de points : c'est ``points`` qu'on lui passe. Jamais
        # simulé (ou périmé) ⇒ liste vide ⇒ refus FRANÇAIS, jamais un fichier
        # de zéros ni la série d'un ancien toit.
        'points': ([] if perimee or not avec_points
                   else _points_de_la_serie(stocke.get('serie_horaire'))),
        'serie_tronquee': tronquee and not perimee and avec_points,
        'motif_troncature': motif_troncature,
        'shading12x24': layout.get('shading12x24'),
        # ACAL754 — l'accès solaire annuel PAR MODULE, tel que persisté.
        'acces_modules': acces_des_modules(layout),
        'version_moteur': getattr(calepinage, 'version_moteur', '') or None,
        # ACAL1929 — la perte envoyée à PVGIS, conservée avec la simulation.
        'perte_envoyee_pct': None if perimee else pertes_totales.get('pvgis_pct'),
        'simulation_perimee': perimee,
        'motif_perimee': (servi.get('motif') or '') if perimee else '',
        'empreinte_layout': getattr(calepinage, 'layout_hash', '') or '',
        'empreinte_simulation': simulation.get('hash_entree') or '',
    }


def _refuser_si_perimee(document):
    """ACAL217 — le MÊME motif que ``GET resultat/``, champ ``production``."""
    if (document or {}).get('simulation_perimee'):
        raise ExportImpossible(
            document.get('motif_perimee') or 'simulation périmée : le '
            'document ou un réglage de la société a changé depuis le calcul précédent',
            champ='production')


def _lignes_de_provenance(document, *, colonnes_retenues=None):
    """L'en-tête de provenance — d'où vient CE fichier, en clair.

    CALX313 — ``colonnes_retenues`` (les NOMS demandés par l'appelant, dans
    l'ordre) ajoute une ligne ``Colonnes retenues`` quand elle est fournie ;
    absente (``mensuel``/``ombrage``, qui n'ont pas de sélection de colonnes),
    rien ne change — l'ajout est ADDITIF.
    """
    production = (document or {}).get('production') or {}
    base = production.get('base') or {}
    pertes = (document or {}).get('pertes') or []
    detail = ' + '.join(
        f'{poste.get("poste")} {_decimal(poste.get("pct"), 2)} %'
        f' ({poste.get("source") or "source non renseignée"})'
        for poste in pertes) or MOTIF_POSTES_ABSENTS
    lignes = [
        # Pas de marque en dur ici (SCA29, white-label) : le
        # branding client vient du thème de la société, pas d'un
        # export technique.
        ['Provenance', 'Module Calepinage'],
        ['Base de rayonnement', base.get('base_rayonnement') or
         base.get('source') or 'non publiée'],
        ["Fenêtre d'années", base.get('fenetre_annees') or 'non publiée'],
        ['Version du moteur',
         (document or {}).get('version_moteur') or 'non publiée'],
        ['Pertes passées à PVGIS (%)',
         _decimal(base.get('loss_passee_pct'), 3)
         or _decimal((document or {}).get('perte_envoyee_pct'), 3)
         or MOTIF_PERTE_NON_CONSERVEE],
        ['Détail des pertes', detail],
        # ACAL217 — les DEUX empreintes qui permettent de rejouer le fichier :
        # le document de pose, puis les entrées de la simulation.
        [LIBELLE_EMPREINTE_LAYOUT,
         _texte((document or {}).get('empreinte_layout')) or NON_CALCULEE],
        [LIBELLE_EMPREINTE_SIMULATION,
         _texte((document or {}).get('empreinte_simulation'))
         or NON_CALCULEE],
    ]
    if colonnes_retenues:
        lignes.append(['Colonnes retenues', ', '.join(colonnes_retenues)])
    lignes.append([])
    return lignes


def _ecrire(lignes):
    tampon = io.StringIO()
    graveur = csv.writer(tampon, delimiter=SEPARATEUR, lineterminator='\r\n')
    graveur.writerows(lignes)
    return tampon.getvalue()


def _brute(cle, decimales=3):
    """Un extracteur qui relit ``point[cle]`` TEL QUEL (arrondi d'affichage
    seulement) — CALX313, une des colonnes additives du bloc W3."""
    def extracteur(point):
        return _decimal(point.get(cle), decimales)
    return extracteur


def _production_kw(point):
    valeur = point.get('p_w')
    # P est rendu par PVGIS en W ; la colonne est en kW, unité écrite dans
    # l'en-tête (une colonne sans unité est une colonne fausse).
    return _decimal(valeur / 1000.0 if valeur is not None else None)


#: CALX313 — nom de colonne demandable -> extracteur ``point -> cellule``.
#: Le vocabulaire RÉELLEMENT servi par le bloc ``serie_horaire`` (contrat
#: CALX142, « W3 ») : les sept colonnes historiques renommées de CAL144
#: (jamais renommées à nouveau — ``tests/test_calx142_contrat_serie.py``),
#: les treize colonnes additives À PLAT (mêmes noms que le contrat), et
#: l'alias ``t`` (raccourci pour ``heure``, l'heure du jour). AUCUNE colonne
#: n'est calculée ici au-delà d'une conversion d'unité déjà en place
#: (``p_w`` -> kW) : chaque valeur relit un champ que le moteur publie.
COLONNES_HORAIRE = {
    'annee': lambda point: point.get('annee', ''),
    'mois': lambda point: point.get('mois', ''),
    'jour': lambda point: point.get('jour', ''),
    'heure': lambda point: point.get('heure', ''),
    # Alias : « t » désigne l'heure du jour, un champ RÉEL du point — jamais
    # une valeur inventée.
    't': lambda point: point.get('heure', ''),
    'production_kw': _production_kw,
    'irradiance_plan_w_m2': _brute('gi_w_m2', 2),
    'temperature_air_c': _brute('t2m_c', 2),
    'p_w': _brute('p_w'),
    'gi_w_m2': _brute('gi_w_m2', 2),
    't2m_c': _brute('t2m_c', 2),
    'gb_i_w_m2': _brute('gb_i_w_m2', 2),
    'gd_i_w_m2': _brute('gd_i_w_m2', 2),
    'gr_i_w_m2': _brute('gr_i_w_m2', 2),
    'ws10m': _brute('ws10m', 2),
    'h_sun_deg': _brute('h_sun_deg', 2),
    't_cell_c': _brute('t_cell_c', 2),
    'p_dc_kw': _brute('p_dc_kw'),
    'p_ac_kw': _brute('p_ac_kw'),
    'ecretage_kw': _brute('ecretage_kw'),
    'charge_kwh': _brute('charge_kwh'),
    'batterie_soc_pct': _brute('batterie_soc_pct', 1),
    'reseau_import_kwh': _brute('reseau_import_kwh'),
    'reseau_export_kwh': _brute('reseau_export_kwh'),
}

#: Le comportement D'AVANT CALX313, figé : un appel sans ``colonnes=`` doit
#: sortir EXACTEMENT ces sept colonnes, dans cet ordre (additif, jamais
#: substitutif — ``test_calx142_contrat_serie.py`` le prouve ligne à ligne).
DEFAULT_COLONNES_HORAIRE = ('annee', 'mois', 'jour', 'heure',
                            'production_kw', 'irradiance_plan_w_m2',
                            'temperature_air_c')


def _colonnes_retenues(colonnes):
    """Les noms de colonnes à servir, validés — ou un refus qui NOMME la
    colonne inconnue (CALX313)."""
    noms = list(colonnes) if colonnes is not None \
        else list(DEFAULT_COLONNES_HORAIRE)
    if not noms:
        raise ExportImpossible(
            'Aucune colonne demandée : « colonnes » ne peut pas être une '
            'liste vide.', champ='colonnes')
    inconnues = [nom for nom in noms if nom not in COLONNES_HORAIRE]
    if inconnues:
        raise ExportImpossible(
            'Colonne(s) inconnue(s) : « %s ». Colonnes disponibles : %s.'
            % (', '.join(inconnues), ', '.join(sorted(COLONNES_HORAIRE))),
            champ='colonnes')
    return noms


def _valider_pas(pas):
    """``pas`` refusé, nommé — CALX313 : le 15 minutes n'est jamais une
    interpolation d'une série horaire."""
    if pas not in PAS_DISPONIBLES:
        raise ExportImpossible(
            'Pas de temps inconnu : « %s ». Pas disponibles : %s.'
            % (pas, ', '.join(PAS_DISPONIBLES)), champ='pas')
    if pas == '15min':
        raise ExportImpossible(
            "L'export au pas de 15 minutes n'est pas disponible : la série "
            "au pas de 15 minutes n'est pas encore produite par le moteur, "
            'et ce module n\'interpole jamais une série horaire pour la '
            'remplacer.', champ='pas')


#: ACAL755 — la ligne de provenance du pas « jour ».
LIGNE_PAS_JOUR = ('jour — puissances = moyenne de la journée (énergie du jour '
                  '= valeur × 24 h), énergies = sommes')


def _points_au_jour(points):
    """Un point par jour : l'agrégat de ``chaine_pertes`` (flux moyennés,
    énergies sommées), appelé au pas de 60 min. Une série déjà au jour
    (``heure`` vide partout) est rendue telle quelle, jamais agrégée deux fois."""
    if all(isinstance(point, dict) and point.get('heure') in (None, '')
           for point in points):
        return points
    from .chaine_pertes import _agreger_au_jour

    return _agreger_au_jour(points, 60)


def _pas_serie_agregee(document):
    """ACAL1614 — la ligne « Pas de temps » d'une série déjà agrégée au jour : la fenêtre servie
    (``fenetre_annees``) et le motif de troncature, tels que publiés, jamais reformulés."""
    base = ((document or {}).get('production') or {}).get('base') or {}
    fenetre = base.get('fenetre_annees')
    precision = f', fenêtre {fenetre}' if fenetre else ''
    motif = (document or {}).get('motif_troncature') or ''
    return f'jour (série agrégée au jour{precision})' + (f' — {motif}' if motif else '')


def quoi_du_fichier(document, quoi, pas):
    """Lot 22 — le mot qui NOMME le fichier (``planche.nom_de_fichier(quoi=...)``).

    Le fichier de la série au pas du jour (demandé par ``pas=jour``, ou série
    stockée déjà agrégée au jour par la borne de volume) ne s'appelle pas
    « horaire » : son nom dit ce qu'il contient. Les autres exports gardent
    leur nom."""
    if quoi == 'horaire' and (pas == 'jour' or (document or {}).get('serie_tronquee')):
        return 'jour'
    return quoi


def _export_horaire(document, *, colonnes=None, pas='horaire'):
    _valider_pas(pas)
    noms = _colonnes_retenues(colonnes)
    _refuser_si_perimee(document)
    points = (document or {}).get('points') or []
    if not points:
        raise ExportImpossible(
            "La série horaire n'est pas disponible pour ce calepinage : "
            "lancez la simulation avant d'exporter. Aucun fichier de zéros "
            "n'est produit à la place.", champ='points')
    lignes = _lignes_de_provenance(document, colonnes_retenues=noms)
    if pas == 'jour':
        points = _points_au_jour(points)
        lignes.insert(len(lignes) - 1, ['Pas de temps', LIGNE_PAS_JOUR])
    elif (document or {}).get('serie_tronquee'):
        # ACAL1614 — la série stockée est DÉJÀ au jour (colonne heure vide) : le fichier le dit.
        lignes.insert(len(lignes) - 1, ['Pas de temps', _pas_serie_agregee(document)])
    lignes.append(list(noms))
    for point in points:
        lignes.append([COLONNES_HORAIRE[nom](point) for nom in noms])
    return _ecrire(lignes)


def _export_mensuel(document):
    _refuser_si_perimee(document)
    mensuel = (((document or {}).get('production') or {}).get('mensuel')
               or [])
    if not mensuel:
        raise ExportImpossible(
            "Aucun agrégat mensuel n'est disponible pour ce calepinage : "
            "lancez la simulation avant d'exporter.", champ='mensuel')
    lignes = _lignes_de_provenance(document)
    lignes.append(['mois', 'production_kwh'])
    for mois in mensuel:
        lignes.append([mois.get('mois', ''),
                       _decimal(mois.get('p50_kwh'), 1)])
    total = ((document or {}).get('production') or {}).get('total') or {}
    lignes.append(['total_annuel', _decimal(total.get('p50_kwh'), 1)])
    return _ecrire(lignes)


def _export_ombrage(document):
    matrice = (document or {}).get('shading12x24')
    if not isinstance(matrice, list) or len(matrice) != 12 or not all(
            isinstance(mois, list) and len(mois) == 24 for mois in matrice):
        raise ExportImpossible(
            "Aucune matrice d'ombrage 12 × 24 n'est disponible pour ce "
            'calepinage (aucune ombre tracée, ou matrice incomplète) : '
            "l'export est refusé plutôt que de livrer une grille à moitié "
            'fausse.', champ='shading12x24')
    lignes = _lignes_de_provenance(document)
    lignes.append(['mois'] + [f'h{heure:02d}' for heure in range(24)])
    for rang, mois in enumerate(matrice, start=1):
        lignes.append([rang] + [_decimal(facteur, 3) for facteur in mois])
    return _ecrire(lignes)


def _export_ombrage_modules(document):
    acces = (document or {}).get('acces_modules')
    if not isinstance(acces, dict) or not acces:
        raise ExportImpossible(
            "Aucun accès solaire par module n'est enregistré : saisissez "
            "un obstacle avec sa hauteur dans l'atelier puis enregistrez.",
            champ='acces_modules')  # ACAL1637 — la consigne réelle (celle de Documents)
    lignes = _lignes_de_provenance(document)
    lignes.insert(len(lignes) - 1, [
        'Résolution', 'accès solaire annuel, une valeur par module — le '
        "mois et l'heure par module ne sont pas calculés"])
    lignes.append(['module', 'acces_solaire'])
    for cle, valeur in acces.items():
        lignes.append([cle, _decimal(valeur, 3)])
    return _ecrire(lignes)


_FABRIQUES = {
    'horaire': _export_horaire,
    'mensuel': _export_mensuel,
    'ombrage': _export_ombrage,
    'ombrage_modules': _export_ombrage_modules,
}


def export_csv(document, *, quoi='horaire', colonnes=None, pas='horaire'):
    """Le texte CSV d'un export, ou un refus MOTIVÉ.

    Args:
        document: ``{'production': {...}, 'points': [...],
            'shading12x24': [[…]], 'version_moteur': '…'}`` — la sortie de
            ``services.production`` enrichie de la série horaire et de la
            matrice d'ombrage du document de toiture.
        quoi: ``horaire`` | ``mensuel`` | ``ombrage`` | ``ombrage_modules``.
        colonnes: CALX313, ``horaire`` SEULEMENT — sous-ensemble de
            ``COLONNES_HORAIRE`` à servir, dans l'ordre demandé. ``None``
            (défaut) sert ``DEFAULT_COLONNES_HORAIRE`` — le comportement
            d'avant CALX313, inchangé. Ignoré pour ``mensuel``/``ombrage``.
        pas: CALX313, ``horaire`` SEULEMENT — ``horaire`` (défaut) ou
            ``15min`` (refusé : la série 15 minutes n'est pas encore
            produite). Ignoré pour ``mensuel``/``ombrage``.

    Raises:
        ExportImpossible: export inconnu, pas de temps indisponible, colonne
            inconnue, ou donnée absente / incomplète.
    """
    fabrique = _FABRIQUES.get(quoi)
    if fabrique is None:
        raise ExportImpossible(
            f'Export inconnu : « {quoi} ». Exports disponibles : '
            f'{", ".join(EXPORTS)}.', champ='quoi')
    if quoi == 'horaire':
        return fabrique(document, colonnes=colonnes, pas=pas)
    return fabrique(document)


def encoder_pour_tableur(texte):
    """Le CSV en octets, avec le BOM qu'Excel attend."""
    return texte.encode(ENCODAGE_TABLEUR)
