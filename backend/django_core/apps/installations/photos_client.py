"""ACHT1903 (D-CHL5-4) — trois photos pour le client : le technicien choisit,
le bureau relit, puis elles paraissent sur la page de suivi. Contrat :
``contract_samples/intervention_photos_client.json``.

RÈGLES
* Au plus ``PhotoClient.MAX_PAR_INTERVENTION`` photos par intervention
  (choisies + acceptées). Le technicien REMPLACE son choix en attente ; une
  photo déjà relue garde son état, il ne la redemande ni ne la retire.
* Seule une photo ACCEPTÉE est servie au client, par un jeton propre à la
  photo (jamais l'identifiant de la pièce jointe, jamais un nom de fichier).
* AUCUN envoi automatique vers l'extérieur : rien n'est notifié ici.
"""
import secrets

from django.core import signing
from django.db import transaction
from django.utils import timezone

from . import field_services
from .models import Intervention, PhotoClient
from .nom_client import nom_personne
from .pieces_retirees import sans_pieces_retirees

MAX = PhotoClient.MAX_PAR_INTERVENTION
MESSAGE_MAX = f'Au plus {MAX} photos pour le client.'
MESSAGE_MAX_ACCEPTEES = (
    f'Déjà {MAX} photos acceptées pour cette intervention : retirez-en une avant '
    "d'en accepter une autre.")
MESSAGE_PHOTO_ETRANGERE = "Cette photo n'est pas une photo de cette intervention."
MESSAGE_ANNULEE = 'Intervention annulée : aucune photo à choisir.'
TEXTE_NOUVELLE = 'Photo de votre chantier'
URL_PUBLIQUE = '/api/django/public/installations/photo-client/{token}/'
SEL_APERCU = 'installations.photo-client.apercu'
DUREE_APERCU_SECONDES = 600


class ChoixRefuse(Exception):
    """Choix du technicien refusé (409) : ``str()`` = le message à afficher."""


_url = field_services.url_photo


def _en_place():
    """Les photos proposées dont la pièce n'est pas à la corbeille : retirée de
    l'intervention, une photo n'est plus montrée au client ni comptée."""
    return sans_pieces_retirees(PhotoClient.objects, champ='attachment_id')


def garder_le_maximum(attachment_id):
    """La pièce revient de la corbeille. Si d'autres photos ont pris les
    ``MAX`` places, elle ne reparaît pas au client : le bureau la ré-accepte."""
    for ligne in PhotoClient.objects.filter(attachment_id=attachment_id).exclude(
            etat=PhotoClient.Etat.RETIREE):
        autres = _en_place().filter(intervention_id=ligne.intervention_id).exclude(
            etat=PhotoClient.Etat.RETIREE).exclude(attachment_id=attachment_id)
        if autres.count() >= MAX:
            ligne.etat = PhotoClient.Etat.RETIREE
            ligne.save(update_fields=['etat', 'updated_at'])


def _images(intervention):
    return field_services.intervention_photos(intervention).filter(mime__startswith='image/')


def photos_de_l_intervention(intervention, peut_choisir=False):
    """Forme (1) du contrat : toutes les images de l'intervention, de la plus
    récente à la plus ancienne, avec l'état de leur proposition."""
    etats = dict(PhotoClient.objects
                 .filter(intervention=intervention, company_id=intervention.company_id)
                 .values_list('attachment_id', 'etat'))
    return {
        'intervention': intervention.pk, 'max': MAX, 'peut_choisir': bool(peut_choisir),
        'photos': [{'id': att.pk, 'url': _url(intervention.pk, att.pk),
                    'creneau': field_services._slot_of_attachment(att),
                    'etat': etats.get(att.pk)}
                   for att in _images(intervention)],
    }


def choisir(intervention, ids, user):
    """Le technicien remplace son choix EN ATTENTE par ``ids`` (0 à MAX photos
    de cette intervention). ``ChoixRefuse`` sinon ; idempotent."""
    if intervention.annulee:
        raise ChoixRefuse(MESSAGE_ANNULEE)
    voulues = set(ids)
    with transaction.atomic():
        # Verrou de l'intervention : deux choix croisés ne dépassent pas MAX.
        Intervention.objects.select_for_update().get(pk=intervention.pk)
        if voulues - set(_images(intervention).filter(pk__in=voulues)
                         .values_list('pk', flat=True)):
            raise ChoixRefuse(MESSAGE_PHOTO_ETRANGERE)
        lignes = {p.attachment_id: p for p in
                  _en_place().filter(intervention=intervention)}
        relues = {a for a, p in lignes.items() if p.etat != PhotoClient.Etat.CHOISIE}
        acceptees = sum(1 for p in lignes.values() if p.etat == PhotoClient.Etat.ACCEPTEE)
        en_attente = voulues - relues  # une photo relue n'est pas redemandée
        if len(en_attente) + acceptees > MAX:
            raise ChoixRefuse(MESSAGE_MAX)
        for att_id, ligne in lignes.items():
            if ligne.etat == PhotoClient.Etat.CHOISIE and att_id not in en_attente:
                ligne.delete()  # choix en attente abandonné par le technicien
        for att_id in en_attente - set(lignes):
            PhotoClient.objects.create(
                company_id=intervention.company_id, intervention=intervention,
                installation_id=intervention.installation_id, attachment_id=att_id,
                choisie_par=user, token=secrets.token_urlsafe(32))


