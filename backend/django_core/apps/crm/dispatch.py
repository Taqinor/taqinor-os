"""Attribution des leads par le responsable d'équipe (fondateur, 27/10/2026).

Quand l'équipe qui reçoit les nouveaux leads a « Le responsable confirme
chaque lead » coché (``EquipeCommerciale.confirmation_responsable``) :

1. ``leads_attribution.default_responsable_for`` rend le RESPONSABLE (le lead
   reste visible chez lui) MARQUÉ par ``marquer_en_attente`` ;
2. le récepteur ``post_save`` du lead (``receivers.py``) appelle
   ``appliquer_mise_en_attente`` : la ligne ``AttributionEnAttente`` est posée
   avec la PROPOSITION (règles de Paramètres → Leads dans l'ordre, sinon
   rotation équilibrée) et l'échéance en minutes OUVRÉES ;
3. le responsable confirme ou change (``attribuer``), ou la tâche Celery
   ``attribuer_echeances`` part sur la proposition une fois l'échéance passée.

Point CENTRAL : toutes les portes d'entrée (saisie, site, Meta, CTWA, OCR,
événements) passent déjà par ``default_responsable_for`` — aucune n'est
retouchée. Décoché (défaut) : la même attente ne s'applique qu'aux leads
arrivés HORS HEURES ouvrées (fondateur 30/10/2026), échéance à l'ouverture ;
en journée, rotation directe.
"""
import datetime
import logging
import unicodedata

from django.db import transaction
from django.db.models import Exists, F, OuterRef
from django.utils import timezone
from rest_framework.exceptions import NotFound, PermissionDenied, ValidationError

from core.conflit_etat import ConflitEtat

from . import horaires
from .leads_attribution import _leads_ouverts_count, rotation_equilibree
from .models import Lead
from .models_clients import (
    AttributionEnAttente, EquipeCommerciale, PermanenceEquipe, RegleAttribution)

logger = logging.getLogger(__name__)

#: Attribut posé sur l'instance utilisateur rendue par
#: ``default_responsable_for`` : l'id de l'équipe dont le lead attend la
#: décision. Lu (puis retiré) par le récepteur ``post_save`` du lead.
MARQUE = '_dispatch_equipe_id'
RAISON_ROTATION = 'Rotation équilibrée'
RAISON_DEFAUT = 'Commercial par défaut'
RAISON_AUCUN = 'Aucun membre disponible'
PLAFOND_DEFAUT = 20
#: CADV115 — paliers de la file « À prendre », en minutes OUVRÉES depuis
#: l'arrivée : (minutes, clé, marqueur de chatter d'idempotence).
_PREFIXE_PALIERS_FILE = 'auto — file À prendre T+'
PALIERS_FILE = (
    (5, 'equipe', 'auto — file À prendre T+5'),
    (15, 'direction', 'auto — file À prendre T+15'),
    (30, 'attribution', 'auto — file À prendre T+30'),
)


def nom_affiche(user):
    if user is None:
        return None
    return (user.get_full_name() or '').strip() or user.username


def _sans_accents(texte):
    texte = unicodedata.normalize('NFKD', str(texte or ''))
    return ''.join(c for c in texte if not unicodedata.combining(c)).strip().lower()


def _plafond(company_id):
    from apps.parametres.models import CompanyProfile
    profil = CompanyProfile.objects.filter(company_id=company_id).first()
    return profil.round_robin_plafond_leads_ouverts if profil else PLAFOND_DEFAUT


def _chef_actif(equipe):
    chef = equipe.responsable if equipe is not None else None
    return bool(chef is not None and chef.is_active
                and chef.company_id == equipe.company_id)


def hors_heures(company, instant=None):
    """Vrai hors de la fenêtre ouvrée de la société (canal message : 8 h 30
    par défaut ; soir, nuit, jours non ouvrés et fériés)."""
    return not horaires.est_dans_fenetre(
        instant or timezone.now(), company, canal='whatsapp')


def confirmation_active(equipe, instant=None):
    """Vrai si les leads de ``equipe`` attendent la décision de son
    responsable : interrupteur coché, OU lead arrivé hors heures ouvrées
    (fondateur 30/10/2026 — le soir rien n'est attribué ; le lead attend le
    responsable et ne part tout seul qu'à l'ouverture)."""
    if equipe is None or not _chef_actif(equipe):
        return False
    return bool(equipe.confirmation_responsable or equipe.file_a_prendre
                or hors_heures(equipe.company, instant))


def marquer_en_attente(equipe):
    """Le responsable de ``equipe``, marqué pour la mise en attente du lead."""
    chef = equipe.responsable
    setattr(chef, MARQUE, equipe.pk)
    return chef


