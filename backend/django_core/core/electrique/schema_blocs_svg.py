# -*- coding: utf-8 -*-
"""Fondateur 02/12/2026 — LE SCHÉMA EN BLOCS DU CALEPINAGE, POUR LE PDF.

Demande de Reda : « exactement celui du calepinage, qui montre les symboles de
l'onduleur et du réseau » — et « ajoute-le aussi à l'annexe du PDF ». Ce module
est le portage Python, pour UN document ``schema_electrique``, du dessin de
l'ERP :

* géométrie : ``frontend/src/features/calepinage/SchemaUnifilairePanel.helpers.js``
  (``planDepuisDocument`` → ``planSchemaEnBlocs``, ``carteBatterie``,
  ``insererEtageMt``, ``listerOnduleurs``, ``tuilesBornees``) ;
* tracé : ``SchemaUnifilairePanel.jsx`` (``SchemaEnBlocs``, ``Coffret``,
  ``Onduleur``, ``Batterie``, ``BlocAc``, ``BlocACalculer``, ``PICTOS``) ;
* couleurs et tailles : ``frontend/src/styles/calepinage/53-etape-electrique.css``
  (classes ``csch-*``) sur les jetons clairs de ``49-jetons-v2.css``.

Mêmes coordonnées, mêmes coupures de texte (``schema_electrique._couper`` est
la règle de ``couperTexte``), mêmes pictogrammes, mêmes couleurs. Trois écarts
VOULUS : (1) WeasyPrint ne connaît ni classes ni ``<marker>`` ni filtres —
attributs de présentation seulement, pointes de flèche en chemins explicites,
pas d'ombre portée ni de halo d'étiquette, pictogrammes posés en coordonnées
absolues (cercles en arcs) ; (2) la bande « côté réseau » grandit quand le
coffret côté réseau porte un quatrième organe (l'ATS) — l'écran le laisse
déborder de sa bande ; (3) un organe de coffret de clef inconnue est dessiné
avec son titre servi (l'écran l'ignore). Le dessin parle fr / en / ar
(libellés de ``schema_electrique``), géométrie de gauche à droite dans toutes
les langues.

PUR (stdlib et ``core.electrique`` seulement) ; ne lit que le document, aucune
valeur n'est recomposée ; aucun montant (règle #4). L'ancien dessin
(``schema_electrique.rendre_schema_electrique_svg``) reste celui des devis
envoyés avant le 02/12/2026 ET signés électroniquement avant le retrait des
coupures (D-ACAL-194), et du calepinage.
"""

import math
import re
from decimal import ROUND_HALF_UP, Decimal
from html import escape
from types import MappingProxyType

from core.electrique.schema_electrique import (
    CLEF_ATS, ETAT_HORS_RESEAU, _couper, _designation_affichee, _libelle,
    _texte_entrees, _titre_reseau,
)

__all__ = ["rendre_schema_blocs_svg"]

_LANGUES = ("fr", "en", "ar")

# ─────────────────────────────────────────── couleurs (jetons clairs, opaques)
#: ``--cal-texte-1/2/3``, ``--cal-papier``, ``--cal-surface(-2)`` ; le filet
#: (``--cal-filet-fort`` = texte-1 à 14 %) et la bande (surface-2 à 55 %) sont
#: précomposés sur le blanc de l'annexe — aucune opacité dans le PDF.
_TEXTE_1 = "#0c1335"
_TEXTE_2 = "#4a5072"
_TEXTE_3 = "#656b8c"
_PAPIER = "#f5f4f0"
_SURFACE = "#ffffff"
_SURFACE_2 = "#ebe9e2"
_FILET_FORT = "#dddee3"
_BANDE = "#f4f3ef"

#: Les organes de coffret, dans l'ordre de l'écran (``DC_ORGANES``/``AC_ORGANES``).
_DC_ORGANES = ("fusibles", "parafoudre_dc", "sectionneur_dc", "organe_dc")
_AC_ORGANES = ("disjoncteur_ac", "parafoudre_ac", "ddr", CLEF_ATS)
#: ``ORGANES`` de l'écran : pictogramme, nom court (fr, en, ar) — ``None`` :
#: le titre servi —, ce que fait l'organe (fr, en, ar), écrit faute de calibre.
_ORGANES = MappingProxyType({
    "fusibles": ("fusible", ("Fusibles", "Fuses", "صمامات"),
                 ("protègent chaque chaîne", "protect each string", "تحمي كل سلسلة")),
    "parafoudre_dc": ("parafoudre", ("Parafoudre", "Surge arrester", "مانعة الصواعق"),
                      ("protège de la foudre", "protects from lightning", "تحمي من الصواعق")),
    "sectionneur_dc": ("sectionneur", ("Sectionneur", "Disconnector", "قاطع العزل"),
                       ("coupe les panneaux", "isolates the panels", "يفصل الألواح")),
    # Document CLIENT (annexe PDF) : pas de rôle interne (« décision société »
    # de l'écran ERP) ; sans calibre servi, aucune seconde ligne.
    "organe_dc": ("sectionneur", None, ("", "", "")),
    "disjoncteur_ac": ("disjoncteur", ("Disjoncteur", "Circuit breaker", "قاطع التيار"),
                       ("calibre : note de calcul", "rating: design note", "العيار: مذكرة الحساب")),
    "parafoudre_ac": ("parafoudre", ("Parafoudre", "Surge arrester", "مانعة الصواعق"),
                      ("protège de la foudre", "protects from lightning", "تحمي من الصواعق")),
    "ddr": ("disjoncteur", ("Différentiel", "RCD", "قاطع تفاضلي"),
            ("protège les personnes", "protects people", "يحمي الأشخاص")),
    # Mêmes nom court et rôle que le jumeau web (apps/web/src/lib/schemaEnBlocs.ts::LIBELLES).
    CLEF_ATS: ("sectionneur", ("Inverseur ATS", "ATS transfer switch", "مفتاح التحويل ATS"),
               ("bascule automatique réseau / secours", "automatic grid / backup switchover",
                "تحويل تلقائي بين الشبكة والاحتياط")),
})
#: Libellés propres au dessin en blocs (fr, en, ar) — les autres viennent de
#: ``schema_electrique._LIBELLES``.
_MOTS = MappingProxyType({
    "champ": ("Champ", "Array", "الحقل"),
    "compteur": ("Compteur", "Meter", "العداد"),
    "terre_0": ("Terre : onduleur et structure", "Earth: inverter and structure",
                "الأرضي: العاكس والهيكل"),
    "terre_1": ("Terre : coffret, onduleur et structure", "Earth: box, inverter and structure",
                "الأرضي: العلبة والعاكس والهيكل"),
    "terre_2": ("Terre : coffrets, onduleur et structure", "Earth: boxes, inverter and structure",
                "الأرضي: العلب والعاكس والهيكل"),
})

