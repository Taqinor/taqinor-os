# Brief des maquettes « Prise en main » (L5 onboarding, v1, 26/12/2026)

Lisez d'abord, EN ENTIER : `docs/audits/l5-onboarding/conception.md`, `docs/audits/l5-calepinage/maquettes-v2/LANGAGE.md`
(le langage visuel de la maison, jetons compris) et les deux maquettes de référence dont vous recopiez TELLES QUELLES
les pièces communes (bandeau, cartes, boutons, typographie, ombres) : bureau
`docs/audits/l5-chantiers/maquettes/Main.dc.html`, téléphone `docs/audits/l5-chantiers/maquettes/TelJournee.dc.html`.
Vous écrivez vos fichiers dans `/tmp/claude-0/s/070322659643/scratchpad/canvas/project/` et nulle part ailleurs.

## Format du fichier (strict, sinon l'écran ne s'affiche pas)
- Un fichier `.dc.html` par écran : `<!doctype html>`, `<html lang="fr">`, `<head>` avec `<meta charset="utf-8">`, un
  `<title>` propre à l'écran et EXACTEMENT `<script src="./support.js"></script>`, puis `<body><x-dc><helmet>…</helmet>
  … </x-dc>` et le bloc final `<script type="text/x-dc" data-dc-script data-props='{"$preview":{"width":W,"height":H}}'>`
  avec `class Component extends DCLogic { renderVals() { return {}; } }`.
- `<helmet>` : la ligne Google Fonts (Archivo 500/600/700 + Hanken Grotesk 400/500/600/700), `body{margin:0}`, les
  couleurs de lien. Rien d'autre. Tout le style est EN LIGNE (`style="…"`), aucune classe, aucun script qui construit
  du HTML, pas d'iframe, pas d'emoji ; icônes en SVG de trait en ligne (`aria-hidden="true"`).
- Racine à taille FIXE : bureau 1440 × 900, téléphone 390 × 844, `overflow: hidden`, `font-variant-numeric:
  tabular-nums`. Rien ne dépasse ni n'est coupé : additionnez les hauteurs avant d'écrire.
- Toute balise fermée, tout attribut entre guillemets. Vrais `<button>`, `<a href>`, `<input>` + `<label>`.
- Aucun texte sous 12 px (téléphone : 14 px au moins pour ce qui se lit dehors). Cibles tactiles ≥ 44 px (téléphone :
  52 px pour l'action principale, en bas, zone du pouce). Contraste du texte ≥ 4,5:1 (gris de légende `#656b8c` sur
  blanc au minimum).
- Liens entre écrans par `href="<Fichier>.dc.html"` (liste des fichiers ci-dessous).
- 12 000 à 22 000 caractères par écran. Français simple, vouvoiement, phrases courtes, verbes d'action, sans jargon
  (jamais « onboarding », « checklist », « workflow », « tour », « module », « registre », « permission ») et sans
  tiret long dans les phrases. Le nom de la fonction est **« Prise en main »** ; une étape est un **« geste »**.

## Règles de conception (chacune vient de la recherche)
1. **Jamais de fenêtre qui s'impose.** Aucune bulle sur fond assombri, aucun « Suivant, Suivant ». L'aide est une
   carte ou une bande POSÉE dans la page, avec « Plus tard » et une croix qui la ferme pour de bon ; elle se rouvre
   par le bouton « ? Aide » du bandeau.
2. **Un seul bouton doré par écran** : le prochain geste. Bleu nuit = actif. Vert `#1e7a57` + coche + mot = fait.
3. **Paliers courts** : « Aujourd'hui », « Cette semaine », « Ensuite », 3 à 5 gestes chacun, ordre libre. On voit
   « 2 sur 4 aujourd'hui », jamais un pourcentage global qui juge.
