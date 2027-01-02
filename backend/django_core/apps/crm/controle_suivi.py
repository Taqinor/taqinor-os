"""COCKPIT-CONTRÔLE (fondateur, 30/09/2026) — « a-t-elle fait ce qu'elle
devait ? », en UNE lecture.

Le bloc « Contrôle du suivi » du cockpit CRM. La FORME et les RÈGLES DE MESURE
sont celles du contrat ``contract_samples/controle_suivi.json`` (ses
``pourquoi`` et ``notes`` font foi, mot pour mot) ; ce module ne fait que les
appliquer. Patron ``mesure_cadence.py`` : il ne fait QUE LIRE — aucune
écriture, aucun seuil caché dans l'écran — et ``null`` dès qu'un dénominateur
est nul, jamais un 0 % inventé.

Ce qu'il sert :

* un VERDICT (niveau + les compteurs qui le justifient, comparés à la
  période d'autant de jours ouvrés juste avant) — le niveau se lit sur l'état
  ACTUEL (les exceptions), jamais sur le seul pourcentage ;
* une FRISE d'un jour par case (jour Africa/Casablanca, échéance COURANTE) ;
* les EXCEPTIONS de l'instant, triées par ancienneté, 10 lignes au plus par
  liste (``total`` dit le vrai nombre) ;
* le tableau PAR COMMERCIAL (``par_commercial``) : la mesure du verdict
  restreinte aux dossiers de chaque responsable concerné, sur TOUTE la portée
  et quel que soit ``owner`` — il nourrit le graphe « une barre par
  commercial » de l'écran ;
* le détail PAR TYPE d'étape, dans l'ordre de la table du parcours ;
* la vitesse de PREMIER CONTACT (médiane, jamais la moyenne) ;
* trois RÉSULTATS lus à côté de l'effort (visites planifiées, devis envoyés,
  devis acceptés — par les sélecteurs de ``visites`` et ``ventes``, jamais
  leurs modèles).

Règles de jugement d'une étape due un jour donné (son échéance COURANTE) :
« à temps » = close « fait » au plus tard ce jour-là (ou excusée : née en
retard CAD22, ou échue un jour d'ABSENCE déclarée de son responsable CAD35 —
``selectors._a_lheure_ou_excusee``, réutilisé, jamais recopié) ; « en
retard » = close après ; « sautée » = sautée (``sautee`` est exclusivement
humain, CKP1). Les annulations du MOTEUR (``annulee``) sortent du
dénominateur.

LE RETARD SE COMPTE EN JOURS OUVRÉS (contrat v2, ``notes.retard``) : un JOUR
COMPTÉ est un jour ouvré de la société (``notifications.calendar_utils``)
que n'excuse aucune absence déclarée du responsable du lead
(``cadence_absence``, fermetures de société comprises) — ``_jours_comptes``,
LA fonction, écrite une fois. Une étape OUVERTE n'est « en retard » (jugée
« ouvert ») qu'à partir d'un jour compté après son échéance ; à 0 (du jour,
ou échue la veille d'un week-end, d'un férié ou d'une absence) elle n'est PAS
jugée : ni au verdict, ni au détail par type, ni aux exceptions — seule la
case de son jour la compte (« en cours »). L'ancienneté d'une TÂCHE se compte
de la même façon depuis sa pose. Les jours ouvrés sont lus EN LOT
(``calendar_utils.jours_ouvres_entre``) : le nombre de requêtes ne dépend ni
du nombre d'étapes, ni du nombre de dossiers.

LE DÉLAI DE PREMIER CONTACT (B9, ``notes.exceptions`` et
``notes.premier_contact``) a UNE horloge : les heures d'HORLOGE, jours non
ouvrés de la société retirés en entier (``horaires.
minutes_jours_ouvres_entre``) — un lead du lundi 10 h, délai 24 h, est hors
délai le mardi 10 h, comme sur la tuile « SLA premier contact » voisine ;
celui du vendredi 18 h, le lundi 18 h. Les absences personnelles n'y
retirent rien. Seule la médiane de VITESSE reste en minutes OUVRÉES.

Transparence (décision fondateur CKP3) : aucune garde de rôle — seule la
portée de visibilité (``portee_leads`` via le lead) borne la lecture, et
``owner`` restreint à un responsable. Multi-société : tout est borné par
``company``.
"""
import datetime

#: Les périodes servies (en jours calendaires), et celle par défaut.
JOURS_AUTORISES = (7, 14, 30)
JOURS_DEFAUT = 14

#: Les seuils du verdict (contrat, ``seuils``). ``premier_contact_heures``
#: n'est pas ici : c'est le délai de la société (``lead_sla_hours``).
RETARD_ALERTE_JOURS = 2
TACHE_ATTENTE_JOURS = 2
REPORTS_MIN = 2

#: Plafond de chaque liste d'exceptions (``total`` dit le vrai nombre).
LIGNES_MAX = 10

NIVEAU_ALERTE = 'alerte'
NIVEAU_ATTENTION = 'attention'
NIVEAU_OK = 'ok'
NIVEAU_VIDE = 'vide'

ETAT_VERT = 'vert'
ETAT_ORANGE = 'orange'
ETAT_ROUGE = 'rouge'
ETAT_EN_COURS = 'en_cours'
ETAT_VIDE = 'vide'

#: Les quatre jugements d'une étape due (clés du verdict, des cases et des
#: lignes ``par_type``).
A_TEMPS = 'a_temps'
EN_RETARD = 'en_retard'
SAUTEES = 'sautees'
OUVERT = 'ouvert'
JUGEMENTS = (A_TEMPS, EN_RETARD, SAUTEES, OUVERT)

#: Les refus nommés (400 ``{"erreurs": {champ: message}}``).
MESSAGE_JOURS = '« Période » : 7, 14 ou 30 jours.'
MESSAGE_OWNER = ('« Commercial » : responsable inconnu ou hors de votre '
                 'portée.')


# ── Paramètres ───────────────────────────────────────────────────────────────

def entier_ascii(brut):
    """Vrai pour un entier décimal ASCII de 18 chiffres au plus.

    ``str.isdigit`` accepte « ² » ou « ٣ » (``int`` lève alors ValueError :
    500 constaté par api-fuzz) et un identifiant géant déborderait la colonne
    entière côté base : les deux sont refusés comme un texte non numérique."""
    return brut.isascii() and brut.isdigit() and len(brut) <= 18


def parametres_controle(company, user, jours_brut=None, owner_brut=None):
    """``(jours, owner, erreurs)`` depuis les paramètres de la requête.

    ``jours`` absent → 14 ; hors {7, 14, 30} → refus nommé. ``owner`` absent
    → toute la portée ; sinon l'identifiant d'un utilisateur de la SOCIÉTÉ,
    dans la portée de visibilité du demandeur — un identifiant inconnu ou
    hors portée est refusé du MÊME message (jamais un oracle d'existence)."""
    erreurs = {}
    jours = JOURS_DEFAUT
    brut = str(jours_brut if jours_brut is not None else '').strip()
    if brut:
        if entier_ascii(brut) and int(brut) in JOURS_AUTORISES:
            jours = int(brut)
        else:
            erreurs['jours'] = MESSAGE_JOURS
    owner = None
    brut = str(owner_brut if owner_brut is not None else '').strip()
    if brut:
        if entier_ascii(brut) and _owner_dans_la_portee(
                company, user, int(brut)):
            owner = int(brut)
        else:
            erreurs['owner'] = MESSAGE_OWNER
    return jours, owner, erreurs


#: AGR542 (contrat ``controle_suivi.json``) — les segments admis par
#: ``?segment=`` : les valeurs de ``crm.Lead.TypeInstallation`` puis
#: ``non_renseigne`` (type vide). Absent = tous les segments.
SEGMENTS_ADMIS = ('residentiel', 'commercial', 'industriel', 'agricole',
                  'non_renseigne')
SEGMENT_NON_RENSEIGNE = 'non_renseigne'


def parametre_segment(segment_brut=None):
    """AGR542 — ``(segment, erreur)`` depuis ``?segment=``.

    Absent ou vide → ``(None, None)`` (tous les segments, comportement
    inchangé) ; une valeur hors ``SEGMENTS_ADMIS`` → refus nommé (la vue le
    sert en 400 sous la clé ``segment``)."""
    brut = str(segment_brut if segment_brut is not None else '').strip()
    if not brut:
        return None, None
    if brut in SEGMENTS_ADMIS:
        return brut, None
    return None, (f'Segment inconnu : « {brut} ». Valeurs admises : '
                  + ', '.join(SEGMENTS_ADMIS) + '.')


def filtrer_par_segment(leads, segment):
    """AGR542 — restreint un queryset de leads à ``segment`` (``None`` =
    inchangé ; ``non_renseigne`` = type vide ou nul)."""
    from django.db.models import Q

    if not segment:
        return leads
    if segment == SEGMENT_NON_RENSEIGNE:
        return leads.filter(Q(type_installation__isnull=True)
                            | Q(type_installation=''))
    return leads.filter(type_installation=segment)


#: L5S-271 — ce que couvrent les chiffres pour le demandeur (clé ``portee``).
PORTEE_MES_DOSSIERS = 'mes_dossiers'
PORTEE_MON_EQUIPE = 'mon_equipe'
PORTEE_SOCIETE = 'toute_la_societe'