#: ``PICTOS`` de l'écran (tracés de la maquette ``Schema.dc.html``, 24 × 24) et
#: les grands pictogrammes (onduleur 64, compteur et réseau 36, terre) :
#: ``("rect", x, y, l, h, rx)``, ``("path", d)``, ``("cercle", cx, cy, r)``.
_PICTOS = MappingProxyType({
    "parafoudre": (("rect", 6, 3, 12, 14, 1), ("path", "M13 6l-3 4h4l-3 4M12 17v4M8 21h8")),
    "sectionneur": (("path", "M3 12h6M15 12h6M9 12l6-5"), ("cercle", 9, 12, 1.5),
                    ("cercle", 15, 12, 1.5)),
    "disjoncteur": (("path", "M12 2v6M12 16v6M12 8l5 6"), ("path", "M9 10h-3M9 13h-3")),
    "fusible": (("rect", 4, 9, 16, 6, 1), ("path", "M2 12h2M20 12h2M7 12h10")),
    "onduleur": (("rect", 4, 4, 56, 56, 4), ("path", "M8 56L56 8"), ("path", "M14 18h16M14 24h16"),
                 ("path", "M36 46c3-5 6-5 9 0s6 5 9 0")),
    "batterie": (("rect", 1, 4, 20, 11, 2), ("path", "M23 7v5M5 8v3M9 8v3M13 8v3")),
    "compteur": (("cercle", 18, 18, 15), ("path", "M11 21l3-6 3 6M20 15v6M20 18h5")),
    "reseau": (("path", "M18 2L8 38M18 2l10 36M6 12h24M9 22h18M12 30l12 0M10 22l14 8M26 22l-14 8"),),
    "terre": (("path", "M14 0v8M3 8h22M7 14h14M11 20h6"),),
})
# Convention de DESSIN, aucun seuil électrique — décision fondateur 02/12/2026 (l'annexe
# dessine le schéma du calepinage) : même borne que ``TUILES_MAX`` de
# frontend/src/features/calepinage/SchemaUnifilairePanel.helpers.js (tuiles dessinées
# par rangée ; le nombre écrit reste le nombre réel de panneaux).
_TUILES_MAX = 24


# ──────────────────────────────────────────────────────────── petites valeurs
def _rang(langue):
    return _LANGUES.index(langue) if langue in _LANGUES else 0


def _mot(cle, langue):
    return _MOTS[cle][_rang(langue)]


def _fini(valeur):
    return (not isinstance(valeur, bool) and isinstance(valeur, (int, float))
            and math.isfinite(valeur))


def _entier(valeur):
    """Un entier positif ou nul lu sur le document (``None`` ⇒ 0)."""
    if not _fini(valeur) or valeur <= 0:
        return 0
    return int(valeur)


def _nb(valeur, decimales, langue):
    """``formatNumber(v, {decimals, locale: 'fr'})`` : arrondi au plus près,
    virgule et espace fine insécable des milliers en français ; point sans
    séparateur en anglais et en arabe (comme l'ancien dessin)."""
    texte = str(Decimal(repr(float(valeur))).quantize(
        Decimal(1).scaleb(-decimales), rounding=ROUND_HALF_UP))
    if langue != "fr":
        return texte
    entier, _, fraction = texte.partition(".")
    signe = "-" if entier.startswith("-") else ""
    entier = entier.lstrip("-")
    groupes = []
    while len(entier) > 3:
        groupes.insert(0, entier[-3:])
        entier = entier[:-3]
    groupes.insert(0, entier)
    return signe + " ".join(groupes) + ("," + fraction if fraction else "")


def _nb_court(valeur, langue):
    """``nombreFr`` de l'écran : au plus deux décimales, sans zéro inutile."""
    arrondi = math.floor(float(valeur) * 100 + 0.5) / 100
    texte = str(int(arrondi)) if arrondi == int(arrondi) else repr(arrondi)
    return texte.replace(".", ",") if langue == "fr" else texte


def _decimales(valeur):
    return 0 if float(valeur) == int(valeur) else 1


def _mm2(section, langue):
    return "%s mm²" % _nb(section, _decimales(section), langue)


def _pluriel(nombre, singulier, pluriel, langue):
    return _libelle(pluriel if nombre > 1 else singulier, langue)


# ────────────────────────────────────────────────────────────────── le plan
def _chaines_servies(doc):
    """``affectationDuDocument`` puis ``chainesServies`` : une entrée par
    chaîne (numéro, nombre de panneaux, couleur, entrée), rangée par numéro ;
    sans découpage servi, UN champ au nombre réel de panneaux."""
    chaines = doc.get("chaines") if isinstance(doc.get("chaines"), list) else []
    if doc.get("chaines_reparties") and chaines:
        affectation = []
        for chaine in chaines:
            chaine = chaine if isinstance(chaine, dict) else {}
            affectation.extend([(chaine.get("numero"), chaine.get("entree"),
                                 chaine.get("couleur"))] * _entier(chaine.get("nb_panneaux")))
    else:
        affectation = [(1, None, None)] * _entier((doc.get("panneaux") or {}).get("nombre"))
    par_chaine = {}
    for numero, entree, couleur in affectation:
        if numero is None:
            continue
        if numero not in par_chaine:
            par_chaine[numero] = {"chaine": numero, "nombre": 0, "mppt": entree,
                                  "couleur": couleur if isinstance(couleur, str) and couleur else None}
        par_chaine[numero]["nombre"] += 1

    def _cle(c):
        try:
            return (0, float(c["chaine"]), "")
        except (TypeError, ValueError):
            return (1, 0.0, str(c["chaine"]))
    return sorted(par_chaine.values(), key=_cle)


