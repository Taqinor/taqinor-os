"""Modèles de message WhatsApp éditables (``MessageTemplate``).

Domaine « Messages & relances ». Extrait de l'ancien ``models.py`` sans aucun
changement de champ, de ``Meta`` ou de nom de table — la table reste
``parametres_messagetemplate`` (split sans migration)."""
from django.db import models

from .sens_lecture import garder_le_sens


# Modèles de message WhatsApp éditables (Paramètres → Messages). Placeholders
# supportés : {civilite} {nom} {reference} {lien} {n}. Le défaut s'applique tant
# que l'entreprise n'a pas enregistré sa propre version (rien ne change sinon).
MESSAGE_TEMPLATE_DEFAULTS = {
    'devis_unique':
        'Bonjour {civilite} {nom}, voici votre devis {marque} '
        '({reference}) : {lien}',
    'devis_multi_entete':
        'Bonjour {civilite} {nom}, voici vos {n} devis {marque} :',
    'devis_multi_ligne':
        '{reference} : {lien}',
    'facture':
        'Bonjour {civilite} {nom}, voici votre facture {marque} '
        '({reference}) : {lien}',
    'relance':
        'Bonjour {civilite} {nom}, petit rappel concernant votre facture '
        '{marque} ({reference}) : {lien}',
    # AMSG37 — « Relancer ce devis » (liste des devis), même forme que `relance`.
    'relance_devis':
        'Bonjour {civilite} {nom}, petit rappel concernant votre devis '
        '{marque} ({reference}) : {lien}',
    # XSAV4 — transitions de ticket SAV (client). {lien} = lien-client FG86.
    'ticket_recu':
        'Bonjour {civilite} {nom}, votre ticket SAV {reference} a bien été '
        'reçu par notre équipe. Suivi : {lien}',
    'ticket_planifie':
        'Bonjour {civilite} {nom}, votre intervention {reference} est '
        'planifiée. Suivi : {lien}',
    'ticket_resolu':
        'Bonjour {civilite} {nom}, votre ticket SAV {reference} a été '
        'résolu. Suivi : {lien}',
    # XSTK22 — notifications client aux transitions de livraison.
    'livraison_en_transit':
        'Bonjour {civilite} {nom}, votre matériel {reference} est en route '
        'vers votre chantier. Suivi : {lien}',
    'livraison_livree':
        'Bonjour {civilite} {nom}, votre matériel {reference} a été livré '
        'sur votre chantier. Suivi : {lien}',
    # XFSM6 — rappel client J-1 (intervention planifiée demain, non confirmée).
    'rappel_rdv':
        'Bonjour {civilite} {nom}, petit rappel : notre équipe est prévue '
        'chez vous demain pour {reference}. Merci de confirmer : {lien}',
}


# ── MRY12 — Textes du moteur de relances de Meryem ──────────────────────────
# SOURCE DE VÉRITÉ : `docs/crm/messages_meryem.md` (Guide v2.1 + Protocole de
# rappel v3, validés par le fondateur). Ces textes sont COPIÉS de ce fichier,
# jamais réécrits ; `tests_mry12_messages_relance.py` re-dérive le fichier et
# casse à la moindre divergence. Les crochets convertis en placeholders sont
# ceux que son en-tête autorise ([Prénom]→{prenom}, [date]→{date_validite},
# [référence]→{reference}, [lien …]→{lien}) ; TOUT autre crochet reste un
# crochet — montant, raison réelle, jour et heure de rappel se saisissent à
# la main, jamais un défaut inventé. Aucun chiffre n'est un placeholder.
MESSAGE_TEMPLATE_DEFAULTS.update({
    'identite':
        "Bonjour {civilite} {prenom}, je suis {conseiller} de {marque}. Vous venez de nous laisser une demande pour "
        "le solaire, merci. Je vous appelle dans quelques minutes pour une première estimation ; si ce n'est pas le "
        "bon moment, dites-moi l'heure qui vous arrange.",
    # CAD109 (21/09/2026) — loi 31-08 art. 51 : un démarchage téléphonique
    # doit indiquer explicitement l'identité ET le caractère commercial de
    # l'intervention (sanctionné par l'art. 180) ; loi 09-08 art. 5 §3 +
    # décret 2-09-165 art. 34 : pour des données non collectées auprès de la
    # personne (Meta, Odoo), l'information sur leur origine peut être donnée
    # oralement. La « confirmation écrite de l'offre » qu'exige l'art. 51
    # est déjà assurée par le devis envoyé — une phrase courte suffit ici,
    # pas un pavé dans le WhatsApp.
    # 17/11/2026 (fondateur) — un prospect qui a rempli le formulaire a demandé à
    # être appelé : la mention « c'est un appel commercial » est retirée de CETTE
    # origine seulement ; elle reste sur toutes les autres ouvertures d'appel.
    'appel_ouverture':
        "Bonjour {civilite} {prenom}, {conseiller} de {marque}. Vous venez de remplir "
        "notre formulaire pour le solaire ; vous pouvez me demander à tout moment d'où viennent vos coordonnées. Je "
        "vous dérange deux minutes ?",
    'repondeur':
        "Bonjour {civilite} {prenom}, {conseiller} de {marque}. Je vous appelle au sujet de votre demande solaire. Je "
        "vous ai envoyé un message WhatsApp, répondez-y quand vous voulez. Bonne journée.",
    'valeur_j1':
        "Bonjour {civilite} {prenom}, je n'ai pas réussi à vous joindre. Pour que l'estimation soit juste, j'ai "
        "besoin de votre facture (une photo suffit) et de votre adresse : je vous montre vos panneaux posés sur votre "
        "toit, avec l'économie estimée. Quel moment vous arrange pour un appel de cinq minutes ?",
    'vocal_j3':
        "Bonjour {civilite} {prenom}, c'est {conseiller} de {marque}. Je vous ai laissé deux messages, je ne veux pas "
        "insister : dites-moi juste si le projet est toujours d'actualité, et à quelle heure je peux vous appeler. "
        "Bonne journée.",
    # CAD109 — même mention que `appel_ouverture` (loi 31-08 art. 51 +
    # loi 09-08 art. 5 §3), sur le second script d'appel EN DIRECT
    # (`repondeur`/`vocal_j3` restent des scripts de répondeur/vocal, pas des
    # ouvertures de conversation).
    'appel_dimanche':
        "Bonjour {civilite} {prenom}, {conseiller} de {marque} — c'est un appel commercial. Je me permets de vous "
        "appeler un dimanche parce que je ne vous trouve pas en semaine ; vous pouvez me demander à tout moment d'où "
        "viennent vos coordonnées. Je ne vous retiens pas : votre demande solaire est-elle toujours d'actualité ?",
    # CAD66 (21/09/2026) — « dans trois jours » promettait une clôture à J10 ;
    # le moteur clôture réellement à J14 (`cloture_j14`), donc « dans une
    # semaine » depuis J7. Aucun barreau déplacé, seul le mot change.
    # 17/11/2026 (fondateur) — « dans une semaine » est RETIRÉ : aucune date
    # n'est promise au client (FR et darija, mots supprimés seulement).
    # CAD110 (21/09/2026) — loi 09-08 art. 10 al. 5 : l'exception de
    # prospection exige une opposition possible « chaque fois qu'un
    # courrier […] est adressé » et des coordonnées valables pour faire
    # cesser — l'envoi manuel ne protège de rien (l'article vise le MOYEN
    # et le consentement, pas la main humaine). Porte de sortie ajoutée aux
    # touches qui portent le plus loin (J7, J14, fin d'après-devis, tous
    # les réveils) — pas aux trois premiers messages (garde-fou : ne pas
    # alourdir le début, c'est le suivi long qui expose).
    'je_classe_j7':
        "Bonjour {civilite} {prenom}, {conseiller} de {marque}. Sans nouvelle de votre part, je mets votre demande de "
        "côté. Un simple « plus tard » me suffit pour la garder ouverte. Répondez STOP et je "
        "n'insiste plus.",
    'cloture_j14':
        "Bonjour {civilite} {prenom}, {conseiller} de {marque}. Je classe votre demande pour ne pas vous déranger. Si "
        "vous souhaitez reprendre plus tard, ce message suffit : je vous prépare l'étude en 24 h. Répondez STOP et je "
        "n'insiste plus.",
    'reveil_a2':
        "Bonjour {civilite} {prenom}, {conseiller} de {marque}. Il y a un mois, vous vous renseigniez sur le solaire. "
        "Si le projet revient d'actualité, je reprends votre dossier là où on l'a laissé : une photo de votre "
        "dernière facture, et je vous envoie l'estimation à jour. Répondez STOP et je n'insiste plus.",
    # CADV107 (02/11/2026, D-CADV-8/11) — réactivation des dormants par seau
    # (`crm.cadence_selectors.seaux_reactivation`) : même gabarit que
    # `reveil_a2`, l'ORIGINE citée (`{mois_dossier}` + plateforme tapée à la
    # main) et la ligne STOP. Messages tapés un à un ; darija à écrire (CADM1).
    'reactivation_k3':
        "Bonjour {civilite} {prenom}, {conseiller} de {marque}. Suite à notre appel, je reviens vers vous au sujet de "
        "votre demande de {mois_dossier} sur [plateforme]. Votre projet solaire pour votre maison à {ville} est-il "
        "toujours d'actualité ? Si oui, je reprends votre dossier là où on l'a laissé. Répondez STOP et je "
        "n'insiste plus.",
    'reactivation_k6_p1':
        "Bonjour {civilite} {prenom}, {conseiller} de {marque}. Je viens d'essayer de vous joindre au sujet de votre "
        "demande de {mois_dossier} sur [plateforme]. Êtes-vous toujours à la recherche d'une solution solaire pour "
        "votre maison à {ville} ? Si oui, une photo de votre dernière facture, et je vous envoie l'estimation. "
        "Répondez STOP et je n'insiste plus.",
    'reactivation_k6_p2':
        "Bonjour {civilite} {prenom}, {conseiller} de {marque}. Je reviens vers vous suite à votre demande de "
        "{mois_dossier} sur [plateforme]. Êtes-vous toujours à la recherche d'une solution solaire pour votre maison à "
        "{ville} ? Si oui, une photo de votre dernière facture, et je vous envoie l'estimation. Répondez STOP et je "
        "n'insiste plus.",
    # 16/11/2026 (founder) — « Relancer le client pour ses pièces » (étape du moteur `pieces_recues`,
    # CADV29/D-CADV-10) : lead PRO joint, aucune facture reçue. Texte COMPOSÉ de phrases déjà validées de
    # `valeur_j1` (variante B2B), moins la phrase « je n'ai pas réussi à vous joindre » (le client est joint)
    # et la question d'appel ; la ligne STOP vient de `_poser_porte_de_sortie`.
    'relance_pieces':
        "Bonjour {civilite} {prenom}, {conseiller} de {marque}. Je prépare l'étude solaire de {societe}. Pour que "
        "l'estimation soit juste, j'ai besoin de vos factures d'électricité des 12 derniers mois (ou de vos relevés "
        "de consommation) et de l'adresse du site : je vous prépare ensuite l'étude, avec l'économie estimée.",
    'rappel_plus_tard':
        "Très bien, je vous rappelle [jour] à [heure]. D'ici là, si vous avez votre facture sous la main, une photo "
        "m'aide à préparer l'estimation.",
    'stop_contact':
        "Compris, je ne vous rappellerai plus. Je vous laisse simplement ce numéro si un jour le projet revient. "
        "Bonne journée.",
    # 09/09/2026 — réchauffé sur ordre fondateur (« ce message whatsapp est un
    # peu froid ») : c'était la SEULE touche du guide sans salutation ni
    # prénom. Même voix que le reste (vouvoiement, chaleur sobre, zéro
    # chiffre) ; le fichier source docs/crm/messages_meryem.md porte le même
    # texte (tests_mry12 re-dérive et compare).
    'j1_pdf':
        "Bonjour {civilite} {prenom}, j'espère que vous allez bien. Je vous ai "
        "envoyé votre proposition solaire — est-ce que le PDF s'ouvre bien "
        "de votre côté ? Prenez le temps de la regarder tranquillement, et "
        "dites-moi ce qui vous a le plus parlé. Je suis là pour la moindre "
        "question. Si vous le souhaitez, vous pouvez demander une visite "
        "technique gratuite, sans engagement, depuis votre devis : {lien}.",
    'j4_preuve':
        "Voici une installation comparable à la vôtre, posée en {mois_preuve} à {ville_preuve} : {lien_preuve}. "
        "Puissance installée : {puissance_preuve} kWc. Petite vidéo du chantier : {lien_video_preuve}.",
    # 17/11/2026 (fondateur) — salutation standard + phrase d'ouverture déjà
    # validée dans sa forme e-mail (`MESSAGE_TEMPLATE_FORMES_EMAIL`).
    'j6_garanties':
        "Bonjour {civilite} {prenom}, {conseiller} de {marque}. Les garanties de votre installation sont accordées "
        "par les fabricants : elles restent valables quoi qu'il arrive. Le détail par équipement est dans votre "
        "proposition : {lien}.",
    'j9_validite':
        "Votre proposition est valable jusqu'au {date_validite}. Après, je dois revalider les prix et la "
        "disponibilité du matériel : ce n'est pas pour vous presser, c'est pour ne pas vous annoncer un prix faux.",
    # CAD110 — porte de sortie (voir la note au-dessus de `je_classe_j7`) :
    # les deux DERNIÈRES touches après-devis, celles qui portent le plus
    # loin dans le suivi.
    # 17/11/2026 (fondateur) — salutation standard ajoutée, le reste inchangé.
    'j13_dernier':
        "Bonjour {civilite} {prenom}, {conseiller} de {marque}. Je ne veux pas insister : dites-moi si le projet est "
        "toujours d'actualité, et si non, je vous laisse tranquille. Répondez STOP et je n'insiste plus.",
    'j14_pause':
        "Je mets votre dossier en pause. Votre proposition reste dans notre système ; un message suffit pour la "
        "réactiver. Répondez STOP et je n'insiste plus.",
    'dimanche_famille':
        "Bonjour {civilite} {prenom}, {conseiller} de {marque}. Je sais que la décision se prend en famille. Si vous "
        "en parlez ce week-end, je peux vous envoyer la page résumé (une page, les chiffres clés) pour la partager, "
        "ou vous appeler à deux ou trois dimanche après 17 h, comme vous préférez.",
    # CAD60 (21/09/2026) — ENVOI MANUEL, HORS CADENCE, APRÈS LA DÉCISION DU
    # FONDATEUR. Ces deux textes ne sont portés par AUCUN des barreaux
    # après-devis et ne le seront pas : `offre_reda` contient trois blancs
    # ([la raison réelle], [montant en dirhams], [nouveau total TTC]) qui ne
    # sont calculables par rien, et l'appel du fondateur se décide au cas par
    # cas. Ne cherchez pas le bouton : il n'existe pas, et c'est voulu —
    # câbler une touche conditionnelle serait de la sur-ingénierie. Ils se
    # copient depuis le catalogue des messages, au moment choisi.
    'annonce_appel_reda':
        "Bonjour {civilite} {prenom}, {conseiller} de {marque}. Le fondateur, qui valide chaque étude, aimerait vous "
        "appeler dimanche vers 18 h pour répondre à vos questions en cinq minutes. Ça vous convient, ou préférez-vous "
        "un autre moment ?",
    'offre_reda':
        "Bonjour {civilite} {prenom}, {conseiller} de {marque}. Suite à votre échange avec le fondateur : [la raison "
        "réelle], il vous accorde [montant en dirhams] sur la proposition n° {reference}, soit [nouveau total TTC]. "
        "Cette proposition est valable jusqu'à mardi 18 h ; ensuite le prix normal reprend. Je reste disponible pour "
        "toute question.",
    # CAD73 (21/09/2026) — « il y a quelques mois » était un fait daté FAUX :
    # ce réveil part ~6 semaines après le devis (`cloturer_cadence` démarre
    # la cadence réveil à sa clôture, ~J14, donc reveil_a1 tombe vers J+44),
    # jamais des mois. Reformulé SANS durée plutôt qu'une durée inventée.
    # CAD110 — porte de sortie sur les QUATRE touches de réveil : ce sont
    # les plus lointaines de toute la cadence (J30/J60), donc les plus
    # exposées au regard de l'art. 10 al. 5.
    'reveil_a1':
        "Bonjour {civilite} {prenom}, c'est {conseiller} de {marque}. Vous aviez reçu un devis solaire chez nous. Du "
        "nouveau depuis : on peut maintenant vous montrer vos panneaux posés sur VOTRE toit, en 3D, avec l'estimation "
        "à jour de vos économies. Je vous prépare la vue et je vous l'envoie ici — c'est gratuit, sans engagement. Je "
        "me lance ? (Je dois juste confirmer votre adresse.) Répondez STOP et je n'insiste plus.",
    'reveil_a3':
        "Bonjour {civilite} {prenom}, {conseiller} de {marque}. Je ne veux pas insister : si le projet n'est plus "
        "d'actualité, je ferme votre dossier, aucun souci. Avant ça, une dernière chose qui aide souvent à décider : "
        "je peux vous envoyer la vue 3D de vos panneaux sur votre toit, avec l'estimation à jour. Je vous la prépare, "
        "ou je classe le dossier ? Répondez STOP et je n'insiste plus.",
    'reveil_b':
        "Bonjour {civilite} {prenom}, c'est {conseiller} de {marque}. C'est la saison des factures d'été — souvent le "
        "moment où le solaire se décide. Votre projet est-il toujours d'actualité ? Si oui, je vous prépare une "
        "estimation à jour de vos économies, sans engagement. On en parle ? Répondez STOP et je n'insiste plus.",
    # CAD71 (21/09/2026) — {lien} n'était alimenté que par le devis
    # (`url_proposition`) : ce texte envoyait donc le lien du DEVIS du client
    # à la place d'un lien vers la fiche Google. Placeholder dédié
    # {lien_google}, alimenté par `CompanyProfile.lien_avis_google`.
    'avis_google':
        "Bonjour {civilite} {prenom}, j'espère que l'installation vous donne satisfaction. Si vous avez deux minutes, "
        "un avis sur Google nous aide énormément, c'est ce que regardent les futurs clients : {lien_google}. Merci "
        "beaucoup !",
    'parrainage':
        "Si quelqu'un autour de vous, un voisin, un frère, un collègue, réfléchit au solaire, vous pouvez lui envoyer "
        "votre lien de parrainage ; il aura la même étude gratuite, et on convient ensemble d'une récompense pour "
        "vous.",
    # VISITE-CADENCE (textes validés par le fondateur, 15/09/2026) — LA VISITE
    # TECHNIQUE COMME OUTIL DE CLOSING. Doctrine : elle se PROPOSE après
    # l'envoi du devis, quand le client est chaud, et elle se CONFIRME la
    # veille. Zéro chiffre, zéro promesse, aucun prénom codé en dur
    # ({conseiller} = le responsable du lead). La phrase portant
    # {date_visite} est OMISE (MRY13) quand aucune date n'est posée sur la
    # fiche — jamais un crochet vide envoyé au client.
    'visite_proposition':
        "Pour verrouiller votre proposition, on peut passer chez vous pour la vérification technique gratuite : le "
        "technicien confirme l'orientation du toit, la charpente et le tableau électrique, et répond à toutes vos "
        "questions sur place. Ça ne vous engage à rien. Dites-moi le jour qui vous arrange cette semaine et je bloque "
        "le créneau. — {conseiller}",
    # Ordre fondateur du 15/09/2026 : la visite ne se fait qu'avec le VRAI
    # client présent — jamais le gardien ni la bonne. La phrase le demande sans
    # le dire de façon blessante : elle donne la RAISON (« répondre à toutes
    # vos questions »), qui est aussi la vraie valeur du passage.
    'visite_confirmation':
        "Bonjour, on confirme la visite technique prévue {date_visite} chez vous. Le technicien vérifie le toit, la "
        "charpente et le tableau électrique — prévoyez l'accès au compteur. Votre présence est importante : c'est "
        "l'occasion de répondre à toutes vos questions sur place. En cas d'empêchement, répondez-moi ici et on recale "
        "le passage. — {conseiller}",
    # CAD67 (21/09/2026) — deux appels de la cadence contact n'avaient aucune
    # phrase d'ouverture (`apps/parametres/models_relance.py` ordre 4 et 10).
    # `appel_relance` (Appel 3, J1 10:30) : troisième tentative, ton court
    # comme `appel_ouverture`/`vocal_j3`/`appel_dimanche`. `appel_dernier`
    # (Appel 6, dernier avant clôture J14) : celui qui décide du classement.
    # CAD96 (21/09/2026, fold post-merge) — {marque} plutôt que « TAQINOR »
    # codé en dur (même règle que le reste du catalogue, garde SCA29).
    'appel_relance':
        "Bonjour {civilite} {prenom}, {conseiller} de {marque}. Je reviens vers vous pour votre demande solaire "
        "— vous avez deux minutes maintenant ?",
    'appel_dernier':
        "Bonjour {civilite} {prenom}, {conseiller} de {marque}. Dernier essai avant de classer votre demande : votre "
        "projet solaire est-il toujours d'actualité ?",
    # CAD98 (23/09/2026) — les trois « Appel de suivi » de la cadence après
    # devis (`apps/parametres/models_relance.py` ordres 2, 6 et 8 : J2, J7,
    # J11) n'avaient aucun script. Trois scripts courts, sur le patron de
    # CAD67 : le client connaît déjà le dossier, on ouvre sur SA proposition
    # et on pose une question. Zéro chiffre, aucune promesse de date (la
    # validité est dite par `j9_validite`, la clôture par `j13_dernier`), ni
    # « dernier appel » — le réveil J30 est encore un appel (CAD74).
    'appel_suivi_j2':
        "Bonjour {civilite} {prenom}, {conseiller} de {marque}. Je vous appelle au sujet de la proposition solaire "
        "que je vous ai envoyée : avez-vous pu la regarder ? Dites-moi ce qui vous paraît clair et ce qui mérite une "
        "explication. Si vous le souhaitez, je peux aussi organiser une visite technique gratuite, sans engagement.",
    'appel_suivi_j7':
        "Bonjour {civilite} {prenom}, {conseiller} de {marque}. Je reviens vers vous au sujet de votre proposition "
        "solaire : qu'est-ce qui reste à éclaircir avant de décider ? Si un point vous freine, le budget, la pose ou "
        "le calendrier, on le regarde ensemble. Je peux aussi organiser une visite technique gratuite, sans "
        "engagement, quand cela vous arrange.",
    'appel_suivi_j11':
        "Bonjour {civilite} {prenom}, {conseiller} de {marque}. Je fais le point avec vous sur votre proposition "
        "solaire : où en est votre réflexion ? Avant de décider, je peux organiser une visite technique gratuite, sans "
        "engagement, pour confirmer les points techniques chez vous. S'il vous faut plus de temps ou d'autres "
        "informations, dites-le-moi simplement.",
    # CAD125 (21/09/2026) — LE DOSSIER INSTITUTIONNEL, ENFIN UNE PAROLE.
    # `Lead.regularisation_8221` est capté et LU par le scoring, mais par
    # aucune logique de message : aucune des clés de relance ne parlait d'une
    # subvention ni d'un dossier institutionnel, alors que le résidentiel a
    # son équivalent avec `j6_garanties`. Ces deux textes sont posés par un
    # playbook conditionné sur `{type_installation}` — zéro migration de
    # cadence, zéro barreau ajouté.
    # GARDE-FOU « zéro chiffre inventé » : AUCUN montant, AUCUN plafond,
    # AUCUNE fenêtre de dépôt, AUCUN nombre de régimes. Le plafond FDA et la
    # fenêtre de dépôt cités au round 2 sont INTROUVABLES sur leur source et
    # ne doivent jamais réapparaître ici ; « trois régimes » 82-21 n'est pas
    # sourcé non plus. On pose LA question, le client apporte les chiffres.
    # CIQ517 (D-CIQ-6, Q9/CAD163) — `dossier_8221` parle du RACCORDEMENT et
    # des AUTORISATIONS du site : jamais « loi », jamais « 82-21 », aucun
    # chiffre ni délai. Il n'est ouvert qu'à un site MT, une régularisation
    # ou un client qui veut revendre (playbook CAD125 conditionné).
    'dossier_8221':
        "Bonjour {civilite} {prenom}, {conseiller} de {marque}. Une question sur votre projet : où en êtes-vous côté "
        "raccordement et autorisations du site ? Selon l'étape où vous en êtes, on adapte l'étude et le calendrier de "
        "raccordement — et si rien n'est encore lancé, je vous explique les étapes.",
    'dossier_fda':
        "Bonjour {civilite} {prenom}, {conseiller} de {marque}. Une question sur votre projet de pompage : avez-vous "
        "déposé un dossier de subvention agricole (FDA), ou comptez-vous le faire ? Si vous visez cette aide, "
        "l'accord doit être obtenu avant les travaux. Cela change le calendrier et les pièces à préparer — dites-moi "
        "où vous en êtes et je cale l'étude dessus.",
    # AGR414 (Groupe AGR, 03/10/2026 ; D-AGR-4, D-AGR-11) — la visite de
    # RELEVÉ DU POINT D'EAU, proposée AVANT le devis (le devis agricole exige
    # niveau et débit, que l'exploitant connaît rarement). Liste de
    # préparation FIXE de quatre éléments : une visite mal préparée coûte un
    # deuxième déplacement. Ni prix, ni promesse d'aide, aucun chiffre ;
    # {conseiller} = le responsable du lead (aucun prénom codé en dur).
    # Texte à valider par le fondateur (✎) ; darija écrite maintenant,
    # relecture native Reda ensuite (sans bloquer l'envoi).
    'visite_releve_point_eau':
        "Bonjour {civilite} {prenom}. Avant de vous préparer le devis de pompage, notre technicien peut passer "
        "gratuitement relever votre point d'eau : le niveau, le débit et l'emplacement des panneaux. Ça ne vous "
        "engage à rien. Pour qu'un seul passage suffise, merci de prévoir : l'accès au puits ou au forage ; la plaque "
        "de votre pompe actuelle, bien visible ; vos derniers reçus ou bouteilles de butane ou de gasoil ; "
        "l'autorisation de l'Agence du bassin hydraulique (ABH) et le compteur d'eau, s'ils existent. Dites-moi le "
        "jour qui vous arrange et je bloque le créneau. — {conseiller}",
})

