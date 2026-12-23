"""AGR116 — débit de conception tiré du besoin RETENU (déclaré d'abord),
plafonné par le forage et l'autorisation ABH (noyau pur ``core.pompage``).

D-AGR-3 : le besoin retenu est le volume DÉCLARÉ (m³/j + mois), sinon le
besoin ACTUEL déclaré (débit actuel × heures ACTUELLES — jamais des heures
solaires), sinon le besoin FAO-56 d'AGR112, nommé « besoin agronomique plein ».
JAMAIS le maximum des deux : quand deux besoins existent, les deux sont servis
avec leur écart, SANS seuil (le 2× des kWh résidentiels n'est pas repris).

Débit de conception = besoin du mois critique ÷ heures-pic du profil PVGIS de ce
mois (Σ G / G_max). Plafond DUR = débit d'exploitation déclaré × part du réglage
AGR107 (s'il est saisi) et débit autorisé ABH. Contrôle de conception -5/+20 %
(bornes = la tolérance de la table AGR110, aucun autre seuil), jamais bloquant.
Autonomie = volume de réservoir DÉCLARÉ ÷ besoin (CAL155) : aucun bassin
dimensionné.

Noyau PUR : stdlib seulement, aucune dépendance Django, aucune I/O.
"""
from __future__ import annotations

from core.pompage.hydraulique import _flottant
from core.pompage.hypotheses import utilisees, valeur
from core.pompage.volumes import (JOURS_PAR_MOIS, bilan_reservoir_journalier,
                                  couverture_besoin_eau)
from core.pompage.volumes import mois_critique as mois_critique_production

NATURE_DECLARE = "declare"
NATURE_AGRONOMIQUE = "agronomique_plein"
#: AGQ1 (D-AGQ-1) — besoin DÉRIVÉ du débit souhaité déclaré par le client.
NATURE_DEBIT_SOUHAITE = "debit_souhaite"


def _fr(nombre, chiffres=None):
    """Lot 69 — un nombre imprimé dans une phrase servie, à la française :
    virgule décimale, jamais un point. ``chiffres`` fixe les décimales ;
    ``None`` garde l'écriture de ``str`` (``round(x, 2)`` → « 7,7 »)."""
    texte = ("%.*f" % (chiffres, nombre)) if chiffres is not None else str(nombre)
    return texte.replace(".", ",")


def _alerte(code, champ, message):
    return {"code": code, "champ": champ, "message": message}


def alerte_heures_superieures_24(heures_actuelles):
    """AGM5 — l'alerte (ou ``None``) d'une pompe actuelle déclarée à plus de
    24 h de pompage par jour. Le besoin reste calculé TEL QUE SAISI : jamais un
    refus, jamais un rognage — le champ fautif est nommé pour être corrigé."""
    heures = _flottant(heures_actuelles)
    if heures is None or heures <= 24:
        return None
    return _alerte(
        "heures_superieures_24", "besoin.heures_actuelles_jour",
        "Heures de pompage de la pompe actuelle supérieures à 24 h par jour "
        "(%s h saisies) : besoin calculé tel que saisi, à corriger."
        % (("%g" % heures).replace(".", ",")))


def _serie_declaree(volume_m3_jour, mois_irrigation):
    """12 valeurs m³/j : le volume déclaré sur les mois d'irrigation déclarés
    (1-12), 0 sur les autres ; sans mois déclarés, les 12 mois."""
    if mois_irrigation:
        mois = {int(m) for m in mois_irrigation if 1 <= int(m) <= 12}
    else:
        mois = set(range(1, 13))
    return [float(volume_m3_jour) if (i + 1) in mois else 0.0
            for i in range(12)]


def heures_pic(profil_horaire):
    """Heures-pic d'une journée type : Σ G / G_max (``None`` si profil nul)."""
    valeurs = [max(0.0, _flottant(g, 0.0) or 0.0) for g in profil_horaire or ()]
    pic = max(valeurs) if valeurs else 0.0
    if pic <= 0:
        return None
    return sum(valeurs) / pic


def _serie_debit_souhaite(debit, heures_pic_mois, mois_irrigation):
    """AGQ1 — 12 valeurs m³/j = débit souhaité × heures-pic de chaque mois
    (0 hors des mois d'irrigation déclarés) ; ``None`` si une heure manque."""
    if not heures_pic_mois or len(heures_pic_mois) != 12:
        return None
    heures = [_flottant(h) for h in heures_pic_mois]
    if any(h is None or h <= 0 for h in heures):
        return None
    masque = _serie_declaree(1.0, mois_irrigation)
    return [debit * h * m for h, m in zip(heures, masque)]


