"""CAL145 — comparer les variantes sur la PRODUCTION, à la LECTURE.

LE CONSTAT
----------
``CalepinageVariante`` (CAL9) compare des COMPTAGES de modules, et
``compare_scenarios`` (``apps/ventes/solar_design.py``) compare des scénarios
de DEVIS : aucun des deux ne confronte deux plans de pose sur leur production
simulée. Le contrat committé ``contract_samples/variantes_comparer.json``
porte pourtant déjà les colonnes de production (PACT10 : elles ont été
écrites AVANT, pour que le comparatif ne dérive pas du contrat le jour où
elles arrivent) — elles restaient vides parce que rien ne savait les remplir.

LES TROIS DISCIPLINES TENUES ICI
--------------------------------
1. **Calculé À LA LECTURE, jamais stocké.** Ce module ne persiste RIEN et ne
   lance AUCUNE simulation : il LIT le résultat déposé par le moteur sur
   chaque variante et en extrait les colonnes. Même discipline que
   ``core/calepinage/etude.py`` — un comparatif figé en base serait faux le
   lendemain sans que personne ne le sache.
2. **L'empreinte d'entrée fait foi.** Si le résultat porte l'empreinte du
   layout qui l'a produit et qu'elle DIFFÈRE de celle de la variante
   d'aujourd'hui, la production est PÉRIMÉE : la variante est publiée « non
   simulée », avec son motif. Le comparatif suit donc l'empreinte sans qu'on
   ait besoin d'invalider quoi que ce soit à l'écriture.
3. **Non simulée ⇒ ``None`` partout, jamais ``0``.** Un zéro se lirait « zéro
   kWh » là où personne n'a lancé de simulation.

DEUX FORMES DE RÉSULTAT SONT LUES, ET C'EST VOULU
--------------------------------------------------
Le moteur de production du module (CAL138/CAL142) écrit un bloc IMBRIQUÉ
(``production.total.p50_kwh``) ; les résultats venus du parcours devis sont
PLATS (``production.p50_kwh``, forme d'``apps/ventes/etude._pr_block``). Les
deux sont acceptées et rendues dans la MÊME forme plate, celle du contrat :
le comparatif n'a pas à savoir quel chemin a produit le chiffre.

Module PUR : aucune base, aucun réseau, aucun prix.
"""
from __future__ import annotations

import functools
import logging
from .valeurs import nombre as _nombre

logger = logging.getLogger(__name__)

__all__ = ['CLES_PRODUCTION', 'MOTIF_NON_SIMULEE', 'MOTIF_PERIMEE',
           'NOMBRE_PERTES_DOMINANTES', 'colonnes_production',
           'dernier_retour_servi', 'hypotheses_comparees', 'retour_possible_servi',
           'verdict_electrique_de_la_variante']


def en_une_lecture(lecture):
    """Décorateur — ``lecture`` (une lecture PURE : le comparatif des variantes, les lectures de l'étape
    Électrique) calculée en UNE passe : la conception, le verdict de publication, le lead, les réglages, les
    produits et leurs fiches sont lus une fois au lieu d'une fois par sous-calcul. Ré-entrant ; tout est
    relâché à la fin de l'appel, réussi ou non : rien ne passe d'une requête à l'autre."""
    @functools.wraps(lecture)
    def lire(*args, **options):
        from .. import selectors
        from .pret_a_envoyer import une_lecture

        with une_lecture(), selectors.lignes_lues_une_fois():
            return selectors.detail_lu_une_fois(functools.partial(lecture, **options), *args)
    return lire


def rattachees(variantes, calepinage):
    """Les variantes, chacune avec le parent DÉJÀ lu (pas une relecture par
    ligne)."""
    lignes = list(variantes)
    for variante in lignes:
        variante.calepinage = calepinage
    return lignes


def p50_de_reference(pivot, production_comparee):
    """CAL145 — le P50 contre lequel se lisent les écarts, ``None`` quand le
    pivot manque ou n'est pas (ou plus) simulé."""
    if pivot is None:
        return None
    simulee, production, _ = production_comparee(pivot)
    return production.get('p50_kwh') if simulee else None


