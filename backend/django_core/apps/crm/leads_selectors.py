"""Lectures d'intake (SPL84, scission de `selectors.py`) : normalisation et
dédoublonnage, premier contact et SLA, profilage progressif.

Déplacement pur ; `apps.crm.selectors` ré-exporte chaque nom (frontière
inter-apps). N'importe jamais `.selectors` au niveau module.
"""
import datetime

from .cadence_selectors import (
    _mediane,
)
import logging
import re

logger = logging.getLogger(__name__)

#: L5F-062 — un numéro tapé : chiffres et séparateurs usuels, « + » en tête.
_FORME_NUMERO = re.compile(r'\+?[\d\s().\-/]+')
#: Un numéro marocain normalisé (``normalize_phone``) compte 9 chiffres.
_CHIFFRES_NUMERO = 9


def _q_texte(terme, champs):
    """L5F-061 — ``terme`` dans l'un des ``champs``, tel quel ou accents
    retirés des deux côtés par la table de ``core.recherche_fts``."""
    from django.db.models import Q
    from django.db.models.lookups import IContains

    from core.recherche_fts import _texte_normalise, sans_accents

    simple = sans_accents(terme)
    condition = Q()
    for champ in champs:
        condition |= (Q(**{f'{champ}__icontains': terme})
                      | Q(IContains(_texte_normalise(champ), simple)))
    return condition


def _cle_numero_cherche(texte):
    """L5F-062 — la clé normalisée de ``texte`` s'il s'écrit comme un numéro,
    sinon ``''`` (tronquée comme les colonnes ``*_normalise``)."""
    if not _FORME_NUMERO.fullmatch(texte):
        return ''
    return normalize_phone_key(texte)[:20]


def _q_numero(cle):
    """L5F-062 — téléphone OU WhatsApp. Numéro complet : contenu dans la
    colonne (indicatif étranger devant, second numéro derrière). Plus court :
    égalité seulement, jamais un morceau de numéro."""
    from django.db.models import Q

    if not cle:
        return Q()
    mode = 'contains' if len(cle) >= _CHIFFRES_NUMERO else 'exact'
    return (Q(**{f'phone_normalise__{mode}': cle})
            | Q(**{f'whatsapp_normalise__{mode}': cle}))


def q_recherche_leads(termes, champs):
    """Lot S19 — la condition de ``?search=`` sur les leads : chaque terme doit
    se trouver dans l'un des ``champs`` (tous les ordres du nom conviennent).

    ``champs`` = ceux que l'appelant a le DROIT de chercher : sans
    ``telephone`` (rôle privé de ``client_pii_voir``), aucune colonne de numéro
    n'est lue, ni en entier ni en partie. Ne borne ni société ni portée :
    c'est le queryset filtré qui les porte."""
    numeros = 'telephone' in champs
    phrase = ' '.join(termes)
    cle = _cle_numero_cherche(phrase) if numeros else ''
    if len(cle) >= _CHIFFRES_NUMERO:
        # Un numéro entier se cherche d'un bloc : ses paires prises une à une
        # ramèneraient les numéros qui ont les mêmes dans un autre ordre.
        return _q_texte(phrase, champs) | _q_numero(cle)
    condition = None
    for terme in termes:
        un_terme = _q_texte(terme, champs)
        if numeros:
            un_terme |= _q_numero(_cle_numero_cherche(terme))
        condition = un_terme if condition is None else condition & un_terme
    return condition | _q_numero(cle)


def normalize_phone_key(value):
    """ADSENG-ODOO — Clé téléphone normalisée EXPOSÉE aux autres apps.

    Point d'entrée cross-app SANCTIONNÉ (jamais un import de
    ``apps.crm.services`` ou ``apps.crm.models`` depuis une autre app) : délègue
    à la MÊME normalisation QW10 (``services.normalize_phone``) que celle
    utilisée par ``reconciliation_lead_rows`` (``phone_key``) et l'import Odoo.

    Sert au connecteur Odoo lecture-seule d'``apps.adsengine`` : un numéro de
    téléphone Odoo (``+212…``) passé ici produit EXACTEMENT la même clé que le
    ``phone_key`` d'un lead Meta capturé par l'ERP, donc les deux se rapprochent
    (matching signature ↔ campagne). Lecture pure, aucun accès base."""
    from . import leads_doublons
    return leads_doublons.normalize_phone(value)


def normalize_email_key(value):
    """NTDATA17 — clé email normalisée EXPOSÉE aux autres apps.

    Même point d'entrée sanctionné que :func:`normalize_phone_key` : délègue à
    ``services.normalize_email`` pour qu'une autre app (la qualité de données,
    par exemple) rapproche EXACTEMENT comme le CRM, sans importer ni
    ``crm.services`` ni ``crm.models``. Lecture pure, aucun accès base."""
    from . import leads_doublons
    return leads_doublons.normalize_email(value)