def besoin_retenu(*, volume_declare_m3_jour=None, mois_irrigation=None,
                  debit_actuel_m3h=None, heures_actuelles=None,
                  besoin_agronomique=None, provenance_declaree=None,
                  debit_souhaite_m3h=None, heures_pic_mois=None,
                  source_heures_pic=None):
    """D-AGR-3 — le besoin RETENU et, s'il existe, l'AUTRE besoin connu.

    ``besoin_agronomique`` = la sortie de
    :func:`core.pompage.agronomie.besoin_agronomique` (ou ``None``).
    AGQ1 (D-AGQ-1) — sans volume ni pompe actuelle déclarés, le DÉBIT
    SOUHAITÉ déclaré fait le besoin : débit × ``heures_pic_mois`` (heures-pic
    PVGIS de chaque mois, ou heures du réglage société quand
    ``source_heures_pic == 'repli'``), nature ``debit_souhaite``.
    Rend ``{m3_jour_mois, nature, source_et0, autre_besoin, provenance}`` ;
    ``m3_jour_mois`` vaut ``None`` quand aucun besoin n'est connu."""
    declare = None
    detail = None
    nature = NATURE_DECLARE
    volume = _flottant(volume_declare_m3_jour)
    if volume is not None and volume > 0:
        declare = _serie_declaree(volume, mois_irrigation)
        detail = "volume déclaré"
    else:
        debit = _flottant(debit_actuel_m3h)
        heures = _flottant(heures_actuelles)
        souhaite = _flottant(debit_souhaite_m3h)
        if debit and heures and debit > 0 and heures > 0:
            declare = _serie_declaree(debit * heures, mois_irrigation)
            detail = "débit actuel × heures actuelles de la pompe déclarée"
        elif souhaite is not None and souhaite > 0:
            declare = _serie_debit_souhaite(souhaite, heures_pic_mois,
                                            mois_irrigation)
            if declare is not None:
                nature = NATURE_DEBIT_SOUHAITE
                detail = ("dérivé du débit souhaité : débit × %s"
                          % ("heures de pompage du réglage société (repli, "
                             "sans profil PVGIS)"
                             if source_heures_pic == "repli"
                             else "heures-pic PVGIS du mois"))

    agro = None
    source_et0 = None
    if besoin_agronomique and besoin_agronomique.get("m3_jour_mois"):
        agro = [float(v) for v in besoin_agronomique["m3_jour_mois"]]
        source_et0 = besoin_agronomique.get("source_et0")

    if declare is not None:
        provenance = dict(provenance_declaree or {"origine": "saisie",
                                                  "detail": None,
                                                  "date": None})
        if not provenance.get("detail"):
            provenance["detail"] = detail
        elif nature == NATURE_DEBIT_SOUHAITE:
            provenance["detail"] = "%s (%s)" % (detail, provenance["detail"])
        autre = None
        if agro is not None:
            autre = {
                "nature": NATURE_AGRONOMIQUE,
                "m3_jour_mois": [round(v, 1) for v in agro],
                "source_et0": source_et0,
                "ecart_pointe_m3_jour": round(max(agro) - max(declare), 1),
            }
        return {"m3_jour_mois": [round(v, 1) for v in declare],
                "nature": nature, "source_et0": None,
                "autre_besoin": autre, "provenance": provenance}
    if agro is not None:
        return {"m3_jour_mois": [round(v, 1) for v in agro],
                "nature": NATURE_AGRONOMIQUE, "source_et0": source_et0,
                "autre_besoin": None,
                "provenance": {"origine": "calculee",
                               "detail": "FAO-56 (AGR112)", "date": None}}
    return {"m3_jour_mois": None, "nature": None, "source_et0": None,
            "autre_besoin": None, "provenance": None}


