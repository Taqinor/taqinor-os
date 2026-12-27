# flake8: noqa  (sonde APOD « passe-outre du directeur » : vraies routes, base jetable + lecture de la page client)
"""C-APOD-004 — un devis ACCEPTÉ modifié sur place (passe-outre) : aucun instantané de configuration n'est pris (ni
avant ni après le geste) et le PDF client /proposal imprime toujours « Accepté le … par … » sur le contenu NOUVEAU.

Devis accepté, `replace-lines` avec « Passer outre », puis trois faits : (1) un instantané de la version acceptée
existe-t-il ? (2) les données du PDF (`build_quote_data`) portent-elles la mention de la modification ? (3) la PAGE
CLIENT (`apps/web/src/pages/proposition/[...token].astro` et les modules qu'elle importe) lit-elle la date de
modification que l'API publique sert (`modifie_apres_acceptation`, D-APOD-3 : « le PDF et la page client ») ?
`repro` = le défaut ENTIER : il reste True tant qu'UN des trois manque."""
SONDE = {"constat": "C-APOD-004", "sha": "1a7cf659e",
         "attendu": "accepté : debut_de_geste_devis → None, capturer (avant_correction / envoye) → None, 0 instantané ; "
                    "tampon d'acceptation rendu ; le builder lit le devis courant"}
import pathlib, re, runpy

RACINE = pathlib.Path(__file__).resolve().parents[4]
PAGE = RACINE / "apps/web/src/pages/proposition/[...token].astro"
CLE = "modifie_apres_acceptation"
# `.` ne traverse les lignes que dans un bloc ; `image/*` n'ouvre pas de commentaire.
COMMENTAIRES = re.compile(r"(?<![\w/\"'])/\*(?s:.*?)\*/|<!--(?s:.*?)-->|^[ \t]*//[^\n]*", re.M)
LECTURE = re.compile(r"\.%s\b|\[['\"]%s['\"]\]|\{[^{}]*\b%s\b[^{}]*\}\s*=(?!=)" % (CLE, CLE, CLE))


def _page_lit_la_date():
    """(lue ?, fichiers examinés) ; `None` si la page n'est pas lisible ici."""
    if not PAGE.is_file():
        return None, []
    a_voir, vus = [PAGE], []
    while a_voir:
        f = a_voir.pop()
        if f in vus:
            continue
        vus.append(f)
        texte = f.read_text(encoding="utf-8")
        code = COMMENTAIRES.sub("", texte)
        if LECTURE.search(code):
            return True, [f.name]
        for cible in re.findall(r"(?:from|import)\s+['\"](\.{1,2}/[^'\"]+)['\"]", code):
            base = (f.parent / cible)
            for essai in (base, *(base.parent / (base.name + e) for e in (".ts", ".tsx", ".js", ".mjs", ".astro"))):
                if essai.is_file() and essai.suffix != ".json":
                    a_voir.append(essai.resolve())
                    break
    return False, [f.name for f in vus]


def sonde(ctx=None):
    O = runpy.run_path(str(pathlib.Path(__file__).with_name("_apod.py")))
    from apps.ventes.models import ConfigurationDevisSnapshot, Devis
    from apps.ventes.quote_engine.builder import build_quote_data

    B = O["BASE"]
    s = O["societe"]()
    directeur = O["utilisateur"](s, "admin")
    api = O["Api"](directeur)
    p = O["produit"](s, stock=50)
    ond = O["produit"](s, stock=5, prix="5000", prix_achat="3000")
    ond.nom = "Onduleur réseau 10 kW"  # le PDF à options refuse un devis sans onduleur
    ond.save(update_fields=["nom"])
    d = O["devis"](s, directeur, lignes=[(p, 10, 1000), (ond, 1, 5000)])
    with O["stockage"]():
        geste = api.post(B + "devis/%d/replace-lines/" % d.pk, {"lignes": [
            {"produit": p.pk, "designation": p.nom, "quantite": "8", "prix_unitaire": "1000", "remise": "0",
             "taux_tva": "20"},
            {"produit": ond.pk, "designation": ond.nom, "quantite": "1", "prix_unitaire": "5000", "remise": "0",
             "taux_tva": "20"}]}, passer=True)
        donnees = build_quote_data(Devis.objects.get(pk=d.pk))
    instantanes = ConfigurationDevisSnapshot.objects.filter(devis=d).count()
    mention_pdf = {k: v for k, v in donnees.items() if "modifi" in k and v}
    lue, fichiers = _page_lit_la_date()
    serveur_corrige = instantanes >= 1 and bool(mention_pdf)
    observe = {"methode": "replace-lines réel + build_quote_data + lecture de la page publique",
               "geste": O["corps"](geste)["code"], "instantanes_de_la_version_acceptee": instantanes,
               "tampon_accepte_par": str(donnees.get("accepte_par_nom")), "mention_de_modification_au_PDF": mention_pdf,
               "serveur_et_PDF_corriges": serveur_corrige,
               "page_client_lit_la_date_de_modification": lue, "fichiers_examines": fichiers}
    if geste.status_code >= 300:
        return {"repro": False, "observe": observe}
    if serveur_corrige and lue is None:
        raise RuntimeError("serveur et PDF corrigés, mais apps/web n'est pas lisible ici (mode conteneur : non monté) — "
                           "la page client ne peut pas être jugée : rejouer avec --local. " + str(observe))
    observe["reste"] = None if serveur_corrige and lue else (
        "page client : la date de modification n'est pas affichée" if serveur_corrige else "serveur / PDF")
    return {"repro": not (serveur_corrige and lue), "observe": observe}
