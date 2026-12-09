from pathlib import Path
from xml.sax.saxutils import escape

from pypdf import PdfReader, PdfWriter
from reportlab.lib import colors
from reportlab.lib.enums import TA_CENTER, TA_LEFT
from reportlab.lib.pagesizes import letter
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
from reportlab.lib.units import inch
from reportlab.platypus import (
    Image,
    PageBreak,
    Paragraph,
    SimpleDocTemplate,
    Spacer,
    Table,
    TableStyle,
)

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "output" / "pdf"
CAPTURES = OUT / "capturas"
ASSETS = ROOT / "src" / "assets"
TMP = ROOT / "tmp" / "pdf-build"
OUT.mkdir(parents=True, exist_ok=True)
TMP.mkdir(parents=True, exist_ok=True)

DARK = colors.HexColor("#143D46")
TEAL = colors.HexColor("#128A98")
PALE = colors.HexColor("#E9F4F3")
CREAM = colors.HexColor("#F7F1E8")
MIST = colors.HexColor("#F3F7F6")
INK = colors.HexColor("#24343A")
MUTED = colors.HexColor("#63777C")
LINE = colors.HexColor("#D8E3E2")
CORAL = colors.HexColor("#D9877E")
GOLD = colors.HexColor("#E9B66D")
WHITE = colors.white

styles = getSampleStyleSheet()
styles.add(ParagraphStyle(name="MTCover", parent=styles["Title"], fontName="Helvetica-Bold", fontSize=29, leading=34, textColor=DARK, alignment=TA_CENTER, spaceAfter=9))
styles.add(ParagraphStyle(name="MTSubCover", parent=styles["Normal"], fontName="Helvetica", fontSize=12, leading=17, textColor=MUTED, alignment=TA_CENTER))
styles.add(ParagraphStyle(name="MTSection", parent=styles["Heading1"], fontName="Helvetica-Bold", fontSize=17, leading=21, textColor=DARK, spaceBefore=2, spaceAfter=8))
styles.add(ParagraphStyle(name="MTSub", parent=styles["Heading2"], fontName="Helvetica-Bold", fontSize=11.5, leading=14, textColor=TEAL, spaceBefore=4, spaceAfter=4))
styles.add(ParagraphStyle(name="MTBody", parent=styles["BodyText"], fontName="Helvetica", fontSize=9.1, leading=12, textColor=INK, spaceAfter=4))
styles.add(ParagraphStyle(name="MTBodySmall", parent=styles["BodyText"], fontName="Helvetica", fontSize=8.1, leading=10, textColor=INK, spaceAfter=3))
styles.add(ParagraphStyle(name="MTSmall", parent=styles["BodyText"], fontName="Helvetica", fontSize=7.4, leading=9.2, textColor=MUTED, spaceAfter=2))
styles.add(ParagraphStyle(name="MTCallout", parent=styles["BodyText"], fontName="Helvetica-Bold", fontSize=8.8, leading=11.7, textColor=DARK))
styles.add(ParagraphStyle(name="MTTableHead", parent=styles["BodyText"], fontName="Helvetica-Bold", fontSize=7.7, leading=9.5, textColor=WHITE))
styles.add(ParagraphStyle(name="MTTableCell", parent=styles["BodyText"], fontName="Helvetica", fontSize=7.3, leading=9.2, textColor=INK))
styles.add(ParagraphStyle(name="MTCenter", parent=styles["BodyText"], fontName="Helvetica", fontSize=7.6, leading=9.2, textColor=MUTED, alignment=TA_CENTER))


def para(text, style="MTBody"):
    return Paragraph(escape(text).replace("\n", "<br/>"), styles[style])


def rich(text, style="MTBody"):
    return Paragraph(text, styles[style])


def bullets(items, style="MTBody"):
    return [Paragraph("- " + escape(item), styles[style]) for item in items]


def table(headers, rows, widths, small=False):
    head = "MTTableHead"
    cell = "MTTableCell" if small else "MTBodySmall"
    data = [[rich(value, head) for value in headers]]
    data.extend([[para(str(value), cell) for value in row] for row in rows])
    obj = Table(data, colWidths=widths, repeatRows=1, hAlign="LEFT")
    obj.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, 0), DARK),
        ("GRID", (0, 0), (-1, -1), 0.4, LINE),
        ("VALIGN", (0, 0), (-1, -1), "TOP"),
        ("LEFTPADDING", (0, 0), (-1, -1), 6),
        ("RIGHTPADDING", (0, 0), (-1, -1), 6),
        ("TOPPADDING", (0, 0), (-1, -1), 5),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 5),
        ("ROWBACKGROUNDS", (0, 1), (-1, -1), [WHITE, MIST]),
    ]))
    return obj


def callout(text, fill=PALE, width=7.05 * inch):
    obj = Table([[rich(escape(text), "MTCallout")]], colWidths=[width])
    obj.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, -1), fill),
        ("BOX", (0, 0), (-1, -1), 0.6, LINE),
        ("LEFTPADDING", (0, 0), (-1, -1), 9),
        ("RIGHTPADDING", (0, 0), (-1, -1), 9),
        ("TOPPADDING", (0, 0), (-1, -1), 7),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 7),
    ]))
    return obj


def image_fit(path, width=6.65 * inch, height=3.75 * inch):
    p = Path(path)
    if not p.exists():
        return para("Imagen de referencia no disponible.", "MTSmall")
    item = Image(str(p))
    scale = min(width / item.imageWidth, height / item.imageHeight)
    item.drawWidth = item.imageWidth * scale
    item.drawHeight = item.imageHeight * scale
    item.hAlign = "CENTER"
    return item


def decor(label):
    def draw(canvas, doc):
        canvas.saveState()
        width, height = letter
        if doc.page > 1:
            canvas.setFillColor(DARK)
            canvas.rect(0, height - 0.14 * inch, width, 0.14 * inch, stroke=0, fill=1)
            canvas.setFillColor(MUTED)
            canvas.setFont("Helvetica", 7.3)
            canvas.drawString(doc.leftMargin, 0.34 * inch, f"MyTexture  |  {label}  |  2.0")
            canvas.drawRightString(width - doc.rightMargin, 0.34 * inch, str(doc.page))
        canvas.restoreState()
    return draw


