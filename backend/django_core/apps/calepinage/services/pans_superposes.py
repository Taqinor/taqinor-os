"""P102-01 — les pans et champs au sol d'un document qui se superposent VRAIMENT.

Jumeau de l'atelier : ``superpositions`` de ``recouvrementPans.ts`` (mêmes tracés comparés, même tolérance,
même règle de niveau).
"""
from core.calepinage.recouvrement import aire_commune_m2, niveaux_distincts

#: Le bâtiment d'un pan qui n'en nomme aucun (``ID_BATIMENT_SANS_ID`` de ``batiment.ts``).
ID_BATIMENT_SANS_ID = 'bat-sans-id'


def _hauteurs_saisies(layout):
    """``{id de bâtiment: hauteur (m)}`` : seulement les hauteurs SAISIES avec leur provenance (CALX84)."""
    from .valeurs import nombre

    batiments = layout.get('buildings')
    lues = {str(b.get('id')): nombre(b.get('hauteurM')) for b in (batiments if isinstance(batiments, list) else [])
            if isinstance(b, dict) and str(b.get('source') or '').strip()}
    return {ident: hauteur for ident, hauteur in lues.items() if hauteur is not None and hauteur > 0}


def traces_compares(layout):
    """``[(nom, contour [(lng, lat)], hauteur ou None)]`` des pans et des champs au sol. Une façade est verticale
    et une ombrière peut couvrir ce qui est dessous : ni l'une ni l'autre n'est comparée."""
    from .planche import _points_geo, _zones
    from .pret_a_envoyer import _le_pan

    hauteurs = _hauteurs_saisies(layout)
    surfaces = layout.get('poseSurfaces')
    sols = [s for s in surfaces if isinstance(s, dict) and s.get('kind') == 'sol'] \
        if isinstance(surfaces, (list, tuple)) else []
    traces = [(_le_pan(z.get('label') or z.get('id') or '—'), z,
               hauteurs.get(str(z.get('buildingId') or '').strip() or ID_BATIMENT_SANS_ID)) for z in _zones(layout)]
    traces += [('champ au sol %s' % (s.get('label') or s.get('id') or '—'), s, None) for s in sols]
    return [(nom, [(lng, lat) for lat, lng in _points_geo(trace.get('vertices'), 'lnglat')], hauteur)
            for nom, trace, hauteur in traces]


def paires_superposees(traces):
    """``[(nom, autre, m² communs)]`` des tracés qui se recouvrent au même niveau."""
    paires = [(nom, autre, aire_commune_m2(contour, contour_autre))
              for rang, (autre, contour_autre, hauteur_autre) in enumerate(traces)
              for nom, contour, hauteur in traces[rang + 1:] if not niveaux_distincts(hauteur, hauteur_autre)]
    return [paire for paire in paires if paire[2]]
