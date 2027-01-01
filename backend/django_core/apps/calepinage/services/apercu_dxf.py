"""ACAL1307 — l'image d'aperçu du plan DXF.

Elle est rendue depuis les OCTETS du fichier téléchargé, relus comme le ferait
le logiciel du client : une entité ajoutée ou retirée du fichier l'est aussi de
l'image. ``ezdxf`` (déjà la bibliothèque de l'export) sait le faire, il n'y a
donc ni dessin à part, ni dépendance nouvelle. Les textes sont tracés en
contours : le SVG ne porte ni police, ni script, ni texte actif.
"""
from __future__ import annotations

import io

#: La feuille de l'aperçu : un A4 en paysage, comme le plan de pose (mm).
FEUILLE_MM = (297, 210)
MARGE_MM = 8
#: La plus fine épaisseur de trait (1/300 de pouce) : visible dans la colonne d'aperçu.
TRAIT_MINIMAL = 4.0


def svg_du_dxf(octets):
    """Les octets d'un DXF -> les octets d'un SVG, aux couleurs du fichier.

    Le fond est celui de l'espace de dessin d'un logiciel de CAO (sombre) : les
    couleurs d'index du fichier (jaune, vert) ne se lisent pas sur du blanc.
    """
    import ezdxf
    from ezdxf.addons.drawing import Frontend, RenderContext, layout, svg
    from ezdxf.addons.drawing.config import BackgroundPolicy, Configuration

    document = ezdxf.read(io.StringIO(octets.decode('utf-8')))
    dessin = svg.SVGBackend()
    Frontend(RenderContext(document), dessin, config=Configuration(
        background_policy=BackgroundPolicy.MODELSPACE, min_lineweight=TRAIT_MINIMAL,
    )).draw_layout(document.modelspace())
    page = layout.Page(*FEUILLE_MM, layout.Units.mm, margins=layout.Margins.all(MARGE_MM))
    return dessin.get_string(page).encode('utf-8')