def _portee_servie(user):
    """La portée de ``user``, lue de ``visible_user_ids`` : la règle qui filtre
    les dossiers du contrôle. Aucune règle propre."""
    from authentication.scoping import visible_user_ids

    visibles = visible_user_ids(user)
    if visibles is None:
        return PORTEE_SOCIETE
    return PORTEE_MES_DOSSIERS if visibles == {user.pk} else PORTEE_MON_EQUIPE


def _owner_dans_la_portee(company, user, owner_id):
    from django.contrib.auth import get_user_model

    from authentication.scoping import visible_user_ids

    if not get_user_model().objects.filter(
            pk=owner_id, company=company).exists():
        return False
    visibles = visible_user_ids(user)
    return visibles is None or owner_id in visibles


# ── Petits outils de lecture ─────────────────────────────────────────────────

def _pct(numerateur, denominateur):
    """``null`` dès que le dénominateur est 0 (``selectors._pct``)."""
    from .selectors import _pct as pct
    return pct(numerateur, denominateur)


def _debut_du_jour(jour):
    from . import horaires
    return datetime.datetime.combine(jour, datetime.time(0, 0),
                                     tzinfo=horaires.CASABLANCA)


def _jour_local(instant):
    from . import horaires
    return instant.astimezone(horaires.CASABLANCA).date()


def _horodatage(instant):
    """Un instant rendu comme les autres champs date-heure de l'API (DRF,
    fuseau de la société) ; ``None`` reste ``None``."""
    if instant is None:
        return None
    from rest_framework import serializers
    return serializers.DateTimeField().to_representation(instant)


def _jours_comptes(apres, jusqu_a, owner_id, ouvres, absences):
    """LA règle du retard (contrat v2, ``notes.retard``) : le nombre de
    JOURS COMPTÉS ``d`` avec ``apres < d <= jusqu_a`` — un jour ouvré de la
    société (``ouvres``, lu en lot) que n'excuse aucune absence déclarée de
    ``owner_id`` (ni fermeture de la société). Pur : aucune requête."""
    compte = 0
    jour = apres + datetime.timedelta(days=1)
    while jour <= jusqu_a:
        if jour in ouvres and not absences.couvre(owner_id, jour):
            compte += 1
        jour += datetime.timedelta(days=1)
    return compte


def _juger(etape, today, absences, proprietaire, ouvres):
    """Le jugement d'une étape due (voir l'en-tête du module) : ``A_TEMPS``,
    ``EN_RETARD``, ``SAUTEES``, ``OUVERT`` (ouverte ET en retard d'au moins
    un jour compté), ou ``None`` — une étape ouverte pas encore en retard
    n'est pas jugée."""
    from .models import RelanceEtape
    from .selectors import _a_lheure_ou_excusee

    if etape.statut == RelanceEtape.Statut.FAIT:
        return (A_TEMPS if _a_lheure_ou_excusee(etape, absences, proprietaire)
                else EN_RETARD)
    if etape.statut == RelanceEtape.Statut.SAUTEE:
        return SAUTEES
    if _jours_comptes(etape.due_date, today, proprietaire.get(etape.lead_id),
                      ouvres, absences) >= 1:
        return OUVERT
    return None


# ── ALEA32 — LA définition publique de « en retard » ────────────────────────
#
# Une seule règle pour le badge ``overdue``, le drapeau ``touche_en_retard``,
# le scope ``overdue``, la chaîne commerciale, le digest de 08:30 et le
# cockpit : une étape OUVERTE est en retard dès qu'au moins UN jour COMPTÉ
# (``_jours_comptes`` : jour ouvré de la société, hors absence déclarée du
# responsable et hors fermeture de la société) sépare son échéance
# d'aujourd'hui. Une touche due le vendredi n'est donc pas en retard le
# dimanche ; elle l'est le lundi.

#: Taille d'une fenêtre de recherche du dernier jour compté (``seuil_retard``)
#: et nombre maximal de fenêtres lues (≈ un an) — une société sans aucun jour
#: ouvré sur un an n'a, par construction, rien « en retard ».
_SEUIL_FENETRE_JOURS = 31
_SEUIL_FENETRES_MAX = 12


def seuil_retard(company, aujourd_hui):
    """ALEA32 — le seuil des FILTRES SQL : une étape ``a_faire`` est en
    retard ssi ``due_date < seuil_retard(company, aujourd_hui)``.

    Le seuil est le dernier JOUR COMPTÉ du calendrier de la société (jour
    ouvré, hors fermeture de toute la société) au plus tard ``aujourd_hui`` :
    pour toute échéance ``d``, ``_jours_comptes(d, aujourd_hui, None, …) >= 1``
    ⇔ ``d < seuil``. Les absences PERSONNELLES ne peuvent pas entrer dans un
    filtre qui ne connaît pas le responsable : ``etape_en_retard`` les lit,
    étape par étape. Deux ou trois requêtes, jamais une par jour."""
    from apps.notifications.calendar_utils import jours_ouvres_entre

    from . import cadence_absence

    fin = aujourd_hui
    for _ in range(_SEUIL_FENETRES_MAX):
        debut = fin - datetime.timedelta(days=_SEUIL_FENETRE_JOURS - 1)
        ouvres = jours_ouvres_entre(company, debut, fin)
        fermetures = cadence_absence.couverture(
            company, debut, fin, utilisateurs=())
        jour = fin
        while jour >= debut:
            if jour in ouvres and not fermetures.couvre(None, jour):
                return jour
            jour -= datetime.timedelta(days=1)
        fin = debut - datetime.timedelta(days=1)
    return datetime.date.min


def _calendrier_compte(company_id, debut, today, memo):
    """``(jours ouvrés, absences)`` de ``company_id`` couvrant au moins
    [``debut``, ``today``], lus une fois et gardés dans ``memo``."""
    from apps.notifications.calendar_utils import jours_ouvres_entre

    from . import cadence_absence

    cle = ('alea32', company_id, today)
    lu = memo.get(cle)
    if lu is None or lu[0] > debut:
        borne = debut if lu is None else min(debut, lu[0])
        lu = (borne,
              jours_ouvres_entre(company_id, borne, today),
              cadence_absence.couverture(company_id, borne, today))
        memo[cle] = lu
    return lu[1], lu[2]


def etape_en_retard(etape, maintenant=None, *, memo=None, aujourd_hui=None):
    """ALEA32 — vrai ssi l'étape est OUVERTE (``a_faire``) et qu'au moins un
    jour COMPTÉ (``_jours_comptes`` : jour ouvré de la société, hors absence
    déclarée du responsable du lead et hors fermeture) sépare son échéance
    d'aujourd'hui (jour Africa/Casablanca de ``maintenant``, ou
    ``aujourd_hui`` quand l'appelant a déjà fixé le jour).

    ``memo`` (un ``dict`` facultatif, ex. le contexte d'un sérialiseur de
    liste) garde le calendrier et les absences déjà lus : une liste de N
    étapes ne relit pas N fois les mêmes jours ouvrés."""
    from core.dates import aujourd_hui_local

    from .models import RelanceEtape

    if etape.statut != RelanceEtape.Statut.A_FAIRE or etape.due_date is None:
        return False
    today = (aujourd_hui if aujourd_hui is not None
             else aujourd_hui_local(maintenant))
    if etape.due_date >= today:
        return False
    ouvres, absences = _calendrier_compte(
        etape.company_id, etape.due_date + datetime.timedelta(days=1), today,
        {} if memo is None else memo)
    return _jours_comptes(etape.due_date, today, etape.lead.owner_id,
                          ouvres, absences) >= 1


def etapes_en_retard(etapes, company, aujourd_hui=None, *, memo=None):
    """L5S-041 — celles de ``etapes`` (de ``company``) qui sont en retard au
    sens de ``etape_en_retard``. Toute la liste partage UNE lecture des jours
    ouvrés et des absences : la plus ancienne échéance est jugée d'abord, sa
    fenêtre couvre les autres. Chaque étape doit porter son ``lead`` (un
    queryset est joint ici)."""
    from core.dates import aujourd_hui_local

    if hasattr(etapes, 'select_related'):
        etapes = etapes.select_related(None).select_related('lead')
    today = aujourd_hui or aujourd_hui_local()
    memo = {} if memo is None else memo
    datees = sorted((e for e in etapes
                     if e.company_id == company.pk and e.due_date),
                    key=lambda e: e.due_date)
    return [e for e in datees
            if etape_en_retard(e, aujourd_hui=today, memo=memo)]


def compter_en_retard(etapes, company, aujourd_hui=None):
    """L5S-041 — LE nombre de pastilles « En retard » de ``etapes``."""
    return len(etapes_en_retard(etapes, company, aujourd_hui))


def etapes_echues_des_leads(lead_ids, company, today):
    """L5S-201 — les étapes ouvertes et ÉCHUES (échéance avant ``today``) des
    fiches ``lead_ids`` de ``company``, chacune avec son ``lead``. Une seule
    requête. L'échéance se compare ICI, source unique du retard (ALEA43)."""
    from .models import RelanceEtape

    return list(RelanceEtape.objects
                .filter(company=company, lead_id__in=list(lead_ids),
                        statut=RelanceEtape.Statut.A_FAIRE,
                        due_date__lt=today)
                .select_related('lead'))


