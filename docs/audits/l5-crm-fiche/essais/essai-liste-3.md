# L5 CRM fiche, troisième essai : liste des leads et serveur

Code servi : c48502f44, relu huit fois entre 00:11 et 01:17, inchangé. Captures, scripts et JSON : `C:/dev/taqinor-pile-revue/preuves-crm-fiche/essai-liste-3/`. « p1, p2 » = passes. Les bandes grises et les petits points noirs des captures sont mon masque des noms, pas un défaut du produit.

## 1. Tâches

| Tâche | Verdict | Mesure | Capture |
|---|---|---|---|
| 064 recherche serveur ≤ 300 ms | NON TENU en partie | admin : CRL 405–565, Nou 702–778, 0661 350–386, casablanca 749–828, ben mohamed 233–270 ms ; commercial jusqu'à 1248 ms (environ 150 ms de réseau compris) | JSON |
| 288 listes de référence | TENU | motifs 178–205, tags 149–190, canaux 129–157 ms | JSON |
| 111 pas de relecture après un geste | TENU (1440 et 1366, 2 passes) ; part « 25 lignes cochées » NON JOUÉE | 0 relecture de `leads/?page`, défilement identique (127→127, 0→0) | `11-reste-p3-1366light-bas-*.png` |
| 115 même montant partout (devis à deux options) | NON TENU, UNE SEULE passe | liste des devis « 42 500,00 / 72 700,00 MAD · 2 options » (texte lu ; la capture montre ce format sur d'autres devis, pas celui-ci) ; fiche client « 72 700,00 MAD » seul (regardée) ; fiche lead « 72 700 MAD » puis le détail des deux options (texte lu) | `12-clients.png`, `12-devis.png` |
| 121 changer l'étape, annuler | TENU | souris, clavier, doigt 390 clair et sombre | `09-tel-*-doigt-*.png` |
| 125 retour à la même ligne | TENU | 40e ligne 579/579, repère 2 s, vue, recherche et tri gardés | JSON |
| 128 jamais de faux zéro | TENU | « - » puis le compte ; « La liste n'est pas entièrement lue » jusqu'à la fin | `10-lecture-p1-1440-vide-14.png`, `-vide-fin.png` |
| 161 | TENU | `auth/me` une fois, résumé une fois avant la première ligne | JSON |
| 163 | TENU | 650+0+925+24 = 1599 = À traiter ; autres critères dans « Plus de filtres » | `11-reste-p1-1440light-plus-filtres.png` |
| 165 | TENU bureau et téléphone | « 953 fiches masquées … Tout montrer » ↔ « Revenir à ma vue » | `09-tel-*.png` |
| 168 menu ⋯ | NON TENU | saisie express, export (1,6–2 s), plein écran bons ; doublons peu fiable ; Importer sans sortie visible (section 3) | `11-reste-p1-1440light-doublons-fini.png`, `08-divers-p2-1440light-points-Importer.png` |
| 169 neuf colonnes | TENU | 0 défilement latéral ; ajouter Score (10e) coupe « Devis envoyé » et crée 43 px | JSON |
| 175 tableau | TENU | sommes, retards, bandes Signé et Froid ; Échap garde l'étape | `08-divers-p4-1366light-bande-froid.png` |
| 176, 177 | TENU | tableau | JSON |
| 180 recherche au téléphone | TENU | frappe immédiate, 16 px, 44 px, 0 défilement latéral | `09-tel-*.png` |
| 186 contrastes | TENU au bureau ; sombre au téléphone NON JOUÉ | 0 texte < 4,5 ; contour de la recherche 3,19 / 3,52 ; anneau 2 px | JSON |
| 187 une seule couleur forte | TENU | 1,29 % au tableau, 0,24 % en liste | JSON |
| 247 | NON TENU en partie | recherche 0,43–0,47 s pendant la lecture (bon) ; première ligne vers 6,2 s au lieu de 1 s | JSON |
| 249 retards | TENU liste et téléphone | « 7 j » fort, « 2 j » pâle ; échéance un jour férié = ▲ sans nombre ni date au tableau | `06-carte-p1-1440light-CRL-Retard1.png` |
| 251, 252, 254 | TENU | « 1 devis » lisible en sombre | JSON |
| 253 message après passage | NON TENU | tableau bon (« Passée de Nouveau à Contacté », Annuler 9,8 s) ; liste « Étape modifiée. » seulement ; téléphone : chevauche « + Nouveau lead » | `11-reste-p3-1366light-bas-1.png`, `09-tel-p1-light-doigt-toast.png`, `09-tel-p1-dark-doigt-toast.png` |
| 255, 256 | TENU | une carte par groupe, rayon 18, clair et sombre | `09-tel-*.png` |

Aussi vu : 170, « Rappeler » entier, mais « Relance commerciale » coupé (117/134 à 1440, 105/134 à 1366) ; 188, aucun décalage (première ligne y = 272 pendant et après la lecture).

Saisie express : TENU. Vide, deux messages ; numéro connu, « Doublon possible … Ouvrir » ; nom et e-mail, créé en 678 ms et fiche ouverte. Le curseur part sur un champ de fichier caché, pas sur Nom.
Page Clients : TENU, « Devis » et « Depuis » visibles à 1440 et 1366.

## 2. Signé vers Froid

- Fiche, liste et carte (au moins 2 passes) : « Froid… » est proposé, la confirmation promet que le devis repassera en « Envoyé » et que le chantier sera annulé, on choisit un motif, puis le serveur refuse (409) « Cette fiche est signée : elle ne passe pas au Froid… », affiché deux fois. `03-p1-fiche-3-800.png`, `03-p1-liste-3-800.png`, `03-p1-carte-3-2500.png`.
- En masse : accepté avec « Fiche de test » ; « Projet repoussé » écarté clairement ; « Injoignable » écarté avec le texte brut « injoignable exige 5 appels tracés (0 trouvé) ». `03-p2-masse-2-4000.png`, `03-p3-masse-2-4000.png`.
- Après la masse, le devis est bien « Envoyé » et le chantier bien annulé (API : `annule: true`). Mais la fiche client montre encore ce chantier « Signé », sans dire qu'il est annulé (`12-clients.png`, une passe).

## 3. Défauts, du plus gênant au moins gênant

1. Signé → Froid : proposé, confirmé, motivé, puis refusé par trois chemins ; accepté en masse.
2. « Chercher les doublons » : 11,8–13,9 s au serveur ; sur 3 passes à l'écran, une réussie (15,9 s), une « Impossible de charger les doublons. » (20,4 s), une erreur 502. Sa fenêtre passe sous la barre du haut.
3. Liste : choisir une étape dans la cellule n'enregistre rien tant qu'on ne clique pas ailleurs ou Entrée, sans rien dire (3 passes). `11-reste-p3-1366light-bas-choisi.png`.
4. Première ligne en 5,6 à 7,8 s, cible moins de 3 s.
5. 253 : la liste ne dit pas d'où à où ; au téléphone le message chevauche « + Nouveau lead ».
6. Montant d'un devis à deux options différent selon l'écran (une passe).
7. Chantier annulé montré « Signé » dans la fiche client (une passe).
8. Importer : aucun bouton fermer, Échap sans effet (2 passes) ; « Choose File » en anglais. `09-tel-p1-light-points-Importer.png`.
9. Passage en masse : code technique « [QUOTE_SENT] » dans le message (2 passes) ; la barre dit « Ne recule jamais une étape » alors que Froid en masse le fait. `08-divers-p1-1440light-masse-apres.png`.
10. Motifs internes offerts : « Contact Odoo froid archivé », « Liste froide : deux appels sans réponse », « Fiche de test ».
11. Badge « Archive » sur un lead non archivé (tableau et fiche, `12-fiche.png`).
12. Second texte du message de la fiche (nom du lead) presque illisible, sombre sur marine. `11-reste-p1-1440light-fiche-toast.png`.
13. Noms coupés à 1366 et 1440 alors qu'il reste du blanc à droite.
14. WhatsApp en masse sans modèle : bande vide, bouton grisé, aucune explication. `08-divers-p1-1440light-wa-ERR.png`.
15. Tableau : résultat de recherche dans Froid hors écran à droite ; pastilles de compte plus étroites que le nombre. `11-reste-p1-1440light-pastille-carte.png`, `08-divers-p2-1440light-zoom.png`.
16. Mineurs : ouvrir Froid fait défiler et coupe « Nouveau » ; téléphones clients bruts « 212600998120 ».

## 4. Mesures

- Lignes entières : 15 (1440 clair), 16 (1440 sombre), 12 (1366 clair), 13 (1366 sombre), 5 au téléphone. Tableau à 1366 : 16 cartes, environ 3 entières par colonne.
- Compteurs : admin 211–325 ms, commercial 191–204 ms (à l'ouverture de la page 753–4258 ms). `leads/?page=1` : admin 562–793, commercial 915–1151 ms.
- Première ligne : admin 6,2 / 7,3 / 6,5 / 7,8 s ; commercial 7,6 / 7,3 / 6,9 / 6,6 ; responsable 5,6 / 6,4. 22 requêtes avant elle.
- Fin de lecture : admin 26–32 s (42–60 s sous charge), commercial 10,6–11,9, responsable 33–34.
- Console : avertissements `HydrateFallback` et polices seulement ; 409 provoqués ; un 502 sur `crm/leads/doublons/`.

## 5. À vérifier

- Serveur lent (passage d'environ 5 s) : annuler vite donne un 409 et trois messages à la fois. Lié à la charge.
- Liste des devis : « Reste à payer » compte 72 700 pour un devis à deux options et 42 500 pour un autre. Texte lu, une passe.
- Recherche du haut depuis l'écran Devis : les résultats s'affichent dans une bande d'environ 30 px, illisible (`12-devis.png`, une passe, hors liste des leads).

## 6. Non joué

111 avec plus de 25 lignes ou des lignes cochées ; aperçu WhatsApp en masse (aucun modèle sur l'ERP d'essai) ; 186 en sombre au téléphone ; 253 au téléphone sur la liste et la fiche ; 064 sans le réseau ; montant du PDF et du lien client pour 115 ; seconde passe en sombre de plusieurs tâches.

## 7. Leads gardés et incident

Leads : CRL-Masse A à F (2698–2700, 2708–2710), 2701, CRL-Retard (2702–2704), CRL-Signe 2705, CRL-Deux options 2711, CRL-Express 1. Retards posés par l'API (`relance_date`), pas par l'écran.
Incident : une commande à moi sur `comptes.txt` a affiché dans ma session les noms et rôles des comptes d'essai et environ cinq caractères du mot de passe de `anon_tech`. Rien n'est recopié dans les fichiers de preuve.
