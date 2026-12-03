from __future__ import annotations

from html import escape
from io import BytesIO
from pathlib import Path
import re

from pypdf import PdfReader, PdfWriter
from reportlab.lib import colors
from reportlab.lib.enums import TA_LEFT
from reportlab.lib.pagesizes import letter
from reportlab.lib.styles import ParagraphStyle
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.pdfgen import canvas
from reportlab.platypus import Paragraph

ROOT = Path(__file__).resolve().parents[2]
BASE_PDF = ROOT / "output" / "pdf" / "MyTexture_Presentacion_90_Capturas_Originales.pdf"
OUT_PDF = ROOT / "output" / "pdf" / "MyTexture_Presentacion_90_Actualizada.pdf"
CAPTURES = ROOT / "output" / "capturas" / "nuevas"
PAGE_W, PAGE_H = letter

pdfmetrics.registerFont(TTFont("Arial", r"C:\Windows\Fonts\arial.ttf"))
pdfmetrics.registerFont(TTFont("Arial-Bold", r"C:\Windows\Fonts\arialbd.ttf"))
pdfmetrics.registerFont(TTFont("Arial-Italic", r"C:\Windows\Fonts\ariali.ttf"))

INK = colors.HexColor("#123F4B")
TEAL = colors.HexColor("#1689A0")
MUTED = colors.HexColor("#65777B")
MIST = colors.HexColor("#EDF5F5")
CREAM = colors.HexColor("#FFF8F1")
LINE = colors.HexColor("#DCE7E6")
PINK = colors.HexColor("#EAA6AC")

