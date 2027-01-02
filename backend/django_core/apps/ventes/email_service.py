"""N87 — Intégration email (Brevo) pour l'envoi de documents clients et de
relances depuis un compte d'envoi configurable.

Principe directeur (règle fondatrice) : **sans clé d'envoi configurée, l'envoi
est un NO-OP qui préserve le comportement actuel** (backend console de Django).
On ne lève jamais d'exception pour une absence de clé, et les tests n'exigent
jamais de clé vivante : ils s'appuient sur le backend `locmem`/console de Django.

Stack d'envoi :
  - Backend de messagerie Django configuré (settings.EMAIL_BACKEND). En prod,
    on pointe sur `anymail.backends.sendinblue.EmailBackend` (Brevo, ex-
    Sendinblue) en passant la clé `BREVO_API_KEY`. `django-anymail` est déjà
    installé ; aucune nouvelle dépendance pip.
  - À défaut de clé Brevo/SMTP, Django reste sur le backend console : rien ne
    part, et ``_send`` le dit (AMSG28 : ``EmailLog`` « échec », jamais « envoyé »).

Chaque envoi est consigné dans `EmailLog` (fil du client + document) ET, pour un
devis, une note est ajoutée au chatter `DevisActivity` — on réutilise le patron
d'activité existant, on n'invente pas de nouveau mécanisme de log.

ARC39 — ce module envoie des emails CLIENTS (documents/relances), PAS des
notifications internes : exception documentée à la règle « plus d'email brut
interne » (cf. `apps/notifications/`), au même titre que
`installations/rfq_service.py` et le rapport O&M client de
`monitoring/report.py`.
"""
import logging
import re

from django.conf import settings
from django.core.mail import EmailMultiAlternatives, get_connection
from django.utils import timezone

from .models import EmailLog

logger = logging.getLogger(__name__)

#: PREVIEW-V3-FIX (audit C6) / AMSG28 — LES BACKENDS D'E-MAIL QUI N'ENVOIENT
#: NULLE PART : ``console`` (le défaut du projet) imprime, ``dummy`` jette ;
#: ``send_mail`` ne lève pas, donc ``_send`` les refuse lui-même. ``locmem``
#: n'y figure PAS : c'est le double de test du lanceur Django (``mail.outbox``).
EMAIL_BACKENDS_SANS_ENVOI = (
    'django.core.mail.backends.console.EmailBackend',
    'django.core.mail.backends.dummy.EmailBackend',
)
#: AMSG28 — motif consigné quand le backend chargé n'envoie rien (D-ADEP-2 = b).
EMAIL_NON_OPERATIONNEL = 'E-mail non opérationnel : aucun message ne part'


def _branded_html(company, sujet, corps):
    """VX76 — wrapper HTML de marque (logo + en-tête navy + pied) autour du
    corps texte existant. Best-effort : jamais d'exception, jamais de
    changement du corps texte brut conservé en repli MIME."""
    try:
        from apps.parametres.selectors import company_identity
        from core.selectors import wrap_email_html
        identite = company_identity(company) if company is not None else {}
        return wrap_email_html(
            sujet, corps,
            company_nom=identite.get('nom', ''),
            company_adresse=identite.get('adresse', ''),
            company_telephone=identite.get('telephone', ''),
            company_email=identite.get('email', ''),
            couleur_principale=identite.get('couleur_principale', ''),
        )
    except Exception:  # noqa: BLE001 — un email ne casse jamais sur ce point (D-ENF22-BLE001)
        logger.warning("email_service._branded_html : erreur ignorée (mode dégradé)", exc_info=True)
        return ''


