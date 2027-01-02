"""Exécution des actions d'automatisation (N72).

Chaque fonction renvoie ``(status, message)`` (status ∈ AutomationRun.Status).
Les envois RÉUTILISENT les canaux existants et restent SANS EFFET (statut
``noop`` journalisé) quand le canal n'est pas configuré — jamais d'échec dur ni
de dépendance externe nouvelle. Aucun prix d'achat ni marge n'est exposé.

``action_config`` (JSON libre) pilote chaque action, par ex. :
  - send_* :   {'template': 'devis_unique', 'langue': 'fr'} ou {'body': '...'}
  - set_field: {'field': 'priorite', 'value': 'haute'}
  - assign:    {'user_id': 12}  (assigne owner/technicien selon le modèle)
  - activity:  {'body': 'Rappeler le client'}
  - sav_ticket:{'type': 'preventif', 'priorite': 'normale', 'description': '...'}
"""
import re
import logging
import string

from django.conf import settings

from apps.parametres.texte_modele import refuser_mise_en_forme, sur_une_ligne

from .models import ActionType, AutomationRun, CanalMessage, ModeleMessage

logger = logging.getLogger(__name__)

Status = AutomationRun.Status


# ── AUD821 — registre FERMÉ des champs assignables par SET_FIELD ────────────
#
# DÉFAUT CORRIGÉ : ``_set_field`` n'excluait QUE ``company``/``company_id``/
# ``prix_achat`` en dur, puis faisait ``setattr`` + ``save(update_fields=[…])``
# sur N'IMPORTE QUEL champ du modèle déclencheur — en contournant ``full_clean``
# ET la machine à états. Un Admin pouvait configurer
# ``{"field": "statut", "value": "accepte"}`` sur un Devis : le champ basculait
# en base sans passer par ``DevisWriteSerializer``/``machine_etats`` et sans
# émettre ``devis_accepted`` — le Chantier n'était jamais créé, mais tout
# l'aval croyait la transition faite. Idem pour un montant de facture.
#
# La lecture avait déjà son registre FERMÉ (``list_sources.SOURCES``) ;
# l'ÉCRITURE n'en avait aucun. Voici le sien, sur le patron de
# ``models.record_state_change_targets()`` / ``DATE_TRIGGER_TARGETS`` :
# ``'app_label.model' -> {champs sûrs}``.
#
# RÈGLE D'ADMISSION (à respecter pour toute future entrée) : JAMAIS un champ de
# machine à états (``statut``, ``stage``, ``perdu``, ``annule``, ``is_archived``,
# ``sla_*``…), JAMAIS un champ financier (``montant*``, ``prix*``, ``cout``,
# ``remise*``, ``taux*``, ``acompte*``), JAMAIS la société. Seuls des champs
# DESCRIPTIFS ou d'organisation du travail, dont la modification directe n'a
# aucun effet de bord métier silencieux.
SET_FIELD_TARGETS = {
    'crm.lead': {
        'priorite', 'canal', 'tags', 'note', 'relance_date',
        'type_installation', 'langue_preferee',
    },
    'sav.ticket': {
        'priorite', 'categorie', 'instructions', 'date_tournee',
        'en_attente_client',
    },
    'ventes.devis': {
        'note',
    },
}


def set_field_targets():
    """Registre FERMÉ ``{'app_label.model': {champ, …}}`` de SET_FIELD.

    Copie défensive : un appelant ne peut pas élargir la whitelist en mutant
    le dict renvoyé (le registre est FERMÉ, pas configurable à chaud).
    """
    return {cle: set(champs) for cle, champs in SET_FIELD_TARGETS.items()}


def set_field_champs_autorises():
    """Union de TOUS les champs déclarés, tous modèles confondus.

    Sert à la validation du sérialiseur : ``action_config`` ne porte pas
    toujours le modèle cible (il est impliqué par le DÉCLENCHEUR), donc la
    création refuse déjà tout champ qui n'est sûr sur AUCUN modèle — et
    l'exécution refait le contrôle STRICT sur le couple réel.
    """
    champs = set()
    for valeurs in SET_FIELD_TARGETS.values():
        champs |= set(valeurs)
    return champs


def set_field_autorise(cle_modele, field):
    """Vrai si ``field`` est assignable sur ``cle_modele`` (ex. 'crm.lead')."""
    cle = (cle_modele or '').strip().lower()
    return field in SET_FIELD_TARGETS.get(cle, set())


def run(rule, instance, company, context, user):
    """Aiguille vers le handler d'action. Best-effort, ne lève pas."""
    handler = _HANDLERS.get(rule.action_type)
    if handler is None:
        return Status.SKIPPED, f'Action inconnue : {rule.action_type}'
    try:
        return handler(rule, instance, company, context or {}, user)
    except Exception as exc:  # pragma: no cover - filet de sécurité
        logger.exception('automation: action %s échouée', rule.action_type)
        return Status.FAILED, str(exc)


# ── Envois (réutilisent les canaux existants, no-op si non configurés) ──────

def _resolve_phone(instance):
    for attr in ('whatsapp', 'telephone'):
        val = getattr(instance, attr, None)
        if val:
            return val
    client = getattr(instance, 'client', None)
    if client is not None:
        for attr in ('whatsapp', 'telephone'):
            val = getattr(client, attr, None)
            if val:
                return val
    return None


def _resolve_email(instance):
    val = getattr(instance, 'email', None)
    if val:
        return val
    client = getattr(instance, 'client', None)
    if client is not None:
        return getattr(client, 'email', None)
    return None


class _SafeDict(dict):
    """Dict tolérant pour ``str.format_map`` : une clé absente reste littérale
    (``{inconnue}``) au lieu de lever ``KeyError`` — les corps existants sans
    aucune variable (immense majorité) restent rendus À L'IDENTIQUE."""

    def __missing__(self, key):
        return '{' + key + '}'


def _substitute_variables(body, context):
    """Substitue les variables ``{var}`` du corps depuis ``context`` (XPRJ23).

    ``context`` peut porter des variables métier calculées par l'émetteur
    (ex. ``nom_projet``/``date`` côté ``gestion_projet``). Best-effort total :
    toute erreur de formatage (accolade non fermée, etc.) renvoie le corps
    ORIGINAL sans lever — jamais de blocage d'une automatisation existante.
    """
    if not body or not context:
        return body
    try:
        refuser_mise_en_forme(body)
        return body.format_map(_SafeDict(**context))
    except Exception:  # pragma: no cover - défensif
        logger.warning("actions._substitute_variables : erreur ignorée (mode dégradé)", exc_info=True)
        return body


