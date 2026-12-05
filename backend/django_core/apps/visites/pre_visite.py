"""AVIS150 — pré-visite à distance (campagne L5 Visites).

Pratique d'Arka 360, Tesla, SunPower et SiteCapture : AVANT le passage du
technicien, le client reçoit un lien (WhatsApp, un toucher — D-VIS-3) et
photographie lui-même son compteur, son tableau électrique et son toit, puis
répond à quatre questions courtes.

Règles tenues ici, toutes côté SERVEUR :

* **un jeton = une visite** : le lien public ne mène qu'à la visite qui l'a
  émis ; toute écriture prend la société et le lead DE LA VISITE DU LIEN,
  jamais une valeur lue de la requête ;
* **expirant et révocable** : 14 jours, révocable par le commercial ; un lien
  révoqué, expiré, ou dont la visite n'est plus ouverte (terminée, validée,
  annulée) répond 404 comme un jeton inconnu ;
* **fichiers contrôlés** : images seulement (PNG, JPEG, WebP, octets magiques
  vérifiés AVANT tout stockage), 10 Mo au plus (``records.storage``), plafond
  de photos par demande et par lien ;
* **provenance « client »** : la photo arrive dans l'emplacement de la
  checklist qui lui correspond quand la visite en a un, sinon dans un
  emplacement propre à la pré-visite ; elle est visible au technicien et en
  revue, mais ne remplit JAMAIS un emplacement (``selectors._visite_etat_slot``
  ne compte que les photos du terrain) et n'entre ni dans l'assemblage du toit,
  ni dans le relevé du calepinage, ni dans le compte rendu.
"""
import logging

from django.db import transaction
from django.utils import timezone

logger = logging.getLogger(__name__)

#: Les trois demandes photo de la pré-visite. ``slots`` : les emplacements de
#: la checklist où la photo du client se range, le premier présent dans le
#: gabarit de LA visite ; aucun ⇒ ``client_<code>`` (montré par le panneau de
#: pré-visite, jamais compté).
DEMANDES = (
    {
        'code': 'compteur',
        'libelle': 'Votre compteur électrique',
        'libelle_darija': 'الكونتور ديال الضو',
        'aide': 'De face : les chiffres et la plaque bien lisibles.',
        'slots': ('comptage_plaque',),
    },
    {
        'code': 'tableau',
        'libelle': 'Votre tableau électrique',
        'libelle_darija': 'الطابلو ديال الضو',
        'aide': ('Ouvrez le capot seulement si vous pouvez le faire sans '
                 'risque ; les disjoncteurs visibles.'),
        'slots': ('tableau_ouvert', 'tgbt_ouvert'),
    },
    {
        'code': 'toiture',
        'libelle': 'Votre toit',
        'libelle_darija': 'السطح',
        'aide': ("Une vue d'ensemble, depuis le toit ou depuis la rue. Ne "
                 'montez pas sur un toit dangereux.'),
        'slots': ('toiture_vue_generale',),
    },
)
CODES_DEMANDES = tuple(d['code'] for d in DEMANDES)

#: Les quatre questions. ``choix`` = liste fermée ; ``nombre`` = montant en
#: dirhams (borne large, aucune valeur « arrondie » à la place du client).
QUESTIONS = (
    {
        'code': 'type_toit',
        'libelle': 'Quel est votre type de toit ?',
        'libelle_darija': 'شنو هو النوع ديال السطح ديالكم؟',
        'type': 'choix',
        'choix': [
            {'code': 'terrasse', 'libelle': 'Terrasse (toit plat en béton)'},
            {'code': 'tuiles', 'libelle': 'Tuiles'},
            {'code': 'tole', 'libelle': 'Tôle ou bac acier'},
            {'code': 'ne_sait_pas', 'libelle': 'Autre / je ne sais pas'},
        ],
    },
    {
        'code': 'alimentation',
        'libelle': 'Votre compteur est-il monophasé ou triphasé ?',
        'libelle_darija': 'واش الكونتور مونوفازي ولا تريفازي؟',
        'type': 'choix',
        'choix': [
            {'code': 'mono', 'libelle': 'Monophasé'},
            {'code': 'tri', 'libelle': 'Triphasé'},
            {'code': 'ne_sait_pas', 'libelle': 'Je ne sais pas'},
        ],
    },
    {
        'code': 'facture_mensuelle_dh',
        'libelle': "Combien payez-vous d'électricité par mois, en moyenne (DH) ?",
        'libelle_darija': 'شحال كتخلصو ديال الضو فالشهر تقريبا (درهم)؟',
        'type': 'nombre',
    },
    {
        'code': 'acces_toit',
        'libelle': 'Comment accède-t-on au toit ?',
        'libelle_darija': 'كيفاش كنطلعو للسطح؟',
        'type': 'choix',
        'choix': [
            {'code': 'escalier', 'libelle': 'Par un escalier'},
            {'code': 'echelle', 'libelle': 'Avec une échelle'},
            {'code': 'difficile', 'libelle': 'Accès difficile'},
            {'code': 'ne_sait_pas', 'libelle': 'Je ne sais pas'},
        ],
    },
)
_QUESTIONS_PAR_CODE = {q['code']: q for q in QUESTIONS}