def verdict_electrique_de_la_variante(variante):
    """ACAL172 — ``{verdict, bloquants}`` de LA variante (codes des
    bloquants), évalué sur SON ``roof_layout`` par la lecture unique
    ``electrique.verdict_de_conception``. Lecture pure ; une variante sans
    conception, ou des entrées illisibles, rendent ``indetermine``."""
    from .electrique import TemperaturesInvalides, verdict_de_conception

    indetermine = {'verdict': 'indetermine', 'bloquants': []}
    calepinage = getattr(variante, 'calepinage', None)
    document = getattr(variante, 'roof_layout', None)
    if calepinage is None or not isinstance(document, dict) or not document:
        return indetermine
    try:
        verdict = verdict_de_conception(calepinage, layout=document, porteur_simulation=variante)
    except TemperaturesInvalides:
        return indetermine
    return {'verdict': verdict['verdict'],
            'bloquants': [b['code'] for b in verdict['bloquants']]}


#: Les colonnes de production du contrat ``variantes_comparer.json`` —
#: ``pertes_dominantes`` est traitée à part (c'est une liste, jamais ``None``).
CLES_PRODUCTION = ('p50_kwh', 'p75_kwh', 'p90_kwh', 'performance_ratio',
                   'specific_yield_kwh_kwc', 'self_consumption_rate')

#: Combien de postes de perte on met en avant. Trois : de quoi nommer ce qui
#: sépare deux variantes sans transformer une colonne en tableau.
NOMBRE_PERTES_DOMINANTES = 3

MOTIF_NON_SIMULEE = (
    "Cette variante n'a pas été simulée : aucune production n'est publiée "
    '(les colonnes restent vides, jamais à 0).')
MOTIF_PERIMEE = (
    'La conception ou un réglage de votre société a changé depuis la dernière simulation de cette variante : '
    'la production affichée serait celle d’un autre toit. Elle est donc '
    'traitée comme non simulée — relancez la simulation.')


def _dict(valeur):
    return valeur if isinstance(valeur, dict) else {}


def _hash_de_simulation(resultat):
    """L'empreinte de simulation (``resultat['simulation']['hash_entree']``)
    sous laquelle ce résultat a été calculé, ou ``''`` si aucune n'est dite."""
    simulation = _dict(_dict(resultat).get('simulation'))
    valeur = simulation.get('hash_entree')
    return valeur if isinstance(valeur, str) else ''


#: ACAL2070 — clé du ``resultat`` où la simulation range l'empreinte de la POSE
#: qu'elle a simulée (``layout_hash`` du porteur au moment du calcul). Clé
#: additive du DOCUMENT rangé, hors en-tête ``simulation`` (forme figée par
#: ``calepinage_simulation.json``) ; ``GET resultat/`` ne la sert pas.
CLE_EMPREINTE_POSE = 'empreinte_pose_simulee'


def empreinte_pose_du_porteur(porteur):
    """L'empreinte de la pose que ``porteur`` (calepinage ou variante) porte
    MAINTENANT : son ``layout_hash`` enregistré, ``''`` s'il n'en a pas."""
    valeur = getattr(porteur, 'layout_hash', None)
    return valeur if isinstance(valeur, str) else ''


def mesures_de_conception(variante):
    """Modules et kWc d'une ligne du comparatif, par LE calcul de la liste.

    ``mesures.mesures_du_document`` : la pose (FICHE DU STOCK) prime sur la
    puissance recopiée dans le document (``pmaxWc``). La pose lue est celle du
    résultat rangé ; à défaut elle est calculée (``chaines.bloc_pose``). Elle
    n'est retenue que si les deux comptes de modules concordent.
    """
    from .chaines import bloc_pose
    from .electrique import conception_du_calepinage
    from .mesures import mesures_du_document

    mesures = mesures_du_document(variante.roof_layout)
    calepinage = getattr(variante, 'calepinage', None)
    if not mesures.get('modules'):
        return mesures
    resultat = getattr(variante, 'resultat', None)
    rangee = resultat.get('pose') if isinstance(resultat, dict) else None
    if isinstance(rangee, dict) and rangee.get('kwc') is not None \
            and rangee.get('total_modules') == mesures['modules']:
        return mesures_du_document(variante.roof_layout, resultat)
    if calepinage is None:
        return mesures
    try:
        pose = bloc_pose(conception_du_calepinage(
            calepinage, layout=variante.roof_layout)[0])
    except Exception:  # entrées illisibles : « — », jamais une liste en panne
        logger.warning('comparatif : pose illisible (calepinage #%s)',
                       calepinage.pk, exc_info=True)
        return mesures
    return mesures_du_document(variante.roof_layout, {'pose': pose})