# ── APAR6 — résolveur UNIQUE des variables d'enregistrement ────────────────
#
# Les recettes et préréglages écrivent « Bonjour {client_nom}, votre facture
# {reference} … » mais AUCUN émetteur (signal, balayage) ne fournit ces clés
# dans ``context`` : le client recevait les accolades telles quelles, et un
# sujet jamais substitué. Les variables partent désormais de l'INSTANCE
# déclencheuse (aucun émetteur à modifier) ; ``context`` (variables métier
# d'un émetteur, XPRJ23) complète et prime. ``entreprise`` = raison sociale du
# profil de LA société (jamais la marque d'une autre).

def _nom_personne(obj):
    if obj is None:
        return ''
    morceaux = [getattr(obj, 'prenom', None), getattr(obj, 'nom', None)]
    nom = ' '.join(str(m).strip() for m in morceaux if m and str(m).strip())
    if nom:
        return nom
    return str(getattr(obj, 'raison_sociale', '') or '').strip()


def _nom_entreprise(company):
    nom = ''
    try:
        from apps.parametres.selectors import company_identity
        nom = (company_identity(company) or {}).get('nom') or ''
    except Exception:  # pragma: no cover - défensif
        logger.warning("actions._nom_entreprise : erreur ignorée (mode dégradé)", exc_info=True)
        nom = ''
    return nom or str(getattr(company, 'nom', '') or '')


def variables_enregistrement(instance, company):
    """Variables ``{…}`` résolues depuis l'enregistrement déclencheur.

    Clés : ``entreprise``, ``reference``, ``client_nom``, ``produit_nom``,
    ``numero_serie`` — une clé n'est présente que si l'enregistrement la
    porte (une clé absente rend la variable NON résoluble). Lecture seule :
    ne crée jamais de client (contrairement à ``_resolve_client`` sur un lead).
    """
    valeurs = {}
    entreprise = _nom_entreprise(company)
    if entreprise:
        valeurs['entreprise'] = entreprise
        # APAR50 — {marque} des gabarits WhatsApp livrés (devis_unique,
        # devis_multi_entete, facture, relance) : même source que
        # ``ventes.utils.whatsapp.marque_societe`` (profil, sinon Company.nom).
        valeurs['marque'] = entreprise
    if instance is None:
        return valeurs
    reference = getattr(instance, 'reference', None)
    if reference:
        valeurs['reference'] = str(reference)
    if _model_name(instance) == 'lead':
        nom = _nom_personne(instance)
    else:
        nom = _nom_personne(client_de_la_fiche(instance))
    if nom:
        valeurs['client_nom'] = nom
    if _model_name(instance) == 'produit':
        produit_nom = getattr(instance, 'nom', None)
    else:
        produit_nom = getattr(getattr(instance, 'produit', None), 'nom', None)
    if produit_nom:
        valeurs['produit_nom'] = str(produit_nom)
    if _has_field(instance, 'numero_serie'):
        valeurs['numero_serie'] = str(getattr(instance, 'numero_serie', '') or '')
    return valeurs


def rendre_texte(texte, instance, company, context=None):
    """APAR6 — rend ``texte`` : ``(rendu, variables_manquantes)``.

    Toute variable non résoluble (inconnue, positionnelle ``{}``, accès
    d'attribut ``{a.b}``, accolade non appariée) est listée dans
    ``variables_manquantes`` et le texte est rendu TEL QUEL : l'appelant ne
    l'envoie pas (jamais un message avec ``{…}``).
    """
    if not texte:
        return texte or '', []
    valeurs = variables_enregistrement(instance, company)
    for cle, val in (context or {}).items():
        if val is not None and not isinstance(val, (dict, list)):
            valeurs[str(cle)] = val
    try:
        champs = [f for _, f, _, _ in string.Formatter().parse(texte)
                  if f is not None]
    except ValueError:
        return texte, ['accolade non appariée']
    manquantes = sorted({
        f or '{}' for f in champs
        if not f or not f.isidentifier() or f not in valeurs})
    if manquantes:
        return texte, manquantes
    try:
        refuser_mise_en_forme(texte)
    except ValueError:
        return texte, ['format interdit (écrire le mot seul, sans « : » ni « ! »)']
    try:
        return texte.format_map(valeurs), []
    except Exception:  # pragma: no cover - défensif (spécificateur invalide)
        logger.warning("actions.rendre_texte : erreur ignorée (mode dégradé)", exc_info=True)
        return texte, ['format invalide']


def motif_variables(manquantes, quoi):
    """Motif FR d'un SKIPPED pour variables non résolues."""
    liste = ', '.join(
        m if m.startswith(('{', 'accolade', 'format')) else '{' + m + '}'
        for m in manquantes)
    return f'Variable(s) non résolue(s) : {liste} — {quoi}.'


def _texte_brut(rule, company):
    """Corps BRUT configuré : texte littéral, sinon modèle Paramètres."""
    cfg = rule.action_config or {}
    # APAR25 — les préréglages WhatsApp écrivent leur texte sous ``message`` :
    # la clé n'était jamais lue (corps vide).
    body = cfg.get('body') or cfg.get('message')
    if body:
        return body
    template_key = cfg.get('template')
    if template_key:
        try:
            from apps.parametres.models_messages import MessageTemplate
            return MessageTemplate.get_corps(
                company, template_key, cfg.get('langue', 'fr')) or ''
        except Exception:
            logger.warning("actions._texte_brut : erreur ignorée (mode dégradé)", exc_info=True)
            return ''
    return ''


def _message_body(rule, context, instance=None, company=None):
    """Corps du message : texte littéral, sinon modèle Paramètres existant.

    Substitue les variables ``{var}`` connues (enregistrement — APAR6 — puis
    ``context``, XPRJ23) ; une variable inconnue reste littérale. L'e-mail et
    la tâche WhatsApp (APAR91) passent par :func:`rendre_texte` (strict :
    SKIPPED si une variable manque).
    """
    if company is None:
        company = getattr(rule, 'company', None)
    brut = _texte_brut(rule, company)
    if not brut:
        return ''
    valeurs = variables_enregistrement(instance, company)
    valeurs.update(context or {})
    return _substitute_variables(brut, valeurs)


