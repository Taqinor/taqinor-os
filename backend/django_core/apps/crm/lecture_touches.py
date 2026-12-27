"""L5S-020 — les lectures EN LOT de ``RelanceEtapeSerializer``, sorties du
sérialiseur.

Chaque fonction prend la liste des étapes de la réponse (une liste d'un élément
sur une étape seule) et rend un dictionnaire par lead ; le champ du
sérialiseur le garde en contexte (``lu_par_lot``) et y lit sa valeur. Une
lecture par lot, jamais une par touche.
"""
import logging
import os.path

from . import cadence_temps
from .models import Lead, LeadActivity, RelanceEtape

logger = logging.getLogger(__name__)


def lu_par_lot(contexte, memo, parent, obj, lire):
    """La valeur de ``obj`` dans ``contexte[memo]``, rempli par ``lire(etapes)``
    à la première touche dont le lead n'y est pas. Sur une réponse de LISTE,
    ``parent`` est le ``ListSerializer`` et son ``.instance`` (déjà lu) porte
    toutes les touches de la réponse ; sur un DÉTAIL, ``parent`` est absent."""
    lues = contexte.setdefault(memo, {})
    if obj.lead_id not in lues:
        instances = getattr(parent, 'instance', None)
        etapes = [obj] if instances is None else list(instances)
        if obj not in etapes:
            etapes.append(obj)
        lues.update(lire(etapes))
    return lues[obj.lead_id]


def visite_prevue_ou_faite(lead) -> bool:
    """T5-02 — LA règle sans requête : ``Lead.visite_prevue_le`` (date
    posée par la visite, vidée à son annulation — ACVI69) ou
    ``Lead.visite_effectuee`` (posée à la fin de la visite)."""
    return bool(getattr(lead, 'visite_prevue_le', None)
                or getattr(lead, 'visite_effectuee', False))


def visites_par_lead(etapes):
    """``{lead_id: (id, retour_disponible)}`` de la visite terrain la PLUS
    RÉCENTE de chaque lead, lue par le sélecteur de l'app visites (frontière
    M3 : jamais ``apps.visites.models``), ``(None, False)`` sans visite.

    D2 — COÛT BORNÉ, quel que soit le nombre de leads : aucune requête pour un
    lead sans visite prévue ni effectuée (le cas de presque toute la file) ;
    sinon UNE lecture EN LOT (``visites_recentes_par_lead``), jamais une par
    lead (avant ce correctif : mesuré 11 requêtes pour 1 lead, 21 pour 6).
    Best-effort : une lecture en échec rend ``(None, False)``, jamais une
    erreur de file."""
    lues = {t.lead_id: (None, False) for t in etapes}
    avec_visite = [t for t in etapes if visite_prevue_ou_faite(t.lead)]
    if not avec_visite:
        return lues
    candidats = {t.lead_id for t in avec_visite}
    try:
        from apps.visites.selectors import visites_recentes_par_lead
        lignes = visites_recentes_par_lead(avec_visite[0].lead.company, candidats)
    except Exception:  # noqa: BLE001 — jamais bloquant (D-ENF22-BLE001)
        logger.warning('%s : échec ignoré (dégradé)', 'visites_par_lead', exc_info=True)
        lignes = {}
    for lid in candidats:
        ligne = lignes.get(lid)
        if ligne:
            lues[lid] = (ligne['id'], bool(ligne['retour_disponible']))
    return lues


def message_eligible(obj):
    """RLC3 — seule une touche MESSAGE encore À FAIRE lit « ouvert »."""
    return (obj.statut == RelanceEtape.Statut.A_FAIRE
            and obj.canal in (RelanceEtape.Canal.WHATSAPP,
                              RelanceEtape.Canal.EMAIL))


