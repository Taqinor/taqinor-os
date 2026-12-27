"""ACAL1002 (C-ACAL-L5-1002) — LA lecture des pans d'un document ``roof_layout``.

Déplacement SANS changement de résultat des corps de
``apps/ventes/domain/geometrie.py::orientation_du_pan`` et
``::pans_du_document`` (lecture corrigée comprise : ACAL911 pose est-ouest,
ACAL916 module par surface, ACAL921 convention ``rowAzimuthDeg``, ACAL1029
affleurants). Ces deux fonctions en sont désormais des appelants minces ; ce
qui dépend de Django (le niveau de règles qui décide de la lecture de face
d'une surface de pose, ACAL921) reste chez elles et arrive ici en argument.

:func:`pans_poses` est la vue des seuls pans POSÉS (au moins un module) que
la planche, le DXF et le plan de câblage liront (ACAL1003).

Noyau pur : stdlib seule, aucune entrée-sortie, aucune globale mutable.
"""
import math

from core.calepinage.geo import aspect_vers_boussole, boussole_vers_aspect

#: ACAL59 — les genres de surface de pose (``roof_layout_v2``,
#: ``poseSurfaces[].kind``). Un pan de toit est ``'toit'``.
KINDS_SURFACE = ('sol', 'ombriere', 'facade')

# ACAL935 — comment l'écran nomme chaque sorte de surface de pose, et l'onglet
# où se règle le module (la façade n'a pas d'onglet propre). Lot 69 : les
# onglets « Terrain » et « Ombrière » vivent dans l'étape « Toit » et ne sont
# montrés qu'au mode « Expert » (``atelier/parcoursGuide.js``, ACAL1190) — la
# phrase dit donc où les trouver.
_NOM_ECRAN_SURFACE = (
    ('sol', ('Champ au sol', ' dans l’étape Toit, onglet Terrain (mode Expert)')),
    ('ombriere', ('Ombrière', ' dans l’étape Toit, onglet Ombrière (mode Expert)')),
    ('facade', ('Façade', '')),
)


def nom_ecran_de_surface(kind):
    """``(nom, onglet)`` d'une surface de pose avec les mots de l'écran."""
    return dict(_NOM_ECRAN_SURFACE)[kind]


#: Lot 22 (reprise 7ebc45ff7) — la SUITE à donner propre au générateur : le
#: bouton « Générer le devis » n'existe que sur sa route (pré-vol
#: ``validate_composition_for_layout``, porté par ``pan['refus']``). Les
#: routes de synchronisation (sync-layout, sync-devis) lisent
#: ``refus_des_pans``, qui rend la phrase SANS cette suite.
SUITE_GENERER_LE_DEVIS = 'Puis relancez « Générer le devis ».'

#: ACAL1002 — ``geometry.panelOrientation`` (ACAL601) -> la pose rendue.
POSES = (('portrait', 'portrait'), ('landscape', 'paysage'), ('mixed', 'mixte'))


def nombre_fini(valeur):
    """``float`` fini et positif, ou ``None`` — jamais une valeur supposée."""
    try:
        v = float(valeur)
    except (TypeError, ValueError):
        return None
    return v if math.isfinite(v) and v > 0 else None


def _entier_pose(valeur):
    """Un compte POSÉ lisible (entier ≥ 0), ou ``None`` s'il est absent."""
    if valeur is None:
        return None
    try:
        v = float(valeur)
    except (TypeError, ValueError):
        return None
    if not math.isfinite(v) or v < 0:
        return None
    return int(round(v))


def catalogue_modules(layout):
    """``{id: entrée}`` des modèles déclarés dans ``modules[]`` (CALX82)."""
    catalogue = layout.get('modules') if isinstance(layout, dict) else None
    if not isinstance(catalogue, list):
        return {}
    return {entree['id']: entree for entree in catalogue
            if isinstance(entree, dict) and isinstance(entree.get('id'), str)}


def constat_module_du_pan_introuvable(libelle):
    """Lot 22 (reprise 7ebc45ff7) — LA phrase, à une seule source, d'un pan
    qui désigne un module que le document ne déclare pas : CE QUI ne va pas,
    pan nommé par son libellé d'écran. Jamais l'identifiant interne du modèle
    ni le nom de la liste du document. Lue par :func:`lire_pans` (générateur
    et synchronisations) et, via ``pan['module_introuvable']``, par la porte
    d'import ``calepinage/services/io_layout.py``."""
    return 'Pan « %s » : le module choisi pour ce pan est introuvable' % libelle


