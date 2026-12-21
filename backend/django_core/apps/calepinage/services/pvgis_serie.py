"""CAL135 — le client PVGIS du module : série HORAIRE ``seriescalc``, côté ERP.

LE CONSTAT
----------
Le backend ne connaissait que le MENSUEL (``apps/parametres/pvgis_profils.py``
via ``PVcalc``, et ``DRcalc`` pour la forme d'un jour moyen). La seule série
HORAIRE du dépôt vit dans le Worker du site public
(``apps/web/src/pages/api/roof-production.ts``) : inaccessible à l'ERP. Or une
étude de calepinage (autoconsommation, batterie, courbe de charge, export CSV)
se joue à l'heure, pas au mois.

CE QUE CE CLIENT GARANTIT
-------------------------
1. **Les pertes sont une ENTRÉE (CAL238).** L'appel reçoit une
   ``PolitiquePertes`` et met dans la requête la somme explicite de ses
   postes ; la valeur envoyée est republiée avec le résultat. Ce module
   n'a AUCUNE perte par défaut — sans politique, il n'appelle pas.
2. **Aucun repli silencieux.** PVGIS injoignable, surchargé ou incohérent ⇒
   ``PvgisIndisponible`` et AUCUNE production publiée. Une production de repli
   serait un chiffre inventé présenté comme mesuré.
3. **Le réseau est INJECTABLE.** ``ClientPvgis(transport=…)`` : les tests
   rejouent une réponse ENREGISTRÉE (``tests/fixtures_pvgis/``) et ne touchent
   jamais le réseau.
4. **La cadence est respectée.** PVGIS publie une limite de 30 appels par
   seconde et répond ``529`` quand il est surchargé
   (https://joint-research-centre.ec.europa.eu/photovoltaic-geographical-information-system-pvgis/getting-started-pvgis/api-non-interactive-service_en).
   Le client s'auto-limite et retente un nombre BORNÉ de fois sur 529.
5. **La base de rayonnement est un CHOIX EXPLICITE** (CAL136) : le Maroc est
   couvert par SARAH3 ; la base réellement utilisée est republiée telle que
   PVGIS la nomme dans sa réponse, jamais telle qu'on l'a demandée.
6. **Le cache est borné** par plan arrondi (même discipline que le Worker) :
   deux pans identiques au mètre près ne paient pas deux appels.

CALX150 — LA MÉTÉO EST UNE ENTRÉE, PAS UNE PRODUCTION
-----------------------------------------------------
ACAL329 — ``serie_horaire`` (le modèle PV de PVGIS, ``pvcalculation=1``,
somme de nos postes passée en ``loss``) est SUPPRIMÉE : ce modèle est
abandonné. Seule la comparaison ``validation.ecart_vs_pvcalc``
(``services/simulation.py``) demande encore une production à PVGIS, par
``_appeler`` + ``_params_communs``. ``serie_irradiance`` est LA porte : elle
demande l'irradiance
NUE (``pvcalculation=0``, donc AUCUN ``loss``, AUCUN ``peakpower``, ni
``mountingplace`` ni ``pvtechchoice`` — ces deux derniers sont sans effet
quand PVGIS ne calcule pas de PV, et les laisser ferait mentir le contrat sur
les entrées). La chaîne de pertes du module possède ENSUITE chaque poste,
température de cellule comprise : plus rien n'est compté deux fois.

Paramètres du service ``seriescalc`` employés ici, tels que l'API
non-interactive de PVGIS 5.3 les publie (``lat``, ``lon``, ``raddatabase``,
``startyear``, ``endyear``, ``pvcalculation``, ``angle``, ``aspect``,
``components``, ``usehorizon``, ``userhorizon``, ``localtime``,
``outputformat``) :
https://joint-research-centre.ec.europa.eu/photovoltaic-geographical-information-system-pvgis/getting-started-pvgis/api-non-interactive-service_en
"""
from __future__ import annotations

import collections
import datetime
import json
import os
import threading
import time
import urllib.error
import urllib.parse
import urllib.request
import zlib
from .valeurs import nombre as _flottant
from .periode_annees import periode_annees

import logging

logger = logging.getLogger(__name__)

__all__ = [
    'BASES_HEURE', 'BASES_RAYONNEMENT', 'BASE_HEURE_LOCALE_LEGALE',
    'BASE_HEURE_LOCALE_STANDARD', 'BASE_HEURE_UTC', 'BASE_PAR_DEFAUT',
    'COLONNES_COMPOSANTES',
    'COLONNES_IRRADIANCE', 'CONVENTION_AZIMUT', 'ClientPvgis',
    'EntreeInvalide', 'MOTIF_COMPOSANTES_ABSENTES', 'MOTIF_TMY_HORIZONTAL',
    'motif_composantes_de',
    'PvgisIndisponible', 'RACINE_API', 'azimut_pvgis', 'cle_de_cache',
    'AVERTISSEMENT_EST_OUEST_SUPPOSE', 'FAMILLE_EST_OUEST', 'jambes_du_pan',
]

#: v5_3 — la version courante de l'API PVGIS. ``apps/ventes/weather_feed.py``
#: appelle encore ``tmy`` en v5_2 : le module, lui, ne parle qu'en v5_3 (CAL136).
RACINE_API = 'https://re.jrc.ec.europa.eu/api/v5_3'

#: Les bases de rayonnement ADMISES. SARAH3 (~0,05°) couvre le Maroc ; ERA5
#: (~0,25°) est le bouche-trou mondial. Le choix est EXPLICITE à chaque appel :
#: sur un site de montagne, les deux ne disent pas la même chose.
BASES_RAYONNEMENT = ('PVGIS-SARAH3', 'PVGIS-ERA5')

#: Le défaut du module — un CHOIX documenté (couverture Maroc), pas un hasard.
BASE_PAR_DEFAUT = 'PVGIS-SARAH3'

#: Cadence publiée par PVGIS (appels/seconde) — on reste dessous.
APPELS_PAR_SECONDE = 30

#: R27-7 — les demandes d'une simulation connues AVANT la chaîne partent ENSEMBLE
#: (:meth:`ClientPvgis.anticiper`) : au plus ce nombre à la fois, chacune passant
#: par la cadence ci-dessus (jamais de rafale), au lieu de l'une après l'autre.
ANTICIPATIONS_SIMULTANEES = 4

#: Une série horaire est une grosse réponse : délai plus large que le mensuel.
TIMEOUT_S = 30

#: AGQ24 (C-AGQ-023) — l'année météo type ne sert que les TEMPÉRATURES de
#: dimensionnement (replis mentionnés sans elle) : délai court, et coupe-
#: circuit partagé (cache système ``core.cache``, même patron que
#: ``apps.parametres.pvgis_profils.PANNE_CLE``) pendant ``TMY_PANNE_TTL_S``
#: après un échec réseau — jamais 30 s d'attente répétées.
TIMEOUT_TMY_S = 5
TMY_PANNE_CLE = 'pvgis_serie:tmy:panne'
TMY_PANNE_TTL_S = 5 * 60

#: Retentatives sur un 529 (« service surchargé »), bornées : au-delà, on
#: refuse plutôt que de marteler PVGIS.
RETENTATIVES_529 = 3
ATTENTE_529_S = 1.0

#: R27-1 — une coupure PASSAGÈRE (connexion fermée ou réinitialisée, délai
#: dépassé, statut 429/502/503/504) est retentée deux fois, ≈ 2 s puis 5 s plus
#: tard, toujours par le limiteur. Un vrai refus (400 et autres 4xx) ne l'est
#: jamais. Aucune reprise ne commence si elle déborderait l'échéance du client
#: (``ECHEANCE_REPRISES_S`` après sa création, sous la limite douce de la tâche
#: ``apps/calepinage/tasks.py::LIMITE_DOUCE_SIMULATION_S``).
STATUTS_PASSAGERS = frozenset({429, 502, 503, 504})
ATTENTES_COUPURE_S = (2.0, 5.0)
ECHEANCE_REPRISES_S = 140

