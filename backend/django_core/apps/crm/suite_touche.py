"""CAD17 — la SUITE annoncée d'une réponse de touche, DÉRIVÉE DU MOTEUR.

LA CAUSE COMMUNE (audit L3 du 21/09/2026). Les phrases « suite » du panneau
« Fait » (``RelanceEtapeRow.jsx``) étaient écrites PAR CADENCE, dans un objet
littéral d'écran, alors que ce que fait le serveur dépend AUSSI du libellé de
la touche (barreau du protocole, étape posée par le filet, geste de visite),
de son RANG (la dernière touche d'une cadence ne fait naître aucune suivante)
et de l'état du devis. Aucun test ne confrontait une promesse d'écran à
l'effet réel : c'est la racine de CAD1 (« Intéressé » promettait une suite et
rejouait le plan), CAD3 (« À rappeler » promettait un report et consommait
l'étape), CAD16 (le dernier réveil promettait un réveil suivant inexistant) et
CAD97 (« demain » annoncé pour un barreau posé à son délai).

LA RÉPONSE. La promesse n'est plus écrite à l'écran : elle est CALCULÉE ICI, à
partir des MÊMES tables et fonctions de décision que le moteur
(``CADENCES_ARRETEES_PAR_ISSUE``, ``prochain_palier_sans_reponse``, les libellés de
filet et de visite, les barreaux actifs du gabarit, ``REPONSES_TOUCHE``), et
servie avec la touche (clé ``suites`` du contrat ``relance_etape_v2``) : pour
chaque réponse que l'écran propose, une LISTE DE CODES D'EFFET. L'écran ne
fait plus que traduire chaque code en UNE phrase
(``frontend/src/features/crm/relances/suite_phrases.json``).

LA GARDE. ``apps/crm/tests_cad17_parite_promesse_effet.py`` rejoue chaque
réponse de chaque cadence, dans chaque nature et chaque rang de touche, par
l'API réelle, et vérifie pour chaque code annoncé l'effet observé en base. Un
code sans effet correspondant — le cinquième mensonge d'écran — casse le
test au prochain drain, sans réunion.

Hypothèses assumées (et documentées plutôt que cachées) :

* une prise de contact, une cadence générique ou une « deuxième affaire »
  ouverte n'a pas de devis ENVOYÉ en parallèle : l'envoi d'un devis arrête
  ces cadences (MRY7, CADX). Seuls les réveils et les étapes de filet
  annoncent donc la branche « si le suivi d'un devis envoyé n'est pas allé
  au bout » ;
* seul le réveil vit au Froid : le passage à COLD arrête la prise de contact
  et le suivi de proposition (MRY9), et la cadence générique est historique.

LECTURE PURE : aucune écriture, et UNE requête par (société, cadence) au plus
(cache du sérialiseur) — jamais une par touche. Une DERNIÈRE touche lit en plus
le compte du parcage (D-CADV22-PROMESSE), en lot : ``LecteurParcage``.

PARAM-CADENCE (décision fondateur du 25/09/2026) — la chaîne après l'appel et
autour de la visite est réglable dans Paramètres. La NATURE d'une touche et
l'ESCALIER « ne décroche pas » se lisent donc sur la CLÉ du barreau
(``cadence_config``), jamais sur un libellé qu'une société peut renommer ; un
PALIER désactivé (``appel_apres_reponse``, ``message_creneau``,
``dernier_appel``) est sauté ici exactement comme le moteur le saute (lecture
paresseuse de ``cadence_config.cles_actives``, UNE requête par société au
plus, jamais une écriture).

LIMITE ASSUMÉE (et documentée plutôt que cachée) : les codes décrivent des
EFFETS, mais les phrases de l'écran (``suite_phrases.json``) de plusieurs
d'entre eux nomment une étape ou un délai PAR DÉFAUT —
``etape_devis_demain`` et ``etape_devis_demain_sauf_suivi`` (« demain :
Préparer et envoyer le devis »), ``etape_devis_a_la_date`` (le libellé),
``etape_dernier_appel``
(« demain »), ``etape_devis_modifie`` (libellé et « demain »),
``etape_planifier_visite`` (libellé et « pour aujourd'hui »),
``etape_decider_suite`` (libellé). Pour une société qui renomme ou décale
ces barreaux, la phrase dit le défaut livré. Aucun code existant ne porte
« à son délai réglé » (``*_A_LA_DATE`` veut dire « à la date CHOISIE par la
commerciale ») et un code neuf exigerait sa phrase d'écran (garde CAD17) :
la correction passe par le
contrat (servir le libellé et le délai réglés de ces clés avec la touche) et
l'écran — hors de cette moitié serveur.

SUIVI-PARCOURS (ordre fondateur du 30/09/2026 — « make sure we have the right
set of answers after each step »). Les réponses servies ne se lisent plus PAR
CADENCE : elles suivent LA TABLE du parcours
(``frontend/src/features/crm/relances/parcours_suivi.json``), TYPE d'étape par
TYPE d'étape. ``type_etape`` reconnaît le type exactement comme la table
(``reconnaissance`` : la CLÉ d'abord, puis le libellé, puis cadence + canal) ;
``REPONSES_PAR_TYPE`` est le miroir des clés de réponse de la table, dans son
ordre ; la garde ``tests_suivi_e14_table_reponses.py`` lit la table et exige
l'égalité. Le serveur ne lit JAMAIS le fichier de l'écran à l'exécution (il
n'existe pas dans l'image du serveur) : le miroir est ici, la garde le tient.
"""

# ── Les codes d'effet ────────────────────────────────────────────────────────
#
# Un code = UN effet observable du moteur, vérifié par la garde, traduit en
# UNE phrase à l'écran. Ajouter un code sans phrase ou sans vérificateur casse
# la garde (les trois ensembles doivent être égaux).

TOUCHE_SUIVANTE = 'touche_suivante'
TOUCHE_SUIVANTE_A_LA_DATE = 'touche_suivante_a_la_date'
DERNIERE_FROID_REVEILS = 'derniere_froid_reveils'
DERNIER_REVEIL = 'dernier_reveil'
# SUIVI E17 (30/09/2026) — `dernier_reveil_date_perdue` (« À rappeler le… »
# sur le dernier réveil ne reportait la date sur rien) et
# `etape_devis_a_la_date_sauf_suivi` (même geste hors Froid) n'existent plus :
# le dernier réveil pose l'appel « rappel convenu » à la date choisie
# (``etape_rappel_convenu_a_la_date``).
RESTE_AU_FROID = 'reste_au_froid'
SORT_DU_FROID = 'sort_du_froid'
CONTACT_ARRETEE = 'contact_arretee'
REVEILS_ARRETES = 'reveils_arretes'
RELANCES_ARRETEES = 'relances_arretees'
ETAPE_APPELER = 'etape_appeler'
ETAPE_DEVIS_DEMAIN = 'etape_devis_demain'
ETAPE_APPELER_SAUF_SUIVI = 'etape_appeler_sauf_suivi'
ETAPE_DEVIS_DEMAIN_SAUF_SUIVI = 'etape_devis_demain_sauf_suivi'
ETAPE_DEVIS_A_LA_DATE = 'etape_devis_a_la_date'
ETAPE_DECIDER_SUITE = 'etape_decider_suite'
ETAPE_DEPLACEE_A_LA_DATE = 'etape_deplacee_a_la_date'
SUIVI_PROPOSITION_DEMARRE = 'suivi_proposition_demarre'
ETAPE_PLANIFIER_VISITE = 'etape_planifier_visite'
ETAPE_MESSAGE_CRENEAU = 'etape_message_creneau'
ETAPE_DERNIER_APPEL = 'etape_dernier_appel'
# ERR-CADV-FILET-SIGNE — une étape de filet close sur un dossier Signé (les deux
# appels de CADV36) : le filet ne pose plus rien (``assurer_prochaine_etape_apres_succes``).
RIEN_APRES_SIGNATURE = 'rien_apres_signature'
# Décision fondateur du 24/09/2026 — ``visite_froid_si_seule`` (« si c'était
# la dernière relance ouverte, le dossier part au Froid ») n'existe plus : une
# étape de visite sans réponse ne parque JAMAIS le lead au Froid, le filet
# prend le relais (``SUITE_SI_PLUS_RIEN_OUVERT``).
SUITE_SI_PLUS_RIEN_OUVERT = 'suite_si_plus_rien_ouvert'
# SUIVI E3 (30/09/2026) — `prochaine_relance_a_la_date` (« À rappeler le… »
# sur une étape de visite déplaçait la prochaine relance ouverte, pas elle)
# n'existe plus : l'étape de visite est déplacée elle-même
# (``etape_deplacee_a_la_date``).
ETIQUETTE_DECISION = 'etiquette_decision'
NE_PLUS_CONTACTER = 'ne_plus_contacter'
VEILLE_MEME_TOUCHE = 'veille_meme_touche'
QUESTION_PRIX_PAUSE = 'question_prix_pause'
QUESTION_PRIX_ETAPE = 'question_prix_etape'
ETAPE_DEVIS_MODIFIE = 'etape_devis_modifie'
# CAD15 — le JOURNAL D'APPEL de la fiche : une issue journalisée ne clôt
# aucune touche, seuls les récepteurs MRY9 réagissent — d'où des effets
# propres, dits eux aussi.
JOURNAL_SUITE_SI_RIEN_OUVERT = 'journal_suite_si_rien_ouvert'
JOURNAL_DECIDER_SI_RIEN_OUVERT = 'journal_decider_si_rien_ouvert'
JOURNAL_SANS_EFFET = 'journal_sans_effet'
# SUIVI E7 (30/09/2026) — `suivi_demarre_sans_envoi` (CAD47 : « sauter
# l'étape devis vaut devis parti ») n'existe plus : une étape devis SAUTÉE ne
# démarre plus aucun suivi, le filet pose « Décider la suite ».
# SUIVI E2 (30/09/2026) — « Perdu — clore le dossier » sur « Décider la
# suite » : le lead passe perdu avec son motif, tout s'arrête, rien n'est
# posé.
LEAD_PERDU = 'lead_perdu'
# SUIVI E4 (30/09/2026) — « Ne veut plus de visite » : le rendez-vous est
# annulé, les gestes de visite retirés ; le suivi continue sans visite
# (``suite_si_plus_rien_ouvert`` le dit).
VISITE_ABANDONNEE = 'visite_abandonnee'
# SUIVI E10 (30/09/2026) — un créneau CONVENU devient un APPEL : l'étape
# « Rappeler le client — rappel convenu » est posée à la date et à l'heure
# convenues (et, E17, sur le dernier réveil ; E23/E24, sur la dernière touche
# d'une prise de contact, deuxième affaire comprise).
ETAPE_RAPPEL_CONVENU_A_LA_DATE = 'etape_rappel_convenu_a_la_date'
# SUIVI E12 (30/09/2026) — « Planifier la visite » sans réponse : l'étape est
# reposée pour demain.
ETAPE_PLANIFIER_DEMAIN = 'etape_planifier_demain'
# D-CADV22-PROMESSE (fondateur, 02/11/2026) — la dernière touche ne peut pas parquer
# (trop peu d'appels tracés, ou aucune touche) : un autre appel, jamais le devis
# (``cadence_plan._poser_touche_avant_froid``). ``conditions_de_parcage`` dit
# le compte, servi à côté des codes (clé ``conditions_suite``).
ETAPE_APPEL_AVANT_FROID = 'etape_appel_avant_froid'
# CADV102 (D-CADV-10) — un lead commercial ou industriel au bout de sa cadence :
# Standby daté et « Appel trimestriel », ni Froid ni réveils.
ETAPE_APPEL_TRIMESTRIEL = 'etape_appel_trimestriel'
# CADV29 (D-CADV-10) — un lead commercial ou industriel sans pièce reçue :
# « Pièces reçues ? » d'abord (``cadence_filet.pieces_ci_dues``), jamais le devis.
ETAPE_PIECES_RECUES = 'etape_pieces_recues'
ETAPE_PIECES_RECUES_SAUF_SUIVI = 'etape_pieces_recues_sauf_suivi'
# Fondateur, 15/12/2026 — client joint mais fiche incomplète pour chiffrer :
# « Appeler le client — compléter les informations du devis » d'abord
# (``cadence_filet.infos_devis_dues``), jamais l'étape devis.
ETAPE_INFOS_DEVIS = 'etape_infos_devis'
ETAPE_INFOS_DEVIS_SAUF_SUIVI = 'etape_infos_devis_sauf_suivi'
# Décision fondateur du 16/11/2026 — le DERNIER réveil sans réponse sur un lead
# HORS Froid : un suivi de devis pas allé au bout reprend, sinon le dossier part
# au Froid et rien n'est posé (``cadence_filet.cloturer_reveils_sans_reponse``) ;
# avant, « Préparer et envoyer le devis » demain (``etape_devis_demain_sauf_suivi``).
FROID_APRES_REVEILS_SAUF_SUIVI = 'froid_apres_reveils_sauf_suivi'

