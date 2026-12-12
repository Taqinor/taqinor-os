# Messages de Meryem — textes validés (Guide v2.1 + Protocole de rappel v3, 04/09/2026)

Source de vérité des gabarits `parametres.MessageTemplate` que MRY12 seed dans `MESSAGE_TEMPLATE_DEFAULTS`
(`corps_fr` = colonne FR ; `corps_darija` = colonne darija, écriture arabe, revue native le 04/09/2026).
Règles : aucun chiffre qui ne vienne du devis ou du lead ; placeholders autorisés `{civilite} {nom} {prenom} {ville}
{reference} {lien} {lien_rdv} {date_validite} {conseiller} {mois_preuve} {ville_preuve} {lien_preuve} {puissance_preuve}
{date_visite} {lien_video_preuve} {marque} {lien_google} {prescripteur} {mois_dossier} {societe}` ; le crochet
`[…]` des textes ci-dessous devient le placeholder correspondant au seed (`[Prénom]`/`[الاسم]` → `{prenom}`, `[date]` →
`{date_validite}`, `[date de la visite]`/`[تاريخ الزيارة]` → `{date_visite}`, `[référence]` → `{reference}`, `[lien preuve]` → `{lien_preuve}` (AVANT la règle générale), `[puissance preuve]` → `{puissance_preuve}`, `[lien vidéo]` →
`{lien_video_preuve}` (CAD95, 21/09/2026 — vidéo courte proposée EN PLUS du lien, jamais à la place),
`[lien de la fiche TAQINOR]` → `{lien_google}` (CAD71, 21/09/2026 — AVANT la règle générale : ce n'est PAS le lien du
devis), `[lien …]` → `{lien}` (dont `[lien de votre proposition]`, J6 — relevé fondateur 08/09/2026 : la touche « garanties » partait sans aucun lien), `[mois]` → `{mois_preuve}`, `[ville]` → `{ville_preuve}`, `[Conseiller]` → `{conseiller}`,
`[المستشار]` → `{conseiller}`, `[société]` → `{societe}` (CIQ500/CIQ501, 05/10/2026 — la raison sociale du lead, seulement dans une phrase AUTONOME : vide, la phrase est omise et le message reste complet), `[Marque]` → `{marque}` (CAD96, 21/09/2026 — le nom affiché de la société,
résolu côté serveur ; remplace les trois graphies incohérentes du guide d'origine) ; ce qui n'a pas de placeholder (montant, raison réelle, jour/heure de rappel) reste à
saisir par Meryem au moment de l'envoi — jamais un défaut. Une phrase dont le placeholder est vide est OMISE au rendu
(MRY13).

CAD65 (21/09/2026) — plus aucune civilité codée en dur : le « M. » / « السي » écrit devant le prénom faisait dire
« Bonjour M. » à une cliente sur tous les messages. La salutation porte désormais `{civilite}` (écrit tel quel
ci-dessous), rendu depuis la DONNÉE `Lead.civilite` saisie au premier contact : « M. » / « Mme » en français, « السي » /
« لالة » en darija. Civilité inconnue ⇒ `{civilite}` disparaît avec son espace — salutation NEUTRE (« Bonjour
[Prénom], … »), jamais un genre supposé, et jamais la phrase d'accueil omise (`{civilite}` est le seul placeholder
FACULTATIF). La personne qui recommande (`[prescripteur]`) est nommée sans civilité : on ne connaît pas son genre.
✎ À valider par le fondateur : la décision du 07/09/2026 posait « M. » / « السي » PAR DÉFAUT devant un prénom inconnu
(« jamais le prénom nu ») ; CAD65 remplace ce défaut par la salutation neutre tant que la civilité n'est pas saisie.

CAD71 (21/09/2026) — `avis_google` envoyait le lien du DEVIS du client (seule source alimentant `{lien}` dans
`apps/crm/services.message_pour_etape`) à la place d'un lien vers la fiche Google : `{lien_google}` est désormais
alimenté par `CompanyProfile.lien_avis_google` (réglage société), et le gabarit est refusé à l'assignation tant que
ce réglage est vide.

Ordre fondateur du 08/09/2026 (catalogue « Réalisations ») : les placeholders `{mois_preuve}`, `{ville_preuve}`,
`{lien_preuve}` et `{puissance_preuve}` de la touche `j4_preuve` ne se saisissent plus à la main. Le serveur les
remplit depuis `parametres.Realisation` via `parametres.selectors.realisation_pour_lead` : l'installation RÉELLE de la
même ville que le lead, sinon la plus proche à moins de 60 km, sinon — repli fondateur du 08/09/2026 — la DERNIÈRE
installation de la société (puissance la plus proche du devis si connue) ; la ville affichée est toujours la sienne,
vraie : « comparable » parle de la taille, jamais du lieu. Mois de mise en service, lien de la page publique et
puissance viennent de la fiche ; une puissance inconnue fait tomber SA phrase seule. Sans aucune réalisation au
catalogue, les placeholders restent vides et la phrase entière est omise — jamais une preuve inventée.

Règle fondateur du 08/09/2026 : aucun prénom de personne (ex. Meryem, Reda) n'est codé en dur dans un texte qui
atteint le client. L'expéditeur d'un message est désigné par `[Conseiller]`/`[المستشار]` → `{conseiller}`, rempli
côté serveur avec le prénom (à défaut le nom d'utilisateur) du RESPONSABLE du lead ; à défaut, le responsable par
défaut des leads de la société ; en dernier repli, l'utilisateur qui déclenche l'envoi. Toute mention du fondateur
dans un texte client utilise le rôle « le fondateur », jamais son prénom.


**Variantes de segment (CAD126, 21/09/2026).** Les textes ci-dessous sont 100 % résidentiels : « sur votre toit » part à un pompage au bord d'un forage, « en famille » à une entreprise, et `valeur_j1` demande « votre facture » — sans objet pour une exploitation au butane. Les clés qui MENTENT portent donc une variante `POMPAGE` (agricole) et/ou `B2B` (industriel et commercial), sur le modèle du dictionnaire darija : dict séparé, repli sur le FR quand la variante est absente. **Par exception seulement** — on ne fabrique pas une matrice 27 × langues × segments —, en français seulement (sauf la darija du pompage, ci-dessous), et jamais sur un texte qu'une société a personnalisé. **AGR511 (02/10/2026, D-AGR-11)** : le pompage a AUSSI sa variante darija, ligne `POMPAGE DARIJA : ` sous chaque clé concernée, traduite phrase par phrase du `POMPAGE` validé (jamais une traduction automatique) — ✎ relecture native Reda à faire, sans bloquer l'envoi ; un `corps_darija` personnalisé par une société n'est jamais remplacé. **CIQ504 (05/10/2026)** : le B2B a AUSSI sa darija, ligne `B2B DARIJA : ` sous chaque clé B2B (base partagée commercial + industriel), traduite phrase par phrase du `B2B` validé — ni « فاتورة الضو », ni « العائلة » — ✎ **relecture native à faire**, sans bloquer l'envoi ; un `corps_darija` personnalisé n'est jamais remplacé. Les formes e-mail restent en français. **CIQ501 (05/10/2026)** : la base `B2B` (commercial + industriel, textes partagés) ne promet plus ni vue 3D, ni « une photo suffit », ni vue des bâtiments ; elle demande les factures d'électricité des 12 derniers mois (ou les relevés de consommation) et l'adresse du site, et couvre aussi `reveil_a2`, `rappel_plus_tard`, `j4_preuve`, `parrainage` (aucune récompense — convention 9) et `debrief_visite` (« sur votre site »). `j6_garanties` reste tel quel (aucune page de garanties pro vérifiée). ✎ Textes B2B à valider par Reda, sans bloquer.

**Surcharges commerciales (CIQ520, 06/10/2026).** La base `B2B` est PARTAGÉE par le commercial et l'industriel. Un texte propre au commercial (patron qui décide seul, murs loués, saisonnalité) s'écrit en SURCHARGE, sous la clé concernée, sur une ligne réservée `COMMERCIAL : ` (et `COMMERCIAL DARIJA : `) : elle remplace la base `B2B` pour le seul commercial ; l'industriel garde la base. **Aucune surcharge aujourd'hui** — elles seront rédigées par Reda APRÈS les premières mesures (CIQ518), jamais par hypothèse (rien sur l'hôtellerie ni la location). Code : `MESSAGE_TEMPLATE_SURCHARGES_COMMERCIAL` et `MESSAGE_TEMPLATE_SURCHARGES_COMMERCIAL_DARIJA` (vides), égaux à ce guide par test.

**Forme e-mail (CIQ502, 05/10/2026).** Les sept touches WhatsApp du suivi après devis (`j1_pdf`, `dimanche_famille`, `j4_preuve`, `j6_garanties`, `j9_validite`, `j13_dernier`, `j14_pause`) et `reveil_a2`/`reveil_a3` ont aussi une forme e-mail : ligne `E-MAIL OBJET : ` (l'objet) et ligne `E-MAIL : ` (le corps) sous leur clé. En français, NEUTRE de segment (un particulier sur fixe avec e-mail la reçoit aussi), mêmes placeholders, même omission MRY13 ; ni « WhatsApp », ni « STOP », ni « ici », ni « famille », ni « toit », ni « chez vous », ni aucun mot interdit aux textes B2B. La porte de sortie (CAD110) devient « si vous préférez ne plus être recontacté, répondez-le simplement à cet e-mail ». `j1_pdf` et `j9_validite` rappellent que la proposition est jointe. `vocal_j3` et la cadence contact n'en ont pas (appels avec script). ✎ À valider par Reda.

## Cadence « contact » (protocole v4 : 5 appels + 3 WhatsApp sur 7 jours — D-CADV-1)

### identite — J0, WhatsApp, dans les cinq minutes (M1)
FR : Bonjour {civilite} [Prénom], je suis [Conseiller] de [Marque]. Vous venez de nous laisser une demande pour le solaire, merci. Je vous appelle dans quelques minutes pour une première estimation ; si ce n'est pas le bon moment, dites-moi l'heure qui vous arrange. Répondez STOP et je n'insiste plus.
DARIJA : السلام عليكم {civilite} [الاسم]، أنا [المستشار] من [Marque]. وصلنا الطلب ديالكم على الطاقة الشمسية، شكرا. غادي نعيط ليكم من دابا شي دقايق باش نعطيكم تقدير أولي. إلا ماشي الوقت المناسب، قولوا ليا شمن وقت يناسبكم. جاوبو STOP وما نلحوش عليكم.

**CAD128 (21/09/2026) — le client DÉJÀ SIGNÉ qui redemande un devis.** La garde doublon retenait tout lead partageant
le téléphone ou l'e-mail et n'écartait que les archivés et les perdus : une fiche SIGNÉE était donc un « doublon
vivant », et le meilleur lead du portefeuille repartait sans protocole. Il reçoit désormais une cadence COURTE
(« deuxième affaire ») : les DEUX PREMIÈRES touches du protocole validé — message puis appel d'ouverture trois minutes
après — et rien d'autre. Jamais six appels sur quatorze jours sur quelqu'un qui a déjà acheté. **Zéro chiffre
inventé :** le texte ne cite AUCUN mois. La tâche l'illustrait par « nous avons déjà installé chez vous en [mois] »,
mais rien ne relie encore les deux fiches en base (la liaison se fait par une note d'historique, jamais une fusion
d'office) — plutôt qu'une date approximative, le mois est OMIS. Il reviendra si CADM7 tranche la liaison.

### deuxieme_affaire — client déjà signé qui revient (cadence courte)
FR : Bonjour {civilite} [Prénom], [Conseiller] de [Marque]. Nous avons déjà travaillé ensemble sur votre première installation — merci de nous redonner votre confiance. Dites-moi ce que vous souhaitez équiper cette fois et je vous prépare l'étude ; je vous appelle dans quelques minutes. Répondez STOP et je n'insiste plus.
DARIJA : السلام عليكم {civilite} [الاسم]، [المستشار] من [Marque]. خدمنا مع بعضياتنا ف التجهيزة الأولى ديالكم — شكرا على الثقة ديالكم من جديد. قولوا ليا شنو بغيتو تجهزو هاد المرة ونوجد ليكم الدراسة؛ غادي نعيط ليكم من دابا شي دقايق. جاوبو STOP وما نلحوش عليكم.

**CAD127 (21/09/2026) — le premier message dit la VÉRITÉ sur l'origine.** « Vous venez de remplir notre formulaire »
est faux pour la moitié des origines : la même cadence part pour un lead arrivé par téléphone, en boutique, par
recommandation, depuis un salon, repositionné par l'écran de placement, ou né d'une conversation entrante (CTWA,
livechat). Une première phrase fausse est exactement ce qui fait perdre la confiance au premier contact, et
`unique_together (company, cle)` interdit toute variante sur `identite` — d'où quatre clés ADDITIVES, choisies
automatiquement d'après le canal déjà enregistré. `site_web` et `meta_ads` gardent `identite` : ce sont de VRAIS
formulaires. Le ticket SAV n'est PAS une origine (`create_lead_depuis_ticket` ne démarre aucune cadence).
`{prescripteur}` et `{mois_dossier}` sont des placeholders : vides, leur phrase est OMISE (MRY13).

### identite_reference — lead venu par recommandation (canal « Référence »)
FR : Bonjour {civilite} [Prénom], je suis [Conseiller] de [Marque]. [prescripteur] nous a parlé de vous pour le solaire. Je vous appelle dans quelques minutes pour une première estimation ; si ce n'est pas le bon moment, dites-moi l'heure qui vous arrange. Répondez STOP et je n'insiste plus.
DARIJA : السلام عليكم {civilite} [الاسم]، أنا [المستشار] من [Marque]. [prescripteur] هضر لينا عليكم بخصوص الطاقة الشمسية. غادي نعيط ليكم من دابا شي دقايق باش نعطيكم تقدير أولي. إلا ماشي الوقت المناسب، قولوا ليا شمن وقت يناسبكم. جاوبو STOP وما نلحوش عليكم.

### identite_telephone — lead venu par téléphone ou en boutique (canaux « Téléphone », « Visite/Walk-in »)
FR : Bonjour {civilite} [Prénom], je suis [Conseiller] de [Marque]. Suite à notre échange au sujet du solaire, je vous rappelle dans quelques minutes pour une première estimation ; si ce n'est pas le bon moment, dites-moi l'heure qui vous arrange. Répondez STOP et je n'insiste plus.
DARIJA : السلام عليكم {civilite} [الاسم]، أنا [المستشار] من [Marque]. بعد الهضرة ديالنا على الطاقة الشمسية، غادي نعاود نعيط ليكم من دابا شي دقايق باش نعطيكم تقدير أولي. إلا ماشي الوقت المناسب، قولوا ليا شمن وقت يناسبكم. جاوبو STOP وما نلحوش عليكم.

### identite_whatsapp_entrant — lead né d'un message entrant (canal « WhatsApp/CTWA »)
FR : Bonjour {civilite} [Prénom], je suis [Conseiller] de [Marque]. Merci pour votre message au sujet du solaire. Je vous appelle dans quelques minutes pour une première estimation ; si ce n'est pas le bon moment, dites-moi l'heure qui vous arrange. Répondez STOP et je n'insiste plus.
DARIJA : السلام عليكم {civilite} [الاسم]، أنا [المستشار] من [Marque]. شكرا على الرسالة ديالكم بخصوص الطاقة الشمسية. غادي نعيط ليكم من دابا شي دقايق باش نعطيكم تقدير أولي. إلا ماشي الوقت المناسب، قولوا ليا شمن وقت يناسبكم. جاوبو STOP وما نلحوش عليكم.

### identite_ancien_dossier — fiche ouverte un mois antérieur, reprise aujourd'hui
FR : Bonjour {civilite} [Prénom], je suis [Conseiller] de [Marque]. Vous nous aviez consultés en [mois du dossier] au sujet du solaire. Je vous appelle dans quelques minutes pour une estimation à jour ; si ce n'est pas le bon moment, dites-moi l'heure qui vous arrange. Répondez STOP et je n'insiste plus.
DARIJA : السلام عليكم {civilite} [الاسم]، أنا [المستشار] من [Marque]. كنتو سولتونا ف [mois du dossier] على الطاقة الشمسية. غادي نعيط ليكم من دابا شي دقايق باش نعطيكم تقدير محين. إلا ماشي الوقت المناسب، قولوا ليا شمن وقت يناسبكم. جاوبو STOP وما نلحوش عليكم.

### appel_ouverture — J0, script d'ouverture de l'appel n° 1 (A1)
CAD109 (21/09/2026) — loi 31-08 art. 51 : un démarchage téléphonique doit indiquer explicitement l'identité ET le
caractère commercial de l'intervention (sanctionné par l'art. 180) ; loi 09-08 art. 5 §3 + décret 2-09-165 art. 34 :
pour des données non collectées auprès de la personne (Meta, Odoo), l'information sur leur origine peut être donnée
oralement. La « confirmation écrite de l'offre » qu'exige l'art. 51 est déjà assurée par le devis envoyé.
17/11/2026 — décision du fondateur : « c'est un appel commercial » retiré de CE script (le client a rempli notre formulaire, il a demandé à être appelé et l'a accepté) ; la mention reste sur les autres ouvertures d'appel (par origine, client signé) et sur les réveils.
FR : Bonjour {civilite} [Prénom], [Conseiller] de [Marque]. Vous venez de remplir notre formulaire pour le solaire ; vous pouvez me demander à tout moment d'où viennent vos coordonnées. Je vous dérange deux minutes ?
DARIJA : السلام عليكم {civilite} [الاسم]، [المستشار] من [Marque]. عمرتو دابا الفورم ديالنا على الطاقة الشمسية؛ تقدرو تسولوني فأي وقت منين جاو المعلومات ديالكم. نقدر ناخد منكم جوج دقايق؟

### repondeur — appels 2 et 4, message sur répondeur (R1)
17/11/2026 — approuvé par le fondateur : « Je vous envoie un message WhatsApp » devient « Je vous ai envoyé un message WhatsApp » (FR). Darija RETIRÉE le 17/11/2026 (elle disait « je vais vous envoyer », le FR dit « je vous ai envoyé ») : le français sert jusqu'à ce qu'un locuteur natif la reformule (`CLES_FR_SEULEMENT`). L'ancienne darija est gardée ci-dessous, hors du parseur.
FR : Bonjour {civilite} [Prénom], [Conseiller] de [Marque]. Je vous appelle au sujet de votre demande solaire. Je vous ai envoyé un message WhatsApp, répondez-y quand vous voulez. Bonne journée.
DARIJA RETIRÉE (17/11/2026, à reformuler) : السلام عليكم {civilite} [الاسم]، [المستشار] من [Marque]. كنعيط ليكم بخصوص الطلب ديالكم على الطاقة الشمسية. غادي نصيفط ليكم رسالة على الواتساب، جاوبو فوقاش ما بغيتو. نهاركم مبروك.

### appel_relance — 3e appel, J1 10 h 30, troisième tentative (CAD67, 21/09/2026)
Avant CAD67, `repondeur` partait aussi ici (ordre 4), à ~20 h du premier envoi (ordre 3) — contraire au document
ci-dessus qui le réserve aux appels 2 et 4. Script court dédié, comme `appel_ouverture`/`vocal_j3`/`appel_dimanche`.
CAD96 (fold post-merge) — [Marque] plutôt que « TAQINOR » codé en dur.
17/11/2026 — approuvé par le fondateur : « d'hier » retiré (FR) et « ديال البارح » (darija) — mots supprimés seulement.
FR : Bonjour {civilite} [Prénom], [Conseiller] de [Marque]. Je reviens vers vous pour votre demande solaire — vous avez deux minutes maintenant ?
DARIJA : السلام عليكم {civilite} [الاسم]، [المستشار] من [Marque]. كنرجع ليكم بخصوص الطلب ديالكم — عندكم جوج دقايق دابا؟

### valeur_j1 — J2 17 h 45, WhatsApp de valeur (M2)
FR : Bonjour {civilite} [Prénom], je n'ai pas réussi à vous joindre. Pour que l'estimation soit juste, j'ai besoin de votre facture (une photo suffit) et de votre adresse : je vous montre vos panneaux posés sur votre toit, avec l'économie estimée. Quel moment vous arrange pour un appel de cinq minutes ? Répondez STOP et je n'insiste plus.
DARIJA : السلام عليكم {civilite} [الاسم]، حاولت نعيط ليكم ولكن ما لقيتكمش. باش يكون التقدير مضبوط، خاصني غير تصويرة ديال فاتورة الضو والعنوان ديالكم، ونوريكم كيفاش غادي يجيو الألواح فوق السطح ديالكم مع شحال غادي توفرو ف الفاتورة. شمن وقت يناسبكم باش نعيط ليكم خمس دقايق؟ جاوبو STOP وما نلحوش عليكم.
POMPAGE : Bonjour {civilite} [Prénom], je n'ai pas réussi à vous joindre. Pour préparer votre étude, deux gestes suffisent : une photo de la plaque de votre pompe (ou de celle que vous visez) et la localisation WhatsApp du point d'eau. Je vous envoie ensuite l'installation adaptée et son chiffrage. Quel moment vous arrange pour un appel de cinq minutes ? Répondez STOP et je n'insiste plus.
POMPAGE DARIJA : السلام عليكم {civilite} [الاسم]، حاولت نعيط ليكم ولكن ما لقيتكمش. باش نوجد الدراسة ديالكم، كافيين جوج حوايج: تصويرة ديال البلاكة ديال البومبة ديالكم (ولا ديال البومبة اللي باغيين) واللوكاليزاسيون ديال نقطة الما على الواتساب. من بعد نصيفط ليكم التجهيزة المناسبة والحساب ديال الثمن ديالها. شمن وقت يناسبكم باش نعيط ليكم خمس دقايق؟ جاوبو STOP وما نلحوش عليكم.
B2B : Bonjour {civilite} [Prénom], je n'ai pas réussi à vous joindre. Je prépare l'étude solaire de [société]. Pour que l'estimation soit juste, j'ai besoin de vos factures d'électricité des 12 derniers mois (ou de vos relevés de consommation) et de l'adresse du site : je vous prépare ensuite l'étude, avec l'économie estimée. Quel moment vous arrange pour un appel de cinq minutes ? Répondez STOP et je n'insiste plus.
B2B DARIJA : السلام عليكم {civilite} [الاسم]، حاولت نعيط ليكم ولكن ما لقيتكمش. كنوجد الدراسة ديال الطاقة الشمسية ديال [société]. باش يكون التقدير مضبوط، خاصني الفواتير ديال الكهرباء ديال 12 الشهر اللخرين (ولا الكشوفات ديال الاستهلاك ديالكم) والعنوان ديال الموقع: من بعد نوجد ليكم الدراسة، مع الاقتصاد المقدر. شمن وقت يناسبكم باش نعيط ليكم خمس دقايق؟ جاوبو STOP وما نلحوش عليكم.

### vocal_j3 — vocal WhatsApp de trente secondes (M3, script à dire) — ancien protocole, retiré (J3 : aucune étape ne le porte plus)
FR : Bonjour {civilite} [Prénom], c'est [Conseiller] de [Marque]. Je vous ai laissé deux messages, je ne veux pas insister : dites-moi juste si le projet est toujours d'actualité, et à quelle heure je peux vous appeler. Bonne journée. Répondez STOP et je n'insiste plus.
DARIJA : السلام عليكم {civilite} [الاسم]، [المستشار] من [Marque]. صيفطت ليكم جوج رسائل وما بغيتش نثقل عليكم. غير قولوا ليا واش مشروع الطاقة الشمسية مازال كيهمكم، وفوقاش نقدر نعيط ليكم. نهاركم مبروك. جاوبو STOP وما نلحوش عليكم.

### appel_dimanche — le dimanche 16 h–19 h, pour les injoignables (A3) — ancien protocole, retiré (aucune étape ne le porte plus)
CAD109 — même mention que `appel_ouverture` (loi 31-08 art. 51 + loi 09-08 art. 5 §3), sur le second script d'appel
EN DIRECT (`repondeur`/`vocal_j3` restent des scripts de répondeur/vocal, pas des ouvertures de conversation).
FR : Bonjour {civilite} [Prénom], [Conseiller] de [Marque] — c'est un appel commercial. Je me permets de vous appeler un dimanche parce que je ne vous trouve pas en semaine ; vous pouvez me demander à tout moment d'où viennent vos coordonnées. Je ne vous retiens pas : votre demande solaire est-elle toujours d'actualité ?
DARIJA : السلام عليكم {civilite} [الاسم]، [المستشار] من [Marque] — هادا اتصال تجاري. سمحو ليا كنعيط ليكم نهار الحد، حيت ف الأسبوع ما كنلقاكمش؛ تقدرو تسولوني فأي وقت منين جاو المعلومات ديالكم. ما غاديش نطول عليكم: واش الطلب ديالكم على الطاقة الشمسية مازال كيهمكم؟

### je_classe_j7 — J7, WhatsApp « je classe ? » (M4)
CAD66 (21/09/2026) — « dans trois jours » promettait une clôture à J10 ; le moteur clôture réellement à J14
(`cloture_j14`), donc « dans une semaine » depuis J7. Aucun barreau déplacé, seul le mot change.
CAD110 (21/09/2026) — porte de sortie (loi 09-08 art. 10 al. 5 : opposition possible + coordonnées valables pour
faire cesser — l'envoi manuel ne protège de rien, l'article vise le MOYEN et le consentement) sur les touches qui
portent le plus loin (J7, J14, fin d'après-devis, tous les réveils) ; pas les trois premiers messages.
17/11/2026 — approuvé par le fondateur : « dans une semaine » retiré (FR) et « من هنا لأسبوع » (darija) — aucune date promise ; mots supprimés seulement.
FR : Bonjour {civilite} [Prénom], [Conseiller] de [Marque]. Sans nouvelle de votre part, je mets votre demande de côté. Un simple « plus tard » me suffit pour la garder ouverte. Répondez STOP et je n'insiste plus.
DARIJA : السلام عليكم {civilite} [الاسم]، [المستشار] من [Marque]. إلا ما جاوبتونيش، غادي نحط الطلب ديالكم على جنب. كلمة «من بعد» كافية باش نخلي الطلب ديالكم محلول. جاوبو STOP وما نلحوش عليكم.

### appel_dernier — 5e appel (dernier), J4 11 h, avant la clôture « Je classe ? » (CAD67, 21/09/2026)
Le dernier appel avant `cloture_j14` — celui qui décide du classement du lead — n'avait aucune phrase d'ouverture.
CAD96 (fold post-merge) — [Marque] plutôt que « TAQINOR » codé en dur.
FR : Bonjour {civilite} [Prénom], [Conseiller] de [Marque]. Dernier essai avant de classer votre demande : votre projet solaire est-il toujours d'actualité ?
DARIJA : السلام عليكم {civilite} [الاسم]، [المستشار] من [Marque]. هادي آخر محاولة قبل ما نسد الطلب ديالكم: واش مشروع الطاقة الشمسية ديالكم مازال كيهمكم؟

### cloture_j14 — WhatsApp de clôture, passage en Froid (M5) — ancien protocole, retiré (J14 : la clôture est « Je classe ? » à J7)
CAD110 — porte de sortie (voir note ci-dessus, section `je_classe_j7`).
FR : Bonjour {civilite} [Prénom], [Conseiller] de [Marque]. Je classe votre demande pour ne pas vous déranger. Si vous souhaitez reprendre plus tard, ce message suffit : je vous prépare l'étude en 24 h. Répondez STOP et je n'insiste plus.
DARIJA : السلام عليكم {civilite} [الاسم]، [المستشار] من [Marque]. غادي نسد الطلب ديالكم باش ما نزعجكمش. إلا بغيتو ترجعو للمشروع من بعد، صيفطو ليا غير هاد الرسالة ونوجد ليكم الدراسة ف 24 ساعة. جاوبو STOP وما نلحوش عليكم.

### reveil_a2 — J30 seulement, réveil des leads jamais chiffrés (M6)
CAD68 (21/09/2026) — routage RÉEL (`apps/crm/services._adapter_gabarits_reveil`, appelée par
`initialiser_plan_relance`) : à J30, le gabarit part selon le dossier — `reveil_a1` si le lead a déjà reçu un
devis, `reveil_a2` sinon ; à J60, TOUS les leads reçoivent `reveil_a3` (dernière chance), jamais `reveil_a2` — le
barreau J60 seedé sous `reveil_a2` (`CADENCE_REVEIL_DEFAUT`) est TOUJOURS remplacé. `reveil_a2` ne part donc
qu'à J30, jamais à J60 malgré son ancien intitulé.
CAD110 — porte de sortie (voir note ci-dessus, section `je_classe_j7`) : les QUATRE touches de réveil, les plus
lointaines de la cadence (J30/J60), sont les plus exposées.
FR : Bonjour {civilite} [Prénom], [Conseiller] de [Marque]. Il y a un mois, vous vous renseigniez sur le solaire. Si le projet revient d'actualité, je reprends votre dossier là où on l'a laissé : une photo de votre dernière facture, et je vous envoie l'estimation à jour. Répondez STOP et je n'insiste plus.
DARIJA : السلام عليكم {civilite} [الاسم]، [المستشار] من [Marque]. هادي شهر كنتو كتسولو على الطاقة الشمسية. إلا رجع المشروع كيهمكم، غادي نكمل الملف ديالكم من فين وقفنا: تصويرة ديال آخر فاتورة، وغادي نصيفط ليكم التقدير الجديد. جاوبو STOP وما نلحوش عليكم.
POMPAGE : Bonjour {civilite} [Prénom], [Conseiller] de [Marque]. Il y a un mois, vous vous renseigniez sur le pompage solaire. Si le projet revient d'actualité, je reprends votre dossier là où on l'a laissé : une photo de la plaque de votre pompe, et dites-moi ce qu'elle consomme aujourd'hui (butane, gasoil ou électricité). Je vous envoie ensuite le chiffrage à jour. Répondez STOP et je n'insiste plus.
POMPAGE DARIJA : السلام عليكم {civilite} [الاسم]، [المستشار] من [Marque]. هادي شهر كنتو كتسولو على الضخ بالطاقة الشمسية. إلا رجع المشروع كيهمكم، غادي نكمل الملف ديالكم من فين وقفنا: تصويرة ديال البلاكة ديال البومبة ديالكم، وقولوا ليا شنو كتستهلك دابا (البوطا، المازوط ولا الضو). من بعد نصيفط ليكم الحساب ديال الثمن محين. جاوبو STOP وما نلحوش عليكم.
B2B : Bonjour {civilite} [Prénom], [Conseiller] de [Marque]. Il y a un mois, vous vous renseigniez sur le solaire. Si le projet revient d'actualité, je reprends votre dossier là où on l'a laissé : vos factures d'électricité des 12 derniers mois (ou vos relevés de consommation), et je vous envoie l'estimation à jour. Répondez STOP et je n'insiste plus.
B2B DARIJA : السلام عليكم {civilite} [الاسم]، [المستشار] من [Marque]. هادي شهر كنتو كتسولو على الطاقة الشمسية. إلا رجع المشروع كيهمكم، غادي نكمل الملف ديالكم من فين وقفنا: الفواتير ديال الكهرباء ديال 12 الشهر اللخرين (ولا الكشوفات ديال الاستهلاك ديالكم)، ونصيفط ليكم التقدير محين. جاوبو STOP وما نلحوش عليكم.
E-MAIL OBJET : Votre projet solaire — [Marque]
E-MAIL : Bonjour {civilite} [Prénom], [Conseiller] de [Marque]. Il y a un mois, vous vous renseigniez sur le solaire. Si le projet revient d'actualité, je reprends votre dossier là où nous l'avions laissé : envoyez-moi vos dernières factures (ou vos relevés de consommation) en réponse à cet e-mail, et je vous envoie l'estimation à jour. Si vous préférez ne plus être recontacté, répondez-le simplement à cet e-mail.

### rappel_plus_tard — réponse à « rappelez-moi plus tard » (M9)
FR : Très bien, je vous rappelle [jour] à [heure]. D'ici là, si vous avez votre facture sous la main, une photo m'aide à préparer l'estimation.
DARIJA : واخا، غادي نعيط ليكم [النهار] على [الساعة]. وحتى لذاك الوقت، إلا كانت الفاتورة عندكم، تصويرة ديالها غادي تعاونني نوجد التقدير.
POMPAGE : Très bien, je vous rappelle [jour] à [heure]. D'ici là, si vous pouvez prendre en photo la plaque de votre pompe, cela m'aide à préparer le chiffrage.
POMPAGE DARIJA : واخا، غادي نعيط ليكم [النهار] على [الساعة]. وحتى لذاك الوقت، إلا قدرتو تصورو البلاكة ديال البومبة ديالكم، غادي تعاونني نوجد الحساب ديال الثمن.
B2B : Très bien, je vous rappelle [jour] à [heure]. D'ici là, si vous avez sous la main vos factures d'électricité des 12 derniers mois (ou vos relevés de consommation), elles m'aident à préparer l'estimation.
B2B DARIJA : واخا، غادي نعيط ليكم [النهار] على [الساعة]. وحتى لذاك الوقت، إلا كانو عندكم الفواتير ديال الكهرباء ديال 12 الشهر اللخرين (ولا الكشوفات ديال الاستهلاك ديالكم)، غادي يعاونوني نوجد التقدير.

### stop_contact — réponse à « ne me rappelez plus » (M10)
FR : Compris, je ne vous rappellerai plus. Je vous laisse simplement ce numéro si un jour le projet revient. Bonne journée.
DARIJA : واخا، فهمتكم، ما غاديش نعاود نعيط ليكم. غير كنخلي ليكم هاد الرقم إلا شي نهار رجع المشروع. نهاركم مبروك.

## Cadence « après devis » (Guide v2.1, chapitre 7) et dimanche

### j1_pdf — J1, WhatsApp
FR : Bonjour {civilite} [Prénom], j'espère que vous allez bien. Je vous ai envoyé votre proposition solaire — est-ce que le PDF s'ouvre bien de votre côté ? Prenez le temps de la regarder tranquillement, et dites-moi ce qui vous a le plus parlé. Je suis là pour la moindre question. Si vous le souhaitez, vous pouvez demander une visite technique gratuite, sans engagement, depuis votre devis : [lien de votre proposition]. Répondez STOP et je n'insiste plus.
DARIJA : السلام عليكم {civilite} [الاسم]، كنتمنى تكونو بخير. صيفطت ليكم العرض ديال الطاقة الشمسية ديالكم — واش كيحل عندكم مزيان الـ PDF؟ خدو الوقت باش تشوفوه بشوية، وقولوا ليا شنو اللي عجبكم بزاف. أنا هنا لأي سؤال. وإلا بغيتو، تقدرو تطلبو زيارة تقنية بلا فلوس، ما كتلزمكم بوالو، من العرض ديالكم: [lien de votre proposition]. جاوبو STOP وما نلحوش عليكم.
E-MAIL OBJET : Votre proposition [référence] — [Marque]
E-MAIL : Bonjour {civilite} [Prénom], j'espère que vous allez bien. Vous trouverez votre proposition solaire en pièce jointe. Sa référence : [référence]. Prenez le temps de la lire tranquillement, et dites-moi ce qui vous a le plus parlé. Je reste à votre disposition pour la moindre question. — [Conseiller], [Marque]

### appel_suivi_j2 — J2, script de l'« Appel de suivi » (CAD98, 23/09/2026)
Les trois « Appel de suivi » après devis (J2, J7, J11) n'avaient aucun script, alors que chaque appel de la cadence
contact a le sien (CAD67). Scripts courts : le client connaît déjà le dossier, on ouvre sur SA proposition et on pose
une question. ✎ Textes à valider par le fondateur ; darija pas encore relue par un locuteur natif (CADM1).
FR : Bonjour {civilite} [Prénom], [Conseiller] de [Marque]. Je vous appelle au sujet de la proposition solaire que je vous ai envoyée : avez-vous pu la regarder ? Dites-moi ce qui vous paraît clair et ce qui mérite une explication. Si vous le souhaitez, je peux aussi organiser une visite technique gratuite, sans engagement.
DARIJA : السلام عليكم {civilite} [الاسم]، [المستشار] من [Marque]. كنعيط ليكم بخصوص العرض ديال الطاقة الشمسية اللي صيفطت ليكم: واش قدرتو تشوفوه؟ قولوا ليا شنو اللي واضح ليكم وشنو اللي خاصو شرح. وإلا بغيتو، نقدر ننظم ليكم زيارة تقنية بلا فلوس، ما كتلزمكم بوالو.

### j4_preuve — WhatsApp (la vue de SON toit avec les panneaux, ou la photo d'un chantier comparable) — ancien protocole, retiré du défaut (J4 : plus de barreau livré ; une société peut le poser)
FR : Voici une installation comparable à la vôtre, posée en [mois] à [ville] : [lien preuve]. Puissance installée : [puissance preuve] kWc. Petite vidéo du chantier : [lien vidéo]. Répondez STOP et je n'insiste plus.
DARIJA : هادي تجهيزة شبيهة بديالكم، تركبات ف [mois] ف [ville] : [lien preuve]. القوة المركبة: [puissance preuve] kWc. جاوبو STOP وما نلحوش عليكم.
POMPAGE : Voici une station de pompage solaire que nous avons posée en [mois] à [ville] : [lien preuve]. Puissance installée : [puissance preuve] kWc. Petite vidéo du chantier : [lien vidéo]. Répondez STOP et je n'insiste plus.
POMPAGE DARIJA : هادي محطة ديال الضخ بالطاقة الشمسية ركبناها ف [mois] ف [ville] : [lien preuve]. القوة المركبة: [puissance preuve] kWc. فيديو صغير ديال الشانطي: [lien vidéo]. جاوبو STOP وما نلحوش عليكم.
B2B : Voici une installation professionnelle que nous avons posée en [mois] à [ville] : [lien preuve]. Puissance installée : [puissance preuve] kWc. Petite vidéo du chantier : [lien vidéo]. Répondez STOP et je n'insiste plus.
B2B DARIJA : هادي تجهيزة مهنية ركبناها ف [mois] ف [ville] : [lien preuve]. القوة المركبة: [puissance preuve] kWc. فيديو صغير ديال الشانطي: [lien vidéo]. جاوبو STOP وما نلحوش عليكم.
E-MAIL OBJET : Une installation réalisée par [Marque]
E-MAIL : Bonjour {civilite} [Prénom], je vous présente une installation que nous avons posée en [mois] à [ville] : [lien preuve]. Puissance installée : [puissance preuve] kWc. Une courte vidéo du chantier : [lien vidéo]. — [Conseiller], [Marque]

### j6_garanties — J10, WhatsApp (avec les certificats de garantie des fabricants)
**APAR50 (08/10/2026)** : la phrase « ce qui est couvert… » et son lien vers la page garanties du site du fondateur sont RETIRÉS des textes par défaut (servis à toutes les sociétés) — la marque et le lien du fondateur ne partent plus chez le client d'une autre société.
17/11/2026 — approuvé par le fondateur : salutation standard ajoutée ; première phrase = celle de la forme e-mail déjà validée (FR) ; darija : salutation standard + texte existant.
FR : Bonjour {civilite} [Prénom], [Conseiller] de [Marque]. Les garanties de votre installation sont accordées par les fabricants : elles restent valables quoi qu'il arrive. Le détail par équipement est dans votre proposition : [lien de votre proposition]. Répondez STOP et je n'insiste plus.
DARIJA : السلام عليكم {civilite} [الاسم]، [المستشار] من [Marque]. هاد الضمانات كتعطيهم الشركات المصنعة: كيبقاو صالحين ف كل الأحوال. التفاصيل ديال كل معدة كاينة ف العرض ديالكم: [lien de votre proposition]. جاوبو STOP وما نلحوش عليكم.
E-MAIL OBJET : Les garanties de votre proposition [référence]
E-MAIL : Bonjour {civilite} [Prénom], les garanties de votre installation sont accordées par les fabricants : elles restent valables quoi qu'il arrive. Le détail par équipement figure dans votre proposition : [lien de votre proposition]. — [Conseiller], [Marque]

### appel_suivi_j7 — J7, script de l'« Appel de suivi » (CAD98, 23/09/2026)
Avant les garanties fabricants (J10) : on cherche ce qui freine encore la décision. ✎ À valider (voir J2).
FR : Bonjour {civilite} [Prénom], [Conseiller] de [Marque]. Je reviens vers vous au sujet de votre proposition solaire : qu'est-ce qui reste à éclaircir avant de décider ? Si un point vous freine, le budget, la pose ou le calendrier, on le regarde ensemble. Je peux aussi organiser une visite technique gratuite, sans engagement, quand cela vous arrange.
DARIJA : السلام عليكم {civilite} [الاسم]، [المستشار] من [Marque]. كنرجع ليكم بخصوص العرض ديال الطاقة الشمسية ديالكم: شنو باقي خاصو يتوضح قبل ما تقررو؟ إلا كانت شي نقطة مخلياكم مترددين، الميزانية، التركيب ولا الوقت، نشوفوها مع بعضياتنا. ونقدر نبرمج ليكم زيارة تقنية بلا فلوس، ما كتلزمكم بوالو، ف الوقت اللي يناسبكم.

### j9_validite — WhatsApp — ancien protocole, retiré (la validité se dit au J28, `appel_validite`)
FR : Votre proposition est valable jusqu'au [date]. Après, je dois revalider les prix et la disponibilité du matériel : ce n'est pas pour vous presser, c'est pour ne pas vous annoncer un prix faux. Répondez STOP et je n'insiste plus.
DARIJA : العرض ديالكم صالح حتى [date]. من بعد، خاصني نعاود نتأكد من الأثمنة وتوفر المعدات: ماشي باش نضغط عليكم، باش ما نعطيكمش ثمن غير صحيح. جاوبو STOP وما نلحوش عليكم.
E-MAIL OBJET : Validité de votre proposition [référence]
E-MAIL : Bonjour {civilite} [Prénom], je vous joins de nouveau votre proposition. Elle est valable jusqu'au [date]. Au-delà, je dois revalider les prix et la disponibilité du matériel : ce n'est pas pour vous presser, c'est pour ne pas vous annoncer un prix faux. — [Conseiller], [Marque]

### appel_suivi_j11 — J14, script de l'« Appel de décision » (CAD98, 23/09/2026)
Le point d'étape avant l'appel de validité (J28) et le dernier message (J60). Ni date d'échéance ni « dernier appel » :
la validité est dite par `appel_validite` (J28), et le réveil J30 est encore un appel (CAD74). ✎ À valider (voir J2).
FR : Bonjour {civilite} [Prénom], [Conseiller] de [Marque]. Je fais le point avec vous sur votre proposition solaire : où en est votre réflexion ? Avant de décider, je peux organiser une visite technique gratuite, sans engagement, pour confirmer les points techniques chez vous. S'il vous faut plus de temps ou d'autres informations, dites-le-moi simplement.
DARIJA : السلام عليكم {civilite} [الاسم]، [المستشار] من [Marque]. بغيت نديرو النقطة معاكم على العرض ديال الطاقة الشمسية ديالكم: فين وصلتو ف التفكير؟ قبل ما تقررو، نقدر نبرمج ليكم زيارة تقنية بلا فلوس، ما كتلزمكم بوالو، باش نأكدو النقط التقنية عندكم. إلا خاصكم شي وقت زايد ولا شي معلومات أخرى، غير قولوها ليا بلا حرج.

### j13_dernier — J60, WhatsApp
CAD110 — porte de sortie (voir note, section `je_classe_j7`) : les deux DERNIÈRES touches après-devis.
17/11/2026 — approuvé par le fondateur : salutation standard ajoutée, le reste inchangé (FR et darija).
FR : Bonjour {civilite} [Prénom], [Conseiller] de [Marque]. Je ne veux pas insister : dites-moi si le projet est toujours d'actualité, et si non, je vous laisse tranquille. Répondez STOP et je n'insiste plus.
DARIJA : السلام عليكم {civilite} [الاسم]، [المستشار] من [Marque]. ما بغيتش نلح عليكم: قولوا ليا واش المشروع مازال كيهمكم، وإلا لا، نخليكم ف حالكم. جاوبو STOP وما نلحوش عليكم.
E-MAIL OBJET : Votre projet solaire — [Marque]
E-MAIL : Bonjour {civilite} [Prénom], je ne veux pas insister : dites-moi simplement si le projet est toujours d'actualité, et si non, je vous laisse tranquille. Si vous préférez ne plus être recontacté, répondez-le simplement à cet e-mail. — [Conseiller], [Marque]

### j14_pause — WhatsApp, passage en Froid — ancien protocole, retiré (aucune étape ne le porte plus)
CAD110 — porte de sortie (voir note, section `je_classe_j7`).
FR : Je mets votre dossier en pause. Votre proposition reste dans notre système ; un message suffit pour la réactiver. Répondez STOP et je n'insiste plus.
DARIJA : غادي نحط الملف ديالكم فالوقفة. العرض ديالكم كيبقى محفوظ عندنا؛ رسالة وحدة كافية باش نرجعو نفعلوه. جاوبو STOP وما نلحوش عليكم.
E-MAIL OBJET : Votre dossier mis en pause — [Marque]
E-MAIL : Bonjour {civilite} [Prénom], je mets votre dossier en pause. Votre proposition reste enregistrée chez nous ; un simple message suffit pour la réactiver. Si vous préférez ne plus être recontacté, répondez-le simplement à cet e-mail. — [Conseiller], [Marque]

### dimanche_famille — premier dimanche 16 h après J3, leads « Décision à plusieurs » (M7)
FR : Bonjour {civilite} [Prénom], [Conseiller] de [Marque]. Je sais que la décision se prend en famille. Si vous en parlez ce week-end, je peux vous envoyer la page résumé (une page, les chiffres clés) pour la partager, ou vous appeler à deux ou trois dimanche après 17 h, comme vous préférez. Répondez STOP et je n'insiste plus.
DARIJA : السلام عليكم {civilite} [الاسم]، [المستشار] من [Marque]. عارفة بلي القرار كيتاخد مع العائلة. إلا غادي تهضرو عليه هاد الويكاند، نقدر نصيفط ليكم ورقة الملخص (صفحة وحدة فيها الأرقام المهمة) باش تشاركوها، ولا نعيط ليكم نهار الحد من بعد 5 ديال العشية وتكونو جوج ولا تلاتة، كيف ما بغيتو. جاوبو STOP وما نلحوش عليكم.
POMPAGE : Bonjour {civilite} [Prénom], [Conseiller] de [Marque]. Je sais que la décision se prend à plusieurs. Si vous en parlez ce week-end, je peux vous envoyer la page résumé (une page, les chiffres clés) pour la partager, ou vous appeler à deux ou trois dimanche après 17 h, comme vous préférez. Répondez STOP et je n'insiste plus.
POMPAGE DARIJA : السلام عليكم {civilite} [الاسم]، [المستشار] من [Marque]. عارفة بلي القرار كيتاخد بين أكثر من واحد. إلا غادي تهضرو عليه هاد الويكاند، نقدر نصيفط ليكم ورقة الملخص (صفحة وحدة فيها الأرقام المهمة) باش تشاركوها، ولا نعيط ليكم نهار الحد من بعد 5 ديال العشية وتكونو جوج ولا تلاتة، كيف ما بغيتو. جاوبو STOP وما نلحوش عليكم.
B2B : Bonjour {civilite} [Prénom], [Conseiller] de [Marque]. Je sais que la décision se prend à plusieurs. Si vous en parlez avec votre équipe, je peux vous envoyer la page résumé (une page, les chiffres clés) pour la partager, ou nous réunir à deux ou trois au moment qui vous arrange, comme vous préférez. Répondez STOP et je n'insiste plus.
B2B DARIJA : السلام عليكم {civilite} [الاسم]، [المستشار] من [Marque]. عارفة بلي القرار كيتاخد بين أكثر من واحد. إلا غادي تهضرو عليه مع الفريق ديالكم، نقدر نصيفط ليكم ورقة الملخص (صفحة وحدة فيها الأرقام المهمة) باش تشاركوها، ولا نتلاقاو جوج ولا تلاتة ف الوقت اللي يناسبكم، كيف ما بغيتو. جاوبو STOP وما نلحوش عليكم.

**CAD60 (21/09/2026) — les deux textes ci-dessous partent À LA MAIN, hors cadence, après la décision du fondateur.**
Aucun des 10 barreaux après-devis ne les porte, et aucun ne les portera : `offre_reda` contient trois blancs que rien
ne peut calculer ([la raison réelle], [montant en dirhams], [nouveau total TTC]), et l'appel du fondateur se décide au
cas par cas — jamais à l'avance. **Ne cherchez pas le bouton : il n'existe pas, et c'est voulu.** On copie le texte
depuis le catalogue des messages au moment choisi, on remplit les blancs, on envoie. Un bouton conditionnel
enverrait un jour une offre que le fondateur n'a pas décidée.
E-MAIL OBJET : Votre proposition [référence] — la page résumé
E-MAIL : Bonjour {civilite} [Prénom], je sais que la décision se prend souvent à plusieurs. Si vous en parlez autour de vous, je peux vous envoyer la page résumé de votre proposition (une page, les chiffres clés) pour la partager, ou organiser un appel avec les personnes concernées au moment qui vous arrange. — [Conseiller], [Marque]

### annonce_appel_reda — le vendredi, annoncer l'appel de Reda du dimanche (M11)
FR : Bonjour {civilite} [Prénom], [Conseiller] de [Marque]. Le fondateur, qui valide chaque étude, aimerait vous appeler dimanche vers 18 h pour répondre à vos questions en cinq minutes. Ça vous convient, ou préférez-vous un autre moment ?
DARIJA : السلام عليكم {civilite} [الاسم]، [المستشار] من [Marque]. المؤسس ديال الشركة اللي كيراجع كل دراسة بغا يعيط ليكم نهار الحد على 6 ديال العشية باش يجاوب على الأسئلة ديالكم ف خمس دقايق. واش مناسب ليكم، ولا كتفضلو وقت آخر؟

### offre_reda — après la décision de Reda seulement, jamais avant (M8)
FR : Bonjour {civilite} [Prénom], [Conseiller] de [Marque]. Suite à votre échange avec le fondateur : [la raison réelle], il vous accorde [montant en dirhams] sur la proposition n° [référence], soit [nouveau total TTC]. Cette proposition est valable jusqu'à mardi 18 h ; ensuite le prix normal reprend. Je reste disponible pour toute question.
DARIJA : السلام عليكم {civilite} [الاسم]، [المستشار] من [Marque]. بعد الهضرة ديالكم مع المؤسس: [السبب الحقيقي]، نقص ليكم [المبلغ بالدرهم] من العرض رقم [المرجع]، يعني [المجموع الجديد TTC]. هاد العرض صالح حتى الثلاثاء على 6 ديال العشية، ومن بعد كيرجع الثمن العادي. إلا كان عندكم شي سؤال أنا هنا.

### reveil_a1 — dormants avec devis (A1 du Guide)
CAD73 (21/09/2026) — « il y a quelques mois » était un fait daté FAUX : ce réveil part ~6 semaines après le devis
(`cloturer_cadence` démarre la cadence réveil à sa clôture, ~J14, donc `reveil_a1` tombe vers J+44), jamais des
mois. Reformulé SANS durée plutôt qu'une durée inventée.
CAD110 — porte de sortie sur les QUATRE touches de réveil (voir note, section `je_classe_j7`).
FR : Bonjour {civilite} [prénom], c'est [Conseiller] de [Marque]. Vous aviez reçu un devis solaire chez nous. Du nouveau depuis : on peut maintenant vous montrer vos panneaux posés sur VOTRE toit, en 3D, avec l'estimation à jour de vos économies. Je vous prépare la vue et je vous l'envoie ici — c'est gratuit, sans engagement. Je me lance ? (Je dois juste confirmer votre adresse.) Répondez STOP et je n'insiste plus.
DARIJA : السلام عليكم {civilite} [الاسم]، أنا [المستشار] من [Marque]. كنتو توصلتو بعرض للطاقة الشمسية عندنا. كاين جديد: دابا نقدرو نوريوكم الألواح فوق السطح ديالكم بالضبط، ب 3D، مع تقدير محين ديال التوفير ديالكم. غادي نوجد ليكم الصورة ونصيفطها ليكم هنا — بلاش، بلا ما تلتزمو بوالو. نبدا؟ (خاصني غير نتأكد من العنوان ديالكم.) جاوبو STOP وما نلحوش عليكم.
POMPAGE : Bonjour {civilite} [Prénom], c'est [Conseiller] de [Marque]. Vous aviez reçu un devis de pompage solaire chez nous. Si le projet revient d'actualité, je vous refais le chiffrage à jour — c'est gratuit, sans engagement. Je m'en occupe ? (Je dois juste confirmer l'emplacement du point d'eau.) Répondez STOP et je n'insiste plus.
POMPAGE DARIJA : السلام عليكم {civilite} [الاسم]، أنا [المستشار] من [Marque]. كنتو توصلتو بعرض ديال الضخ بالطاقة الشمسية عندنا. إلا رجع المشروع كيهمكم، نعاود ليكم الحساب ديال الثمن محين — بلاش، بلا ما تلتزمو بوالو. نتكلف بيه؟ (خاصني غير نتأكد من البلاصة ديال نقطة الما.) جاوبو STOP وما نلحوش عليكم.
B2B : Bonjour {civilite} [Prénom], c'est [Conseiller] de [Marque]. Vous aviez reçu une étude solaire chez nous. Si le projet revient d'actualité, je vous refais l'étude à jour — c'est gratuit, sans engagement. Je m'en occupe ? (Je dois juste confirmer l'adresse du site.) Répondez STOP et je n'insiste plus.
B2B DARIJA : السلام عليكم {civilite} [الاسم]، أنا [المستشار] من [Marque]. كنتو توصلتو بدراسة ديال الطاقة الشمسية عندنا. إلا رجع المشروع كيهمكم، نعاود ليكم الدراسة محينة — بلاش، بلا ما تلتزمو بوالو. نتكلف بيها؟ (خاصني غير نتأكد من العنوان ديال الموقع.) جاوبو STOP وما نلحوش عليكم.

### reveil_a3 — dernière chance, la rupture honnête (A3 du Guide)
CAD110 — porte de sortie (voir note, section `je_classe_j7`).
FR : Bonjour {civilite} [prénom], [Conseiller] de [Marque]. Je ne veux pas insister : si le projet n'est plus d'actualité, je ferme votre dossier, aucun souci. Avant ça, une dernière chose qui aide souvent à décider : je peux vous envoyer la vue 3D de vos panneaux sur votre toit, avec l'estimation à jour. Je vous la prépare, ou je classe le dossier ? Répondez STOP et je n'insiste plus.
DARIJA : السلام عليكم {civilite} [الاسم]، [المستشار] من [Marque]. ما بغيتش نلح: إلا ماشي مازال كيهمكم المشروع، نسد ليكم الملف، بلا مشكل. قبل هادشي، شي حاجة كتعاون بزاف باش تقرر: نقدر نصيفط ليكم الصورة ب 3D ديال الألواح فوق السطح ديالكم، مع تقدير محين. نوجدها ليكم، ولا نسد الملف؟ جاوبو STOP وما نلحوش عليكم.
POMPAGE : Bonjour {civilite} [Prénom], [Conseiller] de [Marque]. Je ne veux pas insister : si le projet n'est plus d'actualité, je ferme votre dossier, aucun souci. Avant ça, une dernière chose qui aide souvent à décider : je vous refais le chiffrage à jour de votre installation de pompage. Je vous le prépare, ou je classe le dossier ? Répondez STOP et je n'insiste plus.
POMPAGE DARIJA : السلام عليكم {civilite} [الاسم]، [المستشار] من [Marque]. ما بغيتش نلح: إلا ماشي مازال كيهمكم المشروع، نسد ليكم الملف، بلا مشكل. قبل هادشي، شي حاجة كتعاون بزاف باش تقرر: نعاود ليكم الحساب ديال الثمن محين ديال التجهيزة ديال الضخ ديالكم. نوجدو ليكم، ولا نسد الملف؟ جاوبو STOP وما نلحوش عليكم.
B2B : Bonjour {civilite} [Prénom], [Conseiller] de [Marque]. Je ne veux pas insister : si le projet n'est plus d'actualité, je ferme votre dossier, aucun souci. Avant ça, une dernière chose qui aide souvent à décider : je vous refais l'étude à jour. Je vous la prépare, ou je classe le dossier ? Répondez STOP et je n'insiste plus.
B2B DARIJA : السلام عليكم {civilite} [الاسم]، [المستشار] من [Marque]. ما بغيتش نلح: إلا ماشي مازال كيهمكم المشروع، نسد ليكم الملف، بلا مشكل. قبل هادشي، شي حاجة كتعاون بزاف باش تقرر: نعاود ليكم الدراسة محينة. نوجدها ليكم، ولا نسد الملف؟ جاوبو STOP وما نلحوش عليكم.
E-MAIL OBJET : Votre dossier solaire — [Marque]
E-MAIL : Bonjour {civilite} [Prénom], [Conseiller] de [Marque]. Je ne veux pas insister : si le projet n'est plus d'actualité, je ferme votre dossier, aucun souci. Avant cela, je peux vous refaire l'étude à jour. Je vous la prépare, ou je classe le dossier ? Si vous préférez ne plus être recontacté, répondez-le simplement à cet e-mail.

### reveil_b — la saison des factures (B du Guide)
CAD110 — porte de sortie (voir note, section `je_classe_j7`).
FR : Bonjour {civilite} [prénom], c'est [Conseiller] de [Marque]. C'est la saison des factures d'été — souvent le moment où le solaire se décide. Votre projet est-il toujours d'actualité ? Si oui, je vous prépare une estimation à jour de vos économies, sans engagement. On en parle ? Répondez STOP et je n'insiste plus.
DARIJA : السلام عليكم {civilite} [الاسم]، أنا [المستشار] من [Marque]. هادي موسم فواتير الصيف — غالبا هو الوقت اللي فيه كيتقرر مشروع الطاقة الشمسية. واش المشروع ديالكم مازال كيهمكم؟ إلا واخا، نوجد ليكم تقدير محين ديال التوفير، بلا ما تلتزمو بوالو. نهضرو عليه؟ جاوبو STOP وما نلحوش عليكم.

**Quand ce message part (CAD74, 21/09/2026).** Fenêtre juin-septembre, UNE fois par an et par dormant, et seulement
pour un dormant dont le réveil J30/J60 est tombé HORS de cette fenêtre. Preuve de saisonnalité : nouveau record
national de consommation à 8,4 GW le 06/07/2026 pendant une vague de chaleur — à citer « ONEE, via presse
économique, juillet 2026 » (Le360 du 28/07/2026, Consonews, FNH), jamais « communiqué ONEE » ni « MAP » : aucune
source primaire n'a pu être ouverte, et la page officielle du ministère affiche encore 7 310 MW au 11/08/2023.

**Garde-fou (CAD76, 21/09/2026) — la rentrée scolaire n'est PAS une fenêtre de réveil.** Aucun code ne cible la
rentrée aujourd'hui, et aucun futur run ne doit poser une vague de réveil en septembre : l'intuition « nouvelle
année, nouveau projet » est fausse au Maroc, parce que la rentrée est une SORTIE d'argent, pas une respiration.
Données officielles marocaines : la rentrée représente 20,4 % du budget mensuel d'un ménage (jusqu'à 33,8 % du
budget annuel en ville) et elle s'ajoute directement après l'Aïd al-Adha dans le calendrier. Sources datées :
le360.ma reprenant l'enquête HCP 2019-2020 publiée en 2022 ; fnh.ma, « Aïd Al Adha et rentrée scolaire : grosse
pression sur les finances des ménages ». Le montant par enfant parfois cité (1 556 DH, 1 926 DH en ville) reste
contesté entre relecteurs : il n'est PAS un chiffre de référence et ne part dans aucun message client. La fenêtre
porteuse reste juillet-août, à l'intérieur de la saison ci-dessus.

## Réactivation des dormants, par seau (CADV107, 02/11/2026 — décisions D-CADV-8 et D-CADV-11)

Les dormants sont rangés dans UN seau (`apps/crm/cadence_selectors.seaux_reactivation`, CADV32) : K3 (joint, puis
devis), K6 palier 1 et K6 palier 2 (Meta jamais joints de mai-août). Messages tapés un à un (D-CADV-11), jamais en
envoi automatique. Même gabarit que `reveil_a2` : l'ORIGINE du contact est citée — `[mois du dossier]` →
`{mois_dossier}` (mois de création de la fiche, phrase omise s'il manque) et `[plateforme]` (Facebook, Instagram…)
tapée à la main au moment de l'envoi —, une question, aucun chiffre, et la ligne STOP (CAD110). ✎ Darija à écrire
(CADM1) : pas de ligne DARIJA, le lead darija reçoit le français — jamais une traduction automatique.

### reactivation_k3 — K3, après appel (lead déjà joint, devis reçu)
FR : Bonjour {civilite} [Prénom], [Conseiller] de [Marque]. Suite à notre appel, je reviens vers vous au sujet de votre demande de [mois du dossier] sur [plateforme]. Votre projet solaire pour votre maison à {ville} est-il toujours d'actualité ? Si oui, je reprends votre dossier là où on l'a laissé. Répondez STOP et je n'insiste plus.

### reactivation_k6_p1 — K6 palier 1, après appel (Meta jamais joint)
FR : Bonjour {civilite} [Prénom], [Conseiller] de [Marque]. Je viens d'essayer de vous joindre au sujet de votre demande de [mois du dossier] sur [plateforme]. Êtes-vous toujours à la recherche d'une solution solaire pour votre maison à {ville} ? Si oui, une photo de votre dernière facture, et je vous envoie l'estimation. Répondez STOP et je n'insiste plus.

### reactivation_k6_p2 — K6 palier 2, depuis la demande d'origine (interrupteur `REACTIVATION_K6_PALIER2`)
FR : Bonjour {civilite} [Prénom], [Conseiller] de [Marque]. Je reviens vers vous suite à votre demande de [mois du dossier] sur [plateforme]. Êtes-vous toujours à la recherche d'une solution solaire pour votre maison à {ville} ? Si oui, une photo de votre dernière facture, et je vous envoie l'estimation. Répondez STOP et je n'insiste plus.

### relance_pieces — étape « Relancer le client pour ses pièces » (lead professionnel joint, aucune facture reçue)
16/11/2026 (décision fondateur) — l'étape du moteur `pieces_recues` (CADV29, D-CADV-10) porte désormais son message : composé de phrases déjà validées de `valeur_j1` (B2B) ; darija non relue par un locuteur natif. Retirées de `valeur_j1` : « je n'ai pas réussi à vous joindre » (le client est joint) et la question d'appel de cinq minutes. Texte pro seulement (l'étape n'existe que pour un lead commercial/industriel).
FR : Bonjour {civilite} [Prénom], [Conseiller] de [Marque]. Je prépare l'étude solaire de [société]. Pour que l'estimation soit juste, j'ai besoin de vos factures d'électricité des 12 derniers mois (ou de vos relevés de consommation) et de l'adresse du site : je vous prépare ensuite l'étude, avec l'économie estimée. Répondez STOP et je n'insiste plus.
DARIJA : السلام عليكم {civilite} [الاسم]، [المستشار] من [Marque]. كنوجد الدراسة ديال الطاقة الشمسية ديال [société]. باش يكون التقدير مضبوط، خاصني الفواتير ديال الكهرباء ديال 12 الشهر اللخرين (ولا الكشوفات ديال الاستهلاك ديالكم) والعنوان ديال الموقع: من بعد نوجد ليكم الدراسة، مع الاقتصاد المقدر. جاوبو STOP وما نلحوش عليكم.

## Corrections de textes du 17/11/2026 (approuvées par le fondateur)

Textes COMPOSÉS de phrases déjà validées (aucun mot nouveau, aucun chiffre). Salutation standard : « Bonjour {civilite} [Prénom], [Conseiller] de [Marque]. » (darija : celle de `je_classe_j7`). Les clés d'APPEL ne portent pas la ligne STOP (un script se dit à voix haute) ; `message_creneau`, écrit, la porte. Entrées modifiées plus haut : `je_classe_j7`, `repondeur`, `appel_relance`, `j6_garanties`, `j13_dernier` (une ligne datée chacune).

Darija à formuler par un locuteur natif : `repondeur` (nouvelle phrase FR), `appel_rappel_convenu`, `appel_planifier_visite`.

### appel_ouverture_reference — script d'appel d'ouverture, lead venu par recommandation (canal « Référence »)
17/11/2026 — approuvé par le fondateur : l'appel d'ouverture suit l'origine du lead comme `identite_reference` ; seule la phrase d'origine change (copiée de `identite_reference`), la mention légale de `appel_ouverture` (CAD109) reste dans sa propre phrase : sans prescripteur, la phrase d'origine est omise (MRY13) et la mention part quand même.
FR : Bonjour {civilite} [Prénom], [Conseiller] de [Marque] — c'est un appel commercial. [prescripteur] nous a parlé de vous pour le solaire. Vous pouvez me demander à tout moment d'où viennent vos coordonnées. Je vous dérange deux minutes ?
DARIJA : السلام عليكم {civilite} [الاسم]، [المستشار] من [Marque] — هادا اتصال تجاري. [prescripteur] هضر لينا عليكم بخصوص الطاقة الشمسية. تقدرو تسولوني فأي وقت منين جاو المعلومات ديالكم. نقدر ناخد منكم جوج دقايق؟

### appel_ouverture_telephone — script d'appel d'ouverture, lead venu par téléphone ou en boutique (canaux « Téléphone », « Visite/Walk-in »)
17/11/2026 — approuvé par le fondateur : phrase d'origine copiée de `identite_telephone`.
FR : Bonjour {civilite} [Prénom], [Conseiller] de [Marque] — c'est un appel commercial. Suite à notre échange au sujet du solaire. Vous pouvez me demander à tout moment d'où viennent vos coordonnées. Je vous dérange deux minutes ?
DARIJA : السلام عليكم {civilite} [الاسم]، [المستشار] من [Marque] — هادا اتصال تجاري. بعد الهضرة ديالنا على الطاقة الشمسية. تقدرو تسولوني فأي وقت منين جاو المعلومات ديالكم. نقدر ناخد منكم جوج دقايق؟

### appel_ouverture_whatsapp_entrant — script d'appel d'ouverture, lead né d'un message entrant (canal « WhatsApp/CTWA »)
17/11/2026 — approuvé par le fondateur : phrase d'origine copiée de `identite_whatsapp_entrant`.
FR : Bonjour {civilite} [Prénom], [Conseiller] de [Marque] — c'est un appel commercial. Merci pour votre message au sujet du solaire. Vous pouvez me demander à tout moment d'où viennent vos coordonnées. Je vous dérange deux minutes ?
DARIJA : السلام عليكم {civilite} [الاسم]، [المستشار] من [Marque] — هادا اتصال تجاري. شكرا على الرسالة ديالكم بخصوص الطاقة الشمسية. تقدرو تسولوني فأي وقت منين جاو المعلومات ديالكم. نقدر ناخد منكم جوج دقايق؟

### appel_ouverture_ancien_dossier — script d'appel d'ouverture, fiche ouverte un mois antérieur, reprise aujourd'hui
17/11/2026 — approuvé par le fondateur : phrase d'origine copiée de `identite_ancien_dossier` (sans mois du dossier, elle est omise).
FR : Bonjour {civilite} [Prénom], [Conseiller] de [Marque] — c'est un appel commercial. Vous nous aviez consultés en [mois du dossier] au sujet du solaire. Vous pouvez me demander à tout moment d'où viennent vos coordonnées. Je vous dérange deux minutes ?
DARIJA : السلام عليكم {civilite} [الاسم]، [المستشار] من [Marque] — هادا اتصال تجاري. كنتو سولتونا ف [mois du dossier] على الطاقة الشمسية. تقدرو تسولوني فأي وقت منين جاو المعلومات ديالكم. نقدر ناخد منكم جوج دقايق؟

### appel_ouverture_deuxieme_affaire — script d'appel d'ouverture, client déjà signé qui revient (cadence `deuxieme_affaire`, étape 2)
17/11/2026 — approuvé par le fondateur : phrase d'origine copiée de `deuxieme_affaire` ; posé comme gabarit par défaut de l'étape 2 de sa cadence.
FR : Bonjour {civilite} [Prénom], [Conseiller] de [Marque] — c'est un appel commercial. Nous avons déjà travaillé ensemble sur votre première installation. Vous pouvez me demander à tout moment d'où viennent vos coordonnées. Je vous dérange deux minutes ?
DARIJA : السلام عليكم {civilite} [الاسم]، [المستشار] من [Marque] — هادا اتصال تجاري. خدمنا مع بعضياتنا ف التجهيزة الأولى ديالكم. تقدرو تسولوني فأي وقت منين جاو المعلومات ديالكم. نقدر ناخد منكم جوج دقايق؟

### appel_validite — J28, script de l'« Appel de validité » (après devis)
17/11/2026 — approuvé par le fondateur : le J28 réutilisait le script du J14 ; les deux premières phrases viennent de `j9_validite`, la dernière de `appel_suivi_j11`. Sans date de validité connue, la phrase qui la porte est omise (MRY13).
FR : Bonjour {civilite} [Prénom], [Conseiller] de [Marque]. Votre proposition est valable jusqu'au [date]. Après, je dois revalider les prix et la disponibilité du matériel : ce n'est pas pour vous presser, c'est pour ne pas vous annoncer un prix faux. Où en est votre réflexion ?
DARIJA : السلام عليكم {civilite} [الاسم]، [المستشار] من [Marque]. العرض ديالكم صالح حتى [date]. من بعد، خاصني نعاود نتأكد من الأثمنة وتوفر المعدات: ماشي باش نضغط عليكم، باش ما نعطيكمش ثمن غير صحيح. فين وصلتو ف التفكير؟

### appel_dernier_suivi — J90, script du « Dernier appel » (après devis)
17/11/2026 — approuvé par le fondateur : la première phrase vient de `j13_dernier`, « je vous envoie l'estimation à jour » de `reveil_a2` ; variantes de segment : le mot de la variante `reveil_a2`/`reveil_a1` du segment.
FR : Bonjour {civilite} [Prénom], [Conseiller] de [Marque]. Je ne veux pas insister : dites-moi si le projet est toujours d'actualité, et si non, je vous laisse tranquille. Si le projet reprend, je vous envoie l'estimation à jour.
DARIJA : السلام عليكم {civilite} [الاسم]، [المستشار] من [Marque]. ما بغيتش نلح عليكم: قولوا ليا واش المشروع مازال كيهمكم، وإلا لا، نخليكم ف حالكم. إلا رجع المشروع كيهمكم، غادي نصيفط ليكم التقدير الجديد.
POMPAGE : Bonjour {civilite} [Prénom], [Conseiller] de [Marque]. Je ne veux pas insister : dites-moi si le projet est toujours d'actualité, et si non, je vous laisse tranquille. Si le projet reprend, je vous envoie le chiffrage à jour.
B2B : Bonjour {civilite} [Prénom], [Conseiller] de [Marque]. Je ne veux pas insister : dites-moi si le projet est toujours d'actualité, et si non, je vous laisse tranquille. Si le projet reprend, je vous envoie l'étude à jour.

### appel_reveil_devis — J30, script de l'appel de réveil, dormant avec devis (le réveil J30 est un appel)
17/11/2026 — approuvé par le fondateur : le réveil J30 lisait le WhatsApp `reveil_a1` (« je vous l'envoie ici… Répondez STOP »). Phrases de `reveil_a1` (et de sa variante de segment), « — c'est un appel commercial » de `appel_ouverture`, question de `reveil_b`. Un J30 passé en WhatsApp garde `reveil_a1`.
FR : Bonjour {civilite} [Prénom], c'est [Conseiller] de [Marque] — c'est un appel commercial. Vous aviez reçu un devis solaire chez nous. On peut maintenant vous montrer vos panneaux posés sur votre toit, en 3D, avec l'estimation à jour de vos économies — c'est gratuit, sans engagement. Votre projet est-il toujours d'actualité ?
DARIJA : السلام عليكم {civilite} [الاسم]، أنا [المستشار] من [Marque] — هادا اتصال تجاري. كنتو توصلتو بعرض للطاقة الشمسية عندنا. دابا نقدرو نوريوكم الألواح فوق السطح ديالكم بالضبط، ب 3D، مع تقدير محين ديال التوفير ديالكم — بلاش، بلا ما تلتزمو بوالو. واش المشروع ديالكم مازال كيهمكم؟
POMPAGE : Bonjour {civilite} [Prénom], c'est [Conseiller] de [Marque] — c'est un appel commercial. Vous aviez reçu un devis de pompage solaire chez nous. Si le projet revient d'actualité, je vous refais le chiffrage à jour — c'est gratuit, sans engagement. Votre projet est-il toujours d'actualité ?
POMPAGE DARIJA : السلام عليكم {civilite} [الاسم]، أنا [المستشار] من [Marque] — هادا اتصال تجاري. كنتو توصلتو بعرض ديال الضخ بالطاقة الشمسية عندنا. إلا رجع المشروع كيهمكم، نعاود ليكم الحساب ديال الثمن محين — بلاش، بلا ما تلتزمو بوالو. واش المشروع ديالكم مازال كيهمكم؟
B2B : Bonjour {civilite} [Prénom], c'est [Conseiller] de [Marque] — c'est un appel commercial. Vous aviez reçu une étude solaire chez nous. Si le projet revient d'actualité, je vous refais l'étude à jour — c'est gratuit, sans engagement. Votre projet est-il toujours d'actualité ?
B2B DARIJA : السلام عليكم {civilite} [الاسم]، أنا [المستشار] من [Marque] — هادا اتصال تجاري. كنتو توصلتو بدراسة ديال الطاقة الشمسية عندنا. إلا رجع المشروع كيهمكم، نعاود ليكم الدراسة محينة — بلاش، بلا ما تلتزمو بوالو. واش المشروع ديالكم مازال كيهمكم؟

### appel_reveil_sans_devis — J30, script de l'appel de réveil, lead jamais chiffré
17/11/2026 — approuvé par le fondateur : phrase de `reveil_a2`, mention d'appel commercial, question de `reveil_b`. Un J30 passé en WhatsApp garde `reveil_a2`.
FR : Bonjour {civilite} [Prénom], [Conseiller] de [Marque] — c'est un appel commercial. Il y a un mois, vous vous renseigniez sur le solaire. Votre projet est-il toujours d'actualité ?
DARIJA : السلام عليكم {civilite} [الاسم]، [المستشار] من [Marque] — هادا اتصال تجاري. هادي شهر كنتو كتسولو على الطاقة الشمسية. واش المشروع ديالكم مازال كيهمكم؟
POMPAGE : Bonjour {civilite} [Prénom], [Conseiller] de [Marque] — c'est un appel commercial. Il y a un mois, vous vous renseigniez sur le pompage solaire. Votre projet est-il toujours d'actualité ?
POMPAGE DARIJA : السلام عليكم {civilite} [الاسم]، [المستشار] من [Marque] — هادا اتصال تجاري. هادي شهر كنتو كتسولو على الضخ بالطاقة الشمسية. واش المشروع ديالكم مازال كيهمكم؟

### message_creneau — étape « Message — proposer un créneau pour l'appel » (WhatsApp, après l'appel)
17/11/2026 — approuvé par le fondateur : l'étape n'avait aucun texte ; les deux phrases viennent de `valeur_j1`. Ligne STOP posée par le mécanisme commun.
FR : Bonjour {civilite} [Prénom], [Conseiller] de [Marque]. Je n'ai pas réussi à vous joindre. Quel moment vous arrange pour un appel de cinq minutes ? Répondez STOP et je n'insiste plus.
DARIJA : السلام عليكم {civilite} [الاسم]، [المستشار] من [Marque]. حاولت نعيط ليكم ولكن ما لقيتكمش. شمن وقت يناسبكم باش نعيط ليكم خمس دقايق؟ جاوبو STOP وما نلحوش عليكم.

### appel_rappel_convenu — étape « Rappeler le client — rappel convenu » (appel)
17/11/2026 — approuvé par le fondateur : l'étape n'avait aucun texte. FR seulement : la darija est à formuler par un locuteur natif, le repli français sert d'ici là.
FR : Bonjour {civilite} [Prénom], [Conseiller] de [Marque]. Je vous rappelle comme convenu — vous avez deux minutes maintenant ?

### appel_planifier_visite — étape « Planifier la visite technique convenue » (appel)
17/11/2026 — approuvé par le fondateur : l'étape n'avait aucun texte. FR seulement : la darija est à formuler par un locuteur natif, le repli français sert d'ici là.
FR : Bonjour {civilite} [Prénom], [Conseiller] de [Marque]. Je vous appelle pour fixer la date de la visite technique.
## Dossiers institutionnels, par segment (CAD125, 21/09/2026)

Ces deux textes ne sont PAS des barreaux de cadence : ils sont posés comme TÂCHE d'un playbook conditionné sur
`type_installation` (industriel/commercial d'un côté, agricole de l'autre). `Lead.regularisation_8221` était capté et
lu par le scoring, mais aucune des clés de relance ne parlait d'un dossier institutionnel — alors que le résidentiel a
son équivalent avec `j6_garanties`.

**Garde-fou « zéro chiffre inventé », absolu ici :** aucun montant, aucun plafond, aucune fenêtre de dépôt, aucun
nombre de régimes. Le plafond FDA et la fenêtre de dépôt cités au round 2 de l'audit sont INTROUVABLES sur leur source
et ne doivent jamais réapparaître ; « trois régimes » 82-21 n'est pas sourcé non plus. On pose LA question ; les
chiffres viennent du client et de son dossier, jamais du gabarit.

### dossier_8221 — industriel/commercial (site MT, régularisation ou revente) : raccordement et autorisations du site
CIQ517 (D-CIQ-6) — ouvert SEULEMENT à un site MT, un lead en régularisation ou un client qui veut revendre ; jamais « loi », jamais « 82-21 », aucun chiffre ni délai (Q9/CAD163). ✎ Texte à valider par le fondateur ; darija à relire par un locuteur natif (CADM1).
FR : Bonjour {civilite} [Prénom], [Conseiller] de [Marque]. Une question sur votre projet : où en êtes-vous côté raccordement et autorisations du site ? Selon l'étape où vous en êtes, on adapte l'étude et le calendrier de raccordement — et si rien n'est encore lancé, je vous explique les étapes. Répondez STOP et je n'insiste plus.
DARIJA : السلام عليكم {civilite} [الاسم]، [المستشار] من [Marque]. عندي سؤال على المشروع ديالكم: فين وصلتو من جهة الربط والتراخيص ديال الموقع؟ حسب المرحلة اللي وصلتو ليها، كنلائمو الدراسة والروزنامة ديال الربط — وإلا مازال ما تلانسا والو، كنشرح ليكم المراحل. جاوبو STOP وما نلحوش عليكم.

### dossier_fda — agricole : le dossier de subvention
AGR510 (02/10/2026) — D-AGR-6, Guide FDA 2024 p.22-23 : l'accord se demande AVANT les travaux ; aucun montant, taux ni délai. ✎ Texte à valider par le fondateur.
FR : Bonjour {civilite} [Prénom], [Conseiller] de [Marque]. Une question sur votre projet de pompage : avez-vous déposé un dossier de subvention agricole (FDA), ou comptez-vous le faire ? Si vous visez cette aide, l'accord doit être obtenu avant les travaux. Cela change le calendrier et les pièces à préparer — dites-moi où vous en êtes et je cale l'étude dessus. Répondez STOP et je n'insiste plus.
DARIJA : السلام عليكم {civilite} [الاسم]، [المستشار] من [Marque]. عندي سؤال على المشروع ديال الضخ ديالكم: واش دخّلتو ملف الدعم الفلاحي (FDA)، ولا ناويين تدخّلوه؟ إلا كنتو باغيين هاد الدعم، خاص الموافقة تكون قبل الأشغال. هادشي كيبدل الروزنامة والوثائق اللي خاصكم توجدو — قولوا ليا فين وصلتو ونوجد الدراسة على هاد الأساس. جاوبو STOP وما نلحوش عليكم.

## Après la signature (Guide v2.1, chapitre 13)

### avis_google — à tous les clients, de la même façon, sans contrepartie
FR : Bonjour {civilite} [Prénom], j'espère que l'installation vous donne satisfaction. Si vous avez deux minutes, un avis sur Google nous aide énormément, c'est ce que regardent les futurs clients : [lien de la fiche TAQINOR]. Merci beaucoup !
DARIJA : السلام عليكم {civilite} [الاسم]، كنتمنى تكونو راضيين على التجهيزة. إلا عندكم جوج دقايق، رأي على Google كيعاوننا بزاف، هادشي اللي كيشوفوه الزبناء الجداد: [lien de la fiche TAQINOR]. شكرا بزاف!

### parrainage
FR : Si quelqu'un autour de vous, un voisin, un frère, un collègue, réfléchit au solaire, vous pouvez lui envoyer votre lien de parrainage ; il aura la même étude gratuite, et on convient ensemble d'une récompense pour vous.
DARIJA : إلا كان شي واحد حداكم، جار، خو، ولا زميل، كيفكر ف الطاقة الشمسية، تقدرو تصيفطو ليه الرابط ديال الرعاية ديالكم؛ غادي يكون عندو نفس الدراسة بلاش، ونتافقو مع بعضياتنا على مكافأة ليكم.
B2B : Si une autre entreprise de votre entourage, ou un autre site de votre groupe, réfléchit au solaire, vous pouvez lui envoyer votre lien de parrainage ; elle aura la même étude gratuite.
B2B DARIJA : إلا كانت شي شركة أخرى قريبة منكم، ولا شي موقع آخر ديال المجموعة ديالكم، كتفكر ف الطاقة الشمسية، تقدرو تصيفطو ليها الرابط ديال الرعاية ديالكم؛ غادي تكون عندها نفس الدراسة بلاش.

### resume_associe — le résumé transmis à l'associé, avec l'accord du client (AGR534, 05/10/2026)
Geste MANUEL (CAD144 : aucun automatisme vers le contact secondaire) : bouton « Envoyer le résumé à un associé »
(`POST leads/<id>/resume-associe/`), seulement si l'accord du client est coché et que le numéro de l'associé est valide ;
le lien est celui de la proposition déjà envoyée. ✎ Texte à valider par le fondateur ; darija à relire par un locuteur natif.
FR : Bonjour, je vous transmets, avec l'accord de notre client, le résumé de la proposition solaire préparée par [Marque] : [lien de votre proposition]. Vous pouvez la consulter et me poser vos questions ici. — [Conseiller]
DARIJA : السلام عليكم، كنصيفط ليكم، بموافقة الزبون ديالنا، الملخص ديال العرض ديال الطاقة الشمسية اللي وجدات [Marque]: [lien de votre proposition]. تقدرو تشوفوه وتسولوني على أي حاجة هنا. — [المستشار]
B2B : Bonjour, je vous transmets, avec l'accord de notre client, le résumé de la proposition solaire préparée par [Marque], pour votre direction ou votre comité : [lien de votre proposition]. Elle concerne le projet de [société]. Vous pouvez la consulter et me poser vos questions ici. — [Conseiller]

### attente_accord_accuse — l'accusé « en attente d'un accord » (CIQ503, 05/10/2026)
Texte de RÉPONSE (proposé par la touche, comme `stop_contact` / `rappel_plus_tard`) quand le client dit que la
décision attend un accord — « le comité se réunit le 20 ». Neutre de segment. Les crochets se complètent à la main
(CAD69) : ni chiffre, ni liste de pièces, ni promesse d'accord, ni « crédit-bail ». ✎ Texte à valider par Reda ;
darija à relire par un locuteur natif.
FR : Très bien, c'est noté : la décision passe par [qui doit donner son accord]. Je vous rappelle le [jour] comme convenu. D'ici là, si [qui doit donner son accord] a besoin de la proposition ou de sa page résumé, dites-le-moi et je vous les envoie.
DARIJA : واخا، تقيدات: القرار كيدوز عند [شكون خاصو يعطي الموافقة]. غادي نعيط ليكم [النهار] كيف ما اتفقنا. وحتى لذاك الوقت، إلا [شكون خاصو يعطي الموافقة] احتاج العرض ولا ورقة الملخص ديالو، قولوها ليا ونصيفطهم ليكم.

## Les documents : ce qui ouvre une touche, et ce qui n'en ouvre pas (CAD61, 21/09/2026)

**Le client envoie quelque chose** (photo de facture, pièce d'identité, relevé) → geste **« pièce reçue »** :
il attache le document, clôt la touche ouverte et pose « préparer le devis ». C'est LE seul geste pour ce cas, il
n'est jamais dupliqué ailleurs. Garde-fou : **aucune cadence ne s'arrête sur un message entrant** — un simple
« merci » ne doit pas tuer une cadence ; c'est le geste humain qui décide.

**TAQINOR envoie une facture hors cadence** → **aucune relance**. La facture part APRÈS la signature, donc hors du
protocole de suivi : elle se contente d'une ligne dans l'historique du lead (« Facture … émise — hors protocole de
suivi »). Aucune touche n'est ouverte, close ni déplacée, et l'étape du lead ne bouge pas (la trace est SYSTÈME, pas
un contact manuel). Si un jour il faut relancer un impayé, c'est le recouvrement qui s'en charge, pas la cadence
commerciale.

## La visite technique, étape du suivi (ordre fondateur 15/09/2026)

La visite technique n'est pas un préalable à l'étude : elle se place APRÈS l'envoi du devis, comme outil de closing,
pendant que le client est chaud. Deux textes seulement — la PROPOSER, puis la CONFIRMER la veille. Le retour du
terrain, lui, n'est pas un message client : il redescend dans l'historique du lead et déclenche le rappel du
responsable sous 24-48 h.

AMENDEMENT FONDATEUR du 24/09/2026 — « après l'appel il n'y a plus rien à faire, sauf organiser la visite, et même
après ça rien ne se passe » : la chaîne ne s'interrompt plus.
1. « Visite acceptée » vaut sur TOUT appel — prise de contact, réveil, étape « Préparer et envoyer le devis » — et
   plus seulement sur le suivi de proposition : la cadence contact/réveil s'arrête comme sur « client joint », et
   la seule suite est de CALER la date (le jour même). L'avertissement CAD123 « visite sans devis » reste dit, sans
   bloquer ; l'ordre « devis d'abord » du 15/09 reste le chemin par défaut, plus une interdiction.
2. Une visite planifiée SANS devis envoyé met le devis en attente de la visite : l'étape « Préparer et envoyer le
   devis » est annulée à la planification, et le RETOUR TERRAIN la re-pose (J+1, ou au moment convenu par le
   terrain) à la place du débrief « rappeler le client » — la vraie suite d'une visite sans devis est le devis, et
   son envoi démarre seul le suivi de proposition (chapitre 7). Avec un devis déjà envoyé, rien ne change : débrief
   et reprise du plan (CAD28).
3. Une étape de visite restée sans réponse (débrief, confirmation) ne parque JAMAIS le lead au Froid : c'est le
   filet qui reprend (« Rappeler — dernier essai avant de chiffrer » le lendemain, puis « Préparer et envoyer le
   devis »), ou le plan après-devis qui continue s'il est pendant. Aucun texte client nouveau : ces étapes sont des
   appels, leurs scripts existants suffisent.
4. PARAMÉTRAGE (25/09/2026, « cette cadence doit être dans Paramètres, pour qu'une autre société ou nous puissions
   tout y changer ») : ces deux chaînes vivent désormais dans Paramètres → CRM comme les cadences du protocole —
   « Après l'appel (avant devis) » (`apres_contact` : préparer le devis, appeler s'il a répondu, message créneau,
   dernier essai, rappel convenu, décider la suite) et « Visite technique » (`visite` : planifier, confirmer la
   veille, débrief, devis modifié). Chaque barreau porte une CLÉ stable que le moteur lit à la place du libellé :
   une société peut renommer, décaler, changer le canal ou l'heure ; un barreau pilier supprimé ou désactivé
   retombe sur le défaut de la plateforme, un palier désactivé est sauté. Les textes clients (`visite_confirmation`)
   restent ceux validés ici.

### visite_proposition — après l'envoi du devis, WhatsApp
FR : Pour verrouiller votre proposition, on peut passer chez vous pour la vérification technique gratuite : le technicien confirme l'orientation du toit, la charpente et le tableau électrique, et répond à toutes vos questions sur place. Ça ne vous engage à rien. Dites-moi le jour qui vous arrange cette semaine et je bloque le créneau. Répondez STOP et je n'insiste plus. — [Conseiller]
DARIJA : باش نثبتو ليكم العرض، نقدرو نجيو عندكم لزيارة تقنية بلا فلوس: التقني كيتأكد من الاتجاه ديال السطح، من الهيكل ومن الطابلو ديال الضو، وكيجاوب على كل الأسئلة ديالكم فعين المكان. ما كتلزمكم بوالو. قولوا ليا شمن نهار يناسبكم هاد السيمانة ونحجز ليكم الوقت. جاوبو STOP وما نلحوش عليكم. — [المستشار]
POMPAGE : Pour verrouiller votre proposition, on peut passer sur place pour la vérification technique gratuite : le technicien vient mesurer le niveau et le débit de l'eau, confirme l'emplacement des panneaux, les caractéristiques du forage et le coffret électrique, et répond à toutes vos questions sur place. Ça ne vous engage à rien. Dites-moi le jour qui vous arrange cette semaine et je bloque le créneau. Répondez STOP et je n'insiste plus. — [Conseiller]
POMPAGE DARIJA : باش نثبتو ليكم العرض، نقدرو نجيو للبلاصة لزيارة تقنية بلا فلوس: التقني كيجي يقيس المستوى ديال الما والصبيب ديالو، كيتأكد من البلاصة ديال الألواح، من الخصائص ديال البير ومن الكوفري ديال الضو، وكيجاوب على كل الأسئلة ديالكم فعين المكان. ما كتلزمكم بوالو. قولوا ليا شمن نهار يناسبكم هاد السيمانة ونحجز ليكم الوقت. جاوبو STOP وما نلحوش عليكم. — [المستشار]
B2B : Pour verrouiller votre proposition, on peut passer sur votre site pour la vérification technique gratuite : le technicien confirme l'orientation et la structure des bâtiments ainsi que le tableau électrique, et répond à toutes les questions de votre équipe sur place. Ça ne vous engage à rien. Dites-moi le jour qui vous arrange cette semaine et je bloque le créneau. Répondez STOP et je n'insiste plus. — [Conseiller]
B2B DARIJA : باش نثبتو ليكم العرض، نقدرو نجيو للموقع ديالكم لزيارة تقنية بلا فلوس: التقني كيتأكد من الاتجاه والهيكل ديال البنايات ومن التابلو ديال الضو، وكيجاوب على كل الأسئلة ديال الفريق ديالكم فعين المكان. ما كتلزمكم بوالو. قولوا ليا شمن نهار يناسبكم هاد السيمانة ونحجز ليكم الوقت. جاوبو STOP وما نلحوش عليكم. — [المستشار]

### visite_confirmation — la veille de la visite, WhatsApp
FR : Bonjour, on confirme la visite technique prévue [date de la visite] chez vous. Le technicien vérifie le toit, la charpente et le tableau électrique — prévoyez l'accès au compteur. Votre présence est importante : c'est l'occasion de répondre à toutes vos questions sur place. En cas d'empêchement, répondez-moi ici et on recale le passage. Répondez STOP et je n'insiste plus. — [Conseiller]
DARIJA : السلام عليكم، كنأكدو ليكم الزيارة التقنية المبرمجة [تاريخ الزيارة] عندكم. التقني غادي يشوف السطح، الهيكل والطابلو ديال الضو — وجدو ليه الوصول للكونتور. الحضور ديالكم مهم: هي الفرصة باش نجاوبو على جميع الأسئلة ديالكم فعين المكان. إلا طرا ليكم شي مانع، جاوبوني هنا ونعاودو نبرمجو الزيارة. جاوبو STOP وما نلحوش عليكم. — [المستشار]
POMPAGE : Bonjour, on confirme la visite technique prévue [date de la visite] sur votre exploitation. Le technicien vérifie l'emplacement des panneaux, le forage et le coffret électrique. Pour qu'un seul passage suffise, merci de prévoir : l'accès au puits ou au forage ; la plaque de votre pompe actuelle, bien visible ; vos derniers reçus ou bouteilles de butane ou de gasoil ; l'autorisation de l'Agence du bassin hydraulique (ABH) et le compteur d'eau, s'ils existent. Votre présence est importante : c'est l'occasion de répondre à toutes vos questions sur place. En cas d'empêchement, répondez-moi ici et on recale le passage. Répondez STOP et je n'insiste plus. — [Conseiller]
POMPAGE DARIJA : السلام عليكم، كنأكدو ليكم الزيارة التقنية المبرمجة [تاريخ الزيارة] ف الفيرمة ديالكم. التقني غادي يشوف البلاصة ديال الألواح، البير والكوفري ديال الضو — وجدو ليه الوصول لنقطة الما. الحضور ديالكم مهم: هي الفرصة باش نجاوبو على جميع الأسئلة ديالكم فعين المكان. إلا طرا ليكم شي مانع، جاوبوني هنا ونعاودو نبرمجو الزيارة. جاوبو STOP وما نلحوش عليكم. — [المستشار]
B2B : Bonjour, on confirme la visite technique prévue [date de la visite] sur votre site. Le technicien vérifie la structure des bâtiments et le tableau électrique — prévoyez l'accès au local technique. La présence d'un responsable est importante : c'est l'occasion de répondre à toutes les questions sur place. En cas d'empêchement, répondez-moi ici et on recale le passage. Répondez STOP et je n'insiste plus. — [Conseiller]
B2B DARIJA : السلام عليكم، كنأكدو ليكم الزيارة التقنية المبرمجة [تاريخ الزيارة] ف الموقع ديالكم. التقني غادي يشوف الهيكل ديال البنايات والتابلو ديال الضو — وجدو ليه الوصول للمحل التقني. الحضور ديال شي مسؤول مهم: هي الفرصة باش نجاوبو على جميع الأسئلة فعين المكان. إلا طرا ليكم شي مانع، جاوبوني هنا ونعاودو نبرمجو الزيارة. جاوبو STOP وما نلحوش عليكم. — [المستشار]

Ordre fondateur du 15/09/2026 : la visite ne se fait qu'avec le VRAI client présent — jamais le gardien ni la bonne. La
phrase « Votre présence est importante » le demande sans être blessante, en donnant la RAISON (répondre à ses questions
sur place), qui est aussi la vraie valeur du passage.

Les deux variantes darija ci-dessus sont À FAIRE RELIRE par un locuteur natif : elles suivent le FR validé phrase par
phrase (aucune promesse ajoutée, aucun chiffre) mais n'ont pas reçu la revue native du 04/09/2026.

### visite_releve_point_eau — agricole, AVANT le devis, WhatsApp (AGR414, 03/10/2026)
Le devis de pompage exige le niveau et le débit de l'eau, que l'exploitant connaît rarement (D-AGR-4) : on propose
d'abord la visite gratuite de relevé du point d'eau, avec une liste de préparation FIXE de quatre éléments (une visite
mal préparée coûte un deuxième déplacement). Ni prix, ni promesse d'aide, aucun chiffre. ✎ Texte à valider par le
fondateur ; darija écrite maintenant (D-AGR-11), relecture native Reda à faire, sans bloquer l'envoi.
FR : Bonjour {civilite} [Prénom]. Avant de vous préparer le devis de pompage, notre technicien peut passer gratuitement relever votre point d'eau : le niveau, le débit et l'emplacement des panneaux. Ça ne vous engage à rien. Pour qu'un seul passage suffise, merci de prévoir : l'accès au puits ou au forage ; la plaque de votre pompe actuelle, bien visible ; vos derniers reçus ou bouteilles de butane ou de gasoil ; l'autorisation de l'Agence du bassin hydraulique (ABH) et le compteur d'eau, s'ils existent. Dites-moi le jour qui vous arrange et je bloque le créneau. Répondez STOP et je n'insiste plus. — [Conseiller]
DARIJA : السلام عليكم {civilite} [الاسم]. قبل ما نوجدو ليكم العرض ديال الضخ، التقني ديالنا يقدر يجي بلا فلوس يقيس نقطة الما ديالكم: المستوى ديال الما، الصبيب والبلاصة ديال الألواح. ما كتلزمكم بوالو. باش تكفي زيارة وحدة، وجدو عافاكم: الوصول للبير ولا للساندة؛ البلاكة ديال البومبة اللي عندكم دابا، باينة مزيان؛ آخر الوصولات ولا القراعي ديال البوطا ولا المازوط؛ الرخصة ديال وكالة الحوض المائي (ABH) والكونتور ديال الما، إلا كانو. قولوا ليا شمن نهار يناسبكم ونحجز ليكم الوقت. جاوبو STOP وما نلحوش عليكم. — [المستشار]

### debrief_visite — après le retour du technicien, envoi manuel (CAD151, 23/09/2026)
Le retour du terrain n'est pas un message client (il redescend dans l'historique du lead, voir ci-dessus) mais il
déclenche le rappel du responsable sous 24-48 h — rappel qui n'avait aucun script. Même doctrine que
`annonce_appel_reda`/`offre_reda` (CAD60) : ENVOI MANUEL, aucun barreau de cadence ne le porte, aucun bouton ne
l'envoie. ✎ Texte à valider par le fondateur ; darija pas encore relue par un locuteur natif (CADM1).
FR : Bonjour {civilite} [Prénom], [Conseiller] de [Marque]. Je vous appelle après le passage de notre technicien chez vous : qu'avez-vous pensé de sa visite, et reste-t-il des questions avant qu'on avance ensemble ?
DARIJA : السلام عليكم {civilite} [الاسم]، [المستشار] من [Marque]. كنعيط ليكم من بعد ما جا التقني ديالنا عندكم: شنو رايكم فالزيارة ديالو، وواش بقا عندكم شي سؤال قبل ما نكملو مع بعضياتنا؟
POMPAGE : Bonjour {civilite} [Prénom], [Conseiller] de [Marque]. Je vous appelle après le passage de notre technicien sur votre exploitation : qu'avez-vous pensé de sa visite, et reste-t-il des questions avant qu'on avance ensemble ?
POMPAGE DARIJA : السلام عليكم {civilite} [الاسم]، [المستشار] من [Marque]. كنعيط ليكم من بعد ما جا التقني ديالنا للفيرمة ديالكم: شنو رايكم فالزيارة ديالو، وواش بقا عندكم شي سؤال قبل ما نكملو مع بعضياتنا؟
B2B : Bonjour {civilite} [Prénom], [Conseiller] de [Marque]. Je vous appelle après le passage de notre technicien sur votre site : qu'avez-vous pensé de sa visite, et reste-t-il des questions avant qu'on avance ensemble ?
B2B DARIJA : السلام عليكم {civilite} [الاسم]، [المستشار] من [Marque]. كنعيط ليكم من بعد ما جا التقني ديالنا للموقع ديالكم: شنو رايكم فالزيارة ديالو، وواش بقا عندكم شي سؤال قبل ما نكملو مع بعضياتنا؟

Décision fondateur du 21/09/2026 (CAD170) — VÉHICULE ÉLECTRIQUE, RECHARGE DE NUIT : **aucun texte ne conseille au
client de recharger sa voiture en journée.** C'est le cas majoritaire (fenêtre 21h-6h) et l'effet mesuré sur
l'autoconsommation est nul, même avec une batterie de 10 kWh. La réponse commerciale est le DIMENSIONNEMENT : les
kWh/jour de recharge nocturne s'ajoutent au besoin de stockage, servis par une taille d'offre réellement vendue
(`apps/ventes/etude_horaire.besoin_stockage_avec_recharge_ve`) — jamais une batterie sur mesure, jamais au-delà du
catalogue. Le conseil « décalez la recharge en journée » est ÉCARTÉ : le gain qui le soutenait venait d'une
autoconsommation non bornée, corrigée depuis (CAD165). Toute rédaction future de texte client sur ce sujet parle de la
batterie qui couvre la nuit, jamais d'un changement d'habitude du client.

Décisions fondateur du 21/09/2026 (CAD173) — TROIS RÈGLES DE CONTENU, à tenir dans tout texte futur :
- **Coupures (Q15)** : « tenir pendant les coupures » est un ARGUMENT commercial, rien d'autre. Aucun texte ne promet
  une autonomie, une durée de secours ou un nombre d'heures : aucun dimensionnement de secours n'est calculé, donc
  aucun chiffre de secours n'existe. La réponse du client vit dans l'objectif de projet de sa fiche.
- **Carburant agricole (Q17)** : l'économie de carburant se calcule UNIQUEMENT sur ce que le client déclare (litres ou
  dirhams par mois). **Aucun prix de gasoil de référence n'est écrit nulle part** — ni dans le code, ni dans un texte.
  Sans déclaration du client, la phrase est omise ; jamais un prix de marché supposé.
- **Subventions (Q22)** : on ne promet RIEN. Aucun texte n'annonce un montant, un taux, une éligibilité ni un délai de
  subvention : on renvoie le client aux conditions officielles du programme concerné.

#### objectif_projet — La question « objectif du projet » de la fiche ne propose plus le surplus (CAD163, 23/09/2026)
Décision fondateur du 21/09/2026 (Q9) — on n'aborde JAMAIS la loi 82-21 spontanément — appliquée à la fiche du lead
(`Lead.objectif_projet`, dont le texte d'aide EST la question posée à l'appel) : la question ne propose PLUS
« injecter le surplus », et le libellé du choix ne nomme plus la loi. La valeur `injection_8221` reste inchangée
(données, webhooks, questionnaire) ; elle ne se coche que si le client parle lui-même de revendre son surplus — la
réponse est alors l'objection `objection_loi_8221` du script d'appel guidé (section suivante). ✎ Formulations à
valider par le fondateur. Darija : aucune version (question posée en FR dans la fiche).
QUESTION : Qu'est-ce qui compte le plus pour vous — baisser la facture, tenir pendant les coupures, gagner en autonomie ?
CHOIX : Revendre le surplus (si le client en parle)

## Script d'appel guidé — ce qui ne se dit qu'en RÉPONSE (`appelGuidance.js`, CAD163, 23/09/2026)

Ces textes ne sont PAS des gabarits de message : aucun ne part au client par écrit, aucun ne figure dans un script
d'ouverture. Ils vivent dans `frontend/src/features/crm/relances/appelGuidance.js` (liste `OBJECTIONS`) et s'affichent
à la commerciale PENDANT l'appel, à la demande. Le test `appelGuidance.test.mjs` re-dérive les lignes ci-dessous de ce
fichier : une modification se fait ICI et dans le module, dans le même commit.

#### objection_loi_8221 — Le client parle lui-même de la loi 82-21 (revente du surplus)
Décision fondateur du 21/09/2026 (Q9) : **on n'aborde JAMAIS la loi 82-21 spontanément.** Si, et seulement si, le
client en parle, la réponse tient en une phrase factuelle, dictée mot pour mot par la décision (texte du fondateur :
rien à valider) — **sans aucun tarif, aucun pourcentage, aucun délai.** Note interne (D-CIQ-4, 03/10/2026) : le tarif
de cession et le plafond sont désormais SOURCÉS (décisions et articles cités au dossier), mais ils ne se disent
JAMAIS au téléphone — CAD163 tient. Les trois consignes d'écran qui l'entourent (QUAND,
JAMAIS, ENSUITE) reformulent la décision : ✎ à valider par le fondateur. Darija : aucune version validée (relecture
native CADM1) — aucune traduction n'est fabriquée.
QUAND : Seulement si le client aborde lui-même la loi 82-21 ou la revente du surplus — jamais à l'initiative de la commerciale, jamais dans un script d'ouverture.
RÉPONSE : La loi permet de revendre une part du surplus ; je vous confirme les conditions par écrit.
JAMAIS : Aucun tarif, aucun pourcentage, aucun délai.
ENSUITE : Envoyer la confirmation écrite par un canal traçable ; aucune promesse de rachat tant qu'une décision ANRE datée n'a pas été lue.

#### objection_generateur — Le client dit qu'il a déjà un générateur
Un onduleur solaire raccordé au réseau, SANS batterie, s'arrête pendant une coupure — c'est une protection
anti-îlotage, pas un défaut : il ne peut donc pas remplacer un générateur de secours. La réponse fondatrice
« le solaire travaille tous les jours » est INTENABLE ici : elle laisserait croire que le solaire tient pendant
une coupure, ce qui est faux sans batterie. Aucune durée ni aucun nombre d'heures d'autonomie n'est promis (règle
CAD173 Q15 : aucun dimensionnement de secours n'est calculé). ✎ Texte à valider par le fondateur. Darija : aucune
version validée (relecture native CADM1) — aucune traduction n'est fabriquée.
QUAND : Le client oppose son générateur pour dire qu'il n'a pas besoin du solaire.
RÉPONSE : Sans batterie, l'onduleur solaire s'arrête pendant une coupure, comme le réseau ; ce n'est pas un concurrent de votre générateur, c'est un complément qui réduit votre facture les jours sans coupure. Si vous voulez aussi tenir pendant les coupures, on regarde une offre avec batterie.
JAMAIS : Ne jamais répondre « le solaire travaille tous les jours » à cette objection — faux sans batterie ; aucune durée ni aucun nombre d'heures d'autonomie promis.

#### objection_subventions — Le client demande une subvention ou une aide de l'État
Dérivée mot pour mot de la décision fondateur du 21/09/2026 (CAD173, Q22, déjà citée plus haut dans ce document) :
« on ne promet RIEN […] on renvoie le client aux conditions officielles du programme concerné ». ✎ Consignes
d'écran (QUAND/RÉPONSE/JAMAIS) à valider par le fondateur. Darija : aucune version validée (relecture native CADM1).
QUAND : Le client demande si une subvention ou une aide de l'État existe pour son projet.
RÉPONSE : Je ne vous promets rien sur une subvention ; je vous renvoie aux conditions officielles du programme concerné.
JAMAIS : Aucun montant, aucun taux, aucune éligibilité, aucun délai.

**AGR536 (05/10/2026) — fiche argumentaire interne du POMPAGE.** Cinq objections servies à la famille agricole EN PLUS
des trois ci-dessus (`OBJECTIONS_AGRICOLES`) : les freins documentés du pompage solaire (GIZ/AGIRE 2019, W4-22) — vol,
nuages et nuit, débit du forage, service après-vente, budget. Aucun chiffre au téléphone. ✎ À valider par Reda ;
darija à relire (tâche manuelle) — aucune traduction n'est fabriquée ici.

#### objection_vol — Le client craint le vol des panneaux
QUAND : Le client dit que les panneaux risquent d'être volés au champ.
RÉPONSE : On regarde ensemble, à la visite, l'emplacement des panneaux et leur fixation, pour choisir ce qui convient à votre terrain.
JAMAIS : Ne jamais promettre une protection contre le vol qui n'est pas chiffrée dans la proposition.

#### objection_nuages_nuit — Le client demande ce qui se passe la nuit ou par temps couvert
QUAND : Le client s'inquiète de la nuit ou des nuages.
RÉPONSE : La nuit, la pompe s'arrête : la réserve, c'est votre bassin, pas une batterie. Par temps couvert, la pompe tourne moins vite et le débit baisse.
JAMAIS : Ne jamais promettre le même débit par temps couvert, ni un pompage de nuit.

#### objection_debit_forage — Le client veut plus d'eau que son forage n'en donne
QUAND : Le client demande plus d'eau que son forage ne peut en fournir, ou ne connaît pas le débit de son forage.
RÉPONSE : On ne vous vend pas plus d'eau que votre forage n'en donne : le technicien mesure le niveau et le débit avant tout engagement.
JAMAIS : Ne jamais promettre un volume d'eau avant la mesure du niveau et du débit.

#### objection_sav — Le client s'inquiète du service après-vente
QUAND : Le client demande qui intervient en cas de panne.
RÉPONSE : Les garanties sont écrites équipement par équipement dans la proposition : vous savez exactement ce qui est couvert.
JAMAIS : Ne jamais promettre un délai d'intervention ni une garantie qui n'est pas écrite dans la proposition.

#### objection_budget — Le client annonce un budget
QUAND : Le client fixe un budget avant de parler de son besoin en eau.
RÉPONSE : On dimensionne sur votre besoin en eau, pas sur un budget ; si votre budget ne suffit pas, on vous le dit.
JAMAIS : Ne jamais réduire l'installation pour entrer dans un budget sans dire au client ce qu'il perd en eau.

## Panneau d'appel — consignes d'écran (`PanneauScriptAppel.jsx`, CAD152, 24/09/2026)

Ces lignes ne sont PAS des gabarits de message ni des phrases à lire au client : ce sont les consignes affichées à
la commerciale dans le panneau d'appel guidé, PENDANT l'appel. Elles vivent dans
`frontend/src/features/crm/relances/appelGuidance.js` (constantes du même nom) ; le test
`PanneauScriptAppel.test.jsx` les re-dérive de ce fichier : une modification se fait ICI et dans le module, dans le
même commit. Aucune ne porte un chiffre. `MENTION_D7` reprend la tâche CAD152, complétée de l'inclinaison par CAD157
(décision D7 tranchée : orientation, inclinaison et ombrage ne sont pas câblés au calcul) — CSV6 : cette mention et le bloc « Ce que le chiffre ne compte pas » sont RÉSIDENTIELS, un lead pro ou agricole ne les voit pas ;  `BANDEAU_PROFIL_SUPPOSE`
reprend mot pour mot la décision fondateur du 21/09/2026 (Q5). ✎ Les autres formulations sont à valider par le
fondateur. Darija : aucune version (consignes d'écran, jamais dites au client).
MENTION_D7 : Orientation, inclinaison et ombrage servent au dossier et à la visite, pas au chiffre.
BANDEAU_PROFIL_SUPPOSE : Profil supposé, à confirmer
EXPLICATION_PROFIL_SUPPOSE : La présence en journée n'a pas été posée : l'estimation suppose quelqu'un à la maison en journée. Posez cette question en premier.
CONSIGNE_ISSUE : L'issue se saisit avec les réponses de la touche (« Fait ») : client joint, pas de réponse, répondeur, à rappeler, refus.
ISSUE_EN_AVANCE : Touche à venir : si vous venez d’appeler, saisissez l’issue maintenant — elle est enregistrée à la date d’aujourd’hui (« traitée en avance ») et le reste du suivi garde ses dates.
AUCUNE_QUESTION : Rien à demander sur cet appel : tout ce que le script pose est déjà sur la fiche.
CONSIGNE_CRENEAU : Si le client n'est pas disponible, proposez un rappel dans un de ces créneaux :
RAMADAN_PAS_DE_SOIR : Ramadan : pas d'appel le soir. La journée d'appel s'arrête plus tôt — ne proposez aucun rappel après la fin de la fenêtre.
JOUR_NON_APPELABLE : Aujourd'hui n'est pas un jour d'appel : proposez un rappel un jour ouvré.
NON_COMPTE_TITRE : Ce que le chiffre ne compte pas
NON_COMPTE_FUTURES_CHARGES : Charges futures cochées sur le site (clim, véhicule électrique, pompe) : servent au dossier et à la visite, pas au chiffre.
NON_COMPTE_TRANCHE_ONEE : Tarif / tranche ONEE : sert au dossier, pas au chiffre — l'estimation part du montant de la facture.
NON_COMPTE_PLAQUE : Pas compté dans le chiffre tant que la puissance manque : photo de la plaque pour que ce soit compté.
A_NOTER_FORCE_MOTRICE : À noter dans la note d’appel : le compteur de la pompe est-il en abonnement force motrice ?
A_NOTER_MEILLEUR_MOMENT : À noter dans la note d’appel : le meilleur moment pour le joindre (jour de souk, heures au champ).
A_NOTER_PROCESS : À noter dans la note d’appel : les process critiques, qui ne doivent jamais s’arrêter.
SANS_CHIFFRE_AU_TELEPHONE : Aucun chiffre d'économie au téléphone : le devis le donne.
CONSIGNE_CONTRAT_INCONNU : Le client ne sait pas : proposez-lui d'envoyer une photo de sa facture par WhatsApp.
CONSIGNE_HMT_INCONNUE : Le client ne la connaît pas : notez la profondeur de l'eau et la hauteur jusqu'au bassin dans la note, le technicien la calcule à la visite.
CARBURANT_DECLARE_SEUL : L'économie de carburant se calcule uniquement sur ce que le client déclare (litres ou dirhams par mois) — jamais sur un prix de gasoil supposé.
SEGMENT_PROBABLE_CONSIGNE : confirmez avec le client.
VISITE_POINT_EAU_TITRE : Planifier la visite — relevé du point d’eau
VISITE_POINT_EAU_CONSIGNE : Le niveau d’eau ou le débit du forage reste inconnu : proposez la visite gratuite de relevé du point d’eau avant le devis.
VISITE_PRO_TITRE : Proposer la visite technique avant le devis
VISITE_PRO_CONSIGNE : Des informations du site manquent pour chiffrer juste : proposez la visite technique gratuite avant le devis.

CIQ420 (06/10/2026) — l'appel PRO (industriel et commercial) est réécrit en cinq étapes, dans l'ordre du serveur
(CIQ410, D-CIQ-7) : la facture (en dirhams ou en kWh, selon ce que le client connaît), le raccordement (tension avec
« je ne sais pas », puissance souscrite sur la facture ou le contrat, phase pour un commercial), l'activité et le
rythme (catégorie et ses questions, ou secteur et équipes ; jours en sept boutons, heures, mois de fermeture en douze
boutons), la surface, puis qui décide (jamais « avec le conjoint / la famille » pour une entreprise). Les consignes
« à noter » pro se réduisent aux process critiques (`A_NOTER_PROCESS`) ; douze factures, ICE, groupe électrogène,
PV existant et TVA récupérable partent au questionnaire (bouton « Envoyer le questionnaire »). Délai et mode de
financement restent des questions orales du rappel. En fin d'appel, si le serveur dit que la visite est requise
avant le devis (`devis_auto.visite_avant_devis`), le panneau la propose avec ses motifs. Aucun chiffre d'économie, la
loi 82-21 n'est jamais abordée spontanément. ✎ Formulations à valider par le fondateur.

CSV2 (27/10/2026) — l'étape « facture » du pro sert les DEUX saisies côte à côte, chacune étiquetée de son unité
(dirhams par mois, kWh par mois) : la colonne principale est celle que le client connaît (kWh d'abord pour un
industriel, un site en moyenne tension ou un contrat qui n'est pas en basse tension ; dirhams d'abord pour un commerce
en basse tension), l'autre est visible à côté — « 6 000 kWh » ne se tape plus dans le champ des dirhams. L'étape ne se
ferme que lorsque la consommation COMPTE pour le calcul (kWh ou relevé présents, ou dirhams + tension basse + contrat
basse tension déclaré) : un site découvert en moyenne tension après une facture en dirhams se voit redemander les kWh.
Sous les heures de début et de fin, la consigne « Ouvert 24 h/24 : notez 0 et 24 » (`CONSIGNE_OUVERT_24H`, hors de la
liste ci-dessus : elle porte des chiffres). Décision prise pour le fondateur (à revoir) : l'ordre de D-CIQ-7 est
conservé, seule la saisie de la facture change. ✎ Formulations à valider par le fondateur.

CIQ427 (06/10/2026) — trois questions PRO ajoutées au serveur (`apps/crm/panneau_appel.py`, `QUESTIONS_PRO`), sans
sixième étape. Étape 5 « qui décide », sur une fiche pro que la cadence ne joint que par un FIXE : si le décideur est
vide ou seul, « Sur quel mobile ou WhatsApp puis-je vous joindre directement ? » (colonne `whatsapp`) ; s'il décide
avec la direction ou un tiers, « Qui décide avec vous, et à quel numéro ? » (colonnes `contact_secondaire_nom` et
`contact_secondaire_telephone`, jamais lues par la cadence). Mode de financement, au RAPPEL seulement (jamais à
l'appel 1, jamais dans le questionnaire écrit) : « Vous pensez régler comment : comptant, par un crédit, ou ce n'est
pas encore décidé ? » — la question ne dit jamais « crédit-bail » et ne promet aucun accord. ✎ À valider par Reda.

AGR418 (05/10/2026) — l'appel AGRICOLE est réécrit en cinq étapes, dans l'ordre du serveur (AGR407) : l'énergie
actuelle (puis, selon la réponse, bouteilles par jour et prix payé, litres par mois et prix payé, ou dépense par
mois — prix DÉCLARÉ, Q17), l'eau (source, niveau, débit du forage), le besoin en m³ par jour (sinon la surface
irriguée et la culture, qui ont maintenant leur colonne), les heures de la pompe ACTUELLE et la distance forage →
panneaux, puis l'irrigation (méthode, mois en douze boutons) et l'électricité sur place. Le CV de la pompe se relève
sur la plaque, en visite. Les consignes « à noter » agricoles se réduisent à la force motrice. Un lead SANS segment
qui porte un `segment_suggere` affiche « Segment probable : … (raison) — confirmez avec le client. ». En fin d'appel,
si le niveau ou le débit du forage reste inconnu (`devis_auto.visite_point_eau_avant_devis`), le panneau propose la
visite de relevé du point d'eau et son message `visite_releve_point_eau`. Aucun chiffre d'économie. ✎ Formulations à
valider par le fondateur.

CSV17 (27/10/2026) — l'appel AGRICOLE pose aussi ce que le devis automatique exige : la hauteur manométrique
(étape de l'eau, avec la consigne `CONSIGNE_HMT_INCONNUE` quand le client ne la connaît pas) et l'alimentation de la
pompe (étape irrigation et électricité : « Votre pompe est-elle en 220 V (monophasé) ou en 380 V (triphasé) ? », deux
choix, « je ne sais pas » ne ferme pas la question). ✎ Formulations à valider par le fondateur.

CAD155 (24/09/2026) — `CONSIGNE_CRENEAU`, `RAMADAN_PAS_DE_SOIR` et `JOUR_NON_APPELABLE` n'écrivent AUCUNE heure : la
fenêtre et ses créneaux sont LUS du moteur (`apps/crm/horaires.py::fenetre_du_jour`, servi par le panneau), Ramadan
saisi et pause du vendredi compris — jamais recopiés dans un texte, sinon l'écran divergerait du moteur au premier
réglage. Pendant le Ramadan, la fenêtre est commune à tous les canaux et aucun créneau du soir n'existe (décision
fondateur du 21/09/2026).

CAD157 (24/09/2026) — les mentions `NON_COMPTE_*` DISENT ce que le chiffre ne compte pas, sans ouvrir aucun champ au
calcul (D7 est tranchée). Un équipement déclaré sans sa grandeur reçoit en plus, dans le panneau, une ligne composée
par `mentionEquipementNonCompte` à partir du drapeau SERVI (`compte_dans_etude`) : « [équipement] : pas compté dans
le chiffre (il manque : [champ]) — photo de la plaque pour que ce soit compté. » (la plaque seulement quand c'est une
puissance qui manque). ✎ Formulations à valider par le fondateur.

CAD175 (24/09/2026) — SECONDE LIVRAISON du panneau : agricole (pompage) et industriel/commercial ont leur jeu de
questions, fait UNIQUEMENT de colonnes `crm.Lead` existantes (pompe : puissance, HMT, débit, heures, énergie actuelle,
carburant ; pro : consommation en kWh, puissance souscrite, surface, décideur) — leur texte est le `help_text` du
champ, ou à défaut le libellé de la fiche. Les réponses attendues qui n'ont AUCUNE colonne (force motrice, surface et
culture, tension bt/mt, rythme d'activité et week-end, groupe électrogène, process critiques) sont les consignes
`A_NOTER_*` ci-dessus : elles se notent dans la note de l'appel, jamais dans un champ inventé. Sur ces deux segments,
`SANS_CHIFFRE_AU_TELEPHONE` rappelle qu'aucun chiffre d'économie ne s'annonce au téléphone, le devis le donnant (CSV6 : les deux moteurs serveur existent, l'ancienne consigne « le calcul ne sait pas encore le traiter » est retirée) ;
`CARBURANT_DECLARE_SEUL` reprend la règle CAD173 (Q17). ✎ Formulations à valider par le fondateur. Darija : aucune
version (consignes d'écran).

CAD168 (24/09/2026) — RETIRÉ le jour même par le fondateur, à la revue des questions d'appel : la question « Votre
montant inclut l'abonnement et l'entretien du compteur ? » n'apprenait rien (toute facture porte ces deux lignes
fixes, toujours — aucun client ne les reçoit gratuitement). Le calcul continue de les porter des deux côtés, sans
rien demander au téléphone : leur montant est lu au barème ou au réglage société et l'étude horaire le NOMME à côté
de l'économie (`etude_horaire.part_non_solarisable` : montant + libellé `LIBELLE_PART_NON_SOLARISABLE`, sans
chiffre). Même revue : la question « propriétaire ou locataire » (Q8, `ownership`) et le flux locataire du panneau
(Q19 — coordonnées du propriétaire, sinon Refus motif « Locataire ») sont RETIRÉS du script d'appel : TAQINOR n'a pas
besoin de cette information, un locataire qui veut installer et qui paie est installé. Et chaque question s'affiche
SEULE (le passage entre « … » du `help_text`), ses remarques internes en retrait (`decouperQuestion`,
`appelGuidance.js`) — rien n'est réécrit, le texte servi est seulement découpé.

CAD172 (24/09/2026) — `BANDEAU_PROFIL_SUPPOSE` est aussi le texte que la PROPOSITION reçoit (bloc
`courbes_journalieres`, clés `profil_suppose` + `bandeau_profil`) et que porte l'étude du devis, tant que la présence
en journée n'a pas été posée : c'est le même drapeau (`apps/ventes/courbes_journalieres.py::profil_suppose`) qui fait
remonter la question en tête du panneau d'appel. Il disparaît dès la réponse.

## Sans texte validé (ne PAS seeder — à rédiger par Reda/Meryem avant tout usage)
visite_veille, visite_matin, apres_visite : aucun texte validé n'existe dans le Guide v2.1 ni dans le Protocole v3.
(`visite_proposition` et `visite_confirmation`, eux, ont reçu leur texte validé le 15/09/2026 — section ci-dessus.)
Les versions darija absentes ci-dessus (après devis, réveils A1/A3/B, après signature) retombent sur le FR (`get_corps`).

CAD62 (21/09/2026) — les 11 darija manquantes (les 6 touches après-devis, `reveil_a1/a3/b`, `avis_google`,
`parrainage`) sont traduites ci-dessus : `CLES_RELANCE` a désormais 27/27 clés avec un équivalent darija. Comme
`visite_proposition`/`visite_confirmation`, ces 11 traductions n'ont PAS encore reçu la relecture native du
04/09/2026 (CADM1 — à faire avant tout envoi réel) ; elles suivent le FR validé phrase par phrase (aucune promesse
ajoutée, aucun chiffre, aucune traduction automatique).

## Sur quoi la DENSITÉ du protocole se discute — et sur quoi elle ne se discute pas (CAD89, 21/09/2026)

Cette note existe pour qu'aucun futur audit ne recalibre le nombre de touches sur un chiffre qui n'en est pas un.
Le protocole (5 appels + 3 WhatsApp sur 7 jours, 9 touches après devis de J1 à J90, 2 réveils) n'est PAS dérivé des repères
ci-dessous, et il ne doit pas l'être.

**Le chiffre à ne plus jamais citer : « 80 % des ventes se font après 5 relances ».** Omniprésent dans le secteur,
il remonte à un sondage de **1942** portant sur **moins de 40 personnes**, jamais publié ni relu par des pairs ;
l'organisation censée l'avoir produit **n'a pas pu le retracer** quand on le lui a demandé (enquête conciergr.com,
2024-2025 ; reprise VentureBeat). Il ne mesure rien d'aujourd'hui, rien du Maroc, rien du solaire.

