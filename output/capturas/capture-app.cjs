const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

const baseUrl = 'http://localhost:4200';
const outDir = path.join(__dirname, 'nuevas');
fs.mkdirSync(outDir, { recursive: true });

const userId = 'demo-user-8821';
const doctorId = 'demo-doctor-4106';
const adminId = 'demo-admin-0172';
const now = new Date();
const recent = new Date(now.getTime() - 35 * 60_000).toISOString();
const day = (offset) => {
  const d = new Date(now.getTime() + offset * 86_400_000);
  return d.toISOString().slice(0, 10);
};
const stamp = now.toISOString();
const avatarPhoto = 'http://localhost:4200/assets/avatar-mujer.jpg';
const doctorPhoto = 'http://localhost:4200/assets/avatar-dermatologo.jpg';
const product = {
  id: 'demo-product-01',
  slug: 'hidratante-facial-suave-demo',
  name: 'Hidratante facial suave',
  brand: 'MyTexture selección',
  category: 'piel',
  characteristics: ['hidratación', 'uso diario', 'piel sensible'],
  description: 'Crema ligera para acompañar una rutina diaria de hidratación.',
  usage_instructions: 'Aplicar una capa fina sobre la piel limpia. Suspender si causa irritación.',
  warnings: 'Revisar los ingredientes y probar primero en una zona pequeña.',
  image_url: '/assets/cuidado-de-la-piel.jpg',
  active: true,
};
const accepted = {
  id: 'demo-consultation-accepted',
  user_id: userId,
  dermatologist_id: doctorId,
  specialist: 'Dra. Valeria Santos',
  topic: 'Rutina para piel sensible',
  message: 'Quisiera orientación para organizar mi rutina de cuidado.',
  status: 'aceptada',
  scheduled_at: null,
  created_at: recent,
};
const pending = {
  id: 'demo-consultation-pending',
  user_id: 'demo-user-2250',
  dermatologist_id: doctorId,
  specialist: 'Dra. Valeria Santos',
  topic: 'Consulta sobre resequedad',
  message: 'Quisiera consultar sobre resequedad y cuidados diarios.',
  status: 'solicitada',
  scheduled_at: null,
  created_at: stamp,
};
const recommended = `${String.fromCharCode(0x2063)}MYTEXTURE_PRODUCT:${JSON.stringify({
  id: product.id,
  name: product.name,
  brand: product.brand,
  category: product.category,
  description: product.description,
  usage_instructions: product.usage_instructions,
  warnings: product.warnings,
  image_url: product.image_url,
})}${String.fromCharCode(0x2063)}`;
const consultationMessages = [
  { id: 'demo-message-01', consultation_id: accepted.id, sender_id: userId, body: 'Hola, gracias por aceptar mi solicitud.', created_at: recent, read_at: stamp },
  { id: 'demo-message-02', consultation_id: accepted.id, sender_id: doctorId, body: `Te comparto una opción del catálogo.\n${recommended}`, created_at: stamp, read_at: null },
];
const profileRows = [
  { id: userId, full_name: 'Camila Rodríguez', age: 24, avatar_path: 'demo-patient-avatar.jpg', last_seen_at: recent },
  { id: 'demo-user-2250', full_name: 'Daniela Pérez', age: 28, avatar_path: 'demo-patient-avatar.jpg', last_seen_at: recent },
  { id: doctorId, full_name: 'Dra. Valeria Santos', age: 36, avatar_path: 'demo-doctor-avatar.jpg', last_seen_at: stamp },
  { id: adminId, full_name: 'Administración MyTexture', age: 30, avatar_path: null },
];
const doctorProfile = {
  id: doctorId,
  display_name: 'Dra. Valeria Santos',
  specialty: 'Dermatología clínica',
  bio: 'Acompañamiento profesional para el cuidado de la piel.',
  consultation_fee: 1800,
  payment_currency: 'DOP',
  payment_method: 'transferencia',
  payment_instructions: 'Datos de demostración, no realizar pagos.',
  is_available: true,
  location_label: 'Consulta en línea',
  location_address: 'Santo Domingo, República Dominicana',
  avatar_path: 'demo-doctor-avatar.jpg',
};
const appointments = [
  { id: 'demo-appointment-01', user_id: userId, dermatologist_id: doctorId, appointment_date: day(3), appointment_time: '10:30:00', requested_duration_minutes: 30, reason: 'Seguimiento de rutina', status: 'confirmada', payment_status: 'pagado', payment_currency: 'DOP', payment_method: 'transferencia', consultation_fee: 1800, created_at: recent },
  { id: 'demo-appointment-02', user_id: 'demo-user-2250', dermatologist_id: doctorId, appointment_date: day(5), appointment_time: '14:00:00', requested_duration_minutes: 30, reason: 'Consulta inicial', status: 'pendiente', payment_status: 'pendiente', payment_currency: 'DOP', payment_method: 'transferencia', consultation_fee: 1800, created_at: stamp },
];
const reports = [{
  id: 'demo-report-01',
  reporter_id: userId,
  reporter_name: 'Camila Rodríguez',
  reporter_role: 'usuario',
  reported_person_name: 'Dra. Valeria Santos',
  doctor_name: 'Dra. Valeria Santos',
  patient_name: 'Camila Rodríguez',
  reason: 'Atención recibida',
  details: 'Registro de ejemplo para mostrar el flujo de revisión administrativa.',
  status: 'pendiente',
  created_at: stamp,
}];
const adminData = {
  reports,
  payouts: [{ id: 'demo-payout-01', doctor_name: 'Dra. Valeria Santos', appointment_date: day(-2), created_at: stamp, amount: 1800, currency: 'DOP', status: 'due' }],
  appointments: [{ id: 'demo-appointment-completed', doctor_name: 'Dra. Valeria Santos', patient_name: 'Camila Rodríguez', appointment_date: day(-2), consultation_fee: 1800, payment_currency: 'DOP' }],
  users: [{ id: userId, full_name: 'Camila Rodríguez', email: 'camila.ejemplo@mytexture.test', role: 'usuario', account_status: 'active', created_at: stamp }],
  doctors: [{ id: doctorId, display_name: 'Dra. Valeria Santos', full_name: 'Valeria Santos', email: 'valeria.ejemplo@mytexture.test', specialty: 'Dermatología clínica', dermatologist_status: 'pending', created_at: stamp }],
  sanctions: [],
  appeals: [{ id: 'demo-appeal-01', full_name: 'Camila Rodríguez', kind: 'warning', appeal_text: 'Solicito revisar la advertencia registrada en mi cuenta.', reason: 'Incumplimiento de normas de convivencia', created_at: stamp }],
  products: [product],
  ai: { total: 24, pending: 2, completed: 20, failed: 2 },
  metrics: { users: 286, doctors: 18, reports: 1, appointments: 42, products: 12, payout_due: 1 },
  audit: [{ id: 'demo-audit-01', action: 'review_report', entity_type: 'consultation_report', entity_id: 'demo-report-01', admin_email: 'admin@mytexture.test', created_at: stamp, details: { status: 'pendiente' } }],
  retention: [
    { data_category: 'failed_ai_requests', deletion_method: 'Automático mediante limpieza programada de solicitudes vencidas.', retention_days: 30, enabled: true },
    { data_category: 'consultation_messages', deletion_method: 'Según solicitud y política vigente.', retention_days: null, enabled: true },
    { data_category: 'database_backups', deletion_method: 'Retención gestionada por el plan y la configuración de Supabase.', retention_days: 7, enabled: true },
  ],
};
const aiPage = { items: [{ id: 'demo-ai-01', user_id: userId, full_name: 'Camila Rodríguez', email: 'camila.ejemplo@mytexture.test', conversation_id: 'demo-ai-thread-01', prompt: '¿Cómo puedo organizar una rutina básica para la piel?', response: 'Puedes comenzar con limpieza suave, hidratación y protector solar. Consulta a un profesional para una recomendación personalizada.', status: 'completed', created_at: stamp }], total: 1, offset: 0 };

