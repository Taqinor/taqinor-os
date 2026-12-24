# -*- coding: utf-8 -*-
"""PV36 — sections de câble : DEUX critères, et on dit lequel a tranché.

Une section n'est jamais choisie par un seul critère. Elle doit satisfaire :

1. **l'échauffement** — le courant admissible du câble (Iz) doit tenir le
   courant que la protection laisse passer, d'où la chaîne
   ``Ib ≤ In ≤ Iz`` (NF C 15-100 §433.1) : le courant d'emploi sous le calibre
   de protection, le calibre sous le courant admissible du câble. Une seule des
   deux inégalités qui saute et le câble chauffe avant que la protection ne
   coupe ;
2. **la chute de tension** — ``u = 2 × ρ × L × I / S`` en continu et en
   monophasé, ``u = √3 × ρ × L × I / S`` en triphasé (le facteur 2 est le
   trajet ALLER-RETOUR ; en triphasé les trois phases se compensent, d'où √3).

La section retenue est la plus petite qui satisfait les DEUX, et le résultat
NOMME celui qui a tranché : sur une longue liaison c'est presque toujours la
chute de tension, pas l'échauffement — un lecteur qui l'ignore croit pouvoir
descendre d'une section.

Toutes les valeurs normatives portent leur source. Les barèmes d'intensité
admissible supposent la méthode de pose de référence indiquée : un groupement de
circuits ou une ambiance chaude leur applique des facteurs de correction qui
relèvent de l'étude d'exécution, hors moteur.
"""

import math
from dataclasses import dataclass
from typing import Optional, Tuple

from core.electrique.tensions_dc import texte_cable
from core.electrique.types import Cable, fr, fr_a

__all__ = [
    "SECTIONS_MM2", "AMPACITE_H1Z2Z2K", "AMPACITE_U1000R2V_MONO",
    "AMPACITE_U1000R2V_TRI", "SECTIONS_MM2_CI", "AMPACITE_H1Z2Z2K_CI",
    "AMPACITE_U1000R2V_MONO_CI", "AMPACITE_U1000R2V_TRI_CI",
    "BAREMES_ETENDUS", "CRITERE_HORS_BAREME_THERMIQUE", "bareme_pour",
    "RHO_CUIVRE_20C", "TEMPERATURE_REFERENCE_RHO_C",
    "COEFF_ISC_DIMENSIONNEMENT",
    "CHUTE_CIBLE_DC_PCT", "CHUTE_MAX_DC_PCT", "CHUTE_CIBLE_AC_PCT",
    "CHUTE_MAX_AC_PCT", "SECTION_MIN_DC_MM2", "CRITERE_ECHAUFFEMENT",
    "CRITERE_CHUTE", "CRITERE_LES_DEUX", "CRITERE_PLANCHER",
    "SectionProposee", "ResultatCables", "ResultatBranchesCables",
    "ampacite", "chute_tension_v", "chute_tension_pct", "proposer_section",
    "verifier_ib_in_iz", "dimensionner_cables", "dimensionner_branches_ac",
]

#: Sections normalisées retenues par le moteur (mm², cuivre).
SECTIONS_MM2 = (2.5, 4.0, 6.0, 10.0, 16.0, 25.0)

#: Intensité admissible du câble solaire H1Z2Z2-K (EN 50618 / IEC 62930),
#: DEUX câbles jointifs à l'air libre, ambiance 60 °C, âme admise à 120 °C.
#: C'est le barème du câble de chaîne, spécifiquement conçu pour le DC PV.
AMPACITE_H1Z2Z2K = ((2.5, 41.0), (4.0, 55.0), (6.0, 70.0), (10.0, 98.0),
                    (16.0, 132.0), (25.0, 176.0))

#: Intensité admissible du câble AC U-1000 R2V cuivre isolé PR, méthode de
#: référence C (IEC 60364-5-52 tableau B.52.4, reprise NF C 15-100), ambiance
#: 30 °C — DEUX conducteurs chargés (monophasé).
AMPACITE_U1000R2V_MONO = ((2.5, 31.0), (4.0, 42.0), (6.0, 54.0), (10.0, 75.0),
                          (16.0, 100.0), (25.0, 133.0))

#: Idem, TROIS conducteurs chargés (triphasé) — le barème est plus sévère.
AMPACITE_U1000R2V_TRI = ((2.5, 28.0), (4.0, 37.0), (6.0, 48.0), (10.0, 66.0),
                         (16.0, 88.0), (25.0, 117.0))

