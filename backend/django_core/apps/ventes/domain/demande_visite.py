"""CADV131 (fondateur 12/12/2026, « visite d'abord, signature après ») — le
client DEMANDE sa visite technique gratuite depuis sa proposition.

Jumeau de :mod:`declin_client` : des créneaux SOUHAITÉS (un à trois, jour
ouvré des 15 prochains jours, matin ou après-midi), jamais une réservation —
aucune ``VisiteTerrain`` n'est créée, le commercial confirme la date. Avec un
lead : ``apps.crm.cadence_signaux.noter_demande_visite_client`` (note, étape
« Planifier la visite », notification ; import paresseux du module
propriétaire, jamais ses modèles). Sans lead : note sur le devis et
notification au créateur et à son supérieur. Rien n'est envoyé au client.
"""
import datetime
import logging

logger = logging.getLogger(__name__)

#: Moments FERMÉS d'un créneau (contrat ``proposal_visite.json``).
MOMENTS = ('matin', 'apres_midi')
CRENEAUX_MAX = 3
FENETRE_JOURS = 15
TEXTE_MAX = 500

MESSAGE_RECUE = 'Demande reçue — votre conseiller vous appelle pour fixer la date.'
MESSAGE_NOMBRE = 'Choisissez entre un et trois créneaux.'
MESSAGE_CRENEAU = ("Un créneau n'est pas lisible : choisissez un jour et un "
                   "moment (matin ou après-midi).")
#: S2 (revue r3) — le refus NOMME le jour refusé (``{jour}`` = JJ/MM/AAAA).
MESSAGE_JOUR = ("Le {jour} n'est pas proposé pour une visite : choisissez un "
                "autre jour parmi ceux affichés.")
#: Nombre de jours servis à la page (``visite_client.jours_proposes``).
JOURS_PROPOSES = 10
#: F1 (revue r4) — plafond des demandes ÉCRITES par lien public : au-delà,
#: la page reçoit la même réponse que ``already_sent`` et rien n'est écrit.
DEMANDES_MAX_HEURE = 3
DEMANDES_MAX_JOUR = 6
MESSAGE_DOUBLON = 'Vous avez choisi deux fois le même créneau.'
MESSAGE_TEXTE = 'Votre message doit faire 500 caractères au plus.'


class DemandeInvalide(Exception):
    """Corps refusé : ``detail`` (phrase affichée) et ``champ`` fautif."""

    def __init__(self, detail, champ, jour_refuse=None):
        super().__init__(detail)
        self.detail = detail
        self.champ = champ
        #: T2-08 — le jour refusé en ISO (``AAAA-MM-JJ``), ou ``None`` : la
        #: page le nomme dans SA langue (la phrase ``detail`` reste française).
        self.jour_refuse = jour_refuse


def lire_demande(company, creneaux, texte):
    """``(creneaux, texte)`` normalisés, ou :class:`DemandeInvalide`.

    Les jours ouvrés sont ceux du calendrier de la société
    (``notifications.calendar_utils.jours_ouvres_entre``, le même que le
    contrôle du suivi) : jamais un lundi-vendredi codé ici."""
    if texte is None:
        texte = ''
    if not isinstance(texte, str) or len(texte.strip()) > TEXTE_MAX:
        raise DemandeInvalide(MESSAGE_TEXTE, 'texte')
    if not isinstance(creneaux, list) or not 1 <= len(creneaux) <= CRENEAUX_MAX:
        raise DemandeInvalide(MESSAGE_NOMBRE, 'creneaux')
    ouvres = _jours_ouvres_de_la_fenetre(company)
    lus = []
    for creneau in creneaux:
        jour, moment = _creneau(creneau)
        if jour not in ouvres:
            raise DemandeInvalide(
                MESSAGE_JOUR.format(jour=jour.strftime('%d/%m/%Y')), 'creneaux',
                jour_refuse=jour.isoformat())
        cle = {'jour': jour.isoformat(), 'moment': moment}
        if cle in lus:
            raise DemandeInvalide(MESSAGE_DOUBLON, 'creneaux')
        lus.append(cle)
    return lus, texte.strip()