**Le repère le plus sérieux, et sa limite : Velocify, 2013.** Sur ~3,5 millions de leads, 93 % des prospects
convertis avaient été joints au 6ᵉ appel. Son **rapport primaire n'est plus hébergé nulle part** : il ne peut donc
être cité que comme **source SECONDAIRE**, jamais comme une mesure vérifiable (correction du round 2 de l'audit).

**Et le repère qu'on lui confond, qui répond à une AUTRE question : MIT / Oldroyd, 2007.** 15 000 leads, 100 000
appels — l'étude mesure la **VITESSE de rappel** (un contact ~100 fois plus probable entre 5 et 30 minutes), pas le
**NOMBRE de tentatives**. Deux études américaines, deux questions différentes, **aucune preuve marocaine** ni dans
l'une ni dans l'autre.

**Le trou qui compte le plus ici : aucune de ces sources ne porte sur WhatsApp**, alors que WhatsApp porte 5 des
11 touches de la prise de contact. Un rythme calibré sur des séquences d'appels et d'e-mails américains ne dit rien
de ce canal.

**Conséquence pratique.** La densité (« faut-il plus / moins de touches ? »), le samedi et la soirée de Ramadan se
tranchent sur les chiffres MAISON — l'agrégat taux de joint par touche × heure × jour × canal et les signatures par
nombre de touches consommées (CAD87) —, jamais sur les trois repères ci-dessus. Tant que ces mesures n'ont pas assez
de cases peuplées, **on ne change rien** : ni le nombre, ni l'ordre, ni le J+N des touches.

## Signer le bon de commande CHEZ LE CLIENT — ce que la loi 31-08 impose (CAD122, 21/09/2026)

La visite technique se passe au domicile, après le devis, et le bon de commande s'y signe **parfois**. Dans ce cas
précis — et seulement dans ce cas — la vente est un **démarchage à domicile** : la loi 31-08 le définit à
l'**art. 45** comme la proposition d'achat au domicile « même à sa demande », et l'**art. 46** liste trois
exclusions dont **aucune ne couvre le solaire** (texte ONSSA, extrait mot pour mot).

**Ce que la commerciale fait quand elle fait signer chez le client** (rien d'autre ne change) :

1. **Elle coche « signé au domicile » sur le bon de commande.** C'est ce marqueur — et lui seul — qui déclenche tout
   ce qui suit. Un bon signé au bureau ou à distance reste régi par l'art. 32 (vente à distance) : **rien ne change**.
2. **Le document imprimé porte une page de plus** : les mentions de l'**art. 48** et un **formulaire détachable de
   rétractation**, que le client garde. C'est le moteur habituel qui la rend — il n'existe pas de second PDF.
3. **Le client date et signe de SA MAIN** (art. 47 al. 2) : la date qu'il écrit est celle qui compte, et c'est elle
   qu'on saisit dans « date écrite par le client ».
4. **Aucun acompte n'est encaissé pendant 7 jours** à compter de la commande (**art. 49 et 50**). Le chèque peut être
   remis, il ne part pas à la banque avant. L'ERP refuse l'encaissement et affiche la date à partir de laquelle il
   redevient possible ; ce n'est pas un réglage, c'est la loi.

Ce qui n'a PAS changé : le devis, ses conditions de paiement affichées, la signature à distance, et le parcours du
client qui signe en ligne.

## Audit — les deux surfaces de la cadence jamais ouvertes (CAD86, note datée du 24/09/2026)

L'audit L3 du 21/09/2026 avait déclaré deux surfaces NON auditées après ses deux rondes : le **canal e-mail** de la
cadence et l'**ergonomie mobile réellement mesurée**. Elles ont été ouvertes le 24/09/2026 (lecture du code et des
journaux de CI, aucune hypothèse) ; voici ce qu'elles font, et les défauts trouvés.

**Surface 1 — une touche e-mail : ce qu'elle rend, ce qu'elle envoie.**

- **Un seul barreau e-mail existe dans tout le référentiel** : le barreau 3 (J+10, « Relance e-mail ») de la cadence
  `generique` (`apps/parametres/models_relance.py`, `CADENCE_RELANCE_DEFAUT`). Cette cadence est historique — « plus
  jamais démarrée » depuis CAD143 — et aucun des gabarits actifs (contact, après devis, réveil, deuxième affaire)
  n'a de barreau e-mail. **Aujourd'hui, aucun lead ne reçoit de touche e-mail neuve** ; seuls d'anciens leads encore
  en cadence générique peuvent en porter une.
- **Rien n'est jamais ENVOYÉ.** Le serveur rend un texte, il n'envoie pas (décision D5, `message_pour_etape`) : aucun
  appel SendGrid, `send_mail` ni client réseau dans le moteur de relance — la garde MRY13 le vérifie. La clé
  SendGrid ne change donc rien pour la cadence : une touche e-mail est un geste MANUEL, comme un WhatsApp.
- **Ce qu'elle REND : un texte vide.** Le barreau e-mail n'a pas de clé de gabarit : le rendu est une chaîne vide, et
  le panneau « Texte de l'e-mail » de la ligne affiche « — » avec le bouton « Copier » désactivé.
- **L'adresse e-mail du client n'atteint jamais la touche.** Le contrat de la file (`relance_etape_v2`) sert le
  téléphone et le WhatsApp du lead, jamais son e-mail ; le bouton « E-mail » de la ligne ouvre le texte en place,
  sans destinataire ni lien `mailto:`.
- **Aucune garde « sans adresse e-mail ».** Appeler et WhatsApp disent pourquoi ils sont indisponibles quand le numéro
  manque ; le bouton « E-mail » n'est jamais désactivé pour une adresse absente, et le moteur ne convertit jamais une
  touche e-mail en appel (il le dit : « l'e-mail ne dépend d'aucun numéro »).

Défauts : LATENTS (le barreau n'est plus posé sur un plan neuf), mais réels pour tout lead encore en cadence générique
et pour toute future cadence qui réintroduirait un barreau e-mail. **Tâche à ouvrir** (voir plus bas).

**Surface 2 — l'ergonomie mobile, réellement mesurée ?**

- **Ce que CAD85 mesure** : l'absence de DÉBORDEMENT HORIZONTAL sur `/crm/cockpit`, `/crm/relances` et la fiche lead,
  en mobile (iPhone Chromium et WebKit) et en tablette (iPad paysage) — `frontend/e2e/mobile.spec.js` (E16) et
  `frontend/e2e/tablet.spec.js` (VX68). Rien d'autre : aucune mesure de taille de cible tactile, aucune vérification
  que les boutons Appeler / WhatsApp / Fait / Sauter d'une ligne de relance ne sont pas masqués par le chrome fixe (ces
  contrôles existent, mais visent d'autres écrans).
- **Où ça tourne** : le gate par merge (`ci.yml`) ne joue que `mobile.spec.js` en WebKit ; les projets `mobile`
  (Chromium iPhone) et `tablet` ne tournent QUE dans la vérification nocturne complète (`release-verify.yml`).
- **Le résultat, lu** : la dernière exécution où la matrice complète a réellement tourné date du **11/09/2026** —
  E16 (mobile et WebKit) et VX68 (tablette) y sont **verts** ; le seul échec mobile de ce run (MB6, page Leads) est
  sans rapport avec les écrans de relance. **Depuis le 12/09/2026, toutes les exécutions nocturnes échouent AVANT
  Playwright** (au 23/09 : l'image `minio/minio` refusée au `docker pull` — « pull access denied »), la matrice
  mobile/tablette n'est donc plus mesurée du tout.

Défauts : la mesure existe mais n'est plus jouée (infrastructure de la vérification nocturne), et elle ne mesure
qu'une dimension sur les écrans de relance. **Tâches à ouvrir** ci-dessous.

**Tâches à ouvrir (une par défaut — à reporter au plan).**

1. *Canal e-mail de la cadence* : décider et appliquer UNE conduite pour la touche e-mail — soit la retirer du
   référentiel historique (la cadence générique n'est plus démarrée), soit la rendre opérante : texte validé (clé de
   gabarit), adresse du lead servie à la touche (masquée sans droit PII, comme le téléphone), ouverture `mailto:`, et
   garde « sans adresse e-mail » (bouton expliqué, touche convertie en appel comme le WhatsApp sans numéro).
2. *Vérification nocturne cassée* : réparer `release-verify.yml` (image MinIO refusée au pull depuis le 12/09/2026)
   pour que la matrice mobile/tablette tourne à nouveau, et rendre son échec visible (aucun signal n'a alerté pendant
   douze nuits).
3. *Mesure mobile des écrans de relance* : ajouter aux specs CAD85 la vérification que les gestes d'une ligne de
   relance (Appeler, WhatsApp, Fait, Sauter, Reporter) restent visibles et non masqués sur `/crm/cockpit` et
   `/crm/relances` en mobile — la seule mesure actuelle (débordement horizontal) ne dit rien de leur usage au pouce.
