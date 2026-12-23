# -*- coding: utf-8 -*-
"""CALX233 — LE SCHÉMA UNIFILAIRE ÉDITABLE : libellés et repères persistés.

LE CONSTAT
----------
``core/electrique/schema.py`` compose chaque bloc DEPUIS LE CALCUL
(``blocs_du_schema``) : le titre d'un organe est un littéral du noyau
(« Sectionneur DC », « Différentiel type A »), son repère vient de la
protection retenue. ``views/schema.py`` ne fait que rendre le SVG. Un
dessinateur qui veut renommer UN organe — parce que le bureau de contrôle
attend « Interrupteur-sectionneur DC » ou parce que le repère du dossier est
« Q2 » — n'avait aucune porte. Parité : OpenSolar ajuste formes, libellés et
connexions de son SLD ; Aurora publie un éditeur d'étiquettes de conducteurs
et de composants.

OÙ VIT LA PERSISTANCE
---------------------
Sur le calepinage, dans le champ JSON qui porte DÉJÀ tout ce que le moteur
dépose (``Calepinage.resultat``), sous la clé ``sld_edition``. Aucune
migration : ``resultat`` est un ``JSONField`` existant, écrit de la même
façon que ``entree_electrique`` ou ``verdict_electrique``
(``services/electrique.py``), avec ``update_fields=['resultat',
'updated_at']`` pour qu'une édition de schéma ne réécrive jamais une
conception.

CE QUE L'ÉDITION NE PEUT PAS FAIRE
-----------------------------------
* **Créer un organe.** Un bloc n'est dessiné que parce que la conception l'a
  retenu. Une clef absente du dessin est REFUSÉE, et le refus la NOMME
  (règle fondateur « erreur → champ fautif »).
* **Changer un calibre, une section, une quantité.** Les textes édités
  écrasent le TITRE et le REPÈRE d'un bloc au rendu — rien d'autre. Le
  tableau d'équipements est construit par ``lignes_tableau`` depuis
  ``protections[]``/``cables[]`` : il ne passe par aucun texte édité, et un
  test l'arme en le comparant avant/après édition.
* **Publier un montant.** Un schéma est une pièce technique (D-CALX 5) :
  les mots d'argent sont refusés dans un libellé comme dans un repère, avec
  la même liste que la garde du contrat (``tests/test_calx204_contrat_sld
  .py::HORS_SUJET``).

CALX234 — LES POSITIONS, ET LA PORTE D'ÉCRITURE
------------------------------------------------
``rendre_schema(entree, resultat, cartouche, positions, standard)`` accepte
DEPUIS TOUJOURS une surcharge de position par organe, et ``_positions`` sait
la consommer : la capacité existait sans être atteignable. Le chemin
CALEPINAGE appelle donc le moteur DIRECTEMENT, avec ses positions — il cesse
de passer par la porte cross-app ``apps/ventes/selectors.py::
schema_unifilaire_svg``, qui reste INTACTE (octet pour octet) pour le chemin
``devis=``. Une position hors planche est refusée en nommant la clef et la
borne du format.

CALX237 — UN GABARIT PAR PAYS, SANS SUPPOSER UNE NORME AU MAROC
----------------------------------------------------------------
Les seules références que les organes citent sont françaises (NF C 15-100,
UTE C 15-712-1, IEC 62548) et ``services/norme.py`` OMET déjà tout calcul
qui en dépend quand aucune norme n'est choisie. ``gabarit_de_schema`` en
tire la conséquence sur le DESSIN : gabarit ``fr`` (la chaîne d'aujourd'hui,
inchangée), gabarit ``societe`` (la société a nommé le texte qui la fonde),
et — à défaut — gabarit ``neutre`` : la planche passe en mode TOPOLOGIE
(``standard=True``, aucun calibre ni section) et porte un bandeau qui NOMME
le réglage manquant. Aucun gabarit marocain n'est inventé : il n'existe
aucun texte normatif marocain dans ce dépôt.

LE DESSIN RESTE UNIQUE
----------------------
Le SVG n'est pas reconstruit ici : les blocs ÉDITÉS sont passés au moteur
(``rendre_schema(..., blocs=, bandeau=)``, API publique posée en phase 2 du
lot 4) et la planche sort d'UN seul passage, avec ses textes définitifs et
son bandeau. Ce module ne connaît plus ni la géométrie du dessin (elle est
publiée par ``core/electrique/schema.py::GEOMETRIE``), ni le placement (par
``places_du_schema``) : aucune seconde géométrie, aucune réémission de
fragment, aucun filtre de texte sur le SVG rendu.
"""
from __future__ import annotations
import logging
from dataclasses import replace
from types import SimpleNamespace

from core.champs_stricts import non_blanc

from .garde_montants import MOTS_D_ARGENT, premier_mot_d_argent
from .numeros_chaines import numeros_affichage

__all__ = [
    'CLE_EDITION', 'RUBRIQUES', 'LONGUEUR_TEXTE_MAX', 'MOTS_D_ARGENT',
    'GABARIT_FR', 'GABARIT_SOCIETE', 'GABARIT_NEUTRE',
    'SldRefuse', 'SldEnConflit', 'branches_onduleur_de_la_conception',
    'cartouche_du_calepinage', 'edition_sld', 'enregistrer_edition_sld',
    'gabarit_de_schema', 'rendu_du_schema', 'schema_du_calepinage',
    'document_electrique_du_calepinage',
]

logger = logging.getLogger(__name__)

#: La clé du bloc d'édition dans ``Calepinage.resultat`` (JSONField existant).
CLE_EDITION = 'sld_edition'

#: Les trois rubriques d'une édition, telles que le contrat CALX204 les fige
#: (``contract_samples/calepinage_sld.json``). Aucune autre n'est acceptée :
#: une rubrique inconnue est un corps qu'on n'a pas compris, pas une
#: tolérance.
RUBRIQUES = ('libelles', 'reperes', 'positions')

#: Longueur maximale d'un libellé ou d'un repère saisi. Convention de SAISIE,
#: aucun texte ne la fixe : le noyau tronque un titre à 22 caractères
#: (``core/electrique/schema.py::_CARACTERES_TITRE``), donc au-delà de cette
#: borne le dessinateur ne saisirait plus qu'une ellipse — la borne dit
#: « ce texte ne sera pas lu » au lieu de l'accepter en silence.
LONGUEUR_TEXTE_MAX = 120

#: Les mots d'argent refusés dans un texte édité — la liste UNIQUE de
#: ``services/garde_montants.py`` (ACAL231), que la garde du contrat
#: (``tests/test_calx204_contrat_sld.py::HORS_SUJET``) importe aussi. Un schéma
#: part au bureau de contrôle et au gestionnaire de réseau : aucun montant n'y
#: a sa place (D-CALX 5).


