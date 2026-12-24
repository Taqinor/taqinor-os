# -*- coding: utf-8 -*-
"""PV37 — la NOMENCLATURE, re-alimentée par les calculs (jamais par des défauts).

La forme de sortie reprend celle de ``apps/ventes/solar_design.py::generate_boq``
— ``{items: [{categorie, designation, quantite, unite, spec}], summary, warnings}``
— pour qu'un adaptateur applicatif puisse la consommer sans se réécrire. Ce qui
change est la SOURCE des nombres : l'ancien bordereau annonçait « parafoudre DC
Type 2 » et « sectionneur-fusible DC par chaîne » sans avoir vérifié qu'ils
étaient exigés, et un « câble solaire DC 6 mm² » écrit en dur dans la
désignation. Ici, chaque ligne descend d'un organe RETENU par une règle (PV35)
ou d'un câble DIMENSIONNÉ (PV36) : si la liaison DC fait 8 m, il n'y a pas de
parafoudre dans le bordereau, et si le calcul demande du 10 mm², la ligne dit
10 mm².

QUANTITÉS et SPÉCIFICATIONS uniquement : **jamais un prix**. Le chiffrage reste
l'affaire du devis, hors du noyau.
"""

import math
from dataclasses import dataclass
from typing import Tuple

from core.electrique.protections import MENTION_A_CONFIRMER_VISITE
from core.electrique.types import LigneNomenclature, fr, fr_a

__all__ = [
    "CATEGORIE_PAR_REPERE", "MOTIF_STRUCTURE_NON_SOURCEE",
    "CATEGORIE_PAR_COTE", "REPERE_PAR_COTE", "LIBELLE_PAR_COTE",
    "ResultatNomenclature", "nomenclature", "nomenclature_dict",
    "SPEC_LONGUEUR_NON_CALCULEE", "MENTION_TRONCONS_A_MESURER",
    "MENTION_CHUTE_NON_CALCULEE", "A_MESURER_A_LA_VISITE", "metre_imprime",
]

#: La quantité IMPRIMÉE d'un métré dont la longueur n'est pas connue.
A_MESURER_A_LA_VISITE = "à mesurer à la visite"


def metre_imprime(longueur_m, nb_conducteurs=1):
    """D107-1 — le métré d'un câble tel que TOUT document l'imprime.

    La seule décision « longueur connue ou non » du schéma, du bordereau et du
    tableur : « 60,8 m », ou :data:`A_MESURER_A_LA_VISITE`, jamais « 0,0 m ».
    """
    total_m = (longueur_m or 0) * (nb_conducteurs or 1)
    if round(total_m, 1) <= 0:
        return A_MESURER_A_LA_VISITE
    return "%s m" % fr(total_m, 1)


#: Ce que dit la spécification d'un câble dont aucune longueur n'est connue.
SPEC_LONGUEUR_NON_CALCULEE = "longueur non calculée"

#: P102-10 — le coffret DC que le schéma dessine sans qu'aucun soit posé : une
#: ligne sans quantité, jamais un organe absent du bordereau du même dossier.
SPEC_COFFRET_DC_A_CONFIRMER = (
    "%s — aucun coffret DC retenu dans le plan du schéma électrique"
    % MENTION_A_CONFIRMER_VISITE)

#: P95-13 — la chute d'un câble sans longueur : jamais « 0,00 % ».
MENTION_CHUTE_NON_CALCULEE = (
    "chute de tension non calculée : liaison non tracée")

#: Ce que dit la spécification d'un métré PARTIEL, précédé du nombre.
MENTION_TRONCONS_A_MESURER = "tronçon(s) à mesurer à la visite"

