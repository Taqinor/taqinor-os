# -*- coding: utf-8 -*-
"""PV41 — la conception ÉLECTRIQUE d'un devis : de ses lignes au moteur.

Ce module est l'ADAPTATEUR entre le devis (des lignes, un calepinage, une fiche
produit) et le moteur PUR ``core.electrique`` (PV33-39, aucune base, aucun
Django). Il fait exactement trois choses :

1. **Résoudre les entrées** — la fiche du panneau et celle de l'onduleur sont
   lues EN CROSS-APP par le sélecteur ``apps.stock.selectors.specs_for_produit``
   (jamais par un import de ses modèles) ; les groupes de modules viennent des
   pans du calepinage (``roof_layout['_pans_geometry']``), et à défaut d'un seul
   groupe portant la cible lue dans les lignes (PV16). PV85 — l'entrée
   transporte aussi l'IDENTITÉ du matériel (module, onduleur, stockage) pour
   que le schéma NOMME les appareils ; seul un modèle CONFIRMÉ par le fondateur
   y est repris, un modèle « supposé » ne s'imprime jamais sur une pièce
   technique (cf. ``_designation_materiel``).
2. **Appeler ``core.electrique.concevoir()``** une seule fois, et projeter son
   ``ResultatElectrique`` sur le CONTRAT PARTAGÉ
   ``apps/ventes/contract_samples/conception_electrique.json`` — clé pour clé,
   toutes les clés TOUJOURS présentes (une liste vide vaut ``[]``), pour qu'un
   écran ne puisse jamais ``.map()`` sur ``undefined``.
3. **Persister le résultat AVEC L'EMPREINTE DE SES ENTRÉES.** Deux appels aux
   mêmes entrées produisent la même empreinte, donc AUCUNE écriture au second
   (patron d'idempotence QJ17) : recalculer un écran ne réécrit pas la base.

CE QU'IL NE FAIT JAMAIS : toucher un statut de devis, une ligne, un prix. Le
moteur ne connaît aucun montant — la conception électrique est une pièce
technique, et ``Produit.prix_achat`` n'y entre sous aucune forme (règle du
dépôt). Le PDF client reste l'affaire exclusive de ``/proposal`` (règle #4).
"""
import contextlib
import contextvars
import dataclasses
import hashlib
import json
import logging

from apps.ventes import organes_dc as _organes_dc
from apps.ventes.domain import chaines_schema_ci, onduleurs_du_schema

logger = logging.getLogger(__name__)

__all__ = ["build_electrical_design", "conception_electrique_stockee",
           "rafraichir_conception_electrique_devis",
           "synchroniser_batterie_avant_gel",
           "rendre_schema_du_devis", "fiches_manquantes_du_devis",
           "motifs_fiche_incomplete", "motifs_non_conformite_du_devis",
           "groupes_protections", "objets_moteur_depuis_contrat",
           "artefact_a_rejouer", "FORMAT_CONTRAT",
           "VARIABLES_MODULE_REQUISES", "VARIABLES_ONDULEUR_REQUISES",
           "DC_M_PAR_DEFAUT", "AC_M_DEFAUT"]

#: L-1V (24/08/2026) — VERSION DU FORMAT de l'artefact ``electrical_design``.
#: Elle entre dans l'empreinte des entrées : un devis dont l'étude a été rangée
#: sous un format antérieur voit donc son empreinte ne plus concorder, et le
#: PROCHAIN rafraîchissement la recalcule au format courant, sans migration de
#: données ni geste humain. À monter dès qu'une CLÉ est ajoutée au contrat.
FORMAT_CONTRAT = 2

#: Longueurs de liaison PAR DÉFAUT (m). DC — F2, décision fondateur
#: 19/08/2026 : chaque paire descendante (+ et −, une par entrée MPPT
#: réellement utilisée) parcourt un forfait de 30 m à l'aller — la longueur
#: ne dépend PLUS du nombre de chaînes (plusieurs chaînes en parallèle
#: convergent au coffret de chaînes avant la descente commune vers
#: l'onduleur) ; c'est le nombre de PAIRES qui suit les MPPT, pas la
#: longueur individuelle (``core.electrique.cables.dimensionner_cables``,
#: qui compte les conducteurs pour le métrage total du bordereau). AC
#: onduleur → tableau : 15 m. Les deux sont surchargeables (``dc_m``/``ac_m``).
DC_M_PAR_DEFAUT = 30.0
AC_M_DEFAUT = 15.0

#: ACAL165 (C-ACAL-061) — PROVENANCE de chaque grandeur de site de l'étude
#: (clé ``source_entree`` du contrat) : la surcharge explicite du devis
#: (POST ``conception-electrique``) d'abord, puis le calepinage LIÉ (mêmes
#: températures que son onglet Verdict, longueurs et régime SAISIS), et les
#: forfaits du noyau seulement sans l'un ni l'autre.
SOURCE_CALEPINAGE = "calepinage"
SOURCE_SURCHARGE = "surcharge"
SOURCE_DEFAUT = "defaut"
SOURCE_ENTREE_DEFAUT = {"temperatures": SOURCE_DEFAUT,
                        "longueurs": SOURCE_DEFAUT, "regime": SOURCE_DEFAUT}
#: ACAL2159 — ``source_entree["groupes"]`` d'une étude calculée sur les surfaces de pose.
GROUPES_SURFACES = "surfaces"

#: Clés d'override acceptées — toute autre clé est IGNORÉE (jamais une erreur :
#: un écran qui envoie un champ de trop ne doit pas casser une étude).
OVERRIDES_CONNUS = (
    "dc_m", "ac_m", "phases", "regime", "batterie", "zone_keraunique",
    "temp_froid_c", "temp_chaud_c", "longueur_chaine_forcee",
    "plafond_kwc_par_onduleur", "inclure_prise_terre",
)


# ── PVFCH (fondateur 20/08/2026) — « NEVER INVENT NUMBERS » ──────────────────
#
# CE QUI A CHANGÉ, ET POURQUOI. Ce module remplissait jusqu'ici les variables
# d'équipement absentes de la fiche avec les DÉFAUTS de marché de
# ``solar_design`` (module 450 Wc / 34 V / 41 V / −0,27 %/°C ; onduleur 2 MPPT,
# fenêtre 120-500 V, 600 V absolus, démarrage 90 V) et, à défaut, avec une
# REGEX sur le libellé de la ligne (« 10 kW », « triphasé »). Trois de ces
# nombres décidaient de grandeurs remises à un tiers :
#
#   * ``v_max_abs`` (600 V par défaut) est la borne dont le dépassement est
#     BLOQUANT — un onduleur réel en 1100 V se voyait refuser des chaînes
#     parfaitement admissibles, et un onduleur réel en 500 V se voyait valider
#     des chaînes qui l'auraient DÉTRUIT ;
#   * ``isc_a`` du module, quand la fiche ne le donnait pas, était FABRIQUÉ
#     (``Imp × 1,06``, Imp lui-même déduit de ``Pmax / Vmp``) — et c'est lui
#     qui fixe le calibre des fusibles de chaîne (``core.electrique.protections``)
#     et la section des câbles DC (``core.electrique.cables``) ;
#   * ``phases`` retombait en monophasé dès que le mot « triphasé » manquait au
#     libellé, divisant tout le courant AC par √3.
#
# LA RÈGLE EST DÉSORMAIS SANS EXCEPTION : une variable d'ÉQUIPEMENT vient de la
# FICHE TECHNIQUE (``stock.FicheTechnique`` via ``specs_for_produit``) ou le
# calcul REFUSE en DISANT quel champ manque. Aucun repli, aucune regex, aucune
# valeur déduite d'une autre.
#
# CE QUI RESTE, ET POURQUOI CE N'EST PAS LA MÊME CHOSE : les constantes
# d'INGÉNIERIE ne sont pas des données d'équipement et gardent leurs valeurs —
# le forfait de liaison DC/AC (30 m / 15 m, décision fondateur 19/08/2026), les
# températures de dimensionnement (−5 °C / 70 °C), le régime de neutre TT, et
# tout le corpus normatif du moteur (ampacités, calibres normalisés, chutes de
# tension admissibles, NF C 15-100 / UTE C 15-712-1). Elles ne décrivent aucun
# appareil : elles décrivent le SITE et la NORME.
#
# LES DEUX REPLIS DE FICHE CONSERVÉS sont des replis vers une AUTRE VALEUR DE
# LA MÊME FICHE, jamais vers un nombre inventé, et le moteur les documente
# déjà : ``v_demarrage_v`` → bas de plage MPPT, ``isc_max_mppt_a`` →
# ``i_max_mppt_a`` (repli PRUDENT, jamais plus permissif).

#: Variables d'ÉQUIPEMENT du MODULE que le calcul consomme réellement, avec
#: leur libellé français. Libellés alignés sur ceux du formulaire produit
#: (``ProduitForm.jsx``, section « Fiche technique ») : le fondateur doit lire
#: EXACTEMENT le nom du champ qu'il va remplir.
VARIABLES_MODULE_REQUISES = (
    ("pmax_wc", "puissance crête (Wc)"),
    ("voc_v", "tension circuit ouvert — Voc (V)"),
    ("vmp_v", "tension au point de puissance max — Vmp (V)"),
    ("isc_a", "courant court-circuit — Isc (A)"),
    ("imp_a", "courant au point de puissance max — Imp (A)"),
    ("temp_coeff_voc_pct_c", "coefficient de température Voc (%/°C)"),
    ("temp_coeff_pmax_pct_c", "coefficient de température Pmax (%/°C)"),
)

#: Variables d'ÉQUIPEMENT de l'ONDULEUR que le calcul consomme réellement.
#: Les libellés sont MOT POUR MOT ceux de ``CONTRAT_ONDULEUR``
#: (``apps/stock/selectors.py``) : le verrou du catalogue et celui-ci doivent
#: nommer la même variable de la même façon, sans quoi le fondateur cherche
#: deux champs différents pour un seul trou.
#:
#: N'y figurent PAS ``rendement_euro_pct`` (aucun calcul ne le consomme — il
#: est PUBLIÉ, et reste donc absent du schéma tant qu'une fiche ne le donne
#: pas), ``v_demarrage_v`` ni ``isc_max_mppt_a`` (leurs replis restent des
#: valeurs de la MÊME fiche, cf. le bandeau ci-dessus).
VARIABLES_ONDULEUR_REQUISES = (
    ("ac_kw", "puissance AC (kW)"),
    ("phases", "monophasé / triphasé"),
    ("n_mppt", "nombre d'entrées MPPT"),
    ("mppt_v_min", "plage MPPT — tension mini (V)"),
    ("mppt_v_max", "plage MPPT — tension maxi (V)"),
    ("v_max_abs", "tension DC maximale (V)"),
    ("i_max_mppt_a", "courant maxi par MPPT (A)"),
)


# ── Résolution des entrées ───────────────────────────────────────────────────

def _specs_produit(produit):
    """Fiche normalisée d'un produit — lecture CROSS-APP par le sélecteur."""
    if produit is None:
        return {}
    from apps.stock.selectors import specs_for_produit
    return specs_for_produit(produit) or {}


def _flottant(valeur, defaut):
    try:
        nombre = float(valeur)
    except (TypeError, ValueError):
        return defaut
    return nombre


def _entier(valeur, defaut):
    try:
        return int(valeur)
    except (TypeError, ValueError):
        return defaut


def _lignes_du_devis(devis):
    try:
        return list(devis.lignes.all())
    except Exception:      # pragma: no cover - devis non persisté
        logger.warning("electrical_service._lignes_du_devis : erreur ignorée (mode dégradé)", exc_info=True)
        return []


def _blob_ligne(ligne):
    """Texte classifiable d'une ligne — désignation ET nom du produit lié.

    QJR424 — adaptateur ``LigneDevis`` de la SEULE définition du texte de
    classement (QJR301, ``apps.ventes.utils.options.texte_classement``) :
    même patron que son propre adaptateur ``_blob``. Byte-identique à
    l'ancienne définition locale (désignation + nom du produit, séparés par
    un espace).
    """
    from apps.ventes.utils.options import texte_classement
    produit = getattr(ligne, "produit", None)
    return texte_classement(ligne.designation, getattr(produit, "nom", ""))


def _quantite_ligne(ligne):
    try:
        return float(getattr(ligne, "quantite", 0) or 0)
    except (TypeError, ValueError):
        return 0.0


def _est(devis, ligne, predicat, *textes):
    """Lecteurs en aval (fondateur 24/11/2026) — ``ligne`` est-elle de la classe
    du prédicat ``predicat`` (``solar_classification``) ? Le rôle RANGÉ sur la
    ligne (``domain.classe_ligne``) ; sinon le prédicat sur l'un des
    ``textes``, le verdict d'hier. Nouveaux rendus seulement."""
    from apps.ventes.domain.classe_ligne import est

    return est(ligne, predicat, lambda: any(predicat(texte) for texte in textes), devis=devis)