#: Plafonds de dépôt (en plus des 10 Mo par fichier de ``records.storage``).
MAX_PHOTOS_PAR_DEMANDE = 6
MAX_PHOTOS_PAR_LIEN = 18
FACTURE_MAX_DH = 1_000_000
TEXTE_MAX = 500

#: Types acceptés, reconnus par leurs OCTETS (jamais par le nom ni l'en-tête
#: ``Content-Type`` envoyé par le navigateur).
MIMES_PHOTO = ('image/png', 'image/jpeg', 'image/webp')

#: Statuts où le client peut encore déposer : avant et pendant la visite.
STATUTS_OUVERTS = ('brouillon', 'en_cours', 'a_refaire')

TEXTE_WHATSAPP = {
    'fr': ('Bonjour {civilite} {prenom}, pour préparer votre visite technique, '
           'pouvez-vous nous envoyer quelques photos (compteur, tableau '
           'électrique, toit) et répondre à 4 questions ? Cela prend 3 '
           'minutes, depuis votre téléphone :\n{lien}\nMerci ! — {conseiller}'),
    'darija': ('السلام عليكم {civilite} {prenom}، باش نوجدو الزيارة التقنية '
               'ديالكم، واش تقدرو تصيفطو لينا شي تصاور (الكونتور، الطابلو '
               'ديال الضو، السطح) وتجاوبو على 4 ديال الأسئلة؟ كتاخد 3 دقايق '
               'من التيليفون ديالكم:\n{lien}\nشكرا! — {conseiller}'),
}
LANGUES = ('fr', 'darija')


def _type_image(entete):
    """Le type d'image reconnu par les octets magiques, ou ``None``."""
    if entete.startswith(b'\x89PNG\r\n\x1a\n'):
        return 'image/png'
    if entete.startswith(b'\xff\xd8\xff'):
        return 'image/jpeg'
    if entete[:4] == b'RIFF' and entete[8:12] == b'WEBP':
        return 'image/webp'
    return None


def slot_pour(visite, code_demande):
    """L'emplacement où ranger la photo ``code_demande`` de CETTE visite."""
    from . import selectors, visite_checklist as checklist

    demande = next(d for d in DEMANDES if d['code'] == code_demande)
    codes = checklist.codes_slots(
        visite.gabarit or 'toiture', **selectors.contexte_checklist(visite))
    for code in demande['slots']:
        if code in codes:
            return code
    return f'client_{code_demande}'


def demande_de_slot(slot_code):
    """Le code de demande d'une photo client rangée dans ``slot_code``."""
    for demande in DEMANDES:
        if slot_code == f'client_{demande["code"]}' or slot_code in demande['slots']:
            return demande['code']
    return None


# ── Côté ERP (utilisateur connecté, société bornée par le viewset) ──────────

def lien_actif(visite):
    """Le lien valide de la visite (le plus récent), ou ``None``."""
    now = timezone.now()
    return (visite.pre_visite_liens
            .filter(revoque_le__isnull=True, expires_at__gt=now)
            .order_by('-id').first())