#: Le vocabulaire COMPLET — la garde exige qu'il soit égal à l'ensemble des
#: phrases de l'écran ET à l'ensemble des vérificateurs.
CODES = frozenset({
    TOUCHE_SUIVANTE, TOUCHE_SUIVANTE_A_LA_DATE, DERNIERE_FROID_REVEILS,
    DERNIER_REVEIL, RESTE_AU_FROID,
    SORT_DU_FROID, CONTACT_ARRETEE, REVEILS_ARRETES, RELANCES_ARRETEES,
    ETAPE_APPELER, ETAPE_DEVIS_DEMAIN, ETAPE_APPELER_SAUF_SUIVI,
    ETAPE_DEVIS_DEMAIN_SAUF_SUIVI, ETAPE_DEVIS_A_LA_DATE,
    ETAPE_DECIDER_SUITE,
    ETAPE_DEPLACEE_A_LA_DATE, SUIVI_PROPOSITION_DEMARRE,
    ETAPE_PLANIFIER_VISITE, ETAPE_MESSAGE_CRENEAU, ETAPE_DERNIER_APPEL,
    SUITE_SI_PLUS_RIEN_OUVERT, ETIQUETTE_DECISION, NE_PLUS_CONTACTER,
    RIEN_APRES_SIGNATURE, VEILLE_MEME_TOUCHE, QUESTION_PRIX_PAUSE, QUESTION_PRIX_ETAPE,
    ETAPE_DEVIS_MODIFIE, JOURNAL_SUITE_SI_RIEN_OUVERT,
    JOURNAL_DECIDER_SI_RIEN_OUVERT, JOURNAL_SANS_EFFET,
    LEAD_PERDU, VISITE_ABANDONNEE, ETAPE_RAPPEL_CONVENU_A_LA_DATE,
    ETAPE_PLANIFIER_DEMAIN, ETAPE_APPEL_AVANT_FROID, ETAPE_APPEL_TRIMESTRIEL,
    ETAPE_PIECES_RECUES, ETAPE_PIECES_RECUES_SAUF_SUIVI,
    ETAPE_INFOS_DEVIS, ETAPE_INFOS_DEVIS_SAUF_SUIVI,
    FROID_APRES_REVEILS_SAUF_SUIVI,
})

# ── La nature d'une touche ───────────────────────────────────────────────────

#: Un barreau du gabarit de la cadence (ou une touche hors gabarit qui se
#: comporte comme une dernière touche : réveil saisonnier, rappel demandé).
NATURE_BARREAU = 'barreau'
#: L'étape de filet « Préparer et envoyer le devis » : la cocher sans issue
#: vaut « devis parti » (QJ-FUNNEL / RELANCE-SUITE).
NATURE_ENVOI_DEVIS = 'envoi_devis'
#: Une autre étape posée par le filet (hors protocole).
NATURE_FILET = 'filet'
#: La touche de passation (CAD54) : posée À CÔTÉ du plan en cours.
NATURE_PASSATION = 'passation'
#: Un des gestes du rendez-vous de visite technique (VISITE-CADENCE).
NATURE_VISITE = 'visite'

#: La clé de la réponse « Fait — passer à la suite » (aucune issue) : une
#: chaîne vide ferait une clé JSON illisible côté écran.
CLE_SANS_ISSUE = 'sans_issue'
#: CAD47 — la clé du geste « Sauter » (panneau distinct du « Fait »).
CLE_SAUTER = 'sauter'

#: Les canaux d'une touche ÉCRITE : c'est le canal qui décide, après une
#: réponse du client, si la suite est de l'appeler (message répondu) ou de
#: préparer le devis (appel fait) — RELANCE-SUITE.
_CANAUX_ECRITS = ('whatsapp', 'email')

#: SUIVI E15 — les deux PRISES DE CONTACT : celle d'un prospect et celle d'un
#: client déjà acquis (« deuxième affaire », CAD128). Mêmes arrêts, même code
#: « la prise de contact s'arrête ».
_CADENCES_PRISE_DE_CONTACT = ('contact', 'deuxieme_affaire')

# ── SUIVI-PARCOURS — le TYPE d'une étape, lu comme la table le lit ──────────
#
# Les identifiants sont ceux de la table (`etapes[].id`). Les dix étapes que
# le moteur pose depuis Paramètres ont pour identifiant leur CLÉ
# (``cadence_config``) : une étape renommée par la société garde son type.

TYPE_CONTACT_APPEL = 'contact_appel'
TYPE_CONTACT_MESSAGE = 'contact_message'
TYPE_DEVIS = 'devis'
TYPE_APPEL_APRES_REPONSE = 'appel_apres_reponse'
TYPE_MESSAGE_CRENEAU = 'message_creneau'
TYPE_DERNIER_APPEL = 'dernier_appel'
TYPE_RAPPEL_CONVENU = 'rappel_convenu'
TYPE_DECIDER_SUITE = 'decider_suite'
TYPE_SUIVI_APPEL = 'suivi_appel'
TYPE_SUIVI_MESSAGE = 'suivi_message'
TYPE_QUESTION_PRIX = 'question_prix'
TYPE_PLANIFIER = 'planifier'
TYPE_CONFIRMATION = 'confirmation'
TYPE_DEBRIEF = 'debrief'
TYPE_DEVIS_MODIFIE = 'devis_modifie'
TYPE_REVEIL_APPEL = 'reveil_appel'
TYPE_REVEIL_MESSAGE = 'reveil_message'
TYPE_GENERIQUE = 'generique'
#: 16/11/2026 — « Relancer le client pour ses pièces » : l'étape du moteur de
#: clé ``pieces_recues`` (CADV29), née du type générique. Même nom que sa clé.
TYPE_PIECES_RECUES = 'pieces_recues'
#: 15/12/2026 — « Appeler le client — compléter les informations du devis » :
#: l'étape du moteur de clé ``infos_devis``. Même nom que sa clé.
TYPE_INFOS_DEVIS = 'infos_devis'

