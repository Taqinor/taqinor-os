"""PEM9 — les gestes du suivi commercial (prise en main).

Chaque coche vient d'un fait déjà écrit par le geste lui-même (ligne
d'historique du lead, signée de son auteur) : aucune écriture nouvelle, et le
geste d'un collègue ne coche rien.
"""
from django.db.models import Q

from apps.onboarding.registre_gestes import GestePriseEnMain, declarer

from .cadence_reperes import (
    CHAMP_RAPPEL_POSE, CHAMP_WHATSAPP_OUVERT, OUVERTURE_SANS_TEXTE,
    prefixe_activite_message_ouvert,
)
from .models import LeadActivity, RelanceEtape
from .suite_touche import q_tache


def _client(lead):
    """« M. Karim Bennis (Casablanca) » — ce que la fiche sait, sans plus."""
    nom = ' '.join(filter(None, (lead.civilite, lead.prenom, lead.nom)))
    return f'{nom} ({lead.ville})' if lead.ville else nom


def _premiere_ligne(user, depuis, *filtres):
    """La première ligne d'historique de CET employé qui prouve le geste."""
    lignes = LeadActivity.objects.filter(
        *filtres, company=user.company, user=user)
    if depuis is not None:
        lignes = lignes.filter(created_at__gte=depuis)
    ligne = lignes.select_related('lead').order_by('created_at', 'pk').first()
    if ligne is None:
        return None
    return user, ligne.created_at, _client(ligne.lead)


def _touche_d_appel_faite(user, depuis):
    """La première touche d'appel d'un filet marquée « Fait » par CET employé.

    L'écran n'y propose pas d'issue. Jamais une tâche (devis, décision…), ni
    une touche traitée par écrit (son message a été ouvert)."""
    etapes = RelanceEtape.objects.filter(
        company=user.company, traite_par=user,
        statut=RelanceEtape.Statut.FAIT, canal=RelanceEtape.Canal.APPEL,
        cadence='generique').exclude(q_tache())
    if depuis is not None:
        etapes = etapes.filter(traite_le__gte=depuis)
    for etape in etapes.select_related('lead').order_by('traite_le', 'pk'):
        if not LeadActivity.objects.filter(
                company=user.company, lead=etape.lead,
                kind=LeadActivity.Kind.WHATSAPP,
                body__startswith=prefixe_activite_message_ouvert(etape),
        ).exists():
            return user, etape.traite_le, _client(etape.lead)
    return None


def appel_note(user, depuis):
    """Un appel noté, par l'un ou l'autre chemin (file ou fiche) : son
    résultat, ou la touche d'appel marquée « Fait » quand aucun n'est proposé."""
    preuves = [
        _premiere_ligne(
            user, depuis,
            Q(kind=LeadActivity.Kind.APPEL) & ~Q(outcome='')),
        _touche_d_appel_faite(user, depuis),
    ]
    return min(filter(None, preuves), key=lambda p: p[1], default=None)


def whatsapp_ouvert(user, depuis):
    """WhatsApp OUVERT depuis la fiche (le serveur ne voit pas l'envoi) : la
    marque posée par le serveur, jamais le texte d'une ligne. Une conversation
    ouverte sans texte ne compte pas, sauf sur la fiche d'exemple (Z26 A5-01 :
    tout WhatsApp que l'employé y ouvre prouve le geste)."""
    return _premiere_ligne(user, depuis, Q(
        kind=LeadActivity.Kind.WHATSAPP, field=CHAMP_WHATSAPP_OUVERT)
        & (~Q(new_value=OUVERTURE_SANS_TEXTE) | Q(lead__exemple=True)))


def rappel_fixe(user, depuis):
    """Une date de rappel posée par l'employé : touche reportée ou créneau
    convenu (marque du serveur), ou date « Relance » saisie sur la fiche. Une
    issue « à rappeler » sans date ou un texte tapé ne comptent pas."""
    sur_la_fiche = Q(
        kind=LeadActivity.Kind.MODIFICATION, field='relance_date',
        lead__saisies_humaines__contains=['relance_date'])
    return _premiere_ligne(
        user, depuis,
        Q(field=CHAMP_RAPPEL_POSE) | (sur_la_fiche & ~Q(new_value='—')))


def _geste(**champs):
    return GestePriseEnMain(
        version=1, role='Commercial', palier='aujourd_hui',
        module='Suivi des relances', chemin='/crm/relances',
        ancre=f"geste-{champs['cle'].replace('_', '-')}", **champs)


GESTES = declarer(
    _geste(
        cle='ouvrir_file_du_jour', ordre=1, droit='crm_voir',
        titre='Ouvrir ma file du jour',
        pourquoi="Vous voyez d'un coup qui appeler aujourd'hui.",
        se_coche_quand='la file du jour est ouverte', preuve='ouverture'),
    _geste(
        cle='noter_appel', ordre=2, droit='crm_modifier',
        titre='Appeler et noter le résultat',
        pourquoi='La suite se prépare toute seule selon la réponse du client.',
        se_coche_quand="le résultat d'un appel est noté", preuve='fait',
        lire=appel_note),
    _geste(
        cle='envoyer_whatsapp', ordre=3, droit='crm_modifier',
        titre="Envoyer le message WhatsApp de l'étape",
        pourquoi='Le client a de vos nouvelles, le texte est déjà prêt.',
        se_coche_quand='WhatsApp est ouvert depuis la fiche', preuve='fait',
        lire=whatsapp_ouvert),
    _geste(
        cle='fixer_rappel', ordre=4, droit='crm_modifier',
        titre='Fixer un rappel',
        pourquoi="Le client est rappelé le jour où il l'a demandé.",
        se_coche_quand='un rappel est enregistré', preuve='fait',
        lire=rappel_fixe),
)
