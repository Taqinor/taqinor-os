"""AVIS300 — tableau de bord des DÉLAIS des visites (responsable).

Sorti de ``selectors.py`` (correction T2 du L5 visites : le module repasse sous
2 000 lignes). ``selectors.py`` ré-exporte ``delais_visites`` et les constantes
publiques : les appelants (``views.py``) ne changent pas.

FRONTIÈRE M3 : les lectures de ``crm`` / ``ventes`` passent par LEURS
selectors, en import PARESSEUX (fonction-local) — jamais par leurs modèles.
"""

# ── AVIS300 — tableau de bord des délais (responsable) ────────────────────────
#
# Seuils de « dossier en retard » : CHOIX DE L'ORCHESTRATEUR (05/12/2026),
# modifiables ici seulement (jamais recopiés dans un écran ni dans un test).
SEUIL_VISITE_NON_VALIDEE_JOURS_OUVRES = 2
SEUIL_VALIDEE_SANS_DEVIS_JOURS_OUVRES = 3
SEUIL_LEAD_SANS_VISITE_JOURS = 5
#: Fenêtre de lecture des leads « sans visite planifiée » (au-delà, le dossier
#: est un ancien lead, pas un retard de la visite).
FENETRE_LEADS_SANS_VISITE_JOURS = 90
PERIODE_DELAIS_DEFAUT_JOURS = 30
PERIODE_DELAIS_MAX_JOURS = 365
LIMITE_LIGNES_EN_RETARD = 200

ETAPES_DELAIS = (
    ('lead_visite_planifiee', 'Lead créé → visite planifiée'),
    ('planifiee_realisee', 'Visite planifiée → réalisée'),
    ('realisee_validee', 'Visite réalisée → validée'),
    ('validee_devis', 'Visite validée → premier devis envoyé'),
)


def _jours_ouvres_entre(debut, fin, ouvres):
    """Jours ouvrés de la société écoulés dans ``]debut, fin]`` ; ``ouvres`` =
    liste TRIÉE de ses jours ouvrés, lue une fois par
    ``notifications.calendar_utils.jours_ouvres_entre`` (réglage de la société
    + fériés — correction T2, plus de lundi-vendredi codé en dur)."""
    import bisect
    if debut is None or fin is None or fin <= debut:
        return 0
    return bisect.bisect_right(ouvres, fin) - bisect.bisect_right(ouvres, debut)


def _jours_entre(debut, fin):
    """Délai en jours (décimal, 1 chiffre) ; ``None`` si une borne manque ou si
    l'ordre est inversé (donnée reprise : jamais un délai négatif)."""
    if debut is None or fin is None or fin < debut:
        return None
    return round((fin - debut).total_seconds() / 86400, 1)


def _mediane_p80(valeurs):
    """``{n, mediane, p80}`` (jours) — rang le plus proche pour le 80e centile."""
    import math
    import statistics
    v = sorted(x for x in valeurs if x is not None)
    if not v:
        return {'n': 0, 'mediane': None, 'p80': None}
    return {'n': len(v), 'mediane': round(statistics.median(v), 1),
            'p80': v[max(math.ceil(0.8 * len(v)) - 1, 0)]}


def _nom_utilisateur(user):
    return None if user is None else (user.get_full_name() or user.username)