# ── APAR26 — fenêtre des messages de la société ────────────────────────────
#
# Décision fondateur « messages ≥ 8 h 30 » : un client ne reçoit pas un e-mail
# d'automatisation à 23 h 30. Hors de la fenêtre (lecteur canonique
# ``notifications.selectors.fenetre_notifications`` — jours ouvrés, fériés,
# Ramadan, horaires ``crm.horaires``), l'envoi est REPORTÉ au prochain créneau
# par une étape planifiée (mécanique NTEXT7, reprise par le beat
# ``automation-process-due-steps``) — jamais sauté. Même interrupteur
# d'urgence que les notifications (``NOTIFICATIONS_QUIET_HOURS_ENABLED``).

def reporter_hors_fenetre(rule, instance, company, context):
    """``None`` si l'envoi peut partir maintenant ; sinon planifie la reprise
    au prochain créneau et rend ``(NOOP, motif)``. Best-effort : toute erreur
    de lecture des horaires laisse partir l'envoi (jamais perdu)."""
    if not getattr(settings, 'NOTIFICATIONS_QUIET_HOURS_ENABLED', False):
        return None
    try:
        from apps.notifications.selectors import fenetre_notifications
        fenetre = fenetre_notifications(company)
    except Exception:  # pragma: no cover - défensif
        logger.warning("actions.reporter_hors_fenetre : erreur ignorée (mode dégradé)", exc_info=True)
        return None
    if fenetre.ouverte:
        return None
    try:
        from django.utils import timezone

        from .engine import CLE_REPORT_FENETRE, _json_safe, _model_label
        from .models import AutomationScheduledStep
        regle = getattr(rule, '_rule', rule)  # étape (_StepView) ou règle
        index = 0
        step = getattr(rule, 'step', None)
        if step is not None:
            index = [s.pk for s in regle.steps.all()].index(step.pk)
        AutomationScheduledStep.objects.create(
            company=company, rule=regle,
            target_model=_model_label(instance),
            target_id=getattr(instance, 'pk', None),
            next_step_index=index, run_at=fenetre.prochaine_ouverture,
            context={**_json_safe(context or {}), CLE_REPORT_FENETRE: True})
        quand = timezone.localtime(fenetre.prochaine_ouverture)
    except Exception:  # pragma: no cover - défensif : jamais d'envoi perdu
        logger.exception('automation: report hors fenêtre impossible')
        return None
    return Status.NOOP, (
        f'Hors de la fenêtre des messages : envoi reporté au '
        f'{quand:%d/%m/%Y à %H:%M}.')


#: AMSG77 — actions qui passent par ``reporter_hors_fenetre``.
ENVOIS_REPORTABLES = frozenset({ActionType.SEND_EMAIL, ActionType.SEND_WHATSAPP})

#: AMSG68 — règle WhatsApp sans texte : aucune tâche « Envoyer ce WhatsApp » vide.
MOTIF_CORPS_VIDE_WHATSAPP = 'Corps vide : tâche WhatsApp non créée.'

#: APAR25 — résumé de la tâche qui porte le lien WhatsApp préparé.
RESUME_TACHE_WHATSAPP = 'Envoyer ce WhatsApp'


def preparer_whatsapp(rule, instance, company, context):
    """APAR25 — prédicat PARTAGÉ par le handler et la simulation.

    Renvoie ``(motif_noop, phone, url, body)`` : ``motif_noop`` non vide ⇒
    rien ne serait produit (et rien n'est produit)."""
    if instance is None or getattr(instance, 'pk', None) is None:
        return 'Aucune fiche cible : lien WhatsApp non conservé.', None, None, ''
    phone = _resolve_phone(instance)
    if not phone:
        return 'Aucun numéro WhatsApp : envoi ignoré.', None, None, ''
    # APAR91 — rendu strict comme l'e-mail : jamais une tâche avec « {…} ».
    body, manquantes = rendre_texte(_texte_brut(rule, company), instance, company, context)
    if manquantes:
        return motif_variables(manquantes, 'tâche WhatsApp non créée'), phone, None, ''
    if not (body or '').strip():  # AMSG68 — jumeau de l'e-mail : jamais une tâche vide
        return MOTIF_CORPS_VIDE_WHATSAPP, phone, None, ''
    try:
        from apps.ventes.utils.whatsapp import build_wa_url
        url = build_wa_url(phone, body or '')
    except Exception:
        logger.warning("actions.preparer_whatsapp : erreur ignorée (mode dégradé)", exc_info=True)
        url = None
    if not url:
        return ('Numéro WhatsApp inexploitable : envoi ignoré.', phone, None,
                body)
    return '', phone, url, body


def _creer_tache(instance, company, user, resume, note):
    """Tâche planifiée (chatter générique ``records.Activity``, app de
    fondation) rattachée à la fiche cible, échéance aujourd'hui."""
    from django.contrib.contenttypes.models import ContentType
    from django.utils import timezone

    from apps.records.models import Activity
    return Activity.objects.create(
        company=company,
        content_type=ContentType.objects.get_for_model(instance.__class__),
        object_id=instance.pk,
        summary=resume[:255], note=note or '',
        due_date=timezone.localdate(), created_by=user)


def _refus_opposition(instance, canal):
    """ACRM17 — ``(SKIPPED, motif)`` si la personne derrière ``instance``
    a demandé à ne plus être contactée (``crm.selectors.peut_contacter``),
    sinon ``None``. Aucun envoi, aucun lien préparé."""
    from apps.crm.selectors import MOTIF_CONTACT_REFUSE, peut_contacter, porte_une_opposition
    element = getattr(instance, '_element', None) if isinstance(instance, _CibleElement) else None
    # AMSG91 — l'adresse d'un ÉLÉMENT de boucle peut porter une opposition de la société.
    if peut_contacter(instance, canal) and not (element and porte_une_opposition(
            instance.company_id, *(element.get(c) for c in ('email', 'telephone', 'whatsapp')))):
        return None
    return Status.SKIPPED, MOTIF_CONTACT_REFUSE


