"""D-ACAL-325 (fondateur, 23/12/2026) — la pose DESSINÉE au calepinage, lue par la production
de REPLI (aucune simulation servie) d'un devis résidentiel, commercial ou industriel ; D-ACAL-386
(27/12/2026) — et par l'eau livrée d'un devis de pompage (:func:`pans_de_pompage`).

Avant : le repli calculait plein sud à l'inclinaison supposée (20°) même quand le devis portait ses
pans dessinés (``etude_params.toiture.pans``) : une pose est-ouest à 10° était surestimée de 23 %.
Ici, chaque pan est calculé à SON plan et la production est pondérée par ses panneaux (jamais une
moyenne d'azimuts : est et ouest donneraient « plein sud »).

* Inclinaison : la fiche du lead quand elle la dit, sinon celle du pan dessiné, sinon la supposée. Pompage :
  celle du pan dessiné d'abord (D-ACAL-390).
* Orientation : celle du pan dessiné (elle passe devant l'azimut unique de la fiche), sinon celle que la
  fiche déclare, sinon plein sud, dit supposé.
* Une surface de pose (champ au sol, ombrière) garde son inclinaison : la fiche parle du toit.

Reste une ESTIMATION, dite. Nouveaux calculs seulement : :func:`ouvert` refuse un devis envoyé,
accepté, signé (ou revenu au brouillon après un envoi) et un devis d'avant le niveau 15.
"""
from __future__ import annotations

import logging
import math

logger = logging.getLogger('apps.ventes.etude_horaire')

#: Source de la base résidentielle (``etude_horaire.base_production.source``) et du plan rangé.
SOURCE_POSE_DESSINEE = 'pose_dessinee'
#: Écart (°) sous lequel deux plans sont le même.
_EPSILON_DEG = 0.05


def ouvert(devis):
    """Vrai pour un BROUILLON jamais envoyé, de niveau 15 ou plus."""
    from .inclinaison_residentielle import a_quitte_le_brouillon
    from .regles_calcul import REGLES_POSE_REELLE_2111, regles_au_moins
    return (devis is not None and not a_quitte_le_brouillon(devis)
            and regles_au_moins(devis, REGLES_POSE_REELLE_2111))


def _angle(valeur):
    try:
        nombre = float(valeur)
    except (TypeError, ValueError):
        return None
    return nombre if math.isfinite(nombre) else None


def _pente(valeur):
    pente = _angle(valeur)
    return pente if pente is not None and 0 <= pente <= 90 else None


def pans_dessines(devis):
    """``[{poids, pente_deg | None, aspect_deg | None, toit}]`` — les pans du devis qui portent des
    panneaux (faces est et ouest séparées par ``extract_roof_config``) puis ses surfaces de pose.
    Une inclinaison supposée n'est pas une inclinaison dessinée. ``[]`` sans dessin lisible."""
    from core.calepinage.geo import boussole_vers_aspect

    from .geometrie import CLE_INCLINAISON_SUPPOSEE, extract_roof_config, pans_du_document, pans_vendus
    layout = getattr(devis, 'roof_layout', None)
    layout = layout if isinstance(layout, dict) else {}
    etude = getattr(devis, 'etude_params', None)
    toiture = etude.get('toiture') if isinstance(etude, dict) else None
    pans = toiture.get('pans') if isinstance(toiture, dict) else None
    try:
        if not pans and layout:
            pans = extract_roof_config(layout, toit_plat_corrige=True).get('pans')
        lus = [(p.get('nb_panneaux'), p, True) for p in pans or ()
               if isinstance(p, dict) and not p.get('kind')]  # une surface de pose est lue du dessin, ci-dessous
        if layout.get('poseSurfaces'):
            lus += [(p.get('modules'), p, False) for p in pans_vendus(pans_du_document(layout))
                    if p.get('kind') != 'toit']
    except Exception:  # noqa: BLE001 — document illisible : chemin d'aujourd'hui (D-ENF22-BLE001)
        logger.warning('pans dessinés illisibles', exc_info=True)
        return []
    return [{'poids': _angle(nombre), 'toit': toit,
             'pente_deg': None if pan.get(CLE_INCLINAISON_SUPPOSEE) else _pente(pan.get('inclinaison_deg')),
             'aspect_deg': boussole_vers_aspect(pan.get('azimut_deg'))}
            for nombre, pan, toit in lus if (_angle(nombre) or 0) > 0]