# Variantes darija (écriture arabe, revue native le 04/09/2026). Une clé
# ABSENTE d'ici retombe sur le FR (`get_corps`) — jamais une traduction
# automatique.
MESSAGE_TEMPLATE_DEFAULTS_DARIJA = {
    'identite':
        "السلام عليكم {civilite} {prenom}، أنا {conseiller} من {marque}. وصلنا الطلب ديالكم على الطاقة الشمسية، شكرا. "
        "غادي نعيط ليكم من دابا شي دقايق باش نعطيكم تقدير أولي. إلا ماشي الوقت المناسب، قولوا ليا شمن وقت يناسبكم.",
    'appel_ouverture':
        "السلام عليكم {civilite} {prenom}، {conseiller} من {marque}. عمرتو دابا الفورم ديالنا على "
        "الطاقة الشمسية؛ تقدرو تسولوني فأي وقت منين جاو المعلومات ديالكم. نقدر ناخد منكم جوج دقايق؟",
    # 17/11/2026 — `repondeur` n'a plus de darija : son français dit « je vous ai
    # envoyé un message WhatsApp », l'ancienne darija « je vais vous envoyer »
    # (voir `CLES_FR_SEULEMENT`) ; l'ancien texte reste dans le guide source.
    'valeur_j1':
        "السلام عليكم {civilite} {prenom}، حاولت نعيط ليكم ولكن ما لقيتكمش. باش يكون التقدير مضبوط، خاصني غير تصويرة "
        "ديال فاتورة الضو والعنوان ديالكم، ونوريكم كيفاش غادي يجيو الألواح فوق السطح ديالكم مع شحال غادي توفرو ف "
        "الفاتورة. شمن وقت يناسبكم باش نعيط ليكم خمس دقايق؟",
    # 16/11/2026 — darija de `relance_pieces`, phrase par phrase de la variante B2B DARIJA de `valeur_j1`
    # (sans la phrase « حاولت نعيط… » ni la question d'appel). Relecture native à faire.
    'relance_pieces':
        "السلام عليكم {civilite} {prenom}، {conseiller} من {marque}. كنوجد الدراسة ديال الطاقة الشمسية ديال "
        "{societe}. باش يكون التقدير مضبوط، خاصني الفواتير ديال الكهرباء ديال 12 الشهر اللخرين (ولا الكشوفات ديال "
        "الاستهلاك ديالكم) والعنوان ديال الموقع: من بعد نوجد ليكم الدراسة، مع الاقتصاد المقدر.",
    'vocal_j3':
        "السلام عليكم {civilite} {prenom}، {conseiller} من {marque}. صيفطت ليكم جوج رسائل وما بغيتش نثقل عليكم. غير "
        "قولوا ليا واش مشروع الطاقة الشمسية مازال كيهمكم، وفوقاش نقدر نعيط ليكم. نهاركم مبروك.",
    'appel_dimanche':
        "السلام عليكم {civilite} {prenom}، {conseiller} من {marque} — هادا اتصال تجاري. سمحو ليا كنعيط ليكم نهار "
        "الحد، حيت ف الأسبوع ما كنلقاكمش؛ تقدرو تسولوني فأي وقت منين جاو المعلومات ديالكم. ما غاديش نطول عليكم: واش "
        "الطلب ديالكم على الطاقة الشمسية مازال كيهمكم؟",
    # CAD110 (21/09/2026) — même porte de sortie que côté FR (voir la note
    # au-dessus de `je_classe_j7` FR) : « جاوبو STOP وما نلحوش عليكم » =
    # « répondez STOP et je n'insiste plus ».
    'je_classe_j7':
        "السلام عليكم {civilite} {prenom}، {conseiller} من {marque}. إلا ما جاوبتونيش، غادي نحط الطلب ديالكم على جنب. "
        "كلمة «من بعد» كافية باش نخلي الطلب ديالكم محلول. جاوبو STOP وما نلحوش عليكم.",
    'cloture_j14':
        "السلام عليكم {civilite} {prenom}، {conseiller} من {marque}. غادي نسد الطلب ديالكم باش ما نزعجكمش. إلا بغيتو "
        "ترجعو للمشروع من بعد، صيفطو ليا غير هاد الرسالة ونوجد ليكم الدراسة ف 24 ساعة. جاوبو STOP وما نلحوش عليكم.",
    'reveil_a2':
        "السلام عليكم {civilite} {prenom}، {conseiller} من {marque}. هادي شهر كنتو كتسولو على الطاقة الشمسية. إلا رجع "
        "المشروع كيهمكم، غادي نكمل الملف ديالكم من فين وقفنا: تصويرة ديال آخر فاتورة، وغادي نصيفط ليكم التقدير "
        "الجديد. جاوبو STOP وما نلحوش عليكم.",
    'rappel_plus_tard':
        "واخا، غادي نعيط ليكم [النهار] على [الساعة]. وحتى لذاك الوقت، إلا كانت الفاتورة عندكم، تصويرة ديالها غادي "
        "تعاونني نوجد التقدير.",
    'stop_contact':
        "واخا، فهمتكم، ما غاديش نعاود نعيط ليكم. غير كنخلي ليكم هاد الرقم إلا شي نهار رجع المشروع. نهاركم مبروك.",
    'dimanche_famille':
        "السلام عليكم {civilite} {prenom}، {conseiller} من {marque}. عارفة بلي القرار كيتاخد مع العائلة. إلا غادي "
        "تهضرو عليه هاد الويكاند، نقدر نصيفط ليكم ورقة الملخص (صفحة وحدة فيها الأرقام المهمة) باش تشاركوها، ولا نعيط "
        "ليكم نهار الحد من بعد 5 ديال العشية وتكونو جوج ولا تلاتة، كيف ما بغيتو.",
    'annonce_appel_reda':
        "السلام عليكم {civilite} {prenom}، {conseiller} من {marque}. المؤسس ديال الشركة اللي كيراجع كل دراسة بغا يعيط "
        "ليكم نهار الحد على 6 ديال العشية باش يجاوب على الأسئلة ديالكم ف خمس دقايق. واش مناسب ليكم، ولا كتفضلو وقت "
        "آخر؟",
    'offre_reda':
        "السلام عليكم {civilite} {prenom}، {conseiller} من {marque}. بعد الهضرة ديالكم مع المؤسس: [السبب الحقيقي]، "
        "نقص ليكم [المبلغ بالدرهم] من العرض رقم {reference}، يعني [المجموع الجديد TTC]. هاد العرض صالح حتى الثلاثاء "
        "على 6 ديال العشية، ومن بعد كيرجع الثمن العادي. إلا كان عندكم شي سؤال أنا هنا.",
    # VISITE-CADENCE — darija à faire relire par un locuteur natif (fondateur) :
    # ces deux textes suivent le FR validé phrase par phrase (aucune promesse
    # ajoutée, aucun chiffre) mais n'ont PAS encore reçu la relecture native du
    # 04/09/2026 dont bénéficient les clés au-dessus.
    'visite_proposition':
        "باش نثبتو ليكم العرض، نقدرو نجيو عندكم لزيارة تقنية بلا فلوس: التقني كيتأكد من الاتجاه ديال السطح، من الهيكل "
        "ومن الطابلو ديال الضو، وكيجاوب على كل الأسئلة ديالكم فعين المكان. ما كتلزمكم بوالو. قولوا ليا شمن نهار "
        "يناسبكم هاد السيمانة ونحجز ليكم الوقت. — {conseiller}",
    'visite_confirmation':
        "السلام عليكم، كنأكدو ليكم الزيارة التقنية المبرمجة {date_visite} عندكم. التقني غادي يشوف السطح، الهيكل "
        "والطابلو ديال الضو — وجدو ليه الوصول للكونتور. الحضور ديالكم مهم: هي الفرصة باش نجاوبو على جميع الأسئلة "
        "ديالكم فعين المكان. إلا طرا ليكم شي مانع، جاوبوني هنا ونعاودو نبرمجو الزيارة. — {conseiller}",
    # CAD-F — CAD67 (21/09/2026) — darija des deux nouveaux scripts d'appel.
    # CAD96 (fold post-merge) — {marque} plutôt que « TAQINOR » codé en dur.
    'appel_relance':
        "السلام عليكم {civilite} {prenom}، {conseiller} من {marque}. كنرجع ليكم بخصوص الطلب ديالكم — "
        "عندكم جوج دقايق دابا؟",
    'appel_dernier':
        "السلام عليكم {civilite} {prenom}، {conseiller} من {marque}. هادي آخر محاولة قبل ما نسد الطلب ديالكم: واش "
        "مشروع الطاقة الشمسية ديالكم مازال كيهمكم؟",
    # CAD98 (23/09/2026) — darija des trois scripts d'appel de suivi après
    # devis. Traduction phrase par phrase du FR (aucune promesse ajoutée,
    # aucun chiffre, jamais une traduction automatique), PAS ENCORE relue par
    # un locuteur natif (CADM1, à faire avant tout usage réel).
    'appel_suivi_j2':
        "السلام عليكم {civilite} {prenom}، {conseiller} من {marque}. كنعيط ليكم بخصوص العرض ديال الطاقة الشمسية اللي "
        "صيفطت ليكم: واش قدرتو تشوفوه؟ قولوا ليا شنو اللي واضح ليكم وشنو اللي خاصو شرح. "
        "وإلا بغيتو، نقدر ننظم ليكم زيارة تقنية بلا فلوس، ما كتلزمكم بوالو.",
    'appel_suivi_j7':
        "السلام عليكم {civilite} {prenom}، {conseiller} من {marque}. كنرجع ليكم بخصوص العرض ديال الطاقة الشمسية "
        "ديالكم: شنو باقي خاصو يتوضح قبل ما تقررو؟ إلا كانت شي نقطة مخلياكم مترددين، الميزانية، التركيب ولا الوقت، "
        "نشوفوها مع بعضياتنا. "
        "ونقدر نبرمج ليكم زيارة تقنية بلا فلوس، ما كتلزمكم بوالو، ف الوقت اللي يناسبكم.",
    'appel_suivi_j11':
        "السلام عليكم {civilite} {prenom}، {conseiller} من {marque}. بغيت نديرو النقطة معاكم على العرض ديال الطاقة "
        "الشمسية ديالكم: فين وصلتو ف التفكير؟ قبل ما تقررو، نقدر نبرمج ليكم زيارة تقنية بلا فلوس، ما كتلزمكم بوالو، "
        "باش نأكدو النقط التقنية عندكم. إلا خاصكم شي وقت زايد ولا شي معلومات أخرى، غير قولوها ليا بلا حرج.",
    # CAD-F — CAD62 (21/09/2026) — les 11 clés qui manquaient au repli darija de
    # la marche après-devis, du réveil et de l'après-signature. Même patron que
    # `visite_proposition`/`visite_confirmation` ci-dessus : traduction phrase
    # par phrase du FR validé (aucune promesse ajoutée, aucun chiffre, jamais
    # une traduction automatique), source dans
    # `docs/crm/messages_meryem.md` — mais PAS ENCORE relues par un locuteur
    # natif (CADM1, à faire avant tout envoi réel, comme les deux clés visite).
    'j1_pdf':
        "السلام عليكم {civilite} {prenom}، كنتمنى تكونو بخير. صيفطت ليكم العرض ديال الطاقة الشمسية ديالكم — واش كيحل "
        "عندكم مزيان الـ PDF؟ خدو الوقت باش تشوفوه بشوية، وقولوا ليا شنو اللي عجبكم بزاف. أنا هنا لأي سؤال. "
        "وإلا بغيتو، تقدرو تطلبو زيارة تقنية بلا فلوس، ما كتلزمكم بوالو، من العرض ديالكم: {lien}.",
    'j4_preuve':
        "هادي تجهيزة شبيهة بديالكم، تركبات ف {mois_preuve} ف {ville_preuve} : {lien_preuve}. القوة المركبة: "
        "{puissance_preuve} kWc.",
    'j6_garanties':
        "السلام عليكم {civilite} {prenom}، {conseiller} من {marque}. هاد الضمانات كتعطيهم الشركات المصنعة: كيبقاو "
        "صالحين ف كل الأحوال. التفاصيل ديال كل معدة كاينة ف العرض ديالكم: {lien}.",
    'j9_validite':
        "العرض ديالكم صالح حتى {date_validite}. من بعد، خاصني نعاود نتأكد من الأثمنة وتوفر المعدات: ماشي باش نضغط "
        "عليكم، باش ما نعطيكمش ثمن غير صحيح.",
    # CAD110 — porte de sortie sur les deux dernières touches après-devis.
    'j13_dernier':
        "السلام عليكم {civilite} {prenom}، {conseiller} من {marque}. ما بغيتش نلح عليكم: قولوا ليا واش المشروع مازال "
        "كيهمكم، وإلا لا، نخليكم ف حالكم. جاوبو STOP وما نلحوش عليكم.",
    'j14_pause':
        "غادي نحط الملف ديالكم فالوقفة. العرض ديالكم كيبقى محفوظ عندنا؛ رسالة وحدة كافية باش نرجعو نفعلوه. جاوبو STOP "
        "وما نلحوش عليكم.",
    # CAD110 — porte de sortie sur les QUATRE touches de réveil.
    # CAD96 (fold post-merge) — {marque} plutôt que « Taqinor Solutions »
    # codé en dur (même règle que le reste du catalogue, garde SCA29).
    'reveil_a1':
        "السلام عليكم {civilite} {prenom}، أنا {conseiller} من {marque}. كنتو توصلتو بعرض للطاقة الشمسية عندنا. كاين "
        "جديد: دابا نقدرو نوريوكم الألواح فوق السطح ديالكم بالضبط، ب 3D، مع تقدير محين ديال التوفير ديالكم. غادي نوجد "
        "ليكم الصورة ونصيفطها ليكم هنا — بلاش، بلا ما تلتزمو بوالو. نبدا؟ (خاصني غير نتأكد من العنوان ديالكم.) جاوبو "
        "STOP وما نلحوش عليكم.",
    'reveil_a3':
        "السلام عليكم {civilite} {prenom}، {conseiller} من {marque}. ما بغيتش نلح: إلا ماشي مازال كيهمكم المشروع، نسد "
        "ليكم الملف، بلا مشكل. قبل هادشي، شي حاجة كتعاون بزاف باش تقرر: نقدر نصيفط ليكم الصورة ب 3D ديال الألواح فوق "
        "السطح ديالكم، مع تقدير محين. نوجدها ليكم، ولا نسد الملف؟ جاوبو STOP وما نلحوش عليكم.",
    'reveil_b':
        "السلام عليكم {civilite} {prenom}، أنا {conseiller} من {marque}. هادي موسم فواتير الصيف — غالبا هو الوقت اللي "
        "فيه كيتقرر مشروع الطاقة الشمسية. واش المشروع ديالكم مازال كيهمكم؟ إلا واخا، نوجد ليكم تقدير محين ديال "
        "التوفير، بلا ما تلتزمو بوالو. نهضرو عليه؟ جاوبو STOP وما نلحوش عليكم.",
    'avis_google':
        "السلام عليكم {civilite} {prenom}، كنتمنى تكونو راضيين على التجهيزة. إلا عندكم جوج دقايق، رأي على Google "
        "كيعاوننا بزاف، هادشي اللي كيشوفوه الزبناء الجداد: {lien_google}. شكرا بزاف!",
    'parrainage':
        "إلا كان شي واحد حداكم، جار، خو، ولا زميل، كيفكر ف الطاقة الشمسية، تقدرو تصيفطو ليه الرابط ديال الرعاية "
        "ديالكم؛ غادي يكون عندو نفس الدراسة بلاش، ونتافقو مع بعضياتنا على مكافأة ليكم.",
    # CAD-F — CAD62 (21/09/2026, complément) — les 7 clés NÉES APRÈS CAD62
    # (CAD125 `dossier_8221`/`dossier_fda`, CAD127 les quatre identités par
    # origine, CAD128 `deuxieme_affaire`). La doctrine CAD62 est « darija
    # COMPLÈTE » : toute clé de `CLES_RELANCE` porte un défaut darija non
    # vide, sinon un lead `langue_preferee='darija'` recevrait du français en
    # silence — et ces 7 clés sont précisément les premiers mots qu'on lui
    # dit. Même patron que les 11 de CAD62 : traduction phrase par phrase du
    # FR validé (aucune promesse ajoutée, aucun chiffre ajouté, jamais une
    # traduction automatique), source dans `docs/crm/messages_meryem.md`, et
    # PAS ENCORE relues par un locuteur natif (CADM1, à faire avant tout
    # envoi réel, comme les deux clés visite et les 11 de CAD62).
    'dossier_8221':
        "السلام عليكم {civilite} {prenom}، {conseiller} من {marque}. عندي سؤال على المشروع ديالكم: فين وصلتو من جهة "
        "الربط والتراخيص ديال الموقع؟ حسب المرحلة اللي وصلتو ليها، كنلائمو الدراسة والروزنامة ديال الربط — وإلا مازال "
        "ما تلانسا والو، كنشرح ليكم المراحل.",
    'dossier_fda':
        "السلام عليكم {civilite} {prenom}، {conseiller} من {marque}. عندي سؤال على المشروع ديال الضخ ديالكم: واش "
        "دخّلتو ملف الدعم الفلاحي (FDA)، ولا ناويين تدخّلوه؟ إلا كنتو باغيين هاد الدعم، خاص الموافقة تكون قبل "
        "الأشغال. هادشي كيبدل الروزنامة والوثائق اللي خاصكم توجدو — قولوا ليا فين وصلتو ونوجد الدراسة على هاد الأساس.",
    'identite_reference':
        "السلام عليكم {civilite} {prenom}، أنا {conseiller} من {marque}. {prescripteur} هضر لينا عليكم بخصوص الطاقة "
        "الشمسية. غادي نعيط ليكم من دابا شي دقايق باش نعطيكم تقدير أولي. إلا ماشي الوقت المناسب، قولوا ليا شمن وقت "
        "يناسبكم.",
    'identite_telephone':
        "السلام عليكم {civilite} {prenom}، أنا {conseiller} من {marque}. بعد الهضرة ديالنا على الطاقة الشمسية، غادي "
        "نعاود نعيط ليكم من دابا شي دقايق باش نعطيكم تقدير أولي. إلا ماشي الوقت المناسب، قولوا ليا شمن وقت يناسبكم.",
    'identite_whatsapp_entrant':
        "السلام عليكم {civilite} {prenom}، أنا {conseiller} من {marque}. شكرا على الرسالة ديالكم بخصوص الطاقة "
        "الشمسية. غادي نعيط ليكم من دابا شي دقايق باش نعطيكم تقدير أولي. إلا ماشي الوقت المناسب، قولوا ليا شمن وقت "
        "يناسبكم.",
    'identite_ancien_dossier':
        "السلام عليكم {civilite} {prenom}، أنا {conseiller} من {marque}. كنتو سولتونا ف {mois_dossier} على الطاقة "
        "الشمسية. غادي نعيط ليكم من دابا شي دقايق باش نعطيكم تقدير محين. إلا ماشي الوقت المناسب، قولوا ليا شمن وقت "
        "يناسبكم.",
    'deuxieme_affaire':
        "السلام عليكم {civilite} {prenom}، {conseiller} من {marque}. خدمنا مع بعضياتنا ف التجهيزة الأولى ديالكم — "
        "شكرا على الثقة ديالكم من جديد. قولوا ليا شنو بغيتو تجهزو هاد المرة ونوجد ليكم الدراسة؛ غادي نعيط ليكم من "
        "دابا شي دقايق.",
    # CAD151 (23/09/2026) — traduction phrase par phrase du FR validé (aucune
    # promesse ajoutée, aucun chiffre, jamais une traduction automatique),
    # PAS ENCORE relue par un locuteur natif (CADM1, à faire avant tout usage
    # réel — comme le reste des textes nés dans ce lot).
    'debrief_visite':
        "السلام عليكم {civilite} {prenom}، {conseiller} من {marque}. كنعيط ليكم من بعد ما جا التقني ديالنا عندكم: شنو "
        "رايكم فالزيارة ديالو، وواش بقا عندكم شي سؤال قبل ما نكملو مع بعضياتنا؟",
    # AGR414 — darija de la visite de relevé du point d'eau, traduite
    # phrase par phrase du FR (aucune promesse, aucun chiffre ajouté) ;
    # relecture native Reda à faire (D-AGR-11), sans bloquer l'envoi.
    'visite_releve_point_eau':
        "السلام عليكم {civilite} {prenom}. قبل ما نوجدو ليكم العرض ديال الضخ، التقني ديالنا يقدر يجي بلا فلوس يقيس "
        "نقطة الما ديالكم: المستوى ديال الما، الصبيب والبلاصة ديال الألواح. ما كتلزمكم بوالو. باش تكفي زيارة وحدة، "
        "وجدو عافاكم: الوصول للبير ولا للساندة؛ البلاكة ديال البومبة اللي عندكم دابا، باينة مزيان؛ آخر الوصولات ولا "
        "القراعي ديال البوطا ولا المازوط؛ الرخصة ديال وكالة الحوض المائي (ABH) والكونتور ديال الما، إلا كانو. قولوا "
        "ليا شمن نهار يناسبكم ونحجز ليكم الوقت. — {conseiller}",
}