def _dossiers_en_retard(leads, visites_base, company, aujourd_hui):
    """AVIS300 — les dossiers EN RETARD du tableau des délais (visite terminée non
    validée, validée sans devis, lead sans visite), triés du plus ancien."""
    import datetime

    from django.db.models import Exists, OuterRef
    from django.utils import timezone

    from apps.crm import selectors as crm_selectors
    from apps.notifications import calendar_utils
    from apps.ventes import selectors as ventes_selectors

    from .models import VisiteTerrain

    retards = []
    terminees = [
        (v, timezone.localtime(v.date_realisee or v.updated_at).date())
        for v in visites_base.filter(statut=VisiteTerrain.Statut.TERMINEE)
        .select_related('lead', 'commercial')]
    # Correction T2 — « validée sans devis » : seulement les leads VIVANTS
    # (ni archivés — déjà hors de ``leads`` —, ni perdus, ni signés).
    vivants = leads.filter(perdu=False).exclude(crm_selectors.lead_signe_q())
    validees = list(visites_base.filter(
        statut=VisiteTerrain.Statut.VALIDEE, validee_le__isnull=False,
        lead_id__in=vivants.values('pk'),
    ).select_related('lead', 'commercial'))
    envois_val = {}
    for ligne in ventes_selectors.devis_envoyes_par_lead(
            company, [v.lead_id for v in validees]):
        envois_val.setdefault(ligne['lead_id'], []).append(ligne['date_envoi'])
    validees = [
        (v, timezone.localtime(v.validee_le).date()) for v in validees
        if not any(d >= v.validee_le for d in envois_val.get(v.lead_id, []))]
    # Jours ouvrés de la société lus UNE fois (deux requêtes) depuis la plus
    # ancienne référence.
    refs = [ref for _, ref in terminees + validees]
    ouvres = sorted(calendar_utils.jours_ouvres_entre(
        company, min(refs), aujourd_hui)) if refs else []
    for type_, seuil, lignes in (
            ('visite_non_validee', SEUIL_VISITE_NON_VALIDEE_JOURS_OUVRES, terminees),
            ('validee_sans_devis', SEUIL_VALIDEE_SANS_DEVIS_JOURS_OUVRES, validees)):
        for v, ref in lignes:
            age = _jours_ouvres_entre(ref, aujourd_hui, ouvres)
            if age > seuil:
                retards.append({
                    'type': type_, 'visite_id': v.id,
                    'lead_id': v.lead_id, 'lead_nom': v.lead.nom,
                    'technicien': _nom_utilisateur(v.commercial),
                    'depuis': ref.isoformat(), 'jours': age,
                    'url': f'/visites/{v.id}'})
    # Finale L5 (D4) — un rendez-vous MANQUÉ (visite prévue ou à refaire dont
    # la date est passée, lead vivant) est un retard, en jours calendaires.
    manques = visites_base.filter(
        statut__in=[VisiteTerrain.Statut.BROUILLON, VisiteTerrain.Statut.A_REFAIRE],
        date_prevue__lt=aujourd_hui, lead_id__in=vivants.values('pk'),
    ).select_related('lead', 'commercial')
    for v in manques:
        retards.append({
            'type': 'rendez_vous_manque', 'visite_id': v.id,
            'lead_id': v.lead_id, 'lead_nom': v.lead.nom,
            'technicien': _nom_utilisateur(v.commercial),
            'depuis': v.date_prevue.isoformat(),
            'jours': (aujourd_hui - v.date_prevue).days,
            'url': f'/visites/{v.id}'})
    seuil_lead = timezone.now() - datetime.timedelta(
        days=SEUIL_LEAD_SANS_VISITE_JOURS)
    fenetre = timezone.now() - datetime.timedelta(
        days=FENETRE_LEADS_SANS_VISITE_JOURS)
    # Correction T2 — un lead dont TOUTES les visites sont annulées est « sans
    # visite » : seule une visite non annulée lève ce retard.
    visite_non_annulee = VisiteTerrain.objects.filter(
        lead_id=OuterRef('pk')).exclude(statut=VisiteTerrain.Statut.ANNULEE)
    sans_visite = vivants.filter(
        date_creation__lte=seuil_lead, date_creation__gte=fenetre,
    ).exclude(Exists(visite_non_annulee))
    for lead in sans_visite:
        ref = timezone.localtime(lead.date_creation).date()
        retards.append({
            'type': 'lead_sans_visite', 'visite_id': None,
            'lead_id': lead.id, 'lead_nom': lead.nom,
            'technicien': None, 'depuis': ref.isoformat(),
            'jours': (aujourd_hui - ref).days,
            'url': f'/crm/leads/{lead.id}'})
    # Correction T2 — les retards de VISITE passent avant les leads sans visite
    # (la liste servie est plafonnée) ; chacun du plus ancien au plus récent.
    retards.sort(key=lambda r: (r['type'] == 'lead_sans_visite', -r['jours'],
                                r['lead_id']))
    return retards


