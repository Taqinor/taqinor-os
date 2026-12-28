"""CALX297 — le RAPPORT D'ÉTUDE du calepinage : assembler, mettre en page, rendre.

Le constat
==========
Le module n'avait aucune pièce qui rassemble site, système, pertes, production
et électrique : la note de calcul est un condensé de six tables écrites en dur
(``services/note_calcul.py``) et le dossier technique ne fusionne que planche +
note (``services/pack_technique.py``).

La forme : un PAQUET, une section par fichier (D-CALX 13)
=========================================================
* ``__init__`` (ce fichier) — l'ASSEMBLEUR : il lit la liste des sections
  déclarée par ``contract_samples/rapport_etude.json`` (CALX292), vérifie pour
  chacune ses ``entrees_exigees`` dans le résultat servi, et met en page ;
* ``contrat.py`` — la FEUILLE (stdlib seule) : ``CODE_DOCUMENT``,
  ``sections_declarees`` et ``RapportRefuse``, réexportés ici ; ``models.py``
  l'importe sans tirer l'assembleur (contrat import-linter CAL5) ;
* ``<section>.py`` — un RÉDACTEUR par section (``pertes.py`` CALX300,
  ``site.py`` CALX298, ``systeme.py`` CALX299, ``production.py`` CALX301,
  ``ombrage.py`` CALX302, ``electrique.py`` CALX303, ``nomenclature.py``
  CALX304, ``preuve.py`` CALX305, ``annexe_hypotheses.py`` CALX330). Chacun
  expose ``html_de_section(contexte) -> str`` ; l'assembleur le DÉCOUVRE par
  son nom (``MODULES_DE_SECTION``), si bien qu'un rédacteur neuf n'a pas à
  rouvrir ce fichier. Tant qu'une section n'a pas son rédacteur, elle est
  imprimée par ``_section_generique`` : ses entrées exigées, LUES et
  imprimées telles que servies, sans rien recalculer.

Les règles
==========
* **Lire, jamais calculer.** Le rapport lit ``GET resultat/``
  (``services/electrique.resultat_calepinage``, contrat
  ``calepinage_resultat.json``) : il ne somme, n'arrondit ni ne convertit
  rien. Un nombre est imprimé tel que servi (``nombre_tel_que_servi``).
* **Refuser à l'entrée.** Le pare-feu de montants RÉUTILISE les listes de la
  note de calcul (``note_calcul.CLES_INTERDITES``/``CLES_INTERDITES_EXACTES``,
  appariement par jetons entiers) sur le résultat stocké ET servi : une clé de
  coût fait échouer le rendu en la NOMMANT (D5 — aucun montant dans une
  pièce technique).
* **Une section n'est jamais imprimée vide.** Une entrée exigée absente fait
  imprimer la section avec sa phrase de motif (``motif_si_absent``) et le nom
  des données manquantes — jamais un blanc, jamais un zéro.
* **Rendu par la plomberie partagée.** Octets PDF via ``core.pdf.render_pdf``
  (ARC11), JAMAIS un import WeasyPrint direct. Mise en page par le gabarit
  société (``services/documents/gabarit_document``) : garde, en-tête et pied
  courants portant ``hash_entree`` et ``version_moteur`` sur chaque page.
* **Pas un devis.** Règle #4 : ``/proposal`` reste le seul PDF de devis
  client ; ce rapport est une pièce TECHNIQUE et ne change aucun statut.

Crochets posés pour la phase 2
==============================
``construire_rapport(sections=…)`` reçoit la sélection de la société
(CALX307) ; ``html_du_rapport`` est l'UNIQUE fonction de mise en page, que
l'aperçu HTML (CALX323) et le rendu PDF partagent ; ``rapport['sections']``
porte, par section, ``disponible`` et ``manque`` (CALX306 sommaire, CALX321
inventaire, CALX330 annexe).
"""
from __future__ import annotations

import functools
import importlib
import json
import re
from decimal import ROUND_HALF_UP, Decimal
from html import escape

#: Le code du document, la déclaration des sections (CALX292) et le refus
#: vivent dans la FEUILLE ``contrat.py`` (stdlib seule) : ``models.py``
#: (CALX307) les importe SANS toucher cet assembleur, dont les imports
#: atteignent stock/ventes (contrat import-linter CAL5, fix CI #714). Ils
#: sont RÉEXPORTÉS ici — même objet, même identité pour ``except``.
from .contrat import (  # réexport (__all__)
    CHEMIN_CONTRAT, CODE_DOCUMENT, RapportRefuse, sections_declarees,
)
from ..periode_meteo import libelle_periode, periode_partielle

import logging

logger = logging.getLogger(__name__)

__all__ = [
    'CODE_DOCUMENT', 'CHEMIN_CONTRAT', 'MODULES_DE_SECTION', 'RapportRefuse',
    'SECTIONS_OMISES_SANS_DONNEES', 'SECTIONS_SANS_OBJET_POMPAGE',
    'SOURCE_STOCKEE', 'est_pompage', 'sans_simulation',
    'SECTIONS_SANS_OBJET_POMPAGE_SANS_SIMULATION',
    'sections_declarees', 'valeur_au_chemin', 'entrees_manquantes',
    'verifier_etancheite', 'resultat_du_rapport', 'redacteur_de_section',
    'feuille_de_section',
    'nombre_tel_que_servi', 'angle_deg_fr', 'angle_entier', 'energie_kwh_fr', 'pourcentage_fr', 'puissance_kwc_fr',
    'valeur_imprimable', 'construire_rapport',
    'contexte_de_section', 'html_de_rapport', 'html_du_rapport',
    'rendre_rapport', 'CSS_RAPPORT',
]

#: ``code de section -> module rédacteur de ce paquet`` (phase 2 : chaque
#: tâche pose SON fichier ; l'absence du fichier fait retomber sur le rendu
#: générique). La garde n'a pas de rédacteur : c'est la page de garde du
#: gabarit (CALX295).
MODULES_DE_SECTION = {
    'synthese': 'synthese',
    'site_meteo': 'site',
    'photos_site': 'photos_site',
    'systeme': 'systeme',
    'pertes': 'pertes',
    'production': 'production',
    'autoconsommation': 'autoconsommation',
    'pompage': 'pompage',
    'hors_reseau': 'hors_reseau',
    'consommation': 'consommation',
    'ombrage': 'ombrage',
    'electrique': 'electrique',
    'nomenclature': 'nomenclature',
    'preuve': 'preuve',
    'validation': 'validation',
    'hypotheses': 'annexe_hypotheses',
}

