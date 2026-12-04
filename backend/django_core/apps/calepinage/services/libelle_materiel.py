"""Le libellé « Marque Nom » d'un matériel (Lot 11) — sorti de ``chaines.py`` (fichier mur)."""
import re
import unicodedata


def _mots(texte):
    """Les mots d'un libellé, sans casse ni accent (« Électro » = « ELECTRO »)."""
    plat = unicodedata.normalize('NFKD', str(texte or '')).encode('ascii', 'ignore').decode()
    return re.findall(r'\w+', plat.casefold())


def _contient(mots, suite):
    """Vrai si la ``suite`` de mots paraît, mots ENTIERS et contigus, dans ``mots``."""
    n = len(suite)
    return n > 0 and any(mots[i:i + n] == suite for i in range(len(mots) - n + 1))


def libelle_marque_nom(produit):
    """Le libellé UNIQUE « Marque Nom » d'un matériel (Lot 11) : la marque n'est
    préfixée que si le nom du catalogue ne la porte pas déjà (« Huawei Huawei
    SUN2000 » devenait « Huawei SUN2000 »). Rejeu L11 C9 : le catalogue réel la
    porte AU MILIEU (« Onduleur réseau Huawei 15kW Triphasé »), en casse libre
    (« deye ») — elle compte où qu'elle soit, en mots entiers. Purement
    descriptif, jamais un prix."""
    marque = (getattr(produit, 'marque', '') or '').strip()
    nom = (getattr(produit, 'nom', '') or '').strip()
    if not marque or _contient(_mots(nom), _mots(marque)):
        return nom
    return ('%s %s' % (marque, nom)).strip()


def libelle_onduleur_imprime(reference):
    """« Onduleur <nom> » d'un plan ou d'un export (rejeu L11 C9). Le nom RANGÉ
    dans un résultat d'avant la correction peut répéter sa marque en tête
    (« Huawei Onduleur réseau Huawei 15kW ») : la tête répétée plus loin est
    ôtée ; un nom qui dit déjà « Onduleur » n'en reçoit pas un second."""
    texte = str(reference or '').strip()
    bruts = texte.split()
    for k in range(len(bruts) // 2, 0, -1):
        if _contient(_mots(' '.join(bruts[k:])), _mots(' '.join(bruts[:k]))):
            texte = ' '.join(bruts[k:])
            break
    return texte if _mots(texte)[:1] == ['onduleur'] else ('Onduleur %s' % texte).strip()
