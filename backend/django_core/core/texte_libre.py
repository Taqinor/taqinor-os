"""« Aucun montant visible sans le droit » — LA règle du texte libre, partagée
par le chantier, le SAV, les commentaires et la recherche (d'où sa place dans
``core``). Règle définitive du fondateur (24/12/2026) : « il faut juste
cacher les prix, rien d'autre ».

LECTURE : un compte INTERNE qui ne voit pas les montants de vente lit TOUS
les textes (consignes, horaires, notes, réserves) ; seule l'EXPRESSION du
montant écrit est remplacée par la mention, le reste de la phrase reste mot
pour mot. Le texte dont il est le DERNIER AUTEUR (trace du champ ; auteur
inconnu = pas lui) lui est servi en clair. Le texte enregistré n'est jamais
modifié : le Directeur et le Responsable le lisent entier.
ÉCRITURE : pour ce même compte, un champ dont la valeur EN BASE porte un
montant et dont il n'est pas l'auteur est IGNORÉ quoi qu'il envoie —
l'original reste, le reste de la requête est enregistré, la réponse porte
``champs_ignores`` et le journal en garde la trace ; jamais de 409 ; même
règle par la synchro hors ligne. Un champ sans montant s'écrit normalement.
DOCUMENT DU CLIENT : jamais la mention interne ; on y retire le seul groupe
du montant, jamais le défaut (``pour_document``, ``reserve_pour_document``).

La DÉTECTION n'est pas ici : ``core.montants_ecrits`` (module unique). Ce que
CE lecteur lit, garde à l'écriture ou cherche suit la détection large
(``…_pour_lecteur_sans_droit``, D-CHL5-92 : « Karim 12K » masqué) ; un
document garde la stricte (``portees``), sauf le PDF que ce lecteur ouvre
lui-même (``document_pour``).
CONTRE-ORDRE-PRET"""
import logging
from contextlib import contextmanager
from contextvars import ContextVar

from django.db.models import Q
from rest_framework.filters import SearchFilter

from .recherche_fts import _JETON, sans_accents

logger = logging.getLogger(__name__)

#: Ce qui remplace l'expression d'un montant, en lecture interne.
MENTION = '[montant réservé au bureau]'
#: Le motif d'un champ ignoré à l'écriture.
MOTIF_RESERVE = 'montant_reserve_au_bureau'
REFUS_REECRITURE = ("Ce texte porte un montant réservé au bureau : il n'a pas été modifié. "
                    "Le reste de votre saisie est enregistré.")


class TexteLu(str):
    """Un texte déjà JUGÉ pour ce lecteur (masqué, ou en clair parce qu'il en
    est l'auteur) : le passage de la vue ne le remasque pas."""


def lecteur(user=None):
    """Le compte qui lit : celui qu'on passe, à défaut celui de la requête
    en cours (posée par le journal d'activité) ; ``None`` hors requête."""
    if user is not None:
        return user
    from core import audit_registry
    return getattr(audit_registry.current_request(), 'user', None)


def voit_montants_vente(user):
    """``ventes_voir`` ET ``prix_vente_voir`` ; un compte hérité sans rôle fin
    garde l'accès historique (même repli que ``can_view_sale_prices``)."""
    if user is None or not getattr(user, 'is_authenticated', False):
        return False
    if getattr(user, 'is_superuser', False):
        return True
    if not getattr(user, 'role_id', None):
        return True
    codes = user.role.permissions or []
    return 'ventes_voir' in codes and 'prix_vente_voir' in codes


def masque(user=None):
    """Faut-il masquer pour ce lecteur ? Oui pour un compte INTERNE connecté
    qui ne voit pas les montants de vente. Rien n'est touché hors requête
    (tâche, commande), pour une lecture publique sans compte, ni pour le
    client connecté au portail."""
    user = lecteur(user)
    if user is None or not getattr(user, 'is_authenticated', False):
        return False
    interne = getattr(type(user), 'PORTEE_INTERNE', 'interne')
    return (getattr(user, 'portee', interne) == interne
            and not voit_montants_vente(user))