def is_email_configured():
    """True SEULEMENT si un e-mail partira réellement : une clé d'envoi est
    posée (Brevo/SendGrid, ``settings.ANYMAIL``) ET le backend RÉELLEMENT
    chargé envoie.

    ADEP34 — la clé seule ne suffit plus (décision QW8 corrigée) : avec
    ``BREVO_API_KEY`` posée mais ``EMAIL_BACKEND`` resté sur *console* (le
    défaut du projet), ``send_mail`` imprime le message sur stdout — l'ERP
    disait « configuré » alors que rien ne partait, et contredisait
    ``public.payload_conditions`` (« backend sans envoi »). Une seule règle
    désormais, lue par les deux :

    * aucune clé → faux ;
    * clé + backend console / dummy / filebased → faux (prédicat
      ``core.checks.backend_email_envoie``, source unique posée par ADEP31) ;
    * clé + backend qui envoie (anymail, SMTP…) → vrai ;
    * clé + ``locmem`` → vrai : c'est le DOUBLE de test imposé par le lanceur
      Django (``mail.outbox``), traité comme un backend qui envoie pour que
      les tests voient la branche « configuré ».

    QW8 — la clé Brevo est rangée sous ``SENDINBLUE_API_KEY`` dans
    ``ANYMAIL`` (jamais sous ``BREVO_API_KEY``) ; on lit les clés réellement
    posées via ``core.checks.cles_envoi_posees``."""
    from core.checks import backend_email_envoie, cles_envoi_posees
    if not cles_envoi_posees():
        return False
    backend = str(getattr(settings, 'EMAIL_BACKEND', '') or '').strip()
    if backend == 'django.core.mail.backends.locmem.EmailBackend':
        return True
    return backend_email_envoie(backend)


def _from_email():
    return getattr(settings, 'DEFAULT_FROM_EMAIL', '') or 'noreply@erp.local'


def _reply_to_address():
    """QX36 — adresse Reply-To des emails sortants (devis/facture).

    Pointe vers la boîte entrante relevée par ``core.email_intake`` /
    ``ventes.inbound_email`` pour qu'une réponse client revienne s'attacher au
    devis. Précédence : ``INBOUND_REPLY_EMAIL`` (settings/env) → adresse
    d'expédition par défaut. Vide → pas de Reply-To (comportement inchangé)."""
    return (getattr(settings, 'INBOUND_REPLY_EMAIL', '') or '').strip()


def _signature(company, **context):
    """SCA25 — signature d'email de la société (BrandedTemplate ou repli neutre).

    Résout le nom de la société via ``parametres.company_identity``
    (``CompanyProfile``) puis délègue à ``core.selectors.resolve_email_signature``
    qui applique le ``BrandedTemplate`` de la société s'il existe, sinon
    « L'équipe {nom} ». Plus jamais « TAQINOR » codé en dur : le fondateur ne
    voit son nom que parce que SON profil le porte. Ne casse jamais l'envoi."""
    nom = ''
    try:
        from apps.parametres.selectors import company_identity
        nom = (company_identity(company).get('nom') or '').strip()
    except Exception:  # noqa: BLE001 — un email ne casse jamais sur ce point (D-ENF22-BLE001)
        logger.warning("email_service._signature : erreur ignorée (mode dégradé)", exc_info=True)
        nom = ''
    try:
        from core.selectors import resolve_email_signature
        return resolve_email_signature(company, nom, **context)
    except Exception:  # noqa: BLE001 — repli ultime, jamais d'échec d'envoi (D-ENF22-BLE001)
        logger.warning("email_service._signature : erreur ignorée (mode dégradé)", exc_info=True)
        return f"L'équipe {nom}" if nom else "L'équipe"


def _send(to_email, sujet, corps, attachment=None, attachment_name=None,
          company=None):
    """Envoie via le backend Django configuré. Retourne (ok, erreur).

    AMSG28 — backend console / dummy (``EMAIL_BACKENDS_SANS_ENVOI``) : rien ne
    part, donc ``(False, EMAIL_NON_OPERATIONNEL)`` — jamais un faux « envoyé ».
    Toute exception réelle est capturée et renvoyée comme erreur, jamais
    propagée à l'appelant.

    QX36 — pose un ``Reply-To`` vers la boîte entrante (si configurée) pour
    qu'une réponse client atterrisse sur le fil du devis (voir
    ``ventes.inbound_email``).

    VX76 — le corps texte existant reste le corps MIME principal (repli
    ``text/plain`` inchangé) ; une alternative ``text/html`` brandée
    (wrapper logo/en-tête navy/pied) est ajoutée quand le rendu réussit —
    additif, jamais cassant."""
    from core.email_backends import backend_reel  # AMSG61 — sous l'enveloppe : le backend réel
    if backend_reel() in EMAIL_BACKENDS_SANS_ENVOI:
        logger.warning('Envoi email refusé vers %s : %s', to_email, EMAIL_NON_OPERATIONNEL)
        return False, EMAIL_NON_OPERATIONNEL
    try:
        connection = get_connection(fail_silently=False)
        reply_to = _reply_to_address()
        msg = EmailMultiAlternatives(
            subject=sujet, body=corps, from_email=_from_email(),
            to=[to_email], connection=connection,
            reply_to=[reply_to] if reply_to else None)
        html = _branded_html(company, sujet, corps)
        if html:
            msg.attach_alternative(html, 'text/html')
        if attachment and attachment_name:
            msg.attach(attachment_name, attachment, 'application/pdf')
        msg.send(fail_silently=False)
        return True, ''
    except Exception as exc:  # pragma: no cover - dépend du backend réel
        logger.warning('Envoi email échoué vers %s : %s', to_email, exc)
        return False, str(exc)


