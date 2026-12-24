"""CALX224-226 — le MÉTRÉ et la CHUTE, tronçon par tronçon.

LE DÉFAUT CORRIGÉ
-----------------
La seule longueur mesurée aujourd'hui est une distance à VOL D'OISEAU du
module le plus éloigné vers un point de collecte saisi
(``services/cables.py``), et la descente comme la liaison vers le TGBT sont
des scalaires « qui ne se lisent sur aucun plan ». Un tronçon coudé de 40 m
est donc compté comme sa corde, et l'installateur commande trop court. Pire :
``dimensionner_cables`` ne dimensionne que DEUX liaisons (``W1`` DC, ``W2``
AC), donc une seule section par côté — un tronçon de forte intensité et un
tronçon terminal reçoivent la même.

CE QUE CE SERVICE FAIT
----------------------
Il lit les CHEMINEMENTS du document (``electrical.cheminements[]``, clé
racine optionnelle posée par CALX202) et, pour chaque entrée :

* **CALX224 — la longueur.** Somme des distances entre points consécutifs de
  la polyligne, dénivelé compris quand les DEUX extrémités d'un segment
  portent leur ``altitudeM`` ; plus la ``longueurSaisieM`` quand il y en a
  une. Chaque tronçon publie ``longueur_m`` ET ``longueur_origine``
  (``plan`` / ``saisie`` / ``mixte``) — jamais un nombre nu. C'est la
  discipline ``Longueur`` de ``services/cables.py`` ÉTENDUE au tracé : la
  dataclasse y est importée telle quelle, jamais redéfinie.
* **CALX225 — la section et la chute.** ``proposer_section``
  (``core/electrique/cables.py``) est appelée UNE FOIS PAR TRONÇON, avec le
  courant qui traverse CE tronçon, le barème de son côté et la cible de la
  NORME applicable. Le critère dimensionnant et la référence de la règle
  sortent tels quels.
* **CALX226 — le cumul, et UN seul verdict par côté.** ``chute_cumulee_pct``
  remonte la chaîne d'amont en aval (``de`` → ``vers``) ; les deux cumuls
  bout en bout (DC, AC) sont verdictés UNE FOIS chacun contre la cible et le
  maximum DÉJÀ cités par le noyau. Avec plusieurs tronçons en série, chacun
  peut tenir sa cible pendant que leur SOMME dépasse le maximum : sans ce
  verdict, personne ne le voit.

D'OÙ VIENNENT LES CHIFFRES (aucun n'est posé ici)
--------------------------------------------------
* **la longueur** — du DOCUMENT (tracé) et/ou de la SAISIE ;
* **les cibles, maximums et le plancher DC** — de la NORME applicable
  (``services/norme.py::norme_applicable`` → ``coefficients_publies``), qui
  les LIT sur le noyau et les laisse écraser par un réglage société sourcé.
  Rien n'est recopié en valeur dans ce module ;
* **les barèmes d'ampacité** — du noyau pur (``AMPACITE_H1Z2Z2K``,
  ``AMPACITE_U1000R2V_MONO``/``_TRI``), avec leurs sources ;
* **le courant** — de la conception électrique du calepinage
  (``services/electrique.py::conception_du_calepinage``, LECTURE SEULE), ou
  du rattachement par tronçon quand il existe (``contexte['courants']``).

CE QU'IL NE FAIT JAMAIS
-----------------------
Aucune longueur, aucune section, aucun seuil par défaut. ``pays = ma`` sans
norme choisie ⇒ le DIMENSIONNEMENT s'omet en le disant (D1), la LONGUEUR
reste publiée. Toute grandeur non calculable vaut ``null`` (jamais ``0``, qui
se lirait « calculé, et nul ») et porte une entrée dans ``omissions[]`` qui
NOMME le tronçon, le champ et le motif en français — règle fondateur « zéro
chiffre inventé » (D-CALX 7).

FORME PUBLIÉE
-------------
``contract_samples/calepinage_troncons.json`` (CALX203) : ``troncons[]`` (14
champs), ``totaux{dc_chute_pct, ac_chute_pct, metre_par_section[]}``,
``omissions[{troncon, champ, motif}]`` — épinglés clé pour clé par les tests.

CALX226 AJOUTE une quatrième clé racine, ``verdicts[]``, que l'échantillon
committé ne porte pas encore : un verdict par côté calculable
(``{code, libelle, cote, conforme, bloquant, valeur_pct, cible_pct,
maximum_pct, troncons[], source, detail}``). Elle est signalée à la lane qui
possède ``contract_samples/`` pour y être décrite — jamais ajoutée ici.
"""
from __future__ import annotations

import math

from core.calepinage.geo import projeteur_local

from .cables import ORIGINE_PLAN, ORIGINE_SAISIE, Longueur
from .valeurs import nombre as _nombre

__all__ = [
    'ORIGINE_MIXTE', 'COTE_DC', 'COTE_AC', 'COTE_TERRE',
    'troncons_du_calepinage', 'troncons_de_la_conception',
    'metre_de_cable', 'norme_des_troncons',
]

#: Le vocabulaire d'origine PUBLIÉ est celui du DOCUMENT (CALX202,
#: ``electrical.cheminements[].origine`` : ``plan`` | ``saisie`` | ``mixte``),
#: repris tel quel par le contrat CALX203 (``longueur_origine``).
#: ``services/cables.py`` publie sa propre prose (« plan et saisie ») pour ses
#: deux liaisons forfaitaires : ses deux premiers termes sont IMPORTÉS
#: ci-dessus, seul le troisième diffère et c'est le document qui fait foi ici.
ORIGINE_MIXTE = 'mixte'

COTE_DC = 'dc'
COTE_AC = 'ac'
COTE_TERRE = 'terre'

#: Le chemin JSON de la clé racine lue — il sert à NOMMER le champ absent
#: dans les omissions, jamais à deviner quoi que ce soit.
CHAMP_CHEMINEMENTS = 'electrical.cheminements'

# Nombre de conducteurs d'un tronçon, par côté. Convention de schéma d'une
# installation BT (NF C 15-100) : une paire descendante + et − côté DC,
# P + N + PE en monophasé, 3P + N + PE en triphasé, et un conducteur unique
# pour une liaison équipotentielle de terre.
NB_CONDUCTEURS_DC = 2
NB_CONDUCTEURS_AC_MONO = 3
NB_CONDUCTEURS_AC_TRI = 5
NB_CONDUCTEURS_TERRE = 1

#: Les clés du registre de coefficients de ``services/norme.py`` dont ce
#: module a besoin, par côté. Les VALEURS ne sont jamais recopiées ici : la
#: norme les publie avec leur référence et leur source.
CLE_CIBLE = {COTE_DC: 'chute_dc_cible_pct', COTE_AC: 'chute_ac_cible_pct'}
CLE_MAXIMUM = {COTE_DC: 'chute_dc_max_pct', COTE_AC: 'chute_ac_max_pct'}
CLE_PLANCHER_DC = 'section_min_dc_mm2'
CLE_COEFF_ISC = 'coeff_isc_dimensionnement'


# ───────────────────────────────────────────── CALX224 : la longueur mesurée
def _point(brut):
    """``(lng, lat, altitude_m | None)`` d'un point du document, ou ``None``.

    Une altitude absente vaut ``None``, jamais ``0`` : « altitudeM absente ne
    veut pas dire au sol » (CALX202).
    """
    if not isinstance(brut, dict):
        return None
    lng = _nombre(brut.get('lng'))
    lat = _nombre(brut.get('lat'))
    if lng is None or lat is None:
        return None
    return (lng, lat, _nombre(brut.get('altitudeM')))


def _points_du_cheminement(cheminement):
    """Les points EXPLOITABLES du tracé, dans l'ordre du document."""
    bruts = (cheminement or {}).get('points')
    if not isinstance(bruts, (list, tuple)):
        return []
    retenus = []
    for brut in bruts:
        point = _point(brut)
        if point is not None:
            retenus.append(point)
    return retenus


