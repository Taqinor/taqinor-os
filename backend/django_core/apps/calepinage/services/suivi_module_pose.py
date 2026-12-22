"""D-ACAL-169 (point 3) — l'entrée électrique SUIT le module posé sur le toit.

Défaut vu le 26/11 : l'entrée stockée portait un module 710 W
(``entree_electrique.module_produit``) alors que tous les pans posaient des
715 W ; l'étape Électrique, le contrôle des chaînes et le schéma calculaient
avec un panneau absent du toit, et le moteur du lead recevait ce 710 W imposé
(``ventes.conception.porte_calepinage.designations_du_calepinage``).

LA RÈGLE (enregistrement d'une conception qui a CHANGÉ, même transaction) :
une désignation ``module_produit`` posée sur AUCUN pan qui porte des modules,
alors qu'un module du catalogue est posé, est remplacée par le module posé
dominant (``modules_pans._produit_du_module_pose``, la règle existante) ; le
chatter le dit. Restent intacts : un module encore posé sur un pan (toit
mixte), un toit sans module posé, un pan posé sans produit du catalogue (la
désignation y est le module par défaut, ``chaines.bloc_pose``).

R7-N2 (module posé, 26/11) — une entrée SANS désignation suit aussi : la lecture y
prend le module de la CONCEPTION du lead (``equipements.materiel_de_la_conception``)
avant le module posé ; quand ce module n'est posé sur AUCUN pan, l'enregistrement
écrit ``module_produit`` = le module posé dominant — seulement un produit ACTIF de
la société de famille « module » (``equipements._produit_actif``) — et le chatter
le dit (« suivait <module de la conception> »). Sans conception, rien n'est écrit
(la lecture prend déjà le module posé).

Les LECTURES ne changent pas : un calepinage enregistré garde son panneau
jusqu'à son prochain enregistrement de conception (D-ACAL-169 point 4 :
« rien d'existant n'est recalculé »). Les calepinages concernés se LISTENT en
lecture seule (:func:`_lister_calepinages_au_module_divergent`).

Sorti de ``electrique.py`` et ``layout.py`` (le premier est un fichier mur).
"""
from __future__ import annotations

import inspect
import logging

logger = logging.getLogger(__name__)

#: La phrase du chatter — celle de la décision D-ACAL-169, mot pour mot.
PHRASE_SUIVI = ("Le module de l'étape Électrique suivait « %s » ; il suit "
                "maintenant « %s », posé sur le toit.")

#: Lot 69 (perimee-source) — la trace du suivi, HORS des clés saisies (``resultat.CLES_SAISIES``) : ni
#: l'empreinte de simulation ni celle des documents ne la lisent. ``avant`` = l'entrée d'avant le suivi
#: (``{}`` sans désignation), ``simulation`` = l'empreinte de la simulation rangée à ce moment-là.
CLE_MODULE_SUIVI = 'module_pose_suivi'
#: Le libellé de péremption quand c'est la POSE, pas une saisie, qui a changé le module de l'entrée.
LIBELLE_MODULE_SUIVI = 'le module de la pose'
_LIBELLE_SAISIES = 'les saisies électriques'


def _hash_simule(resultat):
    simulation = resultat.get('simulation') if isinstance(resultat, dict) else None
    return (simulation or {}).get('hash_entree') if isinstance(simulation, dict) else None


def _marque_du_suivi(resultat, simule=None):
    """La trace du dernier suivi si elle décrit ENCORE l'entrée et la simulation rangées, sinon ``None``
    (une saisie du module ou une nouvelle simulation depuis le suivi l'éteignent). ``simule`` : l'empreinte
    de la simulation SERVIE (une variante, perimee-variantes), par défaut celle de ``resultat`` ; elle doit
    être une de celles que le suivi a vues (``simulation`` du calepinage, ``variantes``)."""
    from .electrique import CLE_ENTREE

    marque = resultat.get(CLE_MODULE_SUIVI) if isinstance(resultat, dict) else None
    entree = resultat.get(CLE_ENTREE) if isinstance(resultat, dict) else None
    if not isinstance(marque, dict) or not isinstance(entree, dict) or not isinstance(marque.get('avant'), dict):
        return None
    if str(entree.get('module_produit')) != str(marque.get('nouveau')):
        return None
    simule = _hash_simule(resultat) if simule is None else simule
    if not simule or simule not in (marque.get('simulation'), *(marque.get('variantes') or ())):
        return None
    return marque