def rafraichir_empreinte_pose(calepinage, variante=None):
    """ACAL2070 (reprise) — sur « déjà calculé », renomme la pose simulée.

    Une retouche qui change ``layout_hash`` SANS changer l'entrée de la
    simulation (ensoleillement recalculé, horodatage volatil, obstacle hors
    toit) laisse le résultat servable : la simulation répond « déjà calculé ».
    Sans ce rafraîchissement, la liste (``lecture_liste.production_annuelle``)
    ne servirait plus jamais son P50. Écrit la SEULE clé
    :data:`~.comparaison.CLE_EMPREINTE_POSE`, sous le même verrou que
    :func:`_ecrire_les_blocs` (calepinage OU variante) mais SANS avancer
    ``updated_at`` (reprise 2 : la date, le tri et le filtre de la liste ne
    bougent pas pour une tenue de compte) : ni autre bloc, ni date de calcul,
    ni version moteur, ni annonce de simulation. Un résultat rangé SANS la clé
    (avant ACAL2070) reste tel quel. Rend ``True`` quand la clé est réécrite ;
    rien n'est écrit (aucune requête) quand elle nomme déjà la pose courante."""
    porteur = variante if variante is not None else calepinage
    courante = empreinte_pose_du_porteur(porteur)
    resultat = getattr(porteur, 'resultat', None)
    rangee = (resultat.get(CLE_EMPREINTE_POSE)
              if isinstance(resultat, dict) else None)
    if not courante or not isinstance(rangee, str) or not rangee \
            or rangee == courante:
        return False

    from .resultat import ecrire_cle_sans_date

    def _renommer(fraiche):
        # Relue sous verrou : seule une clé encore rangée est renommée.
        if isinstance(fraiche, str) and fraiche and fraiche != courante:
            return courante
        return None

    return ecrire_cle_sans_date(porteur, CLE_EMPREINTE_POSE, _renommer)


def pose_simulee_perimee(empreinte_rangee, empreinte_courante):
    """ACAL2070 — vrai quand le résultat NOMME la pose qu'il a simulée et que
    ce n'est plus celle du document. Sans empreinte rangée (résultat d'avant
    ACAL2070) : ``False`` — un doute ne rougit pas, les autres gardes de
    l'appelant restent seules juges. Comparaison de deux textes : aucune
    lecture de la base, aucun calcul (la liste l'appelle par ligne)."""
    if not isinstance(empreinte_rangee, str) or not empreinte_rangee:
        return False
    courante = empreinte_courante if isinstance(empreinte_courante, str) else ''
    return empreinte_rangee != courante


def simulation_perimee_du_calepinage(calepinage):
    """ACAL111 — LE verdict de péremption d'un calepinage : celui que sert
    ``selectors.resultat_servi`` (``simulation_perimee``), jamais un second
    calcul. Sans simulation déposée (aucun ``hash_entree``) il n'y a rien à
    périmer : ``False`` — et aucune lecture de la base n'est faite."""
    if not _hash_de_simulation(getattr(calepinage, 'resultat', None)):
        return False
    from ..selectors import resultat_servi

    return bool(resultat_servi(calepinage).get('simulation_perimee'))


