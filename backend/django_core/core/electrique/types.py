# -*- coding: utf-8 -*-
"""PV33 — contrat de données GELÉ du moteur électrique : dataclasses IMMUABLES.

Pourquoi tout y est ``frozen`` (même raison que ``core.calepinage.types``) : une
étude électrique se recalcule des dizaines de fois par dossier (chaque
changement de calepinage rejoue la chaîne modules → chaînes → onduleurs →
protections → câbles). Si une spécification module ou une contrainte d'entrée
pouvait être MUTÉE en cours de route, deux calculs lancés dans le même processus
— deux tâches Celery, deux tests parallèles — se marcheraient dessus et le même
relevé rendrait deux calibres différents selon l'ordre d'exécution.

Conventions gravées ici :

* aucune collection mutable dans une dataclass : ``tuple`` partout, si bien
  qu'une ``EntreeElectrique`` est hachable et peut servir de clé de mémoïsation ;
* les tensions sont en VOLTS, les courants en AMPÈRES, les puissances module en
  WATTS-CRÊTE, les puissances onduleur en kW, les longueurs en MÈTRES, les
  températures en DEGRÉS CELSIUS — l'unité est dans le NOM de chaque champ ;
* AUCUN PRIX nulle part : le moteur ne manipule que des grandeurs électriques
  publiques et des quantités. Un prix qui entrerait ici ressortirait dans un
  schéma unifilaire remis au gestionnaire de réseau.
"""

import math
from dataclasses import dataclass, field
from types import MappingProxyType
from typing import Mapping, Optional, Tuple

__all__ = [
    "fr", "fr_v", "fr_a",
    "SpecModule", "SpecOnduleur", "GroupePan", "EntreeElectrique", "TransformateurMt", "EtageMt",
    "Chaine", "Protection", "Cable", "LigneNomenclature", "Ratio",
    "Conformite", "ResultatElectrique",
    "TEMPERATURE_STC_C", "TEMP_FROID_DEFAUT_C", "TEMP_CHAUD_DEFAUT_C",
    "REGLE_FROID_DIMENSIONNEMENT", "SOURCE_FROID_ANNEE_TYPE",
    "FroidDimensionnement", "froid_de_dimensionnement",
    "ORIGINE_FICHE", "ORIGINE_DEFAUT_NON_SOURCE", "COEFFICIENTS_TEMPERATURE",
    "REGIME_TT", "REGIME_TN", "REGIME_IT", "REGIMES_CONNUS",
    "COTE_DC", "COTE_AC", "COTE_COMMUN", "COTES_CONNUS",
    "NATURE_MATERIELLE", "NATURE_FONCTIONNELLE", "NATURES_CONNUES",
    "STATUT_OK", "STATUT_ALERTE", "STATUT_BLOQUANT", "STATUT_NON_VERIFIABLE",
    "STATUTS_CONNUS", "STATUTS_ALERTANTS",
    "VerdictElectrique", "DerogationVerdict",
    "libelles", "enregistrement_possible", "passer_outre",
]

# ------------------------------------------------------------------ constantes
#: Conditions STC : les Voc/Vmp/Isc/Imp d'une fiche module y sont donnés
#: (IEC 61215 — 1000 W/m², AM 1,5, température de cellule 25 °C).
TEMPERATURE_STC_C = 25.0

#: Température de cellule MINIMALE de dimensionnement (cas dimensionnant de la
#: borne HAUTE : le Voc monte quand il fait froid). −5 °C = hiver Maroc altitude.
#: Source : décision fondateur 30/10/2026 (D-ENF-SEUILS-DEFAUT) — défaut conservé,
#: utilisé seulement si la météo du site manque.
TEMP_FROID_DEFAUT_C = -5.0

#: Température de cellule MAXIMALE de dimensionnement (cas dimensionnant de la
#: borne BASSE : le Vmp chute quand le module chauffe). 70 °C = module en été.
#: Source : décision fondateur 30/10/2026 (D-ENF-SEUILS-DEFAUT) — défaut conservé,
#: utilisé seulement si la météo du site manque.
TEMP_CHAUD_DEFAUT_C = 70.0

#: Régimes de neutre (NF C 15-100 §312.2). Le TT est le régime des raccordements
#: BT au réseau de distribution public au Maroc comme en France.
REGIME_TT = "TT"
REGIME_TN = "TN"
REGIME_IT = "IT"
REGIMES_CONNUS = frozenset({REGIME_TT, REGIME_TN, REGIME_IT})

#: CÔTÉ d'un organe de protection — décidé PAR LE MOTEUR, jamais par une lecture
#: de texte en aval. C'est la correction du 24/08/2026 : la page de proposition
#: rangeait chaque organe d'un côté ou de l'autre en cherchant « dc » dans SA
#: DÉSIGNATION. Le jour où l'anticopie a fusionné les lignes du kit en un seul
#: « Kit de fixation, câblage et protection complet », l'heuristique a classé le
#: poste entier du côté alternatif et TOUS les organes continus (fusibles gPV,
#: parafoudre DC, sectionneur DC) ont disparu de la fiche technique du client,
#: pendant que le schéma unifilaire, lui, continuait de les dessiner. Un côté qui
#: se DÉDUIT d'un libellé est un côté qu'un changement de libellé fait changer.
COTE_DC = "dc"
COTE_AC = "ac"
#: Organes qui n'appartiennent EXCLUSIVEMENT à aucun des deux côtés : le coffret
#: AC/DC (une seule enveloppe pour les deux) et la mise à la terre (une seule
#: barrette pour toutes les masses). Les ranger de force d'un côté ferait
#: disparaître le coffret d'un dossier qui n'a qu'une ligne « protection DC ».
COTE_COMMUN = "commun"
COTES_CONNUS = frozenset({COTE_DC, COTE_AC, COTE_COMMUN})