def creer_lien(visite, user, *, regenerer=False):
    """Le lien de pré-visite de ``visite`` : l'actif est rendu tel quel (un
    seul lien vivant par visite) ; ``regenerer`` révoque l'ancien et en émet
    un neuf. La société est CELLE DE LA VISITE."""
    from .models import PreVisiteLien

    with transaction.atomic():
        # Verrou sur la visite : deux POST simultanés = un seul lien vivant.
        type(visite).objects.select_for_update().filter(pk=visite.pk).first()
        actif = lien_actif(visite)
        if actif is not None and not regenerer:
            return actif
        revoquer(visite)
        return PreVisiteLien.objects.create(
            company_id=visite.company_id, visite=visite, cree_par=user)


def revoquer(visite):
    """Révoque tout lien encore vivant de ``visite`` ; rend leur nombre."""
    return (visite.pre_visite_liens.filter(revoque_le__isnull=True)
            .update(revoque_le=timezone.now()))


def chemin_public(lien):
    return f'/pre-visite/{lien.token}'


def messages_whatsapp(lien, user, url, *, masquer_numero=False):
    """Le message FR + darija avec ses liens wa.me (D-VIS-3) : rien n'est
    envoyé, le commercial ouvre WhatsApp d'un toucher."""
    from apps.crm.services import rendre_message_visite_texte

    visite = lien.visite
    rendu = rendre_message_visite_texte(
        visite.lead, TEXTE_WHATSAPP, user=user,
        masquer_numero=masquer_numero, date_visite=visite.date_prevue,
        valeurs={'lien': url})
    return {
        'corps_fr': rendu['corps_fr'], 'corps_darija': rendu['corps_darija'],
        'wa_url_fr': rendu['wa_url_fr'], 'wa_url_darija': rendu['wa_url_darija'],
    }


def journaliser_ouverture(visite, user, langue):
    """Le message de pré-visite a été OUVERT dans WhatsApp : une note au
    chatter du lead (par ``crm.services``), rien n'est marqué fait."""
    from apps.crm.services import ajouter_note_lead

    langue_txt = 'darija' if langue == 'darija' else 'français'
    return ajouter_note_lead(
        company=visite.company, lead_id=visite.lead_id, user=user,
        body=(f'WhatsApp ouvert — demande de photos de pré-visite en '
              f'{langue_txt} : message préparé, rien n’est marqué fait.'))


def _photos_client(visite):
    return list(visite.medias.filter(provenance='client')
                .select_related('attachment').order_by('id'))


def etat_bureau(visite, lien, url=None):
    """L'état servi à l'écran visite (contrat ``visite_pre_visite.json``)."""
    from .selectors import _visite_url_photo

    photos = _photos_client(visite)
    if lien is None:
        lien_rendu = None
    else:
        lien_rendu = {
            'url': url, 'expires_at': lien.expires_at.isoformat(),
            'ouvert_le': lien.ouvert_le and lien.ouvert_le.isoformat(),
            'reponses_le': lien.reponses_le and lien.reponses_le.isoformat(),
        }
    reponses = _reponses_affichees(visite)
    return {
        'lien': lien_rendu,
        'photos': [{
            'id': m.id, 'demande': demande_de_slot(m.slot_code),
            'slot_code': m.slot_code, 'url': _visite_url_photo(visite.id, m.id),
            'recue_le': m.created_at.isoformat(),
        } for m in photos],
        'reponses': reponses,
    }


def _reponses_affichees(visite):
    """Les réponses du DERNIER lien qui en porte, en libellés lisibles."""
    dernier = (visite.pre_visite_liens.exclude(reponses_le__isnull=True)
               .order_by('-reponses_le').first())
    if dernier is None or not isinstance(dernier.reponses, dict):
        return []
    rendu = []
    for question in QUESTIONS:
        valeur = dernier.reponses.get(question['code'])
        if valeur in (None, ''):
            continue
        if question['type'] == 'choix':
            libelle = next((c['libelle'] for c in question['choix']
                            if c['code'] == valeur), str(valeur))
        else:
            libelle = f'{valeur:g} DH' if isinstance(valeur, (int, float)) else str(valeur)
        rendu.append({'code': question['code'], 'question': question['libelle'],
                      'reponse': libelle})
    return rendu


