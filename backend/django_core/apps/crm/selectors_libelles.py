"""COP-G4 — libellés des objets CRM nommés dans l'aperçu d'une proposition
(lead, touche de suivi, client), pour ``GET /api/django/agent/libelles/``.

Lecture seule, bornée à la SOCIÉTÉ et à la PORTÉE de l'utilisateur (mêmes
sélecteurs que les écrans : ``leads_visibles``, ``scope_client_queryset``). Un
objet inconnu, d'une autre société ou hors portée est simplement ABSENT du
résultat — jamais une erreur, jamais un indice de son existence. Aucun
téléphone, aucune adresse e-mail : un nom, une ville, un libellé de touche.

Point d'entrée cross-app : l'app ``agent`` importe CE module de sélecteurs (la
façade ``selectors.py`` a une empreinte AST figée par le golden de scission).
"""
from core.formats_fr import formater_date


def _nom_complet(prenom, nom):
    return ' '.join(p for p in ((prenom or '').strip(), (nom or '').strip()) if p)


def _libelle_lead(lead):
    """« Aziz Benali — Casablanca » (la ville seulement si elle est connue)."""
    nom = _nom_complet(lead.prenom, lead.nom)
    ville = (lead.ville or '').strip()
    return f'{nom} — {ville}' if nom and ville else (nom or ville)


def _libelle_touche(etape):
    """« Aziz Benali — Relance J+1 (WhatsApp, prévue le 14/11/2026) »."""
    nom = _nom_complet(etape.lead.prenom, etape.lead.nom)
    titre = (etape.libelle or '').strip() or f'Touche n° {etape.ordre}'
    detail = f'{etape.get_canal_display()}, prévue le {formater_date(etape.due_date)}'
    return f'{nom} — {titre} ({detail})' if nom else f'{titre} ({detail})'


def _libelle_client(client):
    """« Benali Aziz » (nom puis prénom, comme la liste des clients)."""
    return _nom_complet(client.nom, client.prenom)


def libelles_crm(user, *, lead=None, touche=None, client=None):
    """``{'lead': …, 'touche': …, 'client': …}`` pour les identifiants donnés
    qui existent dans la société ET la portée de ``user`` (les autres clés
    manquent). Un utilisateur sans société, ou sans le droit de LIRE le CRM
    (``crm_voir``, la garde de la fiche lead), ne voit rien."""
    from authentication.scoping import scope_client_queryset
    from core.permissions import _user_has_or_legacy

    from .clients_selectors import client_base_qs
    from .models import RelanceEtape
    from .portee_selectors import leads_visibles

    societe = getattr(user, 'company', None)
    if societe is None or not _user_has_or_legacy(user, 'crm_voir'):
        return {}
    visibles = leads_visibles(user, societe)
    out = {}
    if lead:
        trouve = visibles.filter(pk=lead).only(
            'id', 'prenom', 'nom', 'ville').first()
        if trouve is not None:
            out['lead'] = _libelle_lead(trouve)
    if touche:
        etape = (RelanceEtape.objects.filter(
            pk=touche, company=societe, lead_id__in=visibles.values('id'))
            .select_related('lead').first())
        if etape is not None:
            out['touche'] = _libelle_touche(etape)
    if client:
        trouve = scope_client_queryset(
            client_base_qs(societe), user).filter(pk=client).first()
        if trouve is not None:
            out['client'] = _libelle_client(trouve)
    return out


#: Fiches rendues au plus par une recherche de pièces (``q``).
MAX_FICHES = 200


def fiches_a_pieces(user, *, client=None, lead=None, q='', telephone='', mots=(), fiches=None, **_autres):
    """DT-35 — leads (et clients, pour une recherche) dont les pièces se lisent
    depuis la fiche ``client`` ou ``lead``, ou dont le nom contient ``q`` (ou l'un des ``mots``) :
    ``[{'model', 'id', 'libelle', 'client', 'client_nom'}]``, dans la portée de
    ``user``. ``telephone`` : ses chiffres, lus avec ``client_pii_voir`` seulement.
    ``fiches`` : ``{modèle: [ids]}``, celles-là seulement."""
    from django.db.models import Q

    from authentication.scoping import scope_client_queryset
    from core.permissions import _user_has_or_legacy
    from core.recherche_fts import contient

    from .clients_selectors import client_base_qs
    from .portee_selectors import leads_visibles

    societe = getattr(user, 'company', None)
    if societe is None or not _user_has_or_legacy(user, 'crm_voir'):
        return []
    leads = leads_visibles(user, societe)
    clients = scope_client_queryset(client_base_qs(societe), user)
    if fiches is not None:
        leads = leads.filter(pk__in=fiches.get('crm.lead', ()))
        clients = clients.filter(pk__in=fiches.get('crm.client', ()))
    elif q or mots:
        nom = Q(pk__in=[])
        for mot in mots or [q]:
            nom |= contient('nom', mot) | contient('prenom', mot)
        leads, clients = leads.filter(nom), clients.filter(nom)
    elif telephone:
        if not user.can_view_client_pii:
            return []
        du_client = contient('telephone', telephone)
        leads = leads.filter(du_client | contient('whatsapp', telephone)
                             | contient('contact_secondaire_telephone', telephone))
        clients = clients.filter(du_client)
    elif client:
        leads, clients = leads.filter(client_id=client), clients.none()
    elif lead:
        leads, clients = leads.filter(pk=lead), clients.none()
    else:
        return []
    return [{'model': 'crm.lead', 'id': trouve.pk, 'client': trouve.client_id,
             'client_nom': _nom_complet(trouve.prenom, trouve.nom),
             'libelle': f'lead {_nom_complet(trouve.prenom, trouve.nom)}'}
            for trouve in leads.only('id', 'prenom', 'nom', 'client_id')[:MAX_FICHES]
            ] + [{'model': 'crm.client', 'id': trouve.pk, 'client': trouve.pk,
                  'client_nom': _libelle_client(trouve), 'libelle': f'client {_libelle_client(trouve)}'}
                 for trouve in clients.only('id', 'prenom', 'nom')[:MAX_FICHES]]
