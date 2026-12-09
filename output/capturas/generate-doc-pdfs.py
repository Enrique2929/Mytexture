from pathlib import Path
from html import escape
from reportlab.lib import colors
from reportlab.lib.enums import TA_CENTER, TA_LEFT
from reportlab.lib.pagesizes import letter, A3, landscape
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
from reportlab.lib.units import inch
from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer, PageBreak, Image, Table, TableStyle, KeepTogether
from reportlab.pdfgen import canvas as pdfcanvas
from reportlab.pdfbase.pdfmetrics import stringWidth
from reportlab.lib.utils import ImageReader
from PIL import Image as PILImage
import io, os

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "output" / "pdf"
CAPS = ROOT / "output" / "capturas" / "nuevas"
ASSETS = ROOT / "src" / "assets"
OUT.mkdir(parents=True, exist_ok=True)
DARK = colors.HexColor("#12373F")
TEAL = colors.HexColor("#138A99")
PALE = colors.HexColor("#E9F4F3")
CREAM = colors.HexColor("#F7F1E8")
MIST = colors.HexColor("#F1F6F5")
INK = colors.HexColor("#24343A")
MUTED = colors.HexColor("#62767B")
LINE = colors.HexColor("#D8E3E2")
PINK = colors.HexColor("#D68F87")
WHITE = colors.white

styles = getSampleStyleSheet()
styles.add(ParagraphStyle(name="CoverTitle", parent=styles["Title"], fontName="Helvetica-Bold", fontSize=30, leading=35, textColor=DARK, alignment=TA_CENTER, spaceAfter=9))
styles.add(ParagraphStyle(name="CoverSub", parent=styles["Normal"], fontName="Helvetica", fontSize=13, leading=19, textColor=MUTED, alignment=TA_CENTER))
styles.add(ParagraphStyle(name="Section", parent=styles["Heading1"], fontName="Helvetica-Bold", fontSize=18, leading=22, textColor=DARK, spaceAfter=8))
styles.add(ParagraphStyle(name="Sub", parent=styles["Heading2"], fontName="Helvetica-Bold", fontSize=11.2, leading=14, textColor=TEAL, spaceBefore=4, spaceAfter=4))
styles.add(ParagraphStyle(name="BodyMT", parent=styles["BodyText"], fontName="Helvetica", fontSize=9, leading=12.1, textColor=INK, spaceAfter=4))
styles.add(ParagraphStyle(name="SmallMT", parent=styles["BodyText"], fontName="Helvetica", fontSize=7.8, leading=10, textColor=MUTED, spaceAfter=2))
styles.add(ParagraphStyle(name="Callout", parent=styles["BodyText"], fontName="Helvetica-Bold", fontSize=9.2, leading=12.5, textColor=DARK))
styles.add(ParagraphStyle(name="TableHeadMT", parent=styles["BodyText"], fontName="Helvetica-Bold", fontSize=8, leading=10, textColor=WHITE))
styles.add(ParagraphStyle(name="TableCellMT", parent=styles["BodyText"], fontName="Helvetica", fontSize=7.6, leading=9.5, textColor=INK))
styles.add(ParagraphStyle(name="FooterMT", parent=styles["Normal"], fontName="Helvetica", fontSize=7.5, leading=9, textColor=MUTED))
styles.add(ParagraphStyle(name="CenterSmall", parent=styles["SmallMT"], alignment=TA_CENTER))

def para(text, style="BodyMT"):
    return Paragraph(escape(text).replace("\n", "<br/>"), styles[style])

def rich(text, style="BodyMT"):
    return Paragraph(text, styles[style])

def bullets(items):
    return [Paragraph("• " + escape(x), styles["BodyMT"]) for x in items]

def callout(text, width=7.15*inch, fill=PALE):
    tbl = Table([[rich(text, "Callout")]], colWidths=[width])
    tbl.setStyle(TableStyle([
        ("BACKGROUND",(0,0),(-1,-1),fill),("BOX",(0,0),(-1,-1),0.6,LINE),
        ("LEFTPADDING",(0,0),(-1,-1),10),("RIGHTPADDING",(0,0),(-1,-1),10),
        ("TOPPADDING",(0,0),(-1,-1),8),("BOTTOMPADDING",(0,0),(-1,-1),8),
    ]))
    return tbl

