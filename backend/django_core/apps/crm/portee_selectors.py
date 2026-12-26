"""Portée et signature des leads (feuille de la scission de `selectors.py`, SPL309).

Contact autorisé, portée/visibilité des leads, prédicat « lead signé », clés de
numéros, responsable, identifiants anonymisés. Module FEUILLE : n'importe ni
`.selectors` ni aucun module frère. Déplacement pur ; `apps.crm.selectors`
ré-exporte chaque nom (frontière inter-apps).
"""


#: ACRM17 — le motif FR d'un envoi refusé à une personne opposée (loi 09-08).
MOTIF_CONTACT_REFUSE = ('Contact refusé : la personne a demandé à ne plus '
                        'être contactée')


def peut_contacter(instance, canal=None):
    """ACRM17 (C-ACRM-010) — peut-on CONTACTER la personne derrière
    ``instance`` par ``canal`` (e-mail, WhatsApp…) ?

    Faux quand ``instance`` est un ``crm.Lead`` — ou porte un ``lead`` —
    marqué ``ne_plus_contacter`` : aucun émetteur automatique (règles
    d'automatisation, réveils, envois en masse) ne lui écrit. ACHT1923 — un
    CHANTIER suit la personne, pas la seule fiche dont il est né
    (``_chantier_oppose``), même sans lead. Vrai sinon (toute autre instance
    sans lead n'est pas concernée par ce drapeau). ``canal`` est accepté pour
    l'avenir (consentement par canal, ACRM59) ; le drapeau actuel couvre TOUS
    les canaux. Faux aussi pour la fiche d'exemple (PEM21) : aucun envoi réel
    n'en part. Lecture pure."""
    from .models import Lead

    lead = instance if isinstance(instance, Lead) else getattr(
        instance, 'lead', None)
    if isinstance(lead, Lead) and (
            getattr(lead, 'ne_plus_contacter', False) or lead.exemple):
        return False
    modele = getattr(getattr(instance, '_meta', None), 'label_lower', None)
    return modele != 'installations.installation' or not _chantier_oppose(instance)


def partager_oppositions(chantiers, lecteurs=None, societe=None):
    """ACHT1923 — à appeler avant de juger une LISTE de chantiers : ils
    partagent une seule lecture des oppositions de leur société (deux requêtes
    en tout, aucune si personne ne la demande). ``lecteurs`` : le dict à
    partager entre plusieurs appels d'une même réponse. ``societe`` (id) : lit
    ses oppositions tout de suite, pour un nombre de requêtes constant."""
    from .leads_doublons import lecteur_des_clients_opposes

    lecteurs = {} if lecteurs is None else lecteurs
    if societe is not None and societe not in lecteurs:
        lecteurs[societe] = lecteur_des_clients_opposes(societe)
    for chantier in chantiers:
        if chantier is not None:
            chantier._lecteurs_opposition = lecteurs


def _chantier_oppose(chantier):
    """Le client du chantier est-il opposé, dans SA société : par une autre de
    ses fiches, ou parce qu'un de ses contacts (site, client, lead) est à la
    liste d'opposition ? Numéros comparés normalisés."""
    from .leads_doublons import lecteur_des_clients_opposes

    lecteurs, societe = getattr(chantier, '_lecteurs_opposition', {}), chantier.company_id
    if societe not in lecteurs:
        lecteurs[societe] = lecteur_des_clients_opposes(societe)
    lead = chantier.lead if chantier.lead_id else None
    contacts = [(None, chantier.contact_site_telephone)]
    if lead is not None:
        contacts.append((lead.email, lead.telephone, lead.whatsapp))
    return lecteurs[societe](chantier.client if chantier.client_id else None, *contacts)


def masquer_objectifs_hors_portee(lignes, user):
    """ALEC24 (D-ALEC-2 = portee_du_role) — ``cible``, ``realise`` et
    ``taux`` à ``None`` sur les lignes d'objectif (dicts) dont l'``owner``
    est hors de la portée du rôle de ``user`` (objectif société compris) ;
    ``owner_nom`` reste. Portée « tout » (Direction, hérité) : inchangé."""
    from core.scoping import visible_user_ids

    ids = visible_user_ids(user)
    for ligne in lignes if ids is not None else ():
        if ligne.get('owner') not in ids:
            ligne.update({c: None for c in ('cible', 'realise', 'taux')
                          if c in ligne})
    return lignes


def portee_leads(qs, user):
    """ACRM28 — restreint un queryset de LEADS à ce que ``user`` voit :
    portée de visibilité du rôle (``scope_queryset`` sur ``owner`` —
    Feature F) ET périmètre d'entités (``scope_entite_queryset``, NTADM3).
    Un rôle sans entités visibles → seule la portée propriétaire, comme
    avant."""
    from authentication.scoping import scope_queryset
    from core.entite_scoping import scope_entite_queryset

    return scope_entite_queryset(
        scope_queryset(qs, user, ['owner']), user, 'entite')


