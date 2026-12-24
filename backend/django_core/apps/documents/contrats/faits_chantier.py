"""Dossier contractuel — ce qu'un acte relit du CHANTIER à chaque construction
(réserves ouvertes du procès-verbal de réception, phrase de pose de l'acte de
livraison) et ce que la version SANS MONTANT retire des champs LIBRES.

Sorti de ``contenu.py`` (fichier mur) : ``contenu`` appelle ces fonctions,
aucune n'y est redéfinie."""
import re

from . import types as T


#: La phrase de pose telle que LE SYSTÈME l'écrit, entière (``_livraison_
#: defaut``) : rien avant, rien après. Une phrase tapée qui commence pareil
#: et continue (« Pose le 24 décembre 2026, après accord du syndic ») n'en
#: est pas une.
#: Sans date de pose connue : ``[pose commencée ou faite]`` → la phrase. Une
#: pose déjà commencée n'est jamais « à convenir » (P45-04).
POSE_SANS_DATE = {
    'fr': {False: 'Date de pose à convenir', True: 'Pose commencée'},
    'ar': {False: 'تاريخ التركيب يُحدَّد باتفاق لاحق', True: 'بدأ التركيب'}}

POSE_DATEE = re.compile(
    r'(?:Pose|Pose commencée) le \d{1,2}(?:er)? [^\W\d_]+ \d{4}'
    r'|Date de pose à convenir|Pose commencée'
    r'|(?:بدأ التركيب|التركيب) يوم \d{1,2} \S+ \d{4}'
    r'|تاريخ التركيب يُحدَّد باتفاق لاحق|بدأ التركيب')


def date_de_pose_relue(contenu, lecture, langue):
    """Acte de LIVRAISON, contenu vivant : une phrase de pose DATÉE gardée par
    une personnalisation de la section (« Pose le X ») est relue à chaque
    construction — une replanification ne laisse pas l'ancienne date. Seule
    la phrase générée par le système, entière, est réécrite (``POSE_DATEE``) ;
    toute phrase tapée à la main reste telle quelle."""
    bloc = contenu.get('livraison') if contenu.get('type') == T.LIVRAISON else None
    if bloc and POSE_DATEE.fullmatch(str(bloc.get('suite') or '').strip()):
        from .contenu import _livraison_defaut
        bloc['suite'] = _livraison_defaut(lecture, langue)['suite']


def lignes_ecrites(lignes, du_chantier):
    """Les lignes ÉCRITES À LA MAIN d'une liste de réserves : la liste moins,
    pour CHAQUE réserve ouverte du chantier, AU PLUS UNE ligne strictement
    égale à la sienne (elle s'imprime de toute façon, relue). Aucune règle de
    forme ni de ressemblance : une ligne qui n'est pas, mot pour mot, celle
    d'une réserve ouverte reste — rien n'est jamais retiré d'un PV."""
    reste = list(du_chantier)
    ecrites = []
    for ligne in lignes or []:
        if ligne in reste:
            reste.remove(ligne)
        else:
            ecrites.append(ligne)
    return ecrites


def reserves_du_chantier(contenu, lecture):
    """PV de RÉCEPTION, contenu vivant : les réserves OUVERTES du chantier
    (celles de l'écran Réception) sont imprimées par l'acte, relues à chaque
    construction (``reserves_chantier``, lecture seule pour l'éditeur) ; ce
    que quelqu'un a écrit à la main (``reserves_ecrites``) s'y AJOUTE, tel
    quel. L'enregistrement (``personnaliser``) ne garde que l'écrit : une
    réserve corrigée ou levée ensuite ne laisse pas d'ancienne ligne. Un acte
    émis garde son contenu figé (``contenu_de``)."""
    if contenu.get('type') != T.RECEPTION:
        return
    ouvertes, datees = lecture.reserves_ouvertes()  # jamais une lecture directe
    ecrites = lignes_ecrites(contenu.get('reserves'), ouvertes)
    contenu['reserves_chantier'] = ouvertes
    contenu['reserves_ecrites'] = ecrites
    contenu['reserves'] = ouvertes + ecrites
    if ouvertes:
        contenu['reception']['avec_reserves'] = True
        contenu['reception']['reserves_datees'] = datees


#: Un montant écrit (« 12 500,00 DH », « 12 500,00 درهم », « 1 000 MAD ») ou
#: en lettres (« … dirhams ») : le paragraphe qui en porte un est retiré de la
#: version sans montant (texte personnalisé, conditions, réserves).
MONTANT_ECRIT = re.compile(
    r'\d[\d\s.,\u00a0\u202f]*(?:DH\b|MAD\b|Dhs\b|درهم|دراهم)'
    r'|dirhams?|centimes?|euros?|€|درهم|دراهم',
    re.IGNORECASE)

#: Ce qui remplace, dans la version sans montant, une phrase LIBRE qui porte
#: un montant : la phrase entière part (jamais le seul mot « dirhams », qui
#: laisserait le chiffre), la ligne reste.
MENTION_SANS_MONTANT = {
    'fr': 'Mention portant un montant : non reproduite dans cette version.',
    'ar': 'عبارة تتضمن مبلغاً: غير مدرجة في هذه النسخة.'}


def porte_un_montant(texte):
    """LA règle de détection d'un montant écrit dans un texte libre (chiffres
    suivis d'une devise, ou le mot « dirhams », « centimes », « euros »…).
    Fonction PUBLIQUE et unique : la version sans montant des actes ET le
    masquage du texte libre des réserves pour les profils sans le droit de
    voir les montants l'appellent (ou ``texte_sans_montant``) — jamais une
    copie du motif. Module pur : importable par ``apps.installations``."""
    return isinstance(texte, str) and bool(MONTANT_ECRIT.search(texte))


def texte_sans_montant(texte, langue='fr', mention=None):
    """``texte`` libre, ligne par ligne : toute ligne qui porte un montant
    écrit (``porte_un_montant``) est remplacée EN ENTIER par la mention
    neutre — jamais le seul mot « dirhams », qui laisserait le chiffre.
    ``mention`` : celle d'un autre lecteur que l'acte (réserves du chantier),
    même détection."""
    if not porte_un_montant(texte):
        return texte
    mention = mention or MENTION_SANS_MONTANT.get(langue) or MENTION_SANS_MONTANT['fr']
    return '\n'.join(mention if porte_un_montant(ligne) else ligne
                     for ligne in texte.split('\n'))


def champs_libres_sans_montant(sortie):
    """Tous les champs LIBRES d'un acte (réserves, conditions, suite de la
    livraison, constats, délai de levée) passés par ``texte_sans_montant``."""
    langue = sortie.get('langue', 'fr')
    for cle in ('reserves', 'reserves_chantier', 'reserves_ecrites'):
        # Une réserve reste une réserve (la case « avec réserves » en dépend).
        if sortie.get(cle):
            sortie[cle] = [texte_sans_montant(r, langue) for r in sortie[cle]]
    if sortie.get('conditions_particulieres'):
        sortie['conditions_particulieres'] = texte_sans_montant(
            sortie['conditions_particulieres'], langue)
    for bloc, cles in (('livraison', ('suite', 'suite_detail')),
                       ('reception', ('delai_levee_reserves',))):
        for cle in cles:
            if (sortie.get(bloc) or {}).get(cle):
                sortie[bloc][cle] = texte_sans_montant(sortie[bloc][cle], langue)
    for constat in sortie.get('constats') or []:
        if isinstance(constat, dict) and constat.get('texte'):
            constat['texte'] = texte_sans_montant(constat['texte'], langue)
