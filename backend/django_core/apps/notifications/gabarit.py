"""NT-11 — ce qu'une ligne de la cloche dit : le DOSSIER, puis qui a fait quoi.

Deux champs courts accompagnent le titre et le texte d'une notification :
``objet`` (« Karim Bennani, Casablanca ») et ``phrase`` (« Yassine vous confie
ce prospect. »). Le titre et le texte restent ceux de l'e-mail.
"""

import re
from datetime import date
from decimal import Decimal

from core.formats_fr import formater_montant_court

from .traitees import dossier_du_lien
from .types_evenements import EventType

OBJET_MAX = 200
PHRASE_MAX = 255


def objet_de(fiche, defaut=''):
    """« Prénom Nom, Ville » d'une fiche (lead, client), ou ``defaut``."""
    nom = ' '.join(
        mot for mot in ((getattr(fiche, cle, '') or '').strip()
                        for cle in ('prenom', 'nom')) if mot)
    ville = (getattr(fiche, 'ville', '') or '').strip()
    return ', '.join(mot for mot in (nom or defaut, ville) if mot)


def prenom_de(compte):
    """Comment l'équipe appelle ``compte`` ; vide sans compte."""
    if compte is None:
        return ''
    return (getattr(compte, 'first_name', '') or '').strip() \
        or getattr(compte, 'username', '') or ''


def confie(quoi, auteur=None):
    """« Yassine vous confie ce prospect. », ou la tournure sans auteur."""
    nom = prenom_de(auteur)
    return f'{nom} vous confie {quoi}.' if nom \
        else f'On vous confie {quoi}.'


#: Ces textes sont les mots de quelqu'un : jamais retouchés.
MOTS_D_UNE_PERSONNE = frozenset({
    EventType.CHAT_MENTION, EventType.CHAT_MESSAGE,
    EventType.ANNONCE_PUBLISHED, EventType.ANNONCE_READ_REMINDER,
    EventType.DEVIS_REPLY,
    EventType.TACHES_PLAN_DU_JOUR, EventType.TACHES_BILAN_SOIR,
    EventType.TACHES_RELANCE, EventType.TACHES_RAPPEL,
})
_DATE_ISO = re.compile(r'(?<![\w/=-])(\d{4})-(\d{2})-(\d{2})(?![\w-])')
#: Ce qui précède un numéro, et ce qui précède une date même après lui
#: (« Lot reçu le 2026-01-05 »).
_AVANT_NUMERO = re.compile(
    r'\b(?:n°|no\.|num[ée]ros?|s[ée]ries?|s/n|sn|lots?|code|'
    r'r[ée]f(?:[ée]rences?)?)(?![^\W\d])[^\d.;,\n]{0,25}$', re.I)
_AVANT_DATE = re.compile(
    r'\b(?:le|du|au|dès|avant|depuis|après|date|échéance|prévue?s?)'
    r'\s*:?\s*$', re.I)
#: Laissé tel quel : une adresse, et ce que l'émetteur a marqué par
#: ``litteral``. Une citation (« », "") l'est aussi.
_DEBUT, _FIN = '\ue000', '\ue001'
_INTACT = re.compile(
    f'({_DEBUT}[^{_FIN}]*{_FIN}'
    r'|«(?:[^«»]|«[^«»]*»)*»|"[^"]*"'
    r'|\S*(?:://|[?&][\w.-]+=)\S*|\bwww\.\S+|(?<!\S)/\w\S*)')
_MONTANT = re.compile(r'(?<=\d)([ \u00a0\u202f])MAD\b')
_MONTANT_BRUT = re.compile(r'(?<![\w.,/-])(\d+\.\d{1,2}0{0,2})[ \u00a0\u202f]DH\b')
_POURCENT = re.compile(r'(?<=\d)\.(?=\d+[ \u00a0\u202f]?%)')
_SANS_VALEUR = re.compile(r'(?<=: )None\b')
_COMPTE = re.compile(r'(\d+)((?:[ \u00a0]+[^\s\d.,;:!?]+)+)')


def accorde(event_type, texte):
    """« 2 relance(s) » écrite par un module devient « 2 relances », à
    l'enregistrement (``au_format``) et à la lecture, pour les lignes qui
    existaient avant."""
    if event_type in MOTS_D_UNE_PERSONNE:
        return texte
    return _hors_citation(_accorder, texte)


def _accorder(texte):
    return _COMPTE.sub(
        lambda m: m[1] + m[2].replace('(s)', 's' if int(m[1]) > 1 else ''),
        texte)


def _hors_citation(reecrire, texte):
    bouts = _INTACT.split(str(texte or ''))
    return ''.join(
        bout if rang % 2 else reecrire(bout) for rang, bout in enumerate(bouts))


def litteral(valeur):
    """Pour un émetteur : un numéro de série, de lot, une référence ou les mots
    de quelqu'un, que rien ne retouchera. La marque ne s'affiche jamais :
    ``au_format`` l'ôte avant l'enregistrement."""
    return f'{_DEBUT}{_nu(valeur)}{_FIN}'


def _nu(texte):
    return str(texte or '').replace(_DEBUT, '').replace(_FIN, '')


def _date_dite(trouvee):
    """« 05/01/2026 » d'une vraie date ; un numéro reste un numéro."""
    avant = trouvee.string[:trouvee.start()]
    if _AVANT_NUMERO.search(avant) and not _AVANT_DATE.search(avant):
        return trouvee[0]
    try:
        return f'{date.fromisoformat(trouvee[0]):%d/%m/%Y}'
    except ValueError:
        return trouvee[0]


#: Au-delà, un texte n'est pas relu : un motif de 40 000 caractères retenait la
#: requête vingt secondes.
TEXTE_MAX = 2000


