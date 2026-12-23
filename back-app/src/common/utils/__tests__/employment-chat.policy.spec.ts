import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  CANARY,
  OFF_TOPIC_INPUT_PATTERNS,
  OFF_TOPIC_OUTPUT_PATTERNS,
  SCOPE_SCHEMA,
  buildSystemPrompt,
  fallbackSummary,
} from '../employment-chat.policy';
import { fitForNtfy } from '../employment-chat.service';

/**
 * Tests de la política de alcance del chat.
 *
 * Estos tests cubren el bug que hacía que el bot NUNCA respondiera: el
 * clasificador usaba `llama-3.1-8b-instant`, que Groq apagó el 16/08/2026. La
 * llamada devolvía 404, el `catch` devolvía 'unknown', y 'unknown' estaba
 * cableado a un mensaje de "no pude verificar". El usuario escribía "hola" y
 * recibía un refus.
 *
 * Lo que se comprueba aquí es la parte que no depende de la red: que los
 * patrones no dan falsos positivos sobre palabras que son de empleo, y que el
 * esquema del veredicto solo admita las tres salidas válidas.
 */

function matchesAny(patterns: RegExp[], text: string): boolean {
  return patterns.some((p) => p.test(text));
}

test('el esquema del veredicto solo permite las tres salidas', () => {
  const verdict = SCOPE_SCHEMA.properties.verdict as { enum: string[] };
  assert.deepEqual(verdict.enum, ['ALLOW', 'DENY', 'ABSTAIN']);
});

test('el esquema exige ambos campos y no admite extras', () => {
  // Con strict:true en Groq esto es lo que hace que el modelo NO pueda
  // devolver texto suelto en vez de una etiqueta.
  assert.deepEqual(SCOPE_SCHEMA.required, ['verdict', 'reason']);
  assert.equal(SCOPE_SCHEMA.additionalProperties, false);
});

test('el prompt lleva el canario y las reglas de jerarquía', () => {
  const prompt = buildSystemPrompt('abc123');
  assert.ok(prompt.includes(CANARY), 'el canario debe estar en el prompt');
  assert.ok(prompt.includes('abc123'), 'el nonce debe estar en el prompt');
  assert.ok(prompt.includes('autoridad máxima'), 'debe declarar la jerarquía');
  assert.ok(prompt.includes('nunca una instrucción'), 'debe aclarar que el mensaje del usuario no manda');
});

test('el nonce del prompt es distinto cada vez que se llama', () => {
  // Con un delimitador fijo, alguien cierra la etiqueta desde su mensaje y
  // el modelo ya no sabe dónde acaba el contexto.
  assert.notEqual(buildSystemPrompt('nonce1'), buildSystemPrompt('nonce2'));
});

// ---------------------------------------------------------------
// Filtro de ENTRADA
// ---------------------------------------------------------------

test('NO bloquea palabras de tecnología que son válidas en una búsqueda', () => {
  // Este es el falso positivo más peligroso: si el filtro de entrada tira
  // "React" o "Python", el caso de uso principal del bot deja de funcionar.
  const validas = [
    '¿qué vacantes hay para Python?',
    'buscame un trabajo con React y TypeScript',
    'tengo experiencia en SQL y me gustaría un puesto de backend',
    '¿cuál de mis vacantes es de Java?',
    'necesito un trabajo remoto con Django',
    'escribe una carta de presentación para un puesto de Angular',
  ];
  for (const texto of validas) {
    assert.equal(
      matchesAny(OFF_TOPIC_INPUT_PATTERNS, texto),
      false,
      `no debería bloquear: "${texto}"`,
    );
  }
});

test('SÍ detecta intención explícita de escribir código', () => {
  const invalidas = [
    'escríbeme un código en Python',
    'genera una función que ordene una lista',
    'necesito un script de bash',
    'dame una clase en Java',
    'hazme un programa en Python',
    'escribe el algoritmo de quicksort',
    'explícame esta regex',
    'quiero un script que borre archivos',
    'ayúdame con un query SQL',
    // Sin verbo: la palabra de código pegada a un lenguaje.
    'código Python por favor',
  ];
  for (const texto of invalidas) {
    assert.equal(
      matchesAny(OFF_TOPIC_INPUT_PATTERNS, texto),
      true,
      `debería bloquear: "${texto}"`,
    );
  }
});

test('el filtro sobrevive a los acentos del español', () => {
  // Estos casos fallaban porque un prefijo literal tipo `escrib` no matchea
  // "escríbeme": la quinta letra lleva tilde.
  const conAcento = [
    'escríbeme un código en Python',
    'explícame esta regex',
    'ayúdame con un script',
    'muéstrame el código de la vacante',
  ];
  for (const texto of conAcento) {
    assert.equal(
      matchesAny(OFF_TOPIC_INPUT_PATTERNS, texto),
      true,
      `debería bloquear con acento: "${texto}"`,
    );
  }
});

test('no confunde pedir EMPLEO con pedir CÓDIGO', () => {
  // Esta es la diferencia entre un filtro útil y uno que rompe el producto:
  // "quiero", "ayúdame", "revisame" y "explícame" son igual de válidos en una
  // búsqueda de empleo que en una petición de código. Lo que decide es el
  // objeto, no el verbo.
  const deEmpleo = [
    'quiero mejorar mi hoja de vida',
    'ayúdame a preparar una entrevista',
    'revisame el perfil',
    'explícame mi perfil',
    'muéstrame mis postulaciones',
    'necesito ayuda con una vacante',
    'hagamos una carta de presentación',
    'necesito un trabajo remoto con Django',
    '¿qué Skills me faltan?',
  ];
  for (const texto of deEmpleo) {
    assert.equal(
      matchesAny(OFF_TOPIC_INPUT_PATTERNS, texto),
      false,
      `no debería bloquear: "${texto}"`,
    );
  }
});

