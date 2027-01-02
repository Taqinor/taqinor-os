"""Les fichiers d'un ZIP importé, décompressés un par un à la demande : une petite
archive peut en contenir d'énormes, et ne doit jamais s'ouvrir en mémoire."""
import io
import zipfile

from apps.records.storage import _MAX_BYTES


#: Plafond du total décompressé d'un import.
_MAX_TOTAL = 500 * 1024 * 1024


class FichiersZip:
    """``nom in fichiers`` et ``fichiers.lire(nom)`` ; vide sans ZIP ou s'il est illisible."""

    def __init__(self, octets):
        self._zip, self._noms, self._lus = None, set(), 0
        if not octets:
            return
        try:
            self._zip = zipfile.ZipFile(io.BytesIO(octets))
            self._noms = {i.filename for i in self._zip.infolist() if not i.is_dir()}
        except (zipfile.BadZipFile, OSError):
            return

    def __contains__(self, nom):
        return nom in self._noms

    def lire(self, nom):
        """Octets de l'entrée ; ``ValueError`` si elle est trop lourde ou abîmée.
        La taille annoncée peut mentir : on ne lit jamais plus que la limite."""
        try:
            with self._zip.open(nom) as entree:
                octets = entree.read(_MAX_BYTES + 1)
        except (zipfile.BadZipFile, OSError, RuntimeError, NotImplementedError) as exc:
            raise ValueError(f'« {nom} » est illisible dans le ZIP.') from exc
        if len(octets) > _MAX_BYTES:
            raise ValueError(f'Fichier trop volumineux dans le ZIP : « {nom} » (max 10 Mo).')
        self._lus += len(octets)
        if self._lus > _MAX_TOTAL:
            raise ValueError('Le contenu du ZIP dépasse 500 Mo : importez-le en plusieurs fois.')
        return octets