def rappels_manuels_echus(leads, company, today):
    """D-SUIVI-24 — les fiches de ``leads`` dont le SEUL retard est un rappel
    posé à la main (``relance_date`` passée, aucune étape ouverte échue), la
    plus ancienne date d'abord. La date d'une étape close ou retirée, restée
    sur la fiche, n'est pas un rappel posé à la main. Ni perdue, ni opposée, ni signée, ni froide,
    ni reste d'import sans responsable. UNE requête."""
    from django.db.models import Exists, OuterRef, Q

    from . import stages
    from .liste_froide import _q_restes_odoo
    from .models import RelanceEtape

    a_faire = Q(statut=RelanceEtape.Statut.A_FAIRE)
    expliquee = RelanceEtape.objects.filter(
        Q(a_faire, due_date__lt=today)
        | Q(~a_faire, due_date=OuterRef('relance_date')),
        company=company, lead_id=OuterRef('pk'))
    return list(
        leads.filter(company=company, relance_date__lt=today, perdu=False,
                     is_archived=False, ne_plus_contacter=False)
        .exclude(stage__in=(stages.SIGNED, stages.COLD))
        .exclude(_q_restes_odoo(None))
        .filter(~Exists(expliquee)).select_related('owner')
        .only('id', 'nom', 'prenom', 'stage', 'company', 'relance_date',
              'perdu', 'ne_plus_contacter', 'owner', 'owner__username',
              'owner__first_name', 'owner__last_name')
        .order_by('relance_date', 'pk'))


def rappels_manuels_en_retard(leads, company, today):
    """``[(fiche, jours ouvrés de retard)]`` de ``rappels_manuels_echus``, à
    partir d'un jour compté — la règle de toute étape en retard."""
    fiches = rappels_manuels_echus(leads, company, today)
    retards = retard_ouvre_des_fiches(fiches, company, today, echues={})
    return [(lead, retards[lead.pk]) for lead in fiches if retards[lead.pk]]


def annoter_echeance_echue(qs, today):
    """``qs`` (des étapes) avec ``echue_depuis`` : la plus ancienne échéance
    d'une étape ouverte et ÉCHUE de leur fiche (``None`` sinon), la règle de
    ``etapes_echues_des_leads`` lue DANS la requête de la liste."""
    from django.db.models import OuterRef, Subquery

    from .models import RelanceEtape

    echues = RelanceEtape.objects.filter(
        company_id=OuterRef('company_id'), lead_id=OuterRef('lead_id'),
        statut=RelanceEtape.Statut.A_FAIRE, due_date__lt=today,
    ).order_by('due_date')
    return qs.annotate(echue_depuis=Subquery(echues.values('due_date')[:1]))


def etape_datee_avant(etape, instant):
    """L5S-045 — l'étape était-elle datée AVANT ``instant`` ? Sert au recalage
    d'un plan après un report, pour garder l'ordre des étapes entre elles ;
    l'échéance d'une étape ne se compare qu'ICI (ALEA43)."""
    return etape.due_at < instant


def etape_echue(etape, jour):
    """SE12 — l'étape est-elle datée de ``jour`` ou d'avant ? (Le retard, lui,
    est ``etape_en_retard``.)"""
    return etape.due_date is not None and etape.due_date <= jour


def premiere_a_venir(etapes, jour):
    """D-SUIVI-27 — la première de ``etapes`` (dans leur ordre) datée de
    ``jour`` ou d'après, ou sans date ; à défaut la première tout court."""
    etapes = list(etapes)
    return next((e for e in etapes
                 if e.due_date is None or e.due_date >= jour),
                etapes[0] if etapes else None)


def heure_passee(etape, maintenant):
    """SE12 — l'heure posée sur l'étape est-elle atteinte ?"""
    return etape.due_at is not None and etape.due_at <= maintenant


def anciennete(etape):
    """SE12 — clé de tri « le plus ancien d'abord » : jour, puis heure (sans
    heure en dernier dans son jour)."""
    return (etape.due_date or datetime.date.max, etape.due_at is None,
            etape.due_at)


def jours_de_retard_par_etape(etapes, company, today, *, memo=None):
    """``{id d'étape: jours de retard COMPTÉS}`` pour les étapes échues de
    ``etapes`` — LA règle ``_jours_comptes`` (jours ouvrés de la société, hors
    absence déclarée du responsable), lue en lot. Servie à l'assistant (AIC30,
    ``views_assistant``) : jamais une seconde définition du retard.
    ``memo`` : le calendrier déjà lu (celui d'``etape_en_retard``)."""
    en_retard = [e for e in etapes if e.due_date and e.due_date < today]
    if not en_retard:
        return {}
    debut = min(e.due_date for e in en_retard) + datetime.timedelta(days=1)
    ouvres, absences = _calendrier_compte(
        getattr(company, 'pk', company), debut, today,
        {} if memo is None else memo)
    return {
        e.pk: _jours_comptes(e.due_date, today, e.lead.owner_id,
                             ouvres, absences)
        for e in en_retard
    }


def retard_ouvre_des_fiches(leads, company, today, *, memo=None, echues=None):
    """L5S-262 — ``{id de fiche: jours ouvrés de retard}`` : depuis la plus
    ancienne échéance dépassée de la fiche (étape ouverte OU date de relance
    posée à la main : L5S-290, D-SUIVI-21, un rappel manuel en retard compte
    comme une étape en retard), LA règle ``_jours_comptes``. 0 si rien n'est dépassé,
    pour une fiche perdue, signée, froide, opposée ou d'une autre société.
    Les mesures du contrôle restent sur les seules étapes.
    ``echues`` : ``{id de fiche: plus ancienne échéance dépassée}`` déjà lue
    par ``annoter_echeance_echue`` ; sans lui, une requête la lit."""
    from . import stages

    company_id = getattr(company, 'pk', company)
    retards = {lead.pk: 0 for lead in leads}
    suivies = {
        lead.pk: lead for lead in leads
        if lead.company_id == company_id
        and not (lead.perdu or lead.ne_plus_contacter)
        and lead.stage not in (stages.SIGNED, stages.COLD)
    }
    if not suivies:
        return retards
    origines = {pk: lead.relance_date for pk, lead in suivies.items()
                if lead.relance_date and lead.relance_date < today}
    if echues is None:
        echues = {}
        for etape in etapes_echues_des_leads(suivies, company_id, today):
            echues[etape.lead_id] = min(
                etape.due_date, echues.get(etape.lead_id, etape.due_date))
    for pk in suivies.keys() & echues.keys():
        origines[pk] = min(echues[pk], origines.get(pk, echues[pk]))
    if not origines:
        return retards
    ouvres, absences = _calendrier_compte(
        company_id, min(origines.values()) + datetime.timedelta(days=1),
        today, {} if memo is None else memo)
    for pk, origine in origines.items():
        retards[pk] = _jours_comptes(
            origine, today, suivies[pk].owner_id, ouvres, absences)
    return retards


def _compteurs():
    return {'du': 0, A_TEMPS: 0, EN_RETARD: 0, SAUTEES: 0, OUVERT: 0}


def _etat_du_jour(case, ouvertes_en_retard):
    """``jours.etat`` (contrat, ``notes.jours.etat``) : ``rouge`` s'il reste
    une étape ouverte EN RETARD de ce jour-là, ``en_cours`` s'il en reste
    d'ouvertes dont aucune n'est encore en retard (aujourd'hui, ou un jour
    passé sans jour compté depuis)."""
    if not case['du']:
        return ETAT_VIDE
    if case[OUVERT]:
        return ETAT_ROUGE if ouvertes_en_retard else ETAT_EN_COURS
    if case[EN_RETARD] or case[SAUTEES]:
        return ETAT_ORANGE
    return ETAT_VERT


def _prevu_au_depart(etape):
    """L5S-081 — le jour d'ORIGINE, gardé avant tout report humain ; sans
    origine gardée : l'échéance courante si l'étape n'a jamais été reportée,
    sinon ``None`` (jamais une date inventée)."""
    if etape.due_initial_at:
        return _jour_local(etape.due_initial_at).isoformat()
    return None if etape.nb_reports else etape.due_date.isoformat()


#: L5S-227 — ce qu'une ligne d'étape lit, et rien d'autre : les colonnes de
#: l'étape, et de sa fiche le nom, l'étape du parcours et le responsable. Sans
#: cette liste, ``select_related('lead', 'lead__owner')`` charge toute la
#: fiche et tout le compte pour chaque étape lue.
COLONNES_LIGNE_ETAPE = (
    'id', 'company', 'lead', 'statut', 'due_date', 'due_at', 'due_initial_at',
    'traite_le', 'created_at', 'cadence_depart', 'cle', 'libelle', 'cadence',
    'canal', 'outcome', 'nb_reports',
    'lead__company', 'lead__nom', 'lead__prenom', 'lead__stage',
    'lead__owner', 'lead__owner__username', 'lead__owner__first_name',
    'lead__owner__last_name')


def _ligne_etape(etape, extra):
    """Une ligne d'exception qui ouvre le dossier (étape, lead, noms)."""
    from .serializers import nom_affichable_lead, nom_affichable_responsable
    from .suite_touche import est_tache, type_etape_connu

    ligne = {
        'etape': etape.pk,
        'lead': etape.lead_id,
        'lead_nom': nom_affichable_lead(etape.lead),
        'lead_stage': etape.lead.stage,
        'owner_nom': nom_affichable_responsable(etape.lead.owner),
        'libelle': (etape.libelle or '').strip() or etape.get_canal_display(),
        'type_etape': type_etape_connu(etape),
        'est_tache': est_tache(etape),
        'canal': etape.canal,
        'due_date': etape.due_date.isoformat(),
        # Contrat v2 — toute ligne d'étape porte ses reports humains.
        'nb_reports': etape.nb_reports,
        'prevu_au_depart': _prevu_au_depart(etape),
    }
    ligne.update(extra)
    return ligne