def envoyer_essai(company, adresse, sujet, corps):
    """Essai d'un texte d'e-mail, à l'adresse de la personne connectée : même
    envoi (``_send``) et même habillage que pour un client, sans client, sans
    document et sans ``EmailLog``. Retourne (ok, erreur)."""
    return _send(adresse, sujet, corps, company=company)


def _document_pdf(document):
    """Récupère les octets du PDF stocké d'un document (best-effort).

    Renvoie (bytes, nom_fichier) ou (None, None). Jamais d'exception remontée :
    un PDF indisponible n'empêche pas l'envoi du corps de l'email.

    QX9 — pour un devis signé, PRÉFÈRE la clé du PDF SIGNÉ persistée sur le
    ``DevisSignature`` (``signed_pdf_key``) : c'est l'exemplaire promis
    « ci-joint votre exemplaire signé ». À défaut, on retombe sur
    ``document.fichier_pdf``. La branche « aucune pièce jointe » est désormais
    journalisée (elle était silencieuse — un email promettant un PDF partait
    sans PDF sans trace)."""
    key = getattr(document, 'fichier_pdf', None)
    # QX9 — préfère l'exemplaire signé s'il existe (devis accepté).
    signed_key = None
    try:
        sig = getattr(document, 'signature', None)
        if sig is not None:
            signed_key = getattr(sig, 'signed_pdf_key', None) or None
    except Exception:  # noqa: BLE001 — pas de signature liée → ignore (D-ENF22-BLE001)
        logger.warning("email_service._document_pdf : erreur ignorée (mode dégradé)", exc_info=True)
        signed_key = None
    chosen = signed_key or key
    ref = getattr(document, 'reference', 'document')
    # PVFRESH — le repli ``fichier_pdf`` livrait les octets du DERNIER rendu,
    # même si les lignes avaient bougé depuis : le client recevait en pièce
    # jointe un devis que sa propre page /proposition contredisait. On passe
    # donc par la clé GARANTIE à jour (empreinte des données comparée à celle du
    # fichier stocké ; re-rendu seulement si ça a bougé).
    #
    # L'exemplaire SIGNÉ (``signed_pdf_key``) est délibérément EXCLU de ce
    # rafraîchissement : c'est le document que le client a signé, un instantané
    # juridique (loi 43-20) — le re-rendre le falsifierait. Les factures gardent
    # aussi leur chemin propre (règle #4 : seul le PDF de DEVIS a changé de
    # moteur).
    # AFAC42 — une FACTURE passe, elle aussi, par sa clé GARANTIE à jour
    # (``cle_facture_pdf_a_jour`` : empreinte comparée, re-rendu si les
    # données — dont les paiements, donc le « Reste à payer » — ont bougé, et
    # rendu initial si la facture n'a jamais été rendue). Sans ça, la pièce
    # jointe imprimait le reste d'un rendu antérieur, ou manquait tout court
    # alors que le corps promet « ci-joint ». Règle #4 : moteur LÉGATAIRE de
    # la facture, jamais le moteur devis. Échec → (None, None) : l'appelant
    # facture refuse alors l'envoi (``_pdf_facture_indisponible``).
    from apps.ventes.models import Facture
    if isinstance(document, Facture):
        try:
            from .utils.pdf import cle_facture_pdf_a_jour, download_pdf
            cle = cle_facture_pdf_a_jour(document)
            data = download_pdf(cle) if cle else None
        except Exception as exc:  # noqa: BLE001 — l'appelant refuse l'envoi (D-ENF22-BLE001)
            logger.warning(
                'AFAC42: PDF facture indisponible pour %s (%s) — envoi refusé',
                ref, exc)
            return None, None
        if not data:
            return None, None
        return data, f'{ref}.pdf'
    if not signed_key and key:
        try:
            from apps.ventes.models import Devis
            if isinstance(document, Devis):
                from .quote_engine import cle_pdf_a_jour
                chosen = cle_pdf_a_jour(document)
        except Exception as exc:  # noqa: BLE001 — best-effort, jamais bloquant (D-ENF22-BLE001)
            logger.warning(
                'PVFRESH: rafraîchissement du PDF impossible pour %s (%s) — '
                'pièce jointe servie depuis le fichier stocké', ref, exc)
    if not chosen:
        logger.warning(
            'QX9: aucun PDF disponible en pièce jointe pour %s '
            '(ni signed_pdf_key ni fichier_pdf) — email envoyé sans exemplaire',
            ref)
        return None, None
    try:
        from .utils.pdf import download_pdf
        data = download_pdf(chosen)
        return data, f'{ref}.pdf'
    except Exception as exc:
        logger.warning('PDF indisponible pour pièce jointe (%s) : %s', ref, exc)
        return None, None