USER_SCREENS = [
    ("Usuario", "Inicio", "usuario_01_inicio.png", "Reúne actividad y accesos del usuario. Abre los avisos para saltar a la cita, solicitud o conversación asociada.", ["Revisa nuevos avisos al iniciar.", "Abre el módulo que necesitas desde las tarjetas o el menú.", "Vuelve a Inicio para continuar el seguimiento personal."], "El contenido cambia con la cuenta y no representa datos reales."),
    ("Usuario", "Análisis IA", "usuario_02_análisis_ia.png", "Permite preguntar sobre cuidado general de piel o cabello y consultar respuestas guardadas.", ["Escribe una pregunta concreta sin incluir datos identificables.", "Envía el mensaje y espera la respuesta.", "Usa Nuevo chat para separar otro tema y vuelve a conversaciones anteriores cuando lo necesites."], "Requiere sesión, conexión, Edge Function desplegada y cuota disponible de Gemini."),
    ("Usuario", "Análisis visual", "usuario_03_análisis_visual.png", "Guía un análisis visual orientativo de piel o cabello con consentimiento antes de enviar una imagen.", ["Selecciona la zona a analizar y lee el aviso.", "Concede permiso, usa luz uniforme y evita filtros.", "Activa guardar en historial antes de empezar si quieres conservar el resultado."], "Si falla, revisa consentimiento, conexión, función Edge, almacenamiento y cuotas del proveedor."),
    ("Usuario", "Mis rutinas", "usuario_04_mis_rutinas.png", "Organiza pasos de cuidado y su frecuencia en una rutina personal.", ["Pulsa crear o editar; indica título, categoría y pasos.", "Configura frecuencia y horario/día si aparecen.", "Guarda y revisa la rutina en el listado; edítala o elimínala desde sus acciones."], "Respeta los valores de categoría y momento del día del formulario. Si no guarda, se revisan SQL y RLS de routines."),
    ("Usuario", "Dermatólogos", "usuario_05_dermatologos.png", "Muestra profesionales publicados, perfiles, tarifas y horarios.", ["Busca un profesional disponible.", "Abre la ficha y revisa ubicación, especialidad, tarifa y disponibilidad.", "Elige solicitar cita o enviar solicitud de chat; son flujos separados."], "Solo se muestran fichas visibles y aprobadas según el proyecto Supabase."),
    ("Usuario", "Mis citas", "usuario_06_mis_citas.png", "Permite seguir fecha, hora, profesional, motivo y estados de una reserva.", ["Abre el detalle para revisar cita y pago.", "Solicita cancelación o cambio solo si aparece disponible.", "Lee los avisos de aceptación, rechazo o reprogramación."], "La duración y horario están sujetos a disponibilidad. Algunos cambios usan RPC protegida."),
    ("Usuario", "Solicitudes", "usuario_07_solicitudes.png", "Muestra peticiones de conversación y su estado hasta que el profesional las acepte o rechace.", ["Abre una solicitud para consultar el mensaje y el profesional.", "Espera la decisión del dermatólogo.", "Tras la aceptación, abre Chat para conversar."], "Las solicitudes pendientes no son chats activos."),
    ("Usuario", "Chat", "usuario_08_chat.png", "Agrupa conversaciones aceptadas con profesionales.", ["Selecciona el contacto.", "Lee el historial y envía un mensaje claro.", "Revisa recomendaciones y usa Denunciar si se necesita revisión."], "El chat se habilita tras aceptar la solicitud; la sesión debe seguir activa."),
    ("Usuario", "Mis productos", "usuario_09_mis_productos.png", "Mantiene una colección personal de productos y recomendaciones guardadas.", ["Pulsa añadir y escribe nombre y categoría.", "Completa marca, notas, instrucciones, advertencias o foto cuando estén disponibles.", "Guarda; busca, edita o elimina desde la colección."], "Las restricciones de imagen, usuario propietario y categoría se validan por formulario y RLS."),
    ("Usuario", "Mi progreso", "usuario_10_mi_progreso.png", "Guarda hábitos diarios y notas sobre la evolución personal.", ["Selecciona la fecha y registra los hábitos mostrados.", "Añade observaciones de piel o cabello y puntuaciones disponibles.", "Consulta el historial con registros comparables."], "Son datos personales de seguimiento, no medidas clínicas."),
    ("Usuario", "Perfil", "usuario_11_perfil.png", "Permite consultar y modificar datos personales autorizados.", ["Abre Perfil desde el menú.", "Edita los campos habilitados y guarda.", "En un dispositivo compartido, cierra la sesión al terminar."], "Las claves y códigos de verificación no se comparten."),
    ("Dermatólogo", "Panel profesional", "dermatologo_01_panel_profesional.png", "Resume agenda, avisos y accesos a la operación profesional.", ["Revisa solicitudes y citas pendientes.", "Abre cada registro para comprobar detalle y pago.", "Actualiza perfil/horarios si cambian."], "Los módulos disponibles dependen del estado del perfil y del proyecto."),
    ("Dermatólogo", "Citas", "dermatologo_02_citas.png", "Permite revisar solicitudes de cita y atenderlas según sus estados.", ["Verifica fecha, duración, motivo y tarifa.", "Comprueba que el pago requerido esté confirmado.", "Acepta, completa o rechaza usando las acciones disponibles; añade motivo si lo pide."], "La reserva vuelve a validarse contra el horario publicado."),
    ("Dermatólogo", "Pagos", "dermatologo_03_pagos.png", "Muestra estados de pago vinculados a citas.", ["Filtra o abre una cita para revisar el estado.", "En método manual, confirma solo después de recibir el importe.", "Con tarjeta, revisa la confirmación de Stripe Sandbox."], "Sandbox no representa un cobro real; Stripe requiere USD en el flujo actual."),
    ("Dermatólogo", "Solicitudes", "dermatologo_04_solicitudes.png", "Contiene solicitudes de chat que esperan una decisión profesional.", ["Lee el tema y el contexto del usuario.", "Acepta para crear el acceso al chat o rechaza la solicitud.", "Continúa conversaciones aceptadas desde Chat."], "Aceptar un chat no reserva ni confirma una cita."),
    ("Dermatólogo", "Chat", "dermatologo_05_chat.png", "Ofrece conversaciones aceptadas y seguimiento de mensajes.", ["Selecciona el paciente relacionado.", "Responde desde el historial de la conversación.", "Comparte productos relevantes y consulta los avisos del caso."], "El acceso al paciente depende de la relación guardada en Supabase y sus políticas."),
    ("Dermatólogo", "Catálogo profesional", "dermatologo_06_catálogo.png", "Gestiona recomendaciones de productos del dermatólogo.", ["Añade nombre, marca y categoría.", "Completa descripción, uso, advertencias e imagen si corresponde.", "Revisa el producto antes de compartirlo en Chat."], "Las imágenes son legibles públicamente, pero la escritura queda limitada al profesional dueño."),
    ("Dermatólogo", "Denuncias", "dermatologo_07_denuncias.png", "Permite revisar informes vinculados a consultas profesionales.", ["Lee motivo y detalles.", "Comprueba evidencia y estado disponibles.", "Escribe una explicación si la opción aparece y revisa avisos posteriores."], "La evidencia se muestra según autorización y políticas RLS/Storage."),
    ("Dermatólogo", "Perfil profesional", "dermatologo_08_perfil_profesional.png", "Centraliza ficha, ubicación, tarifa, medio de pago y horarios publicados.", ["Revisa nombre, especialidad y biografía.", "Configura ubicación, precio, moneda e instrucciones.", "Publica disponibilidad real y guarda cambios."], "El paciente puede reservar según los horarios activos y la tarifa guardada."),
    ("Administrador", "Resumen", "administracion_01_resumen.png", "Vista inicial para colas y actividad del panel.", ["Lee métricas y avisos.", "Entra en una cola para revisar el registro fuente.", "Prioriza casos urgentes según el procedimiento del equipo."], "Solo una cuenta autorizada en private.admin_members llega a /admin."),
    ("Administrador", "Denuncias", "administracion_02_denuncias.png", "Permite revisar casos reportados y comunicar una decisión.", ["Abre el caso y lee participantes, motivo y evidencia permitida.", "Actualiza el estado según lo revisado.", "Escribe una resolución clara para las partes cuando corresponda."], "Las acciones dependen del permiso admin y quedan auditadas cuando se registra la operación."),
    ("Administrador", "Pagos", "administracion_03_pagos.png", "Permite consultar pagos relacionados con citas y obligaciones profesionales.", ["Revisa el estado de la cita y del pago.", "Comprueba la referencia y fecha disponible.", "Registra la acción administrativa permitida."], "No procesa cobros reales; Stripe está configurado para pruebas."),
    ("Administrador", "Cuentas", "administracion_04_cuentas.png", "Muestra cuentas y herramientas de moderación.", ["Busca la cuenta correspondiente.", "Lee historial/estado antes de advertir o suspender.", "Registra el motivo y respeta la vía de revisión."], "Las medidas son acciones sensibles; confirma identidad del caso antes de guardar."),
    ("Administrador", "Dermatólogos", "administracion_05_dermatologos.png", "Facilita revisar y aprobar perfiles profesionales.", ["Abre cada perfil pendiente.", "Verifica información requerida por el equipo.", "Aprueba o rechaza según el proceso interno."], "La aprobación se verifica por columnas y funciones SQL además de la interfaz."),
    ("Administrador", "Productos", "administracion_06_productos.png", "Permite administrar el catálogo compartido de productos.", ["Crea o edita nombre, marca, categoría e información.", "Comprueba instrucciones, advertencias e imagen.", "Activa o retira productos según la política del equipo."], "El slug del producto es único; las categorías deben coincidir con el esquema."),
    ("Administrador", "Revisiones", "administracion_07_revisiones.png", "Gestiona solicitudes de revisión de medidas administrativas.", ["Lee el motivo de apelación.", "Revisa el caso original y la evidencia.", "Decide y comunica el resultado."], "La decisión se debe registrar con un estado permitido por el esquema."),
    ("Administrador", "Supervisión IA", "administracion_08_supervision_ia.png", "Vista restringida para supervisar solicitudes de IA según permisos administrativos.", ["Filtra y abre solo registros necesarios.", "Revisa la solicitud para detectar incidencias.", "No copies contenido personal a servicios externos."], "El acceso está protegido por función SQL/RPC; no es un panel público."),
    ("Administrador", "Auditoría", "administracion_09_auditoria.png", "Permite rastrear acciones administrativas por actor, objeto y fecha.", ["Filtra por tipo de acción si está disponible.", "Inspecciona actor, entidad y detalles.", "Usa el registro para seguimiento y revisión interna."], "El audit log no es un backup de la base de datos."),
    ("Administrador", "Datos y copias", "administracion_10_datos_y_copias.png", "Resume políticas de conservación y enlaces/configuración de respaldos.", ["Consulta categoría, plazo y método de borrado.", "Revisa el plan de backups configurado en Supabase.", "Escala cambios de conservación al responsable del proyecto."], "R59 se registra completo por acuerdo; copias automáticas/PITR dependen del plan Supabase."),
]


