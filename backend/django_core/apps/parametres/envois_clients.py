"""TP-47 — LE registre de ce que l'application envoie d'elle-même aux clients.

Une entrée par envoi AUTOMATIQUE réellement présent dans le code (e-mail,
WhatsApp, SMS). Un message qu'une personne envoie en cliquant (devis par
e-mail, reçu, réponse à un ticket, invitation à l'espace client…) n'y est pas ;
un brouillon WhatsApp remis à un collègue n'est pas un envoi au client, et la
ligne concernée le dit.

Un envoi ``interrupteur=True`` se coupe ici (TP-48) : son code de départ lit
``selectors.envoi_client_coupe(company, cle)``.

L'état est LU, jamais supposé : réglage de la société, réglage du module
propriétaire (par son ``selectors.py``) et branchement réel du canal. Un envoi
sans interrupteur dit dans ``reglage`` où il se règle, ou pourquoi il part.

Ajouter un envoi au client = ajouter son entrée ici ; le test
``tests_envois_clients`` échoue si une tâche planifiée, un modèle d'e-mail ou
une action d'automatisation reste non déclaré.
"""
from dataclasses import dataclass

EN_MARCHE, COUPE, IMPOSSIBLE = 'en_marche', 'coupe', 'impossible'

EMAIL = 'E-mail'
CLIENT = 'Le client'
COUPE_ICI = 'Coupé par votre réglage, sur cette page.'
EMAIL_NON_BRANCHE = "L'envoi d'e-mails n'est pas branché : rien ne part."
BROUILLON_EQUIPE = (
    "Sans e-mail envoyé, un message WhatsApp est préparé pour votre équipe : "
    "il ne part que si quelqu'un l'envoie.")

MODELES_EMAIL = {'libelle': "Modèles d'e-mail",
                 'lien': '/parametres?onglet=email'}
MESSAGES = {'libelle': 'Messages', 'lien': '/parametres?onglet=messages'}
TEXTE_FIXE = {'libelle': 'Texte fixe', 'lien': ''}


def email_branche():
    """Vrai quand un e-mail part VRAIMENT (clé posée et moteur qui envoie)."""
    from apps.ventes.email_service import is_email_configured
    return bool(is_email_configured())


def sms_branche(company):
    """Vrai quand la société a une passerelle SMS active et configurée."""
    from core.integrations import provider_from_config
    from core.sms import _active_sms_config
    config = _active_sms_config(company)
    fournisseur = provider_from_config(config) if config else None
    return bool(fournisseur and fournisseur.is_configured())


# ── États lus (chacun rend un dict qui complète ou remplace la ligne) ───────

def _par_email(company):
    """Envoi par e-mail sans autre condition que le branchement du canal."""
    if email_branche():
        return {'etat': EN_MARCHE}
    return {'etat': IMPOSSIBLE, 'raison': EMAIL_NON_BRANCHE}


def _coupe(raison):
    return {'etat': COUPE, 'raison': raison}


def rappel_avant_echeance_jours(company):
    """Délai du rappel avant la date limite, en jours (0 = coupé)."""
    from .models import CompanyProfile
    return CompanyProfile.lire(company=company).rappel_pre_echeance_jours or 0


def _pre_echeance(company):
    jours = rappel_avant_echeance_jours(company)
    if jours <= 0:
        return {**_coupe('Coupé par votre réglage (0 jour).'),
                'quand': "Avant la date limite d'une facture."}
    return {**_par_email(company),
            'quand': f"{jours} jour{'s' if jours > 1 else ''} avant la date "
                     'limite de la facture.'}


def _relances(company):
    from apps.facturation.selectors import niveaux_de_relance
    niveaux = niveaux_de_relance(company)
    delais = [str(jours) for jours, canal in niveaux if canal == 'email']
    if not niveaux:
        return _par_email(company)
    if not delais:
        return _coupe('Aucun de vos niveaux de relance ne passe par e-mail.')
    return {**_par_email(company),
            'quand': f"{', '.join(delais)} jours après la date limite, tant "
                     "que la facture n'est pas payée."}


def _releve(company):
    from apps.crm.selectors import nb_clients_releve_mensuel
    nombre = nb_clients_releve_mensuel(company)
    if not nombre:
        return _coupe("Aucun client n'a demandé le relevé du mois.")
    return {**_par_email(company),
            'destinataire': f"{nombre} client{'s' if nombre > 1 else ''} "
                            'avec le relevé du mois'}