# ── Côté public (jeton seul, aucune session) ────────────────────────────────

def lien_public(token):
    """Le lien VIVANT de ``token`` dont la visite est encore ouverte, sinon
    ``None`` (inconnu, révoqué, expiré, visite close : indiscernables)."""
    from .models import PreVisiteLien

    if not isinstance(token, str) or not (20 <= len(token) <= 64):
        return None
    lien = (PreVisiteLien.objects.select_related('visite', 'visite__lead', 'company')
            .filter(token=token).first())
    if lien is None or not lien.is_valid:
        return None
    visite = lien.visite
    if visite.company_id != lien.company_id or visite.statut not in STATUTS_OUVERTS:
        return None
    return lien


def marquer_ouvert(lien):
    if lien.ouvert_le is None:
        type(lien).objects.filter(pk=lien.pk, ouvert_le__isnull=True).update(
            ouvert_le=timezone.now())


def payload_public(lien):
    """Ce que voit le client : le PRÉNOM seul, le nom de la société émettrice,
    la date prévue, les demandes (avec le nombre de photos déjà reçues) et les
    questions. Aucune adresse, aucun téléphone, aucun prix, aucun identifiant
    interne (ni id de visite, ni id de lead)."""
    visite = lien.visite
    recues = {}
    for media in _photos_client(visite):
        code = demande_de_slot(media.slot_code)
        if code:
            recues[code] = recues.get(code, 0) + 1
    reponses = lien.reponses if isinstance(lien.reponses, dict) else {}
    return {
        'societe': _nom_societe(lien.company),
        'prenom': (visite.lead.prenom or '').strip(),
        'date_prevue': visite.date_prevue.isoformat() if visite.date_prevue else None,
        'expires_at': lien.expires_at.isoformat(),
        'demandes': [{
            'code': d['code'], 'libelle': d['libelle'],
            'libelle_darija': d['libelle_darija'], 'aide': d['aide'],
            'recues': recues.get(d['code'], 0),
            'max': MAX_PHOTOS_PAR_DEMANDE,
        } for d in DEMANDES],
        'questions': [{k: v for k, v in q.items()} for q in QUESTIONS],
        'reponses': {q['code']: reponses.get(q['code']) for q in QUESTIONS},
        'reponses_envoyees': lien.reponses_le is not None,
    }


def _nom_societe(company):
    """Le nom AFFICHÉ de la société émettrice (profil, sinon ``Company``)."""
    nom = ''
    try:
        from apps.parametres.selectors import company_identity

        nom = (company_identity(company).get('nom') or '').strip()
    except Exception:  # noqa: BLE001 — un profil illisible ne bloque jamais
        logger.warning('pré-visite : profil société %s illisible', company.pk,
                       exc_info=True)
        nom = ''
    return nom or (company.nom or '').strip()


def deposer_photo(lien, code_demande, fichier):
    """Range la photo du client. Rend ``(None, None)`` ou ``(champ, message)``."""
    from django.contrib.contenttypes.models import ContentType

    from apps.records.models import Attachment
    from apps.records.storage import delete_attachment, store_attachment

    from .models import VisiteMedia

    if code_demande not in CODES_DEMANDES:
        return 'demande', 'Demande inconnue : ' + ', '.join(CODES_DEMANDES) + '.'
    if fichier is None:
        return 'fichier', 'Aucune photo reçue.'
    entete = fichier.read(12)
    fichier.seek(0)
    if _type_image(entete) is None:
        return 'fichier', 'Envoyez une photo (JPEG, PNG ou WebP).'
    visite = lien.visite
    with transaction.atomic():
        # Verrou sur la visite : deux dépôts simultanés ne dépassent pas le plafond.
        type(visite).objects.select_for_update().filter(pk=visite.pk).first()
        photos = _photos_client(visite)
        if len(photos) >= MAX_PHOTOS_PAR_LIEN:
            return 'fichier', 'Nombre maximal de photos atteint. Merci !'
        if sum(1 for m in photos
               if demande_de_slot(m.slot_code) == code_demande) >= MAX_PHOTOS_PAR_DEMANDE:
            return 'fichier', ('Vous avez déjà envoyé assez de photos pour '
                               'cette demande. Merci !')
        meta, message = store_attachment(fichier, company=lien.company)
        if message:
            return 'fichier', message
        if meta['mime'] not in MIMES_PHOTO:  # défense en profondeur
            delete_attachment(meta['file_key'])
            return 'fichier', 'Envoyez une photo (JPEG, PNG ou WebP).'
        try:
            content_type = ContentType.objects.get(
                app_label='crm', model='lead')
            attachment = Attachment.objects.create(
                company_id=visite.company_id, content_type=content_type,
                object_id=visite.lead_id, uploaded_by=None, **meta)
            VisiteMedia.objects.create(
                company_id=visite.company_id, visite=visite,
                attachment=attachment,
                slot_code=slot_pour(visite, code_demande),
                commentaire='Photo envoyée par le client (pré-visite).',
                provenance=VisiteMedia.PROVENANCE_CLIENT)
        except Exception:
            # Aucun objet orphelin dans le stockage si l'écriture échoue.
            delete_attachment(meta['file_key'])
            raise
    return None, None