def messages_ouverts_par_lead(etapes):
    """APRF21 — ``{lead_id: [(body, created_at)]}`` des activités « WhatsApp
    ouvert » (la plus récente d'abord) des leads aux touches éligibles, en UNE
    lecture ; aucune sans touche éligible."""
    from .cadence_reperes import prefixe_activite_message_ouvert

    touches = [t for t in etapes if message_eligible(t)]
    lues = {t.lead_id: [] for t in touches}
    if not touches:
        return lues
    commun = os.path.commonprefix(
        [prefixe_activite_message_ouvert(t) for t in touches])
    for lid, body, cree in (
            LeadActivity.objects
            .filter(lead_id__in=set(lues),
                    kind=LeadActivity.Kind.WHATSAPP,
                    body__startswith=commun)
            .order_by('-created_at')
            .values_list('lead_id', 'body', 'created_at')):
        lues[lid].append((body, cree))
    return lues


def message_de_la_touche(obj, activites):
    """La dernière ouverture portant le libellé de CETTE touche, ou ``None``.
    Le préfixe vient de la même fonction que l'écriture."""
    from .cadence_reperes import prefixe_activite_message_ouvert

    prefixe = prefixe_activite_message_ouvert(obj)
    for body, cree in activites:
        if (body or '').startswith(prefixe):
            return cree
    return None


def devis_envoye_par_lead(etapes):
    """17/11/2026 — ``{lead_id: bool}`` : stade « Devis envoyé » ou au-delà
    (Relance, Signé — couvre un devis parti hors ERP), sinon un devis sorti du
    brouillon dans Ventes (``selectors`` de ventes, UNE requête pour tous les
    leads restants, aucune s'il n'en reste pas)."""
    from . import stages

    stades_avec_devis = (stages.QUOTE_SENT, stages.FOLLOW_UP, stages.SIGNED)
    lues = {t.lead_id: getattr(t.lead, 'stage', None) in stades_avec_devis
            for t in etapes}
    a_lire = {lid for lid, deja in lues.items() if not deja}
    if a_lire:
        from apps.ventes.selectors import leads_ayant_recu_un_devis

        avec = leads_ayant_recu_un_devis(etapes[0].company_id, a_lire)
        lues.update({lid: lid in avec for lid in a_lire})
    return lues


def junk_par_lead(etapes):
    """CAD11 — ``{lead_id: bool}`` : PERDU avec un motif « junk » de sa société
    (rapprochement insensible à la casse, comme le signal qualité PUB28 :
    ``Lead.motif_perte`` reste un texte libre). Aucune requête sans lead perdu,
    sinon UNE lecture des motifs junk par société."""
    lues, motifs = {}, {}
    for etape in etapes:
        lead = etape.lead
        motif = (getattr(lead, 'motif_perte', '') or '').strip().lower()
        if not getattr(lead, 'perdu', False) or not motif:
            lues[etape.lead_id] = False
            continue
        if lead.company_id not in motifs:
            from .models import MotifPerte
            motifs[lead.company_id] = {
                (nom or '').strip().lower()
                for nom in MotifPerte.objects.filter(
                    company_id=lead.company_id, est_junk=True,
                ).values_list('nom', flat=True)}
        lues[etape.lead_id] = motif in motifs[lead.company_id]
    return lues


def appel_decision(self, obj):
    """CADV118 — ``cadence_config.est_appel_de_decision`` ; les ordres du
    barreau lus UNE fois par société pour toute la réponse."""
    from .cadence_config import est_appel_de_decision, ordres_appel_decision

    if obj.cadence != 'apres_devis':
        return False
    cache = self.context.setdefault('_cadv118_ordres_decision', {})
    if obj.company_id not in cache:
        cache[obj.company_id] = ordres_appel_decision(obj.company_id)
    return est_appel_de_decision(obj, cache[obj.company_id])