#: Les trois gabarits de planche (CALX237). Il n'y a PAS de gabarit
#: marocain : aucun texte normatif marocain n'est présent dans ce dépôt, et
#: NF C 15-100 / UTE C 15-712-1 ne s'impriment pas sur un chantier qui ne les
#: a pas choisies (décision fondateur D1, ``services/norme.py``).
GABARIT_FR = 'fr'
GABARIT_SOCIETE = 'societe'
GABARIT_NEUTRE = 'neutre'

#: Le bandeau du gabarit NEUTRE : il DIT ce qui est omis et NOMME le réglage
#: à renseigner (règle fondateur « erreur → champ fautif »).
BANDEAU_NEUTRE = (
    "Calibres et sections non calculés%s : aucune norme électrique n'est "
    "choisie — choisissez-la dans « Norme électrique » des réglages. Cette "
    "planche ne montre que les appareils, leur nombre et leurs repères. "
    "Côté alternatif non dessiné (disjoncteur AC, compteur de production, "
    "TGBT, compteur du réseau) : il dépend de la norme."
)


class SldRefuse(ValueError):
    """Une édition de schéma refusée, avec un message FRANÇAIS.

    ``champ`` porte le chemin de la saisie fautive tel que le contrat le
    décrit (``edition.positions.coffret_ac``) : l'écran pointe LE champ, il
    n'affiche pas un « non enregistré » générique.
    """

    def __init__(self, message, *, champ=''):
        super().__init__(message)
        self.champ = champ


class SldEnConflit(SldRefuse):
    """Refus qui dépend de la planche DESSINÉE (bloc absent, position hors
    planche) ou d'une garde de contenu (mot d'argent) : le schéma publié de
    l'édition ne peut pas le dire, la réponse est un 409 — la FORME fautive
    (type, vide, trop long, négatif) reste un 400."""


# ──────────────────────────────── CALX237 — le GABARIT de planche, par pays
def _references_du_gabarit(norme):
    """Les textes cités, TIRÉS du verdict de norme — jamais recopiés ici.

    La référence de la norme d'abord, puis celles que chaque coefficient
    publié porte déjà (``services/norme.py::coefficients_publies``). Rien
    n'est ajouté : un gabarit ne cite que ce que la société ou le noyau a
    réellement déclaré.
    """
    references = []
    principale = (norme.get('reference') or '').strip()
    if principale:
        references.append(principale)
    for coefficient in (norme.get('coefficients') or {}).values():
        texte = (coefficient or {}).get('reference')
        texte = (texte or '').strip()
        if texte and texte not in references:
            references.append(texte)
    return tuple(references)


def gabarit_de_schema(norme):
    """CALX237 — QUEL gabarit de planche, et ce qu'il omet sans norme.

    Args:
        norme: le verdict de ``services/norme.py::norme_applicable``.

    Returns:
        ``{code, libelle, norme, reference, references, pays, standard,
        bandeau, motif}``.

    Trois cas, et AUCUN gabarit marocain :

    * **``fr``** — le jeu français est applicable : la chaîne dessinée est
      celle d'aujourd'hui, inchangée, et le gabarit cite les textes que le
      moteur cite déjà (NF C 15-100 / UTE C 15-712-1 / IEC 62548).
    * **``societe``** — la société a DÉCLARÉ sa norme en nommant le texte qui
      la fonde (``services/norme.py`` refuse déjà une norme sans référence) :
      même dessin, gabarit nommé d'après ce texte.
    * **``neutre``** — aucune norme choisie : la planche bascule en mode
      TOPOLOGIE (``standard=True`` du moteur : désignations, quantités,
      repères ; aucun calibre, aucune section) et porte un bandeau qui dit
      pourquoi. Aucun symbole ni texte marocain n'est inventé — il n'en
      existe aucun dans ce dépôt.
    """
    from .norme import NORME_FRANCAISE

    norme = norme if isinstance(norme, dict) else {}
    pays = (norme.get('pays') or '').strip()
    if not norme.get('applicable'):
        return {
            'code': GABARIT_NEUTRE,
            'libelle': 'Gabarit neutre — topologie seule',
            'norme': None,
            'reference': '',
            'references': (),
            'pays': pays,
            'standard': True,
            'bandeau': BANDEAU_NEUTRE % (
                ' pour le pays « %s »' % pays if pays else ''),
            'motif': norme.get('motif') or '',
        }
    choisie = norme.get('norme') or ''
    reference = (norme.get('reference') or '').strip()
    if choisie == NORME_FRANCAISE:
        code = GABARIT_FR
        libelle = 'Gabarit français — %s' % reference
    else:
        code = GABARIT_SOCIETE
        libelle = 'Gabarit déclaré par la société — %s' % reference
    return {
        'code': code,
        'libelle': libelle,
        'norme': choisie,
        'reference': reference,
        'references': _references_du_gabarit(norme),
        'pays': pays,
        'standard': False,
        'bandeau': '',
        'motif': norme.get('motif') or '',
    }


# ─────────────────────────────────────────────── lecture de l'édition posée
def _edition_vide():
    return {'libelles': {}, 'reperes': {}, 'positions': {}}


def _point_lisible(brut):
    """``{x, y}`` numériques (nombres JSON réels et finis : ni texte ni
    booléen, comme le schéma publié le dit), ou ``None`` sinon."""
    import math

    if not isinstance(brut, dict) or set(brut) != {'x', 'y'}:
        return None
    for valeur in (brut['x'], brut['y']):
        if (isinstance(valeur, bool) or not isinstance(valeur, (int, float))
                or not math.isfinite(valeur)):
            return None
    return {'x': float(brut['x']), 'y': float(brut['y'])}


def edition_sld(calepinage):
    """L'édition PERSISTÉE de ce calepinage, normalisée — jamais une erreur.

    Lecture TOLÉRANTE : ce qui est stocké a été écrit par
    ``enregistrer_edition_sld``, mais un document ancien ou tronqué ne doit
    pas faire tomber un GET. Toute entrée illisible est simplement ignorée ;
    le refus, lui, est le travail de l'écriture.
    """
    stocke = getattr(calepinage, 'resultat', None)
    stocke = stocke.get(CLE_EDITION) if isinstance(stocke, dict) else None
    edition = _edition_vide()
    if not isinstance(stocke, dict):
        return edition
    for rubrique in ('libelles', 'reperes'):
        valeurs = stocke.get(rubrique)
        if not isinstance(valeurs, dict):
            continue
        for clef, texte in valeurs.items():
            if isinstance(clef, str) and isinstance(texte, str) and texte:
                edition[rubrique][clef] = texte
    positions = stocke.get('positions')
    if isinstance(positions, dict):
        for clef, brut in positions.items():
            point = _point_lisible(brut)
            if isinstance(clef, str) and point is not None:
                edition['positions'][clef] = point
    return edition