# ── CIQ139 — barèmes ÉTENDUS aux puissances C&I (aucune extrapolation) ──────
# Les barèmes ci-dessus s'arrêtent à 25 mm² : un onduleur de 100 kW (≈ 144 A
# en triphasé 400 V) ou de 150 kW (≈ 217 A) n'y trouvait aucune section
# thermiquement suffisante. Les lignes AJOUTÉES ci-dessous sont RELEVÉES une
# à une dans la source citée, dans LA MÊME COLONNE que les lignes existantes
# (vérifié : les six lignes 2,5-25 mm² de chaque barème y figurent à
# l'identique). Une section non relevée n'est pas ajoutée : le barème
# s'arrête là. Les barèmes de base restent INCHANGÉS (le résidentiel et ses
# golden ne bougent pas) ; le moteur ne bascule sur un barème étendu que
# lorsque l'exigence thermique dépasse la dernière ligne du barème de base.
#
# U-1000 R2V : IEC 60364-5-52 éd. 3 (2009), annexe B, cuivre, isolant PR
# (XLPE/EPR, âme 90 °C, ambiance 30 °C), méthode de référence B1 (colonne 4)
# — tableau B.52.3 (DEUX conducteurs chargés) et tableau B.52.5 (TROIS
# conducteurs chargés), relevés dans leur reproduction « Methods of
# installation and current-carrying capacities based on IEC 60364-5-52
# Ed.3 » (Top Cable, p.12 et p.14). NB : les lignes 2,5-25 mm² existantes
# sont celles de cette colonne B1 (le commentaire historique « méthode C »
# est inexact ; il n'est pas réécrit ici, aucune autre constante ne change).
_ETENDU_U1000R2V_MONO = ((35.0, 164.0), (50.0, 198.0), (70.0, 253.0),
                         (95.0, 306.0), (120.0, 354.0), (150.0, 393.0),
                         (185.0, 449.0), (240.0, 528.0))
_ETENDU_U1000R2V_TRI = ((35.0, 144.0), (50.0, 175.0), (70.0, 222.0),
                        (95.0, 269.0), (120.0, 312.0), (150.0, 342.0),
                        (185.0, 384.0), (240.0, 450.0))
# H1Z2Z2-K : EN 50618 (barème de l'annexe A), colonne « câble seul à l'air
# libre » (« Single Cable Free Air », âme 120 °C, ambiance ≤ 60 °C), relevée
# sur la fiche AEI Cables « SOLAR CABLE – H1Z2Z2-K » réf. DS/SD/SOLAR
# (déc. 2020), qui cite BS EN 50618 ; les lignes 2,5-25 mm² existantes y
# figurent à l'identique (41 · 55 · 70 · 98 · 132 · 176 A). Relevé jusqu'à
# 240 mm² (dernière ligne publiée).
_ETENDU_H1Z2Z2K = ((35.0, 218.0), (50.0, 276.0), (70.0, 347.0),
                   (95.0, 416.0), (120.0, 488.0), (150.0, 566.0),
                   (185.0, 644.0), (240.0, 775.0))

#: Sections normalisées des barèmes étendus (mêmes pour les trois barèmes).
SECTIONS_MM2_CI = SECTIONS_MM2 + tuple(s for s, _ in _ETENDU_U1000R2V_TRI)
AMPACITE_H1Z2Z2K_CI = AMPACITE_H1Z2Z2K + _ETENDU_H1Z2Z2K
AMPACITE_U1000R2V_MONO_CI = AMPACITE_U1000R2V_MONO + _ETENDU_U1000R2V_MONO
AMPACITE_U1000R2V_TRI_CI = AMPACITE_U1000R2V_TRI + _ETENDU_U1000R2V_TRI

#: Barème de base → son extension relevée (paires immuables : le noyau
#: n'a aucune globale mutable, garde ``test_electrique_purete``).
BAREMES_ETENDUS = (
    (AMPACITE_H1Z2Z2K, AMPACITE_H1Z2Z2K_CI),
    (AMPACITE_U1000R2V_MONO, AMPACITE_U1000R2V_MONO_CI),
    (AMPACITE_U1000R2V_TRI, AMPACITE_U1000R2V_TRI_CI),
)