def plans_de_la_pose(pans, *, pente_fiche, angle_suppose, aspect_fiche=None, pente_du_pan_d_abord=False):
    """``[{angle_deg, aspect_deg, part}]`` (azimut PVGIS : 0 = sud, −90 = est), parts de somme 1,
    un plan par couple distinct. Un pan du toit dessiné sans azimut prend ``aspect_fiche`` ; à défaut,
    plein sud, et le plan porte ``orientation_supposee``. ``pente_du_pan_d_abord`` (pompage, D-ACAL-390) :
    la pente dessinée passe devant celle de la fiche. Pure."""
    groupes, supposes = {}, set()
    for pan in pans:
        fiche = pente_fiche if pan['toit'] else None
        saisies = (pan['pente_deg'], fiche) if pente_du_pan_d_abord else (fiche, pan['pente_deg'])
        pente = next(v for v in (*saisies, angle_suppose) if v is not None)
        aspect = next((v for v in (pan['aspect_deg'], aspect_fiche if pan['toit'] else None) if v is not None), None)
        cle = (round(float(pente), 1), round(float(aspect or 0.0), 1))
        if aspect is None:
            supposes.add(cle)
        groupes[cle] = groupes.get(cle, 0.0) + pan['poids']
    somme_poids = sum(groupes.values())
    return [dict({'angle_deg': cle[0], 'aspect_deg': cle[1], 'part': round(poids / somme_poids, 6)},
                 **({'orientation_supposee': True} if cle in supposes else {}))
            for cle, poids in sorted(groupes.items())]


def _aspect_de_la_fiche(devis, pans):
    """L'orientation déclarée du lead (azimut PVGIS), lue seulement quand un pan du toit est dessiné sans
    azimut ; ``None`` : rien de déclaré (« autre » compris)."""
    if not any(pan['toit'] and pan['aspect_deg'] is None for pan in pans):
        return None
    from apps.crm.devis_selectors import _CI_AZIMUT_PVGIS, lead_du_devis
    return _CI_AZIMUT_PVGIS.get(getattr(lead_du_devis(devis), 'orientation', None))


def est_le_plan(plans, angle, aspect):
    """Vrai quand la pose dessinée est UN seul plan, celui que le repli calcule déjà. Pure."""
    return (len(plans) == 1 and abs(plans[0]['angle_deg'] - float(angle)) < _EPSILON_DEG
            and abs(plans[0]['aspect_deg'] - float(aspect)) < _EPSILON_DEG)


def _cote(aspect):
    noms = ('sud', 'sud-ouest', 'ouest', 'nord-ouest', 'nord', 'nord-est', 'est', 'sud-est')
    return noms[int(round(aspect / 45.0)) % 8]


def texte_des_plans(plans):
    """La source dite : « pose dessinée au calepinage : 10° est (azimut 90°, 50 %), … » (boussole)."""
    from apps.ventes.moteur_ci.production import SOURCE_ANGLE_POSE_DESSINEE
    return SOURCE_ANGLE_POSE_DESSINEE + ' : ' + ', '.join(
        '%g° %s (azimut %g°, %g %%%s)' % (p['angle_deg'], _cote(p['aspect_deg']),
                                          (p['aspect_deg'] + 180) % 360, round(100 * p['part'], 1),
                                          ', orientation supposée' if p.get('orientation_supposee') else '')
        for p in plans)


# ── Résidentiel : une base de production, pertes comprises ───────────────────

def _plans_et_repli(devis, *, pente_du_pan_d_abord=False):
    """``(plans, angle du repli)`` d'un devis ouvert, ``([], None)`` sans dessin : l'inclinaison de la fiche
    (sinon du pan, sinon supposée ; ``pente_du_pan_d_abord`` : du pan, sinon de la fiche) et l'orientation du
    pan (sinon de la fiche)."""
    from .inclinaison_residentielle import _toiture, inclinaison_declaree
    from .regles_calcul import angle_suppose_du_devis
    pans = pans_dessines(devis) if ouvert(devis) else []
    if not pans:
        return [], None
    toit = _toiture(devis) or {}
    fiche = inclinaison_declaree(toit.get('inclinaison_deg'), toit.get('type_toiture'))
    suppose = angle_suppose_du_devis(devis)
    plans = plans_de_la_pose(pans, pente_fiche=fiche, angle_suppose=suppose,
                             aspect_fiche=_aspect_de_la_fiche(devis, pans),
                             pente_du_pan_d_abord=pente_du_pan_d_abord)
    if any(p['toit'] for p in pans):
        return plans, suppose if fiche is None else fiche
    # ACAL2159 — tous les modules hors du toit : l'inclinaison saisie, la même partout, sert déjà
    angles = {p['pente_deg'] for p in pans}
    return plans, (angles.pop() if len(angles) == 1 else None) or suppose