def _valeur_question(question, brute):
    """``(valeur, message)`` — la valeur normalisée ou le refus nommé."""
    if brute in (None, ''):
        return None, None
    if question['type'] == 'choix':
        codes = [c['code'] for c in question['choix']]
        if brute not in codes:
            return None, 'Réponse inconnue : ' + ', '.join(codes) + '.'
        return brute, None
    texte = str(brute).strip().replace(' ', '').replace(',', '.')
    if len(texte) > 20:
        return None, 'Indiquez un montant en dirhams.'
    try:
        nombre = float(texte)
    except ValueError:
        return None, 'Indiquez un montant en dirhams.'
    if nombre != nombre or nombre < 0 or nombre > FACTURE_MAX_DH:
        return None, 'Indiquez un montant en dirhams.'
    return (int(nombre) if nombre.is_integer() else nombre), None


def enregistrer_reponses(lien, corps):
    """Enregistre les réponses (fusion : une réponse non envoyée garde sa
    valeur). Rend ``None`` ou ``{champ: message}``."""
    if not isinstance(corps, dict):
        return {'reponses': 'Le corps doit être un objet.'}
    reponses = corps.get('reponses')
    if not isinstance(reponses, dict):
        return {'reponses': 'Le champ « reponses » doit être un objet.'}
    inconnues = [cle for cle in reponses if cle not in _QUESTIONS_PAR_CODE]
    if inconnues:
        return {str(inconnues[0])[:40]: 'Question inconnue.'}
    propres = {}
    for code, brute in reponses.items():
        if isinstance(brute, str) and len(brute) > TEXTE_MAX:
            return {code: 'Réponse trop longue.'}
        if not isinstance(brute, (str, int, float, type(None))) or isinstance(brute, bool):
            return {code: 'Réponse invalide.'}
        valeur, message = _valeur_question(_QUESTIONS_PAR_CODE[code], brute)
        if message:
            return {code: message}
        propres[code] = valeur
    with transaction.atomic():
        frais = type(lien).objects.select_for_update().get(pk=lien.pk)
        # Lu SOUS le verrou : deux premières réponses simultanées = une note.
        premiere = frais.reponses_le is None
        actuelles = frais.reponses if isinstance(frais.reponses, dict) else {}
        actuelles.update(propres)
        frais.reponses = actuelles
        frais.reponses_le = timezone.now()
        frais.save(update_fields=['reponses', 'reponses_le', 'updated_at'])
    lien.reponses, lien.reponses_le = frais.reponses, frais.reponses_le
    if premiere:
        _noter_reponses(lien)
    return None


def _noter_reponses(lien):
    """Une note au chatter du lead quand le client répond (best-effort)."""
    import logging

    from apps.crm.services import ajouter_note_lead

    try:
        ajouter_note_lead(
            company=lien.company, lead_id=lien.visite.lead_id, user=None,
            body=('Pré-visite : le client a répondu aux questions et peut '
                  'avoir envoyé des photos — voir la visite technique.'))
    except Exception:  # noqa: BLE001 — la note ne bloque jamais le client
        logging.getLogger(__name__).warning(
            'pre_visite : note de chatter non posée', exc_info=True)