#: COCKPIT-CONTRÔLE (30/09/2026) — les types de la table, DANS L'ORDRE DE LA
#: TABLE (miroir de ``parcours_suivi.json`` ``etapes[].id`` : le serveur ne
#: lit jamais ce fichier d'écran à l'exécution ; la garde
#: ``tests_cockpit_controle`` exige l'égalité). Le détail ``par_type`` du
#: contrôle du suivi suit cet ordre.
TYPES_ORDONNES = (
    TYPE_CONTACT_APPEL, TYPE_CONTACT_MESSAGE, TYPE_DEVIS,
    TYPE_APPEL_APRES_REPONSE, TYPE_MESSAGE_CRENEAU, TYPE_DERNIER_APPEL,
    TYPE_RAPPEL_CONVENU, TYPE_PIECES_RECUES, TYPE_INFOS_DEVIS,
    TYPE_DECIDER_SUITE, TYPE_SUIVI_APPEL,
    TYPE_SUIVI_MESSAGE, TYPE_QUESTION_PRIX, TYPE_PLANIFIER, TYPE_CONFIRMATION,
    TYPE_DEBRIEF, TYPE_DEVIS_MODIFIE, TYPE_REVEIL_APPEL, TYPE_REVEIL_MESSAGE,
    TYPE_GENERIQUE,
)

#: Clé moteur → type (ils portent le même nom : la table le veut ainsi).
_TYPES_PAR_CLE = frozenset({
    TYPE_DEVIS, TYPE_APPEL_APRES_REPONSE, TYPE_MESSAGE_CRENEAU,
    TYPE_DERNIER_APPEL, TYPE_RAPPEL_CONVENU, TYPE_DECIDER_SUITE,
    TYPE_PLANIFIER, TYPE_CONFIRMATION, TYPE_DEBRIEF, TYPE_DEVIS_MODIFIE,
    TYPE_PIECES_RECUES, TYPE_INFOS_DEVIS,
})

#: Cadence de protocole → (type de l'APPEL, type du MESSAGE). La deuxième
#: affaire EST une prise de contact (celle d'un client acquis) : la table la
#: range sous les deux mêmes types.
_TYPES_PAR_CADENCE = {
    'contact': (TYPE_CONTACT_APPEL, TYPE_CONTACT_MESSAGE),
    'deuxieme_affaire': (TYPE_CONTACT_APPEL, TYPE_CONTACT_MESSAGE),
    'apres_devis': (TYPE_SUIVI_APPEL, TYPE_SUIVI_MESSAGE),
    'reveil': (TYPE_REVEIL_APPEL, TYPE_REVEIL_MESSAGE),
}


def type_etape(etape):
    """SUIVI-PARCOURS — l'identifiant, dans la table du parcours, du TYPE de
    ``etape``. Fonction PURE (aucune requête), reconnaissance dans l'ordre de
    la table : la CLÉ moteur d'abord (``cle_de`` : une étape posée avant la
    clé est reconnue par son libellé PAR DÉFAUT), puis le libellé (la
    question de prix, hors gabarit), puis la cadence et le canal (un canal
    historique « visite » compte comme un appel, ``_canal_configure``).
    Toute étape d'une autre cadence est « générique »."""
    from .cadence_config import cle_de
    from .cadence_reperes import QUESTION_PRIX_LIBELLE

    cle = cle_de(etape)
    if cle in _TYPES_PAR_CLE:
        return cle
    if (not (getattr(etape, 'cle', '') or '')
            and (etape.libelle or '').strip() == QUESTION_PRIX_LIBELLE):
        return TYPE_QUESTION_PRIX
    paire = _TYPES_PAR_CADENCE.get(etape.cadence)
    if paire is None:
        return TYPE_GENERIQUE
    return paire[1] if etape.canal in _CANAUX_ECRITS else paire[0]


#: SUIVI-PARCOURS — les CLÉS de réponse de chaque type, dans l'ORDRE de la
#: table (le miroir de ``parcours_suivi.json`` ; la garde E14 exige
#: l'égalité). Clé d'une réponse = sa ``reponse`` serveur si elle en a une,
#: sinon son issue (``''`` → ``sans_issue``) ; les gestes sans envoi (« la
#: date est calée », « reportée à une autre date ») n'en ont pas — c'est la
#: planification qui clôt l'étape.
REPONSES_PAR_TYPE = {
    TYPE_CONTACT_APPEL: (
        'joint', 'visite_acceptee', 'non_joint', 'rappel', 'plus_tard',
        'attente_accord', 'question_prix', 'refuse',
        'ne_plus_contacter'),
    TYPE_CONTACT_MESSAGE: (
        'joint', 'joint_telephone', 'visite_acceptee', 'non_joint',
        'rappel', 'plus_tard', 'attente_accord', 'question_prix',
        'refuse', 'ne_plus_contacter'),
    # 17/11/2026 — « Ne plus me contacter » retiré des TÂCHES sans client au
    # bout du fil (devis, décider la suite, question de prix, devis modifié) :
    # 74 des 101 oppositions de la prod avaient été posées par erreur ici.
    TYPE_DEVIS: (
        'sans_issue', 'visite_acceptee', 'rappel', 'refuse'),
    TYPE_APPEL_APRES_REPONSE: (
        'joint', 'visite_acceptee', 'non_joint', 'rappel',
        'question_prix', 'refuse', 'ne_plus_contacter'),
    TYPE_MESSAGE_CRENEAU: (
        'sans_issue', 'rappel', 'joint', 'visite_acceptee',
        'question_prix', 'refuse', 'ne_plus_contacter'),
    TYPE_DERNIER_APPEL: (
        'joint', 'visite_acceptee', 'non_joint', 'rappel',
        'question_prix', 'refuse', 'ne_plus_contacter'),
    TYPE_RAPPEL_CONVENU: (
        'joint', 'visite_acceptee', 'non_joint', 'rappel',
        'question_prix', 'refuse', 'ne_plus_contacter'),
    # 16/11/2026 — la 1re réponse de la table (« Oui — pièce reçue ») est un
    # geste SANS envoi propre : aucune clé servie pour elle.
    TYPE_PIECES_RECUES: (
        'sans_issue', 'rappel', 'joint', 'visite_acceptee',
        'question_prix', 'refuse', 'ne_plus_contacter'),
    TYPE_INFOS_DEVIS: (
        'joint', 'visite_acceptee', 'non_joint', 'rappel',
        'question_prix', 'refuse', 'ne_plus_contacter'),
    TYPE_DECIDER_SUITE: (
        'perdu', 'rappel', 'sans_issue'),
    TYPE_SUIVI_APPEL: (
        'joint', 'visite_acceptee', 'non_joint', 'rappel', 'refuse',
        'plus_tard', 'attente_accord', 'question_prix',
        'devis_modifie', 'decision_famille', 'decision_proprietaire',
        'ne_plus_contacter'),
    TYPE_SUIVI_MESSAGE: (
        'joint', 'joint_telephone', 'visite_acceptee', 'non_joint',
        'rappel', 'refuse', 'plus_tard', 'attente_accord',
        'question_prix', 'devis_modifie', 'decision_famille',
        'decision_proprietaire', 'ne_plus_contacter'),
    TYPE_QUESTION_PRIX: (
        'sans_issue', 'rappel', 'refuse'),
    TYPE_PLANIFIER: (
        'rappel', 'non_joint', 'visite_abandonnee', 'refuse',
        'ne_plus_contacter'),
    TYPE_CONFIRMATION: (
        'joint', 'non_joint', 'rappel', 'visite_abandonnee',
        'question_prix', 'refuse', 'ne_plus_contacter'),
    TYPE_DEBRIEF: (
        'joint', 'non_joint', 'rappel', 'visite_abandonnee',
        'question_prix', 'devis_modifie', 'decision_famille',
        'decision_proprietaire', 'refuse', 'ne_plus_contacter'),
    TYPE_DEVIS_MODIFIE: (
        'sans_issue', 'rappel', 'refuse'),
    TYPE_REVEIL_APPEL: (
        'joint', 'visite_acceptee', 'non_joint', 'rappel', 'plus_tard',
        'attente_accord', 'question_prix', 'refuse',
        'ne_plus_contacter'),
    TYPE_REVEIL_MESSAGE: (
        'joint', 'joint_telephone', 'visite_acceptee', 'non_joint',
        'rappel', 'plus_tard', 'attente_accord', 'question_prix',
        'refuse', 'ne_plus_contacter'),
    # 17/11/2026 — « Numéro invalide / pas sur WhatsApp » (issue « non
    # joint ») servi aussi sur une étape générique MESSAGE.
    TYPE_GENERIQUE: (
        'sans_issue', 'visite_acceptee', 'rappel', 'question_prix',
        'refuse', 'non_joint', 'ne_plus_contacter'),
}

#: Les réponses que la table ajoute sur une touche d'APPEL seulement
#: (``reponses_appel`` : Répondeur, Occupé, Numéro invalide, A bloqué — toutes
#: l'issue « non joint »).
REPONSES_APPEL_PAR_TYPE = {
    TYPE_GENERIQUE: ('non_joint',),
}

#: Les TÂCHES de la table (``tache: true``) : elles ont chacune leurs
#: réponses, et le geste « Sauter » n'y est pas proposé.
TYPES_TACHE = frozenset({
    TYPE_DEVIS, TYPE_DECIDER_SUITE, TYPE_QUESTION_PRIX, TYPE_PLANIFIER,
    TYPE_DEVIS_MODIFIE,
})


def type_etape_connu(etape):
    """COCKPIT-CONTRÔLE — ``type_etape`` tel que la touche le SERT (contrat
    ``relance_etape_v2``) : l'identifiant d'un type de la table du parcours,
    ``''`` si la table ne le connaît pas (jamais un type inventé). Pur."""
    type_id = type_etape(etape)
    return type_id if type_id in REPONSES_PAR_TYPE else ''


def est_tache(etape):
    """COCKPIT-CONTRÔLE — l'étape est-elle une TÂCHE de la table (``tache:
    true`` : préparer le devis, décider la suite, question de prix, planifier
    la visite, devis modifié) ? Traitable dès maintenant, jamais « sautée ».
    Pur — le même prédicat en requête est ``q_tache``."""
    return type_etape(etape) in TYPES_TACHE


