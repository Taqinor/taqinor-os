# -*- coding: utf-8 -*-
"""PV35 — les PROTECTIONS, chacune posée par une RÈGLE qui reste citée.

Un dossier de raccordement se défend organe par organe : un bureau de contrôle
ne demande pas « pourquoi un parafoudre » mais « en vertu de quoi, et pourquoi ce
calibre-là ». Chaque ``Protection`` produite ici porte donc son ``regle_source``,
et aucune règle n'est appliquée « parce que c'est l'habitude » :

* **fusible de chaîne** — EXIGÉ seulement à partir de 3 chaînes en parallèle
  (IEC 62548 §7.3.3 : à 2 chaînes, le courant inverse maximal que peut subir une
  chaîne défaillante vaut l'Isc de l'autre, sous la tenue du module ; à 3, il
  double et la protection devient nécessaire). Poser un fusible sur 2 chaînes est
  une dépense inutile, ne pas en poser sur 3 est un défaut ;
* **parafoudre DC Type 2** — EXIGÉ dès que la liaison DC dépasse 10 m, ou en zone
  kéraunique (UTE C 15-712-1 : la longueur critique de liaison dépend de la
  densité de foudroiement ; 10 m est le seuil retenu ici, valeur de la pratique
  du guide pour les installations BT courantes) ;
* **sectionneur DC** — TOUJOURS : un onduleur doit pouvoir être isolé de son
  champ en charge (UTE C 15-712-1 §5.4 / IEC 62548 §5.3) ;
* **disjoncteur AC** — calibre normalisé immédiatement ≥ Ib, Ib déduit de la
  puissance AC et du nombre de phases (230 V mono, 400 V·√3 tri) ;
* **parafoudre AC Type 2** — à l'origine de la partie AC (NF C 15-100 §534) ;
* **DDR type A 300 mA** — régime TT (NF C 15-100 §411.5 : en TT la protection
  contre les contacts indirects repose sur un différentiel) ; type A parce qu'un
  onduleur PV peut injecter une composante continue (IEC 62109) ;
* **coffret de protection AC/DC** — l'enveloppe qui héberge les organes DC et
  AC ci-dessus, dimensionnée par leur NOMBRE (NF C 15-100 §512.2 — choix du
  matériel selon les influences externes, IP65) ;
* **liaison équipotentielle des masses** — TOUJOURS posée (NF C 15-100 §542.4) ;
* **prise de terre** — piquet + barrette de coupure, un service EN SUS,
  opt-in (décision fondateur 19/08/2026 : le client est réputé déjà équipé,
  la poser par défaut la facturerait sans le dire). L'obligation normative de
  mise à la terre (NF C 15-100 §542) ne disparaît pas pour autant : à défaut
  du service, une JUSTIFICATION de vérification (continuité de terre
  existante, ≤ 100 Ω) reste posée dans la note de calcul — jamais une alerte
  d'écran, réservée à un vrai problème.

AUCUN PRIX : ce module produit des calibres et des quantités.
"""

import math
from dataclasses import dataclass
from typing import Optional, Tuple

from core.electrique.tensions_dc import (
    FUSIBLE, PARAFOUDRE, SECTIONNEUR, texte_organe,
)
from core.electrique.types import (
    COTE_AC, COTE_COMMUN, COTE_DC, Protection, REGIME_TT, fr, fr_a)

__all__ = [
    "CALIBRES_FUSIBLE_GPV_A", "CALIBRES_DISJONCTEUR_A",
    "CALIBRES_DISJONCTEUR_ETENDUS_A", "CALIBRES_DISJONCTEUR_CI_A",
    "SEUIL_CHAINES_PARALLELES_FUSIBLE", "FACTEUR_FUSIBLE_MIN",
    "FACTEUR_FUSIBLE_MAX", "FACTEUR_FUSIBLE_PLANCHER",
    "LONGUEUR_DC_SANS_PARAFOUDRE_M", "SENSIBILITE_DDR_MA",
    "MENTION_A_CONFIRMER_VISITE", "OrganeAConfirmer",
    "MOTIF_REGIME_NON_PRECISE",
    "ResultatProtections", "ResultatBranchesAc", "calibre_fusible_chaine",
    "calibre_disjoncteur", "courant_emploi_ac", "concevoir_protections",
    "courant_de_branche_ac", "calibrer_branches_ac",
]

