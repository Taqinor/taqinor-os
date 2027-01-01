"""NT-11 — ce qu'une ligne de la cloche dit : le DOSSIER, puis qui a fait quoi.

Deux champs courts accompagnent le titre et le texte d'une notification :
``objet`` (« Karim Bennani, Casablanca ») et ``phrase`` (« Yassine vous confie
ce prospect. »). Le titre et le texte restent ceux de l'e-mail.
"""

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


def champs_de_ligne(objet, phrase, auteur_id):
    """Les colonnes à écrire, bornées à leur taille."""
    return {'objet': str(objet or '')[:OBJET_MAX],
            'phrase': str(phrase or '')[:PHRASE_MAX],
            'auteur_id': auteur_id}
