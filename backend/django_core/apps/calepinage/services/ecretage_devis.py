"""Écrêtage d'un ONDULEUR IMPOSÉ sur la pose d'un devis (fondateur 04/12/2026).

POURQUOI. La page client jugeait l'onduleur par la règle des 80 %
(``dimensionnement.RATIO_ONDULEUR_MIN``) — une règle de composition, pas une
mesure. D1 : la page client lit l'écrêtage de la SIMULATION du calepinage,
calculé avec l'onduleur DES LIGNES DU DEVIS, même si le calepinage n'en
désigne aucun (ou un autre).

COMMENT. Une simulation À BLANC (``enregistrer=False`` — rien n'est écrit sur
le calepinage, aucun statut ne bouge) avec le matériel du calepinage dont
l'onduleur est REMPLACÉ par la fiche du produit vendu, et sa puissance AC
TOTALE posée à celle du devis (kW × quantité), exactement comme le balayage
``ratio_dc_ac`` (``balayage._onduleur_au_ratio``) : même météo en cache, même
chaîne, même étape « écrêtage ». Rien ne tourne dans une requête : seul le
job Celery de ventes appelle :func:`ecretage_onduleur_impose`.

LE CHAMP AGRANDI (+k panneaux) — APPROXIMATION ASSUMÉE. L'étape publie
l'histogramme de l'énergie par classe de puissance DEMANDÉE (avant plafond,
ACAL736, ramené à l'année moyenne). :func:`ecretage_mis_a_l_echelle`
multiplie chaque classe par ``facteur`` (= kWc visé ÷ kWc simulé) et la
re-plafonne à la borne, la puissance de chaque classe étant prise à son
MILIEU. Hypothèses : les panneaux ajoutés produisent comme le champ simulé
(même orientation, même ombrage) ; le déclassement thermique heure par heure
n'est pas rejoué (borne nominale) ; l'erreur de classe est ≤ une demi-largeur
(borne ÷ 40). Aucun appel réseau, aucun nouveau calcul de chaîne.
"""
from __future__ import annotations

import types

#: Le bloc de l'étape « écrêtage » dans la cascade publiée.
ETAPE_ECRETAGE = 'ecretage'


class EcretageIndisponible(ValueError):
    """Refus nommé : pas de pose, pas d'onduleur lisible, pas d'étape."""


def _etape(cascade, nom):
    return next((e for e in (cascade or {}).get('etapes') or ()
                 if isinstance(e, dict) and e.get('etape') == nom), None)


def _chercher(noeud, cle):
    """La première valeur numérique de ``cle`` dans ``noeud`` (récursif)."""
    if isinstance(noeud, dict):
        valeur = noeud.get(cle)
        if isinstance(valeur, (int, float)) and not isinstance(valeur, bool):
            return float(valeur)
        enfants = noeud.values()
    elif isinstance(noeud, list):
        enfants = noeud
    else:
        return None
    for enfant in enfants:
        trouve = _chercher(enfant, cle)
        if trouve is not None:
            return trouve
    return None


def materiel_onduleur_impose(calepinage, *, produit_id, ac_kw_total,
                             layout=None):
    """``(materiel, kwc)`` : le matériel résolu du calepinage, onduleur
    remplacé par la fiche de ``produit_id`` (bornée société) et AC unitaire
    posé pour que nombre × AC = ``ac_kw_total``. Lève
    :class:`EcretageIndisponible` avec le motif."""
    from .balayage import BalayageInvalide, _onduleur_au_ratio
    from .electrique import entree_stockee, resoudre_materiel

    if not produit_id or not ac_kw_total or ac_kw_total <= 0:
        raise EcretageIndisponible("onduleur du devis illisible")
    entree = dict(entree_stockee(calepinage), onduleur_produit=produit_id)
    materiel = resoudre_materiel(getattr(calepinage, 'company', None), entree,
                                 calepinage=calepinage)
    if not materiel.get('onduleur'):
        raise EcretageIndisponible("fiche de l'onduleur du devis introuvable")
    document = layout if layout is not None else getattr(
        calepinage, 'roof_layout', None)
    try:
        base, kwc, nombre = _onduleur_au_ratio(calepinage, document, materiel)
    except BalayageInvalide as exc:
        raise EcretageIndisponible(str(exc)) from exc
    fiche = dict(base.get('onduleur') or {})
    ancien = fiche.get('ac_kw')
    fiche['ac_kw'] = float(ac_kw_total) / float(nombre)
    # La puissance apparente suit la puissance active dans le même rapport.
    if (isinstance(fiche.get('s_max_kva'), (int, float))
            and isinstance(ancien, (int, float)) and ancien > 0):
        fiche['s_max_kva'] = float(fiche['s_max_kva']) * fiche['ac_kw'] / ancien
    return dict(base, onduleur=fiche), kwc


