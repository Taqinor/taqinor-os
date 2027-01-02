"""Orchestration inter-app de l'app reporting.

VX61 — `WebVitalMetric` grossit vite (une ligne par métrique par
navigation) : purge programmée via le registre partagé YOPSB10
(`core.retention`), enregistrée dans `ReportingConfig.ready()`. Fenêtre par
défaut 30 jours (bien plus court que les 180 j CRM — ce ne sont que des
mesures de performance agrégées, pas des données métier), founder-override
via `WEB_VITALS_RETENTION_DAYS` (settings/.env, même patron que
`apps/crm/services.py`). 0/négatif désactive la purge (conservation
illimitée, comportement actuel inchangé).
"""
from decimal import Decimal

from django.utils import timezone

DEFAULT_WEB_VITALS_RETENTION_DAYS = 30

# YJPB1 — journal des problèmes vécus par les utilisateurs : même
# raisonnement que les Web Vitals (trace technique, pas une donnée
# métier), fenêtre volontairement PLUS LONGUE (90 j) pour qu'une
# question du genre « qu'ont vécu les commerciaux ce trimestre ? » ait
# encore de quoi répondre. Override fondateur :
# PROBLEMES_CLIENT_RETENTION_DAYS (0/négatif = conservation illimitée).
DEFAULT_PROBLEMES_CLIENT_RETENTION_DAYS = 90


def q_lead_gagne():
    """AANA21 / D-AANA-1 — filtre ORM d'un lead GAGNÉ : étape SIGNED (clé lue
    dans ``apps.crm.stages``, jamais un littéral) ET non perdu."""
    from django.db.models import Q

    from apps.crm import stages
    return Q(stage=stages.SIGNED, perdu=False)


def est_lead_gagne(lead):
    """AANA21 / D-AANA-1 — un lead ``perdu=True`` n'est JAMAIS gagné, même à
    l'étape SIGNED (règle de ``crm/kpis.py``)."""
    from apps.crm import stages
    return lead.stage == stages.SIGNED and not getattr(lead, 'perdu', False)


def _leads_gagnes(leads):
    """AANA21 — LE calcul unique des leads gagnés du reporting.

    Accepte un QuerySet de ``Lead`` (renvoie un QuerySet filtré) ou un
    itérable de leads déjà chargés (renvoie une liste). Funnel, rapports
    planifiés, cohortes, gain/perte par source et classement passent par ici
    (ou par ``q_lead_gagne`` / ``est_lead_gagne``) — jamais un recalcul local.
    """
    from django.db.models import QuerySet
    if isinstance(leads, QuerySet):
        return leads.filter(q_lead_gagne())
    return [le for le in leads if est_lead_gagne(le)]


def taux_gain(leads):
    """AANA21 / D-AANA-1 — LE taux de gain du reporting : leads gagnés (SIGNED
    non perdus) ÷ leads NON perdus, en %, 1 décimale ; ``None`` sans lead non
    perdu. ``leads`` = itérable de leads déjà chargés."""
    leads = list(leads)
    actifs = [le for le in leads if not getattr(le, 'perdu', False)]
    if not actifs:
        return None
    return round(len(_leads_gagnes(actifs)) / len(actifs) * 100, 1)


def leads_de_la_fenetre(co, start=None, end=None):
    """AANA22 — LA fenêtre de leads du classement : leads non archivés de la
    société, bornes ``date_creation__date`` INCLUSIVES (un lead créé le jour
    ``end`` à 15 h est dedans). Unique construction, partagée par le tableau
    commercial et l'export classement."""
    from apps.crm.models import Lead
    qs = Lead.objects.filter(**co, is_archived=False)
    if start:
        qs = qs.filter(date_creation__date__gte=start)
    if end:
        qs = qs.filter(date_creation__date__lte=end)
    return list(qs.only('id', 'owner_id', 'stage', 'perdu'))


def delai_contact_signature(lead, signe_le):
    """D3 — LE délai de signature du reporting : jours entre le PREMIER CONTACT
    du lead (``first_contacted_at``, jour local) et la signature du devis.
    ``None`` : non mesurable (aucun premier contact noté, ou noté après la
    signature). Jamais la date de création du lead à sa place."""
    from django.utils import timezone
    contact = getattr(lead, 'first_contacted_at', None)
    if contact is None or signe_le is None:
        return None
    jours = (signe_le - timezone.localtime(contact).date()).days
    return jours if jours >= 0 else None