PAGES = [
    {
        "file": "usuario-analisis-visual.png",
        "role": "USUARIO",
        "title": "Análisis visual",
        "req": "R08 · R09 · R10 · R20",
        "description": "Presenta la guía de encuadre, el estado de cámara y el consentimiento de privacidad antes de iniciar una captura. La pantalla aclara que la orientación visual no constituye un diagnóstico.",
    },
    {
        "file": "usuario-historial-visual.png",
        "role": "USUARIO",
        "title": "Historial privado de fotos",
        "req": "R18 · R19",
        "description": "Muestra el seguimiento guardado, la comparación antes y después y la acción para eliminar una foto. En esta sesión de demostración se presenta una imagen de ejemplo.",
    },
    {
        "file": "usuario-solicitudes-aceptadas.png",
        "role": "USUARIO",
        "title": "Solicitud aceptada y contacto",
        "req": "R28",
        "description": "La persona consulta el estado de su solicitud y reconoce al dermatólogo que la aceptó. La conversación queda disponible en el apartado Chat.",
    },
    {
        "file": "usuario-chat-producto.png",
        "role": "USUARIO",
        "title": "Chat, producto recomendado y denuncia",
        "req": "R28 · R33 · R35 · R45 · R46",
        "description": "El chat presenta una recomendación enviada desde el catálogo, con descripción e indicaciones, y permite guardarla en la colección personal. También ofrece el acceso a reportar la consulta.",
    },
    {
        "file": "usuario-catalogo.png",
        "role": "USUARIO",
        "title": "Catálogo y productos guardados",
        "req": "R33 · R34 · R35",
        "description": "Permite explorar productos por área y características, revisar su descripción y usar Guardar para incorporarlos a la colección del usuario.",
    },
    {
        "file": "dermatologo-solicitudes.png",
        "role": "DERMATÓLOGO",
        "title": "Solicitudes pendientes de pacientes",
        "req": "R28",
        "description": "El profesional revisa el motivo y el perfil con foto de cada paciente. Puede aceptar o rechazar la solicitud; el chat se habilita después de aceptar.",
    },
    {
        "file": "dermatologo-citas.png",
        "role": "DERMATÓLOGO",
        "title": "Agenda y seguimiento de citas",
        "req": "R24 · R27 · R29 · R30 · R31",
        "description": "La agenda muestra la foto del paciente, fecha, motivo, estado y pago. Para citas atendidas o confirmadas incluye campos de observaciones y recomendaciones.",
    },
    {
        "file": "dermatologo-chat.png",
        "role": "DERMATÓLOGO",
        "title": "Chat con pacientes aceptados",
        "req": "R28 · R33 · R35 · R45 · R46",
        "description": "El profesional abre la conversación del paciente, ve su foto, intercambia mensajes y puede consultar o compartir una recomendación del catálogo. El chat incluye la acción para reportar.",
    },
    {
        "file": "dermatologo-catalogo.png",
        "role": "DERMATÓLOGO",
        "title": "Catálogo para recomendar en el chat",
        "req": "R33 · R34 · R35",
        "description": "Reúne productos publicados con categoría, marca y descripción. Con una conversación abierta, el dermatólogo puede enviar la recomendación al paciente.",
    },
    {
        "file": "dermatologo-denuncias.png",
        "role": "DERMATÓLOGO",
        "title": "Denuncias recibidas por el profesional",
        "req": "R32 · R45 · R46",
        "description": "Presenta los reportes vinculados a consultas y permite al profesional leer el caso y redactar una respuesta para el seguimiento administrativo.",
    },
    {
        "file": "admin-resumen.png",
        "role": "ADMINISTRACIÓN",
        "title": "Panel administrativo y métricas",
        "req": "R47 · R51 · R52 · R55 · R56",
        "description": "Concentra métricas de cuentas, especialistas, denuncias, citas, productos y pagos pendientes. Sus accesos conducen a las colas que requieren atención.",
    },
    {
        "file": "admin-denuncias.png",
        "role": "ADMINISTRACIÓN",
        "title": "Revisión administrativa de denuncias",
        "req": "R47 · R48 · R49",
        "description": "Muestra el motivo, la descripción, las personas relacionadas y el estado del caso, con acciones para marcarlo en revisión o resolverlo y notificar.",
    },
    {
        "file": "admin-catalogo.png",
        "role": "ADMINISTRACIÓN",
        "title": "CRUD de productos del catálogo",
        "req": "R33 · R35 · R53",
        "description": "La administración puede agregar productos y gestionar los existentes con controles para editar, retirar o eliminar elementos del catálogo compartido.",
    },
    {
        "file": "admin-pagos.png",
        "role": "ADMINISTRACIÓN",
        "title": "Pagos a profesionales",
        "req": "R43 · R55",
        "description": "La vista reúne las citas completadas que requieren registrar un pago y el libro de pagos con importe, fecha y estado para supervisión.",
    },
    {
        "file": "admin-cuentas.png",
        "role": "ADMINISTRACIÓN",
        "title": "Gestión de cuentas y medidas",
        "req": "R48 · R51",
        "description": "El administrador consulta las cuentas registradas y puede activar, advertir, suspender o registrar una baja con el motivo correspondiente.",
    },
    {
        "file": "admin-dermatologos.png",
        "role": "ADMINISTRACIÓN",
        "title": "Revisión de perfiles profesionales",
        "req": "R22 · R52",
        "description": "Presenta perfiles profesionales pendientes de revisión y las acciones para aprobar o rechazar la publicación de cada dermatólogo.",
    },
    {
        "file": "admin-catalogo-agregar.png",
        "role": "ADMINISTRACIÓN",
        "title": "Alta de producto en el catálogo",
        "req": "R53",
        "description": "El formulario recoge nombre, marca, categoría, características, descripción, instrucciones, precauciones e imagen antes de publicar un producto.",
    },
    {
        "file": "admin-revisiones.png",
        "role": "ADMINISTRACIÓN",
        "title": "Apelaciones de decisiones",
        "req": "R50",
        "description": "La administración revisa solicitudes de apelación y puede mantener la medida o aceptar la revisión, con registro y notificación a la persona.",
    },
    {
        "file": "admin-ia.png",
        "role": "ADMINISTRACIÓN",
        "title": "Supervisión de solicitudes de IA",
        "req": "R54 · R55",
        "description": "La pantalla resume solicitudes completadas, pendientes o fallidas, permite revisar mensajes y ofrece la limpieza de solicitudes vencidas. El ejemplo de la captura es de demostración.",
    },
    {
        "file": "admin-auditoria.png",
        "role": "ADMINISTRACIÓN",
        "title": "Auditoría de actividad administrativa",
        "req": "R56",
        "description": "El registro muestra quién realizó cada operación, la entidad afectada y el detalle asociado para facilitar la trazabilidad.",
    },
    {
        "file": "admin-conservacion.png",
        "role": "ADMINISTRACIÓN",
        "title": "Conservación de datos y copias",
        "req": "R59 · R62",
        "description": "La sección explica los plazos de conservación visibles y dónde se configuran las copias del proyecto. La captura documenta el estado actual, no una restauración real de respaldo.",
    },
]