def _longueur_polyligne(points):
    """Somme des distances entre points consécutifs (m), ou ``None``.

    Le repère plan est ``core.calepinage.geo.projeteur_local`` (ACAL281), le
    seul projeteur local : deux services qui fabriqueraient deux repères du
    même site mesureraient deux longueurs du même câble.

    Le dénivelé n'entre QUE lorsque les DEUX extrémités d'un segment portent
    leur ``altitudeM`` ; sinon le segment est compté à plat et aucun dénivelé
    n'est deviné.
    """
    if len(points) < 2:
        return None
    projeter = projeteur_local((points[0][0], points[0][1]))
    total = 0.0
    for amont, aval in zip(points, points[1:]):
        x_amont, y_amont = projeter((amont[0], amont[1]))
        x_aval, y_aval = projeter((aval[0], aval[1]))
        a_plat = math.hypot(x_aval - x_amont, y_aval - y_amont)
        if amont[2] is None or aval[2] is None:
            total += a_plat
        else:
            total += math.hypot(a_plat, aval[2] - amont[2])
    return total


def _repere(cheminement, rang):
    """Le nom du tronçon tel qu'un poseur le lit : son ``id``, sinon son rang."""
    identifiant = (cheminement or {}).get('id')
    texte = str(identifiant).strip() if identifiant is not None else ''
    return texte or ('cheminement n° %d' % rang)


def _longueur_du_troncon(cheminement, rang=1):
    """``(Longueur | None, motif | None)`` — la longueur d'UN cheminement.

    Trois cas, exactement ceux de l'exemple committé de CALX202 : polyligne
    seule (``plan``), longueur saisie seule (``saisie``), et les deux
    (``mixte`` — un tracé plus une descente que le plan ne porte pas).
    """
    cheminement = cheminement or {}
    nom = _repere(cheminement, rang)
    tracee = _longueur_polyligne(_points_du_cheminement(cheminement))
    saisie = _nombre(cheminement.get('longueurSaisieM'))

    if saisie is not None and saisie < 0:
        return (None,
                "le tronçon « %s » porte une longueur saisie négative "
                "(longueur saisie : %s m) : une longueur de câble ne peut "
                "pas être négative — corrigez la saisie, elle n'est pas "
                "réinterprétée." % (nom, saisie))

    composantes = []
    if tracee is not None:
        composantes.append(('tracé relevé sur le plan', tracee, ORIGINE_PLAN))
    if saisie is not None:
        composantes.append(('longueur saisie', saisie, ORIGINE_SAISIE))

    if not composantes:
        return (None,
                "le tronçon « %s » n'a ni tracé exploitable (deux points "
                "minimum sur le plan) ni longueur saisie : "
                "tracez-le dans l'atelier, ou saisissez sa longueur en "
                "mètres — elle ne peut pas être devinée, et aucune longueur "
                "par défaut n'est substituée." % nom)

    if tracee is not None and saisie is not None:
        origine = ORIGINE_MIXTE
        detail = ("tracé relevé sur le plan (%.2f m) plus une longueur saisie "
                  "(%.2f m)" % (tracee, saisie))
    elif tracee is not None:
        origine = ORIGINE_PLAN
        detail = 'tracé relevé sur le plan, point à point'
    else:
        origine = ORIGINE_SAISIE
        detail = "longueur saisie : ce passage n'est pas tracé sur le plan"

    return (Longueur(
        valeur_m=sum(valeur for _poste, valeur, _origine in composantes),
        origine=origine, detail=detail,
        composantes=tuple(composantes)), None)


def _troncon_publie(cheminement, longueur, rang):
    """Les champs du tronçon que la MESURE seule permet de remplir."""
    return {
        'id': _repere(cheminement, rang),
        'cote': (cheminement or {}).get('cote'),
        'de': (cheminement or {}).get('de'),
        'vers': (cheminement or {}).get('vers'),
        'longueur_m': (None if longueur is None
                       else round(longueur.valeur_m, 2)),
        'longueur_origine': None if longueur is None else longueur.origine,
    }


def phrase_de_l_omission(omission):
    """La phrase publiée d'une omission : tronçon et champ en intitulés (R3-19),
    jamais la clé technique ; un champ sans intitulé connu n'est pas cité."""
    from .rapport.champs_lisibles import champ_en_clair

    nommes = []
    if omission.get('troncon'):
        nommes.append('tronçon « %s »' % omission['troncon'])
    champ = champ_en_clair(omission.get('champ'))
    if champ:
        nommes.append('champ « %s »' % champ)
    motif = omission.get('motif') or ''
    return '%s : %s' % (', '.join(nommes), motif) if nommes else motif


def _omission(troncon, champ, motif):
    """Une omission NOMMÉE : le tronçon, le champ, et pourquoi en français."""
    return {'troncon': troncon, 'champ': champ, 'motif': motif}


def _cheminements(document):
    """``electrical.cheminements[]`` du document, ou une liste vide."""
    electrique = (document or {}).get('electrical')
    if not isinstance(electrique, dict):
        return []
    cheminements = electrique.get('cheminements')
    if not isinstance(cheminements, (list, tuple)):
        return []
    return [c for c in cheminements if isinstance(c, dict)]


def _omission_aucun_cheminement():
    """L'état vide : PAS de chute nulle, PAS de chute calculable."""
    return _omission(
        None, CHAMP_CHEMINEMENTS,
        "aucun cheminement n'est tracé sur ce plan : il n'y a pas de tronçon "
        "à mesurer. Tracez les liaisons dans l'atelier, ou saisissez leurs "
        "longueurs — un calepinage sans tracé n'a pas 0 % de chute, il n'a "
        "pas de chute calculable.")


# ──────────────────────────────────── CALX225 : la section et la chute par tronçon
def _coefficient(norme, cle):
    """``(valeur | None, référence)`` d'un coefficient publié par la norme.

    La valeur vient du registre de ``services/norme.py`` — noyau, ou réglage
    société sourcé qui l'écrase. Absente, elle n'est JAMAIS remplacée.
    """
    entree = ((norme or {}).get('coefficients') or {}).get(cle)
    if not isinstance(entree, dict):
        return (None, '')
    return (_nombre(entree.get('valeur')), str(entree.get('reference') or ''))


def _nb_conducteurs(cote, phases=None):
    """Le nombre de conducteurs du tronçon, ou ``None`` si le côté est muet."""
    if cote == COTE_DC:
        return NB_CONDUCTEURS_DC
    if cote == COTE_TERRE:
        return NB_CONDUCTEURS_TERRE
    if cote == COTE_AC:
        if phases == 3:
            return NB_CONDUCTEURS_AC_TRI
        if phases == 1:
            return NB_CONDUCTEURS_AC_MONO
    return None


def _dimensionnement_vide(nb_conducteurs=None):
    """Les huit champs de dimensionnement, tous ``null`` — jamais ``0``."""
    return {
        'nb_conducteurs': nb_conducteurs, 'section_mm2': None, 'ib_a': None,
        'iz_a': None, 'chute_pct': None, 'chute_cumulee_pct': None,
        'critere_dimensionnant': None, 'regle_source': None,
    }


