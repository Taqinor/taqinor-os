"""ACHT1003 — « Le fil du chantier » : une lecture datée, du plus récent au
plus ancien, qui fusionne le journal d'activité, les photos, les BCF commandés
et les paiements encaissés (contrat ``contract_samples/chantier_fil.json``).

Lecture seule. Droits : un ``paiement`` n'existe que pour qui voit les ventes
(omis, jamais masqué) ; aucun ``message_client`` ni ``visite`` n'est servi tant
qu'aucune source vérifiée n'existe. Aucun prix d'achat, aucune position GPS.
Nombre de requêtes constant quel que soit le nombre d'entrées."""
from datetime import datetime, time, timedelta
from decimal import Decimal

from django.utils import timezone

from apps.achats.selectors import bcf_du_chantier
from apps.ventes.selectors import factures_de_la_vente, paiements_des_factures

from .carte_chantier import comptes_materiel, prestations_parmi
from .nom_client import nom_personne as _nom_personne
from .photos_client import nombre_de_photos
from .pieces_retirees import sans_pieces_retirees
from .prochaine_action import voit_montants_vente
from .selectors import chantier_photos

TAILLE_PAGE = 20
MAX_VIGNETTES = 4  # ACHT1413 : au plus quatre vignettes par entrée photo


def nom_personne(user):
    """ACHT1430 — prénom et nom, à défaut un libellé neutre ; jamais
    l'identifiant ni le courriel. Règle unique : ``nom_client.nom_personne``
    (module léger, lisible par le journal d'activité sans cycle d'import)."""
    return _nom_personne(user)


_nom = nom_personne


def _moment(valeur):
    """Date ou datetime → datetime avec fuseau (une date = minuit local)."""
    if isinstance(valeur, str):
        valeur = datetime.fromisoformat(valeur)
    if not isinstance(valeur, datetime):
        valeur = datetime.combine(valeur, time(0))
    return valeur if timezone.is_aware(valeur) else timezone.make_aware(valeur)


def _entree(id_, genre, moment, titre, detail=None, auteur=None, lien=None,
            vignettes=None):
    return {'id': id_, 'genre': genre, 'date_heure': _moment(moment),
            'titre': titre, 'detail': detail or None, 'auteur': auteur,
            'lien': lien, 'vignettes': vignettes}


def _auteur_hors_corps(corps, user):
    """Rejeu 2 R1 — le corps d'une création écrit déjà « … par <auteur> »
    (``activity``, ``nom_personne_trace``) : l'auteur n'est pas redit à côté
    (ni « par demo_admin · par un membre de l'équipe »)."""
    return None if ' par ' in f' {corps or ""}' else _nom(user)


def _produit_solde(ligne):
    """L'id du produit d'une ligne « <produit_id>:<quantité soldée> »."""
    produit_id = (ligne.new_value or '').partition(':')[0]
    return int(produit_id) if produit_id.isdigit() else None


def _sorties_du_materiel(installation, lignes):
    """``lignes`` sans les prestations (transport, installation…) : elles ne
    sortent pas du stock et l'écran Matériel ne les compte pas."""
    prestations = prestations_parmi(
        installation, {_produit_solde(a) for a in lignes} - {None})
    return [a for a in lignes if _produit_solde(a) not in prestations]


def _sorties_par_la_vente(lignes):
    """ACHT1505 — le journal garde une ligne par article (« Réservation
    INST-STD soldée par DEV-… (1 déjà sorti(s) par la vente). ») ; le fil en
    sert UNE par jour et par cause (vente, sens), en mots de tous les jours.
    ``lignes`` du plus récent au plus ancien : la tête date l'entrée.
    ACHT1982 — ``n`` compte des ARTICLES, comme l'écran Matériel."""
    groupes = {}
    for a in lignes:
        rendu = (a.new_value or '').partition(':')[2].startswith('-')
        cle = (timezone.localdate(a.created_at), a.old_value or '', rendu)
        groupes.setdefault(cle, []).append(a)
    for (_, vente, rendu), lot in groupes.items():
        n = len({_produit_solde(a) for a in lot})
        pluriel = 's' if n > 1 else ''
        par = f' par la vente {vente}' if vente else ' par la vente'
        if rendu:
            titre = f'Matériel rendu au stock : {n} ligne{pluriel}'
            detail = f'Sortie faite{par} annulée : ces articles sont de nouveau réservés au chantier'
        else:
            titre = f'Matériel sorti du stock : {n} ligne{pluriel}'
            reste = any(', reste ' in (a.body or '') for a in lot)
            detail = f'Sortie faite{par} : ' + (
                'le reste est encore réservé' if reste
                else "rien d'autre à sortir du stock pour ces articles")
        auteurs = {a.user_id for a in lot}
        yield _entree(f'sortie-{lot[0].id}', 'materiel', lot[0].created_at, titre, detail,
                      _nom(lot[0].user) if len(auteurs) == 1 else None)