# ────────────────────────────────────────────── validation d'une saisie
def _texte_valide(valeur, *, champ):
    if not isinstance(valeur, str):
        raise SldRefuse(
            "Le texte de « %s » doit être une chaîne de caractères : "
            "un schéma ne porte que des désignations et des repères."
            % champ.rsplit('.', 1)[-1], champ=champ)
    # Le prédicat PUBLIÉ du texte : non blanc, sans caractère nul (jsonb le
    # refuserait), au plus LONGUEUR_TEXTE_MAX signes tels que saisis.
    if '\x00' in valeur or not non_blanc(valeur):
        raise SldRefuse(
            "Le texte de « %s » est vide : retirez la clef de l'édition "
            "plutôt que d'effacer la désignation que le calcul a produite."
            % champ.rsplit('.', 1)[-1], champ=champ)
    if len(valeur) > LONGUEUR_TEXTE_MAX:
        raise SldRefuse(
            "Le texte de « %s » dépasse %d caractères : la boîte du schéma "
            "n'en montre que les premiers, le reste ne serait jamais lu."
            % (champ.rsplit('.', 1)[-1], LONGUEUR_TEXTE_MAX), champ=champ)
    texte = ' '.join(valeur.split())
    mot = premier_mot_d_argent(texte)
    if mot is not None:
        raise SldEnConflit(
            "Le texte de « %s » contient le mot « %s » : le schéma "
            "unifilaire est une pièce technique, aucun montant n'y a sa "
            "place." % (champ.rsplit('.', 1)[-1], mot), champ=champ)
    return texte


def _clef_dessinee(clef, clefs, *, champ):
    if not isinstance(clef, str) or not clef:
        raise SldEnConflit(
            "Une clef d'édition doit être le nom d'un bloc dessiné : "
            "« %s » n'en est pas un." % (clef,), champ=champ)
    if clef not in clefs:
        raise SldEnConflit(
            "Le bloc « %s » n'est pas dessiné sur ce schéma : l'édition ne "
            "peut renommer ou déplacer qu'un organe retenu par la "
            "conception. Retirez-le de l'édition, ou désignez l'organe "
            "correspondant sur le calepinage." % clef, champ=champ)


def _rubrique_dict(corps, rubrique):
    valeurs = corps.get(rubrique)
    if valeurs is None:
        return {}
    if not isinstance(valeurs, dict):
        raise SldRefuse(
            "« %s » doit être un objet { clef du bloc : valeur }." % rubrique,
            champ='edition.%s' % rubrique)
    return valeurs


def _valider_edition(corps, dessin):
    """La saisie, validée contre LE dessin — aucune clef inventée.

    ``dessin`` est ce que ``rendu_du_schema`` a produit : ses ``blocs`` sont
    les organes réellement retenus, ses bornes sont celles de la planche.
    """
    # Un ``null`` JSON n'est pas un objet : le schéma publié le dit (corps
    # « objet »), le serveur le refuse comme tout autre type (jamais lu « {} »).
    if not isinstance(corps, dict):
        raise SldRefuse(
            "Le corps attendu est un objet { libelles, reperes, positions }.",
            champ='edition')
    # Une enveloppe ``{"edition": {...}}`` est acceptée telle quelle : c'est
    # la forme que le contrat CALX204 publie en réponse, donc celle qu'un
    # écran renvoie naturellement.
    if set(corps) == {'edition'} and isinstance(corps['edition'], dict):
        corps = corps['edition']
    inconnues = sorted(set(corps) - set(RUBRIQUES))
    if inconnues:
        raise SldRefuse(
            "Rubrique inconnue « %s » : une édition de schéma ne porte que "
            "%s." % (inconnues[0], ', '.join(RUBRIQUES)),
            champ='edition.%s' % inconnues[0])

    clefs = {bloc['clef'] for bloc in dessin.get('blocs') or ()}
    edition = _edition_vide()
    for rubrique in ('libelles', 'reperes'):
        for clef, valeur in _rubrique_dict(corps, rubrique).items():
            champ = 'edition.%s.%s' % (rubrique, clef)
            if valeur is None:
                # ACAL160 — ``null`` EFFACE la clef, même d'un organe
                # momentanément non dessiné : on retire ce qui est stocké.
                edition[rubrique][_clef_effacable(clef, champ)] = None
                continue
            _clef_dessinee(clef, clefs, champ=champ)
            edition[rubrique][clef] = _texte_valide(valeur, champ=champ)
    for clef, brut in _rubrique_dict(corps, 'positions').items():
        champ = 'edition.positions.%s' % clef
        if brut is None:
            edition['positions'][_clef_effacable(clef, champ)] = None
            continue
        _clef_dessinee(clef, clefs, champ=champ)
        edition['positions'][clef] = _position_valide(brut, dessin,
                                                      champ=champ)
    return edition


def _clef_effacable(clef, champ):
    if not isinstance(clef, str) or not clef:
        raise SldEnConflit(
            "Une clef d'édition doit être le nom d'un bloc : « %s » n'en est "
            "pas un." % (clef,), champ=champ)
    return clef


def _fusionner_edition(stockee, postee):
    """ACAL160 — l'édition postée FUSIONNÉE clé par clé dans la stockée.

    Une rubrique absente du corps ne touche à rien ; une clef postée remplace
    la sienne ; ``null`` l'efface. Les clefs d'organes momentanément non
    dessinés restent STOCKÉES (elles reviennent avec l'organe).
    """
    fusion = _edition_vide()
    for rubrique in RUBRIQUES:
        valeurs = dict((stockee or {}).get(rubrique) or {})
        for clef, valeur in (postee.get(rubrique) or {}).items():
            if valeur is None:
                valeurs.pop(clef, None)
            else:
                valeurs[clef] = valeur
        fusion[rubrique] = valeurs
    return fusion


def _position_valide(brut, dessin, *, champ):
    """CALX234 — la FORME, puis les BORNES de la planche réellement dessinée.

    Les bornes sont celles du format retenu par le moteur pour CETTE
    conception (A4 ou A3 paysage, ``core/electrique/schema.py``), moins
    l'encombrement d'une boîte : une position qui laisse le bloc à cheval sur
    le bord donnerait une planche tronquée à l'impression. Le refus NOMME la
    clef et la borne dépassée.
    """
    from core.electrique.schema import GEOMETRIE

    clef = champ.rsplit('.', 1)[-1]
    point = _point_lisible(brut)
    if point is None:
        raise SldRefuse(
            "La position de « %s » doit être un objet { x, y } en points de "
            "planche." % clef, champ=champ)
    largeur = dessin.get('largeur')
    hauteur = dessin.get('hauteur')
    if not largeur or not hauteur:
        return point
    bornes = (('x', largeur - GEOMETRIE.bloc_l),
              ('y', hauteur - GEOMETRIE.bloc_h))
    for axe, maximum in bornes:
        if point[axe] < 0.0 or point[axe] > maximum:
            # Négatif = FORME (le schéma publie ``minimum: 0``) : 400 ; au-delà
            # de la planche = état de la planche dessinée : 409.
            classe = SldRefuse if point[axe] < 0.0 else SldEnConflit
            raise classe(
                "La position de « %s » sort de la planche : %s doit rester "
                "entre 0 et %s points (planche %s × %s, boîte d'organe "
                "comprise)." % (clef, axe, _nombre_planche(maximum),
                                _nombre_planche(largeur), _nombre_planche(hauteur)),
                champ=champ)
    return point


