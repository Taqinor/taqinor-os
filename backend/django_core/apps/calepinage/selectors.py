"""Sélecteurs (lectures) du module Calepinage.

FRONTIÈRE INTER-APPS (import-linter) — une AUTRE app qui a besoin de LIRE des
données de ce module passe par une fonction de CE fichier, jamais en important
``apps.calepinage.models`` / ``.views``. Symétriquement, les lectures dont ce
module a besoin chez crm / ventes / ao passent par LEURS ``selectors.py``.

Toutes les fonctions sont en LECTURE PURE et BORNÉES SOCIÉTÉ : la société est
toujours celle passée en argument, jamais lue d'un corps de requête.
"""
from __future__ import annotations

import contextlib
import contextvars
import copy
import re

import logging

from django.db.models.signals import post_delete, post_save

logger = logging.getLogger(__name__)

#: CAL45 — les sections de réglages, dans l'ordre du contrat publié
#: (``contract_samples/parametres_calepinage.json``). Source unique de la FORME
#: rendue : l'endpoint, l'écran et les tests lisent la même liste.
SECTIONS_PARAMETRES = (
    'imagerie',
    'degagements',
    'zones_types',
    'gabarits_disposition',
    'presets',
    'favoris_materiel',
    # ACAL320 — ``gabarits_dossier`` retirée (jumelle dormante du modèle
    # ``GabaritDossierReglementaire``).
    # CAL130 — norme électrique applicable + coefficients SAISIS. Section
    # vide = aucune norme choisie (règle D5 : rien n'est supposé au Maroc).
    'norme_electrique',
    # CAL163 — paramètres de lestage SAISIS avec leur source. Section vide =
    # aucun coefficient connu, donc aucune feuille calculée.
    'lestage',
    # CALX145 — réglages de simulation, clés déclarées une par une dans
    # ``services/parametres_cles.py``. Section vide = rien de saisi, donc
    # chaque étape qui en dépend est OMISE en nommant ce qui manque.
    'simulation',
    # CALX145 — seuils électriques de la société (polystring, déséquilibre,
    # DC/AC, nomenclature, cos φ). Section vide = aucun verdict rendu.
    'electrique_societe',
    # CALX307 — configuration DOCUMENTAIRE par code de document (sections du
    # rapport retenues par la société). Section vide = tous les rapports
    # complets, le comportement d'aujourd'hui octet pour octet.
    'documents',
)

#: CAL246 — clés DÉRIVÉES publiées par ``GET /parametres/`` mais JAMAIS écrites :
#: elles ne sont pas des sections (aucune n'entre dans ``enregistrer_parametres``).
#: Le contrat les porte ; les gardes de cohérence les retirent avant de comparer.
#: CALX145/69 — ``registre`` rejoint ``kits`` : même mécanique, lecture seule.
#: ACAL961 — ``champs_preset`` (champs admis d'un préréglage) de même.
SECTIONS_LECTURE_SEULE = ('kits', 'registre', 'champs_preset')


def liste_calepinages(company, *, lead_id=None, client_id=None, statut=None,
                      depuis=None, q=None, inclure_archives=False):
    """CAL10 — les calepinages de ``company``, filtrés, en lecture pure.

    Args:
        company: la société — TOUJOURS celle passée, jamais lue d'un corps de
            requête. ``None`` renvoie un queryset VIDE (un filtre absent ne
            doit jamais se muer en absence de filtre).
        lead_id / client_id: restreint à un lead ou à un client.
        statut: ``brouillon`` / ``valide`` / ``perime``.
        depuis: date/heure — ne rend que ce qui a été créé à partir d'elle.
        q: recherche libre sur le TITRE (rien d'autre : on n'énumère pas
            l'annuaire client depuis ce module).
        inclure_archives: CAL208 — ``False`` (défaut) exclut les calepinages
            ARCHIVÉS (corbeille, ``apps.trash``) de la liste — un calepinage
            archivé n'est jamais soft-supprimé, il sort juste de la vue par
            défaut. ``True`` les inclut (écran corbeille).

    Returns:
        Un ``QuerySet`` ordonné du plus récent au plus ancien.
    """
    from .models import Calepinage

    if company is None:
        return Calepinage.objects.none()
    return appliquer_filtres_liste(
        Calepinage.objects.filter(company=company),
        lead_id=lead_id, client_id=client_id, statut=statut, depuis=depuis,
        q=q, inclure_archives=inclure_archives, company=company)


#: CALX406 / ACAL295 — la clé de ``presets`` qui restreint la vue au
#: responsable (ou au créateur) d'un calepinage.
CLE_VUE_RESTREINTE = 'vue_restreinte_au_responsable'


def vue_restreinte_au_responsable(company):
    """CALX406 — le réglage société, lu SANS deviner : ``True`` et rien d'autre.

    Une valeur absente, ``False``, ``"oui"`` ou ``1`` laisse la vue
    inchangée : on ne restreint jamais la vue d'une société qui n'a pas
    explicitement choisi de le faire.
    """
    if company is None:
        return False
    presets = parametres_de_societe(company).get('presets') or {}
    return presets.get(CLE_VUE_RESTREINTE) is True


def restreindre_aux_siens(lignes, user):
    """ACAL295 — ``lignes`` réduites aux calepinages DE ``user`` si la société
    l'a voulu (``responsable`` OU ``cree_par``).

    Le porteur de ``calepinage_approuver`` voit TOUT (un relecteur doit
    pouvoir relire) : sa garde est vérifiée D'ABORD — elle ne coûte aucune
    requête —, le réglage n'est lu que pour ceux qu'il peut restreindre.
    """
    from django.db.models import Q

    from core.permissions import _user_has_or_legacy
    from core.scoping import scope_client_queryset, visible_user_ids

    from .permissions import CAL_APPROUVER

    if user is None or not getattr(user, 'is_authenticated', False):
        return lignes
    if _user_has_or_legacy(user, CAL_APPROUVER):
        return lignes
    if lit_par_le_seul_releve(user):
        # D-ACAL-106 (revue lot 5) — le Technicien ne lit QUE les calepinages de
        # SES visites : un ET avec la société, jamais un OU ajouté à la portée
        # d'équipe (qui lui ouvrait les leads de ses pairs).
        return lignes.filter(_de_ses_visites(user))
    if visible_user_ids(user) is not None:  # ALEC29 (D-ALEC-4) — la portée du rôle suit la lecture
        from apps.crm.selectors import client_base_qs, leads_visibles
        company = getattr(user, 'company', None)
        lignes = lignes.filter(
            Q(lead_id__in=leads_visibles(user, company).values('id'))
            | Q(lead_id__isnull=True, client__in=scope_client_queryset(client_base_qs(company), user))
            | Q(responsable=user) | Q(cree_par=user) | _de_ses_visites(user))
    if not vue_restreinte_au_responsable(getattr(user, 'company', None)):
        return lignes
    return lignes.filter(Q(responsable=user) | Q(cree_par=user) | _de_ses_visites(user))


def lit_par_le_seul_releve(user):
    """D-ACAL-106 — Vrai pour un compte qui ne lit le calepinage QUE par le
    relevé : il porte ``calepinage_releve`` sans ``calepinage_gerer`` (ni
    ``calepinage_approuver``, déjà servi plus haut). Avant le lot 5, ce compte
    (Technicien, Technicien responsable) ne portait aucun code calepinage : sa
    lecture entière vient de la visite qui lui est assignée."""
    from core.permissions import _user_has_or_legacy

    from .permissions import CAL_GERER, CAL_RELEVE

    return (_user_has_or_legacy(user, CAL_RELEVE)
            and not _user_has_or_legacy(user, CAL_GERER))


def peut_ouvrir_une_fois_responsable(user, lead_id=None):
    """T4-X3-016 — ``user`` pourrait-il OUVRIR un calepinage qu'on lui confie ?

    Même prédicat que ``restreindre_aux_siens`` (aucune règle de droits n'est
    changée, D-ACAL-106/126) : un compte qui ne lit le calepinage que par le
    relevé (Technicien, Technicien responsable) ne l'ouvre QUE par une visite
    qui lui est assignée — être « responsable » ne lui ouvre rien. Il n'est
    donc admis que si le lead du calepinage est celui d'une de ses visites
    (``lead_ids_de_ses_visites``) ; sans lead (menu avant création, calepinage
    d'un client) il ne l'est jamais. Tout autre compte qui porte
    ``calepinage_voir`` l'ouvre (``responsable`` compte dans sa portée)."""
    from core.permissions import _user_has_or_legacy

    from .permissions import CAL_VOIR

    if not _user_has_or_legacy(user, CAL_VOIR):
        return False
    if not lit_par_le_seul_releve(user):
        return True
    if not lead_id:
        return False
    return lead_ids_de_ses_visites(user).filter(lead_id=lead_id).exists()


def responsable_sans_acces(calepinage):
    """T4-X3-016 (lot 8) — Vrai si le RESPONSABLE de ``calepinage`` ne peut
    pas l'ouvrir (``peut_ouvrir_une_fois_responsable``, même prédicat que la
    liste). Aucune règle de droits n'est changée : D-ACAL-106/126 et le choix
    17 du 26/11 disent qu'un technicien n'ouvre que les calepinages de SES
    visites — être responsable ne lui ouvre rien. C'est la DONNÉE qui est
    l'anomalie (calepinages confiés avant que le menu et le serveur ne le
    refusent). Sans responsable : ``False`` (rien à signaler)."""
    responsable = getattr(calepinage, 'responsable', None)
    if responsable is None:
        return False
    return not peut_ouvrir_une_fois_responsable(
        responsable, getattr(calepinage, 'lead_id', None))


def _de_ses_visites(user):
    """D-ACAL-106 — le calepinage du lead d'une visite ASSIGNÉE à ``user`` :
    le technicien qui monte sur le toit le lit et y fait le relevé."""
    from django.db.models import Q

    return Q(lead_id__in=lead_ids_de_ses_visites(user))


def lead_ids_de_ses_visites(user):
    """D-ACAL-106 + D-ACAL-126 — LE prédicat « ses visites », en sous-requête
    d'identifiants de leads (liste, détail, relevé, photos, ``layout/section``,
    ``lead_de_l_appelant``, bibliothèque des modèles : tous passent par ici).

    = les leads des visites ASSIGNÉES à ``user`` ; pour un compte qui ne lit
    le calepinage que par le relevé ET dont la portée est le sous-arbre
    (Technicien responsable), aussi celles assignées aux comptes de son
    sous-arbre (``core.scoping.subtree_user_ids``). C'est l'assigné de la
    VISITE qui compte, jamais le propriétaire du lead. Tout autre compte :
    ses visites seulement (inchangé)."""
    from apps.visites.selectors import lead_ids_des_visites_assignees_a
    from core.scoping import record_scope_for, subtree_user_ids

    ids = [getattr(user, 'pk', None)]
    if lit_par_le_seul_releve(user) and record_scope_for(user) == 'subtree':
        ids = list(subtree_user_ids(user))
    return lead_ids_des_visites_assignees_a(
        getattr(user, 'company_id', None), ids)


def calepinages_visibles(user, *, inclure_archives=False, base=None,
                         **filtres):
    """ACAL295 — LE prédicat d'accès : les calepinages que ``user`` peut lire
    ou écrire par ``company + pk``.

    = calepinages de ``user.company`` (``base`` : un queryset déjà borné
    société, ex. celui du viewset avec ses ``select_related``) + les filtres
    de liste (``appliquer_filtres_liste``, archives exclues par défaut) + la
    restriction au responsable (``restreindre_aux_siens``). Toute route qui
    résout un calepinage par identifiant part d'ICI : un calepinage hors vue
    est INTROUVABLE (même réponse qu'un identifiant absent), jamais
    « interdit ».
    """
    from .models import Calepinage

    company = getattr(user, 'company', None)
    if base is None:
        if company is None:
            return Calepinage.objects.none()
        base = Calepinage.objects.filter(company=company)
    elif company is not None:
        base = base.filter(company=company)
    lignes = appliquer_filtres_liste(base, inclure_archives=inclure_archives,
                                     company=company, user=user, **filtres)
    return restreindre_aux_siens(lignes, user)


