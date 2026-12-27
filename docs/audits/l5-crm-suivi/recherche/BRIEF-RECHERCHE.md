# Brief des lanes de recherche — suivi commercial

Lis d'abord `docs/audits/l5-crm-suivi/BRIEF-COMMUN.md`.

## Le contexte à garder en tête
TAQINOR est un installateur solaire au Maroc (résidentiel, commerce et industrie, pompage agricole). Une commerciale
principale traite les demandes, presque toutes arrivées par publicité Meta ; le canal réel est le téléphone et WhatsApp.
Son outil quotidien est un ERP maison : une file « À faire aujourd'hui », un écran « Suivi des relances », un script
d'appel guidé, des réponses qui posent l'étape suivante, un bloc « Contrôle du suivi » (le fondateur vérifie que le
planifié est fait), un cockpit d'équipe. Constat de production du 26/11 : elle fait environ 100 % du planifié ; les trous
sont les soirs, les week-ends et les fiches d'autres comptes. L'équipe compte une à trois personnes.

## Ce qu'on cherche
Ce que font les meilleurs, concrètement et à l'écran, pour que le suivi d'un prospect soit FAIT, vite, sans rien oublier,
et pour qu'un responsable le voie. Pas de généralités : des mécanismes précis (ce qui s'affiche, dans quel ordre, ce qui se
fait en un clic, ce qui se passe quand on reporte, quand on ne répond pas, quand le client répond hors plan).

## Règles
- Budget : celui écrit dans ta consigne (recherches web comptées ; les lectures directes de pages ne comptent pas, mais
  restent utiles : préfère lire la documentation officielle et les pages citées plutôt que relancer une recherche).
- Lis les pages directement. Une affirmation = une adresse lue dans CETTE session. Rien de mémoire : si tu ne l'as pas lu,
  écris « non vérifié ».
- Un site qui bloque les lecteurs automatiques n'est jamais contourné (pas de cache, pas de miroir, pas d'archive pour
  passer une barrière) : note-le dans « non lus » et prends une autre source.
- Distingue ce qu'un éditeur PROMET (page de vente) de ce que la documentation MONTRE et de ce que des utilisateurs DISENT.
- Chiffres d'études : donne l'étude d'origine, l'année, la taille de l'échantillon, le secteur ; dis si le chiffre vient
  d'un éditeur qui vend l'outil. Un chiffre répété partout sans source d'origine retrouvable est marqué « sans source ».
- Aucun nom de personne privée dans le rapport (un pseudonyme de forum se résume en « un commercial sur <forum> »).

## Livrable : un fichier `docs/audits/l5-crm-suivi/recherche/<nom de la lane>.md`
1. **Ce qui a été lu** : tableau adresse → ce qu'elle a servi à établir ; puis la liste « non lus » avec la raison.
2. **Constats** numérotés (`<LANE>-1`, `<LANE>-2`…) : le mécanisme, qui le fait, l'adresse, niveau de confiance
   (documenté / promis / témoignage / étude), et en une ligne ce que cela changerait pour TAQINOR.
3. **Ce qui se contredit** entre sources.
4. **Les dix idées les plus utiles pour TAQINOR**, classées, chacune rattachée à ses constats.
5. **Ce qui n'a pas été couvert** et le nombre de recherches utilisées.

Ton message final : 15 à 20 lignes, les constats les plus forts et le chemin du fichier.

« Before reporting progress, audit each claim against a tool result from this session. Only report work you can point to
evidence for; if something is not yet verified, say so explicitly. If tests fail, say so with the output. »