def _courant_du_troncon(troncon, contexte):
    """``(spec | None, motif | None)`` — le courant qui traverse CE tronçon.

    Deux sources, dans cet ordre :

    1. ``contexte['courants'][<id>]`` — le rattachement des chaînes/branches
       à CE tronçon. C'est le crochet de CALX228 : lui seul sait qu'un
       tronçon amont porte l'Isc cumulé de trois chaînes quand son tronçon
       terminal n'en porte qu'une ;
    2. ``contexte['dc']`` / ``contexte['ac']`` — le courant du CÔTÉ, publié
       par la conception électrique du calepinage (lecture seule).

    Aucune des deux ⇒ ``None`` et un motif qui NOMME le champ absent : le
    dimensionnement est OMIS, jamais estimé.
    """
    contexte = contexte or {}
    nom = troncon.get('id')
    spec = (contexte.get('courants') or {}).get(nom)
    if isinstance(spec, dict):
        return (spec, None)
    cote = troncon.get('cote')
    if cote in (COTE_DC, COTE_AC):
        spec = contexte.get(cote)
        if isinstance(spec, dict):
            return (spec, None)
    manque = contexte.get('manque') or (
        "la conception électrique de ce calepinage ne publie aucun courant "
        "pour le côté « %s »" % (cote or 'inconnu'))
    return (None,
            "le courant qui traverse le tronçon « %s » n'est publié ni par "
            "le rattachement des chaînes à ce tronçon ni par la conception "
            "électrique du calepinage (%s) : la section et la chute de tension "
            "ne sont pas calculées." % (nom, manque))


#: ACAL635/636 — les réglages société (section ``electrique_societe``,
#: registre ``parametres_cles.py``) du câblage. Aucun n'a de défaut.
CLE_TEMPERATURE_SERVICE = 'temperature_service_cable_c'
CLE_ALPHA_CUIVRE = 'alpha_cuivre_par_c'
CLE_FACTEUR_REGROUPEMENT = 'facteur_regroupement'


def _fr_g(valeur):
    return ('%g' % valeur).replace('.', ',')


def _reglage_source(reglages, cle):
    """``(valeur, provenance)`` d'un réglage sourcé, ou ``(None, '')``."""
    saisie = (reglages or {}).get(cle)
    if not isinstance(saisie, dict) or not str(saisie.get('source') or '').strip():
        return (None, '')
    provenance = str(saisie.get('reference') or saisie.get('source')).strip()
    return (_nombre(saisie.get('valeur')), provenance)


def _cablage_societe(parametres):
    """ACAL635/636 — ρ de la chute et facteur de regroupement, LUS sur les
    réglages société sourcés. Un réglage absent ⇒ ρ à 20 °C et aucun facteur :
    le comportement d'aujourd'hui, jamais une valeur supposée."""
    from core.electrique import cables as noyau

    from .parametres_cles import SECTION_ELECTRIQUE_SOCIETE

    reglages = (parametres or {}).get(SECTION_ELECTRIQUE_SOCIETE) or {}
    reference = noyau.TEMPERATURE_REFERENCE_RHO_C
    cablage = {'rho': noyau.RHO_CUIVRE_20C,
               'mention_rho': 'résistivité à %s °C (UTE C 15-105)'
                              % _fr_g(reference)}
    theta, source_theta = _reglage_source(reglages, CLE_TEMPERATURE_SERVICE)
    alpha, source_alpha = _reglage_source(reglages, CLE_ALPHA_CUIVRE)
    if theta is not None and alpha is not None:
        cablage['rho'] = noyau.RHO_CUIVRE_20C * (1 + alpha * (theta - reference))
        cablage['mention_rho'] = (
            'résistivité à %s °C (réglage société, source %s ; α %s, source %s)'
            % (_fr_g(theta), source_theta, _fr_g(alpha), source_alpha))
    facteur, source_facteur = _reglage_source(reglages, CLE_FACTEUR_REGROUPEMENT)
    if facteur is not None and 0 < facteur <= 1:
        cablage['facteur_iz'] = facteur
        cablage['mention_facteur'] = ('facteur de regroupement %s, source %s'
                                      % (_fr_g(facteur), source_facteur))
    return cablage


def _regle_source(cote, triphase, reference_chute, reference_plancher,
                  mention_rho=''):
    """La RÉFÉRENCE de la règle appliquée — jamais un nombre recopié (ACAL635 :
    la température de la résistivité est citée, c'est une saisie sourcée)."""
    if cote == COTE_DC:
        morceaux = [
            "EN 50618 — intensité admissible du câble solaire H1Z2Z2-K",
            "IEC 62548 §7.3 — courant de dimensionnement des câbles DC",
            "NF C 15-100 §433.1 — Ib ≤ In ≤ Iz",
        ]
    else:
        morceaux = [
            "IEC 60364-5-52 tableau B.52.4 méthode C — ampacité U-1000 R2V "
            "(%s)" % ('triphasé' if triphase else 'monophasé'),
            "NF C 15-100 §433.1 — Ib ≤ In ≤ Iz",
        ]
    for reference in (reference_chute, reference_plancher, mention_rho):
        if reference:
            morceaux.append(reference)
    return ' ; '.join(morceaux)


def _motif_norme_absente(norme):
    """Le motif D1, tel que ``norme_applicable`` le rédige — jamais un barème
    supposé à la place."""
    motif = (norme or {}).get('motif') or ''
    return ("La section et la chute de tension ne sont pas calculées : %s"
            % (motif or "aucune norme électrique n'est choisie."))


def _dimensionner_troncon(troncon, contexte):
    """``(champs, omission | None)`` — la section et la chute de CE tronçon.

    Une seule omission par CAUSE RACINE : quand la longueur manque, c'est
    elle qui est déjà nommée (CALX224) et rien n'est répété ici.
    """
    contexte = contexte or {}
    nom = troncon.get('id')
    cote = troncon.get('cote')
    spec, motif_courant = _courant_du_troncon(troncon, contexte)
    phases = int(_nombre((spec or {}).get('phases')) or 0) or None
    champs = _dimensionnement_vide(_nb_conducteurs(cote, phases))

    if troncon.get('longueur_m') is None:
        return (champs, None)

    norme = contexte.get('norme') or {}
    if not norme.get('applicable', False):
        return (champs, _omission(nom, 'section_mm2',
                                  _motif_norme_absente(norme)))

    if cote == COTE_TERRE:
        return (champs, _omission(
            nom, 'section_mm2',
            "la section du conducteur de terre ne se dimensionne pas sur la "
            "chute de tension : elle relève de la check-list de terre "
            "et de la norme applicable. La longueur du "
            "tronçon, elle, reste publiée et entre au métré."))

    if cote not in (COTE_DC, COTE_AC):
        return (champs, _omission(
            nom, 'cote',
            "le tronçon « %s » ne déclare pas son côté (courant continu, "
            "courant alternatif ou terre) : sans lui, ni barème d'ampacité ni cible de "
            "chute ne sont applicables." % nom))

    if spec is None:
        return (champs, _omission(nom, 'ib_a', motif_courant))

    courant = _nombre(spec.get('ib_a'))
    tension = _nombre(spec.get('tension_v'))
    if courant is None or courant <= 0:
        return (champs, _omission(
            nom, 'ib_a',
            "le courant d'emploi du tronçon « %s » n'est pas publié : "
            "la section et la chute de tension ne sont pas calculées." % nom))
    if tension is None or tension <= 0:
        return (champs, _omission(
            nom, 'chute_pct',
            "la tension de service du tronçon « %s » n'est pas publiée : "
            "une chute de tension en pourcentage n'a pas de sens sans "
            "elle." % nom))

    from core.electrique import cables as noyau

    triphase = phases == 3
    if cote == COTE_DC:
        bareme = noyau.AMPACITE_H1Z2Z2K
        # Continu : le facteur 2 porte le trajet ALLER-RETOUR de la formule
        # u = 2 × rho × L × I / S (core/electrique/cables.py).
        coefficient = 2.0
        plancher, reference_plancher = _coefficient(norme, CLE_PLANCHER_DC)
    else:
        if phases not in (1, 3):
            return (champs, _omission(
                nom, 'nb_conducteurs',
                "le nombre de phases du tronçon AC « %s » n'est pas publié "
                "(monophasé ou triphasé) : ni le barème d'ampacité ni le coefficient de "
                "la formule de chute ne sont déterminés." % nom))
        bareme = (noyau.AMPACITE_U1000R2V_TRI if triphase
                  else noyau.AMPACITE_U1000R2V_MONO)
        # Triphasé : les trois phases se compensent, d'où le facteur √3 de
        # u = √3 × rho × L × I / S (core/electrique/cables.py).
        coefficient = math.sqrt(3.0) if triphase else 2.0
        plancher, reference_plancher = (None, '')

    cible, reference_chute = _coefficient(norme, CLE_CIBLE[cote])
    if cible is None:
        return (champs, _omission(
            nom, 'section_mm2',
            "la cible de chute de tension « %s » n'est pas publiée par la "
            "norme applicable : aucune section n'est proposée sans elle."
            % CLE_CIBLE[cote]))

    cablage = norme.get('cablage') or _cablage_societe({})
    proposee = noyau.proposer_section(
        courant_ib_a=courant, longueur_m=troncon['longueur_m'],
        tension_v=tension, cible_pct=cible, bareme=bareme,
        coefficient=coefficient,
        calibre_in_a=_nombre(spec.get('calibre_in_a')),
        courant_service_a=_nombre(spec.get('i_service_a')),
        section_min_mm2=plancher, rho=cablage['rho'],
        facteur_iz=cablage.get('facteur_iz', 1.0))
    critere = proposee.critere
    if cablage.get('mention_facteur') and critere in (
            noyau.CRITERE_ECHAUFFEMENT, noyau.CRITERE_LES_DEUX):
        # ACAL636 — le critère thermique dit le facteur qui l'a corrigé.
        critere = ('échauffement (%s)' % cablage['mention_facteur']
                   if critere == noyau.CRITERE_ECHAUFFEMENT
                   else '%s (%s)' % (critere, cablage['mention_facteur']))

    champs.update({
        'section_mm2': proposee.section_mm2,
        'ib_a': round(courant, 2),
        'iz_a': round(proposee.iz_a, 2),
        'chute_pct': round(proposee.chute_pct, 3),
        'critere_dimensionnant': critere,
        'regle_source': _regle_source(cote, triphase, reference_chute,
                                      reference_plancher,
                                      cablage['mention_rho']),
    })
    return (champs, None)