def simulation_perimee_de_la_variante(variante):
    """ACAL111 — le résultat déposé sur une variante décrit-il ENCORE son
    ``roof_layout`` ? Même empreinte de simulation que le calepinage
    (``simulation.empreinte_simulation``, C-ACAL-073) appliquée au document de
    la VARIANTE. Résultat sans empreinte ⇒ ``False`` (un doute ne rougit
    pas) ; entrées illisibles ⇒ ``False`` (le refus appartient à la
    simulation).

    Lot 22 (reprise R69) — la MÊME porte que la lecture servie, le
    court-circuit « déjà calculé » et l'assistant
    (``simulation.motif_resultat_a_relancer``) : un résultat rangé qu'un
    calcul d'aujourd'hui ne rendrait plus (période partielle publiée comme
    une année, chaleur d'un champ au sol ou d'une ombrière non comptée) est
    périmé ici aussi, bien que son empreinte n'ait pas bougé. Sans elle, le
    comparatif montrait l'ancien chiffre d'une variante que sa lecture
    servie dit périmée."""
    resultat = getattr(variante, 'resultat', None)
    attendue = _hash_de_simulation(resultat)
    calepinage = getattr(variante, 'calepinage', None)
    if not attendue or calepinage is None:
        return False
    from .electrique import (
        TemperaturesInvalides, conception_du_calepinage, parametres_societe,
    )
    from .simulation import empreinte_simulation, motif_resultat_a_relancer

    if motif_resultat_a_relancer(resultat,
                                 getattr(variante, 'roof_layout', None), lie=variante):
        return True

    try:
        _, materiel, donnees, document = conception_du_calepinage(
            calepinage, layout=getattr(variante, 'roof_layout', None))
    except TemperaturesInvalides:
        return False
    actuelle = empreinte_simulation(
        calepinage, document=document, donnees=donnees, materiel=materiel,
        reglages=parametres_societe(calepinage))
    return actuelle != attendue


def _pertes_dominantes(resultat):
    """Les postes de perte les plus lourds, chacun AVEC SA SOURCE.

    Les pertes du module sont une LISTE de postes sourcés (CAL139) ; celles du
    parcours devis arrivent en ``loss_breakdown`` ``{poste: {pct}}`` sans
    source — dans ce cas la source est ``None`` (non sourcée), jamais
    inventée.
    """
    postes = resultat.get('pertes')
    lignes = []
    if isinstance(postes, list):
        for poste in postes:
            if not isinstance(poste, dict):
                continue
            pct = _nombre(poste.get('pct'))
            if pct is None:
                continue
            lignes.append({'poste': str(poste.get('poste') or ''),
                           'pct': pct, 'source': poste.get('source')})
    else:
        production = _dict(resultat.get('production'))
        detail = _dict(production.get('loss_breakdown')) \
            or _dict(_dict(production.get('total')).get('loss_breakdown'))
        for nom, valeur in detail.items():
            pct = _nombre(_dict(valeur).get('pct') if isinstance(valeur, dict)
                          else valeur)
            if pct is None:
                continue
            lignes.append({'poste': str(nom), 'pct': pct, 'source': None})
    lignes.sort(key=lambda ligne: (-ligne['pct'], ligne['poste']))
    return lignes[:NOMBRE_PERTES_DOMINANTES]


def colonnes_production(resultat, *, perimee=False):
    """Les colonnes de production d'UNE variante, à la forme du contrat.

    Args:
        resultat: le ``resultat`` DÉPOSÉ sur la variante par le moteur.
        perimee: le VERDICT de péremption, décidé par l'appelant (verdict
            servi du calepinage, ou empreinte de simulation de la variante) :
            vrai ⇒ la production est déclarée PÉRIMÉE (donc non simulée).

    Returns:
        ``(simulee, production, motif)`` — ``production`` porte TOUJOURS les
        mêmes clés ; non simulée ⇒ toutes à ``None`` et
        ``pertes_dominantes: []``.
    """
    resultat = _dict(resultat)
    production = _dict(resultat.get('production'))
    vide = ({cle: None for cle in CLES_PRODUCTION}
            | {'pertes_dominantes': []})

    if not production:
        return False, vide, MOTIF_NON_SIMULEE

    if perimee:
        return False, vide, MOTIF_PERIMEE

    # Forme imbriquée du module (CAL138/CAL142) ou forme plate du parcours
    # devis : on lit la première qui porte la clé, sans jamais additionner
    # les deux.
    total = _dict(production.get('total'))
    autoconso = (_dict(resultat.get('autoconsommation'))
                 | _dict(production.get('self_consumption')))

    def _lire(cle):
        for source in (total, production, autoconso):
            if cle in source:
                valeur = _nombre(source.get(cle))
                if valeur is not None:
                    return valeur
        return None

    colonnes = {cle: _lire(cle) for cle in CLES_PRODUCTION}
    if all(valeur is None for valeur in colonnes.values()):
        # Un bloc ``production`` présent mais entièrement vide n'est pas une
        # simulation : le dire vaut mieux que publier six ``null`` sous un
        # « simulée ».
        return False, vide, MOTIF_NON_SIMULEE

    colonnes['pertes_dominantes'] = _pertes_dominantes(resultat)
    return True, colonnes, ''


