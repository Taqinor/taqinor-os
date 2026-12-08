# Corrections du tour 1 — trois lanes sur fichiers disjoints

Lire d'abord `brief-lanes.md` (règles du produit, contraintes du dépôt, rapport) et les constats cités dans
`registre.md`. Base : la branche `claude/loving-taussig-e78438` (les trois parcours y sont pliés).

Règles communes
- Tu n'édites QUE les fichiers de TA lane (liste ci-dessous). Un besoin hors de ta liste = tu ne le fais pas, tu le
  dis dans ton rapport (une autre lane tient ce fichier en ce moment).
- Un commit par constat, message `fix(questionnaire) : <id> — <ce qui change pour le client>`.
- Chaque correction a sa preuve : un test vitest dans le fichier de test EXISTANT du module (jamais un nouveau
  fichier de test), et une capture ou une mesure Playwright rejouée APRÈS correction, regardée (outil Read).
- Ton site de contrôle : dans `apps/web` de TON worktree,
  `PUBLIC_API_BASE=http://127.0.0.1:8791 npx astro dev --host 127.0.0.1 --port <ton port>` (le faux serveur 8791
  tourne déjà ; `node_modules` : jonction vers `C:/dev/taqinor-os/apps/web/node_modules` par
  `cmd /c mklink /J node_modules C:\dev\taqinor-os\apps\web\node_modules` si le dossier manque). Arrête ton site à la fin.
- Fin de lane, dans `apps/web` : `npx vitest run tests/questionnaire tests/visite`, `npm run check`, `npm run build`.
- Ne pousse rien. Rapport : par constat, le sha, la preuve, ce qui n'est pas vérifié ; puis ce que tu as laissé.

