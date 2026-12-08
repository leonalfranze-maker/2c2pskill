// PACO JOSE for the browser (WebCrypto only, no library, no network).
// Same scheme as templates/node/paco/jose.js:
//   request  = JWE( JWS( { request: <body> } ) )
//     JWS: PS256, merchant signing private key, claims iss=apiKey, aud="PacoAudience", iat/nbf/exp(+5 min)/jti
//     JWE: RSA-OAEP (SHA-1) + A128CBC-HS256, PACO encryption public key, header kid = PACO key id
//   response = decrypt with merchant encryption private key, verify PS256 with PACO signing public key,
//              iss="PacoIssuer", aud=apiKey, body in the `response` claim.
// Keys: PEM or bare Base64; SPKI / PKCS#1 / X.509 certificate for public keys, PKCS#8 / PKCS#1 for private keys.
// This file is pasted inline into the HTML testers (one file, double-click). UAT keys only.
const PacoJose = (() => {
  const enc = new TextEncoder(), dec = new TextDecoder();
  const b64ToBytes = (b64) => Uint8Array.from(atob(b64.replace(/\s+/g, '')), (c) => c.charCodeAt(0));
  const bytesToB64 = (u8) => { let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode(...u8.subarray(i, i + 0x8000)); return btoa(s); };
  const b64url = (u8) => bytesToB64(u8).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const b64urlToBytes = (s) => b64ToBytes(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4));
  const b64urlJson = (o) => b64url(enc.encode(JSON.stringify(o)));
  const concat = (...a) => { const out = new Uint8Array(a.reduce((n, x) => n + x.length, 0)); let o = 0; for (const x of a) { out.set(x, o); o += x.length; } return out; };

  // ---- minimal DER ----
  function readTlv(u8, pos) {
    const tag = u8[pos]; let len = u8[pos + 1], hdr = 2;
    if (len & 0x80) { const n = len & 0x7f; len = 0; for (let i = 0; i < n; i++) len = len * 256 + u8[pos + 2 + i]; hdr = 2 + n; }
    return { tag, start: pos, hdr, len, end: pos + hdr + len, body: u8.subarray(pos + hdr, pos + hdr + len) };
  }
  const children = (tlv) => { const out = []; let p = 0; while (p < tlv.body.length) { const c = readTlv(tlv.body, p); out.push(c); p = c.end; } return out; };
  const derLen = (n) => { if (n < 128) return [n]; const b = []; while (n) { b.unshift(n & 0xff); n >>= 8; } return [0x80 | b.length, ...b]; };
  const der = (tag, body) => concat(new Uint8Array([tag, ...derLen(body.length)]), body);
  const RSA_ALG_ID = new Uint8Array([0x30, 0x0d, 0x06, 0x09, 0x2a, 0x86, 0x48, 0x86, 0xf7, 0x0d, 0x01, 0x01, 0x01, 0x05, 0x00]);

  function parseKey(text) {
    const t = String(text || '').trim().replace(/\\n/g, '\n');
    if (!t) throw new Error('empty');
    const m = t.match(/-----BEGIN ([A-Z ]+)-----([\s\S]*?)-----END \1-----/);
    return { label: m ? m[1] : '', der: b64ToBytes(m ? m[2] : t) };
  }
  // -> SPKI bytes
  function toSpki(text) {
    const { label, der: d } = parseKey(text);
    const top = readTlv(d, 0), kids = children(top);
    if (label === 'CERTIFICATE' || (kids[0]?.tag === 0x30 && children(kids[0])[0]?.tag === 0xa0)) { // X.509: tbs -> subjectPublicKeyInfo
      const tbs = children(kids[0]); const i = tbs[0].tag === 0xa0 ? 6 : 5;
      return der(tbs[i].tag, tbs[i].body);
    }
    if (label === 'RSA PUBLIC KEY' || (kids.length === 2 && kids[0].tag === 0x02)) // PKCS#1 -> SPKI
      return der(0x30, concat(RSA_ALG_ID, der(0x03, concat(new Uint8Array([0]), d))));
    return d; // already SPKI
  }
  // -> PKCS#8 bytes
  function toPkcs8(text) {
    const { label, der: d } = parseKey(text);
    if (label === 'ENCRYPTED PRIVATE KEY') throw new Error('password-protected key: export it without a password (PKCS#8)');
    const kids = children(readTlv(d, 0));
    if (label === 'RSA PRIVATE KEY' || (kids.length >= 9 && kids[1].tag === 0x02)) // PKCS#1 -> PKCS#8
      return der(0x30, concat(new Uint8Array([0x02, 0x01, 0x00]), RSA_ALG_ID, der(0x04, d)));
    return d;
  }

  // What kind of key is this? Used to explain a key that won't import.
  function describeKey(text) {
    let label, d;
    try { ({ label, der: d } = parseKey(text)); } catch { return 'not Base64 / PEM: check that the whole key is on one line (or in quotes) and nothing is cut off'; }
    if (/ENCRYPTED/.test(label)) return 'a password-protected private key: export it without a password (PKCS#8)';
    if (/CERTIFICATE/.test(label)) return 'a certificate';
    const hex = Array.from(d.slice(0, 64), (b) => b.toString(16).padStart(2, '0')).join('');
    if (hex.includes('2a8648ce3d0201')) return 'an EC key, not RSA: PACO needs RSA (4096) keys';
    let kids; try { kids = children(readTlv(d, 0)); } catch { return 'not a key (the data is cut off or isn\'t a key)'; }
    if (kids[0]?.tag === 0x30 && kids[1]?.tag === 0x03) return 'a PUBLIC key';
    if (kids.length === 2 && kids[0].tag === 0x02 && kids[1].tag === 0x02) return 'a PUBLIC key (PKCS#1)';
    if (kids[0]?.tag === 0x30 && kids[1]?.tag === 0x04) return 'a password-protected private key: export it without a password (PKCS#8)';
    if (kids[0]?.tag === 0x02 && (kids[1]?.tag === 0x30 || kids.length >= 9)) return 'a private key';
    return 'not a recognisable RSA key';
  }

  const PSS = { name: 'RSA-PSS', hash: 'SHA-256' };
  const OAEP = { name: 'RSA-OAEP', hash: 'SHA-1' }; // JWA "RSA-OAEP" = SHA-1 / MGF1-SHA-1
  async function importKeys(k) {
    const imp = async (what, fn, text, wantPrivate) => {
      try { return await fn(); } catch (e) {
        const kind = describeKey(text);
        const hint = wantPrivate && /PUBLIC/.test(kind) ? ' Put the PRIVATE key here: the one "Generate my 2 key pairs" wrote into the file (or your merchant-…-private.pem). The public key is the one you upload to the PACO Portal.'
          : !wantPrivate && kind === 'a private key' ? ' Put PACO\'s PUBLIC key here (or leave it empty in UAT to use the built-in one). Never share a private key.' : '';
        throw new Error(`${what}: this is ${kind}.${hint}`);
      }
    };
    return {
      merchantSigningPrivate: await imp('MERCHANT_SIGNING_PRIVATE_KEY', () => crypto.subtle.importKey('pkcs8', toPkcs8(k.merchantSigningPrivateKey), PSS, false, ['sign']), k.merchantSigningPrivateKey, true),
      merchantEncryptionPrivate: await imp('MERCHANT_ENCRYPTION_PRIVATE_KEY', () => crypto.subtle.importKey('pkcs8', toPkcs8(k.merchantEncryptionPrivateKey), OAEP, false, ['decrypt']), k.merchantEncryptionPrivateKey, true),
      pacoEncryptionPublic: await imp('PACO_ENCRYPTION_PUBLIC_KEY', () => crypto.subtle.importKey('spki', toSpki(k.pacoEncryptionPublicKey), OAEP, false, ['encrypt']), k.pacoEncryptionPublicKey, false),
      pacoSigningPublic: await imp('PACO_SIGNING_PUBLIC_KEY', () => crypto.subtle.importKey('spki', toSpki(k.pacoSigningPublicKey), PSS, false, ['verify']), k.pacoSigningPublicKey, false),
    };
  }

  // A128CBC-HS256 (RFC 7518 5.2.3): 32-byte key = 16 MAC + 16 AES
  async function cbcHs256(cek, iv, aad, data, decrypt, tag) {
    const macKey = await crypto.subtle.importKey('raw', cek.slice(0, 16), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
    const aesKey = await crypto.subtle.importKey('raw', cek.slice(16), 'AES-CBC', false, [decrypt ? 'decrypt' : 'encrypt']);
    const al = new Uint8Array(8); new DataView(al.buffer).setUint32(4, aad.length * 8);
    const mac = async (ct) => new Uint8Array(await crypto.subtle.sign('HMAC', macKey, concat(aad, iv, ct, al))).slice(0, 16);
    if (!decrypt) { const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-CBC', iv }, aesKey, data)); return { ct, tag: await mac(ct) }; }
    const want = await mac(data); if (want.length !== tag.length || want.some((b, i) => b !== tag[i])) throw new Error('JWE authentication tag mismatch');
    return new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-CBC', iv }, aesKey, data));
  }

  async function encryptRequest(body, { keys, apiKey, kid }) {
    const now = Math.floor(Date.now() / 1000);
    const head = b64urlJson({ alg: 'PS256', typ: 'JWT' });
    const claims = b64urlJson({ request: body, iss: apiKey, aud: 'PacoAudience', iat: now, nbf: now, exp: now + 300, jti: crypto.randomUUID() });
    const sig = new Uint8Array(await crypto.subtle.sign({ name: 'RSA-PSS', saltLength: 32 }, keys.merchantSigningPrivate, enc.encode(`${head}.${claims}`)));
    const jws = `${head}.${claims}.${b64url(sig)}`;
    const prot = b64urlJson({ alg: 'RSA-OAEP', enc: 'A128CBC-HS256', kid, typ: 'JWT', cty: 'JWT' });
    const cek = crypto.getRandomValues(new Uint8Array(32)), iv = crypto.getRandomValues(new Uint8Array(16));
    const ek = new Uint8Array(await crypto.subtle.encrypt({ name: 'RSA-OAEP' }, keys.pacoEncryptionPublic, cek));
    const { ct, tag } = await cbcHs256(cek, iv, enc.encode(prot), enc.encode(jws), false);
    return [prot, b64url(ek), b64url(iv), b64url(ct), b64url(tag)].join('.');
  }

  const isCompactJwe = (t) => /^[\w-]+\.[\w-]+\.[\w-]+\.[\w-]+\.[\w-]+$/.test(String(t || '').trim());

  async function decryptResponse(text, { keys, apiKey }) {
    const [prot, ek, iv, ct, tag] = String(text).trim().split('.');
    const header = JSON.parse(dec.decode(b64urlToBytes(prot)));
    if (header.alg !== 'RSA-OAEP' || header.enc !== 'A128CBC-HS256') throw new Error(`Unexpected JWE algorithms ${header.alg} / ${header.enc}`);
    let cek;
    try { cek = new Uint8Array(await crypto.subtle.decrypt({ name: 'RSA-OAEP' }, keys.merchantEncryptionPrivate, b64urlToBytes(ek))); }
    catch { throw new Error('Could not decrypt the response with YOUR encryption private key. Is the matching public key the one registered in the PACO Portal?'); }
    const jws = dec.decode(await cbcHs256(cek, b64urlToBytes(iv), enc.encode(prot), b64urlToBytes(ct), true, b64urlToBytes(tag)));
    const [h, p, s] = jws.split('.');
    const jh = JSON.parse(dec.decode(b64urlToBytes(h)));
    if (jh.alg !== 'PS256') throw new Error(`Unexpected signature algorithm ${jh.alg}`);
    const ok = await crypto.subtle.verify({ name: 'RSA-PSS', saltLength: 32 }, keys.pacoSigningPublic, b64urlToBytes(s), enc.encode(`${h}.${p}`));
    if (!ok) throw new Error('Signature check failed: the response is not signed by the PACO signing key you loaded.');
    const claims = JSON.parse(dec.decode(b64urlToBytes(p)));
    const warn = [];
    if (claims.iss !== 'PacoIssuer') warn.push(`iss is "${claims.iss}"`);
    const aud = Array.isArray(claims.aud) ? claims.aud : [claims.aud];
    if (!aud.includes(apiKey)) warn.push('aud is not your API key');
    return { body: claims.response ?? claims, warnings: warn };
  }

  // Two RSA-4096 pairs for a new merchant: private keys PKCS#8 PEM (keep), public keys Base64 SPKI (upload to the PACO Portal)
  async function generateKeyPair() {
    const kp = await crypto.subtle.generateKey({ name: 'RSA-PSS', modulusLength: 4096, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }, true, ['sign', 'verify']);
    const priv = new Uint8Array(await crypto.subtle.exportKey('pkcs8', kp.privateKey));
    const pub = new Uint8Array(await crypto.subtle.exportKey('spki', kp.publicKey));
    const pem = (label, u8) => `-----BEGIN ${label}-----\n${bytesToB64(u8).match(/.{1,64}/g).join('\n')}\n-----END ${label}-----\n`;
    return { privatePem: pem('PRIVATE KEY', priv), publicPem: pem('PUBLIC KEY', pub), publicBase64: bytesToB64(pub) };
  }

  // PACO's UAT public keys: public download on https://devzone.2c2p.com/docs/integration-1 (2C2P-JOSE-Key-UAT.zip)
  const UAT_PACO_KEYS = {
    kid: '7664a2ed0dee4879bdfca0e8ce1ac313',
    encryption: 'MIICIjANBgkqhkiG9w0BAQEFAAOCAg8AMIICCgKCAgEAviq4wrTmVMkRHouiHLUonJ1d6ss6nNreJ0JWpLwmTwAM7l35g8AFIvE8PqwWevtjuil9JZ1T1zwQTP8aM3s5/RzX5yFIhec/O14jib7Nmi4jACeJqDlHsnYzeCPw8WOhgmxWKHcORNLpn68jgnhLrKwh3Mooz/hXtIwGuNe/pYU7i/QaiuOjtmIcQ3yxJWjiHsllaogobZjbwMzwhp1fJ6ELmZp0FJvDrE8dn4UU9yzPFNzQ4gJzJAS/JKLXjfDw5mDQdw80vbzYuxksU0bc/3+DwY6hqaVJsP2AST7dCTR1wYzevzPxp0HMDmz1Ia/hSrmTPRhSa0qvxHMriVHUJvJeLTNI3cWM0RI9ukR7/v6vcf8ZwOZ+u7w4YfLpPCQFN7zGUN9Hho0pWBVYOstqsF5h/ZgBOlEHgSYY3CJdscV1+vKUvmFPiwkOdVxhc571RX56o+V71ZIGjXeYeqd3KNnND1JNsOn4hRPbk8Cl0e8CfZnEePfqtbFQGrzRU3GvSXscMb51TlvZu9i0toJdIJ4DiOCkUlB2sDI4x7N9ROOEbAD8uv68/jZqTM2paUNRN7Xvaa2LUCis3acadiyLt0tpuOT0sY2OejhLJshwNfTfc67gdtCJ3diddZWkXYpBgkMhuVj3TSx85sUklbGGJkzkwNsC0JhMSo7ZqbYxczECAwEAAQ==',
    signing: 'MIICIjANBgkqhkiG9w0BAQEFAAOCAg8AMIICCgKCAgEAkEOCDQxCbyv/n1jadyDDL9KLRddF7W2eVNf7GwVeqlq3CVor0QHiU+yweO3b622NZAPDBy/GFeJJH5lwdJUbYojFWtHUqYN7/HoTHF50KhAbLMhnllsULuyVgG1l3m9xSjRJtQSaIZP5jF4LSM+m69Xd7U2qoTczMOaNZ36yWZzxN/OUQMjb2cWeZCLhVPf6zJwA35kC57NK2n1DDvvyFvLnh9gBd8EOkJuT9us1r01Ya3XpFHhXy1fTg9bmWXDMwMm5stnhmGOF2d6Uv4rYGqk67nRzX0ZEGrWW6X0tzeQESkQShx0algKIXeM/2RBfit1QHDHhI70CYTqt1eG05Cpr5u7FdvD4pk8fqfW8xJsmoZisQNQnov0oriUqrB1wZvWL8+calfoX0nxWMVlP37LspA6O2+dlnjFxpDQSjnfWVFyS6fKvr8jXWI6KG6L11J+yAXY4KjqGK+wEnH2yf8tK8NLkIAWNstlUQrycEkk4mP6ElKwkOMpRND0ArG1cG0uMx+VXd1vrWG6UePa+GHmgHbgLSkjI3hpz3wbpE5cbp73dbIgryeC0AeLY7kKDt7pMQpkg3gNxcvTGXjZYc1TQ5siuD1RBJUR5Lv/P8jjyQnB4D67AEuL1pw5acKQ3tfOEF+iuzzzV5zeSj5T5rYR1GpuPOqTz97AWSxawDUsCAwEAAQ==',
  };
  return { describeKey, importKeys, encryptRequest, decryptResponse, isCompactJwe, generateKeyPair, UAT_KID: UAT_PACO_KEYS.kid, UAT_PACO_KEYS };
})();
