"""CALX298 — la section « Site et source météo » du rapport.

Le constat
==========
La note de calcul imprime 5 lignes de site (``services/note_calcul.py:462-
470``) et ne dit ni l'altitude, ni le fuseau, ni le profil d'horizon — alors
que le module les détient : ``services/site.py`` (altitude et fuseau
SOURCÉS, jamais devinés), ``services/pvgis_serie.py::_bloc_meteo`` (la base
d'irradiance, la fenêtre d'années, le point PVGIS avec son altitude, le
profil d'horizon) et ``services/horizon.py``/``views/horizon.py:123-127``
(l'endpoint déjà servi).

Ce que la section imprime — LUE, jamais recalculée
====================================================
* ville, adresse : ``contexte['site']`` (``selectors.contexte_geographique``,
  CAL15) — jamais le résultat du moteur ;
* coordonnées et SOURCE DU REPÈRE : le même ``site`` (``pin``/``source`` —
  épingle posée par le client ou GPS du lead, jamais une troisième valeur
  devinée) ;
* altitude et fuseau, chacun avec sa source : ``resultat['meteo']['point']
  ['altitude_m']`` vient de LA MÊME réponse PVGIS que l'irradiance
  (``services/pvgis_serie.py::_bloc_meteo`` lit ``inputs.location.elevation``
  — exactement ce que ``services/site.py::_altitude_pvgis`` lit ailleurs), sa
  source publiée est donc ``site.SOURCE_PVGIS`` ; le fuseau
  (``meteo.heure.fuseau_site``) n'entre dans le résultat qu'après avoir été
  validé contre la base IANA (``services/site.py::fuseau_du_site``), dont ce
  module RÉUTILISE le libellé de source plutôt que d'en inventer un ;
* base d'irradiance (``production.base.source``), via le même libellé que la
  note de calcul (``note_calcul._source_lisible``) — une base sans source
  imprime « source non renseignée », JAMAIS un nom de fournisseur ;
* fenêtre d'années (``production.base.fenetre_annees``) — imprimée TELLE
  QUELLE, jamais recalculée depuis ``meteo.annees`` ;
* perte déclarée passée à l'appel (``production.base.loss_passee_pct`` et son
  ``commentaire``, CAL238 — l'appel PVGIS reçoit toujours la somme explicite
  des postes, jamais un défaut caché) ;
* profil d'horizon (``meteo.horizon``) avec son origine — une origine absente
  ou ``'aucun'`` imprime le MOTIF (aucun profil publié), jamais un horizon
  plat supposé à 0°.

Rien n'est deviné
==================
Une grandeur sans source connue affiche « source non renseignée » (le
libellé de ``note_calcul._source_lisible``, repris tel quel) — jamais une
source inventée, jamais un fournisseur qui n'a pas été appelé.
"""
from __future__ import annotations

from html import escape

from . import angle_deg_fr, nombre_tel_que_servi, pourcentage_fr, valeur_imprimable
from .champs_lisibles import motif_lisible
from ..note_calcul import _source_lisible
from ..site import SOURCE_PVGIS, fuseau_du_site

__all__ = ['CSS_SECTION', 'MENTION_HORIZON_ABSENT', 'html_de_section']

#: La feuille de la section — RAMASSÉE par l'assembleur dans le ``<head>``.
CSS_SECTION = (
    '.site-meteo .detail{display:block;font-size:7.5pt;color:#555;}'
)

#: La mention de repli — aucun profil d'horizon publié, jamais un horizon
#: plat supposé.
MENTION_HORIZON_ABSENT = (
    "Aucun profil d'horizon publié pour ce calepinage : la simulation n'a "
    "pas employé de masque d'horizon — jamais un horizon plat supposé.")

#: Les provenances possibles de l'épingle (``selectors.SOURCE_ROOF_POINT`` /
#: ``SOURCE_GPS_LEAD``), lisibles — RECOPIÉES ici pour ne pas importer
#: ``selectors`` (qui lit le CRM) dans un rédacteur qui ne LIT que le
#: résultat et le contexte géographique déjà résolu.
LIBELLE_SOURCE_REPERE = {
    'lead_roof_point': 'épingle posée par le client',
    'lead_gps': 'coordonnées GPS du lead',
    'roof_point': 'épingle posée par le client',
    'gps': 'coordonnées GPS',
}
_LIBELLE_SOURCE_REPERE = LIBELLE_SOURCE_REPERE


def _ligne(libelle_, valeur):
    return '<tr><th>%s</th><td>%s</td></tr>' % (escape(str(libelle_)), valeur)


def _texte_ou_tiret(valeur):
    if valeur is None or (isinstance(valeur, str) and not valeur.strip()):
        return '—'
    return escape(str(valeur))


def _source_repere(code):
    if not code:
        return escape(_source_lisible(''))
    # Un code sans libellé ne sort jamais brut (garde : tests/test_calx298_section_site.py).
    return escape(_LIBELLE_SOURCE_REPERE.get(code) or _source_lisible(''))