# ─────────────── CALX226 : la chute cumulée bout en bout, verdictée UNE fois
#: Le code de chaque verdict, par côté — un test lit un verdict par son CODE,
#: jamais par sa position dans une liste.
CODE_VERDICT = {COTE_DC: 'chute_cumulee_dc', COTE_AC: 'chute_cumulee_ac'}
LIBELLE_COTE = {COTE_DC: 'Chute de tension cumulée DC (champ → onduleur)',
                COTE_AC: 'Chute de tension cumulée AC (onduleur → tableau)'}


def _cumul_du_troncon(troncon, arrivants, memo, en_cours):
    """La chute cumulée DEPUIS LA SOURCE au bout de CE tronçon, ou ``None``.

    On remonte la chaîne d'amont en aval : le cumul d'un tronçon est sa
    propre chute PLUS le pire cumul des tronçons qui arrivent à son extrémité
    amont — quand deux branches se rejoignent, c'est le chemin le plus
    défavorable qui décide, jamais une moyenne.

    Une chute manquante en amont, ou une boucle dans le tracé, rend ``None``
    (jamais un cumul partiel : il se lirait comme un budget de chute encore
    disponible).
    """
    nom = troncon['id']
    if nom in memo:
        return memo[nom]
    chute = troncon.get('chute_pct')
    if chute is None:
        memo[nom] = None
        return None
    if nom in en_cours:
        return None
    en_cours.add(nom)
    amont = 0.0
    cle = (troncon.get('cote'), troncon.get('de'))
    for precedent in arrivants.get(cle) or ():
        if precedent['id'] == nom:
            continue
        valeur = _cumul_du_troncon(precedent, arrivants, memo, en_cours)
        if valeur is None:
            en_cours.discard(nom)
            memo[nom] = None
            return None
        amont = max(amont, valeur)
    en_cours.discard(nom)
    memo[nom] = amont + chute
    return memo[nom]


def _cumuler_les_chutes(troncons):
    """Pose ``chute_cumulee_pct`` sur chaque tronçon ; rend le pire par côté.

    Le « pire » est la chute cumulée BOUT EN BOUT : celle du tronçon le plus
    aval de la chaîne la plus défavorable. C'est elle, et elle seule, que le
    verdict de CALX226 compare aux bornes de la norme.
    """
    arrivants = {}
    for troncon in troncons:
        cote = troncon.get('cote')
        if cote in (COTE_DC, COTE_AC):
            arrivants.setdefault((cote, troncon.get('vers')),
                                 []).append(troncon)
    memo = {}
    pires = {}
    for troncon in troncons:
        cote = troncon.get('cote')
        if cote not in (COTE_DC, COTE_AC):
            continue
        cumul = _cumul_du_troncon(troncon, arrivants, memo, set())
        troncon['chute_cumulee_pct'] = (None if cumul is None
                                        else round(cumul, 3))
        if cumul is not None and cumul > pires.get(cote, -1.0):
            pires[cote] = cumul
    return pires


def _mm2(section):
    """« 6 » mais « 2,5 » : une section du barème, sans décimale inutile."""
    from core.electrique.types import fr

    return fr(section, 0 if float(section).is_integer() else 1)


def _remede_de_chute(cote, cumul, troncons, cible):
    """P102-03 — ce qui RAMÈNE le cumul de ce côté sous sa cible : la plus petite section du barème qui y suffit ; sinon
    (même la plus grosse n'y suffit pas) la longueur à ne pas dépasser. La chute est proportionnelle à longueur /
    section : le cumul est REFAIT par la même somme (:func:`_cumuler_les_chutes`), aucune formule n'est ajoutée."""
    from core.electrique import cables as noyau
    from core.electrique.types import fr

    du_cote = [t for t in troncons if t.get('cote') == cote and t.get('chute_pct') is not None and t.get('section_mm2')]
    if not du_cote or cible is None:
        return ''
    refait = cumul
    for section in noyau.SECTIONS_MM2:
        essai = [dict(t, chute_pct=t['chute_pct'] * t['section_mm2'] / max(section, t['section_mm2'])) for t in du_cote]
        refait = _cumuler_les_chutes(essai).get(cote, cumul)
        if refait <= cible + 1e-9:
            return ' Passer en %s mm² ramène la chute à %s %%, sous la cible.' % (_mm2(section), fr(refait, 2))
    plus_grosse = max([noyau.SECTIONS_MM2[-1], *(t['section_mm2'] for t in du_cote)])
    if len(du_cote) == 1:
        # Arrondie vers le BAS : la longueur donnée tient la cible.
        admise = math.floor(du_cote[0]['longueur_m'] * cible / refait * 10) / 10
        return (' Même en %s mm², la plus grosse section du barème, la cible est dépassée : ramener la liaison à %s m '
                'au plus, ou rapprocher l\'onduleur.' % (_mm2(plus_grosse), fr(admise, 1)))
    return (' Même en %s mm², la plus grosse section du barème, la cible est dépassée : raccourcir la liaison, ou '
            'rapprocher l\'onduleur.' % _mm2(plus_grosse))