def section(title):
    return Paragraph(title, styles["Section"])

def sub(title):
    return Paragraph(title, styles["Sub"])

def image_flow(path, width=6.6*inch, height=3.25*inch):
    p = Path(path)
    if not p.exists():
        return para("Captura de referencia no disponible.", "SmallMT")
    img = Image(str(p))
    scale = min(width / img.imageWidth, height / img.imageHeight)
    img.drawWidth = img.imageWidth * scale
    img.drawHeight = img.imageHeight * scale
    img.hAlign = "CENTER"
    return img

def table(headers, rows, widths):
    data = [[rich(x, "TableHeadMT") for x in headers]]
    for row in rows:
        data.append([para(str(x), "TableCellMT") for x in row])
    t = Table(data, colWidths=widths, repeatRows=1, hAlign="LEFT")
    t.setStyle(TableStyle([
        ("BACKGROUND",(0,0),(-1,0),DARK),("GRID",(0,0),(-1,-1),0.4,LINE),
        ("VALIGN",(0,0),(-1,-1),"TOP"),("LEFTPADDING",(0,0),(-1,-1),6),
        ("RIGHTPADDING",(0,0),(-1,-1),6),("TOPPADDING",(0,0),(-1,-1),5),
        ("BOTTOMPADDING",(0,0),(-1,-1),5),("ROWBACKGROUNDS",(0,1),(-1,-1),[WHITE,MIST]),
    ]))
    return t

def page_decor(c, doc):
    c.saveState()
    w, h = letter
    if doc.page > 1:
        c.setFillColor(DARK)
        c.rect(0, h-0.16*inch, w, 0.16*inch, stroke=0, fill=1)
        c.setFillColor(MUTED)
        c.setFont("Helvetica", 7.5)
        c.drawString(doc.leftMargin, 0.35*inch, "MyTexture  •  Manual de usuario  •  Edición 1.0")
        c.drawRightString(w-doc.rightMargin, 0.35*inch, f"{doc.page}")
    c.restoreState()

