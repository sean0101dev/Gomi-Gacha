import { execFileSync } from 'node:child_process';
import { networkInterfaces } from 'node:os';
import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { createServer } from 'vite';

const addresses = Object.values(networkInterfaces()).flat().filter(i => i.family === 'IPv4' && !i.internal).map(i => i.address);
const dir = new URL('../.certs/', import.meta.url);
mkdirSync(dir, { recursive: true, mode: 0o700 });
const path = name => new URL(name, dir).pathname;
const openssl = args => execFileSync('openssl', args, { stdio: 'pipe' });
if (!existsSync(path('root.key'))) {
  openssl(['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-keyout', path('root.key'), '-out', path('root.crt'), '-days', '7', '-subj', '/CN=Gomi Gacha local development', '-addext', 'basicConstraints=critical,CA:TRUE', '-addext', 'keyUsage=critical,keyCertSign,cRLSign']);
}
writeFileSync(path('server.ext'), `subjectAltName=DNS:localhost,IP:127.0.0.1${addresses.map(ip => `,IP:${ip}`).join('')}\nbasicConstraints=critical,CA:FALSE\nkeyUsage=critical,digitalSignature,keyEncipherment\nextendedKeyUsage=serverAuth\n`);
openssl(['req', '-new', '-newkey', 'rsa:2048', '-nodes', '-keyout', path('server.key'), '-out', path('server.csr'), '-subj', '/CN=localhost']);
openssl(['x509', '-req', '-in', path('server.csr'), '-CA', path('root.crt'), '-CAkey', path('root.key'), '-CAcreateserial', '-CAserial', path('root.srl'), '-out', path('server.crt'), '-days', '7', '-extfile', path('server.ext')]);
const server = await createServer({
  server: { host: '0.0.0.0', port: 5173, strictPort: true, https: { key: readFileSync(path('server.key')), cert: readFileSync(path('server.crt')) } },
});
await server.listen();
server.printUrls();
console.log(`On iPhone, install and trust ONLY the public certificate: ${path('root.crt')}`);
console.log('Transfer root.crt using AirDrop from Finder. Never transfer root.key or server.key.');
console.log('After testing, remove the Gomi Gacha certificate profile from your phone. Certificates expire after 7 days.');