# ═══════════════════════════════════════════════════════════════════════════
# CALX246 — RATTACHER CHAQUE LIGNE À UNE RÉFÉRENCE DU CATALOGUE
# ═══════════════════════════════════════════════════════════════════════════
#
# Le bordereau sortait des désignations EN CLAIR (« Coffret de chaînes DC
# (string box) », « Rail de fixation aluminium ») sans aucun identifiant
# produit : personne ne pouvait commander depuis cette liste, et
# ``apps.stock.selectors.specs_for_produit`` — déjà employé par le module
# électrique — ne servait jamais à rattacher une ligne à un article.
#
# LE NOYAU NE CONNAÎT AUCUN CATALOGUE. Il reçoit une table ``references``
# DÉJÀ RÉSOLUE par l'applicatif (qui seul peut lire le stock, borné société)
# et se contente de poser l'identifiant sur la bonne ligne. La CLEF de
# rattachement est le REPÈRE de l'organe ou du câble (« QAC1 », « W1 ») quand
# il en a un, et sa CATÉGORIE sinon (« Structure », « Coffret ») : le repère
# est plus précis, il passe donc en premier.
#
# SANS CORRESPONDANCE, LES DEUX CHAMPS VALENT ``None`` et la ligne est publiée
# exactement comme avant — jamais un article deviné (D-CALX 7).


def _reference_de_ligne(references, repere, categorie):
    """``(produit_id, reference)`` — le REPÈRE prime sur la CATÉGORIE."""
    if not references:
        return (None, None)
    for clef in (repere, categorie):
        if not clef:
            continue
        entree = references.get(clef)
        if isinstance(entree, dict):
            return (entree.get("produit_id"), entree.get("reference"))
    return (None, None)


#: CALX247 — le motif publié quand AUCUNE règle de bordereau de structure
#: n'a été saisie par la société (décision fondateur 21/09/2026, registre
#: ``services/parametres_cles.py::CLES_ELECTRIQUE_SOCIETE`` — clé
#: ``regle_bom_structure``) : les trois lignes de fixation sont OMISES plutôt
#: que devinées par un ratio écrit en dur.
MOTIF_STRUCTURE_NON_SOURCEE = (
    "quantités de fixation non sourcées : renseignez la règle de bordereau "
    "de votre système de pose")

# ═══════════════════════════════════════════════════════════════════════════
# CALX227 — LE MÉTRÉ DE CÂBLE, TRONÇON PAR TRONÇON ET SECTION PAR SECTION
# ═══════════════════════════════════════════════════════════════════════════
#
# Une ligne par repère (``W1``, ``W2``) ne dit pas au magasinier quoi couper :
# un dossier à dix tronçons de trois sections sortait DEUX lignes. Quand
# l'applicatif fournit le métré de ``apps/calepinage/services/troncons.py::
# metre_de_cable`` (une entrée par couple côté/section), ce sont CES lignes
# qui sont publiées ; sans lui, la sortie est celle d'aujourd'hui, champ pour
# champ.

#: Par CÔTÉ : la catégorie de bordereau (les MÊMES intitulés que les lignes
#: de câblage historiques), le repère sous lequel la ligne se rattache à une
#: référence d'article (CALX246 — celui du câble dimensionné de ce côté), et
#: le libellé de repli quand aucun câble dimensionné ne donne sa désignation
#: (descriptif, jamais une marque ni une référence inventée).
#:
#: Des TUPLES, jamais des dicts : une globale mutable de module se
#: reconfigure par mutation, ce que la garde de pureté du noyau refuse
#: (``core/tests/test_electrique_purete.py``).
CATEGORIE_PAR_COTE = (
    ("dc", "Câblage DC"),
    ("ac", "Câblage AC"),
    ("terre", "Mise à la terre"),
)
REPERE_PAR_COTE = (("dc", "W1"), ("ac", "W2"), ("terre", "T1"))
LIBELLE_PAR_COTE = (
    ("dc", "Câble solaire DC"),
    ("ac", "Câble AC"),
    ("terre", "Câble de terre cuivre nu"),
)


def _par_cote(table, cote, defaut):
    """La valeur de ``table`` pour ce côté — ``defaut`` si le côté est muet."""
    for clef, valeur in table:
        if clef == cote:
            return valeur
    return defaut


#: Catégorie de bordereau par préfixe de repère — mêmes intitulés que le
#: bordereau historique, pour qu'un consommateur existant s'y retrouve.
CATEGORIE_PAR_REPERE = (
    ("F", "Protection DC"),
    ("QDC", "Protection DC"),
    ("PDC", "Protection DC"),
    ("QBAT", "Protection batterie"),
    ("QAC", "Protection AC"),
    ("PAC", "Protection AC"),
    ("DDR", "Protection AC"),
    ("ARM", "Coffret AC/DC"),
    ("T", "Mise à la terre"),
)