#: Calibres normalisés de fusibles gPV (IEC 60269-6 — fusibles dédiés PV).
CALIBRES_FUSIBLE_GPV_A = (4, 6, 8, 10, 12, 15, 16, 20, 25, 30, 32)

#: Calibres normalisés de disjoncteurs BT (NF C 15-100 / IEC 60947-2).
CALIBRES_DISJONCTEUR_A = (6, 10, 16, 20, 25, 32, 40, 50, 63, 80, 100, 125,
                          160, 200, 250)

#: CIQ139 — calibres normalisés AU-DELÀ de 250 A, pour les onduleurs C&I
#: (≈ 144 A à 100 kW, ≈ 217 A à 150 kW en triphasé 400 V). RELEVÉS dans
#: IEC 60059:1999+A1:2009 (édition 2.1), article 3 « Ratings », tableau
#: « Standard current ratings » (série R10 de l'ISO 3) : 315 · 400 · 500 ·
#: 630 A. Le relevé s'arrête à 630 A (aucune valeur extrapolée au-delà).
#: Séparés de ``CALIBRES_DISJONCTEUR_A`` (dont dépendent les bornes des
#: branches de micro-onduleurs, CALX209) : seul un courant d'emploi AU-DESSUS
#: de 250 A les atteint — en deçà, le calibre choisi est inchangé.
CALIBRES_DISJONCTEUR_ETENDUS_A = (315, 400, 500, 630)
CALIBRES_DISJONCTEUR_CI_A = (CALIBRES_DISJONCTEUR_A
                             + CALIBRES_DISJONCTEUR_ETENDUS_A)

#: Nombre de chaînes en PARALLÈLE à partir duquel le fusible devient exigé
#: (IEC 62548 §7.3.3 — en deçà, le courant inverse reste sous la tenue module).
SEUIL_CHAINES_PARALLELES_FUSIBLE = 3

#: Encadrement du calibre de fusible de chaîne (IEC 62548 §7.3.3) :
#: 1,5 × Isc ≤ In ≤ 2,4 × Isc, et jamais sous 1,25 × Isc (NF C 15-100 §433 —
#: un fusible qui fond au courant d'emploi coupe une chaîne saine).
FACTEUR_FUSIBLE_MIN = 1.5
FACTEUR_FUSIBLE_MAX = 2.4
FACTEUR_FUSIBLE_PLANCHER = 1.25

#: Longueur de liaison DC au-delà de laquelle le parafoudre est exigé
#: (UTE C 15-712-1 — critère de longueur critique de la boucle DC).
LONGUEUR_DC_SANS_PARAFOUDRE_M = 10.0

#: ACAL152 — l'omission nommée quand le régime de neutre n'est PAS précisé :
#: aucun différentiel n'est posé sur une supposition « TT ».
MOTIF_REGIME_NON_PRECISE = (
    "régime de neutre non précisé : protection différentielle non décidée — "
    "saisissez TT, TN ou IT")

#: Sensibilité du différentiel de tête en régime TT (NF C 15-100 §531.2).
SENSIBILITE_DDR_MA = 300

#: Ce qui tient lieu de quantité à un organe que rien ne permet de décider.
MENTION_A_CONFIRMER_VISITE = "à confirmer à la visite"


@dataclass(frozen=True)
class OrganeAConfirmer:
    """Un organe dont la règle attend une grandeur que personne n'a relevée.

    Ni retenu (il n'est pas dans ``protections`` : aucun calibre, aucune
    quantité), ni écarté (aucune justification ne le dit « non exigé »).
    """

    repere: str
    cote: str
    designation: str
    #: Le nom court de la phrase (« parafoudre DC »).
    nom: str
    #: La grandeur qui manque (« longueur de la liaison DC non relevée »).
    motif: str

    @property
    def mention(self):
        return "%s — %s" % (MENTION_A_CONFIRMER_VISITE, self.motif)

    @property
    def texte(self):
        return "%s : %s" % (self.nom, self.mention)


