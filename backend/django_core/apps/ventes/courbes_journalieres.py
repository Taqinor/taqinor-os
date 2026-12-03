"""Courbes journalières servies à la page proposition (production / conso).

Le graphe « une journée type » de ``/proposition`` dessinait jusqu'ici une
production SYNTHÉTIQUE (cloche calculée côté client) et affichait son sommet en
« kWh » alors que c'est une PUISSANCE (kW). Ce module donne au graphe un
PROPRIÉTAIRE SERVEUR et des chiffres réels :

* la FORME horaire vient de PVGIS (``apps.parametres.pvgis_profils`` : appel
  live au point GPS du chantier, sinon courbe de référence de la ville) ;
* le NIVEAU vient du devis : productible mensuel PVGIS × puissance kWc du devis
  pour la production, factures RÉELLES du lead (série M10 déjà servie) pour la
  consommation ;
* rien n'est servi quand la donnée manque — la clé est ABSENTE et la page garde
  son affichage actuel (décision fondateur Q6 : on omet, on n'approxime pas).

Ce module NE TOUCHE À AUCUN CALCUL D'ARGENT (règle #4) : il lit la sortie du
moteur de devis, il ne la modifie pas.

CJ2b (21/08/2026) — LA FORME DE BASE DE CONSOMMATION DEVIENT SERVEUR. Jusqu'ici
seul le NIVEAU réel (``kwh_jour``) était servi ; la forme 24 h restait une
copie tenue à la main côté page (``dayProfiles.OCCUPANCY_SHAPES``). Chaque
saison de ``consommation`` porte désormais AUSSI ``forme`` — la silhouette
d'occupation SERVEUR (:func:`silhouette_occupation`, section CJ2a plus bas), et
le bloc porte ``consommation_forme_source`` qui nomme l'occupation servie
(``silhouette_occupation:presence_jour`` etc.). C'est la forme DE BASE
UNIQUEMENT : les couches équipements (piscine/clim/VE, voir :func:`_equipements`
ci-dessous) restent composées CÔTÉ PAGE par-dessus cette forme
(``proposalCurve.ts``) — les recomposer ici les compterait deux fois.

L4 (21/08/2026) — ÉQUIPEMENTS DU LEAD (script d'appel commercial : piscine,
véhicule électrique, climatisation, chauffe-eau). Le serveur reste dans le
même rôle : il ne dessine toujours AUCUNE forme de consommation, il sert la
SPÉCIFICATION sourcée de chaque couche (fenêtre d'heures + grandeur réelle),
que la page applique à la silhouette qu'elle a déjà choisie
(``apps/web/src/lib/proposalCurve.ts``). Voir :func:`_equipements` pour la
provenance de chaque nombre — RÈGLE « zéro chiffre inventé » (mémo
``2026-08-21-memo-estimation-consommation.md``, étage 2) : un équipement sans
grandeur réelle saisie NE PRODUIT AUCUNE couche (omission > invention).
"""
from __future__ import annotations

import logging
import math

from apps.parametres.pvgis_profils import (
    MOIS_PAR_SAISON,
    SAISONS,
    decalage_maroc_h,
    moyenne_journaliere_saison,
    productible_mensuel,
    profil_production_journalier,
    vers_heure_locale,
)

logger = logging.getLogger(__name__)


def note_horaire(quand=None):
    """Note d'affichage servie TELLE QUELLE à la page (et imprimée au devis).

    DÉRIVÉE de la base de fuseaux, jamais figée : c'était une constante qui
    annonçait « UTC+1, sauf pendant le Ramadan où le pays repasse à UTC+0 », et
    cette phrase est devenue fausse du jour au lendemain le 20/09/2026 — décret
    n° 2.26.530 relatif à l'heure légale (Bulletin officiel n° 7521 du
    29/06/2026), qui abroge le décret 2.18.855 de 2018 : le Maroc est désormais
    à l'heure GMT toute l'année, sans AUCUNE bascule, saisonnière ou de
    Ramadan. Un chiffre servi au client ne peut pas dépendre d'une phrase
    recopiée : il sort du même ``decalage_maroc_h`` que les courbes elles-mêmes.
    """
    decalage = decalage_maroc_h(quand)
    if decalage == 0:
        return ("Heures en heure civile marocaine — l'heure GMT (UTC+0), sans "
                "changement d'heure saisonnier.")
    return 'Heures en heure civile marocaine (UTC%+d).' % decalage


# Occupation du logement en journée — vocabulaire servi à la page.
OCCUPATION_PRESENCE = 'presence_jour'
OCCUPATION_ABSENCE = 'absence_jour'
# L4 (extension fondateur, 21/08/2026) — troisième silhouette, jusqu'ici un
# choix VISITEUR côté page uniquement (dayProfiles.OCCUPANCY_SHAPES). Le
# lead.occupation_jour ('partiel') est le premier chemin qui la SERT depuis
# le serveur — la page la reconnaît déjà (``occupancyFromFlag``).
OCCUPATION_PARTIELLE = 'presence_partielle'

# Lead.occupation_jour (present/absent/partiel) → drapeau d'occupation servi.
_OCCUPATION_JOUR_VERS_DRAPEAU = {
    'present': OCCUPATION_PRESENCE,
    'absent': OCCUPATION_ABSENCE,
    'partiel': OCCUPATION_PARTIELLE,
}

# QJR10 / décision fondateur D4 (29/08/2026) — le défaut RÉSIDENTIEL, un seul
# couple (drapeau, source) pour tous les chemins qui n'ont pas la réponse du
# client. C'est l'observation de terrain du fondateur (clientèle majoritairement
# présente en journée), pas une statistique : la source le DIT, pour que la page
# puisse l'étiqueter honnêtement.
DEFAUT_RESIDENTIEL = (OCCUPATION_PRESENCE, 'defaut_residentiel_fondateur')

#: Source d'occupation du défaut NON résidentiel (sans profil d'activité).
#: Depuis le 23/10/2026 ce défaut est aussi la PRÉSENCE en journée (décision
#: fondateur, lead 1635) ; seul le libellé de source distingue les deux défauts.
SOURCE_DEFAUT_NON_RESIDENTIEL = 'defaut_non_residentiel'

# ── CAD172 — occupation non posée : présence SUPPOSÉE, et on le DIT ─────────
# Décision fondateur du 21/09/2026 : quand ``occupation_jour`` n'a pas été
# posée, on GARDE le défaut (présence en journée en résidentiel — l'écart
# présence/absence mesuré par l'audit du 21/09/2026 pèse lourd sur
# l'économie annoncée) ET la proposition porte le bandeau « profil supposé, à
# confirmer ». Écartés : bloquer le devis (trop dur au premier échange) et un
# profil partiel (invérifiable). Le bandeau disparaît dès que la question a
# une réponse ; c'est le MÊME drapeau qui fait remonter la question en tête
# du panneau d'appel (``apps/crm/panneau_appel.py``, CAD152).
#: Les sources qui ne sont PAS une réponse du client : un défaut appliqué.
SOURCES_OCCUPATION_SUPPOSEE = frozenset({
    DEFAUT_RESIDENTIEL[1], SOURCE_DEFAUT_NON_RESIDENTIEL,
})
#: Texte du bandeau — mot pour mot la décision fondateur (Q5).
BANDEAU_PROFIL_SUPPOSE = 'Profil supposé, à confirmer'


def profil_suppose(occupation_source):
    """Le profil de journée servi est-il SUPPOSÉ (un défaut, pas une réponse) ?

    Vrai pour les deux défauts (résidentiel, non résidentiel sans profil
    d'activité) ; faux pour une réponse du lead (``lead_occupation_jour:*``),
    un profil d'activité déclaré (``lead_profil_activite:*``) ou une variante
    DEMANDÉE (``variante_demandee:*``, L-PCMP)."""
    return occupation_source in SOURCES_OCCUPATION_SUPPOSEE


def profil_suppose_du_lead(lead):
    """CAD172 — le même drapeau, sur un LEAD seul (panneau d'appel) : même
    traducteur que :func:`occupation_du_lead`, jamais une seconde règle."""
    return profil_suppose(occupation_du_lead(lead)[1])


def _nombre(valeur):
    """Flottant strictement positif, ou ``None``."""
    try:
        val = float(valeur)
    except (TypeError, ValueError):
        return None
    return val if val > 0 else None


def _localisation(devis):
    """(ville, lat, lon) du chantier — via le sélecteur CRM, jamais ses modèles."""
    try:
        from apps.crm.selectors import site_location_for_devis
        loc = site_location_for_devis(devis) or {}
    except Exception:  # noqa: BLE001 — un lead absent/illisible n'arrête rien (D-ENF22-BLE001)
        logger.warning("courbes_journalieres._localisation : erreur ignorée (mode dégradé)", exc_info=True)
        return None, None, None
    return loc.get('site_ville'), loc.get('gps_lat'), loc.get('gps_lng')


def _equipements_lead(devis):
    """Équipements du lead d'un devis — via le sélecteur CRM, jamais ses
    modèles. ``{}`` best-effort quand le lead/sélecteur est indisponible."""
    try:
        from apps.crm.selectors import equipements_pour_devis
        return equipements_pour_devis(devis) or {}
    except Exception:  # noqa: BLE001 — un lead absent/illisible n'arrête rien (D-ENF22-BLE001)
        logger.warning("courbes_journalieres._equipements_lead : erreur ignorée (mode dégradé)", exc_info=True)
        return {}


def _occupation_jour_lead(devis):
    """Présence en journée déclarée au téléphone (``crm.Lead.occupation_jour``),
    ou ``None`` — via le sélecteur CRM, jamais ``crm.models``."""
    try:
        from apps.crm.selectors import occupation_jour_pour_devis
        return occupation_jour_pour_devis(devis)
    except Exception:  # noqa: BLE001 — un lead absent/illisible n'arrête rien (D-ENF22-BLE001)
        logger.warning("courbes_journalieres._occupation_jour_lead : erreur ignorée (mode dégradé)", exc_info=True)
        return None


