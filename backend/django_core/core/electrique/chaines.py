# -*- coding: utf-8 -*-
"""PV34 — des modules d'un PAN aux CHAÎNES série, dans la fenêtre de tension.

Physique portée À L'IDENTIQUE de ``apps/ventes/solar_design.py::string_design``
(le calcul historique, éprouvé en production) :

* les tensions dérivent LINÉAIREMENT avec la température de cellule
  (``V(T) = V_stc × (1 + coeff/100 × (T − 25))``) ; le coefficient est négatif,
  donc **à froid la tension MONTE** — c'est le cas dimensionnant de la borne
  haute, et c'est le seul dont le dépassement DÉTRUIT l'onduleur ;
* la longueur de chaîne admissible est encadrée par QUATRE bornes : Voc à froid
  sous la tension maximale absolue, Vmp à froid sous le haut de plage MPPT, Vmp
  à chaud au-dessus du bas de plage MPPT, Vmp à chaud au-dessus de la tension de
  démarrage ;
* la répartition privilégie des chaînes ÉGALES dont le nombre est multiple des
  entrées MPPT, puis les chaînes les plus longues (moins de câblage).

Ce que le noyau AJOUTE au calcul historique — et qui n'y était pas :

1. **Un groupe par PAN, jamais mélangé sur une entrée MPPT.** Deux orientations
   n'atteignent pas leur point de puissance maximale au même instant : un MPPT
   commun suivrait le plus faible des deux toute la journée. La perte est
   permanente et invisible au bordereau — elle est donc NOMMÉE ici.
2. **La longueur imposée passe par la physique.** ``longueur_chaine_forcee``
   n'est acceptée que DANS la plage admissible calculée ; hors plage, elle est
   refusée AVEC MOTIF en français (et le calcul retombe sur la longueur
   physique) plutôt que d'être appliquée en silence.
3. **Le courant d'entrée MPPT choisit la répartition** (PV85). Les chaînes
   d'une même entrée additionnent leur Imp : deux chaînes de modules 710 Wc
   (2 × 17,59 A) sur une entrée admettant 26 A écrêtent EN PERMANENCE. La
   répartition « une chaîne par entrée » l'emporte donc sur l'équilibrage et
   sur la longueur ; quand aucune répartition ne tient, l'avertissement de
   conformité est prononcé au lieu d'un silence.
"""

import math
from dataclasses import dataclass
from typing import Optional, Tuple

from core.electrique.protections import (
    LONGUEUR_DC_SANS_PARAFOUDRE_M, SEUIL_CHAINES_PARALLELES_FUSIBLE,
)
from core.electrique.tensions_dc import (
    CABLE, FUSIBLE, depasse, limite_toujours_exigee, limites_des_organes,
    modules_max,
)
from core.electrique.types import (
    NATURE_FONCTIONNELLE, NATURE_MATERIELLE, STATUT_ALERTE, STATUT_BLOQUANT,
    STATUT_NON_VERIFIABLE, STATUTS_ALERTANTS, Chaine, VerdictElectrique, fr,
    fr_a, fr_v, libelle_entree_mppt, libelles)

__all__ = [
    "FenetreChaine", "RepartitionPan", "ResultatChaines",
    "ChoixLongueur", "PartitionEcartee",
    "LONGUEUR_MAX_NON_BORNEE",
    "SOURCE_FICHE_ONDULEUR", "SOURCE_FICHES", "SOURCE_SAISIE",
    "SOURCE_REPARTITION",
    "MOTIF_HORS_FENETRE_HAUTE", "MOTIF_HORS_FENETRE_BASSE",
    "MOTIF_PARTITION_NON_EGALE", "MOTIF_SURCHARGE_MPPT",
    "MOTIF_CHAINE_PLUS_COURTE", "MOTIFS_ECARTEMENT",
    "CRITERE_COURANT_ENTREE", "CRITERE_CHAINE_LA_PLUS_LONGUE",
    "CRITERE_SEULE_PARTITION", "CRITERE_AUCUNE_PARTITION",
    "CRITERE_CHAINES_INEGALES",
    "fenetre_admissible", "concevoir_chaines",
]

#: CALX216 — les SEULS motifs d'écartement d'une partition. La liste est
#: FERMÉE : elle n'énonce aucune heuristique que ``_choisir_longueur`` ne
#: pratique pas déjà, elle NOMME celles qu'il pratiquait en silence.
MOTIF_HORS_FENETRE_HAUTE = "hors fenêtre haute"
MOTIF_HORS_FENETRE_BASSE = "hors fenêtre basse"
MOTIF_PARTITION_NON_EGALE = "partition non égale"
MOTIF_SURCHARGE_MPPT = "surcharge d'entrée MPPT"
MOTIF_CHAINE_PLUS_COURTE = "chaîne plus courte à critère de courant égal"
MOTIFS_ECARTEMENT = (MOTIF_HORS_FENETRE_HAUTE, MOTIF_HORS_FENETRE_BASSE,
                     MOTIF_PARTITION_NON_EGALE, MOTIF_SURCHARGE_MPPT,
                     MOTIF_CHAINE_PLUS_COURTE)

#: CALX216 — le critère qui a RETENU la partition. Ce sont les deux critères
#: de ``_choisir_longueur``, dans leur ordre, plus les deux cas dégénérés
#: (une seule partition admissible, aucune).
CRITERE_COURANT_ENTREE = ("courant d'entrée MPPT — d'autres partitions "
                          "surchargent l'entrée, la retenue non")
CRITERE_CHAINE_LA_PLUS_LONGUE = "chaîne la plus longue à critère de courant égal"
CRITERE_SEULE_PARTITION = "seule partition égale dans la fenêtre de tension"
CRITERE_AUCUNE_PARTITION = "aucune partition égale dans la fenêtre de tension"
#: Le critère d'une répartition à chaînes INÉGALES d'une entrée à l'autre
#: (``EntreeElectrique.chaines_inegales_entre_entrees``) : elle ne remplace la
#: partition égale que quand celle-ci ne tient pas.
CRITERE_CHAINES_INEGALES = (
    "chaînes de longueurs différentes d'une entrée MPPT à l'autre (égales sur "
    "une même entrée) — la partition égale dépassait le courant d'une entrée "
    "ou laissait des modules hors chaîne")

#: CALX215 — d'OÙ sort la borne que chaque verdict a comparée. Quatre
#: provenances, et aucune autre : la fiche de l'onduleur, le COUPLE de fiches
#: (module et onduleur) quand la borne naît de leur comparaison, la saisie de
#: l'utilisateur (longueur de chaîne imposée), et la répartition elle-même
#: (nombre d'entrées disponibles, reste de division) qui ne compare aucune
#: fiche. Aucun verdict ne sort sans l'une d'elles.
SOURCE_FICHE_ONDULEUR = "fiche constructeur onduleur"
SOURCE_FICHES = "fiches constructeur module et onduleur"
SOURCE_SAISIE = "saisie — longueur de chaîne imposée"
SOURCE_REPARTITION = "répartition du champ (entrées MPPT et modules)"

#: Longueur de chaîne retenue quand AUCUNE borne haute n'est vérifiable —
#: c'est-à-dire quand ni le couple (Voc module, tension maximale onduleur) ni
#: le couple (Vmp module, haut de plage MPPT) n'est publié. Le moteur ne
#: FABRIQUE alors pas de plafond : il ne coupe pas le champ sur un chiffre que
#: personne n'a écrit, il pose UNE chaîne (la pratique de l'installateur) et
#: NOMME la borne non vérifiable dans ses alertes — donc dans la note de
#: calcul. La valeur est un plafond de garde, jamais une limite d'ingénierie :
#: aucun champ PV réel ne l'atteint.
LONGUEUR_MAX_NON_BORNEE = 10 ** 6

#: Libellés FRANÇAIS des bornes que le moteur n'a pas pu vérifier — repris tels
#: quels dans l'alerte, pour que le lecteur sache quel chiffre manque.
_BORNE_VOC = ("borne haute Voc à froid (tension circuit ouvert du module ou "
              "tension maximale de l'onduleur non renseignée)")
_BORNE_MPPT_HAUT = ("borne haute plage MPPT (Vmp du module ou haut de plage "
                    "MPPT de l'onduleur non renseigné)")
_BORNE_MPPT_BAS = ("borne basse plage MPPT (Vmp du module non renseigné)")
_BORNE_DEMARRAGE = ("borne basse tension de démarrage (Vmp du module non "
                    "renseigné)")


def _borne_texte(borne):
    """Une borne, ou l'aveu qu'elle n'est pas vérifiable — jamais un chiffre."""
    return "non vérifiable" if borne is None else str(borne)


