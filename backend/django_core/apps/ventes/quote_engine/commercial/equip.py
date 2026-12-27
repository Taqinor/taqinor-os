# flake8: noqa
# D-ENF22 : exception de fichier entier signée — moteur de devis vendoré (règle #4 de CLAUDE.md), non réécrit pour le lint.
"""quote_engine commercial — PAGE 2 (équipements + totaux + bloc catégorie).

``build(ctx) -> str`` returns the INNER HTML of one A4 page (no wrapper/footer).
CSS tables only. Classes prefixed ``c2-`` (+ ``c2b-`` for the category block CSS,
whose markup is emitted by ``categories.category_block``). RULE #4 : jamais de
prix_achat/marge — on ne rend que designation/quantité/P.U. HT/TVA %/Total HT.
QJR615 — les lignes sont en HT (prix_unit_ht, remise de ligne déjà incluse par le
builder) : la somme des Total HT imprimés est le « Sous-total HT » de la chaîne.
"""
from . import categories
# QA-FIGURES — ancres ``data-figure`` masquées À CÔTÉ des chiffres client
# (aucune chaîne existante ne change) — voir ``quote_engine/figures.py``.
from ..figures import ancre
from ..ci.mentions import texte_revente
from ..ci.synthese import chiffres_cles, libelle_poste
# CIQ333 — libellés STRUCTURELS dans la langue du document.
from ..ci.blocs import bloc_option_avec, langue as _langue, libelle as _libelle
from ..ci.blocs import phrase_depart_une_batterie  # fondateur 19/11/2026
from ..ci.installation import lignes_client
from ..ci.tableau import sous_lignes_html  # R2 — détail du tableau AC/DC
from ..sequence import sequence_affichage
from ..montants import decimale
from .. import premium_base


def _num(v, default=0.0):
    try:
        f = float(v)
        return f if f == f else default
    except (TypeError, ValueError):
        return default


# ── CIQ317 — densité adaptative de la page équipements ─────────────────────
#: Paliers ``(police pt, padding vertical px, interligne)`` du tableau, des
#: totaux et des blocs sous le tableau. Palier 0 = le rendu d'hier, octet pour
#: octet. Le renderer choisit le premier palier qui TIENT, mesuré sur le rendu
#: réel (``deborde``) ; si le dernier déborde encore, il refuse le devis
#: (``Unsupported('nomenclature trop longue')``) et le dispatch prend le repli
#: NOMMÉ (QJR235) — jamais une ligne, un total ou une option perdue.
PALIERS_DENSITE = (None, (7.5, 4, 1.25), (6.8, 2.5, 1.15), (6.0, 1.2, 1.05))
#: Bande de pied fixe des pages premium (``theme`` › ``.foot``, 13 mm).
PIED_MM = 13.0
_PX_PAR_MM = 96 / 25.4


def css_densite(palier):
    """Surcharge CSS du palier ``palier`` (``''`` au palier 0)."""
    if not palier or palier >= len(PALIERS_DENSITE):
        return ""
    pt, pad, lh = PALIERS_DENSITE[palier]
    return (
        "<style>.c2-tot{display:block;}.c2-tot-sp{display:none;}"
        ".c2-tot-box{display:block;width:45%;margin-left:55%;}"
        f".c2-sec{{font-size:{pt + 5:g}pt;}}"
        f".c2-tbl{{margin-top:4px;font-size:{pt:g}pt;line-height:{lh:g};}}"
        f".c2-tbl th,.c2-tbl td{{padding:{pad:g}px 6px;}}"
        f".c2-mq{{font-size:{max(pt - 1.5, 5):g}pt;"
        + ("display:inline;margin-left:4px;" if palier >= 2 else "") + "}"
        f".c2-tot{{margin-top:{pad:g}px;}}"
        f".c2-tot-tbl{{font-size:{pt:g}pt;}}"
        f".c2-tot-tbl td{{padding:{max(pad - 1, 1):g}px 8px;}}"
        f".c2-tot-ttc td{{font-size:{pt + 3:g}pt;padding-top:{pad:g}px;}}"
        f".c2-note,.c2-inj{{margin-top:{pad:g}px;font-size:{pt:g}pt;}}"
        f".c2b{{margin-top:{pad + 2:g}px;padding:{pad + 2:g}px 10px;}}"
        f".c2b-li{{font-size:{pt:g}pt;margin-top:1px;line-height:{lh:g};}}"
        "</style>")


def _boites_texte(boite, dans_pied=False):
    element = getattr(boite, "element", None)
    classes = ""
    if element is not None and hasattr(element, "get"):
        classes = element.get("class") or ""
    pied = dans_pied or "foot" in classes.split()
    if type(boite).__name__ == "TextBox" and not pied:
        yield boite
    for enfant in getattr(boite, "children", None) or []:
        yield from _boites_texte(enfant, pied)


def deborde(page):
    """Vrai quand un TEXTE de la page (hors pied) descend sous le haut de la
    bande de pied : la page fixe en ``overflow:hidden`` le couperait en
    silence. ``page`` : une page de ``HTML(...).render().pages``."""
    limite = page.height - PIED_MM * _PX_PAR_MM
    for boite in _boites_texte(page._page_box):
        if boite.position_y + boite.margin_height() > limite + 0.5:
            return True
    return False


def _tient(html, doc):
    """AMOT36 — le document a EXACTEMENT ses pages et AUCUNE page ne coupe
    un texte sous le haut de la bande de pied (toutes les pages, pas
    seulement la page équipements)."""
    attendu = html.count('<div class="page">')
    return (len(doc.pages) == attendu
            and not any(deborde(page) for page in doc.pages))


def pdf_adaptatif(d, build_html, rendre, index_page=1):
    """Les octets PDF au PREMIER palier de densité qui tient, ou ``None``
    quand même le dernier déborde (le renderer lève alors ``Unsupported``).
    ``rendre(html)`` : le document WeasyPrint rendu par le RENDERER — aucun
    import WeasyPrint ici (ARC11).

    AMOT36 (C-AMOT-046) — la mesure porte sur TOUTES les pages
    (``index_page`` n'est plus lu ; gardé pour la signature). Au-delà du
    dernier palier, la liste VARIABLE des conditions (``cgv_ci`` / puces
    société) est TRONQUÉE avec un renvoi déclaré (« suite des conditions :
    proposition en ligne », ``ci.blocs.puces_conditions``) avant tout
    refus — jamais une bande légale, une signature ou un financement coupés."""
    doc = document_adaptatif(d, build_html, rendre)
    return None if doc is None else doc.write_pdf()