def _passages_a_planifie(activites):
    """``({id du changement de statut: précision}, {ids des notes fondues})`` —
    avant le 24/12/2026, ce passage écrivait deux lignes au journal (le changement, puis
    « Chantier passé à Planifié, <date> ») : le fil n'en sert qu'UNE, le
    changement, avec la date en détail. Même auteur, même geste (moins d'une
    minute) ; une note seule reste servie. Rien n'est réécrit au journal."""
    from .activity import PASSAGE_A_PLANIFIE
    from .models import Installation
    planifie = str(Installation.Statut.PLANIFIE.label)
    changements = [a for a in activites if a.field == 'statut' and a.new_value == planifie]
    precisions, fondues = {}, set()
    for note in activites:
        if note.kind != 'note' or not (note.body or '').startswith(PASSAGE_A_PLANIFIE):
            continue
        for a in changements:
            if (a.id not in precisions and a.user_id == note.user_id
                    and abs(note.created_at - a.created_at) < timedelta(minutes=1)):
                suite = note.body.removeprefix(PASSAGE_A_PLANIFIE)
                precisions[a.id] = suite[:1].upper() + suite[1:]
                fondues.add(note.id)
                break
    return precisions, fondues


#: Ce que le passage à « Planifié » écrivait sans date (l'ancien mot, puis le nouveau).
_DATE_A_FIXER = ('date de pose à fixer', 'date à fixer')


def _precision_perimee(installation, activites, precisions):
    """``{ids}`` des passages à « Planifié » notés « Date à fixer » alors que la
    pose A une date aujourd'hui : le fil tait cette précision, elle contredirait
    la fiche au-dessus. Le journal n'est pas réécrit. Sans une telle ligne, rien
    n'est lu."""
    dites = {a.id for a in activites if a.field == 'statut'
             and (precisions.get(a.id) or a.body or '').casefold() in _DATE_A_FIXER}
    if not dites:
        return dites
    from .date_de_pose import date_de_pose
    return dites if date_de_pose(installation) else set()


def _journal(installation, user=None):
    from .activity import corps_lu
    from .services import _MARQUEUR_SOLDE_VENTE
    from core.texte_libre import sans_montant

    def lu(texte):  # P45-01 : aucun montant écrit sans le droit
        return sans_montant(texte, user)
    activites = list(installation.activites.select_related('user').order_by('-created_at', '-id'))
    yield from _sorties_par_la_vente(_sorties_du_materiel(
        installation, [a for a in activites if a.field == _MARQUEUR_SOLDE_VENTE]))
    precisions, fondues = _passages_a_planifie(activites)
    tue = _precision_perimee(installation, activites, precisions)
    for a in activites:
        if a.field == _MARQUEUR_SOLDE_VENTE or a.id in fondues:
            continue
        if a.kind == 'note':
            yield _entree(f'note-{a.id}', 'note', a.created_at, lu(corps_lu(a, user)) or 'Note',
                          auteur=_nom(a.user))
        elif a.kind == 'creation':
            yield _entree(f'creation-{a.id}', 'creation', a.created_at,
                          'Chantier créé', lu(a.body), _auteur_hors_corps(a.body, a.user))
        else:
            titre = f"{a.field_label or a.field} : {lu(a.old_value) or '—'} → {lu(a.new_value) or '—'}"
            yield _entree(f'stat-{a.id}', 'statut', a.created_at, titre,
                          None if a.id in tue else precisions.get(a.id) or lu(a.body) or None,
                          auteur=_nom(a.user))


def _retraits(n, retirees):
    """Ce qui a quitté la fiche depuis l'ajout ; ``None`` si tout y est."""
    if not retirees:
        return None
    if retirees < n:
        return f"dont {retirees} retirée{'s' if retirees > 1 else ''} depuis"
    return 'retirées depuis' if n > 1 else 'retirée depuis'


