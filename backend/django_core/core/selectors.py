"""Sélecteurs transverses de la couche fondation ``core`` (YRBAC11).

``TenantMixin`` scope automatiquement le queryset générique d'un
``ModelViewSet`` (liste + ``get_object`` du détail), mais les vues
FONCTIONNELLES (``@api_view``) et les ``@action`` qui chargent un objet « à la
main » via ``Model.objects.get(pk=…)``/``get_object_or_404(Model, pk=…)``
peuvent oublier de re-borner à la société de l'appelant — un ID d'une AUTRE
société serait alors accessible (fuite cross-tenant).

``get_company_object`` est le remplacement canonique : filtre TOUJOURS par
``company`` (+ une portée additionnelle optionnelle, ex.
``core.scoping.visible_user_ids``) et renvoie un 404 INDISTINCT de « l'objet
n'existe pas » — jamais un signal différent pour « existe mais pas à toi »
(l'existence d'un enregistrement d'une autre société est elle-même sensible).

``core`` reste FONDATION : aucun import d'app métier au niveau module (le
seul couplage est le paramètre ``model`` passé par l'appelant).
"""
from __future__ import annotations

from django.http import Http404

import logging

logger = logging.getLogger(__name__)


def get_company_object(model_or_queryset, pk, user, extra_scope=None,
                       **extra_filters):
    """Renvoie l'instance scopée à la société de ``user`` d'id ``pk``, ou lève
    ``Http404`` — INDISTINCTEMENT d'un ``pk`` inexistant.

    Args:
        model_or_queryset: une classe de modèle Django (doit porter un champ
            ``company``), OU un queryset déjà construit (ex. avec
            ``select_related``/``prefetch_related`` pour éviter le N+1) — les
            DEUX sont acceptés, le filtrage société/portée s'applique dessus.
        pk: la clé primaire demandée (brute, non validée par l'appelant).
        user: ``request.user``. Sans société (et sans superuser), renvoie
            TOUJOURS 404 (jamais de fuite implicite).
        extra_scope: callable optionnel ``qs, user -> qs`` appliqué APRÈS le
            filtre société (ex. ``core.scoping.scope_queryset`` pour borner en
            plus à la portée d'équipe/sous-arbre d'un rôle narrowed). Ignoré
            (aucun narrowing) si ``None`` — comportement historique.
        **extra_filters: filtres additionnels appliqués tels quels (ex.
            ``confidentialite='public'``).

    Un superuser SANS société voit tout (comportement plateforme historique,
    identique à ``TenantMixin``) ; un superuser AVEC société reste scopé à
    cette société (usage ERP normal).
    """
    qs = (
        model_or_queryset.objects.all()
        if hasattr(model_or_queryset, 'objects')
        else model_or_queryset
    )
    company_id = getattr(user, 'company_id', None)
    if company_id:
        qs = qs.filter(company_id=company_id)
    elif not getattr(user, 'is_superuser', False):
        qs = qs.none()
    if extra_filters:
        qs = qs.filter(**extra_filters)
    if extra_scope is not None:
        qs = extra_scope(qs, user)
    obj = qs.filter(pk=pk).first()
    if obj is None:
        # Message générique — jamais « appartient à une autre société » :
        # l'existence d'un enregistrement hors-société est elle-même une
        # fuite (IDOR par énumération).
        raise Http404('Introuvable.')
    return obj


# ── SCA25 — signature d'email brandée (BrandedTemplate FG393) ────────────────
# Code d'usage canonique du modèle de signature d'email d'une société. Un
# ``BrandedTemplate(company, kind='email', code=EMAIL_SIGNATURE_CODE)`` actif,
# s'il existe, pilote la signature des emails transactionnels ; sinon on retombe
# sur « L'équipe {nom de la société} ». Constante ici (et non en dur dans
# ``ventes``) pour rester la SEULE source du code d'usage.
EMAIL_SIGNATURE_CODE = 'signature'


# ── NTWFL1 — Matrice d'approbation d'entreprise unifiée ─────────────────────