def membre_actif(equipe, user):
    """Membre actif de l'équipe — ou son RESPONSABLE (fondateur, 28/10/2026 :
    le responsable prend aussi des leads lui-même ; il est choisissable à
    l'écran et dans les règles, la rotation reste entre les membres)."""
    return (user is not None and user.is_active
            and user.company_id == equipe.company_id
            and (user.pk == equipe.responsable_id
                 or equipe.membres.filter(pk=user.pk).exists()))


def _choix_equipe(equipe, membres):
    """Les personnes choisissables : le responsable actif EN PREMIER (s'il
    n'est pas déjà membre), puis les membres actifs donnés."""
    choix = list(membres)
    resp = equipe.responsable
    if (resp is not None and resp.is_active
            and resp.company_id == equipe.company_id
            and all(m.pk != resp.pk for m in choix)):
        choix.insert(0, resp)
    return choix


def rotation(equipe):
    """Rotation ÉQUILIBRÉE de ``leads_attribution._prochain_membre_equipe``
    (moins chargé d'abord, départage par id, plafond du profil) où la charge
    compte AUSSI les propositions en attente : sans cela, tous les leads
    arrivés pendant le délai seraient proposés au même membre (ils sont
    encore au nom du responsable). None si personne d'éligible."""
    def charge(membre):
        return _leads_ouverts_count(membre) + AttributionEnAttente.objects.filter(
            proposee=membre, company_id=equipe.company_id).count()

    return rotation_equilibree(  # CRXB4 — LE round-robin, charge propre
        equipe.membres.filter(
            is_active=True, company_id=equipe.company_id).order_by('id'),
        charge, _plafond(equipe.company_id))


def repli(equipe):
    """(membre, raison) quand le responsable n'a rien choisi (fondateur,
    13/11/2026) : le commercial par défaut qu'il a désigné s'il est encore
    membre actif, sinon la rotation équilibrée ; (None, RAISON_AUCUN) sans
    personne."""
    defaut = equipe.commercial_par_defaut
    if defaut is not None and membre_actif(equipe, defaut):
        return defaut, RAISON_DEFAUT
    membre = rotation(equipe)
    return (membre, RAISON_ROTATION) if membre is not None else (None, RAISON_AUCUN)


def _regle_correspond(regle, lead):
    villes = [_sans_accents(v) for v in (regle.villes or '').split(',') if v.strip()]
    if villes and not ({_sans_accents(lead.ville), _sans_accents(lead.ville_reference)}
                       & set(villes)):
        return False
    types = regle.types_installation or []
    if types and lead.type_installation not in types:
        return False
    sources = regle.sources or []
    if sources and lead.canal not in sources:
        return False
    if regle.facture_min is None and regle.facture_max is None:
        return True
    facture = lead.facture_hiver
    if facture is None:
        return False
    return ((regle.facture_min is None or facture >= regle.facture_min)
            and (regle.facture_max is None or facture <= regle.facture_max))


def raison_regle(regle):
    """Texte lisible d'une règle (« Règle : ville Casablanca, … »)."""
    morceaux = []
    if (regle.villes or '').strip():
        morceaux.append('ville ' + ', '.join(
            v.strip() for v in regle.villes.split(',') if v.strip()))
    if regle.types_installation:
        libelles = dict(Lead.TypeInstallation.choices)
        morceaux.append('type ' + ', '.join(
            str(libelles.get(v, v)) for v in regle.types_installation))
    if regle.sources:
        libelles = dict(Lead.Canal.choices)
        morceaux.append('source ' + ', '.join(
            str(libelles.get(v, v)) for v in regle.sources))
    if regle.facture_min is not None or regle.facture_max is not None:
        bas = (f'{regle.facture_min.normalize():f}'
               if regle.facture_min is not None else '0')
        haut = (f'{regle.facture_max.normalize():f}'
                if regle.facture_max is not None else '∞')
        morceaux.append(f'facture {bas}–{haut} DH')
    return 'Règle : ' + (', '.join(morceaux) or 'tous les leads')


_JOURS = ('lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche')


def _demi_journee(instant):
    """(date locale, ``matin`` | ``apres_midi``) de ``instant`` — coupure 13 h."""
    local = instant.astimezone(horaires.CASABLANCA)
    return local.date(), (PermanenceEquipe.DemiJournee.MATIN if local.hour < 13
                          else PermanenceEquipe.DemiJournee.APRES_MIDI)


def libelle_permanence(date, demi):
    return (f'Permanence {_JOURS[date.weekday()]} '
            f"{'matin' if demi == 'matin' else 'après-midi'}")