def orientation_du_pan(zone, *, toit_plat_corrige=False):
    """ACAL58 — l'orientation d'un pan : celle des modules POSÉS d'abord.

    Corps de ``apps/ventes/domain/geometrie.py::orientation_du_pan`` (voir sa
    documentation, inchangée), déplacé à l'identique par ACAL1002.
    """
    zone = zone if isinstance(zone, dict) else {}
    geo = zone.get('geometry')
    if not isinstance(geo, dict):
        geo = {}

    # Lecture du TOIT (historique, F3 : azimut publié en BOUSSOLE).
    brut = zone.get('facingAzimuthDeg')
    if brut is not None:
        azimut_boussole = brut
        aspect_pvgis = boussole_vers_aspect(brut)
    else:
        aspect_pvgis = zone.get('aspect')
        azimut_boussole = aspect_vers_boussole(aspect_pvgis)
    pitch = zone.get('pitchDeg')
    if pitch is None:
        pitch = zone.get('pitch')
    suppose = False
    if toit_plat_corrige and zone.get('roofType') == 'flat':
        pitch, suppose = None, True

    source = 'toit'
    if geo.get('tiltDeg') is not None:
        pitch, suppose = geo.get('tiltDeg'), False
        source = 'pose'
    if geo.get('azimuthDeg') is not None:
        azimut_boussole = geo.get('azimuthDeg')
        aspect_pvgis = boussole_vers_aspect(azimut_boussole)
        source = 'pose'
    orientation = {
        'inclinaison_deg': pitch,
        'azimut_deg': azimut_boussole,
        'aspect_pvgis': aspect_pvgis,
        'source_orientation': source,
    }
    if suppose:
        orientation['inclinaison_supposee'] = True
    if geo.get('family') == 'eastwest':
        orientation['faces'] = _faces_est_ouest(geo, azimut_boussole, pitch)
    return orientation


def _faces_est_ouest(geo, azimut, inclinaison):
    """ACAL911 — les deux faces d'une pose est-ouest (``[]`` sans azimut) :
    ``[{face, azimut_deg, inclinaison_deg, part, modules, hypothese}]``."""
    try:
        cap = float(azimut)
    except (TypeError, ValueError):
        return []
    comptes = {'E': 0, 'W': 0}
    for panneau in geo.get('panels') or ():
        face = panneau.get('face') if isinstance(panneau, dict) else None
        if face in comptes:
            comptes[face] += 1
    total = comptes['E'] + comptes['W']
    return [{'face': face, 'azimut_deg': azimut_face, 'inclinaison_deg': inclinaison,
             # La part est la FRACTION exacte des poses (sans arrondi : les
             # deux faces somment à 1 ; kWc et surface sont arrondis plus loin).
             'part': comptes[face] / total if total else 0.5,
             'modules': comptes[face] if total else None, 'hypothese': not total}
            for face, azimut_face in (('E', cap), ('W', (cap + 180.0) % 360.0))
            if not total or comptes[face]]