#: Durée de vie du cache. Les moyennes long terme de PVGIS ne bougent pas d'un
#: rendu à l'autre (même TTL que le Worker du site public).
CACHE_TTL_S = 6 * 60 * 60
CACHE_MAX = 200
#: Lot 67 (cache) — OCTETS gardés au plus. Le cache garde le texte JSON de la
#: réponse compressé (zlib niveau 1), jamais l'objet décodé : une série de
#: 10 ans pèse ≈ 40 Mo décodée, ≈ 8,5 Mo en texte, ≈ 1,4 Mo compressée
#: (mesuré sur le banc du lot 67). L'ancienne borne (ACAL2044, 5 séries de
#: 10 ans en lignes ≈ 200 Mo d'objets) évinçait une grille Optimiser de
#: 7 cases avant son 2e passage ; 64 Mio en gardent des dizaines, pour moins
#: de mémoire que les 5 d'avant.
CACHE_OCTETS_MAX = 64 * 2 ** 20
NIVEAU_COMPRESSION = 1

#: CALX59 — LES TROIS BASES HORAIRES qu'une série peut déclarer, et il n'y
#: en a pas d'autre. ``meteo.heure.base`` dit LAQUELLE, pour que la chaîne
#: sache de quoi partir : la ré-indexer deux fois la décalerait deux fois.
#:
#: * ``utc`` — l'heure universelle, ce que ``seriescalc`` sert par défaut ;
#: * ``locale_standard`` — l'heure locale SANS heure d'été, ce que PVGIS
#:   annonce servir sous ``localtime=1`` (« Output the time in the local time
#:   zone (not daylight saving time), instead of UTC »,
#:   page « api-non-interactive-service » de la doc PVGIS du JRC) ;
#: * ``locale_legale`` — l'heure LÉGALE du site, saison comprise. C'est celle
#:   dans laquelle une courbe de charge est saisie, donc la SEULE dans
#:   laquelle un croisement production/consommation a un sens. Aucune réponse
#:   PVGIS ne la sert : c'est ``services/chaine_pertes.py`` qui y ré-indexe.
BASE_HEURE_UTC = 'utc'
BASE_HEURE_LOCALE_STANDARD = 'locale_standard'
BASE_HEURE_LOCALE_LEGALE = 'locale_legale'
BASES_HEURE = (BASE_HEURE_UTC, BASE_HEURE_LOCALE_STANDARD,
               BASE_HEURE_LOCALE_LEGALE)

#: La convention d'azimut DÉCLARÉE avec la météo (CALX143) : PVGIS compte
#: ``aspect`` depuis le Sud, positif vers l'Ouest, quand le constructeur de
#: toiture travaille en azimut de face boussole. ``azimut_pvgis()`` convertit ;
#: la convention est écrite pour qu'aucun écran n'en réinvente une autre.
CONVENTION_AZIMUT = 'pvgis_sud_0_est_-90'

#: Les colonnes que ``serie_irradiance`` sait remplir, dans l'ordre du contrat
#: CALX142 (``contract_samples/calepinage_serie_horaire.json``). Les autres
#: colonnes de ce contrat (``p_w``, ``t_cell_c``, ``p_dc_kw``…) appartiennent à
#: la chaîne de pertes : ce client ne publie QUE de la météo.
COLONNES_IRRADIANCE = ('annee', 'mois', 'jour', 'heure', 'gi_w_m2', 't2m_c',
                       'ws10m', 'h_sun_deg')

#: Les trois composantes de l'irradiance de plan (CALX152), dans l'ordre du
#: contrat CALX142 et à l'endroit exact où ce contrat les place.
COLONNES_COMPOSANTES = ('gb_i_w_m2', 'gd_i_w_m2', 'gr_i_w_m2')

#: Le motif UNIQUE que publient les étapes qui ne savent pas travailler sans
#: le découpage direct/diffus (``iam``, ``ombrage_proche``, ``acces_module``,
#: ``inter_rangees``, CALX152). Il vit ICI parce que c'est la réponse PVGIS
#: qui décide : l'IAM ne s'applique qu'au faisceau direct sous son angle
#: d'incidence, et une cellule ombrée reçoit encore le diffus — sans les
#: composantes, aucune répartition n'est SUPPOSÉE, l'étape est OMISE.
MOTIF_COMPOSANTES_ABSENTES = (
    "les composantes directe/diffuse de l'irradiance ne sont pas disponibles "
    'pour cette réponse PVGIS : aucune part diffuse n\'est supposée')


def motif_composantes_de(serie):
    """Le motif d'absence des composantes, tel que la SOURCE de la série le dit.

    Chaque source nomme la sienne : ``pvgis_serie`` pose le motif écrit pour
    une réponse PVGIS, ``meteo_fichier`` celui d'un fichier déposé, tous deux
    dans ``serie['motif_composantes']``. Une série qui n'en porte pas (reçue à
    la main, ou dont les composantes manquent seulement sur certains points)
    retombe sur le motif PVGIS, inchangé.
    """
    motif = serie.get('motif_composantes') if isinstance(serie, dict) else None
    return motif or MOTIF_COMPOSANTES_ABSENTES


#: CALX153 — le motif UNIQUE du refus d'une série qui ne porte que
#: l'irradiance GLOBALE HORIZONTALE. Il vit ICI parce que c'est le SERVICE
#: PVGIS qui décide de la colonne servie : ``tmy`` rend ``G(h)`` (horizontal)
#: là où ``seriescalc`` rend ``G(i)`` (sur le plan des modules). ACAL1715 :
#: la simulation transpose l'année type par ``transposition.py`` (modèle et
#: albédo SAISIS) AVANT la chaîne ; ce motif ne garde que la série brute.
MOTIF_TMY_HORIZONTAL = (
    "La série météo ne porte que l'irradiance horizontale : elle est transposée sur le plan des "
    'modules avant la chaîne de pertes.')


class PvgisIndisponible(RuntimeError):
    """PVGIS injoignable, surchargé ou incohérent — AUCUNE production publiée.

    ``champ`` nomme le champ à pointer côté écran ; ``motif`` est le message
    français à afficher tel quel.
    """

    def __init__(self, message, *, champ='production', passager=False):
        super().__init__(message)
        self.champ = champ
        self.motif = message
        # R27-1 — vrai quand PVGIS n'a pas RÉPONDU (coupure, délai, 429/5xx, surcharge) après
        # les reprises du client : la simulation peut être reprise plus tard ; faux pour un refus.
        self.passager = passager


class EntreeInvalide(ValueError):
    """Une entrée d'appel refusée, en français et en NOMMANT le champ."""

    def __init__(self, message, *, champ=''):
        super().__init__(message)
        self.champ = champ


def azimut_pvgis(azimut_de_face_deg):
    """Convertit un azimut de FACE du document de toiture en ``aspect`` PVGIS.

    Le document ``roof_layout`` v2 donne ``facingAzimuthDeg`` en azimut de
    face (0 = Nord, 90 = Est, 180 = Sud, 270 = Ouest) ; PVGIS attend
    ``aspect`` en degrés DEPUIS LE SUD, positif vers l'Ouest
    (0 = Sud, −90 = Est, +90 = Ouest, ±180 = Nord).
    """
    if azimut_de_face_deg is None:
        raise EntreeInvalide(
            "L'azimut du pan est inconnu : sans orientation, la production "
            'ne peut pas être demandée à PVGIS.', champ='facingAzimuthDeg')
    # ACAL281 — la conversion UNIQUE (core.calepinage.geo) ; ce module ne
    # garde que le REFUS nommé d'un azimut absent ou illisible.
    from core.calepinage.geo import boussole_vers_aspect

    aspect = boussole_vers_aspect(azimut_de_face_deg)
    if aspect is None:
        raise EntreeInvalide(
            f"L'azimut du pan est illisible (reçu : {azimut_de_face_deg!r}).",
            champ='facingAzimuthDeg')
    return aspect


#: ACAL139 — la famille de pose est-ouest du document (``geometry.family``).
FAMILLE_EST_OUEST = 'eastwest'