def _option_choisie(devis):
    """``(lignes, variante)`` de l'UNIQUE option que la conception lit.

    LANE CHOIX-AVEC (fondateur, 25/08/2026) : « pour toute question où l'on
    est obligé de choisir une seule config et ne peut pas montrer les deux,
    choisis l'option AVEC batterie. » Un schéma unifilaire ne représente
    qu'UN SEUL montage — contrairement au PDF « deux options » ou à la page
    publique, qui peuvent montrer les deux côte à côte. Avant ce correctif,
    ``_produit_de_famille``/``_batterie_du_devis`` lisaient TOUTES les lignes
    du devis sans distinction : sur un devis « deux options servables » (un
    onduleur RÉSEAU, un onduleur HYBRIDE et une batterie, tous trois en
    lignes NON optionnelles — le même état de données que l'artefact
    PV86/L-2OPT de ``quote_engine/builder.py``), ``_produit_de_famille``
    retournait le PREMIER onduleur rencontré par ordre d'insertion — sans
    savoir s'il s'agissait du réseau ou de l'hybride — pendant que
    ``_batterie_du_devis`` additionnait la batterie quelle que soit l'option
    à laquelle elle appartient. Résultat mesuré sur DEV-202608-0024 : un
    schéma unifilaire montrant l'onduleur RÉSEAU Huawei 15 kW avec la
    batterie Dyness 15,4 kWh accrochée dessus — un montage qui n'existe dans
    AUCUN document commercial.

    Même découpage par mots-clés que ``quote_engine.builder._repartir_options``,
    et ``LigneDevis.variante`` quand la ligne la porte : une ligne batterie ou
    onduleur hybride n'entre jamais dans le panier SANS, une ligne onduleur
    réseau n'entre jamais dans le panier AVEC ; les lignes neutres (panneaux,
    structure, câblage…) entrent dans LES DEUX paniers.

    CHOIX, dans cet ordre — jamais de mélange entre paniers :
      1. AVEC servable (un onduleur hybride ET une batterie, tous deux en
         lignes du panier AVEC) l'emporte TOUJOURS ;
      2. sinon SANS servable (un onduleur réseau en ligne du panier SANS) ;
      3. sinon repli neutre : TOUTES les lignes (devis mono-option classique
         ou données insuffisantes — PVFCH tranchera plus loin).
    Un devis mono-option (un seul onduleur, éventuellement une batterie) ne
    change JAMAIS de comportement : son unique équipement retombe dans un
    seul panier servable, identique octet pour octet à avant ce correctif.

    QJR25 (décision fondateur D8, 29/08/2026) — LA VARIANTE RETENUE EST RENDUE
    AVEC LES LIGNES. Elle n'était jusqu'ici connue que de cette fonction, si
    bien que ``groupes_du_devis`` — le seul lecteur du COMPTE DE PANNEAUX —
    n'en savait rien et retombait sur la vue SANS de ``cible_depuis_lignes``
    pendant que l'onduleur et la batterie, eux, venaient de l'option AVEC : le
    schéma unifilaire décrivait alors un système moitié SANS moitié AVEC, que
    personne n'a jamais vendu. La variante DESCEND désormais explicitement
    jusqu'au compte de modules. Le repli neutre (cas 3) rend ``'avec'`` :
    convention « Les deux » mono-config = AVEC partout — sur un devis
    mono-option les deux vues portent de toute façon les mêmes lignes.
    """
    from apps.ventes.services import VARIANTE_AVEC, VARIANTE_SANS

    toutes, sans, avec, sans_servable, avec_servable = _paniers_du_devis(devis)
    # SCHEL-B3 (lot 6) — une variante IMPOSÉE (``_variante_imposee``) : le
    # schéma électrique de l'AUTRE option d'un devis à deux options, calculé à
    # la lecture sans rien ranger. Hors de ce bloc ``with``, rien ne change.
    # Revue SCHEL (point 6) : l'option imposée prend SES lignes par LA règle des
    # paniers de l'argent et du PDF (variante, rôle stocké, mots-clés — ADVS5),
    # jamais par celle, plus ancienne, qui choisit l'option rangée ci-dessous.
    imposee = _VARIANTE_IMPOSEE.get()
    if imposee in (VARIANTE_SANS, VARIANTE_AVEC):
        from apps.ventes.utils.options import filter_lines_for_option
        return (filter_lines_for_option(toutes, _cle_option(imposee), devis=devis),
                imposee)
    if avec_servable:
        return avec, VARIANTE_AVEC
    if sans_servable:
        return sans, VARIANTE_SANS
    return toutes, VARIANTE_AVEC


#: SCHEL-B3 — la variante imposée au calcul d'affichage de l'autre option
#: (``None`` : la règle « avec quand elle est servable » s'applique).
_VARIANTE_IMPOSEE = contextvars.ContextVar(
    "electrical_service_variante_imposee", default=None)


@contextlib.contextmanager
def _variante_imposee(variante):
    """Le bloc ``with`` où ``_option_choisie`` rend l'option ``variante``
    (``'sans'``/``'avec'``) ; ``None`` laisse la règle habituelle."""
    jeton = _VARIANTE_IMPOSEE.set(variante)
    try:
        yield
    finally:
        _VARIANTE_IMPOSEE.reset(jeton)


def _paniers_du_devis(devis):
    """``(toutes, sans, avec, sans_servable, avec_servable)`` — le découpage
    de :func:`_option_choisie`, partagé avec le schéma électrique par option."""
    from apps.ventes import solar_classification as sc

    toutes = _lignes_du_devis(devis)
    sans, avec = [], []
    for ligne in toutes:
        variante = str(getattr(ligne, "variante", "") or "").strip().lower()
        blob = _blob_ligne(ligne)
        # Lecteurs en aval — le rôle et la fiche du produit d'abord (``_est``).
        ok_sans = (not _est(devis, ligne, sc.is_battery, blob)
                   and not _est(devis, ligne, sc.is_hybrid_inverter, blob))
        ok_avec = not _est(devis, ligne, sc.is_reseau_inverter, blob)
        if variante == "sans":
            sans.append(ligne)
        elif variante == "avec":
            avec.append(ligne)
        else:
            if ok_sans:
                sans.append(ligne)
            if ok_avec:
                avec.append(ligne)

    def _presente(lignes, predicat):
        return any(_est(devis, ligne, predicat, _blob_ligne(ligne))
                   and _quantite_ligne(ligne) > 0 for ligne in lignes)

    avec_servable = (_presente(avec, sc.is_hybrid_inverter)
                     and _presente(avec, sc.is_battery))
    sans_servable = _presente(sans, sc.is_reseau_inverter)
    return toutes, sans, avec, sans_servable, avec_servable


def _lignes_option_choisie(devis):
    """Les lignes SEULES de l'option retenue — voir :func:`_option_choisie`."""
    return _option_choisie(devis)[0]


def _produit_de_famille(devis, predicat, classe=None):
    """``(produit, libellé)`` de la première ligne classée par ``predicat``.

    Lecteurs en aval (fondateur 24/11/2026) — ``classe`` (``domain.classe_ligne``)
    passe le rôle RANGÉ sur la ligne DEVANT ``predicat``, qui reste le repli
    (nouveaux rendus seulement).

    Classification par les mots-clés PARTAGÉS de ``solar_design`` (alignés sur
    ``quote_engine/builder.py``) : la désignation d'abord, le nom du produit
    ensuite — la même lecture que partout ailleurs dans l'app.

    Une ligne SANS produit lié compte quand même : son libellé porte souvent
    tout ce qu'on sait de l'onduleur (« 10 kW triphasé »), et l'ignorer ferait
    silencieusement retomber le calcul en monophasé. Une ligne AVEC fiche prime
    toutefois sur une ligne libre — la fiche est la meilleure source.

    LANE CHOIX-AVEC (fondateur, 25/08/2026) — les lignes parcourues sont
    celles de ``_lignes_option_choisie`` (option AVEC quand servable, sinon
    SANS, sinon toutes), jamais ``devis.lignes.all()`` brut : sur un devis
    « deux options » qui porte réseau + hybride + batterie en lignes, ceci
    évite de retourner le premier onduleur trouvé par ordre d'insertion
    plutôt que celui de l'option retenue (cf. sa docstring, DEV-202608-0024).
    """
    from apps.ventes.domain.classe_ligne import classe_de_ligne

    repli = (None, "")
    for ligne in _lignes_option_choisie(devis):
        produit = getattr(ligne, "produit", None)
        designation = ligne.designation or ""
        nom = getattr(produit, "nom", "") or ""
        if not classe_de_ligne(ligne, classe, lambda d=designation, n=nom: predicat(d, n),
                               devis=devis):
            continue
        libelle = designation or nom
        if produit is not None:
            return produit, libelle
        if not repli[1]:
            repli = (None, libelle)
    return repli


#: Marqueur posé par ``seed_catalogue`` sur la description d'un produit dont le
#: modèle constructeur a été TRANCHÉ par le fondateur. Son jumeau « Modèle
#: supposé : … — à confirmer fondateur » n'est délibérément PAS lu : un numéro
#: de modèle supposé imprimé sur un schéma remis au gestionnaire de réseau se
#: lirait comme une déclaration, alors que personne ne l'a vérifié.
MARQUEUR_MODELE_CONFIRME = 'Modèle confirmé fondateur :'


def _modele_confirme(produit):
    """Le modèle constructeur CONFIRMÉ d'un produit, ou ``""``."""
    description = getattr(produit, "description", "") or ""
    for ligne in description.splitlines():
        if ligne.startswith(MARQUEUR_MODELE_CONFIRME):
            return ligne[len(MARQUEUR_MODELE_CONFIRME):].strip()
    return ""


def _designation_materiel(produit, libelle, grandeur=""):
    """Comment NOMMER un appareil sur une pièce technique, du sûr au flou.

    Trois sources, dans cet ordre : le modèle CONFIRMÉ par le fondateur (le
    seul numéro de modèle qu'on ait le droit d'imprimer), sinon la marque
    accompagnée de la grandeur certaine (« Deye 10 kW », « Canadien Solar
    710 Wc »), sinon le libellé de la ligne du devis. Vide quand on ne sait
    rien : le schéma retombe alors sur son intitulé générique plutôt que
    d'afficher une identité fabriquée.
    """
    modele = _modele_confirme(produit)
    if modele:
        return modele
    marque = (getattr(produit, "marque", "") or "").strip()
    if marque:
        return ("%s %s" % (marque, grandeur)).strip() if grandeur else marque
    return (libelle or "").strip()


def _texte_grandeur(valeur, unite, decimales=0):
    """« 710 Wc » / « 10 kW » — vide si la grandeur n'est pas connue."""
    try:
        nombre = float(valeur)
    except (TypeError, ValueError):
        return ""
    if nombre <= 0:
        return ""
    return ("%.*f" % (decimales, nombre)).replace(".", ",") + " " + unite


def specs_module_du_devis(devis):
    """``(specs, produit, libellé)`` du panneau du devis — fiche BRUTE, sans
    aucun repli. ``specs`` est le dict de ``specs_for_produit`` : une variable
    non saisie y est simplement ABSENTE (jamais rendue à ``None``)."""
    from apps.ventes import solar_classification as sc
    from apps.ventes.domain.classe_ligne import PANNEAU

    produit, libelle = _produit_de_famille(
        devis, lambda designation, nom: sc.is_panel(designation, nom), PANNEAU)
    return _specs_produit(produit), produit, libelle


def spec_module_du_devis(devis):
    """``SpecModule`` du panneau du devis — LA FICHE, ou rien.

    PVFCH (fondateur 20/08/2026) : plus AUCUN repli. Une variable absente de la
    fiche vaut ``0.0`` ici et fait REFUSER le calcul en amont
    (``fiches_manquantes_du_devis``) — elle n'est jamais remplacée par un
    défaut de marché, par une regex sur le libellé de la ligne, ni déduite
    d'une autre variable. Un ``0.0`` qui atteindrait le moteur serait un bug de
    l'appelant, pas une valeur de repli.
    """
    from core.electrique.types import SpecModule

    specs, produit, libelle = specs_module_du_devis(devis)
    pmax = _flottant(specs.get("pmax_wc"), 0.0)
    return SpecModule(
        vmp_v=_flottant(specs.get("vmp_v"), 0.0),
        voc_v=_flottant(specs.get("voc_v"), 0.0),
        isc_a=_flottant(specs.get("isc_a"), 0.0),
        imp_a=_flottant(specs.get("imp_a"), 0.0),
        pmax_wc=pmax,
        temp_coeff_voc_pct_c=_flottant(
            specs.get("temp_coeff_voc_pct_c"), 0.0),
        temp_coeff_pmax_pct_c=_flottant(
            specs.get("temp_coeff_pmax_pct_c"), 0.0),
        designation=_designation_materiel(
            produit, libelle, _texte_grandeur(pmax, "Wc")),
    )


def specs_onduleur_du_devis(devis):
    """``(specs, produit, libellé)`` de l'onduleur du devis — fiche BRUTE."""
    from apps.ventes import solar_classification as sc
    from apps.ventes.domain.classe_ligne import ONDULEUR

    produit, libelle = _produit_de_famille(
        devis, lambda designation, nom: sc.is_any_inverter(designation)
        or sc.is_any_inverter(nom), ONDULEUR)
    return _specs_produit(produit), produit, libelle