def _organes(coffret, clefs, langue):
    """``organesDe`` : les organes servis du coffret, familles dans l'ordre de
    l'écran ; une famille inconnue suit, dessinée avec son titre servi."""
    servis = [o for o in ((coffret or {}).get("organes") or ()) if isinstance(o, dict)]

    def famille(organe):
        return str(organe.get("clef") or "").split("#", 1)[0]
    connus = [o for clef in clefs for o in servis if famille(o) == clef]
    inconnus = [o for o in servis if famille(o) not in _ORGANES]
    sortie = []
    for organe in connus + inconnus:
        picto, noms, roles = _ORGANES.get(famille(organe), ("sectionneur", None, None))
        titre = str(organe.get("titre") or "").strip()
        nom = noms[_rang(langue)] if noms else (titre or _libelle(famille(organe), langue))
        calibre = str(organe.get("calibre") or "").strip()
        sortie.append({"nom": _nom_en_lignes(nom), "picto": picto,
                       "detail": calibre or (roles[_rang(langue)] if roles else "")})
    return sortie


#: Nom d'organe dessiné (``NOM_MAX`` du jumeau web ``apps/web/src/lib/schemaEnBlocs.ts``) :
#: une ligne (écran ERP) ; un titre servi trop long pour la carte passe sur deux.
# Convention de DESSIN, aucun seuil électrique — décision fondateur 02/12/2026 (l'annexe
# dessine le schéma du calepinage) : signes d'un nom de 14 px dans la carte d'organe.
_NOM_MAX = 17


def _nom_en_lignes(nom):
    return _couper(nom, _NOM_MAX, 2) if len(nom) > _NOM_MAX else [nom]


def _titre_bloc(servi, cle, langue):
    """Le titre d'un bloc du côté réseau : le titre SERVI en français (celui
    de l'écran), le libellé traduit en anglais et en arabe."""
    if langue == "fr" and str(servi or "").strip():
        return str(servi).strip()
    return _libelle(cle, langue)


def _chaine_ac(doc, organes_ac, langue):
    blocs = []
    if organes_ac:
        blocs.append({"cle": "coffret_ac", "l": 196, "h": max(212, 42 + len(organes_ac) * 66),
                      "dy": 32, "ecart": 72})
    compteur = doc.get("compteur_production")
    if isinstance(compteur, dict):
        blocs.append({"cle": "compteur", "l": 104, "h": 98, "ecart": 40,
                      "titre": _couper(_titre_bloc(compteur.get("titre"), "compteur", langue), 12, 2)})
    tgbt = doc.get("tgbt")
    if isinstance(tgbt, dict):
        blocs.append({"cle": "tgbt", "l": 64, "h": 64, "ecart": 32,
                      "titre": _couper(_titre_bloc(tgbt.get("titre"), "tgbt", langue), 8, 2)})
    reseau = doc.get("reseau")
    if isinstance(reseau, dict):
        blocs.append({"cle": "reseau", "l": 140, "h": 130, "ecart": 32,
                      "titre": _couper(_libelle("reseau", langue), 12, 2),
                      "detail": _couper(_titre_reseau(str(reseau.get("titre") or ""), langue), 18, 1)})
    hors_reseau = (doc.get("cote_reseau") or {}).get("etat") == ETAT_HORS_RESEAU
    if not blocs and not hors_reseau:
        blocs = [
            {"cle": "coffret_ac", "a_calculer": True, "l": 196, "h": 212, "dy": 32, "ecart": 72,
             "titre": [_libelle("coffret_ac", langue)]},
            {"cle": "compteur", "a_calculer": True, "l": 104, "h": 98, "ecart": 40,
             "titre": [_mot("compteur", langue)]},
            {"cle": "reseau", "a_calculer": True, "l": 140, "h": 130, "ecart": 32,
             "titre": _couper(_libelle("reseau", langue), 12, 2)},
        ]
    return blocs


def _texte_onduleur(onduleur, langue):
    """``texteOnduleur`` : « 20 kW » ou « 2 × 6 kW » ; ``None`` sans puissance."""
    kw = onduleur.get("puissance_kw")
    if not _fini(kw):
        return None
    texte = "%s kW" % _nb(kw, _decimales(kw), langue)
    nombre = onduleur.get("nombre")
    return "%d × %s" % (nombre, texte) if _fini(nombre) and nombre > 1 else texte


def _rangees(chaines, compact, reparties, wc, langue):
    pas = 76 if compact else 126
    rangees = []
    for i, c in enumerate(chaines):
        y = 36 + i * pas
        n = c["nombre"]
        gap = 3 if n > 8 else 6
        tuile = min(28.0, (198.0 - gap * (n - 1)) / n)
        tuiles = n
        if tuile < 4:                                           # tuilesBornees
            tuiles, gap = min(n, _TUILES_MAX), 3
            tuile = min(28.0, (198.0 - 3 * (tuiles - 1)) / tuiles)
        mots = "%d %s" % (n, _pluriel(n, "panneau", "panneaux", langue))
        rangees.append(dict(
            c, x=16, y=y, h=72 if compact else 112, ligne=y + (42 if compact else 55),
            h_tuile=24 if compact else 40, y_detail=68 if compact else 96,
            libelle=("%s %s · %s" % (_libelle("chaine", langue), c["chaine"], mots) if reparties
                     else "%s · %s" % (_mot("champ", langue), mots)),
            detail="%d × %s Wc" % (n, _nb(wc, 0, langue)) if _fini(wc) else None,
            tuiles=tuiles, tuile=tuile, gap=gap))
    return rangees