def _verdict_de_chute(cote, cumul, contributeurs, norme, troncons=()):
    """UN verdict pour CE côté — jamais un verdict par tronçon.

    Les bornes sont celles que le noyau porte déjà, LUES par la norme
    applicable avec leur référence (UTE C 15-712-1 pour les cibles ; la
    référence du maximum AC rappelle que NF C 15-100 §525 plafonne
    l'installation entière). Aucune borne neuve n'est créée ici.
    """
    from core.electrique.types import fr

    cible, reference_cible = _coefficient(norme, CLE_CIBLE[cote])
    maximum, reference_max = _coefficient(norme, CLE_MAXIMUM[cote])
    verdict = {
        'code': CODE_VERDICT[cote], 'libelle': LIBELLE_COTE[cote],
        'cote': cote, 'conforme': None, 'bloquant': False,
        'valeur_pct': round(cumul, 3), 'cible_pct': cible,
        'maximum_pct': maximum, 'troncons': list(contributeurs),
        'source': None, 'detail': '',
    }
    noms = ', '.join('« %s »' % nom for nom in contributeurs)
    if cible is None or maximum is None:
        verdict['detail'] = (
            "chute cumulée de %s %% mesurée sur %s, mais la cible ou le "
            "maximum ne sont pas publiés par la norme applicable : le "
            "contrôle n'est pas vérifiable, et aucune borne n'est supposée à "
            "leur place." % (fr(cumul, 2), noms))
        return verdict

    verdict['source'] = 'norme'
    if cumul > maximum + 1e-9:
        verdict['conforme'] = False
        verdict['bloquant'] = True
        verdict['detail'] = (
            "chute cumulée de %s %% bout en bout, au-dessus du maximum "
            "admissible de %s %% (%s). Pris isolément, un tronçon peut tenir "
            "sa cible ; c'est leur somme qui déborde. Tronçons "
            "contributeurs : %s — raccourcir la liaison, rapprocher "
            "l'organe, ou monter en section."
            % (fr(cumul, 2), fr(maximum, 1), reference_max, noms)
            + _remede_de_chute(cote, cumul, troncons, cible))
    elif cumul > cible + 1e-9:
        verdict['conforme'] = False
        verdict['detail'] = (
            "chute cumulée de %s %% bout en bout, au-dessus de la cible de "
            "%s %% (%s) mais sous le maximum de %s %%. Tronçons "
            "contributeurs : %s."
            % (fr(cumul, 2), fr(cible, 1), reference_cible, fr(maximum, 1),
               noms) + _remede_de_chute(cote, cumul, troncons, cible))
    else:
        verdict['conforme'] = True
        verdict['detail'] = (
            "chute cumulée de %s %% bout en bout, sous la cible de %s %% "
            "(%s). Tronçons contributeurs : %s."
            % (fr(cumul, 2), fr(cible, 1), reference_cible, noms))
    return verdict


def _verdicts_des_cumuls(troncons, pires, norme):
    """Un verdict par côté CALCULABLE — aucun verdict sur un cumul absent.

    Un côté dont la chute n'est pas calculable n'a pas de verdict : un vert
    prononcé sur une absence serait le pire des faux verts. Les omissions
    par tronçon en disent déjà la cause.
    """
    verdicts = []
    for cote in (COTE_DC, COTE_AC):
        if cote not in pires:
            continue
        contributeurs = [t['id'] for t in troncons
                         if t.get('cote') == cote
                         and t.get('chute_pct') is not None]
        verdicts.append(_verdict_de_chute(cote, pires[cote], contributeurs,
                                          norme, troncons))
    return verdicts


def _metre_par_section(troncons):
    """Le métré à commander : une ligne par section, la section OMISE comprise.

    Fondre la ligne ``section_mm2: null`` dans une autre ferait DISPARAÎTRE
    une longueur réelle du bon de commande.
    """
    cumul = {}
    for troncon in troncons:
        longueur = troncon.get('longueur_m')
        if longueur is None:
            continue
        section = troncon.get('section_mm2')
        cumul[section] = cumul.get(section, 0.0) + longueur
    lignes = [{'section_mm2': section, 'longueur_m': round(valeur, 2)}
              for section, valeur in cumul.items()]
    lignes.sort(key=lambda ligne: (ligne['section_mm2'] is None,
                                   ligne['section_mm2'] or 0.0))
    return lignes


# ═══════════════════════════════════════════════════════════════════════════
# CALX227 — LE MÉTRÉ À COUPER, PAR CÔTÉ ET PAR SECTION
# ═══════════════════════════════════════════════════════════════════════════
#
# ``core/electrique/nomenclature.py`` produisait UNE ligne de câblage par
# repère (``W1``, ``W2``) avec ``longueur_m × nb_conducteurs`` : un dossier à
# dix tronçons de trois sections sortait donc DEUX lignes, et le magasinier
# ne savait pas quoi couper. PV*SOL exporte sa liste de pièces avec des
# numéros d'article (https://help.valentin-software.com/pvsol/en/pages/
# plans-and-parts-list/) et OpenSolar décrit un BOM automatique couvrant les
# câbles (https://www.opensolar.com/shop/) : c'est cette granularité-là.
#
# UNE LIGNE PAR COUPLE (CÔTÉ, SECTION), et rien d'autre. Un tronçon dont la
# section n'est pas calculable n'entre dans AUCUNE ligne : son omission est
# déjà NOMMÉE, tronçon par tronçon, par ``_dimensionner_troncon`` (norme
# absente D1, longueur manquante, courant non publié…). L'agréger sous une
# section « 0 » ou le fondre dans une autre ligne ferait commander du câble
# qu'aucun calcul ne justifie.

#: L'ordre de publication des côtés — celui du courant dans l'installation
#: (continu, alternatif, terre), pas l'ordre alphabétique.
ORDRE_DES_COTES = (COTE_DC, COTE_AC, COTE_TERRE)


def _troncons_sans_longueur_par_cote(troncons):
    """``{côté: nombre de tronçons sans longueur}``."""
    nombres = {}
    for troncon in troncons or ():
        if (isinstance(troncon, dict)
                and _nombre(troncon.get('longueur_m')) is None):
            cote = troncon.get('cote')
            nombres[cote] = nombres.get(cote, 0) + 1
    return nombres


def metre_de_cable(troncons):
    """CALX227 — ``[{section_mm2, cote, longueur_m, nb_conducteurs,
    repere_des_troncons}]``.

    Une ligne par couple (côté, section), ``longueur_m`` = somme des longueurs
    des tronçons de ce couple (la longueur de CHEMIN : le nombre de
    conducteurs voyage à côté, il ne se multiplie pas ici — c'est le
    consommateur qui décide s'il commande du câble unipolaire ou un câble
    multiconducteur).

    ``nb_conducteurs`` vaut ``None`` quand les tronçons d'un même couple n'en
    déclarent pas le même nombre (du monophasé et du triphasé sur la même
    section) : un nombre unique serait faux pour l'un des deux, et aucune
    moyenne n'a de sens sur un conducteur.

    ``troncons_non_mesures`` — présente seulement quand des tronçons de ce
    CÔTÉ n'ont pas de longueur (donc pas de section) : la somme de la ligne
    est alors partielle.

    Fonction PURE : elle ne lit que la liste de tronçons qu'on lui passe.
    """
    non_mesures = _troncons_sans_longueur_par_cote(troncons)
    lignes = {}
    for troncon in troncons or ():
        if not isinstance(troncon, dict):
            continue
        section = _nombre(troncon.get('section_mm2'))
        longueur = _nombre(troncon.get('longueur_m'))
        if section is None or longueur is None:
            continue
        cote = troncon.get('cote')
        clef = (cote, section)
        ligne = lignes.get(clef)
        if ligne is None:
            ligne = lignes[clef] = {
                'section_mm2': section, 'cote': cote, 'longueur_m': 0.0,
                'nb_conducteurs': troncon.get('nb_conducteurs'),
                'repere_des_troncons': [],
            }
        elif ligne['nb_conducteurs'] != troncon.get('nb_conducteurs'):
            ligne['nb_conducteurs'] = None
        ligne['longueur_m'] += longueur
        ligne['repere_des_troncons'].append(troncon.get('id'))

    def _rang(clef):
        cote, section = clef
        ordre = (ORDRE_DES_COTES.index(cote) if cote in ORDRE_DES_COTES
                 else len(ORDRE_DES_COTES))
        return (ordre, section)

    publiees = []
    for clef in sorted(lignes, key=_rang):
        ligne = lignes[clef]
        ligne['longueur_m'] = round(ligne['longueur_m'], 2)
        if non_mesures.get(ligne['cote']):
            ligne['troncons_non_mesures'] = non_mesures[ligne['cote']]
        publiees.append(ligne)
    return publiees