def _pan_de_toit(index, zone, watt_annonce, catalogue, toit_plat_corrige):
    """Le pan d'une zone de toit de :func:`lire_pans` (corps inchangé)."""
    geo = zone.get('geometry')
    geo = geo if isinstance(geo, dict) else {}
    res = zone.get('result')
    res = res if isinstance(res, dict) else {}
    libelle = str(zone.get('label') or zone.get('id')
                  or 'Pan %d' % (index + 1))
    if isinstance(geo.get('panels'), list):
        modules, source = len(geo['panels']), 'geometry.panels'
    elif _entier_pose(geo.get('count')) is not None:
        modules, source = _entier_pose(geo.get('count')), 'geometry.count'
    elif _entier_pose(res.get('count')) is not None:
        modules, source = _entier_pose(res.get('count')), 'result.count'
    else:
        modules, source = 0, 'aucune'
    # ACAL62 — le MODÈLE posé sur ce pan (``geometry.moduleId`` →
    # ``modules[]``). Un renvoi qui ne résout pas est un refus NOMMÉ
    # (même règle que ``io_layout._refuser_module_inconnu``), porté
    # par le pan et prononcé par la composition.
    module_id = geo.get('moduleId')
    modele = catalogue.get(module_id) if module_id is not None else None
    # Un pan sans ``moduleId`` d'un document qui ne déclare qu'UN module prend
    # sa fiche, à condition qu'elle soit à la puissance ``panelWatt`` du
    # document (sinon le devis vendrait un autre panneau). Jamais une
    # installation existante.
    fiche = modele
    if (module_id is None and len(catalogue) == 1
            and zone.get('existant') is not True):
        seul = next(iter(catalogue.values()))
        fiche = (seul if watt_annonce
                 and nombre_fini(seul.get('pmaxWc')) == watt_annonce else None)
    watt_pan = (nombre_fini(fiche.get('pmaxWc')) if fiche else None)
    # La puissance d'un pan = nombre × fiche du module posé, jamais le
    # ``geometry.kwc`` écrit par l'atelier ; lui seul à défaut de fiche.
    if modules and watt_pan:
        kwc = modules * watt_pan / 1000.0
    else:
        kwc = nombre_fini(geo.get('kwc')) or nombre_fini(res.get('kwc'))
    if kwc is None and modules and watt_annonce:
        kwc = modules * watt_annonce / 1000.0
    orientation = orientation_du_pan(zone, toit_plat_corrige=toit_plat_corrige)
    pan = {
        'cle': str(zone.get('id') or 'zone-%d' % (index + 1)),
        'kind': 'toit',
        'libelle': libelle,
        'modules': modules,
        'kwc': round(kwc, 3) if (kwc and modules) else None,
        'inclinaison_deg': orientation['inclinaison_deg'],
        'azimut_deg': orientation['azimut_deg'],
        'source': source,
        'module_id': module_id,
        'produit_id': (fiche or {}).get('produitId'),
        'module_wc': watt_pan,
        # ACAL1029 (D-ACAL-39) — posé à plat sur la couverture (même sens
        # que ``calepinage/services/etapes/thermique.py::_pose_du_plan``).
        'affleurant': geo.get('flush') is True,
    }
    if zone.get('existant') is True:
        # ACAL573 — modules DÉJÀ en place : gardés ici (production et
        # chaînes du calepinage), jamais vendus (``pans_vendus``).
        pan['existant'] = True
    if module_id is not None and modele is None:
        # Lot 22 — le constat, même sur un pan non pavé : la porte
        # d'import (``io_layout._refuser_module_inconnu``) le lit ici.
        pan['module_introuvable'] = constat_module_du_pan_introuvable(libelle)
    if modules <= 0:
        pan['kwc'] = None
        pan['avertissement'] = 'pan %s non pavé — non chiffré' % libelle
    elif module_id is not None and modele is None:
        pan['refus_champ'] = 'zones.%d.geometry.moduleId' % index
        # Reprise ACAL935 (jumeau de ``poseSurfaces.N.moduleWc`` plus bas)
        # — la phrase dit QUOI faire et OÙ, par le libellé de l'écran
        # (« Module du pan », sélecteur du pan dans l'atelier).
        # ``refus_champ`` reste le contrat du corps de refus. Lot 22 :
        # ``refus_sans_suite`` (synchronisations) ne nomme aucun bouton ;
        # ``refus`` (générateur) y ajoute « Générer le devis ».
        pan['refus_sans_suite'] = (
            "%s — sans lui, ses %d modules ne peuvent pas être chiffrés. "
            "Sélectionnez ce pan et choisissez son module dans "
            "« Module du pan »."
            % (pan['module_introuvable'], modules))
        pan['refus'] = '%s %s' % (pan['refus_sans_suite'],
                                  SUITE_GENERER_LE_DEVIS)
    return pan


def cle_de_surface(index, surface):
    """La clé du pan d'une surface de pose (``str(id)``, repli ``surface-<rang+1>``) : LA règle partagée."""
    return str(surface.get('id') or 'surface-%d' % (index + 1))