#: ACAL832 — les sections OMISES quand une de leurs entrées exigées manque :
#: ni imprimées, ni listées « non calculé » à l'annexe (« pas de donnée » n'est
#: pas « pas calculé » : une installation raccordée n'a pas de bloc hors
#: réseau). Les autres sections, elles, disent leur motif.
SECTIONS_OMISES_SANS_DONNEES = frozenset({'consommation', 'hors_reseau',
                                          'pompage'})

#: ACAL834 — les sections dont la donnée vit sur le résultat STOCKÉ (pas sur
#: le résultat servi) : ``code -> clé du stocké``. Disponible si la clé est
#: présente et non vide ; absente, la section est omise.
SOURCE_STOCKEE = {'pompage': 'pompage_dernier'}

#: Décision fondateur 6 (27/11/2026) — un calepinage de POMPAGE n'imprime ni
#: production ni autoconsommation (elles ne disent rien d'une pompe) : ces
#: sections, et la note de validation (le banc compare une PRODUCTION à
#: PVGIS), sont OMISES — ni imprimées, ni listées « non calculé ». Le pompage
#: garde débit, HMT et volume par jour (section ``pompage``, synthèse).
SECTIONS_SANS_OBJET_POMPAGE = frozenset({'production', 'autoconsommation',
                                         'validation'})

#: D-ACAL-178 (04/12/2026) — en plus, un pompage SANS simulation n'imprime
#: aucune page née de la simulation ou de l'onduleur : météo de production,
#: pertes, ombrage simulé, chaînes électriques, nomenclature onduleur, preuve.
SECTIONS_SANS_OBJET_POMPAGE_SANS_SIMULATION = frozenset({
    'site_meteo', 'pertes', 'ombrage', 'electrique', 'nomenclature',
    'preuve'})

#: Motif servi quand le calepinage n'a jamais été calculé.
SANS_RESULTAT = ("Aucun calcul enregistré pour ce calepinage : le "
                 "rapport d'étude ne se rend pas à partir d'un calcul qui n'a "
                 "pas eu lieu. Calculez la pose, puis lancez la simulation.")


def valeur_au_chemin(source, chemin):
    """``(present, valeur)`` — grammaire du contrat : ``a.b``, suffixe ``[]``.

    ``[]`` exige une LISTE NON VIDE ; ``None`` et la chaîne vide sont ABSENTS
    (jamais un zéro — un ``0`` servi reste, lui, PRÉSENT).
    """
    liste = chemin.endswith('[]')
    courant = source
    for cle in (chemin[:-2] if liste else chemin).split('.'):
        if not isinstance(courant, dict) or cle not in courant:
            return False, None
        courant = courant[cle]
    if liste:
        return (isinstance(courant, list) and bool(courant)), courant
    if courant is None or (isinstance(courant, str) and not courant.strip()):
        return False, courant
    return True, courant


def entrees_manquantes(resultat, section):
    """Les chemins exigés par ``section`` qui manquent à ``resultat``."""
    return [chemin for chemin in section.get('entrees_exigees') or ()
            if not valeur_au_chemin(resultat, chemin)[0]]


def motif_de_section(resultat, section, manque):
    """Le motif d'une section non calculée (lot 22, R62) : quand la
    production manque parce que le fichier météo ne couvre pas douze mois, le
    motif DIT la période — jamais le générique « simulation absente »."""
    if not manque:
        return None
    periode = periode_partielle(resultat)
    if periode and all(m.startswith('production.') for m in manque):
        return periode['motif']
    return section['motif_si_absent']


def note_de_periode(resultat, langue='fr'):
    """La note « calculé sur janvier à juillet (7 mois) » d'une section dont
    les chiffres ne couvrent que la période du fichier météo, ``''`` sinon."""
    from ..documents.libelles_document import libelle

    periode = periode_partielle(resultat)
    if not periode:
        return ''
    servie = 'en' if langue == 'en' else 'fr'

    def nom(rang):
        texte = libelle('mois_%d' % rang, servie)
        return texte if servie == 'en' else texte.lower()

    texte = libelle('gen_note_periode', servie) % (
        libelle_periode(periode['mois'], nom,
                        ('to', 'and') if servie == 'en' else ('à', 'et')),
        periode['nombre'])
    return '<p class="note">%s</p>' % escape(texte)


def phrase_batterie_du_devis(resultat):
    """P94-02 — la phrase SERVIE « Simulation faite sans la batterie du devis … » (échappée), ``''`` sinon.
    Le geste servi à côté est pour l'atelier : le client peut recevoir ce rapport."""
    servie = (resultat or {}).get('batterie_du_devis_non_simulee')
    return escape(str(servie.get('phrase') or '')) if isinstance(servie, dict) else ''


# ── Le pare-feu de montants, REPRIS de la note de calcul ────────────────────

def verifier_etancheite(donnees, *, origine='resultat'):
    """Refuse une donnée qui charrie une grandeur de coût — en la NOMMANT.

    Les listes et l'appariement par jetons entiers sont ceux de la note de
    calcul (``note_calcul._cle_interdite`` sur ``CLES_INTERDITES`` /
    ``CLES_INTERDITES_EXACTES``) : deux pare-feu qui divergeraient laisseraient
    passer dans une pièce ce que l'autre refuse. ACAL1307 : le PARCOURS est
    lui aussi celui de la note (``note_calcul.chemins_de_cout`` : une passe,
    verdict par clé mémorisé), jamais une seconde copie.
    """
    from ..note_calcul import chemins_de_cout

    trouves = chemins_de_cout(donnees, origine)
    if trouves:
        raise RapportRefuse(
            "Rapport d'étude (pièce technique) : la donnée porte des grandeurs "
            "de coût — %s. Aucun montant n'entre dans un document du "
            "calepinage." % ', '.join(trouves), champ=trouves[0])


def resultat_du_rapport(calepinage):
    """``(servi, stocke)`` — le résultat que le rapport LIT, ou le refus.

    ``stocke`` est ``Calepinage.resultat`` tel qu'enregistré (le régime de
    preuve du moteur y vit, CALX305) ; ``servi`` est la réponse de
    ``GET resultat/`` (``resultat_calepinage`` : fraîcheur CALX70 comprise —
    une simulation périmée est servie à ``null``, jamais réimprimée).
    """
    from ..comparaison import _hash_de_simulation

    stocke = getattr(calepinage, 'resultat', None)
    if not isinstance(stocke, dict) or not stocke:
        if est_pompage(calepinage):
            return _lecture_sans_simulation(calepinage, {})
        raise RapportRefuse(SANS_RESULTAT, champ='resultat')
    verifier_etancheite(stocke)
    # « Simulé » = une empreinte de simulation déposée (ACAL111) : une copie
    # n'emporte que son matériel (ACAL959), jamais un calcul qui a eu lieu.
    if not _hash_de_simulation(stocke):
        if est_pompage(calepinage):
            return _lecture_sans_simulation(calepinage, stocke)
        raise RapportRefuse(SANS_RESULTAT, champ='resultat')

    from ..electrique import TemperaturesInvalides, resultat_calepinage

    try:
        servi = resultat_calepinage(calepinage)
    except TemperaturesInvalides as refus:
        raise RapportRefuse(str(refus),
                            champ=refus.champ or 'temperatures') from refus
    verifier_etancheite(servi)
    return _sans_les_chiffres_perimes(servi), stocke