def matrices_approbation(company, type_objet=None):
    """Lignes ACTIVES de ``MatriceApprobation`` d'une société (QuerySet).

    Lecture seule, scopée société. ``type_objet`` filtre optionnellement (les
    appelants connaissent toujours le type qu'ils résolvent)."""
    from core.models import MatriceApprobation
    qs = MatriceApprobation.objects.filter(company=company, actif=True)
    if type_objet is not None:
        qs = qs.filter(type_objet=type_objet)
    return qs.order_by('type_objet', 'departement', 'id')


def resoudre_matrice(company, type_objet, montant=None, departement=None):
    """Résout la ligne de ``MatriceApprobation`` la plus SPÉCIFIQUE (NTWFL1).

    Parcourt les lignes actives de ``company`` pour ``type_objet`` qui
    couvrent (``montant``, ``departement``) via ``MatriceApprobation.couvre``
    et renvoie la plus spécifique : la règle la plus spécifique gagne dans
    l'ordre — département+montant > département seul > montant seul > défaut.
    Renvoie ``None`` si aucune ligne active ne s'applique (l'appelant retombe
    alors sur son comportement legacy — AUCUNE donnée existante perdue).
    """
    if company is None or not type_objet:
        return None
    candidats = [
        m for m in matrices_approbation(company, type_objet=type_objet)
        if m.couvre(montant, departement)
    ]
    if not candidats:
        return None

    def _cle(matrice):
        departement_specifique = 1 if matrice.departement else 0
        largeur = matrice.largeur_intervalle()
        intervalle_borne = 1 if largeur is not None else 0
        largeur_tri = -largeur if largeur is not None else None
        return (
            departement_specifique,
            intervalle_borne,
            largeur_tri if largeur_tri is not None else 0,
            matrice.id,
        )

    candidats.sort(key=_cle, reverse=True)
    return candidats[0]


# ── NTWFL3 — délégation de vacances (XKB3) appliquée aux étapes BPM ─────────

def delegants_actifs_pour(suppleant, company, at=None):
    """NTWFL3 — adaptateur mince : IDs des délégants pour lesquels
    ``suppleant`` détient une délégation ACTIVE, pour affichage/décision
    « au nom de » des étapes ``core.WorkflowStepInstance``.

    ``core`` reste fondation : délègue à ``core.workflow.delegants_actifs_pour``
    (registre branché par ``apps.automation``, jamais un import direct de
    cette app depuis ``core``). Liste vide si aucune délégation active."""
    from core.workflow import delegants_actifs_pour as _resoudre
    return _resoudre(suppleant, company, at=at)


# ── NTWFL13 — bibliothèque de champs de formulaire réutilisables ────────────

def resoudre_champs_formulaire(schema, company):
    """NTWFL13 — développe les entrées ``{"ref": <id>}`` d'un ``schema`` de
    ``FormulaireDefinition`` en fusionnant les attributs LUS EN DIRECT sur
    ``FormulaireChampReutilisable`` (``nom``/``type``/``options``).

    C'est ce qui garantit « un champ réutilisable modifié met à jour son
    libellé PARTOUT où il est référencé, sans dupliquer sa définition » —
    aucune copie n'est jamais stockée dans ``schema``, seule la référence
    (``ref``) l'est ; la résolution se fait à CHAQUE lecture. Une entrée
    sans ``ref`` (champ inline classique) est renvoyée telle quelle. Une
    ``ref`` qui ne résout à rien (champ réutilisable supprimé, hors société)
    est renvoyée telle quelle aussi — jamais d'exception, jamais un schéma
    tronqué. Les attributs PROPRES à l'entrée (``requis``, ``repetable``)
    priment toujours sur ceux du champ référencé."""
    from core.models import FormulaireChampReutilisable

    if not schema:
        return []
    resultat = []
    for entree in schema:
        if not isinstance(entree, dict) or not entree.get('ref'):
            resultat.append(entree)
            continue
        champ = FormulaireChampReutilisable.objects.filter(
            pk=entree['ref'], company=company).first()
        if champ is None:
            resultat.append(entree)
            continue
        # nom/type/options sont INTRINSÈQUES au champ source — ils suivent
        # TOUJOURS sa dernière valeur (jamais figés dans le schéma). Seuls
        # les attributs D'USAGE (requis, repetable...) restent propres à
        # CETTE entrée (un même champ peut être requis dans un formulaire,
        # optionnel dans un autre).
        fusion = dict(entree)
        fusion['nom'] = champ.nom
        fusion['type'] = champ.type
        fusion['options'] = champ.options
        resultat.append(fusion)
    return resultat


