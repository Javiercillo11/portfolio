/* Duración de cada puesto a partir de data-from / data-to ("AAAA-MM") del <li> de Experiencia.
   Sin data-to el puesto sigue en curso y cuenta hasta el mes actual: el día 1 de cada mes suma uno,
   sin tener que tocar el HTML. Los meses se cuentan enteros, incluido el de inicio
   (sep. 2021 – ago. 2022 son 12 meses). */

const parse = (s) => { const [y, m] = s.split('-').map(Number); return { y, m }; };

export function monthsWorked(from, to, now = new Date()) {
  const a = parse(from);
  const b = to ? parse(to) : { y: now.getFullYear(), m: now.getMonth() + 1 };
  return Math.max(1, (b.y - a.y) * 12 + (b.m - a.m) + 1);
}

/* Menos de un año, en meses; desde 12 meses, en años completos. */
export function formatDuration(months, lang = 'es') {
  const en = lang === 'en';
  if (months < 12) return en ? `${months} ${months === 1 ? 'month' : 'months'}` : `${months} ${months === 1 ? 'mes' : 'meses'}`;
  const years = Math.floor(months / 12);
  return en ? `${years} ${years === 1 ? 'year' : 'years'}` : `${years} ${years === 1 ? 'año' : 'años'}`;
}

/* Años de experiencia en total: la suma de todos los puestos, redondeada al año más cercano
   (con 6 meses o más sube: 3 años y 6 meses ya cuentan como 4). */
export function totalYears(months) {
  return Math.floor(months / 12) + (months % 12 >= 6 ? 1 : 0);
}

/* Rellena los .job-dur de cada puesto y el total de «Sobre mí» (también al cambiar de idioma).
   El total solo suma los puestos de desarrollo (los <li> sin data-line). */
export function fillDurations(lang) {
  let total = 0;
  document.querySelectorAll('#experiencia [data-from]').forEach((li) => {
    const months = monthsWorked(li.dataset.from, li.dataset.to);
    if (!li.dataset.line) total += months;   // otras líneas (arbitraje) no son años de desarrollo
    const out = li.querySelector('.job-dur');
    if (out) out.textContent = ` · ${formatDuration(months, lang)}`;
  });
  const years = totalYears(total);
  document.querySelectorAll('[data-exp-total]').forEach((el) => {
    el.textContent = lang === 'en' ? `${years}+ years in development` : `+${years} años en desarrollo`;
  });
}