def _nombre_planche(valeur):
    """Un nombre de planche, au dixième, sans zéro inutile."""
    return ('%.1f' % float(valeur)).rstrip('0').rstrip('.')


# ────────────────────────────────────────────────────────── écriture
def enregistrer_edition_sld(calepinage, corps, *, dessin=None):
    """Valide puis PERSISTE l'édition du schéma de ce calepinage.

    ``dessin`` court-circuite le calcul de la conception : il est réservé aux
    APPELS INTERNES et aux tests, exactement comme ``materiel=`` sur
    ``services/electrique.py::conception_du_calepinage`` — aucune vue ne
    l'expose, pour qu'un corps de requête ne puisse jamais déclarer lui-même
    quels blocs sont dessinés.

    Raises:
        SldRefuse: clef inconnue, texte vide/trop long, mot d'argent, forme
            de position illisible — le refus NOMME toujours le champ.
    """
    # ACAL43 — le verrou unique (devis lié figé ⇒ 409) AVANT toute écriture.
    from .verrou import verifier_ecriture_autorisee

    verifier_ecriture_autorisee(calepinage, champ='sld_edition')
    if dessin is None:
        dessin = _dessin_du_calepinage(calepinage)
    from .resultat import modifier_resultat

    postee = _valider_edition(corps, dessin)

    def _poser(resultat):
        # ACAL57 — l'écrivain unique, relecture sous verrou ; ACAL160 — la
        # saisie est FUSIONNÉE clé par clé dans l'édition RELUE, jamais un
        # remplacement de toute l'édition.
        stockee = edition_sld(_Porteur(resultat))
        fusion = _fusionner_edition(stockee, postee)
        resultat[CLE_EDITION] = fusion
        return fusion

    return modifier_resultat(calepinage, _poser)


def bloquants_du_cablage(conception, donnees):
    """Les bloquants NOMMÉS du câblage EFFECTIF (affectation manuelle comprise,
    ``tensions_chaines.conception_cablee``), jamais ceux des seules chaînes
    automatiques qu'elle remplace. Lecture seule : rien n'est écrit."""
    from .electrique import bloquants_nommes
    from .tensions_chaines import conception_cablee, imposee_et_refus

    imposee = imposee_et_refus((donnees or {}).get('affectation_manuelle'))[0]
    return bloquants_nommes(conception_cablee(conception, imposee))


def _Porteur(resultat):  # noqa: N802 — nom historique
    """Un ``resultat`` relu, présenté à :func:`edition_sld`."""
    return SimpleNamespace(resultat=resultat)


def _dessin_du_calepinage(calepinage):
    """Le dessin d'AUJOURD'HUI — la seule autorité sur « quels blocs ? ».

    Une conception incomplète ou bloquée ne dessine rien : l'édition n'a
    alors aucun organe à nommer, et toute clef sera refusée en la nommant.
    """
    from .electrique import (
        _reglages_electrique_societe, conception_du_calepinage,
    )

    from .troncons import noyau_des_longueurs_servies

    lecture = conception_du_calepinage(calepinage)
    conception, _materiel, donnees, _document = lecture
    if (list(getattr(conception, 'manquantes', ()) or ())
            or list(bloquants_du_cablage(conception, donnees) or ())
            or getattr(conception, 'micro_seul', False)
            or motif_sans_dessin(conception)):
        return {'svg': None, 'blocs': (), 'liaisons': ()}
    norme = _norme_du_calepinage(calepinage)
    # ACAL55 — le dessin lit un ``ResultatElectrique`` COMPLET (protections
    # comprises), jamais le ``ResultatChaines`` de la conception ; ACAL159 —
    # réduit à la check-list DÉCIDÉE.
    resultat, gabarit = resultat_et_gabarit_decides(
        conception, donnees, norme,
        reglages=_reglages_electrique_societe(calepinage),
        noyau=noyau_des_longueurs_servies(calepinage, lecture, norme))
    return rendu_du_schema(getattr(conception, 'entree', None), resultat,
                           edition=edition_sld(calepinage),
                           gabarit=gabarit,
                           branches_onduleur=(
                               branches_onduleur_de_la_conception(
                                   conception)))


def resultat_et_gabarit_decides(conception, donnees, norme, *,
                                gabarit=None, reglages=None, noyau=None):
    """ACAL159 — ``(ResultatElectrique, gabarit)`` de la check-list DÉCIDÉE.

    ``reglages`` : la section « electrique_societe » (REP-676b) — la planche
    lit la MÊME check-list que le résultat électrique (réglage foudre…).

    ``noyau`` (P95-13) : celui des longueurs que l'écran montre
    (``troncons.noyau_des_longueurs_servies``) ; absent, l'entrée de la conception.

    Le résultat ne porte que les organes RETENUS (un organe écarté n'est
    plus dessiné) ; un organe AJOUTÉ par la société, qu'aucun bloc du noyau
    partagé ne sait dessiner, est SIGNALÉ dans le bandeau de la planche au
    lieu d'être tu.
    """
    from .electrique import checklist_decidee, resultat_electrique_complet
    from .protections import ORIGINE_SOCIETE, organes_retenus

    checklist, _avis = checklist_decidee(conception, donnees, norme,
                                         reglages=reglages)
    resultat = resultat_electrique_complet(conception, norme=norme,
                                           noyau=noyau, checklist=checklist)
    # Lot 51 (rejeu 20) — les amorces MPPT du dessin (SVG, PDF, DXF) sont celles du câblage EFFECTIF que le
    # verdict juge (``conception_cablee``), jamais la répartition automatique refaite par le noyau.
    from .tensions_chaines import conception_cablee, imposee_et_refus
    cablee = conception_cablee(conception, imposee_et_refus((donnees or {}).get('affectation_manuelle'))[0])
    if resultat is not None and getattr(cablee, 'resultat', None) is not None:
        resultat = replace(resultat, chaines=tuple(cablee.resultat.chaines))
    from core.electrique.schema import organes_dc_hors_chaine

    gabarit = dict(gabarit if gabarit is not None
                   else gabarit_de_schema(norme))
    if (resultat is not None and isinstance(norme, dict)
            and not norme.get('applicable', False)):
        # ACAL1713 c2 — sans norme, le dessin ne montre aucune protection, mais
        # la nomenclature les nomme avec repère et quantité : ce sont celles du
        # NOYAU (le même ``concevoir`` de l'adaptateur unique), jamais un
        # second calcul. Aucun calibre n'en sort (gabarit standard).
        noyau = resultat_electrique_complet(conception)
        gabarit['protections_sans_norme'] = tuple(
            getattr(noyau, 'protections', ()) or ())
    # ACAL1551 — un organe société côté continu est DESSINÉ (bloc
    # ``organe_dc``) : seuls les autres restent « non dessinés ».
    dessines = {p.repere for p in organes_dc_hors_chaine(resultat)}
    ajoutes = [ligne for ligne in organes_retenus(checklist)
               if ligne.get('origine') == ORIGINE_SOCIETE
               and ligne.get('repere') not in dessines]
    if ajoutes:
        mention = ('Organe(s) ajouté(s) par décision société, non dessiné(s) '
                   'sur la planche : %s.'
                   % ', '.join('%s — %s' % (ligne['repere'],
                                            ligne['designation'])
                               for ligne in ajoutes))
        gabarit['bandeau'] = ' '.join(
            texte for texte in (gabarit.get('bandeau') or '', mention)
            if texte)
    return resultat, gabarit