def _ligne_bureau(photo):
    return {
        'id': photo.pk, 'intervention': photo.intervention_id,
        'jour': (photo.intervention.date_prevue.isoformat()
                 if photo.intervention.date_prevue else None),
        'etat': photo.etat, 'url': _url(photo.intervention_id, photo.attachment_id),
        'choisie_par': nom_personne(photo.choisie_par),
        'choisie_le': photo.created_at.isoformat(),
        'relue_par': nom_personne(photo.relue_par),
        'relue_le': photo.relue_le.isoformat() if photo.relue_le else None,
    }


def _du_chantier(installation):
    return (_en_place()
            .filter(installation=installation, company_id=installation.company_id)
            .select_related('intervention', 'choisie_par', 'relue_par'))


def photos_du_chantier(installation, peut_relire=False):
    """Forme (3) du contrat : toutes les photos proposées du chantier."""
    return {'installation': installation.pk, 'peut_relire': bool(peut_relire),
            'photos': [_ligne_bureau(p) for p in _du_chantier(installation)]}


def nombre_de_photos(installation):
    """Les photos des INTERVENTIONS du chantier (annulées comprises : elles
    existent), que le compteur « Photos » du fil ajoute à celles jointes au
    chantier. Une photo est une image (``_images``) : le son d'un mémo n'en est
    pas une. Celles choisies pour le client en font partie, donc jamais
    comptées deux fois. Une requête."""
    from django.contrib.contenttypes.models import ContentType

    from apps.records.models import Attachment
    return sans_pieces_retirees(Attachment.objects).filter(
        company_id=installation.company_id, mime__startswith='image/',
        content_type=ContentType.objects.get_for_model(Intervention),
        object_id__in=Intervention.objects.filter(
            installation=installation, company_id=installation.company_id).values('pk')).count()


def relire(installation, photo_id, accepter, user):
    """Le bureau accepte ou retire une photo proposée ; ``None`` si elle n'est
    pas de ce chantier. Idempotent ; revenir sur une décision est permis."""
    photo = _du_chantier(installation).filter(pk=photo_id).first()
    if photo is None:
        return None
    etat = PhotoClient.Etat.ACCEPTEE if accepter else PhotoClient.Etat.RETIREE
    with transaction.atomic():
        return _ecrire_relecture(photo, etat, user)


def _ecrire_relecture(photo, etat, user):
    """Écrit la décision sous le verrou de l'intervention : jamais plus de
    ``MAX`` photos acceptées (une photo retirée puis ré-acceptée compte)."""
    Intervention.objects.select_for_update().get(pk=photo.intervention_id)
    photo.refresh_from_db(fields=['etat'])
    if etat == PhotoClient.Etat.ACCEPTEE and photo.etat != etat and (
            _en_place().filter(intervention_id=photo.intervention_id,
                               etat=PhotoClient.Etat.ACCEPTEE).count() >= MAX):
        raise ChoixRefuse(MESSAGE_MAX_ACCEPTEES)
    if photo.etat != etat:
        photo.etat, photo.relue_par, photo.relue_le = etat, user, timezone.now()
        photo.save(update_fields=['etat', 'relue_par', 'relue_le', 'updated_at'])
    return _ligne_bureau(photo)


def compteurs_par_intervention(company, intervention_ids):
    """``{intervention_id: {choisies, acceptees, max}}`` en UNE requête (clé
    ``photos_client`` d'un arrêt de « Ma journée »)."""
    out = {pk: {'choisies': 0, 'acceptees': 0, 'max': MAX} for pk in intervention_ids}
    cles = {PhotoClient.Etat.CHOISIE: 'choisies', PhotoClient.Etat.ACCEPTEE: 'acceptees'}
    for iv_id, etat in (_en_place()
                        .filter(company=company, intervention_id__in=list(out))
                        .values_list('intervention_id', 'etat')):
        if etat in cles:
            out[iv_id][cles[etat]] += 1
    return out