def controle_conception(besoin_m3_jour_mois, production_m3_jour_mois,
                        mois):
    """Contrôle -5/+20 % au mois critique (bornes de la table AGR110), et
    AGQ2 (D-AGQ-2) sur CHAQUE mois d'irrigation : ``mois_sous_tolerance`` =
    mois (1-12) de besoin > 0 dont la couverture est sous 100 % + borne basse ;
    un seul suffit pour ``couverture_insuffisante``.

    Rend ``{tolerance_pct, couverture_mois_critique_pct, statut,
    mois_sous_tolerance, source_tolerance}`` ; statut ``conforme |
    couverture_insuffisante | surdimensionnement | non_verifiable``. Jamais
    bloquant."""
    tolerance = valeur("tolerance_conception_pct")
    sortie = {
        "tolerance_pct": tolerance.en_dict(),
        "couverture_mois_critique_pct": None,
        "statut": "non_verifiable",
        "mois_sous_tolerance": [],
        "source_tolerance": ("hypotheses_pompage.json › "
                             "tolerance_conception_pct (source secondaire)"),
    }
    if not besoin_m3_jour_mois or not production_m3_jour_mois:
        return sortie
    for index in range(min(12, len(besoin_m3_jour_mois),
                           len(production_m3_jour_mois))):
        b = _flottant(besoin_m3_jour_mois[index])
        p = _flottant(production_m3_jour_mois[index])
        if b is not None and b > 0 and p is not None \
                and p / b * 100 < 100 + tolerance.min:
            sortie["mois_sous_tolerance"].append(index + 1)
    if not mois:
        return sortie
    besoin = _flottant(besoin_m3_jour_mois[mois - 1])
    prod = _flottant(production_m3_jour_mois[mois - 1])
    if besoin is None or besoin <= 0 or prod is None:
        return sortie
    couverture = prod / besoin * 100
    sortie["couverture_mois_critique_pct"] = round(couverture)
    if couverture < 100 + tolerance.min or sortie["mois_sous_tolerance"]:
        sortie["statut"] = "couverture_insuffisante"
    elif couverture > 100 + tolerance.max:
        sortie["statut"] = "surdimensionnement"
    else:
        sortie["statut"] = "conforme"
    return sortie