def _liaisons_dc(rangees, entrees, coffret_dc, ox, sec_dc, langue):
    """Une liaison par chaîne, à SA couleur servie (rangée → coffret → entrée)."""
    liaisons = []
    for k, r in enumerate(rangees):
        entree, couleur = entrees[k], r["couleur"] or _TEXTE_1
        texte = " · ".join(t for t in (
            None if r["mppt"] is None else "%s %s" % (_libelle("entree", langue), r["mppt"]),
            None if sec_dc is None else _mm2(sec_dc, langue)) if t)
        if coffret_dc:
            depart = coffret_dc["x"] + coffret_dc["l"]
            liaisons.append({"cle": "c%s-a" % r["chaine"], "couleur": couleur,
                             "points": [(230, r["ligne"]), (coffret_dc["x"], r["ligne"])],
                             "etiquette": None if sec_dc is None else
                             {"x": 236, "y": r["ligne"] - 10, "lignes": [_mm2(sec_dc, langue)]}})
            liaisons.append({"cle": "c%s-b" % r["chaine"], "couleur": couleur,
                             "points": [(depart, entree), (ox, entree)],
                             "etiquette": {"x": depart + 24, "y": entree - 10, "lignes": [texte]}
                             if texte else None})
        else:
            xm = 260 + k * 12
            liaisons.append({"cle": "c%s" % r["chaine"], "couleur": couleur,
                             "points": [(230, r["ligne"]), (xm, r["ligne"]), (xm, entree), (ox, entree)],
                             "etiquette": {"x": xm + 24, "y": entree - 10, "lignes": [texte]}
                             if texte else None})
    return liaisons


def _blocs_ac(chaine_ac, ox, y_ac, sec_ac, longueur_ac, liaisons, langue):
    """Les blocs du côté réseau posés de l'onduleur vers la gauche, et leurs
    liaisons (la première porte la section et la longueur servies)."""
    lien_ac = y_ac + 123
    curseur = ox
    blocs = []
    for i, b in enumerate(chaine_ac):
        x = curseur - b["ecart"] - b["l"]
        lignes = []
        if i == 0 and not b.get("a_calculer"):
            lignes = [t for t in (None if sec_ac is None else _mm2(sec_ac, langue),
                                  None if longueur_ac is None else "%s m" % _nb(longueur_ac, 0, langue))
                      if t]
        liaisons.append({"cle": "ac%d" % i, "couleur": None, "a_calculer": bool(b.get("a_calculer")),
                         "points": [(x + b["l"], lien_ac), (curseur, lien_ac)],
                         "etiquette": {"x": x + b["l"] + 6, "y": lien_ac - 10 - (len(lignes) - 1) * 16,
                                       "lignes": lignes} if lignes else None})
        blocs.append(dict(b, x=x, y=y_ac + b["dy"] if "dy" in b else lien_ac - b["h"] / 2.0))
        curseur = x
    return blocs


def _section(liaisons_doc, cote, cle):
    valeur = (liaisons_doc.get(cote) or {}).get(cle)
    return valeur if _fini(valeur) else None


def _plan(doc, langue):
    """``planDepuisDocument`` (et ``planSchemaEnBlocs``) pour UN document, ou
    ``None`` quand rien ne permet de dessiner (aucun onduleur, aucun panneau)."""
    onduleurs = [o if isinstance(o, dict) else {} for o in (doc.get("onduleurs") or ())]
    chaines = _chaines_servies(doc)
    if not onduleurs or not chaines:
        return None
    liaisons_doc = doc.get("liaisons") or {}
    ond = onduleurs[0]

    # Côté courant alternatif, de l'onduleur vers le réseau (de droite à gauche).
    organes_ac = _organes(doc.get("coffret_ac"), _AC_ORGANES, langue)
    chaine_ac = _chaine_ac(doc, organes_ac, langue)
    ox = max(696, 16 + sum(b["l"] + b["ecart"] for b in chaine_ac))

    # Côté courant continu : chaînes, coffret, entrées de l'onduleur.
    organes_dc = _organes(doc.get("coffret_dc"), _DC_ORGANES, langue)
    compact = len(chaines) > 2
    rangees = _rangees(chaines, compact,
                       bool(doc.get("chaines_reparties")) and bool(doc.get("chaines")),
                       ((doc.get("panneaux") or {}).get("module") or {}).get("puissance_wc"), langue)
    entrees = [179 + k * (36 if compact else 50) for k in range(len(rangees))]
    coffret_dc = None
    if organes_dc:
        coffret_dc = {"cle": "coffret_dc", "x": 302, "y": 44, "l": 196,
                      "h": max(212, 42 + len(organes_dc) * 66, rangees[-1]["ligne"] + 16 - 44,
                               entrees[-1] + 16 - 44),
                      "organes": organes_dc, "detail": None}
    h_dc = max(300, 36 + len(rangees) * (76 if compact else 126),
               coffret_dc["y"] + coffret_dc["h"] + 28 if coffret_dc else 0)
    y_ac = h_dc + (24 if compact else 40)
    titre_ond = str(ond.get("designation") or "").strip()
    n_mppt = ond.get("nb_entrees")
    onduleur = {
        "x": ox, "y": 148, "l": 160, "h": y_ac + 152 - 148,
        "puissance": _texte_onduleur(ond, langue),
        "designation": ([] if re.fullmatch(r"(?i)onduleur", titre_ond or "Onduleur")
                        else _couper(_designation_affichee(titre_ond), 22, 3)),
        "entrees": (_texte_entrees(int(n_mppt), langue)
                    if _fini(n_mppt) and n_mppt > 0 else None),
    }
    liaisons = _liaisons_dc(rangees, entrees, coffret_dc, ox,
                            _section(liaisons_doc, "dc", "section_mm2"), langue)
    blocs_ac = _blocs_ac(chaine_ac, ox, y_ac, _section(liaisons_doc, "ac", "section_mm2"),
                         _section(liaisons_doc, "ac", "longueur_m"), liaisons, langue)
    if organes_ac:
        blocs_ac[0]["organes"] = organes_ac
    # Écart voulu (2) : la bande côté réseau contient le coffret le plus haut
    # (l'ATS, quatrième organe) ; 300 px, comme l'écran, jusqu'à trois organes.
    h_ac = max([300] + [b["dy"] + b["h"] + 28 for b in blocs_ac if "dy" in b])

    terre = None
    if doc.get("terre"):
        coffrets = [c for c in (coffret_dc, next((b for b in blocs_ac if b["cle"] == "coffret_ac"
                                                  and not b.get("a_calculer")), None)) if c]
        terre = {"y": y_ac + h_ac - 33, "x1": 82,
                 "descentes": [[c["x"] + c["l"] / 2.0, c["y"] + c["h"]] for c in coffrets]
                 + [[ox + 80, onduleur["y"] + onduleur["h"]]],
                 "libelle": _mot("terre_%d" % min(len(coffrets), 2), langue)}
    plan = {
        "largeur": ox + 160 + 16, "hauteur": y_ac + h_ac,
        "bandes": [{"cle": "dc", "y": 0, "h": h_dc, "libelle": _libelle("bande_dc", langue)},
                   {"cle": "ac", "y": y_ac, "h": h_ac, "libelle": _libelle("bande_ac", langue)}],
        "chaines": rangees, "coffret_dc": coffret_dc, "onduleur": onduleur,
        "blocs_ac": blocs_ac, "liaisons": liaisons, "terre": terre, "batterie": None,
    }
    _lister_onduleurs(plan, onduleurs, langue)
    if isinstance(doc.get("batterie"), dict):
        plan["batterie"] = _carte_batterie(doc["batterie"], onduleur, langue)
    _inserer_etage_mt(plan, [b for b in (doc.get("etage_mt") or ()) if isinstance(b, dict)])
    return plan


