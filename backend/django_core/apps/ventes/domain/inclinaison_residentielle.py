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
alerte du journal) — jamais 20° présentés comme l'inclinaison de la fiche.
Commercial, industriel, agricole : hors champ (leur propre ``pente_deg``).
"""
import logging

logger = logging.getLogger(__name__)

SOURCE_FICHE = 'fiche'
SOURCE_SUPPOSEE = 'supposee'
#: L'inclinaison de la fiche n'a pas pu être appliquée : PVGIS n'a pas répondu.
SOURCE_REPLI_PVGIS = 'supposee_pvgis_indisponible'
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
    cache 30 j — le calcul qui suit relit le même cache) ?"""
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
    (calculé avant le 03/12/2026) : 30° ; aucun bloc : ``None``."""
    from apps.parametres.pvgis_profils import PVGIS_ANGLE_HISTORIQUE_DEG
    bloc = (getattr(devis, 'etude_params', None) or {}).get('etude_horaire')
    if not isinstance(bloc, dict) or not bloc:
        return None
    if bloc.get('inclinaison_deg') is None:
        return _plan(PVGIS_ANGLE_HISTORIQUE_DEG, SOURCE_SUPPOSEE)
    return _plan(bloc['inclinaison_deg'], bloc.get('inclinaison_source') or SOURCE_SUPPOSEE)


def plan_du_devis(devis):
    """Le plan d'un calcul FRAIS d'un devis résidentiel (docstring du module) ;
    ``None`` (aperçu sans devis) ou marché hors champ : la supposée."""
    from .regles_calcul import angle_suppose_du_devis
    angle = angle_suppose_du_devis(devis)
    marche = (getattr(devis, 'mode_installation', None) or '').strip().lower()
    if devis is None or marche in MARCHES_HORS_CHAMP:
        return _plan(angle, SOURCE_SUPPOSEE)
    if a_quitte_le_brouillon(devis):
        return plan_range(devis) or _plan(angle, SOURCE_SUPPOSEE)
    try:
        from apps.crm.selectors import toiture_pour_devis
        toit = toiture_pour_devis(devis)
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
    rangé (30° s'il manque), brouillon compris ; sans bloc : :func:`angle_du_devis`."""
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