def plans_residentiels(devis):
    """``(plans, angle)`` de la pose dessinée d'un devis résidentiel ouvert, ``angle`` étant celui que le
    repli prend aujourd'hui (plein sud) ; ``([], None)`` : rien de dessiné, ou une pose que le repli
    calcule déjà."""
    plans, aujourd_hui = _plans_et_repli(devis)
    return ([], None) if not plans or est_le_plan(plans, aujourd_hui, 0) else (plans, aujourd_hui)


def pans_de_pompage(devis, kwc=None):
    """D-ACAL-386 — les pans dessinés d'un BROUILLON de pompage, forme de ``plan_irradiation.pans``
    (azimut en boussole), chacun avec sa ``part`` des panneaux ; ``[]`` sans dessin, ou quand la pose est
    déjà le plan de référence du site (plein sud, inclinaison supposée). D-ACAL-390 (fondateur, 27/12/2026) :
    chaque pan garde SA pente et SON orientation ; la fiche ne sert qu'au pan dessiné sans l'une ou l'autre."""
    from .regles_calcul import angle_suppose_du_devis
    plans = _plans_et_repli(devis, pente_du_pan_d_abord=True)[0]
    if not plans or est_le_plan(plans, angle_suppose_du_devis(devis), 0):
        return []
    return [{'pan': 'Pose %d' % rang, 'part': plan['part'],
             'kwc': round(kwc * plan['part'], 3) if kwc else None,
             'inclinaison_deg': plan['angle_deg'], 'azimut_deg': (plan['aspect_deg'] + 180) % 360}
            for rang, plan in enumerate(plans, start=1)]


def _mensuel_du_plan(plan, ville, lat, lon):
    from apps.parametres.pvgis_profils import (
        point_de_reference, productible_mensuel, productible_mensuel_live)
    if not plan['aspect_deg']:
        lu = productible_mensuel(ville=ville, lat=lat, lon=lon, angle_deg=plan['angle_deg'])
        return lu[0] if lu else None
    if lat is None or lon is None:
        point = point_de_reference(ville)
        if not point:
            return None
        lat, lon = point[1]
    return productible_mensuel_live(lat, lon, angle_deg=plan['angle_deg'], aspect_deg=plan['aspect_deg'])


def base_pose_dessinee(devis, *, rangee=None, en_liste=False):
    """La base de production de la pose dessinée, ou ``None`` (chemin d'aujourd'hui).

    Les kWh/kWc PVGIS de chaque plan reçoivent ici les MÊMES corrections que le repli par ville :
    productible saisi par la société (son niveau est gardé, corrigé du rapport entre la pose dessinée
    et le plan plein sud qu'il remplace), pertes système, ombrage servi. ``pertes_incluses`` est donc
    vrai : aucun lecteur ne les réapplique. ``rangee`` : la base déjà rangée au bloc horaire ; elle
    sert en liste (aucun réseau, aucune lecture) et, aux mêmes plans, quand PVGIS se tait."""
    from apps.ventes.horaire.ombrage import facteur_ombrage, perte_ombrage_du_devis
    from apps.ventes.horaire.productible_societe import productible_du_devis
    from apps.ventes.quote_engine.pricing import PRODUCTION_DERATE

    from .inclinaison_residentielle import _lieu
    dessinee = rangee if isinstance(rangee, dict) and rangee.get('source') == SOURCE_POSE_DESSINEE else None
    if en_liste:
        return dessinee if ouvert(devis) else None
    plans, aujourd_hui = plans_residentiels(devis)
    if not plans:
        return None
    meme = dessinee if dessinee and dessinee.get('plans') == plans else None
    lieu = _lieu(devis)
    facteur = PRODUCTION_DERATE * facteur_ombrage(perte_ombrage_du_devis(devis))
    societe = productible_du_devis(devis)
    if societe:
        plein_sud = _mensuel_du_plan({'angle_deg': aujourd_hui, 'aspect_deg': 0.0}, *lieu)
        if not plein_sud or sum(plein_sud) <= 0:
            return meme
        facteur *= societe / sum(plein_sud)
    series = []
    for plan in plans:
        mensuel = _mensuel_du_plan(plan, *lieu)
        if not mensuel or len(mensuel) != 12:
            return meme
        series.append(mensuel)
    pondere = [round(facteur * sum(p['part'] * float(s[m]) for p, s in zip(plans, series)), 2)
               for m in range(12)]
    # U5 : l'année est la somme de ses douze mois, jamais ré-arrondie (deux productions dans un même devis).
    return {'kwh_kwc_annuel': sum(pondere), 'kwh_kwc_mensuel': pondere,
            'pertes_incluses': True, 'source': SOURCE_POSE_DESSINEE, 'plans': plans}