def spec_onduleur_du_devis(devis):
    """``SpecOnduleur`` de l'onduleur du devis — LA FICHE, ou rien.

    Retourne aussi le nombre de PHASES : PVFCH (fondateur 20/08/2026) — il se
    lit sur la fiche (``FicheTechnique.ond_phases``) et NULLE PART ailleurs. La
    regex historique sur le libellé (« triphasé » / « tétrapolaire ») est
    SUPPRIMÉE : un onduleur dont la ligne omettait le mot repassait en
    monophasé sans le dire, divisant tout le courant AC par √3. Sans fiche,
    ``phases`` vaut 0 et le calcul refuse — il ne devine plus.
    """
    from core.electrique.types import SpecOnduleur

    specs, produit, libelle = specs_onduleur_du_devis(devis)
    ac_kw = _flottant(specs.get("ac_kw"), 0.0)
    phases = _entier(specs.get("phases"), 0)
    if phases not in (1, 3):
        phases = 0

    onduleur = SpecOnduleur(
        n_mppt=_entier(specs.get("n_mppt"), 0),
        mppt_v_min=_flottant(specs.get("mppt_v_min"), 0.0),
        mppt_v_max=_flottant(specs.get("mppt_v_max"), 0.0),
        v_max_abs=_flottant(specs.get("v_max_abs"), 0.0),
        i_max_mppt_a=_flottant(specs.get("i_max_mppt_a"), 0.0),
        ac_kw=ac_kw,
        phases=phases,
        prot_dc_integrees_v=(_flottant(specs.get("prot_dc_integrees_v"), 0.0) or None),
        # PVOND-H (2026-08-19) — la fiche fait foi quand elle la donne
        # (``FicheTechnique.ond_v_demarrage_v``) ; à défaut, le repli reste une
        # valeur de la MÊME fiche (bas de plage MPPT, cf. ``SpecOnduleur``),
        # jamais un nombre inventé.
        v_demarrage_v=(_flottant(specs.get("v_demarrage_v"), 0.0) or None),
        # Le rendement n'a PAS de défaut : il reste None tant qu'une fiche ne
        # le donne pas (il serait sinon publié comme une caractéristique
        # vérifiée de l'appareil sur une pièce technique).
        rendement_euro_pct=(_flottant(specs.get("rendement_euro_pct"), 0.0)
                            or None),
        # PVOND-H — même garde que le rendement : PAS de défaut inventé, une
        # borne matérielle plus permissive que ce qu'une fiche garantit serait
        # dangereuse. ``None`` tant qu'aucune fiche ne la donne ; le moteur
        # (``SpecOnduleur.courant_isc_max_a``) retombe alors sur
        # ``i_max_mppt_a``, exactement le repli déjà documenté côté moteur.
        isc_max_mppt_a=(_flottant(specs.get("isc_max_mppt_a"), 0.0) or None),
        designation=_designation_materiel(
            produit, libelle, _texte_grandeur(ac_kw, "kW", 1)),
    )
    return onduleur, phases


def groupes_du_devis(devis, variante=None):
    """``GroupePan`` du calepinage — un par PAN, sinon UN groupe pour la cible.

    Les pans viennent de ``roof_layout['_pans_geometry']`` (QJ21) : c'est la
    seule source qui connaît l'orientation RÉELLE de chaque pan, et deux
    orientations ne partagent jamais une entrée MPPT (le moteur le refuse).
    Sans calepinage, on retombe sur un unique groupe portant le nombre de
    panneaux lu dans les LIGNES du devis (PV16) — le devis fait foi.

    QJR25 (décision fondateur D8, 29/08/2026) — ``variante`` DIT DE QUELLE
    OPTION EST CE COMPTE. Elle valait implicitement ``'sans'`` (le défaut de
    ``cible_depuis_lignes``) alors que l'onduleur et la batterie du même schéma
    venaient de l'option AVEC : sur un devis « Les deux » aux optimums
    divergents, la planche portait les panneaux de l'option 1 sous l'onduleur
    hybride et la batterie de l'option 2 — un système qui n'a jamais été vendu.
    ``None`` (le défaut) applique la convention mono-config du fondateur :
    AVEC partout. ``construire_entree`` passe, lui, la variante RÉELLEMENT
    retenue par :func:`_option_choisie`, pour que panneaux, onduleur et
    batterie décrivent tous les trois la MÊME option.

    Sur un devis NON varianté — tous ceux d'hier — les deux vues portent les
    mêmes lignes : le compte est identique, quelle que soit la variante.
    """
    return _groupes_et_surfaces(devis, variante)[0]


def _groupes_et_surfaces(devis, variante):
    """``(groupes, sur_surfaces)`` — ``sur_surfaces`` : ACAL2159, groupes lus des surfaces de pose."""
    from apps.ventes.services import VARIANTE_AVEC
    from core.electrique.types import GroupePan

    layout = devis.roof_layout if isinstance(devis.roof_layout, dict) else {}
    pans = layout.get("_pans_geometry") or []
    groupes = []
    if isinstance(pans, list):
        for index, pan in enumerate(pans, start=1):
            if not isinstance(pan, dict):
                continue
            nb_modules = _entier(pan.get("nb_panneaux"), 0)
            if nb_modules <= 0:
                continue
            groupes.append(GroupePan(
                label=str(pan.get("label") or "Pan %d" % index),
                nb_modules=nb_modules,
                azimut_deg=_flottant(pan.get("azimut_deg"), 0.0),
                inclinaison_deg=_flottant(pan.get("inclinaison_deg"), 0.0),
            ))
    if groupes:
        return tuple(groupes), False

    from apps.ventes.services import cible_depuis_lignes
    cible = cible_depuis_lignes(
        devis, variante or VARIANTE_AVEC) or {}
    panneaux = _entier(cible.get("panneaux"), 0)
    if panneaux <= 0:
        return (), False
    # ACAL2159 — champ au sol : la surface, son azimut et son inclinaison saisis, pour un brouillon
    # ou une étude RANGÉE sur eux (marque de ``source_entree``) ; un envoyé d'avant reste « Toiture ».
    from apps.ventes.domain.geometrie import surfaces_de_pose_orientees
    rangee = getattr(devis, "electrical_design", None)
    rangee = rangee.get("source_entree") if isinstance(rangee, dict) else None
    sur_surfaces = _brouillon_jamais_envoye(devis) or (isinstance(rangee, dict)
                                                       and rangee.get("groupes") == GROUPES_SURFACES)
    surfaces = surfaces_de_pose_orientees(layout) if sur_surfaces else []
    if surfaces and sum(s["modules"] for s in surfaces) == panneaux:
        return tuple(GroupePan(label=s["libelle"], nb_modules=s["modules"], azimut_deg=s["azimut_deg"],
                               inclinaison_deg=s["inclinaison_deg"]) for s in surfaces), True
    return (GroupePan(label="Toiture", nb_modules=panneaux, azimut_deg=0.0, inclinaison_deg=0.0),), False


def _batterie_du_devis(devis):
    """``(présente, désignation, kWh, tension)`` du parc de stockage du devis.

    Seul le booléen pilote les règles (il l'a toujours fait) ; les trois
    autres valeurs servent UNIQUEMENT à nommer le matériel sur le schéma, et
    restent vides quand la fiche ne les donne pas.

    RÉGIME ÉTABLI (lot4) — un parc de batteries compte souvent PLUSIEURS
    unités (packs) en parallèle sur le même bus DC : une ligne « Batterie
    stockage 10 kWh » avec ``quantite=3`` porte 30 kWh, pas 10. Avant ce
    correctif, seule la fiche de l'UNITÉ était lue (``kwh_nominal`` brut),
    quelle que soit la quantité commandée — un devis à 3 packs affichait le
    même « 10,0 kWh » qu'un devis à un seul, sur une pièce technique montrée
    au client. La capacité totale est désormais la somme, sur TOUTES les
    lignes batterie du devis, de ``kwh_nominal × quantite`` (même convention
    que ``quote_engine/builder._battery_kwh_from_items``, qui fait déjà ce
    calcul pour l'estimation d'économies). La tension nominale, elle, ne se
    somme pas : des packs en parallèle partagent la même tension de bus, donc
    celle de la PREMIÈRE ligne batterie identifiée fait foi.

    LANE CHOIX-AVEC (fondateur, 25/08/2026) — parcourt ``_lignes_option_choisie``
    (option AVEC quand servable, sinon SANS, sinon toutes), pas
    ``devis.lignes.all()`` brut : sur un devis « deux options » qui porte
    réseau + hybride + batterie en lignes, une batterie de l'option AVEC ne
    s'accroche plus à l'onduleur RÉSEAU de l'option SANS sur le schéma
    unifilaire (cf. la docstring de ``_lignes_option_choisie``,
    DEV-202608-0024).
    """
    from apps.ventes import solar_classification as sc
    presente = False
    kwh_total = 0.0
    designation_ref = ""
    produit_ref = None
    v_nominal = 0.0
    for ligne in _lignes_option_choisie(devis):
        designation = ligne.designation or ""
        produit = getattr(ligne, "produit", None)
        nom = getattr(produit, "nom", "") or ""
        if not _est(devis, ligne, sc.is_battery, designation, nom):
            continue
        specs = _specs_produit(produit)
        quantite = _flottant(getattr(ligne, "quantite", 1), 1.0) or 1.0
        kwh_total += _flottant(specs.get("kwh_nominal"), 0.0) * quantite
        if not presente:
            designation_ref = designation or nom
            produit_ref = produit
            v_nominal = _flottant(specs.get("v_nominal"), 0.0)
        presente = True
    if not presente:
        return (False, "", 0.0, 0.0)
    return (True,
            _designation_materiel(produit_ref, designation_ref,
                                  _texte_grandeur(kwh_total, "kWh", 1)),
            kwh_total,
            v_nominal)


# ── PVFCH — le VERROU DE COMPLÉTUDE de l'étude électrique ────────────────────

def fiches_manquantes_du_devis(devis):
    """``[(matériel, libellé), …]`` — les variables d'équipement ABSENTES.

    Même patron que le verrou du catalogue
    (``stock.selectors.onduleur_specs_manquantes``, qui grise un onduleur non
    chiffrable) : on ne calcule pas ce qu'on ne sait pas, et on DIT quel champ
    manque. Liste vide = toutes les variables consommées par le calcul sont sur
    la fiche.

    Un devis SANS panneau et SANS onduleur ne rend RIEN : il n'a pas une fiche
    incomplète, il n'a pas encore de matériel. C'est le cas « aucun module à
    répartir », que le moteur sait déjà dire lui-même.
    """
    manquantes = []
    specs_module, produit_module, libelle_module = specs_module_du_devis(devis)
    if produit_module is not None or libelle_module:
        for cle, libelle in VARIABLES_MODULE_REQUISES:
            if not _flottant(specs_module.get(cle), 0.0):
                manquantes.append(("Panneau", libelle))

    specs_ond, produit_ond, libelle_ond = specs_onduleur_du_devis(devis)
    if produit_ond is not None or libelle_ond:
        for cle, libelle in VARIABLES_ONDULEUR_REQUISES:
            if not _flottant(specs_ond.get(cle), 0.0):
                manquantes.append(("Onduleur", libelle))
    return manquantes


#: Forme GÉNITIVE de chaque matériel — « du panneau », « de l'onduleur ».
#: L'élision n'est pas un détail : un bandeau qui écrit « du onduleur » se lit
#: comme une phrase de machine, pas comme un message à un lecteur.
_GENITIF_MATERIEL = {"Panneau": "du panneau", "Onduleur": "de l'onduleur"}


def motifs_fiche_incomplete(devis):
    """Les motifs de REFUS, en français, prêts à afficher — ``[]`` si complet.

    Un motif par variable manquante : le fondateur doit lire le NOM EXACT du
    champ à remplir et l'écran où le remplir, pas « données insuffisantes ».
    """
    return ["« %s » non renseigné(e) sur la fiche technique %s — "
            "complétez la fiche technique du produit (Stock → Catalogue)."
            % (libelle, _GENITIF_MATERIEL.get(materiel, "du matériel"))
            for materiel, libelle in fiches_manquantes_du_devis(devis)]


#: Préfixe des motifs de refus ÉLECTRIQUE — le pendant, pour la conformité, du
#: « non renseigné(e) sur la fiche technique » de PVFCH. Deux refus voisins mais
#: distincts : PVFCH dit « je ne SAIS pas » (fiche muette), celui-ci dit « je
#: sais, et c'est NON » (deux chiffres de fiche qui ne vont pas ensemble).
MOTIF_NON_CONFORME = "Configuration électrique non conforme : %s"


def motifs_non_conformite_du_devis(devis):
    """Les motifs de refus ÉLECTRIQUE de l'étude STOCKÉE — ``[]`` si conforme.

    DEV-202608-0016 — le schéma unifilaire d'un devis dont l'étude porte un
    BLOQUANT (Isc cumulé au-dessus de la borne d'entrée MPPT publiée, Voc à
    froid au-dessus de la tension maximale absolue, fenêtre de tension vide)
    n'est plus dessiné : une pièce technique qui montre proprement un montage
    que la fiche constructeur n'autorise pas est pire qu'une pièce absente.

    Symétrique de ``motifs_fiche_incomplete`` : même forme (liste de phrases
    françaises prêtes à afficher), même portail (la conception STOCKÉE, seule
    vérité de ``rendre_schema_du_devis``), et AUCUN chiffre ajouté — les
    ampères et les volts cités viennent du moteur, qui les tient lui-même des
    deux fiches. Ne lève jamais.
    """
    conception = conception_electrique_stockee(devis)
    if not conception:
        return []
    conformite = conception.get("conformite")
    if not isinstance(conformite, dict):
        return []
    return [MOTIF_NON_CONFORME % bloquant
            for bloquant in (conformite.get("bloquants") or [])]


