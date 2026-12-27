"""
Journal d'activité (chatter) d'un chantier — strictement le même patron que
apps/crm/activity.py. Une entrée par champ suivi modifié, libellés français,
utilisateur et société posés côté serveur.
"""
import re
from operator import attrgetter

from .models import Installation, InstallationActivity
from .nom_client import nom_affiche_client, nom_personne_trace

# Champ suivi → libellé français affiché dans l'Historique du chantier.
TRACKED_FIELDS = {
    'client': 'Client',  # D-CHL5-87 : de qui à qui, au fil et à l'historique
    'statut': 'Statut',
    'technicien_responsable': 'Technicien responsable',
    'site_adresse': 'Adresse du site',
    'site_ville': 'Ville du site',
    'puissance_installee_kwc': 'Puissance installée (kWc)',
    'raccordement': 'Raccordement',
    'type_installation': "Type d'installation",
    'date_signature': 'Date de signature',
    'date_materiel_commande': 'Date de commande du matériel',
    'date_pose_prevue': 'Date de pose prévue',
    'date_pose_reelle': 'Date de pose réelle',
    'date_mise_en_service': 'Date de mise en service',
    'date_reception': 'Date de réception',
    'date_cloture': 'Date de clôture',
    'labour_jours_estimes': 'Jours-homme estimés',
    'labour_jours_reels': 'Jours-homme réels',
    'parc_actif': 'Système actif (parc)',
    'regime_8221': 'Régime loi 82-21',
    'dossier_statut': 'Statut dossier réglementaire',
    'art33_regularisation': 'Régularisation Article 33',
    'annule': 'Annulé',
    'motif_annulation': "Motif d'annulation",
    # AUD305 — la signature client du bon de livraison (NTMOB16) est une PREUVE
    # de livraison : une re-signature ou une correction devait apparaître dans
    # l'Historique visible du chantier, or ces 3 champs n'étaient pas suivis.
    'signature_client': 'Signature client (bon de livraison)',
    'signataire_nom': 'Nom du signataire',
    'signe_le': 'Date de signature',
}

_CHOICE_FIELDS = {'statut', 'raccordement', 'type_installation',
                  'regime_8221', 'dossier_statut'}
# AUD305 — champs dont on ne journalise que la PRÉSENCE : `signature_client`
# est une data-URL PNG en base64, recopier le blob dans `old_value`/`new_value`
# gonflerait le chatter (et le renverrait dans la liste de l'Historique).
_PRESENCE_ONLY_FIELDS = {'signature_client'}
_BOOL_LABELS = {True: 'Oui', False: 'Non'}


def _display(inst: Installation, field: str, value):
    """Valeur lisible pour la timeline."""
    if value is None or value == '':
        return '—'
    if field in _PRESENCE_ONLY_FIELDS:
        return 'Signature enregistrée'
    if field in _CHOICE_FIELDS:
        choices = dict(Installation._meta.get_field(field).choices or [])
        return str(choices.get(value, value))
    if isinstance(value, bool):
        return _BOOL_LABELS[value]
    if field == 'technicien_responsable':
        return nom_personne_trace(value) or str(value)
    if field == 'client':
        return nom_affiche_client(value.prenom, value.nom) or str(value)
    return str(value)


def log_creation(inst: Installation, user, body=None):
    InstallationActivity.objects.create(
        company=inst.company, installation=inst, user=user,
        kind=InstallationActivity.Kind.CREATION,
        body=body or f"Chantier créé par {nom_personne_trace(user) or '?'}",
    )


def log_changes(old: Installation, new: Installation, user):
    """Compare les champs suivis avant/après et écrit une ligne par changement."""
    from .date_de_pose import date_saisie
    from .dossier_reseau import lire_statut
    lecteurs = {'date_pose_prevue': date_saisie, 'dossier_statut': lire_statut}
    for field, label in TRACKED_FIELDS.items():
        if field == 'client' and old.client_id == new.client_id:
            continue  # sans relire la fiche client
        # Ni l'estampille de « Planifié » ni la valeur de départ du dossier
        # réseau ne sont des saisies : jamais dites.
        lire = lecteurs.get(field) or attrgetter(field)
        old_val, new_val = lire(old), lire(new)
        if old_val == new_val:
            continue
        InstallationActivity.objects.create(
            company=new.company, installation=new, user=user,
            kind=InstallationActivity.Kind.MODIFICATION,
            field=field, field_label=label,
            old_value=_display(old, field, old_val),
            new_value=_display(new, field, new_val),
        )


