# flake8: noqa  (sonde hôte PF16 « devis depuis le 11/11 », groupe ADNV — node sur le vrai module, sans navigateur)
"""C-ADNV-026 — « Revenir à cette version » (HistoriqueConfiguration) est caché au Directeur sur un devis accepté /
refusé / expiré en vigueur, alors que la même page lui ouvre BOQ électrique et lots (« le directeur peut tout »,
03/12/2026) et que le retour passe par l'enregistrement normal (`usePersistanceDevis.revenirAVersion` → persisterDevis,
qui demande le passe-outre). Copie hors dépôt du VRAI `frontend/src/features/ventes/devisStatuts.js` (sans import),
exécutée par `node` : `peutEditerDevis(accepte)` vs `peutEditerDevis(accepte, {estDirecteur:true})` ; lecture des
appels réels dans `pages/ventes/generator/BlocsEditionComplete.jsx` (et jumeaux CRM). Mutant : l'appel de
`peutRevenir` reçoit `{ estDirecteur }` → bouton servi au Directeur → repro False."""
SONDE = {"constat": "C-ADNV-026", "sha": "5fa95dbf6",
         "attendu": "peutRevenir = peutEditerDevis(editDevis) = false pour un accepté ouvert par le Directeur ; "
                    "BOQ/lots = peutEditerDevis(editDevis, {estDirecteur}) = true"}
import json, pathlib, re, shutil, subprocess, sys, tempfile
RACINE = pathlib.Path(__file__).resolve().parents[4]
FRONT = RACINE / "frontend/src"
STATUTS = FRONT / "features/ventes/devisStatuts.js"
BLOCS = FRONT / "pages/ventes/generator/BlocsEditionComplete.jsx"
JUMEAUX = [FRONT / "features/crm/workspace/DevisTab.jsx", FRONT / "pages/crm/leads/LeadDevisPanel.jsx",
           FRONT / "pages/ventes/generator/ControleBatteriesDepart.jsx"]


def sonde(ctx=None):
    if shutil.which("node") is None:
        return "STATIQUE — node absent"
    with tempfile.TemporaryDirectory() as tmp:
        copie = pathlib.Path(tmp) / "devisStatuts.mjs"
        copie.write_text(STATUTS.read_text(encoding="utf-8"), encoding="utf-8")
        script = pathlib.Path(tmp) / "jouer.mjs"
        script.write_text(
            "import { peutEditerDevis } from './devisStatuts.mjs'\n"
            "const accepte = { id: 1, statut: 'accepte', is_active: true, modifiable: false }\n"
            "console.log(JSON.stringify({ sans_directeur: peutEditerDevis(accepte),"
            " directeur: peutEditerDevis(accepte, { estDirecteur: true }) }))\n", encoding="utf-8")
        sortie = subprocess.run(["node", str(script)], capture_output=True, text=True, timeout=60)
    verdicts = json.loads(sortie.stdout.strip().splitlines()[-1])
    blocs = BLOCS.read_text(encoding="utf-8")
    appel_revenir = re.search(r"peutRevenir=\{([^}]*\}?)\}", blocs).group(1)
    appels_boq_lots = re.findall(r"modifiable=\{(peutEditerDevis\([^)]*\))\}", blocs)
    jumeaux = {str(p.relative_to(RACINE)).replace("\\", "/"): [f"l.{i}: {l.strip()[:90]}" for i, l in
               enumerate(p.read_text(encoding="utf-8").splitlines(), 1) if re.search(r"peutEditerDevis\([^,)]*\)", l)]
               for p in JUMEAUX}
    mutant = verdicts["directeur"]  # appel corrigé : peutEditerDevis(editDevis, { estDirecteur })
    repro = (verdicts["sans_directeur"] is False and verdicts["directeur"] is True and "estDirecteur" not in appel_revenir
             and all("estDirecteur" in a for a in appels_boq_lots) and mutant is True)
    return {"repro": repro, "observe": {"methode": "rejeu node + lecture", "peutEditerDevis_accepte": verdicts,
            "appel_peutRevenir": appel_revenir, "appels_boq_lots": appels_boq_lots, "jumeaux_sans_estDirecteur": jumeaux,
            "mutant_bouton_servi_au_directeur": mutant}}


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    print(json.dumps(sonde(), ensure_ascii=False, default=str))
