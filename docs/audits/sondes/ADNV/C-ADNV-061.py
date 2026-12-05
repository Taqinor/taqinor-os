# flake8: noqa  (sonde hôte PF16, groupe ADNV — sans Django, sans base)
"""C-ADNV-061 — le PDF C&I imprime la capacité UTILE de la batterie (« batterie de 41,5 kWh utiles », « 1 batterie de
14,4 kWh utiles ») alors que la décision du 04/12/2026 (docs/claude-memory/page-client-batteries-0412.md) dit :
« Capacity shown to the client = NOMINAL … never the usable … any client-facing battery label reads the fiche's
kwh_nominal ». Exécute les VRAIES ``quote_engine/ci/mentions.py::valeur_option_avec`` (phrase de l'option « avec » des
pages C&I), ``::TEXTES_DEPART_UNE_BATTERIE`` (phrase « démarrer avec une seule batterie ») et
``quote_engine/industriel/finance_deux.py::_titre_option`` (carte « Option 2 » de la page finance à deux options),
modules importés tels quels. Banque : 9 × Dyness 5,12 kWh nominal, DoD 90 % → 41,47 kWh utiles ; 1 × 16 kWh → 14,4.
Mutant : la même phrase lue sur le nominal (9 × 5,12 = 46,08) → « 46,1 kWh »."""
SONDE = {"constat": "C-ADNV-061", "sha": "5fa95dbf6",
         "attendu": "texte client « Batterie de 41,5 kWh utiles », carte « batterie de 41,5 kWh utiles », départ "
                    "« 1 batterie de 14,4 kWh utiles » ; nominal (46,1 / 16) jamais imprimé"}
import json, pathlib, sys
RACINE = pathlib.Path(__file__).resolve().parents[4]
sys.path.insert(0, str(RACINE / "backend/django_core"))
import apps.ventes.quote_engine.ci.mentions as mentions  # noqa: E402
import apps.ventes.quote_engine.industriel.finance_deux as finance_deux  # noqa: E402

NOMINAL_MODULE, N, DOD = 5.12, 9, 0.90
utile = round(NOMINAL_MODULE * N * DOD, 2)
d = {"langue": "fr", "puissance_kwc_avec": 60, "etude": {"etude_ci": {"option_avec": {
    "economie_annuelle_mad": 52000, "retour_simple_ans": 5.2,
    "bilan": {"batterie": {"capacite_utile_kwh": utile, "restitue_kwh_an": 12500}}}}}}
valeur = mentions.valeur_option_avec(d)
d["ind_synthese"] = {"option_batterie": {"valeur_chiffree": valeur}}
carte = finance_deux._titre_option(d, {"cle": "avec"}, lambda k, fr, **kw: fr.format(**kw))
depart = mentions.TEXTES_DEPART_UNE_BATTERIE["debut"]["fr"].format(
    n=12, panneaux="panneaux", kwc="8,58", kwh="14,4", prix="98 000", base="TTC", remise="")
texte = valeur["textes"]["fr"]
mutant = texte.replace(f"{utile:.1f}".replace(".", ","), f"{NOMINAL_MODULE * N:.1f}".replace(".", ","))
repro = ("41,5 kWh utiles" in texte and "41,5&#160;kWh utiles" in carte[1]
         and "14,4 kWh utiles" in depart and "46,1" not in texte)
print(json.dumps({"constat": SONDE["constat"], "repro": repro, "nominal_kwh": round(NOMINAL_MODULE * N, 2),
                  "utile_kwh": utile, "texte_option_avec": texte, "carte_option_2": carte,
                  "texte_depart_une_batterie": depart, "mutant_nominal": mutant}, ensure_ascii=True, indent=1))
