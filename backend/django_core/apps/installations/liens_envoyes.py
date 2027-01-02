"""PT-44, PT-45 — les liens de suivi remis aux clients : ouverts ou non, lus ou non,
à refaire. Lus par l'écran « Liens envoyés » du portail. Un lien fermé n'y figure
que si son client en demande un nouveau."""
import hashlib
import logging
from collections import defaultdict

from django.contrib.contenttypes.models import ContentType
from django.db import transaction
from django.db.models import Q
from django.utils import timezone

from .models import Installation, InstallationActivity, Intervention, OuvertureLienSuivi

logger = logging.getLogger(__name__)

#: Question V — marque, dans le fil du chantier, la coupure du lien de CETTE intervention :
#: ``…:<intervention>:<empreinte du lien coupé>``. Le lien lui-même n'y est jamais écrit.
MARQUE_COUPURE = 'lien_suivi_coupe:'


def _empreinte(jeton):
    return hashlib.sha256(jeton.encode()).hexdigest()[:32]


def intervention_du_lien_coupe(jeton):
    """L'intervention dont ``jeton`` était le lien quand le bureau l'a coupé, tant qu'elle n'en a pas
    de neuf : le client qui le rouvre peut en demander un. ``None`` sinon."""
    coupure = InstallationActivity.objects.filter(
        field__startswith=MARQUE_COUPURE, field__endswith=f':{_empreinte(jeton)}').first()
    return coupure and Intervention.objects.select_related('installation').filter(
        pk=coupure.field.split(':')[1], company=coupure.company_id, lien_client_token__isnull=True).first()


def noter_ouverture(intervention):
    """La page vient d'être servie. Jamais une condition : le client la lit même si
    la note échoue."""
    maintenant = timezone.now()
    jeton = intervention.lien_client_token
    try:
        with transaction.atomic():
            if not OuvertureLienSuivi.objects.filter(token=jeton).update(derniere=maintenant):
                OuvertureLienSuivi.objects.get_or_create(token=jeton, defaults={
                    'company_id': intervention.company_id, 'intervention': intervention,
                    'premiere': maintenant, 'derniere': maintenant})
    except Exception:  # noqa: BLE001 — la page du client passe avant la note
        logger.warning('Ouverture du lien non notée (intervention %s)', intervention.pk, exc_info=True)


def _demandes_ouvertes(company):
    from apps.records.models import Activity

    from .demande_lien import RESUME_TACHE
    return Activity.objects.filter(
        company=company, done=False, summary=RESUME_TACHE,
        content_type=ContentType.objects.get_for_model(Installation))


def _demandes(company):
    """``{chantier: jour}`` des demandes de nouveau lien pas encore closes."""
    return {pk: timezone.localtime(le).date()
            for pk, le in _demandes_ouvertes(company).values_list('object_id', 'created_at')}


def _lire_jours_de_pose(company, interventions):
    jours = defaultdict(list)
    for chantier, jour in Intervention.objects.filter(
            company=company, type_intervention=Intervention.Type.POSE, annulee=False,
            date_prevue__isnull=False, installation__in={i.installation_id for i in interventions},
    ).values_list('installation_id', 'date_prevue'):
        jours[chantier].append(jour)
    for interv in interventions:
        interv.installation.jours_de_pose_lus = jours[interv.installation_id]


def _coupures(company, **filtre):
    """``{intervention: {id, par, le}}`` : la dernière coupure de chaque lien, lue dans le fil du chantier."""
    return {int(a.field.split(':')[1]): {
        'id': a.pk, 'le': a.created_at,
        'par': (a.user.get_full_name() or a.user.username) if a.user else None,
    } for a in InstallationActivity.objects.filter(
        company=company, field__startswith=MARQUE_COUPURE, **filtre).select_related('user').order_by('pk')}


def liens_de_suivi(company, clients):
    """Les liens de suivi des ``clients`` (queryset) : ceux qui s'ouvrent, les fermés dont le
    client demande un nouveau, et les coupés, avec qui et quand. Nombre de requêtes constant."""
    from .nom_client import nom_affiche_client
    coupures = _coupures(company, installation__client__in=clients)
    interventions = list(Intervention.objects.filter(
        Q(lien_client_token__isnull=False) | Q(pk__in=coupures),
        company=company, installation__client__in=clients,
    ).select_related('installation__client').order_by('-pk'))
    demandes = _demandes(company)
    _lire_jours_de_pose(company, interventions)
    ouvertures = {o.token: o for o in OuvertureLienSuivi.objects.filter(company=company)}
    lignes, demandes_dites = [], set()
    # La demande du client se dit sur un lien qui existe encore, à défaut sur le lien coupé.
    vivants = {i.installation_id for i in interventions if i.lien_client_token}
    for interv in interventions:
        chantier = interv.installation
        vit = not (interv.annulee or chantier.annule or interv.lien_client_expire)
        ouvert = vit and bool(interv.lien_client_token)
        coupe = coupures.get(interv.pk) if not interv.lien_client_token else None
        demande = None
        if chantier.pk not in demandes_dites and (interv.lien_client_token or chantier.pk not in vivants):
            demande = demandes.get(chantier.pk)
        if not ouvert and demande is None and not (coupe and vit):
            continue
        if demande is not None:
            demandes_dites.add(chantier.pk)
        vu = ouvertures.get(interv.lien_client_token)
        lignes.append({
            'type': 'suivi', 'id': interv.pk, 'client': chantier.client_id,
            'client_nom': nom_affiche_client(chantier.client.prenom, chantier.client.nom),
            'chantier': chantier.pk, 'objet': chantier.reference, 'lieu': chantier.site_ville or None,
            'ouvert': ouvert, 'annule': bool(chantier.annule or interv.annulee), 'expire_le': None,
            'premiere_ouverture': vu and vu.premiere, 'derniere_ouverture': vu and vu.derniere,
            'demande_le': demande, 'coupe': coupe,
        })
    return lignes


