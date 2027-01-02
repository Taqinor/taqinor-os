# Relecture G10, commits 3b26289ef8 (B-2) et d16ac662a6 (B-1)

Méthode : copie de 2cc8263caf (qui contient les deux commits) dans `scratchpad\relu-d3`, `npm ci`, vraie application construite
deux fois : « après » = 2cc8263caf ; « avant » = la même avec `placerALecran.js` de 251271f444. Serveur simulé par les aides e2e du
dépôt. Aucun fichier du produit modifié. Seule retouche, dans la copie : trois imports précisés en `.jsx` (EcartsDevis, Journal), car
Windows confond deux fichiers qui ne diffèrent que par la casse.

## B-1 : LEVÉ
- Code : `placerALecran.js:81-82` écarte ce qui s'ajoute dans `.cs-appel__zone` et tout nœud qui contient cette zone.
- Essai B-1 du commit, `/crm/relances` et `/crm/cockpit` : après, 4 réussis sur 4 (Chromium et WebKit) ; avant, 4 échecs sur 4, la zone
  défile de 521 et 563 px (Chromium), 520 et 562 px (WebKit). L'essai détecte donc bien le défaut.
- Sonde à part (Chromium, 390 x 844, questions servies après 0, 300 et 900 ms : même résultat pour les trois) :

| Écran, forme du script | Zone défilée avant / après | Phrase visible avant / après |
|---|---|---|
| relances, script entier | 521 / 0 px | 0 / 97 px sur 276 |
| cockpit, script entier | 563 / 0 px | 0 / 81 px sur 302 |
| les deux, trois questions | 215 / 0 px | 73 / 225 px sur 260 |

- Réserve : la phrase ne bouge plus, mais elle n'est pas ENTIÈRE avec le texte simulé : elle dépasse la zone (254 px) et, dans le
  script entier (forme par défaut), commence 156 à 172 px plus bas. Cela vient de la hauteur de la zone (30dvh, N4), pas de ces
  commits. Le titre de l'essai dit « entière » ; il exige seulement « zone non défilée, et autant de phrase que la place le permet ».
- Sans attente fixe : oui (réponse retenue puis lâchée, `expect.poll` ; aucun `waitForTimeout` dans l'essai).
- « Ne réagit qu'à un geste » : vrai pour le script. Ailleurs la règle reste un délai (1,5 s après le dernier geste, ligne 77) : un
  champ arrivé du serveur dans ce délai, hors zone du script, serait encore placé. Aucun cas fautif constaté.
- N1/B1 tiennent toujours, sur la version d'après :
  - B1 (14 ouvertures, dont « À rappeler », « Ne plus me contacter », « Perdu » ; 2 écrans, avec et sans ancrage) : 8 sur 8.
  - N1 (issue touchée dans le script) : 7 sur 8. L'échec (WebKit, cockpit) est un bouton introuvable au clic (`spec.js:378`), pas un
    formulaire mal placé. Rejoué 8 fois : 1 échec après, 2 échecs avant. Essai déjà instable avant ce commit ; cause non cherchée.
  - F7, N2, N4, L5S-155 : tous réussis.

## B-2 : LEVÉ pour la fausse étiquette, mais le correctif crée N-1 (ci-dessous)
- Code : `LigneDepliee.jsx:42-45`. « Note du report » si `nb_reports > 0`, sinon « Note » : même règle que `file_suivi.py:626`.
- Note du moteur : l'écran ne la reconnaît pas et ne recopie aucune liste. Il n'écrit la note que si la phrase servie la cite
  (`code` « note », ou « rappel » avec un « « »). La seule liste est celle du serveur (`_NOTES_MOTEUR`) : pas de dérive entre les deux.
- Règle du serveur exécutée seule : « Posée automatiquement… » et le relevé du point d'eau, même reportés, donnent la phrase ordinaire,
  donc rien à l'écran.
- Débordement : essai B-2 (500 signes dont 480 d'un seul tenant) réussi sur Chromium et WebKit, 0 px hors de la ligne.
- Tests : `LigneSuivi`, `gestesLigne` 186 sur 186 ; `PanneauScriptAppel` 70 sur 70.
- Reste, ANTÉRIEUR et côté serveur : `_NOTES_MOTEUR` est incomplète. « À demander au client avant de chiffrer : … »
  (`cadence_filet.py:882`) et « Le client a demandé une visite : … » (`cadence_signaux.py:758`) n'y sont pas. Sur une étape reportée
  sans nouvelle note, le serveur rend « Note du report : « À demander au client… » » (exécuté), et l'écran le répète.

## Nouveau bloquant
### N-1. Une note écrite par la personne disparaît de la ligne quand la phrase servie ne la cite pas (introduit par 3b26289ef8)
- Où : `LigneDepliee.jsx::citeLaNote`. Avant ce commit la note était toujours écrite ; sur `origin/main` aussi (`LigneDepliee.jsx:45`).
- Cas (règle du serveur exécutée seule) :
  1. une phrase passe devant : réponse du client, remarque du responsable, devis rouvert ou qui expire. Étape reportée avec « Rappeler
     après la paie » et devis qui expire demain : phrase « devis », note absente ;
  2. la note contient « touche » ou « cadence » (`_MOTS_INTERNES`) : « Il touche son salaire le 5, rappeler après » donne la phrase
     ordinaire, note absente. Même effet sur un rappel promis (`_citer` ne cite pas), lu dans le code.
- Pour qui : la commerciale, le jour du rappel. Contredit L5S-152 et L5S-265 (« relu sur la ligne »).
- Pas de perte de donnée : la note reste sur l'étape et, selon le contrat de `reporter`, au journal. Elle ne se lit plus sur la ligne.
- Le commit l'annonce comme limite, et le test la fige : `LigneSuivi.test.jsx:456` exige que la note humaine ne s'écrive pas.
- Attendu : le serveur sert la note de la personne dans une clé à part (résultat de `_note_de_la_personne`) et l'écran l'écrit
  toujours, avec la même étiquette.

## Non exécuté
- Tests Django (Django absent du poste) : seules les fonctions pures de `file_suivi.py` ont été exécutées, isolées.
- ERP d'essai et vrai téléphone : non joués. Le reste de `suivi-telephone.spec.js` (dont L5S-152) : non joué.
- La branche a avancé pendant la relecture (99aaf2a547, montant du devis) : hors demande, non relu.

## OPTIONNEL
- Le titre de l'essai B-1 devrait dire « ne défile pas » plutôt que « reste entière ».
- `citeLaNote` cherche un « « » dans le texte d'un rappel : un changement de ponctuation au serveur cacherait la note sans erreur.