def q_au_compte_de(ids):
    """D9 — à qui compte un devis : le responsable de son lead, sinon son
    auteur. Chaque devis compte pour UNE personne."""
    from django.db.models import Q
    return Q(lead__owner__in=ids) | Q(created_by__in=ids, lead__owner__isnull=True)


def portee_du_role(user):
    """ALEC22 (D-ALEC-2 = portee_du_role) — ids des utilisateurs dont ``user``
    lit les chiffres ; ``None`` = portée « tout » (Direction, hérité) : inchangé."""
    from core.scoping import visible_user_ids
    return visible_user_ids(user) if user is not None else None


def lit_la_valeur_du_stock(user):
    """La valeur du stock de TOUTE la société (quantité × prix de vente) se lit
    avec la lecture du stock, le droit aux prix de vente et une portée « tout »
    — même règle que ``demo_resume.lit_le_ca_de_la_societe`` : un Commercial,
    borné à ses propres chiffres, ne la reçoit pas."""
    from authentication.permissions import peut_lire_module
    return (peut_lire_module(user, 'stock')
            and bool(user.can_view_sale_prices)
            and portee_du_role(user) is None)


def borner_portee(qs, user, sorte):
    """ALEC22 — ``qs`` (déjà borné société) réduit à la portée du rôle :
    ``devis`` (auteur, ou lead dont il est responsable — règle de
    ``DevisViewSet``), ``factures`` (auteur), ``leads`` (responsable),
    ``chantiers`` (``scoper_chantiers``). Portée « tout » : ``qs`` inchangé."""
    visibles = portee_du_role(user)
    if visibles is None:
        return qs
    if sorte == 'chantiers':
        from apps.installations.selectors import scoper_chantiers
        return scoper_chantiers(qs, user)
    if sorte == 'devis':
        from django.db.models import Q
        from apps.crm.selectors import lead_ids_du_responsable
        return qs.filter(Q(created_by__in=visibles) | Q(lead_id__in=lead_ids_du_responsable(user)))
    return qs.filter(**{('owner' if sorte == 'leads' else 'created_by') + '__in': visibles})


def devis_signes_de_la_fenetre(co, start=None, end=None):
    """AANA62 — LA population des devis signés du reporting : signés en
    vigueur (``_devis_signes``), bornes ``date_acceptation`` INCLUSIVES, totaux
    préchargés. Classement commercial ET chiffre « signé HT » de l'assistant la
    lisent ici : jamais une seconde construction de la population."""
    from apps.reporting.pipeline import _devis_signes
    from apps.ventes.selectors import devis_avec_totaux
    # APRF42 — lead.owner, created_by et option_totaux préchargés.
    signed_devis = devis_avec_totaux(_devis_signes(co).select_related(
        'lead', 'lead__owner', 'created_by', 'company'))
    if start:
        signed_devis = signed_devis.filter(date_acceptation__gte=start)
    if end:
        signed_devis = signed_devis.filter(date_acceptation__lte=end)
    return signed_devis


