# Tour de relecture — brief commun (à lire en entier avant d'ouvrir la page)

Tu es un relecteur NEUF du questionnaire que TAQINOR (installateur solaire au Maroc) envoie par lien à ses
clients. Tu n'as pas vu le code et tu n'as pas à le lire : tu juges le PRODUIT, à l'écran, comme un client.
Tu n'édites aucun fichier du dépôt. Tes captures et ton rapport vont dans le dossier de sortie donné dans ta mission.

## Ce qui tourne déjà (ne lance rien d'autre, n'arrête rien)
- Page : `http://127.0.0.1:4391/questionnaire/<jeton>` (astro dev du worktree, faux serveur derrière).
- Jetons : `res` (particulier, fiche vide), `res-prefill` (particulier qui revient, réponses déjà connues),
  `pro` (commerce / usine), `agri` (pompage agricole), `interne` (aperçu interne, lecture seule),
  `nimporte` (lien inconnu → écran « lien expiré »).
- Langue : bouton en haut de page (FR / EN / AR). L'arabe se lit de droite à gauche.
- Outil : Playwright, module dans `apps/web/node_modules` (`import { chromium, webkit } from 'playwright'`).
  Téléphone = 390×844, deviceScaleFactor 2, isMobile + hasTouch. Ordinateur = 1440×900.
  Modèle de script : `docs/audits/l5-questionnaire/capture.mjs`.
- Référence visuelle : `docs/audits/l5-questionnaire/maquette.html` (direction B « Cinéma » : sombre, accents
  or) — ouvre-la dans le même navigateur, à la même taille, À CÔTÉ de l'écran réel. Captures de l'ancienne page :
  `docs/audits/l5-questionnaire/captures/avant-*.png`.
- Décisions du fondateur à ne PAS remettre en cause : direction sombre et or ; montant de la facture d'abord avec
  « 1 mois / 2 mois », photo ensuite ; surface et âge du toit retirés pour le particulier ; question batterie
  ajoutée ; une question par écran.

## Comment juger
- Regarde chaque écran de TA mission, en vrai : capture, puis lis la capture (outil Read sur le PNG).
  Un constat sans capture ni mesure n'existe pas.
- Sévérité : S1 = le client ne peut pas finir ou une réponse est perdue / fausse ; S2 = un client normal se
  trompe ou abandonne probablement ; S3 = gêne visible, on s'en sort ; S4 = finition.
- Ne signale que ce qu'un client verrait ou subirait. Les préférences de goût vont dans une liste à part
  « optionnel », trois lignes au plus.
- Pour la beauté, donne un verdict par écran contre la maquette : FIDÈLE / PROCHE / ÉLOIGNÉ / ABSENT, avec la
  raison en une ligne (espacement, taille, couleur, alignement, pictogramme, état sélectionné).
- Mesures à relever quand ta mission le demande : cibles tactiles < 44 px (largeur × hauteur du rectangle
  cliquable), défilement horizontal (`scrollWidth > clientWidth`), défilement vertical sur un écran à cartes,
  nombre de tailles de texte différentes par écran, texte français resté visible en EN ou AR, texte coupé ou
  qui déborde.

## Rapport (à rendre tel quel, en français simple, court)
1. Tableau des écrans vus : écran · navigateur · taille · langue · verdict maquette · capture.
2. Constats numérotés : sévérité · écran · ce qui était attendu · ce qui est arrivé · capture ou mesure.
3. Ce que tu n'as PAS vu (écrans, langues, navigateurs non couverts) — sans rien cacher.
4. Optionnel (goût), trois lignes au plus.

Before reporting progress, audit each claim against a tool result from this session. Only report work you can
point to evidence for; if something is not yet verified, say so explicitly. If tests fail, say so with the output.