#: Résistivité du cuivre à 20 °C (Ω·mm²/m) — valeur du guide UTE C 15-105 pour
#: le calcul de chute de tension. En service à chaud, la pratique majore cette
#: valeur ; le moteur reste sur la valeur à 20 °C, comme le guide, et compense
#: par une CIBLE de chute plus basse que le maximum admissible.
RHO_CUIVRE_20C = 0.01851
#: ACAL635 — la température à laquelle ``RHO_CUIVRE_20C`` est publiée : la
#: référence de ρ(θ) = ρ20 × (1 + α × (θ − 20)), α et θ saisis par la société.
TEMPERATURE_REFERENCE_RHO_C = 20.0

#: Coefficient de dimensionnement des câbles DC : 1,25 × Isc (IEC 62548 §7.3 —
#: l'ensoleillement peut dépasser 1000 W/m², le courant aussi).
COEFF_ISC_DIMENSIONNEMENT = 1.25

#: Chute de tension côté DC : cible 1,5 %, maximum 3 % (UTE C 15-712-1 —
#: au-delà, la perte de production n'est plus un détail d'installation).
CHUTE_CIBLE_DC_PCT = 1.5
CHUTE_MAX_DC_PCT = 3.0

#: Chute de tension côté AC entre onduleur et tableau : cible 1 %, maximum 2 %
#: (UTE C 15-712-1 ; NF C 15-100 §525 plafonne l'installation entière à 3 %).
CHUTE_CIBLE_AC_PCT = 1.0
CHUTE_MAX_AC_PCT = 2.0

#: Plancher DC — décision fondateur 19/08/2026 (F2) : TAQINOR ne pose jamais
#: moins de 6 mm² en DC, même quand 2,5 ou 4 mm² suffiraient électriquement
#: (marge mécanique/terrain). C'est un PLANCHER, jamais un plafond : si
#: l'échauffement ou la chute de tension exigent PLUS que 6 mm², la valeur
#: calculée l'emporte toujours. Ce plancher ne concerne QUE le câble solaire
#: de chaîne (W1) — la section AC (W2) reste hors de sa portée.
SECTION_MIN_DC_MM2 = 6.0

CRITERE_ECHAUFFEMENT = "échauffement (Iz)"
CRITERE_CHUTE = "chute de tension"
CRITERE_LES_DEUX = "échauffement et chute de tension"
CRITERE_PLANCHER = "section minimale DC de 6 mm² retenue"
#: CIQ139 — l'exigence thermique dépasse la DERNIÈRE ligne relevée du barème :
#: aucune section ne la tient, le verdict est non conforme (jamais extrapolé).
CRITERE_HORS_BAREME_THERMIQUE = ("échauffement hors barème relevé — non "
                                 "conforme")


@dataclass(frozen=True)
class SectionProposee:
    """Une section proposée AVEC le critère qui l'a imposée."""

    section_mm2: float
    iz_a: float
    chute_pct: float
    critere: str
    section_par_echauffement_mm2: Optional[float] = None
    section_par_chute_mm2: Optional[float] = None
    #: La cible de chute n'est pas tenue même à la plus grosse section du barème.
    hors_bareme: bool = False
    #: CIQ139 — l'exigence thermique (max(Ib, In)) dépasse l'Iz de la DERNIÈRE
    #: ligne relevée : aucune section du barème ne la tient. Le verdict est
    #: NON CONFORME (``critere`` = ``CRITERE_HORS_BAREME_THERMIQUE``) — la
    #: plus grosse section n'est jamais rendue en silence.
    thermique_hors_bareme: bool = False


@dataclass(frozen=True)
class ResultatCables:
    cables: Tuple[Cable, ...] = ()
    bloquants: Tuple[str, ...] = ()
    alertes: Tuple[str, ...] = ()


@dataclass(frozen=True)
class ResultatBranchesCables:
    """CALX210 — un conducteur PAR branche AC, et les omissions motivées.

    ``omissions`` NOMME le champ qui manque à une branche (son courant
    d'emploi, sa longueur, sa tension) : une branche non calculable n'est pas
    dimensionnée à zéro, elle est dite non dimensionnable et pourquoi.
    """

    cables: Tuple[Cable, ...] = ()
    bloquants: Tuple[str, ...] = ()
    alertes: Tuple[str, ...] = ()
    omissions: Tuple[str, ...] = ()


def ampacite(section_mm2, bareme=AMPACITE_H1Z2Z2K):
    """Intensité admissible (A) d'une section, ``None`` hors barème."""
    for section, iz in bareme:
        if abs(section - float(section_mm2)) < 1e-9:
            return iz
    return None