def _simulations_des_variantes(calepinage):
    """perimee-variantes — les empreintes des simulations RANGÉES des variantes de ``calepinage`` : elles
    lisent son entrée électrique, le suivi du module les périme aussi. Un pivot hors base n'en a aucune."""
    from ..selectors import variantes
    from .resultat import _est_un_modele

    if not _est_un_modele(calepinage):
        return []
    return [empreinte for empreinte in variantes(calepinage).values_list(
        'resultat__simulation__hash_entree', flat=True) if empreinte]


def eteindre_le_suivi(resultat, saisie, entree):
    """Lot 69 (perimee-variantes) — appelé par ``electrique.enregistrer_entree`` sous verrou, AVANT que
    ``resultat`` reçoive ``entree`` : une saisie qui CHANGE ``module_produit`` éteint la trace du suivi ; le
    module est alors celui de l'utilisateur (retaper ensuite la valeur du suivi ne la rallume pas). Revue : le
    même module renvoyé avec l'onduleur (« reprendre le matériel ») ne change rien et garde la trace. Rend
    ``entree``, inchangée."""
    from .electrique import CLE_ENTREE

    if isinstance(resultat, dict) and 'module_produit' in (saisie or {}) and str(saisie['module_produit']) != str(
            (resultat.get(CLE_ENTREE) or {}).get('module_produit')):
        resultat.pop(CLE_MODULE_SUIVI, None)
    return entree


def parties_changees_dites(rangees, parties, stocke=None):
    """ACAL447 / lot 69 — les libellés des parties changées, la partie électrique NOMMÉE par sa cause.

    ``parties(changer=dict)`` rend les parties d'aujourd'hui, ``changer`` appliqué aux saisies
    électriques. Quand le dernier suivi du module posé est encore valable, les parties sont recalculées
    avec le module d'AVANT le suivi : si la partie électrique redevient celle du calcul, c'est la pose
    (« le module de la pose ») et non une saisie ; sinon les deux sont dites. Sans suivi valable, rien
    ne change (aucune empreinte n'est recalculée autrement)."""
    from .simulation import parties_changees

    if not rangees or not callable(parties):
        return []
    changees = parties_changees(rangees, parties())
    # perimee-variantes : la trace vit sur le calepinage qui porte l'entrée, la simulation sur le porteur servi.
    source = parties.calepinage.resultat if isinstance(parties, PartiesDuJour) else stocke
    marque = _marque_du_suivi(source, _hash_simule(stocke) or '') if _LIBELLE_SAISIES in changees else None
    if marque is None:
        return changees

    def _avant(donnees):
        donnees = dict(donnees or {})
        if str(donnees.get('module_produit')) == str(marque['nouveau']):
            donnees.pop('module_produit', None)
            donnees.update(marque['avant'])
        return donnees

    if not inspect.signature(parties).parameters:  # un appelant qui ne sait pas recalculer : la phrase d'avant
        return changees
    # Une partie qui redevient celle du calcul sans le suivi (les saisies, le matériel RÉSOLU depuis le module)
    # ne changeait que par lui. Revue : la phrase est une information, elle ne fait jamais tomber un écran ;
    # une erreur du recalcul est JOURNALISÉE (pk compris) et la phrase générale est dite.
    try:
        restent = parties_changees(rangees, parties(_avant))
    except Exception:
        logger.exception('Recalcul de la péremption sans le suivi du module en échec (calepinage %s)',
                         getattr(getattr(parties, 'calepinage', None), 'pk', None))
        return changees
    dues = [libelle for libelle in changees if libelle not in restent]
    position = changees.index(dues[0] if dues else _LIBELLE_SAISIES)
    return ([libelle for libelle in changees[:position] if libelle in restent] + [LIBELLE_MODULE_SUIVI]
            + [libelle for libelle in changees[position:] if libelle in restent])