#: CALX53 — l'ORIGINE d'un coefficient de température porté par une fiche
#: module. Deux valeurs, et deux seulement : la fiche produit l'a publié, ou
#: le calcul est tombé sur le DÉFAUT du noyau — auquel cas l'aval doit le
#: NOMMER au lieu de le faire passer pour une donnée constructeur.
ORIGINE_FICHE = "fiche"
ORIGINE_DEFAUT_NON_SOURCE = "defaut_non_source"

#: Les deux coefficients de température concernés, dans l'ordre où un verdict
#: les nomme. Ce sont les NOMS DE CHAMP de ``SpecModule`` : l'aval affiche
#: exactement la clé que l'utilisateur doit renseigner sur sa fiche produit.
COEFFICIENTS_TEMPERATURE = ("temp_coeff_voc_pct_c", "temp_coeff_pmax_pct_c")

#: CALX215 — la NATURE d'un dépassement, distincte de sa GRAVITÉ.
#: ``materielle`` = la configuration sort de la SPÉCIFICATION publiée par le
#: constructeur (l'appareil n'est pas garanti dans cet emploi) ;
#: ``fonctionnelle`` = l'appareil reste dans sa spécification mais l'énergie
#: se perd (écrêtage, MPPT hors plage, modules non câblés). La distinction
#: existait dans le calcul depuis l'incident DEV-202608-0016 mais ne
#: ressortait QUE par la liste où le message atterrissait : aucun code, aucune
#: nature, aucune sévérité nommée ne parvenait au consommateur.
NATURE_MATERIELLE = "materielle"
NATURE_FONCTIONNELLE = "fonctionnelle"
NATURES_CONNUES = frozenset({NATURE_MATERIELLE, NATURE_FONCTIONNELLE})

#: CALX215 — le STATUT d'un verdict. ``non_verifiable`` n'est PAS un ``ok``
#: déguisé : c'est l'aveu qu'une borne manque aux fiches, donc que le contrôle
#: n'a PAS eu lieu. Le confondre avec ``ok`` ferait passer un trou de fiche
#: pour une vérification réussie.
STATUT_OK = "ok"
STATUT_ALERTE = "alerte"
STATUT_BLOQUANT = "bloquant"
STATUT_NON_VERIFIABLE = "non_verifiable"
STATUTS_CONNUS = frozenset({STATUT_OK, STATUT_ALERTE, STATUT_BLOQUANT,
                            STATUT_NON_VERIFIABLE})

#: Les statuts qui alimentent la liste historique ``alertes`` : l'alerte
#: proprement dite ET la borne non vérifiable (qui s'y rendait déjà avant
#: CALX215). Les deux se lisent à l'écran, aucune n'arrête un enregistrement.
STATUTS_ALERTANTS = (STATUT_ALERTE, STATUT_NON_VERIFIABLE)


# ------------------------------------------------------------------ formatage
def fr(valeur, decimales=2):
    """Formatage FRANÇAIS d'un nombre : séparateur décimal virgule.

    Le moteur ne rédige jamais une phrase en dur : les motifs de refus, les
    alertes et la note de calcul sont GÉNÉRÉS à partir des nombres calculés.
    Ils doivent donc être lisibles en français (« 1,35 » et non « 1.35 »).
    """
    return ("%.*f" % (decimales, valeur)).replace(".", ",")


def fr_v(valeur, decimales=1):
    """« 812,5 V »."""
    return "%s V" % fr(valeur, decimales)


def fr_a(valeur, decimales=1):
    """« 13,8 A »."""
    return "%s A" % fr(valeur, decimales)


# ---------------------------------------------- température froide des chaînes
#: D-ACAL-80 (fondateur 23/11/2026) — LA règle de la température froide qui
#: borne la tension des chaînes, UNE pour le devis et le calepinage : le
#: minimum de l'année type du lieu ; sans épingle ni année type,
#: ``TEMP_FROID_DEFAUT_C``, dit comme supposé.
REGLE_FROID_DIMENSIONNEMENT = "minimum de l'année type du lieu"
SOURCE_FROID_ANNEE_TYPE = "tmy"


@dataclass(frozen=True)
class FroidDimensionnement:
    """La température froide retenue, sa source (``'tmy'`` ou ``None`` =
    supposée) et la phrase qui le dit."""

    valeur_c: float
    source: Optional[str]
    detail: str


def froid_de_dimensionnement(minimum_annee_type_c=None):
    """D-ACAL-80 — la température froide de dimensionnement d'un site.

    ``minimum_annee_type_c`` : le minimum de T2m de l'année type du lieu (lu
    par l'appelant, jamais ici : fonction PURE), ou ``None``."""
    try:
        valeur = float(minimum_annee_type_c)
    except (TypeError, ValueError):
        valeur = None
    if valeur is not None and math.isfinite(valeur):
        return FroidDimensionnement(valeur, SOURCE_FROID_ANNEE_TYPE, "froid : %s, %s °C" % (
            REGLE_FROID_DIMENSIONNEMENT, fr(valeur)))
    return FroidDimensionnement(TEMP_FROID_DEFAUT_C, None, (
        "froid : %s °C supposé — ni épingle ni année type du lieu (%s)" % (
            fr(TEMP_FROID_DEFAUT_C, 1), REGLE_FROID_DIMENSIONNEMENT)))


