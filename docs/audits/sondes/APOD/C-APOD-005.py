# flake8: noqa  (sonde hôte PF13 « passe-outre du directeur », groupe APOD — sans Django, sans base)
"""C-APOD-005 — un devis accepté dont le total est baissé SUR PLACE (passe-outre) sous le déjà facturé : le plan de
facturation ramène le reste à 0 et AUCUN avoir n'est proposé (l'avoir de révision n'existe que si la tête remplace une
version acceptée — chemin V2). Charge les VRAIS modules `vente_facturation.py` et `utils/echeancier.py` (imports
bouchonnés) et exécute `plan_facturation`, `_avoir_revision_a_confirmer`, `_raison_bloquee` ; lit (ast) qu'aucune garde
« total sous le facturé » n'existe sur les chemins d'écriture des lignes / de l'en-tête. Jumeau V2 (une version acceptée
remplacée) = avoir proposé ⇒ c'est aussi le mutant (repro False)."""
SONDE = {"constat": "C-APOD-005", "sha": "1a7cf659e",
         "attendu": "facture complète émise 100 000 TTC, devis ramené à 80 000 : reste_a_facturer 0, prevu 100 000, "
                    "avoir à confirmer 0, raison bloquée vide ; en V2 l'avoir proposé vaut 20 000"}
import ast, pathlib, sys, types
from contextlib import contextmanager
from decimal import Decimal

RACINE = pathlib.Path(__file__).resolve().parents[4]
DJ = RACINE / "backend/django_core"
VF = "apps/ventes/vente_facturation.py"
ECH = "apps/ventes/utils/echeancier.py"
ECRITURES = ["apps/ventes/views/devis_edition.py", "apps/ventes/views/ligne_devis.py", "apps/ventes/domain/lignes.py",
             "apps/ventes/domain/pipeline.py"]


def _src(rel):
    return (DJ / rel).read_text(encoding="utf-8")


def _paquet(nom):
    m = types.ModuleType(nom); m.__path__ = []
    return m


def _module(rel, nom):
    m = types.ModuleType(nom); m.__file__ = str(DJ / rel); m.__package__ = nom.rpartition(".")[0]
    sys.modules[nom] = m
    exec(compile(_src(rel), str(DJ / rel), "exec"), m.__dict__)
    return m


@contextmanager
def _bouchons(mods, charges=()):
    cles = list(mods) + list(charges)
    sauve = {k: sys.modules.get(k) for k in cles}
    sys.modules.update(mods)
    try:
        yield
    finally:
        for k, v in sauve.items():
            sys.modules.pop(k, None) if v is None else sys.modules.__setitem__(k, v)


def _monde(ttc):
    TF = types.SimpleNamespace(ACOMPTE="acompte", INTERMEDIAIRE="intermediaire", SOLDE="solde")
    f = types.SimpleNamespace(pk=50, statut="payee", type_facture="complete", devis_id=1, bon_commande_id=None,
                              cle_tranche="", total_ttc=Decimal("100000"), total_ht=Decimal("83333.33"),
                              total_tva=Decimal("16666.67"), avoirs=types.SimpleNamespace(all=lambda: []),
                              montant_paye=Decimal("100000"), montant_du=Decimal("0"), ventilation_tva=None)
    devis = types.SimpleNamespace(pk=1, id=1, company_id=1, company=None, statut="accepte", superseded_by_id=None,
                                  version_parent_id=None, mode_installation="residentiel",
                                  echeancier=[{"type": "acompte", "libelle": "Acompte", "pct_or_montant": 30, "unite": "pct"},
                                              {"type": "solde", "libelle": "Solde", "pct_or_montant": 70, "unite": "pct"}],
                                  factures=types.SimpleNamespace(all=lambda: [f]))
    tot = {"ttc": Decimal(ttc), "ht": (Decimal(ttc) / Decimal("1.2")).quantize(Decimal("0.01")),
           "tva_par_taux": [{"taux": "20", "base_ht": "0", "montant": "0"}]}
    tot["tva"] = tot["ttc"] - tot["ht"]
    return TF, f, devis, tot


def sonde(ctx=None):
    sys.dont_write_bytecode = True
    TF, f, devis, tot = _monde("80000")
    predecesseurs = []
    mods = {"apps": _paquet("apps"), "apps.ventes": _paquet("apps.ventes"), "apps.ventes.utils": _paquet("apps.ventes.utils"),
            "apps.ventes.models": types.SimpleNamespace(Facture=types.SimpleNamespace(TypeFacture=TF), Devis=None),
            "apps.ventes.utils.company_settings": types.SimpleNamespace(JALONS_CONNUS=(), payment_terms_for=lambda *a: []),
            "apps.ventes.utils.options": types.SimpleNamespace(option_totaux=lambda d, option=None, lignes=None: tot),
            "apps.ventes.selectors": types.SimpleNamespace(predecesseurs_acceptes=lambda tete: list(predecesseurs))}
    with _bouchons(mods, charges=("apps.ventes.utils.echeancier", "apps.ventes.vente_facturation")):
        _module(ECH, "apps.ventes.utils.echeancier")
        vf = _module(VF, "apps.ventes.vente_facturation")
        plan = vf.plan_facturation(devis)
        avoir_sur_place = vf._avoir_revision_a_confirmer(devis, plan)
        raison = vf._raison_bloquee(devis, devis, None, None)
        predecesseurs.append(types.SimpleNamespace(pk=0, statut="accepte"))  # jumeau V2 = correctif simulé
        avoir_v2 = vf._avoir_revision_a_confirmer(devis, plan)
    gardes = {}
    for rel in ECRITURES:
        t = _src(rel)
        gardes[rel] = [m for m in ("plan_facturation", "emis_net", "reste_a_facturer", "prevu") if m in t]
    repro = (plan["reste_a_facturer"] == 0 and plan["prevu"] > plan["prix_convenu_ttc"] and avoir_sur_place == 0
             and raison == "" and avoir_v2 > 0 and not any(gardes.values()))
    return {"repro": repro, "observe": {
        "methode": "rejeu (modules réels, imports bouchonnés) + lecture",
        "scenario": "devis accepté, facture complète émise et payée 100 000 TTC ; passe-outre → total 80 000 TTC",
        "prix_convenu_ttc": plan["prix_convenu_ttc"], "prevu": plan["prevu"], "emis_net": plan["emis_net"],
        "reste_a_facturer": plan["reste_a_facturer"], "hors_tranche": plan["hors_tranche"],
        "avoir_revision_a_confirmer_sur_place": avoir_sur_place, "raison_bloquee": raison,
        "jumeau_V2_avoir_propose (mutant)": avoir_v2,
        "garde_total_sous_le_facture_sur_les_ecritures": gardes}}