PDF_FACTURE_INDISPONIBLE = (
    "PDF indisponible : la facture promise « ci-joint » n'a pas pu être "
    'produite — aucun e-mail envoyé.')


PDF_RECU_INDISPONIBLE = (
    "PDF indisponible : la quittance promise « ci-joint » n'a pas pu être "
    'produite — aucun e-mail envoyé.')
PDF_RELEVE_INDISPONIBLE = (
    "PDF indisponible : le relevé promis « ci-joint » n'a pas pu être "
    'produit — aucun e-mail envoyé.')


def _refuser_sans_pdf_facture(log, motif=None):
    """AFAC42 — un e-mail de FACTURE qui promet le PDF « ci-joint » ne part
    jamais sans lui : on consigne l'échec (EmailLog ``echec``, aucun message
    envoyé) et on rend le log à l'appelant (400 / ``ok: false``). AMSG42 —
    ``motif`` nomme le document (quittance, relevé)."""
    log.statut = EmailLog.Statut.ECHEC
    log.erreur = motif or PDF_FACTURE_INDISPONIBLE
    log.piece_jointe = ''
    log.save()
    return log


def _chatter_note(devis, body, user):
    """Ajoute une note au chatter du devis (réutilise DevisActivity)."""
    try:
        from .models import DevisActivity
        DevisActivity.objects.create(
            company=devis.company, devis=devis, user=user,
            kind=DevisActivity.Kind.NOTE, body=body)
    except Exception:  # pragma: no cover - le log email reste la source de vérité
        logger.warning("email_service._chatter_note : erreur ignorée (mode dégradé)", exc_info=True)


def _lien_client(document, request=None, apercu=False):
    """D-PP-47 — lien public du document, le même que le message WhatsApp ;
    ``''`` quand aucun lien ne peut être fait. ``apercu`` n'écrit rien."""
    from .models import Devis, ShareLink
    from .utils.client_links import url_proposition
    from .utils.whatsapp import public_document_url
    try:
        est_devis = isinstance(document, Devis)
        if apercu:
            lien = ShareLink.objects.filter(
                facture=document, expires_at__gt=timezone.now()
            ).order_by('-expires_at').first()
            if lien is None:
                url = public_document_url(request, '')
                return ('(lien vers la facture, créé à l\'envoi)'
                        if url.startswith('http') else '')
        elif est_devis:
            lien = ShareLink.for_devis(document)
        elif public_document_url(request, '').startswith('http'):
            lien = ShareLink.for_facture(document)
        else:
            return ''
        if not lien.is_valid:
            return ''
        url = (url_proposition(document, lien.token) if est_devis
               else public_document_url(request, lien.token))
        return url if url.startswith('http') else ''
    except Exception as exc:  # noqa: BLE001 — pas de lien, texte standard (D-ENF22-BLE001)
        logger.warning('D-PP-47: lien client impossible (%s)', exc)
        return ''