def document_adaptatif(d, build_html, rendre):
    """Le document RENDU que livre :func:`pdf_adaptatif` (pages exactes,
    rien sous le pied), ou ``None`` — la MÊME décision, pour qu'un test de
    pages mesure le PDF livré et non le HTML du palier 0."""
    for palier in range(len(PALIERS_DENSITE)):
        donnees = d if palier == 0 else dict(d, _palier_equip=palier)
        doc = _rendu_tenu(donnees, build_html, rendre)
        if doc is not None:
            return doc
    from ..ci.blocs import puces_conditions
    dernier = len(PALIERS_DENSITE) - 1
    n = len(puces_conditions(d))
    for garder in range(n - 1, -1, -1):
        donnees = dict(d, _palier_equip=dernier, _cgv_max=garder)
        # CPDF — la page 1 ne perd jamais son graphique parce que la page 2
        # est longue : seuls les blocs cédables des pages 2+ cèdent.
        donnees["_sans_graphiques"] = _cedables_hors_page1(
            build_html(dict(donnees, _sans_graphiques=frozenset())))
        html = build_html(donnees)
        doc = rendre(html)
        if _tient(html, doc):
            return doc
    return None


def _sans_phrase_pointe(block, d=None):
    """CPDF6 — la phrase « Le soir et la nuit… » (ou, batterie servie, « Batterie
    de N kWh utiles… ») est imprimée page 1 : la case catégorie de la page 2
    ne la répète pas ; sans autre ligne, la case entière est retirée."""
    import html as _html
    import re
    from ..ci import mentions
    from ..ci.couverture import note_pointe
    phrases = {_html.unescape(t) for tab in (
        mentions.TEXTES_POINTE_SANS, mentions.TEXTES_POINTE_SANS_OPTION_AVEC,
        mentions.TEXTES_POINTE_AVEC_NON_CHIFFREE) for t in tab.values()}
    if d is not None:
        # La phrase EXACTE de la page 1 de ce document (variante « en couvre
        # N % », phrase batterie chiffrée, langue du document).
        cle = "com" if d.get("com_synthese") else "ind"
        phrases.add(_html.unescape(str(note_pointe(d, cle) or "")).strip())
    motif = re.compile(r'<div class="c2b-li">(.*?)</div>', re.S)
    reste = [m for m in motif.findall(block or "")
             if _html.unescape(m).strip() not in phrases]
    if len(reste) == len(motif.findall(block or "")):
        return block
    if not reste:
        return ""
    return motif.sub(lambda m: m.group(0) if _html.unescape(m.group(1)).strip()
                     not in phrases else "", block)


def _rendu_tenu(donnees, build_html, rendre):
    """Le document rendu s'il TIENT (pages exactes, rien sous le pied) ;
    sinon, AMOT90 — s'il porte des graphiques optionnels (``data-graphique``,
    ``ci.graphiques``), le MÊME document sans eux (``_sans_graphiques``)
    avant de toucher à la densité : un graphique ne pousse jamais une page
    de plus ni ne coupe un texte. ``None`` si rien ne tient."""
    html = build_html(donnees)
    doc = rendre(html)
    # Une page qui déborde peut aussi POUSSER une page de plus : le
    # document ne tient que s'il a exactement ses pages et rien de coupé.
    if _tient(html, doc):
        return doc
    if 'data-graphique="' not in html or donnees.get("_sans_graphiques"):
        return None
    # Page de trop (ou de moins) : on ne sait pas quelle page a poussé. Les
    # blocs de la PAGE 1 (énergie mois par mois, prochaines étapes) ne cèdent
    # qu'APRÈS ceux des pages 2+ — devis DEV-202611-0037 (13/11/2026) : la
    # page 2 trop longue faisait perdre son graphique à la page 1 alors que
    # retirer la seule fiche d'installation de la page 2 suffisait. Rien ne
    # tient ainsi ⇒ la suite d'avant, à l'identique.
    if not _pages_exactes(html, doc):
        tenu, _html = _ceder_dans_l_ordre(donnees, build_html, rendre, html,
                                          doc, garder=_cedables_page1(html))
        if tenu is not None:
            return tenu
    # Les blocs cédables des pages qui débordent cèdent dans l'ORDRE
    # ``ORDRE_CEDABLES``, chaque retrait RE-MESURÉ ; enfin tous.
    tenu, html = _ceder_dans_l_ordre(donnees, build_html, rendre, html, doc)
    if tenu is not None:
        return tenu
    if 'data-graphique="' not in html:
        return None
    html = build_html(dict(donnees, _sans_graphiques=_cedables_hors_page1(html)))
    doc = rendre(html)
    if _tient(html, doc):
        return doc
    html = build_html(dict(donnees, _sans_graphiques=True))
    doc = rendre(html)
    return doc if _tient(html, doc) else None


def _ceder_dans_l_ordre(donnees, build_html, rendre, html, doc,
                        garder=frozenset()):
    """``(doc, html)`` : les blocs cédables des pages qui débordent cèdent
    dans l'ordre ``ORDRE_CEDABLES``, chaque retrait RE-MESURÉ, sauf ceux de
    ``garder`` ; ``doc`` est ``None`` si rien ne tient (``html`` = le dernier
    essai)."""
    retires = frozenset()
    for etape in ORDRE_CEDABLES:
        candidats = (_cedables_des_pages_debordantes(html, doc) - retires
                     - garder)
        ajout = candidats if etape is None else candidats & etape
        if not ajout:
            continue
        retires = retires | ajout
        html = build_html(dict(donnees, _sans_graphiques=retires))
        doc = rendre(html)
        if _tient(html, doc):
            return doc, html
    return None, html


def _pages_exactes(html, doc):
    """Le rendu a-t-il autant de pages que le HTML en déclare ?"""
    return len(list(getattr(doc, "pages", None) or [])) == \
        html.count('<div class="page">')