ADMIN_CAPTURE_ORDER = [
    "admin-resumen.png", "admin-denuncias.png", "admin-pagos.png", "admin-cuentas.png",
    "admin-dermatologos.png", "admin-catalogo.png", "admin-catalogo-agregar.png",
    "admin-revisiones.png", "admin-ia.png", "admin-auditoria.png", "admin-conservacion.png",
]
PAGES[10:] = sorted(PAGES[10:], key=lambda item: ADMIN_CAPTURE_ORDER.index(item["file"]))


def para(c: canvas.Canvas, text: str, x: float, top: float, width: float, style: ParagraphStyle) -> float:
    p = Paragraph(text, style)
    _, height = p.wrap(width, PAGE_H)
    p.drawOn(c, x, top - height)
    return height


def one_page_summary() -> bytes:
    buffer = BytesIO()
    c = canvas.Canvas(buffer, pagesize=letter)
    c.setFillColor(colors.white)
    c.rect(0, 0, PAGE_W, PAGE_H, fill=1, stroke=0)
    c.setFillColor(INK)
    c.rect(0, PAGE_H - 35, PAGE_W, 35, fill=1, stroke=0)
    c.setFillColor(colors.white)
    c.setFont("Arial-Bold", 8.5)
    c.drawString(56, PAGE_H - 22, "MYTEXTURE  ·  ACTUALIZACIÓN DEL AVANCE")

    title = ParagraphStyle("title", fontName="Arial-Bold", fontSize=21, leading=25, textColor=INK)
    body = ParagraphStyle("body", fontName="Arial", fontSize=9.2, leading=13.5, textColor=INK)
    card_head = ParagraphStyle("cardhead", fontName="Arial-Bold", fontSize=10, leading=13, textColor=INK)
    card_body = ParagraphStyle("cardbody", fontName="Arial", fontSize=8.35, leading=11.3, textColor=INK)
    foot = ParagraphStyle("foot", fontName="Arial", fontSize=8, leading=11, textColor=MUTED)

    para(c, "Resumen ejecutivo y alcance", 56, 725, 500, title)
    para(c, f"Este documento reúne las 25 capturas originales y {len(PAGES)} capturas actuales de la app: 5 de usuario, 5 de dermatólogo y 11 de administración. Incluye la lista completa de requisitos R01–R62 y la relación de cada imagen con los requisitos que ilustra.", 56, 690, 500, body)

    c.setFillColor(CREAM)
    c.roundRect(56, 616, 500, 47, 9, fill=1, stroke=0)
    c.setFillColor(INK)
    c.setFont("Arial-Bold", 14)
    c.drawString(73, 640, "90%")
    c.setFont("Arial", 8.5)
    c.drawString(119, 642, "de avance global reportado para el proyecto")
    c.setFillColor(colors.HexColor("#DDE9E8"))
    c.roundRect(119, 626, 410, 7, 4, fill=1, stroke=0)
    c.setFillColor(TEAL)
    c.roundRect(119, 626, 369, 7, 4, fill=1, stroke=0)
    c.setFillColor(PINK)
    c.setFont("Arial", 7.2)
    c.drawRightString(529, 616, "10% restante")

    cards = [
        ("Usuario  ·  5 capturas", "Solicitud aceptada y contacto; chat con recomendación de catálogo y opción de denuncia; catálogo para guardar productos; análisis visual y privacidad; historial para comparar y eliminar fotos."),
        ("Dermatólogo  ·  5 capturas", "Solicitudes con foto de paciente; agenda y citas; chat con paciente aceptado; productos para compartir desde el catálogo; revisión y respuesta a denuncias."),
        ("Administración  ·  11 capturas", "Las 10 secciones: resumen, denuncias, pagos, cuentas, dermatólogos, productos, revisiones, supervisión IA, auditoría y datos/copias; más el formulario para agregar productos."),
    ]
    y = 505
    for heading, detail in cards:
        c.setFillColor(MIST if "Dermatólogo" in heading else CREAM)
        c.roundRect(56, y - 70, 500, 78, 8, fill=1, stroke=0)
        para(c, escape(heading), 72, y - 7, 462, card_head)
        para(c, escape(detail), 72, y - 28, 462, card_body)
        y -= 91

    c.setFillColor(MIST)
    c.roundRect(56, 182, 500, 27, 6, fill=1, stroke=0)
    c.setFillColor(INK)
    c.setFont("Arial-Bold", 8.5)
    c.drawString(68, 192, "LISTA DE COTEJO  ·  56 de 62 hechos  =  90.3%  ≈  90%")
    c.setStrokeColor(LINE)
    c.line(56, 166, 556, 166)
    para(c, "Alcance de esta evidencia", 56, 151, 500, card_head)
    note = (
        "Las capturas nuevas se tomaron del frontend Angular ejecutado localmente. Las áreas protegidas se recorrieron con perfiles y registros de demostración en el navegador; no se modificó la base de datos. "
        "Las casillas resumen la revisión del proyecto para este informe y el avance reportado; las imágenes muestran la interfaz y los flujos visibles, pero no certifican por sí solas el funcionamiento en producción. Quedan seis requisitos por completar: R15, R44, R59, R60, R61 y R62."
    )
    para(c, escape(note), 56, 132, 500, foot)

    c.setStrokeColor(LINE)
    c.line(56, 47, 556, 47)
    c.setFont("Arial", 7.2)
    c.setFillColor(MUTED)
    c.drawString(56, 32, "MyTexture  ·  Presentación y evidencia de pantallas")
    c.drawRightString(556, 32, "2")
    c.showPage()
    c.save()
    return buffer.getvalue()


