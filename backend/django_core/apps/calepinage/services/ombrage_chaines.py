"""CAL98 — faire remonter l'ombrage AU NIVEAU DE LA CHAÎNE électrique.

LE CONSTAT
----------
Le noyau ne fait qu'un chaînage de modules par pan, sans AUCUNE notion
d'ombrage (``core/calepinage/electrique.py`` — le stringing détaillé est
documenté hors moteur), et l'accès solaire PAR MODULE est calculé CÔTÉ CLIENT
(``apps/web/src/lib/shadingEngine.ts`` : ``pointSolarAccess`` /
``cellsSolarAccess``). Le backend n'y a donc accès que si le document le
PERSISTE — ce que CAL248 a posé : ``zones[].geometry.solarAccess.values``,
« un facteur d'accès solaire par module, DANS LE MÊME ORDRE que ``panels`` ;
une entrée ``null`` = module non calculé (jamais 1) ».

Or la perte d'un module ombré se propage à TOUTE la chaîne (le courant d'une
série est celui de son module le plus faible —
https://www.trace-software.com/en/benefits-archelios-pro-photovoltaic-software/).
Une chaîne qui contient LE module le plus ombré du toit n'est donc pas une
chaîne comme les autres, et personne ne le voyait.

CE QUE CE MODULE FAIT — ET NE FAIT PAS
--------------------------------------
Il fournit la GÉOMÉTRIE et l'ACCÈS : pour chaque chaîne, la liste de ses
modules et leur accès solaire LU DANS LE DOCUMENT, plus le signalement des
chaînes dont un module est nettement plus ombré que les autres, avec l'écart
CHIFFRÉ. **Aucun kWh n'est calculé ici** : le calcul de production par chaîne
appartient à la partie production.

**AUCUN SIGNALEMENT INVENTÉ.** Accès solaire absent du document ⇒ silence
EXPLICITE (``mesure: False`` + motif), jamais un « tout va bien » ni un
module supposé à 100 % — un module sans accès calculé n'est pas un module non
ombré.

**AUCUN SEUIL DEVINÉ.** Le signalement de base ne repose sur aucun nombre
arbitraire : est signalée la chaîne qui contient LE module le plus ombré du
toit (une comparaison, pas un seuil). Un seuil d'écart supplémentaire existe,
mais il est SAISI (``ecart_signale``) — absent, il ne s'applique pas.

LE JOINT ENTRE LE DOCUMENT ET L'ÉLECTRIQUE
-------------------------------------------
L'affectation (CAL125, ``services/chaines.affectation``) repère ses modules
``« <pan>#<rang> »``, le rang comptant à partir de 1 dans l'ordre des modules
du pan — le MÊME ordre que ``panels`` et donc que ``solarAccess.values``.
C'est ce rang qui sert d'index ; quand le document porte moins de valeurs que
le pan n'a de modules, les modules au-delà sont publiés SANS accès (et
l'avertissement le dit), jamais complétés. Lot 69 — quand le pan porte ses
panneaux posés (``panels``) et que la table n'en a pas autant de valeurs, la
table est PÉRIMÉE (calculée pour une autre pose) : elle n'est pas lue du tout
(``pans_a_acces_perime``, ``MOTIF_ACCES_PERIME``).
"""
from __future__ import annotations
from .valeurs import nombre as _nombre

__all__ = ['MOTIF_ACCES_PERIME', 'MOTIF_SANS_ACCES', 'acces_des_modules',
           'acces_par_bande', 'acces_par_module', 'modules_sous_seuil',
           'motif_ombres_non_mesurees', 'motifs_acces_perime',
           'ombrage_des_chaines', 'pans_a_acces_perime']

MOTIF_SANS_ACCES = (
    "L'accès solaire de chaque panneau n'est pas calculé : lancez le calcul des ombres du toit, aucune "
    "ombre n'est supposée d'ici là.")


