# ERP d'essai du serveur

Un second ERP, pour essayer un code et le prouver à l'écran avant livraison (D-ACAL-376). Il est installé sur le serveur
de production, dans `/opt/taqinor-essai`, **à côté** du vrai.

## Ce qu'il ne touche pas

- Six conteneurs `essai-*`, leur réseau `essai-net`, leurs volumes `essai-pgdata` / `essai-miniodata`, hors du projet
  compose `erp-agentique` : un déploiement du vrai ERP ne les touche pas.
- Base : copie anonymisée (société `taqinor-anon`). Aucune clé réelle, e-mails en console, ni tâches planifiées ni IA ;
  la garde `controle_tour0` le revérifie à chaque démarrage (`lancer.sh`).
- Rien d'ouvert sur Internet. Mémoire ≈ 1,15 Go au repos ; si elle manque, le noyau sacrifie l'essai avant la production.

## S'en servir (depuis le portable)

```bash
bash scripts/erp-essai/tunnel.sh   # ou la copie du portable : C:/dev/taqinor-pile-revue/serveur-essai/tunnel.sh
```

Puis `http://127.0.0.1:5260`, avec un compte de revue `anon_*`. Les mots de passe sont dans
`C:/dev/taqinor-pile-revue/comptes.txt` sur le portable, jamais dans le dépôt.

## Servir un autre code

```bash
git fetch origin
bash scripts/erp-essai/livrer.sh <commit ou ref>   # sans argument : origin/main
```

L'écran est construit dans un conteneur Linux du portable (Docker doit tourner), l'image serveur sur le serveur
(≈ 4-5 min). Seules les nouvelles migrations passent ; aucune donnée n'est rechargée. Revenir à un code plus ancien
n'annule pas les migrations déjà passées.

## Démarrer / arrêter (sur le serveur)

```bash
bash /opt/taqinor-essai/lancer.sh    # démarre, contrôle, dit quel code est servi
bash /opt/taqinor-essai/arreter.sh   # arrête tout, les données restent
```

Les scripts de `serveur/` sont la copie de ceux de `/opt/taqinor-essai` : `livrer.sh` ne les envoie pas, une
modification ici doit être recopiée sur le serveur. `essai.env` (secrets d'essai) n'est pas dans le dépôt.

## Limites

- Un seul code servi à la fois. Prévenir avant de livrer ; ne jamais livrer pendant qu'un relecteur s'en sert.
- Pas pendant un déploiement du vrai ERP (le serveur refuse alors de construire).
- Aucun accès depuis les sessions cloud : tunnel SSH depuis le portable seulement.

## Tout retirer — seulement sur demande du fondateur

Sur le serveur : `arreter.sh`, puis supprimer les conteneurs `essai-*`, les volumes `essai-pgdata` et
`essai-miniodata`, le réseau `essai-net`, les images `essai-django:*`, et enfin le dossier `/opt/taqinor-essai`.