def reference_calepinage(calepinage):
    """« CAL-AAMM-0001 » du calepinage — LA référence dérivée (ACAL196), servie
    aux autres apps par cette porte (``ventes`` ne lit jamais ``services``)."""
    from .services.presentation import reference_calepinage as _reference

    return _reference(calepinage)


def calepinage_ouvert_du_lead(company, lead_id):
    """ACAL182 — LE calepinage OUVERT (non archivé) d'un lead, ou ``None``.

    LE prédicat « ouvert » de la règle D-ACAL-12 (un seul calepinage ouvert
    par lead), écrit UNE fois : non archivé au sens exact de
    ``appliquer_filtres_liste`` (CAL208). Borné à ``company`` — un lead
    d'une autre société n'a jamais de calepinage ouvert ici. Le plus récent
    s'il en existe plusieurs (passif d'avant la règle).
    """
    if company is None or not lead_id:
        return None
    return _ouverts(company, lead_id).first()


def mesures_du_calepinage(calepinage, document=None):
    """ACAL273 — ``{modules, kwc, ...}`` du document de pose d'un calepinage,
    LU par ``mesures_du_document`` (la fiche du module du document, jamais le
    wattage constant de l'outil). ``{}`` sans calepinage ni document.
    ``document`` : une copie de ce document (ACAL968, la sélection d'un devis)."""
    from .services.mesures import mesures_du_document

    document = getattr(calepinage, 'roof_layout', None) if document is None else document
    if not isinstance(document, dict):
        return {}
    return mesures_du_document(document)


def _ouverts(company, lead_id):
    """Les calepinages OUVERTS d'un lead : non archivés ET non MODÈLES — un
    modèle n'est pas « le » calepinage ouvert de son lead (ACAL187,
    ``variantes._hors_unicite``)."""
    from .services.modeles import calepinages_modeles

    return (liste_calepinages(company, lead_id=lead_id)
            .exclude(pk__in=calepinages_modeles(company).values('pk')))


def calepinages_ouverts_du_lead(company, lead_id):
    """ACAL177 — TOUS les calepinages OUVERTS (non archivés) d'un lead.

    Lu par ``crm.services.raison_refus_suppression`` : la corbeille d'un lead
    porteur d'un calepinage ouvert est refusée en le nommant. Même prédicat
    « ouvert » que ``calepinage_ouvert_du_lead`` (``appliquer_filtres_liste``,
    ``inclure_archives=False``), borné à ``company``. Liste vide sans lead.
    """
    if company is None or not lead_id:
        return []
    return list(_ouverts(company, lead_id))


#: ACAL196 — « CAL-AAMM-NNNN » : le numéro à la fin est l'identifiant.
_REFERENCE_AFFICHEE = re.compile(r'^CAL-(?:\d{4}-)?(\d{1,18})$',
                                 re.IGNORECASE)
#: ACAL948 — le titre de repli « Calepinage #12 » (ou « #12 ») : égalité sur le
#: numéro, jamais en sous-chaîne (« #12 » ne remonte ni le 112 ni le 120).
_TITRE_DE_REPLI = re.compile(r'^(?:calepinage\s*)?#\s*(\d{1,18})$',
                             re.IGNORECASE)


def _condition_recherche(terme, company, user=None):
    """ACAL196 — la condition « q » : titre OU référence OU lead OU client.

    ACRM30 — ``user`` borne la part « lead » aux leads VISIBLES de
    l'appelant (``crm.selectors.rechercher_leads_minimal(..., user=)``)."""
    from django.db.models import Q

    condition = (Q(titre__icontains=terme)
                 | Q(client__nom__icontains=terme))
    reference = _REFERENCE_AFFICHEE.match(terme)
    if reference:
        condition |= Q(pk=int(reference.group(1)))
    repli = _TITRE_DE_REPLI.match(terme)
    if repli:  # ACAL948 — seul un calepinage SANS titre s'affiche ainsi
        condition |= Q(pk=int(repli.group(1)), titre='')
    if company is not None:
        from apps.crm.selectors import ids_leads_pour_recherche

        # T4-X3-010 — SOUS-REQUÊTE SQL sur TOUS les leads qui répondent (plus
        # de plafond à 50 qui perdait les calepinages au-delà, en silence).
        condition |= Q(lead_id__in=ids_leads_pour_recherche(
            company, terme, user=user, par_ville=True))
    return condition


def annoter_titre_tri(lignes):
    """T4-X3-011 — ``titre_tri`` : le titre que la carte AFFICHE, en minuscules et
    sans accents, pour ``?ordering=titre``.

    La carte (``CalepinageList.helpers.js::identiteCarte``) montre, dans l'ordre : le
    nom du CLIENT rattaché, sinon celui du LEAD, sinon le titre saisi, sinon
    « Calepinage #N ». Trier la colonne ``titre`` rangeait les titres vides en tête
    et ignorait tout le reste. Les accents sont retirés quand la base sait le faire
    (``apps.stock.selectors.recherche_sans_accents_disponible``), sinon seule la
    casse l'est."""
    from django.db.models import CharField, Func, TextField, Value
    from django.db.models.functions import Cast, Coalesce, Concat, Lower, NullIf, Trim

    from apps.crm.selectors import nom_affiche_lead_sous_requete
    from apps.stock.selectors import recherche_sans_accents_disponible

    nom_client = NullIf(Trim(Concat(
        Coalesce('client__nom', Value('')), Value(' '),
        Coalesce('client__prenom', Value('')))), Value(''))
    affiche = Coalesce(
        nom_client, nom_affiche_lead_sous_requete(),
        NullIf('titre', Value('')),
        Concat(Value('Calepinage #'), Cast('pk', CharField())),
        output_field=TextField())
    cle = Lower(affiche)
    if recherche_sans_accents_disponible():
        cle = Func(cle, function='public.f_unaccent', output_field=TextField())
    return lignes.annotate(titre_tri=cle)


def appliquer_filtres_liste(lignes, *, lead_id=None, client_id=None,
                            statut=None, depuis=None, q=None,
                            inclure_archives=False, company=None,
                            user=None, inclure_exemples=False,
                            etape_commerciale=None):
    """CAL16 — LES filtres de la liste, écrits UNE fois.

    Le viewset (``views/calepinages.py``) et ce sélecteur servent la même
    liste : sans cette fonction, ils auraient deux jeux de filtres qui
    divergeraient au premier ajout — et la leçon PV22 est qu'un filtre IGNORÉ
    (``?statut=`` servi à l'identique) fait ouvrir le mauvais objet. Un filtre
    absent ne filtre rien ; un filtre présent filtre RÉELLEMENT.

    CAL208 — ``inclure_archives=False`` (le défaut, y compris pour le
    viewset qui n'appelle PAS cet argument) exclut les calepinages archivés
    — ACAL118 : par le prédicat de ``calepinages_actifs`` (``archive_le``
    sur le modèle), qui survit à la purge de la corbeille.

    ACAL196 — ``q`` cherche le TITRE, la RÉFÉRENCE affichée (CAL-AAMM-NNNN,
    décodée en identifiant), le nom du LEAD rattaché (TOUS les leads qui
    répondent, en sous-requête ``crm.selectors.ids_leads_pour_recherche``,
    borné à ``company``, sans plafond) et le
    nom du CLIENT rattaché — plus la VILLE du LEAD (maquette « Liste » :
    « Client, ville ou lead » ; la fiche client n'a pas de champ ville).

    L'ordre est celui du plus récent au plus ancien, dans les deux chemins.
    """
    if lead_id:
        lignes = lignes.filter(lead_id=lead_id)
    if client_id:
        lignes = lignes.filter(client_id=client_id)
    if statut:
        # ACAL114 — ``statut`` est DÉRIVÉ de l'approbation (annotation).
        from .services.approbation import annoter_statut_derive

        lignes = annoter_statut_derive(lignes).filter(statut_derive=statut)
    if etape_commerciale:
        lignes = annoter_etape_commerciale(lignes).filter(
            etape_commerciale=etape_commerciale)
    if depuis:
        lignes = lignes.filter(created_at__gte=depuis)
    terme = (q or '').strip()
    if terme:
        lignes = lignes.filter(_condition_recherche(terme, company, user))
    if not inclure_archives:
        lignes = lignes.filter(**_CONDITION_ACTIF)
    # ACAL895 — un modèle d'EXEMPLE n'est jamais compté (liste, KPI). ACAL1349 : il reste LISIBLE par son
    # identifiant (``inclure_exemples``), sinon son Résultats répond 404.
    if not inclure_exemples:
        lignes = lignes.filter(exemple=False)
    return lignes.order_by('-created_at', '-id')


#: Lot 69 (maquette Liste v2) — les étapes commerciales, dans l'ordre des pastilles.
ETAPES_COMMERCIALES = ('brouillon', 'pret_a_envoyer', 'devis_envoye', 'signe')


def annoter_etape_commerciale(lignes):
    """Annote ``etape_commerciale`` en SQL, sans état nouveau ni calcul par ligne.

    ``signe`` = devis lié accepté ; ``devis_envoye`` = devis lié envoyé ;
    ``pret_a_envoyer`` = dernier verdict « Prêt à envoyer ? » RANGÉ
    (``dernier_verdict``) sans point bloquant et d'empreinte égale à celle du
    document (le contrôle n'est jamais lancé pour la liste) ; ``brouillon`` = le
    reste. Le devis se lit par la FK ``devis`` (jointure, une requête), la
    société est celle du queryset de départ.
    """
    from django.db.models import CharField, F, Q, Value, When, Case
    from django.db.models.fields.json import KeyTextTransform

    if 'etape_commerciale' in lignes.query.annotations:
        return lignes
    return (lignes
            .annotate(_verdict_empreinte=KeyTextTransform('empreinte', 'dernier_verdict'))
            .annotate(etape_commerciale=Case(
                When(devis__statut='accepte', then=Value('signe')),
                When(devis__statut='envoye', then=Value('devis_envoye')),
                When(Q(dernier_verdict__bloquants=0)
                     & Q(_verdict_empreinte=F('layout_hash'))
                     & ~Q(_verdict_empreinte=''),
                     then=Value('pret_a_envoyer')),
                default=Value('brouillon'),
                output_field=CharField())))


def etape_commerciale_de(calepinage):
    """La même règle que :func:`annoter_etape_commerciale`, lue sur la ligne déjà
    chargée (``select_related('devis')`` : zéro requête de plus)."""
    devis = getattr(calepinage, 'devis', None)
    statut_devis = getattr(devis, 'statut', None)
    if statut_devis == 'accepte':
        return 'signe'
    if statut_devis == 'envoye':
        return 'devis_envoye'
    verdict = getattr(calepinage, 'dernier_verdict', None)
    if (isinstance(verdict, dict) and verdict.get('bloquants') == 0
            and verdict.get('empreinte')
            and verdict.get('empreinte') == (calepinage.layout_hash or '')):
        return 'pret_a_envoyer'
    return 'brouillon'


def compteurs_etape(lignes):
    """Effectifs par étape commerciale de ``lignes`` (déjà bornées société, vue et
    filtres, sans le filtre d'étape) en UNE requête groupée."""
    from django.db.models import Count

    groupes = (annoter_etape_commerciale(lignes).order_by()
               .values('etape_commerciale').annotate(n=Count('id')))
    comptes = {etape: 0 for etape in ETAPES_COMMERCIALES}
    for groupe in groupes:
        comptes[groupe['etape_commerciale']] = groupe['n']
    return {'tous': sum(comptes.values()), **comptes}


#: ACAL118 — LE prédicat « actif » (non archivé), lu sur le MODÈLE
#: (``Calepinage.archive_le``), jamais sur la corbeille que la purge vide.
_CONDITION_ACTIF = {'archive_le__isnull': True}


def calepinages_actifs(company):
    """ACAL118 — LE sélecteur unique des calepinages ACTIFS (non archivés)
    de ``company`` : liste, ``depuis-lead``, modèles, comparatifs et
    ``calepinage_du_devis`` le lisent. ``None`` ⇒ queryset vide."""
    from .models import Calepinage

    if company is None:
        return Calepinage.objects.none()
    return Calepinage.objects.filter(company=company, **_CONDITION_ACTIF)