def _send_whatsapp(rule, instance, company, context, user):
    # WhatsApp est un canal MANUEL (lien wa.me) — aucun envoi automatique
    # n'existe dans l'app. APAR25 — le lien n'était que journalisé (SUCCESS
    # sans effet observable) : il est désormais CONSERVÉ comme tâche
    # « Envoyer ce WhatsApp » sur la fiche, que l'équipe ouvre et envoie.
    refus = _refus_opposition(instance, 'whatsapp')
    if refus is not None:
        return refus
    motif, phone, url, body = preparer_whatsapp(
        rule, instance, company, context)
    if motif:  # APAR91 — variable non résolue : SKIPPED, comme l'e-mail
        return (Status.SKIPPED if motif.startswith(('Variable(s) non résolue(s)', MOTIF_CORPS_VIDE_WHATSAPP))
                else Status.NOOP), motif
    report = reporter_hors_fenetre(rule, instance, company, context)
    if report is not None:  # APAR26 — jamais en pleine nuit
        return report
    try:
        _creer_tache(instance, company, user, RESUME_TACHE_WHATSAPP,
                     f'{body}\n\n{url}' if body else url)
    except Exception as exc:
        logger.warning("actions._send_whatsapp : erreur ignorée (mode dégradé)", exc_info=True)
        return Status.FAILED, f'Tâche WhatsApp non créée : {exc}'
    return Status.SUCCESS, (
        f'Tâche « {RESUME_TACHE_WHATSAPP} » créée (lien pour {phone}).')


def _send_email(rule, instance, company, context, user):
    refus = _refus_opposition(instance, 'email')
    if refus is not None:
        return refus
    to = _resolve_email(instance)
    if not to:
        return Status.NOOP, 'Aucune adresse email : envoi ignoré.'
    # Sujet/corps : le modèle de message stocké (par société, canal email) sert
    # de source éditable. L'``action_config`` explicite garde la priorité ; à
    # défaut, on résout depuis ``ModeleMessage``, qui retombe lui-même sur
    # « Notification Taqinor » tant qu'aucun modèle n'est enregistré — donc le
    # comportement reste identique à l'ancien sujet codé en dur.
    tmpl_objet, tmpl_corps = ModeleMessage.resolve(
        company, CanalMessage.EMAIL)
    # APAR6 — sujet ET corps rendus par le résolveur unique ; une variable
    # non résoluble ⇒ SKIPPED motivé, jamais un e-mail avec des accolades.
    subject, manque_sujet = rendre_texte(
        (rule.action_config or {}).get('subject') or tmpl_objet
        or SUJET_EMAIL_DEFAUT, instance, company, context)
    subject = sur_une_ligne(subject)
    body, manque_corps = rendre_texte(
        _texte_brut(rule, company) or tmpl_corps, instance, company, context)
    manquantes = sorted(set(manque_sujet) | set(manque_corps))
    if manquantes:
        return Status.SKIPPED, motif_variables(
            manquantes, 'e-mail non envoyé')
    if not (body or '').strip():  # AMSG68 — jamais un e-mail sans corps
        return Status.SKIPPED, 'Corps vide : e-mail non envoyé.'
    report = reporter_hors_fenetre(rule, instance, company, context)
    if report is not None:  # APAR26 — aucun e-mail client en pleine nuit
        return report
    # ENF15/ADEP20 — DEFAULT_FROM_EMAIL est déclaré (settings/base.py) ; l'ancien
    # repli CONTACT_FROM_EMAIL n'était déclaré nulle part (clé morte).
    from_email = settings.DEFAULT_FROM_EMAIL or 'no-reply@taqinor.ma'
    # AMSG65 — les réponses vont à la société (patron AMON47) ; un lead reçoit
    # la porte de sortie des cadences (loi 09-08 art. 10, CAD110).
    from apps.parametres.selectors import company_identity
    reply = company_identity(company).get('email') if company else ''
    try:
        from django.core.mail import EmailMessage
        # Honnête : on NE masque PAS l'échec (fail_silently=False) et on vérifie
        # le nombre de messages réellement remis. Un email perdu doit être
        # journalisé FAILED, jamais SUCCESS. En local le backend console remet
        # bien le message (compteur 1) : pas d'effet réseau, pas d'échec.
        sent = EmailMessage(
            subject, _porte_de_sortie(instance, body or ''), from_email, [to],
            reply_to=[reply] if reply else None).send(fail_silently=False)
    except Exception as exc:
        logger.warning("actions._send_email : erreur ignorée (mode dégradé)", exc_info=True)
        return Status.FAILED, f'Email non envoyé : {exc}'
    if not sent:
        return Status.FAILED, f'Email non remis à {to}.'
    return Status.SUCCESS, f'Email envoyé à {to}.'


def _porte_de_sortie(instance, body):
    """AMSG65 — e-mail à un lead : finit par la mention d'opposition (FR ou darija)."""
    if getattr(getattr(instance, '_meta', None), 'label_lower', '') != 'crm.lead':
        return body
    from apps.parametres.models_messages import PORTE_DE_SORTIE_DARIJA, PORTE_DE_SORTIE_FR
    porte = PORTE_DE_SORTIE_DARIJA if getattr(instance, 'langue_preferee', None) == 'darija' else PORTE_DE_SORTIE_FR
    return body if body.rstrip().endswith(porte) else f'{body.rstrip()}\n\n{porte}'.lstrip()


#: APAR6 — repli de sujet : la société, jamais « Taqinor » pour tout tenant.
SUJET_EMAIL_DEFAUT = 'Notification {entreprise}'


#: APAR25 — actions retirées du catalogue (création refusée) tant qu'aucun
#: fournisseur ne les exécute : leur simulation et leur exécution sont NOOP.
ACTIONS_INDISPONIBLES = frozenset({ActionType.SEND_SMS})


def _send_sms(rule, instance, company, context, user):
    # Aucun fournisseur SMS n'est branché sur les automatisations : no-op sûr.
    phone = _resolve_phone(instance)
    if not phone:
        return Status.NOOP, 'Aucun numéro : SMS ignoré.'
    return Status.NOOP, 'Canal SMS non configuré : SMS ignoré.'