def _hauts(objets):
    """Les objets dont la hauteur SAISIE est > 0 : seuls ceux-là portent une
    ombre (schéma v2 : sans ``heightM``, un obstacle est PLAT)."""
    return sum(1 for objet in objets or ()
               if isinstance(objet, dict)
               and (_nombre(objet.get('heightM')) or 0) > 0)


def _sources_d_ombre(layout):
    """T4-U1-023 — ``(obstacles, voisins)`` du document qui portent une ombre.

    ``zones[].obstacles[]`` et ``environment[]`` (arbres, bâtiments voisins)
    dont la hauteur est saisie. Un compte, jamais une ombre calculée ici : le
    calcul vit dans l'atelier, qui l'enregistre dans ``solarAccess``."""
    if not isinstance(layout, dict):
        return 0, 0
    obstacles = sum(_hauts(zone.get('obstacles'))
                    for zone in layout.get('zones') or ()
                    if isinstance(zone, dict))
    return obstacles, _hauts(layout.get('environment'))


def _compte(nombre, singulier, pluriel):
    return '%d %s' % (nombre, singulier if nombre == 1 else pluriel)


def motif_ombres_non_mesurees(layout):
    """T4-U1-023 — la phrase servie quand des objets hauts sont posés mais
    qu'aucune lecture d'ombre n'est enregistrée ; ``None`` sans objet haut
    (« pas encore calculée » reste alors vrai tel quel)."""
    obstacles, voisins = _sources_d_ombre(layout)
    if not (obstacles or voisins):
        return None
    objets = ' et '.join(filter(None, (
        _compte(obstacles, 'obstacle', 'obstacles') if obstacles else '',
        _compte(voisins, 'objet voisin', 'objets voisins') if voisins else '')))
    # X2 (cloud4) — « non comptée » dit OÙ : l'étape Panneaux montre à côté l'estimation de l'outil (« ≈ 1 % »).
    verbe = 'fait' if obstacles + voisins == 1 else 'font'
    return ('Ce toit porte %s qui %s de l’ombre, pas encore comptée dans la production simulée : ouvrez le calcul '
            'des ombres du toit, puis relancez la simulation.' % (objets, verbe))


MOTIF_ACCES_PERIME = (
    "L'ombre sur chaque panneau du pan « {pan} » a été calculée pour une autre pose ({valeurs} valeurs pour "
    "{panneaux} panneaux posés) : elle n'est pas comptée, la production est simulée sans ombre par panneau. "
    "Ombrage à recalculer : ouvrez l’étape Panneaux et enregistrez.")


def _valeurs_d_acces(geometrie):
    """Lot 69 — ``(valeurs, perimee)`` de ``solarAccess`` d'une géométrie de pan.

    Une table dont la longueur diffère des panneaux POSÉS (``panels``) a été
    calculée pour une autre pose : PÉRIMÉE, elle n'est pas lue (``None``,
    ``True``) — jamais une production sur une partie des panneaux. Sans
    ``panels`` (document ancien), la table est lue telle quelle."""
    acces = (geometrie.get('solarAccess')
             if isinstance(geometrie, dict) else None)
    valeurs = (acces.get('values') if isinstance(acces, dict) else None)
    if not isinstance(valeurs, list):
        return None, False
    panneaux = geometrie.get('panels')
    if isinstance(panneaux, list) and len(panneaux) != len(valeurs):
        return None, True
    return valeurs, False


def pans_a_acces_perime(layout):
    """Lot 69 — ``[(repère du pan, nb de valeurs, nb de panneaux)]`` des pans
    dont la table d'accès ne correspond pas à la pose, dans l'ordre du
    document ; repère = ``label``, sinon ``id``."""
    zones = ((layout or {}).get('zones')
             if isinstance(layout, dict) else None) or []
    perimes = []
    for zone in zones:
        geometrie = zone.get('geometry') if isinstance(zone, dict) else None
        if _valeurs_d_acces(geometrie)[1]:
            perimes.append((str(zone.get('label') or zone.get('id') or ''),
                            len(geometrie['solarAccess']['values']),
                            len(geometrie['panels'])))
    return perimes


