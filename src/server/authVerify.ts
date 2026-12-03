import crypto from 'crypto';

export interface VerifiedFirebaseToken {
  uid: string;
  email: string;
  emailVerified: boolean;
}

const GOOGLE_CERTS_URL =
  'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';

const DEFAULT_FIREBASE_PROJECT_ID = 'gen-lang-client-0874836857';

let cachedCerts: Record<string, string> = {};
let certsExpiresAt = 0;
let lastForcedFetchAt = 0;

function decodeBase64UrlToBuffer(str: string): Buffer {
  let b64 = str.replace(/-/g, '+').replace(/_/g, '/');
  while (b64.length % 4) b64 += '=';
  return Buffer.from(b64, 'base64');
}

function decodeBase64UrlJson<T = any>(str: string): T {
  return JSON.parse(decodeBase64UrlToBuffer(str).toString('utf8'));
}

async function getGooglePublicCerts(forceRefresh = false): Promise<Record<string, string>> {
  const now = Date.now();
  if (!forceRefresh && Object.keys(cachedCerts).length > 0 && now < certsExpiresAt) {
    return cachedCerts;
  }
  if (forceRefresh && now - lastForcedFetchAt < 10_000 && Object.keys(cachedCerts).length > 0) {
    return cachedCerts;
  }

  if (forceRefresh) {
    lastForcedFetchAt = now;
  }

  const res = await fetch(GOOGLE_CERTS_URL, {
    method: 'GET',
    headers: { Accept: 'application/json' },
    signal: AbortSignal.timeout(8000),
  });

  if (!res.ok) {
    if (Object.keys(cachedCerts).length > 0) {
      return cachedCerts;
    }
    throw new Error(`Failed to fetch Google public keys: HTTP ${res.status}`);
  }

  const certs = (await res.json()) as Record<string, string>;
  const cacheControl = res.headers.get('cache-control') || '';
  const maxAgeMatch = cacheControl.match(/max-age=(\d+)/i);
  const maxAgeSecs = maxAgeMatch ? Math.max(60, parseInt(maxAgeMatch[1], 10)) : 3600;

  cachedCerts = certs;
  certsExpiresAt = now + maxAgeSecs * 1000;
  return cachedCerts;
}

/**
 * Cryptographically verifies a Firebase Auth ID token (RS256 signature against Google's
 * public X.509 certificates, strict issuer/audience matching, and expiry/time claims).
 */
export async function verifyFirebaseIdTokenStrict(
  authHeader: string | undefined,
  extraValidProjectIds: string[] = []
): Promise<VerifiedFirebaseToken | null> {
  if (!authHeader || typeof authHeader !== 'string' || !authHeader.startsWith('Bearer ')) {
    return null;
  }

  const token = authHeader.slice(7).trim();
  if (!token || token.length > 8192) {
    return null;
  }

  const parts = token.split('.');
  if (parts.length !== 3) {
    return null;
  }

  try {
    const header = decodeBase64UrlJson<{ alg?: string; kid?: string; typ?: string }>(parts[0]);
    const payload = decodeBase64UrlJson<{
      aud?: string;
      iss?: string;
      sub?: string;
      user_id?: string;
      exp?: number;
      iat?: number;
      auth_time?: number;
      email?: string;
      email_verified?: boolean;
    }>(parts[1]);

    if (!header || header.alg !== 'RS256' || typeof header.kid !== 'string' || !header.kid) {
      return null;
    }

    const validProjectIds = Array.from(
      new Set(
        [
          process.env.FIREBASE_PROJECT_ID || '',
          process.env.VITE_FIREBASE_PROJECT_ID || '',
          DEFAULT_FIREBASE_PROJECT_ID,
          ...extraValidProjectIds,
        ]
          .map((s) => (s || '').trim())
          .filter(Boolean)
      )
    );

    if (typeof payload.aud !== 'string' || !validProjectIds.includes(payload.aud)) {
      return null;
    }

    const expectedIssuer = `https://securetoken.google.com/${payload.aud}`;
    if (payload.iss !== expectedIssuer) {
      return null;
    }

    const uid = typeof payload.sub === 'string' && payload.sub.length > 0 && payload.sub.length <= 128
      ? payload.sub
      : '';
    if (!uid) {
      return null;
    }

    const nowSecs = Math.floor(Date.now() / 1000);
    if (typeof payload.exp !== 'number' || payload.exp <= nowSecs - 60) {
      return null;
    }
    if (typeof payload.iat !== 'number' || payload.iat > nowSecs + 300) {
      return null;
    }
    if (typeof payload.auth_time === 'number' && payload.auth_time > nowSecs + 300) {
      return null;
    }

    let certs = await getGooglePublicCerts(false);
    let certPem = certs[header.kid];
    if (!certPem) {
      certs = await getGooglePublicCerts(true);
      certPem = certs[header.kid];
    }
    if (!certPem) {
      return null;
    }

    const verifier = crypto.createVerify('RSA-SHA256');
    verifier.update(`${parts[0]}.${parts[1]}`);
    verifier.end();

    const sigBuffer = decodeBase64UrlToBuffer(parts[2]);
    const isSignatureValid = verifier.verify(certPem, sigBuffer);
    if (!isSignatureValid) {
      return null;
    }

    return {
      uid,
      email: typeof payload.email === 'string' ? payload.email.trim().toLowerCase() : '',
      emailVerified: Boolean(payload.email_verified),
    };
  } catch (err) {
    console.warn('[AuthVerify] Token verification failed:', (err as any)?.message || err);
    return null;
  }
}
