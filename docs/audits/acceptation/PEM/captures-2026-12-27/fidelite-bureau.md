9 FIDÈLE, 1 PROCHE, 0 ÉLOIGNÉ, 0 ABSENT sur 10 ; S1 : 0, S2 : 2

## Écran, verdict, écarts (détail dans verdicts.json, captures dans cap/)
| Écran | Verdict | Écarts |
|---|---|---|
| Main | FIDÈLE | cosmétique (S4) — après « Appel noté », le sous-titre devient « 0 lead dans votre file. » : « plus votre fiche d'exemple » disparaît alors que la ligne d'exemple reste affichée |
| Bienvenue | FIDÈLE | cosmétique — icônes différentes |
| Geste | FIDÈLE | cosmétique — « Se coche … depuis la fiche » alors que l'utilisateur est sur la liste (libellé du registre, arbitré) |
| Termine | FIDÈLE | arbitré — « Salma a validé votre prise en main, le … » + pastille « Validée » ; colonne « Ensuite » absente (profil métier), « 8 gestes » au lieu de 10 |
| Nouveaute | PROCHE | gêne réelle (S2) — maquette : « Essayer sur mon prochain devis » pour un geste de devis / produit : le même libellé pour le geste « Fixer un rappel » ; au clic : « Fixer un rappel n’est pas à l’écran pour l’instant. Essayez-le sur la fiche d’exemple. » (aucun devis) ; gêne légère — maquette : le titre dit ce qui a changé (« …vous pouvez maintenant joindre la fiche de visite ») / produit : nom du geste et son « À quoi ça sert » général, rien sur ce qui est nouveau (texte du registre) ; cosmétique — pastille « Nouveau » en texte or (maquette : blanc) |
| Referent | FIDÈLE | arbitré — « Vous avez vu Yasmine faire ces gestes ? », « Je l’ai vu faire » / « Pas encore » au lieu de « Valider : Yasmine est prête » ; cosmétique — bouton « Accompagner Yasmine · 1 à valider » à la place de « ? Aide », pastille « 1 » à cheval sur son coin |
| DirNouvelEmploye | FIDÈLE | cosmétique — « Débute dans le métier » sur deux lignes ; gêne légère (S3) — Téléphone vide (état par défaut) : l'avertissement « Sans numéro… » pousse la phrase de pied, coupée sous la barre Annuler/Créer à 1440×900 (cap/x-nouvel-accorde.png) |
| DirSuivi | FIDÈLE | cosmétique — maquette : « valide » / produit : « validera » ; cosmétique — maquette : « Accueil Commercial » dans le rail / produit : absent ; cosmétique, lié aux données — les lignes « À valider » passent avant la ligne « à aider » : le compte bloqué arrive 4e ou 5e, partiellement sous le pli alors que le bouton doré le nomme ; cosmétique — « 1 sur 1 · 4 déjà sus » passe à la ligne |
| DirFiche | FIDÈLE | cosmétique — « Accordée » à gauche de l'interrupteur ; cosmétique — bloc du bas non ancré au bas de l'écran ; cosmétique — rail sans « Accueil Commercial » |
| DirReglages | FIDÈLE | cosmétique — interrupteur « proposée aux nouveaux comptes » éteint (maquette : allumé), réglage de la pile ; cosmétique — titre de la bannière sur deux lignes |

Arbitrages (1) à (6) : constatés tels que dits, sauf (1) : voir S2-1.

## Parcours avec la Commerciale neuve (ha_yasmine)
(a) OK. Après « Fait — passer à la suite » + Confirmer sur la ligne d'exemple, la ligne garde WhatsApp ; désigné, il est doré (plein avec « ? Aide »/bandeau, anneau quand la carte est ouverte). Le vrai lead de contrôle « Reel Haclient » n'a ni repère ni doré (cap/Geste.png, x-mixte-demain.png).
(b) OK. Fiche retirée puis bouton de la carte : « … n'est pas à l'écran pour l'instant. Essayez-le sur la fiche d'exemple. » + « Ouvrir ma fiche d'exemple », qui la recrée et y désigne WhatsApp (x-yaller-sans-exemple.png, x-rouverte.png).
(c) OK. Un seul bouton doré visible pendant le guidage WhatsApp (x-fiche-wa.png). Pendant les gestes devis et PDF en revanche, 3 ou 4 boutons dorés à l'écran (S4).
(d) OK. « Choisissez la date d'aujourd'hui : elle s'enregistre toute seule. Rien n'est réellement planifié. » ; puis « Date gardée. Notez maintenant la visite depuis l'onglet « Visite » » ; « Ouvrir la visite », « Déjà sur place », « Voir ce qui manque », « Terminer l'exemple — rien ne part » ; fiche rouverte : « Visite effectuée » cochée ; geste coché à 6 h 01 (x-planifier, x-date-saisie, x-sur-place, x-fiche-case, x-pem-8).
(e) OK (lecture de la base de revue). Leads réels du compte : 1, celui que j'ai créé exprès ; visites réelles : 0 ; devis sur un vrai lead : 0. La visite et le devis faits sont marqués exemple ; l'écran Devis dit « 0 devis · 1 devis d'exemple, non compté ».