def _options_reelles(data, batterie_kwh):
    """Variantes batterie que le devis porte VRAIMENT : ``['sans']``, ``['avec']``
    ou ``['sans', 'avec']`` (liste vide quand aucune option n'est valide).

    On lit les drapeaux DÉJÀ calculés par le moteur (``sans_ok``/``avec_ok``/
    ``deux_options``) — la page n'a plus à deviner à partir des totaux.
    """
    sans_ok = bool(data.get('sans_ok'))
    avec_ok = bool(data.get('avec_ok'))
    if bool(data.get('deux_options')) and sans_ok and avec_ok:
        return ['sans', 'avec']
    if avec_ok and not sans_ok:
        return ['avec']
    if sans_ok and not avec_ok:
        return ['sans']
    if sans_ok and avec_ok:
        # Mono-option déclarée alors que les deux paniers restent valides
        # (cas « hybride sans batterie ») : la présence RÉELLE de stockage
        # tranche, jamais le libellé du scénario.
        return ['avec'] if batterie_kwh else ['sans']
    return []


def occupation_depuis_reponse(reponse, defaut=None):
    """QJR10 — LE traducteur unique de ``crm.Lead.occupation_jour``.

    ``reponse`` est la valeur BRUTE du script d'appel (``present`` / ``absent``
    / ``partiel``). Rend ``(drapeau, source)`` quand la question a une réponse
    lisible, sinon ``defaut`` tel quel (``None`` par défaut : « pas de
    réponse », à l'appelant de dire ce qu'il en fait).

    Avant QJR10 cette traduction existait DEUX fois — ici et dans un dict
    ``drapeaux`` local de ``services._panneaux_dimensionnement_horaire``, dont
    le silence retombait sur la silhouette de repli PARTIELLE alors que l'écran
    retombait sur le défaut fondateur PRÉSENCE : le même lead était dimensionné
    sur deux formes de journée différentes selon le chemin emprunté.
    """
    if reponse in _OCCUPATION_JOUR_VERS_DRAPEAU:
        return (_OCCUPATION_JOUR_VERS_DRAPEAU[reponse],
                'lead_occupation_jour:%s' % reponse)
    return defaut


def occupation_du_lead(lead):
    """QJR10 — ``(drapeau, source)`` d'occupation lisible sur un LEAD SEUL.

    Façade des chemins qui n'ont pas encore de devis persisté (devis
    automatique, tunnel) : réponse RÉELLE du lead d'abord, sinon le défaut
    fondateur résidentiel :data:`DEFAUT_RESIDENTIEL` — **décision fondateur D4
    du 29/08/2026 : PRÉSENCE partout**, le repli PARTIELLE de l'ancien chemin
    auto disparaît. Ces chemins sont résidentiels par construction
    (``services.build_devis_auto`` refuse tout autre marché), le défaut
    résidentiel est donc le bon.
    """
    return occupation_depuis_reponse(
        getattr(lead, 'occupation_jour', None), DEFAUT_RESIDENTIEL)


def _occupation(devis, data):
    """(drapeau, source) — le client est-il chez lui en journée ?

    L4 (extension fondateur, 21/08/2026) — ``crm.Lead.occupation_jour`` (script
    d'appel : « Y a-t-il quelqu'un à la maison en journée ? ») PRIME sur tout
    le reste quand le commercial l'a posée : c'est un signal RÉEL de CE client,
    pas un défaut. Absent/pas encore posée ⇒ le comportement HISTORIQUE
    ci-dessous, byte-identique.

    DÉCISION TERRAIN DU FONDATEUR (21/08/2026) : la clientèle résidentielle
    réelle de la société est majoritairement RETRAITÉE et présente dans sa villa
    en journée. La courbe de consommation « standard » à double pic (départ au
    travail / retour le soir) ne lui ressemble pas. Le défaut résidentiel est
    donc ``presence_jour``. C'est une OBSERVATION DE TERRAIN du fondateur, PAS
    une statistique nationale — la source servie le dit explicitement pour que
    la page puisse l'étiqueter honnêtement.

    Avant L4, aucun champ « présence en journée » n'existait sur ``crm.Lead``
    (``ownership`` = statut d'occupation juridique, ``occupation_pct`` = taux
    d'occupation hôtelier — ni l'un ni l'autre ne dit qui est là le jour). Le
    seul signal alors câblé était le profil d'activité PRO du webhook web
    (``web_questionnaire.activity_profile`` ∈ day / day_evening / continuous),
    qui décrit un site actif EN JOURNÉE : toujours utilisé pour les modes non
    résidentiels quand le lead le porte ET qu'``occupation_jour`` est absent.
    Sinon, hors résidentiel, le défaut est AUSSI la présence depuis le
    23/10/2026 (décision fondateur, lead 1635) — voir le dernier ``return``.
    """
    # QJR10 — MÊME traducteur que le chemin lead seul (aucun dict local).
    reponse = occupation_depuis_reponse(_occupation_jour_lead(devis))
    if reponse is not None:
        return reponse

    mode = str(data.get('mode_installation') or '').strip().lower()
    if mode == 'residentiel':
        return DEFAUT_RESIDENTIEL

    try:
        from apps.crm.selectors import profil_activite_pour_devis
        profil = profil_activite_pour_devis(devis)
    except Exception:  # noqa: BLE001 — signal absent → on retombe sur le défaut (D-ENF22-BLE001)
        logger.warning("courbes_journalieres._occupation : erreur ignorée (mode dégradé)", exc_info=True)
        profil = None
    if profil in ('day', 'day_evening', 'continuous'):
        return OCCUPATION_PRESENCE, 'lead_profil_activite:%s' % profil
    # Décision fondateur du 23/10/2026 (lead 1635) : « always presume that you
    # are present during the day ». Le dernier repli est la PRÉSENCE, quel que
    # soit le mode — le défaut historique ``absence_jour`` hors résidentiel a
    # fait recommander 8 panneaux (5,68 kWc) au lieu de 24 (17,04 kWc) dès
    # qu'un appelant oubliait ``mode_installation``. La source reste
    # ``defaut_non_residentiel`` : un défaut appliqué, pas une réponse du
    # client (bandeau CAD172 « profil supposé » inchangé).
    return OCCUPATION_PRESENCE, SOURCE_DEFAUT_NON_RESIDENTIEL


def production_par_saison(kwc, mensuel, ville, lat, lon, facteur=1.0, angle_deg=None):
    """Bloc production par saison, ou ``{}`` si rien n'est servable.

    Chaque saison porte ``forme`` (24 parts, HEURE CIVILE MAROCAINE — le
    décalage vient de ``pvgis_profils.decalage_maroc_h``, somme 1,0),
    ``kwh_jour`` (énergie réelle du jour moyen de la saison) et ``pic_kw``
    (PUISSANCE moyenne de l'heure de pointe = ``kwh_jour × max(forme)``, jamais
    des kWh) + ``source``.

    QJR611 — UNIQUE boucle « production par saison » du dépôt :
    ``etude_horaire.production_journaliere_par_saison`` (page client,
    production par option) y DÉLÈGUE au lieu d'en tenir une copie.
    ``facteur`` : pertes appliquées au productible PVGIS (C-RHOR-004,
    ``horaire.ombrage.facteur_production_saison``) ; 1,0 = chiffre d'origine.
    ``angle_deg`` : le plan supposé des formes (fondateur 03/12/2026 : 20°, 30°
    pour un devis envoyé avant la coupure) ; ``None`` ⇒ le plan en cours.
    """
    if kwc is None or not mensuel:
        # Sans puissance kWc connue (M2) ou sans productible, on ne peut donner
        # NI niveau NI pic : on omet plutôt que d'afficher une forme sans échelle.
        return {}
    valeurs, source_mensuel = mensuel
    out = {}
    for saison in SAISONS:
        resolu = profil_production_journalier(
            saison=saison, lat=lat, lon=lon, ville=ville, angle_deg=angle_deg)
        if not resolu:
            continue
        forme_utc, source_forme = resolu
        forme = vers_heure_locale(forme_utc)
        if not forme:
            continue
        kwh_kwc_jour = moyenne_journaliere_saison(valeurs, saison)
        if kwh_kwc_jour is None:
            continue
        kwh_jour = kwh_kwc_jour * kwc * facteur
        out[saison] = {
            'forme': forme,
            'kwh_jour': round(kwh_jour, 1),
            # PUISSANCE (kW) — moyenne sur l'heure de pointe, pas la puissance
            # instantanée, et surtout PAS des kWh (l'ancien libellé « pic ≈
            # 14,3 kWh » de la page confondait les deux).
            'pic_kw': round(kwh_jour * max(forme), 2),
            'source': source_forme,
            'source_productible': source_mensuel,
        }
    return out


def _consommation(monthly_consumption, equipements=None):
    """Bloc consommation par saison (niveau RÉEL uniquement), ou ``{}``.

    ``monthly_consumption`` = la série M10 déjà servie (12 kWh/mois RÉELS — la
    série canonique du bloc horaire persisté est lue d'abord, les factures du
    lead en repli : voir ``public_views._monthly_consumption_etude`` ; ``[]``
    quand elle serait une estimation). On n'en tire QUE la moyenne journalière
    par saison : la forme 24 h reste côté page.

    L4 — quand une couche ``ve`` (véhicule électrique) est active, son
    ``kwh_jour`` (charge FUTURE, absente des factures passées — voir
    :func:`_equipements`) est AJOUTÉ au niveau de chaque saison : c'est
    l'unique couche qui change le total, les autres (piscine/clim)
    REDISTRIBUENT une consommation déjà comptée dans la facture.
    """
    if not monthly_consumption or len(monthly_consumption) != 12:
        return {}
    ve = (equipements or {}).get('ve')
    out = {}
    for saison in SAISONS:
        moyenne = moyenne_journaliere_saison(monthly_consumption, saison)
        if moyenne is None:
            continue
        niveau = moyenne + ve['kwh_jour'] if ve else moyenne
        out[saison] = {'kwh_jour': round(niveau, 1)}
    return out