#: ACAL162 — pourquoi aucune planche n'est dessinée en micro-onduleurs seuls.
MOTIF_SCHEMA_MICRO_SEUL = (
    "aucun onduleur de chaîne : régime micro-onduleurs — le schéma "
    "unifilaire de branches AC n'est pas encore dessiné ; les départs QAC.N "
    "et les câbles W2.N sont publiés dans le résultat électrique")

#: R64 D3 — pourquoi aucune planche n'est dessinée quand RIEN n'est posé. Le
#: noyau des chaînes rend alors une conception SANS résultat et SANS
#: « manquantes » (``chaines.concevoir_par_pan`` : « aucun module posé ») dès
#: que module et onduleur sont connus — par exemple ceux de la conception du
#: lead, servis quand son calcul se termine. Lot 22 (reprise) — rien n'y est
#: non conforme : l'écran le titre « Schéma pas encore disponible » en
#: reconnaissant cette phrase (``SchemaUnifilairePanel.jsx::titreBloquants``),
#: le refus du DXF / PDF la rend seule, champ ``schema`` (jamais lu dans le
#: « : »), et le rapport d'étude imprime sa propre phrase, sans consigne
#: d'écran (``rapport.electrique.motif_du_schema``).
#:
#: Lot 22 (reprise restes) — chaque cause d'un schéma non dessiné a DEUX
#: rédactions tirées de cette seule table : ``ecran`` (servie par l'API, lue
#: par l'atelier, avec la consigne du geste) et ``document`` (rapport d'étude,
#: son PDF, pièce du dossier réglementaire : un constat, sans consigne
#: d'écran). ``sans_chaine`` est le filet : des panneaux posés, mais aucune
#: chaîne calculée.
MOTIFS_SCHEMA_SANS_DESSIN = {
    'sans_panneau': {
        'ecran': ("Aucun panneau n'est posé : posez les panneaux à l'étape "
                  "Panneaux, le schéma se dessinera ensuite."),
        'document': "Schéma unifilaire non établi : aucun panneau n'est posé.",
    },
    'sans_chaine': {
        'ecran': ("les chaînes de ce calepinage ne sont pas calculées, le "
                  "schéma unifilaire n'a donc rien à dessiner — ouvrez "
                  "l'étape Électrique pour voir ce qui manque."),
        'document': ("Schéma unifilaire non établi : les chaînes ne sont pas "
                     "encore calculées."),
    },
}
MOTIF_SCHEMA_SANS_PANNEAU = MOTIFS_SCHEMA_SANS_DESSIN['sans_panneau']['ecran']
MOTIF_SCHEMA_SANS_CHAINE = MOTIFS_SCHEMA_SANS_DESSIN['sans_chaine']['ecran']


def motif_sans_dessin(conception):
    """R64 D3 — la raison NOMMÉE pour laquelle une conception ne se dessine
    pas alors qu'elle n'a ni fiche muette, ni bloquant, ni micro-onduleurs
    seuls ; ``None`` quand elle se dessine.

    Sans ``resultat`` (ou sans ``entree``), ``resultat_electrique_complet``
    rend ``None`` et le noyau (``core.electrique.schema.blocs_du_schema``)
    tombait sur ``None.chaines`` : un 500 sur la lecture du schéma, sur son
    DXF, sur son PDF et sur l'annexe technique. Chaque lecteur du dessin
    passe donc par ce portail, avant tout calcul.
    """
    if (getattr(conception, 'resultat', None) is not None
            and getattr(conception, 'entree', None) is not None):
        return None
    if not getattr(conception, 'pans', ()):
        return MOTIF_SCHEMA_SANS_PANNEAU
    return MOTIF_SCHEMA_SANS_CHAINE


def _norme_du_calepinage(calepinage):
    """Le verdict de norme applicable à CE calepinage, via ses réglages.

    ACAL635/636 — celui des tronçons (câblage société compris), lu en UNE
    lecture des réglages : la section du schéma est celle de ``GET troncons/``.
    """
    from .electrique import parametres_societe
    from .troncons import norme_des_troncons

    return norme_des_troncons(parametres_societe(calepinage))


# ──────────────────────────────────────────────── le dessin, édition comprise
def _places(blocs, positions):
    """Les places des blocs, PAR LE MOTEUR — jamais une seconde géométrie.

    ``core/electrique/schema.py::places_du_schema`` est l'API PUBLIQUE du
    placement (crochet posé en phase 2) : ce module ne connaît plus ni le
    format de planche, ni le serpentin, ni les organes qui pendent hors
    rangée.
    """
    from core.electrique.schema import places_du_schema

    return places_du_schema(blocs, positions)


def _blocs_edites(blocs, edition):
    """Les blocs du calcul, dont le TITRE et le REPÈRE seuls peuvent changer.

    Le bloc inchangé est rendu TEL QUEL (même objet) : c'est ce qui permet au
    rendu de ne réémettre que ce qui a bougé.
    """
    from core.electrique.schema import Bloc

    sortie = []
    for bloc in blocs:
        titre = edition['libelles'].get(bloc.clef, bloc.titre)
        repere = edition['reperes'].get(bloc.clef, bloc.repere)
        if titre == bloc.titre and repere == bloc.repere:
            sortie.append(bloc)
        else:
            sortie.append(Bloc(bloc.clef, titre, bloc.sous_titre, repere))
    return tuple(sortie)


def _blocs_publies(places, edition):
    """Les sept champs par bloc du contrat CALX204, dans l'ordre du dessin.

    ``verrouille`` dit que la position vient de l'ÉDITION : le serpentin ne
    la recalculera plus. ``x``/``y`` sont arrondis au dixième, comme les
    coordonnées que le SVG écrit (``core/electrique/schema.py::_n``).
    """
    forcees = edition['positions']
    return tuple({
        'clef': bloc.clef,
        'repere': bloc.repere,
        'titre': bloc.titre,
        'sous_titre': bloc.sous_titre,
        'x': round(float(x), 1),
        'y': round(float(y), 1),
        'verrouille': bloc.clef in forcees,
    } for bloc, x, y, _rangee, _branche in places)