# Placeholders AUTORISÉS dans un message de relance (MRY12). Aucun chiffre
# (prix, kWc, économies) : ces valeurs restent dans le devis et la
# proposition, jamais dans un message automatique.
#
# Ordre fondateur du 08/09/2026 — les trois derniers sont la PREUVE de la
# touche `j4_preuve` : mois, ville et lien de page publique d'une
# `parametres.Realisation` RÉELLE, choisie côté serveur par
# `parametres.selectors.realisation_pour_lead`. Ce ne sont pas des chiffres
# commerciaux : ce sont les coordonnées d'un chantier existant que le client
# peut aller voir. Sans réalisation, ils restent vides et la phrase est OMISE
# (MRY13) — jamais un crochet à remplir à la main, jamais une preuve inventée.
# VISITE-CADENCE (15/09/2026) — `{date_visite}` est la date de la visite
# technique POSÉE sur la fiche (`Lead.visite_prevue_le`), rendue en français
# (« mardi 16 septembre »). Ce n'est pas un chiffre commercial : c'est un
# rendez-vous que le client a lui-même accepté. Sans date sur la fiche, la
# valeur reste VIDE et `_omettre_phrases_incompletes` retire la phrase entière
# (MRY13) — jamais un crochet, jamais une date approximative.
# CAD95 (21/09/2026) — `{lien_video_preuve}` : vidéo courte (30-60 s) EN PLUS
# du lien de la touche `j4_preuve`, même sélection serveur, même repli VIDE +
# phrase omise (MRY13) sans vidéo au catalogue.
# CAD96 (21/09/2026) — `{marque}` : le nom AFFICHÉ de la société
# (`parametres.CompanyProfile.nom`), résolu côté serveur — jamais une graphie
# de marque codée en dur dans un texte (garde SCA29). Remplace les trois
# graphies incohérentes qui coexistaient (majuscules seules, suivies de
# « Solutions », casse mixte suivie de « Solutions ») par UNE seule source,
# la société elle-même.
# CAD71 (21/09/2026) — `{lien_google}` : lien de la fiche Google (réglage
# société `CompanyProfile.lien_avis_google`), PAS le lien du devis.
# CAD127 (21/09/2026) — `{prescripteur}` : le nom de la personne qui a
# recommandé le prospect (résolu côté serveur depuis le parrainage
# enregistré ; aucun prénom codé en dur). `{mois_dossier}` : le mois où le
# prospect nous avait consultés, dérivé de la date de création de SA fiche.
# Les deux sont VIDES quand la donnée n'existe pas — leur phrase est alors
# OMISE (MRY13), jamais un crochet envoyé au client.
# CIQ500 (05/10/2026) — `{societe}` : la raison sociale du lead (`Lead.societe`,
# nettoyée). Vide ⇒ sa phrase est OMISE (MRY13) ; à n'utiliser que dans une
# phrase AUTONOME (la salutation reste civilité + prénom — CAD65).
PLACEHOLDERS_RELANCE = [
    "{civilite}", "{nom}", "{prenom}", "{ville}", "{reference}", "{lien}", "{lien_rdv}", "{date_validite}",
    "{conseiller}", "{mois_preuve}", "{ville_preuve}", "{lien_preuve}", "{puissance_preuve}", "{date_visite}",
    "{lien_video_preuve}", "{marque}", "{lien_google}", "{prescripteur}", "{mois_dossier}", "{societe}",
]