def _cedables_page1(html):
    """Les noms ``data-graphique`` posés sur la page 1."""
    import re
    segments = html.split('<div class="page">')[1:]
    return frozenset(re.findall(r'data-graphique="([\w-]+)"', segments[0])
                     if segments else ())


def _cedables_hors_page1(html):
    """CPDF — les noms ``data-graphique`` posés sur les pages 2 et suivantes
    (la page 1 garde les siens)."""
    import re
    segments = html.split('<div class="page">')[1:]
    return frozenset(nom for s in segments[1:]
                     for nom in re.findall(r'data-graphique="([\w-]+)"', s))


#: AMOT90/AMOT94 — l'ORDRE dans lequel les blocs cédables (``data-graphique``)
#: des pages qui débordent cèdent leur place, chaque retrait re-mesuré :
#: 1. l'énergie mois par mois (un dessin : le texte porte ses chiffres) ;
#: 2. la courbe du cumul (le tableau des 25 ans porte déjà le cumul) ;
#: 3. (``None``) tout autre bloc cédable encore posé sur une page qui
#:    déborde — tableau des hypothèses, fiche « Votre installation en bref »,
#:    rangée des prochaines étapes ;
#: 4. D-ACAL-167 — la ligne courte « Bases du calcul » du document industriel
#:    (``industriel.bases_courtes``), posée seulement une fois le tableau des
#:    hypothèses cédé : si elle ne tient pas, son retrait rend EXACTEMENT le
#:    document de l'étape 3 (aucun autre bloc perdu) ; étape sans candidat
#:    (tout autre document) ⇒ sautée, rien ne change ;
#: puis, en dernier recours, tous les blocs cédables du document.
ORDRE_CEDABLES = (frozenset({"energie_mensuelle"}),
                  frozenset({"courbe_cumul"}), None,
                  frozenset({"bases_courtes"}))


def _cedables_des_pages_debordantes(html, doc):
    """Les noms ``data-graphique`` posés sur les pages qui débordent (toutes
    les pages quand le document a une page de trop ou de moins : on ne sait
    plus laquelle a poussé)."""
    import re
    segments = html.split('<div class="page">')[1:]
    pages = list(getattr(doc, "pages", None) or [])
    if len(pages) == len(segments):
        segments = [s for s, page in zip(segments, pages) if deborde(page)]
    return frozenset(nom for s in segments
                     for nom in re.findall(r'data-graphique="([\w-]+)"', s))


def rangees_hors_total(d, L, navy, muted, wash):
    """AMOT86 (D-ACI-2=a) — les postes « à chiffrer après la visite » restés
    hors total : une ligne chacun sous un intertitre, « à chiffrer après la
    visite technique » SANS montant (jamais un 0), hors de la chaîne de
    totaux. Aucun poste ⇒ ''."""
    from ..ci.couverture import postes_echappes, postes_hors_total, \
        roles_client
    postes = postes_echappes(postes_hors_total(
        d.get("com_synthese") or d.get("ind_synthese")))
    if not postes:
        return ""
    roles = roles_client(d)
    mention = L("ci_a_chiffrer_apres_visite",
                "à chiffrer après la visite technique")
    rangees = (
        f'<tr><td class="c2-d" colspan="5" style="font-weight:700;'
        f'color:{navy};text-transform:uppercase;letter-spacing:.5px;'
        f'background:{wash};">'
        + L("ci_postes_hors_total",
            "Postes à chiffrer après la visite technique (hors total)")
        + '</td></tr>')
    for poste in postes:
        nom = libelle_poste(poste, roles)
        qte = poste.get("quantite")
        rangees += (
            f'<tr><td class="c2-d">{nom[:1].upper() + nom[1:]}</td>'
            f'<td class="c2-q">{f"{qte:g}" if qte else ""}</td>'
            f'<td class="c2-p" colspan="3" style="font-style:italic;'
            f'color:{muted};">{mention}</td></tr>')
    return rangees


def _rangees_installation(d, L, fmt):
    """AMOT93 — ``[(libellé, valeur)]`` de la fiche « Votre installation en
    bref » : lignes du devis (modules, onduleurs) et ``synthese_ci``
    (nombre de modules et kWc servis, kW AC de la composition, type de pose
    et surface disponible déclarés) — rien d'estimé ici."""
    from apps.ventes import solar_classification as sc
    from core.product_roles import LIBELLES_TYPES_POSE
    synthese = d.get("com_synthese") or d.get("ind_synthese") or {}
    systeme = synthese.get("systeme") or {}
    installation = synthese.get("installation") or {}
    items = [it for it in d.get("all_items") or []
             if _num(it.get("quantite")) > 0]
    rangees = []
    # Lecteurs en aval (constat 4) — le rôle RANGÉ de l'item d'abord, aux seuls
    # devis que la coupure ouvre (``classe_par_role`` posé par le moteur) ;
    # sinon, ou sans rôle : l'expression d'hier.
    from apps.ventes.domain import classe_ligne as cl

    def _classe(it, classe, repli):
        if classe == cl.PANNEAU and it.get("prestation"):
            return False
        declaree = (cl.classe_du_role(it.get("role_devis"))
                    if d.get("classe_par_role") else None)
        return cl.verdict(declaree, classe, repli)

    panneaux = [f'{_num(it.get("quantite")):g} × {it.get("designation")}'
                for it in items if _classe(it, cl.PANNEAU, lambda it=it: cl.item_de_panneau(it))]
    if panneaux:
        watt = _num(d.get("watt_par_panneau"), None)
        kwc = premium_base.kwc_str(systeme.get("kwc"), "")
        rangees.append((L("ci_inst_modules", "Modules"), " · ".join(
            [", ".join(panneaux)]
            + ([L("ci_inst_wc", "{w} Wc par module", w=f"{watt:g}")]
               if watt else [])
            + ([L("ci_inst_kwc_total", "{kwc} kWc au total", kwc=kwc)]
               if kwc else []))))
    # Devis DEV-202611-0080 (19/11/2026) — un organe du tableau de protection
    # qui NOMME son onduleur (« Disjoncteur AC 32 A 4P — sortie Onduleur
    # réseau… », ``role_ci`` du tableau) n'est pas un onduleur.
    from apps.ventes.moteur_ci.composition import ROLES_TABLEAU_CI
    onduleurs = [f'{_num(it.get("quantite")):g} × {it.get("designation")}'
                 for it in items if _classe(it, cl.ONDULEUR, lambda it=it: sc.is_inverter(
                     it.get("designation") or ""))
                 and it.get("role_ci") not in ROLES_TABLEAU_CI]
    # AMOT93 — le total AC SERVI par ``synthese_ci.installation`` (jamais
    # recalculé ici) ; absent ⇒ aucun total imprimé.
    kw_ac = _num(installation.get("kw_ac_total"), None)
    if onduleurs:
        rangees.append((L("ci_inst_onduleurs", "Onduleurs"), " · ".join(
            [", ".join(onduleurs)]
            + ([L("ci_inst_kw_ac", "{kw} kW AC au total",
                  kw=decimale(f"{kw_ac:g}"))] if kw_ac else []))))
    pose = installation.get("type_pose")
    if pose in LIBELLES_TYPES_POSE:
        rangees.append((L("ci_inst_pose", "Type de pose"),
                        L(f"ci_pose_{pose}", LIBELLES_TYPES_POSE[pose])))
    surface = _num(installation.get("surface_disponible_m2"), None)
    if surface:
        rangees.append((L("ci_inst_surface", "Surface disponible (déclarée)"),
                        f"{fmt(round(surface))}&nbsp;m²"))
    return rangees