def normalize_name_key(nom, prenom=None, societe=None):
    """NTDATA17 — clé de NOM normalisée EXPOSÉE aux autres apps.

    Délègue à ``services.normalize_name`` (accents retirés, minuscules, mots
    triés, ponctuation écrasée). Rend une chaîne VIDE quand le nom est trop
    court pour rapprocher quoi que ce soit — c'est la garde du CRM, et elle
    doit valoir pour tous ses lecteurs. Lecture pure, aucun accès base."""
    from . import leads_doublons
    return leads_doublons.normalize_name(nom, prenom, societe)


def find_lead_id_by_phone(company, phone, *, archives=False):
    """ADSDEEP24 — id du lead vivant de ``company`` dont le téléphone (ou
    WhatsApp) correspond au numéro donné, normalisé via la MÊME clé QW10 que
    ``normalize_phone_key``, ou None.

    Point d'entrée cross-app LECTURE SEULE pour ``apps.adsengine`` (le webhook
    WhatsApp Cloud API CTWA rattache une conversation entrante au lead par
    téléphone) — jamais un import de ``apps.crm.models`` côté adsengine. Renvoie
    le lead le plus récemment créé en cas de doublon ; None si le numéro est
    vide ou introuvable."""
    from django.db.models import Q

    from . import leads_doublons
    from .models import Lead

    key = leads_doublons.normalize_phone(phone)[:20]
    if not key:
        return None
    # ACVI20 — colonnes indexées (QW10, ACRM32), jamais la table en Python.
    leads = Lead.objects.filter(
        Q(phone_normalise=key) | Q(whatsapp_normalise=key), company=company)
    if not archives:
        leads = leads.filter(is_archived=False)
    return leads.order_by('-id').values_list('id', flat=True).first()


# DC13 — localisation chantier : lead d'abord, sinon repli sur le client ──────

# YLEAD14 — Recyclage des leads non travaillés (SLA speed-to-lead) ───────────

def leads_sla_depasse(company, now=None, seuil_heures=None, leads=None):
    """YLEAD14 — Leads NEW non contactés au-delà du SLA (réutilise FG28).

    Même logique que l'action LECTURE-SEULE ``LeadViewSet.sla_breach`` :
    ``stage=NEW``, ``first_contacted_at`` NULL, créés il y a plus de
    ``seuil_heures`` heures (le seuil configuré société, ``services.
    lead_sla_hours``, si non fourni). ``now`` est injectable (tests
    déterministes) ; ``seuil_heures=0`` (SLA désactivé) renvoie un queryset
    vide — comportement identique au filtre existant. Lecture seule.

    L5F-019 — un lead perdu ou « ne plus contacter » n'attend personne : il
    est écarté, comme dans ``escalader_premier_contact``.

    L5S-256 — ``leads`` : le queryset à filtrer (la portée de l'appelant), au
    lieu de tous les leads. La règle s'y pose directement, jamais par un
    ``pk__in`` qui rejoindrait la table à elle-même.
    """
    from django.utils import timezone as _timezone
    import datetime as _dt

    from .models import Lead
    from .leads_premier_contact import lead_sla_hours as _get_sla_hours

    now = now or _timezone.now()
    if seuil_heures is None:
        seuil_heures = _get_sla_hours(company)
    if not seuil_heures:
        return Lead.objects.none()

    cutoff = now - _dt.timedelta(hours=seuil_heures)
    return (Lead.objects if leads is None else leads).filter(
        company=company,
        is_archived=False,
        stage='NEW',
        first_contacted_at__isnull=True,
        date_creation__lte=cutoff,
        perdu=False,
        ne_plus_contacter=False,
    ).order_by('date_creation')


def resume_leads_sla(qs, limite):
    """L5F-278 — ``(ids, lignes)`` d'un queryset de leads hors délai déjà
    filtré et trié : tous les ids, et ``{id, nom, date_creation}`` pour les
    ``limite`` premiers. Une seule requête, aucune fiche chargée ; ``nom`` et
    ``date_creation`` sortent comme dans ``LeadSerializer``."""
    from rest_framework.serializers import DateTimeField

    lus = list(qs.select_related(None).prefetch_related(None).values_list(
        'pk', 'nom', 'date_creation'))
    formater = DateTimeField().to_representation
    lignes = [{'id': pk, 'nom': nom, 'date_creation': formater(cree)}
              for pk, nom, cree in lus[:limite]]
    return [pk for pk, _, _ in lus], lignes


# QW4 — Rappels demandés (contact_preference=phone_ok) non actionnés ─────────

#: N2 — la fenêtre sur laquelle court le SLA d'un RAPPEL demandé : un rappel
#: est un appel téléphonique, il ne se rattrape qu'aux heures d'appel.
CANAL_RAPPEL_SLA = 'appel'