#: ACAL883 — les blocs ``resultat['meteo']`` comparés, et leur libellé.
_LIBELLES_METEO = (
    ('base_rayonnement', 'Base de rayonnement'),
    ('base_meteo', 'Base météo'),
    ('mode', 'Mode météo'),
    ('fenetre_annees', 'Fenêtre météo (années)'),
    ('point', 'Point météo'),
)


def _texte_hypothese(valeur):
    if isinstance(valeur, dict):
        return ', '.join(f'{cle} {valeur[cle]}' for cle in sorted(valeur)
                         if not isinstance(valeur[cle], (dict, list)))
    return str(valeur)


def _hypotheses_du_resultat(resultat):
    """``{cle: (libellé, texte)}`` — réglages utilisés (valeur et source) et
    météo, LUS dans le résultat déposé, jamais recalculés."""
    from .parametres_cles import SECTION_SIMULATION, registre

    libelles = registre(SECTION_SIMULATION)
    simulation = _dict(_dict(resultat).get('simulation'))
    lues = {}
    for cle, reglage in _dict(simulation.get('reglages_utilises')).items():
        reglage = _dict(reglage)
        libelle = (libelles.get(cle) or (cle,))[0]
        lues[cle] = (libelle, '%s (source : %s)' % (
            _texte_hypothese(reglage.get('valeur')),
            reglage.get('source') or 'non dite'))
    meteo = _dict(_dict(resultat).get('meteo'))
    for cle, libelle in _LIBELLES_METEO:
        if meteo.get(cle) is not None:
            lues['meteo.' + cle] = (libelle, _texte_hypothese(meteo[cle]))
    fichier = simulation.get('meteo_fichier')
    if fichier is not None:
        lues['meteo.fichier'] = ('Fichier météo déposé',
                                 _texte_hypothese(fichier))
    return lues


def hypotheses_comparees(resultats):
    """ACAL883 — les variantes comparées reposent-elles sur les MÊMES
    hypothèses de pertes et de météo ?

    Args:
        resultats: ``{variante_id: resultat}`` des seules variantes simulées
            et non périmées (l'appelant filtre : une variante non simulée
            n'est pas comparée).

    Returns:
        ``{identiques, comparees, differences}`` — ``identiques`` vaut
        ``None`` sous deux variantes comparées ; chaque différence porte
        ``cle``, ``libelle`` et ``valeurs`` (``{id: texte}``, « non saisi »
        quand un côté ne porte pas la clé). Rien n'est recalculé.
    """
    lues = {str(identifiant): _hypotheses_du_resultat(resultat)
            for identifiant, resultat in resultats.items()}
    if len(lues) < 2:
        return {'identiques': None, 'comparees': len(lues),
                'differences': []}
    cles = []
    for hypotheses in lues.values():
        cles.extend(cle for cle in hypotheses if cle not in cles)
    differences = []
    for cle in cles:
        valeurs = {identifiant: (hypotheses[cle][1] if cle in hypotheses
                                 else 'non saisi')
                   for identifiant, hypotheses in lues.items()}
        if len(set(valeurs.values())) > 1:
            libelle = next(h[cle][0] for h in lues.values() if cle in h)
            differences.append({'cle': cle, 'libelle': libelle,
                                'valeurs': valeurs})
    return {'identiques': not differences, 'comparees': len(lues),
            'differences': differences}


def retour_possible_servi(calepinage, retenue, user=None):
    """R104-10 — ``retour_possible`` du comparatif (``services.variantes.retour_possible``), lu par ``selectors``."""
    from .variantes import retour_possible

    return retour_possible(calepinage, retenue, user)


def dernier_retour_servi(calepinage):
    """R104-10 — ``dernier_retour`` du comparatif (``services.variantes.dernier_retour``), lu par ``selectors``."""
    from .variantes import dernier_retour

    return dernier_retour(calepinage)