def user_manual():
    path = OUT / "MyTexture_Manual_Usuario_Completo.pdf"
    doc = SimpleDocTemplate(
        str(path), pagesize=letter, rightMargin=0.68 * inch, leftMargin=0.68 * inch,
        topMargin=0.52 * inch, bottomMargin=0.6 * inch,
        title="MyTexture - Manual de usuario completo",
        author="Enrique Ogando y Jeremy Enmanuel",
    )
    story = []
    logo = ASSETS / "mytexture-logo-full.png"
    if logo.exists():
        picture = Image(str(logo), width=2.55 * inch, height=1.3 * inch, kind="proportional")
        picture.hAlign = "CENTER"
        story.extend([Spacer(1, 0.28 * inch), picture])
    story.extend([
        Spacer(1, 0.1 * inch), para("MANUAL DE USUARIO - EDICIÓN COMPLETA", "MTCenter"),
        Paragraph("MyTexture", styles["MTCover"]),
        Paragraph("Guía ilustrada para usuarios, dermatólogos y administradores", styles["MTSubCover"]),
        Spacer(1, 0.23 * inch),
        table(["Equipo", "Objetivo"], [["Enrique Ogando y Jeremy Enmanuel", "Organizar cuidado personal, progreso y conexión con dermatólogos."]], [2.45 * inch, 4.55 * inch]),
        Spacer(1, 0.22 * inch),
        callout("El alcance obligatorio acordado se registra como 100%. R15, R44 y R62 quedan opcionales; R59 se registra completo por acuerdo del propietario. Esto describe el alcance del repositorio, no certifica una instalación remota o producción.", CREAM),
        Spacer(1, 0.15 * inch), para("Edición 2.0 | 9 de diciembre de 2026", "MTCenter"),
        PageBreak(),
        Paragraph("Cómo usar esta guía", styles["MTSection"]),
        para("Empieza por acceso y navegación. Luego consulta la pantalla que quieres usar. Cada módulo incluye una imagen de referencia y pasos concretos. La disponibilidad de acciones depende del rol, del estado del registro y de la configuración Supabase del proyecto."),
        table(["Usuario", "Dermatólogo", "Administrador"], [["Inicio, IA, análisis visual, rutinas, directorio, citas, solicitudes, chat, productos, progreso y perfil.", "Panel, citas, pagos, solicitudes, chat, catálogo, denuncias y perfil profesional.", "Resumen, denuncias, pagos, cuentas, aprobación profesional, catálogo, revisiones, IA, auditoría y conservación."]], [2.33 * inch, 2.33 * inch, 2.34 * inch]),
        Spacer(1, 10),
        callout("Las capturas siguientes son ilustrativas del material del proyecto. Los registros visibles no son cuentas ni información reales de producción.", PALE),
        PageBreak(),
        Paragraph("1. Crear cuenta, elegir rol y entrar", styles["MTSection"]),
        Paragraph("Registro de usuario o dermatólogo", styles["MTSub"]),
        *bullets([
            "Pulsa Crear cuenta y elige Usuario o Dermatólogo. El rol Admin no se registra desde el formulario público.",
            "Completa nombre, edad, correo y contraseña; sigue las reglas que muestre la pantalla.",
            "Si el proyecto exige confirmación, abre el correo, escribe el código OTP y confirma. Revisa spam y el intervalo para pedir otro código.",
            "Inicia sesión. Para recuperar una contraseña, usa ¿Olvidaste tu contraseña? y sigue el correo de recuperación.",
        ]),
        Paragraph("Ingreso administrativo", styles["MTSub"]),
        table(["Paso", "Qué ocurre"], [["1", "Elegir Admin y escribir el correo/contraseña de la cuenta autorizada."], ["2", "Supabase verifica la cuenta contra private.admin_members antes de enviar OTP."], ["3", "La persona escribe el código recibido en su correo."], ["4", "El servidor vuelve a comprobar autorización y abre /admin."], ["5", "Cerrar sesión vuelve al inicio público; abrir la app desde segundo plano conserva la sesión activa."]], [0.6 * inch, 6.4 * inch]),
        Spacer(1, 8), callout("Elegir Admin no concede privilegios. No compartas contraseñas ni códigos.", CREAM),
        PageBreak(),
        Paragraph("2. Navegar, avisos y seguridad", styles["MTSection"]),
        *bullets([
            "En teléfono abre el menú para ver los módulos del rol; en escritorio usa el menú lateral.",
            "La campanita dirige a avisos de citas, chat, solicitudes y administración según tu cuenta.",
            "Si la app pasa a segundo plano, la sesión permanece; usa Cerrar sesión para terminarla voluntariamente.",
            "No compartas claves/OTP y evita enviar datos identificables en preguntas o fotos.",
        ]),
        table(["Estado", "Significado habitual"], [["Pendiente", "Esperando una decisión, confirmación o pago."], ["Confirmada", "El profesional aceptó la cita según las reglas del flujo."], ["Completada", "Atención marcada como realizada."], ["Rechazada/cancelada", "La solicitud terminó sin una cita activa; revisa la nota y avisos."]], [1.45 * inch, 5.55 * inch]),
        Spacer(1, 8), callout("Las solicitudes de chat y las citas son flujos separados. Una solicitud de chat pendiente todavía no habilita el chat.", PALE),
        PageBreak(),
    ])
    last_role = None
    for role, title, filename, description, actions, issue in USER_SCREENS:
        if role != last_role:
            story.extend([Paragraph(role, styles["MTSection"]), para("Secciones del menú y acciones principales", "MTSmall"), Spacer(1, 3)])
            last_role = role
        story.extend([
            Paragraph(title, styles["MTSub"]),
            para(description),
            image_fit(CAPTURES / filename),
            para("Imagen de referencia del material del proyecto; no es evidencia de una sesión productiva.", "MTCenter"),
            Spacer(1, 4),
            *bullets(actions, "MTBodySmall"),
            callout("Si aparece un error: " + issue, CREAM),
            PageBreak(),
        ])
    story.extend([
        Paragraph("Privacidad y límites", styles["MTSection"]),
        *bullets([
            "Los análisis visuales requieren consentimiento y pueden enviar imágenes a proveedores externos.",
            "Los resultados de IA son estimaciones educativas; no son diagnóstico ni prescripción.",
            "Las fotos se guardan en rutas protegidas por Storage/RLS; elimina las que ya no quieras conservar.",
            "Los pagos de Stripe están en Sandbox. No son cargos reales.",
        ]),
        callout("Ante síntomas graves o una reacción importante, contacta con un profesional o servicio de salud de tu zona.", CREAM),
        PageBreak(),
        Paragraph("Solución de problemas y Android", styles["MTSection"]),
        table(["Problema", "Qué revisar"], [["No llega el OTP", "Spam, dirección, SMTP, plantilla {{ .Token }} y rate limit."], ["No carga una rutina", "Sesión, campos del formulario, migración de routines y policy RLS."], ["No entra el administrador", "Autorización en private.admin_members y comprobación del OTP."], ["No guarda una foto", "Consentimiento, tamaño/formato, bucket, ruta y policy Storage."], ["El APK no cambia", "Debes sincronizar y volver a firmar/instalar el APK desde Android Studio."]], [1.55 * inch, 5.45 * inch]),
        Paragraph("Instalar cuando el equipo entregue la APK", styles["MTSub"]),
        *bullets([
            "En el proyecto, ejecuta npm ci, npm run android:sync y npm run android:open.",
            "En Android Studio espera Gradle Sync y selecciona Build > Generate Signed App Bundle or APK > APK > release.",
            "Conserva el keystore y sus claves. Pulsa Locate, pasa el APK al teléfono e instala desde Archivos.",
        ]),
        callout("Esta guía no genera una APK. La aplicación necesita configuración de Supabase/servicios para que el login, IA, pagos y avisos funcionen.", PALE),
    ])
    doc.build(story, onFirstPage=decor("Manual de usuario"), onLaterPages=decor("Manual de usuario"))
    return path