def _site_du_calepinage(devis):
    """ACAL165 — les grandeurs de site du calepinage LIÉ au devis, ou ``None``.

    Lecture cross-app par ``apps.calepinage.selectors`` (fonction-locale,
    jamais ses modèles). Un devis non enregistré (aucune clé) n'a pas de
    calepinage lié. Ne lève jamais : une lecture ratée vaut « pas de
    calepinage » (les forfaits s'appliquent, comme avant).
    """
    devis_id = getattr(devis, "pk", None)
    company = getattr(devis, "company", None) if devis_id else None
    if not devis_id or company is None:
        return None
    try:
        from apps.calepinage.selectors import entree_electrique_du_devis
        return entree_electrique_du_devis(devis_id, company)
    except Exception:  # noqa: BLE001 — cf. docstring (D-ENF22-BLE001)
        logger.warning(
            "ACAL165 : calepinage du devis %s illisible — forfaits appliqués",
            getattr(devis, "reference", "?"), exc_info=True)
        return None


def construire_entree(devis, overrides=None):
    """``EntreeElectrique`` complète d'un devis (+ les overrides appliqués).

    ACAL165 — voir :func:`construire_entree_et_source` (même entrée, avec la
    provenance des grandeurs de site).
    """
    return construire_entree_et_source(devis, overrides)[0]


def construire_entree_et_source(devis, overrides=None, *,
                                avec_calepinage=True):
    """``(EntreeElectrique, source_entree, lie)`` d'un devis.

    ACAL165 (C-ACAL-061) — températures, longueurs et régime : la SURCHARGE
    explicite du devis gagne ; sinon le calepinage LIÉ (températures de son
    Verdict, longueurs et régime SAISIS) ; sinon les forfaits (−5/70 °C,
    30/15 m, TT). ``lie`` dit si un calepinage est rattaché ;
    ``avec_calepinage=False`` rend l'entrée d'AVANT ACAL165 (forfaits seuls),
    celle qui sert à reconnaître une étude rangée qu'on ne recalcule pas.

    La longueur DC par défaut est un FORFAIT (30 m par paire descendante,
    F2 — décision fondateur 19/08/2026) : elle ne dépend plus du nombre de
    chaînes du devis, seulement d'un éventuel override explicite. C'est
    ``core.electrique.cables`` qui compte les PAIRES (une par MPPT réellement
    utilisée) pour le métrage total du bordereau, pas ce module.

    QJR25 (décision fondateur D8, 29/08/2026) — UNE SEULE OPTION, DE BOUT EN
    BOUT. La variante retenue par :func:`_option_choisie` (AVEC quand elle est
    servable, sinon SANS, sinon AVEC par convention mono-config) descend
    EXPLICITEMENT jusqu'à ``groupes_du_devis`` : le compte de modules décrit
    désormais la même option que l'onduleur et que la batterie. Il retombait
    auparavant sur la vue SANS par le défaut de ``cible_depuis_lignes``.
    """
    from core.electrique.types import (
        EntreeElectrique, REGIME_TT, REGIMES_CONNUS,
        TEMP_CHAUD_DEFAUT_C, TEMP_FROID_DEFAUT_C)

    from apps.ventes.domain.regles_calcul import chaines_inegales_ouvertes

    reglages = {clef: valeur for clef, valeur in (overrides or {}).items()
                if clef in OVERRIDES_CONNUS}
    site = (_site_du_calepinage(devis) if avec_calepinage else None) or {}
    temperatures_site = site.get("temperatures") or {}

    variante = _option_choisie(devis)[1]
    module = spec_module_du_devis(devis)
    onduleur, phases_fiche = spec_onduleur_du_devis(devis)
    groupes, sur_surfaces = _groupes_et_surfaces(devis, variante)

    phases = _entier(reglages.get("phases"), phases_fiche)
    phases = 3 if phases == 3 else 1
    regime_site = str(site.get("regime") or "").upper()
    if reglages.get("regime"):
        regime = str(reglages.get("regime")).upper()
        source_regime = SOURCE_SURCHARGE
    elif regime_site in REGIMES_CONNUS:
        regime = regime_site
        source_regime = SOURCE_CALEPINAGE
    else:
        regime = REGIME_TT
        source_regime = SOURCE_DEFAUT
    if regime not in REGIMES_CONNUS:
        regime = REGIME_TT

    longueur_forcee = reglages.get("longueur_chaine_forcee")
    longueur_forcee = (_entier(longueur_forcee, 0) or None
                       if longueur_forcee is not None else None)
    plafond = reglages.get("plafond_kwc_par_onduleur")
    plafond = (_flottant(plafond, 0.0) or None) if plafond is not None else None

    (batterie_presente, batterie_designation, batterie_kwh,
     batterie_v) = _batterie_du_devis(devis)

    # ACAL165 — températures : surcharge, sinon le Verdict du calepinage.
    froid_defaut = _flottant(temperatures_site.get("froid_c"),
                             TEMP_FROID_DEFAUT_C)
    chaud_defaut = _flottant(temperatures_site.get("chaud_c"),
                             TEMP_CHAUD_DEFAUT_C)
    if "temp_froid_c" in reglages or "temp_chaud_c" in reglages:
        source_temperatures = SOURCE_SURCHARGE
    elif temperatures_site:
        source_temperatures = SOURCE_CALEPINAGE
    else:
        source_temperatures = SOURCE_DEFAUT
    # ACAL165 — longueurs : surcharge, sinon la SAISIE du calepinage.
    ac_defaut = site.get("ac_m") or AC_M_DEFAUT
    # 0, négatif, vide ou illisible n'est pas une mesure : non saisie, donc la même suite.
    saisies = {cle: metres for cle in ("dc_m", "ac_m")
               if 0 < (metres := _flottant(reglages.get(cle), 0.0)) < float("inf")}
    if saisies:
        source_longueurs = SOURCE_SURCHARGE
    elif site.get("dc_m") or site.get("ac_m"):
        source_longueurs = SOURCE_CALEPINAGE
    else:
        source_longueurs = SOURCE_DEFAUT

    entree = EntreeElectrique(
        module=module,
        onduleur=onduleur,
        groupes=groupes,
        dc_m=0.0,
        ac_m=saisies.get("ac_m", ac_defaut),
        phases=phases,
        regime=regime,
        batterie=(bool(reglages["batterie"]) if "batterie" in reglages
                  else batterie_presente),
        batterie_designation=batterie_designation,
        batterie_kwh=batterie_kwh,
        batterie_v_nominal=batterie_v,
        temp_froid_c=_flottant(reglages.get("temp_froid_c"),
                               froid_defaut),
        temp_chaud_c=_flottant(reglages.get("temp_chaud_c"),
                               chaud_defaut),
        plafond_kwc_par_onduleur=plafond,
        longueur_chaine_forcee=longueur_forcee,
        zone_keraunique=bool(reglages.get("zone_keraunique")),
        inclure_prise_terre=bool(reglages.get("inclure_prise_terre")),
        # D-ACAL-139 — calculs NEUFS seulement (envoyé avant la coupure : le
        # calcul d'avant), et SEULEMENT quand la partition égale est bloquante
        # (Isc publié dépassé, modules hors chaîne) : une alerte d'écrêtage ne
        # change pas le devis (le calepinage, lui, câble aussi pour l'écrêtage).
        # LA porte unique : devis automatique ET moteur du lead passent ICI.
        # Hors de ``empreinte_entree``, qui énumère ses clés.
        chaines_inegales_sur_bloquant_seul=chaines_inegales_ouvertes(devis),
        tensions_organes_dc=_organes_dc.tensions_du_devis(devis),
    )

    dc_m = saisies.get("dc_m") or site.get("dc_m") or DC_M_PAR_DEFAUT
    source = {"temperatures": source_temperatures,
              "longueurs": source_longueurs, "regime": source_regime}
    if sur_surfaces:  # ACAL2159 — la marque rangée avec l'étude (absente : empreintes d'avant inchangées)
        source["groupes"] = GROUPES_SURFACES
    # Devis C&I : les chaînes VENDUES (nombre, longueur, onduleur), jamais une seconde découpe.
    return (*chaines_schema_ci.imposer_les_chaines(
        devis, dataclasses.replace(entree, dc_m=dc_m), source, variante), bool(site))


# ── Empreinte des ENTRÉES (idempotence QJ17) ─────────────────────────────────

def empreinte_entree(devis, entree, source=None):
    """SHA-256 des entrées du calcul — même empreinte ⇒ aucune réécriture.

    Ce qui entre : l'empreinte du calepinage (``layout_hash``), les deux fiches
    (module et onduleur), la composition en pans, les longueurs de liaison, les
    phases, le régime de neutre et les contraintes optionnelles. Ce qui n'entre
    PAS : rien de monétaire, rien d'horodaté — deux calculs identiques à des
    dates différentes doivent donner la MÊME empreinte.
    """
    from core.electrique.types import spec_onduleur_pour_empreinte

    charge = {
        # L-1V — le FORMAT fait partie des entrées : sans lui, un artefact rangé
        # sous l'ancien format (sans ``materiel``, sans ``version_moteur``)
        # gardait une empreinte VALIDE et n'était donc jamais recalculé, alors
        # que le rendu du schéma a désormais besoin de ces clés.
        "format_contrat": FORMAT_CONTRAT,
        "layout_hash": getattr(devis, "layout_hash", None) or "",
        "module": dataclasses.asdict(entree.module),
        # D-HYB-1 — les champs qui reconnaissent un hybride n'entrent pas : empreinte d'avant inchangée.
        "onduleur": spec_onduleur_pour_empreinte(entree.onduleur),
        "groupes": [dataclasses.asdict(g) for g in entree.groupes],
        "dc_m": entree.dc_m,
        "ac_m": entree.ac_m,
        "phases": entree.phases,
        "regime": entree.regime,
        "batterie": entree.batterie,
        "temp_froid_c": entree.temp_froid_c,
        "temp_chaud_c": entree.temp_chaud_c,
        "plafond_kwc_par_onduleur": entree.plafond_kwc_par_onduleur,
        "longueur_chaine_forcee": entree.longueur_chaine_forcee,
        "zone_keraunique": entree.zone_keraunique,
        "inclure_prise_terre": entree.inclure_prise_terre,
        **_organes_dc.pour_empreinte(entree),
        **chaines_schema_ci.empreinte_des_chaines(entree),  # vide hors C&I : empreinte d'avant
    }
    if source is not None:
        # ACAL165 — devis LIÉ à un calepinage : la provenance entre dans
        # l'empreinte. Un devis sans calepinage garde son empreinte d'avant,
        # octet pour octet (``source`` n'est alors jamais passée).
        charge["source_entree"] = dict(source)
    brut = json.dumps(charge, sort_keys=True, separators=(",", ":"),
                      default=str)
    return hashlib.sha256(brut.encode("utf-8")).hexdigest()


# ── Projection sur le CONTRAT PARTAGÉ ────────────────────────────────────────

def _arrondi(valeur, decimales=1):
    try:
        return round(float(valeur), decimales)
    except (TypeError, ValueError):
        return None


def _chaine_conforme(chaine, onduleur):
    """Verdict PAR CHAÎNE, lu sur les quatre mêmes bornes que le moteur."""
    plancher = max(onduleur.mppt_v_min, onduleur.tension_demarrage_v)
    return bool(
        chaine.voc_froid_v <= onduleur.v_max_abs
        and chaine.vmp_froid_v <= onduleur.mppt_v_max
        and chaine.vmp_chaud_v >= plancher)


def bloc_batterie_du_contrat(entree):
    """``materiel.batterie`` du contrat rangé — LA forme et LES arrondis, pour
    :func:`projeter_contrat` comme pour :func:`_synchroniser_batterie_rangee`
    (fondateur 02/12/2026 : la batterie du schéma est celle du devis)."""
    return {
        "presente": bool(entree.batterie),
        "designation": entree.batterie_designation or "",
        "kwh": _arrondi(entree.batterie_kwh),
        "v_nominal": _arrondi(entree.batterie_v_nominal),
    }


