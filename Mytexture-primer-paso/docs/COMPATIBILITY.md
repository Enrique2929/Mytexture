# Compatibilidad y rendimiento

## Navegadores y dispositivos objetivo

- Chrome y Edge: las dos versiones estables más recientes.
- Firefox: las dos versiones estables más recientes y ESR.
- Safari: las dos versiones principales más recientes.
- Chrome para Android 10 o posterior.

La interfaz se compila como web adaptable. Esta lista no implica que exista un paquete Android nativo de Capacitor.

## Comprobación automatizada

`npm run test:e2e` ejecuta pruebas de arranque, ancho adaptable y carga DOM inicial (máximo 8 s en el entorno local) en Desktop Chrome, Desktop Firefox, Desktop Safari/WebKit y Pixel 7/Chrome Android. Playwright debe tener instalados los navegadores correspondientes. La carga medida en desarrollo es una señal temprana, no sustituye una medición de producción ni la revisión manual de cámara, permisos, pagos o diseño en cada dispositivo.

## Medidas de rendimiento

- Las rutas se cargan bajo demanda; no se precargan todas las pantallas después del inicio.
- La compilación de producción marca error si el paquete inicial supera 3 MB y avisa por encima de 2 MB.
- Revisar el tamaño de los recursos y los tiempos de carga en un dispositivo Android de gama media antes de cada publicación.