def calepinage_detail(pk, company, *, inclure_archives=False):
    """CAL10 — UN calepinage borné société, ou ``None``.

    Un calepinage d'une autre société est INTROUVABLE (``None``), jamais
    « interdit » : l'appelant répond 404 et n'apprend rien de son existence.
    ACAL118 — un ARCHIVÉ n'est rendu que sur demande explicite
    (``inclure_archives=True`` : archiver / restaurer).
    """
    from .models import Calepinage

    if company is None or not pk:
        return None
    memoire = None if inclure_archives else _memoire()
    if memoire is not None:  # Lot 25 — la ligne déjà lue dans cette lecture
        cle = _cle_ligne(company, pk)
        if cle in memoire['detail']:
            return _servir_ligne(memoire, memoire['detail'][cle])
        deja = memoire['lignes'].get(cle)  # lue par ``calepinage_du_devis``
        if deja is not None and deja.archive_le is None:
            memoire['detail'][cle] = cle
            return _servir_ligne(memoire, cle)
    base = (Calepinage.objects.filter(company=company) if inclure_archives
            else calepinages_actifs(company))
    ligne = (base.filter(pk=pk)
             .select_related('client', 'devis')
             .first())
    if memoire is not None:
        memoire['detail'][cle] = _ranger_ligne(memoire, company, ligne)
        return _servir_ligne(memoire, memoire['detail'][cle])
    return ligne


# ── Lot 25 — une lecture SQL (et un décodage) par calepinage et par lecture ──
#: La mémoire de la lecture en cours : ``None`` hors de
#: :func:`lignes_lues_une_fois`. ``lignes`` : ``(société, pk) -> ligne``
#: (le ``resultat`` y est décodé UNE fois) ; ``detail`` / ``devis`` : la clé de
#: recherche ``(société, pk|devis_id) -> (société, pk)`` de la ligne trouvée,
#: ou ``None`` (rien de lisible). La société est dans CHAQUE clé.
_LIGNES = contextvars.ContextVar('calepinage_lignes_lues', default=None)


def _memoire():
    return _LIGNES.get()


@contextlib.contextmanager
def lignes_lues_une_fois():
    """Lot 25 — dans ce bloc, ``calepinage_detail`` (actifs) et
    ``calepinage_du_devis`` ne relisent jamais en base une ligne déjà lue :
    une requête SQL et un décodage du ``resultat`` par calepinage.

    Portée : le bloc LE PLUS EXTÉRIEUR (ré-entrant : un bloc imbriqué
    partage la mémoire de l'englobant), jamais au-delà — rien ne survit à la
    lecture, ni d'une requête HTTP à l'autre, ni d'une tâche à l'autre. Il
    n'est ouvert que par des lectures PURES (``resultat_servi``,
    ``selectors_devis.productible_pose_servi``) ; un enregistrement
    (``save`` / ``delete``) d'un calepinage ou d'une variante pendant le bloc
    vide la mémoire (receveurs ci-dessous). Chaque appelant reçoit sa propre
    instance (copie superficielle) : ses attributs posés (mémos ACAL2012…)
    ne fuient pas ; les documents JSON décodés sont partagés, comme ils le
    sont déjà entre lecteurs d'une même instance (l'écriture du ``resultat``
    passe par ``services/resultat.py``, sur une ligne relue sous verrou)."""
    if _LIGNES.get() is not None:
        yield
        return
    jeton = _LIGNES.set({'lignes': {}, 'detail': {}, 'devis': {}})
    try:
        yield
    finally:
        _LIGNES.reset(jeton)


def oublier_lignes_lues():
    """Lot 25 — vide la mémoire de la lecture en cours (sans effet hors
    bloc). Appelée à tout enregistrement d'un calepinage ou d'une variante.
    ACAL2085 — vide aussi la mémoire de la page de liste (:func:`page_de_liste`)."""
    memoire = _LIGNES.get()
    if memoire is not None:
        for table in memoire.values():
            table.clear()
    page = _PAGE.get()
    if page is not None:
        for table in page.values():
            table.clear()


def _oublier_sur_ecriture(sender, **kwargs):
    oublier_lignes_lues()


for _signal in (post_save, post_delete):
    for _modele in ('calepinage.Calepinage', 'calepinage.CalepinageVariante',
                    'calepinage.ParametresCalepinage'):
        _signal.connect(_oublier_sur_ecriture, sender=_modele, weak=False,
                        dispatch_uid='lot25_lignes_lues_' + _modele)
del _signal, _modele


# ── Lot 25 — le DÉTAIL d'un calepinage : le lead et les réglages lus une fois ──
#: La mémoire du détail en cours : ``None`` hors de :func:`detail_lu_une_fois`.
_DETAIL = contextvars.ContextVar('calepinage_detail_lu', default=None)


def detail_lu_une_fois(servir, *args):
    """``servir(*args)`` (le détail agrégé, lecture pure) dans un bloc où le lead du
    calepinage (:func:`lead_lu`) et les réglages de la société
    (:func:`parametres_de_societe`) ne sont lus en base qu'UNE fois : trois lectures
    du même lead et deux des mêmes réglages sinon (``docs/query-budgets.yml``, plafond
    de 25). Ré-entrant ; rien ne survit à l'appel ; la société est dans chaque clé."""
    if _DETAIL.get() is not None:
        return servir(*args)
    jeton = _DETAIL.set({})
    try:
        return servir(*args)
    finally:
        _DETAIL.reset(jeton)


def _lu_pour_le_detail(cle, lire, copie=True):
    memoire = _DETAIL.get()
    if memoire is None:
        return lire()
    if cle not in memoire:
        memoire[cle] = lire()
    return copy.deepcopy(memoire[cle]) if copie else memoire[cle]


def lead_lu(company, lead_id):
    """Le lead du calepinage, corbeille comprise (ACAL178), par le sélecteur du CRM ;
    lu une fois dans :func:`detail_lu_une_fois` (la même instance, en lecture seule) ;
    sous :func:`page_de_liste`, en une requête pour tous les leads de la page ; à chaque
    appel ailleurs."""
    from apps.crm.selectors import get_company_lead, get_company_leads_by_ids
    if company is None or not lead_id:
        return get_company_lead(company, lead_id, avec_corbeille=True)
    page = _PAGE.get()
    if page is not None:
        societe = _societe(company)
        if (societe, str(lead_id)) not in page['leads']:
            ids = {str(lead_id)} | {str(ligne.lead_id) for ligne in lignes_rangees_de_la_page(company)
                                    if getattr(ligne, 'lead_id', None)}
            ids = [pk for pk in ids if (societe, pk) not in page['leads']]
            lus = {str(pk): lead for pk, lead in
                   get_company_leads_by_ids(company, ids, avec_corbeille=True).items()}
            page['leads'].update({(societe, pk): lus.get(pk) for pk in ids})
        return copy.copy(page['leads'][(societe, str(lead_id))])
    return _lu_pour_le_detail(
        ('lead', _societe(company), str(lead_id)),
        lambda: get_company_lead(company, lead_id, avec_corbeille=True), copie=False)


# ── ACAL2085 — la PAGE de liste des devis : un nombre de requêtes qui ne grandit pas ──
#: La mémoire de la page en cours : ``None`` hors de :func:`page_de_liste`.
#: ``societe`` : ``(nom, société) -> valeur`` (lectures identiques pour toute la
#: société, servies en COPIE) ; ``devis`` : ``(société, pk) -> devis`` de la page
#: (préchargés par la vue) ; ``a_prelire`` : les devis dont le calepinage n'est pas
#: encore cherché ; ``meteo`` : ``(société, calepinage) -> pièces météo candidates`` ;
#: ``leads`` : ``(société, lead) -> lead`` (corbeille comprise).
_PAGE = contextvars.ContextVar('calepinage_page_de_liste', default=None)


@contextlib.contextmanager
def page_de_liste():
    """ACAL2085 — le bloc de la LISTE des devis (``DevisViewSet.list``, par la porte
    ``ventes.horaire.productible_pose.lignes_de_la_page``), et d'elle seule : les
    lectures identiques pour toute la société y sont faites UNE fois, les calepinages,
    leurs leads et les pièces météo des devis de la page en UNE requête groupée chacun, le devis
    de la page n'est pas relu. Contient :func:`lignes_lues_une_fois`. Rien ne survit
    au bloc (ni d'une requête à l'autre, ni d'une société à l'autre : la société est
    dans chaque clé) ; tout enregistrement d'un calepinage, d'une variante ou des
    réglages du calepinage vide la mémoire. Le détail, le PDF et l'atelier ne
    l'ouvrent jamais : leurs lectures sont inchangées."""
    if _PAGE.get() is not None:
        with lignes_lues_une_fois():
            yield
        return
    jeton = _PAGE.set({'societe': {}, 'devis': {}, 'a_prelire': {}, 'meteo': {}, 'leads': {}})
    try:
        with lignes_lues_une_fois():
            yield
    finally:
        _PAGE.reset(jeton)


def memoire_de_la_page():
    """ACAL2085 — la mémoire de :func:`page_de_liste`, ``None`` hors du bloc."""
    return _PAGE.get()


def lu_pour_la_page(cle, lire):
    """ACAL2085 — ``lire()`` une fois par page de liste sous ``cle`` (qui porte la
    société), servie en copie profonde (un appelant ne modifie jamais la valeur du
    suivant) ; hors page : ``lire()`` à chaque appel, comme avant."""
    page = _PAGE.get()
    if page is None:
        return lire()
    if cle not in page['societe']:
        page['societe'][cle] = lire()
    return copy.deepcopy(page['societe'][cle])


#: ACAL2085 — « pas de page de liste ouverte » (``None`` est une réponse : aucune pièce).
HORS_PAGE = object()


def piece_meteo_de_la_page(calepinage, company, en_corbeille):
    """ACAL2085 — sous la page de liste des devis (``selectors.page_de_liste``), la
    pièce météo de ``services.simulation.lire_piece_meteo`` lue pour TOUS les calepinages de la page
    en UNE requête (mêmes filtres : société, type, ``meteo/``, hors corbeille ; la
    plus récente d'abord), servie en copie. Appelée seulement sans ``meteo_retirees``.
    Hors page : ``HORS_PAGE`` (la requête d'aujourd'hui, à la ligne)."""
    from django.contrib.contenttypes.models import ContentType

    from apps.records.models import Attachment

    page = memoire_de_la_page()
    if page is None or getattr(company, 'pk', None) is None:
        return HORS_PAGE
    modele = type(calepinage)
    societe = str(company.pk)
    cle = (societe, modele._meta.label_lower, str(calepinage.pk))
    if cle not in page['meteo']:
        pks = {str(calepinage.pk)} | {
            str(ligne.pk) for ligne in lignes_rangees_de_la_page(company)
            if type(ligne) is modele and ligne.pk is not None}
        pks = sorted(pk for pk in pks
                     if (societe, modele._meta.label_lower, pk) not in page['meteo'])
        for pk in pks:
            page['meteo'][(societe, modele._meta.label_lower, pk)] = None
        for piece in (Attachment.objects
                      .filter(company=company,
                              content_type=ContentType.objects.get_for_model(modele),
                              object_id__in=[int(pk) for pk in pks],
                              file_key__startswith='meteo/')
                      .exclude(pk__in=en_corbeille)
                      .order_by('-id')):
            cle_piece = (societe, modele._meta.label_lower, str(piece.object_id))
            if page['meteo'].get(cle_piece) is None:
                page['meteo'][cle_piece] = piece
    piece = page['meteo'].get(cle)
    return copy.copy(piece) if piece is not None else None


def devis_de_la_page(devis, company):
    """ACAL2085 — déclare les devis (déjà chargés) de la page de liste : leur
    calepinage est ensuite cherché en UNE requête, et le devis n'est pas relu
    (:func:`devis_lu_par_la_page`). Sans effet hors de :func:`page_de_liste`."""
    page = _PAGE.get()
    if page is None or company is None:
        return
    societe = _societe(company)
    for un in devis:
        if getattr(un, 'pk', None) is None or str(getattr(un, 'company_id', '')) != societe:
            continue
        cle = (societe, str(un.pk))
        if cle not in page['devis']:
            page['devis'][cle] = un
            page['a_prelire'][cle] = company