4. **Un geste = un verbe + une ligne « à quoi ça sert » + où ça se passe + comment il se coche** (« se coche tout
   seul quand vous notez le résultat d'un appel »). Fait = date et heure réelles.
5. **Seulement le rôle** : rien de ce que la personne n'a pas le droit de faire n'apparaît.
6. **Ton adulte et sobre** : ni mascotte, ni badge, ni confettis, ni points. Bienvenue par le prénom, le nom du
   référent avec un bouton pour l'appeler ou lui écrire sur WhatsApp. Un cap atteint = une coche verte et une phrase.
7. **Le Directeur ne rédige rien** : un interrupteur, deux profils (« Débute dans le métier » / « A déjà du métier »),
   un référent, des cases « sait déjà ». Sa vue dit des FAITS datés (« a envoyé son premier devis mardi à 11 h 20 »),
   qui bloque depuis quand, et un bouton « Valider : prêt ».
8. **Terrain** : thème clair, plein soleil, une main, gros boutons, état d'envoi visible (« 2 à envoyer », « tout est
   envoyé »), tout marche sans réseau ; une vidéo de 30 secondes est proposée, jamais lancée seule.
9. **Ce qui est nouveau se dit** : pastille « Nouveau » sur le geste d'une fonction qui vient de changer, pour les
   seuls concernés, sans décocher le reste.
10. **Rien d'inventé** : seuls les gestes de `conception.md` existent. Une option pas encore décidée porte la mention
    discrète « à décider » (le lead d'exemple, les vidéos).

## Données d'exemple (les mêmes partout)
Société TAQINOR. Jour affiché : **lundi 4 janvier 2027**. Directeur : Reda. Nouvelle commerciale : **Yasmine
El Fassi**, arrivée ce lundi, profil « A déjà du métier », référente **Salma** (commerciale). Nouveau technicien :
**Anas Berrada**, arrivé lundi 28 décembre 2026, profil « Débute dans le métier », référent **Hamza** (chef d'équipe).
Yasmine, lundi à 10 h 40 : 2 gestes sur 4 faits aujourd'hui (« Ouvrir ma file du jour » 9 h 12 ; « Appeler et noter le
résultat » 10 h 31, lead M. Karim Bennis, Casablanca). File du jour : 14 leads. Anas, au 4 janvier : palier
« Aujourd'hui » 5 sur 5 (fait le 28 déc.), « Cette semaine » 4 sur 6, bloqué depuis 3 jours sur « Scanner les numéros
de série ». Chantier d'Anas ce lundi : Villa Bennani — Casablanca, 12 panneaux, Équipe Hamza.
Gestes : exactement ceux de `conception.md`, mêmes mots, même ordre. Commercial : 11 gestes (4 + 5 + 2) ; profil « A
déjà du métier » : les mêmes, le Directeur a coché « sait déjà » sur « Fixer un rappel ». Technicien : 13 (5 + 6 + 2).

## Fichiers
Bureau (1440 × 900) : `Main.dc.html` Commercial · accueil avec la carte « Ma prise en main » — `Bienvenue.dc.html`
Commercial · première connexion — `Geste.dc.html` Commercial · un geste en contexte (file de relances, bande d'aide
posée) — `Termine.dc.html` parcours terminé — `Nouveaute.dc.html` une fonction a changé — `DirNouvelEmploye.dc.html`
Directeur · nouvel employé — `DirSuivi.dc.html` Directeur · qui en est où — `DirFiche.dc.html` Directeur · la prise en
main d'Anas — `DirReglages.dc.html` Directeur · réglages, les gestes par fonction.
Téléphone (390 × 844) : `TelBienvenue.dc.html` Technicien · première connexion — `TelJournee.dc.html` Technicien · Ma
journée avec la carte — `TelGeste.dc.html` Technicien · un geste sur le toit — `TelAide.dc.html` Technicien · aide —
`TelCommercial.dc.html` Commerciale · ma prise en main au téléphone.

## Règle de vérité (verbatim)
Before reporting progress, audit each claim against a tool result from this session. Only report work you can point to
evidence for; if something is not yet verified, say so explicitly. If tests fail, say so with the output.

## Votre message final (≤ 12 lignes)
Fichiers écrits avec leur taille en caractères ; pour chacun la somme des hauteurs vérifiée (oui/non) ; ce que vous
avez dû supposer.
