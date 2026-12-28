"""Le schéma et la conception imprimés à l'annexe technique PV46 (sortis d'``electrical_service``, trop grand) : le
dessin de l'option rangée, une page par option (D-ACAL-166), et la liste qui compte les organes dessinés (K1)."""

from . import electrical_service as es


def _rendre_schema_de_l_annexe(devis, document, langue, largeur_px, hauteur_max_px):
    """Fondateur 02/12/2026 — le dessin de l'annexe PV46 : le schéma EN BLOCS
    du calepinage (``core/electrique/schema_blocs_svg``) pour un devis OUVERT
    (``regles_calcul.schema_ats_srm_ouvert`` : tout devis, envoyé compris —
    D-ACAL-194) ; l'ancien dessin, octet pour octet, pour un devis envoyé avant
    la coupure ET signé électroniquement avant son retrait (``hauteur_max_px``
    ne le touche pas)."""
    from apps.ventes.domain.regles_calcul import schema_ats_srm_ouvert
    if schema_ats_srm_ouvert(devis):
        from core.electrique.schema_blocs_svg import rendre_schema_blocs_svg
        return rendre_schema_blocs_svg(document, langue, largeur_px, hauteur_max_px)
    from core.electrique.schema_electrique import rendre_schema_electrique_svg
    return rendre_schema_electrique_svg(document, langue, largeur_px)


def rendre_schema_electrique_du_devis(devis, **dessin):
    """Le SVG seul de :func:`annexe_du_devis`, ``""`` sans schéma dessinable."""
    return annexe_du_devis(devis, **dessin)["sld_svg"]


def annexe_du_devis(devis, *, langue="fr", largeur_px=None, hauteur_max_px=None):
    """``{electrical_design, sld_svg}`` de l'annexe d'une page.

    SCHEL-B4 — le SVG du schéma électrique de l'option RANGÉE (celle que
    l'annexe PV46 dessine aujourd'hui), ou ``""``, et la conception rangée avec un bordereau
    aux organes de CE dessin (``bordereau_du_dessin``). Comme la planche d'hier
    (PVFCH-ANNEXE), une option sans étude dessinable n'imprime AUCUN schéma —
    jamais le champ sans découpage sur une pièce technique. Lecture pure.
    Dessin : :func:`_rendre_schema_de_l_annexe` (``hauteur_max_px`` : la
    hauteur au plus du dessin en blocs d'un devis ouvert)."""
    from core.electrique.schema_electrique import OPTIONS, SOURCE_LIGNES_DEVIS

    from apps.ventes.quote_engine.annexe_options import bordereau_du_dessin

    design = getattr(devis, "electrical_design", None)
    variante = next((v for v, imposee in es._variantes_du_schema(devis) if not imposee), None)
    if variante is None:
        return {"electrical_design": design, "sld_svg": ""}
    documents = {cle: None for cle in OPTIONS}
    documents[es._cle_option(variante)] = es._document_de_l_option(devis, variante, False, False)[0]
    doc = documents[es._cle_option(variante)]
    if not doc or doc.get("source") == SOURCE_LIGNES_DEVIS:
        return {"electrical_design": design, "sld_svg": ""}  # testé AVANT toute fusion du calepinage
    try:
        es._chaines_du_calepinage(devis, documents)
    except es._LECTURE_CALEPINAGE_RATEE:
        es.logger.warning("SCHEL-B4 : chaînes du calepinage illisibles pour %s",
                          getattr(devis, "reference", "?"), exc_info=True)
    doc = documents[es._cle_option(variante)]
    return {"electrical_design": bordereau_du_dessin(design, doc),
            "sld_svg": _rendre_schema_de_l_annexe(devis, doc, langue, largeur_px, hauteur_max_px)}


def annexes_par_option(devis, *, langue="fr", largeur_px=None, hauteur_max_px=None):
    """D-ACAL-166 — l'annexe PV46 d'un devis à deux options : une page par
    option, ``[{option, electrical_design, sld_svg}]`` dans l'ordre des options
    (sans, puis avec), SEULEMENT quand le devis porte l'entrée rangée à l'envoi
    (D-ACAL-158) et que les DEUX options ont une conception RANGÉE dessinable
    (D-ACAL-140 : jamais un calcul à la lecture). Sinon ``[]`` : l'annexe reste
    celle d'aujourd'hui, octet pour octet. Chaînes du calepinage par option
    (D-ACAL-141). Lecture pure, ne lève pas sur une donnée absente. Dessin :
    :func:`_rendre_schema_de_l_annexe`."""
    from core.electrique.schema_electrique import OPTIONS, SOURCE_LIGNES_DEVIS

    from apps.ventes.quote_engine.annexe_options import bordereau_du_dessin

    from apps.ventes.conceptions_options import _conceptions_figees
    figees = _conceptions_figees(devis)
    if not figees:
        return []
    documents, origines = es._documents_du_devis(devis, False, avec_calepinage=True)
    designs = {es._cle_option(v): (figees.get(es._cle_option(v), {}).get("design") if imposee
                                   else es.conception_electrique_stockee(devis))
               for v, imposee in es._variantes_du_schema(devis)}
    rangees = [cle for cle in OPTIONS if (documents.get(cle) or {}).get("source") not in (None, SOURCE_LIGNES_DEVIS)
               and origines.get(cle) == es._ORIGINE_RANGEE and designs.get(cle)]
    if len(rangees) < 2:
        return []
    return [{"option": cle, "electrical_design": bordereau_du_dessin(designs[cle], documents[cle]),
             "sld_svg": _rendre_schema_de_l_annexe(devis, documents[cle], langue, largeur_px,
                                                   hauteur_max_px)}
            for cle in rangees]