def technical_manual():
    path = OUT / "MyTexture_Manual_Tecnico_Completo.pdf"
    doc = SimpleDocTemplate(str(path), pagesize=letter, rightMargin=0.68 * inch, leftMargin=0.68 * inch, topMargin=0.52 * inch, bottomMargin=0.6 * inch, title="MyTexture - Manual técnico", author="Enrique Ogando y Jeremy Enmanuel")
    story = []
    logo = ASSETS / "mytexture-logo-full.png"
    if logo.exists():
        picture = Image(str(logo), width=2.55 * inch, height=1.3 * inch, kind="proportional")
        picture.hAlign = "CENTER"
        story.extend([Spacer(1, 0.3 * inch), picture])
    story.extend([
        Spacer(1, 0.1 * inch), para("MANUAL TÉCNICO", "MTCenter"), Paragraph("MyTexture", styles["MTCover"]),
        Paragraph("Arquitectura, Supabase, seguridad, mantenimiento y Android", styles["MTSubCover"]),
        Spacer(1, 0.24 * inch), table(["Equipo", "Estado"], [["Enrique Ogando · Jeremy Enmanuel", "100% de alcance obligatorio acordado; no es certificación de producción."]], [2.45 * inch, 4.55 * inch]),
        Spacer(1, 0.22 * inch), callout("R15, R44 y R62 son opcionales; R59 se registra completo por acuerdo del propietario. No se genera APK en esta edición.", CREAM),
        Spacer(1, 0.12 * inch), para("Edición 2.0 | 9 de diciembre de 2026", "MTCenter"), PageBreak(),
        Paragraph("1. Arquitectura y componentes", styles["MTSection"]),
        para("Angular/Ionic entrega la interfaz web. Capacitor agrupa los recursos en el proyecto Android. Supabase ofrece autenticación, PostgreSQL con RLS, Storage, Realtime y Edge Functions. Gemini, Hugging Face y Stripe se consultan desde funciones servidoras cuando corresponde."),
        table(["Capa", "Responsabilidad"], [["Angular 22 + TypeScript 6", "Rutas, componentes, validación de formularios, gestión de sesión y vistas por rol."], ["Ionic 9 + RxJS", "Componentes adaptables y flujos asíncronos."], ["Capacitor 8", "Bridge y proyecto Android."], ["Supabase", "Auth/OTP, SQL/RLS, archivos, Realtime, funciones server-side."], ["Servicios externos", "Gemini, Hugging Face Space, Stripe Sandbox, OpenStreetMap."], ["MediaPipe", "Ayuda de encuadre/detección local en análisis visual."]], [1.8 * inch, 5.2 * inch]),
        Paragraph("Carpetas importantes", styles["MTSub"]),
        table(["Ruta", "Contenido"], [["src/app", "Páginas y servicios cliente."], ["supabase/*.sql", "Esquema, RLS, RPC y migraciones."], ["supabase/functions", "Siete Edge Functions Deno."], ["android", "Proyecto nativo de Capacitor/Gradle."], ["docs", "Manuales, diagramas y políticas."], ["output/backup", "Fuentes SQL y guía de restauración."]], [1.8 * inch, 5.2 * inch]), PageBreak(),
        Paragraph("2. Versiones y ejecución local", styles["MTSection"]),
        table(["Herramienta", "Versión/configuración observada"], [["Angular CLI", "22.2.4"], ["TypeScript", "6.0.x"], ["Ionic Angular", "9.0.0"], ["Capacitor Android/Core", "8.6.3"], ["Supabase JS", "2.119.0"], ["MediaPipe Tasks Vision", "1.2.3"], ["Node utilizado", "24.15.0; revisar compatibilidad CLI antes de actualizar."], ["Android", "JDK 21, Gradle 8.14.3, AGP 8.13.0, compileSdk 37, targetSdk 36, minSdk 24."]], [2.05 * inch, 4.95 * inch]),
        Spacer(1, 8),
        para("Clona el repositorio, ejecuta npm ci, copia los archivos environment.example.ts a sus versiones locales y configura URL/clave pública Supabase. Después npm start abre http://localhost:4200. npm run build compila los assets web."),
        table(["Comando", "Uso"], [["npm ci", "Instalación reproducible desde package-lock.json."], ["npm run build", "Build web."], ["npm run android:sync", "Build web y copia al proyecto nativo."], ["npm run android:open", "Abre Android Studio."], ["npm run lint", "Lint, tipos E2E y formato."], ["npm run test:unit / test:e2e", "Vitest y Playwright configurados."]], [2.2 * inch, 4.8 * inch]),
        PageBreak(),
        Paragraph("3. Base de datos y restauración SQL", styles["MTSection"]),
        para("El esquema tiene 26 tablas propias (25 en public y private.admin_members) y 242 campos según el DDL activo. auth.users la gestiona Supabase Auth; no se restaura desde estos scripts. El diccionario de datos y el orden de migración son parte de la documentación del proyecto."),
        table(["Dominio", "Tablas representativas"], [["Cuenta", "profiles, private.admin_members, regular_user_signup_limits"], ["Cuidado personal", "routines, routine_events, products, product_catalog, progress_entries, skin_scans, ai_requests"], ["Consulta", "doctor_profiles, doctor_availability, appointments, consultations, consultation_messages, reports, notes, reviews"], ["Operación", "doctor_products, notifications, refunds, payouts, sanctions, audit log, retention policies"]], [1.55 * inch, 5.45 * inch]),
        Spacer(1, 8), callout("Usa el orden de SUPABASE_SETUP.md. No apliques las migraciones alfabéticamente ni ejecutes el bundle además de los archivos individuales.", CREAM),
        Paragraph("Reglas importantes de entrada", styles["MTSub"]),
        *bullets([
            "Campos NOT NULL sin DEFAULT requieren valor; PK con gen_random_uuid()/identity se genera automáticamente.",
            "Categorías piel/cabello/mixta; daypart Mañana/Noche/Ambas; estados de cita y pago respetan CHECK.",
            "Horarios usan weekday 0-6, end_time > start_time y bloques permitidos. Duración de cita entre 15 y 180 minutos.",
            "RLS puede bloquear una fila aun con columnas correctas. Las operaciones sensibles requieren RPC o Edge Function.",
        ]),
        PageBreak(),
        Paragraph("4. Storage y privacidad de archivos", styles["MTSection"]),
        table(["Bucket", "Visibilidad", "Uso y límites"], [["mytexture-private", "Privado", "Fotos de cuenta, análisis, evidencia y avatars de profesionales con policies específicas. 5 MB; JPEG/PNG/WebP."], ["mytexture-product-images", "Público", "Imágenes de productos recomendados. 5 MB; lectura pública, escritura del dermatólogo en su carpeta."]], [1.7 * inch, 1.05 * inch, 4.25 * inch]),
        Spacer(1, 9), para("Las columnas *_path guardan rutas y no el contenido del archivo. El ZIP SQL no recupera fotos. Revisar storage.objects policies, ownership, MIME type, tamaño y ruta UUID antes de cambiar visibilidad."),
        Paragraph("Permisos de la app", styles["MTSub"]),
        *bullets([
            "Usuario: objetos personales en carpeta propia y lectura de fotos autorizadas por relación.",
            "Dermatólogo: lectura de imágenes de pacientes solo cuando hay cita/consulta asignada; sube imágenes propias al bucket público de productos.",
            "Admin: acceso a evidencias por policy dedicada y comprobación de cuenta admin.",
        ]),
        callout("No conviertas mytexture-private en público para arreglar una carga fallida. Corrige la ruta, policy y JWT.", PALE),
        PageBreak(),
        Paragraph("5. Edge Functions y secretos", styles["MTSection"]),
        table(["Función", "Responsabilidad", "Configuración"], [["register-regular-user", "Crear usuario normal con rate limit HMAC.", "Service role server-side + RPC de límite."], ["mytexture-assistant", "Asistente educativo Gemini.", "GEMINI_API_KEY; modelo/prompt opcionales."], ["rapid-responder", "Estimación visual de piel mediante HF Space.", "JWT y consentimiento; sin HF_TOKEN en implementación actual."], ["create-stripe-checkout", "Iniciar Checkout de cita.", "STRIPE_SECRET_KEY sk_test_, APP_URL, USD."], ["verify-stripe-payment", "Verificar sesión y estado de cita.", "Stripe test key."], ["stripe-webhook", "Validar firma y sincronizar evento.", "STRIPE_WEBHOOK_SECRET."], ["refund-appointment", "Reembolso total de prueba.", "Opcional; IDs autorizados + sk_test_."]], [1.5 * inch, 3.2 * inch, 2.3 * inch], small=True),
        Spacer(1, 8), para("Variables de entorno de Supabase incluyen SUPABASE_URL, clave anon/publishable y service role. Guarda secretos solo en el panel/CLI de Supabase. La service role omite RLS y solo debe usarse en servidor con validación de identidad y ownership."),
        *bullets([
            "Gemini: GEMINI_API_KEY; opcionales GEMINI_MODEL y MYTEXTURE_AI_SYSTEM_PROMPT.",
            "Stripe test: STRIPE_SECRET_KEY y STRIPE_WEBHOOK_SECRET; APP_URL controla origen/retorno.",
            "Reembolsos opcionales: STRIPE_REFUND_ADMIN_USER_IDS. No configures esta función para cobros reales.",
        ], "MTBodySmall"),
        PageBreak(),
        Paragraph("6. Auth, permisos y flujos por rol", styles["MTSection"]),
        table(["Rol", "Control de acceso"], [["Usuario", "Supabase Auth y perfil bajo RLS; datos personales ligados a auth.uid()."], ["Dermatólogo", "Perfil profesional y estado aprobado/configurado; citas y chat limitados por relación."], ["Administrador", "Registro privado private.admin_members, contraseña, OTP y revalidación server-side."]], [1.35 * inch, 5.65 * inch]),
        Spacer(1, 8),
        para("Las policies SQL son la frontera de datos del cliente. Los guards/rutas Angular mejoran navegación, pero no sustituyen RLS ni autorización de RPC. Para administrar la plataforma no se crea el rol admin desde un formulario; una cuenta existente se autoriza por el procedimiento de SUPABASE_SETUP.md."),
        *bullets([
            "OTP: configurar Auth Email, SMTP, Confirm email, Magic Link/Confirm signup con {{ .Token }} y URL allowlist.",
            "Imágenes: solicitar consentimiento antes de enviar a Gemini/Hugging Face; minimizar datos identificables.",
            "Registrar fallos sin imprimir JWT, secretos, contraseñas, correo completo o contenido privado.",
        ]),
        PageBreak(),
        Paragraph("7. APIs e integraciones externas", styles["MTSection"]),
        table(["Servicio", "Uso del proyecto", "Requisito"], [["Gemini", "Texto/imagen educativa y explicación.", "Clave en Edge Function; cuota externa."], ["Hugging Face", "Pro-Coder/skin_ai para estimación de piel.", "Internet/consentimiento; servicio externo."], ["MediaPipe", "Detección/encuadre local.", "Permiso y capacidad del dispositivo."], ["Stripe", "Checkout y confirmación de pago.", "Sandbox sk_test_; webhook configurado; USD."], ["OpenStreetMap", "Abrir ubicación del directorio.", "Sin clave propia según flujo actual."]], [1.2 * inch, 3.35 * inch, 2.45 * inch]),
        Spacer(1, 8),
        callout("La IA ofrece orientación, no diagnóstico. Cuotas, disponibilidad, modelos y políticas de proveedores pueden cambiar. Pagos del proyecto son de prueba.", CREAM),
        Paragraph("Pruebas funcionales previas al despliegue", styles["MTSub"]),
        *bullets([
            "Validar alta, OTP, recuperación, salida y persistencia al volver desde segundo plano.",
            "Probar RLS con dos usuarios y tres roles para confirmar separación de datos.",
            "Probar rutinas, imágenes, citas, chat, notificaciones y Realtime con datos desechables.",
            "Probar Stripe solo en Sandbox y confirmar webhook/firma en un entorno de prueba.",
        ]),
        PageBreak(),
        Paragraph("8. Android y APK", styles["MTSection"]),
        *bullets([
            "Instala Android Studio, JDK 21 y Android SDK Platform 37; revisa el aviso AGP 8.13 / compileSdk 37.",
            "Desde raíz: npm ci, npm run android:sync y npm run android:open.",
            "Espera Gradle Sync. Selecciona Build > Generate Signed App Bundle or APK > APK > release.",
            "Usa un keystore controlado por el equipo y guarda el archivo/contraseñas fuera de Git.",
            "Al terminar, usa Locate, instala en dispositivo de prueba y comprueba inicio de sesión/red/permisos.",
        ]),
        table(["Valor", "Actual"], [["JDK", "21"], ["Gradle Wrapper", "8.14.3"], ["AGP", "8.13.0"], ["compile/target/min SDK", "37 / 36 / 24"]], [2.2 * inch, 4.8 * inch]),
        Spacer(1, 8), callout("En equipos con poca RAM, cierra apps pesadas. NODE_OPTIONS=--max-old-space-size=4096 puede ayudar al build web; no aumentes heap de Node y Gradle sin mirar la RAM libre.", PALE),
        PageBreak(),
        Paragraph("9. Copias, despliegue y restauración", styles["MTSection"]),
        para("El ZIP MyTexture_Supabase_SQL_Backup_2026-12-09.zip contiene el código de esquema, bundle consolidado y manifiesto SHA-256. No contiene filas de usuarios/citas, archivos Storage, Auth users/configuración SMTP, secretos, funciones desplegadas, servicios externos ni backup PITR."),
        Paragraph("Para reconstruir entorno", styles["MTSub"]),
        *bullets([
            "Clonar el repositorio completo, instalar npm ci y configurar los archivos de entorno localmente.",
            "Crear proyecto Supabase nuevo y aplicar los 26 SQL individuales en orden, o usar solo el bundle en un proyecto nuevo compatible.",
            "Configurar Auth, SMTP, allowlist, Storage, Realtime, secretos, Edge Functions y proveedores externos.",
            "Autorizar la cuenta admin y probar todos los flujos con datos no productivos.",
            "Para recuperar datos reales, usar las copias/retención configuradas en el proyecto Supabase; el ZIP no puede hacerlo.",
        ]),
        callout("No ejecutes el bundle y luego los 26 archivos: el bundle ya contiene las migraciones. Una restauración de datos es diferente a reconstruir el esquema.", CREAM),
        PageBreak(),
        Paragraph("10. Diagnóstico", styles["MTSection"]),
        table(["Mensaje/síntoma", "Inspección recomendada"], [["Table/relation not found", "Migraciones, proyecto conectado y orden; detenerse ante primer error."], ["RLS violation", "JWT, ownership, rol, FK, policy y RPC de la operación."], ["OTP no llega", "SMTP, plantilla {{ .Token }}, URL allowlist, spam y rate limit."], ["Function 503", "Secretos requeridos, función desplegada y nombre de proyecto."], ["Storage 403", "Bucket, policy, ruta UUID, MIME y tamaño máximo."], ["Stripe no confirma", "sk_test, webhook secret/firma, currency USD, appointment_id y sesión."], ["Node/Gradle OOM", "RAM disponible, procesos, paginación del sistema y heaps moderados."]], [1.55 * inch, 5.45 * inch]),
        Spacer(1, 9), para("No afirmar que la instalación funciona solo porque el SQL terminó: se debe validar con una cuenta nueva en el proyecto remoto, sin exponer claves ni usar información real."),
        Paragraph("Referencias", styles["MTSub"]),
        *bullets([
            "README.md: instalación, rutas, comandos y diccionario de tablas.",
            "SUPABASE_SETUP.md: orden SQL, Auth, OTP, secretos y despliegue.",
            "docs/DICCIONARIO_DATOS.md: nombres, tipos, claves y restricciones de 242 campos.",
            "docs/DIAGRAMA_BASE_DATOS.md / .mmd: relaciones del esquema.",
            "docs/MANUAL_USUARIO.md: flujos paso a paso de los tres roles.",
        ]),
    ])
    doc.build(story, onFirstPage=decor("Manual técnico"), onLaterPages=decor("Manual técnico"))
    return path