def bloc_installation(d, L, fmt, couleurs):
    """AMOT93 — la fiche technique sous le tableau des équipements, ou ''.
    Cédable (``data-graphique``) : le rendu adaptatif la retire avant de
    densifier la page. ``couleurs`` = (navy, muted, line_soft, wash)."""
    rangees = _rangees_installation(d, L, fmt)
    from ..ci.graphiques import cede
    if not rangees or cede(d, "installation"):
        return ""
    navy, muted, line_soft, wash = couleurs
    lignes = "".join(
        f'<tr><td style="color:{muted};width:24%;padding:3px 8px;'
        f'border-bottom:1px solid {line_soft};vertical-align:top;">{lib}</td>'
        f'<td style="padding:3px 8px;border-bottom:1px solid {line_soft};">'
        f'{val}</td></tr>' for lib, val in rangees)
    return (f'<div class="c2v" data-graphique="installation" '
            f'style="margin-top:12px;border-radius:12px;background:{wash};'
            f'padding:8px 6px;"><div style="font-size:9pt;font-weight:700;'
            f'color:{navy};padding:0 8px 3px 8px;">'
            + L("ci_inst_titre", "Votre installation en bref")
            + f'</div><table style="width:100%;border-collapse:collapse;'
            f'font-size:7.8pt;">{lignes}</table></div>')


def _montants_ligne(d, it):
    """``(P.U. HT, total HT)`` d'une ligne — LE helper unique
    ``montants.lignes_remisees`` (remise de ligne et globale), comme le
    tableau de l'offre seule ; aucun recalcul propre."""
    from ..montants import lignes_remisees
    (_it, _pu_cat, pu_ht, _tot_cat, total, _remisee) = lignes_remisees(
        [it], catalogue_seul=bool(d.get("regles_calcul_origine")))[0]
    return pu_ht, total


def _sous_lignes_deux(it_s, it_a, muted):
    """Le détail d'une ligne regroupée présente dans les deux options : une
    sous-ligne par composant, sa quantité « sans · avec » quand elle
    diffère (« 1 · 2 × Coffret DC »), absente d'une option ⇒ « — »."""
    def table(it):
        return {(sl.get("designation") or ""): sl for sl in (it.get("sous_lignes") or [])
                if isinstance(sl, dict)}
    s, a = table(it_s), table(it_a)
    if not s and not a:
        return ""
    noms = list(s) + [n for n in a if n not in s]

    def q(sl):
        return f"{_num(sl.get('quantite')):g}" if sl else "—"
    sortie = ""
    for nom in noms:
        qs, qa = q(s.get(nom)), q(a.get(nom))
        qte = qs if qs == qa else f"{qs}&#160;·&#160;<b>{qa}</b>"
        sortie += (f'<div class="ci-sl" style="font-size:6.5pt;color:{muted};'
                   f'font-weight:400;padding-left:6px;line-height:1.25;">'
                   f'{qte}&#160;×&#160;{nom}</div>')
    return sortie


def _rangees_totaux(L, tot, fmt_mad, ancrer):
    """La chaîne Sous-total HT → Remise → Arrondi → Total HT → TVA → Total
    TTC d'UNE option, valeurs du builder (``totaux_all`` / ``totaux`` de
    l'option), aucun recalcul ; ``ancrer`` : ancres ``data-figure`` (offre
    servie seulement)."""
    def a(cle, texte):
        return ancre(cle, texte) if ancrer else ""
    ht_brut, remise = _num(tot.get("ht_brut")), _num(tot.get("remise"))
    arrondi, ht_net = _num(tot.get("arrondi")), _num(tot.get("ht_net"))
    tva, ttc = _num(tot.get("tva")), _num(tot.get("ttc"))
    rangees = ""
    if ht_brut:
        f = fmt_mad(ht_brut)
        rangees += (f'<tr><td>{L("sous_total_ht", "Sous-total HT")}{a("sous_total_ht", f)}'
                    f'</td><td>{f} MAD</td></tr>')
    if remise > 0:
        f = fmt_mad(remise)
        rangees += (f'<tr><td>{L("remise", "Remise")}{a("remise", f)}</td>'
                    f'<td class="c2-tr">- {f} MAD</td></tr>')
    if arrondi:
        f = fmt_mad(abs(arrondi))
        rangees += (f'<tr><td>{L("arrondi", "Arrondi commercial")}{a("arrondi", f)}</td>'
                    f'<td class="c2-tr">{"- " if arrondi > 0 else "+ "}{f} MAD</td></tr>')
    for cle, fr, valeur in (("total_ht", "Total HT", ht_net), ("tva", "TVA", tva)):
        f = fmt_mad(valeur)
        rangees += f'<tr><td>{L(cle, fr)}{a(cle, f)}</td><td>{f} MAD</td></tr>'
    f = fmt_mad(ttc)
    rangees += (f'<tr class="c2-tot-ttc"><td>{L("total_ttc", "Total TTC")}{a("total_ttc", f)}'
                f'</td><td>{f} MAD</td></tr>')
    return rangees


