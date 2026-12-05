# flake8: noqa  (sonde hôte PF16 « devis depuis le 11/11 », groupe ADNV — sans Django, sans base)
"""C-ADNV-006 — devis composé sur demande (onduleur hybride H + batterie B imposés) puis modifié à la main (onduleur
remplacé par un RÉSEAU R, batterie retirée) : le marqueur `composition_imposee` reste, la resynchronisation dit « R imposé »
et repose la batterie B du marqueur derrière R.
Importe le VRAI module pur `apps.ventes.domain.composition_imposee` et appelle les VRAIES `abstention_onduleur`,
`batterie_de_resynchro` (chemins de domain/resynchronisation.py l. 920 et 1040) et `composition_conforme_au_marqueur` ;
`etape_composer._fiche_tarifee` bouchonnée (B toujours tarifée), lignes du devis en mémoire.
Mutant : n'honorer le marqueur que si `composition_conforme_au_marqueur(devis)` est vrai → abstention False, batterie
= choix catalogue et l'onduleur réseau redevient permutable vers un hybride, repro False."""
SONDE = {"constat": "C-ADNV-006", "sha": "5fa95dbf6",
         "attendu": "conforme_au_marqueur False ; abstention_onduleur True avec « L'onduleur « R » a été imposé » ; "
                    "batterie_de_resynchro rend B (marqueur) au lieu du choix catalogue ; R n'est pas permuté (batterie derrière un réseau)"}
import json, pathlib, sys, types
RACINE = pathlib.Path(__file__).resolve().parents[4]
DJ = RACINE / "backend/django_core"


def sonde():
    sys.dont_write_bytecode = True
    sys.path.insert(0, str(DJ))
    from apps.ventes.domain import composition_imposee as ci
    def prod(pk, nom): return types.SimpleNamespace(pk=pk, id=pk, nom=nom, prix_vente="10000.00")
    P, H, B, R = prod(1, "Panneau Jinko 550 W"), prod(2, "Onduleur hybride Deye 6 kW"), prod(3, "Batterie Dyness 5.12 kWh"), \
        prod(4, "Onduleur réseau Huawei 6 kW")
    def li(p, q): return types.SimpleNamespace(produit=p, produit_id=p.pk, designation=p.nom, quantite=q,
                                               type_ligne="produit", role_devis=None, variante="", devis=None)
    lignes = [li(P, 12), li(R, 1)]   # après retouche manuelle : R à la place de H, batterie retirée
    devis = types.SimpleNamespace(company="societe", regles_calcul=14, lignes=types.SimpleNamespace(all=lambda: lignes),
                                  etude_params={ci.CLE_MARQUEUR: {"produits": {"panneau": 1, "onduleur": 2, "batterie": 3,
                                                                               "batterie_nombre": 2}}})
    mods = {"apps.ventes.domain.etape_composer": types.SimpleNamespace(
        _fiche_tarifee=lambda company, pid: {3: B}.get(pid))}
    try:
        conforme = ci.composition_conforme_au_marqueur(devis)   # vraies classes de ligne (catalogue, lignes)
    except Exception as exc:  # lecture des classes de ligne hors Django
        conforme = "non évalué : %s %s" % (type(exc).__name__, exc)
    sauve = {k: sys.modules.get(k) for k in mods}
    sys.modules.update(mods)
    try:
        av = []
        abstient = ci.abstention_onduleur(devis, lignes[1], av)
        # _pick_batterie(onduleur=hybride du devis, à défaut hybride du catalogue) : resynchronisation.py l. 910-922
        choix_catalogue = prod(5, "Batterie catalogue compatible")
        batterie, nombre, manquante = ci.batterie_de_resynchro(devis, choix_catalogue, av)
        # mutant : marqueur honoré seulement si la composition lui est conforme
        m_abst = abstient if conforme is True else False
        m_batt = batterie if conforme is True else choix_catalogue
    finally:
        for k, v in sauve.items(): sys.modules.pop(k, None) if v is None else sys.modules.__setitem__(k, v)
    repro = (abstient is True and batterie is B and nombre == 2 and conforme is False
             and m_abst is False and m_batt is choix_catalogue)
    return {"repro": repro, "observe": {"methode": "rejeu", "conforme_au_marqueur": conforme,
                                        "abstention_onduleur": abstient, "avertissements": av,
                                        "batterie_reposee": getattr(batterie, "nom", None), "nombre": nombre,
                                        "derriere_onduleur": lignes[1].designation,
                                        "mutant": {"abstention": m_abst, "batterie": getattr(m_batt, "nom", None)}}}


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    print(json.dumps(sonde(), ensure_ascii=False, default=str))
