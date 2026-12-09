# R60 y R61: compatibilidad y rendimiento

## Navegadores y dispositivos objetivo

- Chrome y Edge: las dos versiones estables más recientes.
- Firefox: las dos versiones estables más recientes y ESR.
- Safari: las dos versiones principales más recientes.
- Chrome para Android 10 o posterior.

La matriz de compilación está en `.browserslistrc`: contempla las dos últimas versiones principales de Chrome, Edge, Firefox, Safari e iOS Safari, además de Firefox ESR y navegadores no obsoletos. La interfaz se compila como web adaptable; no implica que exista un paquete Android nativo de Capacitor.

## R61: comprobación de compatibilidad

`npm run test:e2e` ejecuta pruebas de arranque, visibilidad de la portada, ancho adaptable y desbordamiento horizontal en:

- Chrome estable y Edge estable en escritorio.
- Firefox y WebKit en escritorio. WebKit sirve como comprobación del motor de Safari; no sustituye Safari real.
- Chrome con emulación Pixel 7 para el perfil Android.

El DOM inicial y la portada tienen un límite de 8 s como umbral de regresión automatizada. Instala los navegadores con `npx playwright install chrome msedge chromium firefox webkit`. Ejecuta la matriz completa con `npm run test:e2e` o filtra perfiles con `npm run test:e2e -- --project="Desktop Chrome" --project="Desktop Edge" --project="Mobile Chrome"`.

La emulación Pixel 7 comprueba el diseño adaptable, pero no reemplaza una revisión en Android físico. Playwright WebKit prueba el motor, pero Safari real requiere macOS.

Revisión local del 7 de diciembre de 2026: los 10 recorridos pasaron en Chrome, Edge, Firefox, WebKit y Chrome móvil emulado. Safari de Apple y un Android físico no estaban disponibles en este equipo.

## R60: medidas de rendimiento

- Las rutas se cargan bajo demanda; no se precargan todas las pantallas después del inicio.
- La compilación de producción avisa si el paquete inicial supera 2 MB y falla por encima de 3 MB. Los estilos de un componente avisan sobre 110 KB y fallan sobre 120 KB.
- Los siete recursos fotográficos y de marca usados por la portada ahora se sirven en WebP. Su peso combinado baja de 2,631.5 KiB a 717.5 KiB (72.7% menos); los originales se conservan en el repositorio.
- Los recursos bajo el primer pliegue usan carga diferida y decodificación asíncrona donde el navegador lo permite.
- Los originales JPG/PNG se conservan en `src/assets`, pero Angular los excluye del directorio de publicación porque la app usa las versiones WebP.
- El carrusel carga el fondo de la diapositiva activa y usa las vistas previas de las próximas diapositivas para prepararlas.
- Las pruebas de escritorio usan 8 s como umbral para la respuesta del DOM y la visibilidad de la portada. No es una medición de Web Vitals ni una promesa de carga en redes lentas.

Antes de cada publicación, ejecuta `npm run build` y `npm run test:e2e`. Mide además la carga en un Android físico de gama media y comprueba Safari en un dispositivo Apple cuando estén disponibles.

La compilación local del 7 de diciembre de 2026 terminó correctamente: paquete inicial de 644.29 KB (154.99 KB estimados transferidos), por debajo del aviso de 2 MB y el máximo de 3 MB. La carga de portada pasó el umbral de 8 s en los cinco perfiles de Playwright.