def _modele_email_personnalise(company, cle, client, reference,
                               lien=None, champs=('sujet', 'corps'),
                               **contexte):
    """APAR59 — sujet/corps du modèle d'e-mail ``cle`` que la SOCIÉTÉ a
    personnalisé (``parametres.EmailTemplate``), rendus avec ses placeholders.

    Renvoie un dict qui ne porte QUE les champs réellement personnalisés (non
    vides) : sans ligne, ou champ laissé vide, la clé est absente et
    l'appelant garde son texte codé actuel (repli octet pour octet — jamais le
    défaut générique « au lien suivant : {lien} » de la table). ``lien`` est
    une fonction, appelée seulement si un des ``champs`` contient ``{lien}``
    (D-PP-47) ; sans lien possible, ce champ garde le texte codé. Best-effort :
    jamais d'exception (un e-mail ne casse pas sur un modèle illisible)."""
    if company is None:
        return {}
    try:
        from apps.parametres.i18n_resolver import resolve_langue_sortie
        from apps.parametres.models_email import EmailTemplate
        ligne = EmailTemplate.objects.filter(company=company, cle=cle).first()
        if ligne is None:
            return {}
        langue = resolve_langue_sortie(client=client, company=company)  # ASOC83
        textes = EmailTemplate.get_template(company, cle, langue)
        personnalise = {champ for champ in champs
                        if (getattr(ligne, champ, '') or '').strip()}
        avec_lien = {c for c in personnalise if '{lien}' in textes[c]}
        url = lien() if lien is not None and avec_lien else ''
        if not url:  # jamais « {lien} » brut ni un lien vide
            personnalise -= avec_lien
        if not personnalise:
            return {}
        nom_client = civilite = ''
        if client is not None:
            nom_client = (
                f"{client.nom} {getattr(client, 'prenom', '') or ''}".strip())
            civilite = getattr(client, 'civilite', '') or ''
        contexte['lien'] = url
        rendu = EmailTemplate.render(
            company, cle, langue, civilite=civilite, nom=nom_client,
            reference=reference, **contexte)
        return {champ: rendu[champ] for champ in personnalise if rendu[champ]}
    except Exception as exc:  # noqa: BLE001 — repli sur le texte codé (D-ENF22-BLE001)
        logger.warning('APAR59: modèle e-mail %s illisible (%s)', cle, exc)
        return {}


def send_document_email(document, *, to_email=None, sujet=None, corps=None,
                        user=None, attach_pdf=True, log_activity=True,
                        request=None):
    """Envoie un document (Devis ou Facture) au client par email et consigne
    l'envoi sur le fil (EmailLog + chatter du devis le cas échéant).

    Backend console / dummy : rien ne part, l'email est journalisé « échec »
    (AMSG28, motif ``EMAIL_NON_OPERATIONNEL``).
    Templates FR par défaut. Renvoie l'EmailLog créé.
    """
    from .exemple_devis import refuser_exemple
    from .models import Devis, Facture
    refuser_exemple(document)  # PEM23
    client = getattr(document, 'client', None)
    dest = (to_email or (getattr(client, 'email', '') or '')).strip()
    reference = getattr(document, 'reference', '') or ''
    est_facture = isinstance(document, Facture)
    type_doc = 'facture' if est_facture else 'devis'

    # APAR59 — le modèle éditable de la société (Paramètres › E-mails, clé
    # ``facture`` / ``devis``) prime quand elle l'a personnalisé ; sinon le
    # texte codé ci-dessous reste octet pour octet. Sujet/corps explicites de
    # l'appelant priment toujours.
    if not sujet or not corps:
        modele = _modele_email_personnalise(
            getattr(document, 'company', None), type_doc, client, reference,
            lien=lambda: _lien_client(document, request),
            champs=tuple(c for c, impose in (('sujet', sujet), ('corps', corps))
                         if not impose))
        sujet = sujet or modele.get('sujet')
        corps = corps or modele.get('corps')
    if not sujet:
        sujet = (f'Votre facture {reference}' if est_facture
                 else f'Votre devis {reference}')
    if not corps:
        nom_client = ''
        if client is not None:
            nom_client = f"{client.nom} {getattr(client, 'prenom', '') or ''}".strip()
        salut = f'Bonjour {nom_client},' if nom_client else 'Bonjour,'
        signature = _signature(
            getattr(document, 'company', None), reference=reference)
        corps = (
            f"{salut}\n\n"
            f"Veuillez trouver ci-joint votre {type_doc} "
            f"{reference}.\n\n"
            f"Nous restons à votre disposition pour toute question.\n\n"
            f"Cordialement,\n{signature}"
        )

    attachment = attachment_name = None
    if attach_pdf:
        attachment, attachment_name = _document_pdf(document)

    log = EmailLog(
        company=getattr(document, 'company', None),
        direction=EmailLog.Direction.SORTANT,
        client=client,
        devis=document if isinstance(document, Devis) else None,
        facture=document if est_facture else None,
        to_email=dest, from_email=_from_email(),
        sujet=sujet[:300], corps=corps,
        reference=reference[:80],
        piece_jointe=(attachment_name or '')[:255],
        created_by=user if getattr(user, 'is_authenticated', False) else None,
    )

    if not dest:
        # Pas de destinataire : on ne tente rien, on consigne l'échec.
        log.statut = EmailLog.Statut.ECHEC
        log.erreur = 'Aucune adresse email destinataire.'
        log.save()
        return log

    if attach_pdf and est_facture and not attachment:
        return _refuser_sans_pdf_facture(log)

    ok, err = _send(
        dest, sujet, corps, attachment, attachment_name,
        company=getattr(document, 'company', None))
    log.statut = EmailLog.Statut.ENVOYE if ok else EmailLog.Statut.ECHEC
    log.erreur = err
    log.save()

    if log_activity and isinstance(document, Devis):
        etat = 'envoyé' if ok else 'échec d\'envoi'
        _chatter_note(
            document, f"Email du devis {reference} — {etat} (à {dest}).", user)
    return log


