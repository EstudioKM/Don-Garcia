import React from 'react';
import { MENU_FIN_DE_ANIO, TELEFONO, finDeAnioVigente, whatsapp } from '../data/contacto';

const FinDeAnio: React.FC = () => {
  if (!finDeAnioVigente()) return null;

  return (
    <section id="fin-de-anio" className="py-20 md:py-28 border-b border-white/10">
      <div className="max-w-6xl mx-auto px-6 grid md:grid-cols-[1fr_1.3fr] gap-10 md:gap-20 items-start">
        <div>
          <h2 className="text-4xl md:text-6xl font-serif leading-tight mb-4">Cena de Fin&nbsp;de&nbsp;Año</h2>
          <p className="text-gold text-xl md:text-2xl font-serif mb-8">Jueves 31 de diciembre, en la casona</p>
          <a
            href={whatsapp('Hola, quiero consultar por la cena de Fin de Año en la casona: precio, horario y lugares. Somos ___ personas.')}
            target="_blank"
            rel="noopener noreferrer"
            className="block sm:inline-block text-center bg-gold text-black px-8 py-4 rounded-sm font-bold text-base hover:bg-white transition-colors"
          >
            Consultar precio y lugares
          </a>
          <p className="text-stone-300 text-base mt-4">Por WhatsApp, al {TELEFONO}</p>
        </div>
        <dl className="space-y-6">
          {MENU_FIN_DE_ANIO.map(({ paso, platos }) => (
            <div key={paso} className="border-t border-white/15 pt-5">
              <dt className="text-gold font-semibold text-base mb-1">{paso}</dt>
              {platos.map(plato => (
                <dd key={plato} className="text-stone-200 text-lg leading-relaxed">{plato}</dd>
              ))}
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
};

export default FinDeAnio;
