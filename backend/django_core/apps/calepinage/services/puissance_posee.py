"""La puissance d'un pan DÉJÀ POSÉ : celle enregistrée avec sa pose.

Lot 69 — un seul chiffre partout : ``geometry.kwc`` (à défaut ``result.kwc``)
du pan, rapporté à son nombre de modules, comme la lecture du devis. Le module
déclaré ou désigné à l'entrée électrique ne s'applique qu'au geste de repose,
qui réécrit ce kWc. Un pan sans kWc enregistré n'a rien ici. Lecture PURE.
"""
from __future__ import annotations

from dataclasses import replace

from .valeurs import nombre as _nombre

__all__ = ['poses_avec_puissance', 'wc_enregistres']


def wc_enregistres(layout):
    """``{clé du pan (``pans_du_document``): Wc par module}`` des pans de toit
    posés dont la pose porte un kWc."""
    from apps.ventes.services import pans_du_document

    layout = layout if isinstance(layout, dict) else {}
    zones = (layout.get('zones') or layout.get('areas')
             or layout.get('pans') or [])
    kwc_par_cle = {}
    for rang, zone in enumerate(zones if isinstance(zones, list) else [], 1):
        if not isinstance(zone, dict):
            continue
        for bloc in (zone.get('geometry'), zone.get('result')):
            kwc = _nombre(bloc.get('kwc')) if isinstance(bloc, dict) else None
            if kwc and kwc > 0:
                kwc_par_cle[str(zone.get('id') or 'zone-%d' % rang)] = kwc
                break
    return {
        pan['cle']: round(kwc_par_cle[pan['cle']] * 1000.0 / pan['modules'], 3)
        for pan in pans_du_document(layout)
        if pan['cle'] in kwc_par_cle and int(pan.get('modules') or 0) > 0}


def poses_avec_puissance(layout, poses):
    """Les ``PanPose`` de la conception, chacun avec son Wc enregistré."""
    from apps.ventes.services import pans_du_document

    from .production import cles_des_pans

    enregistres = wc_enregistres(layout)
    par_cle = {cle: enregistres.get(pan['cle']) for pan, cle in zip(
        pans_du_document(layout), cles_des_pans(layout))}
    return tuple(replace(pose, wc_pose=par_cle.get(pose.cle)) for pose in poses)
