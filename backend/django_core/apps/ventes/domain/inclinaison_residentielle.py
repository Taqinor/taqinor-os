"""L'inclinaison d'un devis RÉSIDENTIEL : celle de la fiche, sinon la supposée.

Fondateur 03/12/2026 — « recalculate his quote with 10 degrees tilt », puis
« Yes, add it » : l'étude résidentielle lit l'inclinaison de toiture TAPÉE sur
le lead (``crm.Lead.inclinaison_deg``, par ``crm.selectors.toiture_pour_devis``)
et retombe sur l'inclinaison SUPPOSÉE quand elle est vide
(``regles_calcul.angle_suppose_du_devis`` : 20°, 30° pour un devis envoyé avant
``COUPURE_INCLINAISON_20``). Aucun coefficient : PVGIS donne la production à
cette inclinaison, même source que les tables (``pvgis_profils``).

L'INVARIANT (revue indépendante du 03/12/2026, constats 1 et 2) : l'inclinaison
d'un devis est celle RANGÉE dans son bloc d'étude horaire
(``etude_horaire.inclinaison_deg`` / ``inclinaison_source``, posées par
``conception.etudes_lignes.blocs_horaires_des_lignes``) ; un bloc SANS angle rangé
a été calculé avant ce changement : 30°. Jamais la date d'envoi pour un devis qui
a un bloc (un devis envoyé le 03/12 avant le déploiement garde 30°).

* :func:`angle_de_l_etude` — ce qui s'affiche À CÔTÉ de l'étude rangée (page
  publique, courbes, cartes de tailles, échelle de paliers) : l'angle rangé,
  brouillon compris ; sans bloc : :func:`plan_du_devis`.
* :func:`plan_du_devis` — un calcul FRAIS (l'étude elle-même, ses entrées et
  leur empreinte, le balayage, l'aperçu) : sorti du brouillon, l'angle rangé
  (un devis corrigé après l'envoi le garde ; sans bloc : la date de coupure,
  ``regles_calcul.angle_suppose_du_devis``) ; brouillon (et lead,
  :func:`plan_du_lead`) : l'inclinaison de la fiche UTILISABLE
  (:func:`inclinaison_declaree`), sinon 20°. Un brouillon dont le bloc rangé
  est à l'ancien angle change d'empreinte et se recalcule, puis range le neuf.

Une inclinaison de la fiche sans table (10°, 15°…) est demandée à PVGIS ; s'il
ne répond pas, la supposée sert et c'est DIT (source ``SOURCE_REPLI_PVGIS``,
alerte du journal) — jamais 20° présentés comme l'inclinaison de la fiche. Les
séries PVGIS lues à un plan sans table sont RANGÉES avec l'étude
(``pvgis_au_plan``, :func:`series_du_plan`) : relue, l'étude ne dépend plus ni du
cache ni du réseau (revue du 03/12/2026, constat 2).

Une base de production de la POSE RÉELLE (``horaire.productible_pose``) sert :
la fiche ne s'applique pas (comportement d'avant), source ``SOURCE_POSE_REELLE`` ;
tous les modules sur des surfaces de pose à la même inclinaison saisie : cet angle
(ACAL2159), sinon la supposée.
Commercial, industriel, agricole : hors champ (leur propre ``pente_deg``).
Lectures de la fiche et sondes PVGIS mémorisées le temps d'une requête
(``core.request_cache``) : une page publique ne les paie qu'une fois.
"""
import contextlib
import logging

logger = logging.getLogger(__name__)