def q_tache():
    """COCKPIT-CONTRÔLE — ``est_tache`` en REQUÊTE : LA définition SQL d'une
    tâche, la seule (la file du cockpit, le contrôle du suivi). Exactement
    ce que ``type_etape`` reconnaît, dans le même ordre : les CLÉS moteur des
    tâches, leurs libellés PAR DÉFAUT d'avant la clé (``cadence_config.
    q_etape``), puis le libellé de la question de prix (hors gabarit, sans
    clé). Garde : ``tests_cockpit_file`` la confronte à ``type_etape`` sur
    chaque type de la table du parcours."""
    from django.db.models import Q

    from .cadence_config import q_etape
    from .cadence_reperes import QUESTION_PRIX_LIBELLE

    cles = tuple(sorted(TYPES_TACHE & _TYPES_PAR_CLE))
    return q_etape(*cles) | Q(cle='', libelle=QUESTION_PRIX_LIBELLE)


#: COCKPIT-CONTRÔLE B6 — les BARREAUX du protocole : les types de la prise de
#: contact, du suivi de proposition et du réveil (``contact_*``, ``suivi_*``,
#: ``reveil_*``). Ni tâche, ni geste de visite, ni étape de filet : ce sont les
#: seules touches qu'une mesure « par touche » peut comparer entre elles.
TYPES_BARREAU = frozenset(
    type_id for paire in _TYPES_PAR_CADENCE.values() for type_id in paire)


def q_barreau():
    """COCKPIT-CONTRÔLE B6 — ``type_etape`` ∈ ``TYPES_BARREAU``, en REQUÊTE :
    une cadence de protocole, sans clé moteur (ni libellé par défaut d'avant
    la clé) et hors question de prix — exactement l'ordre de reconnaissance
    de ``type_etape``. Garde : ``tests_cockpit_mesure_barreaux`` la confronte
    à ``type_etape`` sur chaque type de la table."""
    from django.db.models import Q

    from .cadence_config import q_etape
    from .cadence_reperes import QUESTION_PRIX_LIBELLE

    return (Q(cadence__in=tuple(sorted(_TYPES_PAR_CADENCE)))
            & ~q_etape(*sorted(_TYPES_PAR_CLE))
            & ~Q(cle='', libelle=QUESTION_PRIX_LIBELLE))


def nature_touche(etape):
    """La nature de ``etape`` — lue sur sa CLÉ (PARAM-CADENCE), exactement
    comme le moteur la lit (``materialiser_touche_suivante``,
    ``est_etape_de_filet``, ``marquer_etape_relance``) : une étape renommée
    garde sa nature ; une étape posée avant la clé est reconnue par son
    libellé par défaut."""
    from .cadence_config import CLE_DEVIS, est_etape
    from .cadence_plan import est_etape_de_filet
    from .cadence_reperes import PASSATION_LIBELLE, est_etape_de_visite

    if est_etape_de_visite(etape):
        return NATURE_VISITE
    if etape.cadence == 'generique' and est_etape(etape, CLE_DEVIS):
        return NATURE_ENVOI_DEVIS
    if (not (getattr(etape, 'cle', '') or '')
            and (etape.libelle or '').strip() == PASSATION_LIBELLE):
        return NATURE_PASSATION
    if est_etape_de_filet(etape):
        return NATURE_FILET
    return NATURE_BARREAU


def lecteur_paliers_actifs(company_id, actives=None):
    """PARAM-CADENCE — ``est_actif(cle)`` : un pilier l'est toujours, un
    PALIER seulement si la société l'a gardé dans « Après l'appel (avant
    devis) ». Lecture PURE et PARESSEUSE : la requête
    (``cadence_config.cles_actives``, qui n'écrit jamais) n'a lieu qu'au
    premier palier interrogé, une fois ; une touche sans société (touche non
    enregistrée des gardes) lit les défauts — tout actif."""
    etat = {'cles': actives}

    def est_actif(cle):
        from apps.parametres.models_relance import CLES_PALIERS, Cadence

        from .cadence_config import cles_actives

        if cle not in CLES_PALIERS:
            return True
        if etat['cles'] is None:
            etat['cles'] = (cles_actives(company_id, Cadence.APRES_CONTACT)
                            if company_id else frozenset(CLES_PALIERS))
        return cle in etat['cles']

    return est_actif


def ordres_des_cadences(company_id):
    """L5S-220 — ``{cadence: ordres actifs}`` de TOUTES les cadences de la
    société en UNE requête, quelle que soit la variété des lignes servies."""
    from apps.parametres.models_relance import (
        CADENCES_DEFAUT, CadenceRelanceEtape)

    par_cadence = {str(cadence): [] for cadence in CADENCES_DEFAUT}
    for cadence, ordre, actif in CadenceRelanceEtape.objects.filter(
            company_id=company_id).values_list('cadence', 'ordre', 'actif'):
        par_cadence.setdefault(cadence, []).append((ordre, actif))
    return {cadence: _ordres_actifs(cadence, lignes)
            for cadence, lignes in par_cadence.items()}


def _ordres_actifs(cadence, lignes):
    """Les ordres actifs de ``lignes`` (``(ordre, actif)``), le gabarit par
    défaut rejoué à blanc quand aucun ne l'est."""
    from apps.parametres.models_relance import CADENCES_DEFAUT

    actifs = {ordre for ordre, actif in lignes if actif}
    if not actifs:
        existants = {ordre for ordre, _actif in lignes}
        defauts = CADENCES_DEFAUT.get(cadence, [])
        actifs = {entree['ordre'] for entree in defauts} - existants
    return frozenset(actifs)


def ordres_de_la_cadence(company_id, cadence):
    """Les ``ordre`` des barreaux ACTIFS de ``cadence`` pour la société — ceux
    que ``CadenceRelanceEtape.cadence_pour`` rendrait, SANS rien écrire.

    ``cadence_pour`` seede la cadence à la volée quand elle n'a aucun barreau
    actif (``get_or_create`` par ordre : seuls les ordres ABSENTS naissent,
    jamais un barreau désactivé ne revient) ; on rejoue ce calcul à blanc
    pour qu'une lecture ne fasse jamais une écriture."""
    from apps.parametres.models_relance import CadenceRelanceEtape

    return _ordres_actifs(cadence, list(CadenceRelanceEtape.objects.filter(
        company_id=company_id, cadence=cadence,
    ).values_list('ordre', 'actif')))


def est_derniere_touche(etape, ordres):
    """Cette touche est-elle la DERNIÈRE de sa cadence — celle après laquelle
    ``materialiser_touche_suivante`` ne fait plus rien naître ?

    MÊME lecture que le moteur (ACRM12) : aucun barreau actif d'ordre supérieur.
    Une touche en cours sur un barreau DÉSACTIVÉ n'est donc pas la dernière s'il
    en reste après elle : la suite part du premier d'entre eux. Un réveil
    saisonnier (CAD74, ordre au-delà du gabarit) reste la dernière. Un réveil
    lit les barreaux que SON lead aura vraiment (``ordres_reveil_du_lead``)."""
    ordres = ordres_reveil_du_lead(etape, ordres)
    return not any(ordre > etape.ordre for ordre in ordres)


def ordres_reveil_du_lead(etape, ordres):
    """Audit des cadences (17/11/2026) — les barreaux ``reveil`` qui existeront
    VRAIMENT pour le lead de ``etape``, par la règle du moteur
    (``materialiser_touche_suivante`` tranche le gabarit à
    ``nombre_reveils_permis``) : un barreau existe s'il est déjà posé dans la
    même génération, ou si le lead a droit à ce rang. Sans elle, le J30 du
    pilote (un seul réveil) promettait une suite qui ne vient jamais et un
    « À rappeler le… » y perdait sa date. Autre cadence, touche sans lead
    enregistré ou sans barreau après elle : ``ordres`` inchangés."""
    ordres = frozenset(ordres or ())
    lead = getattr(etape, 'lead', None)
    if (etape.cadence != 'reveil' or getattr(lead, 'pk', None) is None
            or not any(ordre > etape.ordre for ordre in ordres)):
        return ordres
    from .cadence_plan import nombre_reveils_permis

    poses = lead.relance_etapes.filter(cadence='reveil')
    if etape.cadence_depart is not None:
        poses = poses.filter(cadence_depart=etape.cadence_depart)
    poses = ordres & set(poses.values_list('ordre', flat=True))
    permis = nombre_reveils_permis(lead)
    return poses | (ordres if permis is None
                    else frozenset(sorted(ordres)[:permis]))


def est_appel_de_signal(etape):
    """D-SUIVI-28 — l'étape est-elle un des deux signaux « appeler »
    (« Proposition rouverte », « Questionnaire complété »), posé en APPEL ?
    Hors gabarit, sans clé : reconnu par son libellé, comme à sa pose. Pur."""
    from .cadence_signaux import SIGNAL_CADENCE, TOUCHES_SIGNAL

    return (etape.cadence == SIGNAL_CADENCE
            and etape.canal not in _CANAUX_ECRITS
            and not (getattr(etape, 'cle', '') or '')
            and (etape.libelle or '').strip() in TOUCHES_SIGNAL.values())


def cles_de_reponse(etape):
    """SUIVI-PARCOURS — les clés des réponses que l'écran propose sur
    ``etape``, EXACTEMENT celles de la table pour son type
    (``REPONSES_PAR_TYPE``, dans l'ordre de la table), suivies de ``sauter``
    quand l'étape l'autorise (jamais sur une TÂCHE : devis, planifier la
    visite, décider la suite, devis modifié, question de prix).
    D-SUIVI-28 — un signal « appeler » est un VRAI appel : « Client joint » y
    prend la place de « Fait » sans issue.

    Signature TOLÉRANTE : un appelant qui passe encore une CADENCE (chaîne)
    reçoit les clés d'une touche d'APPEL de cette cadence."""
    if isinstance(etape, str):
        from .models import RelanceEtape

        etape = RelanceEtape(cadence=etape, canal=RelanceEtape.Canal.APPEL)
    type_id = type_etape(etape)
    cles = list(REPONSES_PAR_TYPE[type_id])
    if etape.canal not in _CANAUX_ECRITS:
        cles += [cle for cle in REPONSES_APPEL_PAR_TYPE.get(type_id, ())
                 if cle not in cles]
    if est_appel_de_signal(etape):
        cles = ['joint' if cle == CLE_SANS_ISSUE else cle for cle in cles]
    if type_id not in TYPES_TACHE:
        cles.append(CLE_SAUTER)
    return cles


