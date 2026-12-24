"""P94-02 (décision du 21/12, « un seul calcul batterie ») — la simulation heure par heure prend la batterie
DU DEVIS lié quand la saisie électrique du calepinage n'en désigne pas d'autre.

Avant : le produit et les packs du devis étaient lus, mais aucune stratégie n'étant saisie le bloc batterie était
omis ; l'écran disait 52 % de couverture à côté d'un devis à 99 %. La batterie du devis se pilote désormais comme
le devis la calcule (``autoconso`` : le surplus la charge, elle sert la maison). Ses grandeurs restent celles de
la FICHE produit (``chaines.batterie_du_calepinage``) : ni capacité ni rendement n'est écrit ici. Une batterie ou
une stratégie SAISIE l'emporte toujours ; un produit saisi SANS stratégie reste omis en le disant (D-CALX 7).

Ce module ne DÉCIDE pas de la batterie : ``batterie_du_dossier`` décide pour le bordereau, les schémas et le
rapport ; ici, sa réponse devient les paramètres de la simulation.

``VERSION_SIMULATION`` n'est pas montée : une simulation rangée sans cette batterie reste servie, annoncée « sans
la batterie du devis », jusqu'à son recalcul (un geste, ou une pose changée) ; aucun recalcul de masse.
"""
from __future__ import annotations

from .etapes.batterie import MOTIF_SANS_DECLARATION, MOTIF_SANS_STRATEGIE

#: Comment le devis pilote sa batterie, et la seule stratégie que ``ventes/horaire/batterie_servie.py`` relit.
STRATEGIE_DU_DEVIS = 'autoconso'

#: Clé de l'en-tête de simulation : ``{produit, packs}``, la ligne du devis que le calcul a comptée ; plusieurs
#: batteries : ``{'lignes': [{produit, packs}, …]}``.
CLE_TRACE = 'batterie_du_devis'

#: Clé sœur, quand le calcul a OMIS la batterie du devis (fiche sans capacité, sans rendement…) :
#: ``{'ligne': <la forme de CLE_TRACE>, 'fiches': <empreinte des fiches lues>}``. Le devis corrigé ou la fiche
#: remplie périme la simulation ; sans elle, le résultat « sans batterie » restait « déjà calculé ».
CLE_OMISE = 'batterie_du_devis_omise'

MOTIF_BATTERIE_DU_DEVIS_CHANGEE = (
    'simulation périmée : la batterie du devis lié a changé depuis le calcul ; la simulation est à refaire.')

GESTE_RELANCER = 'Pour la compter, relancez la simulation.'
GESTE_DESIGNER = "Pour la compter, désignez-la à l'étape Électrique, puis relancez la simulation."


def _trace(lignes):
    """Ce que la simulation compte du devis (:data:`CLE_TRACE`) ; ``None`` : aucune batterie, ou une ligne sans
    produit du catalogue (donc sans fiche) : un parc dont on ignore une partie ne se simule pas."""
    if not lignes or not all(ligne['produit'] for ligne in lignes):
        return None
    comptees = [{'produit': ligne['produit'],
                 'packs': int(round(ligne['quantite'])) if ligne['quantite'] >= 1 else None} for ligne in lignes]
    return comptees[0] if len(comptees) == 1 else {'lignes': sorted(comptees, key=lambda ligne: ligne['produit'])}


def _empreinte_des_fiches(trace, company):
    """L'empreinte des fiches techniques des produits de ``trace`` : ce que la simulation y a lu, ou pas trouvé."""
    import hashlib
    import json

    from apps.stock.selectors import specs_for_produit

    from .produits_de_page import get_produit_scoped

    fiches = [[ligne['produit'], specs_for_produit(get_produit_scoped(company, ligne['produit'])) or {}]
              for ligne in trace.get('lignes') or [trace]]
    return hashlib.sha256(json.dumps(fiches, sort_keys=True, default=str).encode()).hexdigest()


def batterie_a_simuler(calepinage, donnees, materiel, company, document):
    """Le parc du dossier (``batterie_du_dossier.batterie_resolue``) pour la simulation : ``{saisie, provenance,
    groupes}``, un groupe par fiche, et les lignes de devis comptées sous :data:`CLE_TRACE`. Toutes les batteries,
    ou aucune : ``None`` sans batterie, ou quand l'une n'a pas de produit au catalogue."""
    from .batterie_du_dossier import batterie_resolue

    batteries, lignes, _option = batterie_resolue(calepinage, donnees, materiel, company, document)
    if not batteries or None in batteries:
        return None
    ligne = _trace(lignes)
    if ligne and batteries[0]['provenance'].get('packs') == 'explicite':
        ligne['packs'] = None  # le nombre SAISI fait foi : celui du devis ne périme rien
    return {'saisie': batteries[0]['saisie'], 'provenance': batteries[0]['provenance'], CLE_TRACE: ligne,
            'fiches': _empreinte_des_fiches(ligne, company or calepinage.company) if ligne else None,
            'groupes': [{'groupe': str(getattr(batterie['produit'], 'nom', '') or '').strip() or 'Batterie',
                         'packs': batterie['packs'], 'specs': batterie['specs']} for batterie in batteries]}