SOURCE_FICHE = 'fiche'
SOURCE_SUPPOSEE = 'supposee'
#: L'inclinaison de la fiche n'a pas pu être appliquée : PVGIS n'a pas répondu.
SOURCE_REPLI_PVGIS = 'supposee_pvgis_indisponible'
#: La production vient de la pose réelle du calepinage : la fiche ne s'applique pas.
SOURCE_POSE_REELLE = 'supposee_pose_reelle'
#: D-ACAL-325 — la production est estimée aux pans DESSINÉS (``pose_dessinee.SOURCE_POSE_DESSINEE``).
SOURCE_POSE_DESSINEE = 'pose_dessinee'
#: ACAL2159 — l'inclinaison SAISIE des surfaces de pose (champ au sol, ombrière…)
#: qui portent tous les modules : rien de supposé.
SOURCE_CALEPINAGE = 'calepinage'
#: L'inclinaison saisie au calepinage n'a pas pu être appliquée : PVGIS n'a pas
#: répondu. L'angle saisi est rangé sous ``inclinaison_fiche_deg`` (la seule clé
#: que ``conception.etudes_lignes`` range) ; c'est la source qui dit d'où il vient.
SOURCE_REPLI_PVGIS_CALEPINAGE = 'supposee_pvgis_indisponible_calepinage'
#: Toitures où les panneaux sont posés sur CHÂSSIS : la pente tapée n'est pas
#: celle des panneaux (même règle que ``calepinage/services/plan_par_defaut.
#: _pose_supposee`` : « Terrasse béton » ⇒ châssis ; toute autre toiture, ou
#: vide, ⇒ panneaux affleurants qui suivent le toit).
TOITURES_SUR_CHASSIS = ('terrasse_beton',)
#: Marchés hors champ : ils gardent leur propre chemin d'inclinaison.
MARCHES_HORS_CHAMP = ('commercial', 'industriel', 'agricole')


def inclinaison_declaree(inclinaison, type_toiture):
    """L'inclinaison de la fiche si elle est UTILISABLE, sinon ``None`` : un
    nombre, 0 < inclinaison ≤ 90 (``0.00`` = non renseignée), sur un toit dont
    les panneaux suivent la pente (jamais une terrasse sur châssis)."""
    try:
        valeur = float(inclinaison)
    except (TypeError, ValueError):
        return None
    if not 0 < valeur <= 90 or type_toiture in TOITURES_SUR_CHASSIS:
        return None
    return int(valeur) if valeur.is_integer() else valeur


def _plan(angle, source, **autres):
    return dict({'angle_deg': angle, 'source': source}, **autres)


def _pvgis_repond(angle, ville, lat, lon):
    """Le productible et les trois formes existent-ils à ``angle`` (PVGIS,
    cache 30 j — le calcul qui suit relit le même cache) ? Mémorisé par requête."""
    from core import request_cache
    return request_cache.memoize(('inclinaison_pvgis', angle, ville, lat, lon),
                                 lambda: _sonder_pvgis(angle, ville, lat, lon))


def _sonder_pvgis(angle, ville, lat, lon):
    from apps.parametres.pvgis_profils import SAISONS, productible_mensuel, profil_production_journalier
    try:
        return (productible_mensuel(ville=ville, lat=lat, lon=lon, angle_deg=angle) is not None
                and all(profil_production_journalier(saison=saison, ville=ville, lat=lat, lon=lon,
                                                     angle_deg=angle) for saison in SAISONS))
    except Exception:  # noqa: BLE001 — PVGIS illisible : la supposée sert, dite (D-ENF22-BLE001)
        logger.warning('inclinaison de la fiche : PVGIS illisible', exc_info=True)
        return False


def plan_declare(inclinaison, type_toiture, *, angle_suppose, ville=None, lat=None, lon=None):
    """``{angle_deg, source[, inclinaison_fiche_deg]}`` pour une toiture déclarée.
    Une inclinaison de table (20, 30) sert la table ; toute autre est sondée
    auprès de PVGIS au point du calcul ; sans réponse : la supposée, dite."""
    from apps.parametres.pvgis_profils import TABLES_PAR_ANGLE
    declaree = inclinaison_declaree(inclinaison, type_toiture)
    if declaree is None:
        return _plan(angle_suppose, SOURCE_SUPPOSEE)
    if declaree not in TABLES_PAR_ANGLE and not _pvgis_repond(declaree, ville, lat, lon) \
            and _pvgis_repond(angle_suppose, ville, lat, lon):  # sans lieu du tout : rien ne se calcule
        return _plan(angle_suppose, SOURCE_REPLI_PVGIS, inclinaison_fiche_deg=declaree)
    return _plan(declaree, SOURCE_FICHE)


