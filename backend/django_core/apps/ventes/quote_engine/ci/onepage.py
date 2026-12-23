"""Le UNE-PAGE d'un devis commercial ou industriel (moteur legacy
``generate_devis_premium``) : les morceaux propres au C&I, en fonctions
PURES (données et libellés en entrée, valeur ou fragment HTML en sortie), et
les drapeaux de rendu du une-page lus par ``rib_devis_final.drapeaux_rendu``.

Rendu SEUL — aucun calcul d'argent, aucun statut touché (règle #4). Seule
exceptions à « aucun accès base » : :func:`drapeau_une_page_sans_economie` lit
la signature du devis et l'instant de mise en service de sa règle,
:func:`drapeau_pdf_lot10_rendu` la signature d'un devis marqué et l'instant
de mise en service de sa règle (lectures seules, une requête au plus chacune).
``chiffres`` est ``chiffres_cles(synthese_ci)`` (``None`` hors C&I : chaque
fonction rend alors la valeur résidentielle d'hier, octet pour octet).
"""
from __future__ import annotations

import logging


logger = logging.getLogger(__name__)


def drapeau_pdf_lot10_rendu(devis, data):
    """ACAL1217 (reprise) + D-ACAL-181 (plus aucune coupure datée) + ACAL2059 (D-ACAL-221) —
    ``{'pdf_lot10_neuf': True}`` posé dans la charge utile SEULEMENT là où il change le rendu,
    une-page ou agricole (ses deux lecteurs : ``legacy_onepage``, ``agricole.pages``) : étude vide
    (tout devis, sans lire de date) ou étude marquée par la migration 0164 d'un devis sans
    signature électronique ANTÉRIEURE à la mise en service de la règle (``regles_calcul.
    marque_pdf_lot10`` : marque ignorée ; signé après, il a lu ce texte et sa copie signée le garde).
    Ailleurs, ``{}`` : la charge utile et son empreinte ne bougent pas d'un octet (étude saisie non
    marquée, devis marqué ET signé avant l'instant, document complet). La signature n'est lue que
    pour un devis marqué. Sa présence change l'empreinte des données : le PDF stocké est re-rendu à
    la régénération."""
    from apps.ventes.domain.regles_calcul import marque_pdf_lot10, signe_avant_pdf_lot10
    d = data if isinstance(data, dict) else {}
    marche = str(getattr(devis, "mode_installation", None) or d.get("mode_installation") or "").strip().lower()
    if d.get("pdf_mode") != "onepage" and marche != "agricole":
        return {}
    if d.get("etude") and marque_pdf_lot10(d.get("etude"), lambda: signe_avant_pdf_lot10(devis)) is not False:
        return {}
    return {"pdf_lot10_neuf": True}


#: ACAL1220 — drapeau de rendu : la vignette d'économie du une-page résidentiel omise.
CLE_SANS_ECONOMIE = "une_page_sans_economie"


def drapeau_une_page_sans_economie(devis, data):
    """ACAL1220 (D-AGNR-6, D-ACAL-45) — ``{CLE_SANS_ECONOMIE: True}`` pour un une-page résidentiel
    d'avant le niveau 15 sans consommation connue (``residential.renderer.ancrage_reel_absent``, la
    condition du premium) : ``generate_devis_premium._economies_sans_ancrage`` omet alors la vignette.
    Sans coupure datée (D-ACAL-181) ; un devis accepté ou signé AVANT la mise en service de cette
    règle garde son rendu (D-ACAL-194, reprise B1 : ``regles_calcul.accepte_ou_signe_avant_retrait``,
    instant enregistré par ``selectors_deploiement``) ; accepté ou signé après, l'économie ne revient
    jamais. ``{}`` ailleurs : charge utile et empreinte inchangées. Le niveau 15 a déjà sa règle
    (ACAL1033). La signature n'est lue qu'en dernier, pour le seul cas visé."""
    from apps.ventes.domain.regles_calcul import (
        REGLES_POSE_REELLE_2111, accepte_ou_signe_avant_retrait, instant_une_page_sans_economie, regles_au_moins,
    )
    from ..residential.renderer import ancrage_reel_absent
    d = data if isinstance(data, dict) else {}
    marche = str(d.get("mode_installation") or getattr(devis, "mode_installation", None) or "").strip().lower()
    if (devis is None or d.get("pdf_mode") != "onepage" or marche not in ("", "residentiel")
            or regles_au_moins(devis, REGLES_POSE_REELLE_2111) or not ancrage_reel_absent(d)
            or accepte_ou_signe_avant_retrait(devis, instant_une_page_sans_economie)):
        return {}
    return {CLE_SANS_ECONOMIE: True}


