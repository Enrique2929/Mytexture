# Compatibilidad y rendimiento

## Navegadores y dispositivos objetivo

- Chrome y Edge: las dos versiones estables más recientes.
- Firefox: las dos versiones estables más recientes y ESR.
- Safari: las dos versiones principales más recientes.
- Chrome para Android 10 o posterior.

La interfaz se compila como web adaptable. Esta lista no implica que exista un paquete Android nativo de Capacitor.

## Comprobación automatizada

`npm run test:e2e` ejecuta pruebas de arranque, visibilidad de la pantalla principal, ancho adaptable y desbordamiento horizontal en:

- Chrome estable y Edge estable en escritorio.
- Firefox y Safari/WebKit en escritorio.
- Chrome con emulación Pixel 7 para el perfil Android.

El DOM inicial y la pantalla principal visible tienen un límite de 8 s como umbral de regresión automatizada. Instala los navegadores con `npx playwright install chrome msedge chromium firefox webkit`. Puedes ejecutar la matriz completa con `npm run test:e2e` o filtrar perfiles con `npm run test:e2e -- --project="Desktop Chrome" --project="Desktop Edge" --project="Mobile Chrome"`. La emulación Pixel 7 comprueba el diseño adaptable, pero no reemplaza una revisión en Android físico.

## Medidas de rendimiento

- Las rutas se cargan bajo demanda; no se precargan todas las pantallas después del inicio.
- La compilación de producción marca error si el paquete inicial supera 3 MB y avisa por encima de 2 MB.
- El carrusel carga el fondo de la diapositiva activa y usa las vistas previas de las próximas diapositivas para prepararlas; el logotipo de la sección inferior se carga al acercarse a ella.
- Revisar el tamaño de los recursos y los tiempos de carga en un dispositivo Android de gama media antes de cada publicación.
