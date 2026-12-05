# flake8: noqa  (sonde hôte PF15 « tâches et agenda personnels », groupe ATCH — sans base, sans Django)
"""C-ATCH-062 — quand un administrateur réinitialise le mot de passe d'un compte (geste de remédiation d'un compte
compromis : « révoque TOUTES les sessions de la cible »), les jetons Tâches du compte (`flux` = calendrier abonné,
`tuile`, `capture`) restent valides, sans date d'expiration : quiconque a copié l'adresse du calendrier ou le jeton
de la tuile continue de lire les tâches privées (titres sur 14 jours, journée du jour) et de créer des tâches.
Exécute les VRAIES `authentication.services.reinitialiser_mot_de_passe` et `authentication.selectors.
revoke_user_sessions`, puis les VRAIES `auth_jeton.empreinte`, `_compte_interne_actif`, `_poser_societe`,
`_admis`, `JetonAccesAuthentication._jeton` (sous-classe `JetonFlux`), chargées par `ast` ; ORM bouchonné en
mémoire. Témoin : la session JWT de la cible est bien révoquée (blacklist). Mutant : `reinitialiser_mot_de_passe`
suivie de la révocation des jetons Tâches du compte (`revoque_le` posé) → le flux répond 404, repro False."""
SONDE = {"constat": "C-ATCH-062", "sha": "2c98fd0df",
         "attendu": "après reinitialiser_mot_de_passe(admin, cible) : UserSession révoquée + jeton de rafraîchissement "
                    "blacklisté, MAIS JetonFlux._jeton(clair) rend encore le jeton (flux 200) ; aucun champ "
                    "d'expiration sur JetonAcces"}
import ast, datetime, hashlib, hmac, json, pathlib, re, secrets, sys, types
RACINE = pathlib.Path(__file__).resolve().parents[4]
DJ = RACINE / "backend/django_core"
AUTH_JETON = DJ / "apps/taches/auth_jeton.py"


def _noeuds(fichier, noms):
    arbre = ast.parse(fichier.read_text(encoding="utf-8"))
    return [n for n in arbre.body if (isinstance(n, (ast.FunctionDef, ast.ClassDef)) and n.name in noms) or (
        isinstance(n, ast.Assign) and any(getattr(t, "id", None) in noms for t in n.targets))]


def _charger(fichier, noms, ns):
    exec(compile(ast.Module(_noeuds(fichier, noms), []), str(fichier), "exec"), ns)
    return ns


class QS(list):
    def filter(self, **kw):
        return QS(o for o in self if all(getattr(o, k.replace("__isnull", ""), None) is None if k.endswith("__isnull") and v
                                          else (getattr(o, k.replace("__isnull", ""), None) is not None if k.endswith("__isnull")
                                                else getattr(o, k, None) == v) for k, v in kw.items()))
    def select_related(self, *a): return self
    def first(self): return self[0] if self else None
    def get_or_create(self, **kw): self.append(types.SimpleNamespace(**kw)); return self[-1], True


