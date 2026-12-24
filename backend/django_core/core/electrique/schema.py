# -*- coding: utf-8 -*-
"""PV39 — SCHÉMA UNIFILAIRE v2 : la chaîne canonique, dessinée depuis le calcul.

Le brouillon de première génération
(``apps/ventes/single_line_diagram.py``) dessinait cinq blocs FIXES — Panneaux →
Strings → Onduleur → Comptage → ONEE — décidés à partir d'un dict d'étiquettes.
Il ne pouvait donc pas mentir sur les protections : il n'en parlait pas. Cette
version-ci dessine la chaîne CANONIQUE d'un dossier de raccordement :

    Panneaux (N × M) → [fusibles gPV] → coffret DC → [parafoudre DC] →
    sectionneur DC → onduleur (une amorce par entrée MPPT) → [branche batterie]
    → disjoncteur AC → parafoudre AC → [DDR type A] → compteur de production →
    TGBT → compteur ONEE / injection

Les blocs entre crochets n'apparaissent QUE si la règle correspondante les a
retenus (PV35) : un schéma qui montre un parafoudre absent du bordereau est un
schéma qu'un bureau de contrôle prend en défaut. Le tableau d'équipements dessiné
à côté est généré depuis les MÊMES listes ``protections[]`` / ``cables[]`` que le
bordereau — un test l'arme (le contenu du tableau EST la liste des protections).

Format A4 paysage par défaut ; au-delà du seuil de largeur (chaîne trop longue
pour trois rangées utiles), bascule en A3 paysage. Le ``viewBox`` est FIXE pour
un format donné : deux schémas du même format se superposent au pixel près.

Aucun prix, aucun montant : uniquement des grandeurs électriques et des repères.
"""

import math
import re
import unicodedata
from dataclasses import dataclass
from html import escape
from types import MappingProxyType

from core.electrique.types import COTE_DC, fr, libelle_entree_mppt

__all__ = [
    "FORMAT_A4_PAYSAGE", "FORMAT_A3_PAYSAGE", "RANGEES_MAX_A4",
    "Bloc", "blocs_du_schema", "lignes_tableau", "rendre_schema",
    # CALX233-235 (crochet de phase 2) — l'API PUBLIQUE du dessin, pour que
    # les services applicatifs cessent d'importer les privés de ce module.
    "GeometrieSchema", "GEOMETRIE", "places_du_schema", "bloc_svg", "MENTION_A_CONFIRMER", "MENTION_DECOUPLAGE",
    "blocs_etage_mt", "PALETTE_CHAINES",
]

#: ACAL285 / SCHEL-B1 — la teinte des chaînes et des entrées MPPT : SOURCE
#: UNIQUE, ici dans le noyau depuis le lot 6 (le document « schéma électrique »
#: du noyau colore ses chaînes avec elle ; ``apps/calepinage/services/
#: chaines.py`` l'importe). Les quatre premières sont celles de la capture du
#: fondateur : bleu, orange, vert, magenta.
PALETTE_CHAINES = (
    'rgb(36, 130, 214)',   # bleu
    'rgb(232, 125, 33)',   # orange
    'rgb(46, 163, 89)',    # vert
    'rgb(184, 64, 158)',   # magenta
    'rgb(0, 153, 158)',    # sarcelle
    'rgb(212, 61, 71)',    # rouge
    'rgb(115, 102, 199)',  # violet
    'rgb(153, 133, 26)',   # ocre
    'rgb(24, 45, 122)',    # bleu nuit
    'rgb(128, 22, 56)',    # bordeaux
    'rgb(128, 76, 38)',    # brun
    'rgb(112, 168, 0)',    # vert anis
)

#: Formats de planche, en pixels CSS à 96 ppp (A4 paysage 297 × 210 mm,
#: A3 paysage 420 × 297 mm). Le viewBox est fixe pour un format donné.
FORMAT_A4_PAYSAGE = (1122.0, 794.0)
FORMAT_A3_PAYSAGE = (1587.0, 1122.0)

#: Au-delà de ce nombre de rangées à la largeur utile A4, la planche passe en A3.
#: Trois rangées de quatre organes couvrent la chaîne canonique complète (champ →
#: compteur ONEE, batterie comprise) : une installation courante reste donc en A4,
#: et seul un dossier à chaîne longue (plusieurs onduleurs, organes additionnels)
#: réclame l'A3. Convention de mise en page, pas un seuil électrique.
RANGEES_MAX_A4 = 3

#: Convention de mise en page de la planche (px CSS à 96 ppp) pour tout ce bloc,
#: jusqu'à la prochaine ligne vide : géométrie de dessin, aucun seuil électrique.
_MARGE = 28.0
_BLOC_L = 132.0
_BLOC_H = 68.0
#: Longueur de texte qui TIENT dans une boîte de 132 px à la taille du détail (9) :
#: ~4,5 px par caractère. Le SVG ne coupe pas un texte trop long, il le laisse
#: déborder sur le voisin. Le TITRE (12 gras, ~7 px par capitale ou chiffre) se
#: coupe à la largeur, pas au nombre de caractères : voir ``_lignes_titre``.
#: ``_CARACTERES_TITRE`` n'est plus que la borne de lecture des tests et des
#: libellés saisis (``services/sld.py``).
_CARACTERES_TITRE = 22
_CARACTERES_SOUS_TITRE = 28
#: Lignes de détail au plus dans la mise en page d'avant P102-12
#: (``rendre_schema(textes_entiers=False)``).
_LIGNES_SOUS_TITRE = 2
_ECART = 34.0
_PAS = _BLOC_L + _ECART
_RANGEE_H = 116.0
#: Géométrie de la pointe de flèche (cf. ``_pointe``) et DÉGAGEMENT qu'elle
#: réclame devant elle : sa hauteur, PLUS autant de trait droit. En dessous, la
#: pointe se confond avec le coin d'équerre ou le trait qui la précède — on ne
#: lit plus une flèche, on lit un trait qui s'arrête. C'est le dégagement que
#: ``_liaison`` s'accorde depuis toujours entre deux rangées, et la référence de
#: tout le dessin : aucune pointe ne doit être émise avec moins.
_POINTE_H = 9.0
_POINTE_L = 5.0
_DEGAGEMENT_POINTE = 2 * _POINTE_H
_BRANCHE_DX = 30.0
#: Hauteur de l'équerre de raccordement d'une branche (sous la gouttière terre).
_BRANCHE_EQUERRE_DY = 26.0
#: Profondeur de la branche sous son porteur — DÉRIVÉE, jamais posée à la main.
#: L'équerre tombe à ``_BLOC_H + _BRANCHE_EQUERRE_DY`` sous le haut du porteur ;
#: il faut ENSUITE ``_DEGAGEMENT_POINTE`` avant la boîte de la branche. La
#: valeur écrite en dur (96) n'en laissait que 2 : l'équerre était tracée DANS
#: la pointe de 9 px, et la flèche onduleur → batterie n'existait plus à l'œil.
_BRANCHE_DY = _BLOC_H + _BRANCHE_EQUERRE_DY + _DEGAGEMENT_POINTE
#: Gouttière entre le bas d'une branche et la rangée suivante.
_ECART_SOUS_BRANCHE = 12.0
#: Rangée agrandie quand une BRANCHE pend sous un organe (parc batterie) : elle
#: loge la branche ENTIÈRE, sinon la rangée suivante se pose sur la batterie.
_RANGEE_H_AVEC_BRANCHE = _BRANCHE_DY + _BLOC_H + _ECART_SOUS_BRANCHE
#: Hauteur de la gouttière où circulent les liaisons de terre, entre le bas d'un
#: bloc et le haut de ce qui suit (branche batterie comprise).
_GOUTTIERE_DY = 14.0
_TABLEAU_L = 340.0
_TRAIT = "#1f3a5f"
_TEXTE_SECONDAIRE = "#555555"
#: Interligne et retrait des étiquettes d'amorce MPPT, posées dans la
#: gouttière AU-DESSUS du bloc onduleur (cf. ``_amorces_mppt``).
_ETIQUETTE_H = 10.0
_ETIQUETTE_DY = 6.0
#: Haut de la zone de dessin : juste sous le titre et le sous-titre de planche
#: — mais l'en-tête ne court que sur ``_LARGEUR_ENTETE`` px depuis la marge
#: gauche, au-delà desquels une étiquette peut remonter jusqu'à la marge.
_PLAFOND_DESSIN = _MARGE + 38.0
_LARGEUR_ENTETE = 380.0

#: Teinte par famille de bloc (tuple de paires : aucune globale mutable).
_TEINTES = (
    ("champ", "#fff7e6"),
    ("fusibles", "#eef6ff"),
    ("coffret_dc", "#eef6ff"),
    ("parafoudre_dc", "#eef6ff"),
    ("sectionneur_dc", "#eef6ff"),
    ("organe_dc", "#eef6ff"),
    ("onduleur", "#e9f7ef"),
    ("batterie", "#fff0f3"),
    ("disjoncteur_ac", "#f3eefb"),
    ("parafoudre_ac", "#f3eefb"),
    ("ddr", "#f3eefb"),
    ("compteur_production", "#f3eefb"),
    ("tgbt", "#f3eefb"),
    # CIQ664 — étage MOYENNE TENSION (site livré en MT seulement).
    ("transformateur_mt", "#fdf6e3"),
    ("cellule_mt", "#fdf6e3"),
    ("decouplage_mt", "#fdf6e3"),
    ("compteur_production_mt", "#f3eefb"),
    ("limiteur_injection", "#fdf6e3"),
    ("reseau", "#fdeeee"),
)

#: Blocs reliés à la barrette de terre unique.
# ── CALX233-235 : LE BANDEAU D'OMISSION, RENDU PAR LE MOTEUR ──────────────
#
# Un gabarit NEUTRE (aucune norme choisie, D1) appose sous la planche une
# ligne qui NOMME ce qui est omis. Le TEXTE est l'affaire de l'applicatif
# (c'est lui qui sait quel réglage manque) ; sa mise en page est celle du
# dessin, donc elle vit ici — l'applicatif n'a plus à connaître la marge du
# moteur pour poser sa ligne au bon endroit.
#
#: Taille et teinte du bandeau : convention de dessin de la planche, en
#: pixels CSS à 96 ppp comme tout ce module — aucune norme ne les fixe.
_BANDEAU_TAILLE = 10.0
_BANDEAU_COULEUR = "#9a3412"
#: ACAL1713 — interligne du bandeau replié (px).
_PAS_BANDEAU = _BANDEAU_TAILLE + 3.0

_A_LA_TERRE = ("champ", "onduleur", "tgbt")

#: Organes dessinés EN BRANCHE (hors chaîne série) et l'organe qui les porte.
_EN_BRANCHE = ("batterie",)
_ANCRE_DE_BRANCHE = "onduleur"