def couper(company, clients, intervention_id, user):
    """Le bureau coupe un lien de suivi : l'ancien ne s'ouvre jamais plus, le suivant
    sera neuf. Rend l'intervention, ou ``None`` si rien n'est à couper."""
    from .activity import log_note
    with transaction.atomic():
        interv = (Intervention.objects.select_for_update(of=('self',)).select_related('installation')
                  .filter(company=company, pk=intervention_id, lien_client_token__isnull=False,
                          installation__client__in=clients).first())
        if interv is None:
            return None
        empreinte, interv.lien_client_token = _empreinte(interv.lien_client_token), None
        interv.save(update_fields=['lien_client_token'])
        log_note(interv.installation, user, "Lien de suivi du client coupé : l'ancien lien ne s'ouvre plus.",
                 cite=f'{MARQUE_COUPURE}{interv.pk}:{empreinte}')
    return interv


def coupure_a_lire(interv, numero=None):
    """Question V — ``ConflitEtat`` si le lien de l'intervention est coupé et que ``numero`` n'est pas
    celui de la dernière coupure : la personne n'a pas lu qui l'a coupé, ni quand."""
    from core.conflit_etat import ConflitEtat
    if interv.lien_client_token:
        return
    coupe = _coupures(interv.company, installation=interv.installation_id).get(interv.pk)
    if coupe and coupe['id'] != numero:
        raise ConflitEtat(
            f"Ce lien a été coupé par {coupe['par'] or 'une personne de l’équipe'} le "
            f"{timezone.localtime(coupe['le']):%d/%m/%Y à %H:%M}. Relisez la liste, puis confirmez.")


def a_remettre(company, clients, intervention_id, user, request=None, remis=False, coupure=None):
    """BUR-3 — l'adresse du lien de suivi et son message prêt, pour qui tient cet écran
    (la route de l'intervention demande un droit de chantier que le Commercial
    responsable n'a pas). Un lien fermé en rend un neuf. ``None`` : introuvable.
    ``ConflitEtat`` : annulé, ou client opposé au contact. ``remis`` : la personne le copie ou
    part l'envoyer, la demande du client n'attend plus personne (comme « Votre dossier »).
    Question V — un lien coupé n'en rend un neuf qu'à qui a lu qui l'a coupé et quand :
    ``coupure`` est le numéro de la coupure lue, la dernière."""
    from apps.portail.selectors import message_arabe_du_suivi
    from core.conflit_etat import ConflitEtat

    from . import field_services
    from .whatsapp_client import DETAILS_REFUS, _bonjour, _lien_ou_motif, refuser_envoi
    with transaction.atomic():
        # Verrou : deux envois, ou un envoi et une coupure, au même instant se suivent.
        interv = (Intervention.objects.select_for_update(of=('self',)).select_related(
            'installation__client', 'installation__lead').filter(
            company=company, pk=intervention_id, installation__client__in=clients).first())
        if interv is None:
            return None
        chantier = interv.installation
        if interv.annulee or chantier.annule:
            raise ConflitEtat('Ce chantier est annulé : aucun lien de suivi à envoyer.')
        refus = refuser_envoi(chantier, user, 'Lien de suivi')
        if not refus:
            coupure_a_lire(interv, coupure)
            interv.ensure_lien_client_token()
    # Après la transaction : la note du refus, écrite sur le chantier, reste.
    if refus:
        raise ConflitEtat(DETAILS_REFUS[refus])
    url = field_services.url_page_client(f'/intervention/{interv.lien_client_token}', request)
    message = message_arabe_du_suivi(chantier, url) or (
        f'{_bonjour(chantier)} voici votre page de suivi pour votre installation solaire : {url}')
    wa_url, motif = _lien_ou_motif(chantier, message)
    if remis:
        _demandes_ouvertes(company).filter(object_id=chantier.pk).update(
            done=True, done_at=timezone.now(), done_by=user)
    return {'url': url, 'message': message, 'wa_url': wa_url, 'motif': motif}