def capture_page(item: dict, index: int) -> bytes:
    image_path = CAPTURES / item["file"]
    if not image_path.exists():
        raise FileNotFoundError(image_path)
    buffer = BytesIO()
    c = canvas.Canvas(buffer, pagesize=letter)
    c.setFillColor(colors.white)
    c.rect(0, 0, PAGE_W, PAGE_H, fill=1, stroke=0)
    c.setFillColor(INK)
    c.rect(0, PAGE_H - 33, PAGE_W, 33, fill=1, stroke=0)
    c.setFillColor(colors.white)
    c.setFont("Arial-Bold", 8)
    c.drawString(40, PAGE_H - 21, "MYTEXTURE  ·  CAPTURA DE LA APLICACIÓN EN EJECUCIÓN")

    kicker = ParagraphStyle("kicker", fontName="Arial-Bold", fontSize=7.4, leading=9, textColor=TEAL)
    title = ParagraphStyle("title", fontName="Arial-Bold", fontSize=18, leading=21, textColor=INK)
    meta = ParagraphStyle("meta", fontName="Arial-Bold", fontSize=8, leading=10, textColor=TEAL)
    desc = ParagraphStyle("desc", fontName="Arial", fontSize=9, leading=12, textColor=INK, alignment=TA_LEFT)
    small = ParagraphStyle("small", fontName="Arial", fontSize=7.3, leading=9.4, textColor=MUTED)

    para(c, f"ANEXO DE EVIDENCIA  {index:02d} / {len(PAGES):02d}  ·  {escape(item['role'])}", 42, 741, 528, kicker)
    para(c, escape(item["title"]), 42, 723, 528, title)
    para(c, f"REQUERIMIENTOS RELACIONADOS  ·  {escape(item['req'])}", 42, 696, 528, meta)

    x, y, box_w, box_h = 42, 277, 528, 377
    c.setFillColor(colors.HexColor("#F6F9F8"))
    c.roundRect(x, y, box_w, box_h, 6, fill=1, stroke=0)
    c.setStrokeColor(LINE)
    c.roundRect(x, y, box_w, box_h, 6, fill=0, stroke=1)
    from reportlab.lib.utils import ImageReader

    iw, ih = ImageReader(str(image_path)).getSize()
    scale = min((box_w - 12) / iw, (box_h - 12) / ih)
    draw_w, draw_h = iw * scale, ih * scale
    c.drawImage(str(image_path), x + (box_w - draw_w) / 2, y + (box_h - draw_h) / 2, width=draw_w, height=draw_h, preserveAspectRatio=True, mask="auto")

    para(c, escape(item["description"]), 42, 257, 528, desc)
    c.setStrokeColor(LINE)
    c.line(42, 49, 570, 49)
    note = "Captura del frontend actual con información de demostración; no representa una operación real ni modifica datos del proyecto."
    para(c, escape(note), 42, 39, 400, small)
    c.setFont("Arial-Bold", 7.2)
    c.setFillColor(MUTED)
    c.drawRightString(570, 30, f"Anexo {index:02d}/{len(PAGES):02d}  ·  p.{32 + index}/53")
    c.showPage()
    c.save()
    return buffer.getvalue()