def _phrase_mono(d, fmt_mad, couleur):
    """Fondateur 19/11/2026 — document à UNE option dont l'offre servie est
    « avec batterie » : la phrase « démarrer avec une seule batterie » sous
    ses totaux ; '' sinon (rendu d'hier)."""
    from ..ci.mentions import _batterie_servie
    return phrase_depart_une_batterie(d, fmt_mad, couleur) if _batterie_servie(d) else ""


def tableau_deux_options(d, L, fmt_mad, couleurs, items_sans):
    """Lead nada (13/11/2026, Reda) — un devis C&I à DEUX options imprime sa
    page 2 comme le résidentiel : UN tableau « Équipement des deux options »
    (une ligne présente dans les deux options porte ses deux valeurs,
    « sans · avec »), puis « Spécifique à l'option » côte à côte, puis les
    deux chaînes de totaux côte à côte. Tout est LU : lignes et totaux du
    builder (``all_items`` / ``option_batterie``), montants par
    ``lignes_remisees`` ; aucun chiffre calculé. ``None`` hors deux options
    (l'offre seule garde sa page d'avant)."""
    from ..ci.blocs import langue, texte_extension, textes_non_rentable
    from ..ci.mentions import valeur_option_avec
    bloc = d.get("option_batterie")
    tot_a = (bloc or {}).get("totaux") if isinstance(bloc, dict) else None
    if not isinstance(tot_a, dict) or _num(tot_a.get("ttc")) <= 0:
        return None
    navy, gold, muted, line_soft, wash = couleurs
    items_avec = [it for it in lignes_client(bloc.get("lignes") or [], d)
                  if isinstance(it, dict) and _num(it.get("quantite")) > 0]
    avec_par_nom = {}
    for it in items_avec:
        avec_par_nom.setdefault(it.get("designation") or "", it)
    noms_sans = {it.get("designation") or "" for it in items_sans}

    def deux(vs, va, gras=True):
        if vs == va:
            return f"<b>{va}</b>" if gras else va
        return (f'<span style="color:{muted};font-weight:400;">{vs}</span>'
                f'&#160;&#160;<b>{va}</b>')

    rows = ""
    for it in items_sans:
        nom = it.get("designation") or ""
        it_a = avec_par_nom.get(nom)
        if it_a is None:
            continue
        pu_s, tot_s = _montants_ligne(d, it)
        pu_a, tot_a_l = _montants_ligne(d, it_a)
        marque = (it.get("marque") or "").strip()
        m = f'<span class="c2-mq">{marque}</span>' if marque else ""
        q_s = f"{_num(it.get('quantite')):g}"
        q_a = f"{_num(it_a.get('quantite')):g}"
        rows += (
            f'<tr><td class="c2-d">{nom}{m}{_sous_lignes_deux(it, it_a, muted)}</td>'
            f'<td class="c2-q">{deux(q_s, q_a)}</td>'
            f'<td class="c2-p">{deux(fmt_mad(pu_s), fmt_mad(pu_a), gras=False)}</td>'
            f'<td class="c2-v">{_num(it.get("taux_tva")):g} %</td>'
            f'<td class="c2-t">{deux(fmt_mad(tot_s), fmt_mad(tot_a_l))}</td></tr>')

    def specifiques(items):
        sortie = ""
        for it in items:
            _pu, total = _montants_ligne(d, it)
            q = _num(it.get("quantite"))
            prefixe_q = f"{q:g}&#215; " if q != 1 else ""
            sortie += (f'<tr><td class="c2-d">{prefixe_q}'
                       f'{it.get("designation") or ""}'
                       f'{sous_lignes_html(it, 6.5, muted)}</td>'
                       f'<td class="c2-t">{fmt_mad(total)}&#160;{L("ci_ht", "HT")}</td></tr>')
        return sortie

    spec_s = specifiques([it for it in items_sans
                          if (it.get("designation") or "") not in avec_par_nom])
    spec_a = specifiques([it for it in items_avec
                          if (it.get("designation") or "") not in noms_sans])
    lg = langue(d)
    valeur = valeur_option_avec(d) or {}
    badge, ligne_nr = textes_non_rentable(valeur, lg)
    nom_s = L("ci_opt_sans_batterie", "Sans batterie")
    nom_a = L("ci_opt_avec_batterie", "Avec batterie")
    opt = L("ci_opt_option", "Option")
    note_nr = (f'<div style="font-size:7pt;color:{muted};padding:4px 10px 6px;">'
               f'{ligne_nr}</div>') if ligne_nr else ""
    ligne_ext = texte_extension(d, lg)  # D-HYB-5 — onduleur gardé pour l'extension
    note_nr += (f'<div style="font-size:7pt;color:{muted};padding:4px 10px 6px;">'
                f'{ligne_ext}</div>') if ligne_ext else ""
    titre_a = nom_a + (f' &mdash; <span style="font-weight:400;">{badge}</span>'
                       if badge else "")

    def carte(couleur, texte_titre, corps, pied=""):
        return (f'<td class="c2-dx-c"><div class="c2-dx-box">'
                f'<div class="c2-dx-h" style="background:{couleur};">{texte_titre}</div>'
                f'<table class="c2-tbl" style="margin-top:0;">{corps}</table>{pied}</div></td>')

    specifique = L("ci_specifique_option", "Spécifique à l'option")
    cartes_spec = ""
    if spec_s or spec_a:
        cartes_spec = (
            '<table class="c2-dx"><tr>'
            + carte(navy, f"{specifique} 1 &mdash; {nom_s}", spec_s)
            + '<td class="c2-dx-gap"></td>'
            + carte(gold, f"{specifique} 2 &mdash; {titre_a}", spec_a, note_nr)
            + '</tr></table>')
    totaux = (
        '<table class="c2-dx"><tr>'
        f'<td class="c2-dx-c"><div class="c2-dx-k" style="border-top:3px solid {navy};">'
        f'{opt} 1 &mdash; {nom_s}</div><table class="c2-tot-tbl">'
        + _rangees_totaux(L, d.get("totaux_all") or {}, fmt_mad, True)
        + '</table></td><td class="c2-dx-gap"></td>'
        f'<td class="c2-dx-c"><div class="c2-dx-k" style="border-top:3px solid {gold};">'
        f'{opt} 2 &mdash; {titre_a}</div><table class="c2-tot-tbl">'
        + _rangees_totaux(L, tot_a, fmt_mad, False)
        # Fondateur 19/11/2026 — « démarrer avec une seule batterie » ('' sans bloc).
        + '</table>' + phrase_depart_une_batterie(d, fmt_mad, navy) + '</td></tr></table>')
    entete = (
        f'<table class="c2-tbl"><tr><th>{L("designation", "Désignation")}</th>'
        f'<th class="c2-rr">{L("qte", "Qté")}</th><th class="c2-rr">{L("pu_ht", "P.U. HT")}</th>'
        f'<th class="c2-rr">{L("ci_tva_pct", "TVA %")}</th>'
        f'<th class="c2-rr">{L("total_ht", "Total HT")}</th></tr>')
    kicker = (f'<div class="c2-dx-t"><span class="c2-kicker">'
              f'{L("ci_equipement_deux_options", "Équipement des deux options")}</span>'
              f'<span class="c2-dx-l">{L("ci_deux_valeurs", "deux valeurs : sans · avec batterie")}'
              f'</span></div>')
    css = (f'<style>.c2-dx{{width:100%;border-collapse:separate;border-spacing:0;margin-top:10px;}}'
           f'.c2-dx-c{{width:49%;vertical-align:top;}}.c2-dx-gap{{width:2%;}}'
           f'.c2-dx-box{{border:1px solid {line_soft};border-radius:10px;overflow:hidden;background:#fff;}}'
           f'.c2-dx-h{{color:#fff;font-weight:700;font-size:8pt;padding:6px 10px;}}'
           f'.c2-dx-k{{font-weight:700;color:{navy};font-size:8.5pt;padding:6px 8px 2px;background:{wash};}}'
           f'.c2-dx-t{{margin-top:10px;display:table;width:100%;}}'
           f'.c2-dx-l{{display:table-cell;text-align:right;font-size:7pt;color:{muted};}}'
           '.c2-tbl th.c2-rr{white-space:nowrap;}</style>')
    return css, kicker, entete, rows, cartes_spec, totaux


