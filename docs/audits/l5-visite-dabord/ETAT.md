# État — L5 « visite d'abord, signature après »

## Reprendre ici (12/12/2026, fin de session)
- PR de construction : #1653 (`dev-visite-dabord`). Contrat CADV127 sur `main` par #1652.
- Tours joués sur la pile de revue `vdab` (WebKit et Chromium à 390 px, bureau en contrôle) :
  tour 1 (client, équipe, critique serveur) → 20 constats corrigés ; tour 2 (relecteurs neufs) → corrections tenues,
  1 régression (Ma journée) et 12 finitions corrigées ; tour 3 → tout tenu, spec d'acceptation écrite ;
  critique finale du delta → 1 à corriger avant fusion (plafond des demandes par lien : 3 par heure, 6 par jour)
  et 6 autres, toutes corrigées ; tour 4 = contre-vérification en direct de cette dernière vague.
- Acceptation : `frontend/e2e/acceptation/visite-dabord.spec.js`, 6 étapes, 3 passages verts de suite ;
  enregistrement `docs/audits/acceptation/CADV/`. Tâches CADV122-124, 127-137, 139-141 cochées.
- Production, lue le 12/12 : `MessageTemplate` ne porte AUCUNE ligne société → la migration `parametres/0150`
  ne réécrit rien ; les nouveaux textes J1, J2, J7, J14 viennent du code dès le déploiement.
- Laissé tel quel, antérieur à la branche : portail client large de 1 024 px à 390 px (la phrase y est coupée) ;
  même visite en deux cartes sur l'onglet Visite ; compte du portail dans la liste des techniciens ; texte de
  développeur (`courbes_journalieres.py`) dans le panneau d'appel ; « Confirmer la visite (veille) » datée après
  une visite du jour ; un samedi, la demande n'apparaît que sous « 7 prochains jours » et la notification du
  responsable part lundi 8 h 30 (règle « pas de week-end ») ; la fiche garde le dernier onglet de la session.
- Non joué en direct : avenant sur devis accepté (P12) ; site déployé avant l'ERP (P11, prouvé par test seulement) ;
  deux demandes réellement simultanées (verrou posé, testé en séquence).
- Gestes de Reda : déploiement de l'ERP (`scripts/deploy-prod.ps1`) ; relecture du darija et de l'arabe par un
  arabophone ; confirmer les trois choix de `CONTRAT.md` §3 ; décider D-CADV-1, 2, 3 du rapport de cadence.

## Recherche (rapport seulement, décision de Reda du 12/12)
- Cadence de suivi et reconquête : aucun code, aucun réglage touché. Rapport PDF remis à Reda le 12/12 (deux
  recomptes indépendants, puis relecture ligne à ligne : 27 corrections appliquées). Dix changements de code y
  sont décrits, aucun au plan : ils attendent la réponse de Reda sur D-CADV-1, 2 et 3.
