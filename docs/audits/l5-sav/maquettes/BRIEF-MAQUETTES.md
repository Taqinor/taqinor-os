# Brief des maquettes — L5 SAV (01/01/2027)

À lire avant d'écrire : `docs/audits/l5-sav/SYNTHESE.md` sections 3.3, 5 (les lignes de TES exigences) et 6 ;
`docs/ui-redesign/tokens.md` sections 1 et 2 (palette et rôles) ; et, pour le niveau de finition attendu, regarder UNE
capture du module Stock : `docs/audits/l5-stock/banc/captures/Main.png` (bureau) ou `TelAccueil.png` (téléphone).
Ces maquettes sont des PROPOSITIONS fondées sur des résumés de recherche non relus page ouverte et sur notre code :
elles servent à poser les décisions au fondateur, pas encore à construire.

## Format
- UN fichier HTML autonome par écran dans `docs/audits/l5-sav/maquettes/<Nom>.html` : tout le style dans une balise
  `<style>` ou en ligne, AUCUN script, aucune image externe, aucune police distante (pile :
  `'Hanken Grotesk', system-ui, -apple-system, 'Segoe UI', sans-serif` ; titres `'Archivo', system-ui, sans-serif`).
  Icônes en SVG en ligne, trait 1.8, jamais d'émoji. Vrais `<button>`, `<a href>`, `<input aria-label>`.
- Bureau : cadre fixe 1440 × 900, sans défilement de page. Téléphone : 390 × 844.
- Si l'écran a plusieurs états à montrer (vide, erreur, attente), les mettre dans des fichiers `<Nom>-<etat>.html`
  (2 états de plus au maximum), pas dans le même cadre.
- Capture et mesures : `cd docs/audits/l5-sav/maquettes && node capturer.cjs <Nom> <largeur> <hauteur>` puis REGARDER
  `captures/<Nom>.png` (outil Read) et corriger. Au moins deux passes regarder-corriger. Sortie attendue du script :
  `petits: []` (aucun texte sous 12 px ; 13 px au téléphone), `cibles: []`, `dehors: []`, 3 tailles de texte au plus pour
  le contenu (une 4e tolérée pour le seul titre de page), `dores: 1`.

## Jetons de la maison (clair)
Fond de page `#f6f8fc` · carte `#ffffff` · texte `#0c1335` · texte secondaire `#3f4a6e` · légende au plus clair `#5a6488`
· bordure `#dde3f0` · champ `#d2d9ea` · focus `#2342b5` · or (action principale) `#e8b54a`, texte `#1a1505` ·
info `#2342b5` · succès `#2f7a3f` · attention `#c8870f` · retard / erreur `#b3402a` · fonds doux : info `#eef2fb`,
attention `#fdf8ec`, retard `#fbeee9`, succès `#edf6ef`. Rayon 12 à 16 px pour les cartes, 10 px pour les boutons.
Ombre de carte : `0 8px 24px rgba(12,19,53,0.07), 0 1px 2px rgba(12,19,53,0.06)`.

## Règles (chacune vient d'une exigence de la synthèse)
1. **Un seul bouton doré par écran** (attribut `data-or` dessus) : l'action qui fait avancer. Les autres boutons sont
   blancs à bordure ou gris doux.
2. **Le rouge ne dit qu'une chose : en retard** (ou une erreur). La priorité se lit par un signe (chevrons, mot), pas par
   du rouge. « Clôturé » est neutre, « Résolu » vert. Un état = mot + icône + couleur, jamais la couleur seule (XS-B3).
3. **Trois tailles de texte** : titre de fiche, texte, détail (XS-B1). Chiffres de même largeur
   (`font-variant-numeric: tabular-nums`), alignés à droite dans les colonnes.
4. Calme mais CONTRASTÉ : texte 4,5:1 au moins, zones nettement séparées (XS-B2). Mots d'ambiance : calme, net, franc,
   rassurant, rapide.
5. Français simple, phrases courtes, pas de jargon (jamais SLA, RMA, ticket « breach », dispatch, KB) : dire « délai »,
   « retour au fabricant », « en retard », « demande » côté client et « ticket » côté équipe. Pas de tiret long dans une
   phrase.
6. Bureau dense et aligné (cibles 36 px et plus) ; téléphone aéré, cibles 48 px et plus, action principale 52 à 56 px,
   utilisable d'une main (l'action en bas).
7. Aucun prix d'achat nulle part. Aucun chiffre inventé présenté comme une promesse (pas de « réponse sous 2 h »).
8. Une décision non prise par le fondateur se montre selon l'option RECOMMANDÉE de la synthèse §7, et le fichier porte en
   commentaire HTML de tête la liste `<!-- décisions supposées : D1, D3… -->`.

## Données d'exemple (les mêmes partout, inventées)
Jour : **lundi 4 janvier 2027**, 09:10. Société : TAQINOR, Casablanca. Bureau : Salma. Gérant : Reda. Techniciens : Hamza,
Youssef, Karim.
| Ticket | Client | Ville | Équipement | Objet | État | Délai | Technicien | Ouvert |
|---|---|---|---|---|---|---|---|---|
| SAV-2027-0007 | M. Driss El Amrani | Bouskoura | Onduleur hybride Deye 12 kW, série fin …4471 | Onduleur éteint, code F24 | En attente : pièce chez le fabricant, retour prévu jeudi 7 | en retard de 2 jours | Hamza | mar. 29 déc. |
| SAV-2027-0011 | Mme Khadija Bennis | Dar Bouazza | Batterie Dyness 5,12 kWh | Batterie à 0 %, ne charge plus | Planifié, mardi 5 | à risque, reste 1 jour | Youssef | sam. 2 janv. |
| SAV-2027-0012 | Ferme Aït Lahcen | Berrechid | Pompe OSP 7,5 CV + variateur VEICHI | Débit en baisse depuis une semaine | Nouveau | reste 3 jours | à affecter | aujourd'hui 08:52 |
| SAV-2027-0009 | M. Omar Tazi | Casablanca | Onduleur réseau Huawei 6 kW | Pas de production dans l'application | En cours | reste 2 jours | Karim | jeu. 31 déc. |
| SAV-2026-0342 | Mme Salwa Idrissi | Mohammedia | 12 panneaux Jinko 710 Wc | Visite d'entretien annuelle | Résolu vendredi | dans les délais | Youssef | lun. 21 déc. |
| SAV-2026-0339 | Café Atlas | Casablanca | Onduleur Huawei 10 kW | Alarme isolement par temps de pluie | Clôturé | dans les délais | Hamza | mer. 16 déc. |
Compteurs de la file : En retard 1 · À risque 1 · Aujourd'hui 2 · En attente 3 · Tous ouverts 9.
Couverture du ticket 0007 : matériel couvert jusqu'au 14/03/2031 (garantie fabricant) ; main-d'œuvre « à confirmer »
(garantie de pose) ; déplacement « à confirmer ».

## Ce que tu rends
Le ou les fichiers HTML, leurs captures dans `captures/`, et à la fin de ton message : pour chaque exigence de ton
écran, une ligne « XS-… : où on la voit dans la maquette », et la sortie du script de mesures. N'écris rien d'autre,
aucune commande git.