def _jours_ouvres_de_la_fenetre(company):
    """Les jours ouvrés de la société d'aujourd'hui (Casablanca) à +15 j
    inclus : LA règle de la validation et des jours servis à la page."""
    from apps.notifications.calendar_utils import jours_ouvres_entre
    from core.dates import aujourd_hui_local
    aujourdhui = aujourd_hui_local()
    return jours_ouvres_entre(
        company, aujourdhui, aujourdhui + datetime.timedelta(days=FENETRE_JOURS))


def jours_proposes(company):
    """S2 (revue r3) — les jours (ISO) que la page PEUT proposer : les
    ``JOURS_PROPOSES`` premiers jours ouvrés de la fenêtre validée, à partir de
    demain — le calendrier de la société (fériés compris), jamais un
    lundi-vendredi codé ailleurs. Servi dans ``visite_client``."""
    from core.dates import aujourd_hui_local
    aujourdhui = aujourd_hui_local()
    return [j.isoformat() for j in sorted(_jours_ouvres_de_la_fenetre(company))
            if j > aujourdhui][:JOURS_PROPOSES]


def _creneau(creneau):
    """``(date, moment)`` d'un créneau ``{jour, moment}``, sinon refus."""
    if not isinstance(creneau, dict):
        raise DemandeInvalide(MESSAGE_CRENEAU, 'creneaux')
    jour, moment = creneau.get('jour'), creneau.get('moment')
    if not isinstance(jour, str) or moment not in MOMENTS:
        raise DemandeInvalide(MESSAGE_CRENEAU, 'creneaux')
    try:
        return datetime.date.fromisoformat(jour.strip()), moment
    except ValueError:
        raise DemandeInvalide(MESSAGE_CRENEAU, 'creneaux') from None


def enregistrer_demande_visite(devis, *, creneaux, texte=''):
    """Consigne la demande et prévient l'équipe. Best-effort et journalisé :
    la demande du client ne se perd jamais dans une erreur interne. Ne lève
    jamais."""
    lead = getattr(devis, 'lead', None)
    if lead is not None:
        try:
            from apps.crm.cadence_signaux import noter_demande_visite_client
            noter_demande_visite_client(
                lead, devis_id=devis.pk, creneaux=creneaux, texte=texte,
                devis_reference=devis.reference)
        except Exception:  # noqa: BLE001 — best-effort, journalisé (D-ENF22-BLE001)
            logger.warning('CADV131 : demande de visite non notée sur le lead (%s)',
                           devis.reference, exc_info=True)
        return
    _sans_lead(devis, creneaux, texte)


def _sans_lead(devis, creneaux, texte):
    note = (f'Le client demande une visite technique depuis le devis '
            f'{devis.reference} : '
            + ', '.join(f"{c['jour']} {'matin' if c['moment'] == 'matin' else 'après-midi'}"
                        for c in creneaux))
    if texte:
        note += f' — « {texte} »'
    try:
        from apps.ventes import activity
        activity.log_devis_note(devis, None, note + '.')
    except Exception:  # noqa: BLE001 — best-effort, journalisé (D-ENF22-BLE001)
        logger.warning('CADV131 : note devis non posée (%s)', devis.reference, exc_info=True)
    try:
        from apps.crm.services import user_and_superior_recipients
        from apps.notifications.services import notify_many
        destinataires = user_and_superior_recipients(
            getattr(devis, 'created_by', None), devis.company)
        if destinataires:
            notify_many(destinataires, 'client_contact_request',
                        f'Le client demande une visite — {devis.reference}',
                        body=note + '.', link=f'/ventes/devis?devis={devis.pk}',
                        company=devis.company)
    except Exception:  # noqa: BLE001 — best-effort, journalisé (D-ENF22-BLE001)
        logger.warning('CADV131 : notification de visite non partie (%s)',
                       devis.reference, exc_info=True)