#: ACAL139 — l'avertissement publié quand les faces posées sont inconnues.
AVERTISSEMENT_EST_OUEST_SUPPOSE = (
    "Pan « {pan} » posé en est-ouest sans face déclarée par module "
    ": répartition est/ouest supposée à 50/50 du "
    "kWc. Reposez les modules dans l'atelier pour que chaque face compte "
    "ses modules réels.")


def jambes_du_pan(plan):
    """ACAL139 — les JAMBES d'un pan : ``[{face, azimut_face_deg,
    inclinaison_deg, part, modules, hypothese}]``.

    Un pan est-ouest (``geometry.family == 'eastwest'``) porte deux faces
    dos à dos : la face E regarde l'azimut du pan (``azimuthDeg``, 90 pour un
    faîtage nord-sud), la face O l'azimut opposé (+180). Chacune est simulée
    à SON aspect PVGIS, pour SA part du kWc — la part vient des modules
    réellement posés sur chaque face (``geometry.panels[].face`` 'E' / 'W') ;
    sans face déclarée, ½ / ½ avec ``hypothese=True`` (annoncée, jamais
    tue). Tout autre pan a UNE jambe (part 1).

    L'orientation d'une pose est-ouest est celle des TABLES
    (``geometry.azimuthDeg`` / ``geometry.tiltDeg``) ; le COMPTE des modules
    par face est lu sur ``ventes.orientation_du_pan`` (clé ``faces``,
    ACAL911), jamais recompté ici.

    MIROIR documenté de ``apps/web/src/lib/estimatorBrainV2.ts``
    ``aspectForAzimuth`` + ``productionKwh`` (eastwest : aspect = azimut − 90,
    jambes à aspect ∓ 90) : les deux donnent les mêmes aspects ; le
    survivant serveur est CETTE fonction.

    Args:
        plan: un plan de simulation (``azimut_deg``, ``modules``,
            ``geometry`` brute du document).
    """
    plan = plan if isinstance(plan, dict) else {}
    azimut = plan.get('azimut_deg')
    inclinaison = plan.get('inclinaison_deg')
    geometrie = plan.get('geometry')
    geometrie = geometrie if isinstance(geometrie, dict) else {}
    try:
        modules = int(plan.get('modules') or 0)
    except (TypeError, ValueError):
        modules = 0
    if geometrie.get('family') == FAMILLE_EST_OUEST:
        if _flottant(geometrie.get('azimuthDeg')) is not None:
            azimut = _flottant(geometrie.get('azimuthDeg'))
        if _flottant(geometrie.get('tiltDeg')) is not None:
            inclinaison = _flottant(geometrie.get('tiltDeg'))
    if geometrie.get('family') != FAMILLE_EST_OUEST or azimut is None:
        return [{'face': None, 'azimut_face_deg': azimut,
                 'inclinaison_deg': inclinaison, 'part': 1.0,
                 'modules': modules, 'hypothese': False}]
    from apps.ventes.services import orientation_du_pan  # ACAL911 : compte unique

    comptes = {f['face']: f['modules'] or 0 for f in orientation_du_pan(
        {'geometry': geometrie, 'facingAzimuthDeg': azimut}).get('faces') or ()}
    est, ouest = comptes.get('E', 0), comptes.get('W', 0)
    total = est + ouest
    hypothese = total == 0
    if hypothese:
        # Aucune face déclarée : moitié / moitié, le reste à l'est.
        est, ouest = modules - modules // 2, modules // 2
        total = est + ouest
    if not total:
        return [{'face': None, 'azimut_face_deg': azimut,
                 'inclinaison_deg': inclinaison, 'part': 1.0,
                 'modules': modules, 'hypothese': hypothese}]
    azimut = float(azimut)
    jambes = []
    for face, compte, cap in (('E', est, azimut),
                              ('W', ouest, (azimut + 180.0) % 360.0)):
        if compte <= 0:
            continue
        jambes.append({'face': face, 'azimut_face_deg': cap,
                       'inclinaison_deg': inclinaison,
                       'part': compte / total,
                       'modules': compte, 'hypothese': hypothese})
    if hypothese and len(jambes) == 2:
        # ½ / ½ du kWc, même si le nombre de modules est impair.
        for jambe in jambes:
            jambe['part'] = 0.5
    return jambes


def cle_de_cache(service, params):
    """La clé de cache d'un appel : le PLAN ARRONDI, pas la coordonnée exacte.

    Arrondi volontaire (4 décimales ≈ 11 m, angles au dixième de degré) : deux
    pans posés au mètre près sur le même toit sont le même appel PVGIS.
    """
    arrondis = []
    for cle in sorted(params):
        valeur = params[cle]
        if cle in ('lat', 'lon'):
            valeur = round(float(valeur), 4)
        elif cle in ('angle', 'aspect'):
            valeur = round(float(valeur), 1)
        arrondis.append(f'{cle}={valeur}')
    return service + '?' + '&'.join(arrondis)


class _Limiteur:
    """Auto-limitation à ``APPELS_PAR_SECONDE`` — la cadence publiée par PVGIS.

    Fenêtre glissante d'une seconde, partagée par le processus. L'horloge et
    l'attente sont injectables : un test ne dort jamais vraiment.
    """

    def __init__(self, par_seconde=APPELS_PAR_SECONDE, horloge=None,
                 dormir=None):
        self.par_seconde = par_seconde
        self._horloge = horloge or time.monotonic
        self._dormir = dormir or time.sleep
        self._appels = []
        self._verrou = threading.Lock()

    def attendre_son_tour(self):
        with self._verrou:
            maintenant = self._horloge()
            self._appels = [t for t in self._appels if maintenant - t < 1.0]
            if len(self._appels) >= self.par_seconde:
                attente = 1.0 - (maintenant - self._appels[0])
                if attente > 0:
                    self._dormir(attente)
                    maintenant = self._horloge()
                    self._appels = [t for t in self._appels
                                    if maintenant - t < 1.0]
            self._appels.append(maintenant)


class _Cache:
    """Cache borné en nombre, en OCTETS et en durée (jamais une fuite de mémoire).

    Lot 67 — une entrée est le texte JSON de la réponse, compressé : chaque
    lecture rend un objet NEUF, décodé du même texte (mêmes flottants au bit,
    ``repr`` aller-retour), qu'un lecteur peut modifier sans abîmer le cache.
    Les seules marques posées APRÈS coup (``_obtenue_le``, CALX143) vivent à
    côté, par :meth:`marquer`, et sont reposées sur chaque lecture.
    """

    def __init__(self, ttl_s=CACHE_TTL_S, taille_max=CACHE_MAX, horloge=None,
                 octets_max=CACHE_OCTETS_MAX):
        self.ttl_s = ttl_s
        self.taille_max = taille_max
        self.octets_max = octets_max
        self._horloge = horloge or time.monotonic
        #: clé → ``(posée à, octets compressés, marques)``.
        self._entrees = {}
        # Partagé par les fils d'un worker (gunicorn --threads) : UN verrou
        # garde le dict, jamais tenu pendant un appel réseau ni un décodage.
        self._verrou = threading.RLock()

    def octets_gardes(self):
        """Lot 67 — les octets (compressés) que le cache retient en ce moment."""
        with self._verrou:
            return sum(len(octets) for _pose, octets, _marques in self._entrees.values())

    def _valide(self, cle):
        entree = self._entrees.get(cle)
        if entree is not None and self._horloge() - entree[0] > self.ttl_s:
            self._retirer(cle)
            return None
        return entree

    def contient(self, cle):
        """Présente et pas expirée — SANS la décoder (une série de 10 ans ≈ 0,1 s)."""
        with self._verrou:
            return self._valide(cle) is not None

    def lire(self, cle):
        with self._verrou:
            entree = self._valide(cle)
            if entree is None:
                return None
            _pose, octets, marques = entree
            marques = dict(marques)
        valeur = json.loads(zlib.decompress(octets))
        if isinstance(valeur, dict):
            valeur.update(marques)
        return valeur

    def marquer(self, cle, nom, valeur):
        """La marque ``nom`` de l'entrée : la PREMIÈRE posée reste (``setdefault``) ;
        ``valeur`` telle quelle si l'entrée n'est pas (ou plus) en cache."""
        with self._verrou:
            entree = self._valide(cle)
            return valeur if entree is None else entree[2].setdefault(nom, valeur)

    def _retirer(self, cle):
        with self._verrou:
            self._entrees.pop(cle, None)

    def poser(self, cle, valeur, *, texte=None):
        """``texte`` : le corps JSON EXACT dont ``valeur`` est le décodage (évite de le
        ré-encoder) ; à défaut, ``valeur`` est encodée (aller-retour exact)."""
        if texte is None:
            texte = json.dumps(valeur)
        if isinstance(texte, str):
            texte = texte.encode('utf-8')
        octets = zlib.compress(texte, NIVEAU_COMPRESSION)
        with self._verrou:
            self._retirer(cle)
            while self._entrees and (
                    len(self._entrees) >= self.taille_max
                    or self.octets_gardes() + len(octets) > self.octets_max):
                self._retirer(next(iter(self._entrees)))
            self._entrees[cle] = (self._horloge(), octets, {})

    def vider(self):
        with self._verrou:
            self._entrees.clear()


