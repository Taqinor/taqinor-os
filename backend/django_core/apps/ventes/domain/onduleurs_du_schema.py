"""Les onduleurs d'un devis tels que le schéma électrique les nomme, les compte et les dessine.

Deux règles :

* un onduleur se reconnaît à son RÔLE et à sa FICHE avant son nom : « Disjoncteur AC … — sortie
  Onduleur … » porte le mot et doublait le compte des onduleurs dessinés ;
* un devis qui vend 1 × 150 kW + 1 × 100 kW se dessine avec ces deux onduleurs, chacun son
  modèle, ses entrées et son départ côté réseau — jamais « 2 × 150 kW ».

Aucun prix, aucun statut, aucune ligne n'est touché ici.
"""
from __future__ import annotations

import dataclasses

#: Le repère des organes « un par départ d'onduleur » et le bloc du document qui les porte.
_ORGANES_DE_DEPART = (("QAC", "disjoncteur_ac"), ("DDR", "ddr"))


def _nomme_un_organe(designation):
    """Le nom désigne un organe AVANT d'écrire « onduleur » : disjoncteur, câble, coffret,
    protection. « Onduleur … avec coffret » reste un onduleur."""
    from .bordereau import _boq_famille, _boq_normaliser
    tete = _boq_normaliser(designation).split("onduleur")[0].strip()
    return bool(_boq_famille(tete)) or tete.startswith("protection")


def est_onduleur(ligne):
    """Cette ligne vend-elle un onduleur ? Rôle du catalogue, rôle de la ligne, fiche, puis nom."""
    from apps.ventes import electrical_service as service
    from apps.ventes import solar_classification as sc
    from core.product_roles import ROLES_ONDULEUR_CI, est_onduleur_devis

    produit = getattr(ligne, "produit", None)
    role = getattr(ligne, "role_devis", None)
    role_ci = getattr(produit, "role_ci", None)
    if role and not est_onduleur_devis(role):
        return False
    if role_ci:
        return role_ci in ROLES_ONDULEUR_CI
    if produit is not None and service._flottant(
            service._specs_produit(produit).get("ac_kw"), 0.0) > 0:
        return True
    designation = ligne.designation or ""
    if _nomme_un_organe(designation):
        # Le rôle figé par les mots-clés s'y trompe aussi : le nom de l'organe tranche.
        return False
    return bool(role) or sc.is_any_inverter(designation) or sc.is_any_inverter(
        getattr(produit, "nom", "") or "")


def modeles_du_contrat(entree):
    """``{"onduleurs": [{designation, ac_kw, n_mppt, nombre}]}`` pour ``materiel`` du contrat
    rangé, dans l'ordre de numérotation ; ``{}`` avec un seul onduleur (contrat inchangé)."""
    if len(entree.onduleurs_imposes) < 2:
        return {}
    modeles = {}
    for impose in entree.onduleurs_imposes:
        spec = impose.onduleur
        cle = (spec.designation or "", round(float(spec.ac_kw or 0.0), 2), int(spec.n_mppt or 0))
        modeles[cle] = modeles.get(cle, 0) + 1
    return {"onduleurs": [
        {"designation": designation, "ac_kw": ac_kw, "n_mppt": n_mppt, "nombre": nombre}
        for (designation, ac_kw, n_mppt), nombre in modeles.items()]}


def onduleur_de_la_chaine(entree, chaine):
    """La fiche de l'onduleur qui reçoit cette chaîne (numérotation globale des entrées)."""
    par = entree.onduleur.mppt_par_onduleur
    if not par or not entree.onduleurs_imposes:
        return entree.onduleur
    return entree.onduleurs_imposes[(chaine.mppt - 1) // par].onduleur


def _modeles(design):
    return ((design or {}).get("materiel") or {}).get("onduleurs") or []


def dessiner_les_departs(document, design, standard):
    """Le ``document`` du schéma avec un groupe par MODÈLE vendu (entrées d'UN appareil, contrat
    ``schema_electrique.json``) et le départ côté réseau de chacun ; tel quel sans ces modèles."""
    modeles = _modeles(design)
    if not modeles:
        return document
    document["onduleurs"] = [
        {"designation": m["designation"] or None, "puissance_kw": m["ac_kw"] or None,
         "nombre": m["nombre"], "nb_entrees": m["n_mppt"] or None} for m in modeles]
    organes = []
    for organe in (document.get("coffret_ac") or {}).get("organes") or ():
        organes.append(organe)
        for prefixe, clef in _ORGANES_DE_DEPART:
            if organe["clef"] != clef:
                continue
            for protection in design.get("protections") or ():
                repere = str(protection.get("repere") or "")
                rang = repere[len(prefixe):]
                if repere.startswith(prefixe) and rang.isdigit() and int(rang) > 1:
                    organes.append(dict(
                        organe, clef="%s#%s" % (clef, rang), repere=repere,
                        calibre=None if standard else protection.get("calibre"),
                        quantite=protection.get("quantite")))
    if organes:
        document["coffret_ac"]["organes"] = organes
    return document


def meme_parc(document, plan):
    """Le schéma du devis et le calepinage lié portent-ils les mêmes onduleurs (désignation, kW,
    entrées, nombre) ? Le calepinage sert les entrées de TOUT le groupe (N × l'appareil) : un
    document numéroté par onduleur, qui sert celles d'UN appareil, se compare à ce total."""
    par_onduleur = any(c.get("onduleur") for c in document.get("chaines") or ())

    def identite(groupes, facteur):
        return [((o or {}).get("designation"), (o or {}).get("puissance_kw"), (o or {}).get("nombre"),
                 ((o or {}).get("nb_entrees") or 0) * (((o or {}).get("nombre") or 1) if facteur else 1))
                for o in groupes or ()]

    vendus, dessines = document.get("onduleurs"), identite(plan.get("onduleurs"), False)
    return identite(vendus, False) == dessines or (
        par_onduleur and identite(vendus, True) == dessines)


def entree_de_la_planche(entree, design):
    """L'entrée du schéma unifilaire détaillé, dont l'unique bloc « onduleur » porte TOUT le parc :
    « 1 × … 150 kW + 1 × … 100 kW », la puissance et les entrées réellement installées."""
    modeles = _modeles(design)
    if not modeles:
        return entree
    return dataclasses.replace(entree, onduleur=dataclasses.replace(
        entree.onduleur,
        designation=" + ".join(
            "%d × %s" % (m["nombre"], m["designation"] or "Onduleur") for m in modeles),
        ac_kw=sum(m["ac_kw"] * m["nombre"] for m in modeles),
        # Deux modèles, deux rendements : aucun des deux n'est celui du parc.
        rendement_euro_pct=entree.onduleur.rendement_euro_pct if len(modeles) == 1 else None,
        n_mppt=sum(m["n_mppt"] * m["nombre"] for m in modeles)))