_SALUT_OUVERTURE = re.compile(
    r'^\s*(?:Bonjour|Bonsoir|Madame, Monsieur)[^,\n.!?]*,\s*(\S?)',
    re.IGNORECASE)


def composer_relance_email(facture, *, niveau_nom='', message='',
                           request=None, apercu=False):
    """Objet + corps RENDUS d'un email de relance — aucun envoi ; avec
    ``apercu=True``, aucune écriture (sinon le lien client est créé au besoin).
    Partagée par l'envoi (``send_relance_email``) et
    l'aperçu de la fenêtre « Relancer » (``factures/{id}/relance-apercu/``) :
    l'aperçu montre donc EXACTEMENT ce qui part. Renvoie ``(sujet, corps)``.
    """
    client = getattr(facture, 'client', None)
    reference = getattr(facture, 'reference', '') or ''
    # APAR59 — modèle éditable « relance » de la société (Paramètres ›
    # E-mails) quand elle l'a personnalisé ; un niveau nommé / un message
    # saisi (AUD129 : la note prime) restent plus spécifiques et priment.
    modele = _modele_email_personnalise(
        getattr(facture, 'company', None), 'relance', client, reference,
        lien=lambda: _lien_client(facture, request, apercu),
        champs=tuple(c for c, sert in (
            ('sujet', not niveau_nom),
            ('corps', not (message or '').strip())) if sert))
    sujet = modele.get('sujet') or f'Rappel de paiement — facture {reference}'
    if niveau_nom:
        sujet = f'{niveau_nom} — facture {reference}'
    if modele.get('corps') and not (message or '').strip():
        return sujet, modele['corps']

    nom_client = ''
    if client is not None:
        nom_client = f"{client.nom} {getattr(client, 'prenom', '') or ''}".strip()
    salut = f'Bonjour {nom_client},' if nom_client else 'Bonjour,'
    # AUD130 — le message configuré porte des placeholders (`{reference}`…) que
    # PERSONNE ne formatait : `message.strip()` les expédiait tels quels. Le
    # rendu passe par l'unique fonction partagée avec la lettre PDF.
    from .recouvrement import NIVEAUX_RELANCE_DEFAUT, rendre_message_relance
    # AARG25 — le salut est posé ici : celui du message rendu n'est pas répété.
    # AARG24 (rejeu AARG50) — sans message (niveau au texte vide, relance sans
    # note) : le texte du premier niveau par défaut, qui dit ce qui est dû.
    corps_msg = _SALUT_OUVERTURE.sub(
        lambda m: m.group(1).upper(),
        rendre_message_relance(message, facture) or '', count=1) or (
        rendre_message_relance(NIVEAUX_RELANCE_DEFAUT[0][3], facture))
    signature = _signature(
        getattr(facture, 'company', None), reference=reference)
    corps = (
        f"{salut}\n\n{corps_msg}\n\n"
        f"Cordialement,\n{signature}"
    )
    return sujet, corps


