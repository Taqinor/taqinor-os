---
name: deploy-manuel-1711
description: 01/01/2027 — Claude déploie lui-même après chaque merge (scripts/deploy-prod.ps1) ; la minuterie automatique du serveur reste arrêtée depuis le 17/11/2026
metadata:
  type: project
---

**Décision du fondateur (01/01/2027) : « deploy yourself and keep this in memory and supress the old i deploy ».**
Depuis ce jour, c'est Claude qui lance `scripts/deploy-prod.ps1` après chaque merge sur `main` (séquence d'`origin/main`,
un deploy par merge, jamais pendant qu'un autre tourne), puis qui vérifie de l'extérieur, en lecture seule, que le
BACKEND sert le commit mergé avant d'écrire « en ligne ». L'ancienne consigne « s'arrêter au merge, à déployer par toi »
(08/09/2026) est retirée. La minuterie automatique du serveur reste ÉTEINTE : Reda n'a pas demandé de la rallumer.

**Décision du fondateur (17/11/2026) : « stop the automatic deploy and only let me do it manually ».**

- Mesuré ce jour-là : 10 deploys automatiques dans la journée de travail, chacun redémarre les conteneurs 3 à 9 minutes.
- Fait sur le serveur le 17/11 à 13:06 UTC : `systemctl disable --now taqinor-autodeploy.timer` (minuterie éteinte et
  désactivée). Le service `taqinor-autodeploy.service` reste : `scripts/deploy-prod.ps1` le démarre à la main, comme avant.
- Conséquence : un merge sur `main` n'est PAS en ligne tant que Reda n'a pas déployé. Le dire dans chaque rapport
  (« mergé — à déployer par toi »), et ne jamais annoncer « en ligne » sans l'avoir vu.
- Ne jamais réactiver la minuterie (ni lancer `scripts/serveur/installer-serveur.sh` ou l'étape 9 de
  `docs/production.md`, qui l'activent) sans demande de Reda. Pour la rallumer : `systemctl enable --now taqinor-autodeploy.timer`.
- Le site public (`apps/web`) reste déployé automatiquement par Cloudflare à chaque merge : rien n'a changé là.

**Why:** les redémarrages en pleine journée coupent le travail des commerciales.
**How to apply:** après un merge, lancer le deploy, le vérifier de l'extérieur, puis dire à Reda ce qui est en ligne.

**Incident du 18/11/2026 — premier deploy manuel après l'arrêt de la minuterie : Django n'a pas été redémarré.**
CLOS le 18/11 à 16 h 35 UTC : séquence courante relancée par Reda (`DEPLOY a0e492a1f8 — OK`), puis relu de l'extérieur :
0 erreur sur 60 appels, l'adresse-témoin répond 401, `dernier_demarrage.sha` = `a0e492a1f8`.

- Constaté de l'extérieur, en lecture seule, de 11:28 à 12:25 UTC : le site servi porte les écrans du matin (fusions 2
  et 3 de Tâches), mais Django répond avec le code de la VEILLE — l'adresse
  `/api/django/ventes/etude-ci/recomposer-batteries/`, née le 17/11 à 14:18 UTC, répond 404 sans connexion au lieu de
  401 (0 réponse 401 sur 50) — et 47 % des appels (214 sur 453), tous chemins confondus, reçoivent la page nue
  « Internal Server Error » de gunicorn (141 octets, sans `x-request-id`).
- Mécanisme, reproduit en local : gunicorn `--preload` garde en mémoire le code de son démarrage, mais les routes et
  les vues ne sont importées qu'à la PREMIÈRE requête de chaque worker. Un worker né après le changement des fichiers
  importe des vues neuves contre des modules anciens : erreur d'import à chaque requête, hors de la gestion d'erreur de
  Django. Les workers nés avant continuent de servir l'ancien code ; à mesure qu'ils meurent, tout tombe.
- Cause CONFIRMÉE (sortie du serveur collée par Reda, et sa parole) : les deux deploys du jour sont partis de son
  PORTABLE, dont `scripts/deploy-prod.ps1` date d'avant le 10/11 (ADCG1). L'ancienne séquence manuelle avançait le
  code, reconstruisait le front, migrait, mais ne redémarrait pas Django quand le front était reconstruit. Signature
  sur le serveur : `/opt/autodeploy/deploy.log` SANS aucune ligne du jour (la séquence courante en écrit une à chaque
  passage), `last_deployed_commit` resté à la veille, `django_core : Up 28 hours` à côté de `frontend : Up 14 minutes`.