#: Marque (``field``) d'une note qui recopie le numéro du client.
CITE_TELEPHONE = 'telephone'


def corps_lu(ligne, user=None):
    """Le texte d'une ligne du journal tel que ``user`` (défaut : le lecteur de
    la requête) le lit : le numéro du client y est masqué sans
    ``client_pii_voir``, comme sur la fiche."""
    from core.texte_libre import lecteur
    corps = ligne.body
    if getattr(ligne, 'field', None) != CITE_TELEPHONE or not corps:
        return corps
    user = lecteur(user)
    if user is None or getattr(user, 'can_view_client_pii', False):
        return corps
    return re.sub(r'\+?\d{9,15}', '•••', corps)


def log_note(inst: Installation, user, body: str, cite: str = '') -> InstallationActivity:
    """``cite`` : la note RECOPIE un autre texte (``'reserve'``) — elle n'est
    alors le texte de personne (``auteurs_textes``) : qui lève une réserve
    n'en lit pas le montant par le fil."""
    return InstallationActivity.objects.create(
        company=inst.company, installation=inst, user=user,
        kind=InstallationActivity.Kind.NOTE, body=body, field=cite or None,
    )


def _jour_dit(valeur):
    """« 28 déc. » (une date encore en texte est lue)."""
    from datetime import date

    from .entete_chantier import _jour
    return _jour(date.fromisoformat(valeur) if isinstance(valeur, str) else valeur)


#: Début de la note que ce passage posait EN PLUS du changement de statut ; le
#: fil la fond encore pour les chantiers déjà passés (``fil_chantier``).
PASSAGE_A_PLANIFIE = 'Chantier passé à Planifié, '


def log_passage_a_planifie(inst, user):
    """« Planifié » sans date fixée : la date de l'intervention de pose, à
    défaut « à fixer » ; jamais le jour du clic, estampillé sur le champ. Un
    geste, UNE ligne : la précision va dans le ``body`` du changement de statut
    que ``log_changes`` vient d'écrire ; sans lui, une note."""
    from .date_de_pose import date_de_pose
    pose = date_de_pose(inst)
    suite = f'pose prévue le {_jour_dit(pose)}' if pose else 'date à fixer'
    ligne = inst.activites.filter(
        kind=InstallationActivity.Kind.MODIFICATION, field='statut',
        new_value=str(Installation.Statut.PLANIFIE.label)).order_by('-id').first()
    if ligne is None or ligne.body:
        return log_note(inst, user, f'{PASSAGE_A_PLANIFIE}{suite}')
    ligne.body = suite[:1].upper() + suite[1:]
    ligne.save(update_fields=['body'])
    return ligne


def log_intervention_ajoutee(interv, user, precision=''):
    """La création, avec sa date : le fil dit quand, pas seulement quoi."""
    quand = f', prévue le {_jour_dit(interv.date_prevue)}' if interv.date_prevue else ''
    return log_note(interv.installation, user, 'Intervention ajoutée : '
                    f'{interv.get_type_intervention_display()}{quand}{precision}')


def log_rendez_vous_deplace(interv, ancienne_date, user):
    """Le fil du CHANTIER suit la date : sans cette ligne il gardait
    l'ancienne pour toujours (seul le journal de l'intervention la disait)."""
    if not interv.installation_id or not interv.date_prevue:
        return None
    geste = f'déplacé du {_jour_dit(ancienne_date)} au' if ancienne_date else 'fixé au'
    return log_note(interv.installation, user, f'{interv.get_type_intervention_display()} : '
                    f'rendez-vous {geste} {_jour_dit(interv.date_prevue)}')
