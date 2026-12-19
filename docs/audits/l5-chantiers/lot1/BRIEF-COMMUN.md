# Chantiers L5, lot 1 — brief commun des agents (19/12/2026, session cloud)

Règle d'ancrage (mot pour mot) : « Before reporting progress, audit each claim against a tool result from this session.
Only report work you can point to evidence for; if something is not yet verified, say so explicitly. If tests fail, say
so with the output. »

## Cadre
- Régime EXISTANT. Module Chantiers = `backend/django_core/apps/installations/` + `frontend/src/features/` (voir
  `docs/CODEMAP.md` §3/§4 AVANT tout grep large). La maquette `docs/audits/l5-chantiers/maquettes/*.dc.html` (captures
  dans `maquettes/captures/`) fait foi (Reda, 19/12). Faits d'exemple cohérents : `maquettes/CORRECTIONS-1.md` §2.
- Branche d'intégration : `dev-l5-chantiers-lot1` (sur origin ; la branche `claude/…` du début ne recevait qu'une CI allégée). Une lane à worktree part de
  `origin/base-l5ch-m2` (`git fetch origin base-l5ch-m2 && git checkout -B <ta-branche> FETCH_HEAD`),
  commite tâche par tâche sur SA branche `lane/l5ch-<id>`, la pousse (`git push -u origin lane/l5ch-<id>`), ne fusionne rien.
- Session cloud : PAS de Docker, pas de pile de revue. Contrôles permis : `flake8` + `python -m py_compile` sur tes
  fichiers Python ; `npx eslint <tes fichiers>` et LE test vitest que tu écris (node_modules partagé :
  `/home/user/taqinor-os/frontend/node_modules`, à lier par `ln -s` dans ton worktree s'il manque, n'y installe rien) ;
  les `scripts/check_*.py` des gardes que tu touches. La CI est le juge du reste.
- Chaque commit finit par ces deux lignes exactes :
  `Co-Authored-By: Claude Fable 5.2 <noreply@anthropic.com>`
  `Claude-Session: https://claude.ai/code/session_01XrNECBanpbScKUbSvzNEan`
  Aucun nom de modèle ailleurs (code, commentaires, messages).

## Règles de la campagne (toutes tiennent)
1. Rien n'est supprimé : un écran rare passe sous « Plus », sa route reste servie.
2. Les 48 comportements figés de `docs/audits/l5-chantiers/inventaire/I3-parcours-et-decisions.md` §2 tiennent. Les plus
   exposés : le Directeur n'est jamais bloqué (dialogue commun « Passer outre », `core/passe_outre.py`, jamais réécrit
   dans un écran) ; « Matériel commandé » = bons de commande ENVOYÉS ; planifier exige l'acompte encaissé ; le technicien
   ne voit aucun prix de vente ; aucun prix d'achat ni marge hors droit ; GPS jamais à l'insu.
3. Un chiffre sans donnée dit « à renseigner » ; jamais un chiffre inventé ; un seul chiffre par valeur.
4. Refus dits en clair (ce qui ne va pas, dans quel champ), jamais un code d'erreur.
5. Multi-société : tout queryset filtré par `request.user.company` ; `company` jamais lu du corps de la requête.
6. Frontières d'apps : lectures d'une autre app par ses `selectors.py`, écritures par `services.py` (import-linter en CI).
7. Étapes du funnel : `STAGES.py` seulement (ne concerne pas les statuts de chantier, couche séparée).
8. Tests : dans le module de test EXISTANT du fichier touché sauf mention « Nouveau fichier car : » ; aucun
   `setTimeout(`/`waitForTimeout(` dans une spec ; CSS par jetons (aucune couleur ni z-index en dur) ; `:hover` sous
   `@media (hover: hover)`.
9. Aucun déploiement, aucune écriture en production, aucun secret.

## Rapport
Message final ≤ 15 lignes : ce qui est fait (sha de chaque commit + commande de contrôle lancée et sa sortie résumée),
ce qui ne l'est pas et pourquoi, ce qui n'est pas vérifié.

## Vague 2 (lanes parallèles depuis `base-l5ch-m2`) — règles de couture
- Chaque tâche : texte complet dans `docs/plans/PLAN_AUDIT_CHANTIERS.md` (grep `<ID> —`), à lire EN ENTIER ; un commit par tâche ;
  pousse ta branche après chaque commit ; ne coche rien dans le plan.
- FRONT, composants de la fiche (`frontend/src/features/installations/fiche/`) : composants de PRÉSENTATION purs, export par
  défaut, sans appel réseau : `FilChantier {fil, onNoter, filtre, onFiltre}` (fil = réponse de `chantier_fil.json`),
  `PretAPoser {pretAPoser}`, `ArgentChantier {argent}` (argent = réponse de `chantier_argent.json` ; `null` → « à renseigner » ;
  bloc `cout` rendu seulement s'il est servi), `ClientChantier {installation}`. Seule la lane de la page (ACHT1200) touche
  `installationsApi.js`, `InstallationDetail.jsx` et charge les données. Composants de coque disponibles dans
  `frontend/src/features/installations/coque/` (`Carte`, `BandeauChantier`, `FriseEtapes`, `ProchaineAction`) et jetons `--ch-*`
  de `styles/chantiers/60-jetons-v2.css` : réutilise-les, n'en recrée pas. Tests vitest : importer l'`exemple` du contrat.
- SERVEUR : chaque route neuve vit dans un NOUVEAU module (vue + calcul), comme `views/chantier_fiche.py` ; dans les fichiers
  partagés (`urls.py`, `views/__init__.py`, `serializers.py`) n'ajoute que des lignes, en fin de bloc ; n'édite PAS
  `docs/openapi-schema.yml` à la main (l'orchestrateur le régénère une fois au pli) ; test serveur qui charge le contrat et
  compare les clés ; cloisonnement société ; aucun prix d'achat ; pas de migration sauf si la tâche la nomme.
- Ne modifie jamais `apps/installations/test_gel_l5_chantiers.py`.
