# L5 CRM partie 1 — fiche du lead et liste des leads — ÉTAT

## Reprendre ici (27/12/2026, session de lancement)

Branche de notes : `claude/loving-mclaren-fe7288`. Base : `origin/main@11dee73e6c`. Régime : EXISTANT.
Ordre imposé par Reda : comprendre → recherche (plusieurs rounds, trois points : fonctionnalités, facilité, beauté) →
standards de code retenus → maquette → tâches avec « fini quand » → lots de restructuration (comportement figé) → lots
d'écran → revues à l'écran → fusion. Ce L5 ne déploie pas (seule la session calepinage déploie).

### Fait
- Comprendre (5 lanes de lecture + production) : `comprendre/{modele,api,ecran-fiche,ecran-liste,deja-fait,prod-usage}.md`.
- Recherche round 1 : `recherche/{crm-generaux,crm-solaire,voix-utilisateurs,standards-code}.md`.
- Briefs : `comprendre/BRIEF.md`, `recherche/BRIEF.md` (règles, trois points, rounds, arrêt).

### En cours (agents du poste, 5 au plus)
- Écrans réels par rôle sur l'ERP d'essai → `comprendre/ecrans-reels.md`.
- Recherche round 1 : `etudes-standards` ; round 2 (zooms) : `voix-utilisateurs`, `crm-generaux`, `crm-solaire`.

### À faire ensuite, dans l'ordre
1. Rounds de zoom jusqu'à l'arrêt (deux rounds de suite ≤ 5 % de thèmes nouveaux sur les trois points).
2. Contre-lecture par un agent NEUF (opus) : toute affirmation qui change l'écran + 20 % des autres ; idem `standards-code`.
3. Synthèse `recherche/SYNTHESE.md` (tableau d'exigences) et `STANDARDS-CODE.md` (règles retenues).
4. Maquette (rangée dans `maquette/`, choix pris à la place de Reda listés), puis verdict par exigence par un autre agent.
5. Tâches avec « fini quand » : réutiliser CRXB2/6/7/8 de `docs/PLAN2.md` (étaient en attente du mot « lance CRXB ») ;
   propriétaires : `PLAN_AUDIT_LEAD.md` (models, serializers, écrans), `PLAN_AUDIT_CRM.md` (views, selectors, services).
6. Questions à Reda en UNE fois (outil de question).

### Sessions cloud — PAS ENCORE DÉMARRÉES
L'application refuse de démarrer une session pendant un tour déclenché par un agent : deux cartes attendent un clic de
Reda — « CRM L5 : figer le serveur » (branche prévue `claude/crm-l5-fige-serveur`) et « CRM L5 : figer l'écran »
(`claude/crm-l5-fige-ecran`). Chacune : liste 1 = tests qui figent (aucun fichier produit), liste 2 = deux premiers
rangements. Aucun agent du poste n'écrit ce code à leur place (règle de Reda).

### Faits à ne pas redécouvrir
- Une première scission du serveur a déjà eu lieu : famille SPL70-SPL95 (cochée), filets `apps/crm/tests_scission_golden.py`
  (`golden/scission_crm/`, `golden/scission_crm_http/` : 23 réponses, aucune écriture de lead).
- `Lead` : 209 champs directs ; déplacer des champs existants vers des mixins change l'ordre de `_meta` → interdit.
- Côté écran : 47 tests sur 75 de `pages/crm/leads` lisent le code source → à remplacer AVANT toute découpe.
- `/crm` = liste des clients ; la liste des leads = `/crm/leads`.
- PR brouillon #1752 (« Prise en main ») touche `models.py`, `views.py`, la fiche côté écran, migration crm 0167 :
  à ordonner avec nos lots ; prévenir cette session avant tout lot qui touche ces fichiers.
- Production : 228 champs, ≈ 30 remplis sur plus de 40 % des fiches ; la note libre = 45 % des gestes.

### Questions gardées pour Reda (à poser en une fois)
1. CRXB3 (étape, responsable, priorité… écrits par un service et liste de champs explicite) : rangement ou changement ?
2. Un lot qui change l'écran de Meryem fusionne-t-il sans qu'il ait vu la maquette (accord relayé par une autre session) ?
3. Défauts trouvés en lisant (création sans « ne plus contacter », liste réduite à la page 1 après un échec, touches 1-4
   qui changent l'étape, conversion comptant Froid comme Signé) : corrigés dans ce L5, en lots séparés du rangement ?
4. Champs jamais remplis : repliés selon le type d'installation (proposé) ; aucun supprimé sans son accord.
5. Territoires commerciaux (modèle sans lecteur ni route) : retirer ?

### Coût
Quota hebdomadaire à 24 % au lancement. Mesure par `cout_session.py` à la première fusion.
