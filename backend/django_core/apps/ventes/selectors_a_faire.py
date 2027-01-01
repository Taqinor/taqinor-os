"""Ventes L5 (V-F-01, V-E-16) — la page « À faire » : trois groupes servis en UN
appel (factures en retard, devis acceptés à facturer, devis envoyés sans suite
prévue). Lecture seule : aucun statut touché, aucun prix d'achat ni marge."""
from datetime import timedelta
from decimal import Decimal

from django.utils import timezone

from core.money import quantize_mad
from core.scoping import scope_queryset

from .activity import DEBUT_RAPPEL_PREPARE
from .selectors_cadence import _CHAMPS_PORTEE, _lead_refuse
from .selectors_facturation import _ventes_sans_facture_active

#: Lignes servies par groupe ; ``count`` et ``total`` portent sur TOUT le groupe.
LIGNES_MAX = 20
#: Un devis relancé depuis moins de N jours a sa suite : il quitte la page, puis y
#: revient sans réponse (même délai que « envoyés sans réponse » d'Action requise).
JOURS_APRES_RELANCE = 3
#: Notes posées par l'écran au chatter du devis : « Relance du devis X préparée par
#: WhatsApp. » puis « … envoyée par WhatsApp. » quand la personne le confirme.
DEBUT_RELANCE_DEVIS = 'Relance du devis '
MARQUE_PREPAREE = 'préparée'


def a_faire(user, *, today=None):
    """Les trois groupes de la page, bornés à la société de ``user`` et à sa portée."""
    today = today or timezone.localdate()
    factures = _factures_en_retard(user)
    acceptes = _devis_a_facturer(user)
    sans_suite = _devis_sans_suite(user, today)
    return {
        'date': today.isoformat(),
        'total': len(factures) + len(acceptes) + len(sans_suite),
        'factures_en_retard': _groupe(
            factures, lambda f: f.montant_exigible, '/ventes/relances', _lignes_factures),
        'devis_a_facturer': _groupe(
            acceptes, lambda d: d.total_ttc, '/ventes/devis?statut=accepte', _lignes_acceptes),
        'devis_sans_suite': _groupe(
            sans_suite, lambda d: d.total_ttc, '/ventes/devis?statut=envoye', _lignes_sans_suite),
    }


def _groupe(objets, montant, lien, lignes):
    return {
        'count': len(objets),
        'total': str(quantize_mad(sum((montant(o) for o in objets), Decimal('0')))),
        'lien': lien,
        'lignes': lignes(objets[:LIGNES_MAX]),
    }


def _jour(instant):
    return timezone.localtime(instant).date() if instant else None


def _iso(jour):
    return jour.isoformat() if jour else None


def _nom(personne):
    return f"{getattr(personne, 'prenom', None) or ''} {getattr(personne, 'nom', None) or ''}".strip()


def _dernieres_notes(modele, champ, ids, debut):
    """``{id: dernière note commençant par debut}`` en une requête."""
    notes = (modele.objects.filter(**{f'{champ}__in': ids}, kind=modele.Kind.NOTE, body__startswith=debut)
             .order_by('created_at', 'id'))
    return {getattr(n, champ): n for n in notes}


# ── Factures en retard ───────────────────────────────────────────────────────

def _factures_en_retard(user):
    """Factures RELANÇABLES dont l'échéance est passée, la plus en retard d'abord
    (contestées, soldées et exclues des relances : jamais ici)."""
    from apps.facturation.recouvrement import facture_relancable, factures_dues_qs
    rows = [f for f in factures_dues_qs(user) if f.jours_retard > 0 and facture_relancable(f)[0]]
    return sorted(rows, key=lambda f: (-f.jours_retard, f.pk))


