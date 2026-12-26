"""CMP1/CMP2 — chaînes C&I conçues APPAREIL PAR APPAREIL (D-CMP-1).

Le calepinage (``core.electrique.chaines.concevoir_chaines``) impose des
chaînes ÉGALES sur tout un pan et laisse des modules « en réserve » ; sur un
champ C&I de 282 modules il rend 47 chaînes de 6 (123 A sur une entrée de
48 A). Ici, un onduleur reçoit TOUS ses modules : des chaînes de deux
longueurs voisines (``base`` et ``base + 1``), chacune dans la fenêtre de
tension publiée (``fenetre_admissible``, lecture seule), groupées par entrée
MPPT (une longueur par entrée, au plus ``chaînes par entrée`` chaînes, courant
Imp ≤ courant maxi publié de l'entrée). Aucune découpe partielle : sinon
BLOQUANT nommé.

La longueur est bornée par l'onduleur ET par le matériel DC (sectionneur, parafoudre, câble, et
fusible quand une entrée reçoit assez de chaînes pour l'exiger) : LA borne de l'étude électrique
(``core.electrique.tensions_dc``), pour ne jamais vendre une chaîne que l'étude refuse.

PUR : ni Django, ni base, ni ``apps.*``. Déterministe.
"""
from __future__ import annotations

import math
from types import SimpleNamespace

from core.electrique.chaines import fenetre_admissible
from core.electrique.protections import SEUIL_CHAINES_PARALLELES_FUSIBLE
from core.electrique.tensions_dc import SECTIONNEUR, limites_des_organes
from core.electrique.types import TEMP_CHAUD_DEFAUT_C, TEMP_FROID_DEFAUT_C


def _chaines_par_entree(module, spec, chaines_max_par_mppt=None):
    """Chaînes raccordables par entrée MPPT, ou ``None`` (fiche illisible)."""
    try:
        imp, i_max = float(module.imp_a), float(spec.i_max_mppt_a)
    except (AttributeError, TypeError, ValueError):
        return None
    if chaines_max_par_mppt:
        spm = int(chaines_max_par_mppt)
    elif imp > 0 and i_max > 0:
        spm = max(1, int(math.floor(i_max / imp + 1e-9)))
    else:
        return None
    isc_max = getattr(spec, 'isc_max_mppt_a', None)   # publiée seulement
    try:
        isc = float(module.isc_a)
        if isc_max and isc > 0:
            limite = int(math.floor(float(isc_max) / isc + 1e-9))
            spm = min(spm, max(1, limite))
    except (AttributeError, TypeError, ValueError):
        pass
    return max(1, spm)


def _limites_dc(tensions_organes_dc, chaines_par_entree, spec):
    """Les tensions assignées du matériel DC, à la forme de ``fenetre_admissible``.
    ``tensions_organes_dc`` : celles du catalogue de la société (``()`` = le seul matériel
    courant) ; ``spec`` : l'onduleur, qui peut déclarer des protections DC intégrées.
    Le parafoudre compte toujours : la longueur de liaison n'est pas connue ici."""
    limites = limites_des_organes(
        SimpleNamespace(tensions_organes_dc=tensions_organes_dc, onduleur=spec))
    if (chaines_par_entree or 0) < SEUIL_CHAINES_PARALLELES_FUSIBLE:
        return limites      # le fusible n'est pas exigé : ``fenetre_admissible`` l'écarte
    return ((SECTIONNEUR, min(tension for _organe, tension in limites)),)


def _fenetre(module, spec, temp_froid_c=TEMP_FROID_DEFAUT_C, limites=()):
    """``(longueur_min, longueur_max, motif_trop_etroite, tension)`` ou ``None``
    quand la fiche de l'onduleur ne publie aucune borne haute (celle du matériel
    DC ne la remplace pas) ; ``tension`` : celle du matériel DC (V) quand c'est
    lui, et non l'onduleur, qui limite. ``temp_froid_c`` (ADEV122) : le froid
    de LA règle partagée (``core.electrique.types.froid_de_dimensionnement``)
    fourni par l'appelant ; à défaut, −5 °C."""
    try:
        f = fenetre_admissible(module, spec, temp_froid_c,
                               TEMP_CHAUD_DEFAUT_C, limites_organes=limites)
    except (AttributeError, TypeError, ValueError):
        return None
    if f.max_par_voc is None and f.max_par_mppt is None:
        return None
    tension = f.limite_organes_v if f.organe_ferme_la_plage else None
    return f.longueur_min, f.longueur_max, f.motif if f.trop_etroite else '', tension