@dataclass(frozen=True)
class Bloc:
    """Un bloc du schéma : sa clef stable, son titre, sa ligne de détail.

    ``repere`` (L-1V, 24/08/2026) — le REPÈRE de l'organe du dossier que ce bloc
    dessine (« QDC1 », « DDR1 »), vide pour un bloc de TOPOLOGIE qui ne
    correspond à aucun organe de protection (le champ PV, le coffret de chaînes,
    l'onduleur, le TGBT, le compteur ONEE). Il est émis dans le SVG en
    ``data-repere`` : c'est ce qui permet à un test de comparer, repère par
    repère, ce que le SCHÉMA montre et ce que la FICHE liste — les deux
    surfaces se contredisaient sans que rien ne le voie.
    """

    clef: str
    titre: str
    sous_titre: str = ""
    repere: str = ""


def _esc(texte):
    return escape(str(texte if texte is not None else ""), quote=True)


def _famille(clef):
    """La FAMILLE d'un bloc — « onduleur#3 » appartient à « onduleur ».

    CALX238 replie les branches d'onduleur identiques ; les groupes qui
    restent distincts occupent des clefs suffixées, pour que ``positions``
    puisse encore en recaler UN seul. Tout ce qui se décide par famille (la
    teinte, la mise à la terre) doit donc lire la famille, pas la clef.
    """
    return clef.split("#", 1)[0]


def _teinte(clef):
    famille = _famille(clef)
    for nom, couleur in _TEINTES:
        if nom == famille:
            return couleur
    return "#ffffff"


def _protection(resultat, repere):
    for protection in resultat.protections:
        if protection.repere == repere:
            return protection
    return None


# ─────────────────────────────────────────────────────── chaîne canonique
def blocs_du_schema(entree, resultat, standard=False, branches_onduleur=None):
    """La chaîne canonique, RÉDUITE aux organes réellement retenus.

    ``branches_onduleur`` (CALX238) — les branches d'onduleur de
    l'installation, chacune décrite par
    ``{modele, nb_chaines, longueurs: [...], organes: [...]}``. Les branches
    STRICTEMENT identiques (les quatre composantes égales) sont repliées sous
    UN bloc portant « typique de N » ; deux branches qui diffèrent d'un seul
    organe restent DEUX blocs. Absente — ou réduite à une seule branche — la
    planche est celle d'aujourd'hui, octet pour octet.

    ``standard`` (L-NIV, fondateur 24/08/2026) — au niveau de partage
    « standard », la planche montre la TOPOLOGIE : désignations, quantités et
    repères, JAMAIS un calibre ni une section. La règle valait déjà pour la
    liste « Dans votre installation » et pour le tableau de nomenclature, mais
    les sous-titres des blocs, eux, continuaient d'imprimer « 32 A / 230 V » :
    le même lien montrait le calibre d'un côté et le cachait de l'autre. Ici,
    ce sont les MÊMES blocs, aux mêmes places — seul le sous-titre de calibre
    disparaît.
    """
    blocs = []
    chaines = resultat.chaines
    nb_chaines = len(chaines)
    longueurs = sorted({c.nb_modules for c in chaines})
    if nb_chaines:
        detail = ("%d × %d modules" % (nb_chaines, longueurs[0])
                  if len(longueurs) == 1
                  else "%d chaînes de %s modules"
                       % (nb_chaines, " / ".join(str(v) for v in longueurs)))
    else:
        detail = "aucune chaîne"
    blocs.append(Bloc("champ", entree.module.designation or "Champ PV",
                      "%d modules · %s Wc · %s"
                      % (entree.nb_modules, fr(entree.module.pmax_wc, 0),
                         detail)))

    fusible = _protection(resultat, "F1")
    if fusible is not None:
        blocs.append(Bloc("fusibles", "Fusibles gPV",
                          "%d u" % fusible.quantite if standard
                          else "%d × %s" % (fusible.quantite, fusible.calibre),
                          repere=fusible.repere))
    if nb_chaines:
        # PAS de repère : le coffret de chaînes est un nœud de TOPOLOGIE, pas un
        # organe du bordereau. Son sous-titre est dérivé du champ ``chaines`` de
        # l'étude — donc justifiable par l'artefact, comme tout le reste de la
        # planche (l'enveloppe FACTURÉE, elle, est l'organe ARM1 « Coffret de
        # protection AC/DC », qui figure au tableau de nomenclature).
        blocs.append(Bloc("coffret_dc", "Coffret DC",
                          "%d chaîne(s) raccordée(s)" % nb_chaines))
    parafoudre_dc = _protection(resultat, "PDC1")
    if parafoudre_dc is not None:
        blocs.append(Bloc("parafoudre_dc", "Parafoudre DC Type 2",
                          "" if standard else parafoudre_dc.calibre,
                          repere=parafoudre_dc.repere))
    sectionneur = _protection(resultat, "QDC1")
    if sectionneur is not None:
        blocs.append(Bloc("sectionneur_dc", "Sectionneur DC",
                          "" if standard else sectionneur.calibre,
                          repere=sectionneur.repere))
    blocs.extend(_blocs_organes_dc(resultat, standard))

    onduleur = entree.onduleur
    detail_onduleur = [
        "%s kW" % fr(onduleur.ac_kw, 1),
        "triphasé" if int(entree.phases or 1) == 3 else "monophasé",
        "%d entrée(s) MPPT" % max(1, onduleur.n_mppt),
    ]
    if onduleur.rendement_euro_pct:
        # Publié SEULEMENT quand une fiche le donne (cf. SpecOnduleur).
        detail_onduleur.append("η %s %%"
                               % fr(onduleur.rendement_euro_pct, 1))
    blocs.extend(_blocs_onduleur(onduleur, " · ".join(detail_onduleur),
                                 branches_onduleur))
    if entree.batterie:
        blocs.append(Bloc("batterie",
                          entree.batterie_designation or "Batterie",
                          _detail_batterie(entree)))

    disjoncteur = _protection(resultat, "QAC1")
    if disjoncteur is not None:
        blocs.append(Bloc("disjoncteur_ac", "Disjoncteur AC",
                          "" if standard else disjoncteur.calibre,
                          repere=disjoncteur.repere))
    parafoudre_ac = _protection(resultat, "PAC1")
    if parafoudre_ac is not None:
        blocs.append(Bloc("parafoudre_ac", "Parafoudre AC Type 2",
                          "" if standard else parafoudre_ac.calibre,
                          repere=parafoudre_ac.repere))
    ddr = _protection(resultat, "DDR1")
    if ddr is not None:
        blocs.append(Bloc("ddr", "Différentiel type A",
                          "" if standard else ddr.calibre,
                          repere=ddr.repere))

    if disjoncteur is not None:
        blocs.append(Bloc("compteur_production", "Compteur de production",
                          "énergie produite"))
        blocs.append(Bloc("tgbt", "TGBT",
                          _conducteurs_texte(entree)))
        etage_mt = getattr(entree, "etage_mt", None)
        if etage_mt is not None:
            blocs.extend(blocs_etage_mt(etage_mt, standard))
        blocs.append(Bloc("reseau", "Compteur ONEE",
                          "injection / soutirage"))
    return tuple(blocs)


#: Les organes côté continu que la chaîne canonique dessine déjà (repères du
#: noyau, ``core/electrique/protections.py``).
_REPERES_DC_CANONIQUES = ("F1", "PDC1", "QDC1")


def organes_dc_hors_chaine(resultat):
    """ACAL1551 — les protections côté CONTINU retenues que la chaîne
    canonique ne dessine pas (une décision société du calepinage : la coupure
    d'urgence DC exigée par le dossier). Dessinées APRÈS le sectionneur, avant
    l'onduleur ; l'applicatif lit la même liste pour ne plus les dire « non
    dessinées »."""
    return tuple(p for p in getattr(resultat, "protections", ()) or ()
                 if getattr(p, "cote", "") == COTE_DC
                 and p.repere not in _REPERES_DC_CANONIQUES)


def _blocs_organes_dc(resultat, standard):
    """Un bloc ``organe_dc`` (``organe_dc#2``…) par organe de
    :func:`organes_dc_hors_chaine` : titre = sa désignation, sous-titre = son
    calibre, sinon la provenance écrite par la décision (« décision
    société »)."""
    blocs = []
    for rang, protection in enumerate(organes_dc_hors_chaine(resultat), 1):
        provenance = (protection.regle_source or "").split(" — ", 1)[0]
        detail = ("" if standard else protection.calibre) or provenance
        blocs.append(Bloc("organe_dc" if rang == 1 else "organe_dc#%d" % rang,
                          protection.designation or protection.repere, detail,
                          repere=protection.repere))
    return blocs


#: CIQ664 — la mention posée EN TÊTE du sous-titre de chaque bloc MT : aucune
#: règle sourcée ne les fixe, donc le schéma le DIT. En tête, parce que la boîte
#: coupe la fin d'un texte trop long et que c'est ce que le lecteur ne doit pas
#: perdre.
MENTION_A_CONFIRMER = "à confirmer"
#: CIQ664 — la protection de découplage n'a pas de réglage à nous : c'est
#: l'étude du distributeur qui les fixe.
MENTION_DECOUPLAGE = "réglages fixés par l'étude du distributeur"


def _detail_transformateurs(transformateurs, standard):
    """« 1 × 400 kVA » — ce qui a été RELEVÉ, sinon rien d'inventé.

    ``standard`` : le niveau de partage « standard » montre la topologie, pas
    les puissances — seulement le nombre d'unités."""
    valides = [t for t in transformateurs if int(t.nb or 0) > 0]
    if not valides:
        return ""
    if standard:
        total = sum(int(t.nb) for t in valides)
        return "%d u" % total
    if len(valides) > 2:
        return "%d transformateurs" % sum(int(t.nb) for t in valides)
    texte = " + ".join("%d × %s kVA" % (int(t.nb), fr(t.kva, 0))
                       for t in valides)
    rapports = {t.rapport for t in valides if t.rapport}
    if len(rapports) == 1 and len(valides) == 1:
        texte += " · %s" % next(iter(rapports))
    return texte