def _lister_onduleurs(plan, groupes, langue):
    """``listerOnduleurs`` : plusieurs groupes d'onduleurs, la carte les liste
    TOUS (« N × désignation · X kW »), sans total ni entrées attribués."""
    if len(groupes) < 2:
        return
    lignes = []
    for g in groupes:
        tete = " ".join(t for t in (
            "%d ×" % g["nombre"] if _fini(g.get("nombre")) else None,
            _designation_affichee(g.get("designation"))) if t)
        texte = " · ".join(t for t in (
            tete, "%s kW" % _nb_court(g["puissance_kw"], langue)
            if _fini(g.get("puissance_kw")) else None) if t)
        if texte:
            lignes.extend(_couper(texte, 22, 3))
    plan["onduleur"].update(puissance=None, entrees=None, designation=lignes)


def _carte_batterie(batterie, onduleur, langue):
    """``carteBatterie`` : la carte (bande courant continu, à gauche de
    l'onduleur) et sa liaison neutre à double flèche ; seules les lignes
    servies existent."""
    lignes = list(_couper(_designation_affichee(batterie.get("designation")), 20, 2))
    unites = batterie.get("unites")
    if _fini(unites):
        lignes.append("%s %s" % (_nb_court(unites, langue), _pluriel(unites, "unite", "unites", langue)))
    if _fini(batterie.get("capacite_kwh")):
        lignes.append("%s kWh %s" % (_nb_court(batterie["capacite_kwh"], langue),
                                     _libelle("au_total", langue)))
    if _fini(batterie.get("tension_v")):
        lignes.append("%s V" % _nb_court(batterie["tension_v"], langue))
    largeur, y = 150, 34
    x = onduleur["x"] - 24 - largeur
    cx = onduleur["x"] + onduleur["l"] / 2.0
    return {"x": x, "y": y, "l": largeur, "h": 44 + len(lignes) * 16, "lignes": lignes,
            "lien": [[x + largeur, y + 40], [cx, y + 40], [cx, onduleur["y"]]]}


def _inserer_etage_mt(plan, etage):
    """``insererEtageMt`` : l'étage moyenne tension entre le coffret côté
    réseau et le compteur, chaque bloc « à confirmer » ; le côté onduleur
    glisse vers la droite de la largeur ajoutée."""
    if not etage:
        return
    onduleur, blocs = plan["onduleur"], plan["blocs_ac"]
    k = 1 if blocs and blocs[0]["cle"] == "coffret_ac" else 0
    lien_y = plan["bandes"][1]["y"] + 123
    neufs = [{"cle": "mt-%s" % b.get("clef"), "a_confirmer": True, "l": 128, "h": 128,
              "ecart": 32, "y": lien_y - 64,
              "titre": _couper(b.get("titre"), 14, 2), "detail": _couper(b.get("detail"), 16, 2)}
             for b in etage]
    w = sum(b["l"] + b["ecart"] for b in neufs)
    ancien = onduleur["x"]
    centre = blocs[0]["x"] + blocs[0]["l"] / 2.0 if k else None
    etiquette = next((li["etiquette"] for li in plan["liaisons"] if li["cle"] == "ac0"), None)
    onduleur["x"] += w
    if plan["batterie"]:
        plan["batterie"]["x"] += w
        for point in plan["batterie"]["lien"]:
            point[0] += w
    for liaison in plan["liaisons"]:
        if liaison["couleur"]:
            liaison["points"] = [(px + w if px == ancien else px, py) for px, py in liaison["points"]]
    for b in blocs[:k]:
        b["x"] += w
    curseur = blocs[0]["x"] if k else onduleur["x"]
    for b in neufs:
        b["x"] = curseur - b["ecart"] - b["l"]
        curseur = b["x"]
    blocs[k:k] = neufs
    plan["liaisons"] = [li for li in plan["liaisons"] if not re.fullmatch(r"ac\d+", li["cle"])]
    depart = onduleur["x"]
    for i, b in enumerate(blocs):
        plan["liaisons"].append({
            "cle": "ac%d" % i, "couleur": None, "a_calculer": bool(b.get("a_calculer")),
            "points": [(b["x"] + b["l"], lien_y), (depart, lien_y)],
            "etiquette": (dict(etiquette, x=b["x"] + b["l"] + 6)
                          if i == 0 and etiquette and not b.get("a_calculer") else None)})
        depart = b["x"]
    if plan["terre"]:
        plan["terre"]["descentes"] = [[x + w, y] if (x >= ancien or x == centre) else [x, y]
                                      for x, y in plan["terre"]["descentes"]]
    plan["largeur"] += w