def projeter_contrat(entree, resultat, source_entree=None):
    """``ResultatElectrique`` → le dict du contrat, clé pour clé.

    Toutes les clés sont TOUJOURS présentes (liste vide plutôt qu'absente) :
    c'est la garantie qui empêche un écran de ``.map()`` sur ``undefined``.

    L-1V (24/08/2026) — **L'ARTEFACT SE SUFFIT À LUI-MÊME.** Le contrat portait
    jusqu'ici le RÉSULTAT du calcul mais pas ce qu'il fallait pour le REDESSINER :
    ni l'identité du matériel, ni le nombre de modules, ni les repères de câble,
    ni la version du moteur. Le schéma unifilaire rappelait donc ``concevoir()``
    sur les LIGNES COURANTES du devis à chaque rendu — un second calcul, qui
    pouvait dire autre chose que l'étude rangée (c'est exactement ce qui a fait
    diverger la planche et la fiche technique du client). Trois ajouts ferment
    la porte :

    * ``materiel``  — module, onduleur, parc de stockage, nombre de modules :
      tout ce que le CARTOUCHE et les BLOCS nomment. Rien d'inventé — chaque
      valeur vient de l'entrée, et une désignation inconnue reste vide ;
    * ``cote`` sur chaque protection, ``repere``/``nb_conducteurs`` sur chaque
      câble — l'identité des organes, pour que la répartition AC/DC soit une
      DÉCISION DU MOTEUR et non une lecture de libellé en aval ;
    * ``version_moteur``/``schema_version`` — l'estampille, sans laquelle deux
      artefacts identiques à l'œil peuvent sortir de deux moteurs différents
      (même discipline que ``core.calepinage.serialisation``).

    AUCUN de ces champs n'est un nombre nouveau : ce sont les entrées et les
    sorties DÉJÀ calculées, rangées au lieu d'être jetées.
    """
    index_par_pan = {}
    for groupe in entree.groupes:
        if groupe.label not in index_par_pan:
            index_par_pan[groupe.label] = len(index_par_pan) + 1

    chaines = [{
        "pan": index_par_pan.get(chaine.pan, 1),
        "mppt": chaine.mppt,
        "nb_modules": chaine.nb_modules,
        "vmp_froid_v": _arrondi(chaine.vmp_froid_v),
        "voc_froid_v": _arrondi(chaine.voc_froid_v),
        "vmp_chaud_v": _arrondi(chaine.vmp_chaud_v),
        "conforme": _chaine_conforme(
            chaine, onduleurs_du_schema.onduleur_de_la_chaine(entree, chaine)),
    } for chaine in resultat.chaines]

    return {
        "chaines": chaines,
        "conformite": {
            "conforme": bool(resultat.conformite.conforme),
            "bloquants": list(resultat.conformite.bloquants),
            "alertes": list(resultat.conformite.alertes),
        },
        "ratio_dc_ac": (_arrondi(resultat.ratio_dc_ac.valeur, 3)
                        if resultat.ratio_dc_ac else None),
        "ratio_ac_dc": (_arrondi(resultat.ratio_ac_dc.valeur, 3)
                        if resultat.ratio_ac_dc else None),
        "protections": [{
            "repere": protection.repere,
            "designation": protection.designation,
            "calibre": protection.calibre,
            "quantite": protection.quantite,
            "cote": protection.cote,
        } for protection in resultat.protections],
        "cables": [{
            "repere": cable.repere,
            "liaison": cable.designation,
            "longueur_m": _arrondi(cable.longueur_m),
            "section_mm2": _arrondi(cable.section_mm2, 2),
            "chute_pct": _arrondi(cable.chute_tension_pct, 2),
            "nb_conducteurs": int(cable.nb_conducteurs or 0),
        } for cable in resultat.cables],
        "bom": [{
            "designation": ligne.designation,
            "quantite": ligne.quantite,
            "spec": ligne.spec,
        } for ligne in resultat.bom],
        "note": list(resultat.note),
        "parametres": {
            "dc_m": _arrondi(entree.dc_m),
            "ac_m": _arrondi(entree.ac_m),
            "phases": entree.phases,
            "regime": entree.regime,
        },
        "materiel": {
            "nb_modules": int(entree.nb_modules),
            "module": {
                "designation": entree.module.designation or "",
                "pmax_wc": _arrondi(entree.module.pmax_wc),
            },
            "onduleur": {
                "designation": entree.onduleur.designation or "",
                "ac_kw": _arrondi(entree.onduleur.ac_kw, 2),
                "n_mppt": int(entree.onduleur.n_mppt or 0),
                # Plusieurs onduleurs vendus : les entrées d'UN appareil (« Ond. 2 · MPPT 1 »).
                **({"mppt_par_onduleur": entree.onduleur.mppt_par_onduleur}
                   if entree.onduleur.mppt_par_onduleur else {}),
                # Reste ``None`` tant qu'aucune fiche ne le donne : le schéma ne
                # publie un rendement que lorsqu'il en connaît un (cf. PVFCH).
                "rendement_euro_pct": _arrondi(
                    entree.onduleur.rendement_euro_pct)
                if entree.onduleur.rendement_euro_pct else None,
            },
            "batterie": bloc_batterie_du_contrat(entree),
            **onduleurs_du_schema.modeles_du_contrat(entree),
        },
        "version_moteur": resultat.version_moteur or "",
        "schema_version": int(resultat.schema_version or 0),
        # ACAL165 — d'où vient chaque grandeur de site de l'étude.
        "source_entree": dict(source_entree or SOURCE_ENTREE_DEFAUT),
    }


# ── L-1V — RELIRE l'artefact : du contrat rangé aux objets du moteur ─────────

def groupes_protections(design):
    """Les organes de l'étude, PRÉ-ROUTÉS par côté — ``{dc, ac, commun}``.

    LE ROUTAGE EST UNE DÉCISION DU MOTEUR, pas une lecture de libellé. La page
    de proposition classait chaque organe en cherchant « dc », « gpv » ou
    « chaîne » dans SA DÉSIGNATION ; le jour où l'anticopie a fusionné les
    lignes du kit en un seul « Kit de fixation, câblage et protection complet »,
    le poste entier est parti du côté alternatif et le client a perdu, sur sa
    fiche technique, TOUS les organes continus que le schéma unifilaire de la
    même page continuait pourtant de dessiner.

    Un organe sans ``cote`` (artefact d'un format antérieur) est rangé en
    ``commun`` : il reste VISIBLE des deux côtés — jamais escamoté.
    """
    from core.electrique.types import COTE_AC, COTE_COMMUN, COTE_DC

    groupes = {COTE_DC: [], COTE_AC: [], COTE_COMMUN: []}
    for organe in (design or {}).get("protections") or []:
        if not isinstance(organe, dict):
            continue
        cote = organe.get("cote")
        groupes.setdefault(cote if cote in groupes else COTE_COMMUN,
                           []).append(organe)
    return groupes


def artefact_a_rejouer(design):
    """L'étude rangée doit-elle être RECALCULÉE avant d'être dessinée ?

    Deux cas, et deux seulement :

    * **format antérieur** — l'artefact ne porte pas ``materiel`` : il a été
      rangé avant L-1V et ne suffit pas à redessiner la planche ;
    * **MAJEUR du moteur qui a bougé** (``core.electrique.version.compatible``) —
      un MAJEUR signifie qu'un nombre publiable a changé à entrée identique.
      Dessiner l'ancien résultat avec le moteur d'aujourd'hui produirait un
      MÉLANGE des deux : on rejoue plutôt le calcul.

    Un artefact d'un MINEUR antérieur reste dessiné TEL QUEL : c'est la
    définition même du MINEUR (aucun nombre publié ne change).
    """
    from core.electrique.version import compatible

    if not isinstance(design, dict) or not design:
        return True
    if not isinstance(design.get("materiel"), dict) or not design["materiel"]:
        return True
    version = design.get("version_moteur") or ""
    try:
        return not compatible(version)
    except ValueError:
        return True


def objets_moteur_depuis_contrat(design):
    """``(entree, resultat)`` RECONSTRUITS depuis le contrat rangé — POUR LE RENDU.

    **CES OBJETS NE SONT PAS RECALCULABLES.** Ils portent exactement ce que le
    contrat conserve : les grandeurs que le DESSIN affiche. Les variables de
    fiche qui n'entrent que dans le CALCUL (Voc, Isc, fenêtre MPPT, tension
    maximale absolue…) n'y sont pas et valent ``0.0`` — les passer à
    ``concevoir()`` produirait un résultat faux. Ils ne servent qu'à
    ``core.electrique.schema.rendre_schema``, qui ne lit que des désignations,
    des quantités, des repères et des calibres.

    ``None`` quand le contrat ne porte pas de quoi dessiner (aucun module) :
    l'appelant rend alors ``None``, jamais une planche à moitié vraie.
    """
    from core.electrique.types import (
        Chaine, Conformite, Cable, EntreeElectrique, GroupePan, Protection,
        ResultatElectrique, SpecModule, SpecOnduleur)

    if not isinstance(design, dict) or not design:
        return None
    materiel = design.get("materiel") if isinstance(
        design.get("materiel"), dict) else {}
    module_src = materiel.get("module") or {}
    onduleur_src = materiel.get("onduleur") or {}
    batterie_src = materiel.get("batterie") or {}
    parametres = design.get("parametres") if isinstance(
        design.get("parametres"), dict) else {}

    nb_modules = _entier(materiel.get("nb_modules"), 0)
    if nb_modules <= 0:
        return None

    phases = _entier(parametres.get("phases"), 1)
    phases = 3 if phases == 3 else 1
    entree = EntreeElectrique(
        module=SpecModule(
            vmp_v=0.0, voc_v=0.0, isc_a=0.0, imp_a=0.0,
            pmax_wc=_flottant(module_src.get("pmax_wc"), 0.0),
            designation=str(module_src.get("designation") or ""),
        ),
        onduleur=SpecOnduleur(
            n_mppt=_entier(onduleur_src.get("n_mppt"), 0),
            mppt_v_min=0.0, mppt_v_max=0.0, v_max_abs=0.0, i_max_mppt_a=0.0,
            ac_kw=_flottant(onduleur_src.get("ac_kw"), 0.0),
            phases=phases,
            rendement_euro_pct=(
                _flottant(onduleur_src.get("rendement_euro_pct"), 0.0) or None),
            designation=str(onduleur_src.get("designation") or ""),
            mppt_par_onduleur=_entier(onduleur_src.get("mppt_par_onduleur"), 0) or None,
        ),
        groupes=(GroupePan(label="Toiture", nb_modules=nb_modules,
                           azimut_deg=0.0, inclinaison_deg=0.0),),
        dc_m=_flottant(parametres.get("dc_m"), 0.0),
        ac_m=_flottant(parametres.get("ac_m"), 0.0),
        phases=phases,
        regime=str(parametres.get("regime") or "TT"),
        batterie=bool(batterie_src.get("presente")),
        batterie_designation=str(batterie_src.get("designation") or ""),
        batterie_kwh=_flottant(batterie_src.get("kwh"), 0.0),
        batterie_v_nominal=_flottant(batterie_src.get("v_nominal"), 0.0),
    )

    chaines = tuple(Chaine(
        repere="", pan=str(c.get("pan") or ""),
        nb_modules=_entier(c.get("nb_modules"), 0),
        mppt=_entier(c.get("mppt"), 1),
        voc_froid_v=_flottant(c.get("voc_froid_v"), 0.0),
        vmp_froid_v=_flottant(c.get("vmp_froid_v"), 0.0),
        vmp_chaud_v=_flottant(c.get("vmp_chaud_v"), 0.0),
        vmp_stc_v=0.0, isc_a=0.0, imp_a=0.0, puissance_kwc=0.0,
    ) for c in (design.get("chaines") or []) if isinstance(c, dict))

    protections = tuple(Protection(
        repere=str(p.get("repere") or ""),
        designation=str(p.get("designation") or ""),
        calibre=str(p.get("calibre") or ""),
        quantite=_entier(p.get("quantite"), 0),
        regle_source="",
        cote=str(p.get("cote") or "commun"),
    ) for p in (design.get("protections") or []) if isinstance(p, dict))

    cables = tuple(Cable(
        repere=str(c.get("repere") or ""),
        designation=str(c.get("liaison") or ""),
        section_mm2=_flottant(c.get("section_mm2"), 0.0),
        longueur_m=_flottant(c.get("longueur_m"), 0.0),
        nb_conducteurs=_entier(c.get("nb_conducteurs"), 1) or 1,
        ib_a=0.0, in_a=None, iz_a=0.0,
        chute_tension_pct=_flottant(c.get("chute_pct"), 0.0),
        chute_cible_pct=0.0, chute_max_pct=0.0, conforme=True,
        critere_dimensionnant="", regle_source="",
    ) for c in (design.get("cables") or []) if isinstance(c, dict))

    conformite_src = design.get("conformite") if isinstance(
        design.get("conformite"), dict) else {}
    resultat = ResultatElectrique(
        chaines=chaines,
        conformite=Conformite(
            conforme=bool(conformite_src.get("conforme", True)),
            bloquants=tuple(conformite_src.get("bloquants") or ()),
            alertes=tuple(conformite_src.get("alertes") or ()),
        ),
        protections=protections,
        cables=cables,
        note=tuple(design.get("note") or ()),
        # Le cartouche imprime LA VERSION DE L'ARTEFACT, pas celle du moteur qui
        # tourne : c'est l'estampille du dossier remis, pas celle du jour.
        version_moteur=str(design.get("version_moteur") or ""),
        schema_version=_entier(design.get("schema_version"), 0),
    )
    return entree, resultat


# ── API publique ─────────────────────────────────────────────────────────────

def conception_electrique_stockee(devis):
    """La conception DÉJÀ calculée d'un devis, ou ``None``."""
    design = getattr(devis, "electrical_design", None)
    return design if isinstance(design, dict) and design else None


def _brouillon_jamais_envoye(devis):
    """Un brouillon que le client n'a jamais reçu (aucune ``date_envoi``)."""
    return (getattr(devis, "statut", None) in (None, "", "brouillon")
            and getattr(devis, "date_envoi", None) is None)