def pdf_historique_lot10(etude, neuf=False):
    """Rendre le texte d'AVANT le lot 10 ? Le drapeau ``neuf`` du builder
    (:func:`drapeau_pdf_lot10_rendu`) porte le fait « marque ignorée » : sans lui,
    une étude vide ou marquée (devis signé, charge utile hors builder) garde le
    texte reçu, à l'octet ; la marque n'est lue que par ``regles_calcul.marque_pdf_lot10``."""
    from apps.ventes.domain.regles_calcul import marque_pdf_lot10
    if not isinstance(etude, dict):
        return True
    if not etude:
        return not neuf
    return bool(marque_pdf_lot10(etude, signe=not neuf))


def adresse(adresse_esc, ville_esc, historique=True):
    """ACAL1217 — l'adresse du une-page : jointe à la ville sans répéter un
    morceau (``theme.join_meta``, comme ``couverture.identite_client``) ;
    ``historique`` : l'adresse brute d'hier, octet pour octet."""
    if historique:
        return adresse_esc
    from ..residential import theme
    return theme.join_meta(adresse_esc, ville_esc, sep=", ")


def lire_synthese(data, mode_installation):
    """``(synthese_ci, chiffres_cles)`` d'un devis commercial / industriel,
    ``(None, None)`` hors C&I. CIQ210 — une synthèse illisible ⇒ dicts VIDES
    ⇒ vignettes omises, jamais un repli sur la production par ville ou
    l'économie BT/60 %."""
    if str(mode_installation or "").strip().lower() not in (
            "commercial", "industriel"):
        return None, None
    try:
        from .synthese import chiffres_cles, synthese_ci
        synthese = synthese_ci(data) or {}
        chiffres = chiffres_cles(synthese)
        from .couverture import economie_en_avant_ttc
        ttc = economie_en_avant_ttc(dict(data, ci_synthese=synthese), "ci")
        if ttc is not None:  # R92-16
            chiffres["economie_en_avant_ttc_mad"] = ttc
        return synthese, chiffres
    except Exception:  # noqa: BLE001 — un rendu ne casse jamais ici (D-ENF22-BLE001)
        logger.warning("ci.onepage.lire_synthese : erreur ignorée (mode "
                       "dégradé)", exc_info=True)
        return {}, {}


def _doc(langue, libelles):
    """La langue et les libellés du document sous la forme que lisent les
    morceaux partagés des couvertures C&I (``ci.couverture``)."""
    return {"langue_sortie": langue, "libelles_document": libelles}


def kwc(kwc_txt, L, chiffres):
    """AMOT84 — « 65,32 kWp » dans un une-page C&I anglais (comme son
    titre) ; « 65,32 kWc » en français et en résidentiel."""
    if chiffres is None:
        return f"{kwc_txt} kWc"
    return L("res_n_kwc").format(n=kwc_txt)


def unite_kwc(L, chiffres):
    """AMOT84 — l'unité du « Prix par kWc » (« MAD/kWp » en anglais)."""
    return "kWc" if chiffres is None else L("res_n_kwc").format(n="").strip()


def unite_kwh_an(langue, L):
    """AMOT84 — « kWh/yr » en anglais ; « kWh/an » français inchangé."""
    return " kWh/an" if langue == "fr" else L("ci_unite_kwh_an")


def annees(texte_unite, langue, valeur):
    """CPDF — « ans » du une-page C&I accordé au nombre (arabe « سنة » hors
    3..10 ans entiers), la règle des couvertures C&I."""
    from .couverture import annees_accordees
    return annees_accordees(texte_unite, langue, valeur)


