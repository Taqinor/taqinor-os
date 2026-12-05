# flake8: noqa  (sonde hôte PF15 « tâches et agenda personnels », groupe ATCH — sans Django, sans base)
"""C-ATCH-008 — « Tout effacer » laisse en cache 15 min l'index des agendas externes (adresse-clé comprise) et leur texte :
la journée relue juste après montre encore les rendez-vous des agendas effacés.
Exécute les VRAIES `_effacer_tout` (+ ORDRE_EFFACEMENT, `_lignes_du_compte`) de `apps/taches/services/donnees.py`, les
VRAIES `cle_cache`, `lire_agenda_externe`, `_poser_etat`, `oublier`, `cle_index`, `agendas_actifs`, `oublier_index` de
`apps/taches/agenda_externe.py` et la VRAIE `rendez_vous_pour` de `apps/taches/selectors/journee.py`, chargées par `ast` ;
cache Django, ORM (AgendaExterne), téléchargement et lecture ICS bouchonnés en mémoire. Scénario : un agenda actif lu une
fois (cache chaud), puis « Tout effacer », puis relecture de la journée. Mutant (exécuté) : `_effacer_tout` suivi de
`oublier_index(user)` → agendas_actifs relit la base vide → 0 rendez-vous → repro False."""
SONDE = {"constat": "C-ATCH-008", "sha": "2c98fd0df",
         "attendu": "après _effacer_tout la base n'a plus d'agenda mais rendez_vous_pour rend encore « RDV Médecin » et "
                    "agendas_actifs rend l'adresse effacée, sans aucun appel réseau, pendant la durée du cache (15 min)"}
import ast, hashlib, json, logging, pathlib, sys, types
from collections import Counter
RACINE = pathlib.Path(__file__).resolve().parents[4]
APP = RACINE / "backend/django_core/apps/taches"


def _charger(fichier, noms, ns, constantes=()):
    arbre = ast.parse(fichier.read_text(encoding="utf-8"))
    garde = [n for n in arbre.body if (isinstance(n, ast.FunctionDef) and n.name in noms) or (
        isinstance(n, ast.Assign) and any(isinstance(c, ast.Name) and c.id in constantes for c in n.targets))]
    exec(compile(ast.Module(garde, []), str(fichier), "exec"), ns)
    return ns


class Cache(dict):
    def get(self, k, d=None): return dict.get(self, k, d)
    def set(self, k, v, t=None): self[k] = v
    def delete(self, k): self.pop(k, None)


def monde():
    base = [{"pk": 3, "company_id": 1, "proprietaire_id": 7, "url": "https://cal.example/prive-7f3a.ics", "hote": "cal.example",
             "libelle": "Perso", "actif": True, "rang": 0}]
    reseau = []

    class QS(list):
        def order_by(self, *a): return self
        def values(self, *champs): return [{c: l[c] for c in champs} for l in self]
        def delete(self):
            n = len(self)
            for l in self: base.remove(l)
            return n, ({"taches.AgendaExterne": n} if n else {})

    class AgendaExterne:
        class objects:
            @staticmethod
            def filter(company_id, proprietaire, actif):
                return QS(l for l in base if l["company_id"] == company_id and l["proprietaire_id"] == proprietaire.pk and l["actif"] == actif)
        class _base_manager:
            @staticmethod
            def filter(company_id, **k):
                return QS(l for l in base if l["company_id"] == company_id and l["proprietaire_id"] == k["proprietaire"].pk)
        def __init__(self, **k): self.__dict__.update(k)
        def save(self, update_fields=None): pass

    class Vide:
        class _base_manager:
            @staticmethod
            def filter(**k):
                return types.SimpleNamespace(delete=lambda: (0, {}), update=lambda **u: 0)

    def telecharger(url, fin=None):
        reseau.append(url)
        return "BEGIN:VEVENT RDV Médecin END:VEVENT"

    def evenements_du_texte(texte, agenda_id, du, au):
        return (types.SimpleNamespace(debut="2026-12-05T10:00", cle=f"{agenda_id}:1", titre="RDV Médecin"),) if "RDV" in texte else ()

    return base, reseau, AgendaExterne, Vide, telecharger, evenements_du_texte


