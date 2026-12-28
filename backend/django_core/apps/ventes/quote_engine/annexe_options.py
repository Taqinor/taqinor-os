"""D-ACAL-166 (fondateur, 26/11/2026) — l'annexe technique PV46 d'un devis à
deux options : UNE PAGE PAR OPTION.

Le builder (``artefacts_rendu._annexes_par_option``) ne sert ``annexes_options``
— ``[{option, electrical_design, sld_svg}]``, une entrée par option dont la
conception est RANGÉE (D-ACAL-158, jamais un calcul à la lecture, D-ACAL-140) —
que pour un devis qui porte les deux conceptions rangées et dont l'annexe est
demandée. Sans cette clé (tout devis envoyé avant, tout devis à une option),
l'annexe est la page unique d'hier, octet pour octet : ``page_annexe_technique``
est appelée exactement comme avant. Chaque page imprime le schéma, la
nomenclature et les repères « chaînes / régime » de SON option, et son titre dit
l'option (« Sans batterie », ou le libellé de l'option 2 servi par le builder,
traduits comme partout dans le PDF). Le moteur ne fait que RENDRE (règle #4) :
aucun montant n'entre ici.
"""
import logging
import re

logger = logging.getLogger(__name__)

#: 297 mm en px CSS, et la hauteur de la page de MESURE (jamais rendue au client).
_HAUTEUR_A4_PX = 297 * 96 / 25.4
_HAUTEUR_DE_MESURE_MM = 6000


def nombre_pages_annexe(options) -> int:
    """Pages de l'annexe quand elle est rendue : une par option rangée sur un
    devis à deux options, sinon la page unique d'aujourd'hui."""
    options = list(options or [])
    return len(options) if len(options) >= 2 else 1


def _titre(g, option) -> str:
    """« — <nom de l'option> » dans la langue du document."""
    libelle = "Sans batterie" if option == "sans_batterie" else g.LIBELLE_AVEC
    return " — " + g._esc(g.i18n_labels.nom_option(libelle, g.LANGUE_SORTIE))


def pages_annexe_technique(g) -> str:
    """Le HTML de l'annexe du document chargé dans le moteur ``g`` (le module
    ``generate_devis_premium``, lu à l'appel). K1 (lot 93) — quand ``g.ANNEXE_MESUREE``, une nomenclature qui dépasse
    la page passe sur une page de plus, comptée dans le total de pages, au lieu d'être coupée."""
    options = list(g.ANNEXES_OPTIONS or [])
    if nombre_pages_annexe(options) == 1:
        options = [None]
    pages = []
    for o in options:
        choix = ((g.ELECTRICAL_DESIGN or {}, g.SLD_SVG or "", "") if o is None else
                 (o.get("electrical_design") or {}, o.get("sld_svg") or "", _titre(g, o.get("option"))))
        pages += _pages_mesurees(g, *choix) if g.ANNEXE_MESUREE else [g.page_annexe_technique(*choix)]
    en_plus = len(pages) - len(options)
    g.PAGES_TOTAL, g.PAGE3_NUM = g.PAGES_TOTAL + en_plus, g.PAGE3_NUM + en_plus
    return "".join(pages)


def bordereau_du_dessin(design, document):
    """K1 (lot 93) — la conception ``design`` avec un bordereau qui compte les MÊMES organes côté réseau que le dessin
    ``document`` imprimé au-dessus : l'inverseur ATS, organe de dessin, y a sa ligne et compte dans le coffret (ARM1).
    Une COPIE pour l'annexe, la conception rangée n'est pas réécrite ; sans ATS dessiné, ``design`` lui-même."""
    organes = ((document or {}).get("coffret_ac") or {}).get("organes") or ()
    ats = next((o for o in organes if o.get("clef") == 'ats'), None)
    if ats is None or not (design or {}).get("bom"):
        return design
    lignes, rang = [], None
    for ligne in design["bom"]:
        nom = str(ligne.get("designation") or "")
        if nom.startswith("ARM1"):
            ligne = dict(ligne, spec=re.sub(r"(\d+)( organe\(s\) AC)", lambda m: "%d%s" % (int(m[1]) + 1, m[2]),
                                            str(ligne.get("spec") or ""), count=1))
            rang = len(lignes) if rang is None else rang
        lignes.append(ligne)
        if nom.startswith(("QAC", "PAC", "DDR")):
            rang = len(lignes)
    lignes.insert(len(lignes) if rang is None else rang,
                  dict(dict.fromkeys(design["bom"][0]), categorie="Protection", designation=ats["titre"],
                       quantite=ats["quantite"], unite="u", spec="bascule automatique réseau / secours"))
    return dict(design, bom=lignes)


def _pages_mesurees(g, design, svg, titre) -> list:
    """Les pages d'UNE annexe : la page d'hier quand elle tient, sinon la nomenclature répartie, aucune ligne perdue
    (la troncature à ``BOM_MAX_LIGNES`` n'a alors plus lieu). Mesure impossible (pas de WeasyPrint) : la page d'hier."""
    reste = [li for li in design.get("bom") or [] if isinstance(li, dict)]
    pages = []
    while True:
        n = len(reste)
        while True:
            page = g.page_annexe_technique(dict(design, bom=reste[:n]), svg, titre, n)
            trop = _lignes_en_trop(g, page)
            if trop is None:
                return [g.page_annexe_technique(design, svg, titre)]
            if not trop or n <= 1:
                break
            n = max(1, n - trop)
        pages.append(page)
        reste = reste[n:]
        if not reste:
            return pages
        design, svg = {"parametres": design.get("parametres"), "chaines": design.get("chaines")}, ""


def _lignes_en_trop(g, page_html):
    """MESURE : combien de lignes de la liste retirer pour que le contenu finisse au-dessus du pied (0 : il tient ;
    ``None`` : rien de mesurable). Composée sur une page très haute : WeasyPrint jette ce qui dépasse le bas."""
    try:
        from weasyprint import HTML
        haute = "@page{size:210mm %dmm;margin:0}.page{height:%dmm !important}" % ((_HAUTEUR_DE_MESURE_MM,) * 2)
        doc = HTML(string="<html %s><head><style>%s%s</style></head><body>%s</body></html>" % (
            g._attributs_langue_html(), g.CSS, haute, page_html)).render()
        blocs = [b for b in _boites(doc.pages[0]._page_box) if b.element_tag == "div"]
        page = next(b for b in blocs if (b.element.get("class") or "") == "page")
        corps, pied = page.children[-2:]
        bas = max(b.position_y + b.margin_height() for b in corps.children) + corps.padding_bottom
        depasse = bas + pied.margin_height() - _HAUTEUR_A4_PX
        hauteurs = [b.height for b in _boites(corps) if b.element_tag == "tr"][1:]
    except Exception:  # noqa: BLE001 — un PDF ne casse jamais sur une mesure (D-ENF22-BLE001)
        logger.warning("K1 : annexe technique non mesurée (mode dégradé)", exc_info=True)
        return None
    trop = 0
    while depasse > 0 and trop < len(hauteurs):
        trop += 1
        depasse -= hauteurs[-trop]
    return trop


def _boites(boite):
    yield boite
    for enfant in getattr(boite, "children", ()):
        yield from _boites(enfant)