def leads_callback_sla_depasse(company, now=None, seuil_heures=None):
    """QW4 — Rappels demandés (``contact_preference=phone_ok``) non actionnés
    (``first_contacted_at`` NULL) au-delà du SLA rappel, plus serré que le SLA
    générique (``services.callback_sla_hours``). Même patron LECTURE SEULE que
    ``leads_sla_depasse`` — ``now``/``seuil_heures`` injectables (tests
    déterministes) ; ``seuil_heures=0`` (SLA désactivé) renvoie un queryset
    vide. N'exige PAS ``stage=NEW`` : un rappel peut être demandé à n'importe
    quelle étape (rule #2 — la préférence de contact n'est pas liée au
    funnel).

    QX15 — l'horloge SLA mesure depuis ``contact_preference_set_at`` (quand
    la préférence a été POSÉE), avec repli sur ``date_creation`` pour les
    leads dont la préférence a été posée avant l'ajout de ce champ (NULL).
    Sans ce correctif, un VIEUX lead dont le rappel est demandé MAINTENANT
    apparaissait instantanément « SLA rompu » (mesuré depuis sa création).

    N2 (décision fondateur du 25/09/2026) — le délai se compte en TEMPS OUVRÉ
    sur la fenêtre d'APPEL de la société (``horaires.echeance_en_temps_ouvre``,
    canal ``appel`` : un rappel est un coup de téléphone). Un rappel promis un
    vendredi à 18 h n'est plus « en retard » le samedi matin : ses heures ne
    courent qu'aux heures d'appel. Le filtre calendaire est gardé en
    PRÉ-FILTRE (une échéance ouvrée n'est jamais plus tôt que l'échéance
    calendaire), le temps ouvré tranche ensuite. Renvoie toujours un
    queryset."""
    from django.db.models.functions import Coalesce
    from django.db.models import F
    from django.utils import timezone as _timezone
    import datetime as _dt

    from . import horaires
    from .models import Lead
    from .leads_premier_contact import callback_sla_hours as _get_callback_sla_hours

    now = now or _timezone.now()
    if seuil_heures is None:
        seuil_heures = _get_callback_sla_hours(company)
    if not seuil_heures:
        return Lead.objects.none()

    delai = _dt.timedelta(hours=seuil_heures)
    cutoff = now - delai
    candidats = Lead.objects.filter(
        company=company,
        is_archived=False,
        contact_preference=Lead.ContactPreference.PHONE_OK,
        first_contacted_at__isnull=True,
    ).annotate(
        _sla_clock=Coalesce(F('contact_preference_set_at'), F('date_creation')),
    ).filter(
        _sla_clock__lte=cutoff,
    ).values_list('pk', '_sla_clock')
    en_retard = []
    with horaires.cache_local():
        for pk, horloge in candidats:
            try:
                echeance = horaires.echeance_en_temps_ouvre(
                    horloge, delai, company, canal=CANAL_RAPPEL_SLA)
            except Exception:  # noqa: BLE001 — repli calendaire, jamais muet (D-ENF22-BLE001)
                logger.warning('%s : échec ignoré (dégradé)', 'leads_callback_sla_depasse', exc_info=True)
                echeance = horloge + delai
            if echeance <= now:
                en_retard.append(pk)
    return Lead.objects.filter(pk__in=en_retard).order_by('date_creation')


# ── PUB68 — SLA première réponse (répondre <1 min ≈ ×4-5 conversion) ────────

def leads_meta_sla_depasse(company, now=None, seuil_heures=None):
    """PUB68 — Sous-ensemble META (``META_ADS``/``WHATSAPP_CTWA``) de
    ``leads_sla_depasse`` (YLEAD14, RÉUTILISÉ — même SLA configuré société
    ``services.lead_sla_hours``, jamais un seuil dupliqué) : leads Meta
    encore sans premier contact au-delà du SLA — le dénominateur de
    l'alerte PUB68 (« lead Meta sans premier contact »). Lecture seule."""
    from .models import Lead

    base = leads_sla_depasse(company, now=now, seuil_heures=seuil_heures)
    return base.filter(
        canal__in=[Lead.Canal.META_ADS, Lead.Canal.WHATSAPP_CTWA])


def leads_response_time_rows(company):
    """PUB68 — Temps de première réponse (minutes) par lead RÉELLEMENT
    contacté (``first_contacted_at`` non nul), avec les clés d'attribution
    déjà utilisées par ``attribution_lead_rows`` (ADSENG6 — ``meta_ad_id``/
    ``utm_content``) pour que l'appelant résolve l'ad. Un lead jamais
    contacté est ABSENT (jamais un temps de réponse infini/0 fabriqué).
    Lecture seule, scopée société, leads vivants."""
    from .models import Lead

    rows = []
    qs = (Lead.objects
          .filter(company=company, is_archived=False,
                  first_contacted_at__isnull=False)
          .only('id', 'meta_ad_id', 'utm_content', 'date_creation',
                'first_contacted_at'))
    for lead in qs:
        delta_minutes = (
            (lead.first_contacted_at - lead.date_creation).total_seconds()
            / 60.0)
        if delta_minutes < 0:
            continue
        rows.append({
            'id': lead.id,
            'meta_ad_id': lead.meta_ad_id or '',
            'utm_content': lead.utm_content or '',
            'response_minutes': delta_minutes,
        })
    return rows


#: MRY19 — l'heure que promet « rappelé le lendemain matin ».
HEURE_RAPPEL_DU_MATIN = datetime.time(9, 30)


