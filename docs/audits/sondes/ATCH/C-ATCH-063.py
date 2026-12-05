# flake8: noqa  (sonde hôte PF15 « tâches et agenda personnels », groupe ATCH — sans base, Django importé pour Q seulement)
"""C-ATCH-063 — un rappel posé à un instant DÉJÀ PASSÉ de plus de 2 h est accepté (« Rappel posé … », 201, aucun
avertissement : seul `hors_fenetre` existe) puis le balayage suivant le classe `manque` : il ne sonne jamais et
l'écran a dit « posé ». Cas réels : ancre « 1 jour avant l'échéance » sur une tâche à échéance aujourd'hui (→ hier),
ou heure du matin choisie l'après-midi pour « Le jour même ».
Exécute les VRAIES `rappels._jour`, `_jour_du_rappel`, `_verrouiller_tache`, `_verifier_plafonds`, `_creer`
(services/rappels.py) et `balayage._instant_q`, `_rappels_dus`, `_isoler`, `_envoyer_rappels`, avec l'ORM en
mémoire de la sonde C-ATCH-040 (chargée comme bibliothèque). Témoin : un rappel posé dans 1 h part bien à son
heure. Mutant : `_jour_du_rappel` qui refuse (400) un jour antérieur à aujourd'hui → la pose échoue, repro False."""
SONDE = {"constat": "C-ATCH-063", "sha": "2c98fd0df",
         "attendu": "05/12 11:00 : rappel ancré echeance −1 j à 09:00 sur une tâche à échéance le 05/12 → jour 04/12, "
                    "créé en_attente ; balayage de 11:01 → statut manque, 0 notification ; témoin 05/12 12:00 envoyé"}
import datetime, importlib.util, json, pathlib, sys, types
HERE = pathlib.Path(__file__).resolve().parent