def _appeler_apres_message(etape, est_actif, canal=None):
    """Message répondu → l'appeler, sauf si la société a désactivé ce
    palier (PARAM-CADENCE) : le moteur pose alors le devis. ``canal`` : le
    canal RÉEL de la touche quand il diffère du prévu (SUIVI E16 — « Client
    joint au téléphone » sur une touche message est un APPEL abouti)."""
    from .cadence_config import CLE_APPEL_APRES_REPONSE

    return ((canal or etape.canal) in _CANAUX_ECRITS
            and est_actif(CLE_APPEL_APRES_REPONSE))


def _filet_apres_reponse(etape, est_actif, canal=None):
    """L'étape que le filet pose quand un client « joint » ne laisse rien
    d'ouvert : message répondu → l'appeler ; appel fait → le devis demain."""
    return (ETAPE_APPELER if _appeler_apres_message(etape, est_actif, canal)
            else ETAPE_DEVIS_DEMAIN)


def _filet_apres_reponse_sauf_suivi(etape, est_actif, canal=None):
    return (ETAPE_APPELER_SAUF_SUIVI
            if _appeler_apres_message(etape, est_actif, canal)
            else ETAPE_DEVIS_DEMAIN_SAUF_SUIVI)


def _codes_barreau(etape, issue, *, derniere, au_froid, est_actif,
                   canal=None, lecteur=None):
    """Un barreau du protocole (ou une touche hors gabarit, traitée comme une
    dernière touche). ``canal`` : le canal RÉEL (SUIVI E16), qui décide de
    la suite d'un client joint à la place du canal prévu. ``lecteur`` : les cycles
    du pro (CADV102) lus en lot (``LecteurParcage``)."""
    from .cadence_touche import CADENCES_ARRETEES_PAR_ISSUE
    from .cadence_reperes import OUTCOME_VISITE_ACCEPTEE

    cadence = etape.cadence
    # La cadence de la touche SURVIT-elle à l'issue ? (récepteur MRY9, et
    # `issue_fait_naitre_la_suite` qui lit la même table.)
    survit = cadence not in CADENCES_ARRETEES_PAR_ISSUE.get(issue, ())

    if issue == 'refuse':
        return [RELANCES_ARRETEES,
                RESTE_AU_FROID if au_froid else ETAPE_DECIDER_SUITE]

    if issue in ('joint', 'interesse'):
        codes = [SORT_DU_FROID] if au_froid else []
        if cadence in _CADENCES_PRISE_DE_CONTACT:
            # SUIVI E15 — la deuxième affaire s'arrête comme la prise de
            # contact : l'étape de filet, jamais le barreau 2 en plus.
            return codes + [CONTACT_ARRETEE,
                            _filet_apres_reponse(etape, est_actif, canal)]
        if cadence == 'reveil':
            return codes + [REVEILS_ARRETES,
                            _filet_apres_reponse_sauf_suivi(
                                etape, est_actif, canal)]
        if cadence == 'apres_devis':
            # Le filet du récepteur POURSUIT le plan (CAD1) : la touche
            # suivante naît. SUIVI E6 (30/09/2026) — avec OU SANS devis dans
            # l'ERP : un suivi sans devis (parti hors ERP) est poursuivi
            # depuis son dernier barreau consommé, il ne pose plus l'étape
            # devis à côté du suivant.
            # SUIVI E22 (décision fondateur du 30/09/2026) — après la
            # DERNIÈRE touche, jamais « Préparer et envoyer le devis » (il est
            # déjà parti) ni « l'appeler » : le récepteur pose « Décider la
            # suite », pour demain (``services.est_derniere_touche_du_suivi``,
            # même critère de rang que ``derniere``). Le canal réel (SUIVI
            # E16) n'y change rien.
            return codes + ([ETAPE_DECIDER_SUITE] if derniere
                            else [TOUCHE_SUIVANTE])
        # Cadence générique (historique) : le filet pose son étape (rien
        # d'ouvert, aucun devis relançable) ET, la cadence survivant à
        # l'issue, la touche suivante naît aussi.
        if survit and not derniere:
            codes.append(TOUCHE_SUIVANTE)
        return codes + [_filet_apres_reponse(etape, est_actif, canal)]

    if issue == OUTCOME_VISITE_ACCEPTEE:
        # 24/09/2026 — sur la prise de contact et le réveil, l'issue arrête
        # la cadence exactement comme « joint » (même table, récepteur MRY9,
        # qui sort aussi un dormant du Froid) ; partout, la seule suite est
        # l'étape « Planifier la visite technique convenue ».
        codes = [SORT_DU_FROID] if au_froid else []
        if cadence in _CADENCES_PRISE_DE_CONTACT and not survit:
            codes.append(CONTACT_ARRETEE)
        if cadence == 'reveil' and not survit:
            codes.append(REVEILS_ARRETES)
        return codes + [ETAPE_PLANIFIER_VISITE]

    if issue == 'rappel':
        if not derniere:
            return [TOUCHE_SUIVANTE_A_LA_DATE]
        if cadence == 'reveil':
            # SUIVI E17 (30/09/2026) — le DERNIER réveil : la date n'est plus
            # perdue. Le dossier sort du Froid (s'il y est) et l'appel
            # « Rappeler le client — rappel convenu » est posé à la date et
            # à l'heure choisies (``services.est_dernier_reveil``, même
            # critère de rang que ``derniere``).
            return (([SORT_DU_FROID] if au_froid else [])
                    + [ETAPE_RAPPEL_CONVENU_A_LA_DATE])
        if (cadence in _CADENCES_PRISE_DE_CONTACT
                or cadence == 'apres_devis'):
            # SUIVI E23 (décision fondateur du 30/09/2026) — la DERNIÈRE
            # touche de la prise de contact : plus « Préparer et envoyer le
            # devis » à la date choisie, l'appel « Rappeler le client —
            # rappel convenu » à la date et à l'heure convenues
            # (``services.est_derniere_touche_de_contact``, même critère de
            # rang que ``derniere``). SUIVI E24 — la deuxième affaire aussi.
            # SUIVI E25 — et la dernière touche du suivi de proposition
            # (``services.est_derniere_touche_du_suivi``) : le devis est déjà
            # parti.
            return [ETAPE_RAPPEL_CONVENU_A_LA_DATE]
        return [ETAPE_DEVIS_A_LA_DATE]

    # « pas de réponse » (et ses précisions Répondeur/Occupé/numéro invalide),
    # ou « Fait — passer à la suite » sur la cadence générique.
    if not derniere:
        return [TOUCHE_SUIVANTE] + ([RESTE_AU_FROID] if au_froid else [])
    if cadence in ('contact', 'apres_devis', 'deuxieme_affaire'):
        # MRY11 — la cadence s'épuise sans réponse : parking Froid + réveils.
        # SUIVI E26 (décision fondateur du 30/09/2026) — la deuxième affaire
        # aussi : c'est la prise de contact d'un client acquis, elle finit
        # comme elle (``services._CLOTURE_PLAFOND``).
        # CADV102 — le pro part en Standby trimestriel tant qu'il a des cycles.
        from .fiche_funnel import RAISON_STANDBY_TRIMESTRIEL, raison_fin_de_cadence

        if (raison_fin_de_cadence(getattr(etape, 'lead', None), cadence, lecteur)
                == RAISON_STANDBY_TRIMESTRIEL):
            return [ETAPE_APPEL_TRIMESTRIEL]
        return [DERNIERE_FROID_REVEILS]
    if cadence == 'reveil':
        # La cadence réveil ne pose jamais d'autre réveil ; au Froid rien ne
        # change (CAD16) ; hors Froid, le dossier y part sans rien poser, sauf
        # suivi de devis repris (décision fondateur du 16/11/2026).
        return ([DERNIER_REVEIL] if au_froid
                else [FROID_APRES_REVEILS_SAUF_SUIVI])
    # Générique : aucune clôture, le filet pose sa suite.
    return [ETAPE_DEVIS_DEMAIN]


def _codes_envoi_devis(issue):
    """« Préparer et envoyer le devis (ou fixer un rappel) »."""
    from .cadence_reperes import OUTCOME_VISITE_ACCEPTEE

    if issue == '':
        return [SUIVI_PROPOSITION_DEMARRE]
    if issue == OUTCOME_VISITE_ACCEPTEE:
        # 24/09/2026 — une ISSUE est saisie : l'étape n'est PAS lue comme
        # « devis parti » (seule la clôture SANS issue l'est). Le devis se
        # préparera après la visite, au retour terrain.
        return [ETAPE_PLANIFIER_VISITE]
    if issue == 'rappel':
        return [ETAPE_DEPLACEE_A_LA_DATE]
    if issue == 'refuse':
        return [RELANCES_ARRETEES, ETAPE_DECIDER_SUITE]
    # « pas de réponse » : la ceinture anti-tapis-roulant refuse de re-poser
    # la même étape — c'est l'étape de décision qui prend le relais.
    return [ETAPE_DECIDER_SUITE]