#: Le cache PARTAGÉ du processus (un client neuf ne repart pas de zéro).
_CACHE_PARTAGE = _Cache()


def _panne_tmy():
    """AGQ24 — le drapeau de panne TMY du cache système (best-effort)."""
    try:
        from core import cache as cache_systeme
        return bool(cache_systeme.get(None, TMY_PANNE_CLE))
    except Exception:  # noqa: BLE001 — cache indisponible : pas de coupe-circuit (D-ENF22-BLE001)
        logger.debug('coupe-circuit TMY : cache indisponible', exc_info=True)
        return False


def _marquer_panne_tmy():
    try:
        from core import cache as cache_systeme
        cache_systeme.set(None, TMY_PANNE_CLE, True, TMY_PANNE_TTL_S)
    except Exception:  # noqa: BLE001 — cache indisponible : on s'en passe (D-ENF22-BLE001)
        logger.debug('coupe-circuit TMY : cache indisponible', exc_info=True)


_FILS_ANTICIPATION = {'pid': None, 'pool': None}
_VERROU_FILS = threading.Lock()


def _fils_d_anticipation():
    """R27-7 — le pool BORNÉ du processus (recréé après un fork du worker)."""
    from concurrent.futures import ThreadPoolExecutor

    with _VERROU_FILS:
        if _FILS_ANTICIPATION['pid'] != os.getpid():
            _FILS_ANTICIPATION.update(pid=os.getpid(), pool=ThreadPoolExecutor(
                max_workers=ANTICIPATIONS_SIMULTANEES, thread_name_prefix='pvgis-anticipee'))
        return _FILS_ANTICIPATION['pool']


def _transport_urllib(url, timeout_s):
    """Transport RÉSEAU par défaut : rend ``(statut, corps)``, jamais d'appel
    caché ailleurs dans le module."""
    requete = urllib.request.Request(url, headers={
        'User-Agent': 'taqinor-os', 'Accept': 'application/json'})
    try:
        with urllib.request.urlopen(requete, timeout=timeout_s) as reponse:
            return reponse.status, reponse.read().decode('utf-8')
    except urllib.error.HTTPError as erreur:  # 4xx/5xx — dont 529
        try:
            corps = erreur.read().decode('utf-8', 'replace')
        except Exception:  # pragma: no cover - défensif
            logger.warning("transport urllib : échec ignoré, comportement dégradé", exc_info=True)
            corps = ''
        return erreur.code, corps