def _photos(photos):
    """Une entrée par jour et par auteur : « 9 photos ajoutées » + au plus
    ``MAX_VIGNETTES`` vignettes (ACHT1413). L'URL est celle que sert
    ``records`` (``AttachmentSerializer``, même origine, lisible par tout rôle
    qui lit la fiche), jamais une adresse fabriquée ici ; le compte reste ``n``.
    Une photo retirée de la fiche reste comptée (elle a bien été ajoutée), sans
    vignette : le détail dit combien sont parties."""
    from apps.records.selectors import nom_lu
    from apps.records.serializers import AttachmentSerializer
    url_de = AttachmentSerializer().get_url
    groupes = {}
    for p in photos:  # le plus récent d'abord : la tête de groupe date l'entrée
        cle = (timezone.localdate(p.created_at), p.uploaded_by_id)
        groupes.setdefault(cle, []).append(p)
    for lot in groupes.values():
        n = len(lot)
        sur_la_fiche = [p for p in lot if not p.est_retiree]
        yield _entree(f'photo-{lot[0].id}', 'photo', lot[0].created_at,
                      f"{n} photo{'s' if n > 1 else ''} ajoutée{'s' if n > 1 else ''}",
                      _retraits(n, n - len(sur_la_fiche)),
                      auteur=_nom(lot[0].uploaded_by),
                      vignettes=[{'id': p.id, 'url': url_de(p),
                                  'nom': nom_lu(p)}
                                 for p in sur_la_fiche[:MAX_VIGNETTES]])


def _materiel(bons):
    """Un bon parti est daté de son envoi, un brouillon de sa création."""
    for b in bons:
        quand = (b['cree_le'] if b['statut'] == 'brouillon'
                 else b['date_envoi'] or b['date_commande'])
        if quand:
            n = b['nb_lignes']
            verbe = ('Commande en préparation (brouillon)' if b['statut'] == 'brouillon'
                     else 'Matériel commandé')
            yield _entree(f"mat-{b['id']}", 'materiel', quand,
                          f"{verbe} : {n} ligne{'s' if n > 1 else ''}",
                          ' · '.join(x for x in (b['reference'], b['fournisseur_nom']) if x))


def _en_dh(montant):
    """« 18 600 DH » (contrat ``chantier_fil.json``) : espace des milliers,
    centimes après une virgule seulement s'il y en a."""
    texte = '{:,.2f}'.format(Decimal(montant)).replace(',', ' ').replace('.', ',')
    return f"{texte.removesuffix(',00')} DH"


def _paiements(installation):
    factures = {f.id: f.reference for f in factures_de_la_vente(installation.devis, emises=True)}
    for p in paiements_des_factures(factures):
        ref = factures.get(p['facture_id'])
        yield _entree(f"pay-{p['id']}", 'paiement', p['date_paiement'],
                      f"Paiement reçu : {_en_dh(p['montant'])}",
                      ' · '.join(x for x in (p['mode_libelle'], ref) if x), lien=ref)


def _compteur_materiel(installation):
    """La pastille « matériel » = LA source de l'écran Matériel et de la carte
    (``carte_chantier.comptes_materiel``), jamais les lignes de bon."""
    compte = comptes_materiel([installation])[installation.pk]
    if not compte:
        return None
    return {'recu': compte['prets'], 'total': compte['total']}


def _nombre_documents(installation):
    """Pièces jointes non-image du chantier (les images sont les photos), plus
    les documents que l'onglet liste (devis accepté, reçu de l'acompte,
    comptes rendus partagés)."""
    from django.contrib.contenttypes.models import ContentType

    from apps.records.models import Attachment
    from .documents_vente import nombre_de_documents
    pieces = (sans_pieces_retirees(Attachment.objects)
              .filter(company_id=installation.company_id, object_id=installation.id,
                      content_type=ContentType.objects.get_for_model(installation))
              .exclude(mime__startswith='image/').count())
    return pieces + nombre_de_documents(installation)


def fil_du_chantier(installation, user, page=1, taille=TAILLE_PAGE):
    photos = list(chantier_photos(installation.company, installation.id, avec_retirees=True)
                  .select_related('uploaded_by'))
    bons = bcf_du_chantier(installation, avec_jours=True)
    entrees = [*_journal(installation, user), *_photos(photos), *_materiel(bons)]
    if installation.devis_id and voit_montants_vente(user):
        entrees += _paiements(installation)
    entrees.sort(key=lambda e: e['date_heure'], reverse=True)
    page = max(1, int(page))
    debut = (page - 1) * taille
    servies = entrees[debut:debut + taille]
    for e in servies:
        e['date_heure'] = timezone.localtime(e['date_heure']).isoformat(timespec='seconds')
    return {
        'installation': installation.id,
        'compteurs': {'materiel': _compteur_materiel(installation),
                      'photos': (sum(not p.est_retiree for p in photos)
                                 + nombre_de_photos(installation)),
                      'documents': _nombre_documents(installation)},
        'entrees': servies,
        'suite': max(0, len(entrees) - debut - len(servies)),
        'page': page,
    }