def completer_la_declaration(declaration, batterie):
    """La déclaration que la simulation lit, complétée quand sa batterie vient du devis lié : la stratégie du
    devis à défaut de saisie (``provenance.strategie = 'devis'``) et la ligne comptée (:data:`CLE_TRACE`)."""
    ligne = batterie.get(CLE_TRACE)
    if not ligne:
        return declaration
    completee = dict(declaration, **{CLE_TRACE: ligne, CLE_OMISE: {'ligne': ligne, 'fiches': batterie.get('fiches')}})
    if not declaration.get('strategie'):
        completee.update(strategie=STRATEGIE_DU_DEVIS,
                         provenance=dict(batterie['provenance'], strategie='devis'))
    return completee


def _du_devis(contexte):
    declaration = (contexte or {}).get('batterie')
    return declaration.get(CLE_TRACE) if isinstance(declaration, dict) else None


def trace_simulee(contexte, blocs):
    """Pour l'en-tête du résultat : la ligne du devis réellement simulée (:data:`CLE_TRACE`), ou celle que le
    calcul a omise (:data:`CLE_OMISE`) ; ``{}`` sans batterie du devis à simuler."""
    ligne = _du_devis(contexte)
    if not ligne:
        return {}
    if (blocs.get('batterie') or {}).get('groupes'):
        return {CLE_TRACE: ligne}
    return {CLE_OMISE: contexte['batterie'][CLE_OMISE]}


def _omise_faute_de_choix(bloc):
    """Le bloc rangé a omis la batterie parce que rien n'était déclaré ou choisi (avant cette règle)."""
    motif = str((bloc if isinstance(bloc, dict) else {}).get('motif_absence') or '')
    return motif.startswith((MOTIF_SANS_DECLARATION, MOTIF_SANS_STRATEGIE))


def _trace_rangee(resultat, cle):
    entete = resultat.get('simulation') if isinstance(resultat, dict) else None
    trace = entete.get(cle) if isinstance(entete, dict) else None
    return trace if isinstance(trace, dict) else None


def a_refaire_a_la_main(resultat, contexte):
    """Vrai quand « Simuler » compterait aujourd'hui la batterie du devis que le résultat RANGÉ a omise : faute de
    choix, ou sans dire laquelle (rangé avant :data:`CLE_OMISE` : on ne sait pas si elle a changé, il se refait une
    fois). Le bouton ne répond plus « déjà calculé ». Lu par la VUE seule : les relances automatiques gardent
    leur « à jour » (aucun appel météo de masse). Omise en le disant : :func:`motif_batterie_changee` décide."""
    if not _du_devis(contexte) or not isinstance(resultat, dict):
        return False
    bloc = resultat.get('batterie')
    if _omise_faute_de_choix(bloc):
        return True
    return (isinstance(bloc, dict) and not bloc.get('groupes') and bool(bloc.get('motif_absence'))
            and _trace_rangee(resultat, CLE_OMISE) is None)


def _ligne_du_jour(calepinage, document):
    """Ce que la simulation prendrait au devis AUJOURD'HUI, la saisie électrique enregistrée comprise."""
    from .batterie_du_dossier import lignes_de_batterie_du_devis
    from .electrique import entree_stockee

    return _trace(lignes_de_batterie_du_devis(calepinage, entree_stockee(calepinage), document)[0])


def motif_batterie_changee(resultat, document, porteur):
    """``''`` tant que la ligne du devis que la simulation RANGÉE a comptée (ou omise en le disant, avec les fiches
    lues) est celle d'aujourd'hui, sinon le motif. Sans trace (aucune batterie du devis à simuler), rien n'est lu.
    Une variante lit le devis de son calepinage. Lecture pure."""
    omise = _trace_rangee(resultat, CLE_OMISE)
    simulee = omise.get('ligne') if omise else _trace_rangee(resultat, CLE_TRACE)
    if not isinstance(simulee, dict) or porteur is None:
        return ''
    calepinage = getattr(porteur, 'calepinage', None) or porteur
    courante = _ligne_du_jour(calepinage, document)
    if courante and 'packs' in courante and simulee.get('packs', 0) is None:
        courante['packs'] = None
    if courante != simulee:
        return MOTIF_BATTERIE_DU_DEVIS_CHANGEE
    if omise and omise.get('fiches') != _empreinte_des_fiches(courante, calepinage.company):
        return MOTIF_BATTERIE_DU_DEVIS_CHANGEE
    return ''


def seule_la_batterie_a_change(servi):
    """Vrai quand un résultat SERVI (``resultat/``, ou le contrat du productible posé qui en vient) n'est périmé que
    par la batterie du devis : la pose et sa production n'ont pas bougé, elles restent servies, dites périmées."""
    servi = servi if isinstance(servi, dict) else {}
    return bool((servi.get('simulation_perimee') or servi.get('perime'))
                and MOTIF_BATTERIE_DU_DEVIS_CHANGEE in str(servi.get('motif') or ''))


def geste_pour_la_compter(bloc, calepinage):
    """Ce que l'atelier fait pour que la batterie du devis entre dans la simulation : relancer quand elle serait
    prise, la désigner sinon ; omise pour une cause nommée (fiche sans rendement…) et toujours vraie, le motif
    du bloc."""
    motif = str((bloc if isinstance(bloc, dict) else {}).get('motif_absence') or '')
    if (motif and not _omise_faute_de_choix(bloc)
            and not motif_batterie_changee(getattr(calepinage, 'resultat', None), None, calepinage)):
        return motif
    return GESTE_RELANCER if _ligne_du_jour(calepinage, None) else GESTE_DESIGNER