# ── Qui a écrit ce texte ────────────────────────────────────────────────────

_AUTEURS = {}


def declarer_auteur(modele, fonction):
    """Une app déclare, pour SON modèle (``'app.modele'``), qui est le dernier
    auteur d'un champ de texte : ``fonction(objet, champ) -> id du compte`` ou
    ``None`` (inconnu). À appeler dans ``apps.py::ready``."""
    _AUTEURS[modele.lower()] = fonction


def auteur(objet, champ):
    """L'id du DERNIER AUTEUR du champ ``champ`` de ``objet`` ; ``None`` quand
    aucune trace ne le dit (inconnu = pas lui)."""
    meta = getattr(objet, '_meta', None)
    fonction = _AUTEURS.get(getattr(meta, 'label_lower', None))
    if fonction is None:
        return None
    try:
        return fonction(objet, champ)
    except Exception:
        logger.exception('texte_libre : auteur illisible (%s.%s)', meta.label_lower, champ)
        return None


def est_auteur(objet, champ, user=None):
    user = lecteur(user)
    cle = getattr(user, 'pk', None)
    return cle is not None and objet is not None and auteur(objet, champ) == cle


def reserve(objet, champ, user=None):
    """PUBLIC — le champ ``champ`` de ``objet`` est-il RÉSERVÉ pour ``user`` ?
    Oui quand sa valeur en base porte un montant écrit, que ``user`` n'a pas
    le droit et qu'il n'en est pas le dernier auteur : il le lit sans le
    montant et ne peut pas l'écrire."""
    from . import montants_ecrits as M
    valeur = getattr(objet, champ, None)
    return (isinstance(valeur, str) and masque(user) and bool(M.portees_pour_lecteur_sans_droit(valeur))
            and not est_auteur(objet, champ, user))


def sans_montant(texte, user=None, objet=None, champ=None):
    """PUBLIC, LECTURE interne — ``texte`` tel que ``user`` (défaut : le
    lecteur de la requête) le lit : entier pour qui a le droit et pour son
    auteur (``objet`` et ``champ`` donnés) ; sinon le texte ENTIER où seule
    l'expression de chaque montant est remplacée par la mention."""
    if not texte or not isinstance(texte, str) or isinstance(texte, TexteLu) or not masque(user):
        return texte
    from . import montants_ecrits as M
    if not M.portees_pour_lecteur_sans_droit(texte):
        return texte
    if objet is not None and champ and est_auteur(objet, champ, user):
        return TexteLu(texte)
    return TexteLu(M.sans_montant_pour_lecteur_sans_droit(texte, MENTION))


def extrait(texte, taille):
    """Les ``taille`` premiers caractères d'un texte déjà relu par
    :func:`sans_montant` ; la mention n'est jamais coupée en son milieu."""
    debut = (texte or '').rfind(MENTION, 0, taille + len(MENTION))
    if 0 <= debut < taille:
        taille = max(taille, debut + len(MENTION))
    return TexteLu((texte or '')[:taille])


#: Le document en cours est-il rendu pour un compte qui ne voit pas les prix ?
_DOCUMENT_LARGE = ContextVar('texte_libre_document_large', default=False)


@contextmanager
def document_pour(demandeur):
    """PUBLIC — le temps de rendre un PDF que ``demandeur`` OUVRE lui-même.

    S'il ne lit pas les montants à l'écran (``masque``), les textes du PDF
    (``pour_document``, ``reserve_pour_document``) suivent la détection LARGE :
    ce que l'écran lui masque ne s'imprime pas. Pour tout autre demandeur, et
    sans demandeur (page publique, envoi au client), rien ne change : la
    stricte. Le demandeur se dit ici, jamais par le ``user`` des fonctions."""
    jeton = _DOCUMENT_LARGE.set(demandeur is not None and masque(demandeur))
    try:
        yield
    finally:
        _DOCUMENT_LARGE.reset(jeton)