# --------------------------------------------------------------- spécifications
@dataclass(frozen=True)
class SpecModule:
    """Fiche électrique d'un module PV (valeurs STC de la fiche constructeur).

    ``temp_coeff_pmax_pct_c`` sert AUSSI de coefficient de dérive du Vmp : les
    fiches constructeur publient β(Voc) et γ(Pmax), rarement un coefficient Vmp
    propre, et pour le silicium cristallin γ(Pmax) en est la meilleure
    approximation disponible (c'est exactement la convention du calcul historique
    ``apps/ventes/solar_design.py``, qui nommait ce coefficient ``temp_coeff_vmp``).
    """

    vmp_v: float
    voc_v: float
    isc_a: float
    imp_a: float
    pmax_wc: float
    #: β(Voc) en %/°C, NÉGATIF — le Voc MONTE quand il fait froid.
    #: Source : décision fondateur 30/10/2026 (D-ENF-SEUILS-DEFAUT) — défaut conservé,
    #: utilisé seulement si la fiche produit manque.
    temp_coeff_voc_pct_c: float = -0.27
    #: γ(Pmax) en %/°C, NÉGATIF — sert de coefficient de dérive du Vmp.
    #: Source : décision fondateur 30/10/2026 (D-ENF-SEUILS-DEFAUT) — défaut conservé,
    #: utilisé seulement si la fiche produit manque.
    temp_coeff_pmax_pct_c: float = -0.35
    #: Désignation COMMERCIALE du module (« Canadien Solar 710 Wc ») — purement
    #: descriptive, elle ne participe à AUCUN calcul : elle sert à ce qu'un
    #: schéma unifilaire NOMME le matériel au lieu d'écrire « Champ PV ».
    designation: str = ""
    #: CALX53 — les coefficients de température dont l'origine est DÉCLARÉE
    #: comme venant de la fiche produit (noms de champ, cf.
    #: ``COEFFICIENTS_TEMPERATURE``). Tout coefficient absent de ce tuple a
    #: pris le DÉFAUT ci-dessus : il n'est SOURCÉ par rien, et l'aval doit le
    #: nommer plutôt que de le présenter comme une donnée constructeur.
    #: Tuple (et non dict) pour que ``EntreeElectrique`` reste hachable.
    coefficients_sources: Tuple[str, ...] = ()

    @property
    def temp_coeff_vmp_pct_c(self):
        """Coefficient de dérive du Vmp — cf. docstring de la classe."""
        return self.temp_coeff_pmax_pct_c

    def origine_coefficient(self, nom):
        """``ORIGINE_FICHE`` ou ``ORIGINE_DEFAUT_NON_SOURCE`` pour ce champ."""
        return (ORIGINE_FICHE if nom in self.coefficients_sources
                else ORIGINE_DEFAUT_NON_SOURCE)

    @property
    def coefficients_non_sources(self):
        """Les coefficients de température qui ont pris le défaut du noyau.

        Vide = les deux viennent de la fiche. Aucune valeur n'est remplacée
        ni omise pour autant : le calcul continue avec le défaut documenté,
        mais il ne peut plus passer pour une donnée constructeur.
        """
        return tuple(nom for nom in COEFFICIENTS_TEMPERATURE
                     if nom not in self.coefficients_sources)

    def tension_voc_a(self, temperature_c):
        """Voc à une température de cellule donnée (dérive linéaire)."""
        return _tension_a_temperature(
            self.voc_v, self.temp_coeff_voc_pct_c, temperature_c)

    def tension_vmp_a(self, temperature_c):
        """Vmp à une température de cellule donnée (dérive linéaire)."""
        return _tension_a_temperature(
            self.vmp_v, self.temp_coeff_vmp_pct_c, temperature_c)


def _tension_a_temperature(v_stc, coeff_pct_par_c, temperature_c):
    """Tension à ``temperature_c`` depuis une tension STC (25 °C).

    ``coeff_pct_par_c`` est en %/°C (négatif) : à FROID (température < 25 °C)
    l'écart est négatif, le produit redevient positif, donc la tension MONTE.
    C'est le cas dimensionnant de la borne haute (sécurité matériel).
    """
    ecart = temperature_c - TEMPERATURE_STC_C
    return v_stc * (1.0 + (coeff_pct_par_c / 100.0) * ecart)