#: Les clés du moteur de relances (MRY12), dans l'ordre du fichier source.
CLES_RELANCE = [
    'identite',
    'appel_ouverture',
    'repondeur',
    # CAD67 — Appel 3 (relance J1) et Appel 6 (dernier, avant clôture).
    'appel_relance',
    'appel_dernier',
    'valeur_j1',
    'vocal_j3',
    'appel_dimanche',
    'je_classe_j7',
    'cloture_j14',
    'reveil_a2',
    'rappel_plus_tard',
    'stop_contact',
    'j1_pdf',
    # CAD98 — les trois scripts des « Appel de suivi » après devis, chacun
    # rangé à sa place dans la chronologie de la cadence (J2, J7, J11).
    'appel_suivi_j2',
    'j4_preuve',
    'j6_garanties',
    'appel_suivi_j7',
    'j9_validite',
    'appel_suivi_j11',
    'j13_dernier',
    'j14_pause',
    'dimanche_famille',
    'annonce_appel_reda',
    'offre_reda',
    'reveil_a1',
    'reveil_a3',
    'reveil_b',
    'avis_google',
    'parrainage',
    # VISITE-CADENCE — la visite technique proposée après le devis, puis
    # confirmée la veille.
    'visite_proposition',
    'visite_confirmation',
    # CAD151 — le débrief après le retour du technicien (envoi manuel, comme
    # `annonce_appel_reda`/`offre_reda` juste en dessous).
    'debrief_visite',
    # AGR414 — la visite de relevé du point d'eau (agricole, AVANT le devis).
    'visite_releve_point_eau',
    # CAD125 — dossiers institutionnels, posés par playbook de SEGMENT
    # (industriel/commercial et agricole), jamais par un barreau de cadence.
    'dossier_8221',
    'dossier_fda',
    # CAD127 — premier message par ORIGINE : « vous venez de remplir notre
    # formulaire » est faux pour la moitié des canaux. Clés ADDITIVES
    # (`unique_together (company, cle)` interdit une variante sur `identite`).
    'identite_reference',
    'identite_telephone',
    'identite_whatsapp_entrant',
    'identite_ancien_dossier',
    # CAD128 — le client DÉJÀ SIGNÉ qui redemande un devis : cadence courte,
    # texte propre. Jamais le protocole contact sur un client acquis.
    'deuxieme_affaire',
    # AGR534 — le résumé transmis à l'ASSOCIÉ (contact secondaire), geste
    # manuel avec l'accord du client (`leads/<id>/resume-associe/`).
    'resume_associe',
    # CIQ503 — l'accusé « en attente d'un accord » (texte de RÉPONSE,
    # `CLES_MESSAGE_REPONSE`), neutre de segment, crochets à compléter.
    'attente_accord_accuse',
    # CADV107 — réactivation des dormants (K3, K6 palier 1, K6 palier 2).
    'reactivation_k3',
    'reactivation_k6_p1',
    'reactivation_k6_p2',
    # 16/11/2026 — « Relancer le client pour ses pièces » (étape `pieces_recues`, lead pro).
    'relance_pieces',
    # 17/11/2026 — corrections de textes : l'appel d'ouverture par origine (+ client déjà
    # signé), un script par appel après devis (J28, J90), le réveil J30 en appel, et les
    # étapes du moteur qui n'avaient rien à dire.
    'appel_ouverture_reference',
    'appel_ouverture_telephone',
    'appel_ouverture_whatsapp_entrant',
    'appel_ouverture_ancien_dossier',
    'appel_ouverture_deuxieme_affaire',
    'appel_validite',
    'appel_dernier_suivi',
    'appel_reveil_devis',
    'appel_reveil_sans_devis',
    'message_creneau',
    'appel_rappel_convenu',
    'appel_planifier_visite',
]

#: CADV107 — les clés de réactivation : seule exception à la doctrine CAD62
#: « darija COMPLÈTE » — leur darija n'est pas encore écrite (CADM1, jamais une
#: traduction automatique) : `get_corps(..., 'darija')` retombe sur le FR.
CLES_REACTIVATION = ('reactivation_k3', 'reactivation_k6_p1', 'reactivation_k6_p2')

#: CAD60 (21/09/2026) — les textes à ENVOI MANUEL, hors cadence.
#:
#: Aucun des 10 barreaux après-devis ne les porte, et aucun ne les portera :
#: `offre_reda` contient trois blancs non calculables ([la raison réelle],
#: [montant en dirhams], [nouveau total TTC]) et l'appel du fondateur se
#: décide au cas par cas, après SA décision — jamais avant. Câbler un bouton
#: conditionnel serait de la sur-ingénierie ; la liste existe pour que l'écran
#: puisse DIRE « envoi manuel » au lieu de laisser chercher un bouton absent.
CLES_ENVOI_MANUEL = frozenset({
    'annonce_appel_reda', 'offre_reda',
    # CAD151 — le débrief après le retour du technicien : même doctrine,
    # aucun barreau de cadence ne le porte.
    'debrief_visite',
})

#: La phrase à afficher à côté de ces textes, au catalogue comme au guide.
MENTION_ENVOI_MANUEL = (
    'Envoi manuel, hors cadence, après la décision du fondateur — aucun '
    'bouton ne l’envoie.')


class MessageTemplate(models.Model):
    """Un modèle de message WhatsApp éditable, par entreprise et par clé.

    Deux variantes de langue : Français (`corps_fr`) et Darija (`corps_darija`).
    La Darija retombe sur le FR tant qu'elle est vide.
    """
    class Cle(models.TextChoices):
        DEVIS_UNIQUE = 'devis_unique', 'Devis (un seul)'
        DEVIS_MULTI_ENTETE = 'devis_multi_entete', 'Devis (plusieurs) — en-tête'
        DEVIS_MULTI_LIGNE = 'devis_multi_ligne', 'Devis (plusieurs) — ligne'
        FACTURE = 'facture', 'Facture'
        RELANCE = 'relance', 'Rappel de paiement'
        RELANCE_DEVIS = 'relance_devis', 'Relance de devis'  # AMSG37
        # XSAV4 — notifications client aux transitions du ticket SAV.
        TICKET_RECU = 'ticket_recu', 'Ticket SAV reçu'
        TICKET_PLANIFIE = 'ticket_planifie', 'Ticket SAV planifié'
        TICKET_RESOLU = 'ticket_resolu', 'Ticket SAV résolu'
        # XSTK22 — notifications client aux transitions de livraison.
        LIVRAISON_EN_TRANSIT = 'livraison_en_transit', 'Livraison en transit'
        LIVRAISON_LIVREE = 'livraison_livree', 'Livraison livrée'
        # XFSM6 — rappel client J-1 (RDV planifié demain, non confirmé).
        RAPPEL_RDV = 'rappel_rdv', 'Rappel de RDV (J-1)'
        # MRY12 — les clés du moteur de relances (textes validés dans
        # `docs/crm/messages_meryem.md`). PAS `visite_veille`/`visite_matin`/
        # `apres_visite` : aucun texte validé n'existe, on n'en invente pas.
        # VISITE-CADENCE (15/09/2026) — les deux clés de la visite, elles, ont
        # reçu leur texte validé du fondateur : elles sont donc seedées (voir
        # tout en bas de cette énumération).
        IDENTITE = 'identite', "Relance — identité (J0)"
        APPEL_OUVERTURE = 'appel_ouverture', "Relance — script d'appel d'ouverture (J0)"
        REPONDEUR = 'repondeur', "Relance — message sur répondeur"
        # CAD67 — Appel 3 (relance, J1) et Appel 6 (dernier, avant clôture).
        APPEL_RELANCE = 'appel_relance', "Relance — script d'appel 3 (J1)"
        APPEL_DERNIER = 'appel_dernier', "Relance — script du dernier appel (J4)"
        VALEUR_J1 = 'valeur_j1', "Relance — message de valeur (J2)"
        VOCAL_J3 = 'vocal_j3', "Relance — script du vocal (J3)"
        APPEL_DIMANCHE = 'appel_dimanche', "Relance — script d'appel du dimanche"
        JE_CLASSE_J7 = 'je_classe_j7', "Relance — « je classe ? » (J7)"
        CLOTURE_J14 = 'cloture_j14', "Relance — clôture (J14)"
        REVEIL_A2 = 'reveil_a2', "Réveil — lead jamais chiffré"
        RAPPEL_PLUS_TARD = 'rappel_plus_tard', "Réponse — rappelez-moi plus tard"
        STOP_CONTACT = 'stop_contact', "Réponse — ne me rappelez plus"
        J1_PDF = 'j1_pdf', "Après devis — le PDF s'ouvre bien ? (J1)"
        # CAD98 — scripts des trois « Appel de suivi » après devis.
        APPEL_SUIVI_J2 = (
            'appel_suivi_j2', "Après devis — script d'appel de suivi (J2)")
        J4_PREUVE = 'j4_preuve', "Après devis — chantier comparable (J4)"
        J6_GARANTIES = 'j6_garanties', "Après devis — garanties fabricants (J10)"
        APPEL_SUIVI_J7 = (
            'appel_suivi_j7', "Après devis — script d'appel de suivi (J7)")
        J9_VALIDITE = 'j9_validite', "Après devis — validité de la proposition (J9)"
        APPEL_SUIVI_J11 = (
            'appel_suivi_j11', "Après devis — script d'appel de décision (J14)")
        J13_DERNIER = 'j13_dernier', "Après devis — dernier message (J60)"
        J14_PAUSE = 'j14_pause', "Après devis — mise en pause (J14)"
        DIMANCHE_FAMILLE = 'dimanche_famille', "Après devis — dimanche famille"
        ANNONCE_APPEL_REDA = 'annonce_appel_reda', "Annonce de l'appel du fondateur"
        OFFRE_REDA = 'offre_reda', "Offre du fondateur (après sa décision)"
        REVEIL_A1 = 'reveil_a1', "Réveil — dormant avec devis"
        REVEIL_A3 = 'reveil_a3', "Réveil — dernière chance"
        REVEIL_B = 'reveil_b', "Réveil — saison des factures"
        AVIS_GOOGLE = 'avis_google', "Après signature — avis Google"
        PARRAINAGE = 'parrainage', "Après signature — parrainage"
        # VISITE-CADENCE — la visite technique est une ÉTAPE DU SUIVI, placée
        # APRÈS l'envoi du devis : on la PROPOSE pour verrouiller la
        # proposition, puis on la CONFIRME la veille.
        VISITE_PROPOSITION = (
            'visite_proposition',
            "Après devis — proposer la visite technique")
        VISITE_CONFIRMATION = (
            'visite_confirmation',
            "Visite — confirmation la veille")
        # CAD151 (23/09/2026) — le DÉBRIEF après le retour du technicien.
        # ENVOI MANUEL comme `annonce_appel_reda`/`offre_reda` (CAD60) : aucun
        # barreau de cadence ne le déclenche, c'est le rappel du responsable
        # sous 24-48 h que `apps.crm.services.reprendre_plan_apres_retour_visite`
        # documente déjà (note d'historique) qui s'en sert, au moment choisi.
        DEBRIEF_VISITE = (
            'debrief_visite',
            "Après visite — débrief avec le client (envoi manuel)")
        # AGR414 — la visite de relevé du point d'eau, proposée AVANT le devis
        # agricole, avec sa liste de préparation.
        VISITE_RELEVE_POINT_EAU = (
            'visite_releve_point_eau',
            "Pompage — proposer la visite de relevé du point d'eau")
        # CAD125 — dossiers institutionnels, par SEGMENT (playbook conditionné
        # sur `{type_installation}`), jamais un barreau de cadence.
        DOSSIER_8221 = (
            'dossier_8221',
            "Segment — dossier d'autoproduction 82-21 (industriel/commercial)")
        DOSSIER_FDA = (
            'dossier_fda',
            "Segment — dossier de subvention agricole (FDA)")
        # CAD127 — premier message selon l'ORIGINE réelle du lead.
        IDENTITE_REFERENCE = (
            'identite_reference',
            "Identité — lead venu par recommandation")
        IDENTITE_TELEPHONE = (
            'identite_telephone',
            "Identité — lead venu par téléphone ou en boutique")
        IDENTITE_WHATSAPP_ENTRANT = (
            'identite_whatsapp_entrant',
            "Identité — lead né d'un message entrant")
        IDENTITE_ANCIEN_DOSSIER = (
            'identite_ancien_dossier',
            "Identité — dossier ancien repris")
        # CAD128 — client déjà signé qui revient.
        DEUXIEME_AFFAIRE = (
            'deuxieme_affaire',
            "Identité — client déjà signé qui revient")
        # CAD176 (24/09/2026) — le seul barreau E-MAIL de la cadence
        # `generique` (historique, J+10) : sans clé, aucun texte ne se rendait.
        RELANCE_EMAIL_J10 = (
            'relance_email_j10',
            "Relance — e-mail générique (J10)")
        # AGR534 — le résumé de la proposition transmis à l'associé (contact
        # secondaire), avec l'accord du client : geste manuel, aucune cadence.
        RESUME_ASSOCIE = (
            'resume_associe',
            "Résumé de la proposition transmis à l'associé (avec accord)")
        # CIQ503 — l'accusé quand la décision attend un accord (comité,
        # direction, banque) : texte de RÉPONSE, crochets à compléter.
        ATTENTE_ACCORD_ACCUSE = (
            'attente_accord_accuse',
            "Réponse — en attente d'un accord (accusé)")
        # CADV107 — réactivation des dormants, par seau (D-CADV-8/11).
        REACTIVATION_K3 = 'reactivation_k3', "Réactivation — K3, après appel"
        REACTIVATION_K6_P1 = (
            'reactivation_k6_p1', "Réactivation — K6 palier 1, après appel")
        REACTIVATION_K6_P2 = (
            'reactivation_k6_p2', "Réactivation — K6 palier 2, demande d'origine")
        # 16/11/2026 — étape « Relancer le client pour ses pièces » (lead pro).
        RELANCE_PIECES = (
            'relance_pieces', "Relance — pièces du client (lead professionnel)")
        # 17/11/2026 — corrections de textes de la cadence de suivi.
        APPEL_OUVERTURE_REFERENCE = (
            'appel_ouverture_reference',
            "Relance — script d'appel d'ouverture, lead venu par recommandation (J0)")
        APPEL_OUVERTURE_TELEPHONE = (
            'appel_ouverture_telephone',
            "Relance — script d'appel d'ouverture, lead venu par téléphone ou en boutique (J0)")
        APPEL_OUVERTURE_WHATSAPP_ENTRANT = (
            'appel_ouverture_whatsapp_entrant',
            "Relance — script d'appel d'ouverture, lead né d'un message entrant (J0)")
        APPEL_OUVERTURE_ANCIEN_DOSSIER = (
            'appel_ouverture_ancien_dossier',
            "Relance — script d'appel d'ouverture, dossier ancien repris (J0)")
        APPEL_OUVERTURE_DEUXIEME_AFFAIRE = (
            'appel_ouverture_deuxieme_affaire',
            "Relance — script d'appel d'ouverture, client déjà signé qui revient")
        APPEL_VALIDITE = (
            'appel_validite', "Après devis — script d'appel de validité (J28)")
        APPEL_DERNIER_SUIVI = (
            'appel_dernier_suivi',
            "Après devis — script du dernier appel de suivi (J90)")
        APPEL_REVEIL_DEVIS = (
            'appel_reveil_devis',
            "Réveil — script d'appel, dormant avec devis (J30)")
        APPEL_REVEIL_SANS_DEVIS = (
            'appel_reveil_sans_devis',
            "Réveil — script d'appel, lead jamais chiffré (J30)")
        MESSAGE_CRENEAU = (
            'message_creneau', "Après l'appel — proposer un créneau (message)")
        APPEL_RAPPEL_CONVENU = (
            'appel_rappel_convenu', "Après l'appel — script du rappel convenu")
        APPEL_PLANIFIER_VISITE = (
            'appel_planifier_visite',
            "Visite — script d'appel pour planifier la visite")
        # 17/11/2026 — deux textes qui existaient déjà (ACVI51) mais que
        # Paramètres → Messages ne listait pas : la société ne pouvait pas les voir.
        PASSATION = (
            'passation',
            "Passation — le dossier change de conseiller (message au client)")
        APPEL_APRES_REPONSE = (
            'appel_apres_reponse',
            "Après l'appel — script de l'appel quand le client a répondu au message")

    company = models.ForeignKey(
        'authentication.Company',
        on_delete=models.CASCADE,  # on_delete: donnée propre à la société — supprimée avec elle (multi-tenant)
        related_name='message_templates',
    )
    cle = models.CharField(max_length=40, choices=Cle.choices)
    corps_fr = models.TextField(blank=True, default='')
    corps_darija = models.TextField(blank=True, default='')
    # ── NTI18N26 — au-delà de fr/darija : anglais + arabe CLASSIQUE ─────────
    # Additifs, vides par défaut (comportement historique inchangé tant
    # qu'aucune société ne les renseigne). `corps_ar` est l'arabe standard
    # (MSA), DISTINCT de `corps_darija` (arabe dialectal marocain) déjà
    # existant — deux registres différents, jamais confondus.
    corps_en = models.TextField(blank=True, default='')
    corps_ar = models.TextField(blank=True, default='')

    class Meta:
        unique_together = [('company', 'cle')]
        ordering = ['cle']

    def __str__(self):
        return f'{self.company_id}:{self.cle}'

    @classmethod
    def get_corps(cls, company, cle, langue='fr'):
        return garder_le_sens(cls._corps_saisi(company, cle, langue))

    @classmethod
    def _corps_saisi(cls, company, cle, langue):
        """Corps du message pour (company, cle, langue), défaut si absent.

        MRY12 — la Darija a son PROPRE défaut validé
        (``MESSAGE_TEMPLATE_DEFAULTS_DARIJA``) : ``row.corps_darija`` prime
        s'il est renseigné ; sinon le défaut Darija de la clé s'il existe ;
        sinon seulement la chaîne FR (``row.corps_fr`` puis le défaut FR) —
        jamais une traduction automatique.

        NTI18N26 — ``en``/``ar`` (arabe standard, distinct de la Darija) :
        même patron que la Darija, mais SANS défaut dédié (aucun texte validé
        n'existe pour ces deux langues) — un corps EN/AR non renseigné par la
        société retombe directement sur le FR (jamais un échec silencieux
        visible côté client : une chaîne non-vide est toujours renvoyée).
        L'appelant résout `langue` via la même priorité que NTI18N4
        (`apps.parametres.i18n_resolver.resolve_langue_sortie` — langue du
        client d'abord).
        """
        row = cls.objects.filter(company=company, cle=cle).first()
        default = MESSAGE_TEMPLATE_DEFAULTS.get(cle, '')
        corps_fr = row.corps_fr if row is not None else ''
        corps_darija = row.corps_darija if row is not None else ''
        if langue == 'darija':
            if corps_darija.strip():
                return corps_darija
            default_darija = MESSAGE_TEMPLATE_DEFAULTS_DARIJA.get(cle)
            if default_darija:
                return default_darija
        elif langue in ('en', 'ar') and row is not None:
            corps_langue = row.corps_en if langue == 'en' else row.corps_ar
            if corps_langue.strip():
                return corps_langue
        return corps_fr.strip() or default