def plan_du_lead(lead):
    """Le plan d'un calcul fait sur un LEAD (devis neuf, conception, aperçu)."""
    from apps.crm.selectors import ville_effective
    from apps.parametres.pvgis_profils import angle_suppose_deg
    return plan_declare(getattr(lead, 'inclinaison_deg', None), getattr(lead, 'type_toiture', None),
                        angle_suppose=angle_suppose_deg(), ville=ville_effective(lead) or None,
                        lat=getattr(lead, 'gps_lat', None), lon=getattr(lead, 'gps_lng', None))


def a_quitte_le_brouillon(devis):
    """Même repère que ``regles_calcul._ouvert_aux_nouveaux_rendus`` : un envoi
    daté, ou un statut autre que brouillon."""
    return (getattr(devis, 'date_envoi', None) is not None
            or getattr(devis, 'statut', None) not in (None, '', 'brouillon'))


def plan_range(devis):
    """Le plan RANGÉ dans l'étude horaire d'un devis ; un bloc sans angle rangé
    (calculé avant le 03/12/2026) : 30° ; aucun bloc : ``None``. Les séries PVGIS
    rangées avec le bloc (plan sans table) sont remises en mémoire au passage."""
    from apps.parametres.pvgis_profils import PVGIS_ANGLE_HISTORIQUE_DEG, ranger_series
    bloc = (getattr(devis, 'etude_params', None) or {}).get('etude_horaire')
    if not isinstance(bloc, dict) or not bloc:
        return None
    if bloc.get('inclinaison_deg') is None:
        return _plan(PVGIS_ANGLE_HISTORIQUE_DEG, SOURCE_SUPPOSEE)
    ranger_series(bloc.get('pvgis_au_plan'))
    return plan_du_bloc(bloc)


def plan_du_bloc(bloc):
    """Le plan que décrit un bloc rangé (angle, source, inclinaison de la fiche)."""
    autres = {cle: bloc[cle] for cle in ('inclinaison_fiche_deg', 'orientation_ecartee')
              if bloc.get(cle) is not None}
    return _plan(bloc['inclinaison_deg'], bloc.get('inclinaison_source') or SOURCE_SUPPOSEE, **autres)


def _toiture(devis):
    """``crm.selectors.toiture_pour_devis``, mémorisée par requête (clé : le devis)."""
    from apps.crm.selectors import toiture_pour_devis
    pk = getattr(devis, 'pk', None)
    if pk is None:
        return toiture_pour_devis(devis)
    from core import request_cache
    return request_cache.memoize(('inclinaison_toiture', pk), lambda: toiture_pour_devis(devis))


def _base_sert(devis):
    """La base de production servie (vraie), sinon ``None`` ou ``False``."""
    from apps.ventes.horaire.productible_pose import base_de_production
    try:
        return base_de_production(devis)
    except RecursionError:
        raise  # lot 93 (R2) : une boucle se voit, elle ne se relance pas
    except Exception:  # noqa: BLE001 — base illisible : chemin d'aujourd'hui (D-ENF22-BLE001)
        logger.warning('base de la pose illisible', exc_info=True)
        return False


#: Le plan d'UNE passe de calcul, posé sur le devis par :func:`plan_de_la_passe`.
ATTRIBUT_PASSE = '_taqinor_plan_inclinaison'


@contextlib.contextmanager
def plan_de_la_passe(devis, plan):
    """Pose ``plan`` sur le devis le temps d'une passe (puis remet ce qui y était) :
    les entrées, l'empreinte, le moteur et les études de la même passe relisent le
    même plan, sans relire la fiche ni re-sonder PVGIS (revue 2, constat 5)."""
    avant = (getattr(devis, '__dict__', None) or {}).get(ATTRIBUT_PASSE)
    setattr(devis, ATTRIBUT_PASSE, plan)
    try:
        yield plan
    finally:
        if avant is not None:
            setattr(devis, ATTRIBUT_PASSE, avant)
        else:
            try:
                delattr(devis, ATTRIBUT_PASSE)
            except AttributeError:
                pass