def _limite_rappel_du_matin(creation, company):
    """L'instant limite pour qu'un lead de nuit compte comme rappelé le matin.

    9 h 30 du PROCHAIN JOUR OUVRÉ suivant l'arrivée — sauf pour un lead arrivé
    un jour ouvré AVANT l'ouverture (par exemple 07 h 00), auquel cas c'est
    9 h 30 le JOUR MÊME : il n'a pas de nuit à attendre. Les jours ouvrés et
    les fériés viennent de ``notifications.calendar_utils``, source unique.
    """
    from . import horaires

    local = creation.astimezone(horaires.CASABLANCA)
    fenetre = horaires.fenetre_du_jour(local.date(), company)
    if fenetre is not None and local.time() < fenetre[0]:
        jour = local.date()
    else:
        jour = horaires.prochain_jour_ouvre(
            local.date() + datetime.timedelta(days=1), company)
    return datetime.datetime.combine(
        jour, HEURE_RAPPEL_DU_MATIN, tzinfo=horaires.CASABLANCA)


def kpi_premier_contact(company, *, jours=30, objectif_min=None, user=None):
    """MRY19 — « rappelé en moins de N minutes OUVRÉES » — forme
    `kpi_premier_contact` (contrat MRY25).

    Trois décisions qui font que ce chiffre veut dire quelque chose :

    * les minutes sont OUVRÉES (``horaires.minutes_ouvrees_entre``) — un lead
      arrivé vendredi 21 h et rappelé lundi 08:32 vaut 2 minutes, pas 60
      heures. Un KPI d'objectif bâti sur les seules minutes calendaires
      serait faux à charge et ininterprétable — CAD88 les AJOUTE à côté
      (``mediane_minutes_calendaires``) sans toucher à celle-ci : l'ouvrée
      dit si la promesse est tenue, la calendaire ce que le client a vécu ;
    * seuls les leads ``OS_NATIVE`` comptent : les 930 leads du miroir Odoo ne
      sont pas des demandes que Meryem doit rappeler ;
    * ``null`` PARTOUT dès que ``nb_leads == 0`` — jamais un 0 %, jamais une
      médiane fabriquée sur zéro ligne.

    « Leads de nuit » = arrivés HORS fenêtre d'appel ; « rappelés avant 9 h 30 »
    = ceux d'entre eux rappelés avant 09:30 du PROCHAIN JOUR OUVRÉ suivant leur
    arrivée. La DATE compte autant que l'heure : un lead arrivé lundi 23 h et
    rappelé jeudi 08:00 passait pour « rappelé avant 9 h 30 » alors qu'il avait
    dormi deux jours — la promesse mesurée était « le lendemain matin », pas
    « un matin ».
    """
    from django.utils import timezone

    from . import horaires
    from .models import Lead

    if objectif_min is None:
        objectif_min = _objectif_premier_contact(company)
    depuis = timezone.now() - datetime.timedelta(days=int(jours))
    # L5F-076 (Reda, 27/12/2026) — ``user`` : seulement les leads que son rôle
    # lui montre ; ``portee`` le dit à l'écran.
    visibles, portee = Lead.objects.all(), 'equipe'
    if user is not None:
        from authentication.scoping import visible_user_ids

        from .portee_selectors import portee_leads
        visibles = portee_leads(visibles, user)
        if visible_user_ids(user) is not None:
            portee = 'vos_leads'
    leads = (visibles
             .filter(company=company, is_archived=False,
                     source=Lead.Source.OS_NATIVE,
                     date_creation__gte=depuis)
             # CAD119 — `date_creation_origine` est chargée pour que
             # `Lead.date_origine` réponde sans une requête par lead : un KPI
             # de délai se compte depuis la naissance du dossier, jamais
             # depuis l'heure d'une synchronisation.
             .only('id', 'date_creation', 'date_creation_origine',
                   'first_contacted_at'))

    minutes = []
    # CAD88 — la MÊME attente, comptée en calendrier : ce que le client a
    # vécu. L'objectif reste l'ouvré (colonne inchangée) ; cette seconde
    # colonne existe pour qu'un lead du vendredi soir traité lundi ne
    # s'affiche plus « conforme » et rien d'autre.
    minutes_calendaires = []
    nb_leads = 0
    nb_nuit = 0
    nb_nuit_rappeles = 0
    # ACVI79 — profil et jours ouvrés lus une fois, pas une fois par lead.
    with horaires.cache_local():
        for lead in leads:
            nb_leads += 1
            # CAD119 — `date_origine` = la date du système d'origine si on la
            # connaît, sinon celle de l'insertion ici.
            naissance = lead.date_origine
            de_nuit = not horaires.est_dans_fenetre(naissance, company)
            if de_nuit:
                nb_nuit += 1
            if lead.first_contacted_at is None:
                continue
            minutes.append(horaires.minutes_ouvrees_entre(
                naissance, lead.first_contacted_at, company))
            minutes_calendaires.append(horaires.minutes_calendaires_entre(
                naissance, lead.first_contacted_at))
            if de_nuit and lead.first_contacted_at <= _limite_rappel_du_matin(
                    naissance, company):
                nb_nuit_rappeles += 1

    if not nb_leads:
        return {
            'objectif_minutes': objectif_min,
            'nb_leads': 0,
            'nb_sous_objectif': None,
            'pct_sous_objectif': None,
            'mediane_minutes_ouvrees': None,
            # CAD88 — la colonne « vécue par le client », à côté de l'ouvrée.
            'mediane_minutes_calendaires': None,
            'nb_nuit_rappeles_avant_930': None,
            'nb_nuit': 0,
            'portee': portee,
        }
    sous = sum(1 for m in minutes if m <= objectif_min)
    return {
        'objectif_minutes': objectif_min,
        'nb_leads': nb_leads,
        'nb_sous_objectif': sous,
        'pct_sous_objectif': round(100.0 * sous / nb_leads, 1),
        'mediane_minutes_ouvrees': _mediane(minutes),
        'mediane_minutes_calendaires': _mediane(minutes_calendaires),
        'nb_nuit_rappeles_avant_930': nb_nuit_rappeles,
        'nb_nuit': nb_nuit,
        'portee': portee,
    }


