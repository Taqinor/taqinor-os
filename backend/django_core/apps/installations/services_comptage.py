"""Le comptage tournant par lieu (ASTK279, ASTK281) : qui compte où, la saisie
d'une ligne, et la correction du stock, une seule fois par ligne.

Le calcul de l'attendu et l'écriture du stock restent chez le Stock
(``apps.stock.services``)."""
import unicodedata

from django.db import transaction
from django.db.models import Count, F, Q
from django.utils import timezone
from rest_framework.exceptions import PermissionDenied, ValidationError

from apps.stock.droits_magasin import gere_le_magasin
from apps.stock.lieux import articles_a_compter, camionnettes_des_equipes, verrouiller_lieu
from apps.ventes.utils.references import create_with_reference
from authentication.permissions import codes_du_module
from core.conflit_etat import ConflitEtat

from .models import BinAffectation, ComptageLigne, Equipe, Intervention, SessionComptage
from .nom_client import nom_personne
from .selectors_portee import equipes_du_compte, interventions_de_la_personne

_R = ComptageLigne.Raison
# Raisons possibles selon le sens de l'écart.
RAISONS = {
    'manque': [_R.CASSE, _R.PERTE, _R.SORTIE_OUBLIEE, _R.ERREUR_PRECEDENTE, _R.AUTRE],
    'surplus': [_R.RETOUR_OUBLIE, _R.ENTREE_OUBLIEE, _R.ERREUR_PRECEDENTE, _R.AUTRE],
}
REFUS_PAS_SA_CAMIONNETTE = (
    'Vous ne comptez que votre camionnette : demandez au magasinier ou au bureau.')
FEUILLE_CLOSE = 'Ce comptage est terminé : il ne change plus.'
LIGNE_APPLIQUEE = 'Cet écart est déjà corrigé au stock : la ligne ne change plus.'


def _raison_valable(raison, ecart):
    return bool(ecart) and raison in RAISONS['manque' if ecart < 0 else 'surplus']


def camionnettes_du_compte(user):
    """Ses camionnettes : celles de ses équipes et de ses interventions actives."""
    actives = interventions_de_la_personne(
        Intervention.objects.filter(
            company_id=user.company_id, annulee=False, camionnette__is_principal=False),
        user,
    ).exclude(statut__in=[Intervention.Statut.TERMINEE, Intervention.Statut.VALIDEE])
    return (camionnettes_des_equipes(user.company, equipes_du_compte(user))
            | set(actives.values_list('camionnette_id', flat=True)))


def peut_saisir_un_comptage(user):
    """Le magasin, ou un compte qui écrit sur les chantiers (règle
    d'``IsResponsableOrAdmin`` pour ce module) : un simple lecteur ne compte pas."""
    if gere_le_magasin(user):
        return True
    if not (user and user.is_authenticated and user.is_responsable):
        return False
    if user.is_superuser or user.is_admin_role or not user.role_id:
        return True
    return user._role_grants_write(codes_du_module('installations') & set(user.role.permissions or []))


def lieux_comptables(user):
    """LA règle « qui compte où » : ``None`` = tous les lieux (le magasin), sinon
    les ids de SES camionnettes (vide pour un simple lecteur)."""
    if gere_le_magasin(user):
        return None
    return camionnettes_du_compte(user) if peut_saisir_un_comptage(user) else set()


def lieux_ou_compter(user, lieux):
    """Parmi ``lieux``, les ids de ceux que ``user`` peut compter."""
    comptables = lieux_comptables(user)
    return {lieu.pk for lieu in lieux if comptables is None or lieu.pk in comptables}


def exiger_sa_camionnette(user, emplacement_id):
    """Sans le droit sur le magasin, on ne touche qu'au comptage de SA camionnette."""
    lieux = lieux_comptables(user)
    if lieux is not None and emplacement_id not in lieux:
        raise PermissionDenied(REFUS_PAS_SA_CAMIONNETTE)


def exiger_feuille_ouverte(session):
    if session.statut == SessionComptage.Statut.TERMINE:
        raise ConflitEtat(FEUILLE_CLOSE)