def _retirer_montants(texte, retirer):
    """``retirer(texte)`` ; pour un demandeur sans le droit, chaque montant de
    la détection large est d'abord écrit « 1 DH », que ``retirer`` enlève
    (répété : il s'arrête à vingt montants)."""
    if not _DOCUMENT_LARGE.get():
        return retirer(texte)
    from . import montants_ecrits as M
    texte = retirer(M.sans_montant_pour_lecteur_sans_droit(texte, '1 DH'))
    for _ in range(50):
        if not M.portees(texte):
            break
        texte = retirer(texte)
    return texte


def pour_document(texte, user=None, langue='fr'):
    """``texte`` libre tel qu'il s'imprime sur un DOCUMENT REMIS AU CLIENT
    (PDF, page publique, portail) — QUEL QUE SOIT le profil qui l'imprime
    (``user`` n'y change rien) : jamais la mention interne, jamais un montant
    écrit par le bureau ; le défaut reste. Seul le groupe du montant part
    (``montants_ecrits.sans_proposition``). Un mot d'argent sans nombre ne
    retire rien. Ce qu'un compte sans le droit ouvre : ``document_pour``."""
    if not texte or not isinstance(texte, str):
        return texte
    from . import montants_ecrits as M
    # Une mention déjà posée (texte relu d'un écran) part comme un montant.
    texte = texte.replace(MENTION, '1 DH')
    return _retirer_montants(texte, lambda t: M.sans_proposition(t) if M.portees(t) else t)


def designation_pour_document(texte, nom_produit='', du_devis=False):
    """PUBLIC — la désignation d'un article sur un DOCUMENT REMIS AU CLIENT
    (compte rendu, bon de livraison, PV). SAISIE À LA MAIN, elle passe par
    ``pour_document`` (« Location nacelle 900 DH » → « Location nacelle »).
    Celle d'un PRODUIT du catalogue sort mot pour mot (« Coffret DH 63 » est
    un calibre) : ligne du devis liée à un produit (``du_devis``), ou texte
    égal au nom du produit lié (``nom_produit``, vide sans produit)."""
    nom = (nom_produit or '').strip()
    texte = (texte or '').strip() or nom
    # ``[:255]`` : le nom est recopié coupé à la taille du champ.
    if nom and (du_devis or texte in (nom, nom[:255].strip())):
        return texte
    return pour_document(texte)


def reserve_pour_document(texte, numero, user=None, langue='fr'):
    """PUBLIC — une RÉSERVE imprimée sur un document remis au client (PDF du
    compte rendu, PV, page publique), quel que soit le profil qui l'imprime :
    elle reste imprimée — défaut, date, responsable — sans le seul groupe du
    montant (``montants_ecrits.reserve_sans_montant``) ; ``numero`` est son
    rang, dit quand aucun mot du défaut ne reste."""
    if not texte or not isinstance(texte, str):
        return texte
    from . import montants_ecrits as M
    return _retirer_montants(texte, lambda t: M.reserve_sans_montant(t, numero, langue))


# ── Réponses bâties à la main (hors sérialiseur) ────────────────────────────

#: Jamais du texte libre : références, numéros, liens, adresses électroniques
#: — une chaîne sous ces clés n'est pas relue.
PAS_DU_TEXTE_LIBRE = ('url', 'reference', 'numero', 'email', 'telephone', 'code',
                      'token', 'jeton', 'lien', 'slug', 'uuid', 'client_op_id',
                      'signature_client', 'signature_data')


def _lecture(valeur, user, profondeur=0):
    """``valeur`` (réponse sérialisée) telle que ``user`` la lit : TOUTE chaîne,
    à toute profondeur, passe par ``sans_montant`` — sauf celle déjà jugée
    (``TexteLu``). Pas de liste de champs à tenir. Une chaîne sans montant
    écrit (consigne, horaire, référence, date, adresse) ressort identique."""
    if isinstance(valeur, str):
        try:
            return sans_montant(valeur, user)
        except Exception:
            # Le masque ne casse jamais une réponse, et ne sert jamais
            # l'original à sa place : champ rendu vide, panne tracée.
            logger.exception('texte_libre : masque en échec, champ rendu vide')
            return ''
    if profondeur > 12:
        return valeur
    if isinstance(valeur, dict):
        for cle in valeur:
            if not (isinstance(cle, str) and (cle in PAS_DU_TEXTE_LIBRE or cle.endswith('_url'))):
                valeur[cle] = _lecture(valeur[cle], user, profondeur + 1)
    elif isinstance(valeur, list):
        valeur[:] = [_lecture(v, user, profondeur + 1) for v in valeur]
    return valeur