def permanence_du_moment(equipe, instant=None):
    """(membre de permanence, raison) pour la demi-journée de ``instant`` si
    une ligne existe ET que son commercial est un membre actif ; sinon None
    (CADV104 — retour aux règles puis à la rotation)."""
    date, demi = _demi_journee(instant or timezone.now())
    ligne = PermanenceEquipe.objects.filter(
        equipe=equipe, company_id=equipe.company_id, date=date,
        demi_journee=demi).select_related('commercial').first()
    if ligne is None or not membre_actif(equipe, ligne.commercial):
        return None
    return ligne.commercial, libelle_permanence(date, demi)


def proposer(equipe, lead, instant=None):
    """(membre proposé ou None, raison) — première règle active qui
    correspond (son membre doit être un membre ACTIF de l'équipe), puis le
    commercial de PERMANENCE de la demi-journée (CADV104), sinon le
    commercial par défaut de l'équipe, sinon la rotation équilibrée (``repli``)."""
    regles = RegleAttribution.objects.filter(
        equipe=equipe, company_id=equipe.company_id, actif=True,
    ).select_related('membre').order_by('ordre', 'id')
    for regle in regles:
        if membre_actif(equipe, regle.membre) and _regle_correspond(regle, lead):
            return regle.membre, raison_regle(regle)
    permanent = permanence_du_moment(equipe, instant)
    if permanent is not None:
        return permanent
    return repli(equipe)


def echeance_pour(equipe, depuis):
    """L'instant où le délai de l'équipe, compté en minutes OUVRÉES (horaires
    de la société), est écoulé depuis ``depuis``. Lead arrivé hors heures :
    l'OUVERTURE suivante (fondateur 30/10/2026 — « à 8 h 30 si le
    responsable ne l'a pas attribué »). File « À prendre » (CADV115) : le
    dernier palier, T+30 minutes ouvrées, dans tous les cas."""
    if equipe.file_a_prendre:
        return horaires.echeance_en_temps_ouvre(
            depuis, datetime.timedelta(minutes=PALIERS_FILE[-1][0]),
            equipe.company, canal='whatsapp')
    if hors_heures(equipe.company, depuis):
        return horaires.prochain_creneau_appel(
            depuis, equipe.company, canal='whatsapp')
    return horaires.echeance_en_temps_ouvre(
        depuis, datetime.timedelta(minutes=equipe.delai_attribution_minutes),
        equipe.company, canal='whatsapp')


def porte_une_marque(lead):
    """Vrai si le propriétaire du lead vient de ``marquer_en_attente`` (lu
    dans le cache de l'instance — aucune requête)."""
    owner = lead._state.fields_cache.get('owner')
    return getattr(owner, MARQUE, None) is not None


def appliquer_mise_en_attente(lead):
    """Récepteur ``post_save`` : pose l'attente si le propriétaire du lead a
    été choisi par ``marquer_en_attente``. Sans marque : rien (coût nul — le
    propriétaire est lu dans le cache de l'instance, jamais requêté)."""
    owner = lead._state.fields_cache.get('owner')
    equipe_id = getattr(owner, MARQUE, None)
    if equipe_id is None or lead.pk is None:
        return None
    delattr(owner, MARQUE)
    if AttributionEnAttente.objects.filter(lead_id=lead.pk).exists():
        return None
    equipe = EquipeCommerciale.objects.filter(
        pk=equipe_id, company_id=lead.company_id).select_related('company').first()
    if equipe is None:
        return None
    membre, raison = proposer(equipe, lead)
    return AttributionEnAttente.objects.create(
        company_id=lead.company_id, lead=lead, equipe=equipe, proposee=membre,
        raison=raison[:255], echeance=echeance_pour(equipe, timezone.now()))


def peut_regler(user, equipe):
    """Qui règle l'attribution automatique d'une équipe (fondateur,
    28/10/2026) : interrupteur « Le responsable confirme chaque lead », délai
    et règles de proposition. Direction/Admin (tous les droits), le
    responsable de l'équipe, et le directeur commercial = la tête du
    département de l'équipe. Personne d'autre ; toujours la même société."""
    if (user is None or equipe is None or not user.company_id
            or user.company_id != equipe.company_id):
        return False
    if getattr(user, 'is_admin_role', False):
        return True
    if equipe.responsable_id is not None and equipe.responsable_id == user.pk:
        return True
    departement = equipe.departement
    return bool(departement is not None
                and departement.company_id == equipe.company_id
                and departement.responsable_id == user.pk)


def pilote(user, equipe):
    """``user`` règle cette équipe ACTIVE. Condition UNIQUE du cockpit
    d'équipe, des ``equipes_reglables`` de l'Attribution et du menu
    (``selectors.pages_equipe_visibles``, L5F-291)."""
    return equipe.actif and peut_regler(user, equipe)