def motifs_acces_perime(layout):
    """Lot 69 — la phrase (cause + geste) de chaque pan à table périmée."""
    return [MOTIF_ACCES_PERIME.format(pan=pan, valeurs=valeurs, panneaux=panneaux)
            for pan, valeurs, panneaux in pans_a_acces_perime(layout)]


def acces_par_module(layout):
    """``{repère du pan: [accès solaire, …]}`` LU dans le document.

    Les deux repères du pan (son ``label`` et son ``id``) mènent à la même
    liste : l'affectation nomme ses modules avec l'un ou l'autre selon la
    façon dont le pan a été étiqueté. Lot 69 — un pan à table PÉRIMÉE
    (``pans_a_acces_perime``) n'y figure pas : sans accès, comme avant tout
    calcul des ombres.
    """
    zones = ((layout or {}).get('zones')
             if isinstance(layout, dict) else None) or []
    par_pan = {}
    for zone in zones:
        if not isinstance(zone, dict):
            continue
        valeurs = _valeurs_d_acces(zone.get('geometry'))[0]
        if valeurs is None:
            continue
        lues = [_nombre(valeur) for valeur in valeurs]
        for repere in (zone.get('label'), zone.get('id')):
            if repere:
                par_pan[str(repere)] = lues
    return par_pan


def _bandes_valides(bandes, valeurs):
    """Les bandes alignées sur ``valeurs``, ou ``None`` : refus EN BLOC d'une
    liste de longueur différente, d'une bande de moins de deux valeurs ou
    d'une valeur hors [0 ; 1] (jamais complétée). Un module sans bandes
    (``null``) reste ``None`` à sa place."""
    if not isinstance(bandes, list) or len(bandes) != len(valeurs):
        return None
    lues = []
    for module in bandes:
        if module is None:
            lues.append(None)
            continue
        if not isinstance(module, list) or len(module) < 2:
            return None
        valeurs_bande = [_nombre(valeur) for valeur in module]
        if any(v is None or not 0 <= v <= 1 for v in valeurs_bande):
            return None
        lues.append(valeurs_bande)
    return lues


def acces_par_bande(layout):
    """ACAL731 — ``{repère du pan: [[accès de la bande, …] | None, …]}`` LU
    dans ``zones[].geometry.solarAccess.bandes`` (ACAL721 l'écrit), aligné sur
    ``values`` ; les deux repères du pan (``label`` et ``id``) comme
    ``acces_par_module``. Un pan sans ``bandes`` n'y figure pas ; des bandes
    de longueur fautive ou hors [0 ; 1] rendent ``None`` pour le pan."""
    zones = ((layout or {}).get('zones')
             if isinstance(layout, dict) else None) or []
    par_pan = {}
    for zone in zones:
        geometrie = zone.get('geometry') if isinstance(zone, dict) else None
        acces = (geometrie.get('solarAccess')
                 if isinstance(geometrie, dict) else None)
        if not isinstance(acces, dict) or acces.get('bandes') is None:
            continue
        valeurs = _valeurs_d_acces(geometrie)[0]
        lues = (_bandes_valides(acces['bandes'], valeurs)
                if isinstance(valeurs, list) else None)
        for repere in (zone.get('label'), zone.get('id')):
            if repere:
                par_pan[str(repere)] = lues
    return par_pan