# ── CAD126 (21/09/2026) — VARIANTES DE SEGMENT, PAR EXCEPTION ──────────────
#
# Les 27 textes sont 100 % résidentiels : « vos panneaux posés sur votre
# toit » (`valeur_j1`, `reveil_a1`, `reveil_a3`), « la décision se prend en
# famille » (`dimanche_famille`), « orientation du toit, charpente »
# (`visite_proposition`/`visite_confirmation`). Pour un pompage agricole il
# n'y a littéralement pas de toit, et `valeur_j1` demande « votre facture »,
# sans objet pour une exploitation au butane. Pour un industriel, « en
# famille » ne correspond à aucun processus d'achat — et le round 2 précise
# le vrai défaut : `dimanche_famille` EST filtré par l'étiquette « décision à
# plusieurs », donc c'est un industriel TAGUÉ qui reçoit « en famille ».
#
# Modèle : le dictionnaire darija ci-dessus — dict SÉPARÉ, repli sur le FR
# quand la clé est absente. On ne fabrique PAS une matrice 27 × langues ×
# segments : seules les clés qui MENTENT ont une variante. AGR511 (D-AGR-11,
# 02/10/2026) : le POMPAGE a AUSSI ses variantes darija
# (`MESSAGE_TEMPLATE_VARIANTES_SEGMENT_DARIJA`, dict séparé), traduites phrase
# par phrase du FR validé — jamais une traduction automatique — et marquées
# « relecture native Reda à faire », sans bloquer l'envoi. Le B2B darija n'a
# toujours aucune variante (hors périmètre AGR) : il garde le texte darija de
# base.
#
# Un texte que la société a PERSONNALISÉ n'est jamais remplacé par une
# variante (même règle que `_REVEIL_CLES_SEEDEES`) : la variante ne s'applique
# qu'au texte encore au catalogue d'origine.

#: Les segments qui ont des variantes. Clés de `crm.Lead.TypeInstallation`,
#: reprises en littéral (ce module ne dépend d'aucun modèle du CRM).
SEGMENT_POMPAGE = 'agricole'
SEGMENTS_B2B = ('industriel', 'commercial')