def send_relance_email(facture, *, niveau_nom='', message='', user=None,
                       attach_pdf=False, request=None):
    """Envoie un email de relance pour une facture impayée et le consigne.

    Le corps reprend le message du niveau de relance configuré quand il est
    fourni. NO-OP réseau sans clé (backend console). Renvoie l'EmailLog créé.
    Objet et corps viennent de ``composer_relance_email`` (aperçu == envoi).
    """
    client = getattr(facture, 'client', None)
    dest = (getattr(client, 'email', '') or '').strip()
    reference = getattr(facture, 'reference', '') or ''
    sujet, corps = composer_relance_email(
        facture, niveau_nom=niveau_nom, message=message, request=request)

    attachment = attachment_name = None
    if attach_pdf:
        attachment, attachment_name = _document_pdf(facture)

    log = EmailLog(
        company=getattr(facture, 'company', None),
        direction=EmailLog.Direction.SORTANT,
        client=client, facture=facture,
        to_email=dest, from_email=_from_email(),
        sujet=sujet[:300], corps=corps, reference=reference[:80],
        piece_jointe=(attachment_name or '')[:255],
        created_by=user if getattr(user, 'is_authenticated', False) else None,
    )

    if not dest:
        log.statut = EmailLog.Statut.ECHEC
        log.erreur = 'Aucune adresse email destinataire.'
        log.save()
        return log

    if attach_pdf and not attachment:
        return _refuser_sans_pdf_facture(log)

    ok, err = _send(
        dest, sujet, corps, attachment, attachment_name,
        company=getattr(facture, 'company', None))
    log.statut = EmailLog.Statut.ENVOYE if ok else EmailLog.Statut.ECHEC
    log.erreur = err
    log.save()
    return log


def send_pre_echeance_email(facture, *, user=None):
    """XFAC7 — envoie le rappel de courtoisie PRÉ-échéance (J-N avant
    ``date_echeance``, jamais après) et le consigne. Utilise le modèle
    ``EmailTemplate`` (clé ``pre_echeance``), NO-OP réseau sans clé d'envoi
    configurée (backend console) — même patron que ``send_relance_email``.
    Inclut le lien de paiement FG53 quand disponible. Renvoie l'EmailLog créé.
    """
    from apps.parametres.models_email import EmailTemplate

    client = getattr(facture, 'client', None)
    dest = (getattr(client, 'email', '') or '').strip()
    reference = getattr(facture, 'reference', '') or ''
    nom_client = ''
    civilite = ''
    if client is not None:
        nom_client = f"{client.nom} {getattr(client, 'prenom', '') or ''}".strip()

    lien = ''
    try:
        from .services import create_payment_link
        from .payments.providers import get_provider
        link = create_payment_link(facture=facture)
        session = get_provider(link.provider).create_session(link)
        lien = session.get('pay_url') or ''
    except Exception:  # pragma: no cover — lien de paiement best-effort
        logger.warning("email_service.send_pre_echeance_email : erreur ignorée (mode dégradé)", exc_info=True)
        lien = ''

    from apps.parametres.i18n_resolver import resolve_langue_sortie
    company = getattr(facture, 'company', None)
    rendered = EmailTemplate.render(
        company, 'pre_echeance',
        resolve_langue_sortie(client=client, company=company),
        civilite=civilite, nom=nom_client, reference=reference, lien=lien)
    sujet = rendered['sujet'] or f'Rappel amical — échéance {reference}'
    signature = _signature(
        getattr(facture, 'company', None), reference=reference)
    corps = rendered['corps'] or (
        f"Bonjour {nom_client},\n\nVotre facture {reference} arrive "
        f"prochainement à échéance.\n\nCordialement,\n{signature}")

    log = EmailLog(
        company=getattr(facture, 'company', None),
        direction=EmailLog.Direction.SORTANT,
        client=client, facture=facture,
        to_email=dest, from_email=_from_email(),
        sujet=sujet[:300], corps=corps, reference=reference[:80],
        created_by=user if getattr(user, 'is_authenticated', False) else None,
    )

    if not dest:
        log.statut = EmailLog.Statut.ECHEC
        log.erreur = 'Aucune adresse email destinataire.'
        log.save()
        return log

    ok, err = _send(dest, sujet, corps, company=getattr(facture, 'company', None))
    log.statut = EmailLog.Statut.ENVOYE if ok else EmailLog.Statut.ECHEC
    log.erreur = err
    log.save()
    return log