def legende_retour(chiffres, L):
    """AMOT86 (D-ACI-2=a) — postes hors total : sous l'économie, la légende
    de la couverture (sur quel prix le retour sera calculé), sinon ''."""
    if not (chiffres or {}).get("postes_hors_total"):
        return ""
    return ('<div style="font-size:5pt;font-weight:600;'
            'text-transform:none;letter-spacing:0;margin-top:1px;">'
            + L("ci_retour_prix_complet") + "</div>")


def argent(valeur, fnum):
    """AMOT126 (C-AMOT-VER4-040) — l'argent ENTIER du une-page C&I :
    ``montants.fmt_dirhams`` (moitié vers le haut, séparateur de la langue),
    comme la couverture C&I ; devis avant le niveau 12 : ``fnum`` d'hier."""
    try:
        from ..montants import fmt_dirhams, regles_0411_historique
    except ImportError:  # exécution directe du moteur depuis son dossier
        from montants import fmt_dirhams, regles_0411_historique
    return fnum(valeur) if regles_0411_historique() else fmt_dirhams(valeur)


def economie_ttc(chiffres, fnum, L):
    """AMOT95 — base « deux » : sous l'économie HT, « soit N MAD TTC » (la
    TTC servie par ``chiffres_cles``), sinon ''."""
    ttc = (chiffres or {}).get("economie_annuelle_ttc_mad")
    if ttc is None:
        return ""
    return ('<div style="font-size:5pt;font-weight:600;text-transform:none;'
            f'letter-spacing:0;margin-top:1px;">{L("ci_soit")} {argent(ttc, fnum)} '
            f'MAD {L("ci_ttc")}</div>')


def economie_en_avant(chiffres, fnum, L):
    """``(base, « soit … » en dessous, montant mis en avant)`` de la vignette
    économies. R92-16 — statut TVA inconnu (:func:`lire_synthese`) : la TTC
    SERVIE en grand, la HT dessous ; sinon la présentation d'avant."""
    ttc = (chiffres or {}).get("economie_en_avant_ttc_mad")
    valeur = chiffres["economie_annuelle_mad"]
    if ttc is None:
        return (chiffres.get("base_economie"),
                economie_ttc(chiffres, fnum, L), argent(valeur, fnum))
    soit = ('<div style="font-size:5pt;font-weight:600;text-transform:none;'
            f'letter-spacing:0;margin-top:1px;">{L("ci_soit")} '
            f'{argent(valeur, fnum)} MAD {L("ci_ht")}</div>')
    return "TTC", soit, argent(ttc, fnum)


def totaux_hors_total(totaux_html, chiffres, synthese, langue, libelles,
                      couleurs):
    """AMOT86 (D-ACI-2=a) — une-page C&I dont des postes restent « à chiffrer
    après la visite » : le bloc de totaux porte le TITRE servi de la
    couverture (``titre_investissement`` : « Investissement hors postes à
    chiffrer après la visite ») et, sous le total, UNE ligne qui nomme ces
    postes sans montant (``ligne_postes_hors_total``). Sans poste : le bloc
    tel quel, octet pour octet. ``couleurs`` = (titre, ligne)."""
    if not (chiffres or {}).get("postes_hors_total"):
        return totaux_html
    from .couverture import ligne_postes_hors_total, titre_investissement
    navy, gris = couleurs
    doc = _doc(langue, libelles)
    base = ((synthese or {}).get("argent") or {}).get("base")
    return (f'<div style="font-size:8pt;font-weight:800;color:{navy};'
            f'margin-bottom:2px;">'
            f'{titre_investissement(doc, synthese, base)}</div>'
            + totaux_html
            + f'<div style="font-size:6.5pt;color:{gris};margin-top:3px;'
              f'line-height:1.3;">'
              f'{ligne_postes_hors_total(doc, synthese)}</div>')


def telephone(brut, chiffres, historique=True):
    """AMOT92 — une-page C&I : le téléphone mis en forme comme sur les
    couvertures (« +212 6 61 23 45 93 ») ; ACAL1217 — le résidentiel aussi,
    sauf ``historique`` (devis envoyé : le brut reçu)."""
    if chiffres is None and historique:
        return brut
    from .couverture import format_telephone
    return format_telephone(brut)