def _codes_filet(etape, issue, est_actif):
    """Une autre étape posée par le filet (hors protocole).

    PARAM-CADENCE — l'escalier se lit en CLÉS (``cle_de``) et saute un
    palier désactivé, exactement comme le moteur
    (``services.prochain_palier_sans_reponse``). Dossier Signé : ni étape de
    suite ni décision (la garde du filet), seuls le rappel et la visite posent."""
    from . import stages
    from .cadence_config import CLE_DERNIER_APPEL, CLE_MESSAGE_CRENEAU, cle_de
    from .cadence_filet import prochain_palier_sans_reponse
    from .cadence_reperes import OUTCOME_VISITE_ACCEPTEE

    if issue == OUTCOME_VISITE_ACCEPTEE:
        # 24/09/2026 — la suite est de caler la visite, rien d'autre.
        return [ETAPE_PLANIFIER_VISITE]
    if issue == 'rappel':
        # SUIVI E10 — sur « proposer un créneau », le créneau convenu devient
        # l'appel « rappel convenu » ; partout ailleurs (CAD3), l'étape est
        # déplacée à la date.
        if cle_de(etape) == CLE_MESSAGE_CRENEAU:
            return [ETAPE_RAPPEL_CONVENU_A_LA_DATE]
        return [ETAPE_DEPLACEE_A_LA_DATE]
    signe = getattr(getattr(etape, 'lead', None), 'stage', None) == stages.SIGNED
    if issue == 'refuse':
        return [RELANCES_ARRETEES,
                RIEN_APRES_SIGNATURE if signe else ETAPE_DECIDER_SUITE]
    if signe:
        return [RIEN_APRES_SIGNATURE]
    if issue in ('joint', 'interesse'):
        # SUIVI-PARCOURS — « Client joint » sur une étape de filet : le
        # récepteur MRY9 pose la suite selon le CANAL de la touche (message
        # répondu → l'appeler ; appel abouti → le devis), sauf si le suivi
        # d'un devis envoyé reprend.
        return [_filet_apres_reponse_sauf_suivi(etape, est_actif)]
    palier = prochain_palier_sans_reponse(cle_de(etape), issue, est_actif)
    if palier == CLE_MESSAGE_CRENEAU:
        return [ETAPE_MESSAGE_CRENEAU]
    if palier == CLE_DERNIER_APPEL:
        return [ETAPE_DERNIER_APPEL]
    return [ETAPE_DEVIS_DEMAIN_SAUF_SUIVI]


def _codes_a_cote_du_plan(issue, *, cle=''):
    """Une touche posée À CÔTÉ du plan en cours (geste de visite, passation) :
    ce qu'elle déclenche dépend de ce qui reste OUVERT à côté d'elle — d'où
    des phrases conditionnelles, vérifiées dans chacune de leurs branches.
    ``cle`` : la clé moteur de la touche (``cadence_config.cle_de``)."""
    from .cadence_config import CLE_DEVIS_MODIFIE, CLE_PLANIFIER
    from .cadence_reperes import OUTCOME_VISITE_ACCEPTEE

    if issue == 'refuse':
        return [RELANCES_ARRETEES, ETAPE_DECIDER_SUITE]
    if issue == '' and cle == CLE_DEVIS_MODIFIE:
        # SUIVI E13 — « Devis modifié envoyé » : exactement l'étape devis,
        # le dossier passe « Devis envoyé » et son suivi démarre (ou se
        # poursuit).
        return [SUIVI_PROPOSITION_DEMARRE]
    if issue == 'non_joint' and cle == CLE_PLANIFIER:
        # SUIVI E12 — le client a accepté la visite : on réessaie de caler
        # la date demain, jamais le devis à la place.
        return [ETAPE_PLANIFIER_DEMAIN]
    if issue == OUTCOME_VISITE_ACCEPTEE:
        return [ETAPE_PLANIFIER_VISITE]
    if issue == 'rappel':
        # SUIVI E3 (30/09/2026) — « À rappeler le… » sur une étape de VISITE
        # la DÉPLACE à la date, comme une étape de filet (CAD3) : la visite à
        # planifier ou le débrief ne disparaît plus au profit du filet.
        return [ETAPE_DEPLACEE_A_LA_DATE]
    # « pas de réponse », « Fait » sans issue ou saut (CAD47) : décision
    # fondateur du 24/09/2026, une étape de visite n'ÉPUISE plus la cadence
    # après-devis (plus de clôture MRY11 au Froid). Si rien d'autre n'est
    # ouvert, le filet prend le relais : le plan s'il n'est pas allé au bout,
    # sinon une étape de suite (le débrief sans réponse : « Rappeler — dernier
    # essai avant de chiffrer », ``_FILET_SANS_REPONSE_PALIERS``).
    return [SUITE_SI_PLUS_RIEN_OUVERT]


def _codes_sauter(etape, *, nature, derniere, au_froid, est_actif, lecteur=None):
    """CAD47 — ce que fait « Sauter » : le moteur clôt la touche SAUTÉE sans
    issue (``marquer_etape_relance``), et la suite est celle d'une touche
    close sans réponse — barreau suivant, clôture au Froid après la dernière,
    filet sinon.

    SUIVI E7 (30/09/2026) — sauter l'étape « préparer et envoyer le devis »
    ne vaut PLUS « devis parti » : rien n'a été envoyé. La ceinture
    anti-tapis-roulant du filet refuse de re-poser la touche close et pose
    « Décider la suite »."""
    if nature == NATURE_ENVOI_DEVIS:
        return [ETAPE_DECIDER_SUITE]
    if nature == NATURE_FILET:
        return _codes_filet(etape, '', est_actif)
    if nature in (NATURE_VISITE, NATURE_PASSATION):
        return _codes_a_cote_du_plan('')
    return _codes_barreau(etape, '', derniere=derniere, au_froid=au_froid,
                          est_actif=est_actif, lecteur=lecteur)


def _codes_question_prix(etape, *, nature, au_froid):
    """L5S-077 — la question de prix met en PAUSE le suivi de proposition ;
    ailleurs elle arrête la prise de contact ou les réveils
    (``cadence_reponses.repondre_question_prix``)."""
    if nature == NATURE_BARREAU and etape.cadence == 'apres_devis':
        return [QUESTION_PRIX_PAUSE]
    codes = [SORT_DU_FROID] if au_froid else []
    if nature == NATURE_BARREAU and etape.cadence in _CADENCES_PRISE_DE_CONTACT:
        codes.append(CONTACT_ARRETEE)
    if etape.cadence == 'reveil':
        codes.append(REVEILS_ARRETES)
    return codes + [QUESTION_PRIX_ETAPE]


def _codes_reponse_client(cle, *, nature, derniere):
    """Les RÉPONSES DU CLIENT (``REPONSES_TOUCHE``, CAD-A)."""
    from .cadence_reponses import (
        REPONSE_ATTENTE_ACCORD,
        REPONSE_DECISION_FAMILLE,
        REPONSE_DECISION_PROPRIETAIRE,
        REPONSE_DEVIS_MODIFIE,
        REPONSE_NE_PLUS_CONTACTER,
        REPONSE_PERDU,
        REPONSE_PLUS_TARD,
        REPONSE_VISITE_ABANDONNEE,
    )

    if cle == REPONSE_NE_PLUS_CONTACTER:
        return [NE_PLUS_CONTACTER]
    if cle == REPONSE_PERDU:
        return [LEAD_PERDU]
    if cle == REPONSE_VISITE_ABANDONNEE:
        return [VISITE_ABANDONNEE, SUITE_SI_PLUS_RIEN_OUVERT]
    if cle in (REPONSE_PLUS_TARD, REPONSE_ATTENTE_ACCORD):
        # AGR520 — « En attente d'un accord » : EXACTEMENT la veille de
        # « Plus tard » (l'étiquette posée en plus n'annonce rien d'autre).
        return [VEILLE_MEME_TOUCHE]
    a_cote = nature in (NATURE_VISITE, NATURE_PASSATION)
    if cle == REPONSE_DEVIS_MODIFIE:
        return [ETAPE_DEVIS_MODIFIE]
    if cle in (REPONSE_DECISION_FAMILLE, REPONSE_DECISION_PROPRIETAIRE):
        # L'étiquette, puis une issue « à rappeler » SANS date, qui suit la
        # mécanique ordinaire de la touche.
        if a_cote:
            return [ETIQUETTE_DECISION, SUITE_SI_PLUS_RIEN_OUVERT]
        # SUIVI E25 (30/09/2026) — sur la DERNIÈRE touche du suivi de
        # proposition (la seule cadence où la réponse est servie), jamais
        # « Préparer et envoyer le devis » (déjà parti) : l'étiquette, puis
        # « Décider la suite » pour demain
        # (``services.repondre_decision_a_plusieurs``).
        return [ETIQUETTE_DECISION,
                ETAPE_DECIDER_SUITE if derniere else TOUCHE_SUIVANTE]
    return []