#: `{segment: {cle: texte FR}}`. Une clé absente = le texte de base.
MESSAGE_TEMPLATE_VARIANTES_SEGMENT = {
    # Pompage agricole : pas de toit, pas de facture d'électricité (butane),
    # pas de « chez vous » — le chantier est au bord d'un forage.
    'agricole': {
        # AGR510 (02/10/2026) — deux gestes seulement (plaque de la pompe +
        # localisation du point d'eau), aucune promesse d'économie : aucun
        # calcul d'économie agricole n'est encore servi sur le devis.
        'valeur_j1':
            "Bonjour {civilite} {prenom}, je n'ai pas réussi à vous joindre. Pour préparer votre étude, deux gestes "
            "suffisent : une photo de la plaque de votre pompe (ou de celle que vous visez) et la localisation "
            "WhatsApp du point d'eau. Je vous envoie ensuite l'installation adaptée et son chiffrage. Quel moment "
            "vous arrange pour un appel de cinq minutes ?",
        # AGR510 — « je vous refais le chiffrage à jour » : ni vue 3D d'un
        # champ (non vérifiée), ni économie promise.
        'reveil_a1':
            "Bonjour {civilite} {prenom}, c'est {conseiller} de {marque}. Vous aviez reçu un devis de pompage solaire "
            "chez nous. Si le projet revient d'actualité, je vous refais le chiffrage à jour — c'est gratuit, sans "
            "engagement. Je m'en occupe ? (Je dois juste confirmer l'emplacement du point d'eau.) Répondez STOP et je "
            "n'insiste plus.",
        'reveil_a3':
            "Bonjour {civilite} {prenom}, {conseiller} de {marque}. Je ne veux pas insister : si le projet n'est plus "
            "d'actualité, je ferme votre dossier, aucun souci. Avant ça, une dernière chose qui aide souvent à "
            "décider : je vous refais le chiffrage à jour de votre installation de pompage. Je vous le prépare, ou je "
            "classe le dossier ? Répondez STOP et je n'insiste plus.",
        # AGR510 — un exploitant au butane n'a pas de facture : on demande la
        # plaque de la pompe et ce qu'elle consomme aujourd'hui.
        'reveil_a2':
            "Bonjour {civilite} {prenom}, {conseiller} de {marque}. Il y a un mois, vous vous renseigniez sur le "
            "pompage solaire. Si le projet revient d'actualité, je reprends votre dossier là où on l'a laissé : une "
            "photo de la plaque de votre pompe, et dites-moi ce qu'elle consomme aujourd'hui (butane, gasoil ou "
            "électricité). Je vous envoie ensuite le chiffrage à jour. Répondez STOP et je n'insiste plus.",
        # AGR510 — crochets [jour]/[heure] conservés (CAD69).
        'rappel_plus_tard':
            "Très bien, je vous rappelle [jour] à [heure]. D'ici là, si vous pouvez prendre en photo la plaque de "
            "votre pompe, cela m'aide à préparer le chiffrage.",
        'debrief_visite':
            "Bonjour {civilite} {prenom}, {conseiller} de {marque}. Je vous appelle après le passage de notre "
            "technicien sur votre exploitation : qu'avez-vous pensé de sa visite, et reste-t-il des questions avant "
            "qu'on avance ensemble ?",
        # AGR510 — une station de pompage, jamais un toit « comparable à la
        # vôtre » ; sans la phrase sur le suivi temps réel (non garantie).
        'j4_preuve':
            "Voici une station de pompage solaire que nous avons posée en {mois_preuve} à {ville_preuve} : "
            "{lien_preuve}. Puissance installée : {puissance_preuve} kWc. Petite vidéo du chantier : "
            "{lien_video_preuve}.",
        # Une exploitation se décide souvent à plusieurs — associés, frères,
        # coopérative — pas nécessairement « en famille » : formulation
        # neutre, même chaleur, aucune supposition sur qui décide.
        'dimanche_famille':
            "Bonjour {civilite} {prenom}, {conseiller} de {marque}. Je sais que la décision se prend à plusieurs. Si "
            "vous en parlez ce week-end, je peux vous envoyer la page résumé (une page, les chiffres clés) pour la "
            "partager, ou vous appeler à deux ou trois dimanche après 17 h, comme vous préférez.",
        'visite_proposition':
            "Pour verrouiller votre proposition, on peut passer sur place pour la vérification technique gratuite : "
            "le technicien vient mesurer le niveau et le débit de l'eau, confirme l'emplacement des panneaux, les "
            "caractéristiques du forage et le coffret électrique, et répond à toutes vos questions sur place. Ça ne "
            "vous engage à rien. Dites-moi le jour qui vous arrange cette semaine et je bloque le créneau. — "
            "{conseiller}",
        'visite_confirmation':
            "Bonjour, on confirme la visite technique prévue {date_visite} sur votre exploitation. Le technicien "
            "vérifie l'emplacement des panneaux, le forage et le coffret électrique. Pour qu'un seul passage suffise, "
            "merci de prévoir : l'accès au puits ou au forage ; la plaque de votre pompe actuelle, bien visible ; vos "
            "derniers reçus ou bouteilles de butane ou de gasoil ; l'autorisation de l'Agence du bassin hydraulique "
            "(ABH) et le compteur d'eau, s'ils existent. Votre présence est importante : c'est l'occasion de répondre "
            "à toutes vos questions sur place. En cas d'empêchement, répondez-moi ici et on recale le passage. — "
            "{conseiller}",
    },
    # Industriel / commercial : on parle à une ORGANISATION. « En famille »
    # ne décrit aucun processus d'achat B2B ; le site n'est pas « chez vous ».
    'industriel': {
        # CIQ501 (05/10/2026) — base PARTAGÉE commercial + industriel : ni
        # « une photo suffit », ni vue des bâtiments, ni 3D promise (non
        # vérifiées pour le C&I), ni « chez vous », ni « voisin, frère », ni
        # récompense. `{societe}` n'apparaît que dans une phrase AUTONOME :
        # sans raison sociale, elle est omise (MRY13) et le message reste
        # complet. ✎ Textes à valider par Reda (manuel), sans bloquer.
        'valeur_j1':
            "Bonjour {civilite} {prenom}, je n'ai pas réussi à vous joindre. Je prépare l'étude solaire de {societe}. "
            "Pour que l'estimation soit juste, j'ai besoin de vos factures d'électricité des 12 derniers mois (ou de "
            "vos relevés de consommation) et de l'adresse du site : je vous prépare ensuite l'étude, avec l'économie "
            "estimée. Quel moment vous arrange pour un appel de cinq minutes ?",
        'reveil_a1':
            "Bonjour {civilite} {prenom}, c'est {conseiller} de {marque}. Vous aviez reçu une étude solaire chez "
            "nous. Si le projet revient d'actualité, je vous refais l'étude à jour — c'est gratuit, sans engagement. "
            "Je m'en occupe ? (Je dois juste confirmer l'adresse du site.) Répondez STOP et je n'insiste plus.",
        'reveil_a2':
            "Bonjour {civilite} {prenom}, {conseiller} de {marque}. Il y a un mois, vous vous renseigniez sur le "
            "solaire. Si le projet revient d'actualité, je reprends votre dossier là où on l'a laissé : vos factures "
            "d'électricité des 12 derniers mois (ou vos relevés de consommation), et je vous envoie l'estimation à "
            "jour. Répondez STOP et je n'insiste plus.",
        'reveil_a3':
            "Bonjour {civilite} {prenom}, {conseiller} de {marque}. Je ne veux pas insister : si le projet n'est plus "
            "d'actualité, je ferme votre dossier, aucun souci. Avant ça, une dernière chose qui aide souvent à "
            "décider : je vous refais l'étude à jour. Je vous la prépare, ou je classe le dossier ? Répondez STOP et "
            "je n'insiste plus.",
        # CIQ501 — crochets [jour]/[heure] conservés (CAD69).
        'rappel_plus_tard':
            "Très bien, je vous rappelle [jour] à [heure]. D'ici là, si vous avez sous la main vos factures "
            "d'électricité des 12 derniers mois (ou vos relevés de consommation), elles m'aident à préparer "
            "l'estimation.",
        # CIQ501 — une installation PROFESSIONNELLE, jamais « comparable à la
        # vôtre » ; sans la phrase sur le suivi en temps réel (non garantie).
        'j4_preuve':
            "Voici une installation professionnelle que nous avons posée en {mois_preuve} à {ville_preuve} : "
            "{lien_preuve}. Puissance installée : {puissance_preuve} kWc. Petite vidéo du chantier : "
            "{lien_video_preuve}.",
        # CIQ501 — convention 9 : AUCUNE récompense, jamais « voisin, frère ».
        'parrainage':
            "Si une autre entreprise de votre entourage, ou un autre site de votre groupe, réfléchit au solaire, vous "
            "pouvez lui envoyer votre lien de parrainage ; elle aura la même étude gratuite.",
        'debrief_visite':
            "Bonjour {civilite} {prenom}, {conseiller} de {marque}. Je vous appelle après le passage de notre "
            "technicien sur votre site : qu'avez-vous pensé de sa visite, et reste-t-il des questions avant qu'on "
            "avance ensemble ?",
        'dimanche_famille':
            "Bonjour {civilite} {prenom}, {conseiller} de {marque}. Je sais que la décision se prend à plusieurs. Si "
            "vous en parlez avec votre équipe, je peux vous envoyer la page résumé (une page, les chiffres clés) pour "
            "la partager, ou nous réunir à deux ou trois au moment qui vous arrange, comme vous préférez.",
        'visite_proposition':
            "Pour verrouiller votre proposition, on peut passer sur votre site pour la vérification technique "
            "gratuite : le technicien confirme l'orientation et la structure des bâtiments ainsi que le tableau "
            "électrique, et répond à toutes les questions de votre équipe sur place. Ça ne vous engage à rien. "
            "Dites-moi le jour qui vous arrange cette semaine et je bloque le créneau. — {conseiller}",
        'visite_confirmation':
            "Bonjour, on confirme la visite technique prévue {date_visite} sur votre site. Le technicien vérifie la "
            "structure des bâtiments et le tableau électrique — prévoyez l'accès au local technique. La présence d'un "
            "responsable est importante : c'est l'occasion de répondre à toutes les questions sur place. En cas "
            "d'empêchement, répondez-moi ici et on recale le passage. — {conseiller}",
        # CIQ503 (05/10/2026) — le résumé est présenté « pour votre direction
        # ou votre comité » ; `{societe}` dans une phrase AUTONOME (omise sans
        # raison sociale, MRY13). Aucun chiffre, aucune liste de pièces.
        'resume_associe':
            "Bonjour, je vous transmets, avec l'accord de notre client, le résumé de la proposition solaire préparée "
            "par {marque}, pour votre direction ou votre comité : {lien}. Elle concerne le projet de {societe}. Vous "
            "pouvez la consulter et me poser vos questions ici. — {conseiller}",
    },
}
# AGR511 (Groupe AGR, 02/10/2026 ; D-AGR-11) — VARIANTES DARIJA du pompage.
# `{segment: {cle: texte darija}}`, dict SÉPARÉ du FR : exactement les clés
# agricoles d'AGR510 (+ `dimanche_famille`, `visite_confirmation`). Chaque
# texte est traduit phrase par phrase du FR validé (aucune promesse ajoutée,
# aucun chiffre ajouté, jamais une traduction automatique) ; source dans
# `docs/crm/messages_meryem.md` (lignes `POMPAGE DARIJA : `). RELECTURE NATIVE
# REDA À FAIRE (tâche manuelle) — sans bloquer l'envoi. Ni « فاتورة »
# (facture), ni « السطح » (toit), ni « العائلة » (famille). Une clé absente =
# le texte darija de base. CIQ504 ajoute la darija B2B (entrée `industriel`,
# partagée avec le commercial) sur le même patron.
MESSAGE_TEMPLATE_VARIANTES_SEGMENT_DARIJA = {
    'agricole': {
        'valeur_j1':
            "السلام عليكم {civilite} {prenom}، حاولت نعيط ليكم ولكن ما لقيتكمش. باش نوجد الدراسة ديالكم، كافيين جوج "
            "حوايج: تصويرة ديال البلاكة ديال البومبة ديالكم (ولا ديال البومبة اللي باغيين) واللوكاليزاسيون ديال نقطة "
            "الما على الواتساب. من بعد نصيفط ليكم التجهيزة المناسبة والحساب ديال الثمن ديالها. شمن وقت يناسبكم باش "
            "نعيط ليكم خمس دقايق؟",
        'reveil_a1':
            "السلام عليكم {civilite} {prenom}، أنا {conseiller} من {marque}. كنتو توصلتو بعرض ديال الضخ بالطاقة "
            "الشمسية عندنا. إلا رجع المشروع كيهمكم، نعاود ليكم الحساب ديال الثمن محين — بلاش، بلا ما تلتزمو بوالو. "
            "نتكلف بيه؟ (خاصني غير نتأكد من البلاصة ديال نقطة الما.) جاوبو STOP وما نلحوش عليكم.",
        'reveil_a2':
            "السلام عليكم {civilite} {prenom}، {conseiller} من {marque}. هادي شهر كنتو كتسولو على الضخ بالطاقة "
            "الشمسية. إلا رجع المشروع كيهمكم، غادي نكمل الملف ديالكم من فين وقفنا: تصويرة ديال البلاكة ديال البومبة "
            "ديالكم، وقولوا ليا شنو كتستهلك دابا (البوطا، المازوط ولا الضو). من بعد نصيفط ليكم الحساب ديال الثمن "
            "محين. جاوبو STOP وما نلحوش عليكم.",
        'reveil_a3':
            "السلام عليكم {civilite} {prenom}، {conseiller} من {marque}. ما بغيتش نلح: إلا ماشي مازال كيهمكم المشروع، "
            "نسد ليكم الملف، بلا مشكل. قبل هادشي، شي حاجة كتعاون بزاف باش تقرر: نعاود ليكم الحساب ديال الثمن محين "
            "ديال التجهيزة ديال الضخ ديالكم. نوجدو ليكم، ولا نسد الملف؟ جاوبو STOP وما نلحوش عليكم.",
        'rappel_plus_tard':
            "واخا، غادي نعيط ليكم [النهار] على [الساعة]. وحتى لذاك الوقت، إلا قدرتو تصورو البلاكة ديال البومبة "
            "ديالكم، غادي تعاونني نوجد الحساب ديال الثمن.",
        'dimanche_famille':
            "السلام عليكم {civilite} {prenom}، {conseiller} من {marque}. عارفة بلي القرار كيتاخد بين أكثر من واحد. "
            "إلا غادي تهضرو عليه هاد الويكاند، نقدر نصيفط ليكم ورقة الملخص (صفحة وحدة فيها الأرقام المهمة) باش "
            "تشاركوها، ولا نعيط ليكم نهار الحد من بعد 5 ديال العشية وتكونو جوج ولا تلاتة، كيف ما بغيتو.",
        'visite_proposition':
            "باش نثبتو ليكم العرض، نقدرو نجيو للبلاصة لزيارة تقنية بلا فلوس: التقني كيجي يقيس المستوى ديال الما "
            "والصبيب ديالو، كيتأكد من البلاصة ديال الألواح، من الخصائص ديال البير ومن الكوفري ديال الضو، وكيجاوب على "
            "كل الأسئلة ديالكم فعين المكان. ما كتلزمكم بوالو. قولوا ليا شمن نهار يناسبكم هاد السيمانة ونحجز ليكم "
            "الوقت. — {conseiller}",
        'visite_confirmation':
            "السلام عليكم، كنأكدو ليكم الزيارة التقنية المبرمجة {date_visite} ف الفيرمة ديالكم. التقني غادي يشوف "
            "البلاصة ديال الألواح، البير والكوفري ديال الضو — وجدو ليه الوصول لنقطة الما. الحضور ديالكم مهم: هي "
            "الفرصة باش نجاوبو على جميع الأسئلة ديالكم فعين المكان. إلا طرا ليكم شي مانع، جاوبوني هنا ونعاودو نبرمجو "
            "الزيارة. — {conseiller}",
        'j4_preuve':
            "هادي محطة ديال الضخ بالطاقة الشمسية ركبناها ف {mois_preuve} ف {ville_preuve} : {lien_preuve}. القوة "
            "المركبة: {puissance_preuve} kWc. فيديو صغير ديال الشانطي: {lien_video_preuve}.",
        'debrief_visite':
            "السلام عليكم {civilite} {prenom}، {conseiller} من {marque}. كنعيط ليكم من بعد ما جا التقني ديالنا "
            "للفيرمة ديالكم: شنو رايكم فالزيارة ديالو، وواش بقا عندكم شي سؤال قبل ما نكملو مع بعضياتنا؟",
    },
    # CIQ504 (05/10/2026) — darija B2B, base PARTAGÉE commercial + industriel
    # (même dict, lu aussi par le commercial — voir l'alias plus bas). Chaque
    # texte est traduit phrase par phrase de la variante FR B2B validée
    # (CAD126/CIQ501) : ni « فاتورة الضو » (la facture du ménage), ni
    # « العائلة » (famille), ni « السطح » (toit). Source : lignes
    # `B2B DARIJA : ` de `docs/crm/messages_meryem.md`. RELECTURE NATIVE À
    # FAIRE (tâche manuelle) — sans bloquer l'envoi. Un `corps_darija`
    # personnalisé par la société n'est jamais remplacé (règle d'AGR511).
    'industriel': {
        'valeur_j1':
            "السلام عليكم {civilite} {prenom}، حاولت نعيط ليكم ولكن ما لقيتكمش. كنوجد الدراسة ديال الطاقة الشمسية "
            "ديال {societe}. باش يكون التقدير مضبوط، خاصني الفواتير ديال الكهرباء ديال 12 الشهر اللخرين (ولا الكشوفات "
            "ديال الاستهلاك ديالكم) والعنوان ديال الموقع: من بعد نوجد ليكم الدراسة، مع الاقتصاد المقدر. شمن وقت "
            "يناسبكم باش نعيط ليكم خمس دقايق؟",
        'reveil_a1':
            "السلام عليكم {civilite} {prenom}، أنا {conseiller} من {marque}. كنتو توصلتو بدراسة ديال الطاقة الشمسية "
            "عندنا. إلا رجع المشروع كيهمكم، نعاود ليكم الدراسة محينة — بلاش، بلا ما تلتزمو بوالو. نتكلف بيها؟ (خاصني "
            "غير نتأكد من العنوان ديال الموقع.) جاوبو STOP وما نلحوش عليكم.",
        'reveil_a2':
            "السلام عليكم {civilite} {prenom}، {conseiller} من {marque}. هادي شهر كنتو كتسولو على الطاقة الشمسية. إلا "
            "رجع المشروع كيهمكم، غادي نكمل الملف ديالكم من فين وقفنا: الفواتير ديال الكهرباء ديال 12 الشهر اللخرين "
            "(ولا الكشوفات ديال الاستهلاك ديالكم)، ونصيفط ليكم التقدير محين. جاوبو STOP وما نلحوش عليكم.",
        'reveil_a3':
            "السلام عليكم {civilite} {prenom}، {conseiller} من {marque}. ما بغيتش نلح: إلا ماشي مازال كيهمكم المشروع، "
            "نسد ليكم الملف، بلا مشكل. قبل هادشي، شي حاجة كتعاون بزاف باش تقرر: نعاود ليكم الدراسة محينة. نوجدها "
            "ليكم، ولا نسد الملف؟ جاوبو STOP وما نلحوش عليكم.",
        'rappel_plus_tard':
            "واخا، غادي نعيط ليكم [النهار] على [الساعة]. وحتى لذاك الوقت، إلا كانو عندكم الفواتير ديال الكهرباء ديال "
            "12 الشهر اللخرين (ولا الكشوفات ديال الاستهلاك ديالكم)، غادي يعاونوني نوجد التقدير.",
        'dimanche_famille':
            "السلام عليكم {civilite} {prenom}، {conseiller} من {marque}. عارفة بلي القرار كيتاخد بين أكثر من واحد. "
            "إلا غادي تهضرو عليه مع الفريق ديالكم، نقدر نصيفط ليكم ورقة الملخص (صفحة وحدة فيها الأرقام المهمة) باش "
            "تشاركوها، ولا نتلاقاو جوج ولا تلاتة ف الوقت اللي يناسبكم، كيف ما بغيتو.",
        'visite_proposition':
            "باش نثبتو ليكم العرض، نقدرو نجيو للموقع ديالكم لزيارة تقنية بلا فلوس: التقني كيتأكد من الاتجاه والهيكل "
            "ديال البنايات ومن التابلو ديال الضو، وكيجاوب على كل الأسئلة ديال الفريق ديالكم فعين المكان. ما كتلزمكم "
            "بوالو. قولوا ليا شمن نهار يناسبكم هاد السيمانة ونحجز ليكم الوقت. — {conseiller}",
        'visite_confirmation':
            "السلام عليكم، كنأكدو ليكم الزيارة التقنية المبرمجة {date_visite} ف الموقع ديالكم. التقني غادي يشوف "
            "الهيكل ديال البنايات والتابلو ديال الضو — وجدو ليه الوصول للمحل التقني. الحضور ديال شي مسؤول مهم: هي "
            "الفرصة باش نجاوبو على جميع الأسئلة فعين المكان. إلا طرا ليكم شي مانع، جاوبوني هنا ونعاودو نبرمجو "
            "الزيارة. — {conseiller}",
        'j4_preuve':
            "هادي تجهيزة مهنية ركبناها ف {mois_preuve} ف {ville_preuve} : {lien_preuve}. القوة المركبة: "
            "{puissance_preuve} kWc. فيديو صغير ديال الشانطي: {lien_video_preuve}.",
        'debrief_visite':
            "السلام عليكم {civilite} {prenom}، {conseiller} من {marque}. كنعيط ليكم من بعد ما جا التقني ديالنا للموقع "
            "ديالكم: شنو رايكم فالزيارة ديالو، وواش بقا عندكم شي سؤال قبل ما نكملو مع بعضياتنا؟",
        'parrainage':
            "إلا كانت شي شركة أخرى قريبة منكم، ولا شي موقع آخر ديال المجموعة ديالكم، كتفكر ف الطاقة الشمسية، تقدرو "
            "تصيفطو ليها الرابط ديال الرعاية ديالكم؛ غادي تكون عندها نفس الدراسة بلاش.",
    },
}
# CIQ504 — le commercial lit EXACTEMENT la darija B2B de l'industriel (même
# patron que le dict FR) : une correction sur l'un vaut pour l'autre.
MESSAGE_TEMPLATE_VARIANTES_SEGMENT_DARIJA['commercial'] = (
    MESSAGE_TEMPLATE_VARIANTES_SEGMENT_DARIJA['industriel'])

# Le commercial partage EXACTEMENT les textes de l'industriel : même
# organisation, même processus d'achat. Un dict partagé plutôt que recopié —
# une correction sur l'un vaut pour l'autre, par construction.
MESSAGE_TEMPLATE_VARIANTES_SEGMENT['commercial'] = (
    MESSAGE_TEMPLATE_VARIANTES_SEGMENT['industriel'])

# 17/11/2026 — variantes de SEGMENT des appels de réveil et du dernier appel de suivi
# (posées AVANT `CLES_VARIANTES_SEGMENT`, calculée plus bas) : « sur votre toit, en 3D » ne se
# dit pas à un pompage ni à une entreprise (CAD126) — chaque variante est faite
# UNIQUEMENT des phrases de la variante `reveil_a1`/`reveil_a2` du segment, de
# « — c'est un appel commercial » et de la question de `reveil_b`.
MESSAGE_TEMPLATE_VARIANTES_SEGMENT['agricole'].update({
    'appel_reveil_devis':
        "Bonjour {civilite} {prenom}, c'est {conseiller} de {marque} — c'est un appel commercial. Vous aviez reçu "
        "un devis de pompage solaire chez nous. Si le projet revient d'actualité, je vous refais le chiffrage à "
        "jour — c'est gratuit, sans engagement. Votre projet est-il toujours d'actualité ?",
    'appel_reveil_sans_devis':
        "Bonjour {civilite} {prenom}, {conseiller} de {marque} — c'est un appel commercial. Il y a un mois, vous "
        "vous renseigniez sur le pompage solaire. Votre projet est-il toujours d'actualité ?",
    # `appel_dernier_suivi` : seul « l'estimation à jour » change, pour le mot de
    # la variante `reveil_a2` du segment.
    'appel_dernier_suivi':
        "Bonjour {civilite} {prenom}, {conseiller} de {marque}. Je ne veux pas insister : dites-moi si le projet est "
        "toujours d'actualité, et si non, je vous laisse tranquille. Si le projet reprend, je vous envoie le "
        "chiffrage à jour.",
})
# `industriel` est partagé avec `commercial` (même dict, voir plus haut).
MESSAGE_TEMPLATE_VARIANTES_SEGMENT['industriel'].update({
    'appel_reveil_devis':
        "Bonjour {civilite} {prenom}, c'est {conseiller} de {marque} — c'est un appel commercial. Vous aviez reçu "
        "une étude solaire chez nous. Si le projet revient d'actualité, je vous refais l'étude à jour — c'est "
        "gratuit, sans engagement. Votre projet est-il toujours d'actualité ?",
    'appel_dernier_suivi':
        "Bonjour {civilite} {prenom}, {conseiller} de {marque}. Je ne veux pas insister : dites-moi si le projet est "
        "toujours d'actualité, et si non, je vous laisse tranquille. Si le projet reprend, je vous envoie l'étude à "
        "jour.",
})
MESSAGE_TEMPLATE_VARIANTES_SEGMENT_DARIJA['agricole'].update({
    'appel_reveil_devis':
        "السلام عليكم {civilite} {prenom}، أنا {conseiller} من {marque} — هادا اتصال تجاري. كنتو توصلتو بعرض ديال "
        "الضخ بالطاقة الشمسية عندنا. إلا رجع المشروع كيهمكم، نعاود ليكم الحساب ديال الثمن محين — بلاش، بلا ما "
        "تلتزمو بوالو. واش المشروع ديالكم مازال كيهمكم؟",
    'appel_reveil_sans_devis':
        "السلام عليكم {civilite} {prenom}، {conseiller} من {marque} — هادا اتصال تجاري. هادي شهر كنتو كتسولو على "
        "الضخ بالطاقة الشمسية. واش المشروع ديالكم مازال كيهمكم؟",
})
MESSAGE_TEMPLATE_VARIANTES_SEGMENT_DARIJA['industriel'].update({
    'appel_reveil_devis':
        "السلام عليكم {civilite} {prenom}، أنا {conseiller} من {marque} — هادا اتصال تجاري. كنتو توصلتو بدراسة ديال "
        "الطاقة الشمسية عندنا. إلا رجع المشروع كيهمكم، نعاود ليكم الدراسة محينة — بلاش، بلا ما تلتزمو بوالو. واش "
        "المشروع ديالكم مازال كيهمكم؟",
})

# ── CIQ520 (06/10/2026) — base B2B PARTAGÉE + SURCHARGES COMMERCIALES ────
#
# Le commercial EST, par défaut, l'objet industriel (base B2B ci-dessus). Un
# patron de commerce qui décide seul, des murs loués, une saisonnalité :
# autant de cas où le commercial pourra recevoir un texte à LUI sans changer
# celui de l'industriel. Ces deux dicts sont VIDES aujourd'hui — remplis par
# Reda APRÈS les premières mesures (CIQ518), jamais par hypothèse (aucune
# supposition sur l'hôtellerie ou la location n'est écrite dans un texte).
# Une clé présente ici remplace la base B2B pour le SEUL commercial ; absente,
# la base B2B s'applique. Le guide réserve la ligne ``COMMERCIAL : `` (et
# ``COMMERCIAL DARIJA : ``) sous chaque clé surchargée (convention 9).
MESSAGE_TEMPLATE_SURCHARGES_COMMERCIAL = {}
MESSAGE_TEMPLATE_SURCHARGES_COMMERCIAL_DARIJA = {}