def _code_signature(company):
    from apps.ventes.selectors_portail import code_signature_actif
    if not code_signature_actif():
        return _coupe('La signature se fait sans code sur ce serveur.')
    return _par_email(company)


def _sav(company):
    from apps.sav.selectors_assistant import notification_client_prevue
    if not notification_client_prevue(company, 'resolu'):
        return _coupe('Coupé dans les réglages du service après-vente.')
    return _par_email(company)


def _code_document(company):
    if sms_branche(company):
        return {'etat': EN_MARCHE}
    return _par_email(company)


def _accuse_whatsapp(company):
    from apps.adsengine.selectors import accuse_whatsapp_branche
    if accuse_whatsapp_branche(company):
        return {'etat': EN_MARCHE}
    return {'etat': IMPOSSIBLE,
            'raison': "L'envoi WhatsApp automatique n'est pas branché : "
                      'rien ne part.'}


@dataclass(frozen=True)
class Envoi:
    """Un envoi automatique au client. ``taches`` / ``gabarits`` /
    ``evenements`` : ce qui, dans le code, le fait partir."""
    cle: str
    titre: str
    quand: str
    lire_etat: object = _par_email
    destinataire: str = CLIENT
    canal: str = EMAIL
    reglage: str = ''
    lien_reglage: str = ''
    texte: tuple = (TEXTE_FIXE,)
    note: str = ''
    taches: tuple = ()
    gabarits: tuple = ()
    evenements: tuple = ()
    interrupteur: bool = False
    raison_coupe: str = COUPE_ICI

    def ligne(self, company):
        from .selectors import envoi_client_coupe
        coupe = self.interrupteur and envoi_client_coupe(company, self.cle)
        return {
            'cle': self.cle, 'titre': self.titre, 'quand': self.quand,
            'destinataire': self.destinataire, 'canal': self.canal,
            'raison': '',
            'reglage': {'texte': self.reglage, 'lien': self.lien_reglage},
            'textes': [dict(t) for t in self.texte], 'note': self.note,
            'gabarits': list(self.gabarits),
            'interrupteur': self.interrupteur, 'actif': not coupe,
            **self.lire_etat(company),
            **(_coupe(self.raison_coupe) if coupe else {}),
        }