def devis_lu_par_la_page(devis_id, company):
    """ACAL2085 — le devis ``devis_id`` de la page (une copie), ou ``None`` (hors
    page, devis absent de la page ou d'une autre société)."""
    page = _PAGE.get()
    if page is None or company is None:
        return None
    un = page['devis'].get((_societe(company), str(devis_id)))
    return copy.copy(un) if un is not None else None


def lignes_rangees_de_la_page(company):
    """ACAL2085 — les calepinages déjà lus par la page de liste pour ``company``
    (les instances rangées, à ne pas modifier) ; ``[]`` hors de :func:`page_de_liste`."""
    memoire = _memoire()
    if _PAGE.get() is None or memoire is None or company is None:
        return []
    societe = _societe(company)
    return [ligne for cle, ligne in memoire['lignes'].items() if cle[0] == societe]


def _prelire_calepinages_de_la_page(memoire, company):
    """ACAL2085 — le calepinage DIRECT de chaque devis déclaré de la page, en une
    requête : la même recherche que :func:`_calepinage_du_devis_en_base` (actifs,
    le plus récent d'abord). Un devis sans calepinage direct n'est pas rangé : il
    garde la recherche d'aujourd'hui (variante, chaîne de révision)."""
    page = _PAGE.get()
    if page is None or not page['a_prelire']:
        return
    societe = _societe(company)
    ids = [cle[1] for cle in page['a_prelire']
           if cle[0] == societe and cle not in memoire['devis']]
    for cle in [cle for cle in page['a_prelire'] if cle[0] == societe]:
        del page['a_prelire'][cle]
    if not ids:
        return
    trouves = {}
    for ligne in (calepinages_actifs(company).filter(devis_id__in=ids)
                  .select_related('company').order_by('-created_at', '-id')):
        trouves.setdefault(str(ligne.devis_id), ligne)
    for devis_id, ligne in trouves.items():
        memoire['devis'][(societe, devis_id)] = _ranger_ligne(memoire, company, ligne)


def _societe(company):
    return str(getattr(company, 'pk', company))


def _cle_ligne(company, pk):
    return (_societe(company), str(pk))


def _ranger_ligne(memoire, company, ligne):
    """Range ``ligne`` (ou rien) et rend la clé ``(société, pk)`` à servir."""
    if ligne is None:
        return None
    cle = _cle_ligne(company, ligne.pk)
    memoire['lignes'].setdefault(cle, ligne)
    return cle


def _servir_ligne(memoire, cle):
    """Une instance PROPRE à l'appelant de la ligne rangée sous ``cle``."""
    ligne = memoire['lignes'].get(cle) if cle is not None else None
    return copy.copy(ligne) if ligne is not None else None


def versions(calepinage):
    """CAL10 — l'historique d'un calepinage, du plus récent au plus ancien."""
    from .models import CalepinageVersion

    if calepinage is None or not getattr(calepinage, 'pk', None):
        return CalepinageVersion.objects.none()
    return (CalepinageVersion.objects
            .filter(calepinage=calepinage)
            .order_by('-created_at', '-id'))


def variantes(calepinage):
    """CAL10 — les variantes d'un calepinage, la RETENUE en tête."""
    from .models import CalepinageVariante

    if calepinage is None or not getattr(calepinage, 'pk', None):
        return CalepinageVariante.objects.none()
    return (CalepinageVariante.objects
            .filter(calepinage=calepinage)
            .order_by('-retenue', 'id'))


#: CAL21 — les postes de production du comparatif. TOUJOURS présents, à
#: ``None`` quand la variante n'a pas été simulée : une variante non simulée
#: n'est pas une variante à « zéro kWh ».
CLES_PRODUCTION = ('p50_kwh', 'p75_kwh', 'p90_kwh', 'performance_ratio',
                   'specific_yield_kwh_kwc', 'self_consumption_rate')


def comparer_variantes(calepinage):
    """CAL21 — le comparatif des variantes, à la forme du contrat CAL3.

    Forme : ``{calepinage, retenue_id, reference_modules, introuvables,
    lignes}`` (``contract_samples/variantes_comparer.json``).

    TROIS DISCIPLINES, tenues ici et pas dans l'écran :

    * une variante NON SIMULÉE le DIT (``simulee: false``) et TOUTES ses
      grandeurs de production valent ``None`` — jamais ``0``, qui se lirait
      « zéro kWh » là où personne n'a lancé de simulation ;
    * l'écart est TOUJOURS relatif à la RETENUE : elle porte donc ``0`` (un
      écart MESURÉ, nul par construction), et sans point de comparaison (une
      seule variante, ou aucune retenue) les écarts valent ``None`` — il n'y a
      rien à quoi se comparer, ce n'est pas un écart nul ;
    * aucune grandeur n'est recalculée ici : tout est LU dans le ``resultat``
      déposé par le moteur. Ce comparatif compare, il ne calcule pas.
    """
    from .services.comparaison import hypotheses_comparees

    lignes = list(variantes(calepinage))
    retenue = next((v for v in lignes if v.retenue), None)
    # ACAL978 — la CONCEPTION COURANTE est comparée d'office, en tête : un
    # calepinage à une seule variante montre deux colonnes. Les écarts se
    # lisent contre la retenue, sinon contre la courante.
    courante = _courante_comme_variante(calepinage)
    colonnes = ([courante] if courante is not None else []) + lignes
    pivot = retenue if retenue is not None else courante
    reference = _mesures_variante(pivot) if pivot is not None else {}
    # CAL145 — la RÉFÉRENCE de production est calculée par le même chemin de
    # lecture que les autres lignes : une retenue périmée ne sert donc pas de
    # référence, et l'écart des autres vaut ``None`` plutôt qu'un écart
    # mesuré contre un chiffre qui ne décrit plus ce toit.
    reference_p50 = None
    if pivot is not None:
        simulee_ref, production_ref, _ = _production_comparee(pivot)
        if simulee_ref:
            reference_p50 = production_ref.get('p50_kwh')
    return {
        'calepinage': getattr(calepinage, 'pk', None),
        'retenue_id': retenue.pk if retenue is not None else None,
        'reference_modules': reference.get('total_modules'),
        'introuvables': [],
        'lignes': [_ligne_comparaison(v, reference, len(colonnes),
                                      reference_p50=reference_p50)
                   for v in colonnes],
        # ACAL883 — mêmes hypothèses de pertes et de météo ? (simulées seules)
        'hypotheses': hypotheses_comparees({
            v.pk: v.resultat for v in lignes
            if _production_comparee(v)[0]}),
    }


def _courante_comme_variante(calepinage):
    """ACAL978 — la conception COURANTE, vue comme une variante.

    Un adaptateur en lecture seule (``pk`` ``None``, ``courante`` vrai) lu sur
    le document et le résultat du calepinage, comme une variante : aucune
    variante n'est créée par la lecture. ``None`` sans calepinage enregistré.
    """
    from types import SimpleNamespace

    if calepinage is None or not getattr(calepinage, 'pk', None):
        return None
    return SimpleNamespace(
        pk=None, nom='Conception courante', courante=True,
        roof_layout=getattr(calepinage, 'roof_layout', None),
        resultat=getattr(calepinage, 'resultat', None), calepinage=calepinage)


def _mesures_variante(variante):
    """Les grandeurs LUES dans le ``resultat`` du moteur, jamais recalculées.

    ACAL112 — sans résultat (variante non simulée), ``total_modules`` et
    ``kwc`` sont LUS dans la conception de la variante
    (``comparaison.mesures_de_conception``, kWc de la pose compris) et
    ``source_mesures`` vaut ``'conception'``.

    Lot 2 critique #30 — SIMULÉE, les blocs de simulation n'ont aucun
    ``total_modules``/``kwc`` de tête : ces deux grandeurs restent LUES dans
    la conception de la variante, les clés de la simulation s'y ajoutent."""
    from .services.comparaison import mesures_de_conception

    document = getattr(variante, 'roof_layout', None)
    conception = {}
    if isinstance(document, dict):
        mesures = mesures_de_conception(variante)
        conception = {'total_modules': mesures.get('modules'),
                      'kwc': mesures.get('kwc')}
    resultat = getattr(variante, 'resultat', None)
    if isinstance(resultat, dict) and resultat:
        # Un résultat sans bloc ``simulation`` ni ``production`` (copie qui ne
        # porte que ``entree_electrique``, ACAL959) n'est pas une simulation.
        source = ('simulation' if resultat.get('simulation')
                  or resultat.get('production') else 'conception')
        return dict(resultat, **conception, source_mesures=source)
    return dict(conception, source_mesures='conception')


def _production_comparee(variante):
    """CAL145 — les colonnes de production, CALCULÉES À LA LECTURE.

    Le service de comparaison lit le résultat déposé par le moteur (forme
    imbriquée du module ou forme plate du parcours devis) et déclare « non
    simulée » toute variante sans production — ou dont la production a été
    calculée sur une AUTRE empreinte de simulation que celle d'aujourd'hui
    (ACAL111 : celle de C-ACAL-073 appliquée au ``roof_layout`` de la
    variante). Rien
    n'est stocké : le comparatif suit l'empreinte sans invalidation.
    """
    from .services.comparaison import (
        colonnes_production, simulation_perimee_de_la_variante,
    )

    resultat = getattr(variante, 'resultat', None)
    return colonnes_production(
        resultat if isinstance(resultat, dict) else {},
        perimee=simulation_perimee_de_la_variante(variante))


def _module_de_la_variante(variante):
    """ACAL595 — le module que désignent les pans de la variante.

    ``{id, libelle, pmax_wc, longueur_mm, largeur_mm}`` quand tous les pans
    désignent le MÊME module (résolu par ``io_layout.module_du_pan``, seule
    résolution du renvoi), ``{'mixte': True}`` quand ils diffèrent (un pan
    sans module compte comme différent), ``None`` quand aucun pan n'en
    désigne. Une cote absente de la fiche vaut ``None``. Rien n'est recalculé.
    """
    from .services.io_layout import module_du_pan

    document = getattr(variante, 'roof_layout', None)
    zones = document.get('zones') if isinstance(document, dict) else None
    designes = [
        module_du_pan(document, zone) for zone in zones or []
        if isinstance(zone, dict) and isinstance(zone.get('geometry'), dict)]
    identifiants = {m.get('id') if m else None for m in designes}
    if identifiants <= {None}:
        return None
    if len(identifiants) > 1:
        return {'mixte': True}
    module = next(m for m in designes if m)
    return {'id': module.get('id'), 'libelle': module.get('libelle'),
            'pmax_wc': module.get('pmaxWc'),
            'longueur_mm': module.get('longueurMm'),
            'largeur_mm': module.get('largeurMm')}


