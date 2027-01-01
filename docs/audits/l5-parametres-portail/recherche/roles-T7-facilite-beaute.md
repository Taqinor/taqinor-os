# Rôles et connexion — tour 7, lane facilité-beauté (dernière passe, 01/01/2027)

Question : qu'est-ce qui rend un écran de connexion et un éditeur de rôles facile, sûr et beau ? Priorité de ce tour : la beauté.
Toutes les mesures « en px » sur une capture sont des estimations à l'œil (échelle de capture inconnue). « Capture vue » = image regardée dans cette session.

## Sources ouvertes

| n° | URL | date de la page | langue | type |
|---|---|---|---|---|
| 1 | https://developers.cloudflare.com/changelog/post/2026-05-12-access-login-page-refresh/ | 12/05/2026 | en | journal des versions |
| 2 | https://aws.amazon.com/blogs/security/updates-to-your-aws-sign-in-experience/ | 2026 (images datées 08/2026 dans leur adresse) | en | blog éditeur |
| 3 | https://cibtp-grandouest.fr/fileadmin/user_upload/sel_go_tutoriel-cibtp-et-moi.pdf | non datée | fr | guide utilisateur (PDF) |
| 4 | https://developers.cloudflare.com/changelog/post/2025-10-30-member-management-improvements/ | 30/10/2025 | en | journal des versions |
| 5 | https://www.netlify.com/changelog/2026-04-14-members-page-sorting-filter-controls/ | 14/04/2026 | en | journal des versions |
| 6 | https://login.gov/new-user-interface/ | non datée | en | annonce de refonte |
| 7 | https://ideas.gohighlevel.com/changelog/a-refreshed-user-management-experience | 09/09/2026 | en | journal des versions |
| 8 | https://workos.com/changelog/smoother-transitions-and-live-validation-in-authkit | 01/10/2026 | en | journal des versions |
| 9 | https://rize.io/changelog/teams-members-and-permissions | 27/08/2026 | en | journal des versions |
| 10 | https://www.saasframe.io/patterns/login | non datée | en | galerie (captures) |
| 11 | https://www.saasframe.io/patterns/roles-permissions | non datée | en | galerie (captures) |
| 12 | https://www.saasframe.io/examples/langdock-roles | non datée | en | galerie |
| 13 | https://www.saasframe.io/examples/unkey-login | non datée | en | galerie |
| 14 | https://www.saasframe.io/examples/huly-login | non datée | en | galerie |
| 15 | https://www.saasframe.io/examples/mercury-team-members | non datée | en | galerie |
| 16 | https://community.teamviewer.com/French/discussion/141768/la-gestion-des-roles-change-dendroit | 12/08/2025 | fr | annonce éditeur sur forum |
| 17 | https://carbondesignsystem.com/components/data-table/style | non datée | en | design system |
| 18 | https://cloudscape.design/foundation/visual-foundation/content-density/ | non datée | en | design system |
| 19 | https://atlassian.design/foundations/typography | non datée | en | design system |
| 20 | https://design-system.canada.ca/en/components/error-message/design | non datée | en | design system |
| 21 | https://www.screenly.io/releases/2026-08-12/sign-in-rebuilt/ | 12/08/2026 | en | journal des versions (sans image) |

Ouvertes mais non exploitées (aucun point de donnée) : support.microsoft.com « get-to-know-the-new-microsoft-sign-in » ; techcommunity.microsoft.com « a-fresh-look-for-the-microsoft-authentication-background » ; zeeg.me « redesigned-sign-up-sign-in-pages » ; communityhub.sage.com/fr « evolution-de-la-connexion » ; polaris-react.shopify.com/design/layout/density (texte utile absent) ; help.klaxoon.com « Les nouveaux parcours d'authentification » ; blog.logto.io/fr/changelogs/2024-november ; pulumi.com « team-membership-members-tab ».

Écarts à la consigne, dits tels quels : https://www.redhat.com/en/blog/keycloak-ui-architecture a été rouverte par erreur (déjà ouverte à un tour précédent) ; https://help.genesys.cloud/announcements/genesys-cloud-fedramp/simplified-permissions-view-in-roles-and-permissions/ est un double, sous une autre adresse, d'une annonce Genesys déjà ouverte. Aucune des deux n'est utilisée.