@dataclass(frozen=True)
class ResultatNomenclature:
    lignes: Tuple[LigneNomenclature, ...] = ()
    alertes: Tuple[str, ...] = ()


def _categorie(repere):
    """Catégorie d'un repère — le préfixe le plus LONG gagne (QDC avant Q)."""
    meilleur = ""
    categorie = "Protection"
    for prefixe, valeur in CATEGORIE_PAR_REPERE:
        if repere.startswith(prefixe) and len(prefixe) > len(meilleur):
            meilleur, categorie = prefixe, valeur
    return categorie


def _lignes_structure(nb_modules, regle_bom_structure, references=None):
    """CALX247 — 0 ou 3 lignes de fixation, SOURCÉES, jamais devinées.

    ``regle_bom_structure`` est le réglage société ``{rails_par_module,
    pinces_par_module, pinces_supplement, crochets_par_module,
    crochets_minimum, source}`` (registre ``CLES_ELECTRIQUE_SOCIETE``, clé
    ``regle_bom_structure``) : AUCUN de ces cinq nombres n'est écrit ici, ils
    sont LUS sur la règle saisie — seule ``source`` (le texte de provenance)
    conditionne la publication : sans elle, aucune quantité n'est publiée,
    même si des nombres sont par ailleurs présents dans l'objet.

    Rend ``(lignes, motif)`` — ``lignes`` vide et ``motif`` non vide quand la
    règle manque ou qu'un champ n'est pas lisible.
    """
    if not isinstance(regle_bom_structure, dict):
        return (), MOTIF_STRUCTURE_NON_SOURCEE
    source = (regle_bom_structure.get("source") or "").strip()
    if not source:
        return (), MOTIF_STRUCTURE_NON_SOURCEE
    champs = ("rails_par_module", "pinces_par_module", "pinces_supplement",
              "crochets_par_module", "crochets_minimum")
    valeurs = {}
    for champ in champs:
        try:
            valeurs[champ] = float(regle_bom_structure.get(champ))
        except (TypeError, ValueError):
            return (), (
                "quantités de fixation non sourcées : le champ « %s » de la "
                "règle de bordereau de votre système de pose n'est pas un "
                "nombre" % champ)
    rails = nb_modules * valeurs["rails_par_module"]
    pinces = nb_modules * valeurs["pinces_par_module"] + valeurs["pinces_supplement"]
    crochets = max(valeurs["crochets_minimum"],
                   math.ceil(nb_modules * valeurs["crochets_par_module"]))
    # CALX246 — les trois lignes de fixation n'ont pas de repère d'organe :
    # elles se rattachent par leur CATÉGORIE (« Structure »).
    produit_id, reference = _reference_de_ligne(references, "", "Structure")
    return (
        LigneNomenclature(
            categorie="Structure", designation="Rail de fixation aluminium",
            quantite=rails, unite="u",
            spec="rail anodisé, longueur ajustée au module ; règle de "
                 "bordereau société : %s" % source,
            produit_id=produit_id, reference=reference),
        LigneNomenclature(
            categorie="Structure",
            designation="Pince de fixation (milieu + extrémité)",
            quantite=pinces, unite="u",
            spec="inox A2, milieu et extrémité ; règle de bordereau "
                 "société : %s" % source,
            produit_id=produit_id, reference=reference),
        LigneNomenclature(
            categorie="Structure",
            designation="Crochet / patte de fixation toiture",
            quantite=crochets, unite="u",
            spec="selon couverture (tuile / bac acier) ; règle de "
                 "bordereau société : %s" % source,
            produit_id=produit_id, reference=reference),
    ), ""


def _cable_du_cote(cables, cote):
    """Le câble DIMENSIONNÉ de ce côté (celui que le schéma imprime), ou ``None``."""
    for cable in cables or ():
        repere = str(cable.repere or "")
        cote_du_cable = "dc" if repere == "W1" else (
            "ac" if repere.startswith("W2") else "")
        if cote_du_cable == cote:
            return cable
    return None


def _designation_de_cote(cables, cote):
    """La désignation du câble DIMENSIONNÉ de ce côté, ou un libellé neutre.

    Elle est REPRISE du câble que ``dimensionner_cables`` vient de retenir —
    jamais réécrite : une seconde désignation du même câble, c'est un
    bordereau qui ne se recoupe plus avec la note de calcul.
    """
    for cable in cables or ():
        repere = str(cable.repere or "")
        cote_du_cable = "dc" if repere == "W1" else (
            "ac" if repere.startswith("W2") else "")
        if cote_du_cable == cote:
            return cable.designation
    return _par_cote(LIBELLE_PAR_COTE, cote, "Câble")