# ── Activité / tâche, assignation, champ, ticket SAV ───────────────────────

def corps_activite(source, instance, company, context):
    """``(texte, mots_non_remplacés)`` de la note configurée. Un mot inconnu
    reste tel qu'écrit : une note interne se lit encore, un rappel perdu non.
    Un ancien corps qui n'est pas un texte est laissé tel quel."""
    corps = (source.action_config or {}).get('body') or ''
    if not isinstance(corps, str):
        return str(corps), []
    rendu, manquantes = rendre_texte(corps, instance, company, context)
    if manquantes:
        rendu = re.sub(
            r'\{\w+\}',
            lambda m: rendre_texte(m.group(), instance, company, context)[0],
            corps)
    return rendu, manquantes


def _create_activity(rule, instance, company, context, user):
    """Crée une entrée chatter sur un lead (le seul chatter générique
    disponible). Pour les autres modèles → no-op journalisé."""
    label = getattr(getattr(instance, '_meta', None), 'model_name', '')
    if instance is None or getattr(instance, 'pk', None) is None:
        return Status.NOOP, 'Aucune fiche cible : activité ignorée.'
    body, manquantes = corps_activite(rule, instance, company, context)
    body = body or rule.nom
    suite = (' ' + motif_variables(manquantes, 'laissée(s) telle(s) quelle(s)')
             if manquantes else '')
    if label != 'lead':
        # APAR25 — produit, contrat, équipement… : note sur le chatter
        # GÉNÉRIQUE de la fiche (``records``) au lieu d'un SUCCESS/NOOP sans
        # effet — les recettes « stock bas », « maintenance due » produisent
        # enfin ce qu'elles annoncent.
        try:
            from apps.records.services import log_note
            log_note(instance, user, body, company=company)
            return Status.SUCCESS, 'Activité (note) créée sur la fiche.' + suite
        except Exception as exc:
            logger.warning("actions._create_activity : erreur ignorée (mode dégradé)", exc_info=True)
            return Status.FAILED, f'Activité non créée : {exc}'
    if label == 'lead':
        try:
            from apps.crm.models import LeadActivity
            LeadActivity.objects.create(
                company=company, lead=instance,
                kind=LeadActivity.Kind.NOTE, body=body, user=user)
            return Status.SUCCESS, 'Activité (note) créée sur le lead.' + suite
        except Exception as exc:
            logger.warning("actions._create_activity : erreur ignorée (mode dégradé)", exc_info=True)
            return Status.FAILED, f'Activité non créée : {exc}'
    return Status.NOOP, 'Aucun chatter pour ce modèle : activité ignorée.'


def champ_assignation(instance):
    """Le champ qui porte la personne responsable, ``None`` sans un tel champ."""
    return next((c for c in ('owner', 'technicien_responsable')
                 if _has_field(instance, c)), None)


def _assign_record(rule, instance, company, context, user):
    """Assigne l'enregistrement à un utilisateur via son champ d'assignation
    naturel (owner / technicien_responsable). No-op si absent."""
    user_id = (rule.action_config or {}).get('user_id')
    if not user_id:
        return Status.NOOP, "Aucun utilisateur cible : assignation ignorée."
    field = champ_assignation(instance)
    if field is None:
        return Status.NOOP, "Modèle non assignable : assignation ignorée."
    try:
        from django.contrib.auth import get_user_model
        target = get_user_model().objects.filter(
            pk=user_id, company=company).first()
        if target is None:
            return Status.NOOP, 'Utilisateur cible inconnu : ignoré.'
        if _est_lead(instance):
            # APAR51 — un lead s'écrit par le service propriétaire (chatter
            # old→new, même discipline que le geste manuel).
            # Le journal du run garde le message d'assignation historique.
            statut, message = _ecrire_lead(instance, field, target, user)
            if statut == Status.SUCCESS:
                message = f'Assigné à {target} via « {field} ».'
            return statut, message
        setattr(instance, f'{field}_id', target.pk)
        instance.save(update_fields=[f'{field}_id'])
        return Status.SUCCESS, f'Assigné à {target} via « {field} ».'
    except Exception as exc:
        logger.warning("actions._assign_record : erreur ignorée (mode dégradé)", exc_info=True)
        return Status.FAILED, f'Assignation échouée : {exc}'


def _set_field(rule, instance, company, context, user):
    cfg = rule.action_config or {}
    field = cfg.get('field')
    if not field or not _has_field(instance, field):
        return Status.NOOP, f'Champ « {field} » absent : mise à jour ignorée.'
    # Sécurité : on n'autorise jamais d'écrire la société ni un prix d'achat.
    if field in ('company', 'company_id', 'prix_achat'):
        return Status.SKIPPED, f'Champ « {field} » protégé : refusé.'
    # AUD821 — DEUXIÈME garde, défensive : le sérialiseur refuse déjà un champ
    # hors registre à la CRÉATION, mais une règle plus ancienne (ou écrite hors
    # API : shell, fixture, import) doit être refusée à l'EXÉCUTION aussi. Le
    # contrôle est ici STRICT sur le couple réel (modèle déclencheur, champ).
    cle_modele = _model_key(instance)
    if not set_field_autorise(cle_modele, field):
        return Status.SKIPPED, (
            f'Champ « {cle_modele}.{field} » hors du registre des champs '
            'assignables (machine à états / champ financier / non déclaré) : '
            'refusé.')
    value = cfg.get('value')
    if _est_lead(instance):
        # APAR51 — validation, refus CAD49 et chatter : le service crm.
        return _ecrire_lead(instance, field, value, user)
    ancienne = getattr(instance, field, None)
    try:
        setattr(instance, field, value)
        instance.save(update_fields=[field])
        return Status.SUCCESS, f'Champ « {field} » mis à jour.'
    except Exception as exc:
        # APAR10 — l'écriture est annulée (point de sauvegarde du moteur) :
        # l'instance de l'émetteur ne garde pas la valeur refusée en mémoire.
        logger.warning("actions._set_field : erreur ignorée (mode dégradé)", exc_info=True)
        setattr(instance, field, ancienne)
        return Status.FAILED, f'Mise à jour échouée : {exc}'