def resolve_email_signature(company, nom_societe='', **context) -> str:
    """Signature à apposer au bas d'un email transactionnel d'une société.

    ``core`` reste FONDATION : la SIGNATURE elle-même vient soit d'un
    ``BrandedTemplate`` (kind ``email``, code ``signature``, FG393) que la
    société a rédigé — rendu par ``core.templating`` (substitution littérale,
    aucun code exécuté) —, soit d'un REPLI neutre « L'équipe {nom de la
    société} ». Plus aucun nom codé en dur (TAQINOR) : la marque du fondateur
    ne s'affiche que parce que SON ``CompanyProfile.nom`` vaut « TAQINOR » —
    comportement préservé PAR LA DONNÉE, jamais par le code.

    ``nom_societe`` est fourni par l'appelant (résolu depuis
    ``CompanyProfile`` — que ``core`` ne connaît pas). ``context`` alimente les
    placeholders ``{{ … }}`` du modèle (ex. ``reference``). Ne lève jamais :
    toute erreur retombe sur le repli neutre.
    """
    from core.templating import rendre  # import local : évite tout cycle

    nom = (nom_societe or '').strip()
    fallback = f"L'équipe {nom}" if nom else "L'équipe"

    if company is None:
        return fallback
    try:
        from core.models import BrandedTemplate
        tpl = (
            BrandedTemplate.objects
            .filter(company=company, kind=BrandedTemplate.KIND_EMAIL,
                    code=EMAIL_SIGNATURE_CODE, actif=True)
            .first()
        )
    except Exception:  # noqa: BLE001 — un email ne casse jamais sur ce point (D-ENF22-BLE001)
        logger.warning("resolve email signature : échec ignoré, comportement dégradé", exc_info=True)
        tpl = None
    if tpl is None or not (tpl.corps or '').strip():
        return fallback

    ctx = {'nom': nom, 'nom_societe': nom, 'equipe': fallback}
    ctx.update(context)
    rendu = rendre(tpl.corps, ctx).strip()
    return rendu or fallback


# ── VX76 — wrapper HTML de marque UNIQUE pour les emails transactionnels ─────
def wrap_email_html(
        sujet, corps_texte, *, company_nom='', company_adresse='',
        company_telephone='', company_email='', couleur_principale='',
        bouton=None, motif='', reglage='', apercu=''):
    """Rend ``templates/email/base.html`` (logo textuel + en-tête navy + pied)
    autour d'un corps texte brut existant.

    ``core`` reste FONDATION : ce wrapper ne fait que RENDRE — aucune logique
    métier, aucun changement de statut, aucun nouvel EmailLog/chatter (RULE #4
    du même esprit : un moteur de rendu ne décide jamais). Le corps texte brut
    est converti en HTML minimal (retours à la ligne → ``<br>``, échappé pour
    éviter toute injection) et injecté dans le bloc central du gabarit. Les
    identifiants de société sont fournis par l'appelant (résolus via
    ``apps.parametres.selectors.company_identity`` — que ``core`` ne connaît
    pas). Ne lève jamais : une erreur de rendu retombe sur le corps texte brut
    tel quel (repli identique au comportement actuel).

    NT-48 — ``bouton`` : ``(libellé, adresse)`` ; ``motif`` : pourquoi on reçoit
    ce message ; ``reglage`` : l'adresse où l'arrêter ; ``apercu`` :
    ce que la messagerie montre à côté de l'objet. Un message avec motif a
    aussi ses couleurs de mode sombre."""
    from django.template.loader import render_to_string
    from django.utils.html import escape, linebreaks

    try:
        corps_html = linebreaks(escape(corps_texte or ''))
        return render_to_string('email/base.html', {
            'sujet': sujet or '',
            'corps_html': corps_html,
            'company_nom': company_nom or '',
            'company_adresse': company_adresse or '',
            'company_telephone': company_telephone or '',
            'company_email': company_email or '',
            'couleur_principale': couleur_principale or '',
            'bouton': bouton, 'motif': motif, 'reglage': reglage,
            'apercu': ' '.join((apercu or '').split())[:140],
        })
    except Exception:  # noqa: BLE001 — un email ne casse jamais sur ce point (D-ENF22-BLE001)
        logger.warning("wrap email html : échec ignoré, comportement dégradé", exc_info=True)
        return corps_texte or ''


