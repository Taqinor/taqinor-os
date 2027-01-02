"""NT-11 — ce qu'une ligne de la cloche dit : le DOSSIER, puis qui a fait quoi.

Deux champs courts accompagnent le titre et le texte d'une notification :
``objet`` (« Karim Bennani, Casablanca ») et ``phrase`` (« Yassine vous confie
ce prospect. »). Le titre et le texte restent ceux de l'e-mail.
"""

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


def push_discret(event_type, title, body):
    """NT-15 — (titre, texte) du push. Un écran verrouillé se lit par-dessus
    l'épaule : ni nom de client, ni montant, le type d'événement suffit."""
    if event_type in PUSH_EN_CLAIR:
        return str(title), str(body or '')
    return str(EventType(event_type).label), PUSH_TEXTE


def cle_d_approbation(action):
    """« automation:3 » : la demande que le push propose de décider."""
    return '{source}:{id}'.format(**action) if action else ''


def champs_de_ligne(objet, phrase, auteur_id, dossier='', link=''):
    """Les colonnes à écrire, bornées à leur taille ; le dossier (NT-22) se
    lit dans le lien quand l'émetteur ne le nomme pas."""
    return {'dossier': str(dossier or dossier_du_lien(link))[:80],
            'objet': str(objet or '')[:OBJET_MAX],
            'phrase': str(phrase or '')[:PHRASE_MAX],
            'auteur_id': auteur_id}
