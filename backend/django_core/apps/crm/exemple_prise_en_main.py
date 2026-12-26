"""PEM21 — la fiche d'exemple d'un nouveau commercial.

Un lead, un client et une étape due aujourd'hui, marqués ``exemple``. Elle est
PROPOSÉE : créée à la demande de l'employé accordé, une seule à la fois, jamais
recréée d'office. Son téléphone est celui du compte de l'employé, jamais celui
d'un inconnu.

Elle reste hors de ``Lead.objects`` / ``Client.objects`` pour tout le monde. Le
temps d'UNE requête sur SA fiche, ``OuvreMonExemple`` la rouvre à ces
gestionnaires — à elle seule, et seulement après un 404 : une vraie fiche ne
coûte aucune requête de plus.
"""
from decimal import Decimal

from django.db import transaction
from django.http import Http404

from core.conflit_etat import ConflitEtat

from core.exemple_ouverture import NOM_FICHE_EXEMPLE, fermee, ouvrir

LIBELLE_ETAPE = 'Exemple : premier appel d’essai'
NUMERO_MANQUANT = (
    'Votre compte ne porte pas de numéro de téléphone : les boutons Appeler et '
    'WhatsApp de cette fiche ne peuvent pas servir. Ajoutez-le dans '
    '« Mes préférences » (menu de votre compte) : la fiche le reprend aussitôt.')
GESTE_REFUSE = (
    'Cette fiche est un exemple : ce geste ne vaut que sur une vraie fiche.')
#: Ce qui dit que c'est un exemple, à qui il est et quel numéro il porte.
CHAMPS_FIGES = ('nom', 'prenom', 'societe', 'telephone', 'whatsapp', 'email',
                'owner', 'client', 'entite')
#: Ce que « Devis auto » demande : la fiche le porte dès sa création.
FICHE_COMPLETE = {'ville': 'Casablanca', 'facture_hiver': Decimal('900'),
                  'type_installation': 'residentiel'}


class OuvreMonExemple:
    """Mixin de viewset : l'employé travaille sur SA fiche d'exemple.

    ``GESTES_EXEMPLE`` liste les seules écritures permises ; toute autre rend un
    409. Le référent lit la fiche, il n'y écrit pas."""

    GESTES_EXEMPLE = frozenset()

    def dispatch(self, request, *args, **kwargs):
        with fermee():
            return super().dispatch(request, *args, **kwargs)

    def lead_de_la_route(self):
        """L'id du lead que vise l'URL."""
        return self.kwargs.get('pk')

    def get_object(self):
        try:
            return super().get_object()
        except Http404:
            if not self.ouvrir_exemple(self.lead_de_la_route()):
                raise
            return super().get_object()

    def ouvrir_exemple(self, lead_id):
        """Ouvre l'exemple ``lead_id`` s'il est à l'utilisateur ; vrai si fait."""
        from rest_framework.permissions import SAFE_METHODS

        lecture = self.request.method in SAFE_METHODS
        lead = lead_ouvrable(self.request.user, lead_id, lecture=lecture)
        if lead is None:
            return False
        if not lecture and self.action not in self.GESTES_EXEMPLE:
            raise ConflitEtat(GESTE_REFUSE)
        ouvrir(lead)
        return True

    def avec_exemple(self, lignes, **filtres):
        """Le Suivi, précédé de la fiche d'exemple de SON employé.

        ``count`` et ``resume`` sont comptés avant : elle n'y entre jamais."""
        from .selectors import relance_etapes_periode

        user = self.request.user
        etapes, _resume = relance_etapes_periode(
            user.company, user, exemple=True, **filtres)
        return [*self.get_serializer(etapes, many=True).data, *lignes]


def lead_ouvrable(user, lead_id, *, lecture=False):
    """Le lead d'exemple ``lead_id`` si ``user`` peut l'ouvrir : le sien, ou —
    en lecture seule — celui d'un employé dont il est le référent."""
    from .models import Lead
    from .portee_selectors import leads_visibles

    try:
        lead_id = int(lead_id)
    except (TypeError, ValueError):
        return None
    if not getattr(user, 'company_id', None):
        return None
    lead = Lead.all_objects.filter(
        pk=lead_id, company_id=user.company_id, exemple=True,
        is_deleted=False).select_related('owner').first()
    if lead is None:
        return None
    if lead.owner_id == user.pk:
        return completer_exemple(leads_visibles(
            user, user.company, exemple=True).filter(pk=lead_id).first())
    accord = accord_exemple(lead.owner) if lecture else None
    return lead if accord and accord.referent_id == user.pk else None


def accord_exemple(user):
    """L'accord de prise en main en vigueur de ``user``, ou ``None``."""
    from apps.onboarding.preuves_prise_en_main import accord_de
    return accord_de(user)


def refuser_champs_figes(ancien, valeurs):
    """409 si ``valeurs`` change ce qui dit que la fiche est un exemple."""
    if not ancien.exemple:
        return
    for champ in CHAMPS_FIGES:
        if champ in valeurs and (valeurs[champ] or None) != (
                getattr(ancien, champ) or None):
            raise ConflitEtat(GESTE_REFUSE)


def refuser_piece_exemple(lead, fichier):
    """409 : aucune pièce jointe sur une fiche d'exemple."""
    if fichier and lead.exemple:
        raise ConflitEtat(GESTE_REFUSE)