@dataclass(frozen=True)
class SpecOnduleur:
    """Fenêtre de fonctionnement d'un onduleur (fiche constructeur).

    ``v_max_abs`` est la tension DC MAXIMALE ABSOLUE : la dépasser détruit
    l'appareil, c'est la seule borne dont le franchissement est BLOQUANT et non
    une simple perte de production.
    """

    n_mppt: int
    mppt_v_min: float
    mppt_v_max: float
    v_max_abs: float
    #: Courant d'entrée maximal ADMISSIBLE par entrée MPPT (A) — c'est la
    #: borne de FONCTIONNEMENT : au-delà, l'onduleur écrête en permanence. Elle
    #: se compare à la somme des **Imp** des chaînes de l'entrée (le courant
    #: réellement soutiré au point de puissance maximale), pas à leur Isc.
    i_max_mppt_a: float
    ac_kw: float
    #: 1 = monophasé 230 V, 3 = triphasé 400 V (NF C 15-100).
    phases: int = 1
    #: Rendement européen (%) — pondération EN 50530 des points de charge.
    #: AUCUN calcul du moteur ne le consomme : c'est une valeur PUBLIÉE. Elle
    #: reste donc ``None`` tant qu'une fiche constructeur ne la donne pas —
    #: un rendement par défaut imprimé sur une pièce technique se lirait comme
    #: une caractéristique vérifiée de l'appareil.
    rendement_euro_pct: Optional[float] = None
    #: Tension de DÉMARRAGE (V). À défaut, le bas de plage MPPT fait foi.
    v_demarrage_v: Optional[float] = None
    #: Courant de COURT-CIRCUIT maximal admissible par entrée MPPT (A) — borne
    #: MATÉRIELLE, distincte et toujours plus haute que ``i_max_mppt_a`` sur
    #: les fiches qui publient les deux (Deye SG05LP3 : 26 A / Isc 39 A). À
    #: défaut, ``i_max_mppt_a`` fait foi : c'est le repli PRUDENT, jamais une
    #: borne inventée plus permissive que ce que la fiche garantit.
    isc_max_mppt_a: Optional[float] = None
    #: Désignation COMMERCIALE de l'appareil (« Deye SUN-10K-SG05LP3 ») —
    #: purement descriptive, elle ne participe à AUCUN calcul : elle sert à ce
    #: qu'un schéma unifilaire NOMME le matériel au lieu d'écrire « Onduleur ».
    designation: str = ""
    #: CALX213 — puissance APPARENTE maximale de sortie (kVA), telle que la
    #: fiche la publie (champ ``s_max_kva`` de CALX60). Un appareil dont la
    #: puissance apparente est inférieure à sa puissance active nominale est
    #: BRIDÉ : ça ne casse rien, ça plafonne l'injection. ``None`` = la fiche
    #: ne la publie pas ⇒ AUCUN contrôle, jamais un repli sur ``ac_kw``.
    s_max_kva: Optional[float] = None
    #: CALX213 — puissance CRÊTE d'entrée maximale (kWc) admise par le
    #: constructeur (champ ``dc_max_kwc`` de CALX60). La dépasser sort de la
    #: SPÉCIFICATION de l'appareil, au même titre qu'un Isc cumulé au-dessus
    #: de ``isc_max_mppt_a``. ``None`` = non publiée ⇒ aucun contrôle.
    dc_max_kwc: Optional[float] = None
    #: ACAL661 — ``False`` = la fiche dit les entrées MPPT NON indépendantes :
    #: une seule entrée LOGIQUE (un suiveur). ``None`` = non publié ⇒ les
    #: ``n_mppt`` entrées restent indépendantes (comportement d'avant).
    mppt_independants: Optional[bool] = None
    #: D-HYB-1 (fondateur 24/11/2026 : « un produit se reconnaît à son rôle et à sa
    #: fiche avant son nom ») — le rôle de devis DÉCLARÉ ou de CATÉGORIE du produit
    #: (« onduleur_hybride », « onduleur_reseau »…) ; ``""`` = non dit : la fiche,
    #: puis le nom, disent si l'appareil est hybride (``onduleurs.onduleur_est_hybride``).
    role: str = ""
    #: D-HYB-1 — la famille d'onduleur AUTRE qu'hybride que le classifieur du catalogue lit
    #: dans le NOM (« onduleur_offgrid », « micro_onduleur »), ``""`` sinon : un onduleur-
    #: chargeur hors réseau ou un micro-onduleur qui publie un port batterie n'est pas hybride.
    famille_par_nom: str = ""
    #: Le PORT BATTERIE publié par la fiche (kW) : un onduleur qui en publie un est
    #: hybride. Ne participe à aucun autre calcul du noyau.
    bat_max_charge_kw: Optional[float] = None
    bat_max_decharge_kw: Optional[float] = None
    #: ACAL633 / lot 50 — N onduleurs acceptés, ``n_mppt`` vaut N × les entrées du modèle : ``mppt_par_onduleur``
    #: est le nombre d'entrées d'UN exemplaire, pour qu'une phrase dise l'entrée SAISIE (« entrée MPPT 1 de
    #: l'onduleur 2 ») et jamais le numéro global (« 3 ») qui ne sert que de clé. ``None`` = un seul onduleur.
    mppt_par_onduleur: Optional[int] = None
    #: Tension assignée (V) du sectionneur et du parafoudre DC INTÉGRÉS à l'appareil (fiche), jamais
    #: du fusible. ``None`` = non déclarée.
    prot_dc_integrees_v: Optional[float] = None

    @property
    def tension_demarrage_v(self):
        """Tension de démarrage effective — repli sur le bas de plage MPPT."""
        if self.v_demarrage_v is None:
            return self.mppt_v_min
        return self.v_demarrage_v

    @property
    def courant_isc_max_a(self):
        """Isc admissible par entrée MPPT — repli PRUDENT sur ``i_max_mppt_a``."""
        if self.isc_max_mppt_a is None:
            return self.i_max_mppt_a
        return self.isc_max_mppt_a


#: D-HYB-1 (26/11/2026) — les champs de :class:`SpecOnduleur` qui ne servent qu'à
#: RECONNAÎTRE un hybride. Ils restent HORS de toute empreinte d'entrée : sans quoi
#: chaque ``electrical_design`` rangé — devis envoyés compris — changerait
#: d'empreinte et serait recalculé à sa prochaine lecture (« un devis envoyé garde
#: ce que le client a reçu »).
CHAMPS_SPEC_ONDULEUR_HORS_EMPREINTE = ("role", "famille_par_nom", "bat_max_charge_kw", "bat_max_decharge_kw",
                                       "mppt_par_onduleur")


def onduleur_et_entree(mppt, par_onduleur):
    """``(n° d'onduleur, n° d'entrée sur cet onduleur)`` de l'entrée MPPT GLOBALE ``mppt`` (1-indexée),
    ``par_onduleur`` entrées par exemplaire — LA décomposition (ACAL633), lue par l'affectation et les phrases."""
    return (mppt - 1) // par_onduleur + 1, (mppt - 1) % par_onduleur + 1


def libelle_entree_mppt(mppt, onduleur, courte=False):
    """« entrée MPPT m de l'onduleur o » (plusieurs onduleurs) ou « entrée MPPT m » : le numéro SAISI,
    jamais le numéro global, clé interne du regroupement des chaînes en parallèle. ``courte`` (lot 51) : la
    forme de l'amorce du schéma, « Ond. o · MPPT m » ou « MPPT m » — LA seule étiquette, deux longueurs."""
    par = getattr(onduleur, 'mppt_par_onduleur', None)
    if not par or int(onduleur.n_mppt) <= par:
        return ("MPPT %d" if courte else "entrée MPPT %d") % mppt
    numero, entree = onduleur_et_entree(mppt, par)
    return ("Ond. %d · MPPT %d" % (numero, entree) if courte
            else "entrée MPPT %d de l'onduleur %d" % (entree, numero))


def spec_onduleur_pour_empreinte(onduleur):
    """Le ``dataclasses.asdict`` d'un :class:`SpecOnduleur` SANS
    :data:`CHAMPS_SPEC_ONDULEUR_HORS_EMPREINTE` : exactement les clés d'avant D-HYB-1."""
    from dataclasses import asdict

    return {cle: valeur for cle, valeur in asdict(onduleur).items()
            if cle not in CHAMPS_SPEC_ONDULEUR_HORS_EMPREINTE
            # Non déclarée : la clé n'existe pas, l'empreinte reste celle d'avant.
            and not (cle == "prot_dc_integrees_v" and valeur is None)}