def _objectif_premier_contact(company):
    """Objectif de la société (défaut 5 minutes ouvrées, MRY8)."""
    try:
        from apps.parametres.models import CompanyProfile
        profil = CompanyProfile.objects.filter(company=company).first()
        valeur = getattr(profil, 'premier_contact_objectif_min', None)
        return int(valeur) if valeur is not None else 5
    except Exception:  # noqa: BLE001 — défaut assumé (D-ENF22-BLE001)
        logger.warning('%s : échec ignoré (dégradé)', '_objectif_premier_contact', exc_info=True)
        return 5


def lead_merge_fields(company, lead_id):
    """XMKT8 — Champs LECTURE SEULE d'un lead pour la substitution de
    variables de fusion dans une campagne marketing (module marketing de
    compta, jamais d'import direct de ``apps.crm.models``). Renvoie ``None``
    si le lead n'appartient pas à la société (jamais d'accès cross-tenant).

    Ne renvoie JAMAIS ``prix_achat`` ni aucune donnée interne — uniquement
    les champs de contact/adresse déjà publics dans la fiche lead.
    """
    from .models import Lead
    lead = Lead.objects.select_related('owner').filter(
        pk=lead_id, company=company).first()
    if lead is None:
        return None
    proprietaire = ''
    if lead.owner_id:
        proprietaire = lead.owner.get_full_name() or lead.owner.username
    return {
        'prenom': lead.prenom or '',
        'nom': lead.nom or '',
        'ville': lead.ville or '',
        'societe': lead.societe or '',
        'proprietaire_lead': proprietaire,
    }


# ── XMKT36 — Identifiants de contact pour l'export d'audience Meta ─────────

def lead_contact_identifiers(company, lead_ids):
    """XMKT36 — email/téléphone LECTURE SEULE des leads d'un segment, pour le
    hash SHA-256 côté serveur (module marketing de compta, jamais d'import
    direct de ``apps.crm.models``). Scopé société : un id hors société est
    ignoré.
    Ne renvoie JAMAIS aucune donnée interne (prix_achat/marge inexistants
    ici) — uniquement les identifiants de contact déjà publics de la fiche."""
    from .models import Lead
    if not lead_ids:
        return []
    # ACRM56 (D-ACRM-5 (1)=(a)) — jamais d'identifiant d'un lead opposé
    # (audience Meta, graine lookalike).
    rows = Lead.objects.filter(
        company=company, id__in=list(lead_ids), ne_plus_contacter=False,
    ).values('email', 'telephone', 'whatsapp')
    return [
        {'email': r['email'] or '', 'telephone': r['telephone'] or r['whatsapp'] or ''}
        for r in rows
    ]


def telephones_cibles_activites(company, lead_ids=(), client_ids=()):
    """ERR-PERF-CRM-N1 — ``{('lead', id) | ('client', id): téléphone}`` EN LOT,
    pour ``records.ActivitySerializer.target_phone`` sur une liste (« Ma
    file ») : DEUX requêtes au plus au lieu d'une par activité. MÊMES règles
    que l'appel unitaire : lead = ``lead_contact_identifiers`` (société, jamais
    un lead opposé, ``telephone`` sinon ``whatsapp``), client =
    ``get_company_client`` (société) ; absent de la carte ⇔ ``None``."""
    from .clients_selectors import client_base_qs
    from .models import Lead
    out = {}
    if lead_ids:
        for r in Lead.objects.filter(
                company=company, id__in=list(lead_ids),
                ne_plus_contacter=False).values('id', 'telephone', 'whatsapp'):
            out[('lead', r['id'])] = r['telephone'] or r['whatsapp'] or None
    if client_ids:
        for cid, tel in client_base_qs(company).filter(
                pk__in=list(client_ids)).values_list('id', 'telephone'):
            out[('client', cid)] = tel or None
    return out


def existing_lead_emails(company, emails):
    """NTAPI27 — sous-ensemble de ``emails`` déjà présent comme
    ``Lead.email`` pour ``company``. Sélecteur de LECTURE pour
    ``apps.publicapi`` (seed idempotent du bac à sable API) : jamais
    d'import direct de ``Lead`` hors de ``crm``."""
    from .models import Lead

    emails = [e for e in (emails or []) if e]
    if not emails:
        return set()
    return set(
        Lead.objects.filter(company=company, email__in=emails)
        .values_list('email', flat=True)
    )