def _lignes_factures(factures):
    from .models import FactureActivity
    rappels = _dernieres_notes(
        FactureActivity, 'facture_id', [f.pk for f in factures], DEBUT_RAPPEL_PREPARE)
    lignes = []
    for f in factures:
        relance = max((r.date for r in f.relances.all()), default=None)
        prepare = _jour(rappels[f.pk].created_at) if f.pk in rappels else None
        if prepare and relance and relance >= prepare:
            prepare = None  # confirmée envoyée depuis
        lignes.append({
            'id': f.pk, 'reference': f.reference or '', 'client_nom': _nom(f.client),
            'jours_retard': f.jours_retard,
            'montant_du': str(f.montant_exigible),
            'montant_paye': str(f.montant_paye),
            'derniere_relance': _iso(relance),
            'message_prepare_le': _iso(prepare),
        })
    return lignes


# ── Devis ────────────────────────────────────────────────────────────────────

def _pour_la_page(qs, user):
    from .selectors import devis_avec_totaux
    return devis_avec_totaux(
        scope_queryset(qs, user, _CHAMPS_PORTEE).select_related('client', 'lead', 'signature')
        .prefetch_related('share_links'))


def _ligne_devis(d):
    return {'id': d.pk, 'reference': d.reference or '',
            'client_nom': _nom(d.client if d.client_id else d.lead), 'total_ttc': str(d.total_ttc)}


def _devis_a_facturer(user):
    """Ventes en vigueur sans facture active, la plus ancienne acceptation d'abord."""
    return sorted(_pour_la_page(_ventes_sans_facture_active(user.company), user),
                  key=lambda d: (d.date_acceptation is None, d.date_acceptation or d.pk, d.pk))


def _lignes_acceptes(devis):
    from .serializers import DevisSerializer
    lecteur = DevisSerializer()
    return [{
        **_ligne_devis(d),
        'date_acceptation': _iso(d.date_acceptation),
        'signee_par_client': bool((lecteur.get_signature_info(d) or {}).get('signee_par_client')),
    } for d in devis]


def _devis_sans_suite(user, today):
    """Devis ENVOYÉS, en jeu, dont le lead n'a aucune touche À FAIRE dans la file
    du CRM, et que personne n'a relancés depuis ``JOURS_APRES_RELANCE`` jours."""
    from apps.crm.selectors import prochaine_touche_par_lead

    from .models import Devis, DevisActivity
    from .selectors import devis_en_jeu
    envoyes = scope_queryset(
        devis_en_jeu(Devis.objects.filter(company=user.company, statut=Devis.Statut.ENVOYE)),
        user, _CHAMPS_PORTEE)
    leads = dict(envoyes.values_list('pk', 'lead_id'))
    suivis = prochaine_touche_par_lead(user.company, {i for i in leads.values() if i})
    gardes = [pk for pk, lead_id in leads.items() if lead_id not in suivis]
    notes = _dernieres_notes(DevisActivity, 'devis_id', gardes, DEBUT_RELANCE_DEVIS)
    limite = today - timedelta(days=JOURS_APRES_RELANCE)
    gardes = [pk for pk in gardes if not (
        pk in notes and MARQUE_PREPAREE not in notes[pk].body and _jour(notes[pk].created_at) > limite)]
    rows = sorted(_pour_la_page(Devis.objects.filter(pk__in=gardes), user),
                  key=lambda d: (d.date_envoi is None, d.date_envoi or d.pk, d.pk))
    for d in rows:
        d.derniere_note_relance = notes.get(d.pk)
    return rows


def _lignes_sans_suite(devis):
    from .serializers import DevisSerializer
    lecteur = DevisSerializer()
    lignes = []
    for d in devis:
        lien, note = lecteur._active_share_link(d), d.derniere_note_relance
        le, preparee = (_jour(note.created_at), MARQUE_PREPAREE in note.body) if note else (None, False)
        lignes.append({
            **_ligne_devis(d),
            'date_envoi': _iso(_jour(d.date_envoi)),
            'date_validite': _iso(d.date_validite),
            'nombre_vues': lien.view_count if lien else 0,
            'derniere_vue': _iso(_jour(lien.last_viewed_at)) if lien else None,
            'derniere_relance': None if preparee else _iso(le),
            'message_prepare_le': _iso(le) if preparee else None,
            'relancable': not _lead_refuse(d),
        })
    return lignes