# ───────────────────────────────────────────────────────────────── le tracé
def _n(valeur):
    texte = ("%.2f" % float(valeur)).rstrip("0").rstrip(".")
    return "0" if texte in ("-0", "") else texte


def _rect(x, y, largeur, h, rx, fond, trait=None, epaisseur=None, tirets=None):
    sortie = ('<rect x="%s" y="%s" width="%s" height="%s" rx="%s" fill="%s"'
              % (_n(x), _n(y), _n(largeur), _n(h), _n(rx), fond))
    if trait:
        sortie += ' stroke="%s" stroke-width="%s"' % (trait, _n(epaisseur))
    if tirets:
        sortie += ' stroke-dasharray="%s"' % tirets
    return sortie + "/>"


#: Un texte qui porte de l'arabe est posé dans un enchâssement droite-à-gauche
#: (U+202B … U+202C) : les nombres et l'arabe se lisent dans le bon ordre, la
#: géométrie (ancre, gauche à droite) ne bouge pas.
_ARABE = re.compile("[؀-ۿ]")


def _texte(x, y, texte, taille, couleur=_TEXTE_1, poids="400", ancre="start"):
    texte = str(texte)
    if _ARABE.search(texte):
        texte = "\u202b%s\u202c" % texte
    return ('<text x="%s" y="%s" font-size="%s" font-weight="%s" fill="%s" text-anchor="%s">%s</text>'
            % (_n(x), _n(y), _n(taille), poids, couleur, ancre, escape(texte, quote=True)))


def _lignes(x, y, lignes, pas, taille, couleur=_TEXTE_1, poids="400", ancre="start"):
    return "".join(_texte(x, y + i * pas, t, taille, couleur, poids, ancre)
                   for i, t in enumerate(lignes))


def _trait(points, couleur, epaisseur, tirets=None):
    sortie = ('<polyline points="%s" fill="none" stroke="%s" stroke-width="%s"'
              % (" ".join("%s,%s" % (_n(x), _n(y)) for x, y in points), escape(couleur, quote=True),
                 _n(epaisseur)))
    return sortie + (' stroke-dasharray="%s"/>' % tirets if tirets else "/>")


_ARITE = MappingProxyType({"M": 2, "L": 2, "T": 2, "H": 1, "V": 1, "C": 6, "S": 4, "Q": 4, "A": 7, "Z": 0})
_JETONS = re.compile(r"[MLHVCSQTAZmlhvcsqtaz]|-?(?:\d+\.?\d*|\.\d+)")


def _decale(commande, rang, valeur, dx, dy):
    """La valeur ``rang`` d'une commande ABSOLUE, décalée de (dx, dy)."""
    if commande == "H" or (commande == "A" and rang == 5) or (commande not in "HVA" and rang % 2 == 0):
        return valeur + dx
    if commande == "V" or (commande == "A" and rang == 6) or (commande not in "HVA" and rang % 2 == 1):
        return valeur + dy
    return valeur


def _decaler(d, dx, dy):
    """Le chemin ``d`` posé en (dx, dy) : les commandes ABSOLUES sont décalées,
    les relatives restent telles quelles (aucun ``transform`` dans le PDF)."""
    commandes = []
    for jeton in _JETONS.findall(d):
        if jeton.isalpha():
            commandes.append([jeton, []])
        elif commandes:
            commandes[-1][1].append(float(jeton))
    sortie = []
    for commande, valeurs in commandes:
        arite = _ARITE[commande.upper()]
        if commande.isupper() and arite:
            valeurs = [_decale(commande, i % arite, v, dx, dy) for i, v in enumerate(valeurs)]
        sortie.append(commande + " ".join(_n(v) for v in valeurs))
    return "".join(sortie)


def _picto(nom, dx, dy, epaisseur=1.8):
    """Un pictogramme de ``_PICTOS`` posé en (dx, dy), trait ``--cal-texte-1``
    arrondi, sans remplissage (``.csch-picto`` / ``.csch-picto-fin``)."""
    style = ('fill="none" stroke="%s" stroke-width="%s" stroke-linecap="round" '
             'stroke-linejoin="round"' % (_TEXTE_1, _n(epaisseur)))
    sortie = []
    for forme in _PICTOS[nom]:
        if forme[0] == "rect":
            _f, x, y, largeur, h, rx = forme
            sortie.append('<rect x="%s" y="%s" width="%s" height="%s" rx="%s" %s/>'
                          % (_n(x + dx), _n(y + dy), _n(largeur), _n(h), _n(rx), style))
        elif forme[0] == "cercle":
            _f, cx, cy, r = forme
            x0, y0 = cx + dx - r, cy + dy
            sortie.append('<path d="M%s %sA%s %s 0 1 0 %s %sA%s %s 0 1 0 %s %sZ" %s/>'
                          % (_n(x0), _n(y0), _n(r), _n(r), _n(x0 + 2 * r), _n(y0), _n(r), _n(r),
                             _n(x0), _n(y0), style))
        else:
            sortie.append('<path d="%s" %s/>' % (_decaler(forme[1], dx, dy), style))
    return "".join(sortie)


