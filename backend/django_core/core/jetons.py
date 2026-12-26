"""Un jeton de lien public n'apparaît jamais dans un journal : ses 4 premiers
caractères au plus (D10, relecture du lot 5 des chantiers).

Le jeton d'un lien client (proposition, paiement, suivi d'intervention…) EST la
clé du lien : qui le lit ouvre la page à la place du client. Le Journal
d'activité recopiait la valeur entière du champ (« Lien client token : — →
<jeton> »). Ici, LA règle unique, appelée à l'écriture des journaux et à leur
lecture (les lignes déjà écrites sont chaînées par hash : elles se masquent à
la lecture, jamais en base).

Module pur : aucune app, aucun import Django.

* ``valeur_de_journal(champ, valeur)`` — la valeur d'un champ dans un diff ;
  ``valeur_de_fil`` — la même dans un fil que des personnes écrivent ;
* ``masquer_jetons(texte)`` — un texte écrit par le SYSTÈME (détail, libellé) ;
* ``masquer_liens_publics(texte)`` — un texte qu'une PERSONNE a pu écrire (note,
  e-mail) : seuls NOS liens publics y sont coupés, jamais un lien de carte ou
  de document partagé qu'un collègue doit pouvoir rouvrir.
"""
import re

SUITE = '…'
MASQUE_COURT = '***'
_VISIBLES = 4

# ``lien_client_token``, ``share_token``, ``token``, ``jeton`` ; ni
# ``token_created_at`` ni ``tokens_utilises``.
_CHAMP = re.compile(r'(?:^|_)(?:token|jeton)$', re.I)
_SUITE_LONGUE = re.compile(r'[A-Za-z0-9_-]{20,}')
# Ce qu'un ``__str__`` de lien montre : « (AbCd1234…) ».
_DEBUT_DE_LIBELLE = re.compile(r'(?<![\w-])([\w-]{8})' + SUITE, re.ASCII)

# Segments d'adresse que suit un jeton (écrans publics et routes ``public``).
_LIEN_PUBLIC = re.compile(
    r'(/(?:proposition|proposition-pdf|proposition-toiture|questionnaire'
    r'|proposal|document|bcf|suivi|pay|payer|rdv|booking|acte|salle-vente'
    r'|apporteur-portail|depot-tiers|tiers|fournisseur/lien'
    r'|portail-fournisseur|public|depot|signature|signataire|partage'
    r'|equipement|ticket|intervention|intervention-rapport|photo-client'
    r'|pre-visite|rapports-partages|confirmer|desabonner|flux|hooks|sessions'
    r'|telecharger|telecharger-export)/(?!d/)'  # « /document/d/ » : Google
    r'|https?://[^/\s]+/e/'
    r'|[?&](?:token|jeton)=)([^\s"\'<>«»]+)', re.I)


def champ_de_jeton(nom):
    """Vrai si ``nom`` est celui d'un champ qui PORTE un jeton."""
    return bool(_CHAMP.search(str(nom or '')))


def debut_de_jeton(valeur):
    """Les 4 premiers caractères de ``valeur``, puis « … ». Vide reste vide ;
    une valeur déjà masquée est rendue telle quelle."""
    texte = '' if valeur is None else str(valeur)
    if (not texte or texte == MASQUE_COURT or texte.startswith('•')
            or (texte.endswith(SUITE) and len(texte) <= _VISIBLES + 1)):
        return texte
    if len(texte) <= 2 * _VISIBLES:
        return MASQUE_COURT
    return texte[:_VISIBLES] + SUITE


def _changements(texte):
    """Passages majuscule / minuscule / chiffre entre deux signes voisins."""
    genres = ['d' if c.isdigit() else 'M' if c.isupper() else 'm'
              if c.isalpha() else '-' for c in texte]
    return sum(1 for a, b in zip(genres, genres[1:])
               if a != b and '-' not in (a, b))


def _tire_au_sort(texte):
    """Une suite qui mêle partout majuscules et minuscules : un jeton. Un
    numéro de pièce, un nom composé, un UUID ou une empreinte n'en sont pas."""
    return (any(c.isupper() for c in texte) and any(c.islower() for c in texte)
            and _changements(texte) * (4 if len(texte) >= 32 else 3)
            >= len(texte))