def _ligne_comparaison(variante, reference, nombre_de_lignes,
                       reference_p50=None):
    from .services.comparaison import (
        MOTIF_NON_SIMULEE, MOTIF_PERIMEE, verdict_electrique_de_la_variante,
    )

    mesures = _mesures_variante(variante)
    simulee, production, _motif = _production_comparee(variante)
    comparable = nombre_de_lignes > 1 and bool(reference)
    return {
        'id': variante.pk,
        'nom': variante.nom,
        'role': mesures.get('role') or '',
        'statut': mesures.get('statut') or '',
        # La conception courante (ACAL978) n'a pas de champ ``retenue`` : elle
        # n'est jamais la retenue.
        'est_retenue': bool(getattr(variante, 'retenue', False)),
        'courante': bool(getattr(variante, 'courante', False)),  # ACAL978
        'simulee': simulee,
        'total_modules': mesures.get('total_modules'),
        'kwc': mesures.get('kwc'),
        'total_optimal': mesures.get('total_optimal'),
        'optimal': mesures.get('optimal'),
        'methode': mesures.get('methode'),
        'orientation': mesures.get('orientation'),
        'marge_troncon_min': mesures.get('marge_troncon_min'),
        'marge_bande_min': mesures.get('marge_bande_min'),
        'marges': mesures.get('marges'),
        'production': dict(
            {cle: (production.get(cle) if simulee else None)
             for cle in CLES_PRODUCTION},
            # TOUJOURS une liste, jamais ``None`` — simulée comme non
            # simulée : « aucun poste de perte dominant » se lit, « pas
            # de liste » ne se lit pas. C'est la forme publiée par le
            # contrat ``variantes_comparer.json`` (ligne « non simulée »
            # : toutes les grandeurs à ``null`` ET
            # ``pertes_dominantes: []``).
            pertes_dominantes=list(
                production.get('pertes_dominantes') or [])),
        'ecart_modules': _ecart(mesures.get('total_modules'),
                                reference.get('total_modules'), comparable),
        'ecart_kwc': _ecart(mesures.get('kwc'), reference.get('kwc'),
                            comparable),
        'ecart_p50_kwh': _ecart(
            production.get('p50_kwh') if simulee else None,
            reference_p50, comparable),
        'version_moteur': mesures.get('version_moteur') or '',
        'entree_hash': mesures.get('entree_hash') or '',
        # ACAL7/ACAL112 — colonnes de fraîcheur (contrat
        # variantes_comparer.json) : ``None`` = jamais simulée — un résultat
        # sans production (seule l'entrée électrique, ACAL978) compris.
        'simulation_perimee': (
            None if (mesures.get('source_mesures') != 'simulation'
                     or _motif == MOTIF_NON_SIMULEE)
            else _motif == MOTIF_PERIMEE),
        'source_mesures': ('simulation' if simulee else 'conception'),
        # ACAL172 — le verdict électrique de LA variante (contrat
        # calepinage_publication_electrique.json, ligne de comparer/).
        'verdict_electrique': verdict_electrique_de_la_variante(variante),
        'module': _module_de_la_variante(variante),  # ACAL595
    }


def _ecart(valeur, reference, comparable):
    """L'écart MESURÉ, ou ``None`` quand il n'y a rien à quoi se comparer."""
    if not comparable or valeur is None or reference is None:
        return None
    try:
        if isinstance(valeur, int) and isinstance(reference, int) \
                and not isinstance(valeur, bool):
            return valeur - reference
        return round(float(valeur) - float(reference), 3)
    except (TypeError, ValueError):
        return None


def calepinage_du_devis(devis_id, company):
    """CAL10 — le calepinage rattaché à ce devis, ou ``None``.

    Point d'entrée cross-app : ``ventes`` sait si un devis a une conception
    sans jamais importer ``apps.calepinage.models``.
    """
    if company is None or not devis_id:
        return None
    memoire = _memoire()
    if memoire is None:
        return _calepinage_du_devis_en_base(devis_id, company)
    # Lot 25 — une recherche (et une ligne) par devis et par lecture : la
    # page qui sert le productible posé relisait cette ligne à chaque appel.
    cle = (_societe(company), str(devis_id))
    if cle not in memoire['devis']:
        _prelire_calepinages_de_la_page(memoire, company)  # ACAL2085 — la page en une requête
    if cle not in memoire['devis']:
        memoire['devis'][cle] = _ranger_ligne(
            memoire, company, _calepinage_du_devis_en_base(devis_id, company))
    return _servir_ligne(memoire, memoire['devis'][cle])


def _calepinage_du_devis_en_base(devis_id, company):
    """La recherche en base de :func:`calepinage_du_devis` (sans mémoire)."""
    # ACAL118 — un ARCHIVÉ n'est jamais « le calepinage du devis » (la fiche
    # devis ne pointe plus vers un 404).
    # ACAL92 (D-ACAL-3) — à la révision, le calepinage est RE-LIÉ à la V2 :
    # un devis REMPLACÉ sans calepinage propre retrouve celui de sa
    # remplaçante (``superseded_by``, lu par ``ventes.selectors``), chaîne
    # bornée et sans boucle, toujours dans la même société.
    from apps.ventes.selectors import get_devis_by_pk

    vus = set()
    courant = devis_id
    for _rang in range(_PROFONDEUR_REVISIONS):
        trouve = (calepinages_actifs(company)
                  .filter(devis_id=courant)
                  .order_by('-created_at', '-id')
                  .first())
        if trouve is None:  # ACON6 — le CONTENEUR d'une variante liée
            variante = _variante_du_devis(company, courant)
            trouve = variante.calepinage if variante is not None else None
        if trouve is not None:
            return trouve
        vus.add(str(courant))
        devis = get_devis_by_pk(courant)
        suivant = (getattr(devis, 'superseded_by_id', None)
                   if devis is not None
                   and getattr(devis, 'company_id', None) == company.pk
                   else None)
        if not suivant or str(suivant) in vus:
            return None
        courant = suivant
    return None


#: ACAL92 — profondeur maximale de la chaîne de révision suivie (V1 → V2 → …).
_PROFONDEUR_REVISIONS = 20


def _variante_du_devis(company, devis_id):
    """ACON6 — la variante (calepinage actif) qui PORTE ce devis, ou ``None``."""
    from .models import CalepinageVariante

    return (CalepinageVariante.objects.select_related('calepinage')
            .filter(company=company, devis_id=devis_id,
                    calepinage__in=calepinages_actifs(company)).first())


def variante_portant_le_devis(calepinage, devis_id):
    """ACON80 — la variante de CE calepinage qui porte ``devis_id``, ou
    ``None`` (devis lié au calepinage lui-même, ou porté ailleurs)."""
    if (calepinage is None or not devis_id
            or str(calepinage.devis_id) == str(devis_id)):
        return None
    variante = _variante_du_devis(calepinage.company, devis_id)
    return (variante if variante is not None
            and variante.calepinage_id == calepinage.pk else None)


def conception_du_devis(devis_id, company):
    """ACON6 (D-ACON-2) — LA conception d'un devis : ``{calepinage, variante,
    roof_layout, layout_hash}`` (contrat ``calepinage_conception_du_devis.json``).

    ``variante`` est celle qui porte le devis (second devis actif du lead),
    ``None`` quand le devis est lié au calepinage lui-même (ou par sa chaîne
    de révision) ; le document servi est celui de la variante le cas échéant.
    ``None`` sans conception."""
    calepinage = calepinage_du_devis(devis_id, company)
    if calepinage is None:
        return None
    variante = variante_portant_le_devis(calepinage, devis_id)
    source = variante or calepinage
    return {'calepinage': calepinage, 'variante': variante,
            'roof_layout': source.roof_layout,
            'layout_hash': source.layout_hash or ''}


def pans_a_ombrage_perime_du_devis(devis):
    """Lot 69 (ombrage-envoi) — ``[(repère du pan, nb de valeurs, nb de
    panneaux)]`` des pans de LA conception du devis (le calepinage lié, ou la
    variante qui porte le devis : :func:`conception_du_devis`) dont la table
    d'ombre a été calculée pour une autre pose
    (``services.ombrage_chaines.pans_a_acces_perime``) : la production servie
    l'ignore. ``[]`` sans conception. Lecture pure : rien n'est écrit."""
    from .services.ombrage_chaines import pans_a_acces_perime

    conception = conception_du_devis(getattr(devis, 'pk', None),
                                     getattr(devis, 'company', None))
    if conception is None:
        return []
    return pans_a_acces_perime(conception['roof_layout'])


def cause_ombrage_perime(pans):
    """Lot 69 (ombrage-envoi) — LA phrase du contrôle « Ombrage proche
    chiffré » de « Prêt à envoyer ? » (pans nommés, geste), reprise telle
    quelle par le refus d'envoi des ventes. Pure."""
    from .services.pret_a_envoyer import _cause_ombrage_perime

    return _cause_ombrage_perime(pans)


def conception_figee_du_devis(devis_id, company):
    """ACAL92 (D-ACAL-3) — la conception FIGÉE d'un devis REMPLACÉ, ou ``None``.

    « La conception lue pour une V1 n'est jamais la conception courante
    re-liée » : à la révision, le calepinage C est re-lié à la V2 et continue
    d'évoluer. Le PDF d'un devis envoyé/accepté puis remplacé se rend donc de
    ce qui a été ENVOYÉ :

    * la version « Version envoyée — <référence> » déposée par
      ``receivers.relier_calepinage_au_devis_revise`` ;
    * à défaut, l'instantané ``Devis.roof_layout`` du devis lui-même.

    Rend ``None`` quand le calepinage trouvé est celui DU devis (lien direct :
    la conception courante est la bonne) ou qu'il n'y en a aucun ; sinon
    ``{'calepinage', 'roof_layout', 'layout_hash', 'source'}`` —
    ``roof_layout`` vaut ``None`` quand aucun instantané n'existe (le rendu
    est alors OMIS, jamais tiré de la conception courante). ``source`` vaut
    ``'version'`` / ``'devis'`` / ``None``. Lecture PURE, bornée société.
    """
    calepinage = calepinage_du_devis(devis_id, company)
    if calepinage is None or str(calepinage.devis_id) == str(devis_id):
        return None
    return _conception_figee(calepinage, devis_id)


def _conception_figee(calepinage, devis_id):
    from apps.ventes.selectors import get_devis_by_pk

    from .models import CalepinageVersion
    from .services.versions import LIBELLE_VERSION_ENVOYEE

    devis = get_devis_by_pk(devis_id)
    if devis is not None and devis.company_id != calepinage.company_id:
        devis = None
    figee = {'calepinage': calepinage, 'roof_layout': None,
             'layout_hash': '', 'source': None}
    if devis is None:
        return figee
    reference = (getattr(devis, 'reference', '') or '').strip() or (
        f'#{devis.pk}')
    version = (CalepinageVersion.objects
               .filter(calepinage=calepinage,
                       libelle=LIBELLE_VERSION_ENVOYEE.format(
                           reference=reference))
               .order_by('-created_at', '-id')
               .first())
    if (version is not None and isinstance(version.roof_layout, dict)
            and version.roof_layout):
        figee.update(roof_layout=version.roof_layout,
                     layout_hash=version.layout_hash or '',
                     source='version')
        return figee
    instantane = getattr(devis, 'roof_layout', None)
    if isinstance(instantane, dict) and instantane:
        figee.update(roof_layout=instantane,
                     layout_hash=getattr(devis, 'layout_hash', '') or '',
                     source='devis')
    return figee


def _calepinage_lisible_pour_devis(devis_id, company):
    """ACAL92 — le calepinage dont les DONNÉES (simulation servie, entrée
    électrique) décrivent encore ce devis, ou ``None``.

    Lien direct : le calepinage. Devis REMPLACÉ : le calepinage re-lié
    seulement tant que sa conception courante est IDENTIQUE (empreinte
    document) à la conception figée envoyée — sinon ses chiffres sont ceux de
    la version en vigueur, jamais ceux de ce devis (``None`` : l'appelant
    reprend son propre chemin).
    """
    calepinage = calepinage_du_devis(devis_id, company)
    if calepinage is None or str(calepinage.devis_id) == str(devis_id):
        return calepinage
    if variante_portant_le_devis(calepinage, devis_id) is not None:
        return calepinage  # ACON80 — grandeurs de SITE du conteneur
    from .services.creation import _sans_cles_privees
    from .services.layout import empreinte_document

    # Lot 20 — la conception figée ``Devis.roof_layout`` porte les clés
    # PRIVÉES du devis (``_pans_geometry``, ``_designations``) : retirées des
    # deux côtés, sinon un devis remplacé n'est JAMAIS lisible.
    document = _conception_figee(calepinage, devis_id)['roof_layout']
    if document is None or (
            empreinte_document(_sans_cles_privees(document))
            != empreinte_document(_sans_cles_privees(calepinage.roof_layout))):
        return None
    return calepinage


#: ACON21 — le motif d'un ombrage refusé à un devis dont la conception a
#: divergé de celle de son calepinage.
MOTIF_CONCEPTION_DIVERGENTE = ('Conception modifiée depuis le devis : '
                               'resynchronisez le devis.')