def _sans_les_chiffres_perimes(servi):
    """P94-02 — l'écran garde la production d'une simulation dont la batterie du devis a changé, dite périmée ; un
    document remis n'imprime aucun chiffre périmé : ses blocs sont omis, avec le motif servi, comme pour toute
    autre simulation périmée."""
    if not (servi.get('simulation_perimee') and servi.get('simule')):
        return servi
    from ..electrique import BLOCS_LISTE, BLOCS_SIMULATION

    return dict(servi, simule=False, calcule_le=None, ecart_devis=None,
                **{cle: [] if cle in BLOCS_LISTE else None for cle in BLOCS_SIMULATION})


def _lecture_sans_simulation(calepinage, stocke):
    """Décision fondateur du 04/12/2026 (D-ACAL-178) — un POMPAGE n'a aucune
    simulation de production : son rapport (plan de pose, panneaux, câblage)
    se rend quand même, sur la lecture tolérante du résultat. Rien n'est
    simulé ici : les blocs de production et d'économies sont omis par
    ``construire_rapport`` (``sans_simulation``), jamais remplacés par un zéro."""
    from ... import selectors

    servi = selectors.resultat_servi(calepinage)
    verifier_etancheite(servi)
    return servi, stocke


def sans_simulation(resultat):
    """Vrai quand le résultat SERVI ne porte aucune simulation à jour."""
    return not (isinstance(resultat, dict) and resultat.get('simule'))


def est_pompage(calepinage):
    """Décision fondateur 6 — vrai quand la conception courante du calepinage
    est du marché AGRICOLE (le pompage) : le même prédicat que l'atelier
    (``contexteAtelier.estAtelierPompage`` : ``chiffrage.marche ===
    'agricole'``) et que la fiche de récolement (``asbuilt._sans_pompage``).
    Sans conception rangée (ou calepinage non enregistré), faux : le rapport
    reste celui d'aujourd'hui."""
    from ..devis_retenu import conception_du_calepinage

    marche = (conception_du_calepinage(calepinage) or {}).get('marche')
    return marche == 'agricole'


def _pompe_du_devis(calepinage, resultat_stocke, lignes):
    """D-ACAL-322 — la pompe que vend le devis quand elle n'est pas celle du
    dimensionnement imprimé, sinon ``''`` ; rien n'est lu sans section pompage."""
    if not any(ligne['code'] == 'pompage' for ligne in lignes):
        return ''
    from ..ecart_devis import autre_pompe_au_devis

    return autre_pompe_au_devis(calepinage, resultat_stocke)


def _marche_sans_pompe(calepinage, pompage):
    """P102-14 — vrai quand la conception CONNAÎT un marché et que ce n'est pas le
    pompage. Sans marché connu (dimensionnement saisi sans conception), faux."""
    if pompage:
        return False
    from ..devis_retenu import conception_du_calepinage

    return bool((conception_du_calepinage(calepinage) or {}).get('marche'))


def _provenance_de_simulation(resultat):
    from ..provenance_document import provenance_de_simulation

    return provenance_de_simulation(resultat)


def _module_de_section(code):
    """Le module rédacteur de ``code``, ou ``None`` s'il n'existe pas ENCORE.

    Seule l'ABSENCE du module lui-même fait retomber sur le rendu générique :
    une erreur d'import À L'INTÉRIEUR d'un rédacteur remonte (un défaut ne se
    cache pas derrière un repli).
    """
    nom = MODULES_DE_SECTION.get(code)
    if not nom:
        return None
    chemin = '%s.%s' % (__name__, nom)
    try:
        return importlib.import_module(chemin)
    except ModuleNotFoundError as erreur:
        if erreur.name != chemin:
            raise
        return None


def redacteur_de_section(code):
    """``html_de_section(contexte)`` du rédacteur de ``code``, ou ``None``.

    L'attribut est lu NOMMÉMENT (``module.html_de_section``) : c'est cet appel
    — et non un ``getattr`` à chaîne — que voit ``check_services_appeles`` pour
    justifier la fonction ``html_de_section`` de CHAQUE rédacteur (ENF18).
    Pas de module (section sans rédacteur ENCORE) ou pas de fonction : ``None``,
    et l'assembleur retombe sur le rendu générique.
    """
    module = _module_de_section(code)
    try:
        return module.html_de_section
    except AttributeError:
        return None


def feuille_de_section(code):
    """La feuille ``CSS_SECTION`` du rédacteur de ``code``, ou ``''``.

    Ramassée par l'assembleur dans le ``<head>`` : un rédacteur ne pose jamais
    de ``<style>`` au milieu du corps.
    """
    return getattr(_module_de_section(code), 'CSS_SECTION', '') or ''


# ── Impression TELLE QUE SERVIE ─────────────────────────────────────────────

#: R3-18 — les milliers se groupent comme au PDF du devis
#: (``generate_devis_premium``) : espace fine insécable en français, virgule en
#: anglais. Un entier ne se groupe qu'à partir de 5 chiffres (un millésime ou
#: un numéro de pan à 4 chiffres reste lisible tel quel) ; un flottant dès 4.
_MILLE_FR = ' '
_CHIFFRES_ENTIER_MIN = 5
_CHIFFRES_FLOTTANT_MIN = 4


def _grouper_milliers(texte, langue, minimum):
    """Insère le séparateur de milliers dans la partie entière de ``texte``
    (un nombre déjà imprimé) — mise en forme PURE : aucun chiffre ne change."""
    signe = '-' if texte.startswith('-') else ''
    entier, point, reste = texte.lstrip('-').partition('.')
    if not entier.isdigit() or len(entier) < minimum:
        return texte
    groupes = []
    while entier:
        groupes.insert(0, entier[-3:])
        entier = entier[:-3]
    return signe + (',' if langue == 'en' else _MILLE_FR).join(groupes) + point + reste