def chute_tension_v(longueur_m, courant_a, section_mm2, coefficient=2.0,
                    rho=RHO_CUIVRE_20C):
    """``u = coefficient × ρ × L × I / S`` (V).

    ``coefficient`` vaut 2 en continu et en monophasé (aller-retour) et √3 en
    triphasé. ``longueur_m`` est la longueur SIMPLE de la liaison : c'est le
    coefficient qui porte l'aller-retour, jamais la longueur.
    """
    section = float(section_mm2 or 0.0)
    if section <= 0:
        return 0.0
    return (coefficient * rho * float(longueur_m or 0.0)
            * float(courant_a or 0.0) / section)


def chute_tension_pct(longueur_m, courant_a, section_mm2, tension_v,
                      coefficient=2.0, rho=RHO_CUIVRE_20C):
    """Chute de tension en % de la tension de service."""
    tension = float(tension_v or 0.0)
    if tension <= 0:
        return 0.0
    chute = chute_tension_v(longueur_m, courant_a, section_mm2, coefficient,
                            rho)
    return chute / tension * 100.0


def verifier_ib_in_iz(ib_a, in_a, iz_a):
    """``Ib ≤ In ≤ Iz`` (NF C 15-100 §433.1) — ``(conforme, motif)``.

    Sans protection dédiée (``in_a`` absent), la règle se réduit à ``Ib ≤ Iz``.
    """
    ib = float(ib_a or 0.0)
    iz = float(iz_a or 0.0)
    if in_a is None:
        if ib <= iz + 1e-9:
            return (True, "")
        return (False, "courant d'emploi %s au-dessus du courant admissible du "
                       "câble %s" % (fr_a(ib), fr_a(iz)))
    calibre = float(in_a)
    if ib > calibre + 1e-9:
        return (False, "Ib %s > In %s — la protection couperait au courant "
                       "d'emploi" % (fr_a(ib), fr_a(calibre)))
    if calibre > iz + 1e-9:
        return (False, "In %s > Iz %s — le câble chaufferait avant que la "
                       "protection ne coupe" % (fr_a(calibre), fr_a(iz)))
    return (True, "")


def proposer_section(courant_ib_a, longueur_m, tension_v, cible_pct,
                     bareme=AMPACITE_H1Z2Z2K, coefficient=2.0,
                     calibre_in_a=None, courant_service_a=None,
                     section_min_mm2=None, rho=RHO_CUIVRE_20C,
                     facteur_iz=1.0):
    """Plus petite section qui satisfait Iz ET la cible de chute de tension.

    ``courant_ib_a`` sert au critère d'ÉCHAUFFEMENT (courant de dimensionnement,
    majoré le cas échéant), ``courant_service_a`` au critère de CHUTE (courant
    réellement transporté en fonctionnement) — les deux diffèrent côté DC, où le
    câble se dimensionne sur 1,25 × Isc mais ne transporte que l'Imp.

    ``section_min_mm2`` est un PLANCHER commercial (jamais normatif) : quand la
    section calculée tombe en dessous, elle est relevée à ce plancher SANS
    changer les deux sections « calculées » publiées
    (``section_par_echauffement_mm2``/``section_par_chute_mm2``) — un lecteur
    doit pouvoir voir ce que la physique exigeait ET ce que le plancher impose.

    ACAL635 — ``rho`` : la résistivité de la chute (défaut ρ à 20 °C ; une
    résistivité à chaud est CALCULÉE par l'appelant depuis des réglages
    sourcés). ACAL636 — ``facteur_iz`` : facteur de regroupement appliqué au
    courant admissible du barème (Ib comparé à facteur × Iz ; 1 = sans).
    """
    courant_chute = (float(courant_ib_a or 0.0) if courant_service_a is None
                     else float(courant_service_a))
    exigence_thermique = max(float(courant_ib_a or 0.0),
                             float(calibre_in_a or 0.0))

    section_thermique = None
    section_chute = None
    for section, iz in bareme:
        if section_thermique is None \
                and iz * facteur_iz + 1e-9 >= exigence_thermique:
            section_thermique = section
        chute = chute_tension_pct(longueur_m, courant_chute, section, tension_v,
                                  coefficient, rho)
        if section_chute is None and chute <= cible_pct + 1e-9:
            section_chute = section

    hors_bareme = section_chute is None
    plus_grosse = bareme[-1][0]
    # CIQ139 — exigence thermique au-delà de la dernière ligne RELEVÉE : le
    # verdict est publié NON CONFORME, jamais la plus grosse section en
    # silence (et jamais une valeur extrapolée au-delà du barème).
    thermique_hors_bareme = section_thermique is None
    if section_thermique is None:
        section_thermique = plus_grosse
    if section_chute is None:
        section_chute = plus_grosse

    retenue = max(section_thermique, section_chute)
    if thermique_hors_bareme:
        critere = CRITERE_HORS_BAREME_THERMIQUE
    elif section_thermique == section_chute:
        critere = CRITERE_LES_DEUX
    elif retenue == section_chute:
        critere = CRITERE_CHUTE
    else:
        critere = CRITERE_ECHAUFFEMENT

    if section_min_mm2 is not None and section_min_mm2 > retenue + 1e-9:
        retenue = section_min_mm2
        critere = CRITERE_PLANCHER

    return SectionProposee(
        section_mm2=retenue,
        iz_a=(ampacite(retenue, bareme) or 0.0) * facteur_iz,
        chute_pct=chute_tension_pct(longueur_m, courant_chute, retenue,
                                    tension_v, coefficient, rho),
        critere=critere,
        section_par_echauffement_mm2=(None if thermique_hors_bareme
                                      else section_thermique),
        section_par_chute_mm2=section_chute,
        hors_bareme=hors_bareme,
        thermique_hors_bareme=thermique_hors_bareme,
    )