def delais_visites(user, jours=PERIODE_DELAIS_DEFAUT_JOURS, *, aujourd_hui=None):
    """AVIS300 — le tableau des DÉLAIS du responsable (contrat
    ``contract_samples/delais.json``) : pour les leads créés sur les ``jours``
    derniers jours (portée de ``user``), les délais lead créé → visite planifiée
    → réalisée → validée → premier devis envoyé après la validation (médiane et
    80e centile par étape, globalement, par technicien et par commercial), et
    les dossiers EN RETARD (seuils nommés ci-dessus).

    Lecture seule, bornée à la société de ``user`` ; jamais un prix ni un
    montant — seulement des dates et des comptes. Les devis se lisent via
    ``ventes.selectors`` (jamais ses modèles)."""
    import datetime

    from django.utils import timezone

    from apps.crm import selectors as crm_selectors
    from apps.ventes import selectors as ventes_selectors

    from .models import VisiteTerrain
    from .selectors import visites_visibles

    aujourd_hui = aujourd_hui or timezone.localdate()
    debut = timezone.now() - datetime.timedelta(days=jours)
    company = user.company

    # Correction T2 — un lead SIGNÉ compte dans les médianes et dans ``leads`` :
    # l'exclusion « signé » ne vaut que pour le retard ``lead_sans_visite``.
    leads = crm_selectors.leads_en_portee(user).filter(is_archived=False)
    leads_periode = list(leads.filter(date_creation__gte=debut)
                         .select_related('owner'))
    visites_base = visites_visibles(user).exclude(
        statut=VisiteTerrain.Statut.ANNULEE)

    # Une visite de référence par lead : la plus ancienne non annulée.
    premiere = {}
    for v in visites_base.filter(
            lead_id__in=[lead.id for lead in leads_periode]
    ).select_related('commercial').order_by('created_at', 'id'):
        premiere.setdefault(v.lead_id, v)

    envois = {}
    for ligne in ventes_selectors.devis_envoyes_par_lead(
            company, [lead.id for lead in leads_periode]):
        envois.setdefault(ligne['lead_id'], []).append(ligne['date_envoi'])

    par_etape = {cle: [] for cle, _ in ETAPES_DELAIS}
    par_tech, par_comm = {}, {}

    def groupe(registre, cle, nom):
        return registre.setdefault(
            cle, {'id': cle, 'nom': nom or 'Non assigné',
                  'valeurs': {k: [] for k, _ in ETAPES_DELAIS}})

    for lead in leads_periode:
        v = premiere.get(lead.id)
        if v is None:
            continue
        envoi = next((d for d in sorted(envois.get(lead.id, []))
                      if v.validee_le and d >= v.validee_le), None)
        delais = {
            'lead_visite_planifiee': _jours_entre(lead.date_creation, v.created_at),
            'planifiee_realisee': _jours_entre(v.created_at, v.date_realisee),
            'realisee_validee': _jours_entre(v.date_realisee, v.validee_le),
            'validee_devis': _jours_entre(v.validee_le, envoi),
        }
        tech = v.commercial
        cibles = (groupe(par_tech, tech.id if tech else None, _nom_utilisateur(tech)),
                  groupe(par_comm, lead.owner_id, _nom_utilisateur(lead.owner)))
        for cle, valeur in delais.items():
            par_etape[cle].append(valeur)
            for g in cibles:
                g['valeurs'][cle].append(valeur)

    def etapes(valeurs):
        return [{'cle': cle, 'libelle': libelle, **_mediane_p80(valeurs[cle])}
                for cle, libelle in ETAPES_DELAIS]

    def groupes(registre):
        return sorted(
            ({'id': g['id'], 'nom': g['nom'], 'etapes': etapes(g['valeurs'])}
             for g in registre.values()), key=lambda g: g['nom'])

    retards = _dossiers_en_retard(leads, visites_base, company, aujourd_hui)

    return {
        'jours': jours,
        'du': timezone.localtime(debut).date().isoformat(),
        'au': aujourd_hui.isoformat(),
        'leads': len(leads_periode),
        'seuils': {
            'visite_non_validee_jours_ouvres': SEUIL_VISITE_NON_VALIDEE_JOURS_OUVRES,
            'validee_sans_devis_jours_ouvres': SEUIL_VALIDEE_SANS_DEVIS_JOURS_OUVRES,
            'lead_sans_visite_jours': SEUIL_LEAD_SANS_VISITE_JOURS,
        },
        'etapes': etapes(par_etape),
        'par_technicien': groupes(par_tech),
        'par_commercial': groupes(par_comm),
        'en_retard': retards[:LIMITE_LIGNES_EN_RETARD],
        'en_retard_total': len(retards),
    }


