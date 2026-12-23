"""P94-02 (décision du 21/12, « un seul calcul batterie ») — la simulation heure par heure prend la batterie
DU DEVIS lié quand la saisie électrique du calepinage n'en désigne pas d'autre.

Avant : le produit et les packs du devis étaient lus, mais aucune stratégie n'étant saisie le bloc batterie était
omis ; l'écran disait 52 % de couverture à côté d'un devis à 99 %. La batterie du devis se pilote désormais comme
le devis la calcule (``autoconso`` : le surplus la charge, elle sert la maison). Ses grandeurs restent celles de
la FICHE produit (``chaines.batterie_du_calepinage``) : ni capacité ni rendement n'est écrit ici. Une batterie ou
une stratégie SAISIE l'emporte toujours ; un produit saisi SANS stratégie reste omis en le disant (D-CALX 7).

``VERSION_SIMULATION`` n'est pas montée : une simulation rangée sans cette batterie reste servie, annoncée « sans
la batterie du devis », jusqu'à son recalcul (un geste, ou une pose changée) ; aucun recalcul de masse.
"""
from __future__ import annotations

from .etapes.batterie import MOTIF_SANS_DECLARATION, MOTIF_SANS_STRATEGIE

#: Comment le devis pilote sa batterie, et la seule stratégie que ``ventes/horaire/batterie_servie.py`` relit.
STRATEGIE_DU_DEVIS = 'autoconso'

#: Clé de l'en-tête de simulation : ``{produit, packs}``, la ligne du devis que le calcul a comptée.
CLE_TRACE = 'batterie_du_devis'

MOTIF_BATTERIE_DU_DEVIS_CHANGEE = (
    'simulation périmée : la batterie du devis lié a changé depuis le calcul ; la simulation est à refaire.')

GESTE_RELANCER = 'Pour la compter, relancez la simulation.'
GESTE_DESIGNER = "Pour la compter, désignez-la à l'étape Électrique, puis relancez la simulation."


def _sans_batterie_choisie(document):
    """Lot 73 — « Garder le calepinage » : l'installation sans batterie est un CHOIX écrit au document."""
    return (isinstance(document, dict) and document.get('scenario') == 'reseau'
            and document.get('scenarioSource') == 'choix')


def _ligne_a_simuler(lignes, document):
    """``{produit, packs}`` de LA batterie que la simulation prend au devis (``arbitrage_devis._lignes_du_devis``),
    ou ``None`` : aucune, plusieurs lignes (le calepinage n'en simule qu'une, le devis les additionne), batterie
    de la seule option « avec » (la pose décrit l'option sans), ou installation choisie sans batterie."""
    batteries = [ligne for ligne in lignes if ligne.get('element') == 'batterie']
    if len(batteries) != 1 or batteries[0].get('variante') == 'avec' or _sans_batterie_choisie(document):
        return None
    quantite = float(batteries[0].get('quantite') or 0)
    return {'produit': batteries[0].get('produit'), 'packs': int(round(quantite)) if quantite >= 1 else None}


def _ligne_du_devis_lie(calepinage, document):
    from .arbitrage_devis import _lignes_du_devis
    from .devis import _devis_lie_actif

    devis = _devis_lie_actif(calepinage) if getattr(calepinage, 'devis_id', None) else None
    return None if devis is None else _ligne_a_simuler(_lignes_du_devis(devis), document)


def completer_la_declaration(declaration, batterie, calepinage, document):
    """La déclaration que la simulation lit, complétée quand sa batterie vient du devis lié : la stratégie du
    devis à défaut de saisie (``provenance.strategie = 'devis'``) et la ligne comptée (:data:`CLE_TRACE`)."""
    if batterie['provenance'].get('produit') != 'devis':
        return declaration
    if _sans_batterie_choisie(document) and not declaration.get('strategie'):
        return {}
    ligne = _ligne_du_devis_lie(calepinage, document)
    if ligne is None or str(ligne['produit']) != str(batterie['produit'].pk):
        return declaration
    if batterie['provenance'].get('packs') == 'explicite':
        ligne['packs'] = None  # le nombre SAISI fait foi : celui du devis ne périme rien
    completee = dict(declaration, **{CLE_TRACE: ligne})
    if not declaration.get('strategie'):
        completee.update(strategie=STRATEGIE_DU_DEVIS,
                         provenance=dict(batterie['provenance'], strategie='devis'))
    return completee


def _du_devis(contexte):
    declaration = (contexte or {}).get('batterie')
    return declaration.get(CLE_TRACE) if isinstance(declaration, dict) else None


def trace_simulee(contexte, blocs):
    """Pour l'en-tête du résultat : la ligne du devis réellement simulée, ``{}`` sinon."""
    ligne = _du_devis(contexte)
    return {CLE_TRACE: ligne} if ligne and (blocs.get('batterie') or {}).get('groupes') else {}


def _omise_faute_de_choix(bloc):
    """Le bloc rangé a omis la batterie parce que rien n'était déclaré ou choisi (avant cette règle)."""
    motif = str((bloc if isinstance(bloc, dict) else {}).get('motif_absence') or '')
    return motif.startswith((MOTIF_SANS_DECLARATION, MOTIF_SANS_STRATEGIE))


def a_refaire_a_la_main(resultat, contexte):
    """Vrai quand « Simuler » compterait aujourd'hui la batterie du devis que le résultat RANGÉ a omise faute de
    choix : le bouton ne répond plus « déjà calculé ». Lu par la VUE seule : les relances automatiques gardent
    leur « à jour » (aucun appel météo de masse). Omise pour une autre raison (fiche sans rendement, courbe
    absente…) : un recalcul n'y changerait rien."""
    return bool(_du_devis(contexte)) and isinstance(resultat, dict) and _omise_faute_de_choix(resultat.get('batterie'))


def motif_batterie_changee(resultat, document, porteur):
    """``''`` tant que la ligne du devis que la simulation RANGÉE a comptée est celle d'aujourd'hui, sinon le
    motif. Sans trace (aucune batterie du devis simulée), rien n'est lu. Une variante lit le devis de son
    calepinage. Lecture pure."""
    entete = resultat.get('simulation') if isinstance(resultat, dict) else None
    simulee = entete.get(CLE_TRACE) if isinstance(entete, dict) else None
    if not isinstance(simulee, dict) or porteur is None:
        return ''
    courante = _ligne_du_devis_lie(getattr(porteur, 'calepinage', None) or porteur, document)
    if courante is not None and simulee.get('packs') is None:
        courante['packs'] = None
    return '' if courante == simulee else MOTIF_BATTERIE_DU_DEVIS_CHANGEE


def geste_pour_la_compter(bloc, lignes, document):
    """Ce que l'atelier fait pour que la batterie du devis entre dans la simulation : relancer quand elle serait
    prise, la désigner sinon ; omise pour une cause nommée (fiche sans rendement…), le motif du bloc."""
    motif = str((bloc if isinstance(bloc, dict) else {}).get('motif_absence') or '')
    if motif and not _omise_faute_de_choix(bloc):
        return motif
    return GESTE_RELANCER if _ligne_a_simuler(lignes, document) else GESTE_DESIGNER