def lecture(donnees, user=None):
    """PUBLIC — une réponse (objet, liste, imbriqués) telle que ``user``
    (défaut : le lecteur de la requête en cours) la lit. Pour une réponse
    bâtie hors d'une vue qui porte ``LectureSansMontantMixin`` (résultats de
    recherche, fiche lue par l'assistant). Modifie et rend ``donnees``."""
    return _lecture(donnees, lecteur(user)) if masque(user) else donnees


# ── Écriture ────────────────────────────────────────────────────────────────

def _requete_brute(request=None):
    if request is None:
        from core import audit_registry
        request = audit_registry.current_request()
    return getattr(request, '_request', request)


def noter_ignore(champ, objet=None, request=None, user=None):
    """Un champ réservé a été IGNORÉ à l'écriture : la réponse le dira
    (``champs_ignores``) et le journal en garde la trace."""
    brute = _requete_brute(request)
    if brute is not None:
        ignores = getattr(brute, 'champs_ignores', None)
        if ignores is None:
            ignores = brute.champs_ignores = []
        entree = {'champ': champ, 'motif': MOTIF_RESERVE}
        if entree not in ignores:
            ignores.append(entree)
    try:
        from core import audit_registry
        qui = {} if user is None else {'user': user}
        if objet is not None:
            audit_registry.record(
                'update', instance=objet,
                detail=f'Champ « {champ} » non modifié : il porte un montant réservé au bureau', **qui)
    except Exception:
        logger.exception('texte_libre : trace du champ ignoré impossible')


def ecrire(objet, champ, nouveau, user=None, request=None):
    """PUBLIC — LA règle d'écriture d'un texte libre hors sérialiseur (action
    de vue, synchro hors ligne). Rend ``True`` quand ``nouveau`` peut être
    écrit dans ``objet.champ`` ; ``False`` quand le champ est réservé pour
    ``user`` (``reserve``) : l'appelant n'écrit pas CE champ et enregistre le reste (ni
    refus ni erreur). L'ignoré est noté pour la réponse et le journal."""
    actuel = getattr(objet, champ, None)
    if nouveau == actuel:
        return True
    # La mention de masque n'est JAMAIS enregistrée : un écran qui renvoie le
    # texte tel qu'il l'a lu n'écrase pas l'original, quel que soit le profil.
    renvoye = isinstance(nouveau, str) and MENTION in nouveau and getattr(objet, 'pk', True) is not None
    if not (renvoye or reserve(objet, champ, user)):
        return True
    noter_ignore(champ, objet, request, lecteur(user))
    return False


def _blocs_a_montant(ancien, portees):
    """Les lignes d'``ancien`` qui portent un montant (deux lignes à cheval
    sur un même montant font un bloc) : ``[(lu masqué, original)]``."""
    blocs = []
    for debut, fin in portees:
        ligne = ancien.rfind('\n', 0, debut) + 1
        suite = ancien.find('\n', fin)
        suite = len(ancien) if suite < 0 else suite
        if blocs and ligne < blocs[-1][1]:
            blocs[-1][1] = suite
            blocs[-1][2].append((debut, fin))
        else:
            blocs.append([ligne, suite, [(debut, fin)]])
    sortie = []
    for ligne, suite, dedans in blocs:
        lu, curseur = '', ligne
        for debut, fin in dedans:
            lu += ancien[curseur:debut] + MENTION
            curseur = fin
        sortie.append(((lu + ancien[curseur:suite]).strip(), ancien[ligne:suite].strip()))
    return sortie