def _coordonnees(pin):
    if not isinstance(pin, dict) or pin.get('lat') is None \
            or pin.get('lng') is None:
        return '—'
    return '%s, %s' % (nombre_tel_que_servi(pin.get('lat')),
                       nombre_tel_que_servi(pin.get('lng')))


def _avec_source(valeur_html, source_html):
    return '%s <span class="detail">%s</span>' % (valeur_html, source_html)


def _altitude(point):
    point = point if isinstance(point, dict) else {}
    altitude = point.get('altitude_m')
    if altitude is None:
        return _avec_source(nombre_tel_que_servi(None),
                            escape(_source_lisible('')))
    return _avec_source(nombre_tel_que_servi(altitude) + ' m',
                        escape(SOURCE_PVGIS))


def _fuseau(heure):
    heure = heure if isinstance(heure, dict) else {}
    fuseau = heure.get('fuseau_site')
    if not fuseau:
        return _avec_source('—', escape(_source_lisible('')))
    source = fuseau_du_site({'fuseau': fuseau})['source']
    return _avec_source(escape(str(fuseau)), escape(str(source)))


def _horizon_disponible(meteo):
    horizon = meteo.get('horizon') if isinstance(meteo, dict) else None
    if not isinstance(horizon, dict):
        return None
    origine = str(horizon.get('origine') or '').strip()
    if not origine or origine == 'aucun':
        return None
    return horizon


#: ACAL1656 — l'origine du profil d'horizon (``meteo.horizon.origine``), en
#: mots ; un code inconnu s'imprime sans soulignés, jamais brut.
_ORIGINE_HORIZON = {
    'dem_pvgis': 'modèle de terrain de PVGIS',
    'profil_mesure': "profil d'horizon mesuré",
    'saisie': "profil d'horizon saisi",
}


def _ligne_horizon(horizon):
    code = str(horizon.get('origine'))
    origine = escape(_ORIGINE_HORIZON.get(code) or code.replace('_', ' '))
    hauteur = horizon.get('hauteur_max_deg')
    if hauteur is None:
        return origine
    return '%s <span class="detail">hauteur maximale %s°</span>' % (
        origine, angle_deg_fr(hauteur, decimales=1))


def _surfaces_retirees(zones):
    """ACAL312 — « Surface retirée : X m² (interdite) / réservée : Y m² ».

    LU sur ``resultat['pose']['zones']`` (``electrique._chiffrage_des_zones``,
    servi par ``resultat_calepinage``) et imprimé TEL QUE SERVI — des m², jamais
    un montant. ``None`` (ligne omise) quand le document ne porte aucune zone
    INTERDITE ni RESERVEE : rien n'a été retiré, rien n'est dit.
    """
    if not isinstance(zones, dict):
        return None
    par_nature = zones.get('par_nature') or {}
    interdite = par_nature.get('INTERDITE') or {}
    reservee = par_nature.get('RESERVEE') or {}
    if not (interdite.get('nombre') or reservee.get('nombre')):
        return None
    return escape('Surface retirée : %s m² (interdite) / réservée : %s m²' % (
        nombre_tel_que_servi(interdite.get('aire_retiree_m2')),
        nombre_tel_que_servi(reservee.get('aire_retiree_m2'))))


def _detail_fichier(base, meteo):
    """ACAL376 — « — Meteonorm (site.csv) » quand la base est un fichier déposé."""
    if base.get('source') != 'fichier':
        return ''
    nom = (meteo.get('fichier') or {}).get('nom')
    qui = meteo.get('fournisseur')
    return (' — %s' % qui if qui else '') + (' (%s)' % nom if nom else '')


#: ACAL760 — code de modèle servi -> nom lisible (la seule correspondance
#: écrite ici ; un code inconnu s'imprime tel que servi, jamais deviné).
_NOM_MODELE = {
    'fresnel': 'Fresnel', 'ashrae': 'ASHRAE', 'martin_ruiz': 'Martin-Ruiz',
    'faiman': 'Faiman', 'noct': 'NOCT', 'isotropic': 'Liu et Jordan',
    'haydavies': 'Hay et Davies', 'perez': 'Perez',
}


def _modele_nomme(code, reference):
    nom = escape(_NOM_MODELE.get(code, str(code)))
    # ACAL1656 — la référence imprimée sans code de tâche ni chemin interne.
    reference = motif_lisible(str(reference)) if reference else ''
    return _avec_source(nom, escape(reference)) if reference else nom


def _modele_d_etape(cascade, code_etape):
    """Le modèle NOMMÉ par l'étape ``code_etape`` de la cascade — « non
    appliquée » avec son motif si elle est omise, « non nommé » sinon."""
    etape = next((e for e in (cascade or {}).get('etapes') or ()
                  if isinstance(e, dict) and e.get('etape') == code_etape),
                 None)
    if etape is None:
        return 'non nommé'
    if etape.get('kwh_apres') is None and etape.get('motif_omission'):
        return 'non appliquée — %s' % escape(motif_lisible(etape['motif_omission']))
    entree = etape.get('entree')
    if not isinstance(entree, dict) or not entree.get('modele'):
        return 'non nommé'
    return _modele_nomme(entree['modele'], etape.get('reference'))