def user_manual():
    pdf = OUT / "MyTexture_Manual_Usuario_Completo.pdf"
    doc = SimpleDocTemplate(str(pdf), pagesize=letter, rightMargin=0.68*inch, leftMargin=0.68*inch, topMargin=0.55*inch, bottomMargin=0.62*inch, title="MyTexture — Manual de usuario", author="Enrique Ogando y Jeremy Enmanuel")
    story = []
    logo = ASSETS / "mytexture-logo-full.png"
    if logo.exists():
        im = Image(str(logo), width=2.45*inch, height=1.2*inch, kind="proportional")
        im.hAlign = "CENTER"
        story += [Spacer(1,0.42*inch), im]
    story += [Spacer(1,0.2*inch), para("MANUAL DE USUARIO", "CenterSmall"), Spacer(1,0.08*inch)]
    story += [Paragraph("MyTexture", styles["CoverTitle"]), Paragraph("Guía completa para usuarios, dermatólogos y administración", styles["CoverSub"]), Spacer(1,0.32*inch)]
    team = Table([[para("EQUIPO", "CenterSmall")],[Paragraph("Enrique Ogando  ·  Jeremy Enmanuel", styles["CoverSub"])]], colWidths=[6.8*inch])
    team.setStyle(TableStyle([("BACKGROUND",(0,0),(-1,-1),CREAM),("BOX",(0,0),(-1,-1),0.7,LINE),("TOPPADDING",(0,0),(-1,-1),10),("BOTTOMPADDING",(0,0),(-1,-1),10)]))
    story += [team, Spacer(1,0.35*inch), callout("MyTexture organiza rutinas de cuidado, seguimiento personal y contacto con dermatólogos. La inteligencia artificial ofrece información orientativa: no diagnostica ni sustituye la valoración profesional.", fill=PALE), Spacer(1,0.25*inch), para("Edición 1.0  |  9 de diciembre de 2026", "CenterSmall"), PageBreak()]

    story += [section("1. Crear cuenta y entrar"), sub("Registro de usuario o dermatólogo")]
    story += bullets(["Abre la app y pulsa Crear cuenta. Selecciona Usuario o Dermatólogo; Admin no se registra desde este formulario.", "Completa el nombre, edad, correo y contraseña. Usa una contraseña propia y segura; no la compartas.", "Si Supabase pide confirmar el correo, revisa la bandeja de entrada y Spam. Introduce el código y vuelve a iniciar sesión.", "Si no llega el correo, comprueba la dirección, SMTP del proyecto y espera el intervalo de reenvío que presenta la app.", "Para recuperar la contraseña, abre ¿Olvidaste tu contraseña? y sigue el flujo de email."])
    story += [sub("Acceso de administración")]
    story += [table(["Paso","Qué ocurre"], [["1","La persona elige Admin y proporciona el correo y contraseña de una cuenta previamente autorizada."],["2","El backend consulta la lista privada de administradores. Elegir Admin no concede permisos."],["3","Solo una cuenta autorizada recibe el código OTP en su correo."],["4","Al verificar el código, la autorización se comprueba otra vez y se abre el panel /admin."]],[0.55*inch,6.25*inch]), Spacer(1,8), callout("El código es de un solo uso. No lo envíes por chat ni lo compartas con otra persona.", fill=CREAM), PageBreak()]

    story += [section("2. Inicio, menú y avisos"), para("Al iniciar sesión se abre el área del rol elegido. En teléfonos, pulsa el botón de menú para desplegar la navegación. La campanita reúne avisos de citas, solicitudes, chat y administración.", "BodyMT"), image_flow(CAPS / "usuario-solicitudes-aceptadas.png", 6.6*inch, 3.4*inch), para("Captura de referencia de la interfaz. Los textos y registros visibles pueden ser demostrativos.", "CenterSmall"), Spacer(1,5)]
    story += [table(["Rol","Apartados visibles"], [["Usuario","Inicio, Análisis IA, Análisis visual, Mis rutinas, Dermatólogos, Mis citas, Solicitudes, Chat, Mis productos y Mi progreso."],["Dermatólogo","Panel profesional, Citas, Pagos, Solicitudes, Chat, Catálogo, Denuncias y Perfil."],["Administrador","Resumen, Denuncias, Pagos, Cuentas, Dermatólogos, Productos, Revisiones, Supervisión IA, Auditoría, Datos y copias."]],[1.2*inch,5.6*inch]), PageBreak()]

    story += [section("3. Rutinas, productos y progreso"), sub("Organizar una rutina")]
    story += bullets(["Abre Mis rutinas y elige crear o editar una rutina.", "Escribe un nombre, categoría y pasos. Selecciona frecuencia y horario cuando aparezcan esos campos.", "Guarda y vuelve al listado para marcar pasos, modificar la rutina o eliminarla.", "Si activas recordatorios, concede el permiso. Los avisos son locales; para recibirlos deja la app disponible según lo indique el dispositivo."])
    story += [sub("Registrar progreso y productos")]
    story += bullets(["En Mi progreso, registra las métricas y notas que muestra la pantalla, por ejemplo agua, protector solar y observaciones de piel o cabello.", "En Mis productos agrega nombre, marca, categoría, notas, instrucciones y advertencias disponibles.", "Busca y filtra la colección para revisar o editar un producto. Las recomendaciones compartidas por chat pueden guardarse si el botón aparece.", "Usa fotos en condiciones parecidas si compararás tu seguimiento. El registro no es una medición médica."])
    story += [image_flow(CAPS / "usuario-historial-visual.png", 5.8*inch, 2.4*inch), para("Las capturas de seguimiento son privadas al guardarse en tu historial. Elimina las que ya no necesites.", "CenterSmall"), PageBreak()]

    story += [section("4. Asistente y análisis visual"), sub("Preguntas a la IA")]
    story += bullets(["Abre Análisis IA, escribe una pregunta de cuidado general y evita datos identificables.", "Usa Nuevo chat para separar temas y abre conversaciones anteriores para consultar respuestas guardadas.", "Si no responde, verifica conexión, despliegue de la función y disponibilidad/cuota del proveedor."])
    story += [sub("Analizar una imagen")]
    story += bullets(["Abre Análisis visual y elige piel del rostro o cabello.", "Lee el aviso de privacidad. La foto se envía a un servicio externo solo después del consentimiento solicitado.", "Usa luz uniforme, evita filtros y coloca la zona en el encuadre. MediaPipe puede ayudar con el encuadre en el dispositivo.", "La piel se procesa con un modelo experimental; Gemini explica el resultado. Para cabello, Gemini estima el patrón visible.", "Activa guardar en mi historial antes de enviar si quieres conservar foto y resultado; abre el historial para revisar o eliminar."])
    story += [image_flow(CAPS / "usuario-analisis-visual.png", 6.6*inch, 3.0*inch), para("Las estimaciones pueden equivocarse y no son diagnósticos. Ante síntomas o dudas clínicas, consulta con un dermatólogo.", "CenterSmall"), PageBreak()]

    story += [section("5. Dermatólogo, citas y chat"), sub("Solicitar una cita")]
    story += bullets(["En Dermatólogos, revisa los perfiles y horarios publicados.", "Elige profesional, fecha, hora y duración disponible. Describe brevemente el motivo y revisa el precio y medio de pago.", "Envía la solicitud y consulta su estado en Mis citas. La cita debe cumplir los pasos de pago que aparezcan antes de su aceptación.", "Lee los avisos si el profesional actualiza, acepta o rechaza una solicitud."])
    story += [sub("Iniciar una conversación")]
    story += bullets(["Envía una solicitud de chat desde el perfil con un tema y contexto breve.", "La conversación solo se activa cuando el dermatólogo acepta. Las solicitudes pendientes aparecen en Solicitudes.", "En un chat aceptado puedes intercambiar mensajes y recomendaciones. Denuncia una conversación si es necesario y explica el motivo."])
    story += [image_flow(CAPS / "dermatologo-citas.png", 6.1*inch, 2.55*inch), para("La imagen muestra el área profesional y se incluye como referencia visual.", "CenterSmall"), PageBreak()]

    story += [section("6. Guía del dermatólogo"), sub("Preparar el perfil y disponibilidad")]
    story += bullets(["Abre Perfil y completa nombre público, especialidad, biografía y ubicación.", "Define tarifa, moneda, medio e instrucciones de pago. Publica los horarios y mantenlos actualizados.", "Revisa Citas, Pagos y Solicitudes con frecuencia. La solicitud de chat y la cita son procesos separados.", "Una cita no se acepta mientras el pago requerido aparezca pendiente. En pagos manuales confirma solo cuando recibas el pago.", "Acepta o rechaza solicitudes de chat. Después de aceptar, usa Chat para responder y compartir recomendaciones del catálogo.", "Revisa denuncias vinculadas y agrega una explicación clara cuando la pantalla lo permita."])
    story += [image_flow(CAPS / "dermatologo-solicitudes.png", 6.3*inch, 2.8*inch), para("Las capturas son demostrativas; los nombres, citas y pagos reales dependen del proyecto Supabase conectado.", "CenterSmall"), PageBreak()]

    story += [section("7. Guía de administración"), sub("Acceso protegido")]
    story += [para("Solo la cuenta que el responsable autorizó en la lista privada de Supabase puede usar el panel. El inicio requiere contraseña y OTP por email. Si no llega el código, el administrador del sistema debe revisar Auth, SMTP, plantilla OTP, límites de envío y autorización.", "BodyMT")]
    story += [image_flow(CAPS / "admin-resumen.png", 6.5*inch, 3.3*inch), para("Vista de referencia del resumen de administración.", "CenterSmall"), sub("Secciones")]
    story += [table(["Sección","Uso"], [["Denuncias","Leer el reporte, evidencia permitida y participantes; actualizar el estado y comunicar una resolución."],["Cuentas y dermatólogos","Consultar estados y revisar perfiles profesionales."],["Pagos","Revisar estados vinculados a citas y pagos."],["Productos y revisiones","Gestionar catálogo y solicitudes de revisión de medidas."],["Supervisión IA y auditoría","Inspeccionar consultas permitidas y acciones administrativas registradas."],["Datos y copias","Revisar conservación, retención y enlaces de configuración del proyecto."]],[1.55*inch,5.25*inch]), PageBreak()]

    story += [section("8. Privacidad, seguridad y límites")]
    story += bullets(["No compartas contraseñas, códigos OTP, tokens de sesión ni secretos de proveedor.", "La clave pública de Supabase viaja en el cliente; las claves privilegiadas solo van en Edge Functions.", "Las fotos enviadas a IA requieren consentimiento. Evita incluir rostro completo, documentos, direcciones u otros datos que no hagan falta.", "Los modelos de IA y de análisis visual ofrecen orientación general y pueden equivocarse; no prescriben ni diagnostican.", "Stripe está configurado para pruebas; no es un cobro real. Una función opcional de reembolso no debe usarse como flujo de producción.", "Al cerrar sesión en un dispositivo compartido, confirma que regresaste al inicio público.", "Backups del proyecto, filas de base de datos y objetos de Storage se administran en Supabase. El ZIP del proyecto contiene scripts SQL, no datos de usuarios."])
    story += [callout("Emergencias o síntomas graves: contacta con un profesional o los servicios de salud de tu zona. No esperes la respuesta de una app o de IA.", fill=CREAM), Spacer(1,8), section("9. Solución de problemas")]
    story += [table(["Problema","Qué revisar"], [["No inicia sesión","Correo, contraseña, verificación de email, conexión y URL/clave pública."],["No llega el código","Spam, correo, SMTP Supabase, plantilla de token OTP y límite de reenvíos."],["Admin no entra a /admin","Que la cuenta esté autorizada, OTP válido y RPC de Supabase desplegada."],["Chat no aparece","La solicitud debe ser aceptada por el dermatólogo."],["Rutina, producto o cita da error","Conexión; migraciones y políticas RLS de la versión actual."],["Imagen o IA no carga","Permiso cámara, consentimiento, red, función desplegada, secreto y cuota."],["No llega aviso","Permiso del sistema y comportamiento de la app en segundo plano."],["APK instalado no cambia","Se necesita volver a sincronizar, generar y firmar el APK; editar código no actualiza instalaciones existentes."]],[1.6*inch,5.2*inch]), PageBreak()]

    story += [section("10. Instalar la APK en Android"), para("La APK se generará después de cerrar los cambios del proyecto usando Android Studio. Esta guía no crea una APK.", "BodyMT"), sub("Preparar el paquete desde el proyecto")]
    story += bullets(["En la raíz del repositorio ejecuta npm ci.", "Ejecuta npm run android:sync para compilar la web y copiar los recursos al proyecto nativo.", "Ejecuta npm run android:open y espera el Gradle Sync en Android Studio. Usa JDK 21.", "En Android Studio, abre Build > Generate Signed App Bundle or APK. Selecciona APK, variante release y el keystore del equipo.", "Pulsa Create/Finish y luego Locate cuando Android Studio confirme Build Successful. Conserva en un lugar seguro el keystore y contraseñas.", "Transfiere el APK al teléfono, ábrelo desde Archivos y autoriza la instalación para la fuente escogida. Para publicar ampliamente, revisa la distribución y firma de Play Store."])
    story += [sub("Referencias del proyecto")]
    story += [table(["Documento","Contenido"], [["Manual técnico","Arquitectura, entorno, secretos, seguridad y Android."],["Configuración Supabase","Orden de migraciones, Auth, SMTP y funciones."],["Diagrama de base de datos","Entidades y relaciones lógicas derivadas del SQL."],["Respaldo SQL ZIP","26 scripts, bundle, manifiesto y guía de restauración."]],[1.8*inch,5.0*inch]), Spacer(1,8), callout("MyTexture: aplicación de seguimiento y orientación. Los servicios externos, la disponibilidad del correo y la configuración real dependen del proyecto Supabase del equipo.", fill=PALE)]
    doc.build(story, onFirstPage=page_decor, onLaterPages=page_decor)
    return pdf