def blocs_etage_mt(etage, standard=False):
    """CIQ664 — les blocs de l'étage MOYENNE TENSION : transformateur, cellule,
    protection de découplage, [compteur de production MT], [limiteur
    d'injection].

    Chacun est « à confirmer » (aucune règle sourcée) ; la protection de
    découplage dit que ses réglages relèvent de l'étude du distributeur ; le
    limiteur n'est dessiné QUE si la sortie du moteur C&I indique une injection
    limitée. Aucune valeur électrique n'est inventée."""
    def avec_mention(detail):
        # « à confirmer » sur la 1re ligne, le fait relevé sur la 2e.
        return ("%s\n%s" % (MENTION_A_CONFIRMER, detail) if detail
                else MENTION_A_CONFIRMER)

    blocs = [
        Bloc("transformateur_mt", "Transformateur MT/BT",
             avec_mention(_detail_transformateurs(
                 etage.transformateurs or (), standard))),
        Bloc("cellule_mt", "Cellule MT",
             avec_mention("" if standard else (etage.cellule or "").strip())),
        Bloc("decouplage_mt", "Protection découplage",
             # La phrase entière sur deux lignes de la boîte (28 + 27 car.).
             "%s · réglages fixés\npar l'étude du distributeur"
             % MENTION_A_CONFIRMER),
    ]
    if etage.compteur_production:
        blocs.append(Bloc("compteur_production_mt", "Compteur production MT",
                          MENTION_A_CONFIRMER))
    if etage.injection_limitee:
        blocs.append(Bloc("limiteur_injection", "Limiteur d'injection",
                          MENTION_A_CONFIRMER))
    return tuple(blocs)


def _signature_de_branche(branche):
    """L'IDENTITÉ d'une branche d'onduleur — quatre composantes, pas une de plus.

    Modèle, nombre de chaînes, longueurs de chaîne, organes. Une SEULE qui
    diffère et les deux branches ne sont plus repliables : c'est exactement la
    règle « deux branches qui diffèrent d'un seul organe ne sont PAS
    repliées ». Les longueurs et les organes sont comparés DANS L'ORDRE
    publié — deux branches dont les organes ne se succèdent pas pareil ne
    dessinent pas le même sous-ensemble.
    """
    branche = branche or {}
    return (
        str(branche.get("modele") or ""),
        int(branche.get("nb_chaines") or 0),
        tuple(str(valeur) for valeur in (branche.get("longueurs") or ())),
        tuple(str(valeur) for valeur in (branche.get("organes") or ())),
    )


def _groupes_de_branches(branches):
    """``((branche, effectif), …)`` — regroupement par identité STRICTE.

    L'ordre est celui de la PREMIÈRE apparition : la planche garde la
    séquence du dossier, elle ne la retrie pas.
    """
    groupes = []
    rangs = {}
    for branche in branches:
        signature = _signature_de_branche(branche)
        rang = rangs.get(signature)
        if rang is None:
            rangs[signature] = len(groupes)
            groupes.append([branche, 1])
        else:
            groupes[rang][1] += 1
    return tuple((branche, effectif) for branche, effectif in groupes)


def _blocs_onduleur(onduleur, detail, branches_onduleur):
    """Un bloc par GROUPE de branches identiques — « typique de N » (CALX238).

    Sans branches, ou avec une seule, le bloc est RIGOUREUSEMENT celui
    d'avant : même clef, même titre, même sous-titre. C'est ce qui garantit
    qu'un schéma à un seul onduleur ne bouge pas d'un octet.

    « typique de N » est posé EN TÊTE du sous-titre : la boîte ne tient que
    deux lignes et coupe la fin, et c'est précisément l'information qu'un
    lecteur de planche ne doit pas perdre.
    """
    titre_defaut = onduleur.designation or "Onduleur"
    groupes = _groupes_de_branches(branches_onduleur or ())
    if len(groupes) <= 1 and (not groupes or groupes[0][1] <= 1):
        return (Bloc("onduleur", titre_defaut, detail),)
    blocs = []
    for rang, (branche, effectif) in enumerate(groupes):
        clef = "onduleur" if rang == 0 else "onduleur#%d" % (rang + 1)
        sous_titre = (detail if effectif <= 1
                      else "typique de %d · %s" % (effectif, detail))
        blocs.append(Bloc(clef, branche.get("modele") or titre_defaut,
                          sous_titre))
    return tuple(blocs)


def _detail_batterie(entree):
    """« 10,2 kWh · 51,2 V » — ce qu'on SAIT du parc, sinon rien d'inventé."""
    morceaux = []
    if entree.batterie_kwh:
        morceaux.append("%s kWh" % fr(entree.batterie_kwh, 1))
    if entree.batterie_v_nominal:
        morceaux.append("%s V" % fr(entree.batterie_v_nominal, 1))
    return " · ".join(morceaux) if morceaux else "stockage DC"


def _conducteurs_texte(entree):
    """Variante mono / tri : ce sont les CONDUCTEURS qui changent, pas le dessin."""
    if int(entree.phases or 1) == 3:
        return "3P + N + T · 400 V"
    return "P + N + T · 230 V"


# ─────────────────────────────────────────────────── tableau d'équipements
#: « typique de N » posé en tête du sous-titre d'un bloc d'onduleur replié.
_TYPIQUE_DE = re.compile(r"^typique de (\d+)")


def lignes_equipements(entree, blocs):
    """ACAL1713 — les équipements que la planche DESSINE, pour la nomenclature
    d'une planche sans norme (aucune protection retenue) : panneaux,
    onduleur(s), coffret DC, batterie, barrette de terre. ``(désignation,
    quantité)`` ; la
    quantité n'est écrite que quand elle est connue (nombre de modules, nombre
    d'onduleurs repliés), jamais un calibre."""
    lignes = []
    for bloc in blocs:
        famille = _famille(bloc.clef)
        if famille == "champ":
            lignes.append((bloc.titre if entree.module.designation
                           else "Modules %s Wc" % fr(entree.module.pmax_wc, 0),
                           "%d u" % entree.nb_modules))
        elif famille == "onduleur":
            typique = _TYPIQUE_DE.match(bloc.sous_titre or "")
            lignes.append((bloc.titre,
                           "%d u" % (int(typique.group(1)) if typique else 1)))
        elif famille in ("coffret_dc", "batterie"):
            lignes.append((bloc.titre, ""))
    # La planche dessine UNE barrette de terre dès qu'un organe y est relié
    # (cf. :func:`_barrette_de_terre`) : la nomenclature la nomme aussi.
    if any(_famille(bloc.clef) in _A_LA_TERRE for bloc in blocs):
        lignes.append(("Barrette de terre", "1 u"))
    return tuple(lignes)


#: ACAL1713 c2 — la ligne de la nomenclature sans norme qui DIT ce qui reste à
#: calculer, et pourquoi. Mesurée pour tenir sur la largeur du tableau.
NOTE_SANS_NORME = ("Calibres et sections à calculer : aucune norme "
                   "électrique choisie.")
#: ACAL1713 c2 — le nombre de batteries n'arrive pas au schéma (l'entrée ne
#: porte que leur présence, leur capacité et leur tension) : il est dit « à
#: calculer », jamais une case vide ni un nombre supposé.
NOTE_BATTERIE_SANS_NORME = ("Nombre de batteries à calculer : le schéma "
                            "ne le reçoit pas.")
#: Ce qu'écrit la colonne « Qté » d'un équipement dont le nombre n'est pas su.
A_CALCULER = "à calculer"


def _lignes_sans_norme(entree, blocs, protections):
    """ACAL1713 c2 — la nomenclature d'une planche sans norme, avec les
    protections du NOYAU (``protections``, issues de ``concevoir`` : la même
    source que la planche normée, aucun second calcul).

    Panneaux, onduleur(s) et batterie, puis chaque protection (repère,
    désignation, quantité — jamais un calibre), puis la barrette de terre et
    les lignes qui disent ce qui reste à calculer. Le coffret dessiné est
    compté par la protection « coffret » du noyau (repère ``ARM``) : la ligne
    « Coffret DC » sans quantité disparaît alors. Panneaux et onduleur n'ont
    pas de repère dans le noyau : aucun n'est inventé.
    """
    coffret_compte = any(str(p.repere).startswith("ARM") for p in protections)
    titres_batterie = {bloc.titre for bloc in blocs
                       if _famille(bloc.clef) == "batterie"}
    titres_coffret = {bloc.titre for bloc in blocs
                      if _famille(bloc.clef) == "coffret_dc"}
    equipements, terre = [], []
    for designation, quantite in lignes_equipements(entree, blocs):
        if designation == "Barrette de terre":
            terre.append(("", designation, "", quantite))
        elif designation in titres_coffret and coffret_compte:
            continue
        elif designation in titres_batterie and not quantite:
            equipements.append(("", designation, "", A_CALCULER))
        else:
            equipements.append(("", designation, "", quantite))
    lignes = equipements
    lignes.extend((p.repere, p.designation, "", "%d u" % p.quantite)
                  for p in protections)
    lignes.extend(terre)
    lignes.append(("", NOTE_SANS_NORME, "", ""))
    if titres_batterie:
        lignes.append(("", NOTE_BATTERIE_SANS_NORME, "", ""))
    return lignes


def _textes_a_confirmer(resultat):
    """P96-23 — les organes que la règle n'a pas pu trancher, en une phrase."""
    return tuple(organe.texte
                 for organe in getattr(resultat, "a_confirmer", ()) or ())


def lignes_tableau(resultat, standard=False, entree=None, blocs=None,
                   protections_sans_norme=()):
    """Le tableau d'équipements — MÊME source que le bordereau.

    ``entree`` (ACAL1713) : sans aucune protection retenue (planche sans
    norme), le tableau commence par les équipements dessinés
    (:func:`lignes_equipements`, repère vide) au lieu de rester vide. Avec des
    protections, ``entree`` ne change rien.

    ``protections_sans_norme`` (ACAL1713 c2) : les protections du noyau
    qu'une planche sans norme ne dessine pas. Fournies, elles entrent dans la
    nomenclature avec repère et quantité, sans calibre
    (:func:`_lignes_sans_norme`) ; absentes, le tableau d'avant.

    Une ligne par protection retenue, puis une par câble dimensionné :
    ``(repère, désignation, calibre ou section, quantité)``. Entre les deux,
    un organe « à confirmer » (longueur non relevée) a sa ligne de note.

    ``standard`` (L-NIV) — le niveau « standard » garde le tableau (repères,
    désignations, quantités : le client doit pouvoir NOMMER ce qu'il a) et lui
    retire la colonne « Calibre / section ». Les CÂBLES en sortent en bloc :
    une ligne câble n'est faite que d'une section et d'un métrage, c'est-à-dire
    exactement ce que ce niveau ne publie pas. Retirer le tableau ENTIER (le
    comportement d'avant) faisait disparaître des repères que le SCHÉMA
    continuait pourtant d'afficher.
    """
    lignes = []
    if entree is not None and not resultat.protections:
        if blocs is None:
            blocs = blocs_du_schema(entree, resultat, standard=standard)
        if protections_sans_norme:
            lignes.extend(_lignes_sans_norme(entree, blocs,
                                             protections_sans_norme))
        else:
            lignes.extend(("", designation, "", quantite)
                          for designation, quantite in lignes_equipements(
                              entree, blocs))
    for protection in resultat.protections:
        lignes.append((protection.repere, protection.designation,
                       "" if standard else protection.calibre,
                       "%d u" % protection.quantite))
    lignes.extend(("", texte, "", "")
                  for texte in _textes_a_confirmer(resultat))
    if standard:
        return tuple(lignes)
    for cable in resultat.cables:
        lignes.append((cable.repere, cable.designation,
                       "%s mm²" % fr(cable.section_mm2, 1),
                       # P93-05 — une longueur inconnue ne s'écrit pas « 0,0 m ».
                       "%s m" % fr(cable.longueur_m * cable.nb_conducteurs, 1)
                       if (cable.longueur_m or 0) > 0 else "non calculée"))
    return tuple(lignes)