def ecretage_onduleur_impose(calepinage, *, produit_id, ac_kw_total,
                             variante=None, client=None, simuler=None):
    """Simulation à blanc avec l'onduleur imposé : ``{pct, kwh_an,
    recupere_batterie_kwh, borne_kw, kwc, histogramme}``. ``simuler`` est
    injectable (tests). Lève :class:`EcretageIndisponible`."""
    layout = getattr(variante, 'roof_layout', None) if variante else None
    materiel, kwc = materiel_onduleur_impose(
        calepinage, produit_id=produit_id, ac_kw_total=ac_kw_total,
        layout=layout)
    if simuler is None:
        from .simulation import simuler_calepinage as simuler
    fantome = (types.SimpleNamespace(roof_layout=layout, resultat=None, pk=None)
               if layout is not None else None)
    sortie = simuler(calepinage, forcer=True, enregistrer=False, client=client,
                     materiel=materiel, variante=fantome)
    cascade = (sortie.get('blocs') or {}).get('cascade')
    etape = _etape(cascade, ETAPE_ECRETAGE)
    entree = (etape or {}).get('entree') or {}
    distribution = entree.get('distribution') or {}
    if entree.get('ecretage_pct') is None or not distribution:
        raise EcretageIndisponible(
            (etape or {}).get('motif') or "étape « écrêtage » omise")
    batterie = _etape(cascade, 'batterie')
    return {
        'pct': round(float(entree['ecretage_pct']), 3),
        'kwh_an': distribution.get('energie_ecretee_kwh'),
        'recupere_batterie_kwh': _chercher(batterie, 'ecretage_recupere_kwh'),
        'borne_kw': entree.get('borne_kw'),
        'kwc': round(float(kwc), 3),
        'histogramme': {'borne_kw': distribution.get('borne_kw'),
                        'classes': [[c.get('de_kw'), c.get('a_kw'), c.get('energie_kwh')]
                                    for c in distribution.get('classes') or ()]},
    }


def ecretage_mis_a_l_echelle(histogramme, facteur, borne_kw=None):
    """``{pct, kwh_an}`` du champ multiplié par ``facteur`` (voir l'en-tête
    du module : approximation par milieu de classe), plafonné à ``borne_kw``
    (défaut : la borne de l'histogramme). ``None`` si l'histogramme est
    illisible."""
    histogramme = histogramme or {}
    borne = borne_kw if borne_kw is not None else histogramme.get('borne_kw')
    classes = histogramme.get('classes') or ()
    try:
        borne, facteur = float(borne), float(facteur)
    except (TypeError, ValueError):
        return None
    if borne <= 0 or facteur <= 0 or not classes:
        return None
    total = perdu = 0.0
    for de_kw, a_kw, energie in classes:
        milieu = (float(de_kw) + float(a_kw)) / 2.0 * facteur
        energie = float(energie or 0.0) * facteur
        if milieu <= 0 or energie <= 0:
            continue
        total += energie
        perdu += energie * max(0.0, 1.0 - borne / milieu)
    if total <= 0:
        return None
    return {'pct': round(perdu / total * 100.0, 3), 'kwh_an': round(perdu, 1)}
