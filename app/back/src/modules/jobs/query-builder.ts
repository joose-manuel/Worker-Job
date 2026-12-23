/**
 * Utilidades puras para armar las consultas de búsqueda de empleo.
 *
 * Aquí vive la lógica que se prueba sin red ni base de datos.
 */

/**
 * Normaliza texto de búsqueda: minúsculas, sin acentos, sin puntuación y sin
 * espacios repetidos. Sirve para COMPARAR dos textos, no para buscar: los
 * portales funcionan mal si les mandas texto normalizado.
 */
function normalizeForCompare(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9+#.\s-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Divide en palabras, quitando lo que no aporta a una búsqueda. */
function words(value: string): string[] {
  return normalizeForCompare(value)
    .split(' ')
    .filter((w) => w.length > 0);
}

/**
 * Dice si dos palabras son "la misma" para efectos de búsqueda.
 *
 * La comparación exacta no basta. El caso real que择 salió en producción era
 * rol="desarrollador de software" con keywords="desarrolaldor de software":
 * un simple typo. Y "ingenieria" vs "ingeniero" es lo mismo. Si no se
 * detectan, la query base queda duplicada y uno de cada cuatro searches se
 * desperdicia.
 *
 * La tolerancia es deliberadamente asimétrica: una palabra es redundante si la
 * corta es prefijo de la larga. Así "ingenier" quita a "ingeniería", y
 * "desarrollador" quita a "desarrollador", pero "desarrolaldor" NO le quita a
 * "desarrollador" porque no es prefijo... salvo que también comparamos distancia
 * de Levenshtein por debajo de un umbral.
 */
function isSameWord(a: string, b: string): boolean {
  if (a === b) return true;
  if (a.length < 3 || b.length < 3) return false;

  // Prefijo: "ingenier" dentro de "ingenieria".
  if (a.startsWith(b) || b.startsWith(a)) return true;

  // Levenshtein acotado: "desarrollador" vs "desarrolaldor" (una letra).
  return levenshtein(a, b) <= typoTolerance(a, b);
}

/** Cuántas erratas toleramos según el largo de la palabra. */
function typoTolerance(a: string, b: string): number {
  const longer = Math.max(a.length, b.length);
  if (longer <= 5) return 0; // cortas: coincidencia exacta
  if (longer <= 8) return 1; // "desarrollador" toleraría 1
  return 2;
}

/** Distancia de Levenshtein, con corte temprano. */
function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  if (a.length === 0) return b.length;
  if (b.length === 0) return a.length;

  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      row[j] = Math.min(prev[j] + 1, row[j - 1] + 1, prev[j - 1] + cost);
    }
    prev = row;
  }
  return prev[b.length];
}

/** Quita palabras repetidas o casi repetidas, conservando el orden. */
function dedupe(list: string[]): string[] {
  const out: string[] = [];
  for (const item of list) {
    const key = normalizeForCompare(item);
    if (!key) continue;
    if (out.some((existing) => isSameWord(normalizeForCompare(existing), key))) continue;
    out.push(item);
  }
  return out;
}

/**
 * Arma la consulta base de un escaneo a partir del rol y las skills.
 *
 * Antes esto era `role + ' ' + keywords` a pelo, y cuando el usuario tenía
 * las dos cosas parecidas pasaba esto:
 *
 *   rol:      "desarrollador de software"
 *   keywords: "desarrolaldor de software"
 *   resultado: "desarrollador de software desarrolaldor de software"
 *
 * Esa cadena se mandaba tal cual a los cuatro portales y, como no significa
 * nada, el primero de los cuatro searches no encontraba nada útil. Uno de cada
 * cuatro búsquedas del escaneo se desperdiciaba siempre.
 *
 * Ahora: si el rol ya dice lo mismo que las keywords, se queda con el rol; si
 * solo se solapan en parte, se combina sin repetir; y siempre se limpian las
 * palabras sueltas de más.
 */
export function buildBaseQuery(role: string, keywords: string): string {
  const roleWords = words(role);
  const keywordWords = words(keywords);

  if (roleWords.length === 0) {
    return dedupe(keywordWords).slice(0, 6).join(' ');
  }
  if (keywordWords.length === 0) {
    return dedupe(roleWords).slice(0, 6).join(' ');
  }

  // Las keywords que el rol ya dice (con tolerancia a typos) no aportan nada.
  const extra = keywordWords.filter((w) => !roleWords.some((rw) => isSameWord(normalizeForCompare(rw), normalizeForCompare(w))));

  if (extra.length === 0) {
    return dedupe(roleWords).slice(0, 6).join(' ');
  }

  return dedupe([...roleWords, ...extra]).slice(0, 6).join(' ');
}

/**
 * Junta la consulta base con las que generó la IA, quitando duplicados.
 *
 * La comparación es insensible a mayúsculas, acentos y typos, porque los
 * portales no distinguen entre "Desarrollador Java" y "desarrollador java" pero
 * sí cuentan cada resultado como una búsqueda distinta.
 */
export function mergeQueries(base: string, extras: string[]): string[] {
  const all = dedupe([base, ...extras.map((q) => q.trim())])
    .map((q) => q.replace(/\s+/g, ' ').trim())
    .filter((q) => q.length >= 3);

  return all.slice(0, 6);
}