def _troncons_du_document(document, contexte=None):
    """Le NOYAU de calcul : ``{troncons, totaux, omissions}``.

    Il ne connaît ni modèle ni requête — seulement ``layout['electrical']``
    et un ``contexte`` (norme, courants du calepinage) PASSÉS en argument.
    C'est ce qui le rend testable sans base de données.
    """
    cheminements = _cheminements(document)
    if not cheminements:
        return {'troncons': [],
                'totaux': {'dc_chute_pct': None, 'ac_chute_pct': None,
                           'metre_par_section': []},
                'omissions': [_omission_aucun_cheminement()],
                'verdicts': []}

    troncons = []
    omissions = []
    for rang, cheminement in enumerate(cheminements, start=1):
        longueur, motif = _longueur_du_troncon(cheminement, rang)
        publie = _troncon_publie(cheminement, longueur, rang)
        if motif:
            omissions.append(_omission(publie['id'], 'longueur_m', motif))
        champs, omission = _dimensionner_troncon(publie, contexte)
        publie.update(champs)
        if omission is not None:
            omissions.append(omission)
        troncons.append(publie)

    pires = _cumuler_les_chutes(troncons)
    return {
        'troncons': troncons,
        'totaux': {
            'dc_chute_pct': (None if COTE_DC not in pires
                             else round(pires[COTE_DC], 3)),
            'ac_chute_pct': (None if COTE_AC not in pires
                             else round(pires[COTE_AC], 3)),
            'metre_par_section': _metre_par_section(troncons),
        },
        'omissions': omissions,
        'verdicts': _verdicts_des_cumuls(troncons, pires,
                                         (contexte or {}).get('norme')),
    }


# ═══════════════════════════════════════════════════════════════════════════
# CALX228 — LE RATTACHEMENT DES CHAÎNES ET DES BRANCHES AUX TRONÇONS
# ═══════════════════════════════════════════════════════════════════════════
#
# Sans ce rattachement, TOUS les tronçons d'un côté prennent le courant DU
# CÔTÉ : un tronçon amont qui porte l'Isc cumulé de trois chaînes est
# dimensionné comme le tronçon terminal qui n'en porte qu'une. C'est
# exactement ce que CALX225 annonçait en écrivant
# ``contexte['courants'][<id>]`` sans que personne ne le remplisse.
#
# DEUX FAÇONS DE RATTACHER, dans cet ordre, et AUCUNE devinette :
#   1. le cheminement le DÉCLARE — ``chaines: ["CH1", "CH2"]`` (côté DC) ou
#      ``branche: "BR2"`` (côté AC, régime micro-onduleurs). Le schéma
#      ``cheminementElectrique`` est ``additionalProperties: true`` : ces deux
#      clés lui sont admises sans qu'il change ;
#   2. l'extrémité AMONT (``de``) est un PAN de la conception — le tronçon
#      porte alors les chaînes de ce pan.
#
# Aucune des deux ⇒ AUCUNE entrée, et le tronçon retombe sur le courant du
# côté exactement comme aujourd'hui. Un repère déclaré qui ne désigne aucune
# chaîne calculée ne crée pas d'entrée non plus : on ne fabrique pas un
# courant pour une chaîne qui n'existe pas.


def _chaines_par_pan(conception):
    """``{label de pan: [chaînes]}`` — l'ordre de la conception, conservé."""
    groupes = {}
    for chaine in conception.chaines:
        groupes.setdefault(str(chaine.pan), []).append(chaine)
    return groupes


def _chaines_du_cheminement(cheminement, conception, par_pan):
    """Les chaînes que CE tronçon transporte — ``()`` si rien ne les rattache."""
    declarees = cheminement.get('chaines')
    if isinstance(declarees, (list, tuple)) and declarees:
        voulus = {str(repere) for repere in declarees}
        return tuple(chaine for chaine in conception.chaines
                     if str(chaine.repere) in voulus)
    return tuple(par_pan.get(str(cheminement.get('de') or ''), ()))


def _courant_dc_des_chaines(chaines, coefficient_isc, calibre_fusible_a):
    """Le courant DC d'un tronçon qui porte CES chaînes.

    ``calibre_in_a`` n'est publié que pour un tronçon à UNE chaîne : le
    fusible de chaîne protège une chaîne, et l'opposer à un tronçon qui en
    cumule trois serait une vérification ``Ib ≤ In ≤ Iz`` fausse.
    """
    return {
        'ib_a': sum(chaine.isc_a for chaine in chaines) * coefficient_isc,
        'i_service_a': sum((chaine.imp_a or chaine.isc_a)
                           for chaine in chaines),
        'tension_v': min(chaine.vmp_stc_v for chaine in chaines),
        'calibre_in_a': (calibre_fusible_a if len(chaines) == 1 else None),
    }


def _courant_ac_de_la_branche(branche, entree):
    """Le courant AC d'un tronçon rattaché à UNE branche de micro-onduleurs.

    ``i_branche_a`` non publié (la fiche se tait sur le courant unitaire) ⇒
    aucune entrée : le tronçon retombe sur le courant du côté, et l'omission
    de la branche est déjà nommée par CALX209.
    """
    courant = _nombre(branche.get('i_branche_a'))
    if courant is None or courant <= 0:
        return None
    return {
        'ib_a': courant,
        'tension_v': entree.tension_reseau_v,
        'phases': int(entree.phases or 1),
        'calibre_in_a': _nombre(branche.get('calibre_a')),
    }


def _courants_par_troncon(conception, cheminements, coefficient_isc,
                          calibre_fusible_a, branches_ac):
    """``{id de tronçon: spec}`` — le rattachement de CALX228."""
    courants = {}
    if not cheminements:
        return courants
    par_pan = _chaines_par_pan(conception)
    par_branche = {str(branche.get('repere')): branche
                   for branche in branches_ac or ()
                   if isinstance(branche, dict) and branche.get('repere')}
    for rang, cheminement in enumerate(cheminements, start=1):
        nom = _repere(cheminement, rang)
        cote = cheminement.get('cote')
        if cote == COTE_AC:
            declaree = str(cheminement.get('branche') or '') or None
            for clef in (declaree, str(cheminement.get('de') or ''),
                         str(cheminement.get('vers') or '')):
                branche = par_branche.get(clef) if clef else None
                if branche is not None:
                    spec = _courant_ac_de_la_branche(branche,
                                                     conception.entree)
                    if spec is not None:
                        courants[nom] = spec
                    break
            continue
        if cote != COTE_DC or coefficient_isc is None:
            continue
        chaines = _chaines_du_cheminement(cheminement, conception, par_pan)
        if chaines:
            courants[nom] = _courant_dc_des_chaines(chaines, coefficient_isc,
                                                    calibre_fusible_a)
    return courants


def _contexte_electrique(conception, norme, cheminements=(), branches_ac=()):
    """Le contexte de dimensionnement LU sur la conception, jamais inventé.

    Côté DC le courant d'échauffement est celui du noyau (le coefficient
    d'Isc vient de la norme, pas d'ici) et le courant de service est l'Imp
    réellement transporté ; côté AC ce sont le courant d'emploi et le calibre
    que ``concevoir_protections`` a retenus. Conception muette ⇒ aucun
    courant, et ``manque`` dit POURQUOI.

    CALX228 — ``courants`` porte le rattachement PAR TRONÇON (cf. le bandeau
    ci-dessus) ; les deux entrées de CÔTÉ restent le repli.
    """
    from core.electrique.protections import concevoir_protections

    from .chaines import evaluer_onduleurs

    contexte = {'norme': norme, 'dc': None, 'ac': None, 'courants': {}}
    if conception is None or conception.entree is None \
            or conception.resultat is None or not conception.chaines:
        contexte['manque'] = (
            "aucune chaîne n'est calculée pour ce calepinage : il n'y a pas "
            "de courant à faire passer dans un tronçon")
        return contexte
    if conception.fiche_incomplete:
        contexte['manque'] = (
            "fiche produit incomplète — %s"
            % ', '.join(conception.manquantes))
        return contexte

    entree = conception.entree
    protections = concevoir_protections(entree, conception.resultat,
                                        evaluer_onduleurs(conception))
    # Modules mixtes (ACAL885) : un tronçon DC non rattaché peut porter la
    # chaîne de N'IMPORTE quel pan — le module posé au plus fort Isc fait foi.
    module = max((spec for _pan, spec in getattr(
        conception, 'modules_par_pan', ()) or ()),
        key=lambda spec: spec.isc_a, default=entree.module)
    coefficient_isc, _reference = _coefficient(norme, CLE_COEFF_ISC)
    if coefficient_isc is not None:
        contexte[COTE_DC] = {
            'ib_a': module.isc_a * coefficient_isc,
            'i_service_a': module.imp_a or module.isc_a,
            'tension_v': min(c.vmp_stc_v for c in conception.chaines),
            'calibre_in_a': protections.calibre_fusible_a,
        }
    courant_ac = _nombre(protections.courant_ac_ib_a)
    if courant_ac and courant_ac > 0:
        contexte[COTE_AC] = {
            'ib_a': courant_ac,
            'tension_v': entree.tension_reseau_v,
            'phases': int(entree.phases or 1),
            'calibre_in_a': protections.calibre_ac_a,
        }
    contexte['courants'] = _courants_par_troncon(
        conception, cheminements, coefficient_isc,
        protections.calibre_fusible_a, branches_ac)
    return contexte


