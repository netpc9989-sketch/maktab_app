import crypto from 'node:crypto';
import { pathToFileURL } from 'node:url';

// منحنی P-256: کلید خصوصی باید بین ۱ و n-1 باشد.
const CURVE_ORDER = BigInt('0xFFFFFFFF00000000FFFFFFFFFFFFFFFFBCE6FAADA7179E84F3B9CAC2FC632551');

/** از «راز به‌روزرسانی» (OTA_SECRET) یک جفت‌کلید ECDSA همیشه یکسان می‌سازد؛ کلید عمومی داخل اپ می‌رود و کلید خصوصی فقط برای امضا. */
export function deriveKeys(secret) {
  if (typeof secret !== 'string' || secret.length < 20) {
    throw new Error('OTA_SECRET باید حداقل ۲۰ نویسه باشد (بهتر است ۴۰ نویسهٔ تصادفی).');
  }
  const seed = crypto.scryptSync(secret, 'maktab-ota-v1', 32);
  let d;
  for (let counter = 0; ; counter += 1) {
    const candidate = crypto.createHmac('sha256', seed).update(`key-${counter}`).digest();
    const value = BigInt(`0x${candidate.toString('hex')}`);
    if (value > 0n && value < CURVE_ORDER) {
      d = candidate;
      break;
    }
  }
  const ecdh = crypto.createECDH('prime256v1');
  ecdh.setPrivateKey(d);
  const point = ecdh.getPublicKey();
  const privateKey = crypto.createPrivateKey({
    key: { kty: 'EC', crv: 'P-256', x: point.subarray(1, 33).toString('base64url'), y: point.subarray(33, 65).toString('base64url'), d: d.toString('base64url') },
    format: 'jwk',
  });
  return { privateKey, publicBase64: point.toString('base64') };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href && process.argv[2] === 'public') {
  process.stdout.write(deriveKeys(process.env.OTA_SECRET ?? '').publicBase64);
}