class LecteurParcage:
    """D-CADV22-PROMESSE — ce que la promesse lit pour compter, EN LOT : UNE
    requête pour les touches de la page (``touches``), à la première DERNIÈRE
    touche rencontrée (patron ``_visite_du_lead``), jamais une par touche. Les
    cycles de Standby d'un pro (CADV102) se lisent de même."""

    def __init__(self, touches=None, message_ouvert=None):
        self.touches = touches
        self._message_ouvert = message_ouvert
        self._comptes = {}
        self._exiges = {}
        self._cycles = {}
        self._pieces = {}
        self._infos = {}
        self._historique = {}
        self._releves = {}
        self._suivis = {}

    def historique(self, lead):
        """``cadence_filet._client_a_deja_repondu``, en lot. Un lead non
        enregistré (contrôles purs) garde le cas général : vrai."""
        from apps.ventes.selectors import leads_ayant_recu_un_devis

        from .cadence_filet import q_traces_de_reponse
        from .cadence_plan import ISSUES_CLIENT_JOINT
        from .models import LeadActivity, RelanceEtape

        if lead is None or lead.pk is None:
            return True
        if lead.pk not in self._historique:
            ids = {t.lead_id for t in (self.touches or ())} | {lead.pk}
            vus = set(LeadActivity.objects.filter(
                lead_id__in=ids, outcome__in=ISSUES_CLIENT_JOINT,
            ).values_list('lead_id', flat=True))
            vus |= leads_ayant_recu_un_devis(lead.company_id, list(ids))
            vus |= set(RelanceEtape.objects.filter(lead_id__in=ids).filter(
                q_traces_de_reponse()).values_list('lead_id', flat=True))
            self._historique.update({i: i in vus for i in ids})
        return self._historique[lead.pk]

    def pieces(self, lead):
        """``etat_pieces_ci`` (CADV29), en lot ; un lead non enregistré (contrôles
        purs) n'a encore rien reçu."""
        from .cadence_filet import etat_pieces_ci

        if lead.pk is None:
            return False, 0
        if lead.pk not in self._pieces:
            self._pieces.update(etat_pieces_ci(
                {t.lead_id for t in (self.touches or ())} | {lead.pk}))
        return self._pieces[lead.pk]

    def infos(self, lead):
        """``(appels d'information déjà posés, ce qui manque pour chiffrer)`` —
        les passages en lot (``cadence_filet.passes_infos_devis``)."""
        from .cadence_filet import infos_devis_manquantes, passes_infos_devis

        if lead.pk is None:
            # Contrôles purs : le cas général, la fiche permet de chiffrer.
            return 0, []
        if lead.pk not in self._infos:
            passes = passes_infos_devis(
                {t.lead_id for t in (self.touches or ())} | {lead.pk})
            self._infos.update({i: [n, None] for i, n in passes.items()})
        ligne = self._infos[lead.pk]
        if ligne[1] is None:
            ligne[1] = infos_devis_manquantes(lead, self.pieces(lead)[0])
        return ligne[0], ligne[1]

    def releve_eau(self, lead):
        """``cadence_filet.releves_eau_avant_devis``, en lot : le relevé du
        point d'eau passe-t-il avant le devis de ce lead agricole ?"""
        from .cadence_filet import releve_eau_possible, releves_eau_avant_devis

        if not releve_eau_possible(lead):
            return False
        if lead.pk is None:
            return True
        if lead.pk not in self._releves:
            leads = {t.lead_id: t.lead for t in (self.touches or ())
                     if t.company_id == lead.company_id}
            leads[lead.pk] = lead
            dus = releves_eau_avant_devis(list(leads.values()), lead.company_id)
            self._releves.update({i: i in dus for i in leads})
        return self._releves[lead.pk]

    def suivi_reprend(self, lead):
        """Le filet reprendrait-il le suivi d'un devis envoyé
        (``cadence_filet._reprendre_suivi_de_proposition``) ? Lecture seule."""
        from apps.ventes.selectors import dernier_devis_relancable_du_lead

        from .cadence_filet import _dernier_barreau_consomme

        if lead.pk is None:
            return False
        if lead.pk not in self._suivis:
            devis = dernier_devis_relancable_du_lead(lead)
            consomme = _dernier_barreau_consomme(lead, 'apres_devis', devis)
            self._suivis[lead.pk] = (
                devis is not None if consomme is None
                else not est_derniere_touche(consomme, ordres_de_la_cadence(
                    lead.company_id, 'apres_devis')))
        return self._suivis[lead.pk]

    def cycles(self, lead):
        """``cycles_standby(lead)``, en lot."""
        from .fiche_funnel import cycles_standby_en_lot

        if lead.pk not in self._cycles:
            self._cycles.update(cycles_standby_en_lot(
                {t.lead_id for t in (self.touches or ())} | {lead.pk}))
        return self._cycles[lead.pk]

    def comptes(self, lead_id):
        """``{kind: tentatives signées d'un humain}`` du lead."""
        from django.db.models import Count

        from .models import LeadActivity

        if lead_id not in self._comptes:
            ids = {t.lead_id for t in (self.touches or ())} | {lead_id}
            self._comptes.update({i: {} for i in ids})
            for lid, kind, nombre in (
                    LeadActivity.objects
                    .filter(lead_id__in=ids, user__isnull=False)
                    .order_by().values_list('lead_id', 'kind')
                    .annotate(nombre=Count('pk'))):
                self._comptes[lid][kind] = nombre
        return self._comptes[lead_id]

    def exiges(self, lead):
        from .fiche_funnel import appels_exiges_injoignable

        if lead.company_id not in self._exiges:
            self._exiges[lead.company_id] = appels_exiges_injoignable(lead)
        return self._exiges[lead.company_id]

    def message_ouvert(self, etape):
        from .cadence_reperes import prefixe_activite_message_ouvert
        from .models import LeadActivity

        if self._message_ouvert is not None:
            return self._message_ouvert(etape) is not None
        return etape.lead.activites.filter(
            kind=LeadActivity.Kind.WHATSAPP,
            body__startswith=prefixe_activite_message_ouvert(etape)).exists()


def _ce_que_la_cloture_trace(cle, etape, lecteur):
    """Ce que la clôture de ``etape`` par la réponse ``cle`` ajoute au compte du
    parcage : ``(appel_en_plus, touche_en_plus)``. « Sauter » n'ajoute rien, un
    message déjà ouvert depuis l'ERP a déjà sa ligne (CADV9) : mêmes règles que
    la ligne de chatter de ``marquer_etape_relance``."""
    from .models import Lead, RelanceEtape

    if cle == CLE_SAUTER:
        return False, False
    if etape.canal == RelanceEtape.Canal.APPEL:
        return True, True
    if (etape.canal != RelanceEtape.Canal.WHATSAPP
            or etape.lead.contact_preference
            != Lead.ContactPreference.WHATSAPP_ONLY):
        return False, True
    return not lecteur.message_ouvert(etape), True


def conditions_de_parcage(etape, *, ordres=None, lecteur=None):
    """D-CADV22-PROMESSE (fondateur, 02/11/2026) — ``{cle: phrase}`` pour chaque
    réponse de la DERNIÈRE touche qui n'atteindrait pas la mise au Froid :
    « 3 appels sur 5 tracés », « Aucune étape tracée ». Vide sinon.

    La règle est celle du parcage (``fiche_funnel.manque_au_parcage``), lue APRÈS
    la clôture que la réponse ferait ; aucune écriture, aucune requête hors d'une
    dernière touche, une lecture en lot sur une liste (``LecteurParcage``).
    Un lead non enregistré (contrôles purs) n'a rien à compter."""
    from . import stages
    from .cadence_reperes import _CLOTURE_PLAFOND
    from .fiche_funnel import _rang_funnel, manque_au_parcage, raison_fin_de_cadence
    from .models import RelanceEtape

    lead = getattr(etape, 'lead', None)
    plafond = _CLOTURE_PLAFOND.get(etape.cadence)
    if (plafond is None or lead is None or lead.pk is None
            or etape.statut != RelanceEtape.Statut.A_FAIRE
            or nature_touche(etape) != NATURE_BARREAU):
        return {}
    if ordres is None:
        ordres = ordres_de_la_cadence(etape.company_id, etape.cadence)
    # Même garde que ``cloturer_cadence`` : un lead plus avancé ne parque pas.
    if (not est_derniere_touche(etape, ordres) or (
            lead.stage != stages.COLD
            and _rang_funnel(lead.stage) > _rang_funnel(plafond))):
        return {}
    lecteur = lecteur or LecteurParcage()
    raison = raison_fin_de_cadence(lead, etape.cadence, lecteur)
    exiges = lecteur.exiges(lead) if raison == 'injoignable' else None
    conditions = {}
    for cle in cles_de_reponse(etape):
        # Seules ces réponses mènent à la mise au Froid (``_codes_barreau``).
        if cle not in ('non_joint', CLE_SANS_ISSUE, CLE_SAUTER):
            continue
        appel, touche = _ce_que_la_cloture_trace(cle, etape, lecteur)
        manque = manque_au_parcage(
            lead, raison, appel_en_plus=appel, touche_en_plus=touche,
            comptes=lecteur.comptes(lead.pk), exiges=exiges)
        if manque is None:
            continue
        trouves, requis = manque
        conditions[cle] = (
            f'{trouves} appel{"s" if trouves > 1 else ""} sur {requis} '
            f'tracé{"s" if trouves > 1 else ""}' if requis
            else 'Aucune étape tracée')
    return conditions


#: CADV29 — ce que devient la promesse du devis quand « Pièces reçues ? » passe avant.
_PIECES_A_LA_PLACE_DU_DEVIS = {
    ETAPE_DEVIS_DEMAIN: ETAPE_PIECES_RECUES,
    ETAPE_DEVIS_DEMAIN_SAUF_SUIVI: ETAPE_PIECES_RECUES_SAUF_SUIVI,
}


#: Fondateur, 17/11/2026 — les réponses où le client PARLE : leur étape devis reste.
_CLES_CLIENT_REPOND = ('joint', 'interesse', 'joint_telephone', 'visite_acceptee')
_CODES_DEVIS_DEMAIN = (ETAPE_DEVIS_DEMAIN, ETAPE_DEVIS_DEMAIN_SAUF_SUIVI)


def _decider_si_jamais_repondu(etape, cle, codes, lecteur):
    """Fondateur, 17/11/2026 — la promesse dit ce que le filet fait
    (``assurer_prochaine_etape_apres_succes``) : sans réponse, le devis d'un
    client jamais joint ni chiffré devient « Décider la suite »."""
    from .cadence_config import CLE_DECIDER_SUITE, cle_de

    if (cle in _CLES_CLIENT_REPOND or not set(codes) & set(_CODES_DEVIS_DEMAIN)
            or cle_de(etape) == CLE_DECIDER_SUITE
            or lecteur.historique(getattr(etape, 'lead', None))):
        return codes
    return [ETAPE_DECIDER_SUITE if code in _CODES_DEVIS_DEMAIN else code
            for code in codes]


