// Texto legal único de RESGER CRM. Se usa en el modal del CRM y en las páginas de la landing:
// el archivo src/legalContent.ts de la landing es una copia de este. Si cambias uno, cambia el otro
// y sube LEGAL_VERSION. Revisar con un abogado antes de publicar.

export const LEGAL_VERSION = '1.1';
export const LEGAL_DATE = '22 de diciembre de 2026';
export const LEGAL_CONTACT_EMAIL = 'stecnologicas97@gmail.com';
export const LEGAL_CONTROLLER = 'Soluciones Tecnológicas SoftDev';
export const LEGAL_DOMICILE = 'Itagüí, Antioquia, Colombia';

export interface LegalSection {
  title: string;
  paragraphs?: string[];
  items?: string[];
  /** Párrafos que van después de la lista. */
  after?: string[];
}

export const PRIVACY_TITLE = 'Política de Tratamiento de Datos Personales';

export const PRIVACY_SECTIONS: LegalSection[] = [
  {
    title: '1. Quién trata tus datos',
    paragraphs: [
      `RESGER CRM es una plataforma de gestión de ventas, clientes e inventario operada por ${LEGAL_CONTROLLER} (SoftDev), con domicilio en ${LEGAL_DOMICILE}. Para asuntos de datos personales escribe a ${LEGAL_CONTACT_EMAIL}.`,
      'SoftDev actúa con dos roles distintos:',
    ],
    items: [
      'Responsable: de los datos de quienes se registran en RESGER (cuenta, programa piloto y soporte) y de los registros técnicos del servicio.',
      'Encargado: de los datos que cada negocio registra en su espacio sobre sus propios clientes, empleados y ventas. Esos datos pertenecen al negocio, que es su responsable; SoftDev solo los trata para prestar el servicio y siguiendo sus instrucciones.',
    ],
  },
  {
    title: '2. Qué datos tratamos',
    items: [
      'Cuenta: nombre completo, correo electrónico y contraseña (el proveedor de autenticación la guarda cifrada). Foto de perfil, si la agregas.',
      'Programa piloto: nombre, teléfono, correo electrónico y tipo de negocio.',
      'Datos del negocio: nombre de la empresa, productos, inventario, precios y costos, ventas (total, descuento, método de pago y notas) y reportes.',
      'Clientes del negocio: nombre, correo, teléfono y dirección, y los datos de contacto que se escriban al vender sin registrar al cliente.',
      'Catálogo público, si el negocio lo activa: nombre, descripción, logo, portada y WhatsApp del negocio, y nombre, descripción, precio y fotos de los productos que elija. Es información visible para cualquier persona en internet.',
      'Equipo del negocio: nombre, correo, rol y, cuando el administrador lo registra, el salario.',
      'Datos técnicos: registros de acceso y seguridad, como la dirección IP y la fecha y hora de conexión.',
    ],
    after: ['No solicitamos datos sensibles ni de menores de edad. Por favor no los ingreses en la plataforma.'],
  },
  {
    title: '3. Para qué los usamos',
    items: [
      'Crear y administrar tu cuenta y autenticarte.',
      'Prestar el servicio de CRM y punto de venta: registrar ventas, clientes e inventario y generar reportes.',
      'Publicar el catálogo o la carta del negocio, cuando este lo activa.',
      'Enviar correos operativos: confirmación de cuenta, recuperación de contraseña e invitaciones.',
      'Contactarte por el programa piloto y dar soporte técnico.',
      'Prevenir fraude y accesos no autorizados, y mejorar la seguridad del servicio.',
      'Cumplir obligaciones legales y tributarias.',
    ],
    after: ['No vendemos datos personales ni los usamos para publicidad de terceros.'],
  },
  {
    title: '4. Autorización',
    paragraphs: [
      'Al crear tu cuenta o inscribirte al programa piloto marcas la casilla de aceptación. Esa es tu autorización previa, expresa e informada para tratar tus datos según esta política. Puedes revocarla escribiendo al correo de contacto, salvo cuando exista un deber legal o contractual de conservar la información.',
      'Cada negocio que usa RESGER debe contar con la autorización de sus propios clientes y empleados antes de registrar sus datos. Por eso el sistema pide confirmarlo al registrar un cliente.',
    ],
  },
  {
    title: '5. Tus derechos',
    paragraphs: ['Como titular de datos personales puedes:'],
    items: [
      'Conocer, actualizar y rectificar tus datos.',
      'Solicitar prueba de la autorización que diste.',
      'Ser informado sobre el uso que se ha dado a tus datos.',
      'Revocar la autorización o solicitar la supresión de tus datos cuando no se respeten los principios y derechos previstos en la ley.',
      'Acceder de forma gratuita a tus datos personales.',
      'Presentar quejas ante la Superintendencia de Industria y Comercio (SIC), una vez agotado el trámite ante nosotros.',
    ],
  },
  {
    title: '6. Cómo ejercer tus derechos',
    paragraphs: [
      `Escribe a ${LEGAL_CONTACT_EMAIL} indicando tu nombre, el correo con el que te registraste, qué solicitas y, si aplica, los documentos que lo respalden. Podemos pedirte información adicional para verificar tu identidad.`,
      'Consultas: respondemos en máximo 10 días hábiles, prorrogables por 5 días hábiles más con aviso de los motivos. Reclamos: respondemos en máximo 15 días hábiles, prorrogables por 8 días hábiles más.',
      'Si tus datos los registró un negocio sobre ti (por ejemplo, eres cliente de una tienda que usa RESGER), dirige la solicitud primero a ese negocio, que es su responsable. Nosotros le ayudaremos a atenderla.',
      'Lo mismo aplica si haces un pedido desde un catálogo público: tus datos van en un mensaje de WhatsApp que tú envías al negocio. La página del catálogo no los guarda ni los envía a SoftDev.',
    ],
  },
  {
    title: '7. Proveedores y transferencia internacional',
    paragraphs: [
      'Para operar usamos proveedores tecnológicos que tratan datos por nuestra cuenta. Algunos están fuera de Colombia, por lo que tus datos se transfieren a otros países, principalmente Estados Unidos:',
    ],
    items: [
      'Supabase: base de datos y autenticación. Los servidores están en Estados Unidos (región AWS us-west-2).',
      'Vercel: alojamiento de la aplicación, la página web y los catálogos públicos. Puede registrar la dirección IP del visitante.',
      'Google (Gmail): envío de los correos de la cuenta, como la confirmación del registro y la recuperación de contraseña. Recibe tu dirección de correo y el contenido del mensaje.',
      'Google Fonts: tipografías. El navegador se conecta a Google para descargarlas, y Google recibe la dirección IP del visitante.',
    ],
    after: [
      'Solo compartimos los datos necesarios para prestar el servicio. Al aceptar esta política autorizas estas transferencias. Si cambiamos de proveedor, actualizaremos esta lista.',
    ],
  },
  {
    title: '8. Cuánto tiempo los conservamos',
    paragraphs: [
      'Conservamos los datos mientras tu cuenta esté activa y por el tiempo que exijan obligaciones legales, contractuales o tributarias. Después los eliminamos o anonimizamos. Los datos de un negocio se conservan mientras use el servicio; al cancelarlo, puede pedirnos su eliminación.',
    ],
  },
  {
    title: '9. Seguridad',
    paragraphs: [
      'Aplicamos medidas técnicas y organizativas razonables: conexión cifrada (HTTPS), contraseñas almacenadas cifradas y acceso con usuario y contraseña. Ningún sistema es completamente seguro. Si ocurre un incidente que afecte tus datos, te informaremos y avisaremos a las autoridades cuando corresponda.',
    ],
  },
  {
    title: '10. Cookies y almacenamiento local',
    paragraphs: [
      'RESGER guarda en tu navegador la sesión iniciada y tus preferencias (por ejemplo, país e IVA). El catálogo público guarda en el navegador del visitante los productos que agrega a su pedido. Son necesarios para que funcionen. No usamos cookies de publicidad ni de analítica.',
    ],
  },
  {
    title: '11. Vigencia y cambios',
    paragraphs: [
      `Esta política (versión ${LEGAL_VERSION}) rige desde el ${LEGAL_DATE}. Si la modificamos, publicaremos la nueva versión y, cuando el cambio sea importante, te pediremos aceptarla de nuevo. Las bases de datos permanecen vigentes mientras exista la relación con el usuario o el negocio.`,
    ],
  },
];

