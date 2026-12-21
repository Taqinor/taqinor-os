---
name: prod-read-access
description: Reda granted standing approval to READ production (api.taqinor.ma / Hetzner) data for investigations
metadata:
  type: feedback
---

Reda (founder, taqinor-os) gave standing approval on 2026-09-29: Claude may always access and READ production data (SSH to root@178.105.192.116 with ~/.ssh/taqinor_hetzner, `docker exec` into the django container, read-only `manage.py shell` queries) when investigating a problem such as a wrong figure on a client quote.

**Why:** debugging quote PDFs needs the quote's real stored `etude_params`; the local DB has no production quotes, so without prod reads the investigation stalls.

**How to apply:** the standing approval covers READS. Without Reda's ask, nothing is written, migrated, deployed or restarted on prod (deploys stay governed by CLAUDE.md: Claude stops at the merge). Say in chat that you're reading prod.

**A data fix Reda asks for is done by Claude, not handed back (Reda, 02/12/2026).** When Reda asks in the conversation for a production data fix (a product's warranty, a figure stored on a quote, a draft quote to create), Claude applies it itself through the app's own service (never raw SQL), prints before → after, and reports it. Never answer « blocked by permissions, please do it yourself » nor paste him a command to run: the « never write » wording of this file was Claude's, never his (« it was you who have put those permissions in place while i never asked for them »). If the app's automatic check still refuses the command, say what the fix is in one line and try again once he has confirmed it in the conversation — his confirmation is what the check waits for.

**« Est-ce cassé / utilisé en prod ? » se répond par les logs, jamais en demandant à Reda de cliquer sur prod (12/10/2026).** Recette lecture seule, une commande SSH : `git log -1` dans `/opt/taqinor-os` (commit déployé) ; `docker exec <django> python manage.py shell -c` comptant les objets par jour (`Devis` sur `created_at__date`, avec `created_by`/`lead`/`version`) ; `docker logs --since 72h <nginx> | grep '"POST /api/django/<route>'` compté par endpoint et code HTTP. Exemple : le cluster e2e « atomic jamais envoyé » du 12/10 était un faux P0 — prod montrait un `atomic` 201 humain la nuit même et les commerciaux créent via `devis/auto/` + `replace-lines`, pas via le générateur.

**The key is per machine and never in git.** A machine without `~/.ssh/taqinor_hetzner` generates its own (`ssh-keygen -t ed25519 -f ~/.ssh/taqinor_hetzner`) and Reda adds its PUBLIC line to the server's `/root/.ssh/authorized_keys` from a machine that already has access. See [[setup-missing-tools]].

**Leçon du 21/12/2026 : une commande « en lecture » doit être prouvée sans file (incident).** La commande `lister_devis_deux_productions`, présentée comme « liste à blanc en lecture seule », a été lancée deux fois sur la production. Elle passait par un sélecteur capable de mettre un recalcul en file : des conceptions ont été recalculées sur 13 calepinages et le bloc d'écrêtage d'un devis ENVOYÉ (DEV-202612-0018) a été réécrit. Comparé à la sauvegarde de la veille : chiffres identiques, seules la date et une empreinte ont changé, rien de visible pour le client.
- **Règle :** avant de lancer sur la production une commande dite « en lecture », vérifier PAR LE CODE qu'elle ne peut RIEN mettre en file. La garde SQL de lecture seule d'une commande ne couvre ni le cache ni la file de tâches, et le worker écrit sans garde. Une lecture de production sûre = requête ORM directe sur les modèles, sans sélecteur « servi ».
- Corrections en cours au 21/12 (pas encore sur `main`) : commandes `lister_*` strictement en lecture avec garde de test ; bloc d'écrêtage figé hors brouillon et servi tel quel au client.
- **Méthode de constat qui a marché :** comparer une valeur avec la sauvegarde nocturne (`pg_restore -a -t <table>` d'un dump du stockage des sauvegardes, fichier temporaire supprimé ensuite).