def jour_de_visite_dit_au_client(visite):
    """ACHT1924 — l'arrivée pointée ; sans elle, le jour noté à la visite
    seulement si une date prévue le confirme (``date_realisee`` postérieure à la
    date prévue, ou sans date prévue, n'est que le jour du geste « faite ») ;
    sinon ``None`` : aucune date plutôt que celle d'un clic."""
    from django.utils import timezone
    if visite.arrivee_le:
        return timezone.localtime(visite.arrivee_le).date()
    jour = timezone.localtime(visite.date_realisee).date()
    return jour if visite.date_prevue and visite.date_prevue >= jour else None


def date_visite_faite_du_lead(company, lead_id):
    """Jour (local) de la dernière visite technique RÉALISÉE du lead
    ``lead_id`` de ``company`` (non annulée, ``date_realisee`` posée), ou
    ``None`` (règle : ``jour_de_visite_dit_au_client``). Lue par la page
    publique du chantier (« Dernières nouvelles ») : une date, rien d'autre.
    Une requête, bornée par la société."""
    from .models import VisiteTerrain
    if not lead_id or company is None:
        return None
    visite = (VisiteTerrain.objects
              .filter(company=company, lead_id=lead_id, date_realisee__isnull=False)
              .exclude(statut=VisiteTerrain.Statut.ANNULEE)
              .order_by('-date_realisee').first())
    return jour_de_visite_dit_au_client(visite) if visite else None


def dernieres_visites_par_lead(company, lead_ids):
    """``{lead_id: instant}`` de la dernière visite technique réalisée
    (``date_realisee`` posée, non annulée) de chacun de ces leads de ``company`` : une
    requête. Lue par ``installations`` (« sans nouvelle depuis N jours »)."""
    from django.db.models import Max

    from .models import VisiteTerrain
    return dict(VisiteTerrain.objects
                .filter(company=company, lead_id__in=list(lead_ids),
                        date_realisee__isnull=False)
                .exclude(statut=VisiteTerrain.Statut.ANNULEE)
                .values('lead_id').annotate(d=Max('date_realisee'))
                .values_list('lead_id', 'd'))


def visites_realisees(company):
    """Les visites techniques RÉALISÉES de ``company`` (``date_realisee``
    posée, non annulée). Lue aussi par la liste des leads du CRM (L5F-298)."""
    from .models import VisiteTerrain
    return (VisiteTerrain.objects
            .filter(company=company, date_realisee__isnull=False)
            .exclude(statut=VisiteTerrain.Statut.ANNULEE))