def nouvelles_du_chantier(installation):
    """Les photos ACCEPTÉES du chantier en lignes de « Dernières nouvelles »
    (page du client) : ``date`` = jour de l'intervention, jamais un jour à
    venir (photo d'une intervention datée plus tard : le jour où elle a été
    acceptée) ; jeton de la photo."""
    from django.utils import timezone
    aujourd_hui = timezone.localdate()
    lignes = []
    photos = (_acceptees(installation)
              .order_by('intervention__date_prevue', 'id')
              .values_list('token', 'intervention__date_prevue', 'relue_le'))
    for token, jour, relue in photos:
        if jour > aujourd_hui:  # PC3-09 — aucune nouvelle datée dans le futur
            jour = min(timezone.localtime(relue).date() if relue else aujourd_hui, aujourd_hui)
        lignes.append({'type': 'photo', 'date': jour.isoformat(), 'texte': TEXTE_NOUVELLE,
                       'photo_url': URL_PUBLIQUE.format(token=token)})
    return lignes


def _acceptees(installation):
    """Les photos que la page du client montre (``nouvelles_du_chantier``)."""
    return _montrables(_du_chantier(installation))


def _montrables(photos):
    return photos.filter(
        etat=PhotoClient.Etat.ACCEPTEE, intervention__annulee=False,
        intervention__date_prevue__isnull=False)


def apercu_du_bureau(installation, suivi):
    """ACHT1963 / D-CHL5-59 — dans l'aperçu « Ce que voit le client », chaque
    photo acceptée porte une adresse signée, lisible sans compte pendant
    ``DUREE_APERCU_SECONDES`` : tant que le client n'a pas de lien servi, le
    jeton de la photo répond 404. Ce jeton permanent n'est jamais donné ici ;
    la page du client, elle, ne change pas."""
    lignes = [n for n in suivi['nouvelles'] if n['type'] == 'photo']
    if lignes:
        ids = {URL_PUBLIQUE.format(token=token): pk for token, pk in
               _acceptees(installation).values_list('token', 'pk')}
        for ligne in lignes:
            photo = ids.get(ligne['photo_url'])
            if photo:  # sinon retirée à l'instant : l'adresse publique, qui répond 404
                ligne['photo_url'] = URL_PUBLIQUE.format(token=signer_apercu(installation.company_id, photo))
    return suivi


def signer_apercu(company_id, photo_id):
    """Le passage de dix minutes vers UNE photo d'UNE société. Il tient dans le
    chemin, à la place du jeton : les journaux le masquent."""
    return signing.dumps([company_id, photo_id], salt=SEL_APERCU)


def lire_apercu(passage):
    """``(société, photo)`` d'un passage encore valable, sinon ``None``."""
    try:
        company_id, photo_id = signing.loads(passage, salt=SEL_APERCU, max_age=DUREE_APERCU_SECONDES)
    except signing.BadSignature:  # faux, ou plus de dix minutes
        return None
    return company_id, photo_id


def _photo_de_l_apercu(passage):
    """La pièce jointe d'une photo toujours ACCEPTÉE, sinon ``None``."""
    lu = lire_apercu(passage)
    if lu is None:
        return None
    photo = (_montrables(_en_place().filter(company_id=lu[0], pk=lu[1]))
             .filter(attachment__mime__startswith='image/').select_related('attachment').first())
    return photo.attachment if photo else None


def photo_de_l_intervention(intervention, attachment_id):
    """La pièce jointe ``attachment_id`` si elle est bien une pièce de CETTE
    intervention (même société), sinon ``None``."""
    return field_services.intervention_photos(intervention).filter(pk=attachment_id).first()


def photo_publique(token):
    """La pièce jointe d'une photo ACCEPTÉE servie au client par ``token``, ou
    ``None`` (jeton inconnu, photo non relue ou retirée, chantier annulé).
    Critique M2 — même garde que la liste de la page : intervention de la
    photo non annulée et datée, ET le chantier a encore un lien du client
    servi (ni coupé, ni expiré) ; sinon ``None`` (404 neutre). Le passage signé
    de l'aperçu du bureau (``signer_apercu``) n'attend pas ce lien."""
    if ':' in token:  # un passage signé ; un jeton de photo n'en contient jamais
        return _photo_de_l_apercu(token)
    photo = (_en_place()
             .select_related('attachment', 'installation', 'intervention')
             .filter(token=token, etat=PhotoClient.Etat.ACCEPTEE).first())
    if (photo is None or photo.installation.annule
            or photo.intervention.annulee or photo.intervention.date_prevue is None
            or not (photo.attachment.mime or '').startswith('image/')
            or not _lien_du_client_servi(photo.installation)):
        return None
    return photo.attachment


def _lien_du_client_servi(installation):
    """Vrai si une intervention non annulée du chantier porte un lien du
    client encore servi (jeton présent, non expiré) : la page qui montre la
    photo existe toujours."""
    from .models import Intervention
    from .public_views import chantier_ferme_au_public
    interventions = Intervention.objects.filter(
        installation=installation, company_id=installation.company_id,
        annulee=False, lien_client_token__isnull=False)
    return not chantier_ferme_au_public(installation) and any(
        not i.lien_client_expire for i in interventions)