def send_recu_email(paiement, *, user=None, to_email=None):
    """XFAC9 — envoi OPTIONNEL de la quittance PDF au client, à
    l'enregistrement du paiement. NO-OP réseau sans clé d'envoi configurée
    (backend console) — même patron que ``send_document_email``. Consigne
    ``EmailLog``. Renvoie l'EmailLog créé, ou None si aucun destinataire."""
    from core.affichage_chantier import montant_dh

    from .utils.pdf import generate_recu_pdf

    client = paiement.facture.client if paiement.facture_id else paiement.client
    dest = (to_email or (getattr(client, 'email', '') or '')).strip()
    reference = (paiement.facture.reference if paiement.facture_id
                 else f'avance-{paiement.id}')
    nom_client = ''
    if client is not None:
        from apps.installations.nom_client import nom_affiche_client
        nom_client = nom_affiche_client(getattr(client, 'prenom', ''), client.nom)
    salut = f'Bonjour {nom_client},' if nom_client else 'Bonjour,'
    sujet = f'Quittance de paiement — {reference}'
    signature = _signature(
        getattr(paiement, 'company', None), reference=reference)
    corps = (
        f"{salut}\n\nVeuillez trouver ci-joint votre quittance pour le "
        f"règlement de {montant_dh(paiement.montant)}.\n\n"
        f"Cordialement,\n{signature}"
    )

    log = EmailLog(
        company=getattr(paiement, 'company', None),
        direction=EmailLog.Direction.SORTANT,
        client=client, facture=paiement.facture,
        to_email=dest, from_email=_from_email(),
        sujet=sujet[:300], corps=corps, reference=reference[:80],
        created_by=user if getattr(user, 'is_authenticated', False) else None,
    )

    if not dest:
        log.statut = EmailLog.Statut.ECHEC
        log.erreur = 'Aucune adresse email destinataire.'
        log.save()
        return log

    try:
        pdf_bytes = generate_recu_pdf(paiement)
    except Exception as exc:  # pragma: no cover — rendu best-effort
        logger.warning('Quittance PDF indisponible pour envoi : %s', exc)
        pdf_bytes = None
    if not pdf_bytes:  # AMSG42 — « ci-joint » sans pièce : rien ne part
        return _refuser_sans_pdf_facture(log, PDF_RECU_INDISPONIBLE)

    ok, err = _send(
        dest, sujet, corps, pdf_bytes, f'Quittance_{reference}.pdf',
        company=getattr(paiement, 'company', None))
    log.statut = EmailLog.Statut.ENVOYE if ok else EmailLog.Statut.ECHEC
    log.erreur = err
    log.save()
    return log


def send_releve_email(client, releve_data, *, user=None):
    """XFAC25 — envoi (programmé, mensuel) du relevé de compte PDF au client.

    Même patron NO-OP que ``send_recu_email`` (sans clé d'envoi configurée,
    « envoyé » via le backend console). Rendu à la volée depuis
    ``releve_data`` (voir ``recouvrement._releve_data``), jamais stocké.
    Consigne un ``EmailLog`` (client seul — pas de facture unique). Renvoie
    l'EmailLog créé, ou ``None`` si le client n'a pas d'email (rien n'est
    tenté ni consigné dans ce cas — l'appelant filtre déjà sur ce critère)."""
    from .utils.pdf import generate_releve_pdf

    dest = (getattr(client, 'email', '') or '').strip()
    if not dest:
        return None

    nom_client = f"{client.nom} {getattr(client, 'prenom', '') or ''}".strip()
    sujet = f'Relevé de compte — {nom_client}'
    signature = _signature(getattr(client, 'company', None))
    corps = (
        f"Bonjour {nom_client},\n\nVeuillez trouver ci-joint votre relevé "
        f"de compte mensuel.\n\nCordialement,\n{signature}"
    )

    log = EmailLog(
        company=getattr(client, 'company', None),
        direction=EmailLog.Direction.SORTANT,
        client=client, to_email=dest, from_email=_from_email(),
        sujet=sujet[:300], corps=corps,
        created_by=user if getattr(user, 'is_authenticated', False) else None,
    )

    try:
        pdf_bytes = generate_releve_pdf(client, releve_data)
    except Exception as exc:  # pragma: no cover — rendu best-effort
        logger.warning('Relevé PDF indisponible pour envoi : %s', exc)
        pdf_bytes = None
    if not pdf_bytes:  # AMSG42 — « ci-joint » sans pièce : rien ne part
        return _refuser_sans_pdf_facture(log, PDF_RELEVE_INDISPONIBLE)

    ok, err = _send(
        dest, sujet, corps, pdf_bytes, f'Releve_{client.nom}.pdf',
        company=getattr(client, 'company', None))
    log.statut = EmailLog.Statut.ENVOYE if ok else EmailLog.Statut.ECHEC
    log.erreur = err
    log.save()
    return log