def conception(*, besoin, profils_horaires=None, agricole_pump_hours=None,
               debit_exploitation_m3h=None, provenance_exploitation=None,
               part_reglage_pct=None, debit_autorise_m3h=None,
               volume_autorise_m3_an=None, production_m3_jour_mois=None,
               niveau_eau_m=None, hmt_m=None, debit_actuel_m3h=None,
               pompe_actuelle_kw=None, volume_reservoir_m3=None):
    """AGR116 — débit de conception, plafonds, contrôle et alertes.

    ``besoin`` = la sortie de :func:`besoin_retenu`. ``production_m3_jour_mois``
    (AGR114, optionnelle) alimente le contrôle de conception, la couverture et
    le volume annuel simulé. Rend ``{besoin, conception, controle_conception,
    couverture_pct_mois, autonomie_reservoir_jours, alertes, hypotheses}``.
    """
    alertes = []
    cles = {"tolerance_conception_pct"}
    serie = besoin.get("m3_jour_mois") if besoin else None

    # Heures-pic par mois : profil PVGIS, sinon repli réglage société.
    heures = None
    source_heures = None
    if profils_horaires and len(profils_horaires) == 12:
        heures = [heures_pic(p) for p in profils_horaires]
        source_heures = "pvgis"
    else:
        repli = _flottant(agricole_pump_hours)
        if repli is not None and repli > 0:
            heures = [repli] * 12
            source_heures = "repli"

    mois = None
    debit_conception = None
    if serie and heures:
        meilleur = None
        for i in range(12):
            if not serie[i] or serie[i] <= 0 or not heures[i]:
                continue
            debit = serie[i] / heures[i]
            if meilleur is None or debit > meilleur:
                meilleur, mois = debit, i + 1
        debit_conception = meilleur
    elif serie is None:
        alertes.append(_alerte(
            "besoin_inconnu", "besoin.volume_declare_m3_jour",
            "Aucun besoin connu (ni volume déclaré, ni pompe actuelle, ni "
            "culture avec profil FAO-56) : débit de conception non calculé."))
    else:
        alertes.append(_alerte(
            "heures_pic_inconnues", "agricole_pump_hours",
            "Profil PVGIS indisponible et heures de pompage du réglage "
            "société non renseignées : débit de conception non calculé."))

    # Plafonds durs : forage (× part du réglage AGR107) et autorisation ABH.
    exploitation = _flottant(debit_exploitation_m3h)
    part = _flottant(part_reglage_pct)
    autorise = _flottant(debit_autorise_m3h)
    candidats = []
    if exploitation is not None and exploitation > 0:
        candidats.append(("forage", exploitation * part / 100.0
                          if part is not None and part > 0 else exploitation))
    if autorise is not None and autorise > 0:
        candidats.append(("abh", autorise))
    plafond = min(candidats, key=lambda c: c[1]) if candidats else None
    atteint = bool(plafond and debit_conception is not None
                   and debit_conception > plafond[1])
    debit_retenu = debit_conception
    if atteint:
        debit_retenu = plafond[1]
        if plafond[0] == "forage":
            alertes.append(_alerte(
                "plafond_forage", "debit_exploitation_m3h",
                "Le besoin exige %s m³/h mais le forage n'en donne que "
                "%s m³/h : débit plafonné, le besoin du mois critique ne "
                "sera pas couvert." % (_fr(debit_conception, 1), _fr(plafond[1], 1))))
        else:
            alertes.append(_alerte(
                "plafond_abh", "debit_autorise_m3h",
                "Le besoin exige %s m³/h au-delà du débit autorisé ABH "
                "(%s m³/h) : débit plafonné."
                % (_fr(debit_conception, 1), _fr(plafond[1], 1))))

    # Volume annuel simulé vs volume autorisé ABH.
    livre = None
    if production_m3_jour_mois:
        livre = [_flottant(v, 0.0) or 0.0 for v in production_m3_jour_mois]
    elif debit_retenu is not None and heures:
        livre = [debit_retenu * (h or 0.0) for h in heures]
    volume_autorise = _flottant(volume_autorise_m3_an)
    if livre is not None and volume_autorise is not None \
            and volume_autorise > 0:
        annuel = sum(v * j for v, j in zip(livre, JOURS_PAR_MOIS))
        if annuel > volume_autorise:
            alertes.append(_alerte(
                "volume_autorise_depasse", "volume_autorise_m3_an",
                "Volume annuel simulé %.0f m³ supérieur au volume autorisé "
                "ABH (%.0f m³)." % (annuel, volume_autorise)))

    # D-AGR-4 — relevé du point d'eau requis.
    if niveau_eau_m is None or exploitation is None:
        manque = [nom for nom, val in (("niveau d'eau", niveau_eau_m),
                                       ("débit du forage", exploitation))
                  if val is None]
        alertes.append(_alerte(
            "releve_point_eau_requis",
            "niveau_eau_m" if niveau_eau_m is None else "debit_exploitation_m3h",
            "Relevé du point d'eau à faire en visite avant le devis : %s "
            "inconnu." % " et ".join(manque)))

    # Incohérence physique de la pompe actuelle déclarée : même à 100 % de
    # rendement, Q × HMT × 2,725 Wh/m³/m dépasserait sa puissance (borne
    # PHYSIQUE, aucun seuil inventé).
    q_actuel = _flottant(debit_actuel_m3h)
    h = _flottant(hmt_m)
    p_actuelle = _flottant(pompe_actuelle_kw)
    if q_actuel and h and p_actuelle and q_actuel > 0 and h > 0 \
            and p_actuelle > 0:
        cles.add("energie_hydraulique_wh_par_m3_m")
        p_hydraulique_kw = (q_actuel * h
                            * valeur("energie_hydraulique_wh_par_m3_m") / 1000)
        if p_hydraulique_kw > p_actuelle:
            alertes.append(_alerte(
                "debit_actuel_incoherent", "debit_actuel_m3h",
                "Débit actuel déclaré %s m³/h à %.0f m : %s kW "
                "hydrauliques, impossible pour une pompe de %s kW — "
                "vérifier le débit." % (_fr(q_actuel, 1), h, _fr(p_hydraulique_kw, 1),
                                        _fr(p_actuelle, 1))))

    # Couverture mois par mois (production ÷ besoin, NON plafonnée).
    couverture = None
    if production_m3_jour_mois and serie:
        couverture = [
            (round(_flottant(production_m3_jour_mois[i], 0.0) / serie[i] * 100)
             if serie[i] else None) for i in range(12)]

    # AGQ2 (D-AGQ-2) — production connue : le mois critique est le mois
    # d'irrigation où production ÷ besoin est le plus bas (plus la forme du
    # profil, identique sur une saison).
    if production_m3_jour_mois and serie:
        mois_production = mois_critique_production(serie,
                                                   production_m3_jour_mois)
        if mois_production:
            mois = mois_production
    controle = controle_conception(serie, production_m3_jour_mois, mois)
    # Rejeu AGQ du 24/10 — production connue et besoin couvert (en pompant
    # plus longtemps) : l'alerte « le besoin ne sera pas couvert » serait
    # fausse ; seule la couverture mois par mois en décide.
    if production_m3_jour_mois and controle["statut"] in (
            "conforme", "surdimensionnement"):
        alertes = [a for a in alertes if a["code"] != "plafond_forage"]
    if controle["statut"] in ("couverture_insuffisante", "surdimensionnement"):
        message = ("Couverture au mois critique : %s %% (tolérance -5/+20 %%)."
                   % controle["couverture_mois_critique_pct"])
        if controle["mois_sous_tolerance"]:
            message += " Mois sous la tolérance : %s." % ", ".join(
                str(m) for m in controle["mois_sous_tolerance"])
        alertes.append(_alerte(
            controle["statut"], "conception.debit_conception_m3h", message))

    # Autonomie d'un réservoir DÉCLARÉ (CAL155) — aucun bassin dimensionné.
    autonomie = {"valeur": None, "motif": "aucun réservoir déclaré"}
    reservoir = _flottant(volume_reservoir_m3)
    if reservoir is not None and reservoir > 0:
        if serie:
            res = couverture_besoin_eau(
                besoin_m3_mois=[v * j for v, j in zip(serie, JOURS_PAR_MOIS)],
                volume_reservoir_m3=reservoir)
            autonomie = {"valeur": res["autonomie_jours"], "motif": None}
        else:
            autonomie = {"valeur": None, "motif": "besoin inconnu"}

    return {
        "besoin": besoin,
        "conception": {
            "mois_critique": mois,
            "debit_conception_m3h": (round(debit_retenu, 1)
                                     if debit_retenu is not None else None),
            "debit_besoin_m3h": (round(debit_conception, 1)
                                 if debit_conception is not None else None),
            "source_heures_pic": source_heures,
            "plafonds": {
                "debit_exploitation_m3h": exploitation,
                "provenance_exploitation": provenance_exploitation,
                "part_reglage_pct": part,
                "debit_autorise_m3h": autorise,
                "plafond_retenu_m3h": (round(plafond[1], 1)
                                       if plafond else None),
                "atteint": atteint,
            },
        },
        "controle_conception": controle,
        "couverture_pct_mois": couverture,
        "autonomie_reservoir_jours": autonomie,
        "alertes": alertes,
        "hypotheses": utilisees(cles),
    }


