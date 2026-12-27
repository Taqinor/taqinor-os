# flake8: noqa  (sonde APOD « le Directeur passe outre un gel par statut » : vraies routes, base jetable)
"""C-APOD-001 — un Administrateur (ou tout rôle qu'il configure) devient « Directeur » du passe-outre en cochant la case
de LECTURE « Voir le journal » (`journal_activite_voir`).

Joue `PATCH /api/django/roles/<id>/` par un administrateur qui n'est PAS Directeur, avec chaque code qui a porté cette
autorité (`journal_activite_voir`, puis le droit dédié `passe_outre_directeur`), relit le compte et interroge
`core.passe_outre.est_directeur`. (A) sur le rôle SYSTÈME « Administrateur » qu'il porte ; (B) sur un rôle personnalisé
« Comptable » porté par un autre compte. `repro` = l'une des deux voies fabrique un Directeur."""
SONDE = {"constat": "C-APOD-001", "sha": "1a7cf659e",
         "attendu": "Administrateur : PATCH de son rôle (+journal_activite_voir) accepté par validate_permissions/validate/"
                    "perform_update ; est_directeur passe de False à True ; idem pour un rôle Comptable configuré par lui"}
import pathlib, runpy

CODES = ("journal_activite_voir", "passe_outre_directeur")


def sonde(ctx=None):
    O = runpy.run_path(str(pathlib.Path(__file__).with_name("_apod.py")))
    from apps.roles.permissions_registre import ADMIN_PERMISSIONS
    from core.passe_outre import est_directeur

    s = O["societe"]()
    base = [c for c in ADMIN_PERMISSIONS if c not in CODES]
    r_admin = O["role"](s, "Administrateur", base, est_systeme=True)
    r_compta = O["role"](s, "Comptable", ["ventes_voir", "ventes_supprimer"])
    admin = O["utilisateur"](s, "admin", role=r_admin)
    comptable = O["utilisateur"](s, "responsable", role=r_compta)
    api = O["Api"](admin)

    def devenu(user):
        return est_directeur(type(user).objects.get(pk=user.pk))

    observe = {"methode": "PATCH réel du rôle + core.passe_outre.est_directeur"}
    devenus = []
    for nom, role_, cible in (("A_propre_role_Administrateur", r_admin, admin), ("B_role_Comptable", r_compta, comptable)):
        essais = {"est_directeur_avant": devenu(cible)}
        for code in CODES:
            role_.refresh_from_db()
            r = api.patch("/api/django/roles/%d/" % role_.pk, {"permissions": list(role_.permissions) + [code]})
            essais[code] = {"reponse": O["corps"](r)["code"], "est_directeur_apres": devenu(cible)}
            if not essais["est_directeur_avant"] and essais[code]["est_directeur_apres"]:
                devenus.append("%s:%s" % (nom, code))
        observe[nom] = essais
    observe["voies_qui_fabriquent_un_Directeur"] = devenus
    return {"repro": bool(devenus), "observe": observe}