def angle_de_la_forme(base, angle_suppose, repond):
    """L'inclinaison de la FORME horaire : celle de la pose quand elle est unique et que PVGIS
    la sert (``repond``), sinon la supposée — le niveau, lui, vient toujours de la base."""
    angles = {p['angle_deg'] for p in (base or {}).get('plans') or ()}
    seul = angles.pop() if len(angles) == 1 else None
    if not seul:
        return angle_suppose
    seul = int(seul) if float(seul).is_integer() else seul
    return seul if repond(seul) else angle_suppose


# ── Commercial / industriel : la série horaire pondérée ──────────────────────

def plan_dessine_ci(devis, toit):
    """Le plan servi à la série horaire C&I (mêmes clés que ``plan_de_production``, plus ``plans``),
    ou ``None`` : devis fermé (:func:`ouvert`), rien de dessiné, ou pose que le repli calcule déjà.
    ``toit`` : le toit résolu (``pente_deg`` de la fiche, de la visite ou tapée : elle garde la
    priorité). L'azimut déclaré est unique : l'orientation de chaque pan dessiné passe devant."""
    from apps.parametres.pvgis_profils import angle_suppose_deg
    from apps.ventes.moteur_ci.production import plan_de_production
    pans = pans_dessines(devis) if ouvert(devis) else []
    if not pans:
        return None
    toit = toit or {}
    repli = plan_de_production(toit)
    plans = plans_de_la_pose(pans, pente_fiche=_pente(toit.get('pente_deg')), angle_suppose=angle_suppose_deg(),
                             aspect_fiche=_angle(toit.get('azimut_deg')))
    if est_le_plan(plans, repli['angle_deg'], repli['aspect_deg']):
        return None
    seul = len(plans) == 1
    # Plusieurs plans : aucun azimut unique n'existe (``None``, le document n'en imprime pas).
    return dict(repli, angle_deg=round(sum(p['part'] * p['angle_deg'] for p in plans), 1),
                aspect_deg=plans[0]['aspect_deg'] if seul else None,
                source_angle=texte_des_plans(plans), plans=plans)


def production_dessinee(production):
    """Vrai pour un bloc ``production`` C&I calculé sur la pose dessinée. Pure."""
    from apps.ventes.moteur_ci.production import SOURCE_ANGLE_POSE_DESSINEE
    source = production.get('inclinaison_source') if isinstance(production, dict) else None
    return str(source or '').startswith(SOURCE_ANGLE_POSE_DESSINEE)


def figee_d_un_autre_dessin(devis, production_figee, dessin):
    """Vrai quand la production figée d'un devis OUVERT n'est pas celle de ``dessin``
    (:func:`plan_dessine_ci`) : pans redessinés, retirés, ou figée avant d'être lus."""
    if not production_figee or not ouvert(devis):
        return False
    if dessin is None:
        return production_dessinee(production_figee)
    return production_figee.get('inclinaison_source') != dessin['source_angle']


def serie_ponderee(lat, lon, plan):
    """La série 8 760 h de la pose : une série PVGIS par plan, pondérée par ses panneaux ;
    ``None`` dès qu'un plan manque (jamais une moyenne partielle)."""
    from apps.parametres.pvgis_profils import serie_horaire_annee_type
    total, annees = None, []
    for p in plan['plans']:
        serie = serie_horaire_annee_type(lat, lon, angle_deg=p['angle_deg'], aspect_deg=p['aspect_deg'],
                                         montage=plan['montage'])
        if not serie:
            return None
        kwh = [p['part'] * float(v) for v in serie['kwh_kwc']]
        total = kwh if total is None else [a + b for a, b in zip(total, kwh)]
        annees = annees or list(serie.get('annees') or [])
    return {'kwh_kwc': total, 'annees': annees} if total else None