# NTEXT8 — champs JAMAIS lus dans le contexte d'une action serveur scriptée,
# même garde que les prompts IA (customfields.services.
# FORBIDDEN_PROMPT_PLACEHOLDERS) + la société : une expression ne doit jamais
# pouvoir lire ni, a fortiori, recopier une donnée sensible ailleurs.
_SERVER_ACTION_FORBIDDEN_CONTEXT_FIELDS = (
    'prix_achat', 'marge', 'cout_horaire', 'company', 'company_id',
)


def _server_action_context(instance, context):
    """NTEXT8 — contexte de LECTURE d'une action serveur scriptée : les
    champs natifs de l'instance (hors champs interdits/relations) + son
    ``custom_data`` éventuel, complétés par le ``context`` de déclenchement.
    Purement en mémoire — jamais persisté, jamais réinjecté ailleurs."""
    out = {}
    meta = getattr(instance, '_meta', None)
    if meta is not None:
        for f in meta.concrete_fields:
            if f.is_relation or f.attname in _SERVER_ACTION_FORBIDDEN_CONTEXT_FIELDS:
                continue
            try:
                out[f.attname] = getattr(instance, f.attname)
            except Exception:  # pragma: no cover - défensif
                logger.warning("actions._server_action_context : erreur ignorée (mode dégradé)", exc_info=True)
                continue
    custom_data = getattr(instance, 'custom_data', None)
    if isinstance(custom_data, dict):
        out.update({k: v for k, v in custom_data.items()
                    if k not in _SERVER_ACTION_FORBIDDEN_CONTEXT_FIELDS})
    out.update({k: v for k, v in (context or {}).items()
               if k not in _SERVER_ACTION_FORBIDDEN_CONTEXT_FIELDS})
    return out


def _server_action(rule, instance, company, context, user):
    """NTEXT8 — action serveur SCRIPTÉE sûre (CEL-style, jamais du Python).

    ``action_config = {'expressions': [{'field': 'x', 'value': '<formule>'}]}``
    — chaque expression est évaluée par ``core.formula`` (AST sûr, JAMAIS
    ``eval``, aucune boucle, aucun import, aucun accès système : le parseur
    ne les reconnaît simplement pas) sur le contexte de LECTURE de
    l'enregistrement, puis écrite dans un champ du MÊME registre fermé que
    SET_FIELD (``SET_FIELD_TARGETS`` / ``set_field_autorise`` — AUD821) :
    jamais company/prix_achat ni un champ de machine à états. Une expression
    invalide, ou ciblant un champ hors registre, est simplement IGNORÉE (les
    autres continuent) — jamais d'exception qui remonte."""
    from core.formula import FormulaError, evaluer_formule

    cfg = rule.action_config or {}
    expressions = cfg.get('expressions')
    if not isinstance(expressions, list) or not expressions:
        return Status.NOOP, 'Aucune expression : action ignorée.'

    eval_context = _server_action_context(instance, context)
    cle_modele = _model_key(instance)
    updates = {}
    for expr in expressions:
        if not isinstance(expr, dict):
            continue
        field = expr.get('field')
        expression = expr.get('value')
        if not field or not expression or not _has_field(instance, field):
            continue
        if field in ('company', 'company_id', 'prix_achat'):
            continue
        if not set_field_autorise(cle_modele, field):
            continue
        try:
            updates[field] = evaluer_formule(expression, eval_context)
        except FormulaError:
            continue

    if not updates:
        return Status.NOOP, (
            'Aucune expression valide/autorisée : action ignorée.')
    if _est_lead(instance):
        # APAR51 — chaque champ calculé passe par le service propriétaire.
        resultats = [_ecrire_lead(instance, f, v, user)
                     for f, v in sorted(updates.items())]
        echecs = [m for st, m in resultats if st == Status.FAILED]
        refus = [m for st, m in resultats if st == Status.SKIPPED]
        if echecs:
            return Status.FAILED, ' ; '.join(echecs)
        if refus and len(refus) == len(resultats):
            return Status.SKIPPED, ' ; '.join(refus)
        return Status.SUCCESS, (
            f"Champ(s) calculé(s) : {', '.join(sorted(updates))}.")
    try:
        for field, value in updates.items():
            setattr(instance, field, value)
        instance.save(update_fields=list(updates.keys()))
        return Status.SUCCESS, (
            f"Champ(s) calculé(s) : {', '.join(sorted(updates))}.")
    except Exception as exc:
        logger.warning("actions._server_action : erreur ignorée (mode dégradé)", exc_info=True)
        return Status.FAILED, f'Action serveur échouée : {exc}'


def _create_sav_ticket(rule, instance, company, context, user):
    """Crée un ticket SAV pour le client de l'enregistrement déclencheur."""
    cfg = rule.action_config or {}
    client = _resolve_client(instance)
    if client is None:
        return Status.NOOP, 'Aucun client résolu : ticket SAV ignoré.'
    # APAR6 — description rendue par le résolveur unique (plus d'accolades
    # brutes dans le ticket).
    description, manquantes = rendre_texte(
        cfg.get('description') or rule.nom, instance, company, context)
    if manquantes:
        return Status.SKIPPED, motif_variables(
            manquantes, 'ticket SAV non créé')
    from apps.sav.models import Ticket

    # APAR51 — type et priorité VALIDÉS (jamais un « xx » en base), puis le
    # ticket naît par les services SAV : référence sans collision et SLA
    # posé (``poser_sla_due_at``), exactement comme le chemin manuel.
    type_ticket = cfg.get('type') or Ticket.Type.PREVENTIF
    priorite = cfg.get('priorite') or Ticket.Priorite.NORMALE
    if type_ticket not in Ticket.Type.values:
        return Status.FAILED, (
            f'Ticket SAV non créé : type hors choix ({type_ticket!r}).')
    if priorite not in Ticket.Priorite.values:
        return Status.FAILED, (
            f'Ticket SAV non créé : priorité hors choix ({priorite!r}).')
    try:
        from apps.sav.services import (
            create_corrective_ticket, creer_ticket_preventif,
            poser_sla_due_at)

        installation = instance if _model_name(instance) == 'installation' \
            else None
        if type_ticket == Ticket.Type.PREVENTIF:
            ticket = creer_ticket_preventif(
                company=company, client=client, installation=installation,
                description=description, created_by=user, priorite=priorite)
        else:
            ticket = create_corrective_ticket(
                company=company, client=client, installation=installation,
                description=description, created_by=user)
            if ticket.type != type_ticket or ticket.priorite != priorite:
                # Le service correctif pose sa priorité par défaut : la règle
                # en impose une autre — l'échéance SLA est recalculée sur
                # elle (même producteur, ``poser_sla_due_at``).
                ticket.type = type_ticket
                ticket.priorite = priorite
                ticket.sla_due_at = None
                ticket.save(update_fields=['type', 'priorite', 'sla_due_at'])
                poser_sla_due_at(ticket)
        return Status.SUCCESS, f'Ticket SAV {ticket.reference} créé.'
    except Exception as exc:
        logger.warning("actions._create_sav_ticket : erreur ignorée (mode dégradé)", exc_info=True)
        return Status.FAILED, f'Ticket SAV non créé : {exc}'