def sonde(mutant=False):
    sys.dont_write_bytecode = True
    company = types.SimpleNamespace(pk=1, id=1, est_operationnel=True)
    cible = types.SimpleNamespace(pk=7, company_id=1, company=company, is_active=True, portee="interne",
                                  must_change_password=False, has_erp_permission=lambda d: True,
                                  set_password=lambda p: None, save=lambda update_fields=None: None, username="meryem")
    SESSIONS = QS([types.SimpleNamespace(user=cible, revoked=False, jti="j1",
                                         save=lambda update_fields=None: None)])
    OUTSTANDING, BLACKLIST = QS([types.SimpleNamespace(jti="j1")]), QS()
    clair = "tqf_" + secrets.token_urlsafe(32)
    JETONS = QS([types.SimpleNamespace(pk=40, company_id=1, company=company, proprietaire=cible, usage="flux",
                                       jeton_hash=hashlib.sha256(clair.encode()).hexdigest(), revoque_le=None,
                                       dernier_usage_le=None)])
    # modules bouchonnés lus par les imports LOCAUX des vraies fonctions
    def mod(nom, **attrs):
        m = types.ModuleType(nom); m.__dict__.update(attrs); sys.modules[nom] = m; return m
    mod("authentication"); mod("authentication.models", UserSession=types.SimpleNamespace(objects=SESSIONS))
    mod("rest_framework_simplejwt"); mod("rest_framework_simplejwt.token_blacklist")
    mod("rest_framework_simplejwt.token_blacklist.models",
        OutstandingToken=types.SimpleNamespace(objects=types.SimpleNamespace(filter=lambda jti: QS(o for o in OUTSTANDING if o.jti == jti))),
        BlacklistedToken=types.SimpleNamespace(objects=BLACKLIST))
    sel = _charger(DJ / "authentication/selectors.py", {"revoke_user_sessions"}, {})
    mod("authentication.selectors", revoke_user_sessions=sel["revoke_user_sessions"])
    mod("authentication.password_policy", validate_new_password=lambda n, c, user=None: [])
    mod("apps"); mod("apps.notifications"); mod("apps.notifications.services", notify_security_change=lambda *a: None)
    mod("apps.parametres"); mod("apps.parametres.models", SettingsAuditLog=types.SimpleNamespace(log_change=lambda **k: None))
    mod("authentication.active_company", user_can_operate=lambda u, c: True, role_dans_societe=lambda u, c: (True, None))
    mod("core"); mod("core.feature_flags", module_actif=lambda c, m: True)
    svc = _charger(DJ / "authentication/services.py", {"reinitialiser_mot_de_passe"},
                   {"timezone": types.SimpleNamespace(now=datetime.datetime.now),
                    "logger": types.SimpleNamespace(exception=print)})
    ns2 = {"re": re, "hashlib": hashlib, "hmac": hmac, "logger": None, "JetonAcces": types.SimpleNamespace(objects=JETONS),
           "authentication": types.SimpleNamespace(BaseAuthentication=object),
           "UsageJeton": types.SimpleNamespace(CAPTURE="capture", FLUX="flux", TUILE="tuile")}
    _charger(AUTH_JETON, {"DROIT", "MODULE", "PREFIXES", "FORME_CLAIR", "empreinte", "_compte_interne_actif",
                          "_poser_societe", "_admis", "JetonAccesAuthentication"}, ns2)
    ns2["UsageJeton"] = lambda v: v  # `PREFIXES[UsageJeton(self.usage)]` : la clé est la valeur
    ns2["PREFIXES"] = {"capture": "tqc_", "flux": "tqf_", "tuile": "tqt_"}
    auth = ns2["JetonAccesAuthentication"](); auth.usage = "flux"

    avant = auth._jeton(clair) is not None
    erreurs = svc["reinitialiser_mot_de_passe"](types.SimpleNamespace(company=company), cible, "Nouveau@2026!x")
    if mutant:
        for j in JETONS:
            j.revoque_le = datetime.datetime.now()
    apres = auth._jeton(clair) is not None
    source_modele = (DJ / "apps/taches/models/presence.py").read_text(encoding="utf-8")
    return {"repro": bool(avant and apres and SESSIONS[0].revoked and BLACKLIST and not erreurs),
            "observe": {"flux_admis_avant": avant, "erreurs_politique": erreurs, "session_revoquee": SESSIONS[0].revoked,
                        "jwt_blackliste": len(BLACKLIST), "flux_admis_apres_reinitialisation": apres,
                        "must_change_password": cible.must_change_password,
                        "champ_expiration_sur_JetonAcces": bool(re.search(r"expire", source_modele.split("class ReglagesSociete")[0]))}}


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    reel, mut = sonde(), sonde(mutant=True)
    print(json.dumps({**SONDE, "repro": reel["repro"] and not mut["repro"], "observe": reel["observe"],
                      "mutant_repro": mut["repro"]}, ensure_ascii=False, indent=1, default=str))