@dataclass(frozen=True)
class ResultatProtections:
    """Les organes retenus + ce que la règle n'a pas pu satisfaire.

    ``justifications`` porte les règles qui NE se sont PAS déclenchées (« pas de
    fusible : 2 chaînes en parallèle »). Ce n'est ni une alerte ni un bloquant —
    c'est la preuve que la règle a été examinée. Elle appartient à la note de
    calcul, pas au bandeau d'alertes de l'écran, qui doit rester le signal d'un
    vrai problème.
    """

    protections: Tuple[Protection, ...] = ()
    bloquants: Tuple[str, ...] = ()
    alertes: Tuple[str, ...] = ()
    justifications: Tuple[str, ...] = ()
    #: Les organes que la règle ne peut pas trancher, faute d'une mesure.
    a_confirmer: Tuple[OrganeAConfirmer, ...] = ()
    #: Calibre du disjoncteur AC retenu (A) — repris par le calcul de câble.
    calibre_ac_a: Optional[float] = None
    #: Courant d'emploi AC (A) — Ib de la vérification Ib ≤ In ≤ Iz.
    courant_ac_ib_a: float = 0.0
    #: Calibre de fusible de chaîne retenu (A), ``None`` si non exigé.
    calibre_fusible_a: Optional[float] = None
    fusibles_exiges: bool = False


def calibre_fusible_chaine(isc_a):
    """``(calibre, motif)`` — plus petit gPV dans [1,5 ; 2,4] × Isc.

    Le calibre doit être ASSEZ GRAND pour ne pas fondre au courant d'emploi
    (≥ 1,25 × Isc, et la règle PV impose ≥ 1,5 × Isc) et ASSEZ PETIT pour
    protéger le câble et le module (≤ 2,4 × Isc). Quand aucun calibre normalisé
    ne tient dans la fourchette, on retient le premier au-dessus du minimum et on
    le DIT — un calibre hors fourchette silencieux serait indéfendable.
    """
    isc = float(isc_a or 0.0)
    if isc <= 0:
        return (None, "courant de court-circuit module inconnu — calibre de "
                      "fusible de chaîne à confirmer")
    mini = FACTEUR_FUSIBLE_MIN * isc
    maxi = FACTEUR_FUSIBLE_MAX * isc
    plancher = FACTEUR_FUSIBLE_PLANCHER * isc
    for calibre in CALIBRES_FUSIBLE_GPV_A:
        if calibre + 1e-9 >= mini and calibre >= plancher:
            if calibre <= maxi + 1e-9:
                return (float(calibre), "")
            return (float(calibre),
                    "calibre de fusible %s au-dessus de %s (2,4 × Isc) — aucun "
                    "calibre normalisé gPV ne tient dans la fourchette "
                    "[%s ; %s], à faire valider"
                    % (fr_a(calibre, 0), fr_a(maxi), fr_a(mini), fr_a(maxi)))
    return (None,
            "aucun calibre gPV normalisé ≥ %s (1,5 × Isc) — fusible de chaîne à "
            "définir hors barème courant" % fr_a(mini))


def calibre_disjoncteur(ib_a):
    """Plus petit calibre normalisé ≥ Ib (NF C 15-100 §433.1 : Ib ≤ In).

    CIQ139 — au-delà de 250 A, les calibres relevés IEC 60059 (315 → 630 A)
    prennent le relais ; un courant d'emploi au-delà de 630 A garde le
    dernier calibre relevé, et ``Ib ≤ In`` (``verifier_ib_in_iz``) le dit
    NON CONFORME — jamais un calibre extrapolé."""
    ib = float(ib_a or 0.0)
    for calibre in CALIBRES_DISJONCTEUR_CI_A:
        if calibre + 1e-9 >= ib:
            return float(calibre)
    return float(CALIBRES_DISJONCTEUR_CI_A[-1])


def courant_emploi_ac(puissance_ac_kw, phases):
    """Ib côté AC : P / U en monophasé 230 V, P / (U·√3) en triphasé 400 V."""
    puissance = float(puissance_ac_kw or 0.0) * 1000.0
    if puissance <= 0:
        return 0.0
    if int(phases or 1) == 3:
        return puissance / (400.0 * math.sqrt(3.0))
    return puissance / 230.0