def _liaisons(places):
    """Une liaison par lien DESSINÉ : la chaîne série, puis les branches.

    Les deux points sont ceux où le SVG accroche sa liaison (bord à bord dans
    une rangée, ventre à sommet d'une rangée à l'autre, ventre du porteur au
    sommet de la branche). Le coude du SVG est une commodité de lecture, pas
    une information électrique : un consommateur de ces liaisons (l'export
    DXF, CALX235) relie les deux points.
    """
    from core.electrique.schema import GEOMETRIE

    bloc_l, bloc_h = GEOMETRIE.bloc_l, GEOMETRIE.bloc_h
    serie = [place for place in places if not place[4]]
    liaisons = []
    for depart, arrivee in zip(serie, serie[1:]):
        bloc_a, xa, ya, rangee_a, _ = depart
        bloc_b, xb, yb, rangee_b, _ = arrivee
        if rangee_a == rangee_b:
            if xb >= xa:
                points = ((xa + bloc_l, ya + bloc_h / 2),
                          (xb, yb + bloc_h / 2))
            else:
                points = ((xa, ya + bloc_h / 2),
                          (xb + bloc_l, yb + bloc_h / 2))
        else:
            points = ((xa + bloc_l / 2, ya + bloc_h),
                      (xb + bloc_l / 2, yb))
        liaisons.append({'depart': bloc_a.clef, 'arrivee': bloc_b.clef,
                         'nature': 'serie', 'points': points})
    ancre = next((place for place in serie if place[0].clef == 'onduleur'),
                 None)
    if ancre is not None:
        for place in places:
            if not place[4]:
                continue
            liaisons.append({
                'depart': ancre[0].clef, 'arrivee': place[0].clef,
                'nature': 'branche',
                'points': ((ancre[1] + bloc_l / 2, ancre[2] + bloc_h),
                           (place[1] + bloc_l / 2, place[2]))})
    return tuple(liaisons)


def _lignes_d_affectation(conception, donnees):
    """La table d'affectation SERVIE (manuelle comprise) — une lecture, deux lecteurs."""
    from .chaines import (
        AffectationInvalide, affectation, normaliser_affectation_imposee,
    )

    try:
        imposee = normaliser_affectation_imposee((donnees or {}).get('affectation_manuelle'))
    except AffectationInvalide:
        imposee = ()
    return affectation(conception, imposee=imposee)


def _couleurs_des_chaines(conception, donnees):
    """ACAL1337 — ``(('Chaîne N', couleur), …)`` lus sur l'affectation SERVIE (manuelle
    comprise) : la couleur est celle de la carte et du plan de câblage, liée au NUMÉRO de la chaîne,
    jamais une copie. Ordre : le NUMÉRO de la chaîne, jamais celui de la première ligne servie."""
    vues = {}
    lignes = _lignes_d_affectation(conception, donnees)
    for ligne in lignes:
        vues.setdefault(ligne.get('chaine'), ligne.get('couleur_chaine'))
    affiches = numeros_affichage(lignes)  # D-ACAL-315 — le libellé sans trou
    return tuple(('Chaîne %d' % affiches[numero], couleur) for numero, couleur in sorted(
        (n, c) for n, c in vues.items() if n is not None))


def _chaines_de_l_affectation(conception, donnees):
    """SCHEL-B2 — ``[{numero, nb_panneaux, onduleur, entree}]`` dans l'ordre de PREMIÈRE
    apparition de la table servie : les chaînes RÉELLES (manuelle comprise). La couleur est
    posée par le noyau (``chaines_colorees``) : liée au NUMÉRO de la chaîne (``couleur_de_chaine``),
    jamais à l'ordre d'apparition."""
    par_numero = {}
    lignes = _lignes_d_affectation(conception, donnees)
    affiches = numeros_affichage(lignes)
    for ligne in lignes:
        numero = ligne.get('chaine')
        if numero is None:
            continue
        chaine = par_numero.setdefault(numero, {
            'numero': numero, 'numero_affiche': affiches[numero], 'nb_panneaux': 0,
            'onduleur': ligne.get('onduleur'), 'entree': ligne.get('mppt')})
        chaine['nb_panneaux'] += 1
    return list(par_numero.values())


#: SCHEL-B2 — la phrase servie quand le côté réseau n'est pas dimensionné (aucune
#: protection AC retenue : pas de norme choisie, ou pas de simulation).
MOTIF_COTE_RESEAU_A_CALCULER = (
    "Le côté réseau n'est pas encore dimensionné : choisissez la norme électrique "
    "dans les réglages, puis lancez la simulation.")


def _batterie_du_document(calepinage, donnees, materiel):
    """SCHEL-B2 — ``(batterie, option)`` du document : la batterie DÉCLARÉE, ou celle de
    l'option « avec » que la conception du calepinage retient — résolue par
    ``chaines.batterie_du_calepinage`` (la ligne du devis lié comprise). Capacité =
    ``kwh_nominal`` de la fiche × packs, jamais la capacité utile supposée. Lecture
    seule : l'entrée électrique (et son empreinte) n'est pas touchée."""
    from apps.stock.selectors import specs_for_produit

    from .chaines import batterie_du_calepinage
    from .devis_retenu import conception_du_calepinage as conception_retenue
    from .devis_retenu import lecture_de_liste, option_retenue

    declaree = isinstance((donnees or {}).get('batterie'), dict) and bool(donnees['batterie'])
    option = None
    if not declaree:
        # Lecture de LISTE : la version rangée telle quelle, sans relance en file ni
        # péremption — ce dessin ne déclenche jamais de calcul.
        with lecture_de_liste():
            option, _valeurs = option_retenue(conception_retenue(calepinage))
        if option != 'avec':
            return None, option
    trouvee = batterie_du_calepinage(calepinage, donnees, materiel)
    if trouvee is None:
        return None, option
    packs = trouvee.get('packs') or 1
    nominal = (((trouvee.get('specs') or {}).get('grandeurs') or {})
               .get('kwh_nominal') or {}).get('valeur')
    fiche = specs_for_produit(trouvee.get('produit')) or {}
    return {'designation': trouvee.get('designation'), 'unites': packs,
            'capacite_kwh': round(float(nominal) * packs, 3) if nominal else None,
            'tension_v': fiche.get('v_nominal') if isinstance(fiche, dict) else None}, option