def _ligne_de_metre(ajouter, ligne, cables, sans_quantite=False):
    """UNE ligne de bordereau pour UN couple (côté, section) — CALX227."""
    cote = ligne.get("cote")
    section = ligne.get("section_mm2")
    longueur = float(ligne.get("longueur_m") or 0.0)
    conducteurs = ligne.get("nb_conducteurs")
    reperes = [str(repere) for repere in ligne.get("repere_des_troncons") or ()
               if repere]
    detail = ("tronçon(s) %s" % ", ".join(reperes)) if reperes else \
        "cheminement relevé"
    cable = _cable_du_cote(cables, cote)
    if longueur <= 0 and cable is not None and (cable.longueur_m or 0) > 0:
        # Un cheminement sans longueur ne s'imprime pas « 0 m » : la longueur
        # est celle du câble dimensionné, la MÊME que le schéma imprime.
        longueur = float(cable.longueur_m)
        conducteurs = conducteurs or cable.nb_conducteurs
        detail = "liaison dimensionnée %s" % (cable.repere or "")
    if longueur <= 0 and sans_quantite:
        quantite = None
        spec = "%s ; %s" % (detail, SPEC_LONGUEUR_NON_CALCULEE)
    elif conducteurs:
        quantite = round(longueur * int(conducteurs), 1)
        spec = ("%s ; %s m de cheminement × %d conducteur(s)"
                % (detail, fr(longueur, 2), int(conducteurs)))
    else:
        # Deux tronçons du même couple ne déclarent pas le même nombre de
        # conducteurs : on publie la longueur de CHEMINEMENT et on le DIT,
        # plutôt que de multiplier par un nombre choisi au hasard.
        quantite = round(longueur, 1)
        spec = ("%s ; longueur de cheminement — nombre de conducteurs non "
                "homogène sur ce couple, quantité à multiplier à la "
                "commande" % detail)
    non_mesures = ligne.get("troncons_non_mesures")
    if non_mesures and quantite is not None \
            and (ligne.get("longueur_m") or 0) > 0:
        # La somme ne porte que les tronçons mesurés : elle le dit.
        spec = "%s ; %d %s" % (spec, non_mesures, MENTION_TRONCONS_A_MESURER)
    ajouter(_par_cote(CATEGORIE_PAR_COTE, cote, "Câblage"),
            "%s %s mm²" % (_designation_de_cote(cables, cote),
                           fr(section, 1)),
            quantite, "m", spec,
            repere=_par_cote(REPERE_PAR_COTE, cote, ""))


def _departs_ac(resultat_coffret_ac):
    """« 1 départ(s) — calibre de tête 20 A », ou ``""`` sans départ connu."""
    if resultat_coffret_ac is None or not resultat_coffret_ac.departs:
        return ""
    tete = resultat_coffret_ac.calibre_tete_a
    return "%d départ(s)%s" % (
        resultat_coffret_ac.departs,
        " — calibre de tête %s" % fr_a(tete, 0) if tete else "")


