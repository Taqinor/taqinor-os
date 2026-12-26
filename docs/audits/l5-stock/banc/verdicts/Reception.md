# Reception (bureau) : PROCHE

Relu sur `4e2cf4ab8d`, banc 5309, 1440 × 900. Planche et réel mesurés avec Playwright (écart ≤ 2 px ignoré).
Le « serveur » des essais est un simulateur à clé (`Idempotency-Key`) : les totaux de stock sont les siens, pas ceux de Django.
**Fidélité : PROCHE. Code : trois défauts bloquants (1 à 3), à corriger avant fusion.**

## Écarts à corriger dans l'écran
| Zone | Planche | Réel | Correction |
|---|---|---|---|
| Sous-titre du haut | 13 px, y 36 | 14 px, y 35 | 13 px |
| Nom de l'article | « Panneau Jinko / Tiger Neo 710 Wc » (112 px) | « Panneau Jinko Tiger / Neo 710 Wc » (128 px) | couper après la marque |
| Phrase du compte | « 70 en bon état + 2 à remplacer = 72 commandés » | « 70 en bon état + 2 abîmés = 72 comptés » | texte différent ; « à remplacer » suppose la suite des abîmés (serveur). À trancher |
| Bas de la carte | « Autre chose est arrivé » (bouton, 144;832, 186 × 44) | absent ; « Lots, dates et anciennes réceptions » (238 × 44) à la place | remettre le bouton, ou faire trancher son absence |
| Réclamation | « Ils sont à part : ni en stock, ni disponibles. » | « Ils n'entrent ni en stock, ni en disponible. » | texte de la planche |
| « Numéro de l'onduleur reçu : » | rgb(74,80,114) | rgb(12,19,53) | couleur de la planche |
| « 1 étiquette à imprimer… » | rgb(74,80,114) | rgb(12,19,53) | idem |
| « La commande restera… » | rgb(74,80,114) ; 312 px de large | rgb(12,19,53) ; 322 px | idem |

## Écarts du serveur (comptés à part)
- « Photo du bon » (570;102, 160 × 44) absent.
- « Que fait-on des 2 abîmés ? » (où, ce qu'on attend, photos, numéros) remplacé par une note : tout ce qui suit est 118 à 132 px plus haut.
- « sur son téléphone » absent du sous-titre.
- Brouillon : 08:52 au lieu de 08:54 (le serveur ne rend que l'heure de création).

Classement légitime : sur `origin/claude/l5-stock-lot1`, la forme `reception_abimes.json` existe, pas le code qui la sert.

## Le rail
**Oui, il doit montrer « Achats » actif** (planche : 22;238, 76 × 64, fond bleu ; aussi A2-HARMONISATION).
Avec Omar, l'entrée n'est pas dessinée : 5 entrées, aucune active, et Mouvements et Inventaire montent de 70 px. Avec Reda : « Achats » présent et actif.
La correspondance d'adresse (`vues.js`) est donc juste. La cause est le droit : `module.config.jsx`, entrée `/stock/achats`, `roles: ['responsable','admin']`, sans droit de rechange, alors que `/stock/recevoir` porte `perm: 'achats_receptionner'`.
À corriger dans le socle (ou à trancher), pas dans `Reception.jsx`. Omar garde pourtant à l'écran les liens « Achats » et « Lots, dates… » vers des pages réservées ; au banc elles s'ouvrent, y compris le bouton « Nouvelle réception ».

## Défauts du code
**1. BLOQUANT. L'ancien brouillon peut faire entrer deux fois la marchandise.** `useReception.js::recevoir` (l. 78) avale l'échec d'annulation (`.catch(() => null)`).
Joué : brouillon 70 + 1, Valider, annulation refusée (409, puis 403). L'écran dit « Reçu… Enregistré ». À la réouverture, le même brouillon revient, « 68 en trop », bouton « Valider : 2 panneaux, 1 onduleur » actif ; un second appui entre 3 unités jamais livrées (74 pour 71). Le serveur réel refuserait peut-être l'onduleur au numéro déjà en stock (non vérifié) ; rien n'arrête les panneaux.
Avec une panne 500, l'annulation reste en file et repart ; entre-temps le brouillon est toujours proposé.
Correction : dire l'échec, et ne plus proposer un brouillon plus ancien que la dernière réception ; mieux, le serveur annule le brouillon dans le même appel.

**2. BLOQUANT. Le résultat d'une livraison reste affiché sur la suivante.** `useReception.js` : `etat` (`fait`, `annule`, `gardee`, `erreur`) n'est jamais remis à zéro quand `commande` change.
Joué : réception de 31, « Voir les livraisons attendues », « Recevoir » sur 28 : l'écran de 28 affiche « Reçu : 72 panneaux, 2 onduleurs. Enregistré · Annuler », sans formulaire. Par lecture, « Annuler » y vise encore la réception de 31.
Correction : remonter l'écran par commande (`key={commande}`).

**3. BLOQUANT. Une réception gardée sans réseau est perdue.** La clé `cleRecevoir` n'est pas liée à la commande, et `fileEnvois.js::garder` remplace le geste de même clé.
Joué (téléphone, même hook) : voir TelReception.md. Même correction que le 2.

**4. Dépendance serveur.** Sur cette branche, `BcfRecevoirCorps` ne lit que `receptions` : note (n° du bon, abîmés), `trop_recu` et `reception.id` seraient perdus. Ne fusionner qu'après ou avec le lot 1, dont les champs correspondent à `envoi_fournisseur.json`.

**5. « Garder en brouillon » peut détruire l'ancien.** `garder` annule d'abord, crée ensuite. Joué : création refusée, brouillon 90 annulé, rien ne le remplace (la saisie reste à l'écran). Créer d'abord.

**6. Le brouillon est annulé même si la réception est refusée au retour du réseau.** Voir TelReception.md.

**7. Livraison entièrement abîmée.** 0 bon, 1 abîmé : Valider et « Garder en brouillon » grisés (« Écrivez ce qui est arrivé ») alors que l'encadré annonce une réclamation.

**8. Mineurs.** Abîmé −1 ne rend pas le « bon état » retiré par +1 (71 reste 71). « 1 étiquette » même pour 2 onduleurs à 2 numéros. Seul le premier brouillon est repris (lecture). `tronque` est calculé, mais la liste ne dit pas qu'elle s'arrête à 200 (lecture).

## Joué et conforme
- Rien de prérempli ; Valider grisé. « Tout est arrivé » : 72 et 2.
- Abîmé +1 : 72 devient 71.
- 80 pour 72 : « 8 en trop : ils n'entreront pas en stock », compte 80 envoyé, résultat en trop affiché.
- Déjà reçu 40 : « Tout est arrivé » met 32, seuls 32 partent.
- Numéros : 3 pour 2 bloque et le dit ; 1 pour 2 passe avec « 1 numéro manquant ».
- Double appui : un seul envoi. Brouillon normal : une entrée, brouillon annulé ; « Annuler » marche.
- Aucun prix vu (Omar et Reda) ; le code n'en lit aucun.
- Lecture en panne (commande ou brouillons) : phrase et « Réessayer ».
- `Reception.test.jsx` : 8 sur 8.

## Tailles
- 1180 × 820 : pas de débordement de page, Valider visible. Les titres « Commandé » et « Déjà reçu » se touchent : 8 px à ajouter.
- 30 lignes, noms longs, 20 000 pièces : le nombre est coupé dans le compteur (60 px pour 56), « 20 148 » sort de sa marge, le bouton Valider monte à 123 px.
