// WhatsApp del restaurante. El 9 va siempre: sin él, WhatsApp no encuentra la cuenta.
export const TELEFONO = '342 505-0476';
export const whatsapp = (mensaje: string) => `https://wa.me/5493425050476?text=${encodeURIComponent(mensaje)}`;

// Cena de Fin de Año: el aviso de la portada y el bloque se apagan solos cuando termina el 31.
export const finDeAnioVigente = () => Date.now() < new Date('2027-01-01T00:00:00-03:00').getTime();

// Menú publicado por el restaurante en Instagram (28-nov-2026). No publicaron precio ni hora: se consultan.
export const MENU_FIN_DE_ANIO = [
  { paso: 'Entradas', platos: ['Vitel toné, arrollado de pollo y de carne, mayonesa de ave, pionono relleno y escabeche'] },
  {
    paso: 'Principal, a elección',
    platos: [
      'Cordero a la estaca con papas cubo',
      'Entrecot a la crema de mostaza con papas fritas',
      'Pollo relleno a la crema de limón con papas españolas',
    ],
  },
  { paso: 'Postre', platos: ['Bombón escocés'] },
  { paso: 'Brindis', platos: ['Pan dulce, budín artesanal, confituras y copa de espumante'] },
];