def sonde(ctx=None, mutant=False):
    sys.dont_write_bytecode = True
    base, reseau, AgendaExterne, Vide, telecharger, evenements_du_texte = monde()
    cache = Cache()
    etat = types.SimpleNamespace(OK="ok", DELAI="delai")
    mods = {"apps": types.ModuleType("apps"), "apps.taches": types.ModuleType("apps.taches"),
            "apps.taches.models": types.ModuleType("apps.taches.models"),
            "apps.taches.models.agenda": types.SimpleNamespace(AgendaExterne=AgendaExterne)}
    sauve = {k: sys.modules.get(k) for k in list(mods) + ["apps.taches.agenda_externe"]}
    sys.modules.update(mods)
    try:
        ag = _charger(APP / "agenda_externe.py", {"cle_cache", "_poser_etat", "lire_agenda_externe", "oublier", "cle_index",
                                                  "agendas_actifs", "oublier_index"},
                      {"hashlib": hashlib, "cache": cache, "telecharger": telecharger, "evenements_du_texte": evenements_du_texte,
                       "Echec": type("Echec", (Exception,), {}), "EtatAgendaExterne": etat, "horloge": lambda: 0.0,
                       "logger": logging.getLogger("sonde"), "timezone": types.SimpleNamespace(now=lambda: "maintenant")},
                      constantes=("CACHE_SECONDES", "DELAI_MAX", "DELAI_ECRAN", "CLE_ECHEC"))
        module_ag = types.ModuleType("apps.taches.agenda_externe"); module_ag.__dict__.update(ag)
        sys.modules["apps.taches.agenda_externe"] = module_ag
        sys.modules["apps.taches"].agenda_externe = module_ag
        jr = _charger(APP / "selectors/journee.py", {"rendez_vous_pour"}, {"logger": logging.getLogger("sonde")})
        modeles = {cle: Vide for cle in ("geste_annulable", "suggestion_tache", "rappel", "etiquette_tache", "element_checklist",
                   "ligne_plan_jour", "revue_projet", "modele_projet", "tache", "section", "projet", "etiquette",
                   "regle_recurrence", "plan_jour", "reglages_rythme", "preference", "incitation_coach", "jeton_acces",
                   "vue_enregistree", "reglages_societe")}
        modeles["agenda_externe"] = AgendaExterne
        dn = _charger(APP / "services/donnees.py", {"_effacer_tout", "_lignes_du_compte"},
                      {"Counter": Counter, "MODELES": modeles, "_CLE_DU_MODELE": {"taches.AgendaExterne": "agenda_externe"},
                       "supprimer_notifications_du_compte": lambda u, c, t: 0, "TYPES_NOTIFICATION": ()},
                      constantes=("ORDRE_EFFACEMENT", "CHEMIN_COMPTE"))
        user = types.SimpleNamespace(pk=7, company_id=1)
        avant, _ = jr["rendez_vous_pour"](user, "2026-12-05", "2026-12-05")
        effacees = dn["_effacer_tout"](user)
        if mutant:
            ag["oublier_index"](user)
        reseau_avant = len(reseau)
        apres, libelles = jr["rendez_vous_pour"](user, "2026-12-05", "2026-12-05")
        adresses = [a.url for a in ag["agendas_actifs"](user)]
        index_en_cache = ag["cle_index"](user) in cache
    finally:
        for k, v in sauve.items(): sys.modules.pop(k, None) if v is None else sys.modules.__setitem__(k, v)
    repro = len(base) == 0 and len(apres) == 1 and bool(adresses) and len(reseau) == reseau_avant
    return {"repro": repro, "observe": {
        "methode": "rejeu", "fonctions": "donnees._effacer_tout + agenda_externe.agendas_actifs/lire_agenda_externe + journee.rendez_vous_pour",
        "rdv_avant": [e.titre for e in avant], "effacees": effacees, "lignes_AgendaExterne_en_base_apres": len(base),
        "rdv_apres_tout_effacer": [e.titre for e in apres], "libelles": libelles, "adresses_rendues_apres": adresses,
        "index_encore_en_cache": index_en_cache, "appels_reseau_total": len(reseau), "CACHE_SECONDES": ag["CACHE_SECONDES"]}}


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    r = sonde()
    m = sonde(mutant=True)
    r["observe"]["mutant_oublier_index_apres_effacement"] = {"repro": m["repro"], "rdv_apres": m["observe"]["rdv_apres_tout_effacer"]}
    print(json.dumps(r, ensure_ascii=False, indent=1))