def build(ctx):
    d = ctx["d"]

    def L(cle, fr, **valeurs):
        return _libelle(d, cle, fr, **valeurs)

    C = ctx["C"]
    fmt = ctx["fmt"]
    # QJR614 — prix, totaux de ligne et chaîne de totaux au centime.
    fmt_mad = ctx.get("fmt_mad") or fmt
    fonts = ctx["fonts"]

    navy, gold, green, green_bg, ink, muted, muted_2, line, line_soft, wash = premium_base.couleurs(
        C, "navy gold green green_bg ink muted muted_2 line line_soft wash")

    f_display, f_serif, f_sans = premium_base.polices(fonts)

    # Fondateur 26/10/2026 — C&I : prestations en « Installation clé en main ».
    items = [it for it in lignes_client(d.get("all_items") or [], d)
             if _num(it.get("quantite")) > 0]
    # QJR619 — sections et notes intercalées à leur ``ordre`` par la MÊME
    # fonction pure que le une-page (QJR617). Sans structure ⇒ items tels quels.
    _structure = d.get("lignes_structure") or []
    seq = (sequence_affichage(items, _structure) if _structure
           else [("item", it) for it in items])
    rows = ""
    for kind, it in seq:
        if kind == "struct":
            txt = it.get("texte", "") or ""
            if it.get("type") == "note":
                rows += (f'<tr><td class="c2-d" colspan="5" '
                         f'style="font-style:italic;color:{muted};">{txt}</td></tr>')
            else:
                rows += (f'<tr><td class="c2-d" colspan="5" '
                         f'style="font-weight:700;color:{navy};text-transform:uppercase;'
                         f'letter-spacing:.5px;background:{wash};">{txt}</td></tr>')
            continue
        qte = _num(it.get("quantite"))
        # QJR615 — P.U. HT (déjà remisé ligne par le builder) × quantité.
        # AMOT45 (C-AMOT-057) — la remise GLOBALE ligne par ligne (QJRREM),
        # par LE helper unique ``montants.lignes_remisees`` : catalogue
        # barré + P.U. remisé, Σ des totaux de ligne = Total HT.
        from ..montants import lignes_remisees
        (_it, pu_cat, pu_ht, _tot_cat, total,
         _remisee) = lignes_remisees(
            [it], catalogue_seul=bool(d.get("regles_calcul_origine")))[0]
        taux = _num(it.get("taux_tva"))
        taux_txt = f"{taux:g}\u202f%"
        marque = (it.get("marque") or "").strip()
        desig = it.get("designation") or ""
        m = f'<span class="c2-mq">{marque}</span>' if marque else ""
        rows += (
            f'<tr><td class="c2-d">{desig}{m}{sous_lignes_html(it, 6.5, muted)}</td>'
            f'<td class="c2-q">{qte:g}</td>'
            f'<td class="c2-p">'
            + (f'<span style="text-decoration:line-through;opacity:.6;">'
               f'{fmt_mad(pu_cat)}</span> ' if _remisee else '')
            + f'{fmt_mad(pu_ht)}</td>'
            f'<td class="c2-v">{taux_txt}</td>'
            f'<td class="c2-t">{fmt_mad(total)}</td></tr>')

    tot = d.get("totaux_all") or {}
    ht_brut = _num(tot.get("ht_brut"))
    remise = _num(tot.get("remise"))
    ht_net = _num(tot.get("ht_net"))
    tva = _num(tot.get("tva"))
    ttc = _num(tot.get("ttc")) or d.get("_invest_ttc") or 0
    # QA-FIGURES — chaque montant est formaté UNE fois : le texte imprimé et
    # son ancre ``data-figure`` sont la même chaîne.
    _f_remise = fmt_mad(remise)
    remise_row = (
        f'<tr><td>{L("remise", "Remise")}{ancre("remise", _f_remise)}</td>'
        f'<td class="c2-tr">- {_f_remise} MAD</td></tr>'
        if remise > 0 else "")
    # ARRONDI-100 — la baisse au palier de 100 MAD inférieur, ligne visible.
    arrondi = _num(tot.get("arrondi"))
    _f_arrondi = fmt_mad(abs(arrondi))
    arrondi_row = (
        f'<tr><td>{L("arrondi", "Arrondi commercial")}{ancre("arrondi", _f_arrondi)}</td>'
        f'<td class="c2-tr">{"- " if arrondi > 0 else "+ "}{_f_arrondi} MAD</td></tr>'
        if arrondi else "")
    _f_ht_brut = fmt_mad(ht_brut)
    _f_ht_net = fmt_mad(ht_net)
    _f_tva = fmt_mad(tva)
    _f_ttc = fmt_mad(ttc)

    # QX50 — ligne injection 82-21 (rendue SEULEMENT si l'étude la porte, avec
    # sa mention obligatoire ; jamais affichée sans la mention).
    # CIQ129 — la valeur de l'injection est celle du moteur C&I
    # (``synthese_ci.argent.revente``, la projection ``chiffres_cles`` que
    # lisent couverture et /proposition), jamais une clé d'étude écran v1.
    _syn = d.get("com_synthese") or d.get("ind_synthese") or {}
    _inj = _num(chiffres_cles(_syn)["revente_mad_an"])
    injection_html = ""
    if _inj and _inj > 0:
        # AMOT40 (C-AMOT-049) — CHAQUE mention servie par ``revente.mentions``
        # (82-21, non garanti, second compteur, TSS, tarif arrêté, art. 13),
        # dans la langue du document ; repli : la seule mention 82-21.
        from ..ci.mentions import mentions_revente
        _rev = ((_syn.get("argent") or {}).get("revente")
                if isinstance(_syn, dict) else None) or {}
        _mentions = mentions_revente(_rev.get("mentions"), _langue(d))
        _mention_txt = (" ".join(_mentions) if _mentions
                        else texte_revente(_langue(d)) + ".")
        injection_html = (
            '<div class="c2-inj"><b>+ ' + fmt(round(_inj)) + ' '
            + L("ci_mad_an", "MAD/an") + '</b> — '
            + L("ci_surplus_injecte", "surplus injecté") + '. <span class="c2-inj-m">'
            # CIQ305 — les mentions sont LUES (une table), jamais recopiées.
            + _mention_txt + '</span></div>')

    # QJR619 — « Options proposées (non incluses) » : le SEUL ``total_ttc`` du
    # builder (supplément canonique, QJR616), aucun recalcul. Sans option ⇒ ''.
    options_html = ""
    _opts = d.get("options_proposees") or []
    if _opts:
        _orows = ""
        for _o in _opts:
            _oq = _num(_o.get("quantite"))
            _oq_txt = f"{_oq:g}× " if _oq and _oq != 1 else ""
            # CIQ316 — en HT avec leur taux, comme le reste du tableau : les
            # ``total_ht`` / ``taux_tva`` / ``total_ttc`` SERVIS par le builder
            # (supplément canonique QJR616), aucun recalcul ici ; TTC en petit.
            _o_taux = _num(_o.get("taux_tva"))
            _orows += (
                f'<tr><td class="c2-d">{_oq_txt}{_o.get("designation", "")}</td>'
                f'<td class="c2-v">{_o_taux:g} %</td>'
                f'<td class="c2-t">{fmt_mad(_num(_o.get("total_ht")))} MAD {L("ci_ht", "HT")}'
                f'<div style="font-size:6.5pt;font-weight:400;">'
                f'{fmt_mad(_num(_o.get("total_ttc")))} MAD {L("ci_ttc", "TTC")}</div></td></tr>')
        options_html = (
            '<div style="margin-top:12px;"><div class="c2-kicker">'
            + L("ci_options_proposees",
                "Options propos&eacute;es (non incluses dans le total)")
            + '</div>'
            '<table class="c2-tbl"><tr><th>' + L("designation", "D&eacute;signation") + '</th>'
            '<th class="c2-rr">' + L("ci_tva_pct", "TVA %") + '</th><th class="c2-rr">'
            + L("total_ht", "Total HT") + '</th></tr>'
            f'{_orows}</table></div>')

    # CIQ330 — le bloc RENDU depuis ``synthese_ci['categorie']`` (table
    # trilingue de ``ci/categories.py``), le même contenu que /proposition.
    block = categories.category_block(
        d.get("com_category"), d.get("etude"), C, fmt,
        note_pointe=d.get("com_note_pointe") or d.get("ind_note_pointe"),
        categorie=(d.get("com_synthese") or {}).get("categorie"),
        langue=_langue(d),
        synthese=d.get("com_synthese") or d.get("ind_synthese"))

    block = _sans_phrase_pointe(block, d)

    css = f"""
<style>
.c2-root{{font-family:{f_sans};color:{ink};width:210mm;min-height:283mm;
  padding:13mm 14mm 0 14mm;background:#fff;}}
.c2-root *{{box-sizing:border-box;}}
.c2-kicker{{font-size:7.5pt;letter-spacing:2.4px;text-transform:uppercase;
  color:{muted_2};font-weight:700;}}
.c2-sec{{font-family:{f_serif};font-weight:700;font-size:16pt;color:{navy};margin-top:2px;}}
.c2-tbl{{width:100%;border-collapse:collapse;margin-top:9px;font-size:8.5pt;}}
.c2-tbl th{{text-align:left;color:{muted};font-size:7pt;text-transform:uppercase;
  letter-spacing:.4px;padding:6px 8px;border-bottom:1px solid {line};}}
.c2-tbl th.c2-rr{{text-align:right;}}
.c2-tbl td{{padding:6px 8px;border-bottom:1px solid {line_soft};vertical-align:top;}}
.c2-d{{color:{ink};}}
.c2-mq{{display:block;font-size:7pt;color:{muted_2};margin-top:1px;}}
.c2-q,.c2-p,.c2-v,.c2-t{{text-align:right;white-space:nowrap;}}
.c2-t{{font-weight:700;color:{navy};}}
.c2-tot{{margin-top:10px;display:table;width:100%;}}
.c2-note{{margin-top:8px;font-size:8pt;line-height:1.35;white-space:pre-line;}}
.c2-note b{{text-transform:uppercase;letter-spacing:.08em;font-size:7pt;margin-right:6px;}}
.c2-tot-sp{{display:table-cell;width:55%;}}
.c2-tot-box{{display:table-cell;width:45%;}}
.c2-tot-tbl{{width:100%;font-size:8.5pt;border-collapse:collapse;}}
.c2-tot-tbl td{{padding:4px 8px;}}
.c2-tot-tbl td:last-child{{text-align:right;white-space:nowrap;}}
.c2-tr{{text-align:right;}}
.c2-tot-ttc td{{border-top:2px solid {navy};font-family:{f_display};font-size:13pt;
  color:{navy};padding-top:6px;}}
/* Bloc catégorie (markup émis par categories.category_block) */
.c2b{{margin-top:14px;border:1px solid {line};border-left:4px solid {gold};
  border-radius:12px;background:{wash};padding:11px 14px;}}
.c2b-h{{font-size:9pt;font-weight:700;color:{navy};}}
.c2b-badge{{display:inline-block;margin-left:8px;background:{green_bg};color:{green};
  border-radius:20px;padding:2px 9px;font-size:7pt;font-weight:700;}}
.c2b-body{{margin-top:6px;}}
.c2b-meta{{font-size:7.5pt;color:{muted};margin-bottom:5px;}}
.c2b-li{{font-size:8pt;color:{ink};line-height:1.4;margin-top:4px;padding-left:12px;position:relative;}}
.c2b-li:before{{content:'';position:absolute;left:0;top:5px;width:6px;height:6px;
  border-radius:50%;background:{green};}}
.c2b-li b{{color:{navy};}}
.c2b-tbl{{width:100%;border-collapse:collapse;margin-top:4px;font-size:8pt;}}
.c2b-tbl td{{padding:4px 6px;border-bottom:1px solid {line_soft};vertical-align:top;}}
.c2b-tbl td:first-child{{font-weight:700;color:{navy};white-space:nowrap;width:32%;}}
.c2-inj{{margin-top:12px;border:1px solid {green_bg};border-left:4px solid {green};
  border-radius:12px;background:{green_bg};padding:9px 14px;font-size:8pt;color:{ink};line-height:1.4;}}
.c2-inj b{{color:{green};}}
.c2-inj-m{{color:{muted};font-size:7pt;}}
</style>
"""

    # QJR627 (D-QJR5-6) — le texte CLIENT du champ « Notes » (déjà échappé
    # par ``builder.echapper_textes_client``) ; vide → aucun bloc.
    _note_client = (d.get("note_client") or "").strip()
    note_html = (f'<div class="c2-note"><b>{L("ci_note", "Note")}</b>{_note_client}</div>'
                 if _note_client else "")
    # QJR668 — clauses/CGV de l'affaire gelées (déjà échappées) ; aucune → "".
    from ..clauses_cgv import bloc_clauses_html
    clauses_html = bloc_clauses_html(
        d.get("clauses_cgv"), couleur_titre=navy, couleur_texte=ink,
        langue=_langue(d))
    # Lead nada (13/11/2026, Reda) — deux options : la page du résidentiel
    # (un tableau « sans · avec », puis spécifiques et totaux côte à côte).
    duo = tableau_deux_options(d, L, fmt_mad, (navy, gold, muted, line_soft, wash), items)
    if duo is not None:
        css_duo, kicker_duo, entete_duo, rows_duo, spec_duo, totaux_duo = duo
        return f"""{css}{css_duo}{css_densite(d.get("_palier_equip"))}
<div class="c2-root">
  <div class="c2-kicker">{L("ci_votre_installation", "Votre installation")}</div>
  <div class="c2-sec">{L("ci_equipements_investissement", "Équipements &amp; investissement")}</div>
  {kicker_duo}
  {entete_duo}
    {rows_duo}{rangees_hors_total(d, L, navy, muted, wash)}
  </table>
  {spec_duo}
  {totaux_duo}
  {note_html}{clauses_html}
  {options_html}{injection_html}
  {block}
  {bloc_installation(d, L, fmt, (navy, muted, line_soft, wash))}
</div>
"""
    html = f"""{css}{css_densite(d.get("_palier_equip"))}
<div class="c2-root">
  <div class="c2-kicker">{L("ci_votre_installation", "Votre installation")}</div>
  <div class="c2-sec">{L("ci_equipements_investissement", "Équipements &amp; investissement")}</div>

  <table class="c2-tbl">
    <tr><th>{L("designation", "Désignation")}</th><th class="c2-rr">{L("qte", "Qté")}</th><th class="c2-rr">{L("pu_ht", "P.U. HT")}</th><th class="c2-rr">{L("ci_tva_pct", "TVA %")}</th><th class="c2-rr">{L("total_ht", "Total HT")}</th></tr>
    {rows}{rangees_hors_total(d, L, navy, muted, wash)}
  </table>

  <div class="c2-tot">
    <div class="c2-tot-sp"></div>
    <div class="c2-tot-box">
      <table class="c2-tot-tbl">
        <tr><td>{L("sous_total_ht", "Sous-total HT")}{ancre("sous_total_ht", _f_ht_brut)}</td><td>{_f_ht_brut} MAD</td></tr>
        {remise_row}{arrondi_row}
        <tr><td>{L("total_ht", "Total HT")}{ancre("total_ht", _f_ht_net)}</td><td>{_f_ht_net} MAD</td></tr>
        <tr><td>{L("tva", "TVA")}{ancre("tva", _f_tva)}</td><td>{_f_tva} MAD</td></tr>
        <tr class="c2-tot-ttc"><td>{L("total_ttc", "Total TTC")}{ancre("total_ttc", _f_ttc)}</td><td>{_f_ttc} MAD</td></tr>
      </table>
    </div>
  </div>

  {_phrase_mono(d, fmt_mad, navy)}{note_html}{clauses_html}
  {bloc_option_avec(d, L, fmt_mad, (navy, muted, line_soft, wash))}
  {options_html}{injection_html}
  {block}
  {bloc_installation(d, L, fmt, (navy, muted, line_soft, wash))}
</div>
"""
    return html
