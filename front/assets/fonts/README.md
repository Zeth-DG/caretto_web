# Fuentes tipográficas

Archivos servidos desde `front/assets/fonts/` y declarados con `@font-face`
en `front/css/styles.css`.

| Archivo | Familia | Uso | Licencia |
|---|---|---|---|
| `Dacherry.otf` | Dacherry (peso Regular) | Marca del logo: `.footer-brand` y `.footer-brand-sub` | Ver abajo |
| `fraunces-latin.woff2` | Fraunces | Títulos (`--font-display`) | SIL Open Font License 1.1 |
| `plus-jakarta-sans-latin.woff2` | Plus Jakarta Sans | Texto general (`--font-body`) | SIL Open Font License 1.1 |

## Dacherry — Khurasan Studio

Texto de la licencia, tal como lo indica el estudio:

> Dacherry font is 100% free for personal use and commercial project.
> But any kind of donations are also very appreciated.

- Diseñador: **Khurasan**
- Sitio: <https://khurasanstudio.com/>
- Correo: khurasantype@gmail.com
- Copyright (c) 2023 by Khurasan. All rights reserved.
- Extraído de la *name table* del propio `.otf`: familia `DacherryRegular`.

**Cubre el uso comercial en este proyecto**, incluida la servida pública
del archivo desde el front.

### Notas de implementación

- Solo existe la variante **Regular**: no hay `Bold` ni `Italic`. Por eso
  `@font-face` declara `font-weight: 400` y las reglas de la marca usan
  `font-weight: 400` y `font-style: normal`, para evitar el *faux bold* y
  el *faux italic* que ensucian una tipografía de pincel.
- El archivo vive en `front/assets/fonts/` como copia de
  `archivos_compartidos_cliente/Dacherry.otf`.
- `tools/dev-server.mjs` incluye `.otf` y `.ttf` en su mapa MIME; sin esas
  entradas el archivo se servía como `application/octet-stream`.

## Fraunces y Plus Jakarta Sans

Subconjunto `latin` en WOFF2, descargados de Google Fonts. Ambas familias
se distribuyen bajo la **SIL Open Font License 1.1**, que permite uso
comercial y redistribución; el único requisito es no vender la fuente por
separado y conservar su licencia.

- Fraunces — <https://fonts.google.com/specimen/Fraunces>
- Plus Jakarta Sans — <https://fonts.google.com/specimen/Plus+Jakarta+Sans>