class ClientPvgis:
    """Le client PVGIS du module — réseau INJECTABLE, pertes EXPLICITES.

    Args:
        transport: ``callable(url, timeout_s) -> (statut, corps)``. Par défaut
            ``urllib``. Un test passe une fonction qui rend une réponse
            ENREGISTRÉE : aucun appel réseau en test, jamais.
        racine: racine de l'API (v5_3 par défaut).
        limiteur / cache : injectables pour les tests.
    """

    def __init__(self, transport=None, *, racine=RACINE_API,
                 timeout_s=TIMEOUT_S, limiteur=None, cache=None,
                 dormir=None, retentatives_529=RETENTATIVES_529,
                 attentes_coupure=ATTENTES_COUPURE_S,
                 echeance_s=ECHEANCE_REPRISES_S, horloge=None):
        self.transport = transport or _transport_urllib
        self.racine = racine.rstrip('/')
        self.timeout_s = timeout_s
        self.limiteur = limiteur or _Limiteur()
        self.cache = cache if cache is not None else _CACHE_PARTAGE
        self._dormir = dormir or time.sleep
        self.retentatives_529 = retentatives_529
        self.attentes_coupure = tuple(attentes_coupure)
        self._horloge = horloge or time.monotonic
        self.echeance = self._horloge() + float(echeance_s)
        #: Les URL réellement construites, dans l'ordre — c'est ce que lit le
        #: test de CAL238 pour vérifier que la perte partie est la perte
        #: publiée.
        self.urls_appelees = []
        #: R27-7 — les demandes parties d'avance (clé de cache → future), PARTAGÉES
        #: avec les clients :meth:`borne` (copie superficielle).
        self._anticipees = {}

    def borne(self, timeout_s):
        """Lot 11 (durée) — le client d'une demande FACULTATIVE (comparaison) : MÊMES
        transport, cache, cadence et journal d'URL, mais UNE seule tentative (aucune reprise
        sur 529) et un délai jamais plus long que ``timeout_s`` ni que celui de ce client."""
        import copy

        client = copy.copy(self)
        client.timeout_s = min(float(self.timeout_s), float(timeout_s))
        client.retentatives_529 = 0
        client.attentes_coupure = ()
        return client

    def _reprendre_apres_coupure(self, coupures, timeout_s):
        """R27-1 — attend avant la reprise n° ``coupures + 1`` et rend ``True`` ;
        ``False`` quand les reprises sont épuisées ou déborderaient l'échéance."""
        if coupures >= len(self.attentes_coupure):
            return False
        attente = self.attentes_coupure[coupures]
        if self._horloge() + attente + float(timeout_s) > self.echeance:
            logger.info('PVGIS : reprise abandonnée, l\'échéance serait dépassée')
            return False
        self._dormir(attente)
        return True

    # ── construction de la requête ──────────────────────────────────────
    def construire_url(self, service, params):
        """L'URL EXACTE d'un appel — la seule façon d'en fabriquer une ici."""
        return (f'{self.racine}/{service}?'
                + urllib.parse.urlencode(params, safe=''))

    # ── l'appel, avec cadence, retentative bornée et refus net ──────────
    def anticiper(self, plan, plans, decision, document, fichier, comparer):
        """R27-7 — fait partir ENSEMBLE, avant la chaîne, les demandes que la simulation
        posera ensuite l'une après l'autre : la série de chaque pan, et — comparaisons
        demandées — la série horizontale (gain d'inclinaison, bifacial), l'autre base et le
        plan optimal. La réponse (ou l'erreur) est rendue à LA demande identique qui la
        consomme, avec le même ``depuis_cache`` : chiffres et compte d'appels inchangés."""
        from .horizon import profil_depuis_document
        from .orientation import demande_plan_optimal

        if fichier is not None or decision.get('mode') == 'tmy':
            return
        debut, fin = (decision.get('fenetre_annees') or (None, None))
        horizon = profil_depuis_document(
            (document or {}).get('horizonProfile') if isinstance(document, dict) else None)
        site = {'lat': plan.get('lat'), 'lon': plan.get('lon')}
        series = [(self, dict(p, **site), BASE_PAR_DEFAUT, horizon, False) for p in [plan, *plans]]
        if comparer:
            autre = next(base for base in BASES_RAYONNEMENT if base != BASE_PAR_DEFAUT)
            horizontal = dict(site, inclinaison_deg=0.0, azimut_pvgis_deg=0.0)
            from .simulation import ECHEANCE_APPELS_FACULTATIFS_S
            series += [(self, horizontal, BASE_PAR_DEFAUT, None, True),
                       (self.borne(ECHEANCE_APPELS_FACULTATIFS_S), plan, autre, horizon, False)]
            optimal = demande_plan_optimal(site['lat'], site['lon'])
            if optimal is not None:
                self._partir(self, *optimal)
        for client, pan, base, profil, masque in series:
            try:
                params, _bloc = client._demande_irradiance(
                    lat=pan.get('lat'), lon=pan.get('lon'), inclinaison_deg=pan.get('inclinaison_deg'),
                    aspect_deg=pan.get('azimut_pvgis_deg'), annee_debut=debut, annee_fin=fin, base=base,
                    horizon=profil, masque_dans_la_geometrie=masque, composantes=True)
            except EntreeInvalide:
                continue  # refusée par la demande elle-même, qui le dira
            self._partir(client, 'seriescalc', params)

    def _partir(self, client, service, params):
        cle = cle_de_cache(service, params)
        if cle not in self._anticipees and not self.cache.contient(cle):
            self._anticipees[cle] = _fils_d_anticipation().submit(
                client._appeler_sans_anticipation, service, dict(params))

    def _appeler(self, service, params, *, timeout_s=None, reprendre=True):
        anticipee = getattr(self, '_anticipees', {}).pop(cle_de_cache(service, params), None)
        if anticipee is not None:
            return anticipee.result()  # R27-7 : la réponse partie d'avance, ou son erreur
        return self._appeler_sans_anticipation(service, params, timeout_s=timeout_s, reprendre=reprendre)

    def _appeler_sans_anticipation(self, service, params, *, timeout_s=None, reprendre=True):
        cle = cle_de_cache(service, params)
        en_cache = self.cache.lire(cle)
        if en_cache is not None:
            self.urls_appelees.append(None)  # repère : servi par le cache
            return en_cache, True

        url = self.construire_url(service, params)
        dernier_motif = ''
        delai = timeout_s if timeout_s is not None else self.timeout_s
        coupures = 0
        tentative = 0
        while tentative <= self.retentatives_529:
            self.limiteur.attendre_son_tour()
            self.urls_appelees.append(url)
            try:
                statut, corps = self.transport(url, delai)
            except (urllib.error.URLError, TimeoutError, OSError) as erreur:
                # R95 n° 5 (D-ACAL-228) — le nom de l'exception reste au
                # journal, jamais dans le motif affiché.
                logger.info('PVGIS injoignable : %r', erreur)
                statut, corps = None, ''
            if statut is None or statut in STATUTS_PASSAGERS:
                if reprendre and self._reprendre_apres_coupure(coupures, delai):
                    coupures += 1
                    continue
                raise PvgisIndisponible(
                    'PVGIS est injoignable ou trop lent à répondre : '
                    'aucune production n\'est publiée — le module ne '
                    'remplace jamais une mesure manquante par une estimation '
                    'de repli.', passager=True)
            if statut == 529:
                dernier_motif = 'PVGIS est surchargé'
                if tentative < self.retentatives_529:
                    self._dormir(ATTENTE_529_S * (tentative + 1))
                    tentative += 1
                    continue
                break
            if statut != 200:
                logger.info('PVGIS a refusé la demande : statut %s', statut)
                raise PvgisIndisponible(
                    'PVGIS a refusé la demande : aucune production n\'est '
                    'publiée.')
            try:
                charge = json.loads(corps)
            except ValueError:
                logger.info('PVGIS : réponse illisible')
                raise PvgisIndisponible(
                    'La réponse de PVGIS est illisible : aucune production '
                    'n\'est publiée.')
            self.cache.poser(cle, charge, texte=corps)
            return charge, False

        raise PvgisIndisponible(
            f'{dernier_motif} après {self.retentatives_529 + 1} tentatives : '
            'aucune production n\'est publiée.', passager=True)

    # ── l'irradiance NUE, celle que la chaîne de pertes consomme ────────
    def serie_irradiance(self, *, lat, lon, inclinaison_deg, aspect_deg,
                         annee_debut, annee_fin, base=BASE_PAR_DEFAUT,
                         horizon=None, masque_dans_la_geometrie=False,
                         composantes=False, annee_retenue=None,
                         obtenue_le=None):
        """CALX150 — l'irradiance sur le plan, SANS le modèle PV de PVGIS.

        PVGIS ne calcule ici AUCUNE production : ``pvcalculation=0``, donc
        aucun ``loss`` (les pertes appartiennent à la chaîne du module),
        aucun ``peakpower``, et ni ``mountingplace`` ni ``pvtechchoice``.
        ``localtime=1`` est demandé pour CALX59 ; la ré-indexation sur le
        fuseau SAISI du site appartient à la chaîne, pas à ce client.

        Args:
            aspect_deg: azimut PVGIS (0 = Sud, −90 = Est, +90 = Ouest) —
                ``azimut_pvgis()`` convertit un azimut de FACE.
            annee_debut / annee_fin: la fenêtre pluriannuelle du réglage
                société ``simulation.fenetre_annees`` (CALX145). Ce client ne
                choisit AUCUNE fenêtre par défaut : il demande celle qu'on lui
                donne.
            horizon: un profil de ``services/horizon.py`` (CALX151). Fourni,
                il part en ``userhorizon`` et c'est LUI qui fait foi. Absent,
                PVGIS applique son modèle de terrain (``usehorizon=1``).
            masque_dans_la_geometrie: la société déclare que le masque est
                déjà porté par la géométrie 3D ⇒ ``usehorizon=0``. Les trois
                cas sont EXCLUSIFS : deux masques appliqués ensemble se
                compteraient deux fois.
            composantes: CALX152 — ``components=1``, seul drapeau sous lequel
                PVGIS sépare direct, diffus et réfléchi. Sans lui, l'IAM et
                l'ombrage ne peuvent pas être honnêtes : les étapes
                concernées sont OMISES avec ``MOTIF_COMPOSANTES_ABSENTES``.
            annee_retenue: l'année que la série PERSISTÉE garde (CALX142 : au
                plus une année au pas déclaré). À défaut, la PLUS RÉCENTE des
                années reçues — la plus proche du climat d'aujourd'hui. Le
                choix est republié (``serie_horaire.annee_retenue``), jamais
                silencieux.
            obtenue_le: horodatage de la réponse (les tests le figent). À
                défaut, l'instant de l'appel, en UTC.

        Returns:
            dict — ``points`` (TOUTE la fenêtre), ``serie_horaire`` (le bloc
            CALX142 borné à une année, points PARTAGÉS avec ``points``),
            ``meteo`` (le bloc CALX143, clés que ce client peut sourcer),
            ``annees``, ``composantes_disponibles``, ``motif_composantes``,
            ``url``, ``depuis_cache``.

        Raises:
            EntreeInvalide: coordonnées, angles, années ou base refusés.
            PvgisIndisponible: réseau, surcharge, réponse sans irradiance
                exploitable — jamais une série de zéros.
        """
        params, bloc_horizon = self._demande_irradiance(
            lat=lat, lon=lon, inclinaison_deg=inclinaison_deg, aspect_deg=aspect_deg,
            annee_debut=annee_debut, annee_fin=annee_fin, base=base, horizon=horizon,
            masque_dans_la_geometrie=masque_dans_la_geometrie, composantes=composantes)
        charge, depuis_cache = self._appeler('seriescalc', params)
        # Le cache du client ne conserve AUCUNE date : l'horodatage est posé
        # sur la charge MISE EN CACHE, donc une réponse servie par le cache
        # reconduit la date de la RÉPONSE, jamais celle de la lecture
        # (CALX143).
        horodatage_reponse = self.cache.marquer(
            cle_de_cache('seriescalc', params), '_obtenue_le', _horodatage_reponse(charge, obtenue_le))

        lignes = (((charge or {}).get('outputs') or {}).get('hourly'))
        if not isinstance(lignes, list) or not lignes:
            raise PvgisIndisponible(
                'La réponse de PVGIS ne porte aucune série horaire : aucune '
                "irradiance n'est publiée.", champ='meteo')

        points = []
        for ligne in lignes:
            moment = _horodatage(ligne.get('time'))
            if moment is None:
                continue
            annee, mois, jour, heure = moment
            directe = _flottant(ligne.get('Gb(i)'))
            diffuse = _flottant(ligne.get('Gd(i)'))
            reflechie = _flottant(ligne.get('Gr(i)'))
            points.append({
                'annee': annee, 'mois': mois, 'jour': jour, 'heure': heure,
                'gi_w_m2': _globale(ligne, directe, diffuse, reflechie),
                't2m_c': _flottant(ligne.get('T2m')),
                'gb_i_w_m2': directe,
                'gd_i_w_m2': diffuse,
                'gr_i_w_m2': reflechie,
                'ws10m': _flottant(ligne.get('WS10m')),
                'h_sun_deg': _flottant(ligne.get('H_sun')),
            })
        if not points:
            raise PvgisIndisponible(
                'La série horaire de PVGIS est inexploitable (aucun '
                "horodatage lisible) : aucune irradiance n'est publiée.",
                champ='meteo')
        if all(point['gi_w_m2'] is None for point in points):
            raise PvgisIndisponible(
                "La réponse de PVGIS ne porte aucune irradiance de plan "
                "exploitable (ni « G(i) », ni les trois composantes "
                '« Gb(i) » / « Gd(i) » / « Gr(i) ») : aucune série n\'est '
                'publiée — une série de zéros se lirait « site sans soleil, '
                'mesuré ».', champ='meteo')

        annees = sorted({point['annee'] for point in points})
        disponibles = all(point['gb_i_w_m2'] is not None
                          and point['gd_i_w_m2'] is not None
                          and point['gr_i_w_m2'] is not None
                          for point in points)
        return {
            'service': 'seriescalc',
            'points': points,
            'composantes_disponibles': disponibles,
            # Le motif que les étapes direct/diffus reprennent TEL QUEL — une
            # seule formulation dans tout le module (CALX152).
            'motif_composantes': (None if disponibles
                                  else MOTIF_COMPOSANTES_ABSENTES),
            'serie_horaire': _bloc_serie(points, annees, annee_retenue,
                                         composantes=disponibles),
            'meteo': _bloc_meteo(
                charge, base, params,
                url=self.construire_url('seriescalc', params),
                depuis_cache=depuis_cache, annees=annees,
                obtenue_le=horodatage_reponse, horizon=bloc_horizon),
            'annees': annees,
            'url': self.construire_url('seriescalc', params),
            'depuis_cache': depuis_cache,
        }

    def _demande_irradiance(self, *, lat, lon, inclinaison_deg, aspect_deg, annee_debut,
                            annee_fin, base, horizon, masque_dans_la_geometrie, composantes):
        """``(params, bloc_horizon)`` EXACTS de :meth:`serie_irradiance` (R27-7 : la même
        demande pour la partir d'avance)."""
        params_horizon, bloc_horizon = _horizon_demande(horizon, masque_dans_la_geometrie)
        params = self._params_irradiance(
            lat=lat, lon=lon, base=base, inclinaison_deg=inclinaison_deg,
            aspect_deg=aspect_deg, annee_debut=annee_debut, annee_fin=annee_fin)
        params.update(params_horizon)
        if composantes:
            params['components'] = 1
        return params, bloc_horizon

    def _params_irradiance(self, *, lat, lon, base, inclinaison_deg,
                           aspect_deg, annee_debut, annee_fin):
        """Les paramètres EXACTS de l'appel d'irradiance nue (CALX150)."""
        params = {
            'lat': _coordonnee(lat, champ='lat', maxi=90.0),
            'lon': _coordonnee(lon, champ='lon', maxi=180.0),
            'raddatabase': _base_admise(base),
            'startyear': _entier(annee_debut, champ='annee_debut'),
            'endyear': _entier(annee_fin, champ='annee_fin'),
            # AUCUN modèle PV côté PVGIS : ni loss, ni peakpower, ni
            # mountingplace, ni pvtechchoice (D-CALX 4).
            'pvcalculation': 0,
            'angle': _angle(inclinaison_deg, champ='inclinaison_deg',
                            mini=0.0, maxi=90.0),
            'aspect': _angle(aspect_deg, champ='aspect_deg',
                             mini=-180.0, maxi=180.0),
            'localtime': 1,
            'outputformat': 'json',
        }
        if params['endyear'] < params['startyear']:
            raise EntreeInvalide(
                "La fenêtre d'années est à l'envers : l'année de fin "
                f"({params['endyear']}) précède l'année de début "
                f"({params['startyear']}).", champ='annee_fin')
        return params

    # ── l'année météo type (TMY) ────────────────────────────────────────
    def tmy(self, *, lat, lon, base=BASE_PAR_DEFAUT, utiliser_horizon=True):
        """CAL136 — année météo TYPE (``tmy``) en v5_3, base CHOISIE.

        ``apps/ventes/weather_feed.py`` appelle encore ``tmy`` en v5_2 et
        AUCUN appelant du dépôt ne choisit sa base. Ici le choix est explicite
        à chaque appel (vérifié en direct le 20/09/2026 : ``tmy`` honore bien
        ``raddatabase``, la réponse renvoie la base demandée), et la base
        RÉELLEMENT utilisée est republiée avec la fenêtre d'années.

        Pas de ``loss`` ici, et ce n'est pas une entorse à CAL238 : le TMY est
        une série MÉTÉO (irradiance, température), pas un calcul PV — PVGIS
        n'expose aucun paramètre de pertes sur ce service.

        Returns:
            dict — ``base``, ``base_meteo``, ``fenetre_annees``,
            ``mois_retenus`` (l'année retenue pour chaque mois),
            ``temperature_min_c`` / ``temperature_max_c`` (pour le
            dimensionnement des tensions, CAL123) et ``points``.
        """
        if base not in BASES_RAYONNEMENT:
            raise EntreeInvalide(
                f'Base de rayonnement inconnue : « {base} ». Bases admises : '
                f'{", ".join(BASES_RAYONNEMENT)}.', champ='base')
        params = {
            'lat': _coordonnee(lat, champ='lat', maxi=90.0),
            'lon': _coordonnee(lon, champ='lon', maxi=180.0),
            'raddatabase': base,
            'usehorizon': 1 if utiliser_horizon else 0,
            'outputformat': 'json',
        }
        # AGQ24 — coupe-circuit RÉSEAU seulement (un transport injecté par
        # un test n'est jamais court-circuité) ; une réponse en cache sert.
        reseau = self.transport is _transport_urllib
        if (reseau and not self.cache.contient(cle_de_cache('tmy', params))
                and _panne_tmy()):
            raise PvgisIndisponible(
                "PVGIS (année météo type) a échoué il y a moins de 5 min : "
                "températures de dimensionnement non publiées (coupe-circuit).")
        try:
            charge, depuis_cache = self._appeler(
                'tmy', params,
                timeout_s=min(self.timeout_s, TIMEOUT_TMY_S),
                reprendre=False)  # R27-1 : facultative, déjà sous coupe-circuit
        except PvgisIndisponible:
            if reseau:
                _marquer_panne_tmy()
            raise
        lignes = (((charge or {}).get('outputs') or {}).get('tmy_hourly'))
        if not isinstance(lignes, list) or not lignes:
            raise PvgisIndisponible(
                'La réponse de PVGIS ne porte aucune année météo type : les '
                'températures de dimensionnement ne sont pas publiées.')

        points = []
        temperatures = []
        for ligne in lignes:
            horodatage = _horodatage(ligne.get('time(UTC)')
                                     or ligne.get('time'))
            if horodatage is None:
                continue
            _annee, mois, jour, heure = horodatage
            t2m = _flottant(ligne.get('T2m'))
            if t2m is not None:
                temperatures.append(t2m)
            # ACAL1715 — l'année du mois retenu et les composantes direct
            # normal / diffus horizontal : ce que la transposition lit.
            points.append({
                'annee': _annee, 'mois': mois, 'jour': jour, 'heure': heure,
                't2m_c': t2m, 'gh_w_m2': _flottant(ligne.get('G(h)')),
                'gb_n_w_m2': _flottant(ligne.get('Gb(n)')),
                'gd_h_w_m2': _flottant(ligne.get('Gd(h)')),
                'ws10m': _flottant(ligne.get('WS10m')),
            })
        if not points:
            raise PvgisIndisponible(
                "L'année météo type de PVGIS est inexploitable (aucun "
                'horodatage lisible).')

        meteo = (((charge or {}).get('inputs') or {}).get('meteo_data') or {})
        an_min, an_max = meteo.get('year_min'), meteo.get('year_max')
        return {
            'service': 'tmy',
            'points': points,
            # CALX153 — le mode est DÉCLARÉ par le service appelé, et une
            # année météo type n'est l'observation d'AUCUNE année réelle :
            # ``annees`` reste vide, si bien qu'aucune variabilité
            # interannuelle ne peut se dire « mesurée » sur cette série.
            'mode': 'tmy',
            'annees': [],
            # La colonne d'irradiance servie ici est HORIZONTALE : la chaîne
            # de pertes refuse d'y démarrer, avec ce motif exact.
            'motif_irradiance_de_plan': MOTIF_TMY_HORIZONTAL,
            'mois_retenus': list(
                ((charge or {}).get('outputs') or {}).get('months_selected')
                or []),
            # Les extrêmes sont ceux de la série REÇUE — sourcés, jamais des
            # températures de catalogue (CAL123 les reprend telles quelles).
            'temperature_min_c': min(temperatures) if temperatures else None,
            'temperature_max_c': max(temperatures) if temperatures else None,
            'base': meteo.get('radiation_db') or base,
            'base_demandee': base,
            'base_meteo': meteo.get('meteo_db'),
            # Lot 69 (ACAL764) — une année seule s'écrit « 2020 », jamais « 2020-2020 ».
            'fenetre_annees': (periode_annees([an_min, an_max])
                               if an_min is not None and an_max is not None
                               else None),
            # Revue lot 6 (ACAL1715) — l'INSTANT des valeurs, tel que PVGIS le
            # publie (heures après l'horodatage) ; ``None`` s'il ne le dit pas.
            'irradiance_time_offset_h': _flottant(
                (((charge or {}).get('inputs') or {}).get('location') or {})
                .get('irradiance_time_offset')),
            'url': self.construire_url('tmy', params),
            'depuis_cache': depuis_cache,
        }

    # ── briques communes ────────────────────────────────────────────────
    def _params_communs(self, *, lat, lon, base, politique):
        _base_admise(base)
        if politique is None or not getattr(politique, 'valeur_loss', ''):
            raise EntreeInvalide(
                'Aucune politique de pertes n\'a été fournie : le module '
                'passe toujours à PVGIS la somme explicite de ses postes '
                '(CAL238) et n\'appelle pas sans elle.', champ='pertes')
        return {
            'lat': _coordonnee(lat, champ='lat', maxi=90.0),
            'lon': _coordonnee(lon, champ='lon', maxi=180.0),
            'raddatabase': base,
            # CAL238 — la perte part telle qu'elle est publiée, à la virgule
            # près : c'est la MÊME chaîne des deux côtés.
            'loss': politique.valeur_loss,
        }