class PartiesDuJour:
    """ACAL447 / lot 69 — les parties d'empreinte d'AUJOURD'HUI (``simulation.empreinte_et_parties``),
    calculées seulement à l'appel (simulation périmée). ``changer`` (défaut ``dict``) s'applique aux saisies
    électriques ; quand il les change et que l'appelant n'a pas injecté de matériel, le matériel est RÉSOLU à
    nouveau sur les saisies changées (``electrique._entrees_de_simulation``, la lecture de production) : le
    matériel qui suit ``module_produit`` suit le module d'avant le suivi. ``calepinage`` porte l'entrée et la
    trace du suivi — une variante lit l'entrée de son calepinage. Aucune empreinte n'est calculée autrement."""

    def __init__(self, calepinage, *, document, donnees, materiel, reglages, materiel_injecte=None):
        self.calepinage = calepinage
        self._lecture = {'document': document, 'donnees': donnees, 'materiel': materiel, 'reglages': reglages}
        self._resoudre = materiel_injecte is None

    def __call__(self, changer=dict):
        from .simulation import empreinte_et_parties

        lecture = dict(self._lecture, donnees=changer(self._lecture['donnees']))
        if changer is not dict and self._resoudre:
            from .electrique import _entrees_de_simulation

            donnees = lecture['donnees']
            # ``None`` efface la désignation stockée : une clé absente la laisserait revenir à la fusion.
            resolu = dict(_entrees_de_simulation(
                self.calepinage, entree=dict(donnees, module_produit=donnees.get('module_produit')),
                layout=lecture['document'])[2])
            # Revue : les fiches des pans restent celles d'AUJOURD'HUI. Rejouées avec l'ancien défaut, les pans
            # qui portent le module suivi en différeraient et ajouteraient une fiche que le calcul n'avait pas.
            resolu.pop('fiches_modules', None)
            fiches = (self._lecture['materiel'] or {}).get('fiches_modules')
            lecture['materiel'] = {**resolu, **({'fiches_modules': fiches} if fiches else {})}
        return empreinte_et_parties(self.calepinage, **lecture)[1]


def _module_a_suivre(document, entree, conception=None):
    """Le ``produit_id`` qui doit remplacer la désignation stockée, ou ``None``.

    Lecture pure (aucune base) : ``document`` = la conception (``roof_layout``),
    ``entree`` = l'entrée électrique stockée. R7-N2 — ``conception`` = le
    ``produit_id`` du module de la conception du lead, que la lecture prend quand
    rien n'est stocké : il est jugé comme une désignation stockée."""
    from .equipements import pans_du_document
    from .modules_pans import _produit_du_module_pose

    stocke = entree.get('module_produit') if isinstance(entree, dict) else None
    if stocke in (None, ''):
        stocke = conception
    if stocke in (None, ''):
        return None
    # Un pan « existant » (ACAL573) n'est jamais pavé par l'atelier : il ne
    # porte pas le module de l'étape Électrique et ne compte pas ici.
    poses = [pan for pan in pans_du_document(document)
             if int(pan.get('modules') or 0) > 0 and not pan.get('existant')]
    if not poses or any(pan.get('produit_id') in (None, '') for pan in poses):
        return None
    if any(str(pan.get('produit_id')) == str(stocke) for pan in poses):
        return None
    return _produit_du_module_pose(document, sans_existants=True)


def _module_de_la_conception(calepinage):
    """R7-N2 — le ``produit_id`` du module de la conception courante du lead (celui
    que la lecture prend sans désignation), ou ``None``."""
    from .equipements import materiel_de_la_conception

    return (materiel_de_la_conception(calepinage).get('produits') or {}).get('module')


