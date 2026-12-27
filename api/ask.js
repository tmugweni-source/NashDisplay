// Relay: keeps the Meta API key off the glasses and streams answers back
// as one JSON object per line: {t:text} {s:status} {clear:true} {e:error} {done:true}
import { createHash, timingSafeEqual } from 'node:crypto';

const hash = (s) => createHash('sha256').update(String(s)).digest();
const same = (a, b) => timingSafeEqual(hash(a), hash(b));

async function readBody(req) {
  if (req.body !== undefined) return typeof req.body === 'string' ? JSON.parse(req.body) : req.body;
  let raw = '';
  for await (const c of req) {
    raw += c;
    if (raw.length > 100_000) throw new Error('too large');
  }
  return JSON.parse(raw);
}

const fail = (res, code, e) => {
  res.statusCode = code;
  res.setHeader('Content-Type', 'application/json');
  res.end(JSON.stringify({ e }));
};

function prompt(tz) {
  let now;
  try { now = new Date().toLocaleString('en-GB', { timeZone: tz, dateStyle: 'full', timeStyle: 'short' }); }
  catch { tz = 'UTC'; now = new Date().toUTCString(); }
  return `You answer on a small heads-up display in smart glasses. The wearer may be walking.
Lead with the answer. Aim for under 60 words unless asked for more.
Plain text only: no markdown, tables, links or emoji. Short sentences.
Questions are often dictated, so allow for misheard words.
Search the web for anything current. Do not narrate your steps.
Local time: ${now} (${tz}).`;
}

export default async function handler(req, res) {
  const { MODEL_API_KEY: key, ACCESS_CODE: code, MODEL: model = 'muse-spark-1.3' } = process.env;
  const base = process.env.META_BASE_URL || 'https://api.meta.ai/v1';

  if (req.method !== 'POST') return fail(res, 405, 'POST only');
  if (!key) return fail(res, 500, 'MODEL_API_KEY is not set on the server.');
  if (!code || code.length < 8) return fail(res, 500, 'Set ACCESS_CODE (8+ characters) on the server.');
  let given = '';
  try { given = decodeURIComponent(req.headers['x-access-code'] || ''); } catch { /* treated as wrong */ }
  if (!same(given, code)) return fail(res, 401, 'Wrong access code.');

  let body;
  try { body = await readBody(req); } catch { return fail(res, 400, 'Bad request.'); }
  const input = (Array.isArray(body?.messages) ? body.messages : [])
    .filter((m) => m && ['user', 'assistant'].includes(m.role) && typeof m.content === 'string' && m.content)
    .slice(-12)
    .map((m) => ({ role: m.role, content: m.content.slice(0, 6000) }));
  if (input.at(-1)?.role !== 'user') return fail(res, 400, 'No question.');

  const abort = new AbortController();
  res.on('close', () => abort.abort());

  const core = { model, instructions: prompt(String(body.tz || 'UTC')), input, stream: true };
  const tools = [{ type: 'web_search' }];
  // If the API rejects an optional field, retry with less rather than failing.
  const attempts = [{ ...core, tools, store: false }, { ...core, tools }, core];
  let up;
  try {
    for (const a of attempts) {
      up = await fetch(`${base}/responses`, {
        method: 'POST',
        signal: abort.signal,
        headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
        body: JSON.stringify(a),
      });
      if (up.status !== 400) break;
    }
  } catch {
    if (!abort.signal.aborted) fail(res, 502, 'Could not reach Meta.');
    return;
  }
  if (!up.ok) {
    console.error('Meta API', up.status, (await up.text()).slice(0, 500));
    const msg = { 401: 'Meta rejected the API key.', 402: 'Meta API credit has run out.', 403: 'This API key has no access.', 429: 'Rate limit or credit reached. Try again shortly.' };
    return fail(res, 502, msg[up.status] || `Meta returned an error (${up.status}).`);
  }

  res.statusCode = 200;
  res.setHeader('Content-Type', 'application/x-ndjson; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store, no-transform');
  const send = (o) => res.write(JSON.stringify(o) + '\n');
  send({ s: 'Thinking' });

  let finished = false;
  const onEvent = (ev) => {
    if (ev.type === 'response.output_text.delta') send({ t: ev.delta });
    else if (ev.type === 'response.output_item.added' && ev.item?.type === 'web_search_call') { send({ clear: true }); send({ s: 'Searching' }); }
    else if (ev.type === 'response.completed') { finished = true; send({ done: true }); }
    else if (ev.type === 'response.incomplete') { finished = true; send({ e: 'Answer was cut short.' }); }
    else if (ev.type === 'response.failed' || ev.type === 'error') { finished = true; send({ e: 'Meta could not finish that answer.' }); }
  };

  try {
    const dec = new TextDecoder();
    let buf = '';
    for await (const chunk of up.body) {
      buf += dec.decode(chunk, { stream: true });
      const lines = buf.split(/\r?\n/);
      buf = lines.pop();
      for (const l of lines) {
        if (!l.startsWith('data:')) continue;
        const d = l.slice(5).trim();
        if (!d || d === '[DONE]') continue;
        try { onEvent(JSON.parse(d)); } catch { /* skip malformed event */ }
      }
    }
    if (!finished) send({ e: 'Connection dropped.' });
  } catch {
    if (!abort.signal.aborted) send({ e: 'Connection dropped.' });
  }
  res.end();
}
