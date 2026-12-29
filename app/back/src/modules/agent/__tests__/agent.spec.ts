import 'reflect-metadata';
import assert from 'node:assert/strict';
import { createServer, IncomingMessage, Server } from 'node:http';
import { AddressInfo } from 'node:net';
import { after, before, test } from 'node:test';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import { JwtAuthGuard } from '../../../common/guards/jwt-auth.guard';
import { AgentController } from '../agent.controller';
import { AgentService } from '../agent.service';

/**
 * Levanta solo el módulo del agente contra un harness de mentira. No usa
 * AppModule a propósito: ese se conecta a la base de datos del .env.
 */
const JWT_SECRET = 'secreto-de-prueba-solo-para-los-tests';
const KEY = 'clave-de-prueba-solo-para-los-tests-xx';

let app: INestApplication;
let harness: Server;
let base: string;
let token: string;
let last: { method?: string; url?: string; auth?: string; body?: Record<string, unknown> };
let reply: { status: number; body: string };
const env: Record<string, string | undefined> = { JWT_SECRET, HARNESS_API_KEY: KEY };

async function readBody(req: IncomingMessage): Promise<string> {
  let data = '';
  for await (const chunk of req) data += chunk;
  return data;
}

before(async () => {
  harness = createServer(async (req, res) => {
    const raw = await readBody(req);
    last = { method: req.method, url: req.url, auth: req.headers.authorization, body: raw ? JSON.parse(raw) : undefined };
    res.writeHead(reply.status, { 'Content-Type': 'application/json' }).end(reply.body);
  });
  await new Promise<void>((resolve) => harness.listen(0, '127.0.0.1', resolve));
  env.HARNESS_URL = `http://127.0.0.1:${(harness.address() as AddressInfo).port}/`;

  const jwt = new JwtService({ secret: JWT_SECRET });
  token = await jwt.signAsync({ sub: 7, email: 'prueba@example.com' });
  const config = { get: (key: string) => env[key] } as unknown as ConfigService;
  const service = new AgentService(config);
  const moduleRef = await Test.createTestingModule({
    controllers: [AgentController],
    providers: [{ provide: AgentService, useValue: service }],
  })
    .overrideGuard(JwtAuthGuard)
    .useValue(new JwtAuthGuard(jwt, config))
    .compile();
  app = moduleRef.createNestApplication({ logger: false });
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
  await app.listen(0, '127.0.0.1');
  base = `http://127.0.0.1:${(app.getHttpServer().address() as AddressInfo).port}/agent`;
});

after(async () => {
  await app?.close();
  harness?.close();
});

function send(path: string, init: { method?: string; json?: unknown; form?: FormData; auth?: boolean } = {}) {
  const headers: Record<string, string> = {};
  if (init.auth !== false) headers.Authorization = `Bearer ${token}`;
  if (init.json !== undefined) headers['Content-Type'] = 'application/json';
  return fetch(base + path, {
    method: init.method ?? 'POST',
    headers,
    body: init.form ?? (init.json !== undefined ? JSON.stringify(init.json) : undefined),
  });
}

test('agente: exige sesión', async () => {
  for (const [method, path] of [['POST', '/chat'], ['GET', '/documents'], ['POST', '/documents'], ['DELETE', '/documents/x'], ['POST', '/approvals/x']]) {
    assert.equal((await send(path, { method, auth: false })).status, 401, `${method} ${path}`);
  }
});

test('agente: el usuario sale del token, no del cuerpo', async () => {
  reply = { status: 200, body: '{"status":"done","answer":"hola"}' };
  const res = await send('/chat', { json: { prompt: 'hola', userId: '99' } });
  assert.equal(res.status, 200);
  assert.equal((await res.json()).answer, 'hola');
  assert.equal(last.body?.userId, '7');
  assert.equal(last.auth, `Bearer ${KEY}`);

  await send('/documents?subjectId=bd&userId=99', { method: 'GET' });
  assert.equal(last.url, '/documents?userId=7&subjectId=bd');
});

test('agente: valida la entrada', async () => {
  assert.equal((await send('/chat', { json: { prompt: '' } })).status, 400);
  assert.equal((await send('/approvals/x', { json: { approved: 'quizá' } })).status, 400);
  assert.equal((await send('/documents/x', { method: 'DELETE' })).status, 400);
});

test('agente: sube texto conservando las tildes y rechaza otros formatos', async () => {
  reply = { status: 200, body: '{"id":"d1"}' };
  const form = new FormData();
  form.append('subjectId', 'bd');
  form.append('file', new Blob(['normalización']), 'Guía.md');
  assert.equal((await send('/documents', { form })).status, 201);
  assert.deepEqual(last.body, { userId: '7', subjectId: 'bd', name: 'Guía.md', text: 'normalización' });

  for (const [name, content] of [['virus.exe', 'x'], ['vacio.txt', '  '], ['roto.pdf', 'no es un pdf']]) {
    const bad = new FormData();
    bad.append('subjectId', 'bd');
    bad.append('file', new Blob([content]), name);
    assert.equal((await send('/documents', { form: bad })).status, 400, name);
  }
});

test('agente: traduce los errores del harness', async () => {
  for (const [from, to] of [[404, 404], [409, 409], [401, 502], [502, 502], [504, 504]]) {
    reply = { status: from, body: '{"error":"x"}' };
    assert.equal((await send('/chat', { json: { prompt: 'hola' } })).status, to, `${from}`);
  }
  reply = { status: 200, body: '<html>' };
  assert.equal((await send('/chat', { json: { prompt: 'hola' } })).status, 502);
});

test('agente: sin configurar o apagado responde 503', async () => {
  const url = env.HARNESS_URL;
  for (const value of [undefined, 'http://127.0.0.1:1']) {
    env.HARNESS_URL = value;
    assert.equal((await send('/chat', { json: { prompt: 'hola' } })).status, 503);
  }
  env.HARNESS_URL = url;
});