def ombrage_servi(devis_id, company):
    """ACAL143 — la perte d'OMBRAGE de la conception d'un devis, PAR PAN,
    lue sur le résultat SERVI (même verdict de fraîcheur que GET resultat/,
    empreinte de simulation comprise), ou ``None``.

    Rend ``None`` sans calepinage lié ou sans simulation jamais lancée ;
    ``{perime: True, motif, par_pan: {}, global: None}`` quand la conception a
    changé depuis le calcul (aucune perte d'un autre toit) ; sinon
    ``{perime: False, motif: '', par_pan: {<pan>: perte_ombrage_pct},
    global: pct}`` — ``global`` est la perte de la cascade publiée (la
    SOMME des pans). Aucune condition « variante retenue » : retenir une
    variante EST la conception courante (D-ACAL-2).

    Point d'entrée cross-app (``apps.ventes`` : étude bancable du devis),
    lecture PURE, bornée à ``company``.
    """
    # ACAL92 — un devis REMPLACÉ ne lit jamais l'ombrage d'une conception
    # re-liée qui a changé depuis son envoi.
    calepinage = _calepinage_lisible_pour_devis(devis_id, company)
    if calepinage is None:
        return None
    # ACON80 — un devis porté par une VARIANTE lit la simulation de celle-ci.
    variante = variante_portant_le_devis(calepinage, devis_id)
    devis = None
    if str(calepinage.devis_id) == str(devis_id) or variante is not None:
        # ACON21 — lien direct : la conception a changé depuis le devis
        # (empreintes imprimées, ACAL46) ⇒ aucune perte d'une autre conception.
        from apps.ventes.selectors import get_devis_by_pk
        from apps.ventes.selectors_calepinage import _conception_a_jour

        devis = get_devis_by_pk(devis_id)
        if devis is not None and str(calepinage.devis_id) == str(devis.pk):
            # Budget de requêtes (lot 22, CI 1635 : 26 requêtes pour 25 sur
            # ``GET calepinages/<pk>/``) — le devis lié vient d'être lu : il
            # est posé sur le calepinage, que ``resultat_servi`` ci-dessous
            # relit (``devis_lie_et_pose`` via ``cles_ecart_devis``) sans
            # une seconde lecture du même devis. Même ligne, même lecture.
            calepinage.devis = devis
        if _conception_a_jour(devis, variante or calepinage) is False:
            return {'perime': True, 'motif': MOTIF_CONCEPTION_DIVERGENTE,
                    'par_pan': {}, 'global': None}
    from .services.batterie_du_devis import seule_la_batterie_a_change  # P94-02 : sans effet sur l'ombrage
    servi = resultat_servi(calepinage, variante=variante)
    if servi.get('simulation_perimee') and not seule_la_batterie_a_change(servi):
        return {'perime': True, 'motif': servi.get('motif') or '', 'par_pan': {}, 'global': None}
    cascade = servi.get('cascade')
    if not servi.get('simule') or not isinstance(cascade, dict):
        return None
    par_pan = {}
    lignes = [ligne for ligne in ((servi.get('ombrage') or {}).get('par_pan') or ())
              if isinstance(ligne, dict) and ligne.get('pan')]
    for ligne in lignes:
        par_pan[str(ligne['pan'])] = ligne.get('perte_ombrage_pct')
    return {'perime': False, 'motif': '', 'par_pan': par_pan,
            'global': _perte_ombrage_chiffree(devis, lignes, cascade)}


def _perte_ombrage_chiffree(devis, lignes, cascade):
    """ACAL968 (D-ACAL-37) — la perte d'ombrage des SEULS pans que le devis
    chiffre : la cascade publiée (la somme) quand il chiffre tout ; sinon la
    somme des cascades de SES pans (repère ``pan`` = clé ou libellé du pan),
    ``None`` dès qu'un pan chiffré n'a pas la sienne (jamais celle d'un autre)."""
    from apps.ventes.selectors_calepinage import surfaces_chiffrees_du_devis
    from apps.ventes.services import pans_du_document

    from .services import chaine_pertes as _chaine

    if surfaces_chiffrees_du_devis(devis) is None:
        return _chaine.perte_ombrage_de_la_cascade(cascade)
    par_repere = {str(ligne['pan']): ligne.get('cascade') for ligne in lignes}
    perdu = entree = 0.0
    for pan in pans_du_document(devis.roof_layout):
        if int(pan.get('modules') or 0) <= 0 or pan.get('existant'):
            continue
        cascade = par_repere.get(pan['cle']) or par_repere.get(pan['libelle'])
        pct = _chaine.perte_ombrage_de_la_cascade(cascade) if isinstance(cascade, dict) else None
        if pct is None:
            return None
        # Pondérée par l'énergie qui atteint CE pan (première étape de sa cascade).
        energie = float(cascade['etapes'][0].get('kwh_avant') or 0.0)
        perdu, entree = perdu + pct * energie, entree + energie
    return round(perdu / entree, 3) if entree else None


def document_de_la_selection(calepinage, cles):
    """ACAL968 — la COPIE du document de ``calepinage`` limitée aux surfaces
    ``cles`` (celle qu'un devis partiel chiffre), ou ``None`` quand la
    sélection ne s'applique plus. Porte de l'auditeur de cohérence (ventes)."""
    from .services import devis as _devis

    try:
        return _devis._layout_des_surfaces(getattr(calepinage, 'roof_layout', None) or {}, cles)
    except _devis.DevisRefuse:
        return None


def empreinte_de_la_selection(calepinage, cles):
    """ACAL968 — l'empreinte imprimée de la copie du document de
    ``calepinage`` (ou d'une variante) limitée aux surfaces ``cles`` : celle
    qu'un devis partiel porte quand il est à jour. ``''`` quand la sélection
    ne s'applique plus. Porte de ``ventes._conception_a_jour``."""
    from .services import devis as _devis

    return _devis.empreinte_des_surfaces(getattr(calepinage, 'roof_layout', None) or {}, cles)


def calepinage_retenu_pour_devis(devis_id, company):
    """CAL209 — le calepinage RETENU d'un devis : id, kWc, nb modules, lien.

    Point d'entrée cross-app pour le chantier (``apps.installations``), qui ne
    porte AUCUN champ calepinage — règle fondateur 12/09/2026 « le module
    chantier ne garde QUE son cœur » : il se BRANCHE sur ce sélecteur, il
    n'absorbe pas la donnée. Renvoie ``None`` quand le devis est absent, quand
    aucun calepinage ne lui est rattaché, ou quand aucune variante n'y est
    RETENUE (``CalepinageVariante.retenue``) — un calepinage sans option
    choisie ne désigne rien de concret à renvoyer.

    ACAL107 (D-ACAL-2, D-ACAL-23) — le kWc et le nombre de modules sont lus
    sur ``services.asbuilt.conception_du_chantier`` : l'instantané FIGÉ de la
    version ACCEPTÉE en vigueur du devis, sinon la conception COURANTE du
    calepinage (``Calepinage.resultat['pose']`` n'est lu que dans ce second
    cas — il décrit la conception courante, pas un instantané). La variante
    retenue n'est plus lue en parallèle : retenir l'a écrite comme
    conception courante. Aucune valeur n'est recalculée ici : LECTURE pure,
    bornée société.
    """
    from .models import CalepinageVariante
    from .services.asbuilt import SOURCE_CALEPINAGE, conception_du_chantier

    calepinage = calepinage_du_devis(devis_id, company)
    if calepinage is None:
        return None
    if not (CalepinageVariante.objects
            .filter(calepinage=calepinage, retenue=True).exists()):
        return None

    kwc = None
    nb_modules = None
    document, source = conception_du_chantier(calepinage)
    if source == SOURCE_CALEPINAGE:
        resultat = (calepinage.resultat
                    if isinstance(calepinage.resultat, dict) else None)
        pose = resultat.get('pose') if resultat else None
        if isinstance(pose, dict):
            kwc = pose.get('kwc')
            nb_modules = pose.get('total_modules')
    if kwc is None and nb_modules is None and isinstance(document, dict):
        result = document.get('result')
        if isinstance(result, dict):
            kwc = result.get('kwc')
            nb_modules = result.get('panels')

    return {
        'id': calepinage.id,
        'kwc': kwc,
        'nb_modules': nb_modules,
        'planche_url': f'/calepinage/{calepinage.id}',
    }


def _module_du_devis(donnees, devis_id, company):
    """Relecture E5 m3 — l'entrée stockée, complétée du module de la ligne DU DEVIS jugé
    (``conception_retenue_par_id``) quand rien n'est désigné : un devis se juge avec
    SON module, jamais celui de la conception du lead. Une désignation saisie garde la main."""
    if donnees.get('module_produit') not in (None, ''):
        return donnees
    from .services.equipements import conception_retenue_par_id

    module = ((conception_retenue_par_id(devis_id, company) or {}).get('module') or {}).get('produit')
    return {**donnees, 'module_produit': module} if module not in (None, '') else donnees


def schema_electrique_du_calepinage(calepinage):
    """SCHEL-B2 (lot 6) — le document « schéma électrique » de CE calepinage
    (contrat ``ventes/contract_samples/schema_electrique.json``) pour
    ``apps.ventes`` : chaînes RÉELLES de l'affectation servie, coffrets,
    onduleur, batterie (déclarée ou de l'option « avec »). ``None`` sans
    calepinage ou quand la conception ne se dessine pas. Lecture seule, ne lève
    jamais."""
    if calepinage is None:
        return None
    try:
        from .services.sld import document_electrique_du_calepinage
        return document_electrique_du_calepinage(calepinage)
    except Exception:  # noqa: BLE001 — une lecture ratée vaut « pas de document » (D-ENF22-BLE001)
        logger.warning("SCHEL-B2 : document électrique du calepinage %s illisible",
                       getattr(calepinage, 'pk', None), exc_info=True)
        return None


def acces_solaire_par_module(layout):
    """D-ACAL-132 (lot 6) — ``{repère du pan: [accès solaire | None, …]}`` LU
    dans le document (``zones[].geometry.solarAccess.values``, CAL248) pour la
    visionneuse au soleil de la page client (``apps.ventes``). Le lecteur
    unique ``services.ombrage_chaines.acces_par_module`` : jamais un calcul
    d'ombrage. Lecture pure, sans base."""
    from .services.ombrage_chaines import acces_par_module
    return acces_par_module(layout)


def entree_electrique_du_devis(devis_id, company):
    """ACAL165 (C-ACAL-061) — les grandeurs de SITE du calepinage lié à ce
    devis, telles que l'onglet Verdict du calepinage les emploie, pour l'étude
    électrique du devis (``apps.ventes.electrical_service``).

    Rend ``None`` sans calepinage lié, sinon ``{calepinage_id, temperatures,
    dc_m, ac_m, regime}`` :

    * ``temperatures`` — ``{froid_c, chaud_c, source}`` de
      ``services.electrique.temperatures_pour_calepinage`` (saisie, TMY du pin,
      chaud de CELLULE par la fiche module — ACAL164), la MÊME lecture que le
      Verdict ; ``None`` quand le calepinage n'a aucune source établie (les
      valeurs de repli du noyau ne sont pas une donnée du site) ou que la
      saisie est incohérente ;
    * ``dc_m`` / ``ac_m`` / ``regime`` — UNIQUEMENT les valeurs SAISIES de
      l'entrée électrique (D05-T09) ; ``None`` sinon : le calepinage n'invente
      jamais une longueur ni un régime.

    Lecture PURE, bornée société, ne lève jamais.

    ACAL92 — un devis REMPLACÉ ne lit ces grandeurs que tant que la
    conception re-liée est celle qu'il a envoyée (``None`` sinon).
    """
    calepinage = _calepinage_lisible_pour_devis(devis_id, company)
    if calepinage is None:
        return None
    from .services.electrique import (
        entree_stockee, resoudre_materiel, temperatures_pour_calepinage)

    donnees = entree_stockee(calepinage)
    temperatures = None
    try:
        try:
            materiel = resoudre_materiel(company, _module_du_devis(donnees, devis_id, company),
                                         calepinage=calepinage)
            module_specs = (materiel or {}).get('module') or None
        except Exception:  # sans fiche, pas de NOCT
            logger.warning("entree electrique du devis : échec ignoré, comportement dégradé", exc_info=True)
            module_specs = None
        site = temperatures_pour_calepinage(
            calepinage, saisie=donnees, module_specs=module_specs)
        if site.source is not None:
            temperatures = {'froid_c': float(site.froid_c),
                            'chaud_c': float(site.chaud_c),
                            'source': site.source}
    except Exception:  # saisie incohérente : pas de source
        logger.warning("entree electrique du devis : échec ignoré, comportement dégradé", exc_info=True)
        temperatures = None

    def _longueur(cle):
        try:
            valeur = float(donnees.get(cle))
        except (TypeError, ValueError):
            return None
        return valeur if valeur > 0 else None

    regime = str(donnees.get('regime') or '').strip().upper() or None
    return {
        'calepinage_id': calepinage.pk,
        'temperatures': temperatures,
        'dc_m': _longueur('dc_m'),
        'ac_m': _longueur('ac_m'),
        'regime': regime,
    }