def _liste(lignes, owner):
    """``{total, lignes}`` d'une liste d'exceptions ``[(owner_id, ligne)]``
    filtrée sur ``owner`` — ``total`` exact, 10 lignes au plus."""
    retenues = [ligne for proprietaire, ligne in lignes
                if owner is None or proprietaire == owner]
    return {'total': len(retenues), 'lignes': retenues[:LIGNES_MAX]}


def _liste_en_retard(lignes, owner):
    """``_liste`` et ``rappels_manuels`` : combien, parmi ``total``, sont des
    rappels posés à la main (D-SUIVI-24), sans étape à compter dans la file."""
    return {**_liste(lignes, owner), 'rappels_manuels': sum(
        ligne['etape'] is None for proprietaire, ligne in lignes
        if owner is None or proprietaire == owner)}


def _liste_taches(lignes, owner):
    """``_liste`` et ``decisions_attendues`` (L5S-160) : combien, parmi
    ``total``, sont des questions de prix — une tâche qui attend la décision
    du fondateur depuis ``TACHE_ATTENTE_JOURS`` jours ouvrés ou plus."""
    from .suite_touche import TYPE_QUESTION_PRIX

    return {**_liste(lignes, owner), 'decisions_attendues': sum(
        ligne['type_etape'] == TYPE_QUESTION_PRIX
        for proprietaire, ligne in lignes
        if owner is None or proprietaire == owner)}


def _liste_reports(lignes, owner):
    """``{total, plusieurs_fois, lignes}`` de la liste des étapes reportées :
    ``total`` = toutes (dès le premier report), ``plusieurs_fois`` = celles
    qui l'ont été ``REPORTS_MIN`` fois ou plus — c'est ce compte-là qui fait
    passer le verdict à « attention », un report unique est seulement listé."""
    retenues = [ligne for proprietaire, ligne in lignes
                if owner is None or proprietaire == owner]
    return {
        'total': len(retenues),
        'plusieurs_fois': sum(
            1 for ligne in retenues if ligne['nb_reports'] >= REPORTS_MIN),
        'lignes': retenues[:LIGNES_MAX],
    }


# ── Les exceptions de l'instant (toute la portée ; ``owner`` filtre après) ──

#: L5S-097 — un retard ANCIEN : cinq jours ouvrés ou plus.
RETARD_ANCIEN_JOURS = 5


def _mesure_du_retard(owner_id, jours):
    """Ce que porte en plus une ligne de ``en_retard`` : à qui elle est
    (``owner``, ``None`` sans responsable) et depuis combien de jours ouvrés."""
    return {'owner': owner_id, 'jours_de_retard': jours,
            'ancien': jours >= RETARD_ANCIEN_JOURS}


def _en_retard(etapes_echues, today, absences, ouvres):
    """Étapes ouvertes (touches ET tâches) en retard d'au moins UN jour
    compté ; ``jours_de_retard`` = ce nombre de jours OUVRÉS. Une étape échue
    pendant une absence devient en retard au premier jour compté après le
    retour — l'absence n'efface plus le retard, elle en retient les jours."""
    lignes = []
    for etape in etapes_echues:
        retard = _jours_comptes(etape.due_date, today, etape.lead.owner_id,
                                ouvres, absences)
        if retard < 1:
            continue                    # aucun jour compté : pas en retard
        lignes.append((etape.lead.owner_id, _ligne_etape(
            etape, _mesure_du_retard(etape.lead.owner_id, retard))))
    return lignes


#: D-SUIVI-24 — le nom d'un rappel posé à la main sur la fiche.
LIBELLE_RAPPEL_MANUEL = 'Rappel prévu à la main'


def _rappels_en_retard(rappels, today, absences, ouvres):
    """Les ``rappels_manuels_echus`` au format d'une ligne en retard :
    ``etape`` nul, il n'y a pas d'étape à ouvrir, seulement la fiche."""
    from .serializers import nom_affichable_lead, nom_affichable_responsable

    lignes = []
    for lead in rappels:
        retard = _jours_comptes(
            lead.relance_date, today, lead.owner_id, ouvres, absences)
        if retard >= 1:
            jour = lead.relance_date.isoformat()
            lignes.append((lead.owner_id, {
                'etape': None, 'lead': lead.pk,
                'lead_nom': nom_affichable_lead(lead),
                'lead_stage': lead.stage,
                'owner_nom': nom_affichable_responsable(lead.owner),
                'libelle': LIBELLE_RAPPEL_MANUEL, 'type_etape': '',
                'est_tache': False, 'canal': 'appel', 'due_date': jour,
                'nb_reports': 0, 'prevu_au_depart': jour,
                **_mesure_du_retard(lead.owner_id, retard)}))
    return lignes


def _nul_en_dernier(valeur):
    """Clé de tri « croissant, inconnus à la fin » (l'ordre de la base)."""
    return (valeur is None, valeur)


def _etapes_ouvertes_lues(company, portee_ids, today):
    """``(échues, tâches anciennes, reportées)`` — les étapes OUVERTES que les
    exceptions lisent, en UNE requête (L5S-227 : trois lectures des mêmes
    lignes, avec la même portée et les mêmes jointures, n'en font plus
    qu'une). Chaque liste garde sa règle et son ordre :

    - échues : échéance avant aujourd'hui, la plus ancienne d'abord ;
    - tâches anciennes : TÂCHES posées au plus tard l'avant-veille, par date
      de pose — le pré-filtre de ``taches_en_attente`` (un jour compté n'est
      jamais plus qu'un jour calendaire) ;
    - reportées : repoussées au moins une fois par un geste humain, la plus
      ancienne origine d'abord."""
    from django.db.models import Q

    from .models import RelanceEtape
    from .suite_touche import est_tache, q_tache

    seuil = _debut_du_jour(
        today - datetime.timedelta(days=TACHE_ATTENTE_JOURS - 1))
    ouvertes = list(
        RelanceEtape.objects
        .filter(company=company, statut=RelanceEtape.Statut.A_FAIRE,
                lead_id__in=portee_ids)
        .filter(Q(due_date__lt=today) | Q(nb_reports__gte=1)
                | (Q(created_at__lt=seuil) & q_tache()))
        .select_related('lead', 'lead__owner')
        .only(*COLONNES_LIGNE_ETAPE))
    echues = sorted(
        (e for e in ouvertes if e.due_date and e.due_date < today),
        key=lambda e: (e.due_date, _nul_en_dernier(e.due_at), e.pk))
    taches = sorted(
        (e for e in ouvertes if e.created_at < seuil and est_tache(e)),
        key=lambda e: (e.created_at, e.pk))
    reportees = sorted(
        (e for e in ouvertes if e.nb_reports >= 1),
        key=lambda e: (_nul_en_dernier(e.due_initial_at or e.due_at),
                       _nul_en_dernier(e.due_date), e.pk))
    return echues, taches, reportees


def _taches_en_attente(taches, today, absences, ouvres):
    """TÂCHES ouvertes posées depuis ``TACHE_ATTENTE_JOURS`` jours OUVRÉS ou
    plus (comptés comme le retard), quelle que soit leur échéance : un
    report ne les en sort pas."""
    lignes = []
    for etape in taches:
        attente = _jours_comptes(_jour_local(etape.created_at), today,
                                 etape.lead.owner_id, ouvres, absences)
        if attente < TACHE_ATTENTE_JOURS:
            continue
        lignes.append((etape.lead.owner_id, _ligne_etape(
            etape, {'ouverte_depuis_jours': attente})))
    return lignes


def _reports(etapes):
    """Étapes OUVERTES dont l'échéance a été repoussée AU MOINS UNE FOIS par
    un geste humain, la plus ancienne origine d'abord — toutes, dès le premier
    report : une étape en retard qu'on reporte quitte ``en_retard``, elle ne
    disparaît pas. Le NIVEAU, lui, ne bouge qu'à ``REPORTS_MIN`` reports
    (``plusieurs_fois``, compté dans ``controle_suivi``). ``etapes`` : les
    reportées de ``_etapes_ouvertes_lues``."""
    return [(etape.lead.owner_id, _ligne_etape(etape, {
        'due_initial': (_jour_local(etape.due_initial_at).isoformat()
                        if etape.due_initial_at else None),
        'nb_reports': etape.nb_reports,
    })) for etape in etapes]


def _separer_les_retirees(etapes):
    """``(dues, retirees)`` : les étapes retirées (``annulee``) à part."""
    from .models import RelanceEtape

    annulee = RelanceEtape.Statut.ANNULEE
    return ([e for e in etapes if e.statut != annulee],
            [e for e in etapes if e.statut == annulee])


def _reportees_de_la_periode(reports, debut, today, owner):
    """L5S-067 — les lignes des étapes ouvertes REPORTÉES de la période : leur
    échéance d'origine ou leur échéance courante y tombe."""
    fenetre = debut.isoformat(), today.isoformat()
    return [ligne for proprietaire, ligne in reports
            if (owner is None or proprietaire == owner)
            and any(jour and fenetre[0] <= jour <= fenetre[1]
                    for jour in (ligne['due_initial'], ligne['due_date']))]


#: CADV27 (D-CADV-4) — au-delà, un Standby daté dépassé est une exception.
STANDBY_ECHU_JOURS = 2