@dataclass(frozen=True)
class GroupePan:
    """Un PAN de toiture : les modules d'une même orientation.

    Un pan n'est JAMAIS mélangé à un autre sur une même entrée MPPT : deux
    orientations différentes n'atteignent pas leur point de puissance maximale
    au même instant, et le MPPT commun suivrait le plus faible des deux toute
    la journée (perte permanente, invisible au bordereau).
    """

    label: str
    nb_modules: int
    azimut_deg: float
    inclinaison_deg: float


@dataclass(frozen=True)
class TransformateurMt:
    """CIQ664 — un transformateur MT/BT RELEVÉ au poste de livraison.

    ``nb`` unités de ``kva`` chacune ; ``rapport`` (« 20 kV / 400 V ») n'est
    renseigné que s'il a été relevé — jamais déduit d'un niveau de tension.
    """

    nb: int
    kva: float
    rapport: str = ""


@dataclass(frozen=True)
class EtageMt:
    """CIQ664 — l'ÉTAGE MOYENNE TENSION d'un site livré en MT (facultatif).

    Renseigné UNIQUEMENT depuis un relevé de visite MT VALIDÉ (CIQ660, transmis
    par le moteur C&I) : le moteur électrique ne l'invente jamais. Il ne porte
    que des FAITS relevés — aucune valeur électrique n'est supposée ici, et les
    blocs que le schéma en tire sont dessinés « à confirmer » tant qu'aucune
    règle sourcée ne les fixe.

    ``injection_limitee`` : posé par l'appelant quand la SORTIE du moteur C&I
    indique une injection limitée (CIQ2) ; le bloc « limiteur d'injection »
    n'apparaît que dans ce cas. ``compteur_production`` : un compteur de
    production MT a été relevé.
    """

    transformateurs: Tuple[TransformateurMt, ...] = ()
    cellule: str = ""
    compteur_production: bool = False
    injection_limitee: bool = False


@dataclass(frozen=True)
class OnduleurImpose:
    """UN appareil et ses chaînes imposées : ``entrees`` = ``((mppt, nombre de
    chaînes, modules par chaîne), …)``, ``mppt`` compté sur CET appareil."""

    onduleur: SpecOnduleur
    entrees: Tuple[Tuple[int, int, int], ...] = ()