def nombre_tel_que_servi(valeur, langue='fr'):
    """Un nombre SANS arithmétique : ni arrondi, ni cumul, ni conversion.

    Le séparateur décimal suit la langue et les milliers se groupent (R3-18) :
    deux mises en forme, jamais un calcul. ``None`` s'imprime « — ».
    """
    if valeur is None or isinstance(valeur, bool):
        return '—'
    if isinstance(valeur, int):
        return _grouper_milliers(str(valeur), langue, _CHIFFRES_ENTIER_MIN)
    if isinstance(valeur, Decimal):
        # N4 : un Decimal (production du devis) se groupe comme un nombre.
        texte = format(valeur, 'f')
        texte = _grouper_milliers(
            texte, langue,
            _CHIFFRES_FLOTTANT_MIN if '.' in texte else _CHIFFRES_ENTIER_MIN)
        return texte.replace('.', ',') if langue != 'en' else texte
    if isinstance(valeur, float):
        texte = _grouper_milliers(repr(valeur), langue, _CHIFFRES_FLOTTANT_MIN)
        return texte.replace('.', ',') if langue != 'en' else texte
    return escape(str(valeur))


def _arrondi_groupe(valeur, decimales, langue, minimum=_CHIFFRES_FLOTTANT_MIN):
    """Le nombre ARRONDI à ``decimales`` (``Decimal``, demi vers le haut : jamais deux arrondis différents d'une
    même valeur), milliers groupés dès ``minimum`` chiffres, virgule en français."""
    quantum = Decimal(1).scaleb(-decimales)
    arrondi = Decimal(repr(float(valeur))).quantize(quantum, rounding=ROUND_HALF_UP)
    texte = _grouper_milliers(format(arrondi, 'f'), langue, minimum)
    return texte if langue == 'en' else texte.replace('.', ',')


def _est_nombre(valeur):
    return isinstance(valeur, (int, float, Decimal)) and not isinstance(valeur, bool)


def angle_deg_fr(valeur, langue='fr', decimales=0):
    """Un ANGLE imprimé : à l'entier (« 270 », jamais « 270,00002384928445 »),
    ou à ``decimales`` au plus, sans « ,0 » inutile. ``None`` s'imprime « — »."""
    if not _est_nombre(valeur):
        return nombre_tel_que_servi(valeur, langue)
    texte = _arrondi_groupe(valeur, decimales, langue)
    separateur = '.' if langue == 'en' else ','
    return texte.rstrip('0').rstrip(separateur) if decimales else texte


def angle_entier(valeur):
    """Le même arrondi que ``angle_deg_fr`` en NOMBRE (cellule de tableur,
    champ de dossier) ; une valeur absente reste absente."""
    if not _est_nombre(valeur):
        return valeur
    return int(angle_deg_fr(valeur, 'en'))


def energie_kwh_fr(valeur, langue='fr'):
    """D5 — une ÉNERGIE (kWh) s'écrit en entier, milliers groupés : « 9 609 » à toutes les pages d'un document.
    Mise en forme : la valeur servie reste celle qui est arrondie. ``None`` s'imprime « — »."""
    if not _est_nombre(valeur):
        return nombre_tel_que_servi(valeur, langue)
    return _arrondi_groupe(valeur, 0, langue)


def pourcentage_fr(valeur, langue='fr'):
    """D5 — un pourcentage à UNE décimale (« 10,3 »), deux sous 1 % (« 0,45 ») : jamais « 10,304 »."""
    if not _est_nombre(valeur):
        return nombre_tel_que_servi(valeur, langue)
    return _arrondi_groupe(valeur, 2 if 0 < abs(float(valeur)) < 1 else 1, langue)


def puissance_kwc_fr(valeur, langue='fr'):
    """D5 — une puissance (kWc) à deux décimales au plus, sans zéro inutile (« 5,4 », « 6 », « 5,39 »)."""
    if not _est_nombre(valeur):
        return nombre_tel_que_servi(valeur, langue)
    texte = _arrondi_groupe(valeur, 2, langue)
    separateur = '.' if langue == 'en' else ','
    return texte.rstrip('0').rstrip(separateur) if separateur in texte else texte


def nombre_entier_si_rond(valeur, langue='fr'):
    """Un nombre de JOURS (ou toute grandeur qui se compte) : un flottant
    rond s'imprime en entier (« 2 », jamais « 2,0 »), les autres comme
    ``nombre_tel_que_servi`` — mise en forme pure, aucune valeur ne change."""
    if isinstance(valeur, float) and valeur.is_integer():
        return nombre_tel_que_servi(int(valeur), langue)
    return nombre_tel_que_servi(valeur, langue)


_NOMBRE_A_POINT = re.compile(r'(?<![\d.])(\d+)\.(\d+)(?!\d)(?!\.\d)')


def texte_aux_nombres_lisibles(texte, langue='fr'):
    """Réécrit les nombres à point d'un texte DÉJÀ composé (une mention servie
    par le calcul, ``str`` Python d'un flottant) : virgule en français, milliers
    groupés, ni « .0 » ni « ,0 » pour un nombre rond. Aucun chiffre significatif
    ne change ; un texte sans nombre à point sort identique."""
    def remplacer(trouve):
        entier, decimales = trouve.group(1), trouve.group(2)
        entier = _grouper_milliers(entier, langue, _CHIFFRES_FLOTTANT_MIN)
        if not decimales.strip('0'):
            return entier
        return entier + ('.' if langue == 'en' else ',') + decimales

    return _NOMBRE_A_POINT.sub(remplacer, str(texte))


def valeur_imprimable(valeur, langue='fr'):
    """Une valeur scalaire servie, prête pour une cellule (texte échappé)."""
    if valeur is None:
        return '—'
    if isinstance(valeur, bool):
        if langue == 'en':
            return 'yes' if valeur else 'no'
        return 'oui' if valeur else 'non'
    if isinstance(valeur, (int, float)):
        return nombre_tel_que_servi(valeur, langue)
    if isinstance(valeur, (dict, list, tuple)):
        return escape(json.dumps(valeur, ensure_ascii=False,
                                 separators=(', ', ': ')))
    return escape(str(valeur))


def _intitule(cle):
    return escape(str(cle).replace('_', ' '))


def _table_de_lignes(lignes, langue):
    """Une liste de dictionnaires -> table (colonnes dans l'ordre servi)."""
    colonnes = []
    for ligne in lignes:
        for cle in ligne:
            if cle not in colonnes:
                colonnes.append(cle)
    entete = ''.join('<th>%s</th>' % _intitule(c) for c in colonnes)
    corps = ''.join(
        '<tr>%s</tr>' % ''.join('<td>%s</td>' % valeur_imprimable(
            ligne.get(c), langue) for c in colonnes)
        for ligne in lignes)
    return '<table class="generique"><tr>%s</tr>%s</table>' % (entete, corps)


