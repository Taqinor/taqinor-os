# -*- coding: utf-8 -*-
"""La tension ASSIGNÉE du matériel DC face au Voc à froid des chaînes.

Règle tenue : jamais un organe ou un câble désigné dont la tension assignée est
inférieure à la tension la plus haute d'une chaîne. Le matériel courant
(1000 V DC) est toujours disponible ; au-dessus, seul un organe du catalogue de
la société convient (``EntreeElectrique.tensions_organes_dc``), sinon le moteur
de chaînes prononce un BLOQUANT et la liste des protections dit la tension à
prévoir au lieu d'en désigner une insuffisante.

La tension jugée est ``Chaine.voc_froid_v`` : aucune autre n'est calculée ici.
Module PUR (``core.electrique``) : ni base, ni catalogue, ni prix.
"""
import math

from core.electrique.types import fr

#: Tension assignée de l'appareillage DC courant — celle que le moteur a
#: toujours écrite sur F1, PDC1 et QDC1 (convention du moteur : au-dessus, seul
#: un organe du catalogue de la société convient).
TENSION_ORGANE_DC_V = 1000.0
#: Tension assignée DC du câble H1Z2Z2-K (EN 50618 : 1,5 kV DC entre pôles).
TENSION_CABLE_DC_V = 1500.0

SECTIONNEUR, PARAFOUDRE, FUSIBLE = "sectionneur", "parafoudre", "fusible"
CABLE = "câble solaire"
#: Convention de calcul (arrondi des flottants), pas un seuil électrique.
_TOLERANCE = 1e-6


def tension_integree_commune(onduleurs):
    """LA règle, partagée par l'étude et la composition C&I : la tension des
    protections DC intégrées commune à TOUS les onduleurs posés ensemble (la
    plus basse) ; ``None`` dès qu'un seul n'en déclare pas."""
    tensions = [getattr(appareil, "prot_dc_integrees_v", None)
                for appareil in onduleurs]
    return float(min(tensions)) if tensions and all(tensions) else None


def _tension_integree(entree):
    """:func:`tension_integree_commune` des onduleurs posés de ``entree``."""
    poses = [impose.onduleur for impose
             in getattr(entree, "onduleurs_imposes", None) or ()]
    return tension_integree_commune(poses or [getattr(entree, "onduleur", None)])


def _tensions_disponibles(entree, organe):
    """Tensions assignées disponibles pour ``organe``, croissantes."""
    declarees = [float(tension) for nom, tension
                 in getattr(entree, "tensions_organes_dc", None) or ()
                 if nom == organe and tension]
    integree = _tension_integree(entree)
    if integree and organe in (SECTIONNEUR, PARAFOUDRE):
        declarees.append(integree)
    return sorted({TENSION_ORGANE_DC_V, *declarees})


def limites_des_organes(entree, parafoudre=True):
    """``((organe, tension assignée la plus haute disponible), …)``.

    Le fusible y figure toujours ; il n'est exigé qu'à partir de trois chaînes
    en parallèle, ce que juge ``_verdicts_tension`` sur les chaînes posées.
    """
    organes = [SECTIONNEUR] + ([PARAFOUDRE] if parafoudre else []) + [FUSIBLE]
    return tuple((organe, _tensions_disponibles(entree, organe)[-1])
                 for organe in organes) + ((CABLE, TENSION_CABLE_DC_V),)


def limite_toujours_exigee(limites):
    """La plus basse tension assignée des organes posés dans TOUS les cas
    (le fusible dépend du nombre de chaînes), ``None`` sans limite connue."""
    tensions = [tension for organe, tension in limites or ()
                if organe != FUSIBLE]
    return min(tensions) if tensions else None


def modules_max(tension, voc_unitaire):
    """Nombre de modules dont le Voc à froid tient sous ``tension``."""
    if not voc_unitaire or voc_unitaire <= 0:
        return None
    return int(math.floor(tension / voc_unitaire + _TOLERANCE))


def depasse(voc, tension):
    return voc > tension + _TOLERANCE


def voc_max(chaines):
    return max((c.voc_froid_v for c in chaines or ()), default=0.0)


def _texte(voc, disponibles):
    for tension in disponibles:
        if not depasse(voc, tension):
            return "%d V DC" % round(tension)
    return "au moins %s V DC à prévoir" % fr(math.ceil(voc), 0)


def texte_organe(entree, organe, chaines):
    """« 1000 V DC » : la plus petite tension assignée disponible qui tient."""
    return _texte(voc_max(chaines), _tensions_disponibles(entree, organe))


def texte_cable(chaines):
    return _texte(voc_max(chaines), (TENSION_ORGANE_DC_V, TENSION_CABLE_DC_V))