def _couper(motif):
    return debut_de_jeton(motif.group(0))


def _couper_si_tire_au_sort(motif):
    suite = motif.group(0)
    return debut_de_jeton(suite) if _tire_au_sort(suite) else suite


def _couper_dans_un_lien(motif):
    """Derrière une adresse publique, toute suite longue sans espace est le
    jeton (UUID et hexadécimal compris), sauf un nom ou une référence."""
    def couper(m):
        suite = m.group(0)
        hexa = re.fullmatch(r'[0-9a-fA-F-]+', suite)
        return debut_de_jeton(suite) if hexa or _tire_au_sort(suite) else suite
    return motif.group(1) + _SUITE_LONGUE.sub(couper, motif.group(2))


def masquer_liens_publics(texte):
    """``texte`` où le jeton de chacun de NOS liens publics est coupé."""
    if not isinstance(texte, str) or not texte:
        return texte
    # Un texte déjà relu pour son lecteur (``texte_libre.TexteLu``) le reste :
    # sans ce type, l'auteur d'un montant ne relirait plus le sien.
    return type(texte)(_LIEN_PUBLIC.sub(_couper_dans_un_lien, texte))


def masquer_jetons(texte, connus=()):
    """``texte`` de journal où aucun jeton ne dépasse 4 caractères.

    ``connus`` : jetons que porte l'objet journalisé (``jetons_de``), coupés
    exactement, même quand le libellé n'en montre que le début."""
    if not isinstance(texte, str) or not texte:
        return texte
    for jeton in connus:
        for morceau in (jeton, jeton[:12], jeton[:8]):
            texte = texte.replace(morceau, jeton[:_VISIBLES] + (
                '' if morceau != jeton else SUITE))
    texte = masquer_liens_publics(texte)
    texte = _SUITE_LONGUE.sub(_couper_si_tire_au_sort, texte)
    return _DEBUT_DE_LIBELLE.sub(
        lambda m: _couper(m) if _changements(m.group(1)) >= 2
        else m.group(0), texte)


def jetons_de(instance):
    """Les jetons que porte ``instance`` (ses champs ``…token`` / ``…jeton``)."""
    meta = getattr(instance, '_meta', None)
    valeurs = (getattr(instance, f.attname, None)
               for f in getattr(meta, 'concrete_fields', ())
               if champ_de_jeton(f.name))
    return tuple(str(v) for v in valeurs if v and len(str(v)) > 2 * _VISIBLES)


def valeur_de_journal(champ, valeur):
    """La valeur d'un champ telle qu'un journal a le droit de la porter."""
    if champ_de_jeton(champ):
        return debut_de_jeton(valeur) if valeur is not None else None
    return masquer_jetons(valeur)


def valeur_de_fil(champ, valeur):
    """La même, pour un fil que des personnes écrivent (chatter, réglages) :
    hors champ de jeton, seuls NOS liens publics sont coupés."""
    if champ_de_jeton(champ):
        return debut_de_jeton(valeur) if valeur is not None else None
    return masquer_liens_publics(valeur)


def masquer_changements(changes):
    """Copie d'un diff ``[{field, old, new}, …]`` sans aucun jeton."""
    if not isinstance(changes, list):
        return changes
    return [
        {**c, **{cle: valeur_de_journal(c.get('field'), c[cle])
                 for cle in ('old', 'new') if cle in c}}
        if isinstance(c, dict) else c for c in changes]


class SansJetonMixin:
    """Sérialiseur DRF d'un fil ou d'un journal : aucun jeton en lecture."""

    champs_sans_jeton = ('old_value', 'new_value', 'body')

    def to_representation(self, instance):
        donnees = super().to_representation(instance)
        for nom in self.champs_sans_jeton:
            if isinstance(donnees.get(nom), str):
                donnees[nom] = valeur_de_fil(
                    donnees.get('field') if nom.endswith('_value') else '',
                    donnees[nom])
        return donnees