## Défauts fonctionnels
### S2
S2-1. Gestes tous faits, avant validation : « Vos gestes sont faits. Salma doit maintenant dire « Prêt ». » Mot genré écarté par l'arbitrage 1, et aucun bouton « Prêt » n'existe chez le référent (il a « Je l'ai vu faire » / « Pas encore »). Gestes : faire les 8 gestes (1 autre déjà su) puis ouvrir /prise-en-main ; même phrase dans la carte de /crm/relances. Rejoué après rechargement. Attendu : une phrase neutre qui reprend le vrai libellé. (cap/x-pem-8.png, x-main-fini.png, x-ref-salma.png)
S2-2. Carte « Nouveau pour vous » (ga_nadia) : bouton « Essayer sur mon prochain devis » pour « Fixer un rappel ». Gestes : /crm/relances, cliquer le bouton ; aucun devis, message « n'est pas à l'écran » et renvoi à la fiche d'exemple. Attendu : un libellé qui correspond au geste. (cap/Nouveaute.png, x-nadia-essayer.png)
### S3
S3-1. Geste « Appeler et noter le résultat » : le repère entoure « Appeler », ni la carte ni la bulle ne disent que le résultat se note avec « Fait » ; seule une phrase tout en bas du long script le dit. (x-yaller-appel.png, x-apres-appeler.png)
S3-2. Fiche d'exemple neuve : alerte ambre « La fiche client diffère du lead (adresse) » avec « Mettre à jour la fiche client » et « CIN du client ». (x-fiche-wa.png, x-envoyer.png)
### S4
- Nouvel employé, Téléphone vide : la phrase de pied est coupée sous la barre Annuler / Créer (x-nouvel-accorde.png).
- Après l'appel noté, le sous-titre perd « plus votre fiche d'exemple » (Main.png).
- Visite : « Planifier une visite » annonce « Dans Suivi des relances » mais ouvre la fiche ; sa bulle s'intercale entre « Visite prévue le » et son champ ; on termine par un bouton « Voir ce qui manque ».
- Fiche d'exemple, « Confirmation » : la fenêtre propose « Ouvrir WhatsApp » sans dire que c'est un exemple et ouvre wa.me vers 212600000000 avec le texte (connexion bloquée ici).
- Fiche ouverte sans passer par la carte : le repère WhatsApp est sous le pli, sans défilement.
- Deux boutons empilés « Créer ma fiche d'exemple » et « Ouvrir ma fiche d'exemple » pour la même chose.

## À ne pas casser
L'envoi de devis d'exemple (« rien ne part », compté à part), la visite d'exemple, les coches automatiques, l'écran de fin.

## Non essayé / limites
Envoi réel WhatsApp (wa.me bloqué par le réseau de la session). Téléphone hors périmètre. « Pas encore » du référent et « Plus tard » de la carte Nouveauté non cliqués. Une fois, pendant la revue, /prise-en-main a affiché « Prise en main n'est pas activée » : réglage de module basculé sur la pile partagée, pas par moi ; non compté. La pile n'a pas été redémarrée.

## Comptes et données laissés
ha_yasmine / <mot de passe de la pile de revue> (validée), ha_salma / <mot de passe de la pile de revue> (son référent, à la place de pem_referent) ; lead réel de contrôle #118 « Reel Haclient » ; fiche d'exemple #119, devis EXEMPLE-38 (envoyé, exemple), visite d'exemple #11. Réglage « Faire un mouvement de stock » masqué puis démasqué (vérifié). Aucun fichier du dépôt modifié.
