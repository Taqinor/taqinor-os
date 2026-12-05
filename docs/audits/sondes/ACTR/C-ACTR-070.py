# flake8: noqa  (sonde hôte PF14 « dossier contractuel du chantier », groupe ACTR — sans base)
"""C-ACTR-070 — client du chantier changé (A → B) : le lien de l'acte de B part au WhatsApp de A.
Exécute les VRAIS `liens.telephone_du_client`, `liens.envoyable`, `liens.signable_a_distance`
(apps/documents/contrats/liens.py), `contenu._bloc_client` (identité imprimée), `ventes/utils/whatsapp.py::
devis_recipient_phone` + `build_wa_url` et `ventes/utils/phone.py::normalize_phone_e164` (modules réels chargés par
chemin), `documents/builders.py::_client_block` chargé par `ast`. Seuls `django.utils.timezone` et les paquets `apps.*`
sont bouchonnés. Scénario : vente acceptée par le lead de M. Alaoui (WhatsApp 0661…), le chantier passe au client
Mme Bennani (téléphone 0662…) — champ `client` écrivable du chantier (installations/serializers.py, same_company_fields),
contrat émis au nom de Mme Bennani. Mutant : `telephone_du_client` qui lit d'abord le client DU CHANTIER → 0662…,
repro False."""
SONDE = {"constat": "C-ACTR-070", "sha": "ce5238539",
         "attendu": "identité imprimée = Mme Bennani ; numéro retenu = celui du lead de M. Alaoui (212661…) ; "
                    "wa.me vers 212661… ; acte signable à distance (nom tapé libre) par le destinataire"}
import ast, importlib.util, json, pathlib, sys, types
RACINE = pathlib.Path(__file__).resolve().parents[4]
DJ = RACINE / "backend/django_core"
CTR = DJ / "apps/documents/contrats"


def _module(nom, fichier):
    spec = importlib.util.spec_from_file_location(nom, fichier)
    m = importlib.util.module_from_spec(spec); sys.modules[nom] = m; spec.loader.exec_module(m); return m


def _paquet(nom, chemin=None):
    p = types.ModuleType(nom); p.__path__ = [str(chemin)] if chemin else []; sys.modules[nom] = p; return p


def sonde(ctx=None):
    sys.dont_write_bytecode = True
    cles = ("ctr", "apps", "django.utils")
    sauve = {k: v for k, v in sys.modules.items() if k.startswith(cles)}
    try:
        import django.core.signing  # réel (jamais appelé ici)
        du = types.ModuleType("django.utils"); du.timezone = types.SimpleNamespace(localtime=lambda d: d, now=lambda: None)
        sys.modules["django.utils"] = du
        _paquet("ctr", CTR); _paquet("ctr.rendu", CTR / "rendu")
        for nom, f in (("ctr.types", "types.py"), ("ctr.gabarits", "gabarits.py"), ("ctr.rendu.style", "rendu/style.py"),
                       ("ctr.rendu.libelles", "rendu/libelles.py"), ("ctr.rendu.composants", "rendu/composants.py"),
                       ("ctr.textes", "textes.py"), ("ctr.contenu", "contenu.py"), ("ctr.liens", "liens.py")):
            _module(nom, CTR / f)
        for p in ("apps", "apps.ventes", "apps.documents"):
            _paquet(p)
        _paquet("apps.ventes.utils", DJ / "apps/ventes/utils")
        _module("apps.ventes.utils.phone", DJ / "apps/ventes/utils/phone.py")
        wa = _module("apps.ventes.utils.whatsapp", DJ / "apps/ventes/utils/whatsapp.py")
        arbre = ast.parse((DJ / "apps/documents/builders.py").read_text(encoding="utf-8"))
        ns = {}
        exec(compile(ast.Module([n for n in arbre.body if isinstance(n, ast.FunctionDef) and n.name == "_client_block"], []),
                     "builders.py", "exec"), ns)
        sys.modules["apps.documents.builders"] = types.SimpleNamespace(_client_block=ns["_client_block"])
        L, K, T = sys.modules["ctr.liens"], sys.modules["ctr.contenu"], sys.modules["ctr.types"]
        ancien = types.SimpleNamespace(nom="Alaoui", prenom="Karim", telephone="0661000001", type_client="particulier")
        lead_a = types.SimpleNamespace(whatsapp="0661000001", telephone="0661000001")
        nouveau = types.SimpleNamespace(nom="Bennani", prenom="Salma", telephone="0662000002", type_client="particulier",
                                        email="", adresse="", cin="", ice="", rc="", if_fiscal="")
        devis = types.SimpleNamespace(lead=lead_a, client=ancien)
        chantier = types.SimpleNamespace(devis=devis, client=nouveau, annule=False)
        acte = types.SimpleNamespace(statut=T.EMIS, type=T.CONTRAT, chantier=chantier)
        identite = K._bloc_client(chantier)["nom_complet"]
        numero = L.telephone_du_client(chantier)
        url = wa.build_wa_url(numero, "x")
        # Mutant : le client du chantier d'abord.
        def mutant(ch):
            for n in (getattr(ch.client, "telephone", ""), wa.devis_recipient_phone(ch.devis)):
                if n and sys.modules["apps.ventes.utils.phone"].normalize_phone_e164(n):
                    return n
            return ""
        numero_mutant = mutant(chantier)
        obs = {"methode": "rejeu", "identite_imprimee": identite, "telephone_client_du_chantier": nouveau.telephone,
               "numero_retenu": numero, "wa_url": url, "envoyable": L.envoyable(acte),
               "signable_a_distance": L.signable_a_distance(acte), "mutant_numero": numero_mutant}
    finally:
        for k in [k for k in sys.modules if k.startswith(cles)]:
            sys.modules.pop(k, None)
        sys.modules.update(sauve)
    repro = (identite == "Salma Bennani" and numero == "0661000001" and "212661000001" in (url or "")
             and obs["signable_a_distance"] and numero_mutant == "0662000002")
    return {"repro": repro, "observe": obs}


if __name__ == "__main__":
    print(json.dumps(sonde(), ensure_ascii=False, default=str, indent=1))
