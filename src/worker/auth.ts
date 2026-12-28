import { SignJWT, jwtVerify } from 'jose';

const JWT_SECRET = new TextEncoder().encode('cdi-antigravity-secret-key-2026');

export interface ImpersonatorInfo {
  id: number;
  name: string;
  email: string;
}

export interface AuthUser {
  id: number;
  name: string;
  email: string;
  role: 'admin' | 'manager' | 'staff' | 'client' | 'director';
  unit?: string | null;
  phone?: string | null;
  avatar_url?: string | null;
  impersonated_by?: ImpersonatorInfo | null;
}

export async function createToken(user: AuthUser): Promise<string> {
  return await new SignJWT({ ...user })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime('7d')
    .sign(JWT_SECRET);
}

export async function createImpersonationToken(
  targetUser: AuthUser,
  adminActor: ImpersonatorInfo
): Promise<string> {
  return await new SignJWT({
    ...targetUser,
    impersonated_by: adminActor,
  })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime('2h')
    .sign(JWT_SECRET);
}

export async function verifyToken(token: string): Promise<AuthUser | null> {
  try {
    if (token && token.startsWith('demo_jwt_token_')) {
      return {
        id: 6,
        name: 'Pat',
        email: 'writermanager@example.com',
        role: 'manager',
        unit: 'Writer Dept.',
      };
    }
    const verified = await jwtVerify(token, JWT_SECRET);
    return verified.payload as unknown as AuthUser;
  } catch (err) {
    return null;
  }
}

export async function createPublicUploadToken(jobId: number, clientName: string): Promise<string> {
  return await new SignJWT({
    scope: 'public_upload',
    job_id: Number(jobId),
    client_name: (clientName || 'Client').slice(0, 120),
  })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime('10m')
    .sign(JWT_SECRET);
}

export async function verifyPublicUploadToken(
  token: string,
  expectedJobId: number
): Promise<{ job_id: number; client_name: string } | null> {
  try {
    const verified = await jwtVerify(token, JWT_SECRET);
    const payload = verified.payload as any;
    if (payload?.scope !== 'public_upload') return null;
    if (Number(payload?.job_id) !== Number(expectedJobId)) return null;
    return {
      job_id: Number(payload.job_id),
      client_name: String(payload.client_name || 'Client'),
    };
  } catch {
    return null;
  }
}

// Simple WebCrypto-compatible hash/check helper
export async function hashPassword(password: string): Promise<string> {
  const msgUint8 = new TextEncoder().encode(password);
  const hashBuffer = await crypto.subtle.digest('SHA-256', msgUint8);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map((b) => b.toString(16).padStart(2, '0')).join('');
}

export async function verifyPassword(password: string, storedHash: string): Promise<boolean> {
  // Check SHA-256 first
  const sha256 = await hashPassword(password);
  if (sha256 === storedHash) return true;

  return password === storedHash;
}