def _plan_pose(devis):
    """Le plan posé par :func:`plan_de_la_passe` sur ce devis ou sur le devis qu'il
    enveloppe (``conception.etudes_lignes.DevisAuxLignes._devis``) ; lu dans
    ``__dict__``, jamais l'attribut fabriqué d'une doublure ``Mock``."""
    vus = set()
    while devis is not None and id(devis) not in vus:
        vus.add(id(devis))
        attributs = getattr(devis, '__dict__', None) or {}
        if attributs.get(ATTRIBUT_PASSE) is not None:
            return attributs[ATTRIBUT_PASSE]
        devis = attributs.get('_devis')
    return None


def _lieu(devis):
    try:
        toit = _toiture(devis) or {}
    except Exception:  # noqa: BLE001 — fiche illisible : PVGIS sans lieu (D-ENF22-BLE001)
        logger.warning('lieu de la fiche illisible', exc_info=True)
        toit = {}
    return toit.get('ville'), toit.get('gps_lat'), toit.get('gps_lng')


#: Écart (°) au plein sud au-delà duquel un pan est dit « orienté » ailleurs (est, ouest, nord) : le
#: calcul de repli suppose le plein sud (mesuré : production surestimée de 15 à 17 % à l'est ou à l'ouest).
SEUIL_ORIENTATION_ECARTEE_DEG = 45


def orientation_ecartee(pans):
    """Les pans (``azimut_deg`` boussole, 180 = sud) à plus de ``SEUIL_ORIENTATION_ECARTEE_DEG`` du
    plein sud, dits en clair : ``'est'``, ``'ouest'``, ``'nord'``, ``'est-ouest'`` (ou « est et nord »…),
    précédé de « en partie » quand d'autres pans restent proches du sud ; ``None`` si aucun pan
    n'est écarté ou si l'azimut n'est pas saisi (rien n'est deviné)."""
    cotes, proches = [], 0
    for pan in pans:
        try:
            azimut = float(pan.get('azimut_deg')) % 360
        except (TypeError, ValueError):
            continue
        ecart = abs(azimut - 180)
        if ecart <= SEUIL_ORIENTATION_ECARTEE_DEG:
            proches += 1
            continue
        cote = 'nord' if ecart > 135 else ('est' if azimut < 180 else 'ouest')
        if cote not in cotes:
            cotes.append(cote)
    if not cotes:
        return None
    if set(cotes) == {'est', 'ouest'}:
        texte = 'est-ouest'
    else:
        texte = ' et '.join(cotes)
    return 'en partie ' + texte if proches else texte


def plan_des_surfaces_de_pose(devis, angle_suppose):
    """ACAL2159 — le plan d'un devis dont TOUS les modules sont sur des surfaces de
    pose (champ au sol, ombrière…, ``poseSurfaces`` lues par
    ``geometrie.pans_du_document``), ou ``None`` (un toit porte des modules : chemin
    d'aujourd'hui). L'inclinaison SAISIE (``tiltDeg``, la même sur chaque surface)
    sert telle quelle, source ``SOURCE_CALEPINAGE`` ; non saisie (ou différente
    d'une surface à l'autre) : la supposée, dite — la fiche parle du toit, pas du
    champ. Sans table ni réponse PVGIS à l'angle saisi : la supposée, dite."""
    from apps.parametres.pvgis_profils import TABLES_PAR_ANGLE

    from .geometrie import pans_du_document, pans_vendus
    layout = getattr(devis, 'roof_layout', None)
    if not isinstance(layout, dict) or not layout.get('poseSurfaces'):
        return None
    try:
        pans = [p for p in pans_vendus(pans_du_document(layout)) if (p.get('modules') or 0) > 0]
    except Exception:  # noqa: BLE001 — document illisible : chemin d'aujourd'hui (D-ENF22-BLE001)
        logger.warning('surfaces de pose illisibles', exc_info=True)
        return None
    if not pans or any(p.get('kind') == 'toit' for p in pans):
        return None
    angles = {inclinaison_declaree(p.get('inclinaison_deg'), None) for p in pans}
    ecartee = orientation_ecartee(pans)
    autres = {} if ecartee is None else {'orientation_ecartee': ecartee}
    if len(angles) != 1 or None in angles:
        return _plan(angle_suppose, SOURCE_SUPPOSEE, **autres)
    saisie = angles.pop()
    if saisie not in TABLES_PAR_ANGLE:
        lieu = _lieu(devis)
        if not _pvgis_repond(saisie, *lieu) and _pvgis_repond(angle_suppose, *lieu):
            return _plan(angle_suppose, SOURCE_REPLI_PVGIS_CALEPINAGE, inclinaison_fiche_deg=saisie, **autres)
    return _plan(saisie, SOURCE_CALEPINAGE, **autres)