def _create_custom_record(rule, instance, company, context, user):
    """NTEXT26 — matérialise un ``CustomRecord`` (objet personnalisé) depuis
    une automatisation.

    ``action_config = {'object_code': 'suivi-qualite', 'data': {...}}`` — les
    valeurs TEXTE de ``data`` supportent la substitution ``{var}`` depuis
    ``context`` (même mécanisme que les corps de message, XPRJ23). La
    validation réutilise EXACTEMENT le chemin de l'API
    (``customfields.serializers.validate_custom_data`` — même règles
    obligatoire/type/``requis_si`` que la création manuelle), jamais de
    contournement. ``customfields`` est une app foundation (cf. CLAUDE.md),
    l'import direct de ses modèles/serializers est autorisé."""
    cfg = rule.action_config or {}
    object_code = (cfg.get('object_code') or '').strip()
    if not object_code:
        return Status.NOOP, 'Aucun objet personnalisé configuré : action ignorée.'
    from apps.customfields.models import CustomObjectDef, CustomRecord
    objet = CustomObjectDef.objects.filter(
        company=company, code=object_code, actif=True).first()
    if objet is None:
        return Status.NOOP, (
            f'Objet personnalisé « {object_code} » introuvable : '
            f'création ignorée.')
    raw_data = cfg.get('data') or {}
    if not isinstance(raw_data, dict):
        raw_data = {}
    resolved = {
        key: (_substitute_variables(val, context)
              if isinstance(val, str) else val)
        for key, val in raw_data.items()
    }
    try:
        from apps.customfields.serializers import validate_custom_data
        clean = validate_custom_data(objet.field_module, company, resolved)
    except Exception as exc:
        logger.warning("actions._create_custom_record : erreur ignorée (mode dégradé)", exc_info=True)
        return Status.FAILED, f'Enregistrement non créé : {exc}'
    try:
        CustomRecord.objects.create(
            company=company, objet=objet, data=clean, created_by=user)
        return Status.SUCCESS, f'Enregistrement « {objet.libelle} » créé.'
    except Exception as exc:
        logger.warning("actions._create_custom_record : erreur ignorée (mode dégradé)", exc_info=True)
        return Status.FAILED, f'Enregistrement non créé : {exc}'


def _wait(rule, instance, company, context, user):
    """NTEXT7 — ``WAIT`` hors séquence : rien à suspendre.

    Dans une SÉQUENCE, une étape ``WAIT`` est interceptée par le moteur
    (``engine._run_steps``), qui écrit l'échéance de reprise et ne passe jamais
    par ce handler. Une règle dont l'action UNIQUE est ``WAIT`` n'a en revanche
    aucune suite à reprendre : no-op explicite plutôt qu'« action inconnue ».
    """
    return Status.NOOP, ("Attente sans suite : une étape « Attendre » n'a "
                         "d'effet que dans une séquence.")


class _SubActionView:
    """NTEXT6 — vue « règle » d'UNE sous-action de boucle.

    Même patron que ``engine._StepView`` : substitue le couple
    ``action_type``/``action_config`` et délègue TOUT le reste (société, nom…)
    à la règle porteuse. Jamais persistée.
    """

    __slots__ = ('_rule', 'action_type', 'action_config')

    def __init__(self, rule, action_type, action_config):
        self._rule = rule
        self.action_type = action_type
        self.action_config = action_config

    def __getattr__(self, name):
        return getattr(self._rule, name)


#: AMSG77 — champs de destinataire qu'un élément de boucle peut porter.
CHAMPS_DESTINATAIRE = ('email', 'whatsapp', 'telephone')


class _CibleElement:
    """AMSG77 — la fiche déclencheuse, mais le destinataire de l'ÉLÉMENT de la
    boucle quand il en porte un ; l'opposition du lead déclencheur reste lue."""

    def __init__(self, instance, element):
        self._instance, self._element = instance, element

    @property
    def lead(self):
        return self._instance if _est_lead(self._instance) else getattr(self._instance, 'lead', None)

    def __getattr__(self, name):
        if name in CHAMPS_DESTINATAIRE and self._element.get(name):
            return self._element[name]
        return getattr(self._instance, name)