function json(route, value, status = 200) {
  return route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(value), headers: {
    'access-control-allow-origin': '*',
    'access-control-allow-methods': 'GET, POST, PATCH, PUT, DELETE, OPTIONS',
    'access-control-allow-headers': 'apikey, authorization, content-type, prefer, x-client-info, accept-profile, content-profile',
    'access-control-max-age': '3600',
  } });
}

async function installMocks(page, role) {
  await page.route('**/rest/v1/**', async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const pathname = url.pathname;
    if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: {
      'access-control-allow-origin': '*',
      'access-control-allow-methods': 'GET, POST, PATCH, PUT, DELETE, OPTIONS',
      'access-control-allow-headers': 'apikey, authorization, content-type, prefer, x-client-info, accept-profile, content-profile',
      'access-control-max-age': '3600',
    } });
    const rpcMatch = pathname.match(/\/rpc\/([^/]+)$/);
    if (rpcMatch) {
      const fn = rpcMatch[1];
      if (fn === 'is_platform_admin') return json(route, true);
      if (fn === 'admin_dashboard_data') return json(route, adminData);
      if (fn === 'admin_ai_requests') return json(route, aiPage);
      if (fn === 'get_doctor_ratings') return json(route, [{ dermatologist_id: doctorId, average_rating: 4.9, review_count: 18 }]);
      if (fn === 'get_my_doctor_patient_profiles') {
        const body = request.postDataJSON?.() ?? {};
        const ids = body.p_patient_ids ?? [];
        return json(route, profileRows.filter((profile) => ids.includes(profile.id)).map((profile) => ({ patient_id: profile.id, full_name: profile.full_name, avatar_path: profile.avatar_path })));
      }
      if (fn === 'get_my_consultation_peers' || fn === 'get_consultation_peer_profile') {
        const threads = role === 'dermatologo' ? [accepted] : [accepted];
        const peerId = role === 'dermatologo' ? userId : doctorId;
        const profile = profileRows.find((row) => row.id === peerId);
        return json(route, threads.map((thread) => ({ consultation_id: thread.id, peer_id: peerId, full_name: profile.full_name, avatar_path: profile.avatar_path, last_seen_at: profile.last_seen_at })));
      }
      if (fn === 'get_consultation_presence') return json(route, [{ peer_id: role === 'dermatologo' ? userId : doctorId, last_seen_at: stamp }]);
      return json(route, []);
    }

    if (pathname.includes('/storage/v1/object/sign/')) {
      const photo = pathname.includes('doctor-avatar') ? doctorPhoto : avatarPhoto;
      return json(route, { signedURL: photo });
    }

    const table = pathname.split('/').pop();
    if (request.method() !== 'GET') return json(route, []);
    const allConsultations = role === 'dermatologo' ? [accepted, pending] : [accepted];
    let rows = {
      routines: [], routine_events: [], progress_entries: [], ai_requests: [],
      products: role === 'usuario' ? [] : [],
      product_catalog: [product],
      skin_scans: role === 'usuario' ? [{ id: 'demo-scan-01', user_id: userId, scan_kind: 'piel', photo_path: 'demo-patient-avatar.jpg', face_detected: true, analysis_status: 'completado', created_at: stamp, result: { photo_quality_score: 88, gemini_summary: 'Foto de seguimiento guardada para comparar con futuras capturas.' } }] : [],
      doctor_profiles: [doctorProfile],
      doctor_availability: [{ id: 'demo-hours-01', user_id: doctorId, weekday: now.getDay(), start_time: '09:00:00', end_time: '16:00:00', slot_minutes: 30, active: true }],
      appointments,
      consultations: allConsultations,
      consultation_messages: consultationMessages,
      consultation_reports: role === 'dermatologo' ? [{ id: 'demo-doctor-report-01', consultation_id: accepted.id, dermatologist_id: doctorId, reporter_id: userId, reason: 'Atención recibida', details: 'Denuncia de ejemplo para mostrar la vista de reportes.', status: 'pendiente', created_at: stamp }] : [],
      appointment_consultation_notes: [], appointment_notifications: [], admin_notifications: [],
      doctor_reviews: [], profiles: profileRows,
    }[table] ?? [];
    const profileFilter = url.searchParams.get('id')?.match(/^eq\.(.+)$/)?.[1];
    if (table === 'profiles' && profileFilter) rows = profileRows.filter((profile) => profile.id === decodeURIComponent(profileFilter));
    return json(route, rows);
  });
  await page.route('**/storage/v1/**', async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: {
      'access-control-allow-origin': '*',
      'access-control-allow-methods': 'GET, POST, PATCH, PUT, DELETE, OPTIONS',
      'access-control-allow-headers': 'apikey, authorization, content-type, prefer, x-client-info',
      'access-control-max-age': '3600',
    } });
    if (url.pathname.includes('/object/sign/')) {
      const photo = url.pathname.includes('doctor-avatar') ? doctorPhoto : avatarPhoto;
      return json(route, { signedURL: photo });
    }
    return json(route, {});
  });
}