def bareme_pour(bareme, courant_ib_a, calibre_in_a=None):
    """CIQ139 — le barème de BASE tant que sa dernière ligne tient l'exigence
    thermique ``max(Ib, In)`` ; sinon son extension RELEVÉE
    (:data:`BAREMES_ETENDUS`). Le résidentiel garde donc son barème (et ses
    golden) à l'identique ; seul un courant que la base ne pouvait PAS tenir
    bascule sur les sections C&I."""
    exigence = max(float(courant_ib_a or 0.0), float(calibre_in_a or 0.0))
    if exigence > bareme[-1][1] + 1e-9:
        for base, etendu in BAREMES_ETENDUS:
            if bareme == base:
                return etendu
    return bareme


def _bloquant_hors_bareme(nom, proposee, ib_a, in_a):
    """Le verdict NON CONFORME nommé d'une exigence thermique hors barème."""
    exigence = max(float(ib_a or 0.0), float(in_a or 0.0))
    return ("%s : non conforme — exigence thermique %s au-delà de la dernière "
            "ligne relevée du barème (%s mm², Iz %s) : aucune section ne la "
            "tient, aucune valeur extrapolée"
            % (nom, fr_a(exigence), fr(proposee.section_mm2, 1),
               fr_a(proposee.iz_a)))