def _debit_max(besoin, heures):
    """(débit de conception, mois 1-12) = max besoin ÷ heures sur les mois de
    besoin, le premier en cas d'égalité ; ``(None, None)`` sans mois calculable."""
    meilleur, mois = None, None
    for index in range(12):
        b, h = _flottant(besoin[index]), _flottant(heures[index])
        if b is None or b <= 0 or h is None or h <= 0:
            continue
        if meilleur is None or b / h > meilleur:
            meilleur, mois = b / h, index + 1
    return (round(meilleur, 1) if meilleur is not None else None), mois


def comparaison_direct_reservoir(*, besoin_m3_jour_mois=None, heures_pic_mois=None,
                                 heures_demande_h=None,
                                 production_m3_jour_mois=None,
                                 volume_reservoir_m3=None):
    """ACAL814 — « pompage direct » (l'eau livrée sur la fenêtre de demande
    SAISIE) contre « avec le réservoir déclaré » (l'eau pompée sur les heures
    de soleil) : débit de conception, mois critique, jours de manque et part
    couverte (``bilan_reservoir_journalier``, réservoir 0 pour le direct, à
    production égale). Aucun prix, aucun kWc. Usage INTERNE (D-ACAL-41)."""
    besoin = list(besoin_m3_jour_mois or [])
    if len(besoin) != 12:
        return {"direct": None, "avec_reservoir": None,
                "motif": "besoin non saisi"}
    motifs = []

    def option(heures, volume):
        debit, mois = _debit_max(besoin, heures)
        bilan = bilan_reservoir_journalier(
            besoin_m3_jour_mois=besoin,
            production_m3_jour_mois=production_m3_jour_mois,
            volume_reservoir_m3=volume)
        return {"debit_conception_m3h": debit, "mois_critique": mois,
                "jours_manque": bilan["jours_manque"],
                "besoin_couvert_pct": bilan["besoin_couvert_pct"],
                "motif_bilan": bilan["motif"]}

    demande = _flottant(heures_demande_h)
    direct = None
    if demande is None or demande <= 0:
        motifs.append("fenêtre de demande non saisie")
    else:
        direct = option([demande] * 12, 0)
    volume = _flottant(volume_reservoir_m3)
    pic = list(heures_pic_mois or [])
    avec = None
    if volume is None or volume < 0:
        motifs.append("aucun réservoir déclaré")
    elif len(pic) != 12:
        motifs.append("heures de soleil équivalent non calculées")
    else:
        avec = option(pic, volume)
    return {"direct": direct, "avec_reservoir": avec,
            "motif": " ; ".join(motifs) or None}