def exiger_ecriture_equipe(user, equipe, refus):
    """ADRG15 (D-ADRG-6) — porte d'ÉCRITURE de la règle d'équipe :
    ``peut_regler`` (403 ``refus``) ET le droit ``crm_modifier`` ; les
    lectures (cockpit, file) restent à ``peut_regler`` seul."""
    from core.permissions import _user_has_or_legacy
    if equipe is not None and not peut_regler(user, equipe):
        raise PermissionDenied(refus)
    if not _user_has_or_legacy(user, 'crm_modifier'):
        raise PermissionDenied("Droit « crm_modifier » requis pour écrire.")


def equipes_reglables(user):
    """Équipes commerciales ACTIVES dont ``user`` peut régler l'attribution
    (contrat ``dispatch_leads.json`` → ``equipes_reglables``), par nom."""
    if not getattr(user, 'company_id', None):
        return []
    from django.contrib.auth import get_user_model
    from django.db.models import Prefetch
    # Membres ACTIFS fournis ici : un responsable au rôle Commercial n'a pas
    # accès à /crm/assignable-users/ (palier responsable) et l'éditeur de
    # règles en a besoin pour choisir le membre proposé. Une seule requête
    # pour toutes les équipes (la file est rafraîchie toutes les 30 s).
    actifs = get_user_model().objects.filter(
        is_active=True, company_id=user.company_id,
    ).order_by('first_name', 'username', 'id')
    equipes = (EquipeCommerciale.objects
               .filter(company_id=user.company_id)
               .select_related('departement')
               .prefetch_related(Prefetch('membres', queryset=actifs,
                                          to_attr='membres_actifs'))
               .order_by('nom', 'id'))
    return [{**reglage_equipe(e), 'membres': [
        {'id': m.pk, 'nom': nom_affiche(m),
         'est_responsable': m.pk == e.responsable_id}
        for m in _choix_equipe(e, e.membres_actifs)]}
        for e in equipes if pilote(user, e)]


def permanences_equipe(user, equipe_id):
    """Rota de permanence d'une équipe (contrat ``dispatch_permanences.json``) ;
    404 hors société."""
    equipe = (EquipeCommerciale.objects.filter(
        pk=equipe_id, company_id=user.company_id).first()
        if user.company_id else None)
    if equipe is None:
        raise NotFound('Équipe introuvable.')
    lignes = PermanenceEquipe.objects.filter(
        equipe=equipe, company_id=equipe.company_id).select_related('commercial')
    return {'equipe': equipe.pk, 'permanences': [
        {'date': p.date.isoformat(), 'demi_journee': p.demi_journee,
         'commercial': p.commercial_id,
         'commercial_nom': nom_affiche(p.commercial),
         'libelle': libelle_permanence(p.date, p.demi_journee)}
        for p in lignes]}


def definir_permanences(user, equipe_id, lignes):
    """Pose / remplace / retire (``commercial`` nul) les permanences données —
    une ligne par (équipe, date, demi-journée). 403 sans droit de réglage ; 409
    si le commercial n'est pas un membre actif de l'équipe (corps conforme,
    état refusé — même règle que l'attribution)."""
    equipe = (EquipeCommerciale.objects.select_related('departement').filter(
        pk=equipe_id, company_id=user.company_id).first()
        if user.company_id else None)
    if equipe is None:
        raise NotFound('Équipe introuvable.')
    exiger_ecriture_equipe(
        user, equipe, "Seuls le responsable de l'équipe, le directeur "
        "commercial et la Direction règlent sa permanence.")
    choix = _choix_equipe(equipe, equipe.membres.filter(
        is_active=True, company_id=equipe.company_id))
    with transaction.atomic():
        for ligne in lignes:
            if ligne['commercial'] is None:
                PermanenceEquipe.objects.filter(
                    equipe=equipe, company_id=equipe.company_id,
                    date=ligne['date'],
                    demi_journee=ligne['demi_journee']).delete()
                continue
            membre = next((m for m in choix if m.pk == ligne['commercial']), None)
            if membre is None:
                raise ConflitEtat("Ce commercial n'est pas un membre actif de l'équipe.")
            PermanenceEquipe.objects.update_or_create(
                equipe=equipe, company_id=equipe.company_id, date=ligne['date'],
                demi_journee=ligne['demi_journee'],
                defaults={'commercial': membre})
    return permanences_equipe(user, equipe_id)


def reglage_equipe(equipe):
    return {'id': equipe.pk, 'nom': equipe.nom,
            'confirmation_responsable': equipe.confirmation_responsable,
            'delai_minutes': equipe.delai_attribution_minutes,
            'commercial_par_defaut': equipe.commercial_par_defaut_id}