def leads_visibles(user, company=None, *, exemple=False):
    """ACRM28 — LES leads visibles de ``user`` : société (``company``, ou
    la société active par ``company_qs``), portée propriétaire et périmètre
    d'entités (``portee_leads``). Une seule définition, lue par toutes les
    files (relances, cockpit, « Ma file », clôture des cadences) et par les
    viewsets enfants d'un lead (ACRM8 — ``leads_en_portee`` en est l'alias) :
    un lead qui répond 404 à l'utilisateur n'apparaît nulle part.

    PEM21 — ``exemple=True`` (la file et la fiche seulement) rend, À LA PLACE,
    la fiche d'exemple dont ``user`` est lui-même le responsable, tant que sa
    prise en main est accordée : ni la portée du rôle ni celle du Directeur ne
    l'ouvrent à un autre."""
    from core.mixins import company_qs

    from .models import Lead

    if exemple:
        from apps.onboarding.preuves_prise_en_main import accord_de
        if accord_de(user) is None:
            return Lead.all_objects.none()
        return Lead.all_objects.filter(
            company_id=user.company_id, owner_id=user.pk, exemple=True,
            is_deleted=False)

    qs = (Lead.objects.filter(company=company) if company is not None
          else company_qs(Lead.objects.all(), user))
    return portee_leads(qs, user)


def leads_en_portee(user):
    """ACRM8 — alias de ``leads_visibles`` (ACRM28) : la portée des
    viewsets ENFANTS d'un lead (rendez-vous, concurrents, points de contact,
    forecast, deals, playbook, aperçu de gabarit). Un lead hors portée y est
    traité comme ABSENT."""
    return leads_visibles(user)


def lead_signe_q():
    """ACRM31 — LE prédicat « lead signé » (filtre ORM) : étape SIGNED
    (clé lue de ``stages``/STAGES.py, jamais un littéral — règle #2), non
    perdu, non archivé. Toute lecture qui compte des « signés » passe par lui
    (ou par ``est_lead_signe`` pour un objet déjà chargé) afin que tous les
    rapports comptent pareil sur le même jeu."""
    from django.db.models import Q
    from . import stages as stage_mod
    return Q(stage=stage_mod.SIGNED, perdu=False, is_archived=False)


def est_lead_signe(lead):
    """ACRM31 — Jumeau Python de ``lead_signe_q`` pour un lead déjà chargé."""
    from . import stages as stage_mod
    return (getattr(lead, 'stage', None) == stage_mod.SIGNED
            and not getattr(lead, 'perdu', False)
            and not getattr(lead, 'is_archived', False))


def cles_numeros_lead(lead):
    """ACRM33 — Clés téléphone NORMALISÉES (QW10) d'un lead : son
    ``telephone`` ET son ``whatsapp`` (vides ignorés). Helper unique partagé
    par ``find_lead_id_by_phone`` et ``signed_lead_phone_keys`` — un lead
    joignable seulement sur WhatsApp est reconnu partout pareil."""
    from . import leads_doublons
    keys = set()
    for numero in (getattr(lead, 'telephone', None),
                   getattr(lead, 'whatsapp', None)):
        key = leads_doublons.normalize_phone(numero)
        if key:
            keys.add(key)
    return keys


def lead_ids_du_responsable(user):
    """Sous-requête des ids de leads dont ``user`` est le RESPONSABLE
    (``Lead.owner``), bornée à SA société. Lecture seule, cross-app : ventes
    l'utilise pour que le responsable d'un lead voie TOUS les devis de ce lead,
    quel qu'en soit l'auteur (règle fondateur 08/10/2026)."""
    from .models import Lead
    return Lead.objects.filter(
        company_id=user.company_id, owner_id=user.pk).values('pk')


def lead_ids_anonymises(company):
    """ACAL300 — ids des leads DÉJÀ anonymisés (DSR ou rétention) de la
    société : le scrub de ``crm.dsr_provider.anonymiser_lead`` pose
    ``LEAD_NOM_ANONYMISE`` et vide email / téléphone. Lecture bornée société,
    sans PII ; pour le rattrapage des calepinages (``manage.py
    anonymiser_calepinages_effaces``)."""
    from .dsr_provider import LEAD_NOM_ANONYMISE
    from .models import Lead

    if company is None:
        return []
    return sorted(Lead.objects.filter(
        company=company, nom=LEAD_NOM_ANONYMISE, email__isnull=True,
        telephone__isnull=True).values_list('id', flat=True))


def client_ids_anonymises(company):
    """ACAL300 — ids des clients anonymisés (``is_anonymized``) de la
    société, bornés société, sans PII."""
    from .models import Client

    if company is None:
        return []
    return sorted(Client.objects.filter(
        company=company, is_anonymized=True).values_list('id', flat=True))
