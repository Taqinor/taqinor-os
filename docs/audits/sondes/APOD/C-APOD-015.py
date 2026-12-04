# flake8: noqa  (sonde hôte PF13 « passe-outre du directeur », groupe APOD — sans Django, sans base)
"""C-APOD-015 — supprimer une facture efface en cascade RAS, abandons, promesses et quittances sans les annoncer ni les journaliser.
Exécute les VRAIES `inventaire`, `effet`, `changements` (apps/facturation/suppression.py, ast, relations bouchonnées) sur
une facture qui porte une retenue à la source de 1 200, un abandon de créance de 500, une promesse de paiement et un
paiement à quittance REC-0007 ; puis le jumeau `effet_paiement` sur le même paiement. Lit les `on_delete` de
RetenueSubie / AbandonCreance / PromessePaiement vers la facture (apps/ventes/models_facturation.py)."""
SONDE = {"constat": "C-APOD-015", "sha": "1a7cf659e",
         "attendu": "effet et changements ne nomment ni la retenue, ni l'abandon, ni la promesse, ni la quittance REC-0007 "
                    "(seulement « 1 paiement (…) ») ; effet_paiement nomme retenue et quittance ; les trois FK sont CASCADE"}
import ast, pathlib, re, sys, types
from decimal import Decimal
RACINE = pathlib.Path(__file__).resolve().parents[4]
DJ = RACINE / "backend/django_core"
SUPPR = DJ / "apps/facturation/suppression.py"
MODELES = DJ / "apps/ventes/models_facturation.py"


class _QS(list):
    def all(self): return self
    def exists(self): return bool(self)
    def first(self): return self[0] if self else None
    def select_related(self, *a): return self


def _on_delete_vers_facture(classe):
    texte = MODELES.read_text(encoding="utf-8")
    for n in ast.parse(texte).body:
        if isinstance(n, ast.ClassDef) and n.name == classe:
            seg = ast.get_source_segment(texte, n)
            m = re.search(r"facture = models\.ForeignKey\(\s*'facturation\.Facture', on_delete=models\.(\w+)", seg)
            return m.group(1) if m else None


def sonde(ctx=None):
    sys.dont_write_bytecode = True
    St = types.SimpleNamespace(ANNULEE="annulee", BROUILLON="brouillon")
    retenue = types.SimpleNamespace(montant=Decimal("1200"))
    paiement = types.SimpleNamespace(pk=11, montant=Decimal("8800"), statut="valide", date_paiement=None, mode="virement",
                                     numero_recu="REC-0007", reference="VIR-1", company="societe", retenues_subies=_QS([retenue]),
                                     get_mode_display=lambda: "Virement", escompte_montant=None)
    facture = types.SimpleNamespace(
        pk=3, company="societe", company_id=1, reference="FAC-202612-0001", statut="en_retard", total_ttc=Decimal("10000"),
        Statut=St, get_statut_display=lambda: "Brouillon", devis=None,
        paiements=_QS([paiement]), avoirs=_QS(), notes_debit=_QS(), affectations_paiement=_QS(), liaisons_penalite=_QS(),
        retenues_subies=_QS([retenue]), abandons_creance=_QS([types.SimpleNamespace(montant=Decimal("500"))]),
        promesses_paiement=_QS([object()]))
    paiement.facture = facture
    mods = {
        "apps.facturation.models": types.SimpleNamespace(
            Paiement=types.SimpleNamespace(STATUTS_NON_COMPTES=("rejete",), objects=types.SimpleNamespace(filter=lambda **k: _QS())),
            decomposition_du=lambda f: None),
        "apps.ventes.domain.annulation_facture": types.SimpleNamespace(stock_a_rendre_de_la_vente=lambda f, s: {}),
        "core.formats_fr": types.SimpleNamespace(formater_montant=lambda m, devise="MAD", espace=" ": f"{m:.2f} MAD"),
        "apps.ventes.utils.references": types.SimpleNamespace(next_reference=lambda *a, **k: "REC-0008"),
    }
    sauve = {k: sys.modules.get(k) for k in mods}
    sys.modules.update(mods)
    try:
        arbre = ast.parse(SUPPR.read_text(encoding="utf-8"))
        noms = {"inventaire", "effet", "changements", "effet_paiement", "_phrase_quittance", "_mad", "_compte", "_date_fr"}
        ns = {"Decimal": Decimal, "_SUFFIXE": re.compile(r"-(\d+)$"), "phrase_numero": lambda f, cle="facture": "(numérotation)"}
        exec(compile(ast.Module([n for n in arbre.body if isinstance(n, ast.FunctionDef) and n.name in noms], []), str(SUPPR), "exec"), ns)
        ns["phrase_numero"] = lambda f, cle="facture": "(numérotation)"
        inv = ns["inventaire"](facture)
        texte_effet = ns["effet"](facture, inv)
        changes = ns["changements"](facture, inv)
        facture.statut = St.BROUILLON  # branche simple du jumeau (statut inchangé)
        texte_jumeau = ns["effet_paiement"](paiement)
    finally:
        for k, v in sauve.items(): sys.modules.pop(k, None) if v is None else sys.modules.__setitem__(k, v)
    motifs = {"retenue": r"retenue", "abandon": r"abandon", "promesse": r"promesse", "quittance": r"quittance|REC-0007"}
    tout = texte_effet + " " + repr(changes)
    absents = [k for k, m in motifs.items() if not re.search(m, tout, re.I)]
    jumeau = [k for k, m in motifs.items() if re.search(m, texte_jumeau, re.I)]
    cascade = {c: _on_delete_vers_facture(c) for c in ("RetenueSubie", "AbandonCreance", "PromessePaiement")}
    return {"repro": set(absents) == set(motifs) and {"retenue", "quittance"} <= set(jumeau)
                     and all(v == "CASCADE" for v in cascade.values()), "observe": {
        "methode": "rejeu + lecture", "effet": texte_effet, "changes": changes, "cles_inventaire": sorted(inv),
        "non_annonces_ni_journalises": absents, "effet_paiement_jumeau": texte_jumeau, "jumeau_annonce": jumeau,
        "on_delete_vers_facture": cascade}}