REQUIREMENTS = [
    ("R01", "Registro de usuarios", "Crear una cuenta con datos básicos.", "Alta"),
    ("R02", "Verificación de correo", "Confirmar que el correo pertenece a la persona.", "Media"),
    ("R03", "Inicio de sesión", "Acceder con el rol asignado.", "Alta"),
    ("R04", "Recuperar contraseña", "Restablecer el acceso de forma segura.", "Alta"),
    ("R05", "Roles y permisos", "Separar funciones de usuarios, dermatólogos y administración.", "Alta"),
    ("R06", "Perfil personal", "Consultar y actualizar los datos propios.", "Media"),
    ("R07", "Eliminar cuenta", "Solicitar el cierre de la cuenta propia.", "Media"),
    ("R08", "Consentimiento y privacidad", "Gestionar permisos de cámara, micrófono e imágenes.", "Alta"),
    ("R09", "Acceso a cámara y micrófono", "Solicitar permisos para las funciones que los usan.", "Alta"),
    ("R10", "Captura guiada", "Orientar sobre iluminación y posición de la imagen.", "Alta"),
    ("R11", "Análisis de piel", "Examinar características visibles mediante imágenes.", "Alta"),
    ("R12", "Tipo de piel", "Orientar sobre el tipo de piel según el análisis.", "Alta"),
    ("R13", "Análisis de cabello", "Examinar características y estimar tipo de cabello.", "Alta"),
    ("R14", "Posibles alteraciones", "Señalar rasgos que podrían requerir evaluación profesional, sin diagnóstico.", "Alta"),
    ("R15", "Asistente por voz", "Permitir preguntas habladas y respuestas mediante voz.", "Alta"),
    ("R16", "Asistente por texto", "Responder preguntas sobre piel, cabello e higiene.", "Alta"),
    ("R17", "Resultados y recomendaciones", "Mostrar resultados, explicaciones y consejos personalizados.", "Alta"),
    ("R18", "Historial de análisis", "Consultar análisis anteriores y comparar resultados.", "Media"),
    ("R19", "Eliminar imágenes y resultados", "Permitir solicitar la eliminación de información guardada.", "Alta"),
    ("R20", "Aviso médico", "Aclarar que la IA orienta y no sustituye al dermatólogo.", "Alta"),
    ("R21", "Registro profesional", "Recopilar datos del dermatólogo e información profesional.", "Alta"),
    ("R22", "Verificación de credenciales", "Revisar credenciales antes de habilitar el perfil.", "Alta"),
    ("R23", "Perfil profesional", "Mostrar especialidad, experiencia, servicios y tarifas.", "Alta"),
    ("R24", "Disponibilidad semanal", "Registrar y actualizar días y horarios de atención.", "Alta"),
    ("R25", "Reserva de citas", "Elegir profesional, fecha y hora.", "Alta"),
    ("R26", "Control de horarios", "Evitar reservas duplicadas en una misma disponibilidad.", "Alta"),
    ("R27", "Cambiar o cancelar citas", "Gestionar cambios y cancelaciones de citas.", "Media"),
    ("R28", "Comunicación profesional", "Mantener comunicación con el dermatólogo.", "Alta"),
    ("R29", "Registro de consultas", "Guardar observaciones y recomendaciones de consulta.", "Alta"),
    ("R30", "Seguimiento", "Consultar el historial de atención y recomendaciones.", "Media"),
    ("R31", "Avisos de citas", "Enviar confirmaciones, cambios y recordatorios.", "Media"),
    ("R32", "Respuesta a denuncias", "Permitir al profesional responder una denuncia recibida.", "Media"),
    ("R33", "Catálogo de productos", "Mostrar productos de cuidado disponibles.", "Media"),
    ("R34", "Categorías y filtros", "Buscar productos por categoría y características.", "Media"),
    ("R35", "Detalles de productos", "Mostrar descripción, uso y precauciones.", "Media"),
    ("R36", "Crear rutinas", "Guardar rutinas propuestas para el cuidado personal.", "Media"),
    ("R37", "Editar rutinas", "Actualizar o eliminar rutinas propias.", "Media"),
    ("R38", "Recordatorios", "Configurar recordatorios de rutina.", "Baja"),
    ("R39", "Métodos de pago", "Ofrecer los métodos de pago configurados.", "Alta"),
    ("R40", "Gestión de monedas", "Mostrar la moneda configurada para el pago.", "Alta"),
    ("R41", "Procesamiento seguro", "Procesar pagos mediante un proveedor seguro.", "Alta"),
    ("R42", "Historial y recibos", "Consultar transacciones, importes, fechas y estados.", "Media"),
    ("R43", "Pagos a profesionales", "Registrar importes pendientes y pagos realizados.", "Alta"),
    ("R44", "Pagos fallidos y reembolsos", "Informar errores y gestionar reembolsos según política.", "Media"),
    ("R45", "Crear denuncias", "Reportar una situación relacionada con usuario o profesional.", "Alta"),
    ("R46", "Evidencias y seguimiento", "Registrar motivo, descripción, fecha, evidencia y estado.", "Alta"),
    ("R47", "Revisión administrativa", "Revisar denuncias y sus evidencias.", "Alta"),
    ("R48", "Advertencias y sanciones", "Registrar advertencias, suspensiones y bajas.", "Alta"),
    ("R49", "Avisos de denuncias", "Informar el estado y las decisiones del caso.", "Alta"),
    ("R50", "Revisión de decisiones", "Permitir apelaciones de medidas administrativas.", "Media"),
    ("R51", "Gestión de usuarios", "Consultar, actualizar, suspender o retirar cuentas.", "Alta"),
    ("R52", "Gestión de dermatólogos", "Aprobar perfiles y gestionar su estado profesional.", "Alta"),
    ("R53", "Gestión de contenido y productos", "Crear, editar y retirar elementos del catálogo.", "Media"),
    ("R54", "Supervisión de IA", "Supervisar solicitudes y configuración de análisis.", "Media"),
    ("R55", "Reportes y estadísticas", "Consultar datos agregados de la plataforma.", "Media"),
    ("R56", "Registro de actividad", "Conservar una bitácora de acciones administrativas.", "Alta"),
    ("R57", "Diseño adaptable", "Ajustar la interfaz a computadoras, tabletas y Android.", "Alta"),
    ("R58", "Protección de datos", "Proteger credenciales, imágenes y datos personales.", "Alta"),
    ("R59", "Copias de seguridad", "Crear copias de respaldo y permitir su recuperación.", "Alta"),
    ("R60", "Rendimiento", "Mantener tiempos de respuesta adecuados.", "Media"),
    ("R61", "Compatibilidad", "Funcionar en los navegadores y dispositivos objetivo.", "Media"),
    ("R62", "Conservación de información", "Definir retención y eliminación segura de datos.", "Alta"),
]