# ── NTMKT17 — Progressive profiling (formulaire public d'intake) ───────────

_PROGRESSIVE_PROFILING_STANDARD_FIELDS = (
    'nom', 'prenom', 'societe', 'email', 'telephone', 'ville',
)


def lead_known_field_codes(company, *, phone=None, email=None):
    """NTMKT17 — codes de champs DÉJÀ CONNUS pour le lead le plus RÉCENT
    correspondant à ``phone`` OU ``email`` normalisés (dédup QJ8 existante,
    ``services.find_duplicates_by_contact``).

    Renvoie ``None`` si aucun lead ne correspond (visiteur inconnu — le
    formulaire public reste inchangé, comportement actuel). Sinon un
    ``set`` des codes déjà renseignés parmi les champs standards
    (nom/prenom/societe/email/telephone/ville, non vides) et les clés non
    vides de ``custom_data``. Lecture seule."""
    from .leads_doublons import find_duplicates_by_contact

    matches = find_duplicates_by_contact(company, phone=phone, email=email)
    if not matches:
        return None
    lead = matches[0]
    connus = {
        code for code in _PROGRESSIVE_PROFILING_STANDARD_FIELDS
        if getattr(lead, code, None)
    }
    for code, valeur in (lead.custom_data or {}).items():
        if valeur not in (None, '', False):
            connus.add(code)
    return connus


def lead_ids_by_contact(company, *, email=None, phone=None):
    """AUD620 — ids des leads d'une société joignables à cet e-mail OU ce
    téléphone (saisie libre acceptée, mêmes normaliseurs que la détection de
    doublons QJ8). Lecture seule, scopée société.

    Sert au chemin de DÉSINSCRIPTION marketing (loi 09-08/CNDP) : le
    destinataire qui clique « ne plus me contacter » n'est connu que par son
    adresse ou son numéro ; il faut le rattacher à ses leads pour le sortir de
    ses séquences/journeys actifs. Renvoie ``[]`` si rien ne correspond —
    l'appelant se contente alors de la liste de suppression.
    """
    from .leads_doublons import find_duplicates_by_contact

    if not email and not phone:
        return []
    return [
        lead.pk
        for lead in find_duplicates_by_contact(
            company, email=email, phone=phone)
    ]


def lead_ids_par_identifiant(company, identifiant):
    """NTGRC8 — ids des ``Lead`` de la société correspondant à une PERSONNE.

    Pendant de :func:`client_ids_par_identifiant` pour les leads, utilisé par
    la mise sous séquestre transverse (``grc``) : elle doit pouvoir désigner
    « tous les leads de cette personne » SANS importer ``apps.crm.models``.
    Le téléphone passe par la colonne NORMALISÉE indexée (QW10) — jamais un
    scan Python de toute la table des leads.
    """
    from .models import Lead
    from .leads_doublons import normalize_email, normalize_phone

    if company is None or not (identifiant or '').strip():
        return []

    email = normalize_email(identifiant)
    phone = normalize_phone(identifiant)
    qs = Lead.all_objects.filter(company=company)  # ASUP8 — corbeille comprise

    ids = set()
    if email:
        ids.update(qs.filter(email__iexact=email).values_list('id', flat=True))
    if phone:
        ids.update(
            qs.filter(phone_normalise=phone).values_list('id', flat=True))
    return sorted(ids)


# ── CAD-I ── CAD93 ──────────────────────────────────────────────────────────
def doublons_foyer_probables(company, *, include_archived=False):
    """Les clusters rapprochés par l'ADRESSE ou le POINT GPS, et rien d'autre.

    Deux fiches qui partagent un téléphone sont probablement la MÊME
    personne ; deux fiches qui ne partagent que l'adresse sont probablement
    deux personnes du MÊME FOYER — et c'est une décision différente pour le
    commercial : on ne fusionne pas un père et son fils, on choisit qui
    reçoit la cadence. Cette lecture isole donc le second cas.

    Lecture seule, bornée à ``company``. Chaque entrée porte l'indice qui
    l'explique ; rien n'est fusionné, jamais, sans le geste humain de
    l'atelier doublons.
    """
    from .leads_doublons import cluster_match_keys, find_duplicate_clusters

    #: Les seules clés qui parlent de LIEU. Un cluster qui partage aussi un
    #: téléphone, un e-mail ou un nom n'est pas un « même foyer » : c'est un
    #: doublon ordinaire, déjà rendu par l'atelier.
    cles_de_lieu = {'adresse', 'gps'}

    sorties = []
    clusters, _ = find_duplicate_clusters(
        company, include_archived=include_archived)
    for groupe in clusters:
        cles = set(cluster_match_keys(groupe))
        if not cles or not cles.issubset(cles_de_lieu):
            continue
        sorties.append({
            'indices': sorted(cles),
            'membres': [
                {'id': lead.id, 'nom': lead.nom or '',
                 'prenom': lead.prenom or '', 'ville': lead.ville or '',
                 'telephone': lead.telephone or ''}
                for lead in groupe
            ],
        })
    return sorties