@dataclass(frozen=True)
class ResultatBranchesAc:
    """CALX210 — un organe de protection PAR branche AC, et les omissions.

    ``omissions`` nomme, en français, le CHAMP qui manque à une branche pour
    être calibrée. Une branche sans courant d'emploi ne reçoit pas un calibre
    par défaut : elle reçoit son motif d'omission.
    """

    protections: Tuple[Protection, ...] = ()
    omissions: Tuple[str, ...] = ()


def courant_de_branche_ac(branche):
    """Le courant d'emploi d'une branche AC, ou ``None`` — jamais un défaut.

    La forme lue est celle que CALX209 publie
    (``{repere, unites, i_branche_a, calibre_a, motif_de_coupure}``) ; la clé
    ``ib_a`` est acceptée comme synonyme, parce que c'est le nom que porte la
    même grandeur partout ailleurs dans le moteur.
    """
    for cle in ("i_branche_a", "ib_a"):
        valeur = (branche or {}).get(cle)
        if valeur is None:
            continue
        try:
            nombre = float(valeur)
        except (TypeError, ValueError):
            return None
        return nombre if nombre > 0 else None
    return None


def _etiquette_calibre(calibre_a, tension_v):
    """« 32 A / 230 V » — ou « 32 A » quand personne n'a publié la tension.

    La tension n'entre dans AUCUN calibre : elle n'est qu'une étiquette. Ne
    pas la connaître ne justifie donc pas de l'inventer.
    """
    if tension_v > 0:
        return "%s A / %s V" % (fr(calibre_a, 0), fr(tension_v, 0))
    return "%s A" % fr(calibre_a, 0)


def calibrer_branches_ac(branches, phases=1, tension_reseau_v=0.0):
    """CALX210 — ``QAC.1 … QAC.N`` : un disjoncteur par branche de micro-onduleurs.

    ``branches`` est la liste publiée par CALX209. Chaque entrée peut porter
    ses propres ``phases`` et ``tension_v`` ; à défaut, celles de
    l'installation (arguments ``phases`` / ``tension_reseau_v``) — ce ne sont
    pas des valeurs supposées, ce sont celles du dossier.

    Le calibre sort de ``calibre_disjoncteur`` (NF C 15-100 §433.1, Ib ≤ In),
    exactement comme le QAC1 d'un onduleur de chaîne : aucun barème neuf.
    Branche sans courant d'emploi ⇒ AUCUN calibre, une omission qui NOMME le
    champ ``i_branche_a``.
    """
    protections = []
    omissions = []
    for rang, branche in enumerate(branches or (), start=1):
        repere = "QAC.%d" % rang
        ib_a = courant_de_branche_ac(branche)
        if ib_a is None:
            omissions.append(
                "branche AC %s : calibre de protection omis — le courant "
                "d'emploi « i_branche_a » n'est pas publié par la branche"
                % (branche.get("repere") or repere))
            continue
        phases_branche = int(branche.get("phases") or phases or 1)
        triphase = phases_branche == 3
        # La tension ne change AUCUN calibre : elle ne sert qu'à l'étiquette.
        # Inconnue, elle n'est pas inventée — l'étiquette n'en porte pas.
        tension = float(branche.get("tension_v") or tension_reseau_v or 0.0)
        calibre = calibre_disjoncteur(ib_a)
        protections.append(Protection(
            repere=repere,
            cote=COTE_AC,
            designation="Disjoncteur AC %s courbe C — branche %s"
                        % ("tétrapolaire" if triphase else "bipolaire",
                           branche.get("repere") or repere),
            calibre=_etiquette_calibre(calibre, tension),
            quantite=1,
            regle_source=("NF C 15-100 §433.1 — Ib ≤ In : Ib = %s sur cette "
                          "branche en %s, calibre normalisé immédiatement "
                          "supérieur"
                          % (fr_a(ib_a), "triphasé" if triphase
                             else "monophasé")),
        ))
    return ResultatBranchesAc(protections=tuple(protections),
                              omissions=tuple(omissions))


