import { ArrowLeft, ShieldCheck } from 'lucide-react';

export function TermsPage() {
  return (
    <div className="terms-page-shell">
      <header className="site-header">
        <div className="header-inner">
          <a href="/" className="brand-btn" style={{ textDecoration: 'none' }}>
            <img src="/images/logo-qhatuagro.png" alt="QhatuAgro" className="brand-logo-img" />
            <div>
              <strong>QhatuAgro</strong>
              <span>Términos, Condiciones y Privacidad</span>
            </div>
          </a>
          <a href="/" className="btn btn-ghost btn-sm">
            <ArrowLeft size={16} /> Volver al catálogo
          </a>
        </div>
      </header>

      <main className="terms-content">
        <div className="panel-card stack-form">
          <div className="verified-row">
            <ShieldCheck size={24} className="ok-icon" />
            <h1>Términos y Condiciones de Uso y Política de Privacidad</h1>
          </div>
          <p className="muted-sm">
            Última actualización: diciembre 2026 • Plataforma QhatuAgro (Valle del Mantaro, Junín, Perú).
          </p>

          <section>
            <h2>1. Objeto de la plataforma</h2>
            <p>
              QhatuAgro es un punto de encuentro digital que conecta directamente a productores agrícolas
              del Valle del Mantaro con compradores y consumidores. La plataforma facilita la publicación
              de cosechas, la consulta por distrito y la coordinación directa por WhatsApp o teléfono.
              QhatuAgro no intermedia ni custodia dinero, no procesa pagos bancarios ni sustituye la
              inspección física del producto al momento de la entrega.
            </p>
          </section>

          <section>
            <h2>2. Registro de cuentas y veracidad de datos</h2>
            <p>
              Todo usuario (Productor o Consumidor) declara que los datos consignados en su registro
              (nombre completo, DNI de 8 dígitos, número de celular peruano +51 y distrito) son veraces y
              le pertenecen. Se permite una sola cuenta por número de DNI y número de WhatsApp para
              prevenir suplantación y estafas.
            </p>
          </section>

          <section>
            <h2>3. Protección de Datos Personales (Ley N° 29733 — Perú)</h2>
            <p>
              Cuando la verificación de identidad se encuentre activa, la fotografía del DNI y la captura
              facial se emplean exclusivamente para validar la autenticidad del titular y atender reportes
              de fraude. Dichos archivos se almacenan en una carpeta privada fuera del acceso público, se
              limpian de metadatos EXIF y nunca se muestran a otros usuarios. El titular puede solicitar la
              actualización o eliminación de su cuenta escribiendo a la administración de la plataforma.
            </p>
          </section>

          <section>
            <h2>4. Condiciones comerciales y prevención de fraudes</h2>
            <p>
              Los precios, calidades, modalidades de entrega y medios de pago (efectivo, Yape, Plin o
              transferencia) son declarados por cada productor y acordados libremente entre las partes. Se
              recomienda verificar el peso y calidad del producto al momento del recojo o entrega antes de
              efectuar pagos.
            </p>
            <p>
              Cualquier usuario puede reportar conductas fraudulentas o incumplimientos. Si una cuenta
              acumula tres (3) denuncias independientes abiertas, será suspendida preventivamente hasta su
              revisión por el equipo de moderación, pudiendo aplicarse bloqueo definitivo en caso de
              fraude comprobado.
            </p>
          </section>

          <section>
            <h2>5. Propiedad de contenidos y responsabilidades</h2>
            <p>
              Los productores son responsables de las fotografías, descripciones, características y stock
              que publican en sus cosechas. La información territorial de referencia mostrada en el
              carrusel proviene de fuentes públicas históricas y no constituye garantía de disponibilidad
              comercial vigente.
            </p>
          </section>
        </div>
      </main>
    </div>
  );
}