def _bloc_generique(chemin, valeur, langue):
    if isinstance(valeur, dict):
        lignes = ''.join('<tr><th>%s</th><td>%s</td></tr>'
                         % (_intitule(cle), valeur_imprimable(v, langue))
                         for cle, v in valeur.items())
        return ('<p class="grandeur">%s</p><table class="generique">%s'
                '</table>' % (escape(chemin), lignes))
    if isinstance(valeur, list) and valeur \
            and all(isinstance(e, dict) for e in valeur):
        return ('<p class="grandeur">%s</p>%s'
                % (escape(chemin), _table_de_lignes(valeur, langue)))
    if isinstance(valeur, list):
        # Chaque élément passe par le formateur de langue (virgule, milliers) :
        # jamais le ``str`` Python d'un flottant. Déjà échappé élément par
        # élément, donc imprimé sans second échappement.
        texte = (', '.join(valeur_imprimable(e, langue) for e in valeur)
                 if valeur else valeur_imprimable(None, langue))
    else:
        texte = valeur_imprimable(valeur, langue)
    return ('<table class="generique"><tr><th>%s</th><td>%s</td></tr></table>'
            % (escape(chemin), texte))


def _section_generique(contexte):
    """Une section SANS rédacteur : ses entrées exigées, LUES telles quelles.

    Sans entrée exigée, les avertissements du moteur (ce qu'il n'a pas pu
    calculer) sont imprimés ; sans eux, la phrase de motif de la section.
    """
    section, resultat = contexte['section'], contexte['resultat']
    langue = contexte['langue']
    blocs = [_bloc_generique(chemin, valeur_au_chemin(resultat, chemin)[1],
                             langue)
             for chemin in section.get('entrees_exigees') or ()]
    if not blocs:
        from .champs_lisibles import avertissement_pour_le_client, motif_lisible
        avertissements = [avertissement_pour_le_client(
            texte_aux_nombres_lisibles(motif_lisible(str(a))))
            for a in resultat.get('avertissements') or () if str(a).strip()]
        avertissements = [a for a in avertissements if a]
        if avertissements:
            blocs.append('<ul>%s</ul>' % ''.join(
                '<li>%s</li>' % escape(a) for a in avertissements))
    return ''.join(blocs)


# ── L'assemblage ────────────────────────────────────────────────────────────


def _codes_retenus(sections, declarees):
    if sections is None:
        return [s['code'] for s in declarees]
    connus = {s['code'] for s in declarees}
    demandes = [str(code) for code in sections]
    inconnus = [code for code in demandes if code not in connus]
    if inconnus:
        raise RapportRefuse(
            "Section(s) de rapport inconnue(s) : %s — sections déclarées : %s."
            % (', '.join(inconnus), ', '.join(s['code'] for s in declarees)),
            champ='sections')
    return [s['code'] for s in declarees if s['code'] in demandes]


def _reference_du_pied(calepinage, identite, *, langue='fr', document=None):
    """« DEV-… · 22/12/2026 » : le devis lié, sinon le nom du projet, et la date.

    Décision fondateur du 22/12/2026 — le rapport peut être remis au client :
    son pied ne porte aucun numéro interne. Un projet sans titre n'y met donc
    que la date, jamais « Calepinage #N ». D107-14 — suivi de l'instant où la
    pose (``document``, sinon la courante) a été enregistrée.
    """
    from ..equipements import reference_du_devis_lie
    from ..versions import mention_de_version

    nom = (reference_du_devis_lie(calepinage)
           or str(getattr(calepinage, 'titre', '') or '').strip())
    return ' · '.join(t for t in (
        nom, (identite or {}).get('produit_le'),
        mention_de_version(calepinage, document, langue=langue)) if t)


#: Le « projet » de la garde quand ni titre, ni devis, ni client ne le nomment.
PROJET_NEUTRE = {'fr': 'Étude photovoltaïque', 'en': 'Photovoltaic study'}


def _projet_de_garde(calepinage, identite, langue):
    """La ligne « Projet » de la garde : le titre saisi, sinon sans numéro interne.

    Même décision du 22/12/2026 que le pied : à défaut de titre, la référence
    du devis lié, sinon le nom du client (ou du lead) déjà lu pour le rapport,
    sinon un libellé neutre.
    """
    from ..equipements import reference_du_devis_lie

    if str(getattr(calepinage, 'titre', '') or '').strip():
        return identite.get('projet')
    return (reference_du_devis_lie(calepinage) or identite.get('client')
            or PROJET_NEUTRE[langue])