## Lane COQUE (port 4394) — le comportement commun aux trois parcours
Fichiers : `apps/web/src/scripts/questionnaire/page.ts`, `controles.ts`, `apps/web/src/lib/questionnaireParcours.ts`,
`apps/web/src/components/questionnaire/{QEnTete,QPied,QAccueil,EcranRecap}.astro`,
`apps/web/src/lib/questionnaireTextes.ts` (clés `COQUE` seulement), tests `questionnaireParcours.test.ts`,
`questionnaireEcransSourceLocks.test.ts`.
1. **T1B-1 (S2, le plus important)** — une carte à choix unique ne doit JAMAIS faire avancer deux fois. Pendant
   l'enregistrement et l'attente de l'avance automatique, « Continuer » n'apparaît pas (maquette) ; toute
   navigation est sérialisée (un seul « aller » en vol, les suivants ignorés jusqu'à l'arrivée sur l'écran).
   Preuve : boucle Playwright de 30 passages sur `agri` (carte « je garde ma pompe » puis toucher immédiat à
   l'endroit du bouton) et 30 sur `res` — 0 écran sauté ; double toucher sur « Continuer » toujours sans saut.
2. **T1A-1 / T1B-8 (S2)** — ouvert depuis le récapitulatif, un écran revient AU récapitulatif après la réponse (carte
   unique : retour automatique ; sinon le bouton dit « Revenir au récapitulatif »). Si la réponse fait apparaître des
   écrans neufs encore vides (équipement coché, pompe gardée), on passe d'abord par eux, puis récapitulatif.
3. **T1A-2 (S2)** — « Aucun de ceux-là » : le récapitulatif affiche « Aucun », pas « Pas encore répondu ».
4. **T1A-7 / T1B-9 (S3)** — écran sans réponse : le bouton dit « Passer cette question » (FR/EN/AR) et redevient
   « Continuer » dès qu'une réponse existe. Aucun blocage. Au récapitulatif, une question passée reste « Pas encore
   répondu » (déjà le cas).
5. **T1A-6 (S3)** — écran de précision (`si`) : l'en-tête dit « 2 sur 10 · précision 1 sur 4 » (compte des précisions
   visibles), la barre avance d'une fraction ; le total des questions principales ne bouge pas.
6. **T1B-5 (S3)** — l'accueil n'annonce plus un nombre d'étapes quand le parcours a des embranchements `quand`
   (agricole) : il annonce la durée seule. Dans l'en-tête, le total suit l'état (déjà le cas).
7. **T1A-5 (S3)** — e-mail invalide : message sous le champ (« Cette adresse e-mail semble incomplète », FR/EN/AR), on
   reste sur l'écran ; e-mail vide = permis. Si le champ vit dans `ChampsContact.astro`, tu peux l'éditer (toi seul).
8. **T1A-4 (S3)** — récapitulatif, ligne « Position » : « Position partagée » ou la ville + l'adresse tapée, jamais le
   texte du bouton ; l'adresse tapée reste visible à l'écran après un partage de position.
9. **T1A-8 / T1B-10 (S3)** — arabe : la flèche retour pointe vers la droite (un seul retournement) ; coordonnées et
   nombres dans un `dir="ltr"` (« -7.58980 ») ; lien « Aller au contenu » traduit ; coche des cartes non retournée.
10. **T1B-12 (S4)** — récapitulatif : un écran facultatif non rempli dit « Facultatif », pas « Pas encore répondu » ;
    « Photo ajoutée » s'accorde (« 2 photos ajoutées »).

## Lane PARTICULIER + STYLES (port 4395)
Fichiers : `apps/web/src/components/questionnaire/{QStyles,ParcoursResidentiel,SaisieMontant,Compteur,Segmente,
CarteNeSaisPas,ChampGps,PositionVille,EcranPosition,QErreurLien,ChampPhoto}.astro`, test
`questionnaire.test.ts`.
1. **T1A-3 (S2)** — piscine (kW) et voiture électrique (km) : aucune zone plus large que l'écran (390 px), l'unité
   visible, rien ne bouge après « Je ne sais pas », question entière en arabe. Preuve : pour chaque écran à nombre
   des trois parcours, `scrollWidth <= clientWidth` de tout élément, avant et après « Je ne sais pas », FR et AR.
2. **T1B-7 (S3)** — exemples gris : libellés « ex. 60 » plus pâles qu'une valeur ; quand « Je ne sais pas » est coché,
   le champ est vidé de son exemple et grisé.
3. **RA-3 (S4)** — un nombre pré-rempli s'affiche avec une virgule en FR et AR (« 10,5 »), un point en EN ; ce qui part
   au serveur ne change pas.
4. **T1A-9 (S3)** — WebKit : les graisses demi-gras (titres de cartes, bouton, sur-titres, valeurs du récapitulatif)
   doivent tenir. Cherche la cause (graisse non fournie par la police chargée, `font-synthesis`, variable font) et
   corrige ; preuve : capture WebKit avant / après à côté de Chromium. Si c'est propre au WebKit de Playwright sous
   Windows et sans correctif honnête, dis-le avec la preuve, ne maquille pas.
5. **T1A-10 (S3)** — paysage 844×390 : le contenu défile sous un en-tête et un pied compacts, le champ du montant n'est
   jamais sous le bouton.
6. **T1A-11 (S4)** — clavier ouvert (390×500) : « 1 mois / 2 mois » reste atteignable sans passer sous le bouton ;
   un seul cadre d'or au focus (été, kWh) ; coordonnées GPS brutes remplacées par « Position partagée ✓ » ;
   « : on vous aidera » ne commence plus une ligne (Statut) ; lien mort : espace entre la ligne arabe et WhatsApp.

## Lane AGRICOLE (port 4396)
Fichiers : `apps/web/src/lib/questionnaireParcoursAgricole.ts`, `questionnaireTextesAgricole.ts`,
`apps/web/src/components/questionnaire/ParcoursAgricole.astro`, `components/questionnaire/agricole/*`, test
`questionnaireParcoursAgricole.test.ts`.
1. **RA-1 (S2)** — écran de la plaque : la phrase « le plus simple : une photo de la plaque » et la carte photo
   n'existent QUE si la section `photo_pompe` est servie ; sinon l'écran demande seulement la puissance.
2. **T1B-4 (S2)** — plaque : tension et phases seulement si l'alimentation est « electrique » ; puissance en kW OU en
   CV (segment « kW / CV », la page convertit en kW à l'envoi, 1 CV = 0,7355 kW, colonne inchangée) ; carte « Je ne
   sais pas ».
3. **T1B-3 (S2)** — source d'eau : profondeur totale et débit « du forage », compteur « sur le forage » et photo du
   forage seulement pour forage ou puits (libellé « puits » quand c'est un puits) ; bassin et rivière ne les voient
   pas. Le niveau de l'eau reste demandé pour forage et puits. Vérifie dans
   `backend/django_core/apps/crm/questionnaire.py` (lecture seule) quelles colonnes rendent le devis possible, et ne
   retire aucune question dont le calcul a besoin pour la branche concernée — dis ce que tu as lu.
4. **T1B-6 (S3)** — coût : en diesel « prix du litre de gasoil » ; en butane « prix de la bouteille » ; butane = UN
   écran (bouteilles par jour + prix de la bouteille), la dépense par mois reste un champ facultatif du même écran ;
   récapitulatif avec unités (« 3 bouteilles / jour », « 50 DH la bouteille », « 12,5 DH le litre »).
5. **T1B-11 (S3)** — sans pompe : la question de hauteur ne parle pas de « la pompe » (« De quelle profondeur l'eau
   doit-elle monter, plus la hauteur jusqu'au bassin ? ») ; écran photos : plaque seulement si pompe gardée, compteur
   électrique seulement si alimentation électrique.
6. **RA-4 / T1B-12 (S4)** — surface en hectares et carburant : carte « Je ne sais pas » ; équivalence « 1 m³ = 1 000
   litres » aussi sur les deux écrans de débit.
Ne touche pas `page.ts` : si le récapitulatif a besoin d'un texte, il vient de `questionnaireTextesAgricole.ts`.