# ACAL108 — ``nomenclature_variante_retenue`` / ``CLES_NOMENCLATURE_RETENUE``
# (CAL185, porte jumelle from-layout {calepinage}) sont retirés : un
# calepinage se chiffre par SON « Générer le devis » (D-ACAL-2).


# ACAL326 (D-ACAL-16) — ``calepinage_de_l_affaire`` (pont AO, appelé
# seulement par le code PARQUÉ backend/parked/ao/views.py) est retiré ; sa
# recette de retour est consignée dans docs/parked-modules.md.


#: CAL15 — les clés du contexte géographique. TOUJOURS toutes présentes.
CLES_CONTEXTE_GEO = ('pin', 'outline', 'adresse', 'ville', 'source')

#: Les provenances possibles de l'épingle — aucune autre n'est inventée.
SOURCE_ROOF_POINT = 'lead_roof_point'   # le client a POINTÉ son bâtiment
SOURCE_GPS_LEAD = 'lead_gps'            # coordonnées GPS saisies sur le lead


def contexte_geographique(calepinage, *, avec_repere=False):
    """CAL15 — de quoi PRÉ-REMPLIR la carte : pin, contour, adresse, ville.

    Les cinq clés sont TOUJOURS présentes, à ``None`` quand la donnée est
    inconnue. **JAMAIS une coordonnée devinée** : sans source, ``pin`` et
    ``source`` valent ``None`` (pas un centre du Maroc inventé).

    Le pin est LE repère toit du lead (``crm.selectors.repere_toit``, QJR598) :
    un GPS renseigné et différent de l'épingle (``Lead.roof_point``) vient
    d'une correction et prime ; sinon l'épingle, sinon le GPS. Le client
    n'apporte qu'une adresse, aucune géométrie. Lectures crm par
    ``apps.crm.selectors`` seulement, bornées à la société du calepinage.

    ACAL250 — ``avec_repere=True`` ajoute ``contour_utilisable`` (le drapeau
    de ``repere_toit`` : faux ⇒ le contour client n'est qu'un calque). Sans
    l'argument, les clés restent celles du contrat ``calepinage_detail.json``.
    """
    from apps.crm.selectors import (
        REPERE_SOURCE_GPS,
        get_company_client,
        repere_toit,
    )

    vide = {cle: None for cle in CLES_CONTEXTE_GEO}
    if avec_repere:
        vide['contour_utilisable'] = False
    if calepinage is None:
        return vide
    company = getattr(calepinage, 'company', None)
    if company is None:
        return vide

    contexte = dict(vide)

    lead = lead_lu(company, getattr(calepinage, 'lead_id', None))
    if lead is not None:
        contexte['adresse'] = _texte(getattr(lead, 'adresse', None))
        contexte['ville'] = _texte(getattr(lead, 'ville', None))
        contexte['outline'] = _contour(getattr(lead, 'roof_outline', None))
        # QJR598 — LE repère toit du lead, lu chez crm (jamais recopié ici).
        pin, source, contour_utilisable = repere_toit(lead)
        if avec_repere:
            contexte['contour_utilisable'] = bool(contour_utilisable)
        if pin is not None:
            contexte['pin'] = pin
            contexte['source'] = (SOURCE_GPS_LEAD
                                  if source == REPERE_SOURCE_GPS
                                  else SOURCE_ROOF_POINT)

    if contexte['adresse'] is None:
        client = get_company_client(
            company, getattr(calepinage, 'client_id', None))
        if client is not None:
            contexte['adresse'] = _texte(getattr(client, 'adresse', None))

    return contexte


def _texte(valeur):
    """Une chaîne non vide, ou ``None`` — jamais une chaîne vide trompeuse."""
    texte = (valeur or '').strip() if isinstance(valeur, str) else ''
    return texte or None


def _contour(outline):
    """Le contour TEL QUEL (liste de points), ou ``None``.

    Aucune reprojection, aucun lissage : ce que le client a dessiné est ce
    que l'atelier doit afficher.
    """
    if isinstance(outline, list) and outline:
        return outline
    return None


def parametres_de_societe(company):
    """CAL45 — les réglages calepinage de ``company``, TOUJOURS complets.

    ÉQUIVALENCE GARANTIE : une société qui n'a JAMAIS réglé quoi que ce soit
    reçoit les sept sections à ``{}`` — c'est-à-dire « comportement
    d'aujourd'hui, strictement inchangé ». Les clés sont toutes présentes dans
    les deux cas : un appelant n'a jamais à deviner si une section manque
    parce qu'elle est vide ou parce que le serveur l'a omise.

    Lecture PURE : aucun enregistrement n'est créé ici (un GET qui écrit en
    base est un GET qui ment).
    """
    from .models import ParametresCalepinage

    vide = {section: {} for section in SECTIONS_PARAMETRES}
    if company is None:
        return vide

    def lire():
        reglages = (ParametresCalepinage.objects
                    .filter(company=company)
                    .order_by('id')
                    .first())
        if reglages is None:
            return vide
        return {
            section: (getattr(reglages, section, None) or {})
            for section in SECTIONS_PARAMETRES
        }
    # ACAL2085 — une fois par PAGE de liste des devis (copie servie) ; ailleurs, lu à chaque appel.
    cle = ('parametres_calepinage', _societe(company))
    return _lu_pour_le_detail(cle, lambda: lu_pour_la_page(cle, lire))  # et une fois par détail (lot 25)


def imagerie_site(company):
    """CAL47 — la section « imagerie & pays » RÉSOLUE, toujours complète.

    ``parametres_de_societe`` rend la section BRUTE (``{}`` tant que la
    société n'a rien réglé) : c'est ce qui garantit l'équivalence stricte de
    CAL45 sur l'endpoint. Un CONSOMMATEUR, lui, a besoin des huit clés du
    contrat CAL46 (``contract_samples/site_imagerie.json``) pour ne jamais
    tester l'absence de clé au lieu de l'absence de donnée : cette fonction
    les lui donne, valeurs à ``null`` (ou ``[]``) quand rien n'est réglé.

    Huit valeurs nulles veulent dire « comportement d'aujourd'hui » — pas
    « pas de carte ». Aucun pays, aucun fournisseur, aucune altitude n'est
    inventé ici : ce que la société n'a pas saisi reste inconnu.

    Lecture PURE, bornée société (``company=None`` ⇒ tout inconnu).
    """
    from .services.site import section_vide

    section = section_vide()
    if company is None:
        return section
    section.update(parametres_de_societe(company).get('imagerie') or {})
    return section


def photos_site(calepinage):
    """CAL52 — les photos de site d'un calepinage, prêtes à l'affichage.

    Ordre : la plus récemment PRISE d'abord (jamais la plus récemment
    importée — c'est la date de prise de vue qui situe le toit). Lecture
    PURE ; un calepinage sans photo rend ``[]`` et jamais ``null``.
    """
    from .services.photos import photo_en_ligne

    if calepinage is None or calepinage.pk is None:
        return []
    lignes = (calepinage.photos_site
              .select_related('attachment', 'ajoutee_par')
              .order_by('-prise_le', '-id'))
    return [photo_en_ligne(photo) for photo in lignes]


def url_apercu_calepinage(calepinage):
    """ACAL314 — le chemin RELATIF (proxy Django même origine, ACAL200) de
    l'aperçu de toiture d'un calepinage, ou ``None`` sans aperçu. Jamais une
    URL pré-signée portant l'hôte interne ``minio:9000``. Lecture pure."""
    from .services.presentation import url_fichier_roof_image

    if calepinage is None or getattr(calepinage, 'pk', None) is None:
        return None
    if not (getattr(calepinage, 'roof_image', None) or '').strip():
        return None
    return url_fichier_roof_image(calepinage.pk)


def releves_terrain(calepinage):
    """CAL64 — les relevés terrain d'un calepinage, du plus récent au plus
    ancien (par date de RELEVÉ, jamais par date d'envoi : le terrain et le
    réseau ne coïncident pas).

    Lecture PURE ; un calepinage sans relevé rend ``[]`` et jamais ``null``.
    """
    from .services.releve import releve_en_ligne

    if calepinage is None or calepinage.pk is None:
        return []
    lignes = (calepinage.releves_terrain
              .select_related('releve_par')
              .prefetch_related('photos__attachment', 'photos__ajoutee_par')
              .order_by('-releve_le', '-id'))
    return [releve_en_ligne(releve) for releve in lignes]


def presets_de_societe(company):
    """CAL197 — les presets de conception disponibles pour l'atelier.

    ``module`` porte les jeux PROPRES au module, section ``presets.jeux`` de
    ``ParametresCalepinage`` (``services.presets.jeux_de_societe``).

    SOLMVP15 — il y avait une SECONDE source : les presets de portée société du
    module d'appels d'offres, lus tels quels à côté des jeux maison (jamais
    copiés dedans). Ce module-là sort du produit, sa table part avec lui : il
    n'en reste donc qu'une source, celle du module. Les jeux maison, eux, sont
    intacts — aucun preset de l'atelier n'a été perdu ni déplacé.

    Lecture PURE, bornée société — ``None`` rend une liste vide.
    """
    from .services.presets import jeux_de_societe

    return {'module': jeux_de_societe(company)}


def kits_de_pose_disponibles(company):
    """CAL198 — les kits de pose du catalogue, tels que le module les voit.

    Lecture PURE : point d'entrée unique pour l'atelier
    (``services.kits_catalogue.kits_de_societe``). SOLMVP15 — le catalogue
    vivait dans une table du module d'appels d'offres ; il vit désormais dans
    la section ``presets.kits`` des réglages société du module, à forme
    publiée IDENTIQUE (contrat ``contract_samples/
    parametres_calepinage.json``). Aucune donnée n'est recopiée nulle part."""
    from .services.kits_catalogue import kits_de_societe

    if company is None:
        return []
    return kits_de_societe(company)


def registre_des_reglages():
    """CALX145/69 — le registre LABEL/UNITÉ/RÉFÉRENCE des deux sections à
    registre (« simulation », « electrique_societe »), publié en LECTURE
    SEULE par ``GET /parametres/`` — même mécanique que ``kits`` (CAL246) :
    une clé DÉRIVÉE, jamais stockée, jamais acceptée en écriture (``PUT`` la
    refuse comme toute clé inconnue, ``ParametresCalepinage.SECTIONS`` ne la
    connaît pas).

    Chaque déclaration de ``services/parametres_cles.py::REGISTRES`` devient
    une ligne ``{cle, libelle, unite, reference}`` — LISTE, dans l'ordre du
    registre (celui-ci fige l'ordre d'ajout, jamais réordonné). Avant cette
    fonction, l'écran (``ReglagesSimulation.jsx``) redéclarait ces mêmes
    lignes à la main : une seconde source de vérité que
    ``scripts/check_api_shapes.py`` existe justement pour repérer.

    Lecture PURE : aucune valeur, aucun défaut, aucun accès base — la
    déclaration seule, sans dépendre de ``company``.

    ACAL132 — chaque ligne publie AUSSI le ``type`` de sa valeur (et
    ``minimum`` / ``maximum`` / ``valeurs`` quand ils existent), lu dans
    ``parametres_cles.TYPES_CLES`` : l'écran saisit dans le type que le PUT
    validera, sans le redéclarer.
    """
    from .services.parametres_cles import (
        REGISTRES, VALEURS_NON_SERVIES, libelles_de_cle, type_de_cle,
    )

    def _ligne(section, cle, libelle, unite, reference):
        ligne = {'cle': cle, 'libelle': libelle, 'unite': unite,
                 'reference': reference}
        typage = type_de_cle(section, cle)
        ligne['type'] = typage.get('type')
        for borne in ('minimum', 'maximum'):
            if typage.get(borne) is not None:
                ligne[borne] = typage[borne]
        if typage.get('valeurs'):
            ligne['valeurs'] = list(typage['valeurs'])
        if typage.get('type') == 'enum':  # ACAL964 — mots français
            ligne['libelles'] = libelles_de_cle(section, cle)
        non_servies = VALEURS_NON_SERVIES.get(section, {}).get(cle)
        if non_servies:  # ACAL770
            ligne['valeurs_non_servies'] = dict(non_servies)
        return ligne

    publie = {
        section: [
            _ligne(section, cle, libelle, unite, reference)
            for cle, libelle, unite, reference in declarations
        ]
        for section, declarations in REGISTRES.items()
    }
    publie['lestage'] = _registre_lestage()
    return publie