#: Les clés qui MENTENT au résidentiel près — celles qui ont une variante.
#: Sert au test paramétré et à l'écran qui voudra signaler « texte adapté ».
CLES_VARIANTES_SEGMENT = frozenset(
    cle
    for textes in MESSAGE_TEMPLATE_VARIANTES_SEGMENT.values()
    for cle in textes
)


def variante_segment(cle, type_installation, langue='fr'):
    """Le texte adapté à CE segment dans CETTE langue, ou ``None`` (repli).

    ``langue='fr'`` lit ``MESSAGE_TEMPLATE_VARIANTES_SEGMENT`` ;
    ``langue='darija'`` lit ``MESSAGE_TEMPLATE_VARIANTES_SEGMENT_DARIJA``
    (AGR511) ; toute autre langue (``en``, ``ar``) n'a aucune variante.
    Tolérant : un segment inconnu, vide ou résidentiel n'a jamais de variante.
    """
    segment = (type_installation or '').strip()
    if not segment:
        return None
    langue = (langue or 'fr').strip()
    if langue == 'fr':
        table = MESSAGE_TEMPLATE_VARIANTES_SEGMENT
        surcharges = MESSAGE_TEMPLATE_SURCHARGES_COMMERCIAL
    elif langue == 'darija':
        table = MESSAGE_TEMPLATE_VARIANTES_SEGMENT_DARIJA
        surcharges = MESSAGE_TEMPLATE_SURCHARGES_COMMERCIAL_DARIJA
    else:
        return None
    # CIQ520 — la surcharge commerciale d'abord, sinon la base B2B.
    if segment == 'commercial' and cle in surcharges:
        return surcharges[cle]
    return table.get(segment, {}).get(cle)


# ── CIQ502 (05/10/2026) — FORME E-MAIL (objet + corps) DES TOUCHES ────────
#
# Le seul texte e-mail du catalogue était `relance_email_j10` (barreau
# historique de la cadence générique). Les sept touches WhatsApp du suivi
# après devis et `reveil_a2`/`reveil_a3` n'avaient qu'un texte WhatsApp
# (« Répondez STOP », « ici ») — or un acheteur B2B transmet un e-mail et sa
# pièce jointe à sa direction ou à sa banque (convention 8 : contact sur fixe
# avec une adresse e-mail ⇒ la touche part en e-mail, règle de DONNÉE).
#
# Dict SÉPARÉ `{cle: {'objet', 'corps'}}`, en FRANÇAIS, NEUTRE de segment (un
# particulier sur fixe avec e-mail les reçoit aussi) : ni « famille », ni
# « toit », ni « chez vous », ni aucun mot interdit aux textes B2B (CIQ501).
# Mêmes placeholders et même omission MRY13 que les textes WhatsApp. La porte
# de sortie de CAD110 devient « répondez-le simplement à cet e-mail ».
# `j1_pdf` et `j9_validite` rappellent que la proposition est JOINTE.
# `vocal_j3` et les clés de la cadence contact n'en ont pas : ce sont des
# appels avec script (CIQ505). Source : lignes `E-MAIL OBJET : ` / `E-MAIL : `
# de `docs/crm/messages_meryem.md`. ✎ À valider par Reda.
MESSAGE_TEMPLATE_FORMES_EMAIL = {
    'j1_pdf': {
        'objet': 'Votre proposition {reference} — {marque}',
        'corps':
            "Bonjour {civilite} {prenom}, j'espère que vous allez bien. Vous trouverez votre proposition solaire en "
            "pièce jointe. Sa référence : {reference}. Prenez le temps de la lire tranquillement, et dites-moi ce qui "
            "vous a le plus parlé. Je reste à votre disposition pour la moindre question. — {conseiller}, {marque}",
    },
    'dimanche_famille': {
        'objet': 'Votre proposition {reference} — la page résumé',
        'corps':
            'Bonjour {civilite} {prenom}, je sais que la décision se prend souvent à plusieurs. Si vous en parlez '
            'autour de vous, je peux vous envoyer la page résumé de votre proposition (une page, les chiffres clés) '
            'pour la partager, ou organiser un appel avec les personnes concernées au moment qui vous arrange. — '
            '{conseiller}, {marque}',
    },
    'j4_preuve': {
        'objet': 'Une installation réalisée par {marque}',
        'corps':
            'Bonjour {civilite} {prenom}, je vous présente une installation que nous avons posée en {mois_preuve} à '
            '{ville_preuve} : {lien_preuve}. Puissance installée : {puissance_preuve} kWc. Une courte vidéo du '
            'chantier : {lien_video_preuve}. — {conseiller}, {marque}',
    },
    'j6_garanties': {
        'objet': 'Les garanties de votre proposition {reference}',
        'corps':
            "Bonjour {civilite} {prenom}, les garanties de votre installation sont accordées par les fabricants : "
            "elles restent valables quoi qu'il arrive. Le détail par équipement figure dans votre proposition : "
            "{lien}. — {conseiller}, {marque}",
    },
    'j9_validite': {
        'objet': 'Validité de votre proposition {reference}',
        'corps':
            "Bonjour {civilite} {prenom}, je vous joins de nouveau votre proposition. Elle est valable jusqu'au "
            "{date_validite}. Au-delà, je dois revalider les prix et la disponibilité du matériel : ce n'est pas pour "
            "vous presser, c'est pour ne pas vous annoncer un prix faux. — {conseiller}, {marque}",
    },
    'j13_dernier': {
        'objet': 'Votre projet solaire — {marque}',
        'corps':
            "Bonjour {civilite} {prenom}, je ne veux pas insister : dites-moi simplement si le projet est toujours "
            "d'actualité, et si non, je vous laisse tranquille. Si vous préférez ne plus être recontacté, répondez-le "
            "simplement à cet e-mail. — {conseiller}, {marque}",
    },
    'j14_pause': {
        'objet': 'Votre dossier mis en pause — {marque}',
        'corps':
            'Bonjour {civilite} {prenom}, je mets votre dossier en pause. Votre proposition reste enregistrée chez '
            'nous ; un simple message suffit pour la réactiver. Si vous préférez ne plus être recontacté, répondez-le '
            'simplement à cet e-mail. — {conseiller}, {marque}',
    },
    'reveil_a2': {
        'objet': 'Votre projet solaire — {marque}',
        'corps':
            "Bonjour {civilite} {prenom}, {conseiller} de {marque}. Il y a un mois, vous vous renseigniez sur le "
            "solaire. Si le projet revient d'actualité, je reprends votre dossier là où nous l'avions laissé : "
            "envoyez-moi vos dernières factures (ou vos relevés de consommation) en réponse à cet e-mail, et je vous "
            "envoie l'estimation à jour. Si vous préférez ne plus être recontacté, répondez-le simplement à cet "
            "e-mail.",
    },
    'reveil_a3': {
        'objet': 'Votre dossier solaire — {marque}',
        'corps':
            "Bonjour {civilite} {prenom}, {conseiller} de {marque}. Je ne veux pas insister : si le projet n'est plus "
            "d'actualité, je ferme votre dossier, aucun souci. Avant cela, je peux vous refaire l'étude à jour. Je "
            "vous la prépare, ou je classe le dossier ? Si vous préférez ne plus être recontacté, répondez-le "
            "simplement à cet e-mail.",
    },
}


def forme_email(cle):
    """CIQ502 — ``{'objet', 'corps'}`` de la forme e-mail de ``cle``, ou
    ``None`` quand la touche n'en a pas (``vocal_j3``, cadence contact…).
    Une COPIE : l'appelant peut la rendre sans toucher au catalogue."""
    forme = MESSAGE_TEMPLATE_FORMES_EMAIL.get(cle)
    return dict(forme) if forme else None


# ── CAD127 (21/09/2026) — LE PREMIER MESSAGE DIT LA VÉRITÉ SUR L'ORIGINE ──
#
# « Vous venez de remplir notre formulaire » est FAUX pour la moitié des
# origines : la même cadence part pour un lead arrivé par téléphone, en
# boutique, par recommandation, depuis un salon, repositionné par l'écran de
# placement, ou né d'une conversation entrante (CTWA, livechat). Une première
# phrase fausse est exactement ce qui fait perdre la confiance au premier
# contact — et `unique_together (company, cle)` interdit toute VARIANTE sur
# une clé existante : ces quatre clés sont donc ADDITIVES.
#
# Correction du round 2 : le ticket SAV n'est PAS une origine —
# `create_lead_depuis_ticket` ne démarre aucune cadence (vérifié sur les 8
# appelants de `demarrer_cadence_contact`). Aucune clé pour lui.
#
# Aucun prénom codé en dur (règle fondateur 08/09) : le prescripteur est un
# PLACEHOLDER de gabarit, résolu côté serveur depuis le parrainage enregistré.
# Vide ⇒ sa phrase est OMISE (MRY13), jamais un crochet envoyé au client.
MESSAGE_TEMPLATE_DEFAULTS.update({
    'identite_reference':
        "Bonjour {civilite} {prenom}, je suis {conseiller} de {marque}. {prescripteur} nous a parlé de vous pour le "
        "solaire. Je vous appelle dans quelques minutes pour une première estimation ; si ce n'est pas le bon moment, "
        "dites-moi l'heure qui vous arrange.",
    'identite_telephone':
        "Bonjour {civilite} {prenom}, je suis {conseiller} de {marque}. Suite à notre échange au sujet du solaire, je "
        "vous rappelle dans quelques minutes pour une première estimation ; si ce n'est pas le bon moment, dites-moi "
        "l'heure qui vous arrange.",
    'identite_whatsapp_entrant':
        "Bonjour {civilite} {prenom}, je suis {conseiller} de {marque}. Merci pour votre message au sujet du solaire. "
        "Je vous appelle dans quelques minutes pour une première estimation ; si ce n'est pas le bon moment, "
        "dites-moi l'heure qui vous arrange.",
    'identite_ancien_dossier':
        "Bonjour {civilite} {prenom}, je suis {conseiller} de {marque}. Vous nous aviez consultés en {mois_dossier} "
        "au sujet du solaire. Je vous appelle dans quelques minutes pour une estimation à jour ; si ce n'est pas le "
        "bon moment, dites-moi l'heure qui vous arrange.",
})

#: CAD127 — les quatre clés d'identité par ORIGINE, plus celle du formulaire.
#: L'écran et le moteur lisent CETTE liste, jamais une énumération recopiée.
CLES_IDENTITE_PAR_ORIGINE = (
    'identite', 'identite_reference', 'identite_telephone',
    'identite_whatsapp_entrant', 'identite_ancien_dossier',
)

#: Canal d'origine (valeurs de ``crm.Lead.Canal``) → clé d'identité. Les
#: canaux ABSENTS gardent `identite` : `site_web` et `meta_ads` sont de VRAIS
#: formulaires remplis par le prospect, la phrase d'origine y est exacte.
CLE_IDENTITE_PAR_CANAL = {
    'reference': 'identite_reference',
    'telephone': 'identite_telephone',
    # Une visite en boutique est un ÉCHANGE, pas un formulaire : même texte.
    'walk_in': 'identite_telephone',
    'whatsapp_ctwa': 'identite_whatsapp_entrant',
}


# ── CAD128 (21/09/2026) — LE CLIENT DÉJÀ SIGNÉ QUI REVIENT ────────────────
#
# La garde doublon retenait tout lead partageant le téléphone ou l'e-mail et
# n'écartait que les archivés et les perdus : une fiche SIGNÉE était donc un
# doublon vivant, et le meilleur lead du portefeuille — il a déjà acheté —
# repartait sans protocole, avec une simple ligne « doublon possible de #… ».
#
# Son texte lui est propre : on ne se présente pas à quelqu'un qui nous
# connaît. GARDE-FOU « zéro chiffre inventé » : AUCUN mois n'est cité. La
# tâche l'illustrait par « nous avons déjà installé chez vous en {mois} »,
# mais rien ne relie encore les deux fiches en base (la liaison se fait par
# une note d'historique, pas par un champ) : plutôt qu'une date approximative,
# le mois est OMIS. Il reviendra le jour où CADM7 tranchera la liaison.
MESSAGE_TEMPLATE_DEFAULTS.update({
    'deuxieme_affaire':
        "Bonjour {civilite} {prenom}, {conseiller} de {marque}. Nous avons déjà travaillé ensemble sur votre première "
        "installation — merci de nous redonner votre confiance. Dites-moi ce que vous souhaitez équiper cette fois et "
        "je vous prépare l'étude ; je vous appelle dans quelques minutes.",
})

# ── CAD151 (23/09/2026) — LE DÉBRIEF APRÈS LE RETOUR DU TECHNICIEN ─────────
#
# La visite technique (VISITE-CADENCE, 15/09/2026) se PROPOSE puis se
# CONFIRME — mais son RETOUR n'avait aucun script : `reprendre_plan_apres_
# retour_visite` reprend la cadence après-devis là où elle en était, et
# `composer_note_retour_visite` écrit le compte-rendu dans l'historique, mais
# rien ne guide l'appel que le responsable passe au client dans les 24-48 h
# qui suivent (la note d'historique existante le dit déjà). ENVOI MANUEL,
# même patron que `annonce_appel_reda`/`offre_reda` (CAD60) : aucun barreau
# de cadence ne le porte, et il n'en aura pas — ouvrir un barreau dédié
# dupliquerait la reprise déjà exécutée par le retour de visite.
# ✎ Texte à valider par le fondateur ; darija pas encore relue par un
# locuteur natif (CADM1), comme le reste des textes nés dans ce lot.
MESSAGE_TEMPLATE_DEFAULTS.update({
    'debrief_visite':
        "Bonjour {civilite} {prenom}, {conseiller} de {marque}. Je vous appelle après le passage de notre technicien "
        "chez vous : qu'avez-vous pensé de sa visite, et reste-t-il des questions avant qu'on avance ensemble ?",
})

# ── CAD176 (24/09/2026) — LE SEUL BARREAU E-MAIL DE LA CADENCE GÉNÉRIQUE ────
#
# Audit CAD86 (note du 24/09/2026, docs/crm/messages_meryem.md) : le barreau
# 3 (J+10, canal e-mail) de la cadence `generique` (historique, « plus jamais
# démarrée » depuis CAD143) n'avait AUCUNE clé de gabarit — `message_pour_etape`
# rendait une chaîne vide, le panneau « Texte de l'e-mail » affichait « — » et
# le bouton Copier restait désactivé. Seuls d'anciens leads encore en cadence
# générique portent ce barreau ; aucun lead neuf n'y entre.
# Texte NEUTRE : deux touches (appel J+2, WhatsApp J+5) ont déjà eu lieu sans
# réponse, celle-ci est la troisième tentative, par écrit. Zéro chiffre, zéro
# prénom codé en dur ({conseiller}/{marque} résolus côté serveur).
# ✎ Texte à valider par le fondateur ; pas de variante darija dédiée (retombe
# sur le FR via `MessageTemplate.get_corps`, comme toute clé sans défaut
# darija).
MESSAGE_TEMPLATE_DEFAULTS.update({
    'relance_email_j10':
        "Bonjour {civilite} {prenom}, {conseiller} de {marque}. Je vous ai contacté récemment au sujet de votre "
        "demande solaire, sans succès pour l'instant. Si le projet vous intéresse toujours, répondez simplement à cet "
        "e-mail ou appelez-moi : je reste à votre disposition.",
})

# ── AGR534 (05/10/2026) — LE RÉSUMÉ TRANSMIS À L'ASSOCIÉ ──────────────────────
# `dimanche_famille` agricole promet « la page résumé … pour la partager » :
# `POST leads/<id>/resume-associe/` prépare le lien WhatsApp vers le contact
# SECONDAIRE (CAD144 : jamais un automatisme — c'est un geste manuel, avec
# l'accord du client coché). Aucun chiffre, aucun prénom codé en dur
# ({conseiller}, {marque}, {lien} résolus côté serveur ; {lien} = la
# proposition publique existante, règle #4). Source : `docs/crm/messages_meryem.md`.
# ✎ Texte à valider par Reda ; darija à relire par un locuteur natif.
MESSAGE_TEMPLATE_DEFAULTS.update({
    'resume_associe':
        "Bonjour, je vous transmets, avec l'accord de notre client, le résumé de la proposition solaire préparée par "
        "{marque} : {lien}. Vous pouvez la consulter et me poser vos questions ici. — {conseiller}",
})
MESSAGE_TEMPLATE_DEFAULTS_DARIJA.update({
    'resume_associe':
        'السلام عليكم، كنصيفط ليكم، بموافقة الزبون ديالنا، الملخص ديال العرض ديال الطاقة الشمسية اللي وجدات {marque}: '
        '{lien}. تقدرو تشوفوه وتسولوني على أي حاجة هنا. — {conseiller}',
})