def _document_electrique(calepinage, conception, materiel, donnees, document,
                         resultat, gabarit, edition, norme):
    """SCHEL-B2 — le document « schéma électrique » de CE calepinage (contrat
    ``ventes/contract_samples/schema_electrique.json``), composé par le noyau."""
    from core.electrique.schema_electrique import (
        ETAT_HORS_RESEAU, OPTION_AVEC, OPTION_SANS,
        SOURCE_CALEPINAGE, document_schema_electrique,
    )

    from .chaines import evaluer_onduleurs
    from .troncons import troncons_de_la_conception

    batterie, option = _batterie_du_document(calepinage, donnees, materiel)
    hors_reseau = bool(((donnees or {}).get('hors_reseau') or {}).get('actif'))
    evaluation = evaluer_onduleurs(conception)
    troncons = troncons_de_la_conception(conception, document, norme).get('troncons') or ()
    return document_schema_electrique(
        conception.entree, resultat,
        chaines=_chaines_de_l_affectation(conception, donnees),
        option=OPTION_AVEC if (batterie or option == 'avec') else OPTION_SANS,
        source=SOURCE_CALEPINAGE, standard=bool((gabarit or {}).get('standard')),
        # Raccordé : « calculé » dès qu'un organe AC est retenu, sinon « à calculer »
        # avec sa phrase (décidé par le noyau sur les blocs servis).
        cote_reseau=({'etat': ETAT_HORS_RESEAU} if hors_reseau else
                     {'motif': MOTIF_COTE_RESEAU_A_CALCULER}),
        unites_batterie=(batterie or {}).get('unites'),
        nombre_onduleurs=getattr(evaluation, 'nombre', None),
        libelles=edition.get('libelles'), troncons=troncons,
        batterie=batterie or False)


def _document_electrique_tolerant(*args):
    """Le document, ou ``None`` : une lecture ratée ne fait jamais tomber le schéma."""
    try:
        return _document_electrique(*args)
    except Exception:  # noqa: BLE001 — journalisé, dégradation propre (D-ENF22-BLE001)
        logger.warning("SCHEL-B2 : schéma électrique du calepinage %s indisponible",
                       getattr(args[0], 'pk', None), exc_info=True)
        return None


def rendu_du_schema(entree, resultat, *, edition=None, gabarit=None,
                    cartouche=None, branches_onduleur=None, couleurs_chaines=()):
    """Le dessin d'une conception, ÉDITION APPLIQUÉE — SVG et blocs d'accord.

    ``gabarit`` (CALX237) : le verdict de ``gabarit_de_schema``. Un gabarit
    NEUTRE bascule la planche en mode topologie (aucun calibre, aucune
    section) et lui appose son bandeau ; absent, la planche est celle
    d'aujourd'hui, inchangée.

    ``branches_onduleur`` (CALX238, crochet de phase 2) : les branches
    d'onduleur de l'installation. Plusieurs exemplaires IDENTIQUES se replient
    en « typique de N » au lieu d'être dessinés N fois ; absentes — ou une
    seule — la planche est celle d'aujourd'hui, octet pour octet.

    Returns:
        ``{svg, blocs, liaisons, largeur, hauteur}``. ``blocs`` porte les
        sept champs du contrat CALX204 et EST le dessin : ce que ``edition``
        demande y est déjà appliqué, jamais publié à côté.
    """
    from core.electrique.schema import blocs_du_schema, rendre_schema

    # L'édition reçue n'est JAMAIS modifiée ici : on en prend une copie
    # normalisée (les trois rubriques toujours présentes), pour qu'un appelant
    # ne récupère pas un dictionnaire enrichi à son insu.
    recue = edition if isinstance(edition, dict) else {}
    edition = _edition_vide()
    for rubrique in RUBRIQUES:
        valeurs = recue.get(rubrique)
        if isinstance(valeurs, dict):
            edition[rubrique] = dict(valeurs)
    standard = bool((gabarit or {}).get('standard'))
    origine = blocs_du_schema(
        entree, resultat, standard=standard,
        branches_onduleur=branches_onduleur or None)
    blocs = _blocs_edites(origine, edition)
    positions = edition['positions'] or None
    places, largeur, hauteur = _places(blocs, positions)
    # CALX234 — le chemin CALEPINAGE appelle le moteur DIRECTEMENT, avec ses
    # positions forcées : la porte cross-app ``apps.ventes.selectors.
    # schema_unifilaire_svg`` n'en porte pas le paramètre et reste intacte,
    # octet pour octet, pour le chemin ``devis=``.
    #
    # CALX233 (crochet de phase 2) — les blocs ÉDITÉS partent au moteur, qui
    # rend la planche en UN passage avec les textes définitifs : la
    # recomposition du SVG rendu a disparu, et avec elle le seul endroit du
    # module qui réémettait un fragment de dessin.
    svg = rendre_schema(entree, resultat, cartouche=cartouche or {},
                        positions=positions, standard=standard, blocs=blocs,
                        bandeau=(gabarit or {}).get('bandeau') or '',
                        couleurs_chaines=couleurs_chaines,
                        protections_sans_norme=(
                            (gabarit or {}).get('protections_sans_norme')
                            or ()))
    return {'svg': svg, 'blocs': _blocs_publies(places, edition),
            'liaisons': _liaisons(places), 'largeur': largeur,
            'hauteur': hauteur}


def branches_onduleur_de_la_conception(conception):
    """CALX238 — les branches d'onduleur de CETTE conception, ou ``()``.

    Le noyau dimensionne un MODÈLE et un NOMBRE (``evaluer_onduleurs``) : les
    exemplaires sont donc IDENTIQUES, et c'est tout ce qu'on peut en dire.
    Chaque branche ne porte donc QUE son modèle — ni nombre de chaînes, ni
    longueurs, ni organes par exemplaire : le moteur ne rattache aucune
    chaîne à un exemplaire d'onduleur (``services/chaines.py`` le dit en
    toutes lettres), et remplir ces champs serait les inventer (D-CALX 7).

    Des branches IDENTIQUES se replient exactement en « typique de N », ce
    qui est la seule chose que CALX238 avait à obtenir. UN SEUL onduleur ⇒
    aucune branche : la planche est celle d'aujourd'hui, octet pour octet.
    """
    from .chaines import evaluer_onduleurs

    evaluation = evaluer_onduleurs(conception)
    nombre = int(getattr(evaluation, 'nombre', 0) or 0)
    if nombre <= 1:
        return ()
    onduleur = getattr(getattr(conception, 'entree', None), 'onduleur', None)
    modele = getattr(onduleur, 'designation', '') or ''
    return tuple({'modele': modele} for _rang in range(nombre))


# ────────────────────────────────── CALX234 — la réponse servie par la vue
def _nom_du_client_ou_du_lead(calepinage):
    """ACAL1713 — « Client » du cartouche : le client rattaché, sinon le LEAD.

    Un calepinage né d'un lead n'a pas de client (OU INCLUSIF, contrainte
    ``calepinage_lead_ou_client``) : son cartouche restait vide. Le lead est
    lu par le sélecteur du CRM, borné société, corbeille comprise (une lecture) ;
    même composition « nom prénom » que ``serializers._lead_apercu``.
    """
    nom = getattr(getattr(calepinage, 'client', None), 'nom', '') or ''
    if nom:
        return nom
    lead_id = getattr(calepinage, 'lead_id', None)
    if not lead_id:
        return ''
    from apps.crm.selectors import get_company_lead

    lead = get_company_lead(getattr(calepinage, 'company', None), lead_id,
                            avec_corbeille=True)
    return ' '.join(p for p in (getattr(lead, 'nom', ''),
                                getattr(lead, 'prenom', '') or '') if p).strip()