def completer(ancien, saisi):
    """PUBLIC — ce qu'un compte qui lit ``ancien`` sans ses montants vient de
    saisir S'AJOUTE : ``(texte à enregistrer, saisie perdue ?)``.

    Chaque ligne à montant renvoyée telle qu'il la lit reprend son original ;
    le reste de sa saisie s'écrit. Dès qu'une de ces lignes manque ou a été
    retouchée, ``ancien`` reste ENTIER et seules ses lignes nouvelles le
    suivent. La mention n'est jamais enregistrée. « Perdue » : il voulait
    effacer, rien n'a été écrit ; renvoyer le texte lu n'est pas une perte."""
    from . import montants_ecrits as M
    lu = M.sans_montant_pour_lecteur_sans_droit(ancien, MENTION)
    if saisi.strip() in (ancien.strip(), lu.strip()):
        return ancien, False
    sortie, curseur = [], 0
    for masque_lu, original in _blocs_a_montant(ancien, M.portees_pour_lecteur_sans_droit(ancien)):
        ici = saisi.find(masque_lu, curseur)
        if ici < 0:
            break
        sortie += [saisi[curseur:ici].replace(MENTION, '…'), original]
        curseur = ici + len(masque_lu)
    else:
        return ''.join(sortie) + saisi[curseur:].replace(MENTION, '…'), False
    connues = {ligne.strip() for ligne in (*lu.split('\n'), *ancien.split('\n'), '')}
    neuves = [ligne.rstrip().replace(MENTION, '…') for ligne in saisi.split('\n')
              if ligne.strip() not in connues]
    if not neuves:
        return ancien, True
    return '\n'.join([ancien.rstrip(), *neuves]), False


def garder(objet, champ, nouveau, user=None, request=None):
    """PUBLIC — ce qu'une ACTION qui réécrit un texte existant doit poser dans
    ``objet.champ`` : ``nouveau``, ou la valeur EN BASE quand le champ est
    ignoré (``ecrire``). Jamais écrasé, jamais vidé."""
    return nouveau if ecrire(objet, champ, nouveau, user, request) else getattr(objet, champ, None)


def ignores(request=None):
    """Les champs ignorés pendant cette requête : ``[{champ, motif}]``."""
    return list(getattr(_requete_brute(request), 'champs_ignores', None) or [])


def refuser_reecriture(corps, user=None):
    """Sans effet depuis le 24/12/2026 : un champ réservé n'est plus REFUSÉ
    (409) mais ignoré (``ecrire``, ``SansMontantMixin``). Gardé pour les
    appelants existants."""
    return None


def refuser_ecriture(original, nouveau, user=None):
    """Sans effet depuis le 24/12/2026 (voir ``ecrire``)."""
    return None


def sans_reecriture(corps, user=None):
    """Synchro hors ligne — sans effet sur le corps depuis le 24/12/2026 : la
    décision se prend champ par champ sur la valeur EN BASE (``ecrire``),
    jamais sur le contenu reçu. Rend ``(corps, [])``."""
    return corps, []


