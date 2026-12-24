"""La tension du matériel DC dans l'étude électrique d'un devis (sorti de ``electrical_service.py``, fichier-mur)."""
import dataclasses


def tensions_du_devis(devis):
    """:func:`apps.stock.selectors_organes_dc.tensions_organes_dc` pour la société du devis."""
    from apps.stock.selectors_organes_dc import tensions_organes_dc

    return tensions_organes_dc(getattr(devis, "company", None))


def pour_empreinte(entree):
    """``{'tensions_organes_dc': …}`` quand une chaîne du champ peut dépasser le matériel DC courant : l'étude rangée
    d'un devis ouvert est alors relue. ``{}`` sinon : toute autre empreinte reste celle d'avant.
    ``entree.tensions_organes_dc`` à ``None`` = « entrées d'AVANT la règle » (:func:`etude_d_avant`)."""
    from core.electrique.tensions_dc import TENSION_ORGANE_DC_V

    plus_grand_pan = max((groupe.nb_modules for groupe in entree.groupes), default=0)
    if entree.tensions_organes_dc is None or not entree.chaines_inegales_sur_bloquant_seul:
        return {}
    voc_du_pan = plus_grand_pan * entree.module.tension_voc_a(entree.temp_froid_c)
    if min(entree.onduleur.v_max_abs or 0, voc_du_pan) <= TENSION_ORGANE_DC_V:
        return {}
    return {"tensions_organes_dc": [list(couple) for couple in entree.tensions_organes_dc]}


def etude_d_avant(devis, hash_range, entree, source, lie, surcharges=None):
    """Vrai quand l'étude rangée à ``hash_range`` répond aux MÊMES entrées, règles d'alors : avant le matériel DC
    (sa clé ôtée de l'empreinte) et / ou — ACAL165, sans surcharge — avant l'arrivée de la source calepinage.
    L'appelant la rend telle quelle pour un devis sorti du brouillon : seul un calcul voulu la refait."""
    from apps.ventes import electrical_service as E

    def sans_la_regle(lue):
        return dataclasses.replace(lue, tensions_organes_dc=None)

    if E.empreinte_entree(devis, sans_la_regle(entree), source if lie else None) == hash_range:
        return True
    if not lie or surcharges:
        return False
    avant = E.construire_entree_et_source(devis, None, avec_calepinage=False)[0]
    return hash_range in (E.empreinte_entree(devis, avant), E.empreinte_entree(devis, sans_la_regle(avant)))


def porter_sur_les_candidats(company, catalogue):
    """Pose ``tensions_organes_dc`` sur les onduleurs du catalogue C&I (réseau, hybrides basse et haute tension) qui
    admettent plus que le matériel courant : ``moteur_ci`` borne alors leurs chaînes comme l'étude électrique. Aucune
    lecture en base quand aucun onduleur ne dépasse ce matériel. Rend ``catalogue``."""
    from apps.stock.selectors_organes_dc import tensions_organes_dc
    from core.electrique.tensions_dc import TENSION_ORGANE_DC_V

    batterie = catalogue["batterie"]
    concernes = [c for c in catalogue["onduleurs"] + batterie["hybrides"] + batterie["ht"]["hybrides"]
                 if (getattr(c.get("spec"), "v_max_abs", None) or 0) > TENSION_ORGANE_DC_V]
    tensions = tensions_organes_dc(company) if concernes else ()
    for candidat in concernes:
        candidat["tensions_organes_dc"] = tensions
    return catalogue