def _base_admise(base):
    """La base de rayonnement DEMANDÉE, refusée si elle n'est pas admise."""
    if base not in BASES_RAYONNEMENT:
        raise EntreeInvalide(
            f'Base de rayonnement inconnue : « {base} ». Bases admises : '
            f'{", ".join(BASES_RAYONNEMENT)} — le choix est explicite, il '
            'n\'y a pas de base « par défaut de PVGIS » dans ce module.',
            champ='base')
    return base


def _maintenant_iso():
    """L'instant présent en UTC, à la seconde, forme ``…Z`` du contrat."""
    return (datetime.datetime.now(datetime.timezone.utc)
            .replace(microsecond=0).isoformat().replace('+00:00', 'Z'))


def _horodatage_reponse(charge, obtenue_le):
    """La date de la RÉPONSE, posée une seule fois sur la charge.

    La charge est l'objet MIS EN CACHE : ``setdefault`` la marque au premier
    appel et la relit telle quelle ensuite. Un résultat servi par le cache
    porte donc la date de la réponse, pas celle de la lecture (CALX143).
    """
    if not isinstance(charge, dict):
        return obtenue_le or _maintenant_iso()
    return charge.setdefault('_obtenue_le', obtenue_le or _maintenant_iso())


def _pas_minutes(points):
    """Le pas RÉELLEMENT servi par PVGIS, mesuré sur les horodatages.

    Mesuré, jamais supposé : une série dont le pas est déclaré à 60 min sans
    l'avoir lu ment dès que la source change. ``None`` quand la série ne
    porte pas deux points consécutifs comparables.
    """
    ecarts = collections.Counter()
    precedent = None
    for point in points:
        try:
            # Le fuseau est DÉCLARÉ (UTC) alors que seul l'ÉCART entre deux
            # points est lu : sans lui, la garde ``check_naive_datetime``
            # signale à juste titre un horodatage sans fuseau, et deux points
            # de part et d'autre d'un changement d'heure donneraient un écart
            # faux. L'heure à laquelle la série est INDEXÉE, elle, est celle
            # que ``meteo.heure.base`` déclare (CALX59).
            courant = datetime.datetime(point['annee'], point['mois'],
                                        point['jour'], point['heure'],
                                        tzinfo=datetime.timezone.utc)
        except (KeyError, TypeError, ValueError):
            continue
        if precedent is not None:
            minutes = round((courant - precedent).total_seconds() / 60.0)
            if minutes > 0:
                ecarts[minutes] += 1
        precedent = courant
    if not ecarts:
        return None
    return ecarts.most_common(1)[0][0]