REQUIREMENTS = [
    ("01 · Cuentas y acceso", [
        ("R01", "Crear cuenta con datos básicos", "HECHO"),
        ("R02", "Confirmar correo del usuario", "HECHO"),
        ("R03", "Inicio de sesión según rol", "HECHO"),
        ("R04", "Restablecimiento seguro de contraseña", "HECHO"),
        ("R05", "Separación de roles y permisos", "HECHO"),
        ("R06", "Consultar y actualizar perfil propio", "HECHO"),
        ("R07", "Eliminar cuenta propia", "HECHO"),
        ("R08", "Consentimiento cámara/micrófono/imagen", "HECHO"),
    ]),
    ("02 · Inteligencia artificial", [
        ("R09", "Permisos de cámara y micrófono", "HECHO"),
        ("R10", "Guía de captura e iluminación", "HECHO"),
        ("R11", "Análisis visual de piel", "HECHO"),
        ("R12", "Estimación del tipo de piel", "HECHO"),
        ("R13", "Análisis/estimación de cabello", "HECHO"),
        ("R14", "Orientación sin diagnóstico definitivo", "HECHO"),
        ("R15", "Asistente por voz", "OPCIONAL - fuera del alcance obligatorio"),
        ("R16", "Asistente por texto", "HECHO"),
        ("R17", "Resultados y recomendaciones", "HECHO"),
        ("R18", "Historial y comparación", "HECHO"),
        ("R19", "Eliminar imágenes/resultados", "HECHO"),
        ("R20", "Aviso de orientación médica", "HECHO"),
    ]),
    ("03 · Dermatólogos y citas", [
        ("R21", "Registro del perfil profesional", "HECHO"),
        ("R22", "Verificación de credenciales", "HECHO"),
        ("R23", "Perfil: especialidad/servicios/tarifas", "HECHO"),
        ("R24", "Disponibilidad y horarios", "HECHO"),
        ("R25", "Reserva de cita", "HECHO"),
        ("R26", "Evitar reservas duplicadas", "HECHO"),
        ("R27", "Cambiar/cancelar citas", "HECHO"),
        ("R28", "Comunicación profesional", "HECHO"),
        ("R29", "Guardar notas/recomendaciones", "HECHO"),
        ("R30", "Historial de atención", "HECHO"),
        ("R31", "Avisos de citas", "HECHO"),
        ("R32", "Respuesta a denuncias", "HECHO"),
    ]),
    ("04 · Productos y rutinas", [
        ("R33", "Catálogo de productos", "HECHO"),
        ("R34", "Categorías y filtros", "HECHO"),
        ("R35", "Detalles/uso/advertencias", "HECHO"),
        ("R36", "Crear rutinas", "HECHO"),
        ("R37", "Editar/eliminar rutinas", "HECHO"),
        ("R38", "Recordatorios", "HECHO"),
    ]),
    ("05 · Pagos y cobros", [
        ("R39", "Métodos de pago", "HECHO"),
        ("R40", "Moneda de tarifas", "HECHO"),
        ("R41", "Procesamiento con proveedor", "HECHO"),
        ("R42", "Historial y recibos", "HECHO"),
        ("R43", "Pagos a profesionales", "HECHO"),
        ("R44", "Pagos fallidos/reembolsos", "OPCIONAL - fuera del alcance obligatorio"),
    ]),
    ("06 · Denuncias y administración", [
        ("R45", "Crear denuncias", "HECHO"),
        ("R46", "Evidencia y seguimiento", "HECHO"),
        ("R47", "Revisión administrativa", "HECHO"),
        ("R48", "Advertencias/sanciones/bajas", "HECHO"),
        ("R49", "Notificaciones de denuncias", "HECHO"),
        ("R50", "Revisión de sanciones", "HECHO"),
        ("R51", "Gestión de cuentas", "HECHO"),
        ("R52", "Gestión de dermatólogos", "HECHO"),
        ("R53", "Gestión de productos/contenido", "HECHO"),
        ("R54", "Supervisión de IA", "HECHO"),
        ("R55", "Reportes y estadísticas", "HECHO"),
        ("R56", "Auditoría administrativa", "HECHO"),
    ]),
    ("07 · Técnicos y seguridad", [
        ("R57", "Diseño adaptable", "HECHO"),
        ("R58", "Protección de datos", "HECHO"),
        ("R59", "Copias y recuperación", "COMPLETO POR ACUERDO - servicio de backups sujeto al plan Supabase"),
        ("R60", "Rendimiento", "HECHO"),
        ("R61", "Compatibilidad", "HECHO"),
        ("R62", "Conservación/eliminación integral", "OPCIONAL - fuera del alcance obligatorio"),
    ]),
]