## Sources refusées

| URL | ce qui est revenu |
|---|---|
| https://support.personio.de/hc/en-us/articles/36372970646301 | HTTP 403 |
| https://github.com/questdb/ui/pull/501 | HTTP 403 |

## Points de donnée

### Connexion

| n° | axe | produit | ce qui est vu ou dit | auteur | URL (page ; image) | date | statut |
|---|---|---|---|---|---|---|---|
| T7S-1 | B | Cloudflare Access, AVANT | Logo centré hors carte, carte à bord fin ; quatre boutons gris identiques, puis bloc grisé « code par courriel » avec le seul bouton bleu ; tout centré, petits textes serrés, deux logos (haut et bas). | éditeur | page 1 ; https://developers.cloudflare.com/cdn-cgi/image/onerror=redirect,width=532,height=906,format=webp/_astro/access-login-old.CwNVkCQH.png | 2026 | capture vue |
| T7S-2 | B | Cloudflare Access, APRÈS | Carte blanche sur fond rosé uni ; logo et nom de l'entreprise cliente en tête de carte, titre « Log in to App Launcher » aligné à gauche, boutons d'identité blancs à bord fin, séparateur « or », un seul bouton bleu plein pleine largeur, pied de carte gris « For official use only ». Environ 3 tailles, 2 graisses. La page annonce une refonte qui « improves visual consistency, user trust, and mobile responsiveness ». | éditeur | page 1 ; …/_astro/access-login-new.Y7WUfg9G.png (même dossier) | 12/05/2026 | capture vue |
| T7S-3 | B | AWS, AVANT | Écran en deux colonnes : formulaire en carte à coins ronds à gauche, grand panneau publicitaire à droite ; liens bleus nombreux ; bouton orange plein, second bouton en contour, puis un lien. | éditeur | page 2 ; https://d2908q01vomqb2.cloudfront.net/22d200f8670dbdb3e253a90eee5098477c95c23d/2026/08/17/Figure-1-Current-AWS-Sign-In-Page.jpeg | 08/2026 | capture vue |
| T7S-4 | B,F | AWS, APRÈS | Publicité retirée ; une carte centrée sur dégradé doux (violet, bleu, vert) ; titre très grand « Sign in to AWS » ; un champ courriel, un bouton noir plein, « OR », cinq petits boutons en contour en ligne, aide repliée « Need help signing in? ». Logo en coin, langue en haut à droite. | éditeur | page 2 ; …/2026/08/07/figure-2-redesigned-aws-sign-in-page-1024x725.jpeg | 08/2026 | capture vue |
| T7S-5 | F,B | AWS, choix de session | Même carte et même fond ; titre, groupe repliable « Active sessions » avec « Sign out of all sessions » à droite, une rangée haute par session (liseré de couleur à gauche, nom gras, ligne grise « rôle, connecté il y a… », icône de sortie), bouton en contour « Add session ». | éditeur | page 2 ; …/2026/08/17/Figure-4-New-session-selection-page.jpeg | 08/2026 | capture vue |
| T7S-6 | F | AWS, bascule | Avant de devenir la valeur par défaut, la nouvelle page est proposée par un bandeau : « AWS will display a banner on the existing sign-in page inviting you to try it ». | éditeur | page 2 | 2026 | page lue |
| T7S-7 | B,F | CIBTP & Moi (bâtiment, France), accueil téléphone | Fond crème à motif discret, logo centré au tiers haut, bouton blanc « Se connecter », bouton noir « Créer mon Espace sécurisé », une phrase grise d'explication, sélecteur de langue en bas. Le guide dit « quatre langues ». | éditeur (caisse) | page 3, p. 23 | non datée | capture vue |
| T7S-8 | B,F | CIBTP & Moi, saisie téléphone | Petit logo en haut ; libellés « Votre courriel » / « Mot de passe » au-dessus des champs blancs arrondis ; lien « oublié ? » sous CHAQUE champ, à droite ; un seul bouton noir plein « Se connecter » ; ni photo ni illustration. Aucun écran d'erreur montré. | éditeur | page 3, p. 25 | non datée | capture vue |
| T7S-9 | F | CIBTP & Moi, activation | Trois champs (courriel, mot de passe, confirmation) avec la règle en petit gris clair sous le mot de passe, illisible à cette taille dans la capture ; bouton « Continuer » collé en bas d'écran. | éditeur | page 3, p. 20 | non datée | capture vue |
| T7S-10 | B | Login.gov, nouvelle interface (téléphone) | Logo centré sur fond très pâle, carte blanche à grands coins ; « Sign in » centré ; champs hauts à libellé dans le champ, œil dans le champ mot de passe ; lien « Forgot password? » ; bouton bleu nuit en pilule, second bouton gris. À côté, « Your connected services » : titre très grand, rangées logo + nom + date de connexion + menu « … ». | État (US) | page 6 ; https://login.gov/assets/img/refreshed-sign-in-ui.png | non datée | capture vue |
| T7S-11 | B | Login.gov, charte | Image de charte : une police, quatre tons (blanc, bleu nuit, deux gris), un seul bouton en pilule. | État (US) | page 6 ; https://login.gov/assets/img/better-guidance-ui.png | non datée | capture vue |
| T7S-12 | B | Evervault | Carte blanche à bord fin sur blanc ; logo, nom du produit, phrase « Log in to continue » ; champ à libellé flottant ; lien d'aide violet ; bouton violet en pilule ; autres méthodes en pilules à contour. Une seule couleur d'accent, beaucoup d'air. | galerie | page 10 ; https://media.saasframe.io/t/11a519412efe625a2918-960.webp | non datée | capture vue |
| T7S-13 | B | Dust | Sans carte : colonne étroite centrée ; logo coloré puis « Welcome » alignés à GAUCHE avec le champ ; un bouton bleu plein, « OR », deux boutons à contour ; conditions en pied de page. | galerie | page 10 ; https://media.saasframe.io/a/4f2a9481e7703e1ca6507c81.webp | non datée | capture vue |
| T7S-14 | B | Popwork | Fond crème ; logo, « Welcome to Popwork », phrase grise ; DEUX boutons pleins (Google bleu, envoi du lien bleu nuit) qui se concurrencent ; conditions en gris très pâle, peu lisibles ; fenêtre Google superposée en haut à droite. | galerie | page 10 ; https://media.saasframe.io/t/01924c80e75e35188e36-960.webp | non datée | capture vue |
| T7S-15 | B | Unkey (sombre) | Fond noir à lueurs, sans carte ; grand « Sign In » aligné à gauche ; deux boutons anthracite ; le bouton principal est gris éteint et se lit comme désactivé (la fiche de galerie le dit voulu : « intentionally muted in gray »). | galerie | page 13 ; https://media.saasframe.io/v/65bac15317dff8f955d1-1600.webp | non datée | capture vue |
| T7S-16 | B | Huly (sombre) | Carte translucide sur fond à halos ; logo, « Sign in to Huly » à gauche, un champ, bouton clair à lueur orange, deux boutons à contour côte à côte. Très décoratif ; les libellés gris sont faibles. | galerie | page 14 ; https://media.saasframe.io/v/3621c3012a16a2bfd992-1600.webp | non datée | capture vue |
| T7S-17 | B | WorkOS AuthKit (sombre) | Carte bleu nuit à bord lumineux ; logo et titre centrés, deux champs, bouton gris. Images extraites de l'animation : les états d'erreur et l'indicateur de mot de passe annoncés (« redesigned input error states ») n'ont PAS été vus. | éditeur | page 8 ; https://cdn.prod.website-files.com/621f84dc15b5ed16dc85a18a/6abd70d3d54803c0a4e97531_Scene-1%20(11)%20(2)%20(1).gif | 01/10/2026 | capture vue (partielle) |