def modifier_reglages(user, equipe_id, valeurs):
    """Écrit l'interrupteur, le délai et/ou le commercial par défaut d'une
    équipe — ces champs SEULS (le CRUD des équipes reste réservé à l'Admin, ACRM26). 404 hors
    société, 403 sans droit de réglage. Couper la confirmation ne bloque
    aucun lead : les attentes déjà posées gardent leur échéance et la tâche
    ``attribuer_echeances`` les attribue comme avant."""
    equipe = (EquipeCommerciale.objects.select_related('departement')
              .filter(pk=equipe_id, company_id=user.company_id).first()
              if user.company_id else None)
    if equipe is None:
        raise NotFound('Équipe introuvable.')
    exiger_ecriture_equipe(
        user, equipe, "Seuls le responsable de l'équipe, le directeur "
        "commercial et la Direction règlent son attribution.")
    champs = []
    if 'confirmation_responsable' in valeurs:
        equipe.confirmation_responsable = valeurs['confirmation_responsable']
        champs.append('confirmation_responsable')
    if 'delai_minutes' in valeurs:
        equipe.delai_attribution_minutes = valeurs['delai_minutes']
        champs.append('delai_attribution_minutes')
    if 'commercial_par_defaut' in valeurs:
        # Fondateur 13/11/2026 — un membre actif de l'équipe (ou son
        # responsable), jamais une personne d'une autre société ; null = aucun.
        cible_id = valeurs['commercial_par_defaut']
        cible = None
        if cible_id is not None:
            from django.contrib.auth import get_user_model
            cible = get_user_model().objects.filter(
                pk=cible_id, company_id=equipe.company_id).first()
            if not membre_actif(equipe, cible):
                raise ValidationError({'commercial_par_defaut': [
                    "Choisissez un membre actif de l'équipe."]})
        equipe.commercial_par_defaut = cible
        champs.append('commercial_par_defaut')
    if champs:
        equipe.save(update_fields=champs)
    return reglage_equipe(equipe)


def _peut_tout_voir(user):
    # Direction/Admin seulement (revue Fable 27/10) : un rôle sans marqueur de
    # portée (Admin RH, compte légacy) ne voit pas les coordonnées en attente.
    return bool(getattr(user, 'is_admin_role', False))


def _deja_decide(attente):
    """Le lead a changé de main hors de cet écran (fiche du lead, admin) :
    la décision humaine prime, l'attente n'a plus d'objet. Équipe sans
    responsable : jamais « décidé » — la tâche attribue la proposition.
    ACEL79 : un lead sorti (corbeille, archivé, perdu, « ne plus contacter »)
    n'attend plus rien — retiré sans attribution ni notification."""
    lead = attente.lead  # gestionnaire de base : la corbeille reste lisible
    if (lead.is_deleted or lead.is_archived or lead.perdu
            or lead.ne_plus_contacter):
        return True
    responsable_id = attente.equipe.responsable_id
    return (responsable_id is not None
            and lead.owner_id != responsable_id)


def responsable_change(equipe, ancien_id):
    """Le responsable de l'équipe change (revue Fable 27/10) : les leads en
    attente chez l'ANCIEN passent au nouveau ; sans nouveau responsable, ils
    partent à leur proposition à la prochaine minute (échéance = maintenant).
    Sans cela, ils restaient orphelins chez l'ancien responsable."""
    from . import activity
    attentes = list(AttributionEnAttente.objects.filter(
        equipe=equipe).select_related('lead'))
    for attente in attentes:
        lead = attente.lead
        if lead.owner_id != ancien_id:
            continue  # déjà décidé à la main : on n'y touche pas
        if equipe.responsable_id is None:
            attente.echeance = timezone.now()
            attente.save(update_fields=['echeance'])
            continue
        # L5F-282 : la version monte avec le responsable (``update`` ne passe
        # pas par ``save``), sinon une fiche lue avant l'écraserait en silence.
        Lead.objects.filter(pk=lead.pk).update(
            owner_id=equipe.responsable_id, lock_version=F('lock_version') + 1)
        activity.log_note(
            lead, None, "En attente d'attribution chez le nouveau "
            f'responsable : {nom_affiche(equipe.responsable)}')


def _finaliser(attente, owner, acteur, corps):
    """Pose ``owner`` (effets CAD54 compris), retire l'attente, trace."""
    from . import activity
    from .cadence_reponses import reattribuer_lead
    lead = Lead.objects.select_for_update().get(pk=attente.lead_id)
    if owner is not None:
        reattribuer_lead(lead, acteur, owner)
    attente.delete()
    # Note SYSTÈME (user=None) : une note d'un humain ferait avancer le lead
    # NEW → CONTACTED (récepteur QJ7) alors que personne ne l'a contacté.
    activity.log_note(lead, None, corps)
    return lead


