"""XSAV4 — Notifications client aux transitions du ticket SAV.

Réutilise les modèles WhatsApp/Email existants (``parametres.MessageTemplate``
/ ``parametres.EmailTemplate``, clés ``ticket_recu``/``ticket_planifie``/
``ticket_resolu``) plutôt que d'inventer un canal parallèle. Best-effort et
JAMAIS d'exception remontée à l'appelant (une notification client ratée ne
doit jamais casser une transition de ticket).

Toggle société : ``SavSlaSettings.notifications_client_sav`` (défaut False —
comportement actuel inchangé). Aucun prix interne (``cout``) n'entre jamais
dans le corps du message — seuls les placeholders whitelistés
(``{civilite}`` ``{nom}`` ``{reference}`` ``{lien}``) sont substitués.
"""
import logging

logger = logging.getLogger(__name__)

# Statut de transition → clé de template (parité WhatsApp/Email).
STATUT_TO_CLE = {
    'nouveau': 'ticket_recu',
    'planifie': 'ticket_planifie',
    'resolu': 'ticket_resolu',
}


def _nom_complet(client):
    return f"{(client.prenom or '').strip()} {(client.nom or '').strip()}".strip()


def build_ticket_transition_message(ticket, cle, *, request=None):
    """Construit `(sujet_ou_none, corps)` pour la clé donnée (WhatsApp = pas de
    sujet). Le lien client (FG86) est généré/résolu ici — jamais le chatter ni
    le coût interne."""
    from apps.parametres.i18n_resolver import resolve_langue_sortie
    from apps.parametres.models import MessageTemplate
    from apps.parametres.models_email import EmailTemplate
    from apps.ventes.services import public_url
    from apps.ventes.utils.whatsapp import render_message_template

    token = ticket.ensure_share_token()
    # XSAV10/XSAV19 — pointe vers la page FRONTEND /suivi/<token> (statut +
    # CSAT), pas l'API JSON brute. ASOC26 — ABSOLU même hors requête
    # (maintenance, intervention terminée) : PUBLIC_BASE_URL, sinon la requête.
    lien = public_url(f'/suivi/{token}', request)

    ctx = {
        'civilite': '', 'nom': _nom_complet(ticket.client),
        'reference': ticket.reference, 'lien': lien,
    }
    langue = resolve_langue_sortie(client=ticket.client, company=ticket.company)  # ASOC83
    wa_corps = render_message_template(
        MessageTemplate.get_corps(ticket.company, cle, langue), ctx)
    email = EmailTemplate.render(ticket.company, cle, langue, **ctx)
    return wa_corps, email


def remettre_brouillon_whatsapp(ticket, result, user=None):
    """AMSG57 — e-mail non parti : brouillon WhatsApp → tâche sur le ticket (patron APAR25)."""
    if not result or result.get('email_sent') or not result.get('wa_draft_url'):
        return None
    from django.contrib.contenttypes.models import ContentType
    from django.utils import timezone
    from apps.automation.actions import RESUME_TACHE_WHATSAPP
    from apps.records.models import Activity
    # AMSG99 — assignée au technicien responsable actif, à défaut au créateur actif
    assigne = next((u for u in (ticket.technicien_responsable, ticket.created_by)
                    if u is not None and u.is_active), None)
    return Activity.objects.create(
        company=ticket.company, content_type=ContentType.objects.get_for_model(type(ticket)),
        object_id=ticket.pk, summary=RESUME_TACHE_WHATSAPP, due_date=timezone.localdate(),
        note=f"{result.get('wa_corps') or ''}\n\n{result['wa_draft_url']}".strip(),
        created_by=user, assigned_to=assigne)


def client_oppose(ticket):
    """Vrai quand le client du ticket porte une opposition (STOP) sur son
    e-mail ou son téléphone : il ne reçoit AUCUNE notification SAV (règle du
    fondateur : un client opposé ne reçoit rien). Lu par le sélecteur du CRM."""
    from apps.crm.selectors import peut_contacter, porte_une_opposition

    client = ticket.client
    if client is None:
        return False
    return not peut_contacter(client) or bool(porte_une_opposition(
        ticket.company_id, email=getattr(client, 'email', None) or None,
        telephone=getattr(client, 'telephone', None) or None))


def notify_ticket_transition(ticket, statut, *, request=None):
    """XSAV4 — Notifie le client d'une transition de ticket (best-effort).

    N'envoie RIEN si le toggle société est désactivé (défaut) ou si le statut
    n'a pas de clé de template associée. Ne lève jamais d'exception — une
    notification échouée est journalisée et ignorée.

    Renvoie un dict ``{'sent': bool, 'wa_draft_url': str|None,
    'email_sent': bool}`` — utile aux tests / à l'appelant, sans effet de bord
    sur le ticket lui-même.
    """
    from .models import SavSlaSettings

    result = {'sent': False, 'wa_draft_url': None, 'email_sent': False}
    cle = STATUT_TO_CLE.get(statut)
    if cle is None:
        return result

    try:
        sla = SavSlaSettings.get(ticket.company)
        if not sla.notifications_client_sav or client_oppose(ticket):
            return result

        wa_corps, email = build_ticket_transition_message(
            ticket, cle, request=request)

        from .messages_client import remplace  # D1/D18 : un seul brouillon

        client = ticket.client
        phone = getattr(client, 'telephone', None) if client else None
        if phone and not remplace(sla, cle):
            from apps.ventes.services import _build_wa_draft_url
            result['wa_draft_url'] = _build_wa_draft_url(phone, wa_corps)
            result['wa_corps'] = wa_corps

        email_addr = getattr(client, 'email', None) if client else None
        from apps.ventes.email_service import is_email_configured
        if email_addr and is_email_configured():  # AMSG57 — sinon rien ne part
            try:
                from django.conf import settings
                from django.core.mail import send_mail
                # Sans clé fournisseur configurée, EMAIL_BACKEND reste le
                # backend console (NO-OP réseau) — comportement identique au
                # reste de l'ERP (N87). fail_silently évite qu'un envoi raté
                # ne casse la transition de ticket.
                send_mail(
                    email['sujet'], email['corps'],
                    getattr(settings, 'DEFAULT_FROM_EMAIL', None),
                    [email_addr], fail_silently=False)
                result['email_sent'] = True
            except Exception:  # noqa: BLE001 — best-effort, jamais fatal (D-ENF22-BLE001)
                logger.warning(
                    'XSAV4: envoi email transition ticket %s échoué',
                    ticket.pk, exc_info=True)

        result['sent'] = bool(result['wa_draft_url'] or result['email_sent'])
        if client is not None:  # ASOC27 — cloche du compte portail (l'e-mail reste celui ci-dessus)
            from apps.notifications.services import notifier_portail_client
            notifier_portail_client(ticket.company, client.id, 'portail_ticket_maj', email['sujet'],
                                    body=email['corps'], link='/portail/client/sav', skip_email=True)
        return result
    except Exception:  # noqa: BLE001 — best-effort, jamais fatal (D-ENF22-BLE001)
        logger.warning(
            'XSAV4: notification transition ticket %s échouée',
            getattr(ticket, 'pk', '?'), exc_info=True)
        return result