def _pieces_avant_devis(etape, codes, lecteur):
    """CADV29 — la promesse dit ce que le moteur fera (``pieces_ci_dues``). La
    lecture n'a lieu que pour un lead pro à qui le devis serait promis."""
    from .cadence_config import cle_de
    from .cadence_filet import pieces_ci_dues
    from .cadence_messages import SEGMENTS_PRO

    lead = getattr(etape, 'lead', None)
    if (getattr(lead, 'type_installation', None) not in SEGMENTS_PRO
            or not _PIECES_A_LA_PLACE_DU_DEVIS.keys() & set(codes)):
        return codes
    if not pieces_ci_dues(lead, cle_de(etape), *lecteur.pieces(lead)):
        return codes
    return [_PIECES_A_LA_PLACE_DU_DEVIS.get(code, code) for code in codes]


def _releve_eau_avant_devis(etape, codes, lecteur):
    """AGR530 — la promesse dit ce que le moteur fera
    (``cadence_filet._poser_releve_point_eau``) : le devis d'un pompage au point
    d'eau inconnu cède la place à « Planifier la visite technique convenue ».
    Quand le devis n'était promis que « sauf suivi », la branche est tranchée
    ici : le suivi qui reprend, ou la visite."""
    lead = getattr(etape, 'lead', None)
    if (lead is None or not set(codes) & set(_CODES_DEVIS_DEMAIN)
            or not lecteur.releve_eau(lead)):
        return codes
    remplace = {ETAPE_DEVIS_DEMAIN: ETAPE_PLANIFIER_VISITE}
    if ETAPE_DEVIS_DEMAIN_SAUF_SUIVI in codes:
        remplace[ETAPE_DEVIS_DEMAIN_SAUF_SUIVI] = (
            TOUCHE_SUIVANTE if lecteur.suivi_reprend(lead)
            else ETAPE_PLANIFIER_VISITE)
    return [remplace.get(code, code) for code in codes]


#: 15/12/2026 — ce que devient la promesse du devis quand l'appel d'information
#: passe avant.
_INFOS_A_LA_PLACE_DU_DEVIS = {
    ETAPE_DEVIS_DEMAIN: ETAPE_INFOS_DEVIS,
    ETAPE_DEVIS_DEMAIN_SAUF_SUIVI: ETAPE_INFOS_DEVIS_SAUF_SUIVI,
}


def _infos_avant_devis(etape, cle, codes, lecteur):
    """Fondateur, 15/12/2026 — la promesse dit ce que le moteur fera
    (``cadence_filet.infos_devis_dues``) : fiche incomplète, le devis promis
    devient l'appel d'information. Un pompage au point d'eau inconnu a déjà
    échangé son devis contre la visite (``_releve_eau_avant_devis``)."""
    from .cadence_config import cle_de
    from .cadence_filet import infos_devis_dues

    lead = getattr(etape, 'lead', None)
    if lead is None or not _INFOS_A_LA_PLACE_DU_DEVIS.keys() & set(codes):
        return codes
    issue = 'non_joint' if cle == 'non_joint' else ''
    if not infos_devis_dues(cle_de(etape), issue, *lecteur.infos(lead)):
        return codes
    return [_INFOS_A_LA_PLACE_DU_DEVIS.get(code, code) for code in codes]


def promesses_touche(etape, *, ordres=None, est_actif=None, conditions=None,
                     lecteur=None):
    """``{cle_de_reponse: [codes d'effet]}`` pour chaque réponse que le
    panneau « Fait » propose sur ``etape`` — les clés de ``cles_de_reponse``
    (la table du parcours, SUIVI-PARCOURS), ``sauter`` compris quand l'étape
    le propose.

    ``ordres`` : les barreaux actifs de sa cadence
    (``ordres_de_la_cadence``) — passé par le sérialiseur, qui les met en
    cache par (société, cadence). ``est_actif`` : le lecteur des paliers
    gardés par la société (``lecteur_paliers_actifs``, PARAM-CADENCE) — mis
    en cache par société de la même façon. Une touche déjà traitée n'a plus
    de suite à annoncer : ``{}``. ``conditions`` : ``conditions_de_parcage`` déjà
    lue (le sérialiseur sert les deux) — une réponse qui y figure n'annonce pas
    le Froid mais l'appel de plus (D-CADV22-PROMESSE). ``lecteur`` : le
    ``LecteurParcage`` de la liste ; sans lui, un lecteur pour cette touche."""
    from . import stages
    from .cadence_config import cle_de
    from .models import RelanceEtape
    from .cadence_reponses import (
        REPONSE_JOINT_TELEPHONE, REPONSE_QUESTION_PRIX, REPONSES_TOUCHE)

    if etape.statut != RelanceEtape.Statut.A_FAIRE:
        return {}
    if ordres is None:
        ordres = ordres_de_la_cadence(etape.company_id, etape.cadence)
    if est_actif is None:
        est_actif = lecteur_paliers_actifs(etape.company_id)
    nature = nature_touche(etape)
    derniere = est_derniere_touche(etape, ordres)
    lead = getattr(etape, 'lead', None)
    au_froid = (etape.cadence == 'reveil'
                and getattr(lead, 'stage', None) == stages.COLD)
    lecteur = lecteur or LecteurParcage()
    if conditions is None:
        conditions = conditions_de_parcage(etape, ordres=ordres, lecteur=lecteur)

    promesses = {}
    for cle in cles_de_reponse(etape):
        if cle == CLE_SAUTER:
            # CAD47 — le panneau « Sauter » dit lui aussi ce qu'il déclenche.
            codes = _codes_sauter(
                etape, nature=nature, derniere=derniere, au_froid=au_froid,
                est_actif=est_actif, lecteur=lecteur)
        elif cle == REPONSE_JOINT_TELEPHONE:
            # SUIVI E16 — « Client joint au téléphone » : l'issue « joint »
            # d'un APPEL abouti sur ce barreau (canal réel), jamais celle
            # d'un message répondu.
            codes = _codes_barreau(
                etape, 'joint', derniere=derniere, au_froid=au_froid,
                est_actif=est_actif, canal=RelanceEtape.Canal.APPEL,
                lecteur=lecteur)
        elif cle == REPONSE_QUESTION_PRIX:
            codes = _codes_question_prix(
                etape, nature=nature, au_froid=au_froid)
        elif cle in REPONSES_TOUCHE:
            codes = _codes_reponse_client(
                cle, nature=nature, derniere=derniere)
        else:
            issue = '' if cle == CLE_SANS_ISSUE else cle
            if nature == NATURE_ENVOI_DEVIS:
                codes = _codes_envoi_devis(issue)
            elif nature == NATURE_FILET:
                codes = _codes_filet(etape, issue, est_actif)
            elif nature in (NATURE_VISITE, NATURE_PASSATION):
                codes = _codes_a_cote_du_plan(issue, cle=cle_de(etape))
            else:
                codes = _codes_barreau(
                    etape, issue, derniere=derniere, au_froid=au_froid,
                    est_actif=est_actif, lecteur=lecteur)
        if cle in conditions and (DERNIERE_FROID_REVEILS in codes
                                  or ETAPE_APPEL_TRIMESTRIEL in codes):
            codes = [ETAPE_APPEL_AVANT_FROID]
        promesses[cle] = _infos_avant_devis(
            etape, cle, _decider_si_jamais_repondu(
                etape, cle, _releve_eau_avant_devis(
                    etape, _pieces_avant_devis(etape, codes, lecteur), lecteur),
                lecteur), lecteur)
    return promesses


def promesses_journal():
    """CAD15 — ``{issue: [codes d'effet]}`` d'une ISSUE journalisée depuis la
    fiche (journal d'appel, ``LeadViewSet.log_interaction``).

    Là, AUCUNE touche n'est close : seul le récepteur MRY9
    (``receivers._arreter_cadence_on_outcome``) réagit à l'issue, en lisant
    la MÊME table que le panneau des touches (``CADENCES_ARRETEES_PAR_ISSUE``)
    — d'où cette dérivation, jamais une liste recopiée. Un « Refus » coché
    pour mémoire éteint toutes les relances du dossier : l'écran le DIT.

    La table est committée côté écran (``suite_phrases.json``, clé
    ``journal``) : la garde CAD17 exige qu'elle soit ÉGALE à ce calcul et
    rejoue chaque issue par l'API réelle."""
    from .models import LeadActivity
    from .cadence_touche import CADENCES_ARRETEES_PAR_ISSUE
    from .cadence_reperes import OUTCOME_VISITE_ACCEPTEE

    promesses = {}
    for issue, _libelle in LeadActivity.OUTCOMES:
        if not issue:
            continue
        arretees = CADENCES_ARRETEES_PAR_ISSUE.get(issue, ())
        if not arretees:
            promesses[issue] = [JOURNAL_SANS_EFFET]
        elif issue == OUTCOME_VISITE_ACCEPTEE:
            # 24/09/2026 — la visite acceptée arrête la prise de contact et
            # les réveils (comme « joint ») ; sa suite n'est pas l'étape
            # générique mais « Planifier la visite technique convenue », que
            # le récepteur pose aussi depuis le journal d'appel.
            promesses[issue] = [
                code for cadence, code in (('contact', CONTACT_ARRETEE),
                                           ('reveil', REVEILS_ARRETES))
                if cadence in arretees] + [ETAPE_PLANIFIER_VISITE]
        elif 'apres_devis' in arretees:
            promesses[issue] = [RELANCES_ARRETEES,
                                JOURNAL_DECIDER_SI_RIEN_OUVERT]
        else:
            promesses[issue] = [CONTACT_ARRETEE, REVEILS_ARRETES,
                                JOURNAL_SUITE_SI_RIEN_OUVERT]
    return promesses