def construire_rapport(calepinage, *, langue=None, sections=None,
                       resultat=None, resultat_stocke=None, site=None,
                       identite=None, styles=None, mentions=None, etat=None,
                       fiches_sans_pdf=None, motif_schema='', photos=None,
                       pompage=None, controles_bloquants=None):
    """Le rapport, prêt à mettre en page — aucune grandeur recalculée.

    Args:
        calepinage: le pivot (société, client, titre, résultat stocké).
        langue: la langue DEMANDÉE (``?langue=``) ; la langue servie est
            résolue par ``libelles_document.resolution_langue`` (``ar`` →
            français, mention de repli au pied).
        sections: les codes à imprimer (CALX307) ; ``None`` = toutes les
            sections déclarées, c'est-à-dire le rapport d'aujourd'hui.
        resultat / resultat_stocke / site / identite / styles: déjà lus par
            l'appelant (essais sans base) — sinon LUS ici.
        mentions: mentions supplémentaires du pied.
        etat: l'état de la conception (CALX325 — verrouillée, archivée) ; LU
            par ``gabarit_document.etat_de_conception`` quand il n'est pas
            fourni. Il ajoute sa mention au pied, il ne refuse jamais rien.
        fiches_sans_pdf: ACAL226 — les fiches retenues SANS PDF constructeur
            (``['Onduleur X : fiche PDF non déposée au catalogue']``), dites
            dans la section « système » ; vide par défaut.
        motif_schema: ACAL227 — pourquoi le schéma unifilaire n'est pas joint
            (dit dans la section « électrique ») ; ``''`` quand il l'est.
    """
    from apps.parametres.selectors import facteur_co2_reseau

    from ... import selectors
    from ..documents.gabarit_document import (
        etat_de_conception, identite_du_calepinage, styles_de_societe,
    )
    from ..documents.libelles_document import libelle, resolution_langue

    resolution = resolution_langue(calepinage, langue)
    langue_servie = resolution['langue']
    if resultat is None:
        resultat, resultat_stocke = resultat_du_rapport(calepinage)
    else:
        if not isinstance(resultat, dict) or not resultat:
            raise RapportRefuse(SANS_RESULTAT, champ='resultat')
        verifier_etancheite(resultat)
        if resultat_stocke is not None:
            verifier_etancheite(resultat_stocke)
    # Reprise lot 22 — un ancien résultat sur fichier météo ne dit jamais « PVGIS » dans le rapport imprimé.
    from .champs_lisibles import sans_pvgis_pour_un_fichier

    from .autoconsommation import taux_du_rapport

    # R92-07 — synthèse et section lisent les mêmes taux, ceux des énergies.
    resultat = taux_du_rapport(sans_pvgis_pour_un_fichier(resultat))
    if site is None:
        site = selectors.contexte_geographique(calepinage)
    if identite is None:
        identite = identite_du_calepinage(
            calepinage, titre_document=libelle(CODE_DOCUMENT, langue_servie))
        identite = dict(identite, projet=_projet_de_garde(
            calepinage, identite, langue_servie))
    if styles is None:
        styles = styles_de_societe(getattr(calepinage, 'company', None))
    if etat is None:
        etat = etat_de_conception(calepinage)
    if pompage is None:
        pompage = est_pompage(calepinage)
    pompage = bool(pompage)
    sans_sim = sans_simulation(resultat)

    declarees = sections_declarees()
    retenus = _codes_retenus(sections, declarees)
    lignes = []
    for section in declarees:
        if section['code'] not in retenus:
            continue
        if section['code'] == 'pompage' and _marche_sans_pompe(calepinage, pompage):
            continue  # P102-14 — toit d'un autre marché : un pompage resté stocké ne s'imprime pas
        if pompage and section['code'] in SECTIONS_SANS_OBJET_POMPAGE:
            continue  # décision fondateur 6 — sans objet pour une pompe
        if pompage and sans_sim and section['code'] in SECTIONS_SANS_OBJET_POMPAGE_SANS_SIMULATION:
            continue  # D-ACAL-178 — rien à imprimer sans simulation
        manque = entrees_manquantes(resultat, section)
        if pompage:  # la synthèse d'une pompe ne lit jamais la production
            manque = [m for m in manque if not m.startswith('production.')]
        cle_stockee = SOURCE_STOCKEE.get(section['code'])
        if cle_stockee and not (resultat_stocke or {}).get(cle_stockee):
            manque = manque + [cle_stockee]
        if manque and section['code'] in SECTIONS_OMISES_SANS_DONNEES:
            continue  # ACAL832 — omise : ni imprimée, ni « non calculé »
        lignes.append(dict(
            section,
            titre=libelle(section['code'], langue_servie),
            disponible=not manque,
            manque=manque,
            motif=motif_de_section(resultat, section, manque),
        ))

    pied = [resolution['mention']] + list(mentions or ())
    return {
        'code': CODE_DOCUMENT,
        'langue': langue_servie,
        'resolution_langue': resolution,
        'identite': dict(identite or {}),
        'site': dict(site or {}),
        'styles': dict(styles or {}),
        # ACAL145 — l'empreinte de la SIMULATION (``resultat.simulation``),
        # lue par ``provenance_document`` : jamais une clé racine.
        'provenance': _provenance_de_simulation(resultat),
        'mentions': [m for m in pied if m],
        'reference_pied': _reference_du_pied(
            calepinage, identite, langue=langue_servie),
        'etat': dict(etat or {}),
        'sections': lignes,
        'resultat': resultat,
        'resultat_stocke': (resultat_stocke if isinstance(resultat_stocke,
                                                          dict) else {}),
        'fiches_sans_pdf': [str(f) for f in fiches_sans_pdf or () if f],
        'motif_schema': str(motif_schema or ''),
        'photos': list(photos or ()),
        'company_id': getattr(calepinage, 'company_id', None),
        'pompage': pompage, 'pompe_du_devis': _pompe_du_devis(calepinage, resultat_stocke, lignes),
        # ACAL765 — le facteur CO₂ réglé par la société, ou ``None``.
        'facteur_co2': facteur_co2_reseau(getattr(calepinage, 'company', None)),
        'sans_simulation': bool(pompage and sans_sim),
        'controles_bloquants': list(controles_bloquants or ()),
    }


def contexte_de_section(rapport, section):
    """Ce qu'un rédacteur de section reçoit — et rien d'autre."""
    from ..documents.libelles_document import libelle

    return {
        'section': section,
        'resultat': rapport['resultat'],
        'resultat_stocke': rapport['resultat_stocke'],
        'langue': rapport['langue'],
        'site': rapport['site'],
        'identite': rapport['identite'],
        'styles': rapport['styles'],
        'provenance': rapport['provenance'],
        'fiches_sans_pdf': rapport.get('fiches_sans_pdf') or [],
        'motif_schema': rapport.get('motif_schema') or '',
        'photos': rapport.get('photos') or [],
        'company_id': rapport.get('company_id'),
        'pompage': bool(rapport.get('pompage')),
        'facteur_co2': rapport.get('facteur_co2'),
        'pompe_du_devis': rapport.get('pompe_du_devis') or '',
        'sans_simulation': bool(rapport.get('sans_simulation')),
        'controles_bloquants': rapport.get('controles_bloquants') or [],
        'libelle': functools.partial(libelle, langue=rapport['langue']),
    }


# ── La mise en page ─────────────────────────────────────────────────────────

#: La feuille propre au rapport, AJOUTÉE à celle du gabarit — noir et gris de
#: la charte d'impression, aucune couleur de plus.
CSS_RAPPORT = (
    '.section-rapport{margin-bottom:4mm;}'
    '.motif{border-left:0.8mm solid #999;padding:1.5mm 2.5mm;'
    'background:#f2f2f2;}'
    '.grandeur{font-weight:bold;margin:3mm 0 1mm 0;}'
    '.garde th{width:45%;}'
)


def _motif_html(section, langue):
    from ..documents.libelles_document import libelle

    manque = section.get('manque') or []
    blocs = ['<p class="motif">%s</p>'
             % escape(section.get('motif') or section['motif_si_absent'])]
    if manque:
        # ACAL1656 — chaque donnée en intitulé de métier, jamais son chemin
        # (« electrique.chainage » → « câblage des chaînes »).
        from .champs_lisibles import champ_en_clair

        blocs.append('<p class="note">%s : %s</p>'
                     % (escape(libelle('donnee_manquante', langue)),
                        escape(', '.join(champ_en_clair(c) or 'une donnée sans intitulé'
                                         for c in manque))))
    return ''.join(blocs)


