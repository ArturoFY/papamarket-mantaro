# AgroMantaro — Marketplace Agrícola Verificado (Valle del Mantaro)

Plataforma web + PWA responsiva e instalable para conectar directamente a **productores agrícolas del Valle del Mantaro** con **consumidores y compradores reales**, eliminando intermediarios y reduciendo el riesgo de estafas mediante verificación de identidad con **DNI y Face Scan (Beta)**.

> **Nota de historial Git:** La versión académica anterior (*PapaMarket Mantaro — III Hackathon UPLA 2026 Track 2*) quedó archivada intacta en la etiqueta `hackathon-upla-2026` y la rama `archive/hackathon-upla-2026`.

---

## Características Principales (Producción Viable)

1. **Cero datos de prueba precargados:**
   - Al iniciar por primera vez solo existen los **16 distritos reales del Valle del Mantaro**, **7 categorías agrícolas oficiales** y, opcionalmente, el **Moderador/Admin** configurado en `.env`.
   - No existen usuarios demo ni cosechas ficticias.

2. **Verificación automática DNI + Face Scan (Beta) para Productores y Consumidores:**
   - **DNI único (8 dígitos)** y **WhatsApp peruano único (`+51 9XXXXXXXX`)** con restricción `UNIQUE` en PostgreSQL para frenar multicuentas.
   - Captura de fotografía del **DNI (anverso)** + **Face Scan (Beta)** en vivo en navegador (`getUserMedia` + reto rápido de movimiento + detección facial) con respaldo automático para cámara móvil cuando no hay HTTPS.
   - **Privacidad (Ley N° 29733):** Todas las imágenes se re-codifican en el servidor limpiando metadatos EXIF. Las fotos de DNI y selfie se almacenan en carpeta privada (`private_kyc/`) inaccesible desde Nginx; solo el Moderador autenticado puede auditarlas ante una denuncia.

3. **Categorías variadas e híbridas:**
   - Inicia con 7 categorías base (*Tubérculos y Raíces*, *Hortalizas y Verduras*, *Granos y Legumbres*, *Frutas*, *Hierbas Aromáticas*, *Lácteos y Derivados*, *Huevos, Miel y Otros*).
   - Los **productores verificados** pueden crear nuevas categorías desde el formulario de cosecha (con deduplicación automática por `slug`) y el **Admin** puede promoverlas a oficiales, editarlas o desactivarlas.

4. **Perfil público del productor y catálogo con bloqueo anti-fraude:**
   - Perfil completo: nombre de chacra, comunidad campesina, RUC opcional, años de experiencia, hectáreas, galería de fotos de parcela, ubicación interactiva en mapa **OpenStreetMap / Leaflet**, modalidades de entrega (*Recojo en chacra*, *Entrega en mercado*, *Envío coordinado*) y medios de pago (*Efectivo*, *Yape*, *Plin*, *Transferencia*).
   - El catálogo de precios es público, pero **el número de WhatsApp y llamada directa permanecen bloqueados** hasta que el comprador inicie sesión como usuario verificado.

5. **Negociación por WhatsApp, reputación y anti-fraude:**
   - Registro previo de **Intención de Compra** (cantidad, oferta, entrega, pago) que genera enlace `https://wa.me/51...` con mensaje prellenado y enlace `tel:`.
   - Descuento automático de stock cuando el productor marca el trato como **Completado**.
   - **Reseñas verificadas (1–5 estrellas)** vinculadas a intenciones reales.
   - **Reportar estafa/fraude:** Al acumularse **3 denuncias únicas abiertas**, la cuenta denunciada pasa automáticamente a estado `SUSPENDED` y sus publicaciones se ocultan hasta revisión del Moderador.

6. **PWA móvil y modo Offline para la chacra:**
   - Caché local en IndexedDB para consultar catálogo sin señal y guardar borradores de cosechas offline que se sincronizan automáticamente al volver a tener internet.

---

## Arquitectura Técnica

- **Backend:** FastAPI + SQLAlchemy 2.0 + Pillow + PostgreSQL 16 (o SQLite para desarrollo local).
- **Frontend:** React 19 + TypeScript + Vite + Leaflet + Service Worker PWA + IndexedDB.
- **Almacenamiento persistente:** Volumen Docker `uploads_data` (`/app/uploads/public` y `/app/uploads/private_kyc`).

## Documentación Técnica (Arquitectura, BD e Infraestructura)

- [04. Diseño del Sistema (UML, Arquitectura, Módulos y ADRs)](documentacion/04_diseno_del_sistema.md)
- [05. Documentación de Base de Datos (Modelo ER, Normalización 3FN y Diccionario)](documentacion/05_documentacion_base_de_datos.md)
- [06. Infraestructura Tecnológica (Topología VPS, Docker Compose, Despliegue y Seguridad)](documentacion/06_infraestructura_tecnologica.md)

---

## Despliegue en VPS Ubuntu (`45.94.66.201:8090`)

```bash
git clone https://github.com/ArturoFY/papamarket-mantaro.git
cd papamarket-mantaro
cp .env.example .env && chmod 600 .env
# Edita .env con:
# - POSTGRES_PASSWORD seguro
# - JWT_SECRET_KEY generado con: openssl rand -hex 32
# - ADMIN_EMAIL y ADMIN_PASSWORD fuertes
# - BIND_IP=45.94.66.201 y HTTP_PORT=8090
./infraestructura/deploy-vps.sh
```

> **Importante sobre cámara en vivo e instalación PWA móvil:**  
> En `http://45.94.66.201:8090` (HTTP plano por IP), los navegadores restringen `getUserMedia` e instalación PWA nativa, por lo que Face Scan Beta activará automáticamente el botón de cámara nativa del celular (`MOBILE_CAMERA_FALLBACK`). Al apuntar un dominio real con HTTPS mediante `./infraestructura/deploy-vps.sh --tls` (Caddy) o Certbot en Nginx/Apache, se habilitan de inmediato la cámara en vivo e instalación PWA en Android/iOS.

---

## Desarrollo Local y Pruebas

### Backend
```bash
cd backend
python3 -m venv .venv
.venv/bin/pip install -r requirements.txt
.venv/bin/pytest -v
.venv/bin/uvicorn app.main:app --reload --port 8000
```

### Frontend
```bash
cd frontend
npm install
npm run build
npm run dev
```
