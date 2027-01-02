"""NT-11 — ce qu'une ligne de la cloche dit : le DOSSIER, puis qui a fait quoi.

Deux champs courts accompagnent le titre et le texte d'une notification :
``objet`` (« Karim Bennani, Casablanca ») et ``phrase`` (« Yassine vous confie
ce prospect. »). Le titre et le texte restent ceux de l'e-mail.
"""

import re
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
_MONTANT = re.compile(r'(?<=\d)([ \u00a0\u202f])MAD\b')
_MONTANT_BRUT = re.compile(r'(?<![\w.,/-])(\d+\.\d{1,4})[ \u00a0\u202f]DH\b')
_POURCENT = re.compile(r'(?<=\d)\.(?=\d+[ \u00a0\u202f]?%)')
_SANS_VALEUR = re.compile(r'(?<=: )None\b')
_COMPTE = re.compile(r'(\d+)((?:[ \u00a0]+[^\s\d.,;:!?]+)+)')


def accorde(event_type, texte):
    """« 2 relance(s) » écrite par un module se LIT « 2 relances ». Le texte
    enregistré reste celui de son module : seuls la cloche, l'e-mail et le
    téléphone l'accordent."""
    if event_type in MOTS_D_UNE_PERSONNE:
        return texte
    return _hors_citation(lambda bout: _COMPTE.sub(
        lambda m: m[1] + m[2].replace('(s)', 's' if int(m[1]) > 1 else ''),
        bout), texte)


def _hors_citation(reecrire, texte):
    return ''.join(
        bout if bout.startswith('«') else reecrire(bout)
        for bout in re.split(r'(«[^»]*»)', str(texte or '')))


def au_format(event_type, *textes):
    """Les textes d'une ligne à l'écriture de la maison, quel que soit le
    module qui les envoie : « 04/01/2027 », « 1 250 DH »,
    jamais « None ». Ce qui est entre « » est une citation, laissée telle
    quelle."""
    if event_type in MOTS_D_UNE_PERSONNE:
        return textes

    def reecrire(texte):
        texte = _DATE_ISO.sub(r'\3/\2/\1', texte)
        texte = _MONTANT.sub(r'\1DH', texte)
        texte = _MONTANT_BRUT.sub(
            lambda m: formater_montant_court(Decimal(m[1])), texte)
        texte = _POURCENT.sub(',', texte)
        return _SANS_VALEUR.sub('à préciser', texte)

    return tuple(_hors_citation(reecrire, texte) for texte in textes)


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
PUSH_TEXTE = 'Ouvrez la notification pour voir le dossier.'


def push_discret(event_type, title, body, rappel=False):
    """NT-15 — (titre, texte) du push. Un écran verrouillé se lit par-dessus
    l'épaule : ni nom de client, ni montant, le type d'événement suffit.
    SEM-22 — deux jours après, « Nouveau lead assigné » n'est plus nouveau."""
    if event_type in PUSH_EN_CLAIR:
        return str(title), str(body or '')
    libelle = str(EventType(event_type).label)
    return f'Rappel : {libelle}' if rappel else libelle, PUSH_TEXTE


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
            'objet': str(objet or '')[:OBJET_MAX],
            'phrase': str(phrase or '')[:PHRASE_MAX],
            'auteur_id': auteur_id}
