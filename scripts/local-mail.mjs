/**
 * Lightweight zero-dependency local SMTP mail catcher + HTTP inbox viewer/API
 * Used in local development and automated tests (email verification & password reset)
 * without requiring external SMTP credentials or Docker.
 *
 * SMTP listens on SMTP_PORT (default 1025)
 * HTTP API listens on MAIL_CATCHER_HTTP_PORT (default 1080):
 *   GET  /messages        -> JSON array of captured emails (newest first)
 *   DELETE /messages      -> Clear inbox
 *   GET  /health          -> { ok: true }
 */
import net from 'node:net';
import http from 'node:http';
import crypto from 'node:crypto';

const SMTP_PORT = Number(process.env.SMTP_PORT || 1025);
const HTTP_PORT = Number(process.env.MAIL_CATCHER_HTTP_PORT || 1080);

const messages = [];

function parseRawEmail(raw) {
  const normalized = raw.replace(/\r\n/g, '\n');
  const splitIdx = normalized.indexOf('\n\n');
  const headerPart = splitIdx >= 0 ? normalized.slice(0, splitIdx) : normalized;
  const body = splitIdx >= 0 ? normalized.slice(splitIdx + 2) : '';
  const headers = {};
  for (const line of headerPart.split('\n')) {
    const idx = line.indexOf(':');
    if (idx > 0) {
      const key = line.slice(0, idx).trim().toLowerCase();
      const val = line.slice(idx + 1).trim();
      headers[key] = val;
    }
  }
  return { headers, body };
}

const smtpServer = net.createServer((socket) => {
  let state = 'CMD';
  let mailFrom = '';
  let rcptTo = [];
  let dataBuf = '';

  socket.write('220 studyos.local ESMTP Ready\r\n');

  let lineBuf = '';
  socket.on('data', (chunk) => {
    lineBuf += chunk.toString('utf8');
    if (state === 'DATA') {
      const endIdx = lineBuf.indexOf('\r\n.\r\n');
      if (endIdx !== -1) {
        dataBuf += lineBuf.slice(0, endIdx);
        lineBuf = lineBuf.slice(endIdx + 5);
        const parsed = parseRawEmail(dataBuf);
        messages.unshift({
          id: crypto.randomUUID(),
          receivedAt: new Date().toISOString(),
          from: mailFrom || parsed.headers['from'] || '',
          to: rcptTo.length ? rcptTo : [parsed.headers['to'] || ''],
          subject: parsed.headers['subject'] || '',
          headers: parsed.headers,
          body: parsed.body,
          raw: dataBuf,
        });
        if (messages.length > 200) messages.pop();
        state = 'CMD';
        mailFrom = '';
        rcptTo = [];
        dataBuf = '';
        socket.write('250 OK: message queued\r\n');
      } else {
        return;
      }
    }

    let nl;
    while ((nl = lineBuf.indexOf('\r\n')) !== -1) {
      const line = lineBuf.slice(0, nl);
      lineBuf = lineBuf.slice(nl + 2);
      const upper = line.toUpperCase();
      if (upper.startsWith('EHLO') || upper.startsWith('HELO')) {
        socket.write('250-studyos.local\r\n250 OK\r\n');
      } else if (upper.startsWith('MAIL FROM:')) {
        mailFrom = line.slice(10).trim().replace(/^<|>$/g, '');
        socket.write('250 OK\r\n');
      } else if (upper.startsWith('RCPT TO:')) {
        rcptTo.push(line.slice(8).trim().replace(/^<|>$/g, ''));
        socket.write('250 OK\r\n');
      } else if (upper === 'DATA') {
        state = 'DATA';
        socket.write('354 End data with <CR><LF>.<CR><LF>\r\n');
        break;
      } else if (upper === 'RSET') {
        mailFrom = '';
        rcptTo = [];
        dataBuf = '';
        socket.write('250 OK\r\n');
      } else if (upper === 'NOOP') {
        socket.write('250 OK\r\n');
      } else if (upper === 'QUIT') {
        socket.write('221 Bye\r\n');
        socket.end();
        break;
      } else {
        socket.write('250 OK\r\n');
      }
    }
  });
});

const httpServer = http.createServer((req, res) => {
  res.setHeader('Content-Type', 'application/json');
  if (req.url === '/health') {
    res.end(JSON.stringify({ ok: true, count: messages.length }));
    return;
  }
  if (req.url?.startsWith('/messages')) {
    if (req.method === 'DELETE') {
      messages.length = 0;
      res.end(JSON.stringify({ ok: true }));
      return;
    }
    const u = new URL(req.url, `http://127.0.0.1:${HTTP_PORT}`);
    const toFilter = u.searchParams.get('to');
    const filtered = toFilter
      ? messages.filter((m) => m.to.some((t) => t.toLowerCase().includes(toFilter.toLowerCase())))
      : messages;
    res.end(JSON.stringify({ messages: filtered }));
    return;
  }
  res.statusCode = 404;
  res.end(JSON.stringify({ error: 'Not found' }));
});

smtpServer.listen(SMTP_PORT, '127.0.0.1', () => {
  console.log(`[local-mail] SMTP catcher listening on 127.0.0.1:${SMTP_PORT}`);
});
httpServer.listen(HTTP_PORT, '127.0.0.1', () => {
  console.log(`[local-mail] HTTP inbox API listening on http://127.0.0.1:${HTTP_PORT}/messages`);
});