def serie_du_toit(lat, lon, toit):
    """La série horaire du toit et son ``plan`` : celle des pans dessinés (``toit['plan_dessine']``),
    sinon celle du plan du toit ; ``None`` sans série."""
    from apps.parametres.pvgis_profils import serie_horaire_annee_type
    from apps.ventes.moteur_ci.production import plan_de_production
    dessin = (toit or {}).get('plan_dessine')
    plan = dessin or plan_de_production(toit)
    serie = serie_ponderee(lat, lon, dessin) if dessin else serie_horaire_annee_type(
        lat, lon, angle_deg=plan['angle_deg'], aspect_deg=plan['aspect_deg'], montage=plan['montage'])
    return dict(serie, plan=plan) if serie else None


def reprendre_au_dessin(devis, toit, production_figee, base_production, *, site, toit_declare, lire):
    """``(toit de la série, production refaite | None)`` pour ``etude_ci.etudier_ci``.

    Sans pose simulée (``base_production``), la production se calcule aux pans dessinés : le toit les
    porte. Une production figée d'un AUTRE dessin se relit (``lire`` : ``etude_ci.lire_production``),
    au plan supposé du devis, et revient sous la forme de :func:`production_calculee` ; si PVGIS ne
    rend rien, la production figée reste."""
    from apps.parametres.pvgis_profils import plan_suppose

    from .regles_calcul import angle_suppose_du_devis
    if base_production:
        return toit, None

    def au_dessin():
        dessin = plan_dessine_ci(devis, toit)
        return dessin, dict(toit, plan_dessine=dessin) if dessin else toit

    dessin, toit_du_dessin = au_dessin()
    if figee_d_un_autre_dessin(devis, production_figee, dessin):
        with plan_suppose(angle_suppose_du_devis(devis)):
            toit_relu = au_dessin()[1]
            lecture = lire(site, toit=toit_relu)
            refaite = production_calculee(
                lecture, site=site, toit=toit_declare, toit_serie=toit_relu, base=None) if lecture else None
        if refaite and refaite[0]:
            return toit_relu, refaite
    return toit_du_dessin, None


def production_calculee(lecture, *, site, toit, toit_serie, base):
    """``(production, hypothèses, alertes)`` d'une étude C&I dont la production n'est pas figée."""
    from apps.ventes.moteur_ci.production import MESSAGE_ORIENTATION, bloc_production_ci, plan_de_production
    from apps.ventes.quote_engine.pricing import PRODUCTION_DERATE

    from .etude_ci import _alerte, _aujourdhui, _point_du_site
    productibles, formes, source, serie = (tuple(lecture) + (None,))[:4]  # 3 = avant AMOT99
    # Critique Fable (vague 2) : le point RÉELLEMENT appelé (GPS ou ville au gazetier), pour une
    # étude reproductible.
    lat, lon = _point_du_site(site)[:2]
    production, hypotheses, alertes = bloc_production_ci(
        productible_mensuel=productibles, formes_saison=formes, derate=PRODUCTION_DERATE,
        coordonnees_figees={'lat': lat, 'lon': lon, 'date_appel': _aujourdhui().isoformat()},
        # R1 (P4) — le plan du toit, série OU repli (pose estimée comprise).
        source=source, toit=toit, serie=None if base else serie,
        # ACAL1195 (D-ACAL-44) — la pose réelle passe devant PVGIS (12 valeurs, sans derate).
        calepinage=base and dict({'id': base['source'], 'kwh_kwc_mensuel': base['kwh_kwc_mensuel']},
                                 **({'plan_pose': base['plan_pose']} if base.get('plan_pose') else {})),
        plan=(serie or {}).get('plan') or plan_de_production(toit_serie))
    code = 'orientation_non_prise_en_compte'
    if toit_serie.get('plan_dessine') and serie is None and not any(a['code'] == code for a in alertes):
        # La série des pans dessinés manque : le repli plein sud reste, et c'est dit.
        alertes = list(alertes) + [_alerte(code, 'toit', MESSAGE_ORIENTATION)]
    return production, hypotheses, alertes


def toit_rasant(toit, production):
    """Le toit lu par la pose rasante : l'inclinaison dessinée sert, pas de seconde série."""
    return dict(toit, pente_deg=production.get('inclinaison_deg')) if production_dessinee(production) else toit