def verrouiller_ligne(ligne):
    """Verrouille la feuille puis relit la ligne ; 409 si l'une est figée."""
    session = SessionComptage.objects.select_for_update().get(pk=ligne.session_id)
    exiger_feuille_ouverte(session)
    fraiche = ComptageLigne.objects.select_for_update().get(pk=ligne.pk)
    if fraiche.applique_le is not None:
        raise ConflitEtat(LIGNE_APPLIQUEE)
    fraiche.session = session
    return fraiche


def _exiger_lecture_a_jour(ligne, lu, quantite, user):
    """Le comptage d'un AUTRE, saisi après la lecture, n'est pas écrasé."""
    if ligne.compte_le == lu or ligne.compte_par_id in (None, user.pk):
        return
    conflit = ConflitEtat()
    conflit.detail = {
        'detail': (f'Cet article vient d’être compté par quelqu’un d’autre : '
                   f'{ligne.quantite_comptee}. Vous saisissez {quantite}.'),
        'quantite_en_base': ligne.quantite_comptee,
        'quantite_saisie': quantite,
    }
    raise conflit


def _champs_de_saisie(ligne, produit, quantite, user):
    """Auteur, heure et attendu « à la saisie » (ERR-ASTK39), posés serveur."""
    if quantite is None:
        return {'compte_par': None, 'compte_le': None, 'compte': False}
    champs = {'compte_par': user, 'compte_le': timezone.now()}
    if produit is not None:
        from apps.stock.services import theorique_a_la_saisie
        champs['quantite_theorique'] = theorique_a_la_saisie(
            ligne.session.company, produit.pk, emplacement_id=ligne.session.emplacement_id)
    return champs


@transaction.atomic
def enregistrer_saisie(serializer, user):
    """Écrit une ligne de comptage sous verrou."""
    ligne = verrouiller_ligne(serializer.instance)
    data = serializer.validated_data
    lecture = 'compte_le_lu' in data
    lu = data.pop('compte_le_lu', None)
    produit = data.get('produit', ligne.produit)
    if produit != ligne.produit and ligne.quantite_comptee is not None:
        data.setdefault('quantite_comptee', None)  # autre article : à recompter
    champs = {}
    if 'quantite_comptee' in data:
        if lecture:
            _exiger_lecture_a_jour(ligne, lu, data['quantite_comptee'], user)
        champs = _champs_de_saisie(ligne, produit, data['quantite_comptee'], user)
        if data['quantite_comptee'] is not None and 'compte' not in data:
            champs['compte'] = True  # une quantité saisie est un comptage
    if 'compte' in data and ligne.quantite_comptee is not None and ligne.compte_le is None:
        champs.setdefault('compte_le', timezone.now())  # ligne d'avant : la case décide désormais
    quantite = data.get('quantite_comptee', ligne.quantite_comptee)
    theorique = champs.get('quantite_theorique', ligne.quantite_theorique)
    ecart = None if quantite is None else quantite - theorique
    if data.get('raison') and not _raison_valable(data['raison'], ecart):
        # ERR fuzz : l'écart dépend de la ligne enregistrée, que le schéma ne
        # peut pas dire — corps conforme, refus d'ÉTAT : 409, jamais 400.
        raise ConflitEtat({'raison': 'Cette raison ne correspond pas à l’écart de la ligne.'})
    if 'raison' not in data and not _raison_valable(ligne.raison, ecart):
        champs['raison'] = ''
    serializer.instance = ligne
    serializer.save(**champs)


def _corriger_le_stock(session, lignes, user):
    """Corrige le stock des lignes comptées à écart et les marque appliquées."""
    from apps.stock.services import appliquer_ecarts_comptage
    a_corriger = [li for li in lignes if li.est_comptee and li.produit_id is not None and li.ecart]
    appliquer_ecarts_comptage(
        company=session.company, lignes=a_corriger, user=user,
        reference=session.reference, emplacement=session.emplacement)
    ComptageLigne.objects.filter(pk__in=[li.pk for li in a_corriger]).update(
        applique_le=timezone.now(), applique_par=user)


