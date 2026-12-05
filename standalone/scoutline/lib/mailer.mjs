import { once } from 'node:events';
import net from 'node:net';
import tls from 'node:tls';

export const validEmail = (value) =>
  typeof value === 'string' && /^[^\s@<>(),;:"\\[\]]+@[^\s@<>(),;:"\\[\]]+\.[^\s@<>(),;:"\\[\]]+$/.test(value) &&
  /^[\x21-\x7e]+$/.test(value) && value.length <= 254;

const host = process.env.SMTP_HOST;
const security = process.env.SMTP_SECURITY || 'tls';
const port = Number(process.env.SMTP_PORT || (security === 'starttls' ? 587 : 465));
const from = process.env.SMTP_FROM;
const username = process.env.SMTP_USER || '';
const password = process.env.SMTP_PASS || '';
const loopback = ['127.0.0.1', 'localhost', '::1'].includes(host);

export const mailConfigured = Boolean(
  host && validEmail(from) && Number.isInteger(port) && port > 0 && port <= 65535 &&
  Boolean(username) === Boolean(password) &&
  (['tls', 'starttls'].includes(security) || (security === 'plain' && loopback)),
);

function smtpSession(socket) {
  let buffer = '';
  let reply = [];
  let failure;
  const received = [];
  let waiter;

  const onData = (chunk) => {
    buffer += chunk.toString('ascii');
    if (buffer.length > 32_768) {
      socket.destroy(new Error('SMTP response too large'));
      return;
    }
    for (let index; (index = buffer.indexOf('\r\n')) !== -1;) {
      const line = buffer.slice(0, index);
      buffer = buffer.slice(index + 2);
      reply.push(line);
      if (!/^\d{3} /.test(line)) continue;
      const result = { code: Number(line.slice(0, 3)), lines: reply };
      reply = [];
      if (waiter) {
        waiter.resolve(result);
        waiter = undefined;
      } else {
        received.push(result);
      }
    }
  };
  const onError = (error) => {
    failure = error;
    waiter?.reject(error);
    waiter = undefined;
  };
  const onClose = () => onError(new Error('SMTP connection closed'));
  const onTimeout = () => socket.destroy(new Error('SMTP connection timed out'));
  socket.on('data', onData).on('error', onError).on('close', onClose).setTimeout(8_000, onTimeout);

  return {
    async expect(codes, command) {
      if (command !== undefined) socket.write(command + '\r\n');
      const result = received.shift() ?? await new Promise((resolve, reject) => {
        if (failure) reject(failure);
        else waiter = { resolve, reject };
      });
      if (!codes.includes(result.code)) throw new Error(`SMTP 응답 ${result.code}`);
      return result.lines;
    },
    detach() {
      socket.off('data', onData).off('error', onError).off('close', onClose).off('timeout', onTimeout);
      socket.setTimeout(0);
    },
  };
}

function toSmtpMessage(report, recipient) {
  const subject = Buffer.from(report.subject).toString('base64');
  const content = Buffer.from(report.body).toString('base64').match(/.{1,76}/g)?.join('\r\n') || '';
  return [
    `Date: ${new Date().toUTCString()}`,
    `From: Scoutline <${from}>`,
    `To: <${recipient}>`,
    `Message-ID: <${report.id}@${from.split('@')[1]}>`,
    `Subject: =?UTF-8?B?${subject}?=`,
    'MIME-Version: 1.0',
    'Content-Type: text/plain; charset=UTF-8',
    'Content-Transfer-Encoding: base64',
    '',
    content,
    '.',
  ].join('\r\n');
}

export async function sendReport(report, recipient) {
  if (!mailConfigured || !validEmail(recipient)) throw new Error('SMTP와 수신 주소를 확인해 주세요.');

  const tlsOptions = { host, port, servername: net.isIP(host) ? undefined : host };
  let socket = security === 'tls' ? tls.connect(tlsOptions) : net.createConnection({ host, port });
  let session = smtpSession(socket);
  try {
    await session.expect([220]);
    await session.expect([250], 'EHLO scoutline.local');
    if (security === 'starttls') {
      await session.expect([220], 'STARTTLS');
      session.detach();
      socket = tls.connect({ ...tlsOptions, socket });
      session = smtpSession(socket);
      await once(socket, 'secureConnect', { signal: AbortSignal.timeout(8_000) });
      await session.expect([250], 'EHLO scoutline.local');
    }
    if (username) {
      const token = Buffer.from(`\0${username}\0${password}`).toString('base64');
      await session.expect([235], `AUTH PLAIN ${token}`);
    }
    await session.expect([250], `MAIL FROM:<${from}>`);
    await session.expect([250, 251], `RCPT TO:<${recipient}>`);
    await session.expect([354], 'DATA');
    let acknowledgement;
    try {
      [acknowledgement] = await session.expect([250], toSmtpMessage(report, recipient));
    } catch (error) {
      if (!error.message.startsWith('SMTP 응답 ')) error.deliveryUncertain = true;
      throw error;
    }
    socket.end('QUIT\r\n');
    return acknowledgement;
  } finally {
    if (!socket.writableEnded) socket.destroy();
  }
}