class SansMontantMixin:
    """Sérialiseur DRF — LE point de passage d'un modèle à textes libres.
    En lecture, toute chaîne de la réponse (imbriquée comprise) est servie
    sans montant écrit ; le champ dont le lecteur est l'auteur, en clair. En
    écriture d'un objet existant, le champ RÉSERVÉ (``reserve``) est retiré
    de ce qui sera enregistré, noté pour la réponse et tracé — sauf ceux de
    ``champs_ajoutables`` : la saisie s'y ajoute (``completer``)."""

    #: Champs où un compte sans le droit AJOUTE au texte du bureau.
    champs_ajoutables = ()

    def _lecteur(self):
        requete = self.context.get('request')
        return getattr(requete, '_user', None) or lecteur(getattr(requete, 'user', None))

    def _source(self, nom):
        champ = self.fields.get(nom)
        source = getattr(champ, 'source', None) or nom
        return None if ('.' in source or source == '*') else source

    def _sans_champs_reserves(self, data, objet, user):
        """``data`` où chaque champ réservé envoyé reprend sa valeur EN BASE
        AVANT la validation : un champ obligatoire renvoyé vide ou masqué par
        l'écran (PUT comme PATCH) ne fait donc jamais échouer la requête."""
        repris, requete = [], self.context.get('request')
        self._completes = {}
        for nom in list(self.fields):
            source = self._source(nom)
            if (source in self.champs_ajoutables and isinstance(data.get(nom), str)
                    and not self.fields[nom].read_only and reserve(objet, source, user)):
                ancien = getattr(objet, source)
                texte, perdue = completer(ancien, data[nom])
                if not perdue:
                    data = data.copy()
                    data[nom] = texte
                    if texte == ancien:
                        repris.append(source)
                    else:
                        self._completes[source] = True
                    continue
            if (source and nom in data and not self.fields[nom].read_only
                    and not ecrire(objet, source, data[nom], user, requete)):
                if not repris:
                    data = data.copy()
                data[nom] = getattr(objet, source)
                repris.append(source)
        return data, repris

    def to_internal_value(self, data):
        objet, repris = getattr(self, 'instance', None), []
        existant = hasattr(objet, '_meta') and hasattr(data, 'copy') and hasattr(data, 'keys')
        user = self._lecteur() if existant else None
        if existant and masque(user):
            data, repris = self._sans_champs_reserves(data, objet, user)
        valeurs = super().to_internal_value(data)
        if isinstance(valeurs, dict):
            for source in repris:
                valeurs.pop(source, None)
        if hasattr(objet, '_meta') and isinstance(valeurs, dict):
            user = self._lecteur()
            if masque(user):
                for nom in list(self.fields):
                    source = self._source(nom)
                    if (source in valeurs and isinstance(valeurs[source], str)
                            and source not in self._completes
                            and not ecrire(objet, source, valeurs[source], user,
                                           self.context.get('request'))):
                        valeurs.pop(source)
        return valeurs

    def to_representation(self, instance):
        donnees = super().to_representation(instance)
        user = self._lecteur()
        if not masque(user):
            return donnees
        for nom, valeur in donnees.items():
            source = self._source(nom)
            if isinstance(valeur, str) and valeur and source:
                donnees[nom] = sans_montant(valeur, user, instance, source)
        return _lecture(donnees, user)


class LectureSansMontantMixin:
    """Vue DRF — LE point de passage des réponses : pour un profil interne
    sans le droit, toute chaîne d'une réponse JSON (sérialiseur ou objet bâti
    à la main) est servie sans montant écrit, et la réponse d'une écriture
    dit les champs ignorés
    (``champs_ignores``). Ne sont PAS relus : une réponse d'erreur (4xx,
    5xx), un fichier (PDF, photo), une requête dont le compte n'est pas
    résolu."""

    def finalize_response(self, request, response, *args, **kwargs):
        # N'AUTHENTIFIE JAMAIS : lire ``request.user`` ici déclencherait
        # l'authentification hors du circuit de DRF (un en-tête mal formé
        # rendrait 500 au lieu de 401). On ne lit que le compte DÉJÀ résolu.
        user = getattr(request, '_user', None)
        donnees = getattr(response, 'data', None)
        if (user is not None and getattr(response, 'status_code', 500) < 400
                and isinstance(donnees, (dict, list))):
            try:
                a_masquer = masque(user)
            except Exception:
                logger.exception('texte_libre : droit du lecteur illisible, réponse masquée')
                a_masquer = getattr(user, 'is_authenticated', False) is True
            if a_masquer:
                try:
                    _lecture(donnees, user)
                    notes = ignores(request)
                    if notes and isinstance(donnees, dict):
                        donnees.setdefault('champs_ignores', notes)
                except Exception:
                    # Jamais 500, jamais l'original : réponse vidée, panne tracée.
                    logger.exception('texte_libre : passage en échec, réponse vidée')
                    response.data = {} if isinstance(donnees, dict) else []
        return super().finalize_response(request, response, *args, **kwargs)