def _standby_candidats(portee, today):
    """CADV27 — les leads Standby dont la date est passée, sans appel humain
    depuis cette date : UNE requête (``Exists``), jamais une par lead."""
    from django.db.models import Exists, OuterRef

    from . import stages
    from .models import LeadActivity

    appel = LeadActivity.objects.filter(
        lead_id=OuterRef('pk'), kind=LeadActivity.Kind.APPEL, user__isnull=False,
        created_at__date__gte=OuterRef('parc_jusqu_au'))
    return list(
        portee.filter(parc_etat='standby', parc_jusqu_au__lt=today,
                      perdu=False, ne_plus_contacter=False)
        .exclude(stage__in=[stages.SIGNED, stages.COLD])
        .annotate(_appele=Exists(appel)).filter(_appele=False)
        # La portée d'un rôle restreint est un `DISTINCT` : on ne lit que les
        # colonnes servies.
        .select_related('owner')
        .only('id', 'nom', 'prenom', 'stage', 'parc_jusqu_au', 'owner',
              'owner__username', 'owner__first_name', 'owner__last_name'))


def _standby_echus(candidats, today, absences, ouvres):
    """CADV27 — Standby dépassé de plus de ``STANDBY_ECHU_JOURS`` jours OUVRÉS (LA
    règle du retard, ``_jours_comptes``) ; le plus ancien d'abord."""
    from .serializers import nom_affichable_lead, nom_affichable_responsable

    lignes = []
    for lead in candidats:
        depuis = _jours_comptes(lead.parc_jusqu_au, today, lead.owner_id,
                                ouvres, absences)
        if depuis > STANDBY_ECHU_JOURS:
            lignes.append((lead.owner_id, {
                'lead': lead.pk,
                'lead_nom': nom_affichable_lead(lead),
                'lead_stage': lead.stage,
                'owner_nom': nom_affichable_responsable(lead.owner),
                'parc_jusqu_au': lead.parc_jusqu_au.isoformat(),
                'depuis_jours_ouvres': depuis,
            }))
    lignes.sort(key=lambda paire: (-paire[1]['depuis_jours_ouvres'], paire[1]['lead']))
    return lignes


def _candidats_premier_contact(company, portee_ids, maintenant, sla):
    """Le PRÉ-FILTRE de ``premier_contact_hors_delai`` : la règle de
    ``sla-breach`` (``selectors.leads_sla_depasse`` — heures calendaires,
    0 = désactivé → liste vide), le plus ancien d'abord. L'horloge du délai
    retire des jours, elle n'en ajoute jamais : aucun lead hors délai n'est
    perdu par ce pré-filtre. Le miroir Odoo, les leads perdus et « ne plus
    contacter » n'attendent personne."""
    if not sla:
        return []
    from .models import Lead
    from .selectors import leads_sla_depasse

    return list(leads_sla_depasse(company, now=maintenant, seuil_heures=sla)
                .filter(id__in=portee_ids, perdu=False,
                        ne_plus_contacter=False)
                .exclude(source=Lead.Source.ODOO_IMPORT_TEST)
                .select_related('owner')
                # L5S-227 — seules les colonnes servies : la fiche entière
                # (questionnaire, toit, notes) n'est pas lue.
                .only('id', 'company', 'nom', 'prenom', 'stage',
                      'date_creation', 'owner', 'owner__username',
                      'owner__first_name', 'owner__last_name')
                .order_by('date_creation', 'pk'))


def _premier_contact_hors_delai(candidats, company, maintenant, sla, ouvres):
    """Leads « Nouveau » jamais contactés dont l'ATTENTE atteint le délai de
    la société (contrat, ``notes.exceptions``) — l'attente en heures
    d'HORLOGE, jours NON ouvrés retirés (``horaires.
    minutes_jours_ouvres_entre``, B9) : un lead du vendredi 18 h, délai
    24 h, est hors délai lundi 18 h. Les absences personnelles ne retirent
    rien : un lead neuf doit être repris. ``attend_depuis_heures`` = cette
    attente."""
    from . import horaires
    from .serializers import nom_affichable_lead, nom_affichable_responsable

    lignes = []
    for lead in candidats:
        minutes = horaires.minutes_jours_ouvres_entre(
            lead.date_creation, maintenant, company, ouvres=ouvres)
        if minutes < sla * 60:
            continue
        lignes.append((lead.owner_id, {
            'lead': lead.pk,
            'lead_nom': nom_affichable_lead(lead),
            'lead_stage': lead.stage,
            'owner_nom': nom_affichable_responsable(lead.owner),
            'cree_le': _horodatage(lead.date_creation),
            'attend_depuis_heures': round(minutes / 60.0, 1),
        }))
    return lignes


# ── La mesure de la période ──────────────────────────────────────────────────

def _mesure_de_la_periode(etapes, today, absences, proprietaire, ouvres):
    """``(cases_par_jour, ouvertes_en_retard_par_jour, verdict, par_type)``
    sur les étapes dues de la période (déjà filtrées sur ``owner``,
    annulations exclues).

    Une case compte TOUTES les étapes de son jour (jugées ou non) ; le
    verdict et le détail par type ne comptent que les étapes JUGÉES, et
    ``reportees`` = celles d'entre elles repoussées au moins une fois par un
    geste humain (``nb_reports`` ≥ 1) — un fait montré à côté du
    pourcentage, jamais retranché de lui."""
    from .models import RelanceEtape
    from .suite_touche import type_etape_connu

    cases = {}
    en_retard_du_jour = {}
    verdict = dict(_compteurs(), reportees=0)
    par_type = {}
    for etape in etapes:
        jugement = _juger(etape, today, absences, proprietaire, ouvres)
        case = cases.setdefault(etape.due_date, _compteurs())
        case['du'] += 1
        if jugement is None:
            # Ouverte, pas encore en retard : la case la compte, le
            # jugement non (contrat v2, `notes.retard`).
            if etape.statut == RelanceEtape.Statut.A_FAIRE:
                case[OUVERT] += 1
            continue
        case[jugement] += 1
        if jugement == OUVERT:
            en_retard_du_jour[etape.due_date] = (
                en_retard_du_jour.get(etape.due_date, 0) + 1)
        reportee = (etape.nb_reports or 0) >= 1
        verdict['du'] += 1
        verdict[jugement] += 1
        verdict['reportees'] += reportee
        ligne = par_type.setdefault(type_etape_connu(etape), {
            'compteurs': dict(_compteurs(), reportees=0), 'reponses': {}})
        ligne['compteurs']['du'] += 1
        ligne['compteurs'][jugement] += 1
        ligne['compteurs']['reportees'] += reportee
        if jugement in (A_TEMPS, EN_RETARD):
            cle = (etape.outcome or '').strip() or 'sans_issue'
            ligne['reponses'][cle] = ligne['reponses'].get(cle, 0) + 1
    return cases, en_retard_du_jour, verdict, par_type


def _a_temps_pct(etapes, today, absences, proprietaire, ouvres):
    """La même mesure qu'au verdict (même jugement, mêmes étapes non jugées
    écartées), sur la période précédente."""
    jugements = [j for j in (_juger(e, today, absences, proprietaire, ouvres)
                             for e in etapes) if j is not None]
    return _pct(sum(1 for j in jugements if j == A_TEMPS), len(jugements))


def _mesure_d_avant(etapes, today, absences, proprietaire, ouvres):
    """``(a_temps_pct, par_type)`` de la période précédente : la même mesure
    que la période courante."""
    _cases, _retards, verdict, par_type = _mesure_de_la_periode(
        etapes, today, absences, proprietaire, ouvres)
    return _pct(verdict[A_TEMPS], verdict['du']), par_type


def _lignes_par_type(par_type, avant=None):
    """``par_type`` dans l'ORDRE de la table du parcours ; un type sans étape
    JUGÉE n'est pas servi ; ``reportees`` comme au verdict ; ``reponses`` par
    effectif décroissant ; ``repere`` (L5S-079) lit ``avant``, le ``par_type``
    de la période précédente."""
    from .controle_listes import repere
    from .suite_touche import TYPES_ORDONNES, TYPES_TACHE

    lignes = []
    for type_id in TYPES_ORDONNES:
        bloc = par_type.get(type_id)
        if not bloc or not bloc['compteurs']['du']:
            continue
        compteurs = bloc['compteurs']
        passe = ((avant or {}).get(type_id) or {'compteurs': _compteurs()})[
            'compteurs']
        lignes.append({
            'type_etape': type_id,
            'est_tache': type_id in TYPES_TACHE,
            'du': compteurs['du'],
            A_TEMPS: compteurs[A_TEMPS],
            EN_RETARD: compteurs[EN_RETARD],
            SAUTEES: compteurs[SAUTEES],
            OUVERT: compteurs[OUVERT],
            'reportees': compteurs['reportees'],
            'a_temps_pct': _pct(compteurs[A_TEMPS], compteurs['du']),
            'repere': repere(
                compteurs['du'], _pct(passe[A_TEMPS], passe['du'])),
            'reponses': [
                {'cle': cle, 'n': n} for cle, n in sorted(
                    bloc['reponses'].items(),
                    key=lambda paire: (-paire[1], paire[0]))],
        })
    return lignes


def _leads_arrives(portee, owner, debut):
    """Les leads créés depuis ``debut`` (hors miroir Odoo). UNE requête."""
    from .models import Lead

    leads = (portee.filter(date_creation__gte=_debut_du_jour(debut))
             .exclude(source=Lead.Source.ODOO_IMPORT_TEST))
    if owner is not None:
        leads = leads.filter(owner_id=owner)
    return list(leads.only('id', 'date_creation', 'first_contacted_at',
                           'stage', 'perdu', 'ne_plus_contacter'))