# ── NTWFL23 — audit de processus : temps par étape et goulot d'étranglement ──
#
# La question « où mon processus perd-il du temps ? » n'a jamais de réponse
# tant qu'on ne mesure pas les étapes RÉELLEMENT clôturées. Ce sélecteur ne
# lit que des ``WorkflowStepInstance`` décidées (``decided_le`` renseigné) et
# en tire, par étape du MODÈLE (``WorkflowStepDefinition``), la durée observée
# ``decided_le - created_at`` (moyenne / médiane / p90), le taux de rejet et le
# taux d'escalade SLA. Lecture seule, aucune écriture, bornée à la société.


def _percentile_rang_proche(valeurs_triees, fraction):
    """Percentile par RANG LE PLUS PROCHE (pas d'interpolation).

    ``valeurs_triees`` est une liste NON VIDE déjà triée croissante ;
    ``fraction`` ∈ ]0, 1]. Choix du rang le plus proche (et non une
    interpolation linéaire) pour que la valeur renvoyée soit TOUJOURS une
    durée réellement observée — un p90 « interpolé » n'existe dans aucun
    dossier et ne se justifie pas devant un auditeur."""
    import math
    n = len(valeurs_triees)
    rang = math.ceil(fraction * n)
    rang = min(max(rang, 1), n)
    return valeurs_triees[rang - 1]


def _mediane(valeurs_triees):
    """Médiane d'une liste NON VIDE déjà triée croissante."""
    n = len(valeurs_triees)
    milieu = n // 2
    if n % 2:
        return valeurs_triees[milieu]
    return (valeurs_triees[milieu - 1] + valeurs_triees[milieu]) / 2


