# Fiche de l'instrument — L5 visites, tour 1

- Front : http://127.0.0.1:4061 · serveur : http://127.0.0.1:8061 · base `l5vis` · Redis `l5vis-redis` · MinIO à
  soi `l5vis-minio` (photos et PDF fonctionnent, stockés localement, jamais ailleurs)
- Code servi : `origin/main` (vague 1 du L5 visites incluse, PR #1601) — sha et heure : voir « Code servi » ci-dessous.
- Contrôle du tour 0 de l'instrument : sortie collée dans `../ETAT.md`.
- Société : « TAQINOR Démo ». Mot de passe commun des comptes de revue : `Revue@L5vis-2026` (comptes locaux
  jetables, base détruite à la fin).
- Comptes (un par relecteur, ne touche JAMAIS ceux des autres) :
  | Compte | Rôle | Ce qu'il a au départ |
  |---|---|---|
  | `rv_t1f`, `rv_t1s`, `rv_t1b`, `rv_t1acc`, `rv_t1cout` | Technicien | 3 visites AUJOURD'HUI (09:00 Benali résidentiel Casablanca, 11:00 Tazi résidentiel Mohammedia, 14:30 Ferme Ouled agricole Berrechid) + 1 demain (Lahlou commercial) ; leads marqués `[t1f]` etc. |
  | `rv_b1f`, `rv_b1b`, `rv_b1acc` | Responsable (bureau) | 2 visites TERMINÉES à relire (Benali, Tazi, faites par `demo_tech`) + 1 visite dans 2 jours ; leads dont il est propriétaire, marqués `[b1f]` etc. Voit aussi toutes les visites de la société. |
  | `rv_t1vide` | Technicien | rien (état vide) |
- Réinitialiser ton compte (l'orchestrateur le fait à ta demande, ≈ 20 s) : demande-le dans ton rapport ; tu peux aussi
  repartir d'un AUTRE de tes leads.
- Absents à dire : worker Celery (aucun effet asynchrone), clés d'IA et WhatsApp (aucun envoi : les messages s'ouvrent
  en lien wa.me, c'est voulu), e-mail (sortie console). Le site public pointe `http://site-public.invalid` (exprès).
- Horloge : l'heure réelle du poste (Africa/Casablanca côté serveur).
- Journal du serveur : demandé à l'orchestrateur (tu n'as pas le droit à `docker`).

## Code servi
`origin/main@51378db3c` — servi depuis le 05/12/2026 09:55 UTC. Connexion : `POST /api/django/token/` (jeton en cookie, ≈ 2-3 s : hachage du mot de passe, ce n'est pas un constat). Premier appel après une pause : jusqu'à 10 s (mise en chauffe du serveur de dev), à rejouer avant tout constat de lenteur.