def capacite_modules(module, spec, chaines_max_par_mppt=None,
                     temp_froid_c=TEMP_FROID_DEFAUT_C, tensions_organes_dc=()):
    """Nombre maxi de modules qu'un appareil raccorde (entrées × chaînes par
    entrée × longueur maxi) ; ``None`` quand la fiche ne permet pas de le dire
    ou que la fenêtre est vide."""
    spm = _chaines_par_entree(module, spec, chaines_max_par_mppt)
    fen = _fenetre(module, spec, temp_froid_c, _limites_dc(tensions_organes_dc, spm, spec))
    if spm is None or fen is None or fen[2]:
        return None
    try:
        return int(spec.n_mppt) * spm * fen[1]
    except (AttributeError, TypeError, ValueError):
        return None


def _decouper(n, spm, n_mppt, lmin, lmax):
    """Le moins de chaînes qui raccordent ``n`` modules : ``[(longueur,
    nb_chaines)]`` groupé par entrée, ou ``None``."""
    s = max(1, -(-n // lmax))
    while s * lmin <= n and s <= n_mppt * spm:
        base, extra = divmod(n, s)
        lots = [(base + 1, extra), (base, s - extra)]
        lots = [(lon, nb) for lon, nb in lots if nb]
        if base >= lmin and all(lon <= lmax for lon, _ in lots) \
                and sum(-(-nb // spm) for _, nb in lots) <= n_mppt:
            return lots
        s += 1
    return None


def longueur_max_appareil(module, spec, temp_froid_c=TEMP_FROID_DEFAUT_C,
                          chaines_max_par_mppt=None, tensions_organes_dc=()):
    """Longueur maxi d'une chaîne (fenêtre de tension et matériel DC) ou ``None``."""
    spm = _chaines_par_entree(module, spec, chaines_max_par_mppt)
    fen = _fenetre(module, spec, temp_froid_c, _limites_dc(tensions_organes_dc, spm, spec))
    return fen[1] if fen and not fen[2] else None


def concevoir_chaines_ci(module, spec, nb_modules, *, produit=None, nom='',
                         chaines_max_par_mppt=None, temp_froid_c=TEMP_FROID_DEFAUT_C,
                         tensions_organes_dc=()):
    """Chaînes d'UN onduleur pour ``nb_modules`` modules : ``{produit,
    nb_modules, nb_chaines, bloquants, entrees:[{mppt, nb_chaines,
    longueur}]}`` — ``None`` si la fiche ne permet pas de concevoir (le
    parent dit « chaînes à vérifier »). ``coupe_impossible`` : un autre appareil
    peut encore convenir (entrées insuffisantes, ou matériel DC trop bas)."""
    spm = _chaines_par_entree(module, spec, chaines_max_par_mppt)
    fen = _fenetre(module, spec, temp_froid_c, _limites_dc(tensions_organes_dc, spm, spec))
    sortie = {'produit': produit, 'nb_modules': nb_modules, 'nb_chaines': 0,
              'bloquants': [], 'entrees': [], 'coupe_impossible': False}
    if spm is None or fen is None:
        return None
    lmin, lmax, motif, tension_dc = fen
    if nb_modules <= 0:
        return sortie
    nom = nom or str(produit)
    if motif:
        sortie['coupe_impossible'] = tension_dc is not None
        sortie['bloquants'].append(motif)
        return sortie
    lots = _decouper(nb_modules, spm, int(spec.n_mppt), lmin, lmax)
    if lots is None:
        sortie['coupe_impossible'] = True
        sortie['bloquants'].append(
            'aucune découpe ne raccorde les %d modules sur %s (%d entrées × '
            '%d chaîne(s), chaînes de %d à %d modules%s)'
            % (nb_modules, nom, int(spec.n_mppt), spm, lmin, lmax,
               '' if tension_dc is None else
               ', limitées par le matériel DC de %d V' % round(tension_dc)))
        return sortie
    mppt = 0
    for longueur, nb in lots:
        while nb > 0:
            mppt += 1
            pris = min(nb, spm)
            sortie['entrees'].append(
                {'mppt': mppt, 'nb_chaines': pris, 'longueur': longueur})
            nb -= pris
    sortie['nb_chaines'] = sum(e['nb_chaines'] for e in sortie['entrees'])
    return sortie