def analyse_goulots_workflow(company, definition_id, periode=None):
    """NTWFL23 — durées observées par étape + goulot d'une définition BPM.

    ``periode`` : chaîne ``'AAAA-MM'`` (restreint aux décisions de ce mois) ou
    ``None`` (tout l'historique). Renvoie ``None`` si la définition n'existe
    pas POUR CETTE SOCIÉTÉ — la définition d'un autre tenant est donc
    indistinguable d'une définition inexistante (jamais de fuite).

    Structure renvoyée::

        {'definition_id', 'definition_code', 'definition_nom', 'periode',
         'nb_instances', 'etapes': [{'step_def_id', 'ordre', 'nom',
         'nb_decisions', 'duree_moyenne_h', 'duree_mediane_h', 'duree_p90_h',
         'taux_rejet', 'taux_escalade', 'goulot'}, ...],
         'goulot_ordre': int|None}

    Une étape sans AUCUNE décision clôturée sur la période porte des durées
    ``None`` (jamais 0 : « pas mesuré » et « instantané » ne sont pas la même
    information) et ne peut pas être élue goulot. Le goulot est l'étape à la
    durée MOYENNE la plus élevée parmi celles réellement mesurées."""
    from .models import (
        WorkflowDefinition, WorkflowInstance, WorkflowStepInstance,
    )

    if company is None or not definition_id:
        return None
    definition = WorkflowDefinition.objects.filter(
        company=company, pk=definition_id).first()
    if definition is None:
        return None

    decidees = WorkflowStepInstance.objects.filter(
        company=company,
        instance__definition=definition,
        decided_le__isnull=False,
    )
    if periode:
        try:
            annee, mois = (int(p) for p in str(periode).split('-')[:2])
        except (TypeError, ValueError):
            pass
        else:
            decidees = decidees.filter(
                decided_le__year=annee, decided_le__month=mois)

    par_step_def = {}
    for step in decidees.values(
            'step_def_id', 'statut', 'created_at', 'decided_le'):
        seau = par_step_def.setdefault(
            step['step_def_id'],
            {'durees': [], 'rejets': 0, 'escalades': 0, 'total': 0})
        seau['total'] += 1
        if step['statut'] == WorkflowStepInstance.STATUT_REJETE:
            seau['rejets'] += 1
        elif step['statut'] == WorkflowStepInstance.STATUT_ESCALADE:
            seau['escalades'] += 1
        ecart = step['decided_le'] - step['created_at']
        seau['durees'].append(ecart.total_seconds() / 3600.0)

    etapes = []
    for step_def in definition.steps.order_by('ordre', 'id'):
        seau = par_step_def.get(step_def.pk)
        if not seau or not seau['durees']:
            etapes.append({
                'step_def_id': step_def.pk,
                'ordre': step_def.ordre,
                'nom': step_def.nom,
                'nb_decisions': 0,
                'duree_moyenne_h': None,
                'duree_mediane_h': None,
                'duree_p90_h': None,
                'taux_rejet': None,
                'taux_escalade': None,
                'goulot': False,
            })
            continue
        durees = sorted(seau['durees'])
        total = seau['total']
        etapes.append({
            'step_def_id': step_def.pk,
            'ordre': step_def.ordre,
            'nom': step_def.nom,
            'nb_decisions': total,
            'duree_moyenne_h': round(sum(durees) / len(durees), 4),
            'duree_mediane_h': round(_mediane(durees), 4),
            'duree_p90_h': round(_percentile_rang_proche(durees, 0.9), 4),
            'taux_rejet': round(seau['rejets'] / total, 4),
            'taux_escalade': round(seau['escalades'] / total, 4),
            'goulot': False,
        })

    mesurees = [e for e in etapes if e['duree_moyenne_h'] is not None]
    goulot_ordre = None
    if mesurees:
        goulot = max(mesurees, key=lambda e: (e['duree_moyenne_h'], -e['ordre']))
        goulot['goulot'] = True
        goulot_ordre = goulot['ordre']

    return {
        'definition_id': definition.pk,
        'definition_code': definition.code,
        'definition_nom': definition.nom,
        'periode': periode or None,
        'nb_instances': WorkflowInstance.objects.filter(
            company=company, definition=definition).count(),
        'etapes': etapes,
        'goulot_ordre': goulot_ordre,
    }


# ── NTWFL28 — « Mes processus » : ce que l'utilisateur courant porte ─────────
#
# Un approbateur n'a aucune vue de CE QU'IL doit faire : ses étapes en attente
# sont noyées dans l'inbox globale. Ce sélecteur renvoie les processus dont
# l'utilisateur courant porte une étape, GROUPÉS par échéance.
#
# ``today`` est TOUJOURS passé par l'appelant (aucun ``aujourd'hui`` calculé au
# fond d'un helper) : le bucket d'une étape dépend de la date MÉTIER de
# Casablanca, que la vue résout une fois via ``core.dates.aujourd_hui_local``.
#
# PÉRIMÈTRE LIVRÉ : la moitié « instances de workflow FG366 ». La moitié
# « dossiers transverses » attend le modèle ``core.Dossier`` (NTWFL17) ; ce
# sélecteur est conçu pour l'accueillir sans changer sa forme de sortie (mêmes
# quatre seaux, une clé ``dossiers`` viendra à côté de ``instances``).