export const TERMS_TITLE = 'Términos y Condiciones de Uso';

export const TERMS_SECTIONS: LegalSection[] = [
  {
    title: '1. Aceptación',
    paragraphs: [
      'Al marcar la casilla de aceptación al registrarte y usar RESGER CRM, aceptas estos términos y la Política de Tratamiento de Datos Personales.',
    ],
  },
  {
    title: '2. Licencia de uso',
    paragraphs: [
      `${LEGAL_CONTROLLER} (SoftDev) otorga una licencia limitada, no exclusiva, intransferible y revocable para usar la plataforma.`,
    ],
  },
  {
    title: '3. Propiedad intelectual',
    paragraphs: [
      `Todo el software, código fuente, diseños, marcas y funcionalidades de RESGER CRM son propiedad de ${LEGAL_CONTROLLER}.`,
    ],
  },
  {
    title: '4. Obligaciones del usuario',
    items: [
      'Usar la plataforma de manera lícita.',
      'Proteger sus credenciales.',
      'No intentar acceder sin autorización.',
      'No copiar ni revender el software.',
      'No realizar ingeniería inversa.',
    ],
  },
  {
    title: '5. Datos de clientes y empleados del negocio',
    paragraphs: ['El negocio que usa RESGER es el responsable de los datos personales de sus clientes y empleados. Por eso debe:'],
    items: [
      'Contar con la autorización de cada persona antes de registrar sus datos.',
      'Usar esos datos solo para los fines que informó a sus titulares.',
      'Atender las solicitudes de sus titulares (consultar, corregir o eliminar sus datos).',
      'No cargar datos sensibles ni de menores de edad.',
    ],
    after: [
      'SoftDev actúa como encargado: trata esos datos solo para prestar el servicio, aplica medidas de seguridad, guarda confidencialidad y, al terminar el servicio, los elimina o devuelve a solicitud del negocio, salvo que la ley exija conservarlos.',
    ],
  },
  {
    title: '6. Catálogo público',
    paragraphs: ['El negocio puede publicar un catálogo o una carta en internet. Si lo hace, el negocio:'],
    items: [
      'Decide qué productos publica y es responsable de que los precios, las descripciones y la disponibilidad sean correctos y estén actualizados.',
      'Declara que tiene derecho a usar las fotos, los textos, los logos y las marcas que publica, y autoriza a SoftDev a mostrarlos en el catálogo.',
      'Es el único vendedor: responde ante sus clientes por los pedidos, los pagos, las entregas, las garantías y las devoluciones, y cumple las normas de protección al consumidor.',
      'Es responsable de los datos personales que reciba en los pedidos.',
      'No publica productos ilegales ni contenido engañoso.',
    ],
    after: [
      'SoftDev no participa en la venta ni recibe los pagos, y puede ocultar un catálogo que incumpla estos términos. El negocio puede ocultarlo en cualquier momento.',
    ],
  },
  {
    title: '7. Disponibilidad del servicio',
    paragraphs: [
      'SoftDev procurará mantener la plataforma disponible, pero no garantiza disponibilidad ininterrumpida debido a mantenimientos, fallas técnicas o servicios de terceros.',
    ],
  },
  {
    title: '8. Limitación de responsabilidad',
    paragraphs: [
      'SoftDev no será responsable por pérdidas indirectas, lucro cesante o interrupciones ocasionadas por terceros, proveedores de nube o eventos fuera de su control razonable.',
    ],
  },
  {
    title: '9. Suspensión de cuentas',
    paragraphs: [
      'SoftDev podrá suspender cuentas por incumplimiento de estos términos, uso fraudulento o actividades que comprometan la seguridad.',
    ],
  },
  {
    title: '10. Terminación',
    paragraphs: [
      'El usuario podrá cancelar el servicio en cualquier momento y SoftDev podrá terminar la relación por incumplimiento contractual.',
    ],
  },
  {
    title: '11. Ley aplicable y contacto',
    paragraphs: [
      `Estos términos se rigen por las leyes de la República de Colombia. Versión ${LEGAL_VERSION}, vigente desde el ${LEGAL_DATE}. Para cualquier consulta escribe a ${LEGAL_CONTACT_EMAIL}.`,
    ],
  },
];