@dataclass(frozen=True)
class EntreeElectrique:
    """ENTRÉE COMPLÈTE du moteur — tout ce dont le calcul a besoin, rien de plus.

    Aucun modèle Django, aucun devis, aucun prix : l'adaptateur applicatif
    (``apps.ventes`` / ``apps.calepinage``) construit cette structure et lit le
    ``ResultatElectrique``. C'est ce qui rend le moteur testable sans base.
    """

    module: SpecModule
    onduleur: SpecOnduleur
    #: Un groupe par PAN — jamais deux orientations dans un même groupe.
    groupes: Tuple[GroupePan, ...] = ()
    #: Longueur de la liaison DC (m) — champ → onduleur, aller simple.
    dc_m: float = 0.0
    #: Longueur de la liaison AC (m) — onduleur → tableau, aller simple.
    ac_m: float = 0.0
    #: 1 = monophasé 230 V, 3 = triphasé 400 V.
    phases: int = 1
    #: Régime de neutre (NF C 15-100) — TT par défaut pour les constructeurs
    #: qui le DÉCIDENT (le devis passe toujours un régime explicite).
    #: ACAL152 — ``None``/``""`` veut dire « NON PRÉCISÉ » : aucune protection
    #: différentielle n'est alors décidée, et l'omission est nommée. Le
    #: calepinage passe ``None`` tant que le régime n'est pas SAISI.
    regime: Optional[str] = REGIME_TT
    batterie: bool = False
    #: Identité du parc de stockage — descriptive, jamais calculatoire (le
    #: booléen ``batterie`` ci-dessus reste la seule chose qui pilote les
    #: règles). Elle existe pour que le bloc « Batterie » du schéma NOMME le
    #: matériel et son énergie au lieu d'écrire « stockage DC ».
    batterie_designation: str = ""
    batterie_kwh: float = 0.0
    batterie_v_nominal: float = 0.0
    #: P96-02 — le nombre de packs, pour que le bordereau COMPTE la batterie
    #: (``0`` : non transmis, elle n'est pas comptée).
    batterie_unites: int = 0
    #: P94-02 — le détail quand le parc réunit plusieurs fiches : un triplet
    #: ``(désignation, unités, kWh)`` par batterie, une ligne de bordereau
    #: chacun ; vide, les trois champs ci-dessus décrivent la seule batterie.
    batterie_lignes: tuple = ()
    temp_froid_c: float = TEMP_FROID_DEFAUT_C
    temp_chaud_c: float = TEMP_CHAUD_DEFAUT_C
    #: CALX214 — la PROVENANCE des deux températures ci-dessus, telle que
    #: l'adaptateur applicatif l'établit (relevé de site, série météo type),
    #: et la mention qui accompagne une température non sourcée. Le moteur ne
    #: les interprète pas : il les RECOPIE sur chaque verdict de tension, pour
    #: qu'un contrôle publié dise à quelle température il a été évalué et d'où
    #: elle vient. Absentes, les verdicts d'aujourd'hui sont inchangés.
    temp_source: Optional[str] = None
    temp_mention: str = ""
    # ── contraintes optionnelles ──────────────────────────────────────────────
    #: Plafond de puissance CRÊTE raccordable sur UN onduleur (règle de dossier).
    plafond_kwc_par_onduleur: Optional[float] = None
    #: Longueur de chaîne IMPOSÉE — acceptée seulement si la physique l'admet.
    longueur_chaine_forcee: Optional[int] = None
    #: Site en zone KÉRAUNIQUE (densité de foudroiement élevée) — impose le
    #: parafoudre quelle que soit la longueur de liaison (UTE C 15-712-1 §7 :
    #: le critère de longueur critique dépend de la densité d'arcs Ng).
    zone_keraunique: bool = False
    #: Décision fondateur 19/08/2026 — la PRISE DE TERRE (piquet + barrette de
    #: coupure) n'est PLUS posée par défaut : le client est réputé déjà équipé,
    #: et la fournir sans le dire la facturerait en silence. ``False`` par
    #: défaut = service EN SUS, à cocher explicitement (``True``) quand le
    #: dossier doit la vendre. Ça ne change RIEN à l'obligation normative de
    #: mise à la terre elle-même (NF C 15-100 §542) : à défaut de ce booléen,
    #: le moteur pose une JUSTIFICATION de vérification (note de calcul) au
    #: lieu de fournir l'organe — cf. ``core.electrique.protections``.
    inclure_prise_terre: bool = False
    #: CIQ664 — l'étage MOYENNE TENSION d'un site livré en MT, relevé et
    #: VALIDÉ en visite (CIQ660). ``None`` (défaut) = site BT : le schéma est
    #: alors octet pour octet celui d'avant.
    etage_mt: Optional[EtageMt] = None
    #: Chaînes de longueurs DIFFÉRENTES d'une entrée MPPT à l'autre (les
    #: chaînes en parallèle sur une MÊME entrée restent égales) — essayées
    #: SEULEMENT quand la partition égale d'un pan ne tient pas (aucune
    #: partition égale, Isc publié ou Imp d'entrée dépassé). ``False`` (défaut)
    #: = la répartition d'avant, octet pour octet : le devis (``apps.ventes``)
    #: ne la demande pas, seul le calepinage la demande. Hors de toute
    #: empreinte d'entrée (``electrical_service._empreinte`` énumère ses clés).
    chaines_inegales_entre_entrees: bool = False
    #: D-ACAL-139 — la même répartition, essayée SEULEMENT quand la partition
    #: égale est BLOQUANTE ou laisse des modules hors chaîne (Isc publié
    #: dépassé, modules non câblés) — jamais pour une simple ALERTE
    #: d'écrêtage (Imp d'entrée) : c'est la règle du DEVIS. Le calepinage pose
    #: ``chaines_inegales_entre_entrees`` (déclencheur plus large, écrêtage
    #: compris). Hors de toute empreinte d'entrée, comme le précédent.
    chaines_inegales_sur_bloquant_seul: bool = False
    #: Tensions assignées de l'appareillage DC du catalogue de la société :
    #: ``((organe, volts), …)``, organe parmi sectionneur, parafoudre, fusible.
    #: Vide = le seul matériel courant de 1000 V DC (``tensions_dc``).
    tensions_organes_dc: tuple = ()
    #: Les chaînes que l'appelant VEND déjà (devis commercial ou industriel) :
    #: un :class:`OnduleurImpose` par appareil. Vide (défaut) = le moteur
    #: conçoit ses chaînes, octet pour octet comme avant ; sinon il pose
    #: celles-ci (``core.electrique.chaines_imposees``) et les contrôle.
    onduleurs_imposes: Tuple[OnduleurImpose, ...] = ()
    #: ``((libellé de pan, °C), …)`` : la température de cellule par forte chaleur de la pose réelle d'un pan, à la
    #: place de ``temp_chaud_c``. Vide (défaut) : tous les pans à ``temp_chaud_c``. Hors de toute empreinte d'entrée
    #: (posé sur ``GroupePan``, il aurait périmé la conception rangée de chaque devis).
    temps_chaudes_par_pan: tuple = ()

    @property
    def nb_modules(self):
        return sum(g.nb_modules for g in self.groupes)

    @property
    def puissance_kwc(self):
        return self.nb_modules * self.module.pmax_wc / 1000.0

    @property
    def tension_reseau_v(self):
        """230 V en monophasé, 400 V en triphasé (réseau BT)."""
        return 400.0 if int(self.phases or 1) == 3 else 230.0

    @property
    def facteur_phases(self):
        """√3 en triphasé, 1 en monophasé — facteur de la formule de courant."""
        return math.sqrt(3.0) if int(self.phases or 1) == 3 else 1.0


# ------------------------------------------------------------------- résultats
@dataclass(frozen=True)
class Chaine:
    """Une chaîne série calculée, RATTACHÉE à son pan et à son entrée MPPT."""

    repere: str
    pan: str
    nb_modules: int
    mppt: int
    voc_froid_v: float
    vmp_froid_v: float
    vmp_chaud_v: float
    vmp_stc_v: float
    isc_a: float
    imp_a: float
    puissance_kwc: float


@dataclass(frozen=True)
class Protection:
    """Un organe de protection EXIGÉ par une règle, qui reste CITÉE.

    ``regle_source`` n'est pas décoratif : un bureau de contrôle demande sur
    quelle règle repose un calibre, et une protection sans source est une
    protection que personne ne sait défendre.
    """

    repere: str
    designation: str
    calibre: str
    quantite: int
    regle_source: str
    #: ``COTE_DC`` / ``COTE_AC`` / ``COTE_COMMUN`` — le côté est une PROPRIÉTÉ
    #: de l'organe, posée par la règle qui l'a retenu (cf. le bandeau des côtés
    #: plus haut). Défaut ``COTE_COMMUN`` : un organe dont personne n'a tranché
    #: le côté reste visible des deux côtés plutôt que d'en disparaître.
    cote: str = COTE_COMMUN


@dataclass(frozen=True)
class Cable:
    """Un câble dimensionné : section RETENUE + les deux critères qui l'imposent.

    Les deux critères sont publiés côte à côte (échauffement ``iz_a`` et chute
    de tension ``chute_tension_pct``) parce que c'est le PLUS CONTRAIGNANT des
    deux qui a choisi la section — le lecteur doit voir lequel.
    """

    repere: str
    designation: str
    section_mm2: float
    longueur_m: float
    nb_conducteurs: int
    ib_a: float
    in_a: Optional[float]
    iz_a: float
    chute_tension_pct: float
    chute_cible_pct: float
    chute_max_pct: float
    conforme: bool
    critere_dimensionnant: str
    regle_source: str


