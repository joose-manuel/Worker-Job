import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildBaseQuery, mergeQueries } from '../query-builder';

/**
 * Tests del armado de consultas de búsqueda.
 *
 * El bug que cubren: `base` era `role + ' ' + keywords` a pelo. Cuando el
 * usuario tenía el rol y las keywords diciendo lo mismo (cosa normal: pones
 * "desarrollador de software" en el rol y "desarrollador de software" en las
 * keywords), la query base quedaba duplicada:
 *
 *   "desarrollador de software desarrolaldor de software"
 *
 * Esa cadena se mandaba tal cual a los cuatro portales en cada escaneo. Como
 * no significa nada, la primera de las cuatro búsquedas no servía para nada.
 */

test('colapsa la query cuando rol y keywords dicen lo mismo', () => {
  assert.equal(buildBaseQuery('desarrollador de software', 'desarrollador de software'), 'desarrollador de software');
});

test('tolera un typo en las keywords sin duplicar el rol', () => {
  // Este es el caso exacto que se vio en el log de producción.
  assert.equal(buildBaseQuery('desarrollador de software', 'desarrolaldor de software'), 'desarrollador de software');
});

test('ignora acentos y mayúsculas al comparar', () => {
  assert.equal(buildBaseQuery('Desarrollador JavaScript', 'desarrollador javascript'), 'desarrollador javascript');
  assert.equal(buildBaseQuery('Ingeniero', 'ingenieria'), 'ingeniero');
});

test('combina rol y keywords cuando aportan cosas distintas', () => {
  assert.equal(buildBaseQuery('desarrollador backend', 'node typescript'), 'desarrollador backend node typescript');
});

test('quita palabras repetidas dentro de la misma cadena', () => {
  assert.equal(buildBaseQuery('react react nativo', 'react'), 'react nativo');
});

test('se queda con las keywords si el rol está vacío', () => {
  assert.equal(buildBaseQuery('', 'python, django'), 'python django');
});

test('se queda con el rol si las keywords están vacías', () => {
  assert.equal(buildBaseQuery('devops', ''), 'devops');
});

test('devuelve vacío si no hay nada', () => {
  assert.equal(buildBaseQuery('', ''), '');
});

test('no se pasa de 6 palabras', () => {
  const result = buildBaseQuery('a b c d', 'e f g h i j k l m n');
  assert.ok(result.split(' ').length <= 6, `esperaba máximo 6 palabras, dio ${result}`);
});

test('mergeQueries quita la base repetida entre las de la IA', () => {
  assert.deepEqual(mergeQueries('devops', ['devops', 'sre']), ['devops', 'sre']);
});

test('mergeQueries compara sin distinguir mayúsculas ni acentos', () => {
  assert.deepEqual(mergeQueries('Ingeniero Civil', ['ingeniero civil', 'INGENIERO']), ['Ingeniero Civil']);
});

test('mergeQueries descarta fragmentos demasiado cortos', () => {
  assert.deepEqual(mergeQueries('devops', ['ab', 'sre kubernetes']), ['devops', 'sre kubernetes']);
});

test('mergeQuotes no devuelve una lista vacía si la base es corta', () => {
  // "a" se descarta por longitud, pero la base manda sobre todo.
  assert.deepEqual(mergeQueries('go developer', []), ['go developer']);
});