class EcritureSansMentionMixin(LectureSansMontantMixin):
    """Vue DRF — même passage. (Le refus 409 d'avant le 24/12/2026 n'existe
    plus : un champ réservé est ignoré à l'écriture, jamais refusé.)"""


# ── Recherche ───────────────────────────────────────────────────────────────
# Une ligne trouvée par la seule partie masquée d'un texte n'est pas rendue :
# la recherche dirait le montant.

#: Une valeur qui peut porter un montant : un chiffre, ou une somme en lettres.
_PEUT_PORTER_UN_MONTANT = r'[0-9]|dirham|euro|million|milliard|mille|dh|mad|درهم|دراهم'


def _trouve(textes, terme):
    """``terme`` se lit-il dans ``textes`` ? Tel quel, ou mot par mot en début
    de mot (recherche plein-texte), sans tenir compte des accents."""
    lu = sans_accents('\n'.join(textes)).casefold()
    cherche = sans_accents(terme).casefold()
    if cherche in lu:
        return True
    mots, lus = _JETON.findall(cherche), _JETON.findall(lu)
    return bool(mots) and all(any(x.startswith(m) for x in lus) for m in mots)


def _affiche(valeur):
    """La valeur telle qu'elle est lue, la place du montant laissée vide."""
    from . import montants_ecrits as M
    return M.sans_montant_pour_lecteur_sans_droit(valeur, ' ')


def lu_seulement_dans_un_montant(valeurs, terme):
    """``terme`` est dans les ``valeurs`` enregistrées mais plus dans ce que ce
    lecteur en lit."""
    return _trouve(valeurs, terme) and not _trouve([_affiche(v) for v in valeurs], terme)


def _textes_des_lignes(qs, champs):
    """``{pk: {champ: [valeurs]}}`` des lignes de ``qs`` dont un des ``champs``
    peut porter un montant (une requête)."""
    critere = Q()
    for champ in champs:
        critere |= Q(**{f'{champ}__iregex': _PEUT_PORTER_UN_MONTANT})
    candidats = qs.model._default_manager.filter(
        pk__in=qs.order_by().values('pk')).filter(critere).values_list('pk', flat=True)
    lignes = {}
    for pk, *valeurs in qs.model._default_manager.filter(
            pk__in=candidats).values_list('pk', *champs):
        textes = lignes.setdefault(pk, {champ: [] for champ in champs})
        for champ, valeur in zip(champs, valeurs):
            if isinstance(valeur, str) and valeur:
                textes[champ].append(valeur)
    return lignes


def sans_trouvailles_masquees(qs, termes, champs, user=None):
    """PUBLIC — ``qs``, déjà filtré par la recherche des ``termes`` dans les
    ``champs``, sans les lignes que ce lecteur n'a trouvées que par un montant
    masqué. Inchangé pour qui voit les montants."""
    user = lecteur(user)
    if not champs or not termes or not masque(user):
        return qs
    caches = {}
    for pk, textes in _textes_des_lignes(qs, champs).items():
        valeurs = [v for liste in textes.values() for v in liste]
        for terme in termes:
            if lu_seulement_dans_un_montant(valeurs, terme):
                caches.setdefault(pk, []).append(terme)
    if not caches:
        return qs
    # L'auteur d'un texte le lit en clair : ses lignes restent trouvables.
    for objet in qs.model._default_manager.filter(pk__in=list(caches)):
        ecrits = [getattr(objet, c) or '' for c in champs
                  if '__' not in c and est_auteur(objet, c, user)]
        if all(_trouve(ecrits, terme) for terme in caches[objet.pk]):
            del caches[objet.pk]
    return qs.exclude(pk__in=list(caches)) if caches else qs


class RechercheSansMontant(SearchFilter):
    """``?search=`` d'une liste, sans les lignes trouvées par un montant masqué."""

    def filter_queryset(self, request, queryset, view):
        return sans_trouvailles_masquees(
            super().filter_queryset(request, queryset, view),
            self.get_search_terms(request),
            [c.lstrip('^=@$') for c in self.get_search_fields(view, request) or ()],
            getattr(request, '_user', None))  # compte déjà résolu par DRF