@dataclass(frozen=True)
class LigneNomenclature:
    """Une ligne de bordereau : QUANTITÉ et SPÉCIFICATION, JAMAIS un prix.

    CALX246 — ``produit_id`` / ``reference`` rattachent la ligne à un ARTICLE
    du catalogue. Ils sont renseignés par la table de correspondance SOCIÉTÉ
    (réglage ``correspondances_nomenclature``) et valent ``None`` sans
    correspondance : un magasinier préfère une ligne sans code article à une
    ligne rattachée au mauvais. Ils ne portent ni prix, ni fournisseur, ni
    stock — seulement l'identifiant et la référence lisible.
    """

    categorie: str
    designation: str
    #: ``None`` : câble de longueur non calculée (demandé par le calepinage).
    quantite: Optional[float]
    unite: str
    spec: str = ""
    produit_id: Optional[int] = None
    reference: Optional[str] = None


@dataclass(frozen=True)
class Ratio:
    """Un ratio PUBLIÉ AVEC SES BORNES — un nombre nu ne se relit pas.

    Le moteur publie DEUX ratios inverses l'un de l'autre car les deux
    conventions coexistent dans le dossier : DC/AC (convention onduleuriste,
    borne usuelle 1,35, alerte au-delà de 1,5) et AC/DC (convention CPS des
    marchés publics, fourchette 0,75-1,00). Ils sortent du MÊME calcul.
    """

    nom: str
    valeur: Optional[float]
    borne_min: Optional[float] = None
    borne_max: Optional[float] = None
    seuil_alerte: Optional[float] = None
    dans_bornes: bool = True

    @property
    def texte(self):
        if self.valeur is None:
            return "—"
        return fr(self.valeur, 2)

    @property
    def fourchette_texte(self):
        """« fourchette 0,75-1,00 » / « borne usuelle 1,35, alerte au-delà de 1,50 »."""
        morceaux = []
        if self.borne_min is not None and self.borne_max is not None:
            morceaux.append("fourchette %s-%s"
                            % (fr(self.borne_min, 2), fr(self.borne_max, 2)))
        elif self.borne_max is not None:
            morceaux.append("borne usuelle %s" % fr(self.borne_max, 2))
        elif self.borne_min is not None:
            morceaux.append("borne basse %s" % fr(self.borne_min, 2))
        if self.seuil_alerte is not None:
            morceaux.append("alerte au-delà de %s" % fr(self.seuil_alerte, 2))
        return ", ".join(morceaux)


@dataclass(frozen=True)
class Conformite:
    """Verdict de conformité — un BLOQUANT arrête le dossier, une ALERTE non.

    La distinction est la raison d'être de cette structure : dépasser la tension
    maximale absolue d'un onduleur détruit du matériel (bloquant), un ratio DC/AC
    un peu haut coûte quelques kWh d'écrêtage (alerte).
    """

    conforme: bool = True
    bloquants: Tuple[str, ...] = ()
    alertes: Tuple[str, ...] = ()

    @property
    def bloquant(self):
        return bool(self.bloquants)

    @property
    def alerte(self):
        """Le message affiché en tête : le premier bloquant, sinon la 1re alerte."""
        if self.bloquants:
            return self.bloquants[0]
        if self.alertes:
            return self.alertes[0]
        return ""


@dataclass(frozen=True)
class VerdictElectrique:
    """CALX215 — UN verdict, nommé : quel contrôle, quelle nature, quelle borne.

    Avant, le moteur ne publiait que des PHRASES, rangées dans ``bloquants`` ou
    dans ``alertes`` : la liste d'arrivée était la seule chose qui disait la
    gravité, et RIEN ne disait la nature (spécification constructeur franchie
    contre production dégradée), ni quel chiffre a été comparé à quoi. Un
    consommateur ne pouvait donc ni filtrer, ni traduire, ni tracer une
    dérogation.

    * ``code`` — identifiant STABLE du contrôle (``CH_VOC_FROID_AU_DESSUS_V_MAX``),
      unique dans tout le moteur : c'est par lui qu'un test, un écran ou un
      journal désignent un verdict, jamais par sa position dans une liste ni
      par un morceau de sa phrase ;
    * ``nature`` — ``materielle`` / ``fonctionnelle`` (cf. le bandeau plus haut) ;
    * ``statut`` — ``bloquant`` / ``alerte`` / ``non_verifiable`` / ``ok`` ;
    * ``libelle`` — la phrase FRANÇAISE, mot pour mot celle d'avant CALX215 :
      les listes historiques s'en déduisent sans qu'aucun aval ne bouge ;
    * ``borne`` / ``valeur`` — le chiffre PUBLIÉ et le chiffre CALCULÉ qui lui a
      été comparé, ``None`` quand le contrôle ne compare pas deux nombres (une
      borne absente des fiches n'est jamais remplacée par un chiffre) ;
    * ``source`` — d'OÙ vient la borne (fiche constructeur, règle de dossier,
      décision fondateur) : une borne sans source est une borne indéfendable.
    """

    code: str
    nature: str
    statut: str
    libelle: str
    borne: Optional[float] = None
    valeur: Optional[float] = None
    source: str = ""
    # ── CALX214 : LA TEMPÉRATURE QUI A SERVI, CONTRÔLE PAR CONTRÔLE ─────────
    #
    # Une borne de tension n'a de sens qu'À UNE TEMPÉRATURE : « Voc 620 V »
    # ne veut rien dire sans « à −5 °C ». Les quatre contrôles de tension
    # citaient bien leur température DANS LEUR PHRASE, mais aucun champ ne
    # disait laquelle avait servi ni d'où elle venait — impossible de filtrer,
    # de traduire ou de contester. PV*SOL publie explicitement ses trois
    # températures de contrôle (https://help.valentin-software.com/pvsol/en/
    # pages/inverters/configuration-check/) ; la pratique est citée, ses
    # valeurs ne deviennent aucun défaut ici.
    #
    #: La température (°C) À LAQUELLE ce contrôle a été évalué. ``None`` quand
    #: le contrôle ne dépend d'aucune température (courant, répartition).
    temperature_c: Optional[float] = None
    #: D'où vient cette température : relevé de site, série météo type, ou
    #: ``None`` — aucune source établie. Jamais un libellé inventé.
    temperature_source: Optional[str] = None
    #: La mention qui accompagne OBLIGATOIREMENT une température non sourcée,
    #: telle que l'applicatif la rédige (``services/electrique.py``
    #: ``MENTION_NON_SOURCEE``). Vide quand la source est établie — ce module
    #: ne fabrique aucun texte de repli, il transporte celui qu'on lui donne.
    temperature_mention: str = ""

    @property
    def est_bloquant(self):
        """Seul un BLOQUANT arrête l'enregistrement d'une conception."""
        return self.statut == STATUT_BLOQUANT

    @property
    def est_ok(self):
        """VRAI pour le seul statut ``ok``.

        ``non_verifiable`` rend ``False`` : le contrôle n'a pas eu lieu, ce
        n'est pas un contrôle réussi.
        """
        return self.statut == STATUT_OK