ENVOIS = (
    Envoi('facture_avant_echeance',
          "Rappel avant la date limite d'une facture",
          "Avant la date limite d'une facture.", _pre_echeance,
          reglage='Nombre de jours avant la date limite ; 0 coupe ce rappel.',
          texte=(MODELES_EMAIL,), taches=('ventes.pre_echeance_reminders',),
          gabarits=('pre_echeance',)),
    Envoi('facture_impayee', "Relance d'une facture impayée",
          'Aux jours de vos niveaux de relance.', _relances,
          reglage='Le moyen se choisit niveau par niveau ; un client peut '
                  'aussi être relancé à la main seulement.',
          lien_reglage='/parametres?onglet=messages', texte=(MESSAGES,),
          note='Un niveau « WhatsApp », « courrier » ou « appel » donne une '
               'tâche à votre équipe : rien ne part au client tout seul.',
          taches=('ventes.relance_reminders',), gabarits=('relance',),
          interrupteur=True),
    Envoi('releve_mensuel', 'Relevé de compte du mois',
          "Le 1er de chaque mois, tant que le client a un reste à payer.",
          _releve,
          reglage='Se choisit client par client, sur sa fiche.',
          lien_reglage='/crm',
          taches=('ventes.releve_mensuel_reminders',), interrupteur=True),
    Envoi('rappel_rendez_vous', "Rappel d'un rendez-vous",
          "La veille d'une visite ou d'une intervention.",
          reglage='', texte=(MODELES_EMAIL, MESSAGES), note=BROUILLON_EQUIPE,
          taches=('installations.rappel_rdv_j1',), gabarits=('rappel_rdv',),
          interrupteur=True),
    Envoi('devis_accepte', "Confirmation d'un devis accepté",
          "Dès que le devis est accepté, avec le devis en pièce jointe.",
          destinataire='Le signataire et le client', reglage='',
          interrupteur=True,
          raison_coupe='Coupé par votre réglage : le client ne reçoit plus '
                       'son exemplaire du devis signé.'),
    Envoi('code_signature_devis', 'Code pour signer un devis',
          'Quand le client demande à signer son devis en ligne.',
          _code_signature, reglage='Se règle sur le serveur, pas ici.'),
    Envoi('code_lecture_devis', 'Code pour ouvrir un devis',
          'Quand le client ouvre un lien de devis protégé par un code.',
          reglage='Se choisit pour chaque lien de devis.'),
    Envoi('lien_mot_de_passe', 'Lien pour choisir un nouveau mot de passe',
          'Quand le client clique sur « Mot de passe oublié ».',
          destinataire='Le client avec un espace en ligne',
          reglage='Part seulement quand le client le demande.',
          taches=('authentication.envoyer_lien_mot_de_passe',)),
    Envoi('livraison', 'Livraison en route, puis livrée',
          'Quand la livraison passe en route, puis livrée.',
          reglage='', texte=(MODELES_EMAIL, MESSAGES), note=BROUILLON_EQUIPE,
          gabarits=('livraison_en_transit', 'livraison_livree'),
          interrupteur=True),
    Envoi('suivi_sav', "Suivi d'une demande de dépannage",
          'Quand la demande est reçue, planifiée, puis résolue.', _sav,
          reglage="Se règle dans les réglages du service après-vente.",
          lien_reglage='/sav/parametres', texte=(MODELES_EMAIL, MESSAGES),
          note=BROUILLON_EQUIPE, taches=('sav.generer_visites_dues_quotidien',),
          gabarits=('ticket_recu', 'ticket_planifie', 'ticket_resolu'),
          evenements=('portail_ticket_maj',)),
    Envoi('etape_chantier', 'Étape du chantier atteinte',
          "Quand le chantier passe une étape visible par le client.",
          destinataire='Le client avec un espace en ligne',
          reglage='Chaque client peut aussi le couper, dans son espace en '
                  'ligne.',
          taches=('notifications.livrer_differees',),
          evenements=('portail_jalon_chantier_atteint',), interrupteur=True),
    Envoi('document_a_signer', 'Document à signer, et ses rappels',
          'Quand vous envoyez la demande, puis aux rappels que vous avez '
          'choisis.',
          destinataire='Le signataire',
          reglage='Les rappels se choisissent pour chaque demande.',
          lien_reglage='/ged',
          taches=('ged.signature_relances_expiration',
                  'ged.relancer_signataires_societe'), interrupteur=True,
          raison_coupe='Les rappels sont coupés par votre réglage ; la '
                       'demande que vous envoyez part toujours.'),
    Envoi('code_document', 'Code pour signer un document',
          'Quand le signataire demande son code.', _code_document,
          destinataire='Le signataire', canal='E-mail ou SMS',
          reglage='Se choisit pour chaque demande de signature.',
          lien_reglage='/ged'),
    Envoi('accuse_whatsapp', "Accusé d'une demande venue d'une publicité",
          "Quand une demande arrive en dehors de vos heures de travail et que "
          'la personne a accepté WhatsApp.', _accuse_whatsapp,
          destinataire='La personne qui a rempli le formulaire',
          canal='WhatsApp', reglage='Se branche sur le serveur, pas ici.',
          taches=('adsengine.pull_meta_leads',
                  'adsengine.pull_meta_leads_recent'), interrupteur=True),
)

#: TP-48 — les seules clés que la page accepte de couper ou de remettre.
TITRES_COUPABLES = {e.cle: e.titre for e in ENVOIS if e.interrupteur}

#: Ce qui fait partir les e-mails des règles d'automatisation (TP-55) : une
#: ligne par règle active, pas une entrée fixe.
TACHES_AUTOMATISATION = ('automation.time_triggers_daily',
                         'automation.process_due_automation_steps')


def _lignes_automatisation(company):
    """TP-55 — une ligne par règle ACTIVE de la société qui écrit au client."""
    from apps.automation.selectors import regles_qui_ecrivent_au_client
    return [{
        'cle': f'automatisation:{regle["id"]}', 'titre': regle['nom'],
        'quand': f'Automatisation : {regle["declencheur"]}.',
        'destinataire': 'La personne de la fiche concernée', 'canal': EMAIL,
        'raison': '',
        'reglage': {'texte': 'Se coupe dans les automatisations.',
                    'lien': '/parametres?onglet=automatisations'},
        'textes': [{'libelle': 'Automatisations',
                    'lien': '/parametres?onglet=automatisations'}],
        'note': ("Peut attendre l'accord d'une personne avant de partir."
                 if regle['avec_accord'] else ''),
        'gabarits': [], 'interrupteur': False, 'actif': True,
        **_par_email(company),
    } for regle in regles_qui_ecrivent_au_client(company)]


def lignes_envois(company):
    """Toutes les lignes de la page, dans l'ordre : envois du code, puis
    règles de la société."""
    return ([envoi.ligne(company) for envoi in ENVOIS]
            + _lignes_automatisation(company))
