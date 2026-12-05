"""NTMOB1 — handlers de rejeu enregistrés au démarrage (`apps.py: ready()`).

Chaque handler passe EXCLUSIVEMENT par le `selectors.py` (lecture) et le
`services.py` (écriture) de l'app visée : `apps.offlinesync` n'importe jamais
les `models`/`views` d'une autre app. Les imports sont fonction-locaux — le
registre se charge au `ready()`, avant que les autres apps aient forcément fini
de se peupler.

Le jeu de départ couvre le CRM (critère d'acceptation NTMOB1 : une note posée
hors-ligne sur un lead s'applique UNE SEULE FOIS à la reconnexion, même si le
flush est rejoué deux fois). Les autres modules s'ajoutent par un simple
``registry.register(...)`` — c'est le point d'extension, aucun code du moteur
n'est à toucher.

NOTE — la capture terrain (`installations`) garde son point de synchro
historique `/installations/sync/` (mêmes clés d'idempotence, même contrat de
réponse) : NTMOB1 généralise l'ENTRÉE serveur pour les autres modules, il ne
rebranche pas un flux terrain déjà éprouvé.
"""
from .registry import OfflineOpError, register


def _lead_ou_none(company, payload):
    """Le lead visé, BORNÉ SOCIÉTÉ, ou ``None`` — lecture pure.

    NTMOB2 l'enregistre comme RESOLVEUR de cible : le moteur s'en sert pour
    comparer la version serveur du lead à celle que le terminal avait lue. Il
    n'écrit rien et ne lève rien (une cible inconnue reste l'affaire du
    handler, qui a le bon message)."""
    from apps.crm import selectors as crm_selectors

    return crm_selectors.get_company_lead(company, payload.get('lead'))


def _lead(company, payload, user=None):
    """Résout un lead BORNÉ SOCIÉTÉ via le selector du CRM (jamais ses models).
    Un id d'une autre société est donc indiscernable d'un id inconnu.

    AANA41 — avec ``user``, le lead doit aussi être dans la PORTÉE de
    visibilité de l'utilisateur (même règle que ``LeadViewSet`` :
    ``scope_queryset(..., ['owner'])``) : la file hors-ligne n'est pas un
    contournement de permission. Un lead hors portée est indiscernable d'un
    lead inconnu. ACVI5 — sans ``crm_modifier``, même refus."""
    from authentication.scoping import scope_queryset
    from core.permissions import _user_has_or_legacy

    lead = _lead_ou_none(company, payload)
    if lead is not None and user is not None:
        visible = scope_queryset(
            type(lead).objects.filter(pk=lead.pk), user, ['owner'])
        if not visible.exists() or not _user_has_or_legacy(user, 'crm_modifier'):
            lead = None
    if lead is None:
        raise OfflineOpError('Lead inconnu.')
    return lead


def h_lead_noter(company, user, payload):
    """`crm.lead.noter` — note manuelle (chatter) posée hors-ligne."""
    from apps.crm import services as crm_services

    body = (payload.get('body') or '').strip()
    if not body:
        raise OfflineOpError('Note vide.')
    lead = _lead(company, payload, user)
    activite = crm_services.ajouter_note_lead(
        company=company, lead_id=lead.id, user=user, body=body)
    return {'lead': lead.id, 'activite': activite.id}


def h_lead_tag(company, user, payload):
    """`crm.lead.tag` — pose un tag (idempotent, last-write-wins)."""
    from apps.crm import services as crm_services

    tag = (payload.get('tag') or '').strip()
    if not tag:
        raise OfflineOpError('Tag vide.')
    lead = _lead(company, payload, user)
    crm_services.poser_tag_lead(lead, user, tag)
    return {'lead': lead.id, 'tags': lead.tags}


# NTMOB2 — le resolveur ARME la garde de version pour ces deux ops : si le
# terminal transmet la version du lead qu'il avait lue (`base_version`) et que
# le lead a bougé depuis, l'op part en `conflit` au lieu d'écraser. Sans cette
# clé dans le payload, rien ne change (garde opt-in, par op).
register('crm.lead.noter', 'crm', h_lead_noter, resolveur=_lead_ou_none)
register('crm.lead.tag', 'crm', h_lead_tag, resolveur=_lead_ou_none)