def nomenclature(entree, resultat_chaines=None, resultat_protections=None,
                 resultat_cables=None, resultat_coffrets_dc=None,
                 resultat_coffret_ac=None, regle_bom_structure=None,
                 references=None, metre_cable=None,
                 longueur_inconnue_sans_quantite=False):
    """PV37 — les lignes de bordereau déduites des calculs amont.

    ``references`` (CALX246) — table ``{repère ou catégorie: {produit_id,
    reference}}`` DÉJÀ RÉSOLUE par l'applicatif contre le catalogue de la
    société. Absente, chaque ligne sort avec ``produit_id``/``reference`` à
    ``None``, exactement comme avant.

    ``metre_cable`` (CALX227) — le métré du cheminement
    (``apps/calepinage/services/troncons.py::metre_de_cable``), une entrée par
    couple (côté, section). Fourni, il REMPLACE les deux lignes forfaitaires
    ``W1``/``W2`` ; absent ou vide, la sortie est celle d'aujourd'hui.

    ``longueur_inconnue_sans_quantite`` — un câble de longueur nulle n'a pas
    été mesuré : sa ligne sort avec ``quantite=None`` et le dit, jamais
    « 0 m ». De même la terre dès qu'une des longueurs de sa formule manque,
    et le câble de la batterie, dont la longueur n'est jamais relevée. Un
    organe « à confirmer » (parafoudre DC sans longueur, coffret DC dessiné
    mais non posé) y a aussi sa ligne.
    Le calepinage le demande ; le devis garde sa forme numérique.
    """
    lignes = []
    alertes = []
    nb_modules = entree.nb_modules

    def ajouter(categorie, designation, quantite, unite, spec="", repere=""):
        produit_id, reference = _reference_de_ligne(references, repere,
                                                    categorie)
        lignes.append(LigneNomenclature(
            categorie=categorie, designation=designation,
            quantite=quantite, unite=unite, spec=spec,
            produit_id=produit_id, reference=reference))

    if nb_modules <= 0:
        return ResultatNomenclature(
            alertes=("aucun module — pas de nomenclature à générer",))

    # ── Câblage, aux sections RÉELLEMENT calculées ───────────────────────────
    cables = resultat_cables.cables if resultat_cables else ()
    if metre_cable:
        # CALX227 — le métré du CHEMINEMENT remplace les deux lignes
        # forfaitaires : une ligne par couple (côté, section), et les repères
        # des tronçons qui la composent pour que le poseur sache où ça va.
        for ligne in metre_cable:
            _ligne_de_metre(ajouter, ligne, cables,
                            longueur_inconnue_sans_quantite)
    else:
        for cable in cables:
            categorie = "Câblage DC" if cable.repere == "W1" else "Câblage AC"
            quantite = round(cable.longueur_m * cable.nb_conducteurs, 1)
            spec = ("chute de tension %s %% (cible %s %%), Iz %s A, critère "
                    "dimensionnant : %s"
                    % (fr(cable.chute_tension_pct, 2),
                       fr(cable.chute_cible_pct, 1),
                       fr(cable.iz_a, 0), cable.critere_dimensionnant))
            if longueur_inconnue_sans_quantite and cable.longueur_m <= 0:
                # Sans longueur, la chute « 0,00 % » serait aussi inventée.
                quantite = None
                spec = ("%s ; %s, Iz %s A"
                        % (SPEC_LONGUEUR_NON_CALCULEE,
                           MENTION_CHUTE_NON_CALCULEE, fr(cable.iz_a, 0)))
            ajouter(categorie,
                    "%s %s mm²" % (cable.designation,
                                   fr(cable.section_mm2, 1)),
                    quantite, "m", spec, repere=cable.repere)

    # ── Protections, une ligne par organe RETENU par une règle ───────────────
    protections = (resultat_protections.protections
                   if resultat_protections else ())
    # P102-10 — l'enveloppe ARM1 EST le coffret des départs AC : elle porte leur
    # nombre et le calibre de tête, sans seconde ligne « Coffret de protection AC ».
    departs_ac = _departs_ac(resultat_coffret_ac)
    enveloppe_retenue = any(p.repere == "ARM1" for p in protections)
    for protection in protections:
        calibre = protection.calibre
        if departs_ac and protection.repere == "ARM1":
            calibre = "%s ; côté AC : %s" % (calibre, departs_ac)
        ajouter(_categorie(protection.repere),
                "%s — %s" % (protection.repere, protection.designation),
                protection.quantite, "u",
                "%s ; %s" % (calibre, protection.regle_source),
                repere=protection.repere)
    if longueur_inconnue_sans_quantite and resultat_protections is not None:
        # Un organe que rien ne permet de trancher : nommé, sans quantité.
        for organe in resultat_protections.a_confirmer:
            ajouter(_categorie(organe.repere),
                    "%s — %s" % (organe.repere, organe.designation),
                    None, "u", organe.mention, repere=organe.repere)

    # ── Coffrets DC — CALX230 : leur nombre suit les coffrets RÉELLEMENT
    # posés dans le plan (``electrical.equipements[]``), jamais un comptage
    # deviné à partir du nombre de chaînes. ``resultat_coffrets_dc`` est le
    # résultat de ``apps.calepinage.services.coffrets.coffrets_dc`` — un
    # coffret par organe posé, chacun avec ses entrées réellement raccordées.
    # ``resultat_coffrets_dc is None`` (intégration pas encore câblée) :
    # comportement d'aujourd'hui préservé SANS alerte.
    if resultat_coffrets_dc is not None and resultat_coffrets_dc.coffrets:
        for coffret in resultat_coffrets_dc.coffrets:
            if coffret.capacite_entrees:
                capacite_texte = ("%d entrée(s) disponible(s)"
                                  % coffret.capacite_entrees)
            else:
                capacite_texte = "capacité non publiée"
            # CALX231 — un coffret dont l'Isc cumulé dépasse son propre Isc
            # regroupe des enfants : la ligne le dit, avec le cumul.
            regroupement = ""
            if coffret.isc_cumule_a != coffret.isc_propre_a:
                nb_enfants = sum(
                    1 for autre in resultat_coffrets_dc.coffrets
                    if autre.parent_id == coffret.id)
                regroupement = (
                    "; regroupe %d coffret(s) enfant(s), Isc cumulé %s"
                    % (nb_enfants, fr_a(coffret.isc_cumule_a)))
            ajouter("Coffret",
                    "Coffret de chaînes DC (string box) — %s" % coffret.label,
                    1, "u",
                    "IP65, presse-étoupes, embase parafoudre, %d chaîne(s) "
                    "raccordée(s) sur %s%s"
                    % (len(coffret.chaines), capacite_texte, regroupement),
                    repere=coffret.id)
        alertes.extend(resultat_coffrets_dc.refus)
        alertes.extend(resultat_coffrets_dc.omissions)
    elif resultat_coffrets_dc is not None:
        # ``coffrets_dc`` a tourné (equipements[] connu, éventuellement vide)
        # et n'a rien pu retenir : son propre motif est publié — jamais un
        # second motif inventé ici.
        if longueur_inconnue_sans_quantite and resultat_coffrets_dc.omissions:
            ajouter("Coffret", "Coffret DC", None, "u",
                    SPEC_COFFRET_DC_A_CONFIRMER)
        alertes.extend(resultat_coffrets_dc.refus)
        alertes.extend(resultat_coffrets_dc.omissions)

    # ── Coffret AC — CALX232 : dimensionné par ses départs réels quand
    # ``resultat_coffret_ac`` (apps.calepinage.services.coffrets.coffret_ac)
    # est fourni ; comportement d'aujourd'hui préservé tant qu'il ne l'est
    # pas, pour qu'un appelant qui n'a pas encore câblé CALX232 ne voie rien
    # changer. P102-10 — la ligne ne sort que sans enveloppe ARM1 retenue :
    # deux lignes compteraient deux fois le même coffret.
    if resultat_coffret_ac is not None:
        if departs_ac and not enveloppe_retenue:
            ajouter("Coffret",
                    "Coffret de protection AC — %s" % departs_ac, 1, "u",
                    "IP65, prêt à raccorder au tableau, %d organe(s) AC ; %s"
                    % (resultat_coffret_ac.organes,
                       resultat_coffret_ac.regle_source),
                    repere="ARM1")
        alertes.extend(resultat_coffret_ac.omissions)
    elif resultat_protections is not None and resultat_protections.calibre_ac_a:
        ajouter("Coffret", "Coffret de protection AC", 1, "u",
                "IP65, prêt à raccorder au tableau, disjoncteur %s A"
                % fr(resultat_protections.calibre_ac_a, 0), repere="ARM1")

    # ── Mise à la terre — le conducteur, en plus des organes ci-dessus ───────
    longueur_terre = round(float(entree.dc_m or 0.0) * 0.6
                           + float(entree.ac_m or 0.0), 1)
    spec_terre = ("liaison équipotentielle structure + masses "
                  "(NF C 15-100 §542)")
    if longueur_inconnue_sans_quantite and (
            (entree.dc_m or 0) <= 0 or (entree.ac_m or 0) <= 0):
        # Une longueur inconnue comptée 0 donnerait un métré partiel.
        longueur_terre = None
        spec_terre = "%s ; %s" % (spec_terre, SPEC_LONGUEUR_NON_CALCULEE)
    if longueur_terre is None or longueur_terre > 0:
        ajouter("Mise à la terre", "Câble de terre cuivre nu 25 mm²",
                longueur_terre, "m", spec_terre)

    # ── Structure — CALX247 : conditionnée à une règle de bordereau SOCIÉTÉ
    # portant sa source ; sans elle, OMISE en le disant (décision fondateur
    # 21/09/2026, la structure sort du bordereau électrique quand personne
    # ne l'a sourcée).
    lignes_structure, motif_structure = _lignes_structure(
        nb_modules, regle_bom_structure, references)
    lignes.extend(lignes_structure)
    if motif_structure:
        alertes.append(motif_structure)

    # ── Stockage ─────────────────────────────────────────────────────────────
    if entree.batterie:
        spec_cable = "section forte intensité, cosses serties"
        metres = 6.0
        if longueur_inconnue_sans_quantite:
            # P96-02 — le bordereau du calepinage nomme et compte la batterie,
            # et ne métre pas un câble que personne n'a mesuré.
            metres = None
            spec_cable = "%s ; %s" % (spec_cable, SPEC_LONGUEUR_NON_CALCULEE)
            parc = entree.batterie_lignes or ((
                entree.batterie_designation, entree.batterie_unites, entree.batterie_kwh),)
            for designation, unites, kwh in parc:
                if unites > 0:
                    ajouter("Stockage", designation or "Batterie de stockage",
                            unites, "u",
                            "capacité nominale totale %s kWh" % fr(kwh, 1)
                            if kwh else "")
        ajouter("Batterie", "Câble batterie DC 25 mm²", metres, "m",
                spec_cable)

    if resultat_chaines is not None and resultat_chaines.reste_total:
        alertes.append(
            "%d module(s) hors chaîne comptés au bordereau (réserve d'appoint) "
            "— la structure les inclut, l'électricité non"
            % resultat_chaines.reste_total)
    if resultat_cables is not None:
        alertes.extend(resultat_cables.alertes)

    return ResultatNomenclature(lignes=tuple(lignes), alertes=tuple(alertes))