def _premier_contact(portee, owner, debut, maintenant, sla, company, ouvres,
                     *, leads=None):
    """Leads CRÉÉS sur la période (``leads`` : déjà lus par l'appelant) (hors miroir Odoo). Deux horloges, chacune
    à sa place (contrat, ``notes.premier_contact``) :

    * le DÉLAI (``dans_le_delai``, ``plus_longue_attente_heures``) : la
      même horloge que l'exception — heures d'horloge, jours non ouvrés
      retirés (``horaires.minutes_jours_ouvres_entre``, B9) ;
    * la VITESSE (``mediane_minutes``) : minutes OUVRÉES
      (``horaires.minutes_ouvrees_entre``) — le KPI « rappelé en moins de
      5 min ouvrées » ; la médiane, jamais la moyenne."""
    from . import horaires, stages
    from .selectors import _mediane

    if leads is None:
        leads = _leads_arrives(portee, owner, debut)
    nouveaux = 0
    delais = []
    dans_le_delai = 0
    attentes = []
    for lead in leads:
        nouveaux += 1
        if lead.first_contacted_at is not None:
            delais.append(horaires.minutes_ouvrees_entre(
                lead.date_creation, lead.first_contacted_at, company))
            if sla and horaires.minutes_jours_ouvres_entre(
                    lead.date_creation, lead.first_contacted_at, company,
                    ouvres=ouvres) < sla * 60:
                dans_le_delai += 1
        elif (lead.stage == stages.NEW and not lead.perdu
              and not lead.ne_plus_contacter):
            attentes.append(horaires.minutes_jours_ouvres_entre(
                lead.date_creation, maintenant, company, ouvres=ouvres))
    return {
        'nouveaux': nouveaux,
        'dans_le_delai': dans_le_delai,
        'mediane_minutes': _mediane(delais),
        'delai_heures': sla,
        'plus_longue_attente_heures': (round(max(attentes) / 60.0, 1)
                                       if attentes else None),
    }


def _resultats(company, portee, owner, debut):
    """Trois RÉSULTATS à lire À CÔTÉ de l'effort, lus par les sélecteurs des
    apps propriétaires (frontière M3) — jamais un classement."""
    from apps.ventes.selectors import resultats_devis_periode
    from apps.visites.selectors import nombre_visites_planifiees

    leads = portee if owner is None else portee.filter(owner_id=owner)
    ids = leads.values('id')
    devis = resultats_devis_periode(company, ids, depuis=_debut_du_jour(debut),
                                    depuis_jour=debut)
    return {
        'visites_planifiees': nombre_visites_planifiees(
            company, ids, depuis=_debut_du_jour(debut)),
        'devis_envoyes': devis['envoyes'],
        'devis_acceptes': devis['acceptes'],
    }


def _commerciaux(proprietaires):
    """``[{id, nom}]`` des responsables concernés, par nom — le nom par le
    helper de la file (``nom_affichable_responsable``), aucun prénom en dur."""
    from django.contrib.auth import get_user_model

    from .serializers import nom_affichable_responsable

    utilisateurs = get_user_model().objects.filter(
        pk__in=[pk for pk in proprietaires if pk is not None])
    lignes = [{'id': u.pk, 'nom': nom_affichable_responsable(u) or ''}
              for u in utilisateurs]
    return sorted(lignes, key=lambda ligne: (ligne['nom'], ligne['id']))


#: Le nom de la ligne ``sans_responsable``.
SANS_RESPONSABLE = 'Sans responsable'


def _par_commercial(periode_tous, en_retard, today, absences, proprietaire,
                    ouvres, commerciaux, precedente=()):
    """``par_commercial`` (contrat, ``notes.par_commercial``) : UNE ligne par
    entrée de ``commerciaux`` — la MESURE DU VERDICT
    (``_mesure_de_la_periode``, mêmes étapes jugées, mêmes absences
    excusées) restreinte aux étapes des dossiers de ce commercial.

    ``periode_tous`` = les étapes dues de la période courante de TOUTE la
    portée (jamais filtrées sur ``owner`` : le tableau par commercial reste
    celui de tous). ``en_retard`` = la liste ``[(owner_id, ligne)]`` déjà
    calculée, non plafonnée : ``en_retard_actuel`` = ses lignes de ce
    commercial, quelle que soit la période. ``aujourdhui`` = ses étapes dues
    aujourd'hui, tous statuts (annulations du moteur déjà exclues de
    ``periode_tous``). ``precedente`` = les étapes dues de la période d'avant,
    toute la portée (L5S-079, ``repere``). Pur : aucune requête. Trié par ``en_retard_actuel``
    décroissant, puis ``ouvert`` décroissant, puis ``nom``, puis ``id``."""
    from .controle_listes import repere
    from .models import RelanceEtape

    def ranger(etapes):
        rangees = {}
        for etape in etapes:
            rangees.setdefault(
                proprietaire.get(etape.lead_id), []).append(etape)
        return rangees

    etapes_par_commercial = ranger(periode_tous)
    avant_par_commercial = ranger(precedente)
    retard_actuel = {}
    for proprietaire_id, _ligne in en_retard:
        retard_actuel[proprietaire_id] = (
            retard_actuel.get(proprietaire_id, 0) + 1)
    lignes = []
    for commercial in commerciaux:
        etapes = etapes_par_commercial.get(commercial['id'], [])
        verdict = _mesure_de_la_periode(
            etapes, today, absences, proprietaire, ouvres)[2]
        # CADV66 — le volume de travail PAR DOSSIER : touches faites et
        # leads distincts portant une étape due sur la période (lus sur les
        # mêmes étapes, aucune requête).
        faites = [e for e in etapes
                  if e.statut == RelanceEtape.Statut.FAIT]
        travailles = len({e.lead_id for e in etapes})
        lignes.append({
            'id': commercial['id'],
            'nom': commercial['nom'],
            'du': verdict['du'],
            A_TEMPS: verdict[A_TEMPS],
            EN_RETARD: verdict[EN_RETARD],
            SAUTEES: verdict[SAUTEES],
            OUVERT: verdict[OUVERT],
            'reportees': verdict['reportees'],
            'a_temps_pct': _pct(verdict[A_TEMPS], verdict['du']),
            'repere': repere(verdict['du'], _a_temps_pct(
                avant_par_commercial.get(commercial['id'], []), today,
                absences, proprietaire, ouvres)),
            'en_retard_actuel': retard_actuel.get(commercial['id'], 0),
            'aujourdhui': sum(1 for etape in etapes
                              if etape.due_date == today),
            'touches_faites': len(faites),
            'leads_travailles': travailles,
            'touches_par_lead': (round(len(faites) / travailles, 1)
                                 if faites else None),
        })
    lignes.sort(key=lambda ligne: (-ligne['en_retard_actuel'],
                                   -ligne[OUVERT], ligne['nom'],
                                   ligne['id']))
    return lignes


#: L5S-049 — LA phrase qui définit ``cadence_plan.ISSUES_CLIENT_JOINT``, servie
#: à côté du nombre par le contrôle ET par ``kpi_cadences``.
DEFINITION_JOINT = (
    'Un client est « joint » quand il a répondu : issue « joint », '
    '« intéressé » ou « visite acceptée ».')

#: CADV65 — fenêtres de la cohorte hebdomadaire (conception v4 §7.7) : « joint
#: en 14 jours », « chiffré en 21 jours » après la création du lead.
COHORTE_JOINT_JOURS = 14
COHORTE_DEVIS_JOURS = 21


def _cohorte_hebdo(company, portee, owner, debut):
    """CADV65 — ``cohorte_hebdo`` (contrat, ``notes.cohorte_hebdo``) : une
    ligne par SEMAINE de création (lundi local) des leads de la portée créés
    depuis ``debut`` : ``crees``, médiane des heures jusqu'au 1er contact,
    ``joints_14j``, ``devis_21j``, ``acceptes``. Lecture seule : trois requêtes
    en lot (activités jointes, devis envoyés/acceptés par les sélecteurs de
    ``ventes``), aucune règle de retard recopiée. ``[]`` sans lead."""
    import statistics

    from apps.ventes.selectors import (
        devis_envoyes_par_lead, leads_avec_devis_accepte,
    )

    from .cadence_plan import ISSUES_CLIENT_JOINT
    from .models import LeadActivity

    leads = portee if owner is None else portee.filter(owner_id=owner)
    leads = list(leads.filter(date_creation__gte=_debut_du_jour(debut))
                 .only('id', 'date_creation', 'first_contacted_at'))
    if not leads:
        return []
    ids = [lead.pk for lead in leads]
    creation = {lead.pk: lead.date_creation for lead in leads}
    premier_joint = {}
    for lead_id, instant in (
            LeadActivity.objects
            .filter(company=company, lead_id__in=ids,
                    outcome__in=ISSUES_CLIENT_JOINT)
            .order_by('created_at', 'pk')
            .values_list('lead_id', 'created_at')):
        premier_joint.setdefault(lead_id, instant)
    premier_devis = {}
    for ligne in devis_envoyes_par_lead(company, ids):
        premier_devis.setdefault(ligne['lead_id'], ligne['date_envoi'])
    acceptes = leads_avec_devis_accepte(company, ids)

    semaines = {}
    for lead in leads:
        lundi = _jour_local(lead.date_creation)
        lundi -= datetime.timedelta(days=lundi.weekday())
        bloc = semaines.setdefault(lundi, {
            'crees': 0, 'delais': [], 'joints': 0, 'devis': 0,
            'acceptes': 0})
        bloc['crees'] += 1
        if lead.first_contacted_at is not None:
            bloc['delais'].append(max(0.0, (
                lead.first_contacted_at - lead.date_creation
            ).total_seconds() / 3600.0))
        joint = premier_joint.get(lead.pk)
        if joint is not None and joint - creation[lead.pk] <= (
                datetime.timedelta(days=COHORTE_JOINT_JOURS)):
            bloc['joints'] += 1
        devis = premier_devis.get(lead.pk)
        if devis is not None and devis - creation[lead.pk] <= (
                datetime.timedelta(days=COHORTE_DEVIS_JOURS)):
            bloc['devis'] += 1
        if lead.pk in acceptes:
            bloc['acceptes'] += 1
    return [{
        'semaine': lundi.isoformat(),
        'crees': bloc['crees'],
        'premier_contact_median_h': (
            round(statistics.median(bloc['delais']), 1)
            if bloc['delais'] else None),
        'joints_14j': bloc['joints'],
        'devis_21j': bloc['devis'],
        'acceptes': bloc['acceptes'],
    } for lundi, bloc in sorted(semaines.items())]