def _globale(ligne, directe, diffuse, reflechie):
    """L'irradiance GLOBALE de plan — servie, ou la somme de ses composantes.

    Sous ``components=1``, PVGIS ne rend PLUS ``G(i)`` : il rend ``Gb(i)``,
    ``Gd(i)`` et ``Gr(i)``. La somme des trois n'est donc pas une estimation,
    c'est la décomposition de PVGIS lui-même — vérifié le 21/09/2026 au point
    33,5 / −7,6 : 678,04 + 105,23 + 1,99 = 785,26 W/m², exactement le ``G(i)``
    servi par la MÊME requête sans ``components``. Une composante manquante
    ⇒ ``None`` : aucune somme partielle ne se fait passer pour la globale.
    """
    globale = _flottant(ligne.get('G(i)'))
    if globale is not None:
        return globale
    if directe is None or diffuse is None or reflechie is None:
        return None
    return directe + diffuse + reflechie


def _bloc_serie(points, annees, annee_retenue, *, composantes=False):
    """Le bloc ``serie_horaire`` de CALX142, borné à UNE année.

    ``Calepinage.resultat`` est un champ JSON : une fenêtre pluriannuelle au
    pas horaire y pèserait plusieurs mégaoctets. La série persistée ne garde
    donc que l'année retenue, et ``tronquee`` le DIT — le reste se recalcule,
    il ne se devine pas.
    """
    if annee_retenue is None:
        retenue = annees[-1] if annees else None
    else:
        retenue = _entier(annee_retenue, champ='annee_retenue')
        if annees and retenue not in annees:
            raise EntreeInvalide(
                f"L'année retenue ({retenue}) n'est pas couverte par la "
                f'série reçue (années : {", ".join(str(a) for a in annees)}).',
                champ='annee_retenue')
    gardes = [point for point in points if point['annee'] == retenue]
    colonnes = list(COLONNES_IRRADIANCE)
    if composantes:
        # À la place EXACTE que leur donne le contrat CALX142 : juste après
        # ``t2m_c``, avant ``ws10m``.
        rang = colonnes.index('t2m_c') + 1
        colonnes[rang:rang] = list(COLONNES_COMPOSANTES)
    return {
        'pas_minutes': _pas_minutes(gardes),
        'tronquee': len(gardes) < len(points),
        'annee_retenue': retenue,
        'colonnes': colonnes,
        'points': gardes,
    }