def dimensionner_branches_ac(branches, phases=1, tension_reseau_v=0.0,
                             calibres=None):
    """CALX210 — ``W2.1 … W2.N`` : un conducteur par branche de micro-onduleurs.

    ``branches`` est la liste publiée par CALX209 —
    ``{repere, unites, i_branche_a, calibre_a, motif_de_coupure}`` — étendue
    des trois grandeurs de CHEMINEMENT dont un câble a besoin et que la
    branche seule ne porte pas toujours :

    * ``longueur_m`` — longueur SIMPLE de la branche (le coefficient porte
      l'aller-retour, jamais la longueur) ;
    * ``tension_v`` — tension de service ; à défaut celle de l'installation
      (``tension_reseau_v``) ;
    * ``phases`` — 1 ou 3 ; à défaut celles de l'installation.

    ``calibres`` est la correspondance ``{repère de branche → calibre A}`` que
    ``protections.calibrer_branches_ac`` vient de produire : la section tient
    compte du calibre exactement comme le W2 d'un onduleur de chaîne
    (``Ib ≤ In ≤ Iz``). Aucun barème neuf : ``AMPACITE_U1000R2V_MONO`` /
    ``AMPACITE_U1000R2V_TRI`` et la cible ``CHUTE_CIBLE_AC_PCT`` existantes.

    Une branche dont le courant d'emploi ou la longueur manque n'est PAS
    dimensionnée : elle sort en ``omissions`` avec le nom du champ absent.
    """
    from core.electrique.protections import courant_de_branche_ac

    cables = []
    bloquants = []
    alertes = []
    omissions = []
    correspondance = calibres or {}
    for rang, branche in enumerate(branches or (), start=1):
        repere = "W2.%d" % rang
        nom = branche.get("repere") or repere
        ib_ac = courant_de_branche_ac(branche)
        if ib_ac is None:
            omissions.append(
                "branche AC %s : section omise — le courant d'emploi "
                "« i_branche_a » n'est pas publié par la branche" % nom)
            continue
        try:
            longueur = float(branche.get("longueur_m"))
        except (TypeError, ValueError):
            longueur = None
        if longueur is None or longueur < 0:
            omissions.append(
                "branche AC %s : section omise — la longueur « longueur_m » "
                "de la branche n'est pas publiée (ni relevée sur le plan, ni "
                "saisie)" % nom)
            continue
        triphase = int(branche.get("phases") or phases or 1) == 3
        tension = float(branche.get("tension_v") or tension_reseau_v or 0.0)
        if tension <= 0:
            omissions.append(
                "branche AC %s : section omise — la tension de service "
                "« tension_v » n'est publiée ni par la branche ni par "
                "l'installation" % nom)
            continue
        bareme = AMPACITE_U1000R2V_TRI if triphase else AMPACITE_U1000R2V_MONO
        coefficient = math.sqrt(3.0) if triphase else 2.0
        calibre = correspondance.get(nom, correspondance.get(repere))
        if calibre is None:
            calibre = branche.get("calibre_a")
        calibre = float(calibre) if calibre else None
        # CIQ139 — barème étendu relevé SEULEMENT si la base ne tient pas.
        bareme = bareme_pour(bareme, ib_ac, calibre)
        proposee = proposer_section(
            courant_ib_a=ib_ac, longueur_m=longueur, tension_v=tension,
            cible_pct=CHUTE_CIBLE_AC_PCT, bareme=bareme,
            coefficient=coefficient, calibre_in_a=calibre)
        conforme, motif = verifier_ib_in_iz(ib_ac, calibre, proposee.iz_a)
        depasse = proposee.chute_pct > CHUTE_MAX_AC_PCT + 1e-9
        if proposee.thermique_hors_bareme:
            conforme = False
            bloquants.append(_bloquant_hors_bareme(
                "branche AC %s" % nom, proposee, ib_ac, calibre))
        if motif:
            bloquants.append("branche AC %s : %s" % (nom, motif))
        if depasse:
            bloquants.append(
                "branche AC %s : chute de tension de %s %% au-dessus du "
                "maximum admissible de %s %% même en %s mm²"
                % (nom, fr(proposee.chute_pct, 2), fr(CHUTE_MAX_AC_PCT, 1),
                   fr(proposee.section_mm2, 1)))
        elif proposee.hors_bareme:
            alertes.append(
                "branche AC %s : cible de %s %% non tenue, %s %% retenus en "
                "%s mm² (sous le maximum de %s %%)"
                % (nom, fr(CHUTE_CIBLE_AC_PCT, 1), fr(proposee.chute_pct, 2),
                   fr(proposee.section_mm2, 1), fr(CHUTE_MAX_AC_PCT, 1)))
        cables.append(Cable(
            repere=repere,
            designation="Câble AC U-1000 R2V cuivre (%s) — branche %s"
                        % ("3P + N + T, triphasé" if triphase
                           else "P + N + T, monophasé", nom),
            section_mm2=proposee.section_mm2,
            longueur_m=float(longueur),
            nb_conducteurs=5 if triphase else 3,
            ib_a=ib_ac,
            in_a=calibre,
            iz_a=proposee.iz_a,
            chute_tension_pct=proposee.chute_pct,
            chute_cible_pct=CHUTE_CIBLE_AC_PCT,
            chute_max_pct=CHUTE_MAX_AC_PCT,
            conforme=conforme and not depasse,
            critere_dimensionnant=proposee.critere,
            regle_source=(
                "IEC 60364-5-52 tableau B.52.4 méthode C (Iz U-1000 R2V, "
                "barème %s) + NF C 15-100 §433.1 (Ib ≤ In ≤ Iz) ; chute "
                "u = %s × %s × L × I / S, cible %s %%, maximum %s %% "
                "(UTE C 15-712-1)"
                % ("triphasé" if triphase else "monophasé",
                   "√3" if triphase else "2", fr(RHO_CUIVRE_20C, 5),
                   fr(CHUTE_CIBLE_AC_PCT, 1), fr(CHUTE_MAX_AC_PCT, 1))),
        ))
    return ResultatBranchesCables(
        cables=tuple(cables), bloquants=tuple(bloquants),
        alertes=tuple(alertes), omissions=tuple(omissions))