BUCKET_EN_RETARD = 'en_retard'
BUCKET_AUJOURD_HUI = 'aujourd_hui'
BUCKET_A_VENIR = 'a_venir'
BUCKET_SANS_ECHEANCE = 'sans_echeance'


def _bucket_echeance(echeance_date, today):
    """Seau d'échéance d'une date : retard / aujourd'hui / à venir / sans.

    Une étape SANS échéance tombe dans son propre seau — on ne lui invente
    jamais une date pour la ranger de force dans « à venir »."""
    if echeance_date is None:
        return BUCKET_SANS_ECHEANCE
    if echeance_date < today:
        return BUCKET_EN_RETARD
    if echeance_date == today:
        return BUCKET_AUJOURD_HUI
    return BUCKET_A_VENIR


def mes_processus(company, utilisateur, today):
    """NTWFL28 — processus BPM portés par ``utilisateur``, par échéance.

    Une instance est « à moi » si j'y porte une étape ENCORE EN ATTENTE dont
    je suis l'assigné (``WorkflowStepInstance.assignee``) et dont le processus
    est toujours en cours. ``today`` (date métier) est OBLIGATOIRE — le seau
    d'une ligne en dépend, et un helper ne doit jamais décider du « jour ».

    Renvoie ``{'en_retard': [...], 'aujourd_hui': [...], 'a_venir': [...],
    'sans_echeance': [...]}`` où chaque entrée décrit une étape à traiter ::

        {'instance_id', 'step_id', 'definition_code', 'definition_nom',
         'etape_nom', 'ordre', 'echeance', 'content_type_id', 'object_id'}

    ``echeance`` est la DATE métier de ``sla_echeance`` (ou ``None``).
    Lecture seule, bornée à la société ; jamais les étapes d'autrui."""
    from .dates import maintenant_local
    from .models import WorkflowInstance, WorkflowStepInstance

    seaux = {
        BUCKET_EN_RETARD: [],
        BUCKET_AUJOURD_HUI: [],
        BUCKET_A_VENIR: [],
        BUCKET_SANS_ECHEANCE: [],
    }
    if company is None or utilisateur is None or today is None:
        return seaux
    if not getattr(utilisateur, 'pk', None):
        return seaux

    steps = (
        WorkflowStepInstance.objects
        .filter(company=company,
                assignee=utilisateur,
                statut=WorkflowStepInstance.STATUT_EN_ATTENTE,
                instance__statut=WorkflowInstance.STATUT_EN_COURS)
        .select_related('instance', 'instance__definition', 'step_def')
        .order_by('sla_echeance', 'id')
    )
    for step in steps:
        echeance = (maintenant_local(step.sla_echeance).date()
                    if step.sla_echeance else None)
        seaux[_bucket_echeance(echeance, today)].append({
            'instance_id': step.instance_id,
            'step_id': step.pk,
            'definition_code': step.instance.definition.code,
            'definition_nom': step.instance.definition.nom,
            'etape_nom': step.step_def.nom,
            'ordre': step.ordre,
            'echeance': echeance,
            'content_type_id': step.instance.content_type_id,
            'object_id': step.instance.object_id,
        })
    return seaux


# ── NTWFL30 — alerte de charge d'approbateur (surcharge) ────────────────────
#
# Une chaîne d'approbation ne tombe pas en panne : elle s'engorge sur UNE
# personne. Ce sélecteur compte les items EN ATTENTE par assigné pour qu'un
# rapport admin puisse le SIGNALER. Il ne redistribue JAMAIS et ne délègue
# jamais tout seul — la redistribution ou la délégation temporaire (NTWFL3)
# reste une décision humaine.

#: Seuil par défaut au-delà duquel un approbateur est signalé en surcharge.
#: Configurable par l'appelant (``seuil=``) — jamais codé en dur ailleurs.
SEUIL_SURCHARGE_APPROBATEUR = 20