def _html_section(rapport, section):
    langue = rapport['langue']
    if section['disponible']:
        redacteur = redacteur_de_section(section['code']) \
            or _section_generique
        corps = redacteur(contexte_de_section(rapport, section)) or ''
        if not corps.strip():
            # Une section n'est jamais imprimée VIDE : sa phrase de motif.
            corps = _motif_html(section, langue)
    else:
        corps = _motif_html(section, langue)
        if section['code'] == 'electrique':
            # ACAL227 — section absente : le motif du schéma y est dit aussi.
            from .electrique import html_motif_schema

            corps += html_motif_schema(rapport.get('motif_schema'))
    from .champs_lisibles import sans_jargon_interne

    return ('<section class="section-rapport" data-section="%s"><h2>%s</h2>'
            '%s</section>' % (escape(section['code'], quote=True),
                              escape(section['titre']),
                              sans_jargon_interne(corps)))


def html_de_rapport(rapport):
    """Le rapport en HTML AUTONOME habillé du gabarit société."""
    from ..documents.gabarit_document import (
        document_html, page_de_garde_html,
    )
    from ..documents.libelles_document import libelle, libelles_de_garde

    langue = rapport['langue']
    corps, feuilles = [], [CSS_RAPPORT]
    for section in rapport['sections']:
        if section['code'] == 'garde':
            corps.append(page_de_garde_html(
                rapport['identite'], rapport['site'], rapport['provenance'],
                rapport['styles'], libelles=libelles_de_garde(langue)))
        else:
            corps.append(_html_section(rapport, section))
            feuilles.append(feuille_de_section(section['code']))
    return document_html(
        ''.join(corps), titre=libelle(CODE_DOCUMENT, langue),
        styles=rapport['styles'], provenance=rapport['provenance'],
        mentions=rapport['mentions'], langue=langue, css=''.join(feuilles),
        etat=rapport.get('etat'), reference=rapport['reference_pied'])


def html_du_rapport(calepinage, *, paginer=True, **options):
    """L'UNIQUE mise en page du rapport : le PDF et l'aperçu la partagent.

    ACAL226 — c'est la version PAGINÉE (garde, sommaire en page 2, une
    section par page) qui est servie ; ``html_de_rapport`` n'est plus que
    l'assembleur interne des sections. ``paginer=False`` (essais purs sans
    rendu PDF) rend l'assemblage brut : ``_pages_attendues`` rend chaque
    section pour compter ses pages.
    """
    return _html_et_pages_du_rapport(calepinage, paginer=paginer,
                                     **options)[0]


def _controles_bloquants(calepinage):
    """P96-16 — les contrôles électriques que l'écran dit BLOQUANTS (``code``, ``libelle``)."""
    try:
        from ..pret_a_envoyer import controles_electriques

        return [c for c in controles_electriques(calepinage)
                if c['etat'] == 'bloquant' and c['code'] != 'verdict_electrique']
    except Exception:  # la lecture ne doit jamais empêcher le rapport
        logging.getLogger(__name__).warning('contrôles électriques illisibles', exc_info=True)
        return []


def _html_et_pages_du_rapport(calepinage, *, paginer=True, **options):
    """``(html, pages_du_corps)`` — l'HTML de ``html_du_rapport`` et le nombre
    de pages qu'il imprime quand il a été compté (``html_de_rapport_pagine``), sinon
    ``None``."""
    from .mise_en_page import html_de_rapport_pagine

    if 'photos' not in options:  # ACAL759 : lues UNE fois
        from ..documents.document_asbuilt import _photos_du_calepinage

        options['photos'] = _photos_du_calepinage(calepinage)
    if 'fiches_sans_pdf' not in options:
        options['fiches_sans_pdf'] = _fiches_sans_pdf(calepinage)
    if 'motif_schema' not in options:
        options['motif_schema'] = _motif_schema(
            _schema_du_calepinage(calepinage))
    if 'controles_bloquants' not in options:  # P96-16
        options['controles_bloquants'] = _controles_bloquants(calepinage)
    rapport = construire_rapport(calepinage, **options)
    return (html_de_rapport_pagine(rapport, avec_pages=True) if paginer
            else (html_de_rapport(rapport), None))


def _annexes_du_calepinage(calepinage):
    """Les fiches constructeur retenues d'un calepinage ENREGISTRÉ.

    Un calepinage non enregistré (``pk`` absent : essais purs) ou sans société
    n'a aucune annexe — la lecture des équipements exige la base.
    """
    if not getattr(calepinage, 'pk', None) \
            or getattr(calepinage, 'company', None) is None:
        return []
    from .systeme import annexes_pdf

    return annexes_pdf(calepinage)


def _fiches_sans_pdf(calepinage):
    from .systeme import LIBELLE_FAMILLE

    return ['%s : %s' % (a['designation'] or LIBELLE_FAMILLE.get(
        a['famille'], a['famille']), a['motif'])
        for a in _annexes_du_calepinage(calepinage) if not a['pdf_key']]


def _schema_du_calepinage(calepinage):
    """ACAL227 — le schéma unifilaire NATIF d'un calepinage ENREGISTRÉ
    (``sld.schema_du_calepinage``), ou ``None`` (essais purs sans base, comme
    ``_annexes_du_calepinage``). Une conception qui ne se calcule pas devient
    un schéma NON dessiné qui nomme l'erreur — le rapport reste servi.
    """
    if not getattr(calepinage, 'pk', None) \
            or getattr(calepinage, 'company', None) is None:
        return None
    from ..sld import schema_du_calepinage

    try:
        return schema_du_calepinage(calepinage)
    except Exception as erreur:  # motif nommé au rapport
        logger.warning("schema du calepinage : échec ignoré, comportement dégradé", exc_info=True)
        return {'svg': None, 'bloquants': [str(erreur)], 'manquantes': []}


def _motif_schema(schema):
    if schema is None or schema.get('svg'):
        return ''
    from .electrique import motif_du_schema

    return motif_du_schema(schema)


_TOTAL_DE_PAGES = 'counter(pages)'


def _html_avec_total_de_pages(html, total):
    """R3-18 — le même HTML, dont le « page X / N » imprime ``total`` : le
    compteur ``counter(pages)`` du gabarit ne compte que le CORPS, avant la
    jonction du schéma unifilaire et des fiches constructeur."""
    return html.replace(_TOTAL_DE_PAGES, '"%d"' % int(total))