# -- CADV2 -- predicat unique de « lead compte » ------------------------------
#: Etiquette qui marque une fiche interne / de test (posee par CADV63).
TAG_TEST = 'test'


def q_lead_compte():
    """Q des leads A COMPTER dans les chiffres du funnel.

    Exclut les fiches « ne plus contacter » et celles etiquetees ``test``
    (``Lead.tags`` est un texte libre separe par des virgules : l'etiquette
    est comparee en entier, jamais en sous-chaine). Seule definition de
    « compte » : les tuiles KPI s'y appuient.
    """
    from django.db.models import Q

    motif = r'(^|,) *%s *(,|$)' % TAG_TEST
    return ~Q(ne_plus_contacter=True) & ~Q(tags__iregex=motif)


def compteurs_leads(leads, company, user, *, canal=None,
                    type_installation=None, ville=None, archived=None):
    """L5F-022 — les nombres exacts de la liste des leads, comptés par le
    serveur. ``leads`` = le queryset de la liste (société, portée du rôle
    et responsable demandé déjà appliqués) ; ``archived`` se lit comme sur la liste (``all``,
    ``only``, sinon les actifs).

    L5F-024 — ``canal``, ``type_installation`` et
    ``ville`` (casse ignorée) restreignent TOUS les nombres ; vide = absent.

    « En retard » et « aujourd'hui » ne sont pas recalculés ici : ce sont les
    portées ``overdue`` et ``today`` de ``cadence_selectors.relances_du_jour``
    (jamais un lead archivé). ``archives`` compte les archivés quel que soit
    ``archived`` ; les autres nombres portent sur les leads de ``total``.

    ``fiches_masquees`` : les fiches que la vue « À traiter » ne montre pas —
    archivée, Froid, Signé, perdue ou « ne plus contacter » — chacune comptée
    UNE fois ; comme ``archives``, quel que soit ``archived``.
    ``perdus_ou_opposes`` : ce que masque toute autre vue, parmi les leads de
    ``total`` ; une fiche qui est les deux compte UNE fois.
    """
    from django.db.models import Count, Q

    from .cadence_selectors import relances_du_jour
    from .stages import COLD, SIGNED, STAGES

    # Le queryset lui-même, jamais rejoint à sa propre table : sans statistiques
    # à jour, PostgreSQL croisait alors chaque lead avec tous les autres.
    base = leads.order_by()
    if canal:
        base = base.filter(canal=canal)
    if type_installation:
        base = base.filter(type_installation=type_installation)
    if ville and ville.strip():
        base = base.filter(ville__iexact=ville.strip())
    if archived == 'only':
        liste = Q(is_archived=True)
    elif archived == 'all':
        liste = Q(pk__isnull=False)
    else:
        liste = Q(is_archived=False)

    def compte(q):
        return Count('pk', filter=liste & q)

    def echus(scope):
        return Q(pk__in=relances_du_jour(
            company, user, scope=scope).values('pk'))

    # Une seule requête d'agrégats, quel que soit le nombre de leads.
    nombres = base.aggregate(
        total=Count('pk', filter=liste),
        archives=Count('pk', filter=Q(is_archived=True)),
        fiches_masquees=Count('pk', filter=(
            Q(is_archived=True) | Q(perdu=True) | Q(ne_plus_contacter=True)
            | Q(stage__in=(COLD, SIGNED)))),
        perdus=compte(Q(perdu=True)),
        opposes=compte(Q(ne_plus_contacter=True)),
        perdus_ou_opposes=compte(Q(perdu=True) | Q(ne_plus_contacter=True)),
        sans_responsable=compte(Q(owner__isnull=True)),
        en_retard=compte(echus('overdue')),
        aujourdhui=compte(echus('today')),
        **{f'etape_{etape}': compte(Q(stage=etape)) for etape in STAGES})
    par_etape = {etape: nombres.pop(f'etape_{etape}') for etape in STAGES}
    return {'total': nombres.pop('total'), 'par_etape': par_etape, **nombres}


def trier_retards_dabord(leads, company):
    """L5F-188 — le groupe « En retard » de ``trier_par_urgence``, puis tous
    les autres, chacun dans l'ordre par défaut de la liste : « Par étape » lit
    la liste page après page sans qu'un retard s'insère au-dessus des cartes
    déjà montrées. Renvoie ``(queryset, seuil)``, comme lui."""
    from django.db.models import Case, IntegerField, Value, When

    leads, seuil = trier_par_urgence(leads, company)
    return leads.order_by(
        Case(When(_urg_rang=0, then=Value(0)), default=Value(1),
             output_field=IntegerField()),
        '-date_creation', 'id'), seuil