def _synchroniser_batterie_rangee(devis, stockee, entree):
    """Fondateur 02/12/2026 — « la batterie du schéma est celle du devis ».

    ``empreinte_entree`` ne retient de la batterie que sa PRÉSENCE : remplacer
    le produit ou la quantité de batterie d'un brouillon (mêmes panneaux, même
    onduleur) laisse l'empreinte égale, et l'étude rangée gardait l'ancien
    ``materiel.batterie`` — le schéma imprimait l'ancienne capacité à côté du
    nouveau nombre d'unités (25 devis en production). Pour un brouillon JAMAIS
    envoyé, ce bloc seul est remplacé par celui que l'entrée courante projette
    (:func:`bloc_batterie_du_contrat`, même forme et mêmes arrondis que
    :func:`projeter_contrat`) : empreinte, chaînes, protections, câbles et
    bordereau inchangés, rien n'est recalculé. Un devis envoyé, ou une étude
    d'un format sans ``materiel``, est rendu tel quel. Rend l'étude rangée."""
    materiel = stockee.get("materiel")
    if not _brouillon_jamais_envoye(devis) or not isinstance(materiel, dict):
        return stockee
    bloc = bloc_batterie_du_contrat(entree)
    if materiel.get("batterie") == bloc:
        return stockee
    design = dict(stockee, materiel=dict(materiel, batterie=bloc))
    devis.electrical_design = design
    if getattr(devis, "pk", None):
        devis.save(update_fields=["electrical_design"])
    return design


def synchroniser_batterie_avant_gel(devis):
    """Fondateur 02/12/2026 — le chemin d'ENVOI (``domain.envoi.
    geler_document_engage``, appelé AVANT que le devis ne quitte le
    brouillon) : un brouillon peut partir sans qu'aucune ligne ne soit
    réenregistrée, donc sans repasser par :func:`build_electrical_design`.
    Même synchronisation que son raccourci d'idempotence, aux mêmes
    conditions (étude rangée à l'empreinte des entrées courantes). Ne lève
    jamais : un envoi n'est pas arrêté par le schéma — l'écriture se fait dans
    un point de sauvegarde, une erreur de base ne gâte pas la transaction de
    l'envoi."""
    try:
        stockee = conception_electrique_stockee(devis)
        if stockee is None or not _brouillon_jamais_envoye(devis):
            return stockee
        entree, source, lie = construire_entree_et_source(devis)
        if getattr(devis, "electrical_design_hash", None) != empreinte_entree(
                devis, entree, source if lie else None):
            return stockee
        if getattr(devis, "pk", None):
            from django.db import transaction
            sauvegarde = transaction.atomic()
        else:
            sauvegarde = contextlib.nullcontext()
        with sauvegarde:
            return _synchroniser_batterie_rangee(devis, stockee, entree)
    except Exception:  # noqa: BLE001 — journalisé, l'envoi continue (D-ENF22-BLE001)
        logger.warning("Batterie de l'étude rangée non synchronisée avant l'envoi de %s",
                       getattr(devis, "reference", "?"), exc_info=True)
        return conception_electrique_stockee(devis)


def _artefact_rejouable(devis):
    """L'étude rangée du devis, RECALCULÉE UNE FOIS si son format a vieilli.

    Rejeu ONE-SHOT, jamais un dégradé silencieux : un artefact d'un format
    antérieur (ou d'un MAJEUR de moteur périmé) est recalculé au premier rendu
    qui en a besoin, puis rangé — les rendus suivants relisent simplement. Sans
    ce rejeu, un devis d'avant L-1V perdrait son schéma jusqu'à sa prochaine
    modification de lignes. L'empreinte porte ``FORMAT_CONTRAT``, donc le calcul
    a réellement lieu (le raccourci d'idempotence ne se déclenche pas).

    Ne lève jamais : un rejeu impossible rend ``None`` et le schéma est
    simplement absent — jamais une planche mi-ancienne mi-nouvelle.
    """
    design = conception_electrique_stockee(devis)
    if design is None:
        return None
    if not artefact_a_rejouer(design):
        return design
    try:
        # L'empreinte porte le FORMAT (donc un artefact écrit par du code
        # antérieur ne concorde plus), mais un artefact devenu illisible pour
        # une AUTRE raison — MAJEUR périmé — garderait une empreinte valide et
        # le raccourci d'idempotence rendrait l'ancien contrat tel quel. On
        # invalide donc explicitement : « ceci n'est pas utilisable, recalcule ».
        devis.electrical_design_hash = None
        rejoue = build_electrical_design(devis)
    except Exception:  # noqa: BLE001 — journalisé, dégradation propre (D-ENF22-BLE001)
        logger.warning(
            "L-1V : rejeu de la conception électrique impossible sur %s",
            getattr(devis, "reference", "?"), exc_info=True)
        return None
    if artefact_a_rejouer(rejoue):
        # Le rejeu n'a rien produit de dessinable (fiche redevenue incomplète —
        # ``build_electrical_design`` rend alors un contrat de REFUS non
        # persisté). Dégradé propre : pas de schéma.
        return None
    return rejoue


def rendre_schema_du_devis(devis, *, standard=False):
    """PV81/PVSLD — le schéma unifilaire d'un devis, en SVG, ou ``None``.

    **UNE SEULE VÉRITÉ.** Le schéma a longtemps existé en deux exemplaires qui
    se contredisaient : la page web du client rendait celui du moteur
    ``core.electrique`` (organes réels, protections, repères), pendant que
    l'annexe du PDF dessinait une esquisse à cinq blocs fixes qui ignorait la
    conception — et affichait donc autre chose que la nomenclature imprimée
    juste dessous. Les deux appelants passent maintenant ICI.

    **L-1V (fondateur 24/08/2026) — LA CONCEPTION STOCKÉE EST LA SOURCE, PLUS
    SEULEMENT LE PORTAIL.** Jusqu'ici, l'artefact ne servait que de laissez-
    passer : sa présence autorisait le dessin, mais le dessin lui-même était
    RECALCULÉ depuis les lignes COURANTES du devis (``construire_entree`` +
    ``concevoir``). Deux surfaces de la même page lisaient donc deux vérités —
    la planche parlait des lignes d'aujourd'hui, la fiche technique de l'étude
    rangée hier — et rien ne pouvait le signaler. Le contrat porte désormais
    tout ce que le dessin réclame (``materiel``, repères de câble, estampille),
    et le SVG se reconstruit à partir de LUI
    (``objets_moteur_depuis_contrat``) : le schéma ne peut plus montrer un
    organe absent de l'étude, ni en taire un qu'elle porte.

    ``standard`` — niveau de partage « standard » : désignations, quantités et
    repères, jamais un calibre ni une section (L-NIV). La dégradation est faite
    par le moteur de rendu lui-même, plus par un filtre appliqué au SVG fini
    (qui laissait les calibres dans les sous-titres des blocs).

    Lecture PURE : aucun statut, aucune ligne, aucun prix (règle #4 ; le moteur
    ignore jusqu'à l'existence d'un montant). Jamais bloquant — une étude
    illisible rend ``None``, pas une erreur.

    TROIS PORTAILS, et un dessin ne sort que s'ils s'ouvrent tous les trois :
    l'étude existe (PV41), les fiches sont complètes (PVFCH), et la conception
    est CONFORME (DEV-202608-0016). Le troisième est le plus récent : 25
    panneaux Canadian Solar 710 Wc (Isc 18,59 A) posés par l'outil 3D sur un
    Deye 5 kW mono dont chaque entrée MPPT admet 17 A se dessinaient sans
    broncher — « MPPT 1 · 3 chaînes », soit trois fois la limite de l'entrée,
    sur un schéma d'aspect officiel destiné au gestionnaire de réseau. Un
    montage que la fiche constructeur n'autorise pas ne se DESSINE pas : le
    motif est journalisé et lisible sur l'étude (``conformite.bloquants``,
    ``motifs_non_conformite_du_devis``), le dessin, lui, n'existe pas.
    """
    design = _artefact_rejouable(devis)
    if design is None:
        return None
    # PVFCH (fondateur 20/08/2026) — un schéma unifilaire est une pièce
    # technique remise au gestionnaire de réseau : il ne se dessine JAMAIS avec
    # une tension maximale, une fenêtre MPPT ou un Isc inventés. Fiche
    # incomplète ⇒ pas de schéma, comme un devis sans calepinage. Ce portail
    # lit les fiches COURANTES : c'est un REFUS, jamais une source de dessin —
    # il peut faire disparaître la planche, jamais en changer un trait.
    if fiches_manquantes_du_devis(devis):
        return None
    from core.electrique.schema import rendre_schema

    # DEV-202608-0016 — CONFORMITÉ : le verdict lu est celui de L'ÉTUDE RANGÉE
    # (``motifs_non_conformite_du_devis`` lit la même source), plus celui d'un
    # calcul refait à la volée. Même omission que PVFCH (``None``, jamais une
    # erreur, jamais une esquisse de repli), mais le motif est JOURNALISÉ : un
    # schéma qui disparaît sans laisser de trace est indébuggable.
    bloquants = ((design.get("conformite") or {}).get("bloquants")
                 if isinstance(design.get("conformite"), dict) else None)
    if bloquants:
        logger.warning(
            "DEV-202608-0016 : schéma unifilaire NON rendu pour le devis %s — "
            "%s", getattr(devis, "pk", None),
            MOTIF_NON_CONFORME % bloquants[0])
        return None

    objets = objets_moteur_depuis_contrat(design)
    if objets is None:
        return None
    entree, resultat = objets
    entree = onduleurs_du_schema.entree_de_la_planche(entree, design)

    date_creation = getattr(devis, "date_creation", None)
    cartouche = {
        "client": getattr(getattr(devis, "client", None), "nom", "") or "",
        "reference": getattr(devis, "reference", "") or "",
        "date": date_creation.strftime("%d/%m/%Y") if date_creation else "",
    }
    from apps.ventes.domain.regles_calcul import schema_textes_entiers_ouvert
    return rendre_schema(entree, resultat, cartouche=cartouche, standard=standard,
                         textes_entiers=schema_textes_entiers_ouvert(devis))


def build_electrical_design(devis, *, overrides=None, persister=True):
    """PV41 — conçoit (ou re-conçoit) l'étude électrique d'un devis et la range.

    Retourne TOUJOURS le dict du contrat partagé
    ``contract_samples/conception_electrique.json``. Écrit ``electrical_design``
    et ``electrical_design_hash`` sur le devis — et RIEN d'autre : ni statut, ni
    ligne, ni prix (règle #4 ; le moteur ignore jusqu'à l'existence d'un
    montant). Deux appels aux mêmes entrées ⇒ même empreinte ⇒ aucune écriture
    au second (idempotence QJ17).
    """
    from core.electrique import concevoir
    from core.electrique.types import Conformite, ResultatElectrique

    entree, source, lie = construire_entree_et_source(devis, overrides)
    empreinte = empreinte_entree(devis, entree, source if lie else None)

    stockee = conception_electrique_stockee(devis)
    hash_range = getattr(devis, "electrical_design_hash", None)
    if stockee is not None and hash_range == empreinte:
        # Fondateur 02/12/2026 — l'empreinte ne voit de la batterie que sa
        # PRÉSENCE : un brouillon dont la batterie change (produit, quantité)
        # garde la même empreinte. Son ``materiel.batterie`` suit les lignes,
        # rien d'autre n'est recalculé ; un devis envoyé n'est jamais touché.
        if persister:
            return _synchroniser_batterie_rangee(devis, stockee, entree)
        return stockee
    # ACAL165 — AUCUNE étude d'un devis déjà ENVOYÉ n'est recalculée par la
    # seule arrivée de la source calepinage : si l'étude rangée correspond
    # aux entrées d'AVANT (forfaits, mêmes lignes), elle est rendue telle
    # quelle. La nouvelle source ne joue qu'au prochain calcul VOLONTAIRE
    # (surcharges POSTées, ou un geste qui change les lignes — « corrigé
    # après envoi »). Le PDF /proposal d'un envoyé ne change donc pas seul.
    if (stockee is not None and lie and overrides is None
            and getattr(devis, "statut", "brouillon") not in ("", "brouillon")
            and hash_range):
        avant = construire_entree_et_source(
            devis, None, avec_calepinage=False)[0]
        if empreinte_entree(devis, avant) == hash_range:
            return stockee

    # PVFCH (fondateur 20/08/2026) — FICHE INCOMPLÈTE : on rend le contrat
    # COMPLET EN FORME (toutes les clés, listes vides) mais VIDE DE NOMBRES, et
    # on DIT dans ``bloquants`` quel champ manque. L'écran affiche déjà cette
    # liste telle quelle (``ConceptionElectrique.jsx``) et rend « Aucune chaîne
    # calculée » : il dégrade sans rien inventer, sans une ligne de front.
    #
    # ON NE PERSISTE RIEN dans ce cas, et c'est le point important : un refus
    # n'est PAS une étude. ``Devis.electrical_design`` reste ``None``, donc
    # l'annexe technique du PDF (déclenchée par la seule EXISTENCE d'une étude)
    # ne sort pas, le schéma public reste absent, et le repli historique à cinq
    # blocs du builder n'est jamais réveillé pour couvrir un trou de fiche.
    # Sans cela, un devis sans fiche aurait imprimé une esquisse d'aspect
    # officiel au-dessus d'une nomenclature VIDE.
    motifs = motifs_fiche_incomplete(devis)
    if motifs:
        return projeter_contrat(entree, ResultatElectrique(
            conformite=Conformite(conforme=False, bloquants=tuple(motifs)),
            note=("Étude non calculée : une pièce technique ne se dessine pas "
                  "avec des valeurs supposées. Complétez la fiche technique "
                  "du matériel, puis relancez le calcul.",)),
            source_entree=source)

    design = projeter_contrat(entree, concevoir(entree),
                              source_entree=source)
    # ADEV58 — ``persister=False`` : calcul d'affichage pour un devis non
    # modifiable (accepté, remplacé) — rien n'est rangé sur le devis.
    if not persister:
        return design
    devis.electrical_design = design
    devis.electrical_design_hash = empreinte
    if devis.pk:
        devis.save(update_fields=["electrical_design",
                                  "electrical_design_hash"])
    return design