PENDING = {"R15", "R44", "R59", "R60", "R61", "R62"}
OLD_CAPTURE_REQS = [
    "R57", "R05", "R01 R05 R06 R08", "R03 R04", "R01 R02",
    "R06 R16 R17", "R11 R12 R13 R14 R16 R17 R20", "R36 R37 R38",
    "R36 R37 R38", "R21 R23 R25", "R25 R26 R27 R31 R39 R40 R41 R42",
    "R28", "R28 R45 R46", "R33 R34 R35", "R33 R35", "R18",
    "R18 R19", "R06 R07", "R21 R23 R24 R55", "R24 R25 R26 R27 R29 R30 R31",
    "R39 R40 R41 R42 R43", "R28", "R28 R29 R30", "R32 R45 R46", "R21 R23 R24",
]


def evidence_pages() -> dict[str, list[int]]:
    pages: dict[str, list[int]] = {}
    for index, requirements in enumerate(OLD_CAPTURE_REQS, start=1):
        for req in requirements.split():
            pages.setdefault(req, []).append(7 + index)
    for index, item in enumerate(PAGES, start=1):
        for req in re.findall(r"R\d\d", item["req"]):
            pages.setdefault(req, []).append(32 + index)
    return pages


def checklist_page(page_index: int, rows: list[tuple[str, str, str, str]], evidence: dict[str, list[int]]) -> bytes:
    from reportlab.platypus import Table, TableStyle

    buffer = BytesIO()
    c = canvas.Canvas(buffer, pagesize=letter)
    c.setFillColor(colors.white)
    c.rect(0, 0, PAGE_W, PAGE_H, fill=1, stroke=0)
    c.setFillColor(INK)
    c.rect(0, PAGE_H - 35, PAGE_W, 35, fill=1, stroke=0)
    c.setFillColor(colors.white)
    c.setFont("Arial-Bold", 8.5)
    c.drawString(56, PAGE_H - 22, "MYTEXTURE  ·  LISTA DE COTEJO DE REQUERIMIENTOS")

    kicker = ParagraphStyle("matrix_kicker", fontName="Arial-Bold", fontSize=7.5, leading=9, textColor=TEAL)
    title = ParagraphStyle("matrix_title", fontName="Arial-Bold", fontSize=19, leading=23, textColor=INK)
    intro = ParagraphStyle("matrix_intro", fontName="Arial", fontSize=8.4, leading=11, textColor=MUTED)
    header = ParagraphStyle("matrix_header", fontName="Arial-Bold", fontSize=7, leading=8, textColor=colors.white)
    id_style = ParagraphStyle("matrix_id", fontName="Arial-Bold", fontSize=7.4, leading=9, textColor=INK)
    req_style = ParagraphStyle("matrix_req", fontName="Arial", fontSize=7.1, leading=9.1, textColor=INK)
    priority_style = ParagraphStyle("matrix_priority", fontName="Arial", fontSize=7, leading=8.5, textColor=MUTED, alignment=1)
    done_style = ParagraphStyle("matrix_done", fontName="Arial-Bold", fontSize=6.5, leading=8, textColor=colors.HexColor("#28755F"), alignment=1)
    pending_style = ParagraphStyle("matrix_pending", fontName="Arial-Bold", fontSize=6.2, leading=8, textColor=colors.HexColor("#A6534C"), alignment=1)
    evidence_style = ParagraphStyle("matrix_evidence", fontName="Arial", fontSize=6.7, leading=8.3, textColor=MUTED, alignment=1)

    start_id = int(rows[0][0][1:])
    end_id = int(rows[-1][0][1:])
    para(c, f"R{start_id:02d}–R{end_id:02d}  ·  REVISIÓN DEL PROYECTO", 46, 741, 520, kicker)
    para(c, f"Lista de cotejo · requisitos {start_id}–{end_id}", 46, 721, 520, title)
    para(c, "Cada fila resume el criterio del documento fuente. Las páginas de evidencia remiten a capturas con la interfaz relacionada.", 46, 690, 520, intro)

    c.setFillColor(CREAM)
    c.roundRect(46, 643, 520, 29, 7, fill=1, stroke=0)
    c.setFillColor(INK)
    c.setFont("Arial-Bold", 9)
    c.drawString(59, 654, "56 / 62 REQUISITOS MARCADOS HECHOS  ·  90.3%  ≈  90%")

    table_data = [[
        Paragraph("ID", header), Paragraph("REQUERIMIENTO Y CRITERIO", header),
        Paragraph("PRIORIDAD", header), Paragraph("ESTADO", header), Paragraph("EVIDENCIA", header),
    ]]
    for req_id, name, description, priority in rows:
        is_pending = req_id in PENDING
        state = Paragraph("[ ]<br/>PENDIENTE", pending_style) if is_pending else Paragraph("[X]<br/>HECHO", done_style)
        refs = evidence.get(req_id, [])
        if is_pending:
            evidence_text = "Pendiente"
        elif refs:
            shown = refs[:3]
            evidence_text = "p. " + ", ".join(str(p) for p in shown) + (f" +{len(refs)-3}" if len(refs) > 3 else "")
        else:
            evidence_text = "Interfaz / código"
        req_text = f"<b>{escape(name)}</b><br/><font color='#65777B'>{escape(description)}</font>"
        table_data.append([
            Paragraph(req_id, id_style), Paragraph(req_text, req_style),
            Paragraph(priority, priority_style), state, Paragraph(escape(evidence_text), evidence_style),
        ])

    table = Table(table_data, colWidths=[39, 246, 53, 70, 112], repeatRows=1, hAlign="LEFT")
    style_commands = [
        ("BACKGROUND", (0, 0), (-1, 0), INK),
        ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
        ("LEFTPADDING", (0, 0), (-1, -1), 5), ("RIGHTPADDING", (0, 0), (-1, -1), 5),
        ("TOPPADDING", (0, 0), (-1, 0), 7), ("BOTTOMPADDING", (0, 0), (-1, 0), 7),
        ("TOPPADDING", (0, 1), (-1, -1), 4), ("BOTTOMPADDING", (0, 1), (-1, -1), 4),
        ("LINEBELOW", (0, 0), (-1, 0), 0.6, TEAL),
        ("GRID", (0, 1), (-1, -1), 0.35, LINE),
        ("ALIGN", (0, 0), (0, -1), "CENTER"),
        ("BACKGROUND", (0, 1), (-1, -1), colors.white),
    ]
    for row_num, row in enumerate(rows, start=1):
        if row[0] in PENDING:
            style_commands.append(("BACKGROUND", (0, row_num), (-1, row_num), CREAM))
        elif row_num % 2 == 0:
            style_commands.append(("BACKGROUND", (0, row_num), (-1, row_num), MIST))
    table.setStyle(TableStyle(style_commands))
    _, table_h = table.wrapOn(c, 520, PAGE_H)
    table_top = 630
    table.drawOn(c, 46, table_top - table_h)

    c.setStrokeColor(LINE)
    c.line(46, 48, 566, 48)
    c.setFont("Arial", 7.3)
    c.setFillColor(MUTED)
    c.drawString(46, 32, "[X] Hecho  ·  [ ] Pendiente  ·  Porcentaje calculado sobre 62 requisitos")
    c.drawRightString(566, 32, f"PDF p. {page_index + 2}/53  ·  Lista {page_index}/5")
    c.showPage()
    c.save()
    return buffer.getvalue()