def _branches_micro_du_champ(conception, materiel):
    """Les branches AC de micro-onduleurs de CETTE conception, ou ``()``.

    Lecture SEULE, et par le service qui les publie déjà (CALX209) : deux
    façons de découper un champ en branches, ce serait deux courants
    possibles pour le même tronçon.
    """
    from .micro_onduleurs import branches_du_champ, est_micro_onduleur

    specs = (materiel or {}).get('optimiseur')
    if conception is None or conception.fiche_incomplete \
            or not est_micro_onduleur(specs) or (
                conception.resultat is None
                and not getattr(conception, 'micro_seul', False)):
        return ()
    bloc = branches_du_champ(
        conception, specs,
        designation=(materiel.get('designations') or {}).get('optimiseur', ''))
    return tuple(bloc['branches']) if bloc['applique'] else ()


def troncons_de_la_conception(conception, document, norme, branches_ac=()):
    """CALX224-226 — le métré et la chute d'une conception DÉJÀ calculée.

    C'est la porte que le RÉSULTAT emprunte (``resultat['troncons']``,
    CALX228) : le calepinage a déjà concevu son champ et résolu sa norme, les
    recalculer ici en produirait une seconde — et rien ne garantirait qu'elle
    décrive le même toit (une évaluation à chaud passe son propre document).

    ``branches_ac`` (CALX209) — les branches de micro-onduleurs, pour que le
    rattachement de CALX228 sache quel départ traverse quel tronçon.

    Aucune écriture, aucun effet de bord.
    """
    return _troncons_du_document(
        document,
        _contexte_electrique(conception, norme, _cheminements(document),
                             branches_ac))


def norme_des_troncons(parametres, norme=None):
    """ACAL635/636 — LA norme que les tronçons lisent, pour TOUS les appelants.

    Le verdict de ``norme_applicable`` (``norme`` s'il est déjà calculé sur ces
    mêmes ``parametres``), complété des coefficients publiés et du câblage
    société (ρ à chaud, facteur de regroupement). ``GET troncons/``, le
    résultat du calepinage et le schéma électrique passent par ICI : une même
    conception ne reçoit jamais 6 mm² d'un côté et 10 mm² de l'autre. Lecture
    pure des réglages déjà lus — aucune requête.
    """
    from .norme import coefficients_publies, norme_applicable

    if norme is None:
        norme = norme_applicable(parametres)
    if not norme.get('applicable'):
        return norme
    # ACAL313 — les coefficients de section/chute sont LUS sur LA fonction du
    # registre (saisi société avec référence > noyau) : aucune constante de
    # norme recopiée ici.
    coefficients, _refus = coefficients_publies(
        (parametres or {}).get('norme_electrique') or {})
    return dict(norme, coefficients=coefficients,
                cablage=_cablage_societe(parametres))


#: M3 — les deux liaisons de l'entrée électrique (``dc_m`` / ``ac_m``, onglet
#: « Saisies ») : côté, clé de l'entrée, repère publié, ce qu'elles relient.
LIAISONS_SAISIES = (
    (COTE_DC, 'dc_m', 'liaison DC', 'panneaux → onduleur'),
    (COTE_AC, 'ac_m', 'liaison AC', 'onduleur → tableau'),
)


#: P102-03 — l'``id`` d'une case de l'onglet « Saisies électriques » (``SaisiesElectriques.jsx::idChamp``).
PREFIXE_CASE_LONGUEUR = 'acal153-champ-'
#: La case du DÉTAIL des liaisons qui fait la longueur d'un côté quand ce n'est pas ``dc_m`` / ``ac_m``.
CASE_DU_DETAIL = {COTE_DC: 'coffret_vers_onduleur_m', COTE_AC: 'onduleur_vers_tgbt_m'}


def _case_de_longueur(cle):
    return {'etape': 'electrique', 'onglet': 'saisies-electriques', 'champ': PREFIXE_CASE_LONGUEUR + cle}


def cible_de_l_omission(omission, conception=None, materiel=None):
    """P102-03 — la case de longueur qui LÈVE cette omission, ou ``None`` (elle se règle sur le tracé).

    Une liaison saisie nomme sa case ; rien de tracé ni de saisi : la première des deux, sauf en régime
    micro-onduleurs où ces longueurs ne comptent pas (:func:`_document_aux_longueurs_saisies`)."""
    for _cote, cle, repere, _relie in LIAISONS_SAISIES:
        if omission.get('troncon') == repere and omission.get('champ') == 'longueur_m':
            return _case_de_longueur(cle)
    if omission.get('champ') != CHAMP_CHEMINEMENTS or getattr(conception, 'micro_seul', False) \
            or _branches_micro_du_champ(conception, materiel):
        return None
    return _case_de_longueur(LIAISONS_SAISIES[0][1])


def cible_du_verdict(verdict, troncons, conception=None):
    """P102-03 — la case de la longueur SAISIE que ce verdict juge ; ``None`` dès qu'un tronçon du côté est tracé.
    C'est ``dc_m`` / ``ac_m`` si elle porte la longueur jugée, sinon la case du détail des liaisons."""
    saisis = {repere: cle for _cote, cle, repere, _relie in LIAISONS_SAISIES}
    du_cote = [t for t in troncons if t.get('cote') == verdict.get('cote')]
    if len(du_cote) != 1 or du_cote[0].get('id') not in saisis:
        return None
    cle = saisis[du_cote[0]['id']]
    globale = getattr(getattr(conception, 'entree', None), cle, None)
    if globale and round(globale, 1) != round(du_cote[0].get('longueur_m') or 0, 1):
        globale = None
    return _case_de_longueur(cle if globale or conception is None else CASE_DU_DETAIL[verdict['cote']])