def _verdict(verdicts, code, nature, statut, libelle, borne=None, valeur=None,
             source="", fenetre=None, temperature_c=None):
    """Enregistre UN verdict et rend son libellé — l'unique porte de sortie.

    Toute phrase que ce module prononce passe par ici : l'objet structuré et la
    liste historique naissent donc du MÊME appel, et il devient impossible
    d'ajouter un message qui n'aurait pas de code.

    ``fenetre`` + ``temperature_c`` (CALX214) — quand le contrôle a été évalué
    À UNE TEMPÉRATURE, elle est publiée DANS UN CHAMP avec sa provenance et,
    si elle n'est pas sourcée, la mention que l'applicatif a rédigée. Les deux
    voyagent ensemble : un contrôle sans température garde les trois champs à
    leur valeur neutre.
    """
    verdicts.append(VerdictElectrique(
        code=code, nature=nature, statut=statut, libelle=libelle,
        borne=borne, valeur=valeur, source=source,
        temperature_c=(None if temperature_c is None
                       else float(temperature_c)),
        temperature_source=getattr(fenetre, "temp_source", None),
        temperature_mention=getattr(fenetre, "temp_mention", "") or ""))
    return libelle


def _entier(valeur, defaut=0):
    """Entier tolérant — le moteur ne lève JAMAIS sur une entrée dégradée."""
    try:
        n = int(valeur)
    except (TypeError, ValueError):
        return defaut
    return n if n >= 0 else defaut


@dataclass(frozen=True)
class FenetreChaine:
    """Plage de longueurs de chaîne ADMISSIBLE, avec les 4 bornes qui la ferment.

    Les quatre bornes intermédiaires sont conservées : la note de calcul doit
    pouvoir dire LAQUELLE ferme la plage (« 20 modules max — c'est le haut de
    plage MPPT qui limite, pas la tension maximale »).

    Une borne vaut ``None`` quand elle est NON VÉRIFIABLE : l'une des deux
    tensions qu'elle compare manque aux fiches. Le moteur ne la remplace alors
    par aucun chiffre (règle fondateur « zéro chiffre inventé ») — la borne est
    simplement absente du calcul et NOMMÉE dans ``bornes_non_verifiables``.
    """

    longueur_min: int
    longueur_max: int
    voc_froid_unitaire_v: float
    vmp_froid_unitaire_v: float
    vmp_chaud_unitaire_v: float
    max_par_voc: Optional[int]
    max_par_mppt: Optional[int]
    min_par_mppt: Optional[int]
    min_par_demarrage: Optional[int]
    temp_froid_c: float
    temp_chaud_c: float
    trop_etroite: bool = False
    motif: str = ""
    #: Bornes que les fiches ne permettent pas de vérifier (libellés français).
    bornes_non_verifiables: Tuple[str, ...] = ()
    #: CALX214 — la PROVENANCE des deux températures ci-dessus (relevé de
    #: site, série météo type, ou ``None`` = aucune source établie) et la
    #: mention qui accompagne alors chaque verdict. Elles ne changent AUCUN
    #: calcul : elles accompagnent les verdicts que la fenêtre fait naître.
    temp_source: Optional[str] = None
    temp_mention: str = ""
    #: Tensions assignées du matériel DC (``tensions_dc.limites_des_organes``)
    #: et la longueur qu'elles permettent ; vide = non jugées (pompage).
    limites_organes: tuple = ()
    max_par_organe: Optional[int] = None

    @property
    def limite_organes_v(self):
        """La plus basse tension assignée du matériel DC toujours posé."""
        return limite_toujours_exigee(self.limites_organes)

    @property
    def organe_ferme_la_plage(self):
        """Le matériel DC limite-t-il la chaîne AVANT l'onduleur ?"""
        bornes = [b for b in (self.max_par_voc, self.max_par_mppt)
                  if b is not None]
        return self.max_par_organe is not None and (
            not bornes or self.max_par_organe < min(bornes))

    def admet(self, longueur):
        """La longueur tient-elle dans la plage admissible ?"""
        return self.longueur_min <= longueur <= self.longueur_max

    @property
    def plafond_non_verifiable(self):
        """Aucune des deux bornes hautes n'est calculable sur les fiches."""
        return self.longueur_max >= LONGUEUR_MAX_NON_BORNEE

    @property
    def texte(self):
        """« 12 à 20 modules par chaîne » — ou l'aveu quand le haut manque."""
        if self.plafond_non_verifiable:
            return ("%d modules par chaîne au moins, borne haute non "
                    "vérifiable" % self.longueur_min)
        return ("%d à %d modules par chaîne"
                % (self.longueur_min, self.longueur_max))


@dataclass(frozen=True)
class PartitionEcartee:
    """Une partition NON retenue et le motif — en français — de son écartement.

    ``nb_chaines`` vaut 0 quand la longueur ne divise pas le pan : il n'existe
    alors aucune partition en chaînes ÉGALES de cette longueur, ce que dit
    précisément ``MOTIF_PARTITION_NON_EGALE``.
    """

    longueur: int
    nb_chaines: int
    motif: str


class ChoixLongueur(tuple):
    """``(longueur, nb_chaines)`` — ET le motif du choix (CALX216).

    C'est un 2-uplet À PART ENTIÈRE : ``longueur, nb_chaines = choix`` marche
    comme avant, ``choix == (8, 1)`` reste vrai, et les appelants historiques
    (``apps.ventes.solar_design._choose_string_layout``, qui RE-EXPORTE cette
    fonction) ne voient aucun changement. Le motif s'ajoute À CÔTÉ du couple,
    jamais à sa place : c'est ce qui rend la tâche non régressive par
    construction.
    """

    def __new__(cls, longueur, nb_chaines, critere_retenu="",
                partitions_ecartees=()):
        choix = super().__new__(cls, (int(longueur), int(nb_chaines)))
        choix._critere_retenu = str(critere_retenu)
        choix._partitions_ecartees = tuple(partitions_ecartees)
        return choix

    @property
    def longueur(self):
        return self[0]

    @property
    def nb_chaines(self):
        return self[1]

    @property
    def critere_retenu(self):
        """Lequel des deux critères a tranché — jamais une phrase inventée."""
        return self._critere_retenu

    @property
    def partitions_ecartees(self):
        """Les partitions écartées, chacune avec SON motif."""
        return self._partitions_ecartees


@dataclass(frozen=True)
class RepartitionPan:
    """Découpage d'UN pan — le reste est ANNONCÉ, jamais dissimulé."""

    pan: str
    nb_modules: int
    longueur_chaine: int
    nb_chaines: int
    reste: int
    mppt: Tuple[int, ...] = ()
    homogene: bool = True
    #: CALX216 — POURQUOI cette longueur, et pourquoi pas les autres. Vides
    #: quand la longueur a été IMPOSÉE : aucun choix n'a eu lieu, et publier
    #: un critère là où l'utilisateur a tranché serait un motif fabriqué.
    critere_longueur: str = ""
    partitions_ecartees: Tuple[PartitionEcartee, ...] = ()

    @property
    def modules_en_chaine(self):
        return self.nb_chaines * self.longueur_chaine


@dataclass(frozen=True)
class ResultatChaines:
    """Conception de chaînes complète — chaînes, plage, refus et alertes."""

    chaines: Tuple[Chaine, ...] = ()
    fenetre: Optional[FenetreChaine] = None
    repartitions: Tuple[RepartitionPan, ...] = ()
    bloquants: Tuple[str, ...] = ()
    alertes: Tuple[str, ...] = ()
    longueur_forcee: Optional[int] = None
    longueur_forcee_acceptee: Optional[bool] = None
    #: CALX215 — les MÊMES verdicts, structurés (code, nature, statut, borne,
    #: valeur, source). ``bloquants`` et ``alertes`` en DÉRIVENT : elles restent
    #: produites mot pour mot pour ne rien casser en aval, mais elles ne sont
    #: plus la seule chose que le consommateur reçoit.
    verdicts: Tuple[VerdictElectrique, ...] = ()

    @property
    def nb_chaines(self):
        return len(self.chaines)

    @property
    def reste_total(self):
        return sum(r.reste for r in self.repartitions)

    @property
    def puissance_kwc(self):
        return sum(c.puissance_kwc for c in self.chaines)

    @property
    def chaines_par_mppt(self):
        """Nombre de chaînes sur chaque entrée MPPT — clé du courant d'entrée."""
        compte = {}
        for chaine in self.chaines:
            compte[chaine.mppt] = compte.get(chaine.mppt, 0) + 1
        return tuple(compte.get(i, 0)
                     for i in range(1, (max(compte) + 1) if compte else 1))