def diagram_pdf():
    path = OUT / "MyTexture_Diagrama_Base_Datos.pdf"
    W, H = landscape(A3)
    c = pdfcanvas.Canvas(str(path), pagesize=(W,H))
    c.setTitle("MyTexture — Diagrama lógico de base de datos")
    c.setAuthor("Enrique Ogando y Jeremy Enmanuel")

    def header(title, subline, page):
        c.setFillColor(CREAM); c.rect(0,0,W,H,stroke=0,fill=1)
        c.setFillColor(DARK); c.rect(0,H-104,W,104,stroke=0,fill=1)
        c.setFillColor(WHITE); c.setFont("Helvetica-Bold",24); c.drawString(42,H-53,title)
        c.setFont("Helvetica",10); c.setFillColor(colors.HexColor("#D1E3E1")); c.drawString(44,H-76,subline)
        c.setFillColor(MUTED); c.setFont("Helvetica",8); c.drawRightString(W-40,24,f"MyTexture  ·  esquema lógico basado en SQL  ·  página {page}")

    def box(x,y,w,h,title,lines,color=PALE):
        c.setFillColor(WHITE); c.setStrokeColor(LINE); c.setLineWidth(0.8)
        c.roundRect(x,y,w,h,10,stroke=1,fill=1)
        c.setFillColor(color); c.roundRect(x,y+h-31,w,31,10,stroke=0,fill=1)
        c.rect(x,y+h-31,w,10,stroke=0,fill=1)
        c.setFillColor(DARK); c.setFont("Helvetica-Bold",8.2 if len(title) > 24 else 10.5); c.drawString(x+10,y+h-20,title)
        c.setFillColor(INK); c.setFont("Helvetica",8)
        ty=y+h-46
        for line in lines:
            c.drawString(x+10,ty,line[:42]); ty-=12

    def arrow(x1,y1,x2,y2,label):
        c.setStrokeColor(TEAL); c.setFillColor(TEAL); c.setLineWidth(0.8)
        c.line(x1,y1,x2,y2)
        ang=__import__("math").atan2(y2-y1,x2-x1)
        a=5
        p=c.beginPath(); p.moveTo(x2,y2)
        p.lineTo(x2-a*__import__("math").cos(ang-0.5),y2-a*__import__("math").sin(ang-0.5))
        p.lineTo(x2-a*__import__("math").cos(ang+0.5),y2-a*__import__("math").sin(ang+0.5))
        p.close(); c.drawPath(p,stroke=0,fill=1)
        if label:
            c.setFillColor(MUTED); c.setFont("Helvetica",6.7); c.drawCentredString((x1+x2)/2,(y1+y2)/2+4,label)

    header("MyTexture · Modelo de datos principal","Relaciones principales declaradas en supabase/schema.sql y migraciones activas. PK = clave primaria; FK = clave foránea.",1)
    cw, ch = 164, 95
    coords = {
      "auth.users":(35,610),"profiles":(223,610),"doctor_profiles":(411,610),"doctor_availability":(599,610),"appointments":(787,610),"doctor_reviews":(975,610),
      "routines":(35,423),"routine_events":(223,423),"products":(411,423),"progress_entries":(599,423),"skin_scans":(787,423),"ai_requests":(975,423),
      "consultations":(223,236),"consultation_messages":(411,236),"consultation_reports":(599,236),"appointment_consultation_notes":(787,236)
    }
    # connectors first; remaining foreign keys are named inside each entity card
    arrow(199,657,223,657,"id")
    arrow(199,642,411,657,"id")
    arrow(575,657,599,657,"doctor id")
    arrow(199,657,117,518,"user_id")
    arrow(199,470,223,470,"routine id")
    arrow(951,657,975,657,"appointment id")
    arrow(387,282,411,282,"consultation id")
    arrow(387,264,599,282,"consultation id")
    arrow(951,610,869,331,"appointment id")
    cards={
      "auth.users":(["PK id · Supabase Auth"],CREAM),
      "profiles":(["PK/FK id → auth.users","role · nombre · edad"],PALE),
      "doctor_profiles":(["PK/FK id → auth.users","especialidad · tarifa"],PALE),
      "doctor_availability":(["FK user_id → doctor_profiles","horarios publicados"],PALE),
      "appointments":(["FK user_id → auth.users","FK dermatologist_id","citas · pago · estado"],CREAM),
      "doctor_reviews":(["FK appointment_id","FK dermatologist_id","FK patient_id"],PALE),
      "routines":(["FK user_id → auth.users","rutinas personales"],PALE),
      "routine_events":(["FK user_id → auth.users","FK routine_id opcional"],PALE),
      "products":(["FK user_id → auth.users","colección personal"],PALE),
      "progress_entries":(["FK user_id → auth.users","notas · métricas"],PALE),
      "skin_scans":(["FK user_id → auth.users","foto privada · análisis"],PALE),
      "ai_requests":(["FK user_id → auth.users","consultas de IA"],PALE),
      "consultations":(["FK user_id → auth.users","FK dermatologist_id","solicitud/chat"],CREAM),
      "consultation_messages":(["FK consultation_id","FK sender_id → auth.users"],PALE),
      "consultation_reports":(["FK consultation_id","FK dermatologist_id","FK reporter_id"],PALE),
      "appointment_consultation_notes":(["FK appointment_id","FK dermatologist_id","FK user_id"],PALE)
    }
    for name,(lines,col) in cards.items():
        x,y=coords[name]; box(x,y,cw,ch,name,lines,col)
    c.setFillColor(DARK); c.setFont("Helvetica-Bold",10); c.drawString(36,174,"Las relaciones por usuario permiten aplicar RLS; la autorización efectiva se define en políticas SQL y funciones RPC.")
    c.setFillColor(MUTED); c.setFont("Helvetica",8); c.drawString(36,157,"Perfil admin: private.admin_members referencia auth.users. Varios vínculos opcionales, como routine_events.routine_id, pueden ser nulos.")
    c.showPage()

    header("MyTexture · Tablas de operación y extensiones","Entidades agregadas por migraciones para catálogos, pagos, alertas, administración, conservación y límites de registro.",2)
    cols=[38,330,622,914]
    row_y=[625,435,245]
    ext=[
      ("product_catalog",["catálogo compartido","imágenes públicas"],"R27–R35 / catálogo"),
      ("doctor_products",["FK dermatologist_id","productos recomendados"],"recomendaciones"),
      ("appointment_notifications",["FK appointment_id","FK user_id"],"notificaciones de citas"),
      ("dermatologist_payouts",["FK appointment_id","FK dermatologist_id"],"seguimiento de pago"),
      ("appointment_refund_attempts",["FK appointment_id","FK requested_by"],"reembolsos opcionales"),
      ("private.admin_members",["PK/FK user_id","FK granted_by"],"lista de admins autorizados"),
      ("admin_sanctions",["FK user_id","FK admin_id"],"sanciones"),
      ("admin_notifications",["FK user_id","avisos del panel"],"notificaciones admin"),
      ("admin_audit_log",["FK admin_id","eventos administrativos"],"auditoría"),
      ("admin_retention_policies",["FK updated_by","retención configurada"],"conservación"),
      ("regular_user_signup_limits",["email · límite registro","tabla de control"],"rate limit")
    ]
    for i,(name,lines,tag) in enumerate(ext):
        col=i%4; row=i//4; x=cols[col]; y=row_y[row]
        box(x,y,240,108,name,lines,CREAM if "admin" in name else PALE)
        c.setFillColor(MUTED); c.setFont("Helvetica-Oblique",7.2); c.drawString(x+11,y-13,tag)
    c.setFillColor(DARK); c.setFont("Helvetica-Bold",10); c.drawString(40,168,"Tablas derivadas y dominios")
    rels=[
      "appointment_notifications → appointments; user_id → auth.users",
      "dermatologist_payouts → appointments y doctor_profiles",
      "appointment_refund_attempts → appointments y auth.users",
      "admin_members → auth.users; solo RPC/rol habilitado otorga acceso",
      "admin_sanctions / admin_audit_log enlazan acciones con actor y cuenta afectada",
      "product_catalog es compartido; products es la colección privada de una cuenta"
    ]
    y=148
    c.setFont("Helvetica",8); c.setFillColor(INK)
    for line in rels:
        c.drawString(48,y,"• "+line); y-=13
    c.setFillColor(MUTED); c.setFont("Helvetica",7.5)
    c.drawString(40,46,"Este es un mapa del esquema fuente, no un volcado remoto. No contiene filas de usuarios, objetos Storage ni secretos. Revisa el orden en SUPABASE_SETUP.md.")
    c.showPage()
    c.save()
    return path

if __name__ == "__main__":
    print(user_manual())
    print(diagram_pdf())