def dimensionner_cables(entree, resultat_chaines=None,
                        resultat_protections=None, branches_ac=None):
    """PV36 — le câble de chaîne DC et la liaison AC, dimensionnés et vérifiés.

    ``branches_ac`` (CALX210) — les branches AC de micro-onduleurs publiées
    par CALX209. Quand la liste est vide ou absente — c'est-à-dire pour TOUTE
    installation à onduleur de chaîne — le calcul est rigoureusement celui
    d'avant : un ``W1`` et un ``W2``. Quand elle est fournie, la liaison AC
    unique n'a plus de sens (il n'y a pas un onduleur mais N branches) et les
    ``W2.1 … W2.N`` la remplacent.
    """
    cables = []
    alertes = []
    bloquants = []

    chaines = resultat_chaines.chaines if resultat_chaines else ()
    triphase = int(entree.phases or 1) == 3

    # ── Câble DC de chaîne ───────────────────────────────────────────────────
    if chaines:
        module = entree.module
        # Échauffement : 1,25 × Isc (IEC 62548). Chute : Imp, le courant réel.
        ib_dc = module.isc_a * COEFF_ISC_DIMENSIONNEMENT
        imp = module.imp_a or module.isc_a
        tension_service = min(c.vmp_stc_v for c in chaines)
        calibre = (resultat_protections.calibre_fusible_a
                   if resultat_protections is not None else None)
        # F2 (fondateur 19/08/2026) — le nombre de PAIRES descendantes (+ et −)
        # suit les entrées MPPT réellement utilisées, PAS le nombre de chaînes :
        # plusieurs chaînes en parallèle convergent au coffret de chaînes avant
        # la descente commune vers l'onduleur, une seule paire par MPPT.
        nb_mppt_utilises = len(set(c.mppt for c in chaines))
        proposee = proposer_section(
            courant_ib_a=ib_dc, longueur_m=entree.dc_m,
            tension_v=tension_service, cible_pct=CHUTE_CIBLE_DC_PCT,
            bareme=bareme_pour(AMPACITE_H1Z2Z2K, ib_dc, calibre),
            coefficient=2.0, calibre_in_a=calibre,
            courant_service_a=imp, section_min_mm2=SECTION_MIN_DC_MM2)
        conforme, motif = verifier_ib_in_iz(ib_dc, calibre, proposee.iz_a)
        depasse = proposee.chute_pct > CHUTE_MAX_DC_PCT + 1e-9
        if proposee.thermique_hors_bareme:
            conforme = False
            bloquants.append(_bloquant_hors_bareme(
                "câble DC", proposee, ib_dc, calibre))
        if motif:
            bloquants.append("câble DC : %s" % motif)
        if depasse:
            bloquants.append(
                "câble DC : chute de tension de %s %% au-dessus du maximum "
                "admissible de %s %% même en %s mm² — raccourcir la liaison ou "
                "rapprocher l'onduleur"
                % (fr(proposee.chute_pct, 2), fr(CHUTE_MAX_DC_PCT, 1),
                   fr(proposee.section_mm2, 1)))
        elif proposee.hors_bareme:
            alertes.append(
                "câble DC : cible de %s %% non tenue, %s %% retenus en %s mm² "
                "(sous le maximum de %s %%)"
                % (fr(CHUTE_CIBLE_DC_PCT, 1), fr(proposee.chute_pct, 2),
                   fr(proposee.section_mm2, 1), fr(CHUTE_MAX_DC_PCT, 1)))
        cables.append(Cable(
            repere="W1",
            designation="Câble solaire Nexans H1Z2Z2-K %s (2 "
                        "conducteurs par paire descendante MPPT, + et −)"
                        % texte_cable(chaines),
            section_mm2=proposee.section_mm2,
            longueur_m=float(entree.dc_m or 0.0),
            nb_conducteurs=2 * nb_mppt_utilises,
            ib_a=ib_dc,
            in_a=calibre,
            iz_a=proposee.iz_a,
            chute_tension_pct=proposee.chute_pct,
            chute_cible_pct=CHUTE_CIBLE_DC_PCT,
            chute_max_pct=CHUTE_MAX_DC_PCT,
            conforme=conforme and not depasse,
            critere_dimensionnant=proposee.critere,
            regle_source=(
                "EN 50618 (Iz H1Z2Z2-K) + IEC 62548 §7.3 (Ib = 1,25 × Isc = "
                "%s) + NF C 15-100 §433.1 (Ib ≤ In ≤ Iz) ; chute u = 2 × %s × "
                "L × I / S, cible %s %%, maximum %s %% (UTE C 15-712-1) ; "
                "jamais moins de %s mm² en courant continu, même quand le "
                "calcul en autorise une plus fine"
                % (fr_a(ib_dc), fr(RHO_CUIVRE_20C, 5),
                   fr(CHUTE_CIBLE_DC_PCT, 1), fr(CHUTE_MAX_DC_PCT, 1),
                   fr(SECTION_MIN_DC_MM2, 1))),
        ))

    # ── Branches AC de micro-onduleurs (CALX210) ─────────────────────────────
    # Elles REMPLACENT la liaison AC unique : une installation à branches n'a
    # pas un onduleur au bout d'un câble, elle a N départs protégés.
    if branches_ac:
        branches = dimensionner_branches_ac(
            branches_ac, phases=entree.phases,
            tension_reseau_v=entree.tension_reseau_v)
        return ResultatCables(
            cables=tuple(cables) + branches.cables,
            bloquants=tuple(bloquants) + branches.bloquants,
            alertes=tuple(alertes) + branches.alertes + branches.omissions)

    # ── Liaison AC onduleur → tableau ────────────────────────────────────────
    ib_ac = (resultat_protections.courant_ac_ib_a
             if resultat_protections is not None else 0.0)
    calibre_ac = (resultat_protections.calibre_ac_a
                  if resultat_protections is not None else None)
    if ib_ac > 0:
        bareme = AMPACITE_U1000R2V_TRI if triphase else AMPACITE_U1000R2V_MONO
        # CIQ139 — onduleurs C&I : barème étendu RELEVÉ seulement quand la
        # base (≤ 25 mm²) ne tient pas l'exigence thermique.
        bareme = bareme_pour(bareme, ib_ac, calibre_ac)
        coefficient = math.sqrt(3.0) if triphase else 2.0
        proposee = proposer_section(
            courant_ib_a=ib_ac, longueur_m=entree.ac_m,
            tension_v=entree.tension_reseau_v, cible_pct=CHUTE_CIBLE_AC_PCT,
            bareme=bareme, coefficient=coefficient, calibre_in_a=calibre_ac)
        conforme, motif = verifier_ib_in_iz(ib_ac, calibre_ac, proposee.iz_a)
        depasse = proposee.chute_pct > CHUTE_MAX_AC_PCT + 1e-9
        if proposee.thermique_hors_bareme:
            conforme = False
            bloquants.append(_bloquant_hors_bareme(
                "câble AC", proposee, ib_ac, calibre_ac))
        if motif:
            bloquants.append("câble AC : %s" % motif)
        if depasse:
            bloquants.append(
                "câble AC : chute de tension de %s %% au-dessus du maximum "
                "admissible de %s %% même en %s mm²"
                % (fr(proposee.chute_pct, 2), fr(CHUTE_MAX_AC_PCT, 1),
                   fr(proposee.section_mm2, 1)))
        elif proposee.hors_bareme:
            alertes.append(
                "câble AC : cible de %s %% non tenue, %s %% retenus en %s mm² "
                "(sous le maximum de %s %%)"
                % (fr(CHUTE_CIBLE_AC_PCT, 1), fr(proposee.chute_pct, 2),
                   fr(proposee.section_mm2, 1), fr(CHUTE_MAX_AC_PCT, 1)))
        cables.append(Cable(
            repere="W2",
            designation="Câble AC U-1000 R2V cuivre (%s)"
                        % ("3P + N + T, triphasé" if triphase
                           else "P + N + T, monophasé"),
            section_mm2=proposee.section_mm2,
            longueur_m=float(entree.ac_m or 0.0),
            nb_conducteurs=5 if triphase else 3,
            ib_a=ib_ac,
            in_a=calibre_ac,
            iz_a=proposee.iz_a,
            chute_tension_pct=proposee.chute_pct,
            chute_cible_pct=CHUTE_CIBLE_AC_PCT,
            chute_max_pct=CHUTE_MAX_AC_PCT,
            conforme=conforme and not depasse,
            critere_dimensionnant=proposee.critere,
            regle_source=(
                "IEC 60364-5-52 tableau B.52.4 méthode C (Iz U-1000 R2V) + "
                "NF C 15-100 §433.1 (Ib ≤ In ≤ Iz) ; chute u = %s × %s × L × "
                "I / S, cible %s %%, maximum %s %% (UTE C 15-712-1)"
                % ("√3" if triphase else "2", fr(RHO_CUIVRE_20C, 5),
                   fr(CHUTE_CIBLE_AC_PCT, 1), fr(CHUTE_MAX_AC_PCT, 1))),
        ))

    return ResultatCables(cables=tuple(cables), bloquants=tuple(bloquants),
                          alertes=tuple(alertes))