def build_leaderboard(kwc_by_devis, co, start=None, end=None, visibles=None):
    """WIR82 — calcul UNIQUE du classement commercial.

    Source partagée consommée à la fois par
    ``reporting.commercial.commercial_dashboard`` (leaderboard inline) et par
    ``reporting.insights.sales_leaderboard`` (export xlsx) — au lieu de deux
    calculs quasi identiques divergents.

    Arguments :
      - AANA62 — la population de devis signés (signés en vigueur, bornes
        ``date_acceptation``, devis sans lead crédités à ``created_by``) est
        construite ICI, jamais par l'appelant : même CA sur les deux écrans.
      - ``kwc_by_devis`` : dict {devis_id: Decimal(kWc installé)}.
      - ``co`` / ``start`` / ``end`` : portée société et fenêtre (dates).
        AANA22 — la fenêtre de leads est construite ICI
        (``leads_de_la_fenetre``), jamais par l'appelant : les deux écrans ne
        peuvent plus diverger. AANA21 : le taux de victoire individuel est LE
        taux de gain partagé (``taux_gain`` : gagnés ÷ non perdus).

    Retourne la liste de lignes triée par CA HT décroissant (mêmes clés et
    formats qu'avant l'extraction : chaînes pour les décimaux).
    """
    # QX2 — CA sur le HT REMISÉ de l'option acceptée (chaîne canonique QX1),
    # jamais le HT brut : le classement/CA reflète le vrai revenu signé.
    from apps.ventes.utils.options import option_totaux
    signed_devis = devis_signes_de_la_fenetre(co, start, end)

    agg = {}
    for d in signed_devis:
        if d.lead_id and d.lead and d.lead.owner_id:
            owner = d.lead.owner
        else:
            owner = d.created_by
        uid = owner.id if owner else 0
        slot = agg.setdefault(uid, {
            'commercial': (getattr(owner, 'username', '') if owner else '') or '—',
            'ca_ht': Decimal('0'),
            'nb_devis': 0,
            'kwc': Decimal('0'),
        })
        slot['ca_ht'] += Decimal(str(option_totaux(d)['ht']))
        slot['nb_devis'] += 1
        slot['kwc'] += kwc_by_devis.get(d.id, Decimal('0'))

    # AANA21 — leads groupés par propriétaire, propriétaire absent = clé 0
    # (même clé que les devis ci-dessus).
    leads_by_owner = {}
    for le in leads_de_la_fenetre(co, start, end):
        leads_by_owner.setdefault(le.owner_id or 0, []).append(le)

    rows = []
    for uid, slot in agg.items():
        win_rate = taux_gain(leads_by_owner.get(uid, []))
        avg_deal = (
            round(float(slot['ca_ht']) / slot['nb_devis'], 2)
            if slot['nb_devis'] else 0
        )
        rows.append({
            'commercial': slot['commercial'],
            'ca_ht': str(slot['ca_ht']),
            'nb_devis_signes': slot['nb_devis'],
            'avg_deal_ht': str(avg_deal),
            'kwc': str(slot['kwc']),
            'win_rate_pct': win_rate,
            '_uid': uid,
        })

    rows.sort(key=lambda r: float(r['ca_ht']), reverse=True)
    # ALEC22 — ``visibles`` (``portee_du_role``) : un collègue hors portée reste
    # nommé, ses montants à ``None`` (rang conservé, D-ALEC-2).
    for row in rows:
        uid = row.pop('_uid')
        if visibles is not None and uid not in visibles:
            row.update(dict.fromkeys(('ca_ht', 'nb_devis_signes', 'avg_deal_ht', 'kwc', 'win_rate_pct')))
    return rows


def _retention_days(setting_name, default_days):
    from django.conf import settings
    value = getattr(settings, setting_name, None)
    if value is None:
        return default_days
    try:
        return int(value)
    except (TypeError, ValueError):
        return default_days


def purge_web_vitals(now, apply_) -> int:
    """VX61 — purge les `WebVitalMetric` au-delà de la fenêtre de
    rétention. Contrat `core.retention` : `apply_=False` (dry-run) ne
    supprime rien, renvoie le compte qui SERAIT supprimé."""
    from .models import WebVitalMetric

    days = _retention_days(
        'WEB_VITALS_RETENTION_DAYS', DEFAULT_WEB_VITALS_RETENTION_DAYS)
    if days <= 0:
        return 0
    cutoff = (now or timezone.now()) - timezone.timedelta(days=days)
    qs = WebVitalMetric.objects.filter(created_at__lt=cutoff)
    count = qs.count()
    if apply_ and count:
        qs.delete()
    return count


def purge_problemes_client(now, apply_) -> int:
    """YJPB1 — purge les `ProblemeClient` au-delà de la fenêtre de rétention.
    Contrat `core.retention` : `apply_=False` (dry-run) ne supprime rien,
    renvoie le compte qui SERAIT supprimé."""
    from .models import ProblemeClient

    days = _retention_days(
        'PROBLEMES_CLIENT_RETENTION_DAYS',
        DEFAULT_PROBLEMES_CLIENT_RETENTION_DAYS)
    if days <= 0:
        return 0
    cutoff = (now or timezone.now()) - timezone.timedelta(days=days)
    qs = ProblemeClient.objects.filter(created_at__lt=cutoff)
    count = qs.count()
    if apply_ and count:
        qs.delete()
    return count