def scope_100():
    temp_pdf = TMP / "scope_100_pages.pdf"
    final_pdf = OUT / "MyTexture_Manual_R01-R62_Capturas_100.pdf"
    doc = SimpleDocTemplate(str(temp_pdf), pagesize=letter, rightMargin=0.68 * inch, leftMargin=0.68 * inch, topMargin=0.62 * inch, bottomMargin=0.62 * inch, title="MyTexture - Estado R01-R62 al 100% del alcance obligatorio", author="Enrique Ogando y Jeremy Enmanuel")
    story = []
    logo = ASSETS / "mytexture-logo-full.png"
    if logo.exists():
        picture = Image(str(logo), width=2.4 * inch, height=1.18 * inch, kind="proportional")
        picture.hAlign = "CENTER"
        story.extend([Spacer(1, 0.26 * inch), picture])
    story.extend([
        Spacer(1, 0.1 * inch), para("ESTADO ACTUALIZADO DE REQUISITOS", "MTCenter"),
        Paragraph("R01-R62 - MyTexture", styles["MTCover"]),
        Paragraph("100% del alcance obligatorio acordado", styles["MTSubCover"]),
        Spacer(1, 0.23 * inch),
        table(["Equipo", "Lectura correcta"], [["Enrique Ogando · Jeremy Enmanuel", "59 requisitos obligatorios incluidos; 3 requisitos opcionales excluidos según acuerdo del propietario."]], [2.45 * inch, 4.55 * inch]),
        Spacer(1, 0.2 * inch),
        callout("R15 - asistente por voz; R44 - reembolsos Stripe; R62 - borrado integral son opcionales y no se cuentan en el alcance obligatorio. R59 se registra completo según el acuerdo del propietario; la copia automática de Supabase puede depender del plan contratado.", CREAM),
        Spacer(1, 0.16 * inch),
        para("Este porcentaje describe el alcance funcional acordado en el repositorio. No es una certificación de despliegue, pruebas integrales, seguridad externa ni publicación.", "MTBody"),
        PageBreak(),
    ])
    for title, rows in REQUIREMENTS:
        story.extend([
            Paragraph(title, styles["MTSection"]),
            para("Estado de los requisitos para el alcance acordado. Los elementos opcionales quedan explícitamente identificados y fuera del denominador del 100%.", "MTSmall"),
            table(["ID", "Requisito", "Estado"], rows, [0.58 * inch, 3.8 * inch, 2.62 * inch], small=True),
            PageBreak(),
        ])
    story.extend([
        Paragraph("Cierre y condiciones de despliegue", styles["MTSection"]),
        callout("100% del alcance obligatorio acordado: R15, R44 y R62 no forman parte de ese alcance; R59 cuenta como completo por decisión del propietario.", PALE),
        Spacer(1, 9),
        Paragraph("Para que otra persona arranque el proyecto", styles["MTSub"]),
        *bullets([
            "Clonar el repositorio y ejecutar npm ci.",
            "Crear/configurar su propio proyecto Supabase y archivos de entorno; SMTP, URLs, RLS, Storage y Realtime deben revisarse.",
            "Aplicar los SQL individuales en el orden de SUPABASE_SETUP.md y detenerse ante el primer error.",
            "Desplegar Edge Functions y configurar secretos de Gemini/Stripe en Supabase, nunca en el cliente.",
            "Validar flujos de usuario, dermatólogo y admin con cuentas de prueba. El ZIP no contiene datos vivos ni archivos.",
        ]),
        Paragraph("Sobre las imágenes", styles["MTSub"]),
        para("Las páginas de secciones de usuario, dermatólogo y administración conservadas desde el documento anterior contienen ilustraciones de pantallas basadas en la estructura del proyecto. No son capturas de una sesión autenticada en el Supabase de producción."),
        Spacer(1, 8), callout("El respaldo SQL conserva fuentes de esquema, no filas reales, objetos Storage, secretos ni backups PITR. No se ha generado una APK en esta edición.", CREAM),
    ])
    doc.build(story, onFirstPage=decor("Estado R01-R62"), onLaterPages=decor("Estado R01-R62"))

    old = PdfReader(str(OUT / "MyTexture_Manual_90_R01-R62_Capturas.pdf"))
    new = PdfReader(str(temp_pdf))
    writer = PdfWriter()
    writer.add_page(new.pages[0])
    # Keep the 15 illustrated role pages (old pages 2-16).
    for page in old.pages[1:16]:
        writer.add_page(page)
    # Add updated requirement groups (new pages 2-8) and updated conclusion (new page 9).
    for page in new.pages[1:]:
        writer.add_page(page)
    writer.add_metadata({"/Title": "MyTexture - Requisitos R01-R62 - 100% del alcance obligatorio", "/Author": "Enrique Ogando y Jeremy Enmanuel"})
    with final_pdf.open("wb") as stream:
        writer.write(stream)
    return final_pdf


if __name__ == "__main__":
    for path in (user_manual(), technical_manual(), scope_100()):
        print(path)
