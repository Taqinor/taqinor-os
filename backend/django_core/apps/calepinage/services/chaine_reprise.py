"""Lot 59 — la chaîne de pertes en trois temps, et sa REPRISE après un préfixe.

Extrait de ``chaine_pertes.py`` (fichier-mur : il ne grossit pas) :
``appliquer_chaine`` est désormais ``demarrer_chaine`` (la mise en place :
recalage horaire, irradiation incidente), ``executer_etapes`` (la boucle
d'étapes, reprenable à n'importe quel rang) puis ``conclure_chaine`` (la
cascade et la publication). Le comportement est celui d'avant, à l'identique.

La simulation module par module (CALX182) exécute une chaîne par groupe de
modules. Or les étapes qui PRÉCÈDENT ``acces_module`` (la mise en place,
``horizon``, ``ombrage_proche``) ne lisent jamais l'accès propre du module :
:func:`prefixe` les exécute UNE fois par pan, et :func:`reprendre` repart de
cet état pour chaque groupe — les chiffres sont les mêmes au bit près.

Les aides de ``chaine_pertes`` sont lues à l'APPEL (``_cp._executer``…) :
un test qui les remplace par ``mock.patch`` les voit remplacées ici aussi.
"""
from __future__ import annotations

import copy

from apps.calepinage.services import etapes as _etapes

from . import chaine_colonnes as _colonnes
from . import chaine_pertes as _cp
from . import irradiation_mensuelle as _irr

#: La PREMIÈRE étape qui lit l'accès solaire propre au module simulé
#: (``etapes.acces_module.CLE_ACCES_REDUIT``, lue par le seul
#: ``acces_module.acces_du_pan``). Les exclusivités d'``ombrage_proche`` et
#: d'``inter_rangees`` appellent ce lecteur mais n'en lisent que la
#: présence et la méthode, jamais les valeurs : tout ce qui précède cette
#: étape est commun aux modules d'un pan.
PREMIERE_ETAPE_DU_MODULE = 'acces_module'

__all__ = ['PREMIERE_ETAPE_DU_MODULE', 'demarrer_chaine', 'executer_etapes',
           'conclure_chaine', 'prefixe', 'reprendre']


def demarrer_chaine(serie, contexte, phase=None):
    """La mise en place de ``appliquer_chaine`` ; rend l'ÉTAT de la boucle.

    ``{courante, premiere, dernier_connu, kwh_apres, publiees, appliquees,
    irradiation_incidente}`` — ``contexte`` est complété sur place, comme
    avant (météo partagée, heure du site, irradiation mensuelle).
    """
    if phase in (None, 'pan'):
        if phase == 'pan' and 'heure' not in (contexte.get('meteo') or {}):
            raise _cp.ChaineInvalide(
                'Chaîne de pan sans « meteo.heure » : la météo doit être '
                'posée avant les chaînes par pan, sinon IAM, horizon, '
                'inter-rangées et accès module s\'omettent en silence.',
                etape='meteo')
        _cp._refuser_irradiance_horizontale(serie)
        _cp._installer_meteo_partagee(contexte)
        serie = _cp._reindexer_sur_l_heure_du_site(serie, contexte)
        # ACAL128 — l'irradiation INCIDENTE, capturée UNE fois AVANT la
        # première étape : les étapes optiques (horizon, ombrage, accès
        # module, IAM, salissure) réécrivent ``gi_w_m2``, et un PR divisé par
        # l'irradiation de la série FINALE vaudrait 1,0 quoi qu'il arrive.
        irradiation_incidente = _cp.irradiation_kwh_m2(serie)
        # ACAL451 — la même lecture, mois par mois (publiée par la production).
        contexte[_irr.CLE_IRRADIATION_MENSUELLE] = _irr.par_mois(serie)
    else:
        _cp._installer_meteo_partagee(contexte)
        irradiation_incidente = None
    premiere = _cp._arrondi(_etapes.energie_kwh(serie))
    # lot 59 : ``kwh_apres`` = l'énergie de ``courante``.
    return {'courante': serie, 'premiere': premiere,
            'dernier_connu': premiere, 'kwh_apres': premiere,
            'publiees': [], 'appliquees': 0,
            'irradiation_incidente': irradiation_incidente}


