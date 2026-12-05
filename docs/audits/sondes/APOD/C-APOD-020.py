# flake8: noqa  (sonde hôte PF13 « le Directeur passe outre un gel par statut », groupe APOD — lecture du source)
"""C-APOD-020 — un seul « Enregistrer » d'un devis figé (accepté/refusé/expiré) ouvert par le Directeur envoie jusqu'à
quatre écritures SÉPARÉES, chacune gardée côté serveur et marquée `passe_outre` : l'intercepteur pose une question PAR
requête ; rien dans `persisterDevis` ne reporte le premier « Passer outre » sur les suivantes. « Passer outre » puis
« Annuler » = lignes écrites, étude (ou registre) non écrite.

Lecture du source (pas de navigateur) :
  * `frontend/src/features/ventes/quote/hooks/usePersistanceDevis.js::persisterDevis` — ordre des appels `ventesApi.*`,
    absence de tout en-tête de passe-outre, traitement du refus de l'étude (réserve « Devis enregistré, étude non
    attachée ») ;
  * `frontend/src/api/axios.js` + `frontend/src/lib/passeOutre.js` — une question par requête (`_passeOutre` par config) ;
  * `backend/django_core/apps/ventes/views/devis_etudes.py` — les routes etude-params / overrides répondent le refus
    MARQUÉ (`_reponse_non_modifiable(..., request=request)`) ;
  * `frontend/src/pages/ventes/generator/BlocsEditionComplete.jsx` — la note promise au Directeur.
Mutant : un `persisterDevis` qui poserait `avecPasseOutre` après le premier oui → repro False."""
SONDE = {"constat": "C-APOD-020", "sha": "1a7cf659e",
         "attendu": "replaceLignesDevis → patchEtudeParams → poserOverrides → regenererOverride, en séquence, aucun "
                    "en-tête reporté ; chaque route gardée/marquée ; le refus de l'étude devient une réserve"}
import pathlib, re

RACINE = pathlib.Path(__file__).resolve().parents[4]
HOOK = RACINE / "frontend/src/features/ventes/quote/hooks/usePersistanceDevis.js"
AXIOS = RACINE / "frontend/src/api/axios.js"
LIB = RACINE / "frontend/src/lib/passeOutre.js"
ETUDES = RACINE / "backend/django_core/apps/ventes/views/devis_etudes.py"
NOTE = RACINE / "frontend/src/pages/ventes/generator/BlocsEditionComplete.jsx"


def _corps_persister(texte):
    debut = texte.index("const persisterDevis = async")
    fin = texte.index("\n  }\n", texte.index("} catch (err) {", debut))  # fin de la fonction (indentation 2)
    return texte[debut:fin]


def analyser(texte_hook):
    corps = _corps_persister(texte_hook)
    appels = [(m.start(), m.group(1)) for m in re.finditer(r"ventesApi\.(\w+)\(", corps)]
    ordre = [nom for _, nom in sorted(appels)]
    entete = bool(re.search(r"avecPasseOutre|ENTETE_PASSE_OUTRE|X-Taqinor-Passe-Outre|_passeOutre", corps))
    reserve_etude = "Devis enregistré, étude non attachée" in corps
    return corps, ordre, entete, reserve_etude


def sonde(ctx=None):
    texte = HOOK.read_text(encoding="utf-8")
    corps, ordre, entete, reserve_etude = analyser(texte)
    # chaque écriture est un `await` séquentiel (aucun Promise.all qui regrouperait les refus)
    regroupe = "Promise.all" in corps or "Promise.allSettled" in corps
    lib = LIB.read_text(encoding="utf-8")
    une_question_par_requete = ("!error.config?._passeOutre" in lib and "config._passeOutre = true" in lib)
    axios_txt = AXIOS.read_text(encoding="utf-8")
    rejeu_meme_requete = "return api(avecPasseOutre(originalRequest))" in axios_txt
    etudes = ETUDES.read_text(encoding="utf-8")
    routes_marquees = len(re.findall(r"_reponse_non_modifiable\(devis, 'ETUDE', request=request\)", etudes))
    note = re.search(r"chaque enregistrement vous demandera de passer outre", NOTE.read_text(encoding="utf-8"))
    attendus = ["replaceLignesDevis", "createDevisAtomic", "patchEtudeParams", "poserOverrides", "regenererOverride"]
    sequence_edition = [n for n in ordre if n != "createDevisAtomic"]
    # mutant : le report de l'en-tête après le premier oui
    mutant = texte.replace("const reponse = await avecRepriseEnCours(() => ventesApi.replaceLignesDevis(",
                           "passeOutreGeste = avecPasseOutre({})\n        const reponse = await avecRepriseEnCours(() => ventesApi.replaceLignesDevis(", 1)
    _, _, entete_m, _ = analyser(mutant)
    repro = (sequence_edition[:4] == ["replaceLignesDevis", "patchEtudeParams", "poserOverrides", "regenererOverride"]
             and not entete and not regroupe and une_question_par_requete and rejeu_meme_requete
             and routes_marquees >= 3 and reserve_etude)
    return {"repro": repro, "observe": {
        "methode": "lecture du source (regex)",
        "appels_ventesApi_dans_persisterDevis_dans_l_ordre": ordre,
        "en_tete_passe_outre_reporte_dans_persisterDevis": entete,
        "refus_regroupes(Promise.all)": regroupe,
        "intercepteur_une_question_par_requete": une_question_par_requete,
        "intercepteur_rejoue_la_meme_requete_seule": rejeu_meme_requete,
        "routes_ETUDE_marquees_passe_outre_devis_etudes.py": routes_marquees,
        "refus_etude_devient_reserve 'Devis enregistré, étude non attachée'": reserve_etude,
        "note_ecran_promet_une_question_par_enregistrement": bool(note),
        "mutant_en_tete_reporte": {"en_tete_detecte": entete_m, "repro": not entete_m and repro}}}