def au_format(event_type, *textes):
    """Les textes d'une ligne à l'écriture de la maison, quel que soit le
    module qui les envoie : « 04/01/2027 », « 1 250 DH »,
    jamais « None ». Citations, adresses et valeurs marquées ``litteral``
    restent telles quelles."""
    if event_type in MOTS_D_UNE_PERSONNE:
        return tuple(_nu(texte) for texte in textes)

    def reecrire(texte):
        texte = _accorder(texte)
        texte = _DATE_ISO.sub(_date_dite, texte)
        texte = _MONTANT.sub(r'\1DH', texte)
        texte = _MONTANT_BRUT.sub(
            lambda m: formater_montant_court(Decimal(m[1])), texte)
        texte = _POURCENT.sub(',', texte)
        return _SANS_VALEUR.sub('à préciser', texte)

    return tuple(_nu(_hors_citation(reecrire, str(texte or '')[:TEXTE_MAX]))
                 for texte in textes)


def jours(nombre):
    """« 1 jour », « 3 jours »."""
    return f"{nombre} jour{'s' if nombre > 1 else ''}"


def le_jour(date, aujourdhui):
    """« aujourd'hui », « demain » ou « dans 6 jours (06/01/2027) »."""
    proche = {0: "aujourd'hui", 1: 'demain'}.get((date - aujourdhui).days)
    return proche or f'dans {jours((date - aujourdhui).days)} ({date:%d/%m/%Y})'


def sous_le_seuil(besoins):
    """(objet, phrase) des articles sous leur seuil, valeurs dites."""
    def compte(ligne):
        return f"stock : {ligne['disponible']}, seuil : {ligne['seuil_alerte']}"

    premier, autres = besoins[0], besoins[1:]
    if not autres:
        return premier['nom'], f'{compte(premier).capitalize()}.'
    return (f'{len(besoins)} articles sous leur seuil',
            ' ; '.join(f"{ligne['nom']} ({compte(ligne)})"
                       for ligne in besoins[:3])
            + (f' ; et {len(besoins) - 3} autres' if len(besoins) > 3 else ''))


#: NT-15 — les seuls types dont le push garde son texte : leurs propres tâches
#: (un réglage de Tâches les couvre déjà), la sécurité du compte, et les
#: récapitulatifs, qui ne donnent que des nombres de dossiers.
PUSH_EN_CLAIR = frozenset({
    EventType.TACHES_PLAN_DU_JOUR, EventType.TACHES_BILAN_SOIR,
    EventType.TACHES_RELANCE, EventType.TACHES_RAPPEL,
    EventType.SECURITY_ALERT, EventType.SECURITY_CHANGE, EventType.DIGEST,
})
#: Au-delà, un téléphone coupe lui-même, au milieu d'un mot.
PUSH_TITRE_MAX, PUSH_TEXTE_MAX = 60, 180
#: Au-delà, une messagerie de bureau coupe l'objet ; un téléphone, vers 50.
OBJET_EMAIL_LARGE = 78
PUSH_TEXTE = 'Ouvrez la notification pour voir le dossier.'


def couper(texte, maximum):
    """``texte`` sur ``maximum`` signes au plus, coupé entre deux mots."""
    texte = str(texte or '').strip()
    if len(texte) <= maximum:
        return texte
    garde = texte[:maximum - 1]
    if not texte[maximum - 1].isspace() and len(garde.split()) > 1:
        garde = garde[:-len(garde.split()[-1])] if not garde[-1].isspace() else garde
    return garde.rstrip(' \n\u00a0,;:.·(-') + '…'


def pour_l_email(title, body):
    """``(objet, corps)`` : un objet d'une ligne, et le titre entier en tête
    du corps quand l'objet a dû le couper."""
    titre = ' '.join(str(title or '').split())
    objet = couper(titre, OBJET_EMAIL_LARGE)
    corps = body or titre
    return objet, corps if objet == titre or not body else f'{titre}\n\n{body}'


def push_discret(event_type, title, body, rappel=False):
    """NT-15 — (titre, texte) du push. Un écran verrouillé se lit par-dessus
    l'épaule : ni nom de client, ni montant, le type d'événement suffit.
    SEM-22 — deux jours après, « Nouveau lead assigné » n'est plus nouveau."""
    if event_type in PUSH_EN_CLAIR:
        return (couper(title, PUSH_TITRE_MAX), couper(body, PUSH_TEXTE_MAX))
    libelle = str(EventType(event_type).label)
    titre = f'Rappel : {libelle}' if rappel else libelle
    return couper(titre, PUSH_TITRE_MAX), PUSH_TEXTE


def cle_d_approbation(action):
    """« automation:3 » : la demande que le push propose de décider."""
    return '{source}:{id}'.format(**action) if action else ''


#: Sous une ligne, avant « Régler » : pourquoi on la reçoit.
RAISONS = {
    'assigne_a_vous': 'Confié à vous',
    'manager': 'Vous êtes responsable',
    'regle_de_routage': 'Règle de votre société',
    'vous_suivez': 'Vous suivez ce dossier',
}


def raison_de(event_type, reason):
    """La raison dite à la personne ; vide quand elle n'est pas connue."""
    if event_type == EventType.CHAT_MENTION:
        return 'Votre nom est cité'
    return RAISONS.get(reason, '')


def champs_de_ligne(objet, phrase, auteur_id, dossier='', link=''):
    """Les colonnes à écrire, bornées à leur taille ; le dossier (NT-22) se
    lit dans le lien quand l'émetteur ne le nomme pas."""
    return {'dossier': str(dossier or dossier_du_lien(link))[:80],
            'objet': _nu(objet)[:OBJET_MAX],
            'phrase': _nu(phrase)[:PHRASE_MAX],
            'auteur_id': auteur_id}