### Membres, rôles, droits

| n° | axe | produit | ce qui est vu ou dit | auteur | URL | date | statut |
|---|---|---|---|---|---|---|---|
| T7S-18 | B,F | Cloudflare, Members | Clair ; surtitre, grand titre, phrase, onglets ; un bouton bleu « Invite members » à gauche, recherche à droite ; rangées d'une ligne avec filets horizontaux seuls ; colonne dédiée « Super admin role » (pastille verte « True »), 2-FA « On », état « Active » / « Pending » en pastilles ; menu « ⋮ ». Pas d'avatar. | éditeur | page 4 ; https://developers.cloudflare.com/cdn-cgi/image/onerror=redirect,width=3016,height=1424,format=webp/_astro/2025-10-30-member-management-screen.BLc2lx98.png | 2025 | capture vue |
| T7S-19 | B,F | Netlify, Team members | Titre avec le compte (« 154 Team members »), phrase d'explication, recherche, filtres écrits en clair (« Role Owner, Developer · Access Any · Status Active ») ; rôle en texte simple avec dessous « All projects · Active today » ; rangées hautes, alternance très pâle. | éditeur | page 5 ; https://www.netlify.com/images/changelog/members-page-sorting-filter-controls.png | 2026 | capture vue |
| T7S-20 | B | HighLevel, Users | Menu latéral bleu ardoise ; filtres en pilules, recherche et bouton bleu ; tableau à grille complète, en-tête gris, avatars à initiales colorées, courriel + identifiant technique gris sur deux lignes, type d'utilisateur en pastille (vert pour agence), icônes crayon et corbeille à chaque rangée. Très dense, chargé. | éditeur | page 7 ; https://canny-assets.io/images/a9f8851b4cd4654712dd1c0d98542967.png | 09/2026 | capture vue |
| T7S-21 | F,B | HighLevel, Roles & permissions d'une personne | Menu des modules à gauche ; en haut le rôle (liste déroulante), un interrupteur « seulement les données attribuées », une recherche ; puis une carte repliée par module avec interrupteur, icône, nom, compteur « 2/2 » ; cases à cocher à l'intérieur ; « Copy Permissions » en haut ; pied « Cancel / Save », Save pâle. Le texte dit « collapsed by default ». | éditeur | page 7 ; https://canny-assets.io/images/ccd7301dbf699da816967227b836ebf9.png | 09/2026 | capture vue |
| T7S-22 | B | HighLevel, My Profile | Onglets verticaux, une carte à sections, libellés au-dessus des champs sur deux colonnes, bouton « Update profile » pâle en bas à droite. | éditeur | page 7 ; https://canny-assets.io/images/79913115089d7d63f97c17596809e747.png | 09/2026 | capture vue |
| T7S-23 | F,B | Rize, fiche d'un membre | Panneau latéral sur la liste assombrie : nom et courriel, onglets, « Organization access » + liste « Admin » ; petits surtitres en capitales grises par groupe ; chaque droit = nom, phrase, interrupteur vert pâle et « Included with the Admin role » ; pied fixe au bas du panneau : « Deactivate » en rouge à gauche, « Cancel » et « Save changes » violet à droite. Dans la liste, rôle en pastille (bouclier pour Admin). | éditeur | page 9 ; https://rize-io.s3.us-west-1.amazonaws.com/assets/blog/september_permissions_1.png | 08/2026 | capture vue |
| T7S-24 | B | Rize, page d'une personne | Avatar photo, grand nom, pastilles « Admin » et « Active » à côté, équipes en puces ; puis chiffres en cartes. | éditeur | page 9 ; …/assets/blog/september_permissions_2.png | 08/2026 | capture vue |
| T7S-25 | F,B | Langdock, Roles (sombre) | « System roles » : une carte, une rangée haute par rôle (icône, nom, « (1 user, 28 permissions) », phrase), Admin grisé avec « Always has every permission » ; « Custom roles » avec phrase « Editing a custom role updates everyone who has it », un bouton bleu, état vide en cadre pointillé « No custom roles yet ». | galerie | page 12 ; https://media.saasframe.io/v/f9244e663df5e48189ed-1600.webp | non datée | capture vue |
| T7S-26 | F,B | Mercury, Team | Blanc, colonne centrée ; onglets « All / Needs review » ; avatar rond + nom + courriel gris, état en pastille pâle (Active, Invited, Removed), rôle en texte ; les personnes retirées restent en bas, estompées. Sous la liste, invitation : courriel, rôle, et à droite « Teammate access » avec une coche (ce qu'il peut) et une croix rouge (« No access to bank accounts or numbers »). | galerie | page 15 ; https://media.saasframe.io/v/b1cb9ff6265a911faa7c-1600.webp | non datée | capture vue |
| T7S-27 | B | « Moss » (nom donné par la galerie), Team (sombre) | Une carte, une rangée : avatar à initiale, puce « You », rôle « Owner » en gris à droite ; un bouton vert pâle d'invitation (offre payante). | galerie | page 11 ; https://media.saasframe.io/t/74232f201fe730741c4f-960.webp | non datée | capture vue |
| T7S-28 | B | Dust, People & Security | Blanc, menu gris à groupes ; titres de section avec icône ; recherche + bouton ardoise ; onglets Members / Invitations ; tableau Name, Email, Role ; « (you) » ; Admin en pastille rose. | galerie | page 11 ; https://media.saasframe.io/a/90396c91574e8e677dc97deb.webp | non datée | capture vue |
| T7S-29 | F,B | « Prelude » (nom donné par la galerie), invitation | Fenêtre : adresses, puis le rôle en DEUX cartes côte à côte avec une phrase, la carte choisie cernée de bleu et cochée ; « Cancel » en texte, « Send Invitations » noir. | galerie | page 11 ; https://media.saasframe.io/a/c50f14e915eddff70349b54e.webp | non datée | capture vue |
| T7S-30 | B | Inco, Members (sombre) | Fenêtre à deux panneaux ; onglets avec compteurs (Members 1, Invitations 0, Requests 0) ; rôle en liste déroulante dans la rangée ; un accent saumon ; petits textes peu lisibles. | galerie | page 11 ; https://media.saasframe.io/t/19d42cc07e024d036125-960.webp | non datée | capture vue |
| T7S-31 | B | TeamViewer (interface française) | Page « Gestion des rôles » devenue un renvoi : illustration, titre et texte en ANGLAIS au milieu d'une interface française, un bouton. | éditeur | page 16 ; https://us.v-cdn.net/6032394/uploads/V7GZZQY0TFMB/image.png | 08/2025 | capture vue |

### Règles écrites (hiérarchie, échelle, densité, erreurs)

| n° | axe | source | ce qui est dit | auteur | URL | date | statut |
|---|---|---|---|---|---|---|---|
| T7S-32 | B | Carbon, tableau | En-tête de colonne 14 px gras 600, texte de rangée 14 px 400, titre 20 px 400 ; hauteurs 24, 32, 40, 48, 64 px ; « Extra large row heights are only recommended if your data is expected to have two lines of content ». | IBM | page 17 | non datée | page lue |
| T7S-33 | B | Cloudscape, densité | Confortable par défaut ; compact pour les vues chargées ; le compact n'est pas appliqué en entier aux alertes et messages de validation : « users need to focus on reading ». | AWS | page 18 | non datée | page lue |
| T7S-34 | B | Atlassian, typographie | Texte courant 14 px/20, grand 16/24, petit 12/16 « sparingly » ; titres de 12 à 32 px en gras ; graisse moyenne à côté des icônes, gras « Use this weight sparingly ». | Atlassian | page 19 | non datée | page lue |
| T7S-35 | S,B | GC Design System, erreur | Icône + texte près du champ, champ surligné, une seule raison par message ; « Avoid using the word error or any negative words. » | gouvernement du Canada | page 20 | non datée | page lue |
| T7S-36 | F | Screenly | Refonte pour ressembler au tableau de bord ; l'échec d'envoi du code, jusque-là muet, est signalé : « used to go unreported ». | éditeur | page 21 | 08/2026 | page lue |
| T7S-37 | F | Rize | « Once a firm passes about twenty people, “admin or not” stops working. » | éditeur | page 9 | 08/2026 | page lue |

## Écrans de référence vus

29 écrans regardés (plus une image de charte, T7S-11) : connexion ou session — Cloudflare avant et après, AWS avant, après et sessions, CIBTP (accueil, saisie, activation), Login.gov, Evervault, Dust, Popwork, Unkey, Huly, WorkOS ; membres, rôles, profil — Cloudflare, Netlify, HighLevel (3), Rize (2), Langdock, Mercury, Moss, Dust, Prelude, Inco, TeamViewer.

## Ce qui revient sur les écrans les plus soignés

Jugement de cette lane, à l'œil, sans mesure d'utilisateurs. Écrans jugés les plus soignés : connexion — Login.gov, Evervault, Dust, Cloudflare après, AWS après ; rôles et membres — Mercury, Langdock, Rize (panneau), Prelude, Cloudflare Members.

**Connexion**
1. Une seule colonne étroite centrée, en carte ou sans carte (les cinq). Les deux avant/après vont dans ce sens : AWS retire le panneau publicitaire, Cloudflare aère et hiérarchise.
2. Au-dessus du formulaire : un logo, un titre court, au plus une phrase. Pas de photo ni d'illustration (au mieux un dégradé ou un aplat derrière la carte).
3. Un seul bouton plein, pleine largeur ; les autres à contour. Contre-exemples vus : Popwork (deux pleins), Unkey (principal qui paraît éteint).
4. Environ 3 tailles de texte et 2 graisses ; champs et boutons hauts ; l'écart entre blocs est nettement plus grand qu'entre un libellé et son champ.
5. Une couleur d'accent, sur le bouton et les liens.
6. Erreurs : AUCUN état d'erreur vu sur les 29 écrans ; seules des règles écrites (T7S-35).
7. Clair par défaut dans les cinq ; les trois écrans sombres (Unkey, Huly, WorkOS) sont plus décoratifs et leurs gris moins lisibles.

**Membres et rôles**
1. Titre grand, une phrase, UN bouton d'action ; recherche ou filtres sur la même zone.
2. Rangées à deux niveaux (nom fort, courriel ou détail en gris), filets horizontaux seuls. La grille complète et les icônes répétées (HighLevel) paraissent les plus chargées.
3. Rôle en texte ou en liste déroulante ; la pastille sert à l'état ou à signaler l'administrateur.
4. Le sensible est signalé par des MOTS : « Always has every permission », « No access to bank accounts », « Included with the Admin role », colonne « Super admin ».
5. Groupes annoncés par un petit surtitre ou un titre + phrase (Rize, Langdock) ; cartes repliables avec compteur (HighLevel).
6. Panneau ou page longue avec actions en pied ; l'action destructrice est à l'écart, en rouge (Rize). Le caractère « collant » ne se vérifie pas sur une image fixe.

**Mots d'ambiance**
- **Calme** : Evervault, Dust, Login.gov (blanc, un accent, beaucoup d'air).
- **Net** : AWS après, Cloudflare après (un titre fort, un geste évident).
- **Rassurant** : Mercury (ce qu'on peut et ne peut pas), Langdock (phrase sous chaque rôle), Login.gov.
- **Rangé** : Mercury, Cloudflare Members, Rize (colonnes alignées, groupes nommés).
- **Chaleureux** (à doser) : CIBTP et Popwork (fond crème) ; le cinématographique (Huly, Unkey) convient mal à un outil utilisé toute la journée.

## Ce qui revient le plus

| thème | sources distinctes | langues | force |
|---|---|---|---|
| Colonne unique, un seul bouton plein, peu de décor | Cloudflare, AWS, Login.gov, Evervault, Dust, CIBTP (6) | en, fr | captures, pas de mesure |
| Sensible et droits hérités dits en mots | Rize, Langdock, Mercury, Cloudflare (4) | en | offre d'éditeurs |
| Liste de membres : deux niveaux de texte, état en pastille, filets légers | Mercury, Netlify, Cloudflare, Dust (4) | en | captures |
| Corps 14 px, peu de graisses, hauteur de rangée choisie selon le nombre de lignes | Carbon, Atlassian, Cloudscape (3) | en | design systems |
| Refonte ou déplacement d'écran annoncé dans le produit | AWS, TeamViewer (2) | en, fr | anecdote |

## À garder / à éviter

- **Garder** — Cloudflare après : identité de l'entreprise en tête de carte (l'utilisateur sait où il se connecte). Convient à une petite équipe.
- **Garder** — Mercury : « peut / ne peut pas » affiché à côté du choix du rôle au moment d'inviter. Convient bien (moins de 10 personnes, invitation rare).
- **Garder** — Rize : une base simple (Admin ou Membre) plus quelques interrupteurs d'exception, chacun marqué « inclus dans le rôle ». Répond au problème « un rôle de plus à chaque exception » ; Rize vise des structures plus grandes (T7S-37).
- **Garder** — HighLevel : cartes par module repliées avec compteur et recherche, pour un long catalogue de droits.
- **Éviter** — tableau à grille complète avec corbeille sur chaque rangée (HighLevel, liste) ; publicité à côté du formulaire (AWS avant) ; gris très pâle pour un texte utile (Popwork, CIBTP activation) ; anglais au milieu d'une interface française (TeamViewer).

## Contre-argument

- Le « calme à colonne unique » n'est pas la seule voie : Huly, Unkey et WorkOS misent sur le sombre et le décor, et des galeries les louent. Aucune donnée d'usage lue dans un sens ou l'autre.
- Rize (T7S-37) soutient que « administrateur ou non » cesse de suffire vers vingt personnes : pour moins de dix, cela va plutôt dans le sens de très peu de rôles.

## Zones minces

- États d'erreur de connexion : toujours aucune capture vue (WorkOS les annonce, non extraits ; conversion de l'animation interrompue faute de mémoire).
- Écran de connexion web en français sur ordinateur : rien de nouveau exploitable. Téléphone en français : enfin trouvé (CIBTP), hors logiciel d'entreprise.
- Aucune mesure reliant la « beauté » à la réussite de connexion ou aux erreurs de droits.
- Captures de galeries non datées ; noms « Moss » et « Prelude » repris du texte alternatif de la galerie, non vérifiés sur l'image.
- Lecture de droite à gauche et éditeur de rôles en français : non vus.

## Thèmes neufs

Comparaison avec tout `themes-T1-T4.md` (tours 1 à 6, tous axes).

| n° | thème | statut |
|---|---|---|
| 1 | Échelle typographique, hauteurs de rangée et deux densités chiffrées (compact épargnant les messages d'erreur) | NEUF |
| 2 | Thème clair ou sombre des écrans de connexion et de rôles, lisibilité des gris | NEUF (détail visuel, jugement à l'œil) |
| 3 | Nouvelle page de connexion ou écran déplacé annoncé dans le produit, avec période d'essai | NEUF (anecdote : AWS, TeamViewer) |
| 4 | Colonne unique, un seul bouton plein, logo et titre court | déjà vu (grammaire visuelle de connexion), 6 sources de plus |
| 5 | Identité de l'entreprise en tête de la carte | déjà vu (même grammaire ; précision) |
| 6 | Phrase sous chaque rôle, nombre de personnes et de droits | déjà vu |
| 7 | Ce que le rôle NE donne pas, à côté du choix | déjà vu (aperçu là où le nom apparaît ; effet d'un « non ») |
| 8 | Droit inclus par le rôle, marqué comme tel | déjà vu (droits effectifs et origine) |
| 9 | Admin marqué, droits sensibles signalés | déjà vu |
| 10 | Compteur par module, cartes repliables, recherche, copier les droits | déjà vu |
| 11 | Liste des membres avec état ; retirés conservés et estompés | déjà vu (désactiver sans supprimer) |
| 12 | Message d'erreur : près du champ, une raison, sans le mot « erreur » | déjà vu (règles de libellé) |
| 13 | Échec d'envoi du code signalé | déjà vu (courriel qui n'arrive pas) |
| 14 | Choix entre sessions ouvertes | déjà vu (changer de compte sur un appareil) |

14 thèmes, dont 3 neufs (1, 2, 3). Aucun ne change un choix de fond ; le 1 sert directement la maquette. Saturation atteinte sur le fond ; il reste des images manquantes (erreurs, français sur ordinateur).

## Compte

- Recherches : 15 (plafond 40).
- Pages ouvertes avec réponse 200 : 31 (21 exploitées, 8 non exploitées, 2 écartées comme déjà vues). Lues en texte en partie seulement pour les pages longues.
- Pages refusées : 2.
- Écrans regardés : 29, plus une image de charte.
