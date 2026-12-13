import { isValidSupabaseAuthUserId } from './supabaseGoogleIdentity.ts';
import { normalizeIndianMobile } from './phoneAuthPolicy.ts';

/**
 * Verify a Supabase Auth access token that was produced by **phone OTP**.
 *
 * Supabase Auth owns the SMS challenge (delivery and verification); the server
 * only trusts the resulting session after asking Supabase who the token belongs
 * to. The token must carry a confirmed phone and a `phone` identity — an
 * email-only or anonymous token is refused, so this path cannot be used to
 * upgrade a weaker session.
 */

export interface VerifiedPhoneIdentity {
  id: string;
  phone: string;
  email?: string;
  name?: string;
}

interface VerifyPhoneIdentityInput {
  projectUrl: string;
  publishableKey: string;
  accessToken: string;
  fetchImpl?: typeof fetch;
}

export async function verifySupabasePhoneIdentity(
  input: VerifyPhoneIdentityInput,
): Promise<VerifiedPhoneIdentity | null> {
  const projectUrl = input.projectUrl.trim().replace(/\/+$/, '');
  const publishableKey = input.publishableKey.trim();
  const accessToken = input.accessToken.trim();
  if (!projectUrl || !publishableKey || accessToken.length < 20 || accessToken.length > 8192) return null;

  let userUrl: URL;
  try {
    userUrl = new URL(`${projectUrl}/auth/v1/user`);
  } catch {
    return null;
  }
  if (userUrl.protocol !== 'https:' && userUrl.hostname !== 'localhost' && userUrl.hostname !== '127.0.0.1') {
    return null;
  }

  const fetchImpl = input.fetchImpl || fetch;
  try {
    const response = await fetchImpl(userUrl, {
      method: 'GET',
      headers: {
        apikey: publishableKey,
        Authorization: `Bearer ${accessToken}`,
        Accept: 'application/json',
      },
    });
    if (!response.ok) return null;
    const user: any = await response.json();
    const id = typeof user?.id === 'string' ? user.id.trim() : '';
    if (!isValidSupabaseAuthUserId(id)) return null;

    const phoneConfirmed = Boolean(user?.phone_confirmed_at || user?.confirmed_at);
    const phone = normalizeIndianMobile(user?.phone);
    if (!phoneConfirmed || !phone) return null;

    const identities: any[] = Array.isArray(user?.identities) ? user.identities : [];
    const phoneIdentity = identities.find((identity: any) => identity?.provider === 'phone');
    const phoneProvider = user?.app_metadata?.provider === 'phone' || Boolean(phoneIdentity);
    if (!phoneProvider) return null;

    const email = typeof user?.email === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(user.email.trim().toLowerCase())
      ? user.email.trim().toLowerCase()
      : undefined;
    const userMetadata = user?.user_metadata || {};
    const nameValue = userMetadata.full_name || userMetadata.name;

    return {
      id,
      phone,
      ...(email ? { email } : {}),
      ...(typeof nameValue === 'string' && nameValue.trim() ? { name: nameValue.trim().slice(0, 100) } : {}),
    };
  } catch {
    return null;
  }
}