def charge_approbateur(company, utilisateur, periode=None):
    """NTWFL30 — nombre d'items d'approbation EN ATTENTE pour ``utilisateur``.

    ``periode`` : chaîne ``'AAAA-MM'`` restreignant le comptage aux étapes
    CRÉÉES ce mois-là, ou ``None`` (toute la charge en cours — le cas utile
    pour détecter une surcharge vivante). Renvoie un entier.

    Compte les ``WorkflowStepInstance`` encore en attente dont ``utilisateur``
    est l'assigné, sur un processus toujours en cours. Lecture seule."""
    from .models import WorkflowInstance, WorkflowStepInstance

    if company is None or not getattr(utilisateur, 'pk', None):
        return 0
    qs = WorkflowStepInstance.objects.filter(
        company=company,
        assignee=utilisateur,
        statut=WorkflowStepInstance.STATUT_EN_ATTENTE,
        instance__statut=WorkflowInstance.STATUT_EN_COURS,
    )
    if periode:
        try:
            annee, mois = (int(p) for p in str(periode).split('-')[:2])
        except (TypeError, ValueError):
            pass
        else:
            qs = qs.filter(created_at__year=annee, created_at__month=mois)
    return qs.count()


def rapport_charge_approbateurs(company, periode=None,
                                seuil=SEUIL_SURCHARGE_APPROBATEUR):
    """NTWFL30 — charge de TOUS les approbateurs d'une société, triée.

    Renvoie ``{'seuil': int, 'periode': str|None, 'approbateurs': [
    {'utilisateur_id', 'username', 'nb_en_attente', 'surcharge',
    'suggestion'}, ...]}`` trié par charge décroissante.

    ``surcharge`` est vrai STRICTEMENT au-delà du seuil (« >20 items »), et
    ``suggestion`` porte alors une phrase d'aide — une SUGGESTION de
    redistribution ou de délégation temporaire (NTWFL3), jamais une action
    automatique."""
    from django.db.models import Count

    from .models import WorkflowInstance, WorkflowStepInstance

    resultat = {'seuil': seuil, 'periode': periode or None,
                'approbateurs': []}
    if company is None:
        return resultat

    qs = WorkflowStepInstance.objects.filter(
        company=company,
        assignee__isnull=False,
        statut=WorkflowStepInstance.STATUT_EN_ATTENTE,
        instance__statut=WorkflowInstance.STATUT_EN_COURS,
    )
    if periode:
        try:
            annee, mois = (int(p) for p in str(periode).split('-')[:2])
        except (TypeError, ValueError):
            pass
        else:
            qs = qs.filter(created_at__year=annee, created_at__month=mois)

    lignes = (
        qs.values('assignee_id', 'assignee__username')
        .annotate(nb_en_attente=Count('id'))
        .order_by('-nb_en_attente', 'assignee_id')
    )
    for ligne in lignes:
        surcharge = ligne['nb_en_attente'] > seuil
        resultat['approbateurs'].append({
            'utilisateur_id': ligne['assignee_id'],
            'username': ligne['assignee__username'],
            'nb_en_attente': ligne['nb_en_attente'],
            'surcharge': surcharge,
            'suggestion': (
                "Approbateur en surcharge : envisagez de redistribuer une "
                "partie de ses approbations ou de poser une délégation "
                "temporaire." if surcharge else ''),
        })
    return resultat


def traitements_haut_risque(company, actifs_seuls=True):
    """NTGRC27 — traitements CNDP marqués « données sensibles / haut risque ».

    Sélecteur FIN, ajouté ici pour que les modules de conformité (``grc``)
    lisent le registre des traitements par un point d'entrée nommé plutôt que
    de dupliquer la règle « qu'est-ce qu'un traitement à haut risque » chacun
    de leur côté. ``core`` reste FONDATION : rien n'est importé d'une app
    métier, c'est ``core`` qui possède ``RegistreTraitement``.

    Toujours borné à une société ; trié de façon déterministe.
    """
    from .models import RegistreTraitement

    if company is None:
        return RegistreTraitement.objects.none()
    qs = RegistreTraitement.objects.filter(
        company=company, donnees_sensibles=True)
    if actifs_seuls:
        qs = qs.filter(actif=True)
    return qs.order_by('code', 'id')
