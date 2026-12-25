# Tour 12 : « Fin de journée » (téléphone du Technicien, 390 x 844)

Pile locale 5261/8051, tête servie 85267443ff, rev_technicien, intervention 4 (Usine Atlas Plast), 24/12/2026, séance de 22:40 à 22:51.
Captures : `lot3/preuve-12/TelFin-*.png` ; côte à côte (maquette, réel, Ma journée) : `TelFin-cote-a-cote.png`. Verdict repris : `verdicts-9/TelFin.md`.
**La journée était déjà terminée (retour à 22:09).** Je n'ai rien rouvert : je juge l'écran de journée terminée et le comportement du réseau.

## Verdict : FIDÈLE, sur ce qui est visible

Aucun majeur, aucun moyen. La forme tient à 3 px au plus. Il reste trois mineurs.
**Réserve : « Terminer la journée », le choix des photos et l'écriture du mot n'étaient plus jouables.**
**ACHT1408 : tenue à l'écran, avec la même réserve.**

## Sort des points du tour 9

| Point | Sort | Vu |
|---|---|---|
| T9-FIN-1 (moyen), réseau muet, 20 s de vide | **FERMÉ** | Aucun appel ne répond : « Retour » montre Ma journée en 1,8 s (« Données gardées de… »), Fin de journée se rouvre en 0,3 s, bouton retour compris (20, 21) |
| T9-FIN-2 (mineur), « Connexion perdue » connecté sans internet | **TOUJOURS LÀ**, plus court | 8 s au lieu de 12 ; le message couvre « Usine Atlas Plast : journée terminée » et touche « Omar Tazi » (30) |
| T4-FIN-2 après « Terminer » hors ligne | NON JUGEABLE | Journée déjà finie |
| T4-FIN-1, T4-FIN-3, T5-FIN-1, T6-FIN-1 après l'envoi | NON JUGEABLE par le geste | Résultat cohérent : mot relu, « Tout est envoyé. », « Journée terminée » grisé, « Retour au dépôt enregistré à 22:09. » |

## Mesures (maquette / réel)
Aujourd'hui y 78, h 195,5 ; Pour le client y 281,5, h 238 ; Un mot y 527,5 ; bandeau y 648 / 650 ; pied y 720, h 124 ; page 844 sans défilement.
« Un mot » fait 96 px au lieu de 112 : normal, la journée finie montre le mot au lieu du champ.

## Ce qui sépare encore l'écran de la maquette, liste exacte

### Se corrige sans le fondateur (mineurs)
1. T9-FIN-2 : la fausse alerte de 8 s.
2. **T12-FIN-1, nouveau.** Réseau muet : « Un mot pour demain » reste sur « Lecture du mot… » au moins 20 s, puis dit « Le mot pour demain n'a pas pu être relu », alors que le même téléphone venait de l'afficher. Le reste de l'écran, lui, est gardé (21, 23).
3. Notes vocales comptées dans les photos (connu, non recompté).

### Attend une décision du fondateur
Rien sur cet écran.

Différences voulues : la phrase « Le bureau les relit avant de les montrer au client » (la page ne promet pas d'envoi) ; « Check-list : 6 sur 11 · 6 cochés aujourd'hui », plus précis que la maquette.
Tuiles sans nom : ce sont les photos semées ; au tour 9, une photo nommée portait bien son étiquette.

## À vérifier (non compté)
- Hors ligne, « Retour » donne une page d'erreur en anglais (22:46, capture 40). La pile n'a pas de service worker : à revoir sur une version installée.
- Page rechargée avec un réseau muet : écran vide pendant 26 s (22). Même réserve.
- Heures : l'écran dit « Données gardées de 22:50 » quand le téléphone, réglé sur Casablanca, affiche 23:50 (24). Le navigateur de l'essai compte peut-être l'ancienne heure du Maroc ; à comparer sur un vrai téléphone.
- Sur la journée finie, les ronds des photos et « prendre la photo » restent offerts : je n'ai pas touché.

## À ne pas casser
Le mot relu entre guillemets ; l'heure de retour ; « Tout est envoyé. » ; les données gardées affichées tout de suite et datées ; la page qui tient sans défiler.

## Laissé dans la base
Rien, hors connexions, compteurs d'usage et rapports d'erreur que l'application a pu créer pendant mes coupures simulées.