# ── L4 (21/08/2026) — Équipements du lead : couches de la courbe de conso ────
# Réponses posées au TÉLÉPHONE (crm.Lead, script d'appel), composées ici.
#
# RÈGLE DURE « zéro chiffre inventé » (CLAUDE.md + mémo
# 2026-08-21-memo-estimation-consommation.md, section étage 2) : chaque
# nombre ci-dessous est SOIT une grandeur RÉELLE saisie par le commercial
# (puissance de pompe, nombre de pièces climatisées, km/semaine du véhicule
# électrique), SOIT une conversion/fenêtre SOURCÉE citée en commentaire.
# Aucun défaut de GRANDEUR n'est inventé : sans la valeur réelle, la couche
# correspondante est simplement ABSENTE (omission plutôt qu'invention).
#
# Piscine et climatisation REDISTRIBUENT : l'équipement existe déjà et sa
# consommation est déjà dans les factures du lead (``monthly_consumption``),
# seule la FORME change — jamais ``kwh_jour``. Le véhicule électrique est
# l'EXCEPTION que le mémo indique explicitement : une charge FUTURE, absente
# des factures passées, donc AJOUTÉE au niveau (voir :func:`_consommation`).
#
# Le chauffe-eau électrique (``equip_chauffe_eau_electrique``) n'a NI fenêtre
# horaire NI puissance sourcées dans le mémo (il ne cite qu'un ordre de
# grandeur kWh/personne/an, et le nombre de personnes du foyer n'est pas un
# champ collecté) : ce champ booléen existe sur le lead pour le script
# d'appel et le chatter, mais ne produit ICI aucune couche — omission
# délibérée, jamais une magnitude inventée.
#
# L-BACK (24/08/2026) — DEUX PAIRES DE GRANDEURS RÉELLES COMPLÉMENTAIRES,
# distinctes des booléens ci-dessus : puissance chauffe-eau (kW) + créneau,
# puissance chargeur VE (kW) + créneau, puissance clim déclarée (kW), heures
# de filtration piscine/jour (``crm.Lead`` L-BACK). Une couche ne se compose
# que si TOUTE la paire nécessaire est renseignée — jamais une moitié.
# CHAUFFE_EAU_CRENEAUX/VE_CRENEAUX (ci-dessous) NE SONT PAS des puissances
# sourcées : ce sont des fenêtres horaires CONVENTIONNELLES qui donnent un
# sens concret aux mots du script d'appel.

# Source : mémo étage 2 — « piscine (règle T°eau÷2 → 13-14 h/j été,
# bloc 10-18 h) ». La DURÉE totale citée (13-14 h/j) est incompatible avec la
# fenêtre citée dans la MÊME phrase (10h-18h = 8 h) : seule la fenêtre,
# univoque, est retenue ici — la durée n'est PAS appliquée (voir le rapport
# de la mission L4 pour cette réserve).
PISCINE_HEURES = tuple(range(10, 18))  # 10h-18h (borne haute exclue), 8 h
PISCINE_SAISONS = ('ete',)  # usage piscine = saison estivale (mémo)

# Source : mémo étage 2 — « clim (12000 BTU ≈ 1,4 kWh/h non-inverter, défaut
# 8h/j, bloc 13-21h...) ». 13h-21h (borne haute exclue) = exactement 8 h,
# cohérent avec le « défaut 8h/j » du même mémo.
CLIM_HEURES = tuple(range(13, 21))  # 13h-21h (borne haute exclue), 8 h
CLIM_KWH_PAR_UNITE_H = 1.4  # kWh/h par unité 12000 BTU non-inverter (mémo)
CLIM_SAISONS = ('ete',)  # même fenêtre saisonnière que le boost été existant

# Source : mémo étage 2 — « VE (19,8 kWh/100 km ADEME × km/sem — PAS de
# défaut km, saisie obligatoire, charge bloc 21h-6h hors pointe ONEE) ».
# Fenêtre 21h-6h = 9 h ; pas de restriction saisonnière (la recharge n'est
# pas un usage saisonnier au sens du mémo).
VE_HEURES = (21, 22, 23, 0, 1, 2, 3, 4, 5)
VE_KWH_PAR_100KM = 19.8  # ADEME, cité par le mémo

# ── L-BACK (24/08/2026) — créneaux de la paire kW/créneau chauffe-eau et VE.
# Ces fenêtres NE SONT PAS des puissances/conversions mesurées (rien à
# « sourcer » comme VE_KWH_PAR_100KM/CLIM_KWH_PAR_UNITE_H) : ce sont des
# DÉCOUPAGES horaires conventionnels et non-chevauchants qui donnent un sens
# concret aux quatre mots du script d'appel (matin/soir/nuit/journée). La
# puissance réelle, elle, vient TOUJOURS de la grandeur saisie par le
# commercial (``equip_chauffe_eau_kw``/``equip_ve_chargeur_kw``) — jamais
# inventée.
CHAUFFE_EAU_CRENEAUX = {
    'matin': tuple(range(6, 9)),          # 6h-9h (borne haute exclue), 3 h
    'soir': tuple(range(18, 21)),         # 18h-21h (borne haute exclue), 3 h
    'nuit': (23, 0, 1, 2, 3, 4, 5),       # 23h-6h, 7 h
    'journee': tuple(range(9, 18)),       # 9h-18h (borne haute exclue), 9 h
}

VE_CRENEAUX = {
    # Même fenêtre que le défaut heures-creuses ONEE ci-dessus — le créneau
    # « nuit » du script d'appel EST ce défaut, nommé explicitement.
    'nuit': VE_HEURES,
    'jour': tuple(range(9, 18)),          # 9h-18h — ex. recharge sur PV
    'soir': tuple(range(18, 21)),         # 18h-21h
}

# ── L-BACK2 (24/08/2026) — créneaux clim/piscine. Comme CHAUFFE_EAU_CRENEAUX/
# VE_CRENEAUX ci-dessus, ce ne sont PAS des puissances/conversions mesurées :
# des découpages horaires conventionnels donnant un sens concret aux mots du
# script d'appel. Contrairement à ces deux paires, un créneau clim/piscine
# ENRICHIT une couche déjà active (via equip_clim_kw/clim_pieces ou
# equip_piscine_pompe_kw) — il ne compose jamais de couche à lui seul.
CLIM_CRENEAUX = {
    'matin': tuple(range(8, 13)),         # 8h-13h (borne haute exclue), 5 h
    'apres_midi': tuple(range(13, 21)),   # 13h-21h — identique au défaut
    'soir': tuple(range(18, 23)),         # 18h-23h (borne haute exclue), 5 h
    'journee': tuple(range(8, 23)),       # 8h-23h (borne haute exclue), 15 h
}

# Heures de DÉPART par créneau piscine — la LONGUEUR de la fenêtre reste
# pilotée par equip_piscine_heures_jour (ou le défaut 8h, PISCINE_HEURES) ;
# le créneau ne déplace que le départ, jamais la durée.
#: QJR15 (29/08/2026) — LES COUCHES DE REDISTRIBUTION, UNE SEULE LISTE.
#: Ces couches décrivent une consommation DÉJÀ contenue dans la facture : elles
#: déforment la journée sans en changer le total. Elles doivent être les MÊMES
#: partout — dans le composeur de forme (:func:`forme_consommation_detaillee`)
#: et dans la décomposition mensuelle publiée
#: (``etude_horaire.estimation_conso_mensuelle``). Avant QJR15 le chauffe-eau
#: était publié comme un ajout mensuel en kWh mais IGNORÉ par le composeur : la
#: répartition montrée au client et la forme sur laquelle ses économies étaient
#: calculées décrivaient deux clients différents.
COUCHES_REDISTRIBUTION = ('piscine', 'clim', 'chauffe_eau')

PISCINE_CRENEAUX_DEPART = {
    'matin': 6,
    'apres_midi': 12,
    'soir': 16,
    'journee': PISCINE_HEURES[0],  # 10h — identique au défaut
}


def _nombre_positif(valeur):
    try:
        val = float(valeur)
    except (TypeError, ValueError):
        return None
    return val if val > 0 else None


def _entier_positif(valeur):
    try:
        val = int(valeur)
    except (TypeError, ValueError):
        return None
    return val if val > 0 else None


# ── CAD173 (Q12) ── LES DEUX « ÉTÉS » DU MOTEUR N'EN FONT PLUS QU'UN.
#
# Les couches piscine et clim portent ``saisons: ['ete']``, et « été » au sens
# PVGIS vaut juin-juillet-août. Mais la FACTURE d'été du même moteur court de
# mai à octobre (``etude_horaire.MOIS_ETE_FACTURE``, aligné sur la série
# mensuelle de la page publique) : le même client avait donc deux étés, l'un
# pour son argent, l'autre pour sa piscine. Décision fondateur du 21/09/2026
# (Q12) : la clim et la piscine redistribuent de MAI À OCTOBRE, le découpage
# de la facture. Aucun mois n'est choisi ici — il est REPRIS de celui qui
# existait déjà.
#: Mois (1-12) où les couches de redistribution saisonnières sont actives.
MOIS_REDISTRIBUTION_ETE = (5, 6, 7, 8, 9, 10)

#: En dessous de ce facteur, la journée ne peut pas porter les bosses
#: déclarées telles quelles : la renormalisation les RABOTE. Le seuil n'est
#: pas un réglage métier — c'est la tolérance numérique qui distingue « pas de
#: plafonnement » d'un arrondi.
_TOLERANCE_FACTEUR = 1e-9


def couche_saisonniere_active(couche, *, saison=None, mois=None):
    """Cette couche de redistribution est-elle active à ce moment ?

    ``mois`` (1-12) PRIME quand il est fourni : une couche déclarée
    saisonnière suit alors ``MOIS_REDISTRIBUTION_ETE`` (mai→octobre, CAD173).
    Sans mois, on retombe sur le grain PVGIS d'avant (``saisons``) — c'est ce
    qui garde le comportement inchangé pour les appelants qui ne connaissent
    que la saison."""
    saisons = (couche or {}).get('saisons')
    if not saisons:
        return True
    if mois is not None:
        return mois in MOIS_REDISTRIBUTION_ETE
    return saison is None or saison in saisons


# ── CAD169 ── L'ÉTIQUETTE DE LA VOITURE SEULEMENT PRÉVUE.
#
# Décision fondateur du 21/09/2026 : une voiture pas encore achetée reste
# COMPTÉE des deux côtés du chiffre, et le devis comme la proposition portent
# cette étiquette. Un seul texte, ici : tout rendu qui affiche la couche
# véhicule électrique le lit à cette source, jamais une variante recopiée.
#: Valeur de ``crm.Lead.equip_ve_statut`` qui déclenche l'étiquette.
VE_STATUT_PREVU = 'prevu'
VE_STATUT_POSSEDE = 'possede'
ETIQUETTE_VE_PREVU = 'avec votre future voiture'


