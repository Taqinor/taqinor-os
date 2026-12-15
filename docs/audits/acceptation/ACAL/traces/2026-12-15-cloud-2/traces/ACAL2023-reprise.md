# ACAL2023 — reprise : estimation de la pose / calcul en cours / égalité avec la fiche
> Simulation sur faux PVGIS : chiffres sans valeur (seule la cohérence entre endroits se juge)
- Pile 2, 1440 × 900. Objets (fabriqués par l'API, toit 12 × 8 pan 20°, 6 panneaux posés, 4,26 kWc, jamais simulés) : calepinage 32 / lead 31 (conception du lead calculée, même taille que la pose) ; calepinage 33 / lead 32 (essai de chiffrage) ; calepinage 34 / lead 33 (cas « calcul en cours »).
- Scripts : zzPR-2023a.spec.js, zzPR-2023b.spec.js ; JSON : ACAL2023ra.json (chiffrage servi dans le temps), ACAL2023rb.json
## Gestes joués
1. Conception servie de même taille que la pose : ACAL2023ra.json, cal 32 : après ~10 s le chiffrage servi = kwc 4,26 (source « conception »), production 6 818,06 kWh/an (source « standard_ville »), couverture 50,5 % ; avant : omissions « premier calcul de la conception en cours ». Clic de navigation /calepinage/32/client — VU (capture ACAL2023r_a_vueclient.png ouverte, texte JSON `A`) : « Votre toit produirait / 6 818 / kWh par an », pastille « Estimation de la pose », « 6 panneaux », « 51 % de votre consommation », ligne « Estimation de la pose : pertes par défaut. Les montants figurent dans le devis. » (data-testid client-mention-pertes présent, même texte). Clause « ligne estimation : pertes par défaut » VUE.
2. Égale la fiche du lead : /crm/leads/31, carte « Conception » (capture ACAL2023r_a_fiche_lead.png ouverte ; JSON `ficheKwhLignes`) : « 6 panneaux · 4,26 kWc », « Production 6 818 kWh/an », « Économies 5 266 MAD/an ». Écran client : 6 818 kWh/an, 6 panneaux. Égalité VUE (6 818 = 6 818). La vue client ne montre pas l'économie en MAD (par décision de la tâche, non rejoué).
3. « Calcul en cours » : calepinage 34 / lead 33 créé, toit posé par API, ouverture immédiate de /client (course contre Celery) : JSON `Cs` : dès t = 2,4 s tuile « 6 panneaux / calcul en cours / production estimée », aucun kWh ni % ; capture ACAL2023r_c_t1.png ouverte : carte « 6 panneaux — calcul en cours, production estimée », pas de chiffre, pas de ligne pertes. Clause VUE.
## Non joué ici
- Planche à côté de Presentation.dc.html : non faite. Fiche vs vue client en MAD : non applicable.
## Écarts vus
- La tuile « calcul en cours » est restée telle quelle de t = 2,4 s à t = 12,5 s (8 relevés, toutes 1,5 s) : la page ne se met pas à jour seule sur cette fenêtre ; le calcul serveur finit entre ~3 s et ~20 s (cal B de ACAL2023ra.json : en cours à 0 et 3 s, servi à ~23 s). Un rechargement après la fin n'a pas été rejoué : NON VÉRIFIÉ que la tuile se corrige seule ensuite.
- Bandeau « La pièce jointe désignée comme plan de fond n'est pas rattachée… » en bas de la vue client (artefact connu du brief).
## Console
- 403 tuiles ; non relevé ailleurs.