def conception_electrique_dessinable(devis):
    """ADEV133 — les trois portails du schéma (modules à répartir, fiches
    COMPLÈTES, conformité sans bloquant) : la garde de
    :func:`rafraichir_conception_electrique_devis`, partagée avec le moteur
    unique. Lecture seule ; peut lever (l'appelant avale)."""
    entree = construire_entree(devis)
    if not entree.groupes:
        return False
    if fiches_manquantes_du_devis(devis):
        return False
    from core.electrique import concevoir
    resultat = concevoir(entree)
    if resultat.conformite.bloquants:
        logger.info(
            "L-SLD : conception électrique NON rangée pour le devis %s — "
            "%s", getattr(devis, "reference", "?"),
            MOTIF_NON_CONFORME % resultat.conformite.bloquants[0])
        return False
    return True


def rafraichir_conception_electrique_devis(devis):
    """L-SLD (24/08/2026) — pose l'étude électrique À L'ENREGISTREMENT du devis.

    LE TROU QUE CECI BOUCHE. ``build_electrical_design`` n'avait qu'UN SEUL
    appelant en production : l'action ``conception-electrique`` du devis,
    c'est-à-dire l'OUVERTURE de l'onglet par un vendeur. Un devis créé par
    l'écran générateur (``POST /devis/atomic/``) et jamais ouvert dans cet
    onglet n'avait donc AUCUNE ``electrical_design`` — et comme la conception
    stockée est le PORTAIL unique du schéma unifilaire
    (``rendre_schema_du_devis``), la page client (même au niveau « confiance »)
    et l'annexe technique du PDF étaient muettes sur un devis pourtant complet.
    Même esprit et même place que ``services.rafraichir_etude_horaire_devis`` /
    ``rafraichir_dimensionnement_devis`` : le chemin d'enregistrement pose ce
    que les écrans lisent, au lieu d'attendre un geste humain.

    LES TROIS PORTAILS SONT CEUX DU SCHÉMA, mot pour mot — on ne range une
    étude automatiquement que si elle est DESSINABLE : des modules à répartir
    (``entree.groupes``), des fiches techniques COMPLÈTES (PVFCH), et une
    conformité SANS bloquant (DEV-202608-0016). Sinon on ne persiste RIEN et
    ``Devis.electrical_design`` reste ``None`` — dégradé propre, jamais une
    étude vide : l'annexe technique du PDF se déclenche sur la seule EXISTENCE
    d'une conception (``quote_engine/builder``), et un devis de pompage, un
    devis à micro-onduleurs non modélisés ou une fiche muette imprimeraient
    sinon une annexe sans nomenclature. Le vendeur, lui, garde le diagnostic
    complet : l'onglet ``conception-electrique`` calcule toujours à la demande
    et DIT ce qui manque.

    Zéro chiffre inventé : tout vient des lignes du devis et des deux fiches
    (le moteur ``core.electrique`` est pur et ignore jusqu'à l'existence d'un
    montant). Ne lève JAMAIS, ne touche ni statut, ni ligne, ni prix
    (règle #4) — un devis correctement enregistré n'est jamais annulé par une
    étude. Rend le contrat rangé, ou ``None``.
    """
    try:
        rangee = (build_electrical_design(devis)
                  if conception_electrique_dessinable(devis) else None)
    except Exception:  # noqa: BLE001 — une étude ratée n'empêche jamais un (D-ENF22-BLE001)
        # enregistrement de devis/lignes (même contrat que les rafraîchisseurs
        # de ``services.py``).
        logger.warning(
            "rafraichir_conception_electrique_devis indisponible sur %s",
            getattr(devis, "reference", "?"), exc_info=True)
        rangee = None
    from apps.ventes.conceptions_options import suivre_conceptions_figees
    suivre_conceptions_figees(devis)
    return rangee


# ── LOT 6 (SCHEL-B3) — LE SCHÉMA ÉLECTRIQUE DU DEVIS, UN DOCUMENT PAR OPTION ──
#
# Contrat : ``contract_samples/schema_electrique.json`` ; règle de source :
# D-ACAL-131 (à confirmer). L'option RANGÉE (``electrical_design``) est lue
# telle quelle ; l'AUTRE option d'un devis à deux options est conçue À LA
# LECTURE (``build_electrical_design(persister=False)`` sous variante imposée,
# précédent ADEV58) — jamais écrite, aucune empreinte touchée, aucun statut.

#: La phrase servie (fiche ERP seulement, jamais à la page client — D1) quand le
#: côté réseau d'une option n'est pas dimensionné ; ``%s`` NOMME la cause réelle.
MOTIF_OPTION_SANS_ETUDE = "Le côté réseau de cette option n'est pas encore dimensionné : %s."
#: Les causes nommées (``_motif_sans_etude``).
CAUSE_FICHE_INCOMPLETE = "la fiche technique du matériel est incomplète (%s)"
CAUSE_ETUDE_BLOQUEE = "l'étude électrique est bloquée (%s)"
CAUSE_AUCUNE_ETUDE = "aucune étude électrique n'a pu être faite pour elle"

#: D'où vient le document d'une option (jamais servi : il décide ce que la page
#: client reçoit, D1) : l'étude RANGÉE, une étude calculée à la LECTURE, ou les
#: seules lignes.
_ORIGINE_RANGEE = "rangee"
_ORIGINE_LECTURE = "lecture"
_ORIGINE_LIGNES = "lignes"


def _cle_option(variante):
    from core.electrique.schema_electrique import OPTION_AVEC, OPTION_SANS
    return OPTION_AVEC if variante == "avec" else OPTION_SANS


def _lignes_de_l_option(devis, variante):
    """Les lignes de l'option par LA règle des paniers (variante, puis rôle
    stocké, puis mots-clés — ADVS5, ``utils.options.filter_lines_for_option``) :
    celle de l'argent, du PDF et de la page."""
    from apps.ventes.utils.options import filter_lines_for_option
    return filter_lines_for_option(_lignes_du_devis(devis), _cle_option(variante), devis=devis)


def _est_unite_de_batterie(ligne):
    """Une UNITÉ de batterie : le rôle stocké, sinon un produit dont la fiche
    publie une capacité — jamais le mot « batterie » d'un texte (« Câble
    batterie ×2 » n'est pas deux unités)."""
    role = getattr(ligne, "role_devis", None)
    if role:
        return role == "batterie"
    produit = getattr(ligne, "produit", None)
    return produit is not None and _flottant(
        _specs_produit(produit).get("kwh_nominal"), 0.0) > 0


def _quantites_de_l_option(lignes):
    """``(unités de batterie, onduleurs)`` lues sur les lignes de l'option —
    ``None`` quand aucune ligne ne les porte (jamais un 1 supposé)."""
    unites = sum(_quantite_ligne(li) for li in lignes if _est_unite_de_batterie(li))
    onduleurs = sum(_quantite_ligne(li) for li in lignes if onduleurs_du_schema.est_onduleur(li))
    return (int(round(unites)) or None), (int(round(onduleurs)) or None)


def _variantes_du_schema(devis):
    """``((variante, imposee), …)`` : une option par panier qui porte un
    onduleur ; l'étude rangée va à l'option que ``_option_choisie`` retient (à
    défaut, l'unique option), l'autre est IMPOSÉE. Pompage : aucune."""
    dessinables = [v for v in ("sans", "avec")
                   if any(onduleurs_du_schema.est_onduleur(li)
                          for li in _lignes_de_l_option(devis, v))]
    if not dessinables:
        return ()
    choisie = _option_choisie(devis)[1]
    rangee = choisie if choisie in dessinables else dessinables[-1]
    return tuple((v, v != rangee) for v in dessinables)


def _etude_dessinable(devis, design):
    """L'étude de l'option, prête à dessiner (mêmes portails que la planche :
    format courant, fiches complètes, aucun bloquant), ou ``None``."""
    if not isinstance(design, dict) or not design or artefact_a_rejouer(design):
        return None
    if fiches_manquantes_du_devis(devis):
        return None
    if ((design.get("conformite") or {}).get("bloquants")
            if isinstance(design.get("conformite"), dict) else None):
        return None
    return design


def _etude_a_la_lecture(devis):
    """L'étude de l'option sous la variante en cours, CALCULÉE sans le raccourci
    d'empreinte (qui rendrait une étude rangée périmée) et SANS écriture."""
    from core.electrique import concevoir

    if motifs_fiche_incomplete(devis):
        return None
    entree, source, _lie = construire_entree_et_source(devis)
    if not entree.groupes:
        return None
    return projeter_contrat(entree, concevoir(entree), source_entree=source)


def _motif_sans_etude(devis, design):
    """La phrase du côté réseau non dimensionné, qui NOMME la cause réelle."""
    motifs = motifs_fiche_incomplete(devis)
    bloquants = ((design or {}).get("conformite") or {}).get("bloquants") \
        if isinstance(design, dict) else None
    if motifs:
        cause = CAUSE_FICHE_INCOMPLETE % motifs[0]
    elif bloquants:
        cause = CAUSE_ETUDE_BLOQUEE % bloquants[0]
    else:
        cause = CAUSE_AUCUNE_ETUDE
    return MOTIF_OPTION_SANS_ETUDE % cause


def _document_des_lignes(devis, cle, unites, nombre, standard, motif):
    """L'option sans étude dessinable : le champ SANS découpage (fiche ERP)."""
    from apps.ventes.domain.dimensionnement_devis import comptes_panneaux_valides
    from core.electrique.schema_electrique import document_sans_repartition

    comptes = comptes_panneaux_valides(devis, "avec" if cle.startswith("avec") else "sans")
    module = spec_module_du_devis(devis)
    onduleur = spec_onduleur_du_devis(devis)[0]
    _presente, designation, kwh, tension = _batterie_du_devis(devis)
    return document_sans_repartition(
        option=cle, nb_panneaux=next(iter(comptes)) if comptes else None,
        module_designation=module.designation, puissance_wc=module.pmax_wc,
        onduleurs=[{"designation": onduleur.designation, "puissance_kw": onduleur.ac_kw,
                    "nombre": nombre, "nb_entrees": onduleur.n_mppt}],
        batterie=({"designation": designation, "unites": unites,
                   "capacite_kwh": kwh, "tension_v": tension} if unites else None),
        motif=motif, standard=standard)


def _document_de_l_option(devis, variante, imposee, standard):
    """``(document, origine)`` d'UNE option, calculé sous SA variante — rien
    n'est rangé. Étude rangée lisible ⇒ ``rangee`` ; sinon calculée à la
    lecture ⇒ ``lecture`` ; sinon le champ des lignes ⇒ ``lignes``."""
    from core.electrique.schema_electrique import (
        SOURCE_CONCEPTION_DEVIS, document_schema_electrique)

    cle = _cle_option(variante)
    unites, nombre = _quantites_de_l_option(_lignes_de_l_option(devis, variante))
    if nombre is None:
        return None, None            # aucun onduleur (pompage) : aucun schéma
    from apps.ventes.conceptions_options import _conceptions_figees
    with _variante_imposee(variante if imposee else None):
        # D-ACAL-158 — l'option imposée lit SA conception rangée à l'envoi.
        calculee = (_conceptions_figees(devis).get(cle, {}).get("design") if imposee
                    else conception_electrique_stockee(devis))
        design, origine = _etude_dessinable(devis, calculee), _ORIGINE_RANGEE
        if design is None:
            calculee = _etude_a_la_lecture(devis)
            design, origine = _etude_dessinable(devis, calculee), _ORIGINE_LECTURE
        objets = objets_moteur_depuis_contrat(design) if design else None
        if objets is None:
            return (_document_des_lignes(devis, cle, unites, nombre, standard,
                                         _motif_sans_etude(devis, calculee)), _ORIGINE_LIGNES)
    entree, resultat = objets
    return onduleurs_du_schema.dessiner_les_departs(document_schema_electrique(
        entree, resultat, option=cle, source=SOURCE_CONCEPTION_DEVIS,
        chaines=chaines_schema_ci.chaines_par_onduleur(entree, resultat),
        standard=standard, unites_batterie=unites, nombre_onduleurs=nombre,
        **_options_de_dessin(devis)), design, standard), origine


#: Fondateur 02/12/2026 — le titre du bloc réseau du schéma électrique d'un
#: devis ouvert (:func:`_options_de_dessin`) ; seul un devis envoyé avant la
#: coupure et signé électroniquement avant son retrait (D-ACAL-194) garde
#: « Compteur ONEE » (``core/electrique/schema.py::blocs_du_schema``).
TITRE_COMPTEUR_RESEAU = "Compteur SRM"


def _options_de_dessin(devis):
    """Fondateur 02/12/2026 — les options de DESSIN du schéma électrique d'un
    devis : l'ATS (options avec batterie) et « Compteur SRM » pour un devis
    OUVERT (``regles_calcul.schema_ats_srm_ouvert`` : tout devis, envoyé
    compris — D-ACAL-194) ; ``{}`` sinon — le document d'un devis envoyé avant
    la coupure ET signé électroniquement avant son retrait, octet pour octet.
    Page client, annexe PDF et fiche ERP passent
    toutes par :func:`_document_de_l_option`, donc par ici."""
    from apps.ventes.domain.regles_calcul import schema_ats_srm_ouvert
    if not schema_ats_srm_ouvert(devis):
        return {}
    return {"avec_ats": True, "titre_reseau": TITRE_COMPTEUR_RESEAU}