def _document_aux_longueurs_saisies(document, conception, branches_ac=(), cheminement=None):
    """``(document, omissions)`` — sans AUCUN tracé, les longueurs saisies font les tronçons.

    Lot 73 (D4) — LA longueur que la simulation compte, à la même priorité : le
    tracé, sinon le ``cheminement`` saisi, sinon ``dc_m`` / ``ac_m`` de
    ``conception.entree`` (``cables.longueur_ou_saisie``). Les deux formulaires
    remplis avec deux longueurs différentes : l'écart est NOMMÉ, jamais tranché
    en silence. Chaque tronçon est d'origine ``saisie``, sans
    rattachement, donc au courant de son côté (celui de ``W1`` / ``W2``). La
    liaison non saisie est NOMMÉE. Un tracé garde la priorité ; en régime
    micro-onduleurs la liaison unique n'existe pas : rien ne change.
    Le document reçu n'est jamais modifié.
    """
    from core.electrique.types import fr

    from .cables import longueur_ac, longueur_dc, longueur_ou_saisie

    entree = getattr(conception, 'entree', None)
    if branches_ac or entree is None or getattr(conception, 'micro_seul', False):
        return document, []
    trace = bool(_cheminements(document))
    traces, manques, ecarts = [], [], []
    for cote, cle, repere, relie in LIAISONS_SAISIES:
        detaillee = (longueur_dc(document, cheminement) if cote == COTE_DC else longueur_ac(cheminement))[0]
        globale = longueur_ou_saisie(None, (), entree, cle)[0]
        retenue = detaillee or globale
        if detaillee and globale and round(detaillee.valeur_m, 1) != round(globale.valeur_m, 1):
            ecarts.append(_omission(
                repere, 'longueur_m',
                "la %s (%s) a deux longueurs saisies : %s m dans le détail des liaisons et %s m dans « Longueur "
                "de liaison %s ».%s Gardez une seule longueur : corrigez ou videz l'une des deux." % (
                    repere, relie, fr(detaillee.valeur_m, 1), fr(globale.valeur_m, 1), cote.upper(),
                    '' if trace else ' Le calcul prend la première.')))
        longueur = retenue.valeur_m if retenue else 0
        if longueur > 0:
            traces.append({'id': repere, 'cote': cote, 'longueurSaisieM': longueur, 'points': []})
        else:
            manques.append(_omission(
                repere, 'longueur_m',
                "la longueur de la %s (%s) n'est ni tracée ni saisie : saisissez-la en mètres, ou "
                "tracez-la dans l'atelier — sa chute de tension n'est pas calculée." % (repere, relie)))
    if trace:
        return document, ecarts
    if not traces:
        return document, []
    electrique = (document or {}).get('electrical')
    electrique = dict(electrique) if isinstance(electrique, dict) else {}
    return dict(document or {}, electrical=dict(electrique, cheminements=traces)), manques + ecarts


def _jour_de_la_lecture(calepinage, porteur, document, donnees, materiel, reglages):
    """Lot 73 (D4) — la date qui commande les longueurs de CETTE lecture, la MÊME que les câbles de
    ``GET resultat/`` : celle de la simulation rangée ENCORE servie (``jour_du_calcul_servi``). Sans résultat
    rangé, ou périmé : ``None``, la règle d'un calcul d'aujourd'hui.
    ``porteur`` porte le résultat jugé : le calepinage, ou la VARIANTE dont ``document`` est le dessin."""
    from .cables import jour_du_calcul_servi
    from .electrique import CLE_SIMULATION, _simulation_servie
    from .simulation import empreinte_simulation

    stocke = getattr(porteur, 'resultat', None)
    if not (isinstance(stocke, dict) and stocke.get(CLE_SIMULATION)):
        return None
    empreinte = empreinte_simulation(
        calepinage, document=document, donnees=donnees, materiel=materiel, reglages=reglages)
    blocs, perimee, _, calcule_le = _simulation_servie(porteur, empreinte)
    return jour_du_calcul_servi(porteur, perimee and not blocs['production'], calcule_le)


def _manques_avant_la_coupure(conception, document, cheminement, norme, jour, manques):
    """P102-03 — les longueurs saisies ne comptent pas ENCORE pour cette lecture : c'est DIT, avec la longueur saisie
    et celle qui est utilisée (la phrase de ``cables._saisies_non_comptees``, lue sur le calcul des câbles de la même
    date). ``[]`` quand toutes comptent ou qu'aucune n'est saisie : l'omission d'avant suffit."""
    from .cables import cables_du_calepinage

    dites = cables_du_calepinage(conception, cheminement=cheminement, norme=norme, layout=document, jour=jour)[
        'longueurs'].get('saisies_non_comptees') or ()
    if not dites:
        return []
    nommees = {ligne['liaison'] for ligne in dites}
    return [_omission(ligne['liaison'], 'longueur_m', ligne['phrase']) for ligne in dites] + [
        manque for manque in manques if manque['troncon'] not in nommees]


def noyau_des_longueurs_servies(calepinage, lecture, norme):
    """P95-13 — le ``noyau`` des câbles que ``GET resultat/`` montre, pour les planches (SVG, DXF, document).

    Le schéma lisait la longueur de la conception (``dc_m``) quand l'écran la disait non tracée : 56 m sur la
    planche, « non tracé » à l'écran. Il part donc du MÊME calcul (``cables_du_calepinage``, même date).
    ``lecture`` : le 4-uplet de ``conception_du_calepinage``. ``None`` : rien à dimensionner."""
    from .cables import cables_du_calepinage
    from .electrique import parametres_societe

    conception, materiel, donnees, document = lecture
    if not getattr(conception, 'chaines', None):
        return None
    jour = _jour_de_la_lecture(
        calepinage, calepinage, document, donnees, materiel, parametres_societe(calepinage))
    return cables_du_calepinage(
        conception, cheminement=(donnees or {}).get('cheminement'), norme=norme, layout=document, jour=jour,
        branches_ac=_branches_micro_du_champ(conception, materiel) or None)['noyau']


def troncons_du_calepinage(calepinage, *, layout=None, longueurs_saisies=False, porteur_simulation=None):
    """CALX224-226 — le métré et la chute, tronçon par tronçon, de CE
    calepinage.

    Enveloppe MINCE : elle lit le document enregistré
    (``Calepinage.roof_layout``), la norme applicable et la conception
    électrique (toutes trois en LECTURE SEULE), puis passe la main à
    ``troncons_de_la_conception``. Aucune écriture, aucun effet de bord.

    ``layout`` (ACAL172, lot 2 critique #16) : les tronçons d'une AUTRE
    conception du même calepinage (le ``roof_layout`` d'une variante) —
    jamais ceux du document enregistré mêlés au verdict de la variante.

    ``longueurs_saisies`` (M3, D4) : sans tracé, les longueurs saisies comptent comme
    deux tronçons saisis. Demandé par ce qui JUGE ou AFFICHE la chute (« Prêt à
    envoyer ? », verdict, onglet des câbles) ; jamais par le métré ni par le
    raccordement, qui ne lisent que les tronçons du plan. Même demandées, elles suivent
    la date du résultat rangé (:func:`_jour_de_la_lecture`) ; pas encore comptées, elles sont
    NOMMÉES (:func:`_manques_avant_la_coupure`).

    ``porteur_simulation`` : la VARIANTE dont ``layout`` est le dessin — c'est la
    date de SON résultat qui compte (comme ``resultat_calepinage``). Sans
    ``layout``, c'est le calepinage qui est jugé.
    """
    from .electrique import conception_du_calepinage, parametres_societe
    from .equipements import longueurs_saisies_ouvertes

    reglages = parametres_societe(calepinage)
    norme = norme_des_troncons(reglages)
    conception, materiel, donnees, document = conception_du_calepinage(
        calepinage, layout=layout)
    branches = _branches_micro_du_champ(conception, materiel)
    manques = []
    if longueurs_saisies:
        complete, manques = _document_aux_longueurs_saisies(
            document, conception, branches, (donnees or {}).get('cheminement'))
        # La date n'est lue que si les saisies changeraient quelque chose.
        porteur = calepinage if layout is None or porteur_simulation is None else porteur_simulation
        if complete is not document or manques:
            jour = _jour_de_la_lecture(calepinage, porteur, document, donnees, materiel, reglages)
            if not longueurs_saisies_ouvertes(jour):
                complete, manques = document, _manques_avant_la_coupure(
                    conception, document, (donnees or {}).get('cheminement'), norme, jour, manques)
        document = complete
    paquet = troncons_de_la_conception(conception, document, norme, branches)
    if not manques:
        return paquet
    # Une seule omission par cause : la liaison nommée remplace « aucun cheminement tracé ».
    return dict(paquet, omissions=[
        *(o for o in paquet['omissions'] if o['champ'] != CHAMP_CHEMINEMENTS), *manques])