def etiquette_ve(couches):
    """L'étiquette à AFFICHER pour la couche véhicule, ou ``None``.

    ``couches`` = la sortie de :func:`composer_equipements`. Renvoie le texte
    UNIQUEMENT quand la voiture est déclarée « seulement prévue » ; une
    voiture possédée, une absence de couche ou un statut jamais renseigné ne
    produisent AUCUNE étiquette (on n'étiquette pas un chiffre qui ne le
    demande pas)."""
    couche = (couches or {}).get('ve') or {}
    return couche.get('etiquette') or None


# ── CAD165 (2) ── LE CRÉNEAU « JOUR » SE CALE SUR LE MILIEU DE LA JOURNÉE.
#
# Quand le chargeur est connu, la recharge n'occupe qu'une PARTIE du créneau
# déclaré. Elle était placée sur les PREMIÈRES heures de ce créneau : pour le
# créneau « jour » (9h-18h), cela mettait la recharge à 9h du matin, c'est-à-
# dire AVANT le gros de la production d'un champ plein sud — exactement à côté
# de ce que le client cherchait en répondant « je recharge le jour ».
#
# Le recentrage est GÉOMÉTRIQUE, et c'est délibéré : ce module ne voit pas la
# série de production (elle est calculée ailleurs), il ne peut donc pas lire
# une heure de pic. Il place la recharge au MILIEU du créneau déclaré — même
# nature de convention que les fenêtres de ``VE_CRENEAUX`` elles-mêmes, qui
# sont documentées comme des découpages conventionnels et non des mesures.
# Aucune heure n'est inventée : la fenêtre reste à l'intérieur du créneau que
# le client a déclaré. Les créneaux « nuit » et « soir » gardent leurs
# premières heures — il n'y a pas de soleil à viser.
VE_CRENEAUX_RECENTRES = ('jour',)