def q_lignes_comptees(prefixe):
    """``ComptageLigne.q_comptee`` pour le Stock, qui n'importe pas le modèle."""
    return ComptageLigne.q_comptee(prefixe)


def _exiger_raisons(lignes):
    for ligne in lignes:
        nom = ligne.designation or f'ligne {ligne.pk}'
        if ligne.quantite_comptee is None:
            raise ValidationError({'lignes': f'« {nom} » (ligne {ligne.pk}) n’est pas comptée.'})
        if ligne.est_comptee and ligne.ecart and not _raison_valable(ligne.raison, ligne.ecart):
            raise ValidationError(
                {'lignes': f'Donnez la raison de l’écart de « {nom} » (ligne {ligne.pk}).'})


@transaction.atomic
def appliquer_lignes(session, ids, user):
    """Corrige une partie du comptage sans fermer la feuille ; une ligne déjà
    appliquée est ignorée."""
    session = SessionComptage.objects.select_for_update().get(pk=session.pk)
    exiger_feuille_ouverte(session)
    lignes = list(session.lignes.select_for_update().filter(pk__in=ids))
    inconnues = sorted(set(ids) - {li.pk for li in lignes})
    if inconnues:
        raise ValidationError({'lignes': f'Ligne inconnue sur ce comptage : {inconnues[0]}.'})
    restantes = [li for li in lignes if li.applique_le is None]
    _exiger_raisons(restantes)
    _corriger_le_stock(session, restantes, user)


@transaction.atomic
def terminer(session, user):
    """Clôt la feuille et corrige les écarts pas encore appliqués. Le statut est
    relu sous verrou (AUD320) : un second appel ne poste rien."""
    session = SessionComptage.objects.select_for_update().get(pk=session.pk)
    if session.statut == SessionComptage.Statut.TERMINE:
        return
    session.statut = SessionComptage.Statut.TERMINE
    session.termine_le = timezone.now()
    session.save(update_fields=['statut', 'termine_le', 'date_modification'])
    session.lignes.filter(ComptageLigne.q_comptee()).update(compte=True)  # close, la feuille se relit telle quelle
    _corriger_le_stock(session, list(session.lignes.select_for_update().filter(applique_le__isnull=True)), user)


def _exiger_pas_deja_en_cours(company, lieu, allee):
    """409 qui nomme la feuille déjà en cours au même lieu et à la même allée."""
    feuilles = SessionComptage.objects.filter(
        company=company, emplacement=lieu, statut=SessionComptage.Statut.EN_COURS, allee__iexact=allee)
    feuille = feuilles.select_related('created_by').order_by('id').first()
    if feuille is None:
        return
    premiere = feuille.lignes.filter(compte_par__isnull=False).select_related(
        'compte_par').order_by('compte_le').first()
    par = _auteur(feuille, premiere and premiere.compte_par)
    total = feuille.lignes.count()
    comptes = feuille.lignes.filter(ComptageLigne.q_comptee()).count()
    conflit = ConflitEtat()
    conflit.detail = {
        'detail': (f'La feuille {feuille.reference} est déjà en cours ici : commencée par '
                   f'{par or "un membre de l’équipe"}, {comptes} sur {total}. Reprenez-la.'),
        'id': feuille.pk, 'reference': feuille.reference, 'par': par,
        'comptes': comptes, 'total': total,
    }
    raise conflit


def _auteur(session, premier_compteur):
    """Qui a ouvert la feuille ; à défaut, qui a compté la première ligne."""
    return nom_personne(session.created_by or premier_compteur)


def _rangs_des_casiers(company, lieu, allee):
    """``{produit_id: rang de parcours}`` dans les casiers du lieu, en une requête."""
    casiers = BinAffectation.objects.filter(
        company=company, bin__company=company, bin__emplacement=lieu, bin__archived=False)
    if allee:
        casiers = casiers.filter(bin__allee__iexact=allee)
    rangs = {}
    for produit_id in casiers.order_by('bin__ordre', 'bin__code', 'pk').values_list(
            'produit_id', flat=True):
        rangs.setdefault(produit_id, len(rangs))
    return rangs