def _acces_par_cle_de_module(layout):
    """ACAL265 — ``{'<clé du pan>#<n>': accès}`` : LA clé de
    ``chaines.affectation`` (``zone.id`` + numéro stable du panneau, sinon
    son rang), jamais le libellé du pan."""
    from .production import cle_de_module, cle_de_pan, numeros_des_modules

    zones = ((layout or {}).get('zones')
             if isinstance(layout, dict) else None) or []
    par_module = {}
    for rang_zone, zone in enumerate(zones, start=1):
        if not isinstance(zone, dict):
            continue
        geometrie = zone.get('geometry')
        valeurs = _valeurs_d_acces(geometrie)[0]
        if valeurs is None:
            continue
        cle = cle_de_pan(zone, rang_zone)
        numeros = numeros_des_modules(geometrie)
        for rang, valeur in enumerate(valeurs, start=1):
            par_module[cle_de_module(cle, rang, numeros)] = _nombre(valeur)
    return par_module


def acces_des_modules(layout):
    """ACAL754 — ``{'<pan>#<n>': accès}`` dans l'ordre des pans du document,
    tel que persisté (``None`` = module non calculé) ; ``{}`` sans accès."""
    return dict(_acces_par_cle_de_module(layout))


def modules_sous_seuil(layout, affectation, seuil):
    """ACAL647 — les modules de l'affectation dont l'accès solaire est SOUS
    ``seuil`` (réglage société ``seuil_acces_optimiseur``), dans l'ordre de
    l'affectation : ce que l'écran propose d'équiper d'un optimiseur.

    ``seuil`` vide ⇒ ``[]`` (aucune proposition, aucun seuil deviné) ; un
    module sans accès calculé n'est jamais proposé."""
    limite = _nombre(seuil)
    if limite is None:
        return []
    acces = _acces_par_cle_de_module(layout)
    cles = (str((ligne or {}).get('module') or '') for ligne in affectation or ())
    return [cle for cle in cles
            if acces.get(cle) is not None and acces[cle] < limite]


