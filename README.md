# Quaderns de lectura

Quaderns d'estudi personals. El contingut està **xifrat** (AES-GCM, clau derivada de la contrasenya amb PBKDF2) i només es desxifra dins del navegador, amb un *service worker*, després d'entrar la contrasenya a la pàgina inicial. Al repositori només hi ha fitxers `.enc`.

Per actualitzar-lo després de regenerar un quadern: `node scripts/xifra.mjs`, i després commit i push.