def _equipes_a_prendre(user):
    """Équipes ACTIVES de la société de ``user`` en file « À prendre » dont il
    est membre (CADV31)."""
    return EquipeCommerciale.objects.filter(
        company_id=user.company_id, actif=True, file_a_prendre=True,
        membres=user)


def attribuer(user, lead_id, owner_id):
    """Décision du responsable (ou d'un admin). 404 hors société, 403 hors
    de son équipe, 409 si le lead n'attend plus, 400 si ``owner`` n'est ni un
    membre actif ni le responsable. Verrou de ligne : un double clic ou la
    tâche automatique ne peuvent pas écrire deux fois."""
    admin = bool(getattr(user, 'is_admin_role', False))
    # CADV31 : un membre d'une équipe en file « À prendre » s'attribue lui-même
    # un lead de la file ; tout autre non-responsable reste refusé.
    if not admin and not EquipeCommerciale.objects.filter(
            company_id=user.company_id, responsable=user).exists() and not (
            _equipes_a_prendre(user).exists()):
        raise PermissionDenied(
            "Seul le responsable de l'équipe attribue ses leads.")
    if not Lead.objects.filter(pk=lead_id, company_id=user.company_id).exists():
        raise NotFound('Lead introuvable.')
    with transaction.atomic():
        attente = (AttributionEnAttente.objects.select_for_update()
                   .filter(lead_id=lead_id, company_id=user.company_id).first())
        if attente is None or _deja_decide(attente):
            raise ConflitEtat("Ce lead n'attend plus d'attribution.")
        equipe = attente.equipe
        prise = False
        if not (admin or equipe.responsable_id == user.pk):
            if not (equipe.file_a_prendre and membre_actif(equipe, user)):
                raise PermissionDenied(
                    "Seul le responsable de l'équipe attribue ses leads.")
            if owner_id != user.pk:
                raise PermissionDenied(
                    "Un membre ne s'attribue un lead qu'à lui-même.")
            prise = True
        else:
            exiger_ecriture_equipe(user, None, '')
        owner = equipe.membres.filter(
            pk=owner_id, is_active=True, company_id=user.company_id).first()
        if owner is None and owner_id == equipe.responsable_id:
            owner = equipe.responsable
        if owner is None:
            raise ValidationError(
                {'owner': "Choisissez un membre actif de l'équipe."})
        corps = f'Attribué à {nom_affiche(owner)} par {nom_affiche(user)}'
        if prise:
            corps = f'Pris par {nom_affiche(owner)}'
        elif owner.pk == attente.proposee_id:
            corps += ' (proposition confirmée)'
        return _finaliser(attente, owner, user, corps)


def attribuer_echeances(maintenant=None):
    """Tâche Celery (chaque minute) : les attentes échues partent au membre
    proposé (encore actif et membre), sinon à la rotation recalculée ; sans
    personne, le lead reste au responsable. ``skip_locked`` : une décision
    manuelle en cours n'est jamais doublée. Renvoie le nombre traité."""
    maintenant = maintenant or timezone.now()
    # La file « À prendre » a ses propres paliers (``escalader_file``).
    ids = list(AttributionEnAttente.objects.filter(
        echeance__lte=maintenant, equipe__file_a_prendre=False,
    ).values_list('pk', flat=True))
    traites = 0
    for pk in ids:
        try:
            with transaction.atomic():
                attente = (AttributionEnAttente.objects
                           .select_for_update(skip_locked=True)
                           .filter(pk=pk, echeance__lte=maintenant).first())
                if attente is None:
                    continue
                equipe = attente.equipe
                if _deja_decide(attente):
                    attente.delete()  # jamais défaire un choix humain
                    continue
                owner = attente.proposee
                if not membre_actif(equipe, owner):
                    owner = repli(equipe)[0]
                if owner is not None:
                    corps = (f'Attribué automatiquement à {nom_affiche(owner)} '
                             '(délai dépassé)')
                else:
                    corps = ('Reste au responsable : aucun membre disponible '
                             '(délai dépassé)')
                _finaliser(attente, owner, None, corps)
                traites += 1
        except Exception:  # noqa: BLE001 — une attente en échec ne bloque pas les suivantes (D-ENF22-BLE001)
            logger.warning('dispatch : attribution automatique échouée '
                           '(attente #%s)', pk, exc_info=True)
    return traites