def _lib():
    spec = importlib.util.spec_from_file_location("c_atch_040", HERE / "C-ATCH-040.py")
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def sonde(mutant=False):
    sys.dont_write_bytecode = True
    L = _lib()
    APP, QS, Tache, Q = L.APP, L.QS, L.Tache, L.Q
    choix = {"__name__": "choix"}
    exec(compile((APP / "choix.py").read_text(encoding="utf-8"), "choix.py", "exec"), choix)
    StatutTache, StatutRappel = choix["StatutTache"], choix["StatutRappel"]
    TACHES, RAPPELS, NOTIFS = [], [], []
    user = types.SimpleNamespace(pk=5, id=5, company_id=1, company=types.SimpleNamespace(pk=1), is_active=True)
    vivantes = lambda *a, **k: QS(t for t in TACHES if not t.is_deleted)

    class Mgr:
        def __getattr__(self, nom): return getattr(QS(RAPPELS), nom)
        def create(self, **kw):
            r = types.SimpleNamespace(pk=100 + len(RAPPELS), statut=StatutRappel.EN_ATTENTE, **kw)
            r.tache_id, r.proprietaire_id = r.tache.pk, r.proprietaire.pk
            RAPPELS.append(r); return r
    Rappel = types.SimpleNamespace(objects=Mgr())
    import contextlib
    commun = {"StatutTache": StatutTache, "StatutRappel": StatutRappel,
              "transaction": types.SimpleNamespace(atomic=lambda *a, **k: contextlib.nullcontext()),
              "Http404": type("Http404", (Exception,), {}), "refus_etat": lambda d: RuntimeError(d)}
    remplacer = None
    if mutant:
        remplacer = ("    if not ancre:\n", "    if (jour or base_du(tache, ancre, decalage_jours)) < AUJOURDHUI:\n"
                     "        raise serializers.ValidationError({'jour': ['Ce jour est passé.']})\n    if not ancre:\n")
    from rest_framework import serializers  # noqa: F401 — l'exception levée par les vraies fonctions
    rap = L._charger(APP / "services/rappels.py", {"_jour", "_jour_du_rappel", "_verrouiller_tache", "_verifier_plafonds",
                     "_creer", "MAX_PAR_TACHE", "MAX_PAR_COMPTE", "DECALAGE_MIN", "DECALAGE_MAX", "STATUTS_CLOS",
                     "MESSAGE_DATE", "jour_dans_bornes"},
                     dict(commun, datetime=datetime, serializers=serializers, AncreRappel=choix["AncreRappel"],
                          Rappel=Rappel, MESSAGE_DATE="Date invalide.", DECALAGE_MIN=-7, DECALAGE_MAX=0, jour_dans_bornes=lambda j: True,
                          AUJOURDHUI=datetime.date(2026, 12, 5),
                          base_du=lambda t, a, d: getattr(t, a) + datetime.timedelta(days=int(d)) if a else None,
                          ReglagesRythme=types.SimpleNamespace(objects=types.SimpleNamespace(
                              select_for_update=lambda: types.SimpleNamespace(filter=lambda **k: QS()))),
                          taches_de=vivantes, rappels_de=lambda u: QS(RAPPELS)), remplacer)
    MAINTENANT = datetime.datetime(2026, 12, 5, 11, 1)
    bal = L._charger(APP / "balayage.py", {"RETARD_MANQUE", "CHARGEMENT_RAPPEL", "LIEN_AUJOURDHUI", "_instant_q",
                     "_rappels_dus", "_isoler", "_envoyer_rappels"},
                     dict(commun, datetime=datetime, Q=Q, Rappel=Rappel, logger=types.SimpleNamespace(error=print),
                          timezone=types.SimpleNamespace(now=lambda: MAINTENANT), _comptes_admis=lambda ids: set(ids),
                          sel=types.SimpleNamespace(reglages_de=lambda u: None, compter_journee=lambda u, j: 0),
                          format_heure_dite=str, texte=lambda *a: "Rappel", _variante=lambda m: 0, _nommer=lambda r: None,
                          EventType=types.SimpleNamespace(TACHES_RAPPEL="taches_rappel"),
                          notify=lambda u, ev, titre, **k: NOTIFS.append(dict(evenement=ev, **k))))
    J = datetime.date(2026, 12, 5)
    T = Tache(pk=10, company_id=1, proprietaire=user, statut=StatutTache.A_FAIRE, echeance=J, jour_prevu=None,
              is_deleted=False, lock_version=1, recurrence_id=None, parent=None)
    TACHES.append(T)
    try:
        passe, _q = rap["_creer"](user, T, heure=datetime.time(9, 0), jour=None, ancre="echeance", decalage_jours=-1,
                                  source="manuel")
    except Exception as exc:  # mutant : refus à la pose
        passe = types.SimpleNamespace(jour=None, statut=f"refusé : {type(exc).__name__} {exc}")
    temoin, _q = rap["_creer"](user, T, heure=datetime.time(12, 0), jour=J, ancre="", decalage_jours=0, source="manuel")
    bilan_1101 = bal["_rappels_dus"](1, MAINTENANT)
    notifs_1101 = len(NOTIFS)
    bilan_1200 = bal["_rappels_dus"](1, datetime.datetime(2026, 12, 5, 12, 0))
    return {"repro": bool(passe.statut == StatutRappel.MANQUE and notifs_1101 == 0 and temoin.statut == StatutRappel.ENVOYE),
            "observe": {"rappel_ancre_jour": passe.jour, "rappel_ancre_statut": passe.statut,
                        "balayage_11h01": bilan_1101, "notifications_11h01": notifs_1101,
                        "temoin_12h00_statut": temoin.statut, "balayage_12h00": bilan_1200}}


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    reel, mut = sonde(), sonde(mutant=True)
    print(json.dumps({**SONDE, "repro": reel["repro"] and not mut["repro"], "observe": reel["observe"],
                      "mutant": mut["observe"]}, ensure_ascii=False, indent=1, default=str))
