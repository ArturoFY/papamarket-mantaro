export const DELIVERY_LABELS: Record<string, string> = {
  RECOJO_CHACRA: 'Recojo en chacra',
  ENTREGA_MERCADO: 'Entrega en mercado',
  ENVIO_COORDINADO: 'Envío coordinado',
};

export const PAYMENT_LABELS: Record<string, string> = {
  EFECTIVO: 'Efectivo',
  YAPE: 'Yape',
  PLIN: 'Plin',
  TRANSFERENCIA: 'Transferencia',
};

export const UNIT_SHORT: Record<string, string> = {
  kg: 'kg',
  saco_50kg: 'saco 50 kg',
  caja: 'caja',
  arroba: 'arroba',
  unidad: 'unidad',
  tonelada: 'tonelada',
  atado: 'atado',
  litro: 'litro',
};

export const FRAUD_REASON_LABELS: Record<string, string> = {
  ESTAFADOR_PAGO: 'Pidió adelanto sospechoso / estafa de pago',
  PRODUCTO_FALSO: 'Producto falso o engaño en cantidad/calidad',
  SUPLANTACION_IDENTIDAD: 'Posible suplantación de identidad o DNI ajeno',
  NO_ENTREGO_PEDIDO: 'No entregó la cosecha acordada',
  PRECIO_ENGANOSO: 'Precio o condiciones engañosas',
  OTRO: 'Otro incidente grave',
};

export const INQUIRY_STATUS_LABELS: Record<string, string> = {
  CONTACTED: 'Contactado',
  AGREED: 'Acuerdo cerrado',
  COMPLETED: 'Completado',
  CANCELLED: 'Cancelado',
};

export const VERIFICATION_LABELS: Record<string, string> = {
  PENDING: 'Falta verificación DNI/Rostro',
  VERIFIED_BETA: 'Identidad Verificada (Beta)',
  SUSPENDED: 'Suspendido en revisión',
  BANNED: 'Bloqueado por fraude',
};

export function formatPen(value: number): string {
  return `S/ ${Number(value || 0).toLocaleString('es-PE', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}