def _destinataires_direction(company):
    """Direction : managers de repli (Commercial responsable / Directeur) et
    comptes d'administration actifs de la société, sans doublon."""
    from django.contrib.auth import get_user_model
    from .leads_socle import _company_fallback_managers
    vus, out = set(), []
    admins = get_user_model().objects.filter(
        company=company, is_active=True, role_legacy='admin').order_by('id')
    for u in [*_company_fallback_managers(company), *admins]:
        if u.pk not in vus:
            vus.add(u.pk)
            out.append(u)
    return out


def escalader_file(maintenant=None):
    """CADV115 — chaque minute, après ``attribuer_echeances`` : un lead resté
    dans la file « À prendre » franchit T+5 (l'équipe est prévenue), T+15 (la
    direction, ``PREMIER_CONTACT_DEPASSE``) puis T+30 minutes OUVRÉES (le
    membre le moins chargé le reçoit, chatter « délai de prise dépassé »).
    Un chatter marqueur par palier : un passage répété n'envoie rien. Renvoie
    le nombre de paliers franchis sur ce passage."""
    from apps.notifications.services import notify_many
    from apps.notifications.types_evenements import EventType
    from . import activity
    from .models import LeadActivity
    maintenant = maintenant or timezone.now()
    franchis = 0
    attentes = AttributionEnAttente.objects.filter(
        equipe__file_a_prendre=True).select_related(
        'lead', 'equipe', 'company').order_by('created_at', 'id')
    attentes = list(attentes)
    # ACVI83 — marqueurs lus d'un seul coup, profil et jours ouvrés une fois.
    corps = LeadActivity.objects.filter(
        lead_id__in=[a.lead_id for a in attentes],
        kind=LeadActivity.Kind.NOTE,
        body__startswith=_PREFIXE_PALIERS_FILE).values_list('lead_id', 'body')
    poses = {(lead_id, marqueur) for lead_id, body in corps
             for _minutes, _palier, marqueur in PALIERS_FILE
             if body.startswith(marqueur)}
    with horaires.cache_local():
        for attente in attentes:
            try:
                if _deja_decide(attente):
                    continue
                equipe, lead = attente.equipe, attente.lead
                ecoulees = horaires.minutes_ouvrees_entre(
                    attente.created_at, maintenant, attente.company,
                    canal='whatsapp')
                nom = ' '.join(p for p in (lead.prenom, lead.nom) if p) or 'Nouveau lead'
                for minutes, palier, marqueur in PALIERS_FILE:
                    if ecoulees < minutes:
                        break
                    if (lead.pk, marqueur) in poses:
                        continue
                    if palier == 'attribution':
                        with transaction.atomic():
                            verrou = (AttributionEnAttente.objects
                                      .select_for_update(skip_locked=True)
                                      .filter(pk=attente.pk).first())
                            if verrou is None or _deja_decide(verrou):
                                continue
                            # La proposition (comptée dans la charge par
                            # ``rotation``) n'a plus d'objet : le lead s'en va.
                            AttributionEnAttente.objects.filter(
                                pk=verrou.pk).update(proposee=None)
                            membre = repli(equipe)[0]
                            corps = (f'{marqueur} — délai de prise dépassé : '
                                     + (f'attribué à {nom_affiche(membre)}'
                                        if membre is not None
                                        else 'aucun membre disponible, reste au responsable'))
                            _finaliser(verrou, membre, None, corps)
                        franchis += 1
                        break
                    activity.log_note(
                        lead, None,
                        f'{marqueur} — {ecoulees} minute(s) ouvrée(s) sans prise.')
                    if palier == 'equipe':
                        destinataires = _choix_equipe(equipe, equipe.membres.filter(
                            is_active=True, company_id=equipe.company_id))
                        type_evenement = EventType.LEAD_NON_CONTACTE
                    else:
                        destinataires = _destinataires_direction(equipe.company)
                        type_evenement = EventType.PREMIER_CONTACT_DEPASSE
                    notify_many(
                        destinataires, type_evenement,
                        title=f'{nom} attend dans « À prendre » depuis {ecoulees} min ouvrées',
                        body="Aucun commercial n'a encore pris ce lead.",
                        link=f'/crm/leads?lead={lead.pk}', company=equipe.company)
                    franchis += 1
            except Exception:  # noqa: BLE001 — une attente en échec ne bloque pas les suivantes (D-ENF22-BLE001)
                logger.warning('dispatch : escalade de la file échouée '
                               '(attente #%s)', attente.pk, exc_info=True)
    return franchis


def _iso(dt):
    return timezone.localtime(dt).isoformat() if dt is not None else None