# ── Créer, lire, retirer ───────────────────────────────────────────────────
def exemple_de(user):
    """La fiche d'exemple en cours de ``user`` (le lead), ou ``None``."""
    from .portee_selectors import leads_visibles
    return completer_exemple(
        leads_visibles(user, user.company, exemple=True).first())


def completer_exemple(lead):
    """Comble les trous d'une fiche d'exemple créée avant qu'elle ne naisse
    complète ; une valeur saisie reste. ``update`` : aucun signal ne part."""
    trous = {champ: valeur for champ, valeur in FICHE_COMPLETE.items()
             if lead is not None and getattr(lead, champ) in (None, '')}
    if trous:
        type(lead).all_objects.filter(pk=lead.pk, exemple=True).update(**trous)
        for champ, valeur in trous.items():
            setattr(lead, champ, valeur)
    return lead


def resume_exemple(lead):
    """Ce que l'écran lit de la fiche d'exemple ; ``None`` sans fiche."""
    if lead is None:
        return None
    etape = lead.relance_etapes.order_by('due_date', 'pk').first()
    return {
        'lead': lead.pk, 'client': lead.client_id,
        'etape': etape.pk if etape else None, 'nom': lead.nom,
        'telephone': lead.telephone or None,
        'avis': None if lead.telephone else NUMERO_MANQUANT,
    }


def numero_du_compte(user):
    """Le numéro que porte la fiche d'exemple de ``user``, ou ``None``."""
    return (getattr(user, 'phone_number', '') or '').strip() or None


def suivre_numero_du_compte(instance, created, raw=False, update_fields=None):
    """La fiche d'exemple suit le numéro de son employé, sans être reprise.

    Branché sur l'enregistrement du compte par ``receivers.py``. ``update`` :
    aucun signal de fiche ne part (voir ``creer_exemple``)."""
    from .models import Client, Lead

    if raw or created or not instance.company_id:
        return
    if update_fields is not None and 'phone_number' not in update_fields:
        return
    miens = Lead.all_objects.filter(
        exemple=True, company_id=instance.company_id, owner_id=instance.pk)
    fiches = list(miens.values_list('pk', 'client_id'))
    if not fiches:
        return
    numero = numero_du_compte(instance)
    miens.update(telephone=numero, whatsapp=numero)
    Client.all_objects.filter(
        pk__in=[c for _pk, c in fiches if c], exemple=True,
        company_id=instance.company_id).update(telephone=numero)


def creer_exemple(user):
    """``(lead, créé)`` — une seule fiche par employé, même sur deux clics.

    ``bulk_create`` : aucun signal ne part, donc ni cadence, ni notification,
    ni règle d'automatisation, ni webhook, ni événement publicitaire. Les
    colonnes de rapprochement restent vides (voir ``Lead.save``)."""
    from core.dates import aujourd_hui_local

    from apps.parametres.models_relance import Cadence

    from .models import Client, Lead, RelanceEtape

    with transaction.atomic():
        type(user).objects.select_for_update().get(pk=user.pk)
        deja = exemple_de(user)
        if deja is not None:
            return deja, False
        numero = numero_du_compte(user)
        commun = {'company': user.company, 'exemple': True, 'nom': NOM_FICHE_EXEMPLE}
        client, = Client.all_objects.bulk_create([
            Client(telephone=numero, **commun)])
        Client.all_objects.filter(pk=client.pk).update(
            code_parrainage=f'TQ-{client.pk}')
        lead, = Lead.all_objects.bulk_create([
            Lead(telephone=numero, whatsapp=numero, owner=user, client=client,
                 **FICHE_COMPLETE, **commun)])
        RelanceEtape.objects.bulk_create([RelanceEtape(
            company=user.company, lead=lead, due_date=aujourd_hui_local(),
            cadence=Cadence.GENERIQUE, ordre=1,
            canal=RelanceEtape.Canal.APPEL, libelle=LIBELLE_ETAPE,
            # Sans gabarit, le message de la touche serait vide : le geste
            # WhatsApp ne pourrait rien préparer sur l'exemple.
            template_cle='appel_ouverture')])
    return lead, True


def retirer_exemple(user):
    """Efface la fiche d'exemple de ``user`` et rien d'autre : visée par son
    marqueur, sa société ET son propriétaire, jamais par son nom."""
    from apps.onboarding.preuves_prise_en_main import relire_les_faits
    from apps.ventes.services import exemple_devis

    from .models import Client, Lead

    # K6 — les preuves des gestes faits sur elle partent avec ses lignes
    # d'historique : on les relève avant d'effacer.
    accord = accord_exemple(user)
    if accord:
        relire_les_faits(accord)
    with transaction.atomic():
        miens = Lead.all_objects.select_for_update().filter(
            exemple=True, company_id=user.company_id, owner_id=user.pk)
        fiches = list(miens.values_list('pk', 'client_id'))
        clients = [c for _pk, c in fiches if c]
        nombre = len(fiches)
        # PEM23 — d'abord ses devis d'essai : ils retiendraient le client.
        exemple_devis.retirer_devis_exemple(
            company_id=user.company_id, lead_ids=[pk for pk, _c in fiches])
        miens.delete()
        Client.all_objects.filter(
            pk__in=clients, exemple=True, company_id=user.company_id).delete()
    return nombre