def _fenetre_recharge(fenetre, n, creneau):
    """Les ``n`` heures de recharge retenues dans le créneau déclaré."""
    if creneau in VE_CRENEAUX_RECENTRES:
        debut = max(0, (len(fenetre) - n) // 2)
        return fenetre[debut:debut + n]
    return fenetre[:n]


def _equipements(lead_equip, *, ve_possede_dans_facture=True):
    """Couches d'équipement composables, ou ``{}`` si aucune n'est utilisable.

    ``ve_possede_dans_facture`` — D-RES-2710-2 (niveau de règles 3) : une
    voiture DÉJÀ possédée (``ve_statut = possede``) recharge déjà sur la
    facture, sa couche n'est donc PAS ajoutée ; ``False`` = règle du 21/09
    (devis aux règles d'avant).

    ``lead_equip`` = le dict de ``apps.crm.selectors.equipements_pour_devis``
    (lecture cross-app, jamais ``apps.crm.models`` importé ici). Une couche
    n'apparaît QUE si son booléen est vrai ET sa grandeur réelle est
    renseignée — sinon absente (omission, jamais un défaut inventé).
    """
    if not lead_equip:
        return {}
    out = {}

    if lead_equip.get('piscine') is True:
        kw = _nombre_positif(lead_equip.get('piscine_pompe_kw'))
        if kw is not None:
            # L-BACK — heures/jour réelles, quand connues, remplacent la
            # durée par défaut du mémo (8h). L-BACK2 — le créneau réel,
            # quand connu, remplace l'heure de DÉPART par défaut (10h) ; les
            # deux sont indépendants et se composent librement.
            heures_jour = _nombre_positif(lead_equip.get('piscine_heures_jour'))
            creneau_piscine = lead_equip.get('piscine_creneau')
            depart = PISCINE_CRENEAUX_DEPART.get(creneau_piscine)
            if heures_jour is not None or depart is not None:
                n = (max(1, min(24, round(heures_jour)))
                     if heures_jour is not None else len(PISCINE_HEURES))
                start = depart if depart is not None else PISCINE_HEURES[0]
                heures = [(start + i) % 24 for i in range(n)]
                parts = []
                if heures_jour is not None:
                    parts.append('equip_piscine_heures_jour')
                if depart is not None:
                    parts.append('equip_piscine_creneau')
                source = 'lead:' + '+'.join(parts)
            else:
                heures = list(PISCINE_HEURES)
                source = 'memo_2026-08-21_etage2:piscine_bloc_10_18h'
            out['piscine'] = {
                'kw': round(kw, 2),
                'heures': heures,
                'saisons': list(PISCINE_SAISONS),
                'mode': 'redistribution',
                'source': source,
            }

    if lead_equip.get('clim') is True:
        pieces = _entier_positif(lead_equip.get('clim_pieces'))
        # L-BACK — puissance RÉELLE déclarée, quand connue, remplace
        # l'estimation par pièce × constante non-inverter.
        clim_kw_declare = _nombre_positif(lead_equip.get('clim_kw'))
        if clim_kw_declare is not None:
            kw, source = clim_kw_declare, 'lead:equip_clim_kw'
        elif pieces is not None:
            kw = pieces * CLIM_KWH_PAR_UNITE_H
            source = 'memo_2026-08-21_etage2:clim_12000btu_1p4kwh_h'
        else:
            kw = None
        if kw is not None:
            # L-BACK2 — créneau réel, quand connu, remplace la fenêtre par
            # défaut (13h-21h) SANS toucher la puissance retenue ci-dessus.
            creneau_clim = lead_equip.get('clim_creneau')
            fenetre_clim = CLIM_CRENEAUX.get(creneau_clim)
            if fenetre_clim:
                heures = list(fenetre_clim)
                source += '+lead:equip_clim_creneau'
            else:
                heures = list(CLIM_HEURES)
            out['clim'] = {
                'kw': round(kw, 2),
                'heures': heures,
                'saisons': list(CLIM_SAISONS),
                'mode': 'redistribution',
                'source': source,
            }

    if lead_equip.get('voiture_electrique') is True:
        km_semaine = _nombre_positif(lead_equip.get('ve_km_semaine'))
        if km_semaine is not None:
            kwh_jour = km_semaine * VE_KWH_PAR_100KM / 100.0 / 7.0
            heures = list(VE_HEURES)
            source = 'memo_2026-08-21_etage2:ve_ademe_19_8kwh_100km'
            # L-BACK — chargeur réel + créneau réel, quand les deux sont
            # connus : la fenêtre de recharge se resserre au nombre d'heures
            # RÉELLEMENT nécessaires à CETTE puissance (plutôt que la
            # fenêtre heures-creuses par défaut de 9h) — jamais plus large
            # que le créneau choisi.
            chargeur_kw = _nombre_positif(lead_equip.get('ve_chargeur_kw'))
            creneau = lead_equip.get('ve_creneau')
            fenetre = VE_CRENEAUX.get(creneau)
            if fenetre and chargeur_kw is None:
                # ── CAD165 (1) / CAD171 ── LE CRÉNEAU DÉCLARÉ NE PEUT PLUS
                # ÊTRE IGNORÉ. Avant, la fenêtre n'était resserrée que
                # ``if chargeur_kw is not None`` : un client qui répondait
                # « je recharge le jour » gardait la fenêtre 21h-6h et son
                # chiffre ne bougeait PAS d'un kWh — sa réponse ne servait à
                # rien. Sans la puissance du chargeur, on ne sait pas combien
                # d'heures la recharge dure : on l'ÉTALE donc sur TOUT le
                # créneau déclaré (décision fondateur du 21/09/2026), ce qui
                # n'invente aucune durée et respecte enfin la réponse.
                heures = list(fenetre)
                source += '+lead:equip_ve_creneau'
            elif chargeur_kw is not None and fenetre:
                duree_h = kwh_jour / chargeur_kw
                n = max(1, min(len(fenetre), math.ceil(duree_h - 1e-9)))
                heures = list(_fenetre_recharge(fenetre, n, creneau))
                source += '+lead:equip_ve_chargeur_kw+creneau'
            out['ve'] = {
                'kwh_jour': round(kwh_jour, 2),
                'heures': heures,
                'saisons': None,  # toutes saisons — charge non saisonnière
                'mode': 'addition',
                'source': source,
            }
            # ── CAD169 ── « AVEC VOTRE FUTURE VOITURE ». Le script d'appel
            # demande « avez-vous OU prévoyez-vous » : une voiture pas encore
            # achetée gonflait donc l'autoconsommation et l'économie promise
            # SANS que le client le sache. Décision fondateur du 21/09/2026 :
            # elle reste comptée des deux côtés — et le devis comme la
            # proposition portent l'étiquette. L'étiquette est OBLIGATOIRE dès
            # que le statut vaut « prévu » : sans elle, le chiffre ment.
            # Les deux clés n'apparaissent QUE si le statut a été renseigné :
            # une fiche qui n'a jamais répondu garde une couche byte-identique
            # à celle d'avant.
            statut = lead_equip.get('ve_statut')
            if statut:
                out['ve']['statut'] = statut
                if statut == VE_STATUT_PREVU:
                    out['ve']['etiquette'] = ETIQUETTE_VE_PREVU
            # D-RES-2710-2 — déjà possédée : ses kWh sont DANS la facture
            # (ni courbe, ni estimation publique, ni plancher de stockage).
            if statut == VE_STATUT_POSSEDE and ve_possede_dans_facture:
                del out['ve']

    # chauffe_eau_electrique (booléen informatif) reste sans couche — voir le
    # commentaire d'en-tête. L-BACK ajoute une paire DISTINCTE
    # (``chauffe_eau_kw``/``chauffe_eau_creneau``) qui, elle, EN produit une
    # quand les DEUX sont renseignées : puissance réelle sur son créneau,
    # jamais un chiffre inventé pour l'une sans l'autre.
    #
    # ── CAD165 (3) ── UN « NON » DOIT EMPÊCHER LA COUCHE. La paire se
    # composait SANS jamais regarder le booléen, contrairement aux trois
    # couches ci-dessus : un client qui avait répondu « non, mon chauffe-eau
    # n'est pas électrique » voyait quand même sa couche chauffe-eau entrer
    # dans le chiffre. Le gate est donc ``is not False`` et pas ``is True`` :
    # ``None`` veut dire « la question n'a jamais été posée » (règle de tout
    # le bloc L4 : vide ≠ Non), et un lead jamais interrogé garde exactement
    # le chiffre qu'il avait — seul le « non » explicite change quelque chose.
    chauffe_eau_kw = _nombre_positif(lead_equip.get('chauffe_eau_kw'))
    chauffe_eau_creneau = lead_equip.get('chauffe_eau_creneau')
    fenetre_ce = CHAUFFE_EAU_CRENEAUX.get(chauffe_eau_creneau)
    chauffe_eau_refuse = lead_equip.get('chauffe_eau_electrique') is False
    if chauffe_eau_kw is not None and fenetre_ce and not chauffe_eau_refuse:
        out['chauffe_eau'] = {
            'kw': round(chauffe_eau_kw, 2),
            'heures': list(fenetre_ce),
            'saisons': None,
            'mode': 'redistribution',
            'source': 'lead:equip_chauffe_eau_kw+creneau',
        }

    return out


def composer_equipements(lead_equip):
    """Couches composables depuis un dict d'équipements BRUT — façade publique.

    Même règle que :func:`_equipements` (une couche n'existe que si son booléen
    est vrai ET sa grandeur réelle est renseignée). Sert l'aperçu générateur,
    qui reçoit les réponses du script d'appel sans devis persisté : un seul
    endroit décide de ce qui compose une couche, jamais deux.
    """
    return _equipements(lead_equip)


def equipements_du_devis(devis):
    """Couches d'équipement composables du lead d'un devis (``{}`` si aucune).

    Façade PUBLIQUE de la composition L4 (:func:`_equipements` appliquée au
    dict du sélecteur CRM) : le moteur horaire CJ2a la consomme sans dupliquer
    une seule règle de provenance ni une seule fenêtre horaire.
    """
    from .domain.regles_calcul import REGLES_CORRIGEES_2710, regles_au_moins
    return _equipements(
        _equipements_lead(devis),
        ve_possede_dans_facture=regles_au_moins(devis, REGLES_CORRIGEES_2710))


def occupation_du_devis(devis, data=None):
    """``(drapeau, source)`` d'occupation — façade publique de :func:`_occupation`.

    Même chaîne de résolution que la page (réponse RÉELLE du lead d'abord,
    puis défaut fondateur résidentiel, puis profil d'activité PRO) : un seul
    propriétaire pour ce choix, jamais un second défaut dans le moteur.
    """
    return _occupation(devis, data or {})


# ════════════════════════════════════════════════════════════════════════════
# CJ2a — LES SILHOUETTES D'OCCUPATION, CÔTÉ SERVEUR
# ════════════════════════════════════════════════════════════════════════════
# Jusqu'ici les trois silhouettes 24 h vivaient UNIQUEMENT dans la page
# (``apps/web/src/lib/dayProfiles.ts`` ``OCCUPANCY_SHAPES``) : le serveur ne
# servait que le NIVEAU (kWh/jour) et le DRAPEAU d'occupation. Le moteur horaire
# CJ2a (``apps.ventes.etude_horaire``) doit, lui, INTÉGRER heure par heure une
# consommation contre une production — il lui faut donc la FORME, en Python.
#
# LES VALEURS SONT RECOPIÉES VERBATIM de dayProfiles.ts, avec leurs étiquettes
# de provenance — ce ne sont PAS de nouveaux chiffres (règle « zéro chiffre
# inventé »). Un test épingle les deux fichiers l'un à l'autre
# (``test_silhouettes_source_pin``) : si l'un bouge seul, il passe au rouge.
# C'est le serveur qui devient PROPRIÉTAIRE ; la copie TS reste le miroir que
# CJ2b pourra retirer quand l'écran appellera l'endpoint.
#
# PROVENANCE DES POIDS HORAIRES (recherche du 21/08/2026), étiquettes reprises
# telles quelles :
#   [A] FAIT MAROCAIN SOURCÉ — fenêtre de pointe nationale publiée (tarif
#       bi-horaire ONEE : 18h-23h en été, 17h-22h en hiver, one.org.ma) ; record
#       historique d'appel de puissance du réseau marocain le 25/07/2019 à
#       21h45 (presse économique). La domination du soir n'est pas une
#       hypothèse : c'est la forme du réseau marocain.
#   [S] MOTIF DE CLUSTERING SOURCÉ, MAGNITUDE ESTIMÉE — la séparation
#       présent/absent/partiel et l'allure de chaque groupe viennent de la
#       littérature de clustering de courbes de charge résidentielles
#       (ScienceDirect S377877882300333X ; arXiv 2102.11027 ; IOPscience
#       ade3fa). Les VALEURS exactes sont nos estimations calées sur ces allures.
#   [i] INTERPOLATION entre deux heures étiquetées ci-dessus.
#
# Ce sont des POIDS DE FORME, pas des kWh : le NIVEAU vient toujours des
# factures RÉELLES du client.
SILHOUETTES_OCCUPATION = {
    # « Présent en journée » — retraités, foyers mono-actifs, villa occupée.
    OCCUPATION_PRESENCE: (
        0.4, 0.4, 0.4, 0.4, 0.4, 0.4,        # 00-05 h — socle de nuit      [S]
        0.5, 0.8, 1.0, 1.0, 1.1, 1.1,        # 06-11 h            [i][S][S][S][S][i]
        1.35, 1.35, 1.35,                    # 12-14 h — repas + clim        [S]
        1.0, 1.0, 1.0,                       # 15-17 h            [i][i][A]
        1.2, 1.5, 1.8, 1.7,                  # 18-21 h — pointe nationale    [A]
        1.2, 0.7,                            # 22-23 h            [A][i]
    ),
    # « Absent en journée » — actifs partis au travail : creux diurne profond,
    # pointe du soir la plus marquée des trois.
    OCCUPATION_ABSENCE: (
        0.4, 0.4, 0.4, 0.4, 0.4, 0.4,        # 00-05 h                       [S]
        0.7, 1.6,                            # 06-07 h — départ         [i][S]
        1.0,                                 # 08 h                          [i]
        0.45, 0.45, 0.45, 0.45,              # 09-12 h — logement vide       [S]
        0.45, 0.45, 0.45, 0.45,              # 13-16 h — logement vide       [S]
        0.9, 1.4, 1.9, 2.4, 2.3,             # 17-21 h — retour + pointe     [A]
        1.5, 0.9,                            # 22-23 h            [A][i]
    ),
    # « Présence partielle » — télétravail, mi-temps, foyer mixte.
    OCCUPATION_PARTIELLE: (
        0.4, 0.4, 0.4, 0.4, 0.4, 0.4,        # 00-05 h                       [S]
        0.5, 0.9, 1.0,                       # 06-08 h            [i][S][i]
        0.95, 0.95, 0.95,                    # 09-11 h — bureau maison       [S]
        1.1, 1.1,                            # 12-13 h — déjeuner            [S]
        0.9, 0.9, 0.9,                       # 14-16 h                       [S]
        1.1, 1.5, 1.9, 2.2, 2.0,             # 17-21 h — pointe ONEE         [A]
        1.3, 0.8,                            # 22-23 h            [A][i]
    ),
}

#: Silhouette de repli quand le drapeau d'occupation est absent/illisible — le
#: MILIEU HONNÊTE des trois, exactement le choix de ``occupancyFromFlag`` côté
#: page. Jamais un défaut « présent » qui flatterait l'autoconsommation.
OCCUPATION_REPLI = OCCUPATION_PARTIELLE

# POURQUOI LE « BOOST ÉTÉ » (×1,5 sur 13h-21h) DE LA PAGE N'EST PAS APPLIQUÉ ICI.
# Côté page, c'est une PUCE que le visiteur clique pour explorer un scénario ;
# elle module une forme dont le niveau est le même toute l'année. Le moteur
# horaire, lui, met chaque mois à l'échelle de la facture RÉELLE de ce mois
# (facture d'été quand le lead en déclare une distincte) : la surconsommation
# estivale de climatisation est DÉJÀ dans le niveau. Ré-appliquer le
# multiplicateur la compterait DEUX FOIS. La saisonnalité du moteur vient donc
# de la donnée client, jamais d'un coefficient — c'est plus juste ET c'est la
# règle « zéro chiffre inventé ».

# ════════════════════════════════════════════════════════════════════════════
# L-ECO (24/08/2026) — LA FORME SUIT LA SAISON, LE NIVEAU RESTE LA FACTURE
# ════════════════════════════════════════════════════════════════════════════
# ORDRE FONDATEUR : « la courbe de conso doit varier par saison ». Jusqu'ici une
# SEULE silhouette servait les douze mois : le moteur passait bien ``saison=`` à
# :func:`forme_consommation_detaillee`, mais elle ne s'en servait QUE pour
# activer/désactiver les couches d'équipement (piscine, clim) — jamais pour la
# FORME de base, identique de janvier à décembre.
#
# CE QU'ON FAIT VARIER, ET RIEN D'AUTRE : la POSITION de la pointe du soir. Le
# NIVEAU continue de venir des factures RÉELLES du mois (voir le bloc ci-dessus
# sur le « boost été », qui reste NON appliqué : la surconsommation de
# climatisation est déjà DANS la facture d'été, la ré-appliquer la compterait
# deux fois).
#
# LA SOURCE EST CELLE DÉJÀ CITÉE, ET ELLE EST DÉJÀ SAISONNIÈRE. L'étiquette [A]
# des silhouettes ci-dessus dit : « tarif bi-horaire ONEE : 18h-23h en été,
# 17h-22h en hiver (one.org.ma) ». La fenêtre de pointe nationale publiée bouge
# donc D'UNE HEURE entre l'été et l'hiver — c'est un FAIT PUBLIÉ, pas une
# hypothèse de comportement, et c'est le seul chiffre saisonnier qu'on utilise.
# Aucun coefficient n'est introduit : on DÉPLACE des valeurs existantes.
#
# COMMENT — UNE PERMUTATION, DONC ZÉRO ÉNERGIE CRÉÉE OU PERDUE. Les deux
# fenêtres publiées (5 h chacune) forment une union de six heures, 17h→22h. La
# silhouette d'hiver est cette union tournée d'une heure vers la gauche : chaque
# valeur du bloc recule d'une heure, celle qui sort par la gauche revient à la
# fin du bloc. C'est une PERMUTATION des valeurs déjà sourcées : la somme est
# rigoureusement identique, la normalisation à 1 reste vraie, et la pointe du
# soir tombe une heure plus tôt — exactement ce que la grille ONEE affirme.
#
# MI-SAISON : LA SOURCE NE LA NOMME PAS, ON PREND LE CHOIX CONSERVATEUR. La
# grille ONEE ne publie que deux fenêtres. Pour la mi-saison (mars-mai,
# septembre-novembre) on garde donc la fenêtre la PLUS TARDIVE — celle qui
# croise le MOINS de soleil, donc celle qui donne le MOINS d'autoconsommation et
# le MOINS d'économies. Jamais un défaut qui flatterait le devis (même règle que
# :data:`OCCUPATION_REPLI`).
FENETRE_POINTE_ONEE = {
    'ete': tuple(range(18, 23)),    # 18h-23h, borne haute exclue — 5 h
    'hiver': tuple(range(17, 22)),  # 17h-22h, borne haute exclue — 5 h
}

#: Union des deux fenêtres publiées : le bloc dans lequel la pointe se déplace.
BLOC_POINTE_SAISONNIER = tuple(range(17, 23))

#: Décalage (en heures) de la pointe du soir par rapport à la silhouette de
#: base, qui est calée sur la fenêtre d'ÉTÉ (sa pointe [A] vit à 18h-21h).
DECALAGE_POINTE_PAR_SAISON = {
    'ete': 0,
    'hiver': -1,       # 17h-22h au lieu de 18h-23h — grille ONEE
    'mi_saison': 0,    # non publiée ⇒ fenêtre la plus tardive (conservateur)
}


# ════════════════════════════════════════════════════════════════════════════
# L-ECO — LE MOIS DE RAMADAN DANS LA FORMULE D'ÉCONOMIES
# ════════════════════════════════════════════════════════════════════════════
# La modulation ci-dessous est recopiée VERBATIM de la page
# (``apps/web/src/lib/proposalCurve.ts``), avec sa provenance :
#
#   « Ramadan : journée de jeûne −35 %, bosse suhoor ×2.5 sur les 2 h qui
#     précèdent l'imsak, pic iftar ×1.8 sur l'heure de la rupture du jeûne. Les
#     MAGNITUDES sont des ordres de grandeur documentés, jamais des mesures ;
#     les HEURES, elles, ne sont pas codées en dur : elles viennent du coucher
#     du soleil NOAA au point GPS du chantier, à la date réelle du mois. »
#
# Aucune magnitude nouvelle n'est introduite ici : ce sont les trois mêmes
# facteurs que la page applique déjà sous les yeux du client. Les heures
# viennent de :mod:`apps.ventes.ramadan` (table des plages + NOAA), calculées
# directement dans le repère civil du moteur — voir l'en-tête de ce module-là.
#
# L'ÉNERGIE NE BOUGE PAS. La forme modulée est RE-NORMALISÉE à 1 avant d'être
# mise à l'échelle de la facture du mois : le Ramadan déplace la consommation
# dans la journée, il n'en fabrique ni n'en supprime. Le −35 % du jeûne est un
# transfert vers le suhoor et l'iftar, pas une facture qui baisse.
RAMADAN_JEUNE_FACTEUR = 0.65
RAMADAN_SUHOOR_MULT = 2.5
RAMADAN_IFTAR_MULT = 1.8
#: Nombre d'heures de bosse suhoor, juste avant l'imsak (repas avant l'aube).
RAMADAN_SUHOOR_HEURES = 2


def _decaler_bloc(forme, bloc, decalage):
    """Tourne les valeurs de ``bloc`` de ``decalage`` heures, en cycle.

    PERMUTATION PURE : aucune valeur n'est créée, aucune n'est perdue, la somme
    est identique au millionième. ``decalage`` nul ⇒ la forme d'origine, telle
    quelle (aucune copie inutile côté appelant).
    """
    if not decalage or not bloc:
        return list(forme)
    sortie = list(forme)
    taille = len(bloc)
    for position, heure in enumerate(bloc):
        source = bloc[(position - decalage) % taille]
        sortie[heure] = forme[source]
    return sortie


def _appliquer_ramadan(forme, fenetre):
    """Module ``forme`` (somme = 1) par la journée de Ramadan, et renormalise.

    Port fidèle de ``proposalCurve.applyRamadan``, aux heures RÉELLES fournies
    par :func:`apps.ventes.ramadan.fenetre_ramadan` (déjà exprimées dans le
    repère civil du moteur). ``None`` si la fenêtre est inexploitable — l'appelant
    garde alors sa forme ordinaire plutôt que d'afficher un Ramadan inventé.
    """
    try:
        imsak = float(fenetre['imsak_h'])
        iftar = float(fenetre['iftar_h'])
    except (KeyError, TypeError, ValueError):
        return None
    if not (math.isfinite(imsak) and math.isfinite(iftar)):
        return None
    imsak = min(23.999, max(0.0, imsak))
    iftar = min(23.999, max(0.0, iftar))
    heure_iftar = int(math.floor(iftar))

    sortie = list(forme)

    def _boucle(h):
        return int(h) % 24

    # Heures ENTIÈREMENT dans le jeûne : de la 1re heure pleine après l'imsak
    # jusqu'à l'heure d'iftar EXCLUE (celle-là, c'est le repas, pas le jeûne).
    for heure in range(int(math.ceil(imsak)), heure_iftar):
        sortie[_boucle(heure)] *= RAMADAN_JEUNE_FACTEUR
    # Suhoor : les heures qui précèdent l'imsak (repas avant l'aube).
    debut_suhoor = int(math.floor(imsak)) - RAMADAN_SUHOOR_HEURES
    for pas in range(RAMADAN_SUHOOR_HEURES):
        sortie[_boucle(debut_suhoor + pas)] *= RAMADAN_SUHOOR_MULT
    sortie[heure_iftar] *= RAMADAN_IFTAR_MULT

    return _normaliser_a_un(sortie)


def _normaliser_a_un(forme):
    """Ramène une forme positive à une somme de 1,0 (``None`` si insommable)."""
    try:
        vals = [max(0.0, float(v)) for v in forme]
    except (TypeError, ValueError):
        return None
    total = sum(vals)
    if total <= 0:
        return None
    return [v / total for v in vals]


def silhouette_occupation(occupation, saison=None):
    """Forme 24 h (somme = 1) de l'occupation demandée, repli inclus.

    ``occupation`` est l'un des drapeaux servis par :func:`_occupation`
    (``presence_jour`` / ``absence_jour`` / ``presence_partielle``). Valeur
    inconnue/absente ⇒ :data:`OCCUPATION_REPLI`, jamais une exception.

    L-ECO — ``saison`` déplace la pointe du soir sur la fenêtre ONEE de cette
    saison (:data:`DECALAGE_POINTE_PAR_SAISON`). ``None`` ou saison inconnue ⇒
    la silhouette de base, BYTE-IDENTIQUE à celle d'avant cette couche : tous
    les appelants historiques (page, tests d'épinglage) sont inchangés.
    """
    brute = SILHOUETTES_OCCUPATION.get(
        occupation, SILHOUETTES_OCCUPATION[OCCUPATION_REPLI])
    forme = _normaliser_a_un(brute)
    if forme is None:
        return None
    decalage = DECALAGE_POINTE_PAR_SAISON.get(saison, 0)
    if not decalage:
        return forme
    return _decaler_bloc(forme, BLOC_POINTE_SAISONNIER, decalage)


def silhouette_jour(occupation, saison=None, ramadan=None):
    """Silhouette 24 h (somme = 1) d'un JOUR TYPE : saison + part de Ramadan.

    ``ramadan`` est ``{'part': <0..1>, 'fenetre': {...}}`` tel que le compose
    :func:`contexte_ramadan_du_mois` ; absent/nul ⇒ la seule silhouette
    saisonnière, sans un centième de différence.

    LA MOYENNE EST PONDÉRÉE PAR LES JOURS, PAS DEVINÉE. Un mois à moitié en
    Ramadan a une journée type qui est la moyenne d'une journée de jeûne et
    d'une journée ordinaire, au prorata des jours RÉELS de la plage
    (``ramadan.part_ramadan_par_mois``). C'est de l'arithmétique de calendrier
    sur une table de dates sourcée — pas un coefficient de plus.
    """
    base = silhouette_occupation(occupation, saison=saison)
    if base is None:
        return None
    if not isinstance(ramadan, dict):
        return base
    try:
        part = float(ramadan.get('part') or 0.0)
    except (TypeError, ValueError):
        return base
    if not (0.0 < part <= 1.0):
        return base
    fenetre = ramadan.get('fenetre')
    if not isinstance(fenetre, dict):
        return base
    jeune = _appliquer_ramadan(base, fenetre)
    if jeune is None:
        return base
    melange = [(1.0 - part) * base[h] + part * jeune[h] for h in range(24)]
    return _normaliser_a_un(melange) or base


def _coordonnees_du_chantier(lat, lon, ville):
    """``(lat, lon)`` du chantier : le GPS s'il existe, sinon la ville CONNUE.

    L'heure de l'iftar est un coucher de soleil : elle dépend d'OÙ est le
    chantier. Le GPS prime ; à défaut, on prend les coordonnées d'ancrage de la
    ville dans la table PVGIS (la MÊME table qui sert déjà la forme de
    production de ce devis — jamais une seconde géographie). Ni l'un ni
    l'autre ⇒ ``(None, None)`` et :func:`apps.ventes.ramadan.fenetre_ramadan`
    applique son repli Casablanca DOCUMENTÉ.
    """
    if lat is not None and lon is not None:
        return lat, lon
    try:
        from apps.parametres.pvgis_profils import (
            PRODUCTIBLE_MENSUEL_VILLE, _coordonnees_gazetier, cle_ville)
        cle = cle_ville(ville)
        if cle:
            entree = PRODUCTIBLE_MENSUEL_VILLE.get(cle) or {}
            return entree.get('lat'), entree.get('lon')
        # Ville hors table mais au gazetier GeoNames (31/08/2026) : sa vraie
        # position vaut toujours mieux que le repli Casablanca pour un coucher
        # de soleil — même géographie que la résolution du productible.
        coords = _coordonnees_gazetier(ville)
        if coords is not None:
            return coords
    except Exception:  # noqa: BLE001 — une ville illisible n'est pas une panne (D-ENF22-BLE001)
        logger.warning('coordonnees ville indisponibles', exc_info=True)
    return None, None


def contexte_ramadan_du_mois(jour_reference, lat=None, lon=None, ville=None):
    """``{mois 1-12: {'part', 'fenetre'}}`` pour le Ramadan que le client vivra.

    ``None`` (⇒ aucun mois modulé, comportement d'avant cette couche) quand la
    date sort de la table des plages ou que le calcul solaire n'aboutit pas :
    on préfère ne rien affirmer plutôt que servir un Ramadan approximatif.
    Ne lève jamais.
    """
    try:
        from .ramadan import fenetre_ramadan, part_ramadan_par_mois
        parts = part_ramadan_par_mois(jour_reference)
        if not parts:
            return None
        lat_eff, lon_eff = _coordonnees_du_chantier(lat, lon, ville)
        fenetre = fenetre_ramadan(jour_reference, lat=lat_eff, lon=lon_eff)
        if not fenetre:
            return None
        return {index + 1: {'part': part, 'fenetre': fenetre}
                for index, part in enumerate(parts) if part > 0}
    except Exception:  # noqa: BLE001 — le Ramadan ne casse jamais une étude (D-ENF22-BLE001)
        logger.warning('contexte_ramadan indisponible', exc_info=True)
        return None


def forme_consommation_kwh(kwh_jour, occupation, *, saison=None,
                           equipements=None, ramadan=None):
    """Consommation horaire RÉELLE d'un jour : 24 kWh dont la somme = ``kwh_jour``.

    Façade historique de :func:`forme_consommation_detaillee` — elle n'en rend
    que la courbe. Signature et valeurs INCHANGÉES : tous les appelants déjà
    câblés (moteur horaire, aperçu, tests) continuent de lire exactement la
    même liste de 24 kWh.
    """
    return forme_consommation_detaillee(
        kwh_jour, occupation, saison=saison, equipements=equipements,
        ramadan=ramadan)[0]


def renormalisation_redistribution(niveau_kwh, ve_kwh, brute_totale_kwh):
    """``(base, facteur)`` — LE contrat de renormalisation des couches de
    REDISTRIBUTION, écrit ICI et nulle part ailleurs.

    ``base`` est le niveau que la journée (ou le mois) doit retrouver une fois
    les bosses posées : le niveau facture MOINS l'énergie du véhicule
    électrique, seule couche d'ADDITION — charge FUTURE ajoutée APRÈS la
    renormalisation et jamais rediluée (voir
    :func:`forme_consommation_detaillee`). ``facteur`` ramène ``base + bosses``
    à ``base`` : une couche de redistribution pèse donc EXACTEMENT
    ``brute × facteur`` dans ce qui est servi. Sans bosse (ou sans base), il
    vaut 1,0 — le chemin historique, qui ne renormalisait pas.

    Les trois grandeurs sont homogènes : trois énergies du même pas de temps.
    Le rapport est invariant d'échelle (multiplier les trois par le nombre de
    jours du mois donne le même facteur), ce qui permet au calcul MENSUEL de
    :func:`apps.ventes.etude_horaire.estimation_conso_mensuelle` de lire le
    facteur de la JOURNÉE sans le réécrire.

    QJR207 (31/08/2026) — POURQUOI UNE FONCTION. Ce rapport existait en DEUX
    copies : celle-ci et celle de la publication client, qui avait omis de
    retirer l'énergie VE du niveau. Dès qu'un véhicule électrique coexistait
    avec une piscine/clim/chauffe-eau, la copie publiait plus de kWh par couche
    que ce module n'en place réellement dans la journée (mesuré : +19,17 kWh en
    juillet sur un profil 600 kWh/mois + clim 1,4 kW + VE 4 kWh/jour). Une
    seule écriture, importée par les deux appelants.
    """
    try:
        niveau = float(niveau_kwh)
    except (TypeError, ValueError):
        niveau = 0.0
    try:
        ve = float(ve_kwh)
    except (TypeError, ValueError):
        ve = 0.0
    try:
        brute = float(brute_totale_kwh)
    except (TypeError, ValueError):
        brute = 0.0
    base = max(0.0, niveau - max(0.0, ve))
    if base > 0 and brute > 0:
        return base, base / (base + brute)
    return base, 1.0


def forme_consommation_detaillee(kwh_jour, occupation, *, saison=None,
                                 equipements=None, ramadan=None, mois=None):
    """``(conso_24h, couches_horaires)`` — la courbe ET sa décomposition L4.

    C'est la fonction que le moteur horaire intègre contre la production. Elle
    applique EXACTEMENT la règle L4 déjà tenue côté page
    (``proposalCurve.equipmentAdjustedConsumptionKwhShape``), en DEUX PASSES :

    1. **REDISTRIBUTION** (:data:`COUCHES_REDISTRIBUTION` — piscine,
       climatisation, chauffe-eau) — chaque couche ajoute sa
       puissance RÉELLE (``kw``, saisie par le commercial) sur ses heures
       sourcées, puis l'ensemble est renormalisé pour que la somme retombe
       EXACTEMENT sur le niveau facture (VE exclu) : ces heures grossissent, le
       reste du jour rétrécit d'autant. AUCUN kWh gagné — l'équipement existe
       déjà et sa consommation est DÉJÀ dans la facture, seule la FORME change.
    2. **ADDITION** (véhicule électrique) — ajoutée APRÈS la renormalisation,
       sans être rediluée : c'est la seule charge FUTURE, absente des factures
       passées, donc la seule qui doit vraiment grossir le total. Son énergie
       est déjà comptée dans ``kwh_jour`` par :func:`_consommation`.

    ``kwh_jour`` ≤ 0 ⇒ 24 zéros (aucun niveau inventé). Une couche illisible ou
    hors-saison est ignorée silencieusement, jamais approximée.

    L-GLITCH (24/08/2026) — LA DEUXIÈME VALEUR DE RETOUR. ``couches_horaires``
    dit, pour chaque couche de REDISTRIBUTION réellement appliquée, sa puissance
    déclarée (``kw``) et l'énergie qu'elle place dans CHAQUE heure APRÈS la
    renormalisation (``heures_kwh``). Sans elle, le moteur horaire devrait
    refaire cette composition pour savoir quelle part de l'heure appartient à la
    pompe ou à la clim — c'est-à-dire tenir un SECOND compositeur qui finirait
    par diverger de celui-ci d'une fenêtre ou d'un facteur. La composition reste
    donc à UN seul propriétaire : ce module. Le VE en est absent
    volontairement — sa couche porte une ÉNERGIE (kWh/jour) et aucune puissance
    de chargeur n'est collectée, donc rien à concentrer (voir
    ``etude_horaire.PROFILS_RAFALE``). Le chauffe-eau, lui, EST rendu depuis
    QJR15 : le moteur le laisse plat (``PROFILS_RAFALE['chauffe_eau']`` est
    ``actif: False`` — un chauffe-eau ne cycle pas comme un compresseur), mais
    sa part de l'heure est désormais NOMMÉE au lieu d'être noyée dans le
    résiduel.
    """
    try:
        total = float(kwh_jour)
    except (TypeError, ValueError):
        total = 0.0
    if total <= 0:
        return [0.0] * 24, {}

    # L-ECO — la FORME suit la saison (fenêtre de pointe ONEE) et la part du
    # mois passée en Ramadan ; le NIVEAU (``total``) reste la facture du mois.
    forme = (silhouette_jour(occupation, saison=saison, ramadan=ramadan)
             or [1.0 / 24.0] * 24)
    couches = equipements or {}

    # Le VE est retiré du niveau AVANT la passe 1 : il ne doit pas être dilué
    # par la renormalisation (il sera rajouté tel quel en passe 2).
    ve = couches.get('ve')
    ve_actif = bool(
        ve and ve.get('mode') == 'addition'
        and _nombre_positif(ve.get('kwh_jour')) is not None
        and (not ve.get('saisons') or saison is None
             or saison in ve['saisons']))
    ve_kwh = float(ve['kwh_jour']) if ve_actif else 0.0

    # ── Passe 1 : redistribution (piscine / clim / chauffe-eau) ──
    bosse = [0.0] * 24
    actives = {}
    for cle in COUCHES_REDISTRIBUTION:
        couche = couches.get(cle)
        if not couche or couche.get('mode') != 'redistribution':
            continue
        kw = _nombre_positif(couche.get('kw'))
        if kw is None:
            continue
        # CAD173 (Q12) — le MOIS prime quand l'appelant le connaît : clim et
        # piscine suivent l'été de la FACTURE (mai→octobre), pas l'été PVGIS.
        if mois is not None:
            if not couche_saisonniere_active(couche, mois=mois):
                continue
        else:
            saisons = couche.get('saisons')
            if saisons and saison is not None and saison not in saisons:
                continue
        heures_couche = []
        for heure in couche.get('heures') or ():
            if isinstance(heure, int) and 0 <= heure <= 23:
                bosse[heure] += kw
                heures_couche.append(heure)
        if heures_couche:
            actives[cle] = {'kw': kw, 'heures': heures_couche,
                            'source': couche.get('source')}
    # LE NIVEAU ET LE FACTEUR — une seule écriture, partagée avec la
    # publication client (:func:`renormalisation_redistribution`). ``facteur``
    # reste à 1,0 tant qu'aucune bosse n'est posée — exactement le chemin
    # historique, qui ne renormalisait pas dans ce cas.
    base_total, facteur = renormalisation_redistribution(
        total, ve_kwh, sum(bosse))
    sortie = [part * base_total for part in forme]
    if any(bosse):
        sortie = [(v + bosse[h]) * facteur for h, v in enumerate(sortie)]

    # ── Passe 2 : addition (VE), jamais rediluée ──
    if ve_actif and ve_kwh > 0:
        heures = [h for h in (ve.get('heures') or ())
                  if isinstance(h, int) and 0 <= h <= 23]
        if heures:
            par_heure = ve_kwh / len(heures)
            for heure in heures:
                sortie[heure] += par_heure

    # L'ÉNERGIE DE LA COUCHE, APRÈS RENORMALISATION. La bosse brute (``kw``) est
    # posée AVANT la renormalisation : ce que la couche pèse RÉELLEMENT dans
    # l'heure servie est donc ``kw × facteur``. C'est cette énergie-là — pas la
    # bosse brute — que le moteur concentre en impulsions, sinon il sortirait de
    # l'heure plus d'énergie que la courbe n'en contient.
    # ── CAD173 (Q11) ── LE PLAFONNEMENT EST DIT, JAMAIS SUBI EN SILENCE.
    # Une couche qui dépasse la journée (un chauffe-eau de 2,5 kW pendant 9 h
    # sur un petit niveau, par exemple) ne peut pas être servie telle quelle :
    # la renormalisation la RABOTE, et le facteur descend sous 1. Jusqu'ici ce
    # rabotage n'apparaissait nulle part — le chiffre montré au client était
    # plus petit que la déclaration, sans que rien ne l'explique. Chaque
    # couche porte donc désormais SON facteur et son drapeau, et l'écran les
    # affiche (CAD157). Décision fondateur du 21/09/2026.
    # « Dépasser la journée » a un sens PRÉCIS, et ce n'est pas « le facteur
    # est inférieur à 1 » : la renormalisation rabote toujours un peu dès
    # qu'une bosse existe, c'est son métier. Une couche DÉBORDE quand son
    # énergie déclarée (kW × ses heures) dépasse à elle seule TOUT le niveau
    # de la journée du client — l'exemple de la décision : un chauffe-eau de
    # 2,5 kW pendant 9 h, soit 22,5 kWh, sur une journée qui n'en consomme
    # que quelques-uns. Là, le chiffre servi n'a plus rien à voir avec la
    # déclaration, et le taire serait mentir par omission.
    for info in actives.values():
        heures_kwh = [0.0] * 24
        for heure in info['heures']:
            heures_kwh[heure] += info['kw'] * facteur
        info['heures_kwh'] = heures_kwh
        info['facteur'] = round(facteur, 6)
        brute_couche = info['kw'] * len(info['heures'])
        info['brute_kwh'] = round(brute_couche, 3)
        info['plafonnee'] = brute_couche > base_total + _TOLERANCE_FACTEUR
        if info['plafonnee']:
            info['plafond_motif'] = (
                'la journée du client ne peut pas porter cette puissance sur '
                'ces heures : la couche est ramenée à ce que son niveau réel '
                'permet.')

    return sortie, actives


def construire_courbes_journalieres(devis, data, monthly_consumption=None):
    """Bloc ``courbes_journalieres`` de la charge utile publique, ou ``None``.

    ``None`` (⇒ clé ABSENTE de la charge utile) quand ni la production ni la
    consommation ne sont servables : la page garde alors exactement son
    affichage actuel. Aucune exception ne remonte — un graphe n'empêche jamais
    une proposition de s'afficher.
    """
    try:
        kwc = _nombre(data.get('puissance_kwc'))
        ville_lead, lat, lon = _localisation(devis)
        ville = data.get('client_city') or ville_lead
        from apps.ventes.domain.inclinaison_residentielle import angle_de_l_etude
        angle = angle_de_l_etude(devis)  # 03/12/2026 : l'angle RANGÉ de l'étude (bloc sans angle : 30°)
        mensuel = productible_mensuel(ville=ville, lat=lat, lon=lon, angle_deg=angle)

        from .horaire.base import serie_de_base_production
        from .horaire.ombrage import facteur_production_saison
        from .horaire.productible_pose import base_de_production
        # ACAL999 — base de la pose réelle servie : sa série, facteur 1,0.
        mensuel, incluses = serie_de_base_production(
            base_de_production(devis), mensuel)
        production = production_par_saison(
            kwc, mensuel, ville, lat, lon,
            facteur=1.0 if incluses else facteur_production_saison(devis), angle_deg=angle)
        equipements = equipements_du_devis(devis)
        consommation = _consommation(monthly_consumption, equipements)
        if not production and not consommation:
            return None

        batterie_kwh = _nombre(data.get('batterie_kwh_total'))
        options = _options_reelles(data, batterie_kwh)
        occupation, occupation_source = _occupation(devis, data)

        bloc = {
            'note_horaire': note_horaire(),
            # Unités explicites : la page ne doit plus jamais étiqueter une
            # puissance en kWh (défaut historique du graphe).
            'unites': {
                'forme': 'part du total du jour (somme = 1)',
                'kwh_jour': 'kWh/jour',
                'pic_kw': 'kW',
                'batterie_kwh': 'kWh',
            },
            'occupation': occupation,
            'occupation_source': occupation_source,
        }
        # CAD172 — profil de journée SUPPOSÉ (question pas encore posée) : la
        # proposition porte le bandeau. Clés ABSENTES quand le client a
        # répondu : la forme du bloc répondu reste celle d'avant, à l'octet.
        if profil_suppose(occupation_source):
            bloc['profil_suppose'] = True
            bloc['bandeau_profil'] = BANDEAU_PROFIL_SUPPOSE
        if production:
            bloc['production'] = production
        if consommation:
            # CJ2b — la forme DE BASE (silhouette d'occupation, AVANT les
            # couches équipements) devient SERVEUR : posée sur CHAQUE saison
            # déjà servie, jamais une forme sans niveau. La page continue de
            # composer ``equipements`` PAR-DESSUS elle-même (les recomposer
            # ici les compterait deux fois — voir l'en-tête du module).
            _forme_base = silhouette_occupation(occupation)
            if _forme_base is not None:
                for _serie_saison in consommation.values():
                    # Une COPIE par saison : partager la même liste entre les
                    # trois saisons ferait qu'une mutation en aval les
                    # changerait toutes les trois à la fois.
                    _serie_saison['forme'] = list(_forme_base)
                bloc['consommation_forme_source'] = (
                    'silhouette_occupation:%s' % occupation)
            bloc['consommation'] = consommation
            # L4 — servi seulement s'il existe une courbe de conso à ajuster
            # (sinon les fenêtres/kw n'ont rien à composer côté page).
            if equipements:
                bloc['equipements'] = equipements
        if options:
            bloc['options'] = options
        if batterie_kwh:
            bloc['batterie_kwh'] = round(batterie_kwh, 1)
        return bloc
    except Exception:  # noqa: BLE001 — le graphe ne casse jamais la page (D-ENF22-BLE001)
        logger.warning('courbes_journalieres indisponibles', exc_info=True)
        return None


# ═════════════════════════════════════════════════════════════════════════════
# CIQ308 — COURBES C&I : UNIQUEMENT la sortie horaire du moteur C&I.
# ═════════════════════════════════════════════════════════════════════════════
# Un hôtel ou une usine n'a ni « présence en journée » ni équipements de
# LOGEMENT : la courbe d'un devis commercial / industriel vient SEULEMENT du
# moteur C&I stocké (``etude_params.etude_ci``, contrat CIQ2
# ``etude_ci_preview.json``) — production horaire agrégée
# (``bilan.horaire`` : autoconsommé + surplus) × profil de charge du moteur
# (``profil_charge.jours_types``). Chaque saison est la moyenne de ses mois
# (``MOIS_PAR_SAISON``), pondérée par ``nb_jours`` ; aucune variante que le
# moteur ne sert pas. Heures du moteur en GMT, décalées vers l'heure légale
# par ``vers_heure_locale`` (``decalage_maroc_h``, aucun décalage codé).

SOURCE_MOTEUR_CI = 'moteur_ci'
#: Profil de charge NON déclaré (archétype du moteur) : dit « estimation ».
ETIQUETTE_PROFIL_TYPE = 'profil type — estimation'
METHODES_PROFIL_TYPE = frozenset({'archetype'})


def _serie_24(valeurs):
    if not isinstance(valeurs, (list, tuple)) or len(valeurs) != 24:
        return None
    return [_nombre(v) or 0.0 for v in valeurs]


def _moyenne_saison(entrees, mois_saison, extraire):
    """``(kwh_par_heure[24], kwh_jour)`` moyen de la saison, ou None."""
    total = [0.0] * 24
    jours = 0
    for entree in entrees:
        if not isinstance(entree, dict) or entree.get('mois') not in \
                mois_saison:
            continue
        serie = extraire(entree)
        nb = _nombre(entree.get('nb_jours'))
        if serie is None or nb is None:
            continue
        jours += nb
        for h in range(24):
            total[h] += serie[h] * nb
    if jours <= 0:
        return None
    moyenne = [v / jours for v in total]
    kwh_jour = sum(moyenne)
    if kwh_jour <= 0:
        return None
    return moyenne, kwh_jour


def _production_horaire(entree):
    auto = _serie_24(entree.get('autoconso_kwh'))
    surplus = _serie_24(entree.get('surplus_kwh'))
    if auto is None or surplus is None:
        return None
    return [a + s for a, s in zip(auto, surplus)]


def _charge_horaire(entree):
    return _serie_24(entree.get('charge_kwh'))


def _bloc_saisons(entrees, extraire, *, avec_pic):
    out = {}
    for saison in SAISONS:
        resolu = _moyenne_saison(entrees, MOIS_PAR_SAISON[saison], extraire)
        if resolu is None:
            continue
        moyenne, kwh_jour = resolu
        forme = vers_heure_locale([v / kwh_jour for v in moyenne])
        if not forme:
            continue
        serie = {'forme': forme, 'kwh_jour': round(kwh_jour, 1),
                 'source': SOURCE_MOTEUR_CI}
        if avec_pic:
            serie['pic_kw'] = round(kwh_jour * max(forme), 2)
        out[saison] = serie
    return out


def construire_courbes_ci(data):
    """Bloc ``courbes_journalieres`` d'un devis C&I, ou ``None`` (⇒ clé
    ABSENTE) sans sortie horaire du moteur C&I. PURE : lit ``data`` seul
    (``data['etude']['etude_ci']``), jamais le lead ni l'occupation
    résidentielle. Aucune exception ne remonte."""
    try:
        etude_ci = (data.get('etude') or {}).get('etude_ci')
        if not isinstance(etude_ci, dict):
            return None
        bilan = etude_ci.get('bilan') or {}
        profil = etude_ci.get('profil_charge') or {}
        production = _bloc_saisons(bilan.get('horaire') or [],
                                   _production_horaire, avec_pic=True)
        consommation = _bloc_saisons(profil.get('jours_types') or [],
                                     _charge_horaire, avec_pic=False)
        if not production and not consommation:
            return None
        bloc = {
            'source': SOURCE_MOTEUR_CI,
            'note_horaire': note_horaire(),
            'unites': {
                'forme': 'part du total du jour (somme = 1)',
                'kwh_jour': 'kWh/jour',
                'pic_kw': 'kW',
            },
        }
        if profil.get('methode') in METHODES_PROFIL_TYPE:
            bloc['profil_suppose'] = True
            bloc['etiquette_profil'] = ETIQUETTE_PROFIL_TYPE
        if production:
            bloc['production'] = production
        if consommation:
            bloc['consommation'] = consommation
        return bloc
    except Exception:  # noqa: BLE001 — le graphe ne casse jamais la page (D-ENF22-BLE001)
        logger.warning('courbes_journalieres C&I indisponibles', exc_info=True)
        return None
