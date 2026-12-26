"""Le schéma électrique d'un devis commercial ou industriel LIT les chaînes que le devis vend.

La composition C&I (``moteur_ci.onduleurs``) coupe le champ appareil par appareil et le devis
facture ces chaînes (une protection DC par chaîne). Le schéma les reconcevait seul, sur UN
onduleur : à 200 kWc, 47 chaînes de 6 modules dessinées pour 16 vendues. Ici la MÊME découpe est
rejouée depuis les lignes du devis, et le moteur électrique la pose au lieu d'en concevoir une.

Rien n'est chiffré ici et aucune ligne du devis n'est lue pour son prix.
"""
from __future__ import annotations

import dataclasses

#: Provenance rangée avec l'étude (``source_entree``) : chaînes du devis, froid du site étudié.
SOURCE_CHAINES_DEVIS = "devis"
SOURCE_ETUDE_CI = "etude_ci"


def _est_ci(devis):
    from .etude_ci import MODES
    return str(getattr(devis, "mode_installation", None) or "").strip().lower() in MODES


def _appareils_vendus(devis, variante):
    """Les onduleurs de l'option, au format des candidats du moteur C&I + ``quantite``
    (jamais une ligne en option), dans l'ordre des lignes ; ``[]`` dès qu'une fiche manque : on ne devine pas."""
    from apps.stock.selectors import specs_for_produit
    from apps.ventes import electrical_service as service
    from apps.ventes.conception.porte_calepinage import specs_onduleur_du_calepinage

    from .onduleurs_du_schema import est_onduleur

    par_produit = {}
    for ligne in service._lignes_de_l_option(devis, variante):
        if getattr(ligne, "optionnelle", False) or not est_onduleur(ligne):
            continue
        produit = getattr(ligne, "produit", None)
        quantite = int(getattr(ligne, "quantite", 0) or 0)
        if quantite <= 0:
            continue
        specs = specs_for_produit(produit) if produit is not None else {}
        # Le nom du moteur (modèle confirmé, sinon marque + kW, sinon la ligne), un par modèle.
        nom = service._designation_materiel(
            produit, ligne.designation or getattr(produit, "nom", ""),
            service._texte_grandeur(specs.get("ac_kw"), "kW", 1))
        spec = specs_onduleur_du_calepinage(specs, nom)[0] if specs else None
        if spec is None or not specs.get("ac_kw"):
            return []
        cle = getattr(produit, "pk", None) or 0
        vendu = par_produit.setdefault(cle, {
            "produit": cle, "nom": getattr(produit, "nom", "") or "", "spec": spec,
            "kw_ac": float(specs["ac_kw"]), "quantite": 0,
            "chaines_max_par_mppt": specs.get("chaines_max_par_mppt")})
        vendu["quantite"] += quantite
    return list(par_produit.values())


def _froid_de_l_etude(devis):
    """Le froid avec lequel l'étude C&I a coupé les chaînes : celui du site du devis."""
    from .etude_ci import _point_du_site
    from .etude_ci_visite import froid_du_site
    params = getattr(devis, "etude_params", None)
    site = params.get("site") if isinstance(params, dict) else None
    return froid_du_site(_point_du_site(site if isinstance(site, dict) else {}))


def imposer_les_chaines(devis, entree, source, variante):
    """``(entree, source)`` du schéma, avec les chaînes VENDUES quand le devis est C&I.

    Rendus tels quels (le moteur conçoit, comme avant) : un devis résidentiel ou agricole ; un
    devis envoyé puis signé électroniquement avant la règle (D-ACAL-194) ; une longueur de chaîne
    ou un plafond par onduleur SAISIS sur le devis (la saisie gagne) ; une fiche incomplète ; une
    découpe qui ne raccorde pas tous les panneaux.
    """
    from apps.ventes.moteur_ci.onduleurs import chaines_des_appareils
    from core.electrique.types import OnduleurImpose

    from .regles_calcul import chaines_inegales_ouvertes

    if (not _est_ci(devis) or entree.longueur_chaine_forcee or entree.plafond_kwc_par_onduleur
            or not entree.nb_modules or not entree.module.pmax_wc
            or not chaines_inegales_ouvertes(devis)):
        return entree, source
    vendus = _appareils_vendus(devis, variante)
    if not vendus:
        return entree, source
    for vendu in vendus:    # la borne de la composition est celle que l'étude contrôle
        vendu["tensions_organes_dc"] = entree.tensions_organes_dc
    froid = _froid_de_l_etude(devis)
    coupes = chaines_des_appareils(entree.nb_modules, entree.module, vendus, froid.valeur_c)
    # « Ond. 1 » est le premier onduleur du devis ; la découpe, elle, range par article.
    rang = {vendu["produit"]: i for i, vendu in enumerate(vendus)}
    coupes = sorted(coupes, key=lambda coupe: rang[coupe[0]["produit"]])
    imposes = tuple(
        OnduleurImpose(onduleur=vendu["spec"], entrees=tuple(
            (e["mppt"], e["nb_chaines"], e["longueur"]) for e in coupe["entrees"]))
        for vendu, coupe in coupes)
    if sum(nb * longueur for i in imposes for _m, nb, longueur in i.entrees) != entree.nb_modules:
        return entree, source
    source = dict(source, chaines=SOURCE_CHAINES_DEVIS)
    changements = {"onduleurs_imposes": imposes}
    if source.get("temperatures") == "defaut" and froid.source:
        # Un seul froid : la tension à froid se juge à la température qui a coupé les chaînes.
        changements["temp_froid_c"] = froid.valeur_c
        source["temperatures"] = SOURCE_ETUDE_CI
    if len(imposes) > 1:
        # La numérotation du calepinage : entrée m de l'onduleur o = (o - 1) × par + m.
        par = max(int(i.onduleur.n_mppt) for i in imposes)
        changements["onduleur"] = dataclasses.replace(
            entree.onduleur, n_mppt=par * len(imposes), mppt_par_onduleur=par)
    return dataclasses.replace(entree, **changements), source


def empreinte_des_chaines(entree):
    """La part des chaînes imposées dans l'empreinte de l'étude — vide sans elles, pour que
    l'empreinte de tous les autres devis reste celle d'avant."""
    if not entree.onduleurs_imposes:
        return {}
    return {"chaines_du_devis": [
        [i.onduleur.designation, i.onduleur.ac_kw, [list(e) for e in i.entrees]]
        for i in entree.onduleurs_imposes]}


def chaines_par_onduleur(entree, resultat):
    """Les chaînes de l'étude, chacune sur SON onduleur et SON entrée (la forme de la table du
    calepinage) ; ``None`` sans numérotation par onduleur : le document lit alors le résultat."""
    from core.electrique.schema_electrique import chaines_du_resultat
    from core.electrique.types import onduleur_et_entree

    par = entree.onduleur.mppt_par_onduleur
    if not par:
        return None
    chaines = []
    for chaine in chaines_du_resultat(resultat):
        numero, locale = onduleur_et_entree(chaine["entree"], par)
        chaines.append(dict(chaine, onduleur=numero, entree=locale))
    return tuple(chaines)