#: Jusqu'où le calendrier est lu d'office (les deux périodes de 30 jours, et
#: de quoi reculer par-dessus une longue fermeture).
CALENDRIER_LU_JOURS = 180


def debut_periode_precedente(debut, today, jours, ouvres):
    """Le début de la période d'avant : elle finit la veille de ``debut`` et
    compte autant de jours OUVRÉS que la courante. De même longueur d'abord,
    puis allongée ou raccourcie jour par jour. Une période courante sans aucun
    jour ouvré garde la même longueur. Pur."""
    un_jour = datetime.timedelta(days=1)
    voulu = sum(debut <= jour <= today for jour in ouvres)
    depart = debut - datetime.timedelta(days=jours)
    if not voulu:
        return depart
    compte = sum(depart <= jour < debut for jour in ouvres)
    plancher = min(ouvres)
    while compte < voulu and depart > plancher:
        depart -= un_jour
        compte += depart in ouvres
    while compte > voulu:
        compte -= depart in ouvres
        depart += un_jour
    return depart


# ── Le contrôle VIDE (L5S-043) ───────────────────────────────────────────────

def controle_vide(raison):
    """Le contrôle sans aucune ligne ni aucun nom, qui DIT pourquoi (``raison``) :
    la forme d'``exemple_vide``, neuve à chaque appel. Aucune société n'est lue :
    ``premier_contact_heures`` et ``delai_heures`` restent ``None``."""
    from . import controle_listes

    return {
        'periode_jours': JOURS_DEFAUT, 'owner': None, 'segment': None,
        'commerciaux': [],
        'seuils': {'retard_alerte_jours': RETARD_ALERTE_JOURS,
                   'tache_attente_jours': TACHE_ATTENTE_JOURS,
                   'reports_min': REPORTS_MIN, 'premier_contact_heures': None},
        'verdict': {'niveau': NIVEAU_VIDE, 'du': 0, A_TEMPS: 0, EN_RETARD: 0,
                    SAUTEES: 0, OUVERT: 0, 'reportees': 0, 'a_temps_pct': None,
                    'precedent_a_temps_pct': None,
                    'repere': controle_listes.repere(0, None),
                    'comptes': controle_listes.comptes(
                        controle_listes.etapes_par_sort((), (), ()))},
        'jours': [], 'par_commercial': [], 'sans_responsable': None,
        'jours_ouvres': [],
        'exceptions': {
            'en_retard': {
                'total': 0, 'rappels_manuels': 0, 'lignes': []},
            'taches_en_attente': {
                'total': 0, 'decisions_attendues': 0, 'lignes': []},
            'reports': {'total': 0, 'plusieurs_fois': 0, 'lignes': []},
            'sans_prochaine_etape': {
                'total': 0, 'sans_responsable': 0, 'lignes': []},
            'standby_echus': {'total': 0, 'lignes': []},
            'premier_contact_hors_delai': {
                'total': 0, 'delai_calendaire_seul': 0, 'lignes': []},
            'mises_au_froid': {'total': 0, 'lignes': []},
            'froid_avant_regle': {'total': 0, 'lignes': []}},
        'par_type': [],
        'premier_contact': {'nouveaux': 0, 'dans_le_delai': 0,
                            'mediane_minutes': None, 'delai_heures': None,
                            'plus_longue_attente_heures': None},
        'periode_precedente': None,
        'resultats': {'visites_planifiees': 0, 'devis_envoyes': 0,
                      'devis_acceptes': 0},
        'cohorte_hebdo': [],
        'definition_joint': DEFINITION_JOINT,
        'raison': raison,
        'liste': None,
        # L5S-271 — aucun chiffre servi, aucune portée à annoncer.
        'portee': None,
    }


def a_des_fiches_a_suivre(company, user):
    """Vrai si ``user`` est responsable d'au moins un lead actif de ``company``."""
    from .models import Lead

    return Lead.objects.filter(
        company=company, owner=user, is_archived=False).exists()


# ── LA lecture ───────────────────────────────────────────────────────────────