def _registre_lestage():
    """ACAL572 — les lignes de l'écran « Lestage » : ``{cle, libelle, unite,
    texte, bloc}``, lues dans ``services/lestage.py::PARAMETRES`` (HORS
    ``CONSTANTES_PHYSIQUES``, ACAL939) puis dans
    ``services/lestage_zones.py::PARAMETRES_ZONES_DE_POSE`` (ACAL563) — aucune
    liste recopiée ici. ``bloc`` = ``global`` ou ``zones_de_pose`` ; ``texte``
    vrai pour le seul paramètre qui n'est pas un nombre."""
    import re

    from .services.lestage import (
        CONSTANTES_PHYSIQUES, PARAMETRES, PARAMETRES_TEXTE,
    )
    from .services.lestage_zones import PARAMETRES_ZONES_DE_POSE

    lignes = [
        {'cle': cle, 'libelle': libelle, 'unite': unite,
         'texte': cle in PARAMETRES_TEXTE, 'bloc': 'global'}
        for cle, (libelle, unite) in PARAMETRES.items()
        if cle not in CONSTANTES_PHYSIQUES]
    for cle, (libelle, _strict) in PARAMETRES_ZONES_DE_POSE.items():
        # L'unité est celle du libellé « Largeur de coin (m) ».
        unite = re.search(r'\(([^)]+)\)\s*$', libelle)
        lignes.append({
            'cle': cle,
            'libelle': re.sub(r'\s*\([^)]+\)\s*$', '', libelle),
            'unite': unite.group(1) if unite else '',
            'texte': False, 'bloc': 'zones_de_pose'})
    return lignes


def favoris_materiel_de_societe(company):
    """CAL200 — le matériel « favori conception » de la société, résolu.

    La section ``favoris_materiel`` de ``ParametresCalepinage`` (CAL45) ne
    porte que des identifiants produit (``{'modules': [...], 'onduleurs':
    [...]}``) — ce sélecteur les résout sur le catalogue stock
    (``apps.stock.selectors``) pour rendre marque/puissance/dimensions,
    JAMAIS une fiche technique inventée. Un produit favori dont l'id est
    devenu introuvable est simplement OMIS (le favori pointe dans le vide) ;
    un produit trouvé mais SANS dimensions reste dans la liste, signalé
    ``dimensions_renseignees: False`` — jamais une taille par défaut.
    """
    from apps.stock.selectors import dimensions_de_pose, get_produit_scoped

    favoris = (parametres_de_societe(company).get('favoris_materiel') or {})
    resultat = {}
    for categorie, ids in favoris.items():
        if not isinstance(ids, list):
            continue
        lignes = []
        for produit_id in ids:
            # La section est à valeurs libres (DictField) : un identifiant qui
            # n'est pas un entier de base (texte, nul, énorme) pointe « dans
            # le vide » — omis comme un id introuvable, jamais un 500.
            if (isinstance(produit_id, bool) or not isinstance(produit_id, int)
                    or not 0 < produit_id < 2 ** 63):
                continue
            produit = get_produit_scoped(company, produit_id)
            if produit is None:
                continue
            dims = dimensions_de_pose(produit)
            lignes.append({
                'id': produit.pk,
                'nom': produit.nom,
                'marque': getattr(produit, 'marque', '') or '',
                'puissance_wc': dims.get('puissance_wc'),
                'longueur_mm': dims.get('longueur_mm'),
                'largeur_mm': dims.get('largeur_mm'),
                'dimensions_renseignees': bool(
                    dims.get('longueur_mm') and dims.get('largeur_mm')),
                'archive': bool(getattr(produit, 'is_archived', False)),
            })
        resultat[categorie] = lignes
    return resultat


# ── SOLMVP15b — lecture cross-app du moteur VILLA, sans projet AO ──────────
#
# ``apps.ventes`` (villa / devis résidentiel) lisait ce moteur par le sélecteur
# du module AO ; AO sortant du produit, la porte est ICI. Le calcul reste sans
# effet de bord : aucune ligne n'est créée, aucune n'est lue (hors résolution
# du produit panneau, qui passe par ``apps.stock.selectors``).

def calepinage_villa(area, *, ordre='lnglat', kit=None, produit_panneau=None,
                     company=None, retrait_m=None, pas_recherche_m=0.01,
                     famille=None, entree_traduite=None):
    """Calepine une toiture villa (``AreaRecord``) — LECTURE PURE.

    ``ordre`` reste un argument EXPLICITE jusqu'ici : aucun appelant ne doit
    pouvoir hériter d'un défaut deviné sur l'ordre lat/lng.

    ``produit_panneau`` (PV12) — identifiant OU instance de ``stock.Produit``,
    résolu DANS ``company`` : le calepinage est alors posé sur le panneau
    réellement vendu. Une fiche technique incomplète retombe sur le kit villa
    par défaut, jamais sur une géométrie devinée.

    ``famille`` (PV66) — ``SUD`` ou ``EST_OUEST`` : la forme de table, pas le
    panneau. Absente, le calcul est celui d'avant PV66, à l'identique.

    ``entree_traduite`` (ACAL256) — ``{'layout', 'pan', 'parametres'}`` :
    mode « entrée traduite ». L'entrée du moteur est alors construite par
    ``services.traduction.entree_depuis_layout`` à partir du PAN BRUT du
    document et des réglages société (retrait de rive, allée, dégagement par
    type) ; ``area`` n'est plus lu. Absent : l'appel d'hier, à l'identique.
    """
    if entree_traduite is not None:
        from .villa_service import calepiner_pan_traduit

        return calepiner_pan_traduit(
            entree_traduite.get('layout'), entree_traduite.get('pan'),
            produit_panneau=produit_panneau,
            parametres=entree_traduite.get('parametres'))

    from .villa_service import calepiner_villa

    return calepiner_villa(area, ordre=ordre, kit=kit,
                           produit_panneau=produit_panneau, company=company,
                           retrait_m=retrait_m,
                           pas_recherche_m=pas_recherche_m, famille=famille)


# ── CALX369 — le résultat SERVI, pour une lecture HORS module ──────────────
#
# L'API publique (``apps.publicapi``) publie la production simulée d'un
# calepinage. Elle ne la relit PAS dans ``Calepinage.resultat`` brut : elle
# demande ici le résultat que l'atelier lui-même sert, contrôle de FRAÎCHEUR
# compris (CALX70) — une intégration ne doit jamais recevoir une production
# que l'écran déclarerait périmée.

def simulation_automatique_en_cours(calepinage):
    """ACAL1987 — l'identifiant du job de simulation PARTI SEUL (à
    l'enregistrement d'une pose complète) et encore en file ou en cours pour
    ce calepinage, ou ``None`` : de quoi dire « Simulation en cours… » sans
    clic. Lecture pure ; l'écran de résultat le lit à côté de ``resultat_servi``."""
    from .services import simulation_auto

    return simulation_auto.simulation_automatique_en_cours(calepinage)


def resultat_servi(calepinage, *, variante=None):
    """CALX369 — le ``resultat`` servi par ``GET resultat/`` (CALX70).

    EXACTEMENT ``services.electrique.resultat_calepinage`` : mêmes blocs,
    même verdict de fraîcheur (``simule``, ``simulation_perimee``, ``motif``,
    ``calcule_le``). Lecture PURE — rien n'est écrit, aucun statut touché.

    Une conception illisible (températures refusées) ne fait pas tomber la
    lecture : le dictionnaire rendu dit ``simule: False`` et porte le refus
    comme ``motif`` — l'appelant n'a jamais à attraper une exception du
    module.
    """
    with lignes_lues_une_fois():  # Lot 25 — la ligne relue par l'empreinte
        return _resultat_servi(calepinage, variante=variante)


def _resultat_servi(calepinage, *, variante=None):
    from .services.electrique import TemperaturesInvalides, resultat_calepinage

    try:
        if variante is not None:  # ACON80 — la simulation de LA variante
            return resultat_calepinage(calepinage, layout=variante.roof_layout,
                                       porteur_simulation=variante)
        return resultat_calepinage(calepinage)
    except TemperaturesInvalides as refus:
        return {
            'calepinage': getattr(calepinage, 'pk', None),
            'simule': False,
            'calcule_le': None,
            'production': None,
            'pertes': [],
            'cascade': None,
            'simulation_perimee': False,
            'motif': str(refus),
            'avertissements': [str(refus)],
        }


def puissance_et_modules(calepinage, *, variante=None):
    """ACAL275 — ``{'kwc', 'modules'}`` lus dans le résultat SERVI (``pose``,
    repli ``production.total.kwc``) ; ``None`` — jamais 0 — sans résultat.
    ``variante`` : le résultat de LA variante. Lecture pure."""
    from .selectors_devis import puissance_et_modules_du_servi

    return puissance_et_modules_du_servi(resultat_servi(calepinage, variante=variante))


def calepinages_a_traiter(user, *, limite=10):
    """CALA9 (copilote vague 2) — la file « calepinages à traiter » de
    ``user`` : ``{total, limite, lignes}``, forme du contrat
    ``calepinage_assistant_a_traiter.json``. Public : lu par la route
    ``a-traiter/`` et par crm (point du matin). Lecture pure, bornée par
    ``calepinages_visibles`` ; réglages et lead lus une fois (``services.assistant.file_a_traiter``)."""
    from .services.assistant import file_a_traiter

    return detail_lu_une_fois(lambda: file_a_traiter(user, limite=limite))


#: CALA11 — au plus N lignes dans le bloc du point du matin.
LIGNES_BRIEF = 5


def brief_calepinage(user, aujourdhui=None):
    """CALA11 (copilote vague 2) — le bloc ``calepinages`` du point du matin
    (``apps/crm/contract_samples/assistant_digest_matin.json``, clé
    ``vague2.exemple_copilote.calepinages``, hors ``sans_calepinage`` que crm
    compose) : ``{total, lignes}``, ``lignes`` = au plus 5 lignes EXACTEMENT
    de la forme de ``calepinage_assistant_a_traiter.json``, ``total`` sur
    toute la file. ``None`` quand ``user`` ne peut pas lire un calepinage (le
    bloc est alors ABSENT, jamais vide). ``aujourdhui`` (date) borne la
    fenêtre de 30 jours ; absent, maintenant. Lecture pure ; aucun prix."""
    from datetime import date, datetime, time

    from django.utils import timezone

    from core.permissions import _user_has_or_legacy

    from .permissions import CAL_VOIR
    from .services.assistant import file_a_traiter

    if user is None or not _user_has_or_legacy(user, CAL_VOIR):
        return None
    maintenant = aujourdhui if isinstance(aujourdhui, datetime) else None
    if isinstance(aujourdhui, date) and not isinstance(aujourdhui, datetime):
        maintenant = timezone.make_aware(datetime.combine(aujourdhui, time(23, 59, 59)))
    file = file_a_traiter(user, limite=LIGNES_BRIEF, maintenant=maintenant)
    return {'total': file['total'], 'lignes': file['lignes']}