def _horizon_demande(horizon, masque_dans_la_geometrie):
    """CALX151 — QUEL masque part vers PVGIS, et lequel fait foi.

    Trois cas EXCLUSIFS, tous les trois publiés (``meteo.horizon.origine``) :

    * profil fourni ⇒ ``userhorizon`` porte NOTRE profil, rééchantillonné au
      format documenté par PVGIS, et l'origine est ``profil_mesure`` ou
      ``saisie`` ;
    * rien de fourni ⇒ ``usehorizon=1`` : PVGIS applique SON modèle de
      terrain, l'origine est ``dem_pvgis`` (relue dans la réponse) ;
    * masque déjà porté par la géométrie 3D ⇒ ``usehorizon=0``, origine
      ``aucun``.

    PVGIS NE DIT PAS lequel il a employé : vérifié en direct le 21/09/2026,
    une réponse ``seriescalc`` à laquelle on envoie ``userhorizon`` continue
    d'annoncer ``horizon_data: "DEM-calculated"`` dans ses ``inputs`` alors
    que le masque envoyé est bel et bien appliqué (G(i) de midi le 15 janvier
    au point 33,5 / −7,6 : 793,86 W/m² sans profil, 105,23 W/m² avec un mur
    de 40° tout autour). C'est donc CE QUE NOUS AVONS ENVOYÉ qui fait foi
    dans le bloc publié, jamais le champ de la réponse.

    Returns:
        ``(params, bloc)`` — les paramètres à ajouter à la requête, et le
        bloc ``meteo.horizon`` à publier (``None`` = à relire dans la
        réponse).
    """
    if masque_dans_la_geometrie:
        if horizon is not None:
            raise EntreeInvalide(
                "Les trois cas d'horizon sont exclusifs : un profil est "
                'fourni ET le masque est déclaré déjà porté par la géométrie '
                '3D. Il faut choisir — sans quoi le même masque serait '
                'compté deux fois.', champ='horizon')
        return ({'usehorizon': 0},
                {'origine': 'aucun', 'hauteur_max_deg': None,
                 'base_horizon': None})
    if horizon is None:
        # PVGIS applique son modèle de terrain : l'origine sort de la RÉPONSE.
        return {'usehorizon': 1}, None

    # Import LOCAL : ``services/horizon`` hérite de ce module, l'importer en
    # tête ferait un cycle.
    from .horizon import ORIGINES_PUBLIEES, reechantillonner_pour_pvgis

    origine = ORIGINES_PUBLIEES.get((horizon or {}).get('source')
                                    if isinstance(horizon, dict) else None)
    if origine is None:
        raise EntreeInvalide(
            "Le profil d'horizon ne déclare pas d'où il vient (« source » "
            f'attendue parmi : {", ".join(sorted(ORIGINES_PUBLIEES))}) : un '
            "masque sans provenance n'est pas envoyé à PVGIS.",
            champ='horizon')
    hauteurs = reechantillonner_pour_pvgis(horizon)
    return ({'usehorizon': 1,
             'userhorizon': ','.join(f'{hauteur:g}' for hauteur in hauteurs)},
            {'origine': origine,
             'hauteur_max_deg': horizon.get('hauteur_max_deg'),
             'base_horizon': horizon.get('base_horizon')})


def _bloc_meteo(charge, base_demandee, params, *, url, depuis_cache, annees,
                obtenue_le, horizon=None):
    """Le bloc ``meteo`` de CALX143 — les clés que ce CLIENT peut sourcer.

    Les noms sont ceux du contrat (``base_rayonnement``, pas ``base``).
    Restent à la chaîne de pertes : ``mode`` (réglage
    société), ``heure.fuseau_site`` / ``heure.decalage_minutes`` (CALX59),
    ``albedo_face_avant`` (CALX148) et la clé CONDITIONNELLE ``station``, que
    ``seriescalc`` ne porte pas et qui reste ABSENTE.
    """
    entrees = ((charge or {}).get('inputs') or {})
    meteo = entrees.get('meteo_data') or {}
    localisation = entrees.get('location') or {}
    an_min, an_max = meteo.get('year_min'), meteo.get('year_max')
    return {
        'service': 'seriescalc',
        'base_rayonnement': meteo.get('radiation_db') or base_demandee,
        'base_demandee': base_demandee,
        'base_meteo': meteo.get('meteo_db'),
        'mode': None,
        # Lot 69 (ACAL764) — une année seule s'écrit « 2020 », jamais « 2020-2020 ».
        'fenetre_annees': (periode_annees([an_min, an_max])
                           if an_min is not None and an_max is not None
                           else None),
        'annees': list(annees),
        'point': {
            'lat': params.get('lat'),
            'lon': params.get('lon'),
            'altitude_m': localisation.get('elevation'),
        },
        # Le masque que NOUS avons envoyé fait foi ; à défaut seulement, ce
        # que la réponse déclare (CALX151).
        'horizon': horizon if horizon is not None else _bloc_horizon(meteo),
        'url': url,
        'obtenue_le': obtenue_le,
        'depuis_cache': depuis_cache,
        'convention_azimut': CONVENTION_AZIMUT,
        'heure': {
            # ``localtime=1`` est DEMANDÉ (CALX150) : PVGIS sert alors
            # l'heure locale SANS heure d'été. Le fuseau du site et les
            # décalages réellement appliqués sont posés par CALX59, qui
            # ré-indexe ensuite sur l'heure LÉGALE du site.
            'base': BASE_HEURE_LOCALE_STANDARD,
            'fuseau_site': None,
            'decalage_minutes': [],
        },
    }


def _bloc_horizon(meteo):
    """L'origine du masque d'horizon, telle que la RÉPONSE la déclare.

    ``seriescalc`` ne rend PAS le profil : il dit seulement s'il en a employé
    un, et sous quel nom (``horizon_data``). ``hauteur_max_deg`` reste donc à
    ``None`` — « non publié », jamais « horizon plat ».
    """
    if not meteo.get('use_horizon'):
        return {'origine': 'aucun', 'hauteur_max_deg': None,
                'base_horizon': None}
    return {
        'origine': 'dem_pvgis',
        'hauteur_max_deg': None,
        'base_horizon': meteo.get('horizon_db') or meteo.get('horizon_data'),
    }


def _horodatage(valeur):
    """``'20200101:0009'`` → ``(2020, 1, 1, 0)``, ou ``None`` si illisible."""
    texte = str(valeur or '')
    if len(texte) < 11 or ':' not in texte:
        return None
    try:
        return (int(texte[0:4]), int(texte[4:6]), int(texte[6:8]),
                int(texte[9:11]))
    except ValueError:
        return None


def _coordonnee(valeur, *, champ, maxi):
    try:
        nombre = float(valeur)
    except (TypeError, ValueError):
        raise EntreeInvalide(
            f'La coordonnée « {champ} » est illisible (reçu : {valeur!r}) : '
            'sans point GPS, aucune production ne peut être demandée.',
            champ=champ)
    if not -maxi <= nombre <= maxi:
        raise EntreeInvalide(
            f'La coordonnée « {champ} » est hors bornes (reçu : {nombre}).',
            champ=champ)
    return nombre


def _angle(valeur, *, champ, mini, maxi):
    try:
        nombre = float(valeur)
    except (TypeError, ValueError):
        raise EntreeInvalide(
            f"L'angle « {champ} » est illisible (reçu : {valeur!r}).",
            champ=champ)
    if not mini <= nombre <= maxi:
        raise EntreeInvalide(
            f"L'angle « {champ} » doit être compris entre {mini} et {maxi} "
            f'(reçu : {nombre}).', champ=champ)
    return nombre


def _entier(valeur, *, champ):
    try:
        return int(valeur)
    except (TypeError, ValueError):
        raise EntreeInvalide(
            f'« {champ} » doit être une année (reçu : {valeur!r}).',
            champ=champ)