#: ACAL819 — les deux façons SAISIES de faire tourner plusieurs pompes.
MODES_POMPES = ("ensemble", "a_tour_de_role")


def controle_pompes_par_variateur(*, pompes=None, variateur=None, mode=None):
    """ACAL819 — plusieurs pompes sur UN variateur : la SOMME des plaques
    (``ensemble``) ou la plus grosse (``a_tour_de_role``) contre la plaque du
    variateur (``pompe_kw``). kW de plaque SAISIS : aucune puissance déduite du
    CV ni du nom ; une donnée absente ⇒ ``non_verifiable`` et motif nommé."""
    sortie = {"verdict": "non_verifiable", "motif": None, "kw_demande": None,
              "kw_variateur": None, "reserve_kw": None}
    kw_variateur = _flottant((variateur or {}).get("pompe_kw"))
    plaques = [_flottant((p or {}).get("kw")) for p in pompes or ()]
    if mode not in MODES_POMPES:
        sortie["motif"] = "mode de marche non saisi (ensemble ou à tour de rôle)"
    elif not plaques:
        sortie["motif"] = "aucune pompe saisie"
    elif any(kw is None or kw <= 0 for kw in plaques):
        noms = [(p or {}).get("nom") or "pompe %d" % (i + 1)
                for i, p in enumerate(pompes) if plaques[i] is None or plaques[i] <= 0]
        sortie["motif"] = "kW de plaque non saisi : " + ", ".join(noms)
    elif kw_variateur is None or kw_variateur <= 0:
        sortie["motif"] = "plaque du variateur (kW) non publiée"
    if sortie["motif"]:
        return sortie
    demande = sum(plaques) if mode == "ensemble" else max(plaques)
    conforme = demande <= kw_variateur + 1e-9
    sortie.update(
        verdict="conforme" if conforme else "depasse",
        kw_demande=round(demande, 2), kw_variateur=round(kw_variateur, 2),
        reserve_kw=round(kw_variateur - demande, 2),  # kW restants sur la plaque du variateur
        motif=None if conforme else (
            "%s kW de pompes au-dessus des %s kW du variateur"
            % (_fr(round(demande, 2)), _fr(round(kw_variateur, 2)))))
    return sortie


# ═══════════════════════════════════════════════════════════════════════════
# AGR118 — mode ``existante`` (D-AGR-7) : la pompe déjà dans le forage est
# CONSERVÉE ; variateur et champ dimensionnés sur sa PLAQUE.
# ═══════════════════════════════════════════════════════════════════════════

NOM_POMPE_EXISTANTE = "Pompe existante conservée"
#: ACAL1259 — étiquette de la production lue sur le kW dérivé des CV.
ETIQUETTE_KW_DERIVE_DES_CV = ("puissance de plaque dérivée des CV déclarés "
                              "(kW à relever sur la plaque)")


def _cause_production_omise(declare, panneau, kw_production):
    """ACAL1259 — la VRAIE cause d'une production omise (pompe existante) :
    « sans courbe ni débit déclaré » seulement quand aucun débit n'est
    déclaré ; sinon ce qui manque vraiment."""
    if not declare:
        return ("Pompe existante sans courbe ni débit déclaré : production "
                "d'eau omise (jamais de m³/jour sans courbe).")
    if panneau is None:
        manque = "aucun panneau au catalogue, champ non dimensionné"
    elif kw_production is None:
        manque = "puissance de plaque en kW inconnue, à relever sur la plaque"
    else:
        manque = "champ non dimensionné ou ensoleillement du site indisponible"
    return ("Pompe existante, débit déclaré : production d'eau omise (%s)."
            % manque)


def _norme_plaque(plaque):
    plaque = plaque or {}
    kw = _flottant(plaque.get("kw"))
    cv = _flottant(plaque.get("cv"))
    tension = _flottant(plaque.get("tension_v"))
    phases = _flottant(plaque.get("phases"))
    courant = _flottant(plaque.get("courant_a"))
    return {"kw": kw if kw and kw > 0 else None,
            "tension_v": int(tension) if tension else None,
            "phases": int(phases) if phases else None,
            "cv": cv if cv and cv > 0 else None,
            "courant_a": courant if courant and courant > 0 else None}