def controle_suivi(company, user, *, jours=JOURS_DEFAUT, owner=None,
                   maintenant=None, segment=None, ouverte=None):
    """Le bloc « Contrôle du suivi » — EXACTEMENT la forme de
    ``contract_samples/controle_suivi.json``.

    ``jours`` ∈ ``JOURS_AUTORISES`` et ``owner`` (un responsable de la portée,
    ou ``None``) sont validés par ``parametres_controle`` en amont.
    AGR542 — ``segment`` (validé par ``parametre_segment``) restreint la
    PORTÉE aux leads de ce segment : toutes les listes et tous les compteurs
    en découlent ; aucune règle de mesure ne change. Servi en écho.
    ``maintenant`` (instant aware) est injectable pour les tests ; le JOUR est
    celui d'Africa/Casablanca. ``ouverte`` (L5S-068, ``(clé, page)``) :
    la liste derrière un nombre, servie dans ``liste`` (sinon ``None``)."""
    from django.db.models import Q
    from django.utils import timezone

    from apps.notifications.calendar_utils import jours_ouvres_entre
    from core.dates import aujourd_hui_local
    from core.scoping import portee_memorisee

    from .portee_selectors import portee_leads

    from . import cadence_absence, controle_listes, horaires
    from .file_suivi import jours_ouvres_de
    from .models import Lead, RelanceEtape
    from .leads_premier_contact import lead_sla_hours

    maintenant = maintenant or timezone.now()
    today = aujourd_hui_local(maintenant)
    jours = int(jours)
    debut = today - datetime.timedelta(days=jours - 1)
    plancher = today - datetime.timedelta(days=CALENDRIER_LU_JOURS)
    calendrier = jours_ouvres_entre(company, plancher, today)
    debut_precedent = debut_periode_precedente(
        debut, today, jours, calendrier)
    sla = lead_sla_hours(company)

    # L5S-271 — la hiérarchie n'est lue qu'une fois : aucune requête de plus.
    with portee_memorisee():
        # La portée de la file (ACRM28) : propriétaire ET périmètre d'entités.
        portee = portee_leads(
            filtrer_par_segment(
                Lead.objects.filter(company=company, is_archived=False),
                segment),
            user)
        portee_servie = _portee_servie(user)
    portee_ids = portee.values('id')
    proprietaire = dict(portee.values_list('id', 'owner_id'))

    with horaires.cache_local():
        # Les étapes dues sur les DEUX périodes (courante et précédente),
        # annulations du moteur exclues du dénominateur ; et, dans la MÊME
        # requête, les étapes retirées pendant l'une ou l'autre (L5S-067).
        annulee = Q(statut=RelanceEtape.Statut.ANNULEE)
        lues = list(
            RelanceEtape.objects
            .filter(company=company, lead_id__in=portee_ids)
            .filter((Q(due_date__gte=debut_precedent, due_date__lte=today)
                     & ~annulee)
                    | (annulee & Q(traite_le__gte=_debut_du_jour(
                        debut_precedent))))
            .only('id', 'lead', 'statut', 'due_date', 'due_at',
                  'traite_le', 'created_at', 'cadence_depart', 'cle',
                  'libelle', 'cadence', 'canal', 'outcome', 'nb_reports'))
        dues, retirees = _separer_les_retirees(lues)
        etapes_echues, taches_anciennes, reportees = _etapes_ouvertes_lues(
            company, portee_ids, today)
        candidats = _candidats_premier_contact(
            company, portee_ids, maintenant, sla)
        standby = _standby_candidats(portee, today)
        rappels = rappels_manuels_echus(portee, company, today)
        # CAD35 + calendrier de la société — chargés UNE fois, EN LOT, sur la
        # fenêtre que les chiffres couvrent réellement : la plus ancienne des
        # deux périodes, la plus ancienne échéance en retard, la plus
        # ancienne tâche ouverte, le plus ancien lead qui attend son premier
        # contact (jamais une durée inventée).
        borne = min([debut_precedent]
                    + [e.due_date for e in etapes_echues]
                    + [lead.relance_date for lead in rappels]
                    + [_jour_local(t.created_at) for t in taches_anciennes]
                    + [_jour_local(lead.date_creation) for lead in candidats]
                    + [lead.parc_jusqu_au for lead in standby])
        absences = cadence_absence.couverture(company, borne, today)
        ouvres = ({jour for jour in calendrier if jour >= borne}
                  if borne >= plancher
                  else jours_ouvres_entre(company, borne, today))

        # D-SUIVI-24 — le plus ancien d'abord, étapes et rappels mêlés.
        en_retard = sorted(
            _en_retard(etapes_echues, today, absences, ouvres)
            + _rappels_en_retard(rappels, today, absences, ouvres),
            key=lambda paire: paire[1]['due_date'])
        taches = _taches_en_attente(taches_anciennes, today, absences, ouvres)
        reports = _reports(reportees)
        sans_etape = controle_listes.sans_prochaine_etape(
            company, portee, proprietaire, today)
        hors_delai = _premier_contact_hors_delai(
            candidats, company, maintenant, sla, ouvres)

        periode_tous = [e for e in dues if e.due_date >= debut]
        periode = [e for e in periode_tous
                   if owner is None or proprietaire.get(e.lead_id) == owner]
        precedente_tous = [e for e in dues if e.due_date < debut]
        precedente = [e for e in precedente_tous
                      if owner is None or proprietaire.get(e.lead_id) == owner]
        cases, en_retard_du_jour, verdict, par_type = _mesure_de_la_periode(
            periode, today, absences, proprietaire, ouvres)
        retirees = [e for e in retirees
                    if owner is None or proprietaire.get(e.lead_id) == owner]
        bascule = _debut_du_jour(debut)
        sorts = controle_listes.etapes_par_sort(
            periode, [e for e in retirees if e.traite_le >= bascule],
            _reportees_de_la_periode(reports, debut, today, owner))
        sorts_precedents = controle_listes.etapes_par_sort(
            precedente, [e for e in retirees if e.traite_le < bascule],
            _reportees_de_la_periode(
                reports, debut_precedent,
                debut - datetime.timedelta(days=1), owner))
        verdict['comptes'] = controle_listes.comptes(sorts)
        echus = _standby_echus(standby, today, absences, ouvres)
        froids = controle_listes.mises_au_froid(company, portee_ids, today)
        froids_anciens = controle_listes.froid_avant_regle(
            company, portee, proprietaire)
        liste = ouverte and controle_listes.page_de_liste(
            company, ouverte, owner, sorts, {
                'en_retard': en_retard, 'taches_en_attente': taches,
                'reports': reports, 'sans_prochaine_etape': sans_etape,
                'premier_contact_hors_delai': hors_delai,
                'standby_echus': echus, 'mises_au_froid': froids,
                'froid_avant_regle': froids_anciens})

        exceptions = {
            'en_retard': _liste_en_retard(en_retard, owner),
            'taches_en_attente': _liste_taches(taches, owner),
            # Toutes les étapes reportées sont listées ; `plusieurs_fois` dit
            # combien l'ont été `REPORTS_MIN` fois ou plus (sur TOUTE la liste
            # du commercial lu, pas sur les seules lignes servies).
            'reports': _liste_reports(reports, owner),
            'sans_prochaine_etape': {
                **_liste(sans_etape, owner),
                'sans_responsable': sum(
                    owner is None and p is None for p, _l in sans_etape)},
            # L5S-226 — la carte « SLA premier contact » compte en heures
            # calendaires : ceux qu'elle compte et que le contrôle ne compte
            # pas encore, parce que des jours non ouvrés sont retirés.
            'premier_contact_hors_delai': {
                **_liste(hors_delai, owner),
                'delai_calendaire_seul': sum(
                    owner is None or lead.owner_id == owner
                    for lead in candidats) - sum(
                    owner is None or proprietaire_ligne == owner
                    for proprietaire_ligne, _l in hors_delai)},
            'standby_echus': _liste(echus, owner),
            'mises_au_froid': _liste(froids, owner),
            # D-SUIVI-29 — une information : ne pèse sur aucun niveau.
            'froid_avant_regle': _liste(froids_anciens, owner),
        }
        retard_alerte = any(
            ligne['jours_de_retard'] >= RETARD_ALERTE_JOURS
            for proprietaire_id, ligne in en_retard
            if owner is None or proprietaire_id == owner)
        if (retard_alerte or exceptions['sans_prochaine_etape']['total']
                or exceptions['premier_contact_hors_delai']['total']):
            niveau = NIVEAU_ALERTE
        elif (exceptions['en_retard']['total']
              or exceptions['taches_en_attente']['total']
              or exceptions['standby_echus']['total']
              or exceptions['reports']['plusieurs_fois']):
            niveau = NIVEAU_ATTENTION
        elif (not any(case['du'] for case in cases.values())
              and not exceptions['reports']['total']
              and not exceptions['mises_au_froid']['total']):
            niveau = NIVEAU_VIDE
        else:
            niveau = NIVEAU_OK

        # Une case par jour calendaire, du plus ancien à aujourd'hui (« pas
        # encore de données » quand le verdict est vide : aucune case, comme
        # `exemple_vide`). `ouvre` : le calendrier de la société, lu en lot
        # (`notifications.calendar_utils.jours_ouvres_entre`).
        frise = []
        if niveau != NIVEAU_VIDE:
            for decalage in range(jours):
                jour = debut + datetime.timedelta(days=decalage)
                case = cases.get(jour, _compteurs())
                frise.append({
                    'date': jour.isoformat(),
                    'ouvre': jour in ouvres,
                    'aujourdhui': jour == today,
                    'du': case['du'],
                    A_TEMPS: case[A_TEMPS],
                    EN_RETARD: case[EN_RETARD],
                    SAUTEES: case[SAUTEES],
                    OUVERT: case[OUVERT],
                    'etat': _etat_du_jour(
                        case, en_retard_du_jour.get(jour, 0)),
                })

        arrives = _leads_arrives(portee, owner, debut_precedent)
        premier_contact, contact_precedent = (
            _premier_contact(portee, owner, debut, maintenant, sla, company,
                             ouvres, leads=leads)
            for leads in (
                [x for x in arrives if x.date_creation >= bascule],
                [x for x in arrives if x.date_creation < bascule]))
        precedent_pct, par_type_avant = _mesure_d_avant(
            precedente, today, absences, proprietaire, ouvres)

        # Les responsables concernés (la période courante de TOUTE la portée
        # et chaque liste d'exceptions, jamais filtrés sur ``owner``) : la
        # liste ``commerciaux`` et, une ligne chacun, ``par_commercial`` —
        # lus sur les données DÉJÀ chargées, aucune requête de plus.
        concernes = {proprietaire.get(e.lead_id) for e in periode_tous}
        for lignes in (en_retard, taches, reports, sans_etape, hors_delai):
            concernes.update(proprietaire_id for proprietaire_id, _l in lignes)
        commerciaux = _commerciaux(concernes)
        par_commercial = _par_commercial(
            periode_tous, en_retard, today, absences, proprietaire, ouvres,
            commerciaux, precedente_tous)
        # Même mesure pour les fiches sans responsable, à part du tableau.
        sans_responsable = _par_commercial(
            periode_tous, en_retard, today, absences, proprietaire, ouvres,
            [{'id': None, 'nom': SANS_RESPONSABLE}] if None in concernes
            else [], precedente_tous)

    resultats, resultats_cumules = (
        _resultats(company, portee, owner, depuis)
        for depuis in (debut, debut_precedent))
    return {
        'periode_jours': jours,
        'owner': owner,
        # AGR542 — écho du paramètre (``None`` = tous les segments).
        'segment': segment,
        'commerciaux': commerciaux,
        'seuils': {
            'retard_alerte_jours': RETARD_ALERTE_JOURS,
            'tache_attente_jours': TACHE_ATTENTE_JOURS,
            'reports_min': REPORTS_MIN,
            'premier_contact_heures': sla,
        },
        'verdict': {
            'niveau': niveau,
            'du': verdict['du'],
            'a_temps': verdict[A_TEMPS],
            'en_retard': verdict[EN_RETARD],
            'sautees': verdict[SAUTEES],
            'ouvert': verdict[OUVERT],
            'reportees': verdict['reportees'],
            'a_temps_pct': _pct(verdict[A_TEMPS], verdict['du']),
            'precedent_a_temps_pct': precedent_pct,
            # L5S-079 — de quoi lire ``a_temps_pct``.
            'repere': controle_listes.repere(verdict['du'], precedent_pct),
            'comptes': verdict['comptes'],
        },
        'jours': frise,
        'par_commercial': par_commercial,
        'sans_responsable': sans_responsable[0] if sans_responsable else None,
        'jours_ouvres': jours_ouvres_de(company),
        'exceptions': exceptions,
        'par_type': _lignes_par_type(par_type, par_type_avant),
        'premier_contact': premier_contact,
        'resultats': resultats,
        'periode_precedente': controle_listes.periode_precedente(
            debut_precedent, debut, sorts_precedents, contact_precedent,
            (resultats_cumules, resultats),
            controle_listes.passages_au_froid_avant(
                company, portee_ids, owner, today)),
        # CADV65 — additif : la cohorte hebdomadaire (créés → joints → devis).
        'cohorte_hebdo': _cohorte_hebdo(company, portee, owner, debut),
        'definition_joint': DEFINITION_JOINT,
        # L5S-043 — servi ; seul ``controle_vide`` porte une raison.
        'raison': None,
        # L5S-068 — la liste ouverte par ``?liste=``.
        'liste': liste,
        # L5S-271 — la portée du DEMANDEUR (jamais celle de ``owner``).
        'portee': portee_servie,
    }