def plan_du_devis(devis):
    """Le plan d'un calcul FRAIS d'un devis résidentiel (docstring du module) ;
    ``None`` (aperçu sans devis) ou marché hors champ : la supposée."""
    from .regles_calcul import angle_suppose_du_devis
    passe = _plan_pose(devis)
    if passe is not None:
        return passe
    angle = angle_suppose_du_devis(devis)
    marche = (getattr(devis, 'mode_installation', None) or '').strip().lower()
    if devis is None or marche in MARCHES_HORS_CHAMP:
        return _plan(angle, SOURCE_SUPPOSEE)
    if a_quitte_le_brouillon(devis):
        return plan_range(devis) or _plan(angle, SOURCE_SUPPOSEE)
    base = _base_sert(devis)
    if isinstance(base, dict) and base.get('source') == SOURCE_POSE_DESSINEE:
        from apps.parametres.pvgis_profils import TABLES_PAR_ANGLE

        from .pose_dessinee import angle_de_la_forme
        return _plan(angle_de_la_forme(base, angle, lambda a: a in TABLES_PAR_ANGLE
                                       or _pvgis_repond(a, *_lieu(devis))), SOURCE_POSE_DESSINEE)
    surfaces = plan_des_surfaces_de_pose(devis, angle)
    if base:  # constat 4 : la pose réelle sert, la fiche ne s'applique pas
        # ACAL2159 — tous les modules sur des surfaces de pose : l'angle SAISI (appliqué), jamais la supposée.
        # ``inclinaison_fiche_deg`` (seule clé d'angle rangée avec le bloc) marque la saisie ; l'orientation
        # est celle de la simulation : aucune ``orientation_ecartee``.
        if surfaces is not None and surfaces['source'] == SOURCE_CALEPINAGE:
            saisie = surfaces['angle_deg']
            return _plan(saisie, SOURCE_POSE_REELLE, inclinaison_fiche_deg=saisie)
        return _plan(angle, SOURCE_POSE_REELLE)
    if surfaces is not None:
        return surfaces
    try:
        toit = _toiture(devis)
    except Exception:  # noqa: BLE001 — fiche illisible : la supposée (D-ENF22-BLE001)
        logger.warning('inclinaison de la fiche illisible', exc_info=True)
        toit = None
    if not toit:
        return _plan(angle, SOURCE_SUPPOSEE)
    return plan_declare(toit['inclinaison_deg'], toit['type_toiture'], angle_suppose=angle,
                        ville=toit['ville'], lat=toit['gps_lat'], lon=toit['gps_lng'])


def angle_du_devis(devis):
    """L'inclinaison (°) d'un calcul FRAIS de ce devis (:func:`plan_du_devis`)."""
    return plan_du_devis(devis)['angle_deg']


def angle_de_l_etude(devis):
    """L'inclinaison (°) de ce qui s'affiche à côté de l'étude RANGÉE : l'angle
    rangé (un bloc sans angle rangé : 30°), brouillon compris ; aucun bloc :
    :func:`angle_du_devis` (sorti du brouillon : la date de coupure)."""
    marche = (getattr(devis, 'mode_installation', None) or '').strip().lower()
    range_ = plan_range(devis) if devis is not None and marche not in MARCHES_HORS_CHAMP else None
    return (range_ or plan_du_devis(devis))['angle_deg']


def angle_de_l_apercu(devis=None, lead=None):
    """L'aperçu de l'étude horaire : le devis, sinon le lead, sinon la supposée."""
    if devis is not None:
        return angle_du_devis(devis)
    if lead is not None:
        return plan_du_lead(lead)['angle_deg']
    from apps.parametres.pvgis_profils import angle_suppose_deg
    return angle_suppose_deg()


