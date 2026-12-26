"""Le comptage tournant par lieu (ASTK279, ASTK281) : qui compte où, la saisie
d'une ligne, et la correction du stock, une seule fois par ligne.

Le calcul de l'attendu et l'écriture du stock restent chez le Stock
(``apps.stock.services``)."""
from django.db import transaction
from django.db.models import Count, F, Q
from django.utils import timezone
from rest_framework.exceptions import PermissionDenied, ValidationError

from apps.stock.droits_magasin import gere_le_magasin
from apps.stock.lieux import camionnettes_des_equipes
from core.conflit_etat import ConflitEtat

from .models import ComptageLigne, Equipe, Intervention, SessionComptage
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


def exiger_sa_camionnette(user, emplacement_id):
    """Sans le droit sur le magasin, on ne touche qu'au comptage de SA camionnette."""
    if gere_le_magasin(user):
        return
    if emplacement_id not in camionnettes_du_compte(user):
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
    quantite = data.get('quantite_comptee', ligne.quantite_comptee)
    theorique = champs.get('quantite_theorique', ligne.quantite_theorique)
    ecart = None if quantite is None else quantite - theorique
    if data.get('raison') and not _raison_valable(data['raison'], ecart):
        raise ValidationError({'raison': 'Cette raison ne correspond pas à l’écart de la ligne.'})
    if 'raison' not in data and not _raison_valable(ligne.raison, ecart):
        champs['raison'] = ''
    serializer.instance = ligne
    serializer.save(**champs)


def _corriger_le_stock(session, lignes, user):
    """Corrige le stock des lignes à écart et les marque appliquées."""
    from apps.stock.services import appliquer_ecarts_comptage
    a_corriger = [li for li in lignes if li.produit_id is not None and li.ecart]
    appliquer_ecarts_comptage(
        company=session.company, lignes=a_corriger, user=user,
        reference=session.reference, emplacement=session.emplacement)
    ComptageLigne.objects.filter(pk__in=[li.pk for li in a_corriger]).update(
        applique_le=timezone.now(), applique_par=user)


def _exiger_raisons(lignes):
    for ligne in lignes:
        nom = ligne.designation or f'ligne {ligne.pk}'
        if ligne.quantite_comptee is None:
            raise ValidationError({'lignes': f'« {nom} » (ligne {ligne.pk}) n’est pas comptée.'})
        if ligne.ecart and not _raison_valable(ligne.raison, ligne.ecart):
            raise ValidationError(
                {'lignes': f'Donnez la raison de l’écart de « {nom} » (ligne {ligne.pk}).'})


@transaction.atomic
def appliquer_lignes(session, ids, user):
    """Corrige une partie du comptage sans fermer la feuille ; une ligne déjà
    appliquée est ignorée."""
    session = SessionComptage.objects.select_for_update().get(pk=session.pk)
    exiger_feuille_ouverte(session)
    lignes = list(session.lignes.filter(pk__in=ids))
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
    _corriger_le_stock(session, list(session.lignes.filter(applique_le__isnull=True)), user)


def equipe_de_la_societe(company, pk):
    """L'équipe ``pk`` de la société, ou None."""
    return Equipe.objects.filter(company=company, pk=pk).first()


def comptages_par_lieu(company):
    """``{emplacement_id: {'dernier': …, 'en_cours': …}}``, en deux requêtes."""
    compte = Q(lignes__quantite_comptee__isnull=False)
    sessions = SessionComptage.objects.filter(
        company=company, emplacement__isnull=False,
    ).exclude(statut=SessionComptage.Statut.PLANIFIE).annotate(
        total=Count('lignes'), comptes=Count('lignes', filter=compte),
        ecarts=Count('lignes', filter=compte & ~Q(
            lignes__quantite_comptee=F('lignes__quantite_theorique'))),
    ).order_by(F('termine_le').desc(nulls_last=True), '-id')
    lieux = {}
    for session in sessions:
        clos = session.statut == SessionComptage.Statut.TERMINE
        cases = lieux.setdefault(session.emplacement_id, {'dernier': None, 'en_cours': None})
        cle = 'dernier' if clos else 'en_cours'
        cases[cle] = cases[cle] or session
    auteurs = {}
    for ligne in ComptageLigne.objects.filter(
            session__in=[c['dernier'] for c in lieux.values() if c['dernier']],
            compte_par__isnull=False).select_related('compte_par').order_by('compte_le'):
        auteurs[ligne.session_id] = ligne.compte_par
    for cases in lieux.values():
        if cases['dernier']:
            cases['dernier'].par = nom_personne(auteurs.get(cases['dernier'].pk))
    return lieux