def _module_actif(company, identifiant):
    """R7-N2 — ``identifiant`` s'il est un MODULE actif de ``company``, sinon ``None``."""
    from .equipements import _produit_actif

    try:
        return _produit_actif(company, int(identifiant), 'module')
    except (TypeError, ValueError):
        return None


def _produit(company, identifiant):
    from apps.stock.selectors import get_produit_scoped

    try:
        return get_produit_scoped(company, identifiant)
    except (TypeError, ValueError):
        return None


def suivre_le_module_pose(calepinage, document, *, user=None):
    """Appelé par ``layout.enregistrer_layout`` DANS sa transaction, pour une
    conception qui a changé. Rend ``{'ancien', 'nouveau'}`` quand l'entrée a
    suivi, sinon ``None`` (rien n'est écrit). Un module posé introuvable dans le
    catalogue de la société ne remplace rien."""
    from .electrique import CLE_ENTREE, _designation
    from .journal import journaliser_module_suivi
    from .resultat import modifier_resultat

    resultat = getattr(calepinage, 'resultat', None)
    entree = resultat.get(CLE_ENTREE) if isinstance(resultat, dict) else None
    ancien = (entree or {}).get('module_produit') if isinstance(entree, dict) else None
    ancien = None if ancien in (None, '') else ancien
    conception = None if ancien is not None else _module_de_la_conception(calepinage)
    identifiant = _module_a_suivre(document, entree, conception)
    if identifiant is None:
        return None
    company = getattr(calepinage, 'company', None)
    if ancien is None and _module_actif(company, identifiant) is None:
        return None  # R7-N2 : jamais un produit archivé, d'une autre famille ou société
    produit = _produit(company, identifiant)
    if produit is None:
        return None
    variantes = _simulations_des_variantes(calepinage)  # perimee-variantes : leur simulation lit cette entrée

    def _suivre(frais):
        courante = dict(frais.get(CLE_ENTREE) or {})
        if (courante.get('module_produit') or None) != ancien:
            return None  # désignation changée entre-temps : la saisie gagne
        precedent = _marque_du_suivi(frais)
        avant = (precedent['avant'] if precedent and str(precedent['nouveau']) == str(ancien)
                 else ({'module_produit': courante['module_produit']} if 'module_produit' in courante else {}))
        courante['module_produit'] = produit.pk
        frais[CLE_ENTREE] = courante
        frais[CLE_MODULE_SUIVI] = {'avant': avant, 'nouveau': produit.pk,
                                   'simulation': _hash_simule(frais), 'variantes': variantes}
        return produit.pk

    if modifier_resultat(calepinage, _suivre) is None:
        return None
    suivi = ancien if ancien is not None else conception  # ce que l'étape Électrique suivait
    nom_ancien = _designation(_produit(company, suivi)) or '#%s' % suivi
    nom_nouveau = _designation(produit) or '#%s' % produit.pk
    journaliser_module_suivi(calepinage, ancien=nom_ancien, nouveau=nom_nouveau,
                             phrase=PHRASE_SUIVI % (nom_ancien, nom_nouveau),
                             user=user)
    return {'ancien': ancien, 'nouveau': produit.pk}


def _lister_calepinages_au_module_divergent(lignes):
    """Lecture seule (D-ACAL-169) — les ``id`` des calepinages dont la
    désignation stockée ne suit pas le toit. ``lignes`` = itérable de
    ``(id, roof_layout, resultat)`` ; aucune donnée client n'est rendue.

    Invocation (``manage.py shell``, rien n'est écrit) ::

        from apps.calepinage.models import Calepinage
        from apps.calepinage.services.suivi_module_pose import (
            _lister_calepinages_au_module_divergent as lister)
        print(lister(Calepinage.objects.values_list(
            'pk', 'roof_layout', 'resultat').iterator()))
    """
    from .electrique import CLE_ENTREE

    concernes = []
    for pk, document, resultat in lignes:
        entree = resultat.get(CLE_ENTREE) if isinstance(resultat, dict) else None
        if _module_a_suivre(document, entree) is not None:
            concernes.append(pk)
    return concernes
