# ACAL890 : rejeu du relecteur D (lot 93)

Front servi : `index-Bxo9XBZz.js` (relivraison du 28/12/2026, 04:24). Rejeu : 28/12/2026 ; spec en lecture seule de 05:34 à 05:38, processeur à 97 % au début et 100 % à la fin. Ni `CAL_PERF_ECRIRE` ni le fichier de limite n'ont été touchés.

| Clause | Verdict | Mesure |
|---|---|---|
| Trois tailles mesurées, dans un fichier avec date et commit | TENUE | `frontend/e2e/calepinage-perf.limite.json`, 27/12/2026, commit `bd0221b063`. Médiane / limite : 2 000 modules 280 / 560 ms ; 5 000 456 / 912 ms ; 10 000 576 / 1 152 ms. |
| Plus grande taille sous le seuil de la spec | TENUE | Seuil 500 ms : 5 000 passe (456), 10 000 non (576). Le fichier dit 5 000. |
| La limite est un nombre lu du fichier, non tapé | TENUE | L'écran affiche le même nombre : « « Remplir automatiquement » est limité à 5 000 panneaux par zone et ce toit en recevrait 11 498 : réduisez le contour, ou tracez le toit en plusieurs zones. » Deux passes (dossier 1154, 200 × 200 m), 146 panneaux avant et après. Je n'ai pas vu l'écriture du fichier : je n'en lis que le contenu. |
| Sous la limite, le remplissage marche | TENUE | Dossier 1157, 100 × 100 m : 2 956 panneaux ajoutés, de 146 à 3 100. |
| La spec échoue si une taille devient plus lente que sa trace | TENUE | Le garde-fou se déclenche et nomme la limite : « 2000 modules : médiane 784 ms (792, 776, 784), au-dessus de la limite 560 ms de calepinage-perf.limite.json ». |
| Les trois tailles restent sous leur limite sur le front servi | **NON JOUÉE au repos** | 2 000 : 784 ms pour 560, poste saturé. La spec s'arrête à la première taille rouge : 5 000 et 10 000 non remesurées. Il faut un poste au repos. |

## Constats

1. **La page se fige sur un grand toit.** Zone de 200 × 200 m : blocages de 11 à 20 s, le clic met 36 puis 52 s à répondre. Remplissage de 100 × 100 m : 17,6 et 12,3 s. Processeur à 100 % : à remesurer au repos avant d'en faire un défaut.
2. La spec imprime « charge 0.00 » alors que le processeur est à 100 % : même constat que dans `L93D-ACAL1347.md`.

Captures : `L93D-890-grand-p1.png`, `L93D-890-grand-p2.png` (refus), `L93D-890-petit-p1.png`, `L93D-890-petit-p2.png`.

COCHABLE : NON — BLOQUÉE HORS CODE : poste au repos. Le critère « fini quand » du titre est tenu ; il reste à lancer une fois `calepinage-perf.spec.js -g ACAL890`, sans `CAL_PERF_ECRIRE`, processeur sous 20 %. Vert : cochable. Rouge : ralentissement réel depuis le 27/12, à corriger sans relever la limite.
