# Manual de usuario de MyTexture

**Edición:** 2.0  
**Idioma:** español  
**Audiencia:** usuarios, dermatólogos y administradores

La versión ilustrada completa de este manual está disponible en [PDF](../output/pdf/MyTexture_Manual_Usuario_Completo.pdf). El alcance obligatorio acordado se registra como 100% en el repositorio; R15, R44 y R62 quedan opcionales y R59 se registra como completo según el acuerdo del propietario. Esto no certifica por sí solo un despliegue de producción ni la configuración de servicios externos.

MyTexture ayuda a organizar el cuidado personal y facilita la comunicación entre usuarios y profesionales. Esta guía explica las pantallas principales y cómo completar las tareas comunes.

> Las capturas de análisis y las respuestas de IA son orientativas. No diagnostican enfermedades ni reemplazan a un dermatólogo. Stripe funciona en modo de prueba según la configuración del proyecto.

## Contenido

1. [Acceder y crear una cuenta](#1-acceder-y-crear-una-cuenta)
2. [Navegación general](#2-navegación-general)
3. [Guía para usuarios](#3-guía-para-usuarios)
4. [Guía para dermatólogos](#4-guía-para-dermatólogos)
5. [Guía para administración](#5-guía-para-administración)
6. [Privacidad y uso seguro](#6-privacidad-y-uso-seguro)
7. [Solución de problemas](#7-solución-de-problemas)

## 1. Acceder y crear una cuenta

### Crear cuenta

1. Abre MyTexture y selecciona **Crear cuenta**.
2. Elige el perfil **Usuario** o **Dermatólogo**. La disponibilidad de algunas funciones depende de ese perfil.
3. Completa los datos solicitados. El formulario pide nombre, edad, correo y contraseña; la contraseña debe tener al menos 8 caracteres.
4. Si está activa la confirmación por correo, revisa tu email, escribe el código numérico y confirma la cuenta. Si no llega, revisa spam o usa **Reenviar código**.
5. Inicia sesión con tu correo y contraseña.

El proyecto limita el registro a edades de 13 años en adelante. Si eres menor, utiliza la cuenta con la orientación de un adulto de confianza y no publiques datos personales ni fotos que te identifiquen.

### Iniciar sesión y salir

- **Usuario:** inicia sesión con correo y contraseña.
- **Dermatólogo:** escribe el correo y usa el código de un solo uso enviado por email cada vez que inicia sesión. Revisa Spam si no aparece; puedes pedir otro código después del intervalo indicado en pantalla.
- **Administrador:** elige el rol Admin, ingresa con correo y contraseña de una cuenta ya autorizada en Supabase y espera el código de un solo uso. Al validarlo, la app abre el panel privado. La selección del rol no da permisos: Supabase comprueba la autorización antes de enviar y después de validar el código.
- Para recuperar el acceso, abre **¿Olvidaste tu contraseña?** y sigue el enlace que envía Supabase.
- Usa la opción de perfil o cierre de sesión de la aplicación cuando termines en un dispositivo compartido.

## 2. Navegación general

Después de iniciar sesión, utiliza el menú lateral. En una pantalla pequeña, abre el menú desde el control de navegación. El contenido disponible cambia según el rol.

- **Usuarios:** Inicio, Análisis IA, Análisis visual, Mis rutinas, Dermatólogos, Mis citas, Solicitudes, Chat, Mis productos y Mi progreso.
- **Dermatólogos:** Panel profesional, Citas, Pagos, Solicitudes, Catálogo, Denuncias y Perfil.
- **Administración:** entra por `/admin` con la cuenta autorizada para la plataforma.

La campanita muestra avisos disponibles. Al abrirla puedes navegar al chat, una cita, una solicitud o una actualización administrativa relacionada. Si la app pasa a segundo plano, la sesión se conserva en el dispositivo; usa **Cerrar sesión** para terminarla voluntariamente.

## 3. Guía para usuarios

### Inicio y perfil

**Inicio** reúne accesos a las funciones, hábitos recientes y avisos. En **Perfil**, revisa o actualiza la información disponible para tu cuenta. Protege tus datos de inicio de sesión y evita usar una cuenta ajena.

### Usar el asistente de IA

1. Abre **Análisis IA**.
2. Escribe una pregunta sobre cuidado general de piel o cabello. Evita incluir nombre completo, dirección, teléfono u otra información identificable.
3. Si tienes varias conversaciones, usa **Nuevo chat** para comenzar otra y selecciona una conversación anterior para revisarla.
4. Si una respuesta no carga, comprueba tu conexión y vuelve a intentarlo más tarde.

La IA brinda información general; no confirma diagnósticos ni receta tratamientos o medicamentos. Para síntomas persistentes, empeoramiento o dudas médicas, consulta directamente con un profesional.

### Realizar un análisis visual

1. Abre **Análisis visual** y selecciona **Piel del rostro** o **Cabello**.
2. Lee el aviso de privacidad y concede consentimiento antes de enviar una imagen a un servicio externo.
3. Busca luz uniforme, evita filtros y coloca la zona que vas a observar dentro del encuadre. La guía de cámara puede ayudarte a centrar la foto.
4. Sigue las instrucciones que aparecen en pantalla para capturar y enviar la imagen.
5. Revisa la estimación como una referencia experimental; no la uses como diagnóstico.
6. Si quieres conservar la imagen, activa la opción de guardarla en tu historial privado antes de iniciar el análisis.
7. En **Fotos de seguimiento**, compara capturas de fechas distintas y elimina cualquier foto que ya no quieras guardar.

Las imágenes enviadas a proveedores externos pueden estar sujetas a sus condiciones de servicio. Comparte solo fotos necesarias y evita mostrar rostro completo, documentos, ubicación u otros datos identificables cuando no hagan falta.

### Crear rutinas y registrar hábitos

1. Abre **Mis rutinas** para revisar o crear una rutina.
2. Completa el nombre, categoría, pasos y frecuencia. Si la pantalla ofrece horario, selecciona cuándo deseas recibir el recordatorio.
3. Guarda la rutina y usa las acciones disponibles para editarla o eliminarla.
4. En **Mi progreso**, registra los hábitos que aparecen en pantalla, como vasos de agua o uso de protector solar.
5. Consulta el historial para revisar tus registros por fecha.

Los recordatorios locales requieren permiso del navegador y, según la configuración, que MyTexture permanezca abierta. No son una alerta de emergencia.

### Guardar productos

1. Abre **Mis productos**.
2. Añade un producto y completa los campos que aparezcan, por ejemplo nombre, marca, categoría, notas, instrucciones o advertencias.
3. Guarda el registro para incorporarlo a tu colección personal.
4. Usa búsqueda o filtros si están disponibles para encontrarlo y vuelve a abrirlo para revisar o editar sus datos.
5. Puedes guardar en tu colección una recomendación de producto que recibas en el chat, cuando la opción esté disponible.

La información guardada organiza tu colección; no garantiza que un producto sea adecuado para ti. Revisa su envase y consulta a un profesional si tienes dudas o una reacción.

### Buscar dermatólogos, solicitar una cita y conversar

1. En **Dermatólogos**, revisa los perfiles profesionales publicados y elige uno.
2. Abre la agenda, selecciona una fecha y horario disponible, indica la duración y describe brevemente el motivo.
3. Revisa el precio y el método de pago antes de enviar. La solicitud de cita aparece pendiente hasta que se complete el paso de pago requerido.
4. Consulta el estado en **Mis citas** y lee los avisos de cambios.
5. Para iniciar una conversación, abre el perfil y envía una solicitud de chat con un tema y un mensaje.
6. La conversación queda pendiente hasta que el dermatólogo la acepte. Una vez aceptada, el profesional aparece en **Chat** y la conversación queda disponible.
7. En el chat puedes responder y consultar recomendaciones de productos. Si recibes una recomendación que ofrece guardar, úsala para añadir el producto a tu colección.
8. Si necesitas reportar una conversación, utiliza la acción **Denunciar** disponible dentro del chat y completa los datos solicitados.

Las solicitudes de chat y las solicitudes de cita son procesos distintos. El dermatólogo debe aceptar la solicitud de chat antes de que se habilite como contacto.

### Consultar denuncias y avisos administrativos

Abre **Avisos** o la campanita para leer actualizaciones. Si la administración solicita revisión de una medida, usa la ruta **Revisión de sanciones** dentro de la aplicación y sigue las instrucciones de la pantalla.

## 4. Guía para dermatólogos

### Completar el perfil profesional

1. Entra como **Dermatólogo** y abre **Perfil**.
2. Completa nombre público, especialidad, biografía, ubicación y dirección.
3. Define el precio, la moneda, el método de pago y las instrucciones que deban ver los usuarios.
4. Publica los horarios disponibles y guarda los cambios.
5. Mantén la disponibilidad y los datos de pago actualizados para evitar solicitudes con información anterior.

### Revisar citas y pagos

- En **Citas**, revisa fecha, horario, motivo, datos de pago y estado.
- Una cita con pago pendiente no puede aceptarse hasta que el método correspondiente figure confirmado. En pagos manuales, confirma únicamente cuando hayas recibido el pago por el medio acordado.
- Para citas pagadas con tarjeta, el estado depende de la confirmación del flujo Stripe configurado.
- Usa las acciones disponibles para aceptar, completar o rechazar una cita según su estado. Comprueba las reglas y los avisos que presenta la interfaz antes de cambiarlo.

### Aceptar solicitudes de chat

1. Abre **Solicitudes**.
2. Lee el tema, el mensaje y el nombre de la persona.
3. Selecciona **Aceptar** para habilitar la conversación o **Rechazar** para no abrirla.
4. Tras aceptar, la persona queda disponible como contacto en **Chat**.
5. Responde desde esa conversación. Las solicitudes pendientes todavía no aparecen como chats activos.

### Mantener y compartir productos

1. Abre **Catálogo** para revisar los productos disponibles.
2. Usa la búsqueda o los filtros para encontrar un producto.
3. En la conversación con el paciente, selecciona el producto y usa la opción de recomendar o enviar.
4. El paciente verá el mensaje asociado al catálogo y podrá guardarlo en su propia colección si está disponible.

Solo comparte información pertinente y utiliza los campos de instrucciones y advertencias para añadir contexto claro. La recomendación por chat no reemplaza una evaluación profesional.

### Revisar denuncias

1. Abre **Denuncias** para consultar reportes asociados a tus consultas.
2. Revisa el motivo, los detalles y la evidencia disponible.
3. Si la pantalla ofrece el campo **Tu explicación**, responde con información clara y respetuosa. La explicación queda asociada al caso.
4. Consulta **Avisos** para leer actualizaciones de administración.

Los nombres y fotos de pacientes se muestran cuando la cuenta tiene una cita o consulta vinculada y Supabase permite el acceso correspondiente.

## 5. Guía para administración

El área privada sigue este flujo: contraseña correcta → comprobación de autorización → código de un solo uso por correo → validación del código y de la autorización → panel de administración. No compartas el código; es de un solo uso.

### Secciones principales

- **Resumen:** métricas y colas administrativas.
- **Denuncias:** revisa motivo, detalles, evidencia temporal y partes involucradas. Marca el caso en revisión o resuélvelo con un mensaje.
- **Pagos:** registra compromisos por citas completadas y pagadas y actualiza su estado cuando corresponda.
- **Cuentas:** consulta cuentas y estados.
- **Dermatólogos:** revisa perfiles y solicitudes de aprobación.
- **Productos:** publica o retira productos y administra su información.
- **Revisiones:** atiende solicitudes de revisión de medidas.
- **Supervisión IA:** consulta solicitudes autorizadas de IA.
- **Auditoría:** consulta el registro administrativo disponible.
- **Datos y copias:** revisa las opciones documentadas de retención y respaldo.

Al resolver una denuncia, revisa cuidadosamente el caso y escribe un mensaje útil. La aplicación notifica a la persona que denunció y a la otra parte según el caso.

## 6. Privacidad y uso seguro

- No compartas tu contraseña, códigos de acceso, claves de proveedor ni tokens.
- No incluyas datos personales en preguntas a la IA.
- Envía fotos solo si entiendes el uso y has dado consentimiento.
- Las fotos de seguimiento son privadas para la cuenta que las guarda; elimina las que no quieras conservar.
- El profesional asignado solo puede ver los datos de paciente que permite el acceso configurado por las citas y consultas.
- Las claves `service_role`, secretos de Stripe y claves de IA deben guardarse en Supabase Edge Functions, nunca en el código que llega al navegador.
- Stripe Sandbox simula pagos: no es un cobro real.
- Ante una urgencia de salud, contacta servicios de emergencia o un profesional de tu zona; no esperes una respuesta de la IA ni de la aplicación.

## 7. Solución de problemas

| Situación | Qué puedes probar |
| --- | --- |
| No puedo iniciar sesión | Revisa el correo, restablece la contraseña y comprueba si falta confirmar el email. |
| No llega el código de confirmación | Revisa spam, confirma el correo escrito y usa **Reenviar código**. Puede requerirse SMTP válido en Supabase. |
| No aparece el chat con un dermatólogo | La solicitud debe ser aceptada. Actualiza la pantalla y revisa **Solicitudes**. |
| El dermatólogo no puede aceptar una cita | Comprueba el estado del pago y los mensajes que aparecen junto a la cita. |
| No se muestra una foto | Puede no existir una foto de perfil o faltar la migración/política de acceso de Supabase correspondiente. |
| No aparece una denuncia en administración | Confirma que se envió correctamente y que las migraciones de denuncias y del panel administrativo se ejecutaron en Supabase. |
| No guarda rutinas o productos | Comprueba la conexión y que la sesión siga activa. Si continúa, el administrador debe revisar las migraciones y políticas RLS. |
| No carga un análisis de imagen | Verifica el permiso de cámara, la conexión, el consentimiento y que los servicios Edge estén desplegados y configurados. |
| No carga una imagen privada | Revisa el almacenamiento y las migraciones de fotos en Supabase; los enlaces pueden tener duración limitada. |

Para la instalación técnica y el orden de SQL, consulta [SUPABASE_SETUP.md](../SUPABASE_SETUP.md). Para pagos de prueba, consulta [supabase/STRIPE_TEST_SETUP.md](../supabase/STRIPE_TEST_SETUP.md). En el teléfono, editar el proyecto no actualiza el APK ya instalado: al concluir los cambios, sincroniza y genera el paquete desde Android Studio.

## 8. Guía ilustrada de cada pantalla

Las imágenes siguientes son **referencias ilustrativas** de las secciones de la app. Los datos de ejemplo no representan cuentas, citas o servicios conectados en producción. La app puede mostrar etiquetas o controles distintos según el rol y la configuración del proyecto.

### Usuario

#### Inicio

![Referencia de Inicio para usuario](../output/pdf/capturas/usuario_01_inicio.png)

Usa Inicio para ver accesos y actividad. Si aparece un aviso, ábrelo para ir a la cita, chat o solicitud relacionada. Los datos de la pantalla dependen de tu cuenta.

#### Análisis IA

![Referencia de Análisis IA](../output/pdf/capturas/usuario_02_análisis_ia.png)

Escribe una consulta general, envíala y lee la respuesta. Inicia otra conversación para separar temas. No incluyas datos identificables; la IA no diagnostica ni prescribe.

#### Análisis visual

![Referencia de Análisis visual](../output/pdf/capturas/usuario_03_análisis_visual.png)

Elige piel o cabello, lee el consentimiento, permite la cámara y busca buena iluminación. Envía solo la imagen necesaria; si quieres historial, activa la opción antes del análisis. Puedes revisar o borrar fotos guardadas.

#### Mis rutinas

![Referencia de Mis rutinas](../output/pdf/capturas/usuario_04_mis_rutinas.png)

Pulsa crear, escribe un título, selecciona categoría y añade pasos. Define frecuencia y, si la pantalla lo ofrece, horario, día de la semana y momento del día. Guarda; vuelve para editar o eliminar. Si aparece un error, revisa conexión y migraciones de rutinas.

#### Dermatólogos

![Referencia del directorio de dermatólogos](../output/pdf/capturas/usuario_05_dermatologos.png)

Busca un perfil publicado, revisa especialidad, ubicación, tarifa y horario. Abre su ficha para iniciar una solicitud de cita o de chat; son solicitudes distintas.

#### Mis citas

![Referencia de Mis citas](../output/pdf/capturas/usuario_06_mis_citas.png)

Revisa profesional, fecha, hora, motivo, importe y estados de cita/pago. Usa cancelar o reprogramar solo si aparece disponible y confirma los avisos antes de guardar.

#### Solicitudes

![Referencia de Solicitudes](../output/pdf/capturas/usuario_07_solicitudes.png)

Consulta las solicitudes de conversación que todavía esperan respuesta. Cuando el dermatólogo acepte, la conversación aparecerá en Chat. Una solicitud pendiente no es un chat activo.

#### Chat

![Referencia de Chat](../output/pdf/capturas/usuario_08_chat.png)

Abre una conversación aceptada, escribe mensajes claros y revisa las respuestas. Puedes consultar las recomendaciones compartidas y usar la acción de denuncia si hay un problema.

#### Mis productos

![Referencia de Mis productos](../output/pdf/capturas/usuario_09_mis_productos.png)

Añade nombre, marca y categoría; completa notas, instrucciones, advertencias o una foto cuando el formulario las ofrezca. Guarda para consultar, editar o quitar el producto de tu colección.

#### Mi progreso

![Referencia de Mi progreso](../output/pdf/capturas/usuario_10_mi_progreso.png)

Registra los hábitos diarios que ofrece la pantalla, como agua o protector solar, y anota cambios de piel/cabello. Usa fechas comparables al revisar tu historial; no es un diagnóstico médico.

#### Perfil

![Referencia de Perfil](../output/pdf/capturas/usuario_11_perfil.png)

Consulta o actualiza los datos editables de tu perfil y revisa la foto asociada. Protege correo y contraseña. Para cerrar sesión en un dispositivo compartido, utiliza la opción de salida.

### Dermatólogo

#### Panel profesional

![Referencia del panel profesional](../output/pdf/capturas/dermatologo_01_panel_profesional.png)

Revisa resumen, avisos y accesos rápidos. Atiende primero las citas o solicitudes pendientes y abre el detalle antes de cambiar su estado.

#### Citas

![Referencia de Citas](../output/pdf/capturas/dermatologo_02_citas.png)

Abre cada cita para verificar fecha, horario, motivo y estado del pago. Acepta solo cuando se cumpla el flujo de pago requerido; si rechazas, escribe el motivo cuando la app lo solicite.

#### Pagos

![Referencia de Pagos](../output/pdf/capturas/dermatologo_03_pagos.png)

Consulta los estados asociados a citas y el método configurado. Para pagos manuales, marca confirmado solo cuando lo hayas recibido. Stripe funciona en Sandbox y no representa un cobro real.

#### Solicitudes

![Referencia de solicitudes profesionales](../output/pdf/capturas/dermatologo_04_solicitudes.png)

Lee el perfil y el mensaje de la persona. Acepta para habilitar el chat o rechaza si no puedes atender. La aceptación de un chat no confirma una cita.

#### Chat

![Referencia del Chat profesional](../output/pdf/capturas/dermatologo_05_chat.png)

Responde desde una conversación aceptada, revisa mensajes anteriores y comparte recomendaciones pertinentes. No comuniques información sensible fuera de la cuenta asignada.

#### Catálogo profesional

![Referencia del Catálogo profesional](../output/pdf/capturas/dermatologo_06_catálogo.png)

Añade productos recomendados con nombre, categoría, instrucciones y advertencias. La imagen que compartes se vuelve visible de acuerdo con las reglas del catálogo.

#### Denuncias

![Referencia de Denuncias profesionales](../output/pdf/capturas/dermatologo_07_denuncias.png)

Revisa reportes vinculados a tus conversaciones, lee detalles y evidencia permitida. Si está disponible, agrega una explicación respetuosa y consulta las notificaciones para ver actualizaciones.

#### Perfil profesional

![Referencia del perfil profesional](../output/pdf/capturas/dermatologo_08_perfil_profesional.png)

Mantén actualizados nombre, especialidad, biografía y ubicación. Define tarifa, moneda, medio e instrucciones de pago, y publica horarios reales para evitar solicitudes inválidas.

### Administración

El panel solo está disponible para una cuenta autorizada previamente en `private.admin_members`; elegir el rol Admin no concede permiso. El acceso usa contraseña y OTP enviado al correo.

#### Resumen

![Referencia de Resumen administrativo](../output/pdf/capturas/administracion_01_resumen.png)

Usa el resumen para revisar actividad y colas. Abre cada registro para verificar su origen antes de ejecutar acciones administrativas.

#### Denuncias

![Referencia de Denuncias administrativas](../output/pdf/capturas/administracion_02_denuncias.png)

Lee motivo, detalles y evidencia permitida; identifica a las partes, cambia el estado según el procedimiento y comunica la resolución. Las acciones quedan registradas cuando corresponde.

#### Pagos

![Referencia de Pagos administrativos](../output/pdf/capturas/administracion_03_pagos.png)

Consulta pagos de citas y compromisos con profesionales. Contrasta el estado con la cita y los comprobantes; no uses el panel como procesador de pagos real.

#### Cuentas

![Referencia de Cuentas administrativas](../output/pdf/capturas/administracion_04_cuentas.png)

Consulta estados de cuenta y medidas disponibles. Antes de suspender o advertir, comprueba evidencia y motivo; respeta las opciones de revisión y apelación.

#### Dermatólogos

![Referencia de Dermatólogos administrativos](../output/pdf/capturas/administracion_05_dermatologos.png)

Revisa perfiles profesionales pendientes, datos publicados y estado de aprobación. Autoriza solo después de comprobar la información requerida por la organización.

#### Productos

![Referencia de Productos administrativos](../output/pdf/capturas/administracion_06_productos.png)

Gestiona el catálogo compartido: crea o edita información, revisa categoría e instrucciones y desactiva productos que ya no deben mostrarse.

#### Revisiones

![Referencia de Revisiones administrativas](../output/pdf/capturas/administracion_07_revisiones.png)

Atiende solicitudes de revisión de medidas. Lee el motivo, conserva un registro de la decisión y explica el resultado a la persona.

#### Supervisión IA

![Referencia de Supervisión IA](../output/pdf/capturas/administracion_08_supervision_ia.png)

Consulta únicamente los datos habilitados para administración y usa la vista para supervisión. No copies información sensible a sistemas externos ni uses salidas de IA como decisión clínica.

#### Auditoría

![Referencia de Auditoría](../output/pdf/capturas/administracion_09_auditoria.png)

Revisa actor, acción, entidad y fecha para seguir operaciones administrativas. La tabla de auditoría ayuda a rastrear acciones, no reemplaza un respaldo externo.

#### Datos y copias

![Referencia de Datos y copias](../output/pdf/capturas/administracion_10_datos_y_copias.png)

Consulta categorías de conservación y enlaces de respaldo. Las copias automáticas/PITR de Supabase dependen del plan y se gestionan en el panel de Supabase. El ZIP del repositorio contiene SQL, no datos vivos ni archivos de Storage.

## 9. Estado de alcance y límites

El documento de alcance actualizado marca 100% del alcance obligatorio acordado. R15 (voz), R44 (reembolsos) y R62 (borrado integral) quedan opcionales; R59 se considera completo según el acuerdo del propietario. El panel, Auth, IA, SMTP, pagos y buckets requieren la configuración del proyecto Supabase correspondiente. Consulta [Informe R01–R62 actualizado](../output/pdf/MyTexture_Manual_R01-R62_Capturas_100.pdf).