# ── CIQ503 (05/10/2026) — L'ACCUSÉ « EN ATTENTE D'UN ACCORD » ─────────────────
# Le client dit « le comité se réunit le 20 » : aucun texte ne lui répondait.
# Texte de RÉPONSE (`crm.services.CLES_MESSAGE_REPONSE`), NEUTRE de segment.
# Les crochets se complètent à la main (CAD69) : ni chiffre, ni liste de
# pièces (non sourcée — constat C6-13), ni promesse d'accord (Q22), ni
# « crédit-bail » (D-CIQ-15). Source : `docs/crm/messages_meryem.md`.
# ✎ Texte à valider par Reda ; darija à relire par un locuteur natif (la base
# darija garde la « darija complète » de CAD62 ; CIQ504 en fait la relecture).
MESSAGE_TEMPLATE_DEFAULTS.update({
    'attente_accord_accuse':
        "Très bien, c'est noté : la décision passe par [qui doit donner son accord]. Je vous rappelle le [jour] comme "
        "convenu. D'ici là, si [qui doit donner son accord] a besoin de la proposition ou de sa page résumé, "
        "dites-le-moi et je vous les envoie.",
})
MESSAGE_TEMPLATE_DEFAULTS_DARIJA.update({
    'attente_accord_accuse':
        'واخا، تقيدات: القرار كيدوز عند [شكون خاصو يعطي الموافقة]. غادي نعيط ليكم [النهار] كيف ما اتفقنا. وحتى لذاك '
        'الوقت، إلا [شكون خاصو يعطي الموافقة] احتاج العرض ولا ورقة الملخص ديالو، قولوها ليا ونصيفطهم ليكم.',
})

# ── 17/11/2026 (fondateur) — CORRECTIONS DE TEXTES DE LA CADENCE DE SUIVI ─────
#
# Textes approuvés le 17/11/2026, COMPOSÉS de phrases déjà validées (aucun mot
# nouveau, aucun chiffre) ; source de vérité : `docs/crm/messages_meryem.md`.
# Salutation standard = « Bonjour {civilite} {prenom}, {conseiller} de {marque}. »
# (darija : celle de `je_classe_j7`). Les clés d'APPEL ne portent pas la ligne
# STOP (un script se dit à voix haute) ; `message_creneau`, écrit, la porte
# (`CLES_PORTE_DE_SORTIE_CADV34`).
MESSAGE_TEMPLATE_DEFAULTS.update({
    # B — l'appel d'ouverture dit la vérité sur l'ORIGINE du lead, comme
    # `identite_*` (CAD127) : seule la phrase d'origine change, copiée mot pour
    # mot de la clé `identite_*` correspondante ; la mention légale (loi 31-08
    # art. 51, loi 09-08 art. 5 §3 — CAD109) reste identique, dans sa PROPRE
    # phrase : sans prescripteur ou sans mois, la phrase d'origine est omise
    # (MRY13) et la mention légale part quand même.
    'appel_ouverture_reference':
        "Bonjour {civilite} {prenom}, {conseiller} de {marque} — c'est un appel commercial. {prescripteur} nous a "
        "parlé de vous pour le solaire. Vous pouvez me demander à tout moment d'où viennent vos coordonnées. Je vous "
        "dérange deux minutes ?",
    'appel_ouverture_telephone':
        "Bonjour {civilite} {prenom}, {conseiller} de {marque} — c'est un appel commercial. Suite à notre échange au "
        "sujet du solaire. Vous pouvez me demander à tout moment d'où viennent vos coordonnées. Je vous dérange deux "
        "minutes ?",
    'appel_ouverture_whatsapp_entrant':
        "Bonjour {civilite} {prenom}, {conseiller} de {marque} — c'est un appel commercial. Merci pour votre message "
        "au sujet du solaire. Vous pouvez me demander à tout moment d'où viennent vos coordonnées. Je vous dérange "
        "deux minutes ?",
    'appel_ouverture_ancien_dossier':
        "Bonjour {civilite} {prenom}, {conseiller} de {marque} — c'est un appel commercial. Vous nous aviez "
        "consultés en {mois_dossier} au sujet du solaire. Vous pouvez me demander à tout moment d'où viennent vos "
        "coordonnées. Je vous dérange deux minutes ?",
    # Le client déjà signé (cadence `deuxieme_affaire`, étape 2).
    'appel_ouverture_deuxieme_affaire':
        "Bonjour {civilite} {prenom}, {conseiller} de {marque} — c'est un appel commercial. Nous avons déjà "
        "travaillé ensemble sur votre première installation. Vous pouvez me demander à tout moment d'où viennent "
        "vos coordonnées. Je vous dérange deux minutes ?",
    # C — un script par appel après devis (J28 et J90 réutilisaient celui du J14).
    'appel_validite':
        "Bonjour {civilite} {prenom}, {conseiller} de {marque}. Votre proposition est valable jusqu'au "
        "{date_validite}. Après, je dois revalider les prix et la disponibilité du matériel : ce n'est pas pour vous "
        "presser, c'est pour ne pas vous annoncer un prix faux. Où en est votre réflexion ?",
    'appel_dernier_suivi':
        "Bonjour {civilite} {prenom}, {conseiller} de {marque}. Je ne veux pas insister : dites-moi si le projet est "
        "toujours d'actualité, et si non, je vous laisse tranquille. Si le projet reprend, je vous envoie "
        "l'estimation à jour.",
    # D — le réveil J30 est un APPEL : il lisait un texte WhatsApp (« je vous
    # l'envoie ici… Répondez STOP »). `reveil_a1`/`reveil_a2` restent pour un
    # J30 passé en WhatsApp.
    'appel_reveil_devis':
        "Bonjour {civilite} {prenom}, c'est {conseiller} de {marque} — c'est un appel commercial. Vous aviez reçu "
        "un devis solaire chez nous. On peut maintenant vous montrer vos panneaux posés sur votre toit, en 3D, avec "
        "l'estimation à jour de vos économies — c'est gratuit, sans engagement. Votre projet est-il toujours "
        "d'actualité ?",
    'appel_reveil_sans_devis':
        "Bonjour {civilite} {prenom}, {conseiller} de {marque} — c'est un appel commercial. Il y a un mois, vous "
        "vous renseigniez sur le solaire. Votre projet est-il toujours d'actualité ?",
    # E — étapes du moteur qui n'avaient aucun texte à dire.
    'message_creneau':
        "Bonjour {civilite} {prenom}, {conseiller} de {marque}. Je n'ai pas réussi à vous joindre. Quel moment vous "
        "arrange pour un appel de cinq minutes ?",
    # Sans darija : le repli français de `get_corps` sert (`CLES_FR_SEULEMENT`).
    'appel_rappel_convenu':
        "Bonjour {civilite} {prenom}, {conseiller} de {marque}. Je vous rappelle comme convenu — vous avez deux "
        "minutes maintenant ?",
    'appel_planifier_visite':
        "Bonjour {civilite} {prenom}, {conseiller} de {marque}. Je vous appelle pour fixer la date de la visite "
        "technique.",
})
MESSAGE_TEMPLATE_DEFAULTS_DARIJA.update({
    'appel_ouverture_reference':
        "السلام عليكم {civilite} {prenom}، {conseiller} من {marque} — هادا اتصال تجاري. {prescripteur} هضر لينا عليكم "
        "بخصوص الطاقة الشمسية. تقدرو تسولوني فأي وقت منين جاو المعلومات ديالكم. نقدر ناخد منكم جوج دقايق؟",
    'appel_ouverture_telephone':
        "السلام عليكم {civilite} {prenom}، {conseiller} من {marque} — هادا اتصال تجاري. بعد الهضرة ديالنا على الطاقة "
        "الشمسية. تقدرو تسولوني فأي وقت منين جاو المعلومات ديالكم. نقدر ناخد منكم جوج دقايق؟",
    'appel_ouverture_whatsapp_entrant':
        "السلام عليكم {civilite} {prenom}، {conseiller} من {marque} — هادا اتصال تجاري. شكرا على الرسالة ديالكم "
        "بخصوص الطاقة الشمسية. تقدرو تسولوني فأي وقت منين جاو المعلومات ديالكم. نقدر ناخد منكم جوج دقايق؟",
    'appel_ouverture_ancien_dossier':
        "السلام عليكم {civilite} {prenom}، {conseiller} من {marque} — هادا اتصال تجاري. كنتو سولتونا ف {mois_dossier} "
        "على الطاقة الشمسية. تقدرو تسولوني فأي وقت منين جاو المعلومات ديالكم. نقدر ناخد منكم جوج دقايق؟",
    'appel_ouverture_deuxieme_affaire':
        "السلام عليكم {civilite} {prenom}، {conseiller} من {marque} — هادا اتصال تجاري. خدمنا مع بعضياتنا ف التجهيزة "
        "الأولى ديالكم. تقدرو تسولوني فأي وقت منين جاو المعلومات ديالكم. نقدر ناخد منكم جوج دقايق؟",
    'appel_validite':
        "السلام عليكم {civilite} {prenom}، {conseiller} من {marque}. العرض ديالكم صالح حتى {date_validite}. من بعد، "
        "خاصني نعاود نتأكد من الأثمنة وتوفر المعدات: ماشي باش نضغط عليكم، باش ما نعطيكمش ثمن غير صحيح. فين وصلتو ف "
        "التفكير؟",
    'appel_dernier_suivi':
        "السلام عليكم {civilite} {prenom}، {conseiller} من {marque}. ما بغيتش نلح عليكم: قولوا ليا واش المشروع مازال "
        "كيهمكم، وإلا لا، نخليكم ف حالكم. إلا رجع المشروع كيهمكم، غادي نصيفط ليكم التقدير الجديد.",
    'appel_reveil_devis':
        "السلام عليكم {civilite} {prenom}، أنا {conseiller} من {marque} — هادا اتصال تجاري. كنتو توصلتو بعرض للطاقة "
        "الشمسية عندنا. دابا نقدرو نوريوكم الألواح فوق السطح ديالكم بالضبط، ب 3D، مع تقدير محين ديال التوفير "
        "ديالكم — بلاش، بلا ما تلتزمو بوالو. واش المشروع ديالكم مازال كيهمكم؟",
    'appel_reveil_sans_devis':
        "السلام عليكم {civilite} {prenom}، {conseiller} من {marque} — هادا اتصال تجاري. هادي شهر كنتو كتسولو على "
        "الطاقة الشمسية. واش المشروع ديالكم مازال كيهمكم؟",
    'message_creneau':
        "السلام عليكم {civilite} {prenom}، {conseiller} من {marque}. حاولت نعيط ليكم ولكن ما لقيتكمش. شمن وقت يناسبكم "
        "باش نعيط ليكم خمس دقايق؟",
})
#: 17/11/2026 — les trois clés dont la darija reste à formuler par un locuteur
#: natif : `get_corps(..., 'darija')` retombe sur le FR (jamais une traduction
#: automatique) — seconde exception, avec `CLES_REACTIVATION`, à « darija COMPLÈTE ».
#: `repondeur` : son français (« je vous ai envoyé ») contredisait sa darija
#: (« je vais vous envoyer »), retirée jusqu'à une nouvelle formulation.
CLES_FR_SEULEMENT = ('appel_rappel_convenu', 'appel_planifier_visite',
                     'repondeur')

#: 17/11/2026 — l'appel d'ouverture SUIT l'origine du lead exactement comme
#: `identite` (CAD127) : clé d'identité choisie → clé d'appel correspondante.
#: Le client déjà signé n'y figure pas : son script est posé sur l'étape 2 de
#: sa cadence (`CADENCE_DEUXIEME_AFFAIRE_DEFAUT`), sans routage.
CLE_APPEL_OUVERTURE_PAR_IDENTITE = {
    'identite_reference': 'appel_ouverture_reference',
    'identite_telephone': 'appel_ouverture_telephone',
    'identite_whatsapp_entrant': 'appel_ouverture_whatsapp_entrant',
    'identite_ancien_dossier': 'appel_ouverture_ancien_dossier',
}

#: 17/11/2026 — un réveil posé en APPEL lit le script d'appel, pas le WhatsApp
#: (`cadence_plan._adapter_gabarits_reveil`, `cadence_messages.message_pour_etape`).
CLE_APPEL_PAR_CLE_REVEIL = {
    'reveil_a1': 'appel_reveil_devis',
    'reveil_a2': 'appel_reveil_sans_devis',
}


# ACVI51 (C-ACVI-069) — le texte annoncé par CAD54 pour la passation, et le
# script du rappel après réponse : placeholders rendables seulement, darija en
# repli français (`get_corps`).
MESSAGE_TEMPLATE_DEFAULTS.update({
    'passation': (
        "Bonjour {prenom}, c'est {conseiller} de {marque}. Je reprends "
        "votre dossier à partir d'aujourd'hui : n'hésitez pas à m'écrire ici "
        "pour toute question."
    ),
    'appel_apres_reponse': (
        "Bonjour {prenom}, c'est {conseiller} de {marque}. Vous m'avez "
        "répondu, je vous appelle pour faire le point sur votre projet."
    ),
})

# ── CADV34 (02/11/2026, D-CADV-1) — la porte de sortie sur TOUT message écrit ─
#
# Loi 09-08 art. 10 al. 5 : l'opposition doit être possible « chaque fois
# qu'un courrier […] est adressé ». CAD110 l'avait posée sur huit clés ; elle
# couvre désormais chaque WhatsApp écrit des cadences contact, après-devis,
# deuxième affaire et visite (identité et ses variantes comprises), en
# français et en darija, variantes de segment comprises. Les clés d'appel
# (`appel_*`, `repondeur`) n'en portent pas : un script se dit à voix haute.
# La phrase est celle de `je_classe_j7`, mot pour mot (jamais une darija
# inventée) ; le fichier source `docs/crm/messages_meryem.md` porte les mêmes
# textes, les tests les re-dérivent.
PORTE_DE_SORTIE_FR = "Répondez STOP et je n'insiste plus."
PORTE_DE_SORTIE_DARIJA = "جاوبو STOP وما نلحوش عليكم."
CLES_PORTE_DE_SORTIE_CADV34 = (
    'identite', 'identite_reference', 'identite_telephone',
    'identite_whatsapp_entrant', 'identite_ancien_dossier',
    'valeur_j1', 'vocal_j3', 'j1_pdf', 'j4_preuve', 'j6_garanties',
    'j9_validite', 'dimanche_famille', 'deuxieme_affaire',
    'visite_confirmation', 'relance_pieces', 'message_creneau',
    # 17/11/2026 — messages ÉCRITS (WhatsApp) qui n'avaient pas la porte : la visite
    # proposée / de relevé du point d'eau, les deux dossiers institutionnels et la
    # passation (`appel_apres_reponse`, lui, est un script d'APPEL : jamais de STOP).
    'visite_proposition', 'visite_releve_point_eau', 'dossier_8221',
    'dossier_fda', 'passation',
)


#: 17/11/2026 — la signature finale des messages de visite. La phrase STOP se
#: pose AVANT elle : derrière, elle donnait « — Meryem Répondez STOP… » et
#: partageait le fragment de la signature, que le rendu retire en entier
#: (`_omettre_phrases_incompletes`) quand le responsable n'a pas de prénom.
SIGNATURE_FINALE = ' — {conseiller}'


def _poser_porte_de_sortie(table, phrase):
    for cle in CLES_PORTE_DE_SORTIE_CADV34:
        texte = table.get(cle)
        if not texte:
            continue
        corps, signature = texte, ''
        if texte.endswith(SIGNATURE_FINALE):
            corps, signature = texte[:-len(SIGNATURE_FINALE)], SIGNATURE_FINALE
        if not corps.endswith(phrase):
            table[cle] = f'{corps} {phrase}{signature}'


_poser_porte_de_sortie(MESSAGE_TEMPLATE_DEFAULTS, PORTE_DE_SORTIE_FR)
_poser_porte_de_sortie(MESSAGE_TEMPLATE_DEFAULTS_DARIJA, PORTE_DE_SORTIE_DARIJA)
for _table in MESSAGE_TEMPLATE_VARIANTES_SEGMENT.values():
    _poser_porte_de_sortie(_table, PORTE_DE_SORTIE_FR)
for _table in MESSAGE_TEMPLATE_VARIANTES_SEGMENT_DARIJA.values():
    _poser_porte_de_sortie(_table, PORTE_DE_SORTIE_DARIJA)
del _table