def _pan_de_surface(index, surface):
    """Le pan d'une surface de pose de :func:`lire_pans` (corps inchangé)."""
    moteur = surface.get('engine')
    moteur = moteur if isinstance(moteur, dict) else {}
    modules = _entier_pose(moteur.get('modules')) or 0
    watt = nombre_fini(surface.get('moduleWc'))
    kind = surface.get('kind')
    kind = kind if kind in KINDS_SURFACE else 'sol'
    libelle = str(surface.get('label') or surface.get('id')
                  or 'Surface %d' % (index + 1))
    rangee = nombre_fini(surface.get('rowAzimuthDeg'))
    if rangee is None and surface.get('rowAzimuthDeg') == 0:
        rangee = 0.0
    pan = {
        'cle': cle_de_surface(index, surface),
        'kind': kind,
        'libelle': libelle,
        'modules': modules,
        'kwc': (round(modules * watt / 1000.0, 3)
                if (modules and watt) else None),
        'inclinaison_deg': surface.get('tiltDeg'),
        # ACAL921 (D-ACAL-300) — azimut de FACE = ``rowAzimuthDeg`` tel que
        # saisi (180 = sud, comme l'écran), sans + 90.
        'azimut_deg': rangee % 360.0 if rangee is not None else None,
        'source': 'engine.modules',
        'module_id': None,
        'produit_id': None,
        'module_wc': watt,
        'affleurant': False,
    }
    if modules <= 0:
        pan['avertissement'] = 'pan %s non pavé — non chiffré' % libelle
    elif watt is None:
        pan['refus_champ'] = 'poseSurfaces.%d.moduleWc' % index
        # ACAL935 — la phrase dit QUOI faire et OÙ, avec les mots de
        # l'écran (le nom interne du champ n'apparaît jamais ; sa clé,
        # ``refus_champ``, reste le contrat du corps de refus).
        nom_surface, onglet = nom_ecran_de_surface(kind)
        # Lot 22 — même partage que le pan de toit : la suite « Générer
        # le devis » sur la seule route du générateur.
        pan['refus_sans_suite'] = (
            "%s « %s » : renseignez « Module — puissance (Wc) »%s — "
            "sans elle, ses %d modules ne peuvent pas être chiffrés."
            % (nom_surface, libelle, onglet, modules))
        pan['refus'] = '%s %s' % (pan['refus_sans_suite'],
                                  SUITE_GENERER_LE_DEVIS)
    return pan


def lire_pans(layout, *, toit_plat_corrige=False):
    """Corps de ``apps/ventes/domain/geometrie.py::pans_du_document`` (voir
    sa documentation, inchangée), déplacé à l'identique par ACAL1002.
    """
    layout = layout if isinstance(layout, dict) else {}
    pans = []
    watt_annonce = nombre_fini(layout.get('panelWatt') or layout.get('watt'))
    catalogue = catalogue_modules(layout)
    zones = (layout.get('zones') or layout.get('areas')
             or layout.get('pans') or [])
    for index, zone in enumerate(zones if isinstance(zones, list) else []):
        if not isinstance(zone, dict):
            continue
        pans.append(_pan_de_toit(index, zone, watt_annonce, catalogue,
                                 toit_plat_corrige))

    surfaces = layout.get('poseSurfaces')
    for index, surface in enumerate(
            surfaces if isinstance(surfaces, list) else []):
        if not isinstance(surface, dict):
            continue
        pans.append(_pan_de_surface(index, surface))
    return pans


def pans_poses(document, *, toit_plat_corrige=False):
    """ACAL1002 — les pans POSÉS (au moins un module) d'un document.

    Rend, dans l'ordre du document (toit puis surfaces de pose),
    ``[{cle, nature ('toit'|'surface'), modules, inclinaison_deg,
    azimut_deg, pose ('portrait'|'paysage'|'mixte'|None), est_ouest}]``.
    Compte et orientation sont ceux de :func:`lire_pans` (la lecture du
    devis), au bit près. ``pose`` est ``geometry.panelOrientation`` du pan
    (ACAL601) ; absente ou inconnue, ``None`` — jamais devinée (une surface
    de pose n'en déclare pas). ``est_ouest`` : ``geometry.family ==
    'eastwest'`` (ACAL911) ; jamais vrai pour une surface de pose.
    """
    document = document if isinstance(document, dict) else {}
    zones = (document.get('zones') or document.get('areas')
             or document.get('pans') or [])
    # Un pan de toit de :func:`lire_pans` par zone ``dict``, dans l'ordre.
    zones = iter([z for z in (zones if isinstance(zones, list) else [])
                  if isinstance(z, dict)])
    poses = dict(POSES)
    rendus = []
    for pan in lire_pans(document, toit_plat_corrige=toit_plat_corrige):
        toit = pan['kind'] == 'toit'
        geo = next(zones).get('geometry') if toit else None
        if pan['modules'] <= 0:
            continue
        geo = geo if isinstance(geo, dict) else {}
        pose = geo.get('panelOrientation')
        rendus.append({
            'cle': pan['cle'],
            'nature': 'toit' if toit else 'surface',
            'modules': pan['modules'],
            'inclinaison_deg': pan['inclinaison_deg'],
            'azimut_deg': pan['azimut_deg'],
            'pose': poses.get(pose) if isinstance(pose, str) else None,
            'est_ouest': geo.get('family') == 'eastwest',
        })
    return rendus
