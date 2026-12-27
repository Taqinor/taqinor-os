"""L5S-020 — les lectures de ``RelanceEtapeSerializer``, sorties du
sérialiseur. ``self`` est le sérialiseur appelant (contexte et liste lue).
"""
import logging

from .models import LeadActivity

logger = logging.getLogger(__name__)


def lead_devis_envoye(self, obj):
    """17/11/2026 — ``True`` si le lead a déjà reçu un devis : stade « Devis
    envoyé » ou au-delà (Relance, Signé — couvre un devis parti hors ERP),
    sinon un devis sorti du brouillon dans Ventes (``selectors`` de ventes,
    UNE requête pour toutes les touches de la page, jamais une par touche)."""
    from . import stages

    stades_avec_devis = (stages.QUOTE_SENT, stages.FOLLOW_UP, stages.SIGNED)
    if getattr(obj.lead, 'stage', None) in stades_avec_devis:
        return True
    cache = self.context.setdefault('_leads_avec_devis', {'lus': set(), 'avec': set()})
    if obj.lead_id not in cache['lus']:
        from apps.ventes.selectors import leads_ayant_recu_un_devis

        # Même patron que ``_visite_du_lead`` : sur une LISTE, ``self.parent``
        # est le ListSerializer et son ``.instance`` (déjà lu) porte toutes
        # les touches de la réponse — une seule lecture pour tous les leads.
        instances = getattr(getattr(self, 'parent', None), 'instance', None)
        ids = {obj.lead_id}
        if instances is not None:
            ids |= {t.lead_id for t in instances
                    if getattr(t.lead, 'stage', None) not in stades_avec_devis}
        cache['avec'] |= leads_ayant_recu_un_devis(obj.company_id, ids)
        cache['lus'] |= ids
    return obj.lead_id in cache['avec']


def lead_est_junk(self, obj):
    """CAD11 — ``True`` si le lead est PERDU avec un motif « junk » de sa
    société (même rapprochement insensible à la casse que le signal
    qualité PUB28 : ``Lead.motif_perte`` reste un texte libre).

    COÛT BORNÉ : aucune requête pour un lead non perdu (le cas de toute
    touche encore dans la file), et une seule lecture des motifs junk par
    société et par réponse (cache dans le contexte partagé du
    sérialiseur, liste comprise)."""
    lead = obj.lead
    if not getattr(lead, 'perdu', False):
        return False
    motif = (getattr(lead, 'motif_perte', '') or '').strip().lower()
    if not motif:
        return False
    cache = self.context.setdefault('_cad11_motifs_junk', {})
    if lead.company_id not in cache:
        from .models import MotifPerte
        cache[lead.company_id] = {
            (nom or '').strip().lower()
            for nom in MotifPerte.objects.filter(
                company_id=lead.company_id, est_junk=True,
            ).values_list('nom', flat=True)}
    return motif in cache[lead.company_id]


def visite_du_lead(self, obj):
    """``(id, retour_disponible)`` de la visite terrain la PLUS RÉCENTE
    du lead, lue par le sélecteur de l'app visites (frontière M3 : jamais
    ``apps.visites.models``), ou ``(None, False)``.

    D2 — COÛT BORNÉ, quel que soit le nombre de leads : aucune requête
    pour un lead sans visite prévue ni effectuée (le cas de presque toute
    la file) ; sinon UNE lecture EN LOT (``visites_recentes_par_lead``),
    jamais une par lead. Sur une réponse de LISTE, ``self.parent`` est le
    ``ListSerializer`` et son ``.instance`` porte TOUTES les touches de
    cette page (``select_related('lead')`` côté sélecteur : lire
    ``t.lead`` ici ne coûte rien de plus) — la première touche qui a
    besoin d'une visite déclenche UNE lecture qui couvre tous les leads
    candidats de la page, mise en cache dans le contexte partagé du
    sérialiseur (même patron que ``get_lead_est_junk``). Sur un DÉTAIL
    (``self.parent`` absent), un seul lead. Avant ce correctif : UNE
    lecture par lead ET par réponse (mesuré 11 requêtes pour 1 lead, 21
    pour 6). Best-effort : une lecture en échec rend ``(None, False)``,
    jamais une erreur de file."""
    lead = obj.lead
    if not self._visite_prevue_ou_faite(lead):
        return None, False
    cache = self.context.setdefault('_param_cad_visites', {})
    if lead.pk not in cache:
        instances = getattr(self.parent, 'instance', None)
        if instances is not None:
            candidats = {
                t.lead_id for t in instances
                if self._visite_prevue_ou_faite(t.lead)}
        else:
            candidats = {lead.pk}
        try:
            from apps.visites.selectors import visites_recentes_par_lead
            lignes = visites_recentes_par_lead(lead.company, candidats)
        except Exception:  # noqa: BLE001 — jamais bloquant (D-ENF22-BLE001)
            logger.warning('%s : échec ignoré (dégradé)', '_visite_du_lead', exc_info=True)
            lignes = {}
        for lid in candidats:
            ligne = lignes.get(lid)
            cache[lid] = ((ligne['id'], bool(ligne['retour_disponible']))
                          if ligne else (None, False))
    return cache[lead.pk]


def message_ouvert_le(self, obj):
    """RLC3 — quand le message de cette touche a été OUVERT (dernière
    activité « WhatsApp ouvert » portant son libellé), sinon ``None``.

    COÛT BORNÉ, délibérément : une requête, et seulement pour une touche
    MESSAGE encore À FAIRE — le seul cas où le panneau « Fait » peut
    s'ouvrir et donc le seul où la réponse sert. Une touche d'appel, ou
    déjà traitée, ne paie rien : la file du jour et l'écran de suivi (qui
    servent surtout de l'historique) ne gagnent pas une requête par ligne.

    Le préfixe de reconnaissance vient de ``services`` — la même fonction
    que l'écriture, jamais un second littéral."""
    if not self._message_eligible(obj):
        return None
    from .cadence_reperes import prefixe_activite_message_ouvert
    # APRF21 — lecture EN LOT : la première touche éligible de la page
    # lit UNE fois les activités « WhatsApp ouvert » de tous les leads
    # éligibles (patron ``_visite_du_lead``), carte posée en contexte.
    cache = self.context.setdefault('_aprf21_messages_ouverts', {})
    if obj.lead_id not in cache:
        instances = getattr(self.parent, 'instance', None)
        touches = ([t for t in instances if self._message_eligible(t)]
                   if instances is not None else [obj])
        if obj not in touches:
            touches.append(obj)
        lead_ids = {t.lead_id for t in touches}
        import os.path
        commun = os.path.commonprefix(
            [prefixe_activite_message_ouvert(t) for t in touches])
        for lid in lead_ids:
            cache[lid] = []
        for lid, body, cree in (
                LeadActivity.objects
                .filter(lead_id__in=lead_ids,
                        kind=LeadActivity.Kind.WHATSAPP,
                        body__startswith=commun)
                .order_by('-created_at')
                .values_list('lead_id', 'body', 'created_at')):
            cache[lid].append((body, cree))
    prefixe = prefixe_activite_message_ouvert(obj)
    for body, cree in cache[obj.lead_id]:
        if (body or '').startswith(prefixe):
            return cree
    return None