# ─────────────────────────────────────────────────────────────── géométrie
def _format_planche(nb_blocs):
    """A4 par défaut ; A3 dès que la chaîne déborde de deux rangées utiles."""
    par_rangee_a4 = _blocs_par_rangee(FORMAT_A4_PAYSAGE[0])
    rangees_a4 = _rangees(nb_blocs, par_rangee_a4)
    if rangees_a4 <= RANGEES_MAX_A4:
        return FORMAT_A4_PAYSAGE
    return FORMAT_A3_PAYSAGE


def _blocs_par_rangee(largeur_planche):
    utile = largeur_planche - 2 * _MARGE - _TABLEAU_L - _ECART
    return max(1, int((utile + _ECART) // _PAS))


def _rangees(nb_blocs, par_rangee):
    if nb_blocs <= 0:
        return 0
    return -(-nb_blocs // par_rangee)      # division entière par excès


@dataclass(frozen=True)
class GeometrieSchema:
    """Les quatre cotes de la planche qu'un CONSOMMATEUR doit connaître.

    Un export DXF doit tracer le rectangle d'un bloc, un écran doit refuser
    une position qui sortirait de la planche : les deux ont besoin de la
    boîte et de la marge du dessin. Elles étaient lues sur les privés de ce
    module (``_BLOC_L``, ``_MARGE``…) — donc copiées de fait dans deux
    services, qui auraient dérivé au premier ajustement de mise en page.
    """

    marge: float
    bloc_l: float
    bloc_h: float
    tableau_l: float


#: L'instance UNIQUE — les valeurs sont celles du dessin, pas une seconde
#: convention posée pour les consommateurs.
GEOMETRIE = GeometrieSchema(marge=_MARGE, bloc_l=_BLOC_L, bloc_h=_BLOC_H,
                            tableau_l=_TABLEAU_L)


def places_du_schema(blocs, positions=None):
    """``(places, largeur, hauteur)`` — le PLACEMENT public de ces blocs.

    Les trois lignes que ``rendre_schema`` exécute pour se placer, exposées
    telles quelles : le format de planche dépend du nombre d'organes EN
    SÉRIE (la branche batterie pend sous son porteur et n'occupe aucune
    rangée), puis le serpentin place tout le monde.

    Elle prend des BLOCS déjà construits, pas ``(entree, resultat)`` : un
    appelant qui a substitué un libellé (CALX233) doit pouvoir placer SES
    blocs — sinon il n'a d'autre choix que de rappeler le privé.

    ``places`` est la séquence de 5-uplets ``(bloc, x, y, rangée, branche)``
    que ``rendre_schema`` consomme.
    """
    blocs = tuple(blocs or ())
    en_serie = sum(1 for bloc in blocs if bloc.clef not in _EN_BRANCHE)
    largeur, hauteur = _format_planche(en_serie)
    return (_positions(blocs, largeur, positions or None), largeur, hauteur)


def _positions(blocs, largeur_planche, positions_forcees=None):
    """Serpentin BOUSTROPHÉDON : chaque rangée repart dans l'autre sens.

    Le retour à la ligne devient une simple descente verticale au même x, au
    lieu d'un long trait qui traverse la rangée précédente — sur un schéma
    unifilaire, un trait qui recoupe le dessin se lit comme une liaison.

    Les organes de ``_EN_BRANCHE`` (le parc batterie) sortent du serpentin : ils
    ne sont pas EN SÉRIE dans la chaîne, ils PENDENT sous l'onduleur (côté DC).
    Les dessiner entre l'onduleur et le disjoncteur ferait croire que l'énergie
    traverse la batterie pour aller au réseau. La rangée s'agrandit alors pour
    loger la branche sans que la rangée suivante ne vienne dessus.

    ``positions_forcees`` (``{clef: {"x": .., "y": ..}}``) écrase la position
    calculée d'un bloc, clef par clef : c'est la porte de sortie quand un
    dessinateur veut recaler UN organe sans réécrire le moteur.

    Chaque position est ``(bloc, x, y, rangée, en_branche)``.
    """
    par_rangee = _blocs_par_rangee(largeur_planche)
    forcees = positions_forcees or {}
    en_branche = tuple(b for b in blocs if b.clef in _EN_BRANCHE)
    rangee_h = _RANGEE_H_AVEC_BRANCHE if en_branche else _RANGEE_H
    calculees = []
    for index, bloc in enumerate(b for b in blocs if b.clef not in _EN_BRANCHE):
        rangee, colonne = divmod(index, par_rangee)
        if rangee % 2:                      # rangée impaire : de droite à gauche
            colonne = par_rangee - 1 - colonne
        x = _MARGE + colonne * _PAS
        y = _MARGE + 54.0 + rangee * rangee_h
        forcee = forcees.get(bloc.clef) or {}
        calculees.append((
            bloc,
            float(forcee.get("x", x)),
            float(forcee.get("y", y)),
            rangee,
            False,
        ))
    ancre = next((place for place in calculees
                  if place[0].clef == _ANCRE_DE_BRANCHE), None)
    for bloc in en_branche:
        x, y = _position_de_branche(ancre, calculees, largeur_planche)
        forcee = forcees.get(bloc.clef) or {}
        calculees.append((
            bloc,
            float(forcee.get("x", x)),
            float(forcee.get("y", y)),
            ancre[3] if ancre else 0,
            True,
        ))
    return tuple(calculees)


def _position_de_branche(ancre, places, largeur_planche):
    """Place la branche À CÔTÉ de l'aplomb de son porteur, jamais dessous.

    L'aplomb du porteur est déjà pris : c'est par là que le serpentin redescend
    vers la rangée suivante quand le porteur termine une rangée. Une branche
    posée là serait traversée par la liaison série — le lecteur y verrait un
    organe EN SÉRIE. On la décale donc à gauche (à droite si le bord gauche est
    atteint), et on ne retombe à l'aplomb qu'en dernier recours.
    """
    if ancre is None:
        return (_MARGE, _MARGE + 54.0)
    y = ancre[2] + _BRANCHE_DY
    utile = largeur_planche - _MARGE - _TABLEAU_L - _ECART
    candidats = (ancre[1] - _BLOC_L - _BRANCHE_DX,
                 ancre[1] + _BLOC_L + _BRANCHE_DX,
                 ancre[1])
    for x in candidats:
        if x < _MARGE or x + _BLOC_L > utile:
            continue
        if not _chevauche(x, y, places):
            return (x, y)
    return (ancre[1], y)


def _chevauche(x, y, places):
    for place in places:
        if (x < place[1] + _BLOC_L and place[1] < x + _BLOC_L
                and y < place[2] + _BLOC_H and place[2] < y + _BLOC_H):
            return True
    return False


# ─────────────────────────────────────────────────────────────── primitives
def bloc_svg(x, y, bloc):
    """L'émetteur PUBLIC d'un bloc — cf. :func:`_bloc_svg`.

    Il existe pour qu'un service applicatif qui doit réémettre un groupe
    ``<g data-bloc="…">`` (export DXF, recomposition d'un libellé édité)
    emprunte l'émetteur DU MOTEUR au lieu d'en écrire un second : deux
    émetteurs du même bloc, ce sont deux dessins possibles du même organe.
    """
    return _bloc_svg(x, y, bloc)


def _bloc_svg(x, y, bloc, textes_entiers=True):
    """Un bloc, ENVELOPPÉ dans un ``<g>`` qui porte son identité.

    ``data-bloc`` = la clef stable de topologie, ``data-repere`` = le repère de
    l'organe du bordereau quand ce bloc en dessine un (L-1V). Ces deux attributs
    sont un CONTRAT de lecture : le garde-fou « une seule vérité » compare le jeu
    des ``data-repere`` de la planche à celui des groupes servis à la fiche
    technique, et NOMME les orphelins des deux côtés quand ils divergent.
    """
    cx = x + _BLOC_L / 2
    parties = [
        '<g data-bloc="%s"%s>' % (
            _esc(bloc.clef),
            ' data-repere="%s"' % _esc(bloc.repere) if bloc.repere else ""),
        '<rect x="%s" y="%s" width="%s" height="%s" rx="6" fill="%s" '
        'stroke="%s" stroke-width="2"/>'
        % (_n(x), _n(y), _n(_BLOC_L), _n(_BLOC_H), _teinte(bloc.clef), _TRAIT),
    ]
    taille_titre, lignes_titre = _mise_en_page_titre(bloc.titre)
    for rang, ligne in enumerate(lignes_titre):
        parties.append(
            '<text x="%s" y="%s" text-anchor="middle" font-size="%s" '
            'font-weight="600" fill="%s">%s</text>'
            % (_n(cx), _n(y + 22 + rang * _PAS_TITRE), _n(taille_titre),
               _TRAIT, _esc(ligne)))
    taille, premiere, pas, lignes = (
        _mise_en_page_sous_titre(bloc.sous_titre, len(lignes_titre))
        if textes_entiers else
        (9.0, 38 + (len(lignes_titre) - 1) * _PAS_TITRE, 13,
         _lignes_sous_titre_abregees(bloc.sous_titre)))
    for rang, ligne in enumerate(lignes):
        parties.append(
            '<text x="%s" y="%s" text-anchor="middle" font-size="%s" '
            'fill="%s">%s</text>'
            % (_n(cx), _n(y + premiere + rang * pas), _n(taille),
               _TEXTE_SECONDAIRE, _esc(ligne)))
    parties.append('</g>')
    return "".join(parties)


#: Convention de mise en page de la planche (px CSS à 96 ppp) : géométrie de
#: dessin, aucun seuil électrique.
#: Interligne du titre sur deux lignes (12 pt) ; le sous-titre descend d'autant.
#: La boîte fait ``_BLOC_H`` = 68 : titre 2 lignes (22 et 35) + 2 lignes de
#: détail (51 et 64) tiennent, le dernier trait de 9 pt s'arrêtant sous 68.
_PAS_TITRE = 13.0


#: Largeur des caractères du titre (Helvetica gras, millièmes d'em) — source :
#: les métriques AFM d'Adobe de la police standard « Helvetica-Bold » (une des
#: 14 polices de base du PDF), glyphe par glyphe. Un titre de 22 lettres
#: « Compteur de production » mesure ~140 px à 12 px, plus que la boîte de
#: 132 px — compter les caractères ne dit pas ce qui TIENT, la largeur oui.
#: Les lettres accentuées prennent la largeur de leur lettre de base. Table en
#: LECTURE SEULE (``MappingProxyType``) : aucun appelant ne la reconfigure.
_LARGEUR_GRAS = MappingProxyType({
    " ": 278, "-": 333, ".": 278, ",": 278, ":": 333, ";": 333, "/": 278,
    "(": 333, ")": 333, "'": 238, "’": 278, "+": 584, "×": 584, "°": 400,
    "%": 889, "…": 1000, "≤": 584, "≥": 584, "·": 278, "_": 556, "&": 722,
    "0": 556, "1": 556, "2": 556, "3": 556, "4": 556, "5": 556, "6": 556,
    "7": 556, "8": 556, "9": 556,
    "a": 556, "b": 611, "c": 556, "d": 611, "e": 556, "f": 333, "g": 611,
    "h": 611, "i": 278, "j": 278, "k": 556, "l": 278, "m": 889, "n": 611,
    "o": 611, "p": 611, "q": 611, "r": 389, "s": 556, "t": 333, "u": 611,
    "v": 556, "w": 778, "x": 556, "y": 556, "z": 500,
    "A": 722, "B": 722, "C": 722, "D": 722, "E": 667, "F": 611, "G": 778,
    "H": 722, "I": 278, "J": 556, "K": 722, "L": 611, "M": 833, "N": 722,
    "O": 778, "P": 667, "Q": 778, "R": 722, "S": 667, "T": 611, "U": 722,
    "V": 667, "W": 944, "X": 667, "Y": 667, "Z": 611,
})
#: Convention de mise en page : un caractère absent de la table prend 611, la
#: largeur du « n » de la même fiche AFM (glyphe gras moyen) — une estimation,
#: jamais zéro, pour qu'un signe imprévu compte dans la largeur.
_LARGEUR_GRAS_DEFAUT = 611
#: Convention de mise en page : le corps NORMAL du titre, 12 px (le
#: ``font-size`` du ``<text>`` émis par ``_bloc_svg``) ; il ne baisse que
#: quand une référence ne tient pas entière (``_mise_en_page_titre``).
_TAILLE_TITRE = 12.0
#: Largeur qu'une ligne de titre peut occuper : la boîte moins 3 px de chaque
#: côté, pour que le texte ne touche pas le trait du cadre.
_LARGEUR_TITRE = _BLOC_L - 6.0


def _milliemes_titre(texte):
    """Largeur d'un texte de titre en millièmes d'em (Helvetica gras)."""
    total = 0
    for car in str(texte):
        base = unicodedata.normalize("NFD", car)[0]
        total += _LARGEUR_GRAS.get(base, _LARGEUR_GRAS_DEFAUT)
    return total


def _largeur_titre(texte, taille=_TAILLE_TITRE):
    """Largeur estimée (px) d'un texte de titre gras au corps ``taille``."""
    return _milliemes_titre(texte) * taille / 1000.0


def _coupes_titre(titre):
    """Les mises en deux lignes PERMISES : à une espace (retirée), ou juste
    après un tiret interne à un mot (gardé en fin de première ligne : on lit
    « SUN2000- » / « 100KTL-M2 », jamais une référence amputée).
    ``(première, seconde, a_une_espace)``."""
    for rang, car in enumerate(titre):
        if car == " ":
            yield titre[:rang], titre[rang + 1:], True
        elif (car == "-" and 0 < rang < len(titre) - 1
              and titre[rang - 1] != " " and titre[rang + 1] != " "):
            yield titre[:rang + 1], titre[rang + 1:], False


def _taille_qui_tient(lignes):
    """Le plus grand corps (≤ ``_TAILLE_TITRE``, au dixième inférieur) auquel
    la plus large des ``lignes`` tient dans ``_LARGEUR_TITRE``."""
    plus_large = max(_milliemes_titre(ligne) for ligne in lignes)
    if plus_large * _TAILLE_TITRE / 1000.0 <= _LARGEUR_TITRE:
        return _TAILLE_TITRE
    return math.floor(_LARGEUR_TITRE * 10000.0 / plus_large) / 10.0


def _mise_en_page_titre(titre):
    """``(taille, lignes)`` du titre d'un bloc : une ou deux lignes, JAMAIS
    coupé au milieu d'un mot ni d'une référence de modèle, JAMAIS tronqué
    (aucune ellipse : un « SUN2000-100KTL-M… » ne se lit plus, un « 700W »
    perdu est une puissance perdue), JAMAIS plus large que la boîte.

    Entre les mises en page permises (une ligne, ou deux lignes coupées à une
    espace ou après un tiret — ``_coupes_titre``), on garde, dans l'ordre :
    la plus GRANDE taille qui tient ; une ligne plutôt que deux ; une coupe à
    l'espace plutôt qu'au tiret ; la plus ÉQUILIBRÉE (pas de « Parafoudre DC
    Type » / « 2 » quand « Parafoudre DC » / « Type 2 »). Si rien ne tient à
    ``_TAILLE_TITRE``, c'est la taille qui baisse, jamais le texte."""
    titre = " ".join(str(titre).split())
    candidats = [((titre,), True)] + [
        ((premiere, seconde), espace)
        for premiere, seconde, espace in _coupes_titre(titre)]

    def rang(candidat):
        lignes, espace = candidat
        return (_taille_qui_tient(lignes), len(lignes) == 1, espace,
                -max(_milliemes_titre(ligne) for ligne in lignes))

    lignes = max(candidats, key=rang)[0]
    return _taille_qui_tient(lignes), lignes


def _lignes_titre(titre):
    """Les lignes du titre d'un bloc — cf. :func:`_mise_en_page_titre`."""
    return _mise_en_page_titre(titre)[1]


#: Où un texte se replie : à une espace, sauf entre une valeur et son unité ou
#: son signe (« 20 kA », « ≤ 4 kV », « P + N + T » restent d'un tenant).
_ESPACE_DE_COUPE = re.compile(r" (?=\()|(?<![\d≤≥×+—]) (?![\d≤≥×+—])")
#: Après une virgule : la coupe préférée d'un détail sans « · ».
_VIRGULE_DE_COUPE = re.compile(r"(?<=,) ")


def _empiler(morceaux, tient):
    """Les lignes les plus remplies qui ``tient(ligne)``, dans l'ordre des
    ``morceaux`` ``(joint, texte)`` ; le joint n'est écrit qu'à l'intérieur
    d'une ligne. Un morceau trop large reste seul sur la sienne."""
    lignes = []
    courante = ""
    for joint, morceau in morceaux:
        candidate = courante + joint + morceau if courante else morceau
        if courante and not tient(candidate):
            lignes.append(courante)
            candidate = morceau
        courante = candidate
    return lignes + [courante] if courante else lignes


def _mise_en_page_sous_titre(texte, lignes_titre=1):
    """``(taille, première ligne de base, interligne, lignes)`` du détail.

    P102-12 — comme le titre, le détail est écrit ENTIER : « Up ≤ 4… » a perdu
    son unité. Il se replie sur « · » (le séparateur saute en fin de ligne),
    puis après une virgule, puis à une espace ; s'il ne tient toujours pas sous
    un titre de ``lignes_titre`` lignes, c'est le corps qui baisse. Un saut de
    ligne du texte (CIQ664, étage MT) est une coupure imposée.
    """
    segments = [seg.strip() for seg in str(texte or "").split("\n")
                if seg.strip()]
    bas_du_titre = 22.0 + (lignes_titre - 1) * _PAS_TITRE
    # Convention de mise en page : corps 9 et interligne 13, puis un demi-point
    # de moins à chaque essai, interligne resserré à 1,15 corps.
    for demis in range(18, 0, -1):
        taille = demis / 2.0
        premiere, pas = ((bas_du_titre + 16.0, 13.0) if demis == 18 else
                         (bas_du_titre + 3.5 + taille, 1.15 * taille))
        place = int((_BLOC_H - 2.0 - premiere) // pas) + 1

        def tient(ligne, corps=taille):
            return len(ligne) * corps <= _CARACTERES_SOUS_TITRE * 9.0

        for coupe in (None, _VIRGULE_DE_COUPE, _ESPACE_DE_COUPE):
            lignes = []
            for segment in segments:
                lignes.extend(_empiler(
                    [(" " if rang else " · ", morceau)
                     for partie in segment.split(" · ")
                     for rang, morceau in enumerate(
                         coupe.split(partie) if coupe else (partie,))],
                    tient))
            if len(lignes) <= place and all(tient(li) for li in lignes):
                return taille, premiere, pas, tuple(lignes)
    return taille, premiere, pas, tuple(lignes)


def _lignes_sous_titre(texte, lignes_titre=1):
    """Les lignes du détail — cf. :func:`_mise_en_page_sous_titre`."""
    return _mise_en_page_sous_titre(texte, lignes_titre)[3]


def _lignes_sous_titre_abregees(texte):
    """Le détail d'AVANT P102-12, à l'octet : deux lignes au plus, coupées aux
    séparateurs « · », puis une ellipse. Ne sert que le dessin déjà signé
    (``rendre_schema(textes_entiers=False)``)."""
    texte = (texte or "").strip()
    if not texte:
        return ()
    if "\n" in texte:
        segments = [seg.strip() for seg in texte.split("\n") if seg.strip()]
        return tuple(_tronquer(seg, _CARACTERES_SOUS_TITRE)
                     for seg in segments[:_LIGNES_SOUS_TITRE])
    if len(texte) <= _CARACTERES_SOUS_TITRE:
        return (texte,)
    lignes = []
    courante = ""
    for morceau in texte.split(" · "):
        candidate = ("%s · %s" % (courante, morceau)) if courante else morceau
        if len(candidate) <= _CARACTERES_SOUS_TITRE or not courante:
            courante = candidate
        else:
            lignes.append(courante)
            courante = morceau
        if len(lignes) == _LIGNES_SOUS_TITRE:
            break
    if len(lignes) < _LIGNES_SOUS_TITRE and courante:
        lignes.append(courante)
    return tuple(_tronquer(ligne, _CARACTERES_SOUS_TITRE) for ligne in lignes)


def _tronquer(texte, taille):
    return texte if len(texte) <= taille else texte[:taille - 1] + "…"


def _abreger(texte, largeur, taille):
    """Le texte du tableau ou du cartouche d'AVANT P102-12, à l'octet : sur une
    ligne, entier s'il tient dans ``largeur`` px au corps ``taille``, sinon
    coupé à la fin d'un mot et suivi de « … »."""
    texte = str(texte)
    if _largeur_titre(texte, taille) <= largeur:
        return (texte,)
    mots = texte.split(" ")
    for nombre in range(len(mots) - 1, 0, -1):
        debut = " ".join(mots[:nombre]).rstrip(" ,;:·—-")
        if debut and _largeur_titre(debut + "…", taille) <= largeur:
            return (debut + "…",)
    for fin in range(len(texte) - 1, 0, -1):
        if _largeur_titre(texte[:fin] + "…", taille) <= largeur:
            return (texte[:fin] + "…",)
    return ("…",)


def _n(valeur):
    """Coordonnée SVG : au dixième, séparateur POINT (le SVG n'est pas français)."""
    return ("%.1f" % float(valeur)).rstrip("0").rstrip(".")


def _trait(x1, y1, x2, y2, pointille=False):
    style = ' stroke-dasharray="4 3"' if pointille else ""
    return ('<line x1="%s" y1="%s" x2="%s" y2="%s" stroke="%s" '
            'stroke-width="2"%s/>'
            % (_n(x1), _n(y1), _n(x2), _n(y2), _TRAIT, style))


def _pointe(x, y, direction):
    """Pointe de flèche orientée (``droite``, ``gauche``, ``bas``).

    Elle occupe ``_POINTE_H`` px EN AMONT du point visé : tout appelant doit lui
    laisser ce dégagement (``_DEGAGEMENT_POINTE``), sans quoi elle est dessinée
    sous le trait qui la précède et disparaît sans qu'aucune sortie ne manque.
    """
    if direction == "droite":
        points = "%s,%s %s,%s %s,%s" % (
            _n(x), _n(y), _n(x - _POINTE_H), _n(y - _POINTE_L),
            _n(x - _POINTE_H), _n(y + _POINTE_L))
    elif direction == "gauche":
        points = "%s,%s %s,%s %s,%s" % (
            _n(x), _n(y), _n(x + _POINTE_H), _n(y - _POINTE_L),
            _n(x + _POINTE_H), _n(y + _POINTE_L))
    else:
        points = "%s,%s %s,%s %s,%s" % (
            _n(x), _n(y), _n(x - _POINTE_L), _n(y - _POINTE_H),
            _n(x + _POINTE_L), _n(y - _POINTE_H))
    return '<polygon points="%s" fill="%s"/>' % (points, _TRAIT)


def _liaison(depart, arrivee):
    """Relie deux blocs : flèche droite/gauche dans la rangée, descente sinon."""
    _bloc_a, xa, ya, rangee_a = depart[:4]
    _bloc_b, xb, yb, rangee_b = arrivee[:4]
    milieu_a, milieu_b = ya + _BLOC_H / 2, yb + _BLOC_H / 2
    if rangee_a == rangee_b:
        if xb >= xa:
            return (_trait(xa + _BLOC_L, milieu_a, xb - _POINTE_H, milieu_b)
                    + _pointe(xb, milieu_b, "droite"))
        return (_trait(xa, milieu_a, xb + _BLOC_L + _POINTE_H, milieu_b)
                + _pointe(xb + _BLOC_L, milieu_b, "gauche"))
    centre_a, centre_b = xa + _BLOC_L / 2, xb + _BLOC_L / 2
    # Le coude se pose UN dégagement complet au-dessus de la boîte visée : la
    # pointe garde ses 9 px, précédés d'autant de trait droit.
    coude = yb - _DEGAGEMENT_POINTE
    morceaux = [_trait(centre_a, ya + _BLOC_H, centre_a, coude)]
    if abs(centre_b - centre_a) > 0.5:
        morceaux.append(_trait(centre_a, coude, centre_b, coude))
    morceaux.append(_trait(centre_b, coude, centre_b, yb - _POINTE_H))
    morceaux.append(_pointe(centre_b, yb, "bas"))
    return "".join(morceaux)


# ACAL1337 — (épaisseur, tirets) de la chaîne de rang 0, 1, 2… : tous distincts, pour que
# jusqu'à six chaînes restent séparables imprimées en noir et blanc (au-delà, le cycle repart).
_STYLES_DE_CHAINE = (("2.5", ""), ("1.5", "5 2"), ("2", "1 2"),
                     ("3", "8 3 2 3"), ("1", ""), ("2.5", "10 3"))


def _trait_de_chaine(rang, couleur, x1, x2, y):
    """ACAL1337 — le trait de la chaîne de rang ``rang`` : SA couleur (celle de la carte),
    épaisseur et tirets pris dans ``_STYLES_DE_CHAINE`` pour rester lisible en noir et blanc."""
    epaisseur, tirets = _STYLES_DE_CHAINE[rang % len(_STYLES_DE_CHAINE)]
    style = ' stroke-dasharray="%s"' % tirets if tirets else ""
    return ('<line x1="%s" y1="%s" x2="%s" y2="%s" stroke="%s" stroke-width="%s"%s/>'
            % (_n(x1), _n(y), _n(x2), _n(y), _esc(couleur), epaisseur, style))


def _liaison_des_chaines(depart, arrivee, couleurs):
    """ACAL1337 — champ → organe suivant : un trait PAR CHAÎNE dans une même rangée ;
    sinon (ou sans couleur) la liaison neutre d'avant."""
    _bloc_a, xa, ya, rangee_a = depart[:4]
    _bloc_b, xb, yb, rangee_b = arrivee[:4]
    if not couleurs or rangee_a != rangee_b or xb < xa or abs(ya - yb) > 0.5:
        return _liaison(depart, arrivee)
    pas = min(6.0, (_BLOC_H - 16.0) / max(1, len(couleurs) - 1))
    haut = ya + _BLOC_H / 2 - pas * (len(couleurs) - 1) / 2
    return "".join(_trait_de_chaine(rang, couleur, xa + _BLOC_L, xb - _POINTE_H, haut + rang * pas)
                   for rang, (_libelle, couleur) in enumerate(couleurs)) + _pointe(xb, yb + _BLOC_H / 2, "droite")


def _legende_des_chaines(couleurs, hauteur, remontee=0.0):
    """ACAL1337 — « Chaîne 1 · Chaîne 2 … » au pied de la planche, au-dessus du bandeau.

    ``remontee`` (ACAL1713) : la hauteur des lignes du bandeau EN PLUS de la première
    — la légende monte d'autant, pour que bandeau replié et légende ne partagent
    jamais une boîte."""
    morceaux = []
    for rang, (libelle, couleur) in enumerate(couleurs):
        x, y = _MARGE + (rang % 8) * 72.0, hauteur - _MARGE - 24.0 - remontee - (rang // 8) * 14.0
        morceaux.append(_trait_de_chaine(rang, couleur, x, x + 16.0, y - 3.0))
        morceaux.append('<text x="%s" y="%s" font-size="9" fill="%s">%s</text>'
                        % (_n(x + 20.0), _n(y), _TRAIT, _esc(libelle)))
    return "".join(morceaux)


def _symbole_terre(x, y):
    """Symbole de terre normalisé : trois traits horizontaux décroissants."""
    return "".join([
        _trait(x, y, x, y + 8),
        _trait(x - 11, y + 8, x + 11, y + 8),
        _trait(x - 7, y + 12, x + 7, y + 12),
        _trait(x - 3, y + 16, x + 3, y + 16),
    ])


# ────────────────────────────────────────────────────────────────── planche
def _lignes_du_bandeau(texte, largeur):
    """Le texte du bandeau, REPLIÉ pour tenir dans la planche (ACAL1713).

    Le bandeau d'omission est une phrase de ~330 signes : posée sur UNE ligne
    elle sortait de la feuille (1 568 px dans 1 122). Largeur utile = la
    planche moins ses marges et moins le cartouche posé à droite ; ~0,58 em
    par signe en gras. Un nom entre guillemets français (« Norme
    électrique ») n'est jamais coupé en deux lignes. Une phrase qui tient
    rend UNE ligne : la planche est alors celle d'avant, octet pour octet.
    """
    import textwrap

    utile = float(largeur) - 2 * _MARGE - _TABLEAU_L - _ECART
    signes = max(20, int(utile / (_BANDEAU_TAILLE * 0.58)))
    insecable = chr(0xA0)
    protege = re.sub(r"«[^»]*»",
                     lambda m: m.group(0).replace(" ", insecable), texte)
    lignes = textwrap.wrap(protege, width=signes, break_long_words=False,
                           break_on_hyphens=False) or [protege]
    return [ligne.replace(insecable, " ") for ligne in lignes]


def _bandeau_svg(texte, hauteur, largeur=None):
    """Le bandeau d'omission posé sous la planche, replié dans sa largeur.

    Il est APPOSÉ : il ne filtre ni ne réinterprète quoi que ce soit du
    dessin, et sa marge est celle du moteur (jamais une seconde valeur). La
    dernière ligne reste sur la marge basse ; les suivantes montent.
    """
    lignes = (_lignes_du_bandeau(texte, largeur) if largeur else [texte])
    pas = _PAS_BANDEAU
    return "".join(
        '<text x="%.1f" y="%.1f" font-size="%.1f" font-weight="700" '
        'fill="%s">%s</text>'
        % (_MARGE, hauteur - _MARGE - (len(lignes) - 1 - rang) * pas,
           _BANDEAU_TAILLE, _BANDEAU_COULEUR, escape(ligne, quote=True))
        for rang, ligne in enumerate(lignes))


def rendre_schema(entree, resultat, cartouche=None, positions=None,
                  standard=False, branches_onduleur=None, blocs=None,
                  bandeau="", couleurs_chaines=(), protections_sans_norme=(),
                  textes_entiers=True):
    """PV39 — rend le schéma unifilaire en SVG (texte), jamais un fichier.

    ``cartouche`` : ``{client, reference, date, indice}`` — aucun montant n'y a
    sa place, c'est un document technique. ``positions`` : surcharge ``{clef:
    {"x": .., "y": ..}}`` par organe. ``standard`` : niveau de partage
    « standard » — désignations, quantités et repères, jamais un calibre ni une
    section (cf. ``blocs_du_schema`` et ``lignes_tableau``). La dégradation se
    fait donc ICI, à la SOURCE du dessin, et non par un filtre texte appliqué
    au SVG déjà rendu : un filtre ne pouvait pas atteindre les calibres écrits
    dans les sous-titres des blocs, et les laissait donc en place.

    ``branches_onduleur`` (CALX238) : cf. ``blocs_du_schema`` — dix onduleurs
    identiques dessinent UN sous-ensemble « typique de 10 » au lieu de dix, et
    la planche cesse de basculer en A3 par le seul effet du nombre.

    ``blocs`` (CALX233, crochet de phase 2) : les blocs à dessiner, quand
    l'appelant en a SUBSTITUÉ le titre ou le repère (édition de schéma).
    Absents, ils sont construits ici comme toujours. C'est ce paramètre qui
    supprime la recomposition du SVG rendu côté applicatif : le dessin sort
    d'un seul passage, avec les textes définitifs.

    ``bandeau`` (CALX237) : la ligne d'omission apposée sous la planche quand
    aucune norme n'est choisie. Vide, la planche est celle d'aujourd'hui.

    ``couleurs_chaines`` (ACAL1337) : ``((libellé, couleur), …)`` — un trait par chaîne
    du champ à l'organe suivant et la légende ; vide, la planche d'aujourd'hui.

    ``protections_sans_norme`` (ACAL1713 c2) : cf. :func:`lignes_tableau` —
    la nomenclature seule les reçoit, le dessin n'en change pas.

    ``textes_entiers`` (P102-12) : ``True``, un texte trop long passe à la
    ligne. ``False`` rend, à l'octet, le dessin d'avant (textes coupés par une
    ellipse) : l'appelant le demande pour un document déjà signé.
    """
    if blocs is None:
        blocs = blocs_du_schema(entree, resultat, standard=standard,
                                branches_onduleur=branches_onduleur)
    # Seuls les blocs EN SÉRIE remplissent les rangées du serpentin : la
    # branche batterie pend sous son porteur et n'occupe aucune rangée — la
    # compter ici basculait en A3 une planche dont la chaîne tient sur A4
    # (3 rangées avec branche : 658 pt < 794 pt de haut, vérifié).
    places, largeur, hauteur = places_du_schema(blocs, positions)

    svg = [
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 %s %s" '
        'width="%s" height="%s" font-family="Helvetica, Arial, sans-serif">'
        % (_n(largeur), _n(hauteur), _n(largeur), _n(hauteur)),
        '<rect x="0" y="0" width="%s" height="%s" fill="#ffffff"/>'
        % (_n(largeur), _n(hauteur)),
        '<text x="%s" y="%s" font-size="17" font-weight="700" fill="%s">'
        'Schéma unifilaire — installation photovoltaïque</text>'
        % (_n(_MARGE), _n(_MARGE + 14), _TRAIT),
        '<text x="%s" y="%s" font-size="10" fill="#888888">'
        'Schéma de principe</text>'
        % (_n(_MARGE), _n(_MARGE + 32)),
    ]

    for place in places:
        svg.append(_bloc_svg(place[1], place[2], place[0],
                             textes_entiers))
    chaine = [place for place in places if not place[4]]
    for depart, arrivee in zip(chaine, chaine[1:]):
        svg.append(_liaison_des_chaines(depart, arrivee, couleurs_chaines)
                   if depart[0].clef == "champ" else _liaison(depart, arrivee))
    if couleurs_chaines:
        lignes_bandeau = _lignes_du_bandeau(bandeau, largeur) if bandeau else ()
        svg.append(_legende_des_chaines(
            couleurs_chaines, hauteur,
            max(0, len(lignes_bandeau) - 1) * _PAS_BANDEAU))

    svg.append(_branches(places))
    svg.append(_amorces_mppt(entree, resultat, places))
    svg.append(_barrette_de_terre(places))
    cadre, haut_du_cadre = _cartouche(entree, largeur, hauteur, cartouche,
                                      textes_entiers)
    svg.append(_tableau(resultat, largeur, haut_du_cadre - _GOUTTIERE_COLONNE,
                        standard=standard, entree=entree, blocs=blocs,
                        protections_sans_norme=protections_sans_norme,
                        textes_entiers=textes_entiers))
    svg.append(cadre)
    if bandeau:
        svg.append(_bandeau_svg(bandeau, hauteur, largeur))
    svg.append("</svg>")
    return "".join(svg)


def _place(places, clef):
    for place in places:
        if place[0].clef == clef:
            return place
    return None


def _branches(places):
    """Les organes hors chaîne PENDENT sous leur porteur — ici, la batterie.

    La liaison descend depuis le VENTRE de l'onduleur (côté DC) : la branche ne
    coupe pas la chaîne série, elle s'y accroche.

    L'équerre est posée à ``_BRANCHE_EQUERRE_DY`` sous le porteur et la boîte de
    la branche ``_DEGAGEMENT_POINTE`` plus bas (``_BRANCHE_DY`` en dérive) :
    c'est exactement le dégagement que ``_liaison`` s'accorde entre deux
    rangées, et la pointe de 9 px vers la batterie y tient ENTIÈRE.
    """
    ancre = _place(places, _ANCRE_DE_BRANCHE)
    if ancre is None:
        return ""
    morceaux = []
    for place in places:
        if not place[4]:
            continue
        centre = place[1] + _BLOC_L / 2
        depart = ancre[1] + _BLOC_L / 2
        equerre = ancre[2] + _BLOC_H + _BRANCHE_EQUERRE_DY
        morceaux.append(_trait(depart, ancre[2] + _BLOC_H, depart, equerre))
        if abs(centre - depart) > 0.5:
            morceaux.append(_trait(depart, equerre, centre, equerre))
        morceaux.append(
            _trait(centre, equerre, centre, place[2] - _POINTE_H))
        morceaux.append(_pointe(centre, place[2], "bas"))
        # Le libellé se pose SOUS l'équerre, à l'aplomb du conducteur qu'il
        # nomme, et à droite de la descente pour ne pas mordre la pointe. Posé
        # au-dessus (à ``equerre − 5``), il flottait dans la bande de la
        # gouttière de terre POINTILLÉE, qui récupérait la lecture. Le « ⇄ »
        # note que le courant batterie va dans LES DEUX sens (charge et
        # décharge) : une flèche simple, seule, dirait le contraire.
        morceaux.append(
            '<text x="%s" y="%s" font-size="8" fill="%s">'
            'branche DC ⇄</text>'
            % (_n(min(centre, depart) + _POINTE_L + 3.0),
               _n(equerre + _POINTE_H), _TEXTE_SECONDAIRE))
    return "".join(morceaux)


def _plafond_au_dessus(place, places):
    """Le ``y`` le plus BAS qu'une étiquette posée au-dessus de ``place`` peut
    atteindre sans mordre l'organe qui le surplombe.

    On ne regarde QUE les organes dont l'emprise horizontale recoupe celle du
    bloc et qui sont réellement au-dessus de lui : à défaut, le plafond est le
    haut de la zone de dessin (sous le titre et le sous-titre de la planche).
    """
    plafond = (_PLAFOND_DESSIN if place[1] < _LARGEUR_ENTETE
               else _MARGE + 6.0)
    for autre in places:
        if autre is place:
            continue
        bas = autre[2] + _BLOC_H
        if bas > place[2]:
            continue                      # pas au-dessus
        if autre[1] >= place[1] + _BLOC_L or autre[1] + _BLOC_L <= place[1]:
            continue                      # aucune emprise commune
        plafond = max(plafond, bas)
    return plafond


def _halo(x, y, texte, taille=8.0):
    """Fond blanc derrière un texte posé dans une gouttière.

    Les liaisons série descendent par l'aplomb des blocs, donc en plein milieu
    de la gouttière où se posent les étiquettes MPPT. Un fond opaque garde le
    texte lisible sans déplacer la liaison (le trait, lui, reste juste).
    """
    largeur = len(texte) * taille * 0.58 + 6.0
    return ('<rect x="%s" y="%s" width="%s" height="%s" fill="#ffffff"/>'
            % (_n(x - 3), _n(y - taille), _n(largeur), _n(taille + 3.0)))


def _amorces_mppt(entree, resultat, places):
    """Une amorce par entrée MPPT UTILISÉE, étiquetée AU-DESSUS de l'onduleur.

    Les étiquettes étaient posées À GAUCHE des amorces, ancrées « end » : sur
    une rangée parcourue de droite à gauche, l'organe suivant (le disjoncteur
    AC) occupe précisément cette place, et le texte se dessinait PAR-DESSUS sa
    boîte. Ce n'était pas un mauvais réglage mais une impossibilité
    géométrique : l'espace entre deux organes vaut ``_ECART`` (34 px) et une
    étiquette en fait trois fois plus. Elles montent donc dans la gouttière
    au-dessus du bloc, ancrées sur son bord GAUCHE — leur ``x`` est alors, par
    construction, à droite de tout organe qui précède l'onduleur.

    Une entrée SANS chaîne n'est plus dessinée du tout : « MPPT 2 · 0
    chaîne(s) » annonçait une amorce qui n'existe pas dans le câblage (le
    nombre d'entrées de l'appareil, lui, reste lisible sous son titre).
    """
    place = _place(places, "onduleur")
    if place is None:
        return ""
    _bloc, x, y, _rangee = place[:4]
    par_mppt = {}
    for chaine in (c for c in resultat.chaines if c.mppt is not None):  # lot 51 : hors entrée, pas d'amorce
        par_mppt[chaine.mppt] = par_mppt.get(chaine.mppt, 0) + 1
    entrees = tuple(sorted(rang for rang, nombre in par_mppt.items()
                           if nombre > 0))
    if not entrees:
        return ""

    morceaux = []
    for index, rang in enumerate(entrees):
        yi = y + (_BLOC_H * (index + 1)) / (len(entrees) + 1)
        morceaux.append(_trait(x - 16, yi, x, yi))

    libelles = ["%s · %d chaîne(s)" % (libelle_entree_mppt(rang, getattr(entree, "onduleur", None), courte=True),
                                       par_mppt[rang]) for rang in entrees]
    disponible = y - _ETIQUETTE_DY - _plafond_au_dessus(place, places)
    if len(libelles) * _ETIQUETTE_H > disponible:
        # Trop d'entrées pour la gouttière : une seule ligne, même contenu.
        libelles = ["MPPT · %s chaîne(s)"
                    % "/".join(str(par_mppt[rang]) for rang in entrees)]
    for index, libelle in enumerate(libelles):
        base = (y - _ETIQUETTE_DY
                - (len(libelles) - 1 - index) * _ETIQUETTE_H)
        morceaux.append(_halo(x, base, libelle))
        morceaux.append(
            '<text x="%s" y="%s" font-size="8" fill="%s">%s</text>'
            % (_n(x), _n(base), _TEXTE_SECONDAIRE, _esc(libelle)))
    return "".join(morceaux)


def _barrette_de_terre(places):
    """UNE barrette, à laquelle le champ, l'onduleur et le TGBT sont reliés.

    Le routage compte autant que la liaison : chaque descente part du quart
    GAUCHE du bloc (son centre est l'aplomb de la branche batterie), plonge dans
    la GOUTTIÈRE entre deux rangées, puis rejoint le collecteur vertical le long
    du bord gauche de la planche. Rien ne traverse jamais un organe — sur un
    schéma, un trait qui coupe une boîte se lit comme une liaison à cette boîte.
    """
    # Par FAMILLE : les groupes « typique de N » de CALX238 portent des clefs
    # suffixées (« onduleur#2 ») et doivent être reliés comme le premier.
    ancres = [place for clef in _A_LA_TERRE for place in places
              if _famille(place[0].clef) == clef]
    if not ancres:
        return ""
    # La barrette passe SOUS tout le dessin, branches comprises.
    barre_y = max(place[2] for place in places) + _BLOC_H + 44.0
    collecteur_x = _MARGE - 14.0
    morceaux = []
    for place in ancres:
        depart = place[1] + _BLOC_L * 0.15
        gouttiere = place[2] + _BLOC_H + _GOUTTIERE_DY
        morceaux.append(_trait(depart, place[2] + _BLOC_H, depart, gouttiere,
                               pointille=True))
        morceaux.append(_trait(depart, gouttiere, collecteur_x, gouttiere,
                               pointille=True))
    haut = min(place[2] for place in ancres) + _BLOC_H + _GOUTTIERE_DY
    morceaux.append(_trait(collecteur_x, haut, collecteur_x, barre_y))
    morceaux.append(_trait(collecteur_x, barre_y, collecteur_x + 60, barre_y))
    morceaux.append(_symbole_terre(collecteur_x + 60, barre_y))
    morceaux.append(
        '<text x="%s" y="%s" font-size="9" fill="%s">Barrette de terre '
        'unique — liaison équipotentielle des masses (T1 / T2)</text>'
        % (_n(collecteur_x + 76), _n(barre_y - 6), _TEXTE_SECONDAIRE))
    return "".join(morceaux)


def _tableau(resultat, largeur, bas, standard=False, entree=None, blocs=None,
             protections_sans_norme=(), textes_entiers=True):
    """Tableau d'équipements, à droite — même source que le bordereau.

    Chaque ligne est enveloppée dans un ``<g>`` portant ``data-repere`` (organe
    de protection) ou ``data-cable`` (liaison) : le garde-fou « une seule
    vérité » lit les premiers, et un câble ne se fait donc jamais compter pour
    un organe. Les équipements d'une planche sans norme (ACAL1713) portent
    ``data-equipement`` : ils ne sont pas des organes du bordereau. Une ligne
    de note (ce qui reste à calculer, ACAL1713 c2) court sur toute la largeur ;
    celle d'un organe à confirmer porte ``data-note``.

    P102-12 — un texte plus large que sa colonne passe à la ligne dans son
    ``<g>``, jamais une ellipse. ``bas`` est l'ordonnée que le tableau ne
    dépasse pas (le haut du cartouche) : l'interligne se resserre, puis le
    corps baisse. ``textes_entiers=False`` : la mise en page d'avant, une ligne
    par rangée à l'interligne 17, sans regarder ``bas``.
    """
    lignes = lignes_tableau(resultat, standard=standard, entree=entree,
                            blocs=blocs,
                            protections_sans_norme=protections_sans_norme)
    nb_equipements = len(lignes) - len(lignes_tableau(resultat, standard))
    nb_protections = nb_equipements + len(resultat.protections)
    a_confirmer = _textes_a_confirmer(resultat)
    x = largeur - _MARGE - _TABLEAU_L
    y = _MARGE + 54.0
    entetes = ("Repère", "Désignation",
               "" if standard else "Calibre / section", "Qté")
    colonnes = (x + 8, x + 58, x + 214, x + 296)
    # L62A-G2-02 — la place RÉELLE d'une colonne : jusqu'à la prochaine
    # colonne affichée (« Calibre / section » masquée en standard laisse sa
    # place à la désignation), ou jusqu'au bord du tableau.
    bornes = [colonnes[rang] for rang in range(1, 4) if entetes[rang]]
    largeurs = tuple(
        min([borne for borne in bornes if borne > colonne]
            or [x + _TABLEAU_L - 4]) - colonne - _GOUTTIERE_COLONNE
        for colonne in colonnes)
    notes = (NOTE_SANS_NORME, NOTE_BATTERIE_SANS_NORME, *a_confirmer)
    # Convention de mise en page : corps 8 et interligne 17 ; le corps ne
    # baisse (jusqu'à 5) que si le tableau resserré touchait le cartouche.
    for taille in (8.0, 7.0, 6.0, 5.0):
        cellules = [
            (_replier(ligne[1], _TABLEAU_L - 16, taille),)
            if ligne[1] in notes else
            tuple(_replier(valeur, place, taille) if valeur != "" else ()
                  for valeur, place in zip(ligne, largeurs))
            for ligne in lignes]
        repli = taille + 1.5
        replis = repli * sum(max(map(len, rangee)) - 1 for rangee in cellules)
        hauteur_ligne = min(17.0, (bas - y - 8 - replis) / (len(lignes) + 2))
        if hauteur_ligne >= repli + 1.0:
            break
    hauteur_ligne = max(hauteur_ligne, repli)
    if not textes_entiers:
        taille, hauteur_ligne, replis = 8.0, 17.0, 0.0
        cellules = [
            ((ligne[1],),) if ligne[1] in notes else
            tuple(_abreger(valeur, place, taille) if valeur != "" else ()
                  for valeur, place in zip(ligne, largeurs))
            for ligne in lignes]
    morceaux = [
        '<rect x="%s" y="%s" width="%s" height="%s" fill="#ffffff" '
        'stroke="%s" stroke-width="1.5"/>'
        % (_n(x), _n(y), _n(_TABLEAU_L),
           _n(hauteur_ligne * (len(lignes) + 2) + replis + 8), _TRAIT),
        '<text x="%s" y="%s" font-size="11" font-weight="700" fill="%s">'
        'Nomenclature des équipements</text>'
        % (_n(x + 8), _n(y + 16), _TRAIT),
    ]
    ligne_y = y + 16 + hauteur_ligne
    for index, entete in enumerate(entetes):
        if not entete:
            continue
        morceaux.append(
            '<text x="%s" y="%s" font-size="8" font-weight="700" fill="%s">'
            '%s</text>' % (_n(colonnes[index]), _n(ligne_y), _TRAIT,
                           _esc(entete)))
    for rang, (ligne, rangee) in enumerate(zip(lignes, cellules)):
        ligne_y += hauteur_ligne
        if rang < nb_equipements:
            morceaux.append('<g data-equipement="%d">' % (rang + 1))
        elif ligne[1] in a_confirmer:
            morceaux.append('<g data-note="a-confirmer">')
        else:
            attribut = ('data-repere' if rang < nb_protections
                        else 'data-cable')
            morceaux.append('<g %s="%s">' % (attribut, _esc(ligne[0])))
        for colonne, textes in zip(colonnes, rangee):
            for cran, texte in enumerate(textes):
                morceaux.append(
                    '<text x="%s" y="%s" font-size="%s" fill="%s">%s</text>'
                    % (_n(colonne), _n(ligne_y + cran * repli), _n(taille),
                       _TEXTE_SECONDAIRE, _esc(texte)))
        ligne_y += repli * (max(map(len, rangee)) - 1)
        morceaux.append('</g>')
    return "".join(morceaux)


#: Convention de mise en page : l'écart laissé entre un texte du tableau et
#: la colonne suivante (px), pour que deux textes ne se touchent jamais.
_GOUTTIERE_COLONNE = 4.0


def _replier(texte, largeur, taille):
    """P102-12 — ``texte`` ENTIER, en autant de lignes de ``largeur`` px qu'il
    en faut au corps ``taille`` ; jamais une ellipse.

    La mesure est celle des métriques Helvetica GRASSES (:func:`_largeur_titre`)
    : un majorant pour un texte maigre, donc une ligne déclarée « tient » tient
    toujours. La coupe tombe à une espace (:data:`_ESPACE_DE_COUPE`, puis
    n'importe laquelle) ; un seul mot plus large que la place est coupé à la
    lettre, en dernier recours.
    """
    texte = str(texte)

    def tient(ligne):
        return _largeur_titre(ligne, taille) <= largeur

    if tient(texte):
        return (texte,)
    mots = []
    for groupe in _ESPACE_DE_COUPE.split(texte):
        for mot in ((groupe,) if tient(groupe) else groupe.split(" ")):
            while len(mot) > 1 and not tient(mot):
                fin = next((n for n in range(len(mot) - 1, 1, -1)
                            if tient(mot[:n])), 1)
                mots.append((" ", mot[:fin]))
                mot = mot[fin:]
            mots.append((" ", mot))
    return tuple(_empiler(mots, tient))


def _cartouche(entree, largeur, hauteur, cartouche, textes_entiers=True):
    """``(svg, y du haut)`` du cartouche technique — client, référence,
    puissance, date, indice.

    Aucun montant : ce document part au bureau de contrôle et au gestionnaire de
    réseau, pas au client comme offre commerciale.
    """
    donnees = dict(cartouche or {})
    x = largeur - _MARGE - _TABLEAU_L
    lignes = [
        ("Client", donnees.get("client", "—")),
        ("Référence", donnees.get("reference", "—")),
        ("Puissance crête", "%s kWc" % fr(entree.puissance_kwc, 2)),
    ]
    # Le matériel RÉEL, quand le dossier le connaît : un cartouche qui dit
    # « Puissance crête 9,94 kWc » sans dire AVEC QUOI oblige le lecteur à
    # remonter au devis. Rien n'est écrit tant que rien n'est su.
    if entree.module.designation:
        lignes.append(("Modules", entree.module.designation))
    if entree.onduleur.designation:
        lignes.append(("Onduleur", entree.onduleur.designation))
    if entree.batterie and entree.batterie_designation:
        lignes.append(("Stockage", entree.batterie_designation))
    lignes.extend([
        ("Régime / phases", "%s · %s" % (
            # ACAL152 — jamais « None » ni un « TT » supposé.
            entree.regime or "Régime non précisé",
            "triphasé" if int(entree.phases or 1) == 3 else "monophasé")),
        ("Date", donnees.get("date", "—")),
        ("Indice", donnees.get("indice", "A")),
    ])
    # P102-12 — une valeur trop longue passe à la ligne : le cartouche monte.
    couper = _replier if textes_entiers else _abreger
    lignes = [(intitule if rang == 0 else "", ligne)
              for intitule, valeur in lignes
              for rang, ligne in enumerate(
                  couper(valeur, _TABLEAU_L - 118 - 8, 8.0))]
    hauteur_cartouche = 14.0 + 13.0 * len(lignes) + 8.0
    y = hauteur - _MARGE - hauteur_cartouche
    morceaux = [
        '<rect x="%s" y="%s" width="%s" height="%s" fill="#ffffff" '
        'stroke="%s" stroke-width="1.5"/>'
        % (_n(x), _n(y), _n(_TABLEAU_L), _n(hauteur_cartouche), _TRAIT),
        '<text x="%s" y="%s" font-size="9" font-weight="700" fill="#888888">'
        'Schéma de principe</text>' % (_n(x + 8), _n(y + 14)),
    ]
    ligne_y = y + 14
    for intitule, valeur in lignes:
        ligne_y += 13
        if intitule:
            morceaux.append(
                '<text x="%s" y="%s" font-size="8" fill="%s">%s</text>'
                % (_n(x + 8), _n(ligne_y), _TEXTE_SECONDAIRE, _esc(intitule)))
        morceaux.append(
            '<text x="%s" y="%s" font-size="8" font-weight="600" fill="%s">'
            '%s</text>' % (_n(x + 118), _n(ligne_y), _TRAIT,
                           _esc(valeur)))
    return "".join(morceaux), y