def _cle_du_nom(nom):
    """Ordre alphabétique français : les accents ne déclassent pas un nom."""
    plat = unicodedata.normalize('NFKD', nom or '')
    return ''.join(c for c in plat if not unicodedata.combining(c)).casefold()


def _poser_les_lignes(session, lieu, allee):
    """Une ligne par article à compter : ordre des casiers, puis nom."""
    articles = articles_a_compter(session.company, lieu)
    rangs = _rangs_des_casiers(session.company, lieu, allee)
    if allee:
        articles = {pk: v for pk, v in articles.items() if pk in rangs}
    ordre = sorted(articles, key=lambda pk: (
        rangs.get(pk, len(rangs)), _cle_du_nom(articles[pk][0]), pk))
    ComptageLigne.objects.bulk_create([ComptageLigne(
        session=session, produit_id=pk, designation=articles[pk][0],
        quantite_theorique=articles[pk][1]) for pk in ordre])


@transaction.atomic
def ouvrir_feuille(company, user, champs, allee):
    """Crée la feuille d'un lieu, pose ses lignes et la démarre."""
    lieu = verrouiller_lieu(company, champs['emplacement'].pk)
    if lieu.archived:
        raise ValidationError({'emplacement': 'Ce lieu est archivé.'})
    _exiger_pas_deja_en_cours(company, lieu, allee)
    champs = {**champs, 'company': company, 'created_by': user,
              'statut': SessionComptage.Statut.EN_COURS, 'allee': allee}
    if allee and not champs.get('intitule'):
        champs['intitule'] = f'Allée {allee}'
    session = create_with_reference(
        SessionComptage, 'CYC', company,
        lambda reference: SessionComptage.objects.create(reference=reference, **champs))
    _poser_les_lignes(session, lieu, allee)
    return session


def equipe_de_la_societe(company, pk):
    """L'équipe ``pk`` de la société, ou None."""
    return Equipe.objects.filter(company=company, pk=pk).first()


def comptages_par_lieu(company):
    """``{emplacement_id: {'dernier': …, 'en_cours': …}}``, en deux requêtes."""
    compte = ComptageLigne.q_comptee('lignes__')
    sessions = SessionComptage.objects.filter(
        company=company, emplacement__isnull=False,
    ).select_related('created_by').exclude(statut=SessionComptage.Statut.PLANIFIE).annotate(
        total=Count('lignes'), comptes=Count('lignes', filter=compte),
        ecarts=Count('lignes', filter=compte & Q(lignes__quantite_comptee__isnull=False) & ~Q(
            lignes__quantite_comptee=F('lignes__quantite_theorique'))),
    ).order_by(F('termine_le').desc(nulls_last=True), '-id')
    lieux = {}
    for session in sessions:
        clos = session.statut == SessionComptage.Statut.TERMINE
        cases = lieux.setdefault(session.emplacement_id, {'dernier': None, 'en_cours': None})
        cle = 'dernier' if clos else 'en_cours'
        cases[cle] = cases[cle] or session
    _nommer_les_auteurs(lieux.values())
    return lieux


def _nommer_les_auteurs(cases):
    """Pose ``par`` sur les feuilles retenues, en une requête : celui qui a
    compté en dernier une feuille close ; celui qui a ouvert la feuille en cours."""
    retenues = [s for c in cases for s in c.values() if s]
    premiers, derniers = {}, {}
    for ligne in ComptageLigne.objects.filter(
            session__in=retenues, compte_par__isnull=False,
    ).select_related('compte_par').order_by('compte_le'):
        premiers.setdefault(ligne.session_id, ligne.compte_par)
        derniers[ligne.session_id] = ligne.compte_par
    for case in cases:
        if case['dernier']:
            case['dernier'].par = nom_personne(derniers.get(case['dernier'].pk))
        if case['en_cours']:
            case['en_cours'].par = _auteur(case['en_cours'], premiers.get(case['en_cours'].pk))