def cartouche_du_calepinage(calepinage):
    """Le cartouche technique de CE calepinage : client, référence, date.

    ``rendre_schema`` n'accepte aucun autre champ, et aucun montant n'y a sa
    place — c'est une pièce qui part au bureau de contrôle, pas une offre
    (D-CALX 5). La date est celle de CRÉATION telle qu'elle est stockée,
    jamais une date de rendu : deux impressions du même dossier portent le
    même cartouche.

    Lot 69 — tant que la conception est en recalcul
    (``equipements.conception_en_recalcul``, la seule source), la référence
    porte la mention « Provisoire — conception en recalcul » : les chaînes
    dessinées vont changer sans geste, le schéma ne les présente pas à jour.
    """
    from .equipements import MENTION_EN_RECALCUL, conception_en_recalcul

    cree_le = getattr(calepinage, 'created_at', None)
    reference = getattr(calepinage, 'titre', '') or ''
    if conception_en_recalcul(calepinage):
        reference = ('%s — %s' % (reference, MENTION_EN_RECALCUL)
                     if reference else MENTION_EN_RECALCUL)
    return {
        'client': _nom_du_client_ou_du_lead(calepinage),
        'reference': reference,
        'date': cree_le.strftime('%d/%m/%Y') if cree_le else '',
    }


def _edition_publiee(edition, dessin):
    """L'édition RÉDUITE aux blocs réellement dessinés.

    ``edition`` n'est jamais une seconde source de vérité du dessin (contrat
    CALX204) : une clef persistée que la conception ne retient plus — un
    parafoudre retiré depuis — ne peut pas être publiée comme une édition
    active, puisque aucun bloc ne la porterait. Elle reste STOCKÉE (le jour
    où l'organe revient, son libellé revient avec lui) et le ``POST``, lui,
    la refuse en la nommant.
    """
    clefs = {bloc['clef'] for bloc in dessin.get('blocs') or ()}
    publiee = _edition_vide()
    for rubrique in RUBRIQUES:
        publiee[rubrique] = {clef: valeur
                             for clef, valeur in edition[rubrique].items()
                             if clef in clefs}
    return publiee


def document_electrique_du_calepinage(calepinage, *, lecture=None):
    """SCHEL-B2 — le seul document « schéma électrique » de CE calepinage, sans
    planche SVG (la porte de ``selectors.schema_electrique_du_calepinage``) ;
    ``None`` dans les mêmes cas que ``svg`` (fiche muette, bloquant, micro seul).
    Lecture seule. ``lecture`` : le 4-uplet déjà rendu par ``conception_du_calepinage``
    (l'appelant qui l'a lu ne le fait pas recalculer)."""
    from .electrique import (
        _reglages_electrique_societe, conception_du_calepinage,
    )
    from .troncons import noyau_des_longueurs_servies

    lecture = lecture or conception_du_calepinage(calepinage)
    conception, materiel, donnees, document = lecture
    if (getattr(conception, 'manquantes', ()) or bloquants_du_cablage(conception, donnees)
            or getattr(conception, 'micro_seul', False)
            or motif_sans_dessin(conception)):
        return None
    norme = _norme_du_calepinage(calepinage)
    resultat, gabarit = resultat_et_gabarit_decides(
        conception, donnees, norme,
        reglages=_reglages_electrique_societe(calepinage),
        noyau=noyau_des_longueurs_servies(calepinage, lecture, norme))
    return _document_electrique_tolerant(
        calepinage, conception, materiel, donnees, document, resultat, gabarit,
        edition_sld(calepinage), norme)


def schema_du_calepinage(calepinage):
    """CALX204 — les SEPT clés du contrat, dans tous les états.

    ``svg`` vaut ``None`` quand la conception ne permet pas de dessiner
    (fiche muette ou bloquant) : mêmes portails que l'annexe technique du
    devis, et la réponse DIT pourquoi par ``bloquants``/``manquantes``, les
    libellés français du service électrique tels quels. Aucune clé ne
    disparaît jamais (leçon PACT10 du 03/08/2026). SCHEL-B2 : la 7e,
    ``schema_electrique``, est le document du noyau (``None`` quand ``svg``
    l'est).
    """
    from .electrique import (
        _reglages_electrique_societe, conception_du_calepinage,
    )
    from .troncons import noyau_des_longueurs_servies

    lecture = conception_du_calepinage(calepinage)
    conception, materiel, donnees, document = lecture
    manquantes = list(getattr(conception, 'manquantes', ()) or ())
    bloquants = list(bloquants_du_cablage(conception, donnees) or ())
    reponse = {
        'calepinage': getattr(calepinage, 'pk', None),
        'svg': None,
        'blocs': [],
        'edition': _edition_vide(),
        'bloquants': bloquants,
        'manquantes': manquantes,
        'schema_electrique': None,
    }
    if manquantes or bloquants:
        return reponse
    if getattr(conception, 'micro_seul', False):
        # ACAL162 — le gabarit de planche du noyau suppose un onduleur de
        # chaîne : en régime micro-onduleurs SEUL, aucune planche n'est
        # dessinée et la réponse le DIT (les branches QAC.N / W2.N sont
        # publiées par le résultat électrique).
        reponse['bloquants'] = [MOTIF_SCHEMA_MICRO_SEUL]
        return reponse
    motif = motif_sans_dessin(conception)
    if motif:
        # R64 D3 — rien à dessiner (aucun panneau posé) : la réponse le DIT,
        # au lieu de présenter ``None`` au noyau (500).
        reponse['bloquants'] = [motif]
        return reponse
    edition = edition_sld(calepinage)
    norme = _norme_du_calepinage(calepinage)
    # ACAL55 — l'adaptateur unique, jamais le ``ResultatChaines`` ; ACAL159
    # — réduit à la check-list décidée, ajouts signalés au bandeau.
    resultat, gabarit = resultat_et_gabarit_decides(
        conception, donnees, norme,
        reglages=_reglages_electrique_societe(calepinage),
        noyau=noyau_des_longueurs_servies(calepinage, lecture, norme))
    dessin = rendu_du_schema(
        getattr(conception, 'entree', None), resultat,
        edition=edition,
        gabarit=gabarit,
        cartouche=cartouche_du_calepinage(calepinage),
        # CALX238 (crochet de phase 2) — dix onduleurs identiques dessinent
        # UN sous-ensemble « typique de 10 », et la planche cesse de basculer
        # en A3 par le seul effet du nombre.
        branches_onduleur=branches_onduleur_de_la_conception(conception),
        couleurs_chaines=_couleurs_des_chaines(conception, donnees))
    reponse['svg'] = dessin['svg']
    reponse['blocs'] = [dict(bloc) for bloc in dessin['blocs']]
    reponse['edition'] = _edition_publiee(edition, dessin)
    reponse['schema_electrique'] = _document_electrique_tolerant(
        calepinage, conception, materiel, donnees, document, resultat, gabarit,
        edition, norme)
    return reponse