@dataclass(frozen=True)
class DerogationVerdict:
    """Une alerte PASSÉE OUTRE, tracée pour être relisible (CALX215).

    OpenSolar pose la règle en toutes lettres — les alertes sont une guidance,
    le concepteur garde la décision finale — mais une décision qui ne laisse
    aucune trace n'est pas relisible six mois plus tard. Le noyau produit donc
    l'ENREGISTREMENT (qui, quand, pourquoi) ; c'est l'applicatif qui l'écrit
    dans le fil du calepinage.
    """

    code: str
    libelle: str
    auteur: str
    horodatage: object
    motif: str

    @property
    def texte(self):
        """La ligne FRANÇAISE à écrire dans le fil, telle quelle."""
        return ("alerte « %s » passée outre par %s le %s — motif : %s"
                % (self.libelle, self.auteur,
                   self.horodatage.isoformat(), self.motif))


def libelles(verdicts, statuts):
    """Les libellés des verdicts de ces ``statuts``, DANS L'ORDRE D'ÉMISSION.

    C'est la seule fabrique des listes historiques ``bloquants``/``alertes`` :
    elles ne sont plus alimentées en parallèle des objets, elles en DÉRIVENT —
    donc elles ne peuvent plus diverger d'eux.
    """
    retenus = frozenset(statuts if not isinstance(statuts, str) else (statuts,))
    return tuple(verdict.libelle for verdict in verdicts
                 if verdict.statut in retenus)


def enregistrement_possible(verdicts):
    """``(possible, codes_bloquants)`` — une ALERTE n'a jamais arrêté personne.

    Règle CALX215 : seul un verdict de statut ``bloquant`` empêche
    d'enregistrer une conception. Une alerte (et *a fortiori* une borne non
    vérifiable) laisse passer, à charge pour l'applicatif de tracer la
    dérogation avec ``passer_outre``.
    """
    codes = tuple(verdict.code for verdict in verdicts if verdict.est_bloquant)
    return (not codes, codes)


def passer_outre(verdict, *, auteur, horodatage, motif):
    """La trace de dérogation d'UNE alerte — fonction PURE, n'écrit rien.

    ``horodatage`` est un ``datetime`` AVISÉ (``tzinfo`` posé) : un instant sans
    fuseau relu depuis un autre fuseau ne désigne plus le même moment, et cette
    trace a vocation à être opposable.

    Lève ``ValueError`` en NOMMANT le champ fautif dans trois cas, parce qu'une
    dérogation muette vaut moins que pas de dérogation : verdict bloquant (on
    ne passe pas outre un dépassement de spécification), auteur vide, motif
    vide.
    """
    if verdict.est_bloquant:
        raise ValueError(
            "verdict « %s » de statut bloquant : un bloquant ne se passe pas "
            "outre, il se corrige" % verdict.code)
    if not (auteur or "").strip():
        raise ValueError("auteur : une dérogation sans auteur n'est pas "
                         "relisible")
    if not (motif or "").strip():
        raise ValueError("motif : une dérogation sans motif saisi n'est pas "
                         "relisible")
    if getattr(horodatage, "tzinfo", None) is None:
        raise ValueError("horodatage : un instant sans fuseau ne désigne pas "
                         "un moment opposable")
    return DerogationVerdict(
        code=verdict.code, libelle=verdict.libelle, auteur=auteur.strip(),
        horodatage=horodatage, motif=motif.strip())


@dataclass(frozen=True)
class ResultatElectrique:
    """SORTIE COMPLÈTE du moteur — tout ce qu'un dossier technique consomme."""

    chaines: Tuple[Chaine, ...] = ()
    conformite: Conformite = field(default_factory=Conformite)
    ratio_dc_ac: Optional[Ratio] = None
    ratio_ac_dc: Optional[Ratio] = None
    protections: Tuple[Protection, ...] = ()
    cables: Tuple[Cable, ...] = ()
    bom: Tuple[LigneNomenclature, ...] = ()
    note: Tuple[str, ...] = ()
    #: Les organes que la règle ne tranche pas, faute d'une longueur relevée
    #: (``protections.OrganeAConfirmer``) : jamais dans ``protections``.
    a_confirmer: Tuple = ()
    #: Projection PRÊTE À AFFICHER pour les tiroirs de l'écran (PV38).
    #: NB : ``default_factory`` obligatoire — Python 3.11 (la CI) refuse un
    #: ``MappingProxyType`` comme défaut direct de dataclass (3.12+ l'accepte,
    #: d'où le vert local trompeur).
    tiroirs: Mapping = field(default_factory=lambda: MappingProxyType({}))
    version_moteur: str = ""
    schema_version: int = 0

    @property
    def puissance_kwc(self):
        return sum(c.puissance_kwc for c in self.chaines)

    @property
    def nb_chaines(self):
        return len(self.chaines)