def _transposition(meteo):
    bloc = meteo.get('transposition')
    if (not isinstance(bloc, dict) or not bloc.get('modele')) and meteo.get('service') == 'seriescalc':
        # ACAL1636 — PVGIS (seriescalc) sert DÉJÀ l'irradiance sur le plan des
        # modules : c'est lui qui a transposé, et la ligne le dit.
        return "Calculée par PVGIS : l'irradiance sur le plan des modules est servie par PVGIS"
    if not isinstance(bloc, dict) or not bloc.get('modele'):
        return ("Non nommée : l'irradiance sur le plan vient de la source "
                "météo")
    albedo = bloc.get('albedo') or {}
    detail = _modele_nomme(bloc['modele'], bloc.get('reference'))
    if albedo.get('valeur') is not None:
        detail += ' <span class="detail">albédo %s (%s)</span>' % (
            valeur_imprimable(albedo['valeur']),
            escape(str(albedo.get('source') or 'source non renseignée')))
    return detail


def html_de_section(contexte):
    """Le corps de la section ``site_meteo`` (le titre est posé par
    l'assembleur)."""
    resultat = contexte.get('resultat') or {}
    site = contexte.get('site') or {}
    production = resultat.get('production') or {}
    base = production.get('base') or {}
    meteo = resultat.get('meteo') or {}

    # T4-U1-003 — sans épingle, la simulation a tourné sur la ville de
    # référence : ses coordonnées (``meteo.point``, le point réellement
    # demandé) et son libellé (``meteo.site.libelle``), TELS QUE SERVIS.
    reference = meteo.get('site') if isinstance(meteo.get('site'), dict) else {}
    point = meteo.get('point') if isinstance(meteo.get('point'), dict) else {}
    if reference.get('libelle') and _coordonnees(site.get('pin')) == '—':
        coordonnees = _coordonnees({'lat': point.get('lat'),
                                    'lng': point.get('lon')})
        source_repere = escape(str(reference['libelle']))
    else:
        coordonnees = _coordonnees(site.get('pin'))
        source_repere = _source_repere(site.get('source'))
    lignes = [
        _ligne('Ville', _texte_ou_tiret(site.get('ville'))),
        _ligne('Adresse', _texte_ou_tiret(site.get('adresse'))),
        _ligne('Coordonnées', coordonnees),
        _ligne('Source du repère', source_repere),
        _ligne('Altitude', _altitude(meteo.get('point'))),
        _ligne('Fuseau horaire', _fuseau(meteo.get('heure'))),
        # CAL238 — la source d'irradiance publiée TELLE QUELLE, jamais un
        # nom de fournisseur devinée quand elle manque.
        _ligne("Base d'irradiance",
               escape(_source_lisible(base.get('source'))
                      + _detail_fichier(base, meteo))),
    ]
    if base.get('fenetre_annees'):
        # La fenêtre est celle SERVIE par le résultat — jamais recalculée
        # depuis ``meteo.annees``.
        lignes.append(_ligne("Fenêtre d'années",
                             escape(str(base['fenetre_annees']))))
    if base.get('loss_passee_pct') is not None:
        detail = ('<span class="detail">%s</span>'
                  % escape(str(base['commentaire']))
                  if base.get('commentaire') else '')
        lignes.append(_ligne('Perte déclarée passée au calcul',
                             '%s %%%s' % (
                                 pourcentage_fr(base['loss_passee_pct']),
                                 detail)))

    surfaces = _surfaces_retirees((resultat.get('pose') or {}).get('zones'))
    if surfaces is not None:
        lignes.append(_ligne('Zones d\'exclusion', surfaces))

    from ..rapport_ombrage import horizon_de_la_simulation

    horizon = _horizon_disponible(meteo)
    # P102-13 — le profil de la conception, appliqué par la chaîne, est dit.
    de_la_conception = (horizon is None
                        and horizon_de_la_simulation(resultat) == 'conception')
    if horizon is not None:
        lignes.append(_ligne("Profil d'horizon", _ligne_horizon(horizon)))
    elif de_la_conception:
        lignes.append(_ligne("Profil d'horizon", escape(
            'profil de la conception, appliqué par la simulation')))

    # ACAL760 — les modèles employés, nommés tels que servis, jamais supposés.
    cascade = resultat.get('cascade')
    lignes.append(_ligne("Modèle d'incidence (IAM)",
                         _modele_d_etape(cascade, 'iam')))
    lignes.append(_ligne('Température des cellules',
                         _modele_d_etape(cascade, 'thermique')))
    lignes.append(_ligne('Transposition vers le plan des modules',
                         _transposition(meteo)))

    table = '<table class="site-meteo generique">%s</table>' % ''.join(lignes)
    if horizon is None and not de_la_conception:
        table += '<p class="motif">%s</p>' % escape(MENTION_HORIZON_ABSENT)
    return table