def nomenclature_dict(entree, resultat_chaines=None, resultat_protections=None,
                      resultat_cables=None, resultat_nomenclature=None,
                      resultat_coffrets_dc=None, resultat_coffret_ac=None,
                      regle_bom_structure=None, references=None,
                      metre_cable=None):
    """Même contenu, dans la FORME du bordereau historique (``generate_boq``).

    ``{items: [...], summary: {...}, warnings: [...]}`` — les clés de résumé
    reprennent celles de ``generate_boq`` (``kwc``, ``n_panels``, ``strings``,
    ``phases``, ``ac_breaker_amp``, ``ac_cable_section_mm2``, ``n_lignes``) pour
    qu'un adaptateur applicatif branche l'un sur l'autre sans traduction.
    """
    resultat = resultat_nomenclature or nomenclature(
        entree, resultat_chaines, resultat_protections, resultat_cables,
        resultat_coffrets_dc, resultat_coffret_ac, regle_bom_structure,
        references, metre_cable)
    section_ac = None
    for cable in (resultat_cables.cables if resultat_cables else ()):
        if cable.repere == "W2":
            section_ac = cable.section_mm2
    return {
        "items": [{
            "categorie": ligne.categorie,
            "designation": ligne.designation,
            "quantite": ligne.quantite,
            "unite": ligne.unite,
            "spec": ligne.spec,
            # CALX246 — les deux champs de RÉFÉRENCE restent HORS de cette
            # forme : elle existe pour être la forme de ``generate_boq``, mot
            # pour mot (PV83, garde épinglée par
            # ``core/tests/test_electrique_nomenclature.py``). Un consommateur
            # qui veut les références lit ``ResultatNomenclature.lignes``.
        } for ligne in resultat.lignes],
        "summary": {
            "kwc": round(entree.puissance_kwc, 3),
            "n_panels": entree.nb_modules,
            "strings": (resultat_chaines.nb_chaines if resultat_chaines else 0),
            "phases": 3 if int(entree.phases or 1) == 3 else 1,
            "ac_breaker_amp": (resultat_protections.calibre_ac_a
                               if resultat_protections else None),
            "ac_cable_section_mm2": section_ac,
            "n_lignes": len(resultat.lignes),
        },
        "warnings": list(resultat.alertes),
    }