- Second défaut trouvé au deploy de clôture, dans la séquence COURANTE cette fois : `fastapi_ia` est resté
  « Up 28 hours » sous un « DEPLOY — OK » (et le journal disait « rebuild ciblé : frontend », sans nginx). Cause :
  `echo "$CHANGES" | grep -q` sous `pipefail` — `grep -q` sort au premier chemin trouvé, `echo` meurt de SIGPIPE et le
  test rend FAUX ; toujours au-delà de 64 Ko de noms de fichiers, parfois en dessous (lot du jour : 737 fichiers).
  Django et Celery n'ont été sauvés que par `DEPLOYED_SHA`, qui les fait recréer. Corrigé le 18/11
  (`lot_contient()`, sans tube ; test `test_gros_lot_backend_et_nginx_toujours_vus`).
- Remède : la séquence d'`origin/main`, jamais une copie locale ancienne. Une ligne, depuis le PC de Reda :
  `ssh -i $env:USERPROFILE\.ssh\taqinor_hetzner root@178.105.192.116 "cd /opt/taqinor-os && git fetch origin main && git show origin/main:scripts/auto-deploy.sh > /opt/autodeploy/auto-deploy.sh.neuf && chmod +x /opt/autodeploy/auto-deploy.sh.neuf && mv /opt/autodeploy/auto-deploy.sh.neuf /opt/autodeploy/auto-deploy.sh && rm -f /opt/autodeploy/commit_en_echec && systemctl start taqinor-autodeploy.service; tail -n 12 /opt/autodeploy/deploy.log"`
  (c'est exactement ce que fait le `deploy-prod.ps1` courant) ; puis mettre à jour le dossier local (`git pull` sur `main`).

- Garde-fous posés dans le DÉPÔT le 18/11 (actifs au prochain deploy de Reda avec la séquence courante) : l'étape
  `commit_servi` d'`auto-deploy.sh` exige `dernier_demarrage.sha` = commit déployé (sinon ÉCHEC + retour arrière) ;
  le marqueur n'est plus posé par les `python -c` du deploy (`core/health.py::est_processus_serveur`) ; `wsgi.py`
  charge les routes au démarrage (plus d'import requête par requête) ; un crochet git `reference-transaction` posé
  par la séquence fait mourir une vieille copie de `deploy-prod.ps1` à son `git reset`, avant tout build
  (contournement conscient : `TAQINOR_SEQUENCE_DEPLOY=1 git …`) ; le skill `problemes-prod` compte les pages nues.

**How to apply :** après un deploy de Reda, vérifier de l'extérieur que le BACKEND sert le commit attendu, pas seulement
le front, avant d'écrire « en ligne » : (1) une adresse née du dernier merge backend répond 401 sans connexion, pas
404 ; (2) aucune page nue de gunicorn sur 30 appels à `health/ready` ; (3) `health/ready` → `dernier_demarrage.sha` porte
le commit (il est resté nul tout ce temps : signe que la séquence courante ne tournait pas).
Quand le doute porte sur le serveur, ne pas donner une commande de deploy de plus : faire coller d'abord la lecture
seule (`git log -1` dans `/opt/taqinor-os`, `cat /opt/autodeploy/last_deployed_commit`, `docker ps` avec les durées,
`tail /opt/autodeploy/deploy.log`, première erreur de `django_core`) — c'est elle qui a tranché en une minute, après
des heures de mesures de l'extérieur. Après un « DEPLOY — OK », lire aussi les durées de `docker ps` : un conteneur
resté « Up N hours » n'a pas pris le code.

**06/12/2026 — exception pour les lots du calepinage L5 (réponse du fondateur, question interactive, D-ACAL-238).**
Question : « Qui déploie les lots du calepinage à partir de maintenant ? » Réponse : « Toi, Claude, sans attendre ».
- Après la fusion d'un lot du calepinage L5, la session L5 lance elle-même `scripts/deploy-prod.ps1` (script d'`origin/main` à
  jour, un seul déploiement par lot, jamais deux à la fois, jamais la minuterie), sans attendre que le fondateur ait lu la liste
  des changements — elle la lui écrit quand même.
- Puis un tour court sur l'ERP réel, en LECTURE SEULE (ou sur un dossier d'essai clairement nommé) : carte avec la vraie clé,
  un PDF `/proposal`, une simulation, la vitesse. Jamais de rejeu qui écrit sur un dossier réel.
- Options écartées : Claude après lecture de la liste par le fondateur ; le fondateur comme avant.
- Cette exception est LIMITÉE aux lots du calepinage L5. TOUTE AUTRE session s'arrête toujours à la fusion : « mergé — à
  déployer par toi ». Tout le reste de ce fichier (minuterie jamais réactivée, séquence d'`origin/main`, vérification de
  l'extérieur après un déploiement) reste en vigueur.

## Repris de l'index (23/12/2026)

- second défaut corrigé (gros lot : « le backend n'a pas bougé », fastapi_ia jamais redémarré)