def etape_depuis_par_lead(lead_ids):
    """``{id de lead: date du mouvement qui l'a mis à son étape}``, en UNE
    requête : la seule lecture de l'ancienneté d'étape (liste et fiche). Un
    lead sans mouvement est absent : son ancienneté part de sa création.

    Un geste annulé n'a pas eu lieu : ni l'avance défaite ni la ligne qui la
    défait (``CORPS_ANNULATION_AVANCE``) ne comptent. L'annulation ramène à
    l'``old_value`` du premier mouvement du geste, qui peut en porter deux."""
    from .cadence_touche import CORPS_ANNULATION_AVANCE
    from .models import LeadActivity

    suites = {}
    for lead_id, le, avant, apres, corps in (
            LeadActivity.objects
            .filter(lead_id__in=list(lead_ids),
                    kind=LeadActivity.Kind.MODIFICATION, field='stage')
            .order_by('lead_id', 'created_at', 'pk')
            .values_list('lead_id', 'created_at', 'old_value', 'new_value',
                         'body')):
        suite = suites.setdefault(lead_id, [])
        defait = None
        if corps == CORPS_ANNULATION_AVANCE:
            defait = next((i for i in reversed(range(len(suite)))
                           if suite[i][1] == apres), None)
        if defait is None:
            suite.append((le, avant))
        else:
            del suite[defait:]
    return {lead_id: suite[-1][0] for lead_id, suite in suites.items() if suite}


def trier_par_urgence(leads, company, aujourd_hui=None):
    """L5F-311 — ``leads`` (le queryset de la liste, déjà annoté par
    ``annoter_prochaine_touche``) rangé « la plus urgente d'abord », dans
    l'ordre que l'écran calcule (``frontend/src/pages/crm/leads/views/
    groupesUrgence.js``) : En retard, Aujourd'hui, Rien de prévu, Plus tard,
    puis les fiches hors « À traiter » (Froid, Signé, perdues, archivées).
    Dans un groupe : l'échéance la plus ancienne d'abord, puis la fiche la
    plus récente. Renvoie ``(queryset, seuil)`` ; ``seuil`` est le seuil de
    retard déjà lu (``controle_suivi.seuil_retard``), à remettre au
    sérialiseur pour qu'il ne le relise pas.

    Le jour est celui du Maroc (``core.dates.aujourd_hui_local``) ; l'heure
    d'une touche se lit à l'heure du Maroc, comme à l'écran.
    """
    from django.contrib.contenttypes.models import ContentType
    from django.db.models import (
        Case, CharField, F, Func, IntegerField, OuterRef, Q, Subquery, Value,
        When)
    from django.db.models.functions import (
        Coalesce, Collate, Least, TruncDate)

    from apps.records.models import Activity
    from core.dates import FUSEAU_METIER, TZ_METIER, aujourd_hui_local

    from .controle_suivi import seuil_retard
    from .models import Lead
    from .stages import COLD, SIGNED

    jour = aujourd_hui or aujourd_hui_local()
    seuil = seuil_retard(company, jour)

    def texte(expression, gabarit):
        # Classement « C » : octet par octet, comme les chaînes de l'écran.
        return Collate(Func(expression, template=gabarit,
                            output_field=CharField()), 'C')

    activite = Subquery(
        Activity.objects.filter(
            content_type=ContentType.objects.get_for_model(Lead),
            object_id=OuterRef('pk'), done=False, due_date__isnull=False,
        ).order_by('due_date').values('due_date')[:1])
    leads = leads.annotate(
        _urg_activite=activite,
        _urg_jour_touche=TruncDate('prochaine_touche_at', tzinfo=TZ_METIER),
    ).annotate(
        _urg_jour=Least('relance_date', '_urg_activite', '_urg_jour_touche'),
        # « AAAA-MM-JJ » pour un jour, « AAAA-MM-JJ HH:MM » pour une touche :
        # un jour sans heure passe avant les heures du même jour.
        _urg_cle=Least(
            texte(F('relance_date'), "to_char(%(expressions)s, 'YYYY-MM-DD')"),
            texte(F('_urg_activite'), "to_char(%(expressions)s, 'YYYY-MM-DD')"),
            texte(F('prochaine_touche_at'),
                  "to_char(%(expressions)s AT TIME ZONE '" + FUSEAU_METIER
                  + "', 'YYYY-MM-DD HH24:MI')")),
    )
    hors = (Q(is_archived=True) | Q(perdu=True) | Q(stage__in=(COLD, SIGNED)))
    # Le rappel manuel dépassé ne compte pas quand il tombe le jour de la
    # touche ouverte : le serveur l'a recopié d'elle, elle seule dit le retard.
    rappel = Q(relance_date__lt=jour) & (
        Q(_urg_jour_touche__isnull=True)
        | Q(_urg_jour_touche__lt=F('relance_date'))
        | Q(_urg_jour_touche__gt=F('relance_date')))
    retard = (Q(plus_ancienne_touche_ouverte__lt=seuil)
              | Q(_urg_activite__lt=jour) | rappel)
    leads = leads.annotate(_urg_rang=Case(
        When(hors, then=Value(4)),
        When(retard, then=Value(0)),
        When(_urg_jour__isnull=True, then=Value(2)),
        When(_urg_jour__lte=jour, then=Value(1)),
        default=Value(3), output_field=IntegerField()))
    return leads.order_by(
        '_urg_rang',
        # Hors « À traiter » : pas d'échéance lue, l'ordre de création seul.
        Case(When(_urg_rang=4, then=Value('')),
             default=Coalesce(F('_urg_cle'), Value('9999')),
             output_field=CharField()),
        '-date_creation', 'id'), seuil