def canal_adapte(self, obj):
    """CAD32 — la phrase qui explique un canal qui n'est pas celui du
    libellé. Jamais un comportement caché."""
    if (getattr(obj.lead, 'contact_preference', '')
            == Lead.ContactPreference.WHATSAPP_ONLY):
        return ('Canal adapté à la préférence du client : '
                'WhatsApp uniquement.')
    # CIQ505 — la conversion d'un fixe (e-mail, sinon appel) : la MÊME
    # fonction pure que le moteur (`cadence_temps.conversion_numero`),
    # appliquée aux seules touches nées WhatsApp au protocole.
    if (obj.canal in (cadence_temps.CANAL_EMAIL, cadence_temps.CANAL_APPEL)
            and obj.template_cle
            and self._canal_protocole(obj) == cadence_temps.CANAL_WHATSAPP):
        conversion = cadence_temps.conversion_numero(
            obj.lead, obj.template_cle)
        if conversion is not None and conversion[0] == obj.canal:
            return conversion[1]
    return ''


def canal_protocole(self, obj):
    """CIQ505 — le canal que le PROTOCOLE de la société donne à cette
    touche (par cadence et rang), mis en cache pour la réponse : sert à
    reconnaître une touche née WhatsApp puis convertie. Lecture seule —
    jamais ``cadence_pour``, qui sème à la volée."""
    cache = self.context.setdefault('_ciq505_canaux_protocole', {})
    cle = (obj.company_id, obj.cadence)
    if cle not in cache:
        from apps.parametres.models_relance import CadenceRelanceEtape
        cache[cle] = dict(CadenceRelanceEtape.objects.filter(
            company_id=obj.company_id, cadence=obj.cadence, actif=True,
        ).values_list('ordre', 'canal'))
    return cache[cle].get(obj.ordre, '')


def suites(self, obj):
    """CAD17 — ``{cle_de_reponse: [codes d'effet]}`` pour une touche À
    FAIRE ; ``{}`` pour une touche déjà traitée (plus rien à annoncer).

    COÛT BORNÉ : aucune requête pour une touche traitée ; sinon UNE lecture
    des barreaux actifs par (société, cadence) et par réponse, mise en
    cache dans le contexte partagé du sérialiseur (liste comprise) — même
    patron que ``get_lead_est_junk``."""
    if obj.statut != RelanceEtape.Statut.A_FAIRE:
        return {}
    from .suite_touche import (
        lecteur_paliers_actifs, ordres_de_la_cadence, promesses_touche)
    cache = self.context.setdefault('_cad17_ordres', {})
    cle = (obj.company_id, obj.cadence)
    if cle not in cache:
        cache[cle] = ordres_de_la_cadence(obj.company_id, obj.cadence)
    # PARAM-CADENCE — les paliers gardés par la société : UN lecteur
    # paresseux par société et par réponse (au plus une requête).
    paliers = self.context.setdefault('_param_cad_paliers', {})
    if obj.company_id not in paliers:
        paliers[obj.company_id] = lecteur_paliers_actifs(obj.company_id)
    conditions = self.get_conditions_suite(obj)
    return promesses_touche(obj, ordres=cache[cle],
                            est_actif=paliers[obj.company_id],
                            conditions=conditions,
                            lecteur=self.context.get('_cadv22_lecteur'))


def conditions_suite(self, obj):
    """D-CADV22-PROMESSE — voir ``suite_touche.conditions_de_parcage``. Aucune
    requête hors d'une dernière touche À FAIRE ; lue une fois par touche
    (``get_suites`` la relit)."""
    if obj.statut != RelanceEtape.Statut.A_FAIRE:
        return {}
    from .suite_touche import LecteurParcage, conditions_de_parcage
    lues = self.context.setdefault('_cadv22_conditions', {})
    if obj.pk not in lues:
        if '_cadv22_lecteur' not in self.context:
            instances = getattr(self.parent, 'instance', None)
            self.context['_cadv22_lecteur'] = LecteurParcage(
                [t for t in instances
                 if t.statut == RelanceEtape.Statut.A_FAIRE]
                if instances is not None else None,
                message_ouvert=self.get_message_ouvert_le)
        ordres = self.context.setdefault('_cad17_ordres', {}).get(
            (obj.company_id, obj.cadence))
        lues[obj.pk] = conditions_de_parcage(
            obj, ordres=ordres, lecteur=self.context['_cadv22_lecteur'])
    return lues[obj.pk]