def _remplacer_pages_de_tete(octets_joints, nombre, octets_tete):
    """``octets_joints`` dont les ``nombre`` premières pages sont remplacées
    par ``octets_tete`` (même nombre de pages : seul le total du pied change)."""
    import fitz  # PyMuPDF

    from .systeme import fusionner_octets_pdf

    document = fitz.open(stream=octets_joints, filetype='pdf')
    try:
        document.delete_pages(0, nombre - 1)
        suite = document.tobytes() if document.page_count else b''
    finally:
        document.close()
    return fusionner_octets_pdf([octets_tete, suite])


def _total_apres_jonction(html, octets_corps, octets_joints, *, company):
    """R3-18 — « page X / N » compte le document REMIS : le corps seul est
    rendu d'abord (``render_pdf``), puis le schéma et les fiches s'y joignent ;
    quand la jonction ajoute des pages, le corps est rendu une seconde fois
    avec le vrai total et remplace ses pages de tête. Sans jonction, ou si le
    corps ne se compte pas, ``octets_joints`` est rendu inchangé."""
    from core.pdf import render_pdf

    from ..pack_technique import compter_pages

    corps, total = compter_pages(octets_corps), compter_pages(octets_joints)
    if not corps or total <= corps:
        return octets_joints
    nouveau = render_pdf(html=_html_avec_total_de_pages(html, total),
                         company=company)
    if compter_pages(nouveau) != corps:  # jamais un corps qui change de longueur
        return octets_joints
    return _remplacer_pages_de_tete(octets_joints, corps, nouveau)


def _corps_au_total(html, attendues, ajout, *, company):
    """ACAL1307 — les octets du CORPS, rendus UNE fois quand c'est possible.

    ``ajout`` — les pages que la jonction (schéma, fiches) ajoutera, connues
    AVANT le rendu ; ``attendues`` — les pages du corps publiées par le
    sommaire (``html_de_rapport_pagine``). Le « page X / N » imprime alors
    ``attendues + ajout`` dès la première mise en page. Si le corps rendu n'a
    pas le nombre de pages prévu (ou s'il n'a pas été compté), le chemin
    R3-18 d'origine reprend : rendu natif, puis second rendu au vrai total,
    gardé seulement s'il ne change pas de longueur."""
    from core.pdf import render_pdf

    from ..pack_technique import compter_pages

    if not ajout:
        return render_pdf(html=html, company=company)
    if attendues:
        corps = render_pdf(
            html=_html_avec_total_de_pages(html, attendues + ajout),
            company=company)
        if compter_pages(corps) == attendues:
            return corps
    natif = render_pdf(html=html, company=company)
    pages = compter_pages(natif)
    if not pages:
        return natif
    nouveau = render_pdf(html=_html_avec_total_de_pages(html, pages + ajout),
                         company=company)
    return nouveau if compter_pages(nouveau) == pages else natif


def _suite_du_rapport(calepinage, schema, *, company):
    """ACAL1307 — ce qui suit le corps (schéma unifilaire puis fiches
    constructeur), assemblé SANS le corps pour en compter les pages avant de
    le rendre ; ``b''`` quand rien ne suit. ``None`` quand des fiches existent
    mais aucun schéma ne les précède : la jonction se fait alors sur le corps
    (``rendre_rapport_avec_annexes`` ne fusionne jamais un document vide)."""
    suite = b''
    if schema is not None:
        # ACAL227 — le schéma unifilaire suit le corps du rapport, AVANT les
        # fiches constructeur ; absent, aucune page n'est ajoutée (le motif
        # est dit dans la section électrique).
        from .electrique import (
            bloc_schema_unifilaire, rendre_rapport_avec_schema,
        )

        suite, _motif = rendre_rapport_avec_schema(
            calepinage, b'', company=company,
            construire_bloc=functools.partial(bloc_schema_unifilaire,
                                              schema=schema))
    if any(a['pdf_key'] for a in _annexes_du_calepinage(calepinage)):
        if not suite:
            return None
        from .systeme import rendre_rapport_avec_annexes

        suite, _manques = rendre_rapport_avec_annexes(calepinage, suite)
    return suite


def rendre_rapport(calepinage, *, company=None, **options):
    """Octets PDF du rapport, via ``core.pdf.render_pdf`` (ARC11).

    ACAL227 — le corps est suivi du schéma unifilaire natif quand il se
    dessine (``electrique.rendre_rapport_avec_schema``) ; sinon le motif est
    dit dans la section électrique et aucune page n'est ajoutée.

    ACAL226 — le rapport paginé (sommaire, une section par page) est suivi,
    pour chaque fiche retenue qui porte un PDF constructeur, d'une page
    séparatrice et de ce PDF (``systeme.rendre_rapport_avec_annexes``). Une
    fiche sans PDF n'ajoute AUCUNE page et est dite dans la section système.

    ACAL1307 — la suite (schéma, fiches) est assemblée AVANT le corps : ses
    pages s'ajoutent au total publié par le sommaire, et le corps est mis en
    page UNE seule fois avec le vrai « page X / N » (avant : un premier rendu,
    puis un second rendu complet pour corriger le total).

    La société est celle du calepinage quand l'appelant ne la fournit pas —
    jamais lue d'une requête.

    La publication ``GET resultat/`` (lue par plusieurs sections et par le
    schéma) n'est calculée qu'UNE fois par rapport, puis relâchée.
    """
    from ..publication_unique import une_publication_par_lecture

    with une_publication_par_lecture():
        return _octets_du_rapport(calepinage, company=company, **options)


def _octets_du_rapport(calepinage, *, company, **options):
    """Le corps de ``rendre_rapport``, sous la mémoire de publication."""
    from ..pack_technique import compter_pages
    from .systeme import fusionner_octets_pdf

    company = company or getattr(calepinage, 'company', None)
    schema = _schema_du_calepinage(calepinage)
    options.setdefault('motif_schema', _motif_schema(schema))
    html, attendues = _html_et_pages_du_rapport(calepinage, **options)
    suite = _suite_du_rapport(calepinage, schema, company=company)
    if suite is None:  # fiches sans schéma : jonction sur le corps (R3-18)
        from core.pdf import render_pdf
        from .systeme import rendre_rapport_avec_annexes

        corps = render_pdf(html=html, company=company)
        octets, _manques = rendre_rapport_avec_annexes(calepinage, corps)
        if octets is not corps:
            octets = _total_apres_jonction(html, corps, octets,
                                           company=company)
        return octets
    corps = _corps_au_total(html, attendues,
                            compter_pages(suite) if suite else 0,
                            company=company)
    return fusionner_octets_pdf([corps, suite]) if suite else corps