def _for_each(rule, instance, company, context, user):
    """NTEXT6 — répète des SOUS-ACTIONS sur chaque élément d'une liste.

    ``action_config = {'source': '<clé whitelistée>', 'sous_actions': [
    {'action_type': 'create_custom_record', 'action_config': {...}}, ...]}``.

    La liste vient EXCLUSIVEMENT du registre fermé
    ``automation.list_sources`` (jamais un accès modèle arbitraire), et l'on
    n'itère JAMAIS plus de ``MAX_ITERATIONS`` éléments : une source plus longue
    est tronquée et la troncature est dite dans le message du run (anti-DoS).

    Chaque élément est fusionné dans le contexte des sous-actions (ses clés
    alimentent la substitution ``{var}``), avec ``element_index`` (1-based).
    Une sous-action en échec n'interrompt pas la boucle ; une sous-action
    ``FOR_EACH`` imbriquée est refusée (pas de boucle de boucles).
    """
    from .engine import executer_action
    from .list_sources import MAX_ITERATIONS, resolve_list

    cfg = rule.action_config or {}
    sous_actions = cfg.get('sous_actions') or []
    if not isinstance(sous_actions, list) or not sous_actions:
        return Status.NOOP, 'Aucune sous-action configurée : boucle ignorée.'

    elements, tronquee, erreur = resolve_list(
        cfg.get('source'), instance, company, context)
    if erreur:
        return Status.SKIPPED, erreur
    if not elements:
        return Status.NOOP, 'Liste vide : aucune itération.'

    # AMSG77 — hors fenêtre, la boucle ENTIÈRE est reportée une fois (jamais une
    # échéance par sous-action, que la reprise rejouerait toutes : N²).
    if any(isinstance(spec, dict) and spec.get('action_type') in ENVOIS_REPORTABLES for spec in sous_actions):
        report = reporter_hors_fenetre(rule, instance, company, context)
        if report is not None:
            return report
    from apps.crm.selectors import MOTIF_CONTACT_REFUSE
    faits = 0
    echecs = 0
    sautes = []
    for index, element in enumerate(elements, start=1):
        sous_contexte = dict(context or {})
        if isinstance(element, dict):
            sous_contexte.update(element)
        else:  # pragma: no cover - les sources normalisent déjà en dicts
            sous_contexte['valeur'] = element
        sous_contexte['element_index'] = index
        for spec in sous_actions:
            if not isinstance(spec, dict):
                continue
            action_type = (spec.get('action_type') or '').strip()
            if not action_type:
                continue
            if action_type == ActionType.FOR_EACH:
                echecs += 1
                continue  # pas de boucle imbriquée (garde anti-DoS)
            vue = _SubActionView(
                rule, action_type, spec.get('action_config') or {})
            # APAR69 — même aiguillage que les actions de premier niveau :
            # point de sauvegarde, et un envoi attend le commit de l'émetteur.
            cible = (_CibleElement(instance, element) if action_type in ENVOIS_REPORTABLES
                     and isinstance(element, dict) and any(element.get(c) for c in CHAMPS_DESTINATAIRE)
                     else instance)
            # AMSG91 — l'envoi est différé au commit : l'élément opposé est sauté (et nommé) ICI.
            if cible is not instance and _refus_opposition(
                    cible, 'email' if action_type == ActionType.SEND_EMAIL else 'whatsapp') is not None:
                sautes.append(index)
                continue
            statut, _message = executer_action(
                vue, cible, company, sous_contexte, user)
            if statut == Status.FAILED:
                echecs += 1
            else:
                faits += 1

    message = (f'Boucle : {len(elements)} élément(s) × '
               f'{len(sous_actions)} sous-action(s) — {faits} exécutée(s)')
    if echecs:
        message += f', {echecs} en échec'
    if sautes:
        message += f", élément(s) {', '.join(map(str, sorted(set(sautes))))} sauté(s) : {MOTIF_CONTACT_REFUSE}"
    if tronquee:
        message += (f' (liste tronquée à la borne de {MAX_ITERATIONS} '
                    f'itérations)')
    message += '.'
    return (Status.FAILED if faits == 0 and echecs else Status.SUCCESS), message


# ── Helpers ───────────────────────────────────────────────────────────────

def _est_lead(instance):
    """APAR51 — l'instance est-elle un ``crm.Lead`` ?"""
    return _model_key(instance) == 'crm.lead'


def _ecrire_lead(lead, champ, valeur, user):
    """APAR51 — écrit un champ de lead par ``crm.services.
    appliquer_champ_automatique`` et traduit son issue en statut de run."""
    from apps.crm.services import (
        CHAMP_AUTO_CADENCE, CHAMP_AUTO_INCHANGE, CHAMP_AUTO_INVALIDE,
        appliquer_champ_automatique)

    issue, motif = appliquer_champ_automatique(lead, champ, valeur, user)
    if issue == CHAMP_AUTO_INVALIDE:
        return Status.FAILED, motif
    if issue == CHAMP_AUTO_CADENCE:
        return Status.SKIPPED, f'Refusé (CAD49) : {motif}.'
    if issue == CHAMP_AUTO_INCHANGE:
        return Status.NOOP, f'Champ « {champ} » déjà à cette valeur.'
    return Status.SUCCESS, f'Champ « {champ} » mis à jour.'


def _model_name(instance):
    meta = getattr(instance, '_meta', None)
    return getattr(meta, 'model_name', '') if meta else ''


def _model_key(instance):
    """Clé ``'app_label.model'`` de l'instance (AUD821) — '' si indéterminable."""
    meta = getattr(instance, '_meta', None)
    return str(getattr(meta, 'label_lower', '') or '') if meta else ''


def _has_field(instance, name):
    meta = getattr(instance, '_meta', None)
    if meta is None:
        return False
    return name in {f.name for f in meta.concrete_fields}


def client_de_la_fiche(instance):
    """Client DÉJÀ lié à la fiche (lecture seule, ne crée jamais) : champ
    ``client``, sinon ``installation.client``, sinon ``client_vente`` (APAR25
    — un équipement porte son client par l'installation ou la vente)."""
    if instance is None:
        return None
    client = getattr(instance, 'client', None)
    if client is None:
        client = getattr(getattr(instance, 'installation', None), 'client',
                         None)
    if client is None:
        client = getattr(instance, 'client_vente', None)
    return client


def _resolve_client(instance):
    client = client_de_la_fiche(instance)
    if client is not None:
        return client
    # Un lead peut résoudre vers un client via le service CRM existant.
    if _model_name(instance) == 'lead':
        try:
            from apps.crm.services import resolve_client_for_lead
            return resolve_client_for_lead(instance)
        except Exception:
            logger.warning("actions._resolve_client : erreur ignorée (mode dégradé)", exc_info=True)
            return None
    return None


_HANDLERS = {
    ActionType.SEND_WHATSAPP: _send_whatsapp,
    ActionType.SEND_EMAIL: _send_email,
    ActionType.SEND_SMS: _send_sms,
    ActionType.CREATE_ACTIVITY: _create_activity,
    ActionType.ASSIGN_RECORD: _assign_record,
    ActionType.SET_FIELD: _set_field,
    ActionType.CREATE_SAV_TICKET: _create_sav_ticket,
    ActionType.CREATE_CUSTOM_RECORD: _create_custom_record,
    ActionType.FOR_EACH: _for_each,
    ActionType.WAIT: _wait,
    ActionType.SERVER_ACTION: _server_action,
}