# ── VTA10 — VISITES TERRAIN ─────────────────────────────────────────────────
#
# Le terrain saisit ses mesures dans une cave sans réseau : l'écran file l'op
# `visite.mesures` (`frontend/src/features/visites/visitesOffline.js`) et c'est
# ce handler qui la rejoue à la reconnexion. Il ne connaît AUCUN modèle de
# `apps.visites` : tout passe par son `services.py`, qui refait lui-même les
# trois gardes de la route en ligne (société, portée « mes visites », gel d'une
# visite validée) — une file hors-ligne ne doit jamais être un raccourci de
# permission.
#
# Idempotent par construction : la saisie POSE des valeurs (last-write-wins),
# donc un rejeu du même lot laisse exactement le même état.

def h_visite_mesures(company, user, payload):
    """`visite.mesures` — mesures d'une catégorie saisies hors-ligne."""
    from apps.visites import services as visites_services

    categorie = (payload.get('categorie') or '').strip()
    if not categorie:
        raise OfflineOpError('Catégorie de mesures manquante.')
    resultat, motif = visites_services.appliquer_mesures_hors_ligne(
        company, user, payload.get('visite'), categorie,
        payload.get('valeurs'))
    if motif:
        raise OfflineOpError(motif)
    return resultat


def _visite_ou_none(company, payload):
    """La version de la visite visée, BORNÉE SOCIÉTÉ, ou ``None`` — lecture pure.

    AANA40 — résolveur NTMOB2 de ``visite.mesures`` : le moteur compare son
    ``updated_at`` à ``base_updated_at`` (la version lue par le terminal) et
    met l'op en ``conflit`` au lieu d'écraser une mesure corrigée au bureau
    entre-temps. Passe par le selector de ``apps.visites`` (jamais ses
    modèles) ; sans ``base_updated_at`` dans le payload, aucune garde."""
    from apps.visites import selectors as visites_selectors

    return visites_selectors.get_company_visite_version(
        company, payload.get('visite'))


register('visite.mesures', 'visites', h_visite_mesures,
         resolveur=_visite_ou_none)


# ── AVIS32 (K12) — FIN DE VISITE HORS LIGNE ─────────────────────────────────
#
# L'écran file aussi la fin de visite (AVIS20, `visitesOffline.js`) : jalons
# (`demarrer_route` / `arriver`, GPS facultatif), qualification, texte
# « Retour terrain » et « Terminer ». Chaque op rejoue LE service de l'action
# en ligne (`apps.visites.services.appliquer_geste_hors_ligne`), qui refait ses
# gardes : société + portée, `visites_modifier`, gel, assigné seul pour les
# jalons et la qualification. Idempotence : le moteur sur `client_op_id`, et
# des gestes qui POSENT (jalon jamais repoussé, Terminer déjà fait = rien).

#: op_type → geste du service (les clés DOIVENT rester celles de
#: `frontend/src/features/visites/visitesOffline.js::VISITE_OPS`).
_GESTES_VISITE = {
    'visite.qualification': 'qualification',
    'visite.retour_terrain': 'retour_terrain',
    'visite.terminer': 'terminer',
}
_JALONS_VISITE = ('demarrer_route', 'arriver')


def h_visite_fin(op_type):
    """Fabrique le handler d'une op de fin de visite (`op_type` fixé)."""
    def handler(company, user, payload):
        from apps.visites import services as visites_services

        if op_type == 'visite.jalon':
            geste = str(payload.get('jalon') or '').strip()
            if geste not in _JALONS_VISITE:
                raise OfflineOpError(f'Jalon inconnu : {geste or "(vide)"}.')
        else:
            geste = _GESTES_VISITE[op_type]
        resultat, motif = visites_services.appliquer_geste_hors_ligne(
            company, user, payload.get('visite'), geste, payload)
        if motif:
            raise OfflineOpError(motif)
        return resultat
    handler.__name__ = 'h_' + op_type.replace('.', '_')
    return handler


for _op_type in ('visite.jalon', *_GESTES_VISITE):
    register(_op_type, 'visites', h_visite_fin(_op_type))