async function startRole(browser, role) {
  const id = role === 'usuario' ? userId : role === 'dermatologo' ? doctorId : adminId;
  const name = role === 'usuario' ? 'Camila Rodríguez' : role === 'dermatologo' ? 'Dra. Valeria Santos' : 'Administración MyTexture';
  const gender = role === 'dermatologo' ? 'hombre' : 'mujer';
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 1 });
  await installMocks(page, role);
  await page.addInitScript(({ id, role, name, gender }) => {
    localStorage.setItem(`mytexture-session-${id}`, JSON.stringify({ access_token: 'local-screenshot-session', refresh_token: 'local-screenshot-refresh', expires_at: Math.floor(Date.now() / 1000) + 86_400, user: { id, email: `${role}@mytexture.test`, user_metadata: { role, gender, full_name: name, age: 30 } } }));
    sessionStorage.setItem('mytexture-active-user-id', id);
    sessionStorage.setItem(`mytexture-auth-selection-${id}`, JSON.stringify({ role: role === 'dermatologo' ? 'dermatologo' : 'usuario', gender }));
  }, { id, role, name, gender });
  return page;
}

async function shot(page, file, { fullPage = true } = {}) {
  await page.waitForTimeout(900);
  await page.evaluate(() => {
    const debugApi = window.ng;
    if (!debugApi) return;
    for (const element of document.querySelectorAll('app-admin-page, app-dashboard, app-experts-panel')) {
      const component = debugApi.getComponent(element);
      if (component) debugApi.applyChanges(component);
    }
  });
  await page.waitForTimeout(350);
  const target = path.join(outDir, file);
  await page.screenshot({ path: target, fullPage, animations: 'disabled' });
  const size = fs.statSync(target).size;
  console.log(`${file}\t${size}`);
}

