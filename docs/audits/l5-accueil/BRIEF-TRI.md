# Brief — tri A-J des tâches ouvertes qui touchent l'accueil et la boîte d'approbations (L5.md §3 étape 1)

Périmètre : `frontend/src/pages/home/**`, `frontend/src/pages/approbations/**`, et ce que ces écrans appellent :
`frontend/src/lib/apps/**` (useInstalledApps, useAppBadges, appPrefs, appSearch), `frontend/src/ui/AppIcon*`,
`frontend/src/features/onboarding/priseEnMain/CarteAccueil*`, `reporting/approbations.py` et ses routes
(`approbations-en-attente/…`), `reporting` `kpi-federes/?vue=badges`, `apps/automation` (approvals, approval-requests,
approval-request-types, approval-delegations), les sélecteurs/services des sources (ged, installations demandes
d'achat, `core/workflow`).

Entrée : `docs/audits/l5-accueil/tri-candidats.txt` = 128 lignes `- [ ]` trouvées par mots-clés larges dans `docs/`
(format `fichier:ligne:texte`). Beaucoup sont hors périmètre (mot « badge » ou « tuile » d'un autre écran, notes de
consolidation d'autres campagnes, `rapport-orphelines.md`).

Travail :
1. Première passe : pour chaque ligne, « dans le périmètre » (elle change ou vérifie un des fichiers/routes
   ci-dessus) ou « hors périmètre » (une raison en 6 mots). Lis la ligne COMPLÈTE dans son fichier d'origine quand
   l'extrait ne suffit pas. Ajoute toute tâche ouverte du périmètre que la recherche par mots-clés aurait manquée :
   `grep -rnE "^\s*- \[ \]" docs/plans docs/PLAN.md docs/PLAN2.md docs/ERROR_PLAN.md docs/FRONTEND_GAP_PLAN.md`
   croisé avec les noms de fichiers du périmètre.
2. Deuxième passe, tâches du périmètre seulement : lis la tâche clause par clause contre le code et classe-la :
   A déjà prouvée par un test NOMMÉ (`fichier::test`) · B à voir à l'écran · C construit, test serveur (ou test
   d'unité front) à écrire · D vrai défaut (`fichier::symbole`, ce qui est faux) · E texte de tâche périmé (la
   décision ou le code qui le remplace) · F donnée manquante · G tâche chapeau (se ferme quand ses filles le sont) ·
   H attend une décision du fondateur · I demande une vraie personne, un vrai téléphone ou des données de prod ·
   J bloquée par un service extérieur en panne. Hésitation entre A et autre chose = pas A.
   Le registre (`scripts/registre_verdicts.py`) n'accepte que A-F : note-y A-F, et garde G-J dans ton fichier.
   Registre : `docs/audits/l5-accueil/registre-verdicts.json` (s'il refuse un id hors plan, dis-le et continue).
3. Écris `docs/audits/l5-accueil/tri.md` : un tableau des tâches du périmètre (id, plan d'origine, propriétaire des
   fichiers par `python scripts/check_ownership.py --owner-of <fichiers>`, lettre, clause(s) décisives, preuve) ;
   le compte par lettre A-J ; puis l'annexe « hors périmètre » (id ou fichier:ligne, raison).
Tu ne coches rien, tu n'édites aucun plan ni fichier produit.

Before reporting progress, audit each claim against a tool result from this session. Only report work you can point to evidence for; if something is not yet verified, say so explicitly. If tests fail, say so with the output.