def _boite(x, y, largeur, h):
    """``.csch-boite`` : blanche, rayon 16, filet à 14 % (l'ombre de l'écran
    n'est pas reproduite : aucun filtre dans le PDF)."""
    return _rect(x, y, largeur, h, 16, _SURFACE, _FILET_FORT, 1)


def _pointe(x, y, ux, uy):
    """La flèche du ``<marker>`` de l'écran (``M0 1L10 5L0 9z``, 6 × un trait
    de 2 px, centrée sur l'extrémité) en chemin explicite ; ``(ux, uy)`` = le
    sens de la pointe (``auto-start-reverse`` : inversé au début)."""
    def _p(a, b):
        return (x + (a - 5) * 1.2 * ux - (b - 5) * 1.2 * uy,
                y + (a - 5) * 1.2 * uy + (b - 5) * 1.2 * ux)
    (x1, y1), (x2, y2), (x3, y3) = _p(0, 1), _p(10, 5), _p(0, 9)
    return ('<path d="M%s %sL%s %sL%s %sZ" fill="%s"/>'
            % (_n(x1), _n(y1), _n(x2), _n(y2), _n(x3), _n(y3), _TEXTE_2))


def _coffret(titre, boite):
    x, y, largeur, h = boite["x"], boite["y"], boite["l"], boite["h"]
    sortie = [_boite(x, y, largeur, h), _texte(x + 12, y + 28, titre, 14, poids="600")]
    if boite.get("detail"):
        sortie.append(_lignes(x + 12, y + 50, boite["detail"], 16, 12, _TEXTE_2))
    for i, organe in enumerate(boite.get("organes") or ()):
        oy = y + 42 + i * 66
        sortie.append(_rect(x + 12, oy, largeur - 24, 56, 10, _PAPIER))
        sortie.append(_picto(organe["picto"], x + 20, oy + 16))
        # Positions du jumeau web (``SchemaEnBlocs.astro::organesDessin``) : nom à
        # +20 (pas 16) ; un nom sur deux lignes descend le détail d'une ligne et
        # ne lui en laisse qu'une.
        noms = organe["nom"]
        sortie.append(_lignes(x + 54, oy + 20, noms, 16, 14, poids="600"))
        sortie.append(_lignes(x + 54, oy + 36 + (len(noms) - 1) * 16,
                              _couper(organe["detail"], 19, 1 if len(noms) > 1 else 2), 14, 12, _TEXTE_2))
    return "".join(sortie)


def _onduleur(o, langue):
    lignes = list(o["designation"]) + ([o["entrees"]] if o["entrees"] else [])
    total = 88 + (28 if o["puissance"] else 0) + 22 + max(0, len(lignes) - 1) * 16 + 10 + 22
    icone = o["y"] + max(16, (o["h"] - total) / 2.0)
    cx = o["x"] + o["l"] / 2.0
    titre = icone + 88
    puissance = titre + 28 if o["puissance"] else None
    designation = (puissance if puissance is not None else titre) + 22
    pilule = designation + max(0, len(lignes) - 1) * 16 + 10
    sortie = [_boite(o["x"], o["y"], o["l"], o["h"]), _picto("onduleur", cx - 32, icone, 2),
              _texte(cx, titre, _libelle("onduleur", langue), 16, poids="600", ancre="middle")]
    if puissance is not None:
        sortie.append(_texte(cx, puissance, o["puissance"], 20, poids="600", ancre="middle"))
    sortie.append(_lignes(cx, designation, lignes, 16, 12, _TEXTE_2, ancre="middle"))
    sortie.append(_rect(cx - 64, pilule, 128, 22, 11, _SURFACE_2))
    sortie.append(_texte(cx, pilule + 15, _libelle("conversion", langue), 12, _TEXTE_2, ancre="middle"))
    return "".join(sortie)


def _sens(dx, dy):
    norme = math.hypot(dx, dy) or 1.0
    return dx / norme, dy / norme


def _batterie(b, langue):
    (x0, y0), (x1, y1) = b["lien"][0], b["lien"][1]
    (x2, y2), (x3, y3) = b["lien"][-2], b["lien"][-1]
    return "".join((
        _trait(b["lien"], _TEXTE_2, 2),
        _pointe(x0, y0, *_sens(x0 - x1, y0 - y1)),             # début : sens inversé
        _pointe(x3, y3, *_sens(x3 - x2, y3 - y2)),
        _boite(b["x"], b["y"], b["l"], b["h"]),
        _picto("batterie", b["x"] + 12, b["y"] + 10),
        _texte(b["x"] + 44, b["y"] + 24, _libelle("batterie", langue), 14, poids="600"),
        _lignes(b["x"] + 12, b["y"] + 52, b["lignes"], 16, 12, _TEXTE_2)))


def _bloc_a_calculer(b, langue):
    cx = b["x"] + b["l"] / 2.0
    titre = b.get("titre") or []
    y0 = b["y"] + (b["h"] - (len(titre) * 17 + 18)) / 2.0
    return "".join((
        _rect(b["x"], b["y"], b["l"], b["h"], 16, "none", _TEXTE_3, 1.5, "6 4"),
        _lignes(cx, y0 + 14, titre, 17, 14, _TEXTE_2, "600", "middle"),
        _texte(cx, y0 + len(titre) * 17 + 14, _libelle("a_calculer", langue), 12, _TEXTE_2,
               ancre="middle")))


