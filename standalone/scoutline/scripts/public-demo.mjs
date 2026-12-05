import net from 'node:net';
import { createHash } from 'node:crypto';

const address = 'review@scoutline.test';

function bodyReceipt(lines) {
  const separator = lines.indexOf('');
  if (separator < 0 || !lines.slice(0, separator).includes('Content-Transfer-Encoding: base64')) return null;
  const encoded = lines.slice(separator + 1).join('');
  const body = Buffer.from(encoded, 'base64');
  if (!body.length || body.toString('base64') !== encoded) return null;
  return createHash('sha256').update(body).digest('hex');
}

const sink = net.createServer((socket) => {
  let buffer = '';
  let senderAccepted = false;
  let recipientAccepted = false;
  let receiving = false;
  let size = 0;
  let message = [];
  socket.setEncoding('ascii');
  socket.setTimeout(5000, () => socket.destroy());
  socket.on('error', () => socket.destroy());
  socket.write('220 Scoutline review SMTP\r\n');
  socket.on('data', (chunk) => {
    buffer += chunk;
    if (buffer.length > 256 * 1024) {
      socket.end('552 Demo message too large\r\n');
      return;
    }
    let end;
    while ((end = buffer.indexOf('\r\n')) >= 0) {
      const line = buffer.slice(0, end);
      buffer = buffer.slice(end + 2);
      if (receiving) {
        if (line === '.') {
          const receipt = bodyReceipt(message);
          socket.write(receipt ? `250 Verified test receipt SHA256 ${receipt}\r\n` : '554 Invalid MIME body\r\n');
          receiving = false;
          if (receipt) console.log('테스트 SMTP 수신 완료');
        } else {
          size += line.length;
          if (size > 256 * 1024) {
            socket.end('552 Demo message too large\r\n');
            return;
          }
          message.push(line);
        }
      } else if (line.startsWith('EHLO ')) {
        socket.write('250 Scoutline review SMTP\r\n');
      } else if (line.startsWith('MAIL FROM:')) {
        senderAccepted = line === `MAIL FROM:<${address}>`;
        recipientAccepted = false;
        socket.write(senderAccepted ? '250 Sender accepted\r\n' : '550 Demo sender only\r\n');
      } else if (line.startsWith('RCPT TO:')) {
        recipientAccepted = senderAccepted && line === `RCPT TO:<${address}>`;
        socket.write(recipientAccepted ? '250 Recipient accepted\r\n' : '550 Demo inbox only\r\n');
      } else if (line === 'DATA' && recipientAccepted) {
        receiving = true;
        size = 0;
        message = [];
        socket.write('354 Send message\r\n');
      } else if (line === 'QUIT') {
        socket.end('221 Bye\r\n');
      } else {
        socket.write('503 Invalid SMTP command sequence\r\n');
      }
    }
  });
});

await new Promise((resolve, reject) => {
  sink.once('error', reject);
  sink.listen(0, '127.0.0.1', resolve);
});

Object.assign(process.env, {
  HOST: '127.0.0.1',
  SCOUTLINE_PUBLIC_DEMO: '1',
  SMTP_HOST: '127.0.0.1',
  SMTP_PORT: String(sink.address().port),
  SMTP_SECURITY: 'plain',
  SMTP_USER: '',
  SMTP_PASS: '',
  SMTP_FROM: address,
});

await import('../server.mjs');
