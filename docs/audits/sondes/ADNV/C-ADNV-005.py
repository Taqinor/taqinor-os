# flake8: noqa  (sonde hôte PF16 « devis depuis le 11/11 », groupe ADNV — sans Django, sans base)
"""C-ADNV-005 — composition imposée : `onduleur_kw` sans `onduleur_phase` sur un lead déclaré MONOPHASÉ ⇒ 409 `choix`
qui propose aussi le triphasé, puis le triphasé choisi est refusé (« raccordement MONOPHASÉ »).
Importe les VRAIS modules purs `apps.ventes.domain.composition_imposee` (appel direct de la VRAIE `_onduleur`) et
`apps.ventes.domain.resolution_catalogue` / `catalogue` (sans Django) ; seuls `marque_preferee` et `_onduleur_complet`
sont bouchonnés (aucune marque épinglée, fiches complètes). Catalogue : onduleurs réseau Huawei 10 kW mono (11) et tri (12).
Mutant : la résolution reçoit `phase=imposes.get('onduleur_phase') or phase_lead` → `unique` 11, repro False."""
SONDE = {"constat": "C-ADNV-005", "sha": "5fa95dbf6",
         "attendu": "1er appel : ChoixRequis, choix [11, 12] ; 2e appel avec onduleur_produit_id=12 : AutoDevisError "
                    "field='raccordement' ; attendu métier : le triphasé exclu du choix (unique 11)"}
import json, pathlib, sys, types
RACINE = pathlib.Path(__file__).resolve().parents[4]
DJ = RACINE / "backend/django_core"


def sonde():
    sys.dont_write_bytecode = True
    sys.path.insert(0, str(DJ))
    from apps.ventes.domain import catalogue, resolution_catalogue as rc, composition_imposee as ci
    sauve = (catalogue.marque_preferee, catalogue._onduleur_complet)
    try:
        catalogue.marque_preferee = lambda *a, **k: None
        catalogue._onduleur_complet = lambda p: True
        def p(pk, nom): return types.SimpleNamespace(pk=pk, nom=nom, marque="Huawei", prix_vente="10000.00", tva=20)
        entrees = [rc.Entree(p(11, "Onduleur réseau Huawei 10 kW monophasé"), rc.GENRE_ONDULEUR,
                             famille=rc.FAMILLE_RESEAU, kw=10.0, phase=rc.PHASE_MONO),
                   rc.Entree(p(12, "Onduleur réseau Huawei 10 kW triphasé"), rc.GENRE_ONDULEUR,
                             famille=rc.FAMILLE_RESEAU, kw=10.0, phase=rc.PHASE_TRI)]
        kw = dict(company="societe", famille=rc.FAMILLE_RESEAU, hors_reseau=False, phase_lead=rc.PHASE_MONO,
                  raccordement_vide=False)
        premier = second = None
        try:
            ci._onduleur({"nb_panneaux": 14, "onduleur_kw": 10}, entrees, alertes=[], **kw)
        except ci.ChoixRequis as exc:
            premier = {"type": "ChoixRequis", "field": exc.field, "choix": [c["produit_id"] for c in exc.choix],
                       "phases": [c["phase"] for c in exc.choix]}
        choisi = (premier or {}).get("choix", [None])[-1]
        try:
            e = ci._onduleur({"nb_panneaux": 14, "onduleur_produit_id": choisi}, entrees, alertes=[], **kw)
            second = {"retenu": e.produit.pk}
        except ci.AutoDevisError as exc:
            second = {"type": type(exc).__name__, "field": getattr(exc, "field", None), "message": str(exc)[:90]}
        mutant = rc.resoudre_onduleur("societe", entrees, kw=10, phase=None or kw["phase_lead"],
                                      famille=rc.FAMILLE_RESEAU, hors_reseau=False)
    finally:
        catalogue.marque_preferee, catalogue._onduleur_complet = sauve
    repro = (premier is not None and 12 in premier["choix"] and second.get("field") == "raccordement"
             and mutant.statut == rc.STATUT_UNIQUE and mutant.candidats[0].produit.pk == 11)
    return {"repro": repro, "observe": {"methode": "rejeu", "lead": "monophasé", "premier_409": premier,
                                        "choix_retenu": choisi, "second_appel": second,
                                        "mutant": {"statut": mutant.statut, "produit": mutant.candidats[0].produit.pk if mutant.candidats else None}}}


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    print(json.dumps(sonde(), ensure_ascii=False, default=str))