def executer_etapes(etapes, etat, contexte, omettre):
    """Exécute ``etapes`` (dans cet ordre) à partir de ``etat``, mis à jour.

    Raises:
        ChaineInvalide: une étape omise a modifié la série.
    """
    courante = etat['courante']
    dernier_connu = etat['dernier_connu']
    kwh_apres = etat['kwh_apres']
    publiees = etat['publiees']
    rangs = {cle: rang for rang, cle in enumerate(_cp.ORDRE_ETAPES, start=1)}
    for nom in etapes:
        rang = rangs[nom]
        kwh_avant = dernier_connu
        if nom in omettre:
            rendue, etape = courante, _etapes.etape_omise(_cp._libelle(nom),
                                                          omettre[nom])
        else:
            # lot 59 : l'énergie DÉJÀ lue de ``courante`` (jamais relue par l'omise).
            rendue, etape = _cp._executer(nom, courante, contexte, kwh_apres)

        if etape['motif_omission']:
            # lot 59 : même objet ⇒ même énergie (précédent du lot 21,
            # ``_refuser_si_modifiee``) ; un autre objet est relu.
            apres = (kwh_apres if rendue is courante
                     else _cp._arrondi(_etapes.energie_kwh(rendue)))
            if not _cp._memes_energies(apres, kwh_avant):
                raise _cp.ChaineInvalide(
                    f'L\'étape « {nom} » se déclare omise mais a modifié la '
                    f'série ({kwh_avant} kWh → {apres} kWh). Une étape omise '
                    'laisse la série inchangée.', etape=nom)
            etape.update(rang=rang, etape=nom, kwh_avant=kwh_avant,
                         kwh_apres=None, perte_kwh=None, perte_pct=None)
            publiees.append(etape)
            continue

        courante = rendue
        kwh_apres = _cp._arrondi(_etapes.energie_kwh(courante))
        perte_kwh, perte_pct = _cp._perte(nom, etape, kwh_avant, kwh_apres)
        etape.update(rang=rang, etape=nom, kwh_avant=kwh_avant,
                     kwh_apres=kwh_apres, perte_kwh=perte_kwh,
                     perte_pct=perte_pct)
        publiees.append(etape)
        etat['appliquees'] += 1
        if kwh_apres is not None:
            dernier_connu = kwh_apres
    etat.update(courante=courante, dernier_connu=dernier_connu,
                kwh_apres=kwh_apres)
    return etat


def conclure_chaine(etat, contexte, resultat=None):
    """``(serie, cascade)`` — et la publication dans ``resultat`` (dict)."""
    publiees = etat['publiees']
    cascade = {
        'etapes': publiees,
        'ordre': [etape['etape'] for etape in publiees],
        'total_pct': _cp._total_pct(etat['premiere'], etat['dernier_connu'],
                                    etat['appliquees']),
        'postes_non_sources': _cp._postes_non_sources(contexte),
        'hash_entree': contexte.get('hash_entree'),
        # ACAL49 — les étapes OMISES de cette chaîne, dans l'ordre.
        'etapes_omises': [etape['etape'] for etape in publiees
                          if etape['motif_omission']],
        # ACAL128 — Σ G(i) × Δt de la série d'ENTRÉE (kWh/m², fenêtre
        # entière, comme les kWh de la cascade) ; ``None`` pour les phases
        # onduleur et site, qui ne reçoivent plus d'irradiance.
        'irradiation_incidente_kwh_m2': etat['irradiation_incidente'],
    }
    if isinstance(resultat, dict):
        _cp._publier(resultat, etat['courante'], contexte, cascade)
    return etat['courante'], cascade


def prefixe(serie, modele):
    """Les étapes COMMUNES aux modules d'un pan, exécutées UNE fois.

    ``modele`` est la copie de travail d'un module du pan (la chaîne y écrit,
    comme avant). Rend ``(etat, cles)`` : l'état de la boucle juste avant
    :data:`PREMIERE_ETAPE_DU_MODULE`, et les clés du contexte que ce préfixe
    a posées ou remplacées, avec leur valeur — que :func:`reprendre` recopie
    en profondeur dans le contexte de chaque groupe.
    """
    avant = dict(modele)
    etat = demarrer_chaine(serie, modele)
    jusqu_a = _cp.ORDRE_ETAPES.index(PREMIERE_ETAPE_DU_MODULE)
    executer_etapes(_cp.ORDRE_ETAPES[:jusqu_a], etat, modele, {})
    # ``meteo`` est complété SUR PLACE (appels, heure du site) : toujours repris.
    cles = {cle: valeur for cle, valeur in modele.items()
            if cle == 'meteo' or cle not in avant or avant[cle] is not valeur}
    return etat, cles


def reprendre(etat_prefixe, travail, *, colonnes=False, partage=None):
    """``(serie, cascade)`` d'un groupe, repris après le préfixe du pan.

    ``etat_prefixe`` est le couple rendu par :func:`prefixe` ; il n'est
    JAMAIS modifié : l'état et les clés posées sont recopiés pour ce groupe.

    Lot 61 — ``colonnes=True`` : les étapes qui savent calculer en colonnes
    le font (``chaine_colonnes``), aux mêmes chiffres ; les points rendus
    peuvent alors être une séquence paresseuse (``chaine_colonnes.en_liste``
    en fait une ``list``). ``False`` : le calcul point par point, la RÉFÉRENCE.
    ``partage`` : le ``dict`` d'un pan où les colonnes lues du préfixe sont
    gardées d'une reprise à l'autre (``chaine_colonnes.actives``).
    """
    etat, cles = etat_prefixe
    travail.update(copy.deepcopy(cles))
    etat = dict(etat, publiees=copy.deepcopy(etat['publiees']))
    depuis = _cp.ORDRE_ETAPES.index(PREMIERE_ETAPE_DU_MODULE)
    if colonnes:
        if partage is not None:
            _colonnes.partager(partage, (etat.get('courante') or {}).get(
                'points'))
        with _colonnes.actives(partage):
            executer_etapes(_cp.ORDRE_ETAPES[depuis:], etat, travail, {})
    else:
        executer_etapes(_cp.ORDRE_ETAPES[depuis:], etat, travail, {})
    return conclure_chaine(etat, travail)