def _chaines_du_calepinage(devis, documents):
    """D-ACAL-131 + D2 — les chaînes RÉELLES du calepinage lié remplacent celles
    de l'étude quand la conception du devis EST celle du calepinage (empreintes
    ``layout_hash`` égales), que l'option a son compte de panneaux (à égalité,
    l'option retenue) ET le même onduleur (désignation, kW, entrées, nombre).
    Jamais un document « lignes » : il n'a pas de chaînes à remplacer."""
    from apps.calepinage.selectors import (
        calepinage_du_devis, schema_electrique_du_calepinage)
    from apps.ventes.domain.dimensionnement_devis import comptes_panneaux_valides
    from apps.ventes.selectors_calepinage import _conception_a_jour
    from core.electrique.schema_electrique import SOURCE_CALEPINAGE, SOURCE_LIGNES_DEVIS

    calepinage = calepinage_du_devis(getattr(devis, "pk", None),
                                     getattr(devis, "company", None))
    if calepinage is None or _conception_a_jour(devis, calepinage) is not True:
        return
    plan = schema_electrique_du_calepinage(calepinage)
    if not plan or not plan.get("chaines"):
        return
    nombre = (plan.get("panneaux") or {}).get("nombre")
    candidates = [_cle_option(v) for v in ("sans", "avec")
                  if (documents.get(_cle_option(v)) or {}).get("source") not in (None, SOURCE_LIGNES_DEVIS)
                  and comptes_panneaux_valides(devis, v) == {nombre}
                  and onduleurs_du_schema.meme_parc(documents[_cle_option(v)], plan)]
    if not candidates:
        return
    choisie = _cle_option(_option_choisie(devis)[1])
    cle = choisie if choisie in candidates else candidates[0]
    documents[cle].update(chaines=plan["chaines"], chaines_reparties=True,
                          source=SOURCE_CALEPINAGE)


#: Ce qu'une lecture du calepinage peut lever sans que le schéma tombe : une
#: donnée absente ou mal formée (la conception du devis fait alors foi).
_LECTURE_CALEPINAGE_RATEE = (AttributeError, KeyError, LookupError, TypeError, ValueError)


def _documents_du_devis(devis, standard, avec_calepinage):
    """``(documents, origines)`` par clé d'option — voir ``schema_electrique_du_devis``."""
    from core.electrique.schema_electrique import OPTIONS

    documents = {cle: None for cle in OPTIONS}
    origines = {}
    for variante, imposee in _variantes_du_schema(devis):
        try:
            documents[_cle_option(variante)], origines[_cle_option(variante)] = \
                _document_de_l_option(devis, variante, imposee, bool(standard))
        except Exception:  # noqa: BLE001 — journalisé, l'option est omise (D-ENF22-BLE001)
            logger.warning("SCHEL-B3 : schéma électrique « %s » indisponible pour %s",
                           variante, getattr(devis, "reference", "?"), exc_info=True)
    if avec_calepinage:
        try:
            _chaines_du_calepinage(devis, documents)
        except _LECTURE_CALEPINAGE_RATEE:
            logger.warning("SCHEL-B3 : chaînes du calepinage illisibles pour %s",
                           getattr(devis, "reference", "?"), exc_info=True)
    return documents, origines


#: Revue D-ACAL-158 (4) — la phrase dite au VENDEUR (fiche ERP seulement) pour
#: une option dessinée à l'écran mais qui n'a pas de conception rangée : la
#: page du client ne la montre pas (D-ACAL-140).
AVIS_OPTION_NON_RANGEE = ("Le client ne voit pas le schéma de cette option : aucune "
                          "conception électrique n'est rangée pour elle.")
#: Revue 2 (point 3) — une conception EST rangée pour l'option, mais elle ne
#: passe plus les portails du dessin (``_etude_dessinable``) ; ``%s`` NOMME la cause.
AVIS_CONCEPTION_NON_DESSINABLE = ("Le client ne voit pas le schéma de cette option : la "
                                  "conception électrique rangée pour elle ne peut plus être "
                                  "dessinée (%s).")
CAUSE_FICHE_MODIFIEE = "une fiche technique du matériel a changé depuis et n'est plus complète"
CAUSE_FORMAT_ANCIEN = "elle a été calculée par une version antérieure du moteur"
CAUSE_ETUDE_BLOQUANTE = "elle porte un blocage de conformité"


def _avis_client(devis, documents, origines):
    """``{clé: phrase | None}`` — l'option dessinée à l'écran que la page du client
    ne reçoit pas (devis sorti du brouillon, origine autre que « rangée ») : sans
    conception rangée :data:`AVIS_OPTION_NON_RANGEE`, sinon
    :data:`AVIS_CONCEPTION_NON_DESSINABLE` avec la cause lue sous SA variante."""
    from apps.ventes.conceptions_options import _conceptions_figees
    avis = {cle: None for cle in documents}
    if getattr(devis, "statut", None) in (None, "", "brouillon"):
        return avis
    for variante, imposee in _variantes_du_schema(devis):
        cle = _cle_option(variante)
        if not documents.get(cle) or origines.get(cle) == _ORIGINE_RANGEE:
            continue
        rangee = ((_conceptions_figees(devis).get(cle) or {}).get("design") if imposee
                  else conception_electrique_stockee(devis))
        if not rangee:
            avis[cle] = AVIS_OPTION_NON_RANGEE
            continue
        with _variante_imposee(variante if imposee else None):
            cause = (CAUSE_FORMAT_ANCIEN if artefact_a_rejouer(rangee)
                     else CAUSE_FICHE_MODIFIEE if fiches_manquantes_du_devis(devis)
                     else CAUSE_ETUDE_BLOQUANTE)
        avis[cle] = AVIS_CONCEPTION_NON_DESSINABLE % cause
    return avis


def schema_electrique_du_devis(devis, *, standard=False, avec_calepinage=True):
    """SCHEL-B3 — ``{options: {sans_batterie, avec_batterie}, avis_client}`` :
    un document « schéma électrique » par option du devis (``None`` pour une
    option qu'il n'a pas), pour la fiche ERP. ``avis_client`` (D-ACAL-158) :
    par option, la phrase dite au vendeur quand un devis sorti du brouillon
    dessine une option que la page du client ne reçoit pas (``_avis_client``),
    sinon ``None``. Lecture PURE : aucune écriture, aucun statut, aucun montant ;
    une option illisible vaut ``None``."""
    documents, origines = _documents_du_devis(devis, standard, avec_calepinage)
    return {"options": documents, "avis_client": _avis_client(devis, documents, origines)}


def _rendre_schema_de_l_annexe(devis, document, langue, largeur_px, hauteur_max_px):
    """Fondateur 02/12/2026 — le dessin de l'annexe PV46 : le schéma EN BLOCS
    du calepinage (``core/electrique/schema_blocs_svg``) pour un devis OUVERT
    (``regles_calcul.schema_ats_srm_ouvert`` : tout devis, envoyé compris —
    D-ACAL-194) ; l'ancien dessin, octet pour octet, pour un devis envoyé avant
    la coupure ET signé électroniquement avant son retrait (``hauteur_max_px``
    ne le touche pas)."""
    from apps.ventes.domain.regles_calcul import schema_ats_srm_ouvert
    if schema_ats_srm_ouvert(devis):
        from core.electrique.schema_blocs_svg import rendre_schema_blocs_svg
        return rendre_schema_blocs_svg(document, langue, largeur_px, hauteur_max_px)
    from core.electrique.schema_electrique import rendre_schema_electrique_svg
    return rendre_schema_electrique_svg(document, langue, largeur_px)


def rendre_schema_electrique_du_devis(devis, **dessin):
    """Le SVG seul de :func:`annexe_du_devis`, ``""`` sans schéma dessinable."""
    return annexe_du_devis(devis, **dessin)["sld_svg"]


def annexe_du_devis(devis, *, langue="fr", largeur_px=None, hauteur_max_px=None):
    """``{electrical_design, sld_svg}`` de l'annexe d'une page.

    SCHEL-B4 — le SVG du schéma électrique de l'option RANGÉE (celle que
    l'annexe PV46 dessine aujourd'hui), ou ``""``, et la conception rangée avec un bordereau
    aux organes de CE dessin (``bordereau_du_dessin``). Comme la planche d'hier
    (PVFCH-ANNEXE), une option sans étude dessinable n'imprime AUCUN schéma —
    jamais le champ sans découpage sur une pièce technique. Lecture pure.
    Dessin : :func:`_rendre_schema_de_l_annexe` (``hauteur_max_px`` : la
    hauteur au plus du dessin en blocs d'un devis ouvert)."""
    from core.electrique.schema_electrique import OPTIONS, SOURCE_LIGNES_DEVIS

    from apps.ventes.quote_engine.annexe_options import bordereau_du_dessin

    design = getattr(devis, "electrical_design", None)
    variante = next((v for v, imposee in _variantes_du_schema(devis) if not imposee), None)
    if variante is None:
        return {"electrical_design": design, "sld_svg": ""}
    documents = {cle: None for cle in OPTIONS}
    documents[_cle_option(variante)] = _document_de_l_option(devis, variante, False, False)[0]
    doc = documents[_cle_option(variante)]
    if not doc or doc.get("source") == SOURCE_LIGNES_DEVIS:
        return {"electrical_design": design, "sld_svg": ""}  # testé AVANT toute fusion du calepinage
    try:
        _chaines_du_calepinage(devis, documents)
    except _LECTURE_CALEPINAGE_RATEE:
        logger.warning("SCHEL-B4 : chaînes du calepinage illisibles pour %s",
                       getattr(devis, "reference", "?"), exc_info=True)
    doc = documents[_cle_option(variante)]
    return {"electrical_design": bordereau_du_dessin(design, doc),
            "sld_svg": _rendre_schema_de_l_annexe(devis, doc, langue, largeur_px, hauteur_max_px)}


def annexes_par_option(devis, *, langue="fr", largeur_px=None, hauteur_max_px=None):
    """D-ACAL-166 — l'annexe PV46 d'un devis à deux options : une page par
    option, ``[{option, electrical_design, sld_svg}]`` dans l'ordre des options
    (sans, puis avec), SEULEMENT quand le devis porte l'entrée rangée à l'envoi
    (D-ACAL-158) et que les DEUX options ont une conception RANGÉE dessinable
    (D-ACAL-140 : jamais un calcul à la lecture). Sinon ``[]`` : l'annexe reste
    celle d'aujourd'hui, octet pour octet. Chaînes du calepinage par option
    (D-ACAL-141). Lecture pure, ne lève pas sur une donnée absente. Dessin :
    :func:`_rendre_schema_de_l_annexe`."""
    from core.electrique.schema_electrique import OPTIONS, SOURCE_LIGNES_DEVIS

    from apps.ventes.quote_engine.annexe_options import bordereau_du_dessin

    from apps.ventes.conceptions_options import _conceptions_figees
    figees = _conceptions_figees(devis)
    if not figees:
        return []
    documents, origines = _documents_du_devis(devis, False, avec_calepinage=True)
    designs = {_cle_option(v): (figees.get(_cle_option(v), {}).get("design") if imposee
                                else conception_electrique_stockee(devis))
               for v, imposee in _variantes_du_schema(devis)}
    rangees = [cle for cle in OPTIONS if (documents.get(cle) or {}).get("source") not in (None, SOURCE_LIGNES_DEVIS)
               and origines.get(cle) == _ORIGINE_RANGEE and designs.get(cle)]
    if len(rangees) < 2:
        return []
    return [{"option": cle, "electrical_design": bordereau_du_dessin(designs[cle], documents[cle]),
             "sld_svg": _rendre_schema_de_l_annexe(devis, documents[cle], langue, largeur_px,
                                                   hauteur_max_px)}
            for cle in rangees]


def schema_electrique_public(devis, *, standard, option_totals):
    """SCHEL-B3 + D1 — l'enveloppe de la page client. Une option n'y porte un
    document que s'il vient de l'étude RANGÉE, côté réseau calculé, et que la
    page la PUBLIE (``option_totals`` non nul) ; rien de conçu à la lecture, rien
    des seules lignes, rien « à calculer », aucun motif. Le calepinage n'est pas
    relu (D3 : aucune conception par affichage de page). ``None`` quand aucune
    option n'a de document (la clé est alors absente de la charge)."""
    from core.electrique.schema_electrique import ETAT_CALCULE, SOURCE_LIGNES_DEVIS

    documents, origines = _documents_du_devis(devis, standard, avec_calepinage=False)
    publiees = {}
    for cle, doc in documents.items():
        sur = bool(doc and origines.get(cle) == _ORIGINE_RANGEE
                   and doc.get("source") != SOURCE_LIGNES_DEVIS
                   and (doc.get("cote_reseau") or {}).get("etat") == ETAT_CALCULE
                   and (option_totals or {}).get(cle))
        publiees[cle] = dict(doc, cote_reseau={"etat": ETAT_CALCULE, "motif": None}) if sur else None
    return {"options": publiees} if any(publiees.values()) else None