def original_requirement_tag(index: int, requirements: str) -> bytes:
    buffer = BytesIO()
    c = canvas.Canvas(buffer, pagesize=letter)
    c.setFillColor(colors.white)
    c.rect(532, 17, 39, 20, fill=1, stroke=0)
    c.setFillColor(MUTED)
    c.setFont("Arial", 7.2)
    c.drawRightString(566, 25, str(7 + index))
    c.setFillColor(MIST)
    c.roundRect(56, 274, 500, 25, 5, fill=1, stroke=0)
    label = ParagraphStyle("old_req_tag", fontName="Arial-Bold", fontSize=7.2, leading=9, textColor=TEAL)
    para(c, f"REQUERIMIENTOS RELACIONADOS  ·  {escape(requirements)}", 66, 291, 480, label)
    c.save()
    return buffer.getvalue()


def build() -> None:
    source = PdfReader(str(BASE_PDF))
    if len(source.pages) != 27:
        raise ValueError(f"Se esperaba la edición de 27 páginas; se encontraron {len(source.pages)}")

    # Update the old count on the original cover without changing its design.
    cover_overlay = BytesIO()
    cover_canvas = canvas.Canvas(cover_overlay, pagesize=letter)
    cover_canvas.setFillColor(colors.white)
    cover_canvas.rect(110, 254, 392, 38, fill=1, stroke=0)
    cover_canvas.setFillColor(MUTED)
    cover_canvas.setFont("Arial", 8.3)
    cover_canvas.drawCentredString(PAGE_W / 2, 268, f"25 capturas originales y {len(PAGES)} nuevas de la app en ejecución.")
    cover_canvas.save()
    cover_overlay.seek(0)
    cover = source.pages[0]
    cover.merge_page(PdfReader(cover_overlay).pages[0])

    writer = PdfWriter()
    writer.add_page(cover)
    writer.add_page(PdfReader(BytesIO(one_page_summary())).pages[0])
    matrix = evidence_pages()
    for page_index, start in enumerate(range(0, len(REQUIREMENTS), 13), start=1):
        checklist = REQUIREMENTS[start:start + 13]
        writer.add_page(PdfReader(BytesIO(checklist_page(page_index, checklist, matrix))).pages[0])
    for index, page in enumerate(source.pages[2:], start=1):
        page.merge_page(PdfReader(BytesIO(original_requirement_tag(index, OLD_CAPTURE_REQS[index - 1]))).pages[0])
        writer.add_page(page)
    for i, item in enumerate(PAGES, start=1):
        writer.add_page(PdfReader(BytesIO(capture_page(item, i))).pages[0])

    writer.add_metadata({
        "/Title": "MyTexture | Presentación del proyecto y capturas actuales",
        "/Author": "Proyecto MyTexture",
        "/Subject": "Avance reportado del 90% y evidencia visual de los módulos por rol",
    })
    OUT_PDF.parent.mkdir(parents=True, exist_ok=True)
    with OUT_PDF.open("wb") as file:
        writer.write(file)
    print(f"PDF: {OUT_PDF}")
    print(f"Lista: {len(REQUIREMENTS)} requisitos, {len(REQUIREMENTS) - len(PENDING)} hechos, {len(PENDING)} pendientes ({(len(REQUIREMENTS) - len(PENDING)) / len(REQUIREMENTS):.1%})")
    print(f"Capturas: 25 originales + {len(PAGES)} nuevas ({sum(1 for item in PAGES if item['role'] == 'ADMINISTRACIÓN')} administrativas)")
    print(f"Páginas: {len(writer.pages)} (2 iniciales + 5 listas + 25 originales + {len(PAGES)} nuevas)")


if __name__ == "__main__":
    build()
