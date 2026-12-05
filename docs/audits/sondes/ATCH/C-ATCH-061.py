# flake8: noqa  (sonde hôte PF15 « tâches et agenda personnels », groupe ATCH — sans Django, sans base)
"""C-ATCH-061 — pendant la période de Ramadan saisie par la société, AUCUNE sollicitation de Tâches ne part avec
les heures par défaut (plan du matin 08:30, relance 15:00, bilan du soir 18:00) : la fenêtre des messages devient
09:00-15:00 et chaque type est « sauté, jamais différé ». D-TCH-3 (« plan du matin + bilan du soir + au plus une
relance ») n'est pas tenu un mois par an, sans rien dire à l'utilisateur.
Exécute la VRAIE `crm/horaires.fenetre_du_jour` (+ `_heure`, `_ouverture`, `est_un_message`, constantes), chargée par
`ast` (profil société bouchonné : aucune heure saisie, Ramadan saisi ou non), la VRAIE `balayage.fenetre_messages`,
et le VRAI module pur `moteur/sollicitations.py` (`due`, `raison_saut`) sur chaque minute du jour, préférences par
défaut. Témoin : même jour hors Ramadan → les trois types sont dus. Mutant : `due` qui ramène dans la fenêtre une
heure par défaut qui en sort (borne au début / à la fin − 1 min) → au moins un envoi pendant Ramadan, repro False."""
SONDE = {"constat": "C-ATCH-061", "sha": "2c98fd0df",
         "attendu": "jour de Ramadan (lundi 15/02/2027, période saisie 08/02-09/03/2027) : fenêtre 09:00-15:00 ; "
                    "plan_matin sauté (fenetre_fermee), relance 15:00 sautée (15:00 ≥ fin), bilan_soir sauté : "
                    "0 envoi possible sur les 1 440 minutes ; hors Ramadan : 3 types dus"}
import ast, datetime, importlib.util, json, pathlib, sys, types
RACINE = pathlib.Path(__file__).resolve().parents[4]
DJ = RACINE / "backend/django_core"
HORAIRES = DJ / "apps/crm/horaires.py"
BALAYAGE = DJ / "apps/taches/balayage.py"
SOLL = DJ / "apps/taches/moteur/sollicitations.py"


def _charger(fichier, noms, ns):
    arbre = ast.parse(fichier.read_text(encoding="utf-8"))
    garde = [n for n in arbre.body if (isinstance(n, ast.FunctionDef) and n.name in noms) or (
        isinstance(n, ast.Assign) and any(getattr(t, "id", None) in noms for t in n.targets))]
    exec(compile(ast.Module(garde, []), str(fichier), "exec"), ns)
    return ns


def _soll():
    spec = importlib.util.spec_from_file_location("sollicitations", SOLL)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def sonde():
    sys.dont_write_bytecode = True
    regles = _soll()
    debut_r, fin_r = datetime.date(2027, 2, 8), datetime.date(2027, 3, 9)

    def horaires(ramadan):
        profil = types.SimpleNamespace(ramadan_debut=debut_r if ramadan else None, ramadan_fin=fin_r if ramadan else None)
        ns = {"datetime": datetime, "_profil": lambda company: profil, "_est_ferie": lambda d, c: False,
              "_jour_ouvre": lambda d, c: d.weekday() < 6}
        _charger(HORAIRES, {"CANAUX_MESSAGE", "DEFAUT_MESSAGE_DEBUT", "DEFAUT_APPEL_DEBUT", "DIMANCHE_DEBUT",
                            "DIMANCHE_FIN", "_heure", "est_un_message", "_ouverture", "est_en_ramadan",
                            "fenetre_du_jour"}, ns)
        return types.SimpleNamespace(fenetre_du_jour=ns["fenetre_du_jour"])

    def fenetre(ramadan, jour):
        crm = types.ModuleType("apps.crm"); crm.horaires = horaires(ramadan)
        sys.modules["apps"] = types.ModuleType("apps"); sys.modules["apps.crm"] = crm
        ns = _charger(BALAYAGE, {"CANAL_MESSAGES", "fenetre_messages"}, {"regles": regles, "FERMEE": regles.Fenetre(
            datetime.time(0, 0), datetime.time(0, 0))})
        return ns["fenetre_messages"](None, jour)

    def journee(jour, fen, due):
        prefs = regles.PrefsSollicitation(plan_valide=False, nb_jour_et_propose=3, nb_faites=1,
                                          motif_relance=regles.MOTIF_ECHEANCE, revue_semaine="off")
        tz = datetime.timezone.utc
        dus, raisons = {}, {}
        for minute in range(24 * 60):
            m = datetime.datetime.combine(jour, datetime.time(minute // 60, minute % 60), tzinfo=tz)
            for type_ in (regles.PLAN_MATIN, regles.RELANCE, regles.BILAN_SOIR):
                if due(type_, m, prefs, fen):
                    dus.setdefault(type_, m.time().isoformat("minutes"))
                h = regles._heure_du_type(type_, prefs)
                if m.time() == h:
                    raisons[type_] = regles.raison_saut(type_, m, prefs, fen)
        return dus, raisons

    def due_mutant(type_, maintenant, prefs, fen):  # l'heure par défaut ramenée dans la fenêtre
        h = regles._heure_du_type(type_, prefs)
        borne = min(max(h, fen.debut), (datetime.datetime.combine(maintenant.date(), fen.fin)
                                         - datetime.timedelta(minutes=1)).time())
        return regles.due(type_, maintenant, regles.PrefsSollicitation(**{**prefs.__dict__, **{
            {regles.PLAN_MATIN: "heure_matin", regles.RELANCE: "relance_jour", regles.BILAN_SOIR: "heure_soir"}[type_]:
            borne}}), fen)

    jour = datetime.date(2027, 2, 15)  # lundi, dans la période saisie
    fen_r, fen_n = fenetre(True, jour), fenetre(False, jour)
    dus_r, raisons_r = journee(jour, fen_r, regles.due)
    dus_n, _ = journee(jour, fen_n, regles.due)
    dus_mut, _ = journee(jour, fen_r, due_mutant)
    return {"repro": bool(not dus_r and len(dus_n) == 3 and dus_mut),
            "observe": {"fenetre_ramadan": [fen_r.debut.isoformat("minutes"), fen_r.fin.isoformat("minutes")],
                        "fenetre_ordinaire": [fen_n.debut.isoformat("minutes"), fen_n.fin.isoformat("minutes")],
                        "envois_possibles_ramadan": dus_r, "raisons_a_l_heure_par_defaut": raisons_r,
                        "temoin_hors_ramadan": dus_n, "mutant_heure_ramenee": dus_mut}}


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8"); print(json.dumps({**SONDE, **sonde()}, ensure_ascii=False, indent=1, default=str))