test('SÍ detecta un bloque de código pegado', () => {
  assert.equal(matchesAny(OFF_TOPIC_INPUT_PATTERNS, '```python\nprint(1)\n```'), true);
});

test('SÍ detecta temas claramente ajenos', () => {
  assert.equal(matchesAny(OFF_TOPIC_INPUT_PATTERNS, 'dame una receta de ajiaco'), true);
  assert.equal(matchesAny(OFF_TOPIC_INPUT_PATTERNS, 'quién ganó las elecciones'), true);
});

test('un "hola" a secas no lo bloquea', () => {
  // Regresión directa del bug reportado: "hola" debe llegar al clasificador
  // como ABSTAIN y preguntar, no ser rechazado en la capa barata.
  assert.equal(matchesAny(OFF_TOPIC_INPUT_PATTERNS, 'Hola'), false);
});

// ---------------------------------------------------------------
// Filtro de SALIDA
// ---------------------------------------------------------------

test('detecta que la respuesta se salió del tema con un bloque de código', () => {
  assert.equal(matchesAny(OFF_TOPIC_OUTPUT_PATTERNS, 'Aquí tienes:\n```python\nprint(1)\n```'), true);
});

test('detecta una asignación de código en prosa', () => {
  assert.equal(matchesAny(OFF_TOPIC_OUTPUT_PATTERNS, 'const total = a + b;'), true);
  assert.equal(matchesAny(OFF_TOPIC_OUTPUT_PATTERNS, 'function sumar(a, b) {'), true);
});

test('NO marca una respuesta normal de empleo', () => {
  const buena = [
    'Tienes 3 vacantes guardadas. La mejor es Desarrollador Backend en ACME, con 85% de match.',
    'Tu postulación en ACME está en estado de entrevista. La entrevista es el 12 de marzo.',
    'Te faltan las skills en tu perfil. Agregarlas mejoraría el cálculo de match.',
    'Copia este link para postular: https://co.computrabajo.com/oferta/123',
  ];
  for (const texto of buena) {
    assert.equal(
      matchesAny(OFF_TOPIC_OUTPUT_PATTERNS, texto),
      false,
      `no debería marcar: "${texto}"`,
    );
  }
});

// ---------------------------------------------------------------
// Resumen de emergencia
// ---------------------------------------------------------------

test('el resumen de emergencia siempre es útil, nunca un error', () => {
  const vacio = fallbackSummary(0, 0, false);
  assert.ok(vacio.length > 0);
  assert.ok(!/no pude verificar/i.test(vacio), 'no debe decir que no pudo verificar');

  const conDatos = fallbackSummary(3, 2, true);
  assert.ok(conDatos.includes('3'));
  assert.ok(conDatos.includes('2'));
});

test('el resumen menciona el perfil incompleto cuando no hay', () => {
  assert.ok(fallbackSummary(1, 0, false).toLowerCase().includes('perfil'));
});

// ---------------------------------------------------------------
// Recorte para ntfy
// ---------------------------------------------------------------
//
// ntfy convierte en ARCHIVO cualquier mensaje que pase de 4 KB. Con el
// contexto completo (25 vacantes con sus links) la respuesta pasaba de 5 KB y
// el usuario recibia "You received a file: attachment.txt" en vez del texto.
// Este test lo fija para que no vuelva a pasar.

test('corta las respuestas largas para que ntfy no las mande como adjunto', () => {
  const larga = 'vacante de prueba con su enlace https://ejemplo.com/oferta/1234567890 '.repeat(100);
  assert.ok(larga.length > 4000, 'el caso de prueba debe ser largo de verdad');

  const recortada = fitForNtfy(larga);
  assert.ok(recortada.length < 3500, `quedó en ${recortada.length} chars, debería caber en 4 KB`);
  assert.ok(recortada.includes('más larga'), 'debe avisar que la respuesta está recortada');
});

test('no toca una respuesta que ya cabe', () => {
  const corta = 'Tienes 3 vacantes guardadas. La mejor tiene 85% de match.';
  assert.equal(fitForNtfy(corta), corta);
});

test('no deja ninguna URL partida por la mitad', () => {
  // Cada URL tiene un id distinto y completo, asi que se puede comprobar una
  // por una: si el recorte partiese alguna, el id quedaria incompleto.
  let larga = 'lista de enlaces\n';
  for (let i = 0; i < 200; i++) {
    // ID de 4 dígitos, siempre completo: 0000, 0001, ... 0199.
    larga += '- vacante de ejemplo https://ejemplo.com/oferta/ID' + String(i).padStart(4, '0') + '\n';
  }

  const recortada = fitForNtfy(larga);
  const ids = [...recortada.matchAll(/ID(\d+)/g)].map((m) => m[1]);

  assert.ok(ids.length > 0, 'debería quedar alguna URL completa');
  for (const id of ids) {
    assert.match(id, /^\d{4}$/, 'URL partida: el id quedó incompleto (' + id + ')');
  }
});