(async () => {
  const browser = await chromium.launch({ headless: true });
  const failures = [];
  try {
    const admin = await startRole(browser, 'admin');
    admin.on('pageerror', (err) => failures.push(`admin: ${err.message}`));
    await admin.goto(`${baseUrl}/admin`, { waitUntil: 'domcontentloaded' });
    await admin.locator('.admin-nav nav button').first().waitFor();
    await admin.waitForFunction(() => { const component = window.ng?.getComponent(document.querySelector('app-admin-page')); return component && !component.loading && component.result; });
    await admin.evaluate(() => window.ng.applyChanges(window.ng.getComponent(document.querySelector('app-admin-page'))));
    await admin.locator('.metrics article').first().waitFor();
    await shot(admin, 'admin-resumen.png');
    await admin.locator('.admin-nav nav button', { hasText: 'Denuncias' }).click();
    await shot(admin, 'admin-denuncias.png');
    await admin.locator('.admin-nav nav button', { hasText: 'Pagos' }).click();
    await shot(admin, 'admin-pagos.png');
    await admin.locator('.admin-nav nav button', { hasText: 'Cuentas' }).click();
    await shot(admin, 'admin-cuentas.png');
    await admin.locator('.admin-nav nav button', { hasText: 'Dermatólogos' }).click();
    await shot(admin, 'admin-dermatologos.png');
    await admin.locator('.admin-nav nav button', { hasText: 'Productos' }).click();
    await admin.locator('.catalog-admin-card').first().waitFor();
    await shot(admin, 'admin-catalogo.png');
    await admin.locator('.catalog-admin-intro button').click();
    await admin.locator('.catalog-product-modal').waitFor();
    await shot(admin, 'admin-catalogo-agregar.png');
    await admin.getByRole('button', { name: 'Cerrar formulario' }).click();
    await admin.locator('.admin-nav nav button', { hasText: 'Revisiones' }).click();
    await admin.locator('.record-card').first().waitFor();
    await shot(admin, 'admin-revisiones.png');
    await admin.locator('.admin-nav nav button', { hasText: 'Supervisión IA' }).click();
    await admin.locator('.ai-review-toolbar').waitFor();
    await admin.waitForTimeout(1200);
    const aiState = await admin.evaluate((fixture) => {
      const component = window.ng?.getComponent(document.querySelector('app-admin-page'));
      if (component) {
        component.aiRequests = fixture.items;
        component.aiTotal = fixture.total;
        component.aiOffset = fixture.items.length;
        component.aiLoading = false;
        window.ng.applyChanges(component);
      }
      return { componentFound: !!component, count: component?.aiRequests?.length ?? 0, cards: document.querySelectorAll('.ai-request-card').length };
    }, aiPage);
    await admin.waitForTimeout(250);
    console.log(`admin-ia-state\t${JSON.stringify(aiState)}`);
    await shot(admin, 'admin-ia.png');
    await admin.locator('.admin-nav nav button', { hasText: 'Auditoría' }).click();
    await admin.locator('.audit-row').first().waitFor();
    await shot(admin, 'admin-auditoria.png');
    await admin.locator('.admin-nav nav button', { hasText: 'Datos y copias' }).click();
    await admin.locator('.backup-card').waitFor();
    await shot(admin, 'admin-conservacion.png');
    await admin.close();

    const doctor = await startRole(browser, 'dermatologo');
    doctor.on('pageerror', (err) => failures.push(`doctor: ${err.message}`));
    await doctor.goto(`${baseUrl}/dashboard`, { waitUntil: 'domcontentloaded' });
    await doctor.locator('.doctor-dashboard-heading').waitFor();
    await doctor.waitForFunction(() => !document.querySelector('.experts-loading'));
    await doctor.locator('.sidebar .side-links button', { hasText: 'Solicitudes' }).click();
    await doctor.locator('.request-row').first().waitFor();
    await shot(doctor, 'dermatologo-solicitudes.png');
    await doctor.locator('.sidebar .side-links button', { hasText: 'Citas' }).click();
    await doctor.locator('.doctor-appointment-row').first().waitFor();
    await shot(doctor, 'dermatologo-citas.png');
    await doctor.locator('.mobile-tabs button', { hasText: 'Chat' }).evaluate((element) => element.click());
    await doctor.locator('.chat-contact-card').first().waitFor();
    await doctor.locator('.chat-contact-card').first().click();
    await doctor.locator('#chat-title').waitFor();
    await doctor.waitForFunction(() => !!document.querySelector('.chat-product-recommendation'));
    await shot(doctor, 'dermatologo-chat.png');
    await doctor.locator('.sidebar .side-links button', { hasText: 'Catálogo' }).click();
    await doctor.locator('.doctor-catalog-card').first().waitFor();
    await shot(doctor, 'dermatologo-catalogo.png');
    await doctor.locator('.sidebar .side-links button', { hasText: 'Denuncias' }).click();
    await doctor.locator('.chat-header .modal-close').evaluate((element) => element.click());
    await doctor.locator('.doctor-reports .report-row').first().waitFor();
    await shot(doctor, 'dermatologo-denuncias.png');
    await doctor.close();

    const patient = await startRole(browser, 'usuario');
    patient.on('pageerror', (err) => failures.push(`usuario: ${err.message}`));
    await patient.goto(`${baseUrl}/dashboard`, { waitUntil: 'domcontentloaded' });
    await patient.locator('.sidebar .side-links button', { hasText: 'Solicitudes' }).waitFor();
    await patient.locator('.sidebar .side-links button', { hasText: 'Solicitudes' }).click();
    await patient.locator('.experts-panel').waitFor();
    await patient.waitForFunction(() => !document.querySelector('.experts-loading'));
    await shot(patient, 'usuario-solicitudes-aceptadas.png');
    await patient.locator('.sidebar .side-links button', { hasText: 'Chat' }).click();
    await patient.locator('.chat-contact-card').first().waitFor();
    await patient.locator('.chat-contact-card').first().click();
    await patient.waitForFunction(() => !!document.querySelector('.chat-product-recommendation'));
    await shot(patient, 'usuario-chat-producto.png');
    await patient.locator('.sidebar .side-links button', { hasText: 'Mis productos' }).click();
    await patient.getByRole('tab', { name: /Catálogo/ }).click();
    await patient.locator('.catalog-gallery .product-card').first().waitFor();
    await shot(patient, 'usuario-catalogo.png');
    await patient.locator('.sidebar .side-links button', { hasText: 'Análisis visual' }).click();
    await patient.locator('.skin-scan-page').waitFor();
    await shot(patient, 'usuario-analisis-visual.png', { fullPage: false });
    const history = path.join(outDir, 'usuario-historial-visual.png');
    await patient.locator('.skin-scan-history').screenshot({ path: history, animations: 'disabled' });
    console.log(`usuario-historial-visual.png\t${fs.statSync(history).size}`);
    await patient.close();
  } finally {
    await browser.close();
  }
  if (failures.length) console.log(`PAGE_ERRORS\n${failures.join('\n')}`);
})().catch((error) => { console.error(error); process.exitCode = 1; });