# ----------------------------------------------------------- fenêtre de tension
def fenetre_admissible(module, onduleur, temp_froid_c, temp_chaud_c,
                       temp_source=None, temp_mention="", limites_organes=()):
    """Plage [longueur_min, longueur_max] admissible pour le couple module/onduleur.

    Port À L'IDENTIQUE des quatre bornes de ``string_design`` :

    * ``max_par_voc``       = ⌊V_max_abs / Voc(froid)⌋ — sécurité MATÉRIEL ;
    * ``max_par_mppt``      = ⌊V_mppt_max / Vmp(froid)⌋ — écrêtage sinon ;
    * ``min_par_mppt``      = ⌈V_mppt_min / Vmp(chaud)⌉ — MPPT hors plage sinon ;
    * ``min_par_demarrage`` = ⌈V_démarrage / Vmp(chaud)⌉ — l'onduleur ne part pas.

    ``temp_source`` / ``temp_mention`` (CALX214) — la PROVENANCE des deux
    températures, recopiée telle quelle sur la fenêtre puis sur chaque verdict
    qu'elle fait naître. Aucun calcul n'en dépend : elles rendent seulement
    opposable le « à −5 °C » que les phrases écrivaient déjà.

    ``limites_organes`` — tensions assignées du matériel DC : elles bornent
    aussi la longueur. Absentes, les quatre bornes ci-dessus restent seules.

    Quand la plage est VIDE (max < min), la fenêtre est déclarée « trop étroite »
    AVEC MOTIF : aucun couple module/onduleur ne satisfait à la fois la borne
    haute à froid et le démarrage à chaud. Le calcul continue quand même, borné
    par la seule sécurité matériel — mais le verdict, lui, est bloquant.
    """
    voc_froid = module.tension_voc_a(temp_froid_c)
    vmp_froid = module.tension_vmp_a(temp_froid_c)
    vmp_chaud = module.tension_vmp_a(temp_chaud_c)
    v_demarrage = onduleur.tension_demarrage_v

    # RÈGLE FONDATEUR « zéro chiffre inventé » — une borne ne se calcule que si
    # les DEUX tensions qu'elle compare sont publiées. Sinon elle vaut ``None``
    # (non vérifiable) et ne ferme RIEN : le repli historique posait ici « 1 »,
    # c'est-à-dire une chaîne d'UN module — une limite fabriquée, plus sévère
    # que tout ce qu'une fiche aurait pu dire.
    non_verifiables = []
    max_par_voc = None
    if voc_froid > 0 and onduleur.v_max_abs > 0:
        max_par_voc = int(math.floor(onduleur.v_max_abs / voc_froid))
    else:
        non_verifiables.append(_BORNE_VOC)
    max_par_mppt = None
    if vmp_froid > 0 and onduleur.mppt_v_max > 0:
        max_par_mppt = int(math.floor(onduleur.mppt_v_max / vmp_froid))
    else:
        non_verifiables.append(_BORNE_MPPT_HAUT)

    # Bornes BASSES : une borne non publiée par l'onduleur (0 V) n'exige rien —
    # ce n'est pas un trou de fiche, c'est l'absence d'exigence. Seul un Vmp
    # module manquant rend la borne non vérifiable.
    min_par_mppt = None
    if vmp_chaud > 0:
        min_par_mppt = int(math.ceil(onduleur.mppt_v_min / vmp_chaud))
    elif onduleur.mppt_v_min > 0:
        non_verifiables.append(_BORNE_MPPT_BAS)
    min_par_demarrage = None
    if vmp_chaud > 0:
        min_par_demarrage = int(math.ceil(v_demarrage / vmp_chaud))
    elif v_demarrage > 0:
        non_verifiables.append(_BORNE_DEMARRAGE)

    longueur_min = max([1] + [b for b in (min_par_mppt, min_par_demarrage)
                              if b])
    limite_organes = limite_toujours_exigee(limites_organes)
    max_par_organe = (None if limite_organes is None
                      else modules_max(limite_organes, voc_froid))
    # Un onduleur muet laisse la plage ouverte : le matériel DC ne la ferme
    # pas à sa place (la chaîne posée reste jugée par ``_verdicts_tension``).
    plafonds = [b for b in (max_par_voc, max_par_mppt) if b is not None]
    if plafonds and max_par_organe is not None:
        plafonds.append(max_par_organe)
    longueur_max = (max(1, min(plafonds)) if plafonds
                    else LONGUEUR_MAX_NON_BORNEE)

    trop_etroite = bool(plafonds) and longueur_max < longueur_min
    motif = ""
    if trop_etroite:
        motif = (
            "fenêtre de tension trop étroite pour ce couple module/onduleur : "
            "il faut au moins %d modules pour démarrer le MPPT à %s °C "
            "(Vmp chaud %s) et au plus %d pour rester sous la borne haute à "
            "%s °C (Voc froid %s, Vmp froid %s) — aucune longueur de chaîne ne "
            "satisfait les deux"
            % (longueur_min, fr(temp_chaud_c, 0), fr_v(vmp_chaud),
               longueur_max, fr(temp_froid_c, 0), fr_v(voc_froid),
               fr_v(vmp_froid)))
        if max_par_organe is not None and max_par_organe < min(
                b for b in (max_par_voc, max_par_mppt) if b is not None):
            motif += (" (c'est le matériel DC de %s qui limite la chaîne)"
                      % fr_v(limite_organes, 0))
        # Repli « meilleur effort » : on ne garde que la sécurité MATÉRIEL
        # (le Voc à froid), ou à défaut la seule borne haute vérifiable.
        materiels = [b for b in (max_par_voc, max_par_organe)
                     if b is not None]
        longueur_max = max(1, min(materiels or plafonds))
        longueur_min = 1

    return FenetreChaine(
        longueur_min=longueur_min,
        longueur_max=longueur_max,
        voc_froid_unitaire_v=voc_froid,
        vmp_froid_unitaire_v=vmp_froid,
        vmp_chaud_unitaire_v=vmp_chaud,
        max_par_voc=max_par_voc,
        max_par_mppt=max_par_mppt,
        min_par_mppt=min_par_mppt,
        min_par_demarrage=min_par_demarrage,
        temp_froid_c=temp_froid_c,
        temp_chaud_c=temp_chaud_c,
        trop_etroite=trop_etroite,
        motif=motif,
        bornes_non_verifiables=tuple(non_verifiables),
        temp_source=temp_source or None,
        temp_mention=temp_mention or "",
        limites_organes=tuple(limites_organes),
        max_par_organe=max_par_organe,
    )