def pompe_existante(*, plaque, variateurs, panneau=None,
                    besoin_m3_jour_mois=None, hmt_m=None,
                    debit_declare_m3h=None, type_pompe=None,
                    profils_horaires=None, e_d_kwh_kwc_mois=None,
                    temperatures=None, salissure_pct=None,
                    agricole_pump_hours=None, mois_critique=None,
                    coordonnees=None, reponse_pvgis=None, plafond_m3h=None, nb_impose=None):
    """AGR118 — pompe existante : aucune ligne pompe, variateur sur la plaque.

    * ``nb_impose`` : panneaux dessinés dans l'atelier (P99-12) ;
    * ``plaque`` : ``{kw, tension_v, phases, cv, courant_a}`` (saisie ou
      relevé de visite D-AGR-4) ;
    * variateur = :func:`core.pompage.champ.choisir_variateur` sur le kW
      PLAQUE, parmi les variateurs dont la SORTIE (tension, phases) égale la
      plaque (:func:`core.pompage.selection.variateurs_compatibles_plaque`) ;
      plaque triphasée 220 V sans fiche publiant cette sortie ⇒ variateur
      220 V proposé avec l'alerte « compatibilité à vérifier sur la fiche » ;
    * kW plaque absent (CV seul) ⇒ alerte « kW de plaque à relever », AUCUN
      variateur choisi : la conversion 0,7355 ne sert qu'à l'affichage ;
    * champ = AGR115 ; production : courbe inconnue ⇒ ``None``, sauf débit
      DÉCLARÉ de la pompe actuelle ⇒ estimation étiquetée (AGR114) ;
    * ACAL1259 (toujours actif, D-ACAL-181) : CV seul + débit déclaré ⇒ la
      production et le champ lisent le kW dérivé des CV, étiqueté
      :data:`ETIQUETTE_KW_DERIVE_DES_CV`.

    Rend ``{pompe, variateur, prix_a_renseigner, puissance_retenue, champ,
    production, alertes, hypotheses}`` (formes du contrat
    ``etude_pompage_preview.json``).
    """
    from core.pompage.champ import (
        choisir_variateur, dimensionner_champ, fiche_saisie,
        phases_sortie_variateur, tension_sortie_variateur,
    )
    from core.pompage.selection import (
        TENSION_MONO_V, TENSION_TRI_V, kw_normalise_depuis_cv, prix_connu,
        variateurs_compatibles_plaque,
    )

    alertes = []
    cles = {"cv_vers_kw"}
    p = _norme_plaque(plaque)
    phases = p["phases"]
    tension = p["tension_v"]
    if tension is None and phases is not None:
        tension = TENSION_MONO_V if phases == 1 else TENSION_TRI_V
    alimentation = {1: "mono", 3: "tri"}.get(phases)

    affiche_kw = p["kw"]
    if affiche_kw is None and p["cv"]:
        affiche_kw = p["cv"] * valeur("cv_vers_kw")
    affiche_cv = p["cv"] or (p["kw"] / valeur("cv_vers_kw")
                             if p["kw"] else None)

    pompe = {
        "mode": "existante", "produit": None, "nom": NOM_POMPE_EXISTANTE,
        "placeholder": False, "classement": None, "type_pompe": type_pompe,
        "alimentation": alimentation, "kw": p["kw"], "tension_v": tension,
        "plaque": dict(p), "courbe": None, "point_fonctionnement": None,
        "debit_a_hmt_m3h": None, "prix_connu": None,
        # ACAL1260 — le kW tiré des CV est SERVI avec son origine, jamais
        # écrit dans ``plaque.kw`` ni ``pompe.kw`` (alerte et variateur
        # inchangés ci-dessous).
        "kw_derive": None,
        "source_kw": ("plaque" if p["kw"] is not None
                      else "cv" if p["cv"] else None),
    }
    if pompe["source_kw"] == "cv":
        # Revue 12 — un moteur, UN kW : le moteur normalisé (D-AGM-1, celui
        # sur lequel ``choisir_variateur`` choisit depuis des CV), arrondi à
        # 2 décimales, servi ici ET sous ``puissance_retenue.kw`` (affiché).
        derive = kw_normalise_depuis_cv(p["cv"])[0]
        pompe["kw_derive"] = round(derive, 2) if derive else None
        affiche_kw = pompe["kw_derive"]
    variateur = {"produit": None, "nom": None, "kw": None, "tension_v": None,
                 "phases_sortie": None, "fiche_saisie": False,
                 "prix_connu": False, "motif": None}
    candidats = []

    if p["kw"] is None:
        motif = ("kW de plaque à relever lors de la visite du point d'eau : "
                 "variateur non choisi")
        alertes.append(_alerte(
            "kw_plaque_a_relever", "plaque.kw",
            # T4-X1-014 (jumeau) — des mots, plus la formule.
            "kW de plaque de la pompe existante à relever lors de la visite : le "
            "variateur n'est pas choisi sur les CV (la puissance en kW tirée "
            "des CV est affichée pour information seulement)."))
        variateur["motif"] = motif
    else:
        compatibles, a_verifier = variateurs_compatibles_plaque(
            variateurs, tension_v=tension, phases=phases)
        choix = choisir_variateur(
            compatibles, kw_plaque=p["kw"], tension_v=tension, phases=phases,
            courant_nominal_a=p["courant_a"])
        if choix["variateur"] is None and a_verifier:
            choix = choisir_variateur(
                a_verifier, kw_plaque=p["kw"], tension_v=tension,
                phases=phases, courant_nominal_a=p["courant_a"])
            if choix["variateur"] is not None:
                alertes.append(_alerte(
                    "compatibilite_a_verifier", "variateur.fiche",
                    "Plaque triphasée %d V : compatibilité à vérifier sur la "
                    "fiche du variateur %s (sortie triphasée %d V non "
                    "publiée)." % (tension, choix["variateur"].get("nom"),
                                   tension)))
        alertes.extend(a for a in choix["alertes"]
                       if a["code"] != "kw_plaque_a_relever")
        candidats = choix["candidats"]
        retenu = choix["variateur"]
        if retenu is not None:
            variateur.update({
                "produit": retenu.get("id"), "nom": retenu.get("nom"),
                "kw": _flottant(retenu.get("pompe_kw")),
                "tension_v": tension_sortie_variateur(retenu),
                "phases_sortie": phases_sortie_variateur(retenu),
                "fiche_saisie": fiche_saisie(retenu),
                "prix_connu": prix_connu(retenu)})
            if not variateur["fiche_saisie"]:
                variateur["motif"] = ("fiche variateur à saisir : tension et "
                                      "phases de sortie non vérifiées sur la "
                                      "fiche")
        else:
            variateur["motif"] = choix["motif"]

    champ = None
    production = None
    # ACAL1259 — CV seul + débit DÉCLARÉ : la production (débit × Σ min(1,
    # P/P_plaque)) lit le kW dérivé des CV, étiqueté ; jamais écrit dans la
    # plaque, aucun variateur choisi dessus (ci-dessus). Toujours actif
    # (D-ACAL-181 : plus aucune coupure datée).
    debit = _flottant(debit_declare_m3h)
    declare = debit is not None and debit > 0
    kw_production = p["kw"]
    derive_en_production = bool(declare and kw_production is None
                                and pompe["kw_derive"])
    if derive_en_production:
        kw_production = pompe["kw_derive"]
    if panneau is not None:
        champ = dimensionner_champ(
            besoin_m3_jour_mois=besoin_m3_jour_mois, hmt_m=hmt_m,
            panneau=panneau, variateurs_candidats=candidats, pompe=None,
            p_plaque_kw=kw_production, debit_declare_m3h=debit_declare_m3h,
            profils_horaires=profils_horaires,
            e_d_kwh_kwc_mois=e_d_kwh_kwc_mois, temperatures=temperatures,
            salissure_pct=salissure_pct,
            agricole_pump_hours=agricole_pump_hours,
            mois_critique=mois_critique, coordonnees=coordonnees,
            reponse_pvgis=reponse_pvgis, plafond_m3h=plafond_m3h,
            nb_impose=nb_impose)
        production = champ["production"]
        alertes.extend(champ["alertes"])
    if production is not None and derive_en_production:
        production["etiquettes"] = (list(production.get("etiquettes") or [])
                                    + [ETIQUETTE_KW_DERIVE_DES_CV])
    if production is None:
        alertes.append(_alerte(
            "production_omise", "production",
            _cause_production_omise(declare, panneau, kw_production)))

    return {
        "pompe": pompe, "variateur": variateur, "prix_a_renseigner": [],
        "puissance_retenue": {
            "kw": round(affiche_kw, 2) if affiche_kw else None,
            "cv": round(affiche_cv, 1) if affiche_cv else None},
        "champ": champ, "production": production, "alertes": alertes,
        "hypotheses": utilisees(cles),
    }