def series_du_plan(devis, plan):
    """Revue du 03/12/2026 (constat 2) — les séries PVGIS à ranger avec l'étude
    calculée à ``plan`` (``None`` pour un plan de table : rien de plus n'est rangé),
    au lieu du calcul : la ville et le GPS de la fiche (``toiture_pour_devis``,
    ceux de ``site_location_for_devis``)."""
    from apps.parametres.pvgis_profils import TABLES_PAR_ANGLE, angle_du_calcul, series_au_plan
    if angle_du_calcul(plan['angle_deg']) in TABLES_PAR_ANGLE:
        return None
    try:
        toit = _toiture(devis) or {}
        return series_au_plan(toit.get('ville'), toit.get('gps_lat'), toit.get('gps_lng'), plan['angle_deg'])
    except Exception:  # noqa: BLE001 — séries illisibles : l'étude reste, sans elles (D-ENF22-BLE001)
        logger.warning('séries PVGIS du plan illisibles', exc_info=True)
        return None


#: R28-2 — l'inclinaison de chaque calcul, dite en clair (une seule source : l'écran la lit).
LIBELLES_SOURCE = {
    SOURCE_SUPPOSEE: 'inclinaison supposée, règle en vigueur depuis le 3 décembre 2026',
    SOURCE_FICHE: 'inclinaison de la fiche',
    SOURCE_REPLI_PVGIS: 'inclinaison supposée, PVGIS n’a pas répondu',
    SOURCE_POSE_REELLE: 'inclinaison supposée, pose réelle du calepinage',
    SOURCE_POSE_DESSINEE: 'production estimée à la pose dessinée au calepinage',
    SOURCE_CALEPINAGE: 'inclinaison saisie au calepinage',
    SOURCE_REPLI_PVGIS_CALEPINAGE: 'inclinaison supposée, PVGIS n’a pas répondu à l’inclinaison du calepinage',
}
LIBELLE_AVANT_0312 = 'inclinaison supposée avant le 3 décembre 2026'
PHRASE_ECART_REVISION = ('Production de cette version calculée à {apres}° ({libelle_apres}) ; le devis {ref} garde '
                         'son calcul d’origine à {avant}° ({libelle_avant}) : à matériel égal, la production '
                         'diffère pour cette raison.')


def _libelle(devis, plan):
    bloc = devis.etude_params.get('etude_horaire') or {}
    if bloc.get('inclinaison_deg') is None:
        return LIBELLE_AVANT_0312
    if plan['source'] == SOURCE_POSE_REELLE and plan.get('inclinaison_fiche_deg') == plan['angle_deg']:
        return LIBELLES_SOURCE[SOURCE_CALEPINAGE]  # ACAL2159 : angle saisi, pas supposé
    return LIBELLES_SOURCE.get(plan['source'], LIBELLES_SOURCE[SOURCE_SUPPOSEE])


def phrase_ecart_revision(devis):
    """R28-2 — mesuré : une version révisée d'un devis calculé à un autre angle (30°
    supposés avant le 03/12/2026, 20° depuis, ou l'inclinaison de la fiche) a une
    autre production à matériel égal. La phrase le dit, depuis les deux angles
    RANGÉS (:func:`plan_range`) ; ``''`` sans version précédente, sans bloc d'un
    côté, à angle égal, ou hors du résidentiel (C&I, pompage : leur ``pente_deg``,
    copiée par la révision). Aucun chiffre ne change."""
    parent = devis.version_parent if getattr(devis, 'version_parent_id', None) else None
    marches = {(getattr(d, 'mode_installation', None) or '').strip().lower() for d in (devis, parent) if d}
    if parent is None or marches & set(MARCHES_HORS_CHAMP):
        return ''
    apres, avant = plan_range(devis), plan_range(parent)
    if not apres or not avant or apres['angle_deg'] == avant['angle_deg']:
        return ''
    return PHRASE_ECART_REVISION.format(
        apres=apres['angle_deg'], libelle_apres=_libelle(devis, apres), ref=parent.reference,
        avant=avant['angle_deg'], libelle_avant=_libelle(parent, avant))