def ombrage_des_chaines(layout, affectation, *, ecart_signale=None):
    """L'accès solaire, chaîne par chaîne, et les chaînes à regarder.

    Args:
        layout: le document ``roof_layout`` v2.
        affectation: la table ``[{module, pan, chaine, onduleur, mppt}]`` de
            ``services/chaines.affectation`` — la partition RÉELLEMENT
            dimensionnée, jamais une partition recalculée ici.
        ecart_signale: écart d'accès solaire (0 à 1) à partir duquel une
            chaîne est signalée, SAISI. ``None`` ⇒ aucun seuil n'est appliqué
            (seule la chaîne du module le plus ombré est signalée).

    Returns:
        dict — ``mesure`` (le document porte-t-il des accès ?), ``motif``,
        ``chaines`` (``[{chaine, pan, mppt, modules, acces_min, acces_max,
        acces_moyen, ecart_interne, module_le_plus_ombre}]``),
        ``signalements`` (``[{chaine, pan, module, acces, ecart, raison}]``),
        ``modules_sans_acces``, ``avertissements``.
        AUCUN kWh, aucune perte : ce service publie de la géométrie.
    """
    par_pan = acces_par_module(layout)
    lignes = [ligne for ligne in (affectation or [])
              if isinstance(ligne, dict)]

    if not par_pan:
        return {
            'mesure': False, 'motif': MOTIF_SANS_ACCES, 'chaines': [],
            'signalements': [], 'modules_sans_acces': [],
            'avertissements': [],
        }

    par_module = _acces_par_cle_de_module(layout)
    chaines = {}
    sans_acces = []
    avertissements = []
    for ligne in lignes:
        chaine = ligne.get('chaine')
        if chaine is None:
            # Module posé mais câblé à rien (réserve d'appoint du noyau) : il
            # n'appartient à aucune chaîne, donc il n'en ombre aucune.
            continue
        pan = str(ligne.get('pan') or '')
        # ACAL265 — l'accès du module se lit par SA clé (``zone.id#n``) :
        # un pan renommé ou un module retiré ne décale plus la lecture.
        acces = par_module.get(str(ligne.get('module') or ''))
        if acces is None:
            sans_acces.append(str(ligne.get('module') or ''))
        cle = (pan, chaine)
        entree = chaines.setdefault(cle, {
            'chaine': chaine, 'pan': pan, 'mppt': ligne.get('mppt'),
            'chaine_affichee': ligne.get('chaine_affichee', chaine),
            'modules': [],
        })
        entree['modules'].append({'module': ligne.get('module'),
                                  'acces': acces})

    if sans_acces:
        avertissements.append(
            ('1 module affecté n’a pas d’accès solaire dans le document : il n’entre'
             if len(sans_acces) == 1 else f'{len(sans_acces)} modules affectés n’ont pas '
             'd’accès solaire dans le document : ils n’entrent')
            + ' dans aucun écart, sans valeur supposée.')

    publiees = []
    for cle in sorted(chaines, key=lambda c: (c[0], c[1])):
        entree = chaines[cle]
        mesures = [m['acces'] for m in entree['modules']
                   if m['acces'] is not None]
        if mesures:
            acces_min = min(mesures)
            acces_max = max(mesures)
            le_plus_ombre = min(
                (m for m in entree['modules'] if m['acces'] is not None),
                key=lambda m: m['acces'])['module']
            publiees.append(dict(
                entree,
                acces_min=acces_min, acces_max=acces_max,
                acces_moyen=round(sum(mesures) / len(mesures), 4),
                ecart_interne=round(acces_max - acces_min, 4),
                module_le_plus_ombre=le_plus_ombre,
                modules_mesures=len(mesures)))
        else:
            publiees.append(dict(
                entree, acces_min=None, acces_max=None, acces_moyen=None,
                ecart_interne=None, module_le_plus_ombre=None,
                modules_mesures=0))

    mesurees = [c for c in publiees if c['acces_min'] is not None]
    signalements = []
    if mesurees:
        # (1) LA chaîne qui contient le module le plus ombré du toit. Aucun
        # seuil : une comparaison. C'est la garantie exigée par la tâche.
        pire = min(mesurees, key=lambda c: c['acces_min'])
        reference = max(c['acces_max'] for c in mesurees)
        # ACAL1660 — ces phrases entrent dans un document client : virgule décimale française
        # (la mise en forme du rapport, sans calcul), jamais le point d'un `str(float)`.
        from .rapport import nombre_tel_que_servi as _fr
        signalements.append({
            'chaine': pire['chaine'], 'pan': pire['pan'],
            'chaine_affichee': pire['chaine_affichee'],
            'module': pire['module_le_plus_ombre'],
            'acces': pire['acces_min'],
            'ecart': round(reference - pire['acces_min'], 4),
            'raison': (
                'Cette chaîne a le module le plus ombré du toit : '
                f'{_fr(round(pire["acces_min"] * 100, 1))} % d’accès solaire '
                f'contre {_fr(round(reference * 100, 1))} % pour le mieux '
                'exposé, et le courant suit le module le plus faible.'),
        })
        # (2) Le seuil SAISI, s'il l'est : écart INTERNE à une chaîne.
        seuil = _nombre(ecart_signale)
        if seuil is not None and seuil >= 0:
            for chaine in mesurees:
                if chaine['ecart_interne'] < seuil:
                    continue
                if (chaine['chaine'], chaine['pan']) == (pire['chaine'],
                                                         pire['pan']):
                    continue
                signalements.append({
                    'chaine': chaine['chaine'], 'pan': chaine['pan'],
                    'chaine_affichee': chaine['chaine_affichee'],
                    'module': chaine['module_le_plus_ombre'],
                    'acces': chaine['acces_min'],
                    'ecart': chaine['ecart_interne'],
                    'raison': (
                        'Écart interne à la chaîne de '
                        f'{_fr(round(chaine["ecart_interne"] * 100, 1))} points, '
                        f'au-delà du seuil saisi '
                        f'({_fr(round(seuil * 100, 1))} points).'),
                })

    return {
        'mesure': True,
        'motif': '',
        'chaines': publiees,
        'signalements': signalements,
        'modules_sans_acces': sans_acces,
        'avertissements': avertissements,
    }