def _bloc_ac(b, langue):
    if b.get("a_calculer"):
        return _bloc_a_calculer(b, langue)
    if b["cle"] == "coffret_ac":
        return _coffret(_libelle("coffret_ac", langue), b)
    cx = b["x"] + b["l"] / 2.0
    titre, detail = b.get("titre") or [], b.get("detail") or []
    icone = 0 if (b["cle"] == "tgbt" or b.get("a_confirmer")) else 40
    marge = 6 if icone else 0
    y0 = b["y"] + (b["h"] - (icone + marge + len(titre) * 17 + len(detail) * 16)) / 2.0
    sortie = [_boite(b["x"], b["y"], b["l"], b["h"])]
    if b["cle"] == "compteur":
        sortie.append(_picto("compteur", cx - 18, y0 + 2, 2))
    if b["cle"] == "reseau":
        sortie.append(_picto("reseau", cx - 18, y0, 2))
    sortie.append(_lignes(cx, y0 + icone + marge + 14, titre, 17, 14, poids="600", ancre="middle"))
    sortie.append(_lignes(cx, y0 + icone + marge + len(titre) * 17 + 12, detail, 16, 12, _TEXTE_2,
                          ancre="middle"))
    if b.get("a_confirmer"):
        sortie.append(_rect(cx - 46, b["y"] + b["h"] - 30, 92, 22, 11, _SURFACE_2))
        sortie.append(_texte(cx, b["y"] + b["h"] - 15, _libelle("a_confirmer", langue), 12, _TEXTE_2,
                             ancre="middle"))
    return "".join(sortie)


def _chaine(c):
    couleur = escape(c["couleur"] or _TEXTE_1, quote=True)
    sortie = [_rect(c["x"] + 8, c["y"] + 11, 12, 12, 3, couleur),
              _texte(c["x"] + 26, c["y"] + 22, c["libelle"], 14, poids="600")]
    for i in range(c["tuiles"]):
        sortie.append(_rect(c["x"] + 8 + i * (c["tuile"] + c["gap"]), c["y"] + 32, c["tuile"],
                            c["h_tuile"], 2, couleur, _TEXTE_1, 2))
    if c["detail"]:
        sortie.append(_texte(c["x"] + 8, c["y"] + c["y_detail"], c["detail"], 12, _TEXTE_2))
    return "".join(sortie)


def _terre(terre):
    tirets = 'fill="none" stroke="%s" stroke-width="2" stroke-dasharray="6 4"' % _TEXTE_3
    x_max = max(x for x, _y in terre["descentes"])
    sortie = ['<path d="M%s %sH%s" %s/>' % (_n(terre["x1"]), _n(terre["y"]), _n(x_max), tirets)]
    sortie.extend('<path d="M%s %sV%s" %s/>' % (_n(x), _n(y), _n(terre["y"]), tirets)
                  for x, y in terre["descentes"])
    sortie.append('<path d="%s" fill="none" stroke="%s" stroke-width="2" stroke-linecap="round"/>'
                  % (_decaler(_PICTOS["terre"][0][1], terre["x1"] - 14, terre["y"]), _TEXTE_3))
    return "".join(sortie)


def _trace(plan, langue):
    """Les éléments, dans l'ordre de ``SchemaEnBlocs``."""
    largeur = float(plan["largeur"])
    sortie = []
    for bande in plan["bandes"]:
        sortie.append(_rect(0.5, bande["y"] + 0.5, largeur - 1, bande["h"] - 1, 18, _BANDE))
        sortie.append(_texte(16, bande["y"] + 22, bande["libelle"], 12, _TEXTE_2, "600"))
    if plan["terre"]:
        sortie.append(_terre(plan["terre"]))
    for liaison in plan["liaisons"]:
        if liaison["couleur"]:
            sortie.append(_trait(liaison["points"], liaison["couleur"], 2.5))
        elif liaison.get("a_calculer"):
            sortie.append(_trait(liaison["points"], _TEXTE_3, 2, "6 4"))
        else:
            sortie.append(_trait(liaison["points"], _TEXTE_1, 2.5))
    for liaison in plan["liaisons"]:
        if liaison["etiquette"]:
            e = liaison["etiquette"]
            sortie.append(_lignes(e["x"], e["y"], e["lignes"], 16, 12, poids="600"))
    sortie.extend(_chaine(c) for c in plan["chaines"])
    if plan["coffret_dc"]:
        sortie.append(_coffret(_libelle("coffret_dc", langue), plan["coffret_dc"]))
    sortie.append(_onduleur(plan["onduleur"], langue))
    if plan["batterie"]:
        sortie.append(_batterie(plan["batterie"], langue))
    sortie.extend(_bloc_ac(b, langue) for b in plan["blocs_ac"])
    if plan["terre"]:
        sortie.append(_texte(plan["terre"]["x1"] + 20, plan["terre"]["y"] + 19,
                             plan["terre"]["libelle"], 12, _TEXTE_2, "600"))
    return "".join(sortie)


def rendre_schema_blocs_svg(doc, langue="fr", largeur_px=None, hauteur_max_px=None):
    """Le schéma en blocs du calepinage pour UN document ``schema_electrique``,
    en SVG (texte), ou ``""`` quand il n'y a rien à dessiner (aucun onduleur
    ou aucun panneau servi).

    ``largeur_px`` : largeur affichée ; ``hauteur_max_px`` : hauteur affichée
    au plus — le dessin ENTIER est alors réduit (jamais un élément retiré ni
    déformé : le ``viewBox`` reste celui du dessin, à l'échelle 1 de l'écran).
    Sans l'une ni l'autre, la taille de l'écran (px CSS)."""
    if not isinstance(doc, dict):
        return ""
    langue = langue if langue in _LANGUES else "fr"
    plan = _plan(doc, langue)
    if plan is None:
        return ""
    largeur, hauteur = float(plan["largeur"]), float(plan["hauteur"])
    echelle = float(largeur_px) / largeur if largeur_px else 1.0
    if hauteur_max_px and hauteur * echelle > float(hauteur_max_px):
        echelle = float(hauteur_max_px) / hauteur
    police = ("Noto Sans Arabic, DM Sans, Helvetica, Arial, sans-serif" if langue == "ar"
              else "DM Sans, Helvetica, Arial, sans-serif")
    return ('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 %s %s" width="%s" height="%s" '
            'font-family="%s" data-schema="electrique" data-dessin="blocs">%s</svg>'
            % (_n(largeur), _n(hauteur), _n(largeur * echelle), _n(hauteur * echelle),
               escape(police, quote=True), _trace(plan, langue)))