# --------------------------------------------------------------- répartition
def _surcharge_mppt(nb_chaines, n_mppt, imp_a, i_max_mppt_a):
    """Le paquet de chaînes le plus chargé dépasse-t-il le courant d'entrée ?

    La répartition est la plus égale possible : l'entrée la plus chargée porte
    ``⌈nb_chaines / n_mppt⌉`` chaînes, donc autant de fois l'Imp d'une chaîne.
    Sans limite connue (``i_max_mppt_a = 0``), la question ne se pose pas — le
    moteur ne fabrique jamais une contrainte qu'aucune fiche ne donne.
    """
    if i_max_mppt_a <= 0 or imp_a <= 0:
        return False
    par_entree = -(-nb_chaines // max(1, n_mppt))    # division par excès
    return par_entree * imp_a > i_max_mppt_a + 1e-9


def _choisir_longueur(nb_modules, n_mppt, longueur_min, longueur_max,
                      imp_a=0.0, i_max_mppt_a=0.0):
    """``(longueur, nb_chaines)`` — chaînes ÉGALES, longueur admissible.

    On cherche une partition de ``nb_modules`` en chaînes ÉGALES dont la
    longueur tient dans la plage admissible. ``(0, 0)`` si aucune partition
    égale n'existe.

    DEUX critères, dans cet ordre, et RIEN d'autre :

    1. **Le courant d'entrée MPPT** (PV85). Une partition qui obligerait à
       empiler deux chaînes sur une entrée trop étroite (deux chaînes de
       CS7N-710 = 35,18 A sur les 26 A d'un Deye SG05LP3) est reléguée
       derrière toute partition qui tient UNE chaîne par entrée — l'écrêtage
       qui en résulterait est permanent et n'apparaîtrait sur aucune ligne du
       bordereau. Quand AUCUNE partition ne tient (plus de chaînes que
       d'entrées, quoi qu'on fasse), ce critère ne départage plus rien et
       ``_verdicts_courant`` prononce l'avertissement de conformité.
    2. **La chaîne la plus LONGUE**, donc le MOINS de chaînes possible.

    RÈGLE FONDATEUR 24/08/2026 — LE CRITÈRE « nombre de chaînes multiple des
    entrées MPPT » EST SUPPRIMÉ. Il passait AVANT la longueur et coupait donc
    en deux tout champ dont la moitié tenait encore dans la fenêtre de tension :
    8 panneaux sur un onduleur à 2 entrées ressortaient en 2 chaînes de 4 alors
    qu'une chaîne unique de 8 est électriquement valide — et c'est ainsi que
    l'installateur câble. Un champ n'est SPLITÉ que lorsque la physique
    l'impose (la fenêtre de tension ferme la longueur, ou le courant d'entrée
    MPPT ci-dessus) ou lorsque les modules sont sur des PANS distincts (traité
    en amont : un pan ne partage jamais une entrée). « Occuper les deux
    entrées » n'est pas une exigence électrique : c'est un confort de câblage
    qui coûtait un départ DC, un jeu de connecteurs et une longueur de câble
    en plus, sur chaque dossier.

    CALX216 — le résultat PORTE désormais son motif : ``critere_retenu`` dit
    lequel des deux critères a tranché, ``partitions_ecartees`` dit pourquoi
    chacune des autres longueurs n'a pas été retenue. Le couple numérique,
    lui, est rigoureusement celui d'avant : la boucle de décision ci-dessous
    n'a pas bougé d'une ligne, le motif se calcule APRÈS elle et ne peut donc
    pas l'influencer.
    """
    meilleur = (0, 0)
    meilleur_score = None
    for nb_chaines in range(1, nb_modules + 1):
        if nb_modules % nb_chaines != 0:
            continue
        longueur = nb_modules // nb_chaines
        if longueur < longueur_min or longueur > longueur_max:
            continue
        surcharge = 1 if _surcharge_mppt(nb_chaines, n_mppt, imp_a,
                                         i_max_mppt_a) else 0
        score = (surcharge, -longueur)
        if meilleur_score is None or score < meilleur_score:
            meilleur_score = score
            meilleur = (longueur, nb_chaines)

    ecartees = _partitions_ecartees(nb_modules, n_mppt, longueur_min,
                                    longueur_max, imp_a, i_max_mppt_a,
                                    meilleur, meilleur_score)
    return ChoixLongueur(meilleur[0], meilleur[1],
                         _critere_retenu(meilleur_score, ecartees), ecartees)


def _motif_ecartement(longueur, nb_modules, longueur_min, longueur_max,
                      surcharge, surcharge_retenue):
    """Le motif — UN seul — pour lequel cette longueur n'a pas été retenue.

    L'ordre d'examen est celui du calcul lui-même : la fenêtre de tension
    ferme d'abord (elle est physique), l'égalité de la partition ensuite (le
    moteur ne câble que des chaînes égales), le courant d'entrée enfin, et à
    critère de courant ÉGAL c'est la longueur qui départage.
    """
    if longueur > longueur_max:
        return MOTIF_HORS_FENETRE_HAUTE
    if longueur < longueur_min:
        return MOTIF_HORS_FENETRE_BASSE
    if nb_modules % longueur:
        return MOTIF_PARTITION_NON_EGALE
    if surcharge and not surcharge_retenue:
        return MOTIF_SURCHARGE_MPPT
    return MOTIF_CHAINE_PLUS_COURTE


def _partitions_ecartees(nb_modules, n_mppt, longueur_min, longueur_max,
                         imp_a, i_max_mppt_a, meilleur, meilleur_score):
    """Toutes les longueurs de chaîne NON retenues, chacune avec son motif.

    Le balayage couvre 1 → ``nb_modules`` : le lecteur qui demande « pourquoi
    pas 7 modules par chaîne ? » trouve la réponse, qu'elle tienne à la
    fenêtre de tension, à l'égalité de la partition ou au courant d'entrée.
    """
    surcharge_retenue = meilleur_score[0] if meilleur_score else 0
    ecartees = []
    for longueur in range(1, nb_modules + 1):
        if longueur == meilleur[0] and meilleur_score is not None:
            continue
        nb_chaines = (nb_modules // longueur if nb_modules % longueur == 0
                      else 0)
        surcharge = (1 if nb_chaines and _surcharge_mppt(
            nb_chaines, n_mppt, imp_a, i_max_mppt_a) else 0)
        ecartees.append(PartitionEcartee(
            longueur=longueur, nb_chaines=nb_chaines,
            motif=_motif_ecartement(longueur, nb_modules, longueur_min,
                                    longueur_max, surcharge,
                                    surcharge_retenue)))
    return tuple(ecartees)


def _critere_retenu(meilleur_score, ecartees):
    """Lequel des DEUX critères a discriminé — ou l'aveu qu'aucun n'a pu jouer.

    Chaque phrase rendue est un FAIT sur ce balayage-ci, jamais une règle
    générale : « d'autres partitions surchargent l'entrée, la retenue non » ne
    sort que si c'est vrai des deux côtés.
    """
    if meilleur_score is None:
        return CRITERE_AUCUNE_PARTITION
    motifs = {partition.motif for partition in ecartees}
    if MOTIF_SURCHARGE_MPPT in motifs and not meilleur_score[0]:
        return CRITERE_COURANT_ENTREE
    if MOTIF_CHAINE_PLUS_COURTE in motifs:
        return CRITERE_CHAINE_LA_PLUS_LONGUE
    return CRITERE_SEULE_PARTITION


def _repartir(nb_chaines, entrees):
    """Répartit ``nb_chaines`` sur ``entrees`` entrées, le plus également possible."""
    nombre = max(1, len(entrees))
    base = nb_chaines // nombre
    extra = nb_chaines % nombre
    return tuple(base + (1 if i < extra else 0) for i in range(nombre))


def _allouer_mppt(nb_pans, n_mppt):
    """Alloue les entrées MPPT aux pans — un pan ne PARTAGE jamais une entrée.

    Chaque pan reçoit un BLOC d'entrées consécutives ; quand il y a plus de pans
    que d'entrées, les pans excédentaires retombent en boucle sur les entrées
    existantes et le partage qui en résulte est NOMMÉ par l'appelant (c'est une
    perte de production, pas un détail de câblage).
    """
    n_mppt = max(1, n_mppt)
    if nb_pans <= 0:
        return ()
    if nb_pans > n_mppt:
        return tuple((i % n_mppt + 1,) for i in range(nb_pans))
    part = n_mppt // nb_pans
    extra = n_mppt % nb_pans
    blocs = []
    curseur = 1
    for i in range(nb_pans):
        taille = part + (1 if i < extra else 0)
        blocs.append(tuple(range(curseur, curseur + taille)))
        curseur += taille
    return tuple(blocs)


# ------------------------------------------- chaînes inégales entre entrées
def _entrees_hors_borne(comptes, module, onduleur):
    """``(entrées au-dessus de l'Isc PUBLIÉ, entrées au-dessus de l'Imp admis)``.

    Les deux bornes de ``_verdicts_courant``, comptées entrée par entrée pour
    ``comptes`` chaînes en parallèle : une borne non publiée ne compte rien.
    """
    isc_publie = onduleur.isc_max_mppt_a
    isc = sum(1 for nombre in comptes
              if isc_publie is not None and isc_publie > 0
              and module.isc_a > 0
              and nombre * module.isc_a > isc_publie + 1e-9)
    imp = sum(1 for nombre in comptes
              if onduleur.i_max_mppt_a > 0 and module.imp_a > 0
              and nombre * module.imp_a > onduleur.i_max_mppt_a + 1e-9)
    return isc, imp


def _ecart_de_la_partition_egale(nb_modules, entrees, fenetre, module,
                                 onduleur, longueur, nb_chaines):
    """``(isc, imp, reste)`` de la répartition ÉGALE telle que le moteur la pose.

    ``(0, 0, 0)`` = la partition égale tient : rien n'est cherché ailleurs, et
    le résultat reste octet pour octet celui d'avant. Le repli sans partition
    égale est évalué EXACTEMENT comme ``concevoir_chaines`` le pose.
    """
    if longueur <= 0 or nb_chaines <= 0:
        longueur = max(1, min(nb_modules, fenetre.longueur_max))
        nb_chaines = nb_modules // longueur
        if nb_chaines <= 0:
            nb_chaines, longueur = 1, nb_modules
    isc, imp = _entrees_hors_borne(_repartir(nb_chaines, entrees), module,
                                   onduleur)
    return isc, imp, nb_modules - nb_chaines * longueur


def _repartition_inegale(nb_modules, entrees, fenetre, module, onduleur,
                         ecart_egal):
    """Chaînes de DEUX longueurs sur des entrées distinctes, ou ``None``.

    Le cas réel (fiche Deye 20 kW, 2 entrées, Isc 54 A ; 35 × 715 Wc) : la
    seule partition égale admissible, 5 × 7, met trois chaînes en parallèle
    sur l'entrée 1 (Isc cumulé 66,9 A). 2 × 12 sur l'entrée 1 et 1 × 11 sur
    l'entrée 2 tiennent : des chaînes en parallèle sur UNE entrée doivent être
    égales, deux entrées distinctes, non.

    Balayage exhaustif des couples ``(s1 chaînes de l1, s2 chaînes de l2)``,
    ``l1 > l2`` dans la fenêtre de tension, ``s1·l1 + s2·l2 = nb_modules``
    (tout le pan câblé), chaque longueur sur ses propres entrées. Ordre de
    préférence, et rien d'autre : moins d'entrées au-dessus de l'Isc publié,
    puis de l'Imp admis, puis le moins de chaînes, puis les longueurs les plus
    proches, puis la charge d'entrée la plus faible. Retenue SEULEMENT si elle
    fait mieux que ``ecart_egal`` (la partition égale) — sinon ``None``.
    """
    if len(entrees) < 2:
        return None
    lmin = max(1, fenetre.longueur_min)
    lmax = min(fenetre.longueur_max, nb_modules)
    nombre = len(entrees)
    isc_publie = onduleur.isc_max_mppt_a
    plafond = (int((isc_publie + 1e-9) // module.isc_a) * nombre
               if isc_publie and module.isc_a > 0 else None)
    meilleur, meilleur_score = None, None
    for total in range(max(2, -(-nb_modules // max(1, lmax))),
                       nb_modules // lmin + 1):
        if plafond is not None and total > plafond:
            break  # au-delà, une entrée dépasse forcément l'Isc publié
        for s1 in range(1, total):
            s2 = total - s1
            for l1 in range(lmax, lmin, -1):
                reste = nb_modules - s1 * l1
                if reste < s2 * lmin or reste % s2:
                    continue
                l2 = reste // s2
                if l2 >= l1:
                    continue
                for a in range(1, min(s1, nombre - 1) + 1):
                    b = min(s2, nombre - a)
                    comptes = (_repartir(s1, entrees[:a])
                               + _repartir(s2, entrees[a:a + b]))
                    isc, imp = _entrees_hors_borne(comptes, module, onduleur)
                    score = (isc, imp, total, l1 - l2, max(comptes), -l1, a)
                    if meilleur_score is None or score < meilleur_score:
                        meilleur_score = score
                        meilleur = (l1, s1, a, l2, s2, b)
        if meilleur_score is not None and meilleur_score[:2] == (0, 0):
            break
    if meilleur is None:
        return None
    isc, imp = meilleur_score[:2]
    # Retenue seulement si elle TIENT : aucune entrée au-dessus de l'Isc
    # publié, et aucune au-dessus de l'Imp admis — sauf à lever un Isc
    # dépassé par la partition égale sans ajouter d'entrée qui écrête (l'Isc
    # publié borne alors la charge de chaque entrée). Jamais « moins pire ».
    if isc or not (imp == 0 or (ecart_egal[0] and imp <= ecart_egal[1])):
        return None
    return meilleur


def _tenter_chaines_inegales(sorties, numero, groupe, entrees, fenetre, module,
                             onduleur, choix, mode="tout"):
    """``EntreeElectrique.chaines_inegales_entre_entrees`` — pour UN pan.

    Rend le dernier numéro de chaîne posé quand des chaînes inégales ont été
    posées (le pan est alors fait), ``None`` sinon : la partition égale de
    ``choix`` est posée par l'appelant, comme avant. Quand elle ne tient pas
    ET qu'aucune répartition ne tient non plus, une alerte le DIT.

    ``mode`` « tout » (calepinage) : déclenché aussi par une ALERTE
    d'écrêtage (Imp d'entrée) ; « bloquant » (devis,
    ``chaines_inegales_sur_bloquant_seul``) : seulement par l'Isc publié
    dépassé ou des modules hors chaîne — une conception qui ne porte qu'une
    alerte ressort octet pour octet.
    """
    chaines, repartitions, verdicts = sorties
    nb_modules = _entier(groupe.nb_modules)
    if (len(entrees) < 2 or fenetre.plafond_non_verifiable
            or fenetre.trop_etroite):
        return None
    ecart = _ecart_de_la_partition_egale(
        nb_modules, entrees, fenetre, module, onduleur, choix[0], choix[1])
    if ecart == (0, 0, 0) or (mode == "bloquant"
                              and not (ecart[0] or ecart[2])):
        return None
    inegale = _repartition_inegale(nb_modules, entrees, fenetre, module,
                                   onduleur, ecart)
    if inegale is not None:
        return _poser_chaines_inegales(chaines, repartitions, numero, groupe,
                                       entrees, inegale, fenetre, module,
                                       choix)
    _verdict(
        verdicts, "CH_AUCUNE_REPARTITION_ENTRE_ENTREES", NATURE_FONCTIONNELLE,
        STATUT_ALERTE,
        "pan « %s » : aucune répartition en chaînes d'une ou deux longueurs "
        "(%s, chaînes égales sur une même entrée) ne câble ses %d modules sur "
        "ses %d entrées MPPT sans dépasser le courant d'une entrée — la "
        "partition égale est gardée, ses verdicts suivent"
        % (groupe.label, fenetre.texte, nb_modules, len(entrees)),
        valeur=float(nb_modules), source=SOURCE_REPARTITION)
    return None


def _poser_chaines_inegales(chaines, repartitions, numero, groupe, entrees,
                            inegale, fenetre, module, choix):
    """Pose les chaînes de ``_repartition_inegale`` — UNE répartition par
    longueur, chacune sur SES entrées (la note de calcul et le libellé disent
    alors « 2 chaîne(s) de 12 … entrée 1 », « 1 chaîne(s) de 11 … entrée 2 »).
    Rend le dernier numéro de chaîne posé."""
    l1, s1, a, l2, s2, b = inegale
    for longueur, nombre, mes_entrees, ecartees in (
            (l1, s1, tuple(entrees[:a]), choix.partitions_ecartees),
            (l2, s2, tuple(entrees[a:a + b]), ())):
        par_entree = _repartir(nombre, mes_entrees)
        for rang, entree_mppt in enumerate(mes_entrees):
            for _ in range(par_entree[rang]):
                numero += 1
                chaines.append(Chaine(
                    repere="CH%d" % numero, pan=groupe.label,
                    nb_modules=longueur, mppt=entree_mppt,
                    voc_froid_v=fenetre.voc_froid_unitaire_v * longueur,
                    vmp_froid_v=fenetre.vmp_froid_unitaire_v * longueur,
                    vmp_chaud_v=fenetre.vmp_chaud_unitaire_v * longueur,
                    vmp_stc_v=module.vmp_v * longueur,
                    isc_a=module.isc_a, imp_a=module.imp_a,
                    puissance_kwc=longueur * module.pmax_wc / 1000.0))
        repartitions.append(RepartitionPan(
            pan=groupe.label, nb_modules=nombre * longueur,
            longueur_chaine=longueur, nb_chaines=nombre, reste=0,
            mppt=mes_entrees, homogene=True,
            critere_longueur=CRITERE_CHAINES_INEGALES,
            partitions_ecartees=ecartees))
    return numero


# ------------------------------------------------------------------- conception
def _parafoudre_a_prevoir(entree):
    """Longueur DC non relevée (0) : le parafoudre reste à confirmer, il est
    donc jugé comme s'il était posé."""
    dc_m = float(entree.dc_m or 0.0)
    return (bool(entree.zone_keraunique) or dc_m <= 0
            or dc_m > LONGUEUR_DC_SANS_PARAFOUDRE_M)


def fenetre_du_pan(entree, pan, fenetre=None):
    """La fenêtre des chaînes du pan nommé ``pan`` : ``fenetre`` (celle de l'entrée), ou la même à la température chaude
    de CE pan quand il en porte une."""
    chaud = dict(entree.temps_chaudes_par_pan).get(pan)
    if chaud is None:
        return fenetre
    return fenetre_admissible(
        entree.module, entree.onduleur, entree.temp_froid_c, chaud,
        temp_source=getattr(entree, "temp_source", None), temp_mention=getattr(entree, "temp_mention", ""),
        limites_organes=limites_des_organes(entree, parafoudre=_parafoudre_a_prevoir(entree)))


def concevoir_chaines(entree):
    """PV34 — conçoit les chaînes de TOUS les pans d'une ``EntreeElectrique``.

    Retourne un ``ResultatChaines`` : les chaînes repérées (CH1, CH2…) avec leur
    pan et leur entrée MPPT, la fenêtre de tension, le découpage par pan, et les
    verdicts séparés en BLOQUANTS (matériel en danger, aucune longueur possible)
    et ALERTES (production dégradée). Ne lève jamais.
    """
    module = entree.module
    onduleur = entree.onduleur
    fenetre = fenetre_admissible(
        module, onduleur, entree.temp_froid_c, entree.temp_chaud_c,
        # CALX214 — la provenance des températures traverse le moteur pour
        # atteindre CHAQUE verdict, pas seulement l'en-tête du résultat.
        temp_source=getattr(entree, "temp_source", None),
        temp_mention=getattr(entree, "temp_mention", ""),
        limites_organes=limites_des_organes(
            entree, parafoudre=_parafoudre_a_prevoir(entree)))

    verdicts = []
    if fenetre.trop_etroite:
        # La phrase nomme les DEUX températures ; le champ porte celle de la
        # borne HAUTE (à froid), qui est celle qui ferme la plage — la borne
        # basse à chaud reste publiée par ``FenetreChaine.temp_chaud_c``.
        _verdict(verdicts, "CH_FENETRE_VIDE", NATURE_MATERIELLE,
                 STATUT_BLOQUANT, fenetre.motif,
                 borne=float(fenetre.longueur_max),
                 valeur=float(fenetre.longueur_min), source=SOURCE_FICHES,
                 fenetre=fenetre, temperature_c=fenetre.temp_froid_c)
    if fenetre.bornes_non_verifiables:
        # Le moteur DIT ce qu'il n'a pas pu vérifier plutôt que de le
        # remplacer par un défaut : l'alerte remonte telle quelle dans la
        # conformité et dans la note de calcul. Son STATUT, lui, la distingue
        # désormais d'une alerte ordinaire : le contrôle n'a pas eu lieu.
        _verdict(
            verdicts, "CH_BORNES_NON_VERIFIABLES", NATURE_MATERIELLE,
            STATUT_NON_VERIFIABLE,
            "borne(s) de tension non vérifiable(s), aucune limite n'est "
            "supposée à leur place — %s ; la chaîne est posée d'un seul "
            "tenant (pratique d'installation) tant qu'aucune borne publiée ne "
            "la ferme : compléter la fiche technique pour un calcul opposable"
            % " ; ".join(fenetre.bornes_non_verifiables),
            source=SOURCE_FICHES, fenetre=fenetre)

    # ── Longueur imposée : acceptée seulement DANS la plage admissible ────────
    forcee = entree.longueur_chaine_forcee
    forcee_acceptee = None
    if forcee is not None:
        forcee = _entier(forcee, 0)
        if forcee <= 0:
            forcee_acceptee = False
            _verdict(
                verdicts, "CH_LONGUEUR_IMPOSEE_INVALIDE", NATURE_FONCTIONNELLE,
                STATUT_BLOQUANT,
                "longueur de chaîne imposée invalide (%d) — une chaîne compte "
                "au moins 1 module" % forcee,
                borne=1.0, valeur=float(forcee), source=SOURCE_SAISIE)
        elif fenetre.trop_etroite:
            forcee_acceptee = False
            _verdict(
                verdicts, "CH_LONGUEUR_IMPOSEE_SUR_FENETRE_VIDE",
                NATURE_MATERIELLE, STATUT_BLOQUANT,
                "longueur de chaîne imposée de %d modules non vérifiable : la "
                "fenêtre de tension est vide (voir le motif ci-dessus)" % forcee,
                valeur=float(forcee), source=SOURCE_SAISIE, fenetre=fenetre)
        elif not fenetre.admet(forcee):
            forcee_acceptee = False
            _verdict(
                verdicts, "CH_LONGUEUR_IMPOSEE_HORS_PLAGE", NATURE_MATERIELLE,
                STATUT_BLOQUANT,
                "longueur de chaîne imposée de %d modules refusée : hors de la "
                "plage admissible (%s). Voc à froid unitaire %s → %s modules "
                "maximum sous %s ; Vmp à chaud unitaire %s → %s modules minimum "
                "pour démarrer le MPPT à %s%s"
                % (forcee, fenetre.texte, fr_v(fenetre.voc_froid_unitaire_v),
                   _borne_texte(fenetre.max_par_voc), fr_v(onduleur.v_max_abs),
                   fr_v(fenetre.vmp_chaud_unitaire_v),
                   _borne_texte(fenetre.min_par_mppt),
                   fr_v(onduleur.mppt_v_min),
                   " ; le matériel DC de %s limite la chaîne à %d modules"
                   % (fr_v(fenetre.limite_organes_v, 0),
                      fenetre.max_par_organe)
                   if fenetre.organe_ferme_la_plage else ""),
                borne=float(fenetre.longueur_max), valeur=float(forcee),
                source=SOURCE_SAISIE, fenetre=fenetre)
        else:
            forcee_acceptee = True

    groupes = tuple(g for g in entree.groupes if _entier(g.nb_modules) > 0)
    if not groupes:
        _verdict(verdicts, "CH_AUCUN_MODULE", NATURE_FONCTIONNELLE,
                 STATUT_ALERTE, "aucun module à répartir", valeur=0.0,
                 source=SOURCE_REPARTITION)
        return ResultatChaines(
            fenetre=fenetre,
            bloquants=libelles(verdicts, (STATUT_BLOQUANT,)),
            alertes=libelles(verdicts, STATUTS_ALERTANTS),
            longueur_forcee=forcee,
            longueur_forcee_acceptee=forcee_acceptee,
            verdicts=tuple(verdicts),
        )

    if entree.onduleurs_imposes:  # les chaînes que le devis vend : posées, jamais reconçues
        from core.electrique.chaines_imposees import poser_chaines_imposees
        return poser_chaines_imposees(entree, groupes, fenetre, verdicts)

    n_mppt = max(1, _entier(onduleur.n_mppt, 1))
    # ACAL661 — entrées NON indépendantes selon la fiche : une entrée logique.
    if getattr(onduleur, 'mppt_independants', None) is False:
        n_mppt = 1
    blocs = _allouer_mppt(len(groupes), n_mppt)
    if len(groupes) > n_mppt:
        _verdict(
            verdicts, "CH_PANS_PARTAGENT_UNE_ENTREE", NATURE_FONCTIONNELLE,
            STATUT_ALERTE,
            "%d pans pour %d entrée(s) MPPT : des pans d'orientations "
            "différentes partagent une entrée — le suiveur de puissance suivra "
            "le pan le plus faible toute la journée (prévoir un onduleur à plus "
            "d'entrées ou des optimiseurs)" % (len(groupes), n_mppt),
            borne=float(n_mppt), valeur=float(len(groupes)),
            source=SOURCE_FICHE_ONDULEUR)

    chaines, repartitions, numero = [], [], 0
    # « tout » (calepinage : écrêtage compris) / « bloquant » (devis, D-ACAL-139).
    inegales = ("tout" if getattr(entree, "chaines_inegales_entre_entrees", False)
                else "bloquant" if getattr(
                    entree, "chaines_inegales_sur_bloquant_seul", False)
                else None)
    for index, groupe in enumerate(groupes):
        sienne = fenetre_du_pan(entree, groupe.label, fenetre)
        nb_modules = _entier(groupe.nb_modules)
        entrees = blocs[index] if index < len(blocs) else (1,)
        # L'équilibrage vise les entrées RÉELLEMENT allouées à ce pan.
        choix = None
        if forcee_acceptee:
            longueur = forcee
            nb_chaines = nb_modules // longueur
        else:
            choix = _choisir_longueur(
                nb_modules, len(entrees), sienne.longueur_min,
                sienne.longueur_max, module.imp_a, onduleur.i_max_mppt_a)
            longueur, nb_chaines = choix

        if inegales and choix is not None:
            posee = _tenter_chaines_inegales(
                (chaines, repartitions, verdicts), numero, groupe, entrees,
                sienne, module, onduleur, choix, mode=inegales)
            if posee is not None:
                numero = posee
                continue

        homogene = True
        if longueur <= 0 or nb_chaines <= 0:
            # Aucun découpage égal — repli borné par la plage, reste annoncé.
            homogene = False
            longueur = max(1, min(nb_modules, sienne.longueur_max))
            nb_chaines = nb_modules // longueur
            if nb_chaines <= 0:
                nb_chaines = 1
                longueur = nb_modules
            _verdict(
                verdicts, "CH_PARTITION_NON_EGALE", NATURE_FONCTIONNELLE,
                STATUT_ALERTE,
                "pan « %s » : aucune découpe en chaînes égales de %s — retenu "
                "%d chaîne(s) de %d module(s), %d module(s) en réserve"
                % (groupe.label, sienne.texte, nb_chaines, longueur,
                   nb_modules - nb_chaines * longueur),
                valeur=float(nb_modules - nb_chaines * longueur),
                source=SOURCE_REPARTITION)

        reste = nb_modules - nb_chaines * longueur
        if reste and homogene:
            _verdict(
                verdicts, "CH_MODULES_EN_RESERVE", NATURE_FONCTIONNELLE,
                STATUT_ALERTE,
                "pan « %s » : %d module(s) en réserve d'appoint (hors chaîne)"
                % (groupe.label, reste),
                valeur=float(reste), source=SOURCE_REPARTITION)

        par_entree = _repartir(nb_chaines, entrees)
        for rang, entree_mppt in enumerate(entrees):
            for _ in range(par_entree[rang]):
                numero += 1
                chaines.append(Chaine(
                    repere="CH%d" % numero,
                    pan=groupe.label,
                    nb_modules=longueur,
                    mppt=entree_mppt,
                    voc_froid_v=sienne.voc_froid_unitaire_v * longueur,
                    vmp_froid_v=sienne.vmp_froid_unitaire_v * longueur,
                    vmp_chaud_v=sienne.vmp_chaud_unitaire_v * longueur,
                    vmp_stc_v=module.vmp_v * longueur,
                    isc_a=module.isc_a,
                    imp_a=module.imp_a,
                    puissance_kwc=longueur * module.pmax_wc / 1000.0,
                ))

        repartitions.append(RepartitionPan(
            pan=groupe.label, nb_modules=nb_modules, longueur_chaine=longueur,
            nb_chaines=nb_chaines, reste=reste, mppt=tuple(entrees),
            homogene=homogene,
            critere_longueur=choix.critere_retenu if choix else "",
            partitions_ecartees=(choix.partitions_ecartees if choix else ())))

    # Les deux familles de verdicts gardent leur signature historique (une
    # liste d'alertes à remplir, les bloquants en retour) : ``apps.ventes.
    # solar_design`` les rappelle telles quelles. Elles versent EN PLUS leurs
    # objets dans ``verdicts`` — c'est de là que les listes ci-dessous sortent.
    _verdicts_tension(chaines, onduleur, fenetre, [], verdicts)
    _verdicts_courant(chaines, onduleur, [], verdicts)

    return ResultatChaines(
        chaines=tuple(chaines),
        fenetre=fenetre,
        repartitions=tuple(repartitions),
        bloquants=libelles(verdicts, (STATUT_BLOQUANT,)),
        alertes=libelles(verdicts, STATUTS_ALERTANTS),
        longueur_forcee=forcee,
        longueur_forcee_acceptee=forcee_acceptee,
        verdicts=tuple(verdicts),
    )


def _verdicts_tension(chaines, onduleur, fenetre, alertes, verdicts=None):
    """Les 4 contrôles de ``string_design``, au niveau CHAÎNE.

    Seul le dépassement de la tension maximale ABSOLUE est bloquant : il détruit
    l'onduleur. Les trois autres coûtent de la production, ils alertent.

    ``verdicts`` (CALX215) — liste facultative où déposer les objets structurés.
    Absente, la fonction se comporte EXACTEMENT comme avant : elle remplit
    ``alertes`` et rend les libellés bloquants.
    """
    locaux = []
    if not chaines:
        return []
    plus_longue = max(chaines, key=lambda c: c.nb_modules)
    plus_courte = min(chaines, key=lambda c: c.vmp_chaud_v)  # à chaud : la tension la plus basse (deux poses)

    # Chaque contrôle ne s'évalue QUE si sa borne est publiée : comparer une
    # tension de chaîne à un « 0 V » de fiche muette rendrait un verdict
    # fabriqué (toute chaîne dépasse 0 V).
    if onduleur.v_max_abs > 0 and plus_longue.voc_froid_v > onduleur.v_max_abs:
        _verdict(
            locaux, "CH_VOC_FROID_AU_DESSUS_V_MAX", NATURE_MATERIELLE,
            STATUT_BLOQUANT,
            "Voc à froid %s > tension maximale onduleur %s (chaîne %s de %d "
            "modules à %s °C) — risque matériel, réduire la longueur de chaîne"
            % (fr_v(plus_longue.voc_froid_v), fr_v(onduleur.v_max_abs),
               plus_longue.repere, plus_longue.nb_modules,
               fr(fenetre.temp_froid_c, 0)),
            borne=float(onduleur.v_max_abs),
            valeur=float(plus_longue.voc_froid_v),
            source=SOURCE_FICHE_ONDULEUR, fenetre=fenetre,
            temperature_c=fenetre.temp_froid_c)
    _verdict_organes_dc(chaines, fenetre, locaux)
    if onduleur.mppt_v_max > 0 and plus_longue.vmp_froid_v > onduleur.mppt_v_max:
        _verdict(
            locaux, "CH_VMP_FROID_AU_DESSUS_MPPT", NATURE_FONCTIONNELLE,
            STATUT_ALERTE,
            "Vmp à froid %s > haut de plage MPPT %s — l'onduleur écrête, perte "
            "de production"
            % (fr_v(plus_longue.vmp_froid_v), fr_v(onduleur.mppt_v_max)),
            borne=float(onduleur.mppt_v_max),
            valeur=float(plus_longue.vmp_froid_v),
            source=SOURCE_FICHE_ONDULEUR, fenetre=fenetre,
            temperature_c=fenetre.temp_froid_c)
    if plus_courte.vmp_chaud_v < onduleur.mppt_v_min:
        _verdict(
            locaux, "CH_VMP_CHAUD_SOUS_MPPT", NATURE_FONCTIONNELLE,
            STATUT_ALERTE,
            "Vmp à chaud %s < bas de plage MPPT %s — chaîne trop courte, MPPT "
            "hors plage en été"
            % (fr_v(plus_courte.vmp_chaud_v), fr_v(onduleur.mppt_v_min)),
            borne=float(onduleur.mppt_v_min),
            valeur=float(plus_courte.vmp_chaud_v),
            source=SOURCE_FICHE_ONDULEUR, fenetre=fenetre,
            temperature_c=fenetre.temp_chaud_c)
    if plus_courte.vmp_chaud_v < onduleur.tension_demarrage_v:
        _verdict(
            locaux, "CH_VMP_CHAUD_SOUS_DEMARRAGE", NATURE_FONCTIONNELLE,
            STATUT_ALERTE,
            "Vmp à chaud %s < tension de démarrage onduleur %s"
            % (fr_v(plus_courte.vmp_chaud_v),
               fr_v(onduleur.tension_demarrage_v)),
            borne=float(onduleur.tension_demarrage_v),
            valeur=float(plus_courte.vmp_chaud_v),
            source=SOURCE_FICHE_ONDULEUR, fenetre=fenetre,
            temperature_c=fenetre.temp_chaud_c)
    return _deverser(locaux, alertes, verdicts)


def _verdict_organes_dc(chaines, fenetre, locaux):
    """BLOQUANT quand aucun matériel DC disponible ne tient le Voc à froid
    d'une chaîne : la phrase nomme les chaînes, l'organe et la longueur."""
    limites = getattr(fenetre, "limites_organes", None) or ()
    paralleles = {}
    for chaine in chaines:
        paralleles[chaine.mppt] = paralleles.get(chaine.mppt, 0) + 1
    if max(paralleles.values()) < SEUIL_CHAINES_PARALLELES_FUSIBLE:
        limites = tuple(couple for couple in limites
                        if couple[0] != FUSIBLE)
    haute = max(chaines, key=lambda c: c.voc_froid_v)
    insuffisants = [(organe, tension) for organe, tension in limites
                    if depasse(haute.voc_froid_v, tension)]
    if not insuffisants:
        return
    limite = min(tension for _organe, tension in insuffisants)
    hors = [c for c in chaines if depasse(c.voc_froid_v, limite)]
    maximum = min(modules_max(limite, c.voc_froid_v / max(1, c.nb_modules))
                  or 0 for c in hors)
    organes = [organe for organe, _tension in insuffisants if organe != CABLE]
    remede = "réduisez à %d panneaux par chaîne" % maximum
    if organes and len(organes) == len(insuffisants):
        remede += (" ou ajoutez au catalogue, pour une tension d'au moins %s V "
                   "DC : %s" % (fr(math.ceil(haute.voc_froid_v), 0),
                                ", ".join(organes)))
    _verdict(
        locaux, "CH_VOC_FROID_AU_DESSUS_ORGANES_DC", NATURE_MATERIELLE,
        STATUT_BLOQUANT,
        "%s %s : %s à %s °C, au-dessus des %s V DC du matériel disponible "
        "(%s) — %s"
        % ("chaîne" if len(hors) == 1 else "chaînes",
           ", ".join(c.repere for c in hors), fr_v(haute.voc_froid_v),
           fr(fenetre.temp_froid_c, 0), "%d" % round(limite),
           ", ".join(organe for organe, _tension in insuffisants), remede),
        borne=float(limite), valeur=float(haute.voc_froid_v),
        source=SOURCE_FICHES, fenetre=fenetre,
        temperature_c=fenetre.temp_froid_c)


def _deverser(locaux, alertes, verdicts):
    """Route les verdicts d'une famille vers les deux sorties historiques.

    Les libellés alertants rejoignent ``alertes`` (contrat des appelants
    d'avant CALX215, dont ``apps.ventes.solar_design``), les libellés bloquants
    sont RENDUS, et les objets complets sont versés dans ``verdicts`` quand
    l'appelant en fournit une. L'ordre d'émission est préservé des deux côtés.
    """
    if verdicts is not None:
        verdicts.extend(locaux)
    alertes.extend(libelles(locaux, STATUTS_ALERTANTS))
    return list(libelles(locaux, (STATUT_BLOQUANT,)))


def _verdicts_courant(chaines, onduleur, alertes, verdicts=None):
    """Courant d'entrée MPPT : les chaînes d'une même entrée s'ADDITIONNENT.

    DEUX bornes, deux natures — la fiche constructeur publie les deux et le
    moteur ne les confond NI dans le calcul, NI dans la SÉVÉRITÉ :

    * la somme des **Isc** contre ``isc_max_mppt_a`` — borne MATÉRIELLE, la
      seule qui parle du court-circuit. La dépasser, c'est sortir de la
      SPÉCIFICATION de l'appareil : ce n'est pas une perte de production, c'est
      une configuration que la fiche constructeur n'autorise pas. Elle est donc
      **BLOQUANTE**, au même titre que le Voc à froid au-dessus de la tension
      maximale absolue (incident DEV-202608-0016 : 25 × CS7N-710, Isc 18,59 A
      par chaîne, sur un Deye 5 kW mono dont chaque entrée admet 17 A — une
      chaîne SEULE sort déjà de la borne, et le schéma se dessinait quand
      même) ;
    * la somme des **Imp** contre ``i_max_mppt_a`` — borne de FONCTIONNEMENT.
      Deux chaînes de gros modules sur une entrée large mais pas assez (deux
      chaînes de CS7N-710 : 2 × 17,59 = 35,18 A sur une entrée Deye SG05LP3 à
      26 A, Isc 37,18 A sous les 39 A admis) : l'onduleur ne casse pas, il
      écrête toute l'année. C'est une pratique LÉGITIME dont la perte n'apparaît
      nulle part au bordereau — elle reste donc une **ALERTE**.

    Ordre et non-répétition : la borne matérielle parle la PREMIÈRE et seule
    (l'écrêtage ne masque plus le dépassement de spécification, et ne le
    redouble pas non plus — la configuration est refusée de toute façon).

    **Aucun seuil n'est inventé ici** (règle fondateur du 21/08/2026) : chaque
    contrôle compare deux chiffres de FICHE et ne s'évalue QUE si sa propre
    borne est publiée. ``isc_max_mppt_a`` absent ⇒ aucun bloquant : le repli
    prudent ``courant_isc_max_a`` (qui recopie ``i_max_mppt_a``) reste ce qu'il
    a toujours été, une ALERTE — refuser un dossier sur une borne substituée
    reviendrait à refuser sur un nombre que le constructeur n'a jamais écrit.

    ``verdicts`` (CALX215) — liste facultative où déposer les objets
    structurés ; absente, le comportement historique est INCHANGÉ.
    """
    locaux = []
    if not chaines:
        return []
    par_mppt = {}
    for chaine in chaines:
        par_mppt.setdefault(chaine.mppt, []).append(chaine)
    # Borne d'Isc PUBLIÉE par la fiche (``None`` = non publiée), à ne pas
    # confondre avec le repli ``courant_isc_max_a``.
    isc_publie = onduleur.isc_max_mppt_a
    for entree_mppt in sorted(par_mppt):
        lot = par_mppt[entree_mppt]
        # Lot 50 — le numéro global reste la CLÉ du regroupement ; la phrase dit l'entrée saisie.
        nom = libelle_entree_mppt(entree_mppt, onduleur)
        courant_imp = sum(c.imp_a for c in lot)
        courant_isc = sum(c.isc_a for c in lot)

        # 1. Borne MATÉRIELLE publiée — dépassement = hors spécification.
        if isc_publie is not None and isc_publie > 0 \
                and courant_isc > isc_publie + 1e-9:
            _verdict(
                locaux, "CH_ISC_CUMULE_HORS_SPECIFICATION", NATURE_MATERIELLE,
                STATUT_BLOQUANT,
                "%s : %d chaîne(s) en parallèle → Isc cumulé %s > "
                "%s maxi admissible en court-circuit sur l'%s "
                "(fiche constructeur) — configuration hors spécification, "
                "réduire le nombre de chaînes sur cette entrée ou prendre un "
                "onduleur à entrées plus larges"
                % (nom, len(lot), fr_a(courant_isc),
                   fr_a(isc_publie), nom),
                borne=float(isc_publie), valeur=float(courant_isc),
                source=SOURCE_FICHE_ONDULEUR)
            continue

        # 2. Borne de FONCTIONNEMENT — écrêtage, légitime mais jamais tu.
        if onduleur.i_max_mppt_a > 0 \
                and courant_imp > onduleur.i_max_mppt_a + 1e-9:
            # ACAL1537 — UNE chaîne seule : c'est le courant d'UN module qui
            # dépasse, « répartir » serait un faux conseil. Le marqueur
            # « écrêtage permanent » (lu par ``ventes``) reste dans les deux.
            texte = (
                "%s : Imp %s > courant d'entrée admissible %s : ce "
                "panneau ne convient pas à cet onduleur — écrêtage permanent, "
                "prendre un onduleur à entrées plus larges"
                % (nom, fr_a(courant_imp), fr_a(onduleur.i_max_mppt_a))
                if len(lot) == 1 else
                "%s : %d chaînes en parallèle → Imp cumulé %s > "
                "courant d'entrée admissible %s (Isc cumulé %s) — écrêtage "
                "permanent, répartir une chaîne par entrée MPPT ou prendre un "
                "onduleur à entrées plus larges"
                % (nom, len(lot), fr_a(courant_imp),
                   fr_a(onduleur.i_max_mppt_a), fr_a(courant_isc)))
            _verdict(
                locaux, "CH_IMP_CUMULE_ECRETAGE", NATURE_FONCTIONNELLE,
                STATUT_ALERTE, texte,
                borne=float(onduleur.i_max_mppt_a),
                valeur=float(courant_imp), source=SOURCE_FICHE_ONDULEUR)
            continue

        # 3. Fiche muette sur l'Isc : le repli PRUDENT alerte, il ne bloque pas.
        #    Le statut reste ``alerte`` et non ``non_verifiable`` : un contrôle
        #    a bien eu lieu — sur une borne SUBSTITUÉE, ce que le libellé et la
        #    source disent tous les deux.
        if isc_publie is None and onduleur.i_max_mppt_a > 0 \
                and courant_isc > onduleur.courant_isc_max_a + 1e-9:
            _verdict(
                locaux, "CH_ISC_CUMULE_SUR_BORNE_DE_REPLI",
                NATURE_MATERIELLE, STATUT_ALERTE,
                "%s : %d chaînes en parallèle → Isc cumulé %s > "
                "courant d'entrée admissible %s — répartir les chaînes sur "
                "d'autres entrées"
                % (nom, len(lot), fr_a(courant_isc),
                   fr_a(onduleur.courant_isc_max_a)),
                borne=float(onduleur.courant_isc_max_a),
                valeur=float(courant_isc),
                source=SOURCE_FICHE_ONDULEUR + " — borne d'Isc non publiée, "
                                               "repli prudent sur le courant "
                                               "d'entrée admissible")
    return _deverser(locaux, alertes, verdicts)