def _ligne_lead(attente, maintenant):
    lead = attente.lead
    facture = lead.facture_hiver
    return {
        'id': lead.pk,
        'nom': ' '.join(p for p in (lead.prenom, lead.nom) if p) or None,
        'telephone': lead.telephone or None,
        'whatsapp': lead.whatsapp or None,
        'email': lead.email or None,
        'ville': lead.ville or None,
        'type_installation': lead.type_installation or None,
        'type_installation_label': (lead.get_type_installation_display()
                                    if lead.type_installation else None),
        'source': lead.canal or None,
        'source_label': lead.get_canal_display() if lead.canal else None,
        'facture_mensuelle_dh': float(facture) if facture is not None else None,
        'message': lead.note or None,
        'cree_le': _iso(lead.date_creation),
        'attente_minutes': horaires.minutes_ouvrees_entre(
            attente.created_at, maintenant, attente.company),
        'auto_le': _iso(attente.echeance),
        'propose': {
            'id': attente.proposee_id,
            'nom': nom_affiche(attente.proposee),
            'raison': attente.raison,
        },
    }


def _ligne_membre(user, plafond, responsable_id=None):
    ouverts = _leads_ouverts_count(user)
    return {
        'id': user.pk,
        'nom': nom_affiche(user),
        'fonction': (user.poste or '').strip() or None,
        'leads_ouverts': ouverts,
        'au_plafond': ouverts >= plafond,
        'est_responsable': user.pk == responsable_id,
    }


def equipes_de_la_societe(user):
    """Toutes les équipes de la société, archivées comprises, par nom, avec
    ``est_membre`` (``user`` en fait partie) : une requête."""
    if not getattr(user, 'company_id', None):
        return []
    return list(EquipeCommerciale.objects
                .filter(company_id=user.company_id)
                .select_related('departement')
                .annotate(est_membre=Exists(EquipeCommerciale.objects.filter(
                    pk=OuterRef('pk'), membres=user)))
                .order_by('nom', 'id'))


def _file_affichee(user, equipes):
    """``(équipe, attentes)`` que la file montre à ``user`` parmi ``equipes``
    (``equipes_de_la_societe``), ``(None, [])`` si elle n'a rien à montrer.
    Équipes archivées comprises : la tâche attribue aussi leurs leads."""
    equipes = [e for e in equipes if _peut_tout_voir(user)
               or e.responsable_id == user.pk
               or (e.actif and e.file_a_prendre and e.est_membre)]
    if not equipes:
        return None, []
    attentes = [a for a in AttributionEnAttente.objects.filter(
        company_id=user.company_id, equipe__in=equipes,
    ).select_related('lead', 'proposee', 'company', 'equipe')
        .order_by('created_at', 'id') if not _deja_decide(a)]
    confirmees = [e for e in equipes
                  if (e.confirmation_responsable or e.file_a_prendre) and e.actif]
    # Une équipe à la fois : ses leads ET ses membres (revue Fable 27/10 —
    # jamais le lead d'une équipe avec les membres d'une autre).
    affichee = attentes[0].equipe if attentes else next(
        (e for e in confirmees if e.recoit_leads),
        confirmees[0] if confirmees else None)
    if affichee is None:
        return None, []
    return affichee, [a for a in attentes if a.equipe_id == affichee.pk]


def attribution_a_un_contenu(user, equipes):
    """La page « Attribution des leads » montre quelque chose à ``user`` : des
    réglages (``equipes_reglables``) ou une équipe dans la file."""
    return (any(pilote(user, e) for e in equipes)
            or _file_affichee(user, equipes)[0] is not None)


def file_attente(user):
    """La file du responsable (contrat ``dispatch_leads.json``) : leads en
    attente des équipes qu'il dirige (Direction/Admin : toutes), du plus
    ancien au plus récent, et les membres ACTIFS de l'équipe affichée."""
    vide = {'equipe': None, 'en_attente': 0, 'leads': [], 'membres': [],
            'equipes_reglables': equipes_reglables(user)}
    if not user.company_id:
        return vide
    affichee, attentes = _file_affichee(user, equipes_de_la_societe(user))
    if affichee is None:
        return vide
    maintenant = timezone.now()
    from .serializers_communs import (  # ALEC35 : sans client_pii_voir ⇒ null
        masquer_pii_dict,
    )
    plafond = _plafond(user.company_id)
    membres = affichee.membres.filter(
        is_active=True, company_id=user.company_id).order_by('first_name', 'username', 'id')
    return {
        'equipe': {'id': affichee.pk, 'nom': affichee.nom,
                   'delai_minutes': affichee.delai_attribution_minutes,
                   'a_prendre': affichee.file_a_prendre},
        'en_attente': len(attentes),
        'leads': [masquer_pii_dict(_ligne_lead(a, maintenant), user) for a in attentes],
        'membres': [_ligne_membre(m, plafond, affichee.responsable_id)
                    for m in _choix_equipe(affichee, membres)],
        'equipes_reglables': vide['equipes_reglables'],
    }