def _chaines_paralleles_max(resultat_chaines):
    """Plus grand nombre de chaînes en PARALLÈLE sur une même entrée MPPT."""
    if resultat_chaines is None or not resultat_chaines.chaines:
        return 0
    compte = {}
    for chaine in resultat_chaines.chaines:
        compte[chaine.mppt] = compte.get(chaine.mppt, 0) + 1
    return max(compte.values())


def _departs_ac(entree, puissance_ac_kw):
    """Les départs AC ``[(kW, Ib, calibre, nombre)]``, le plus puissant d'abord : un par onduleur
    imposé, regroupés par calibre ; sans onduleurs imposés, UN départ de ``puissance_ac_kw``."""
    puissances = [float(i.onduleur.ac_kw or 0.0) for i in entree.onduleurs_imposes]
    if len(puissances) < 2:
        puissances = [puissance_ac_kw]
    lots = {}
    for kw in sorted(puissances, reverse=True):
        ib = courant_emploi_ac(kw, entree.phases)
        calibre = calibre_disjoncteur(ib) if ib > 0 else None
        premier = lots.setdefault(calibre, [kw, ib, calibre, 0])
        premier[3] += 1
    return [tuple(lot) for lot in lots.values()]


def concevoir_protections(entree, resultat_chaines=None, evaluation=None):
    """PV35 — la liste des organes de protection exigés par l'installation.

    ``evaluation`` (sortie de ``onduleurs.dimensionner_onduleurs``) fournit la
    puissance AC réellement installée ; à défaut on retient celle de l'onduleur
    déclaré.
    """
    protections = []
    alertes = []
    bloquants = []
    justifications = []
    a_confirmer = []

    nb_chaines = resultat_chaines.nb_chaines if resultat_chaines else 0
    paralleles = _chaines_paralleles_max(resultat_chaines)
    nb_onduleurs = evaluation.nombre if evaluation is not None else (
        1 if nb_chaines else 0)
    puissance_ac_kw = (evaluation.puissance_ac_kw if evaluation is not None
                       else float(entree.onduleur.ac_kw or 0.0))
    # Onduleurs imposés : chacun a SON départ AC (disjoncteur, différentiel) ; le câble est
    # calculé sur le plus puissant, le premier de la liste.
    lots_ac = _departs_ac(entree, puissance_ac_kw)
    departs = sum(nombre for _kw, _ib, _calibre, nombre in lots_ac)
    puissance_ac_kw = lots_ac[0][0]

    # ── 1. Fusibles de chaîne — seulement à partir de 3 chaînes en parallèle ──
    calibre_fusible = None
    fusibles_exiges = paralleles >= SEUIL_CHAINES_PARALLELES_FUSIBLE
    if fusibles_exiges:
        # Modules mixtes (lot 15) : chaque chaîne porte l'Isc du module posé
        # sur SON pan ; le calibre unique F1 tient le plus fort. Mono-module :
        # toutes valent l'Isc de ``entree.module``, rien ne change.
        iscs = sorted({c.isc_a for c in resultat_chaines.chaines}
                      or {entree.module.isc_a})
        isc_retenu = iscs[-1]
        calibre_fusible, motif = calibre_fusible_chaine(isc_retenu)
        if motif:
            alertes.append(motif)
        if calibre_fusible is not None and \
                calibre_fusible > FACTEUR_FUSIBLE_MAX * iscs[0] + 1e-9:
            alertes.append(
                "calibre de fusible %s au-dessus de %s (2,4 × Isc du module "
                "posé le plus faible) — modules mixtes, à faire valider"
                % (fr_a(calibre_fusible, 0), fr_a(FACTEUR_FUSIBLE_MAX
                                                  * iscs[0])))
        if calibre_fusible is not None:
            protections.append(Protection(
                repere="F1",
                cote=COTE_DC,
                designation="Fusible gPV de chaîne, sur les deux pôles (+ et −)",
                calibre="%s A / %s" % (
                    fr(calibre_fusible, 0),
                    texte_organe(entree, FUSIBLE, resultat_chaines.chaines)),
                quantite=2 * nb_chaines,
                regle_source=(
                    "IEC 62548 §7.3.3 — protection exigée dès %d chaînes en "
                    "parallèle (%d ici) ; calibre dans [%s × Isc ; %s × Isc] = "
                    "[%s ; %s]"
                    % (SEUIL_CHAINES_PARALLELES_FUSIBLE, paralleles,
                       fr(FACTEUR_FUSIBLE_MIN, 1), fr(FACTEUR_FUSIBLE_MAX, 1),
                       fr_a(FACTEUR_FUSIBLE_MIN * isc_retenu),
                       fr_a(FACTEUR_FUSIBLE_MAX * isc_retenu))),
            ))
    elif nb_chaines:
        justifications.append(
            "fusibles de chaîne non exigés : %d chaîne(s) en parallèle au "
            "maximum, le seuil est de %d (IEC 62548 §7.3.3)"
            % (paralleles, SEUIL_CHAINES_PARALLELES_FUSIBLE))

    # ── 2. Parafoudre DC Type 2 — liaison > 10 m ou zone kéraunique ──────────
    # Une longueur nulle n'a pas été relevée (même convention que le câble) :
    # elle ne prouve pas que la liaison est sous le seuil.
    dc_m = float(entree.dc_m or 0.0)
    designation_dc = "Parafoudre DC Type 2 (coffret de chaînes)"
    if nb_chaines and (dc_m > LONGUEUR_DC_SANS_PARAFOUDRE_M
                       or entree.zone_keraunique):
        raison = ("zone kéraunique déclarée" if entree.zone_keraunique
                  else "liaison DC de %s m au-dessus du seuil de %s m"
                       % (fr(dc_m, 1), fr(LONGUEUR_DC_SANS_PARAFOUDRE_M, 0)))
        protections.append(Protection(
            repere="PDC1",
            cote=COTE_DC,
            designation=designation_dc,
            calibre="%s, In 20 kA, Up ≤ 4 kV" % texte_organe(
                entree, PARAFOUDRE, resultat_chaines.chaines),
            quantite=max(1, nb_onduleurs),
            regle_source="UTE C 15-712-1 — %s" % raison,
        ))
    elif nb_chaines and dc_m <= 0:
        a_confirmer.append(OrganeAConfirmer(
            repere="PDC1", cote=COTE_DC, designation=designation_dc,
            nom="parafoudre DC",
            motif="longueur de la liaison DC non relevée"))
    elif nb_chaines:
        justifications.append(
            "parafoudre DC non exigé : liaison DC de %s m sous le seuil de %s m "
            "et site hors zone kéraunique (UTE C 15-712-1)"
            % (fr(dc_m, 1), fr(LONGUEUR_DC_SANS_PARAFOUDRE_M, 0)))

    # ── 3. Sectionneur DC — toujours ─────────────────────────────────────────
    if nb_chaines:
        protections.append(Protection(
            repere="QDC1",
            cote=COTE_DC,
            designation="Interrupteur-sectionneur DC en amont de l'onduleur",
            calibre="%s, %s" % (
                texte_organe(entree, SECTIONNEUR, resultat_chaines.chaines),
                fr_a(_courant_dc_total(resultat_chaines), 0)),
            quantite=max(1, nb_onduleurs),
            regle_source=("UTE C 15-712-1 §5.4 / IEC 62548 §5.3 — l'onduleur "
                          "doit pouvoir être isolé de son champ en charge"),
        ))

    # ── 4. Disjoncteur AC — calibre normalisé ≥ Ib ───────────────────────────
    ib_ac = courant_emploi_ac(puissance_ac_kw, entree.phases)
    calibre_ac = None
    if ib_ac > 0:
        calibre_ac = calibre_disjoncteur(ib_ac)
        triphase = int(entree.phases or 1) == 3
        protections.extend(Protection(
            repere="QAC%d" % rang,
            cote=COTE_AC,
            designation="Disjoncteur AC %s courbe C"
                        % ("tétrapolaire" if triphase else "bipolaire"),
            calibre="%s A / %s V" % (fr(calibre, 0),
                                     fr(entree.tension_reseau_v, 0)),
            quantite=nombre,
            regle_source=("NF C 15-100 §433.1 — Ib ≤ In : Ib = %s pour %s kW "
                          "en %s, calibre normalisé immédiatement supérieur"
                          % (fr_a(ib), fr(kw, 1),
                             "triphasé 400 V" if triphase
                             else "monophasé 230 V")),
        ) for rang, (kw, ib, calibre, nombre) in enumerate(lots_ac, start=1))
        if departs > 1:
            alertes.append(
                "%d onduleurs : le disjoncteur et le câble AC sont ceux du départ de chaque "
                "onduleur ; la protection de tête et la liaison commune vers le tableau général "
                "restent à dimensionner" % departs)
        elif nb_onduleurs > 1:
            alertes.append(
                "%d onduleurs : le calibre ci-dessus est celui de la protection "
                "de tête ; chaque onduleur garde en outre son propre organe de "
                "sectionnement AC" % nb_onduleurs)

    # ── 5. Parafoudre AC Type 2 ──────────────────────────────────────────────
    if ib_ac > 0:
        protections.append(Protection(
            repere="PAC1",
            cote=COTE_AC,
            designation="Parafoudre AC Type 2 %s"
                        % ("triphasé" if int(entree.phases or 1) == 3
                           else "monophasé"),
            calibre="In 20 kA, Up ≤ 1,5 kV",
            quantite=1,
            regle_source=("NF C 15-100 §534 — parafoudre à l'origine de "
                          "l'installation AC (coordination avec le parafoudre "
                          "DC côté champ)"),
        ))

    # ── 6. DDR type A 300 mA — régime TT ─────────────────────────────────────
    # ACAL152 — aucun « TT » supposé : un régime non précisé ne pose AUCUN
    # différentiel et le DIT (l'organe dépend du régime, le régime ne se
    # devine pas).
    regime = str(entree.regime or "").strip().upper()
    if ib_ac > 0:
        if not regime:
            alertes.append(MOTIF_REGIME_NON_PRECISE)
        elif regime == REGIME_TT:
            protections.extend(Protection(
                repere="DDR%d" % rang,
                cote=COTE_AC,
                designation="Interrupteur différentiel type A",
                calibre="%d mA, %s A"
                        % (SENSIBILITE_DDR_MA,
                           fr(calibre or 0.0, 0)),
                quantite=nombre,
                regle_source=("NF C 15-100 §411.5 / §531.2 — en régime TT la "
                              "protection contre les contacts indirects repose "
                              "sur un différentiel ; type A car un onduleur PV "
                              "peut injecter une composante continue "
                              "(IEC 62109)"),
            ) for rang, (_kw, _ib, calibre, nombre) in enumerate(lots_ac, start=1))
        else:
            alertes.append(
                "régime de neutre %s : la protection contre les contacts "
                "indirects n'est pas assurée par un différentiel de tête mais "
                "par les temps de coupure des protections (NF C 15-100 §411) — "
                "à confirmer avec le gestionnaire de réseau" % regime)

    # ── 7. Coffret de protection AC/DC — héberge les organes ci-dessus ───────
    # Sa taille SUIT ce qui vient d'être retenu : elle ne se pose ni avant (les
    # organes qu'elle doit loger ne sont pas encore connus) ni après la mise à
    # la terre (le piquet et la barrette ne SONT PAS dans le coffret — la
    # confusion des deux est précisément ce que le fondateur a repéré : « why
    # do you add this line with the tableau AC/DC ? »).
    if nb_chaines or ib_ac > 0:
        organes_dc = sum(1 for p in protections
                         if p.repere.startswith(("F", "PDC", "QDC")))
        # Un coffret par onduleur : il loge UN organe de chaque sorte, quel que soit son calibre.
        organes_ac = len({p.repere.rstrip("0123456789") for p in protections
                          if p.repere.startswith(("QAC", "PAC", "DDR"))})
        protections.append(Protection(
            # « ARM » (armoire), jamais « CF » : un repère qui CONTIENDRAIT
            # « F1 » comme sous-chaîne se ferait confondre avec le fusible de
            # chaîne par tout contrôle textuel (bordereau, note) — piège réel,
            # débusqué par ``test_electrique_nomenclature.py``.
            repere="ARM1",
            # UNE seule enveloppe pour les deux côtés : la ranger côté DC la
            # ferait disparaître d'un dossier qui n'a qu'une ligne « protection
            # AC », et réciproquement.
            cote=COTE_COMMUN,
            designation="Coffret de protection AC/DC (tableau)",
            calibre="IP65, %d organe(s) DC + %d organe(s) AC"
                    % (organes_dc, organes_ac),
            quantite=max(1, nb_onduleurs),
            regle_source=("NF C 15-100 §512.2 — organes de protection réunis "
                          "dans une enveloppe unique adaptée aux conditions "
                          "d'installation"),
        ))

    # ── 8. Mise à la terre — liaison équipotentielle TOUJOURS, prise EN SUS ──
    # La prise de terre (piquet + barrette) n'est PLUS un défaut : décision
    # fondateur 19/08/2026, le client est réputé déjà équipé et la vendre sans
    # le dire serait facturer un service en silence. Sans elle, l'obligation
    # normative ne disparaît pas pour autant : une JUSTIFICATION de
    # vérification la remplace dans la note de calcul, pour qu'un dossier
    # sans T1 ne se lise jamais comme un dossier sans terre.
    if nb_chaines or ib_ac > 0:
        if entree.inclure_prise_terre:
            protections.append(Protection(
                repere="T1",
                cote=COTE_COMMUN,
                designation=("Prise de terre : piquet + barrette de coupure "
                             "(si absente chez le client — service en sus)"),
                calibre="≤ 100 Ω",
                quantite=1,
                regle_source=("NF C 15-100 §542 — valeur de prise de terre "
                              "compatible avec le différentiel %d mA en "
                              "régime TT" % SENSIBILITE_DDR_MA),
            ))
        else:
            # JUSTIFICATION, pas une alerte : même discipline que « fusibles
            # NON exigés » plus haut — la règle a été EXAMINÉE (elle reste
            # dans la note de calcul), mais ce n'est pas un problème à
            # signaler en tête d'écran. Le bandeau d'alertes doit rester le
            # signal d'un vrai problème, jamais un rappel routinier posé sur
            # CHAQUE dossier.
            justifications.append(
                "prise de terre non fournie par défaut (réputée déjà en "
                "place chez le client) — continuité de terre existante à "
                "vérifier, ≤ 100 Ω (NF C 15-100 §542) ; piquet et barrette de "
                "coupure en service en sus si absente")
        protections.append(Protection(
            repere="T2",
            cote=COTE_COMMUN,
            designation=("Liaison équipotentielle des masses "
                         "(structure, cadres modules, coffrets)"),
            calibre="6 mm² Cu minimum",
            quantite=1,
            regle_source=("UTE C 15-712-1 / NF C 15-100 §542.4 — toutes les "
                          "masses métalliques du champ sont reliées à la même "
                          "barrette de terre"),
        ))

    # ── 9. Parc batterie ──────────────────────────────────────────────────────
    # AUCUN organe de protection posé ici, et ce n'est pas un oubli : décision
    # fondateur 19/08/2026, TAQINOR ne pose pas de fusible/sectionneur dédié
    # sur le parc de stockage (« I don't install fuses for batteries »). Le
    # câblage batterie lui-même reste au bordereau (câble DC 25 mm²,
    # ``core.electrique.nomenclature``) — seul l'organe de coupure disparaît.

    if resultat_chaines is not None:
        bloquants.extend(resultat_chaines.bloquants)
        alertes.extend(resultat_chaines.alertes)
    if evaluation is not None:
        bloquants.extend(evaluation.bloquants)
        alertes.extend(evaluation.alertes)

    return ResultatProtections(
        protections=tuple(protections),
        bloquants=tuple(bloquants),
        alertes=tuple(alertes),
        calibre_ac_a=calibre_ac,
        courant_ac_ib_a=ib_ac,
        justifications=tuple(justifications),
        a_confirmer=tuple(a_confirmer),
        calibre_fusible_a=calibre_fusible,
        fusibles_exiges=fusibles_exiges,
    )


def _courant_dc_total(resultat_chaines):
    """Isc cumulé de la plus chargée des entrées MPPT — calibre du sectionneur."""
    if resultat_chaines is None or not resultat_chaines.chaines:
        return 0.0
    par_mppt = {}
    for chaine in resultat_chaines.chaines:
        par_mppt[chaine.mppt] = par_mppt.get(chaine.mppt, 0.0) + chaine.isc_a
    return max(par_mppt.values())
