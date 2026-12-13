import { Service, inject, signal } from '@angular/core';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import {
  IApiResult,
  ILoginCredentials,
  ILoginResponse,
  IRefreshTokenResponse,
  IRegisterData,
  IRegisterResponse,
  IVerifyEmailData
} from '../interfaces/IAuth';
import { IUser } from '../interfaces/IUser';
import { environment } from '../../environments/environment';

const STORAGE_KEY = 'UserKey';
const DEVICE_KEY = 'DeviceId';
const API_URL = `${environment.apiBaseUrl}/auth`;

/**
 * Backend profile image URLs can be server-relative (e.g. the default
 * avatar at "/images/default-avatar.jpg"); resolve them against the API
 * origin so they also work when the app is hosted on another origin.
 */
export function normalizeProfileImageUrl(url?: string | null): string | null {
  if (!url) {
    return null;
  }
  if (url.startsWith('http://') || url.startsWith('https://')) {
    return url;
  }
  const apiOrigin = environment.apiBaseUrl.replace(/\/api\/?$/, '');
  return url.startsWith('/') ? `${apiOrigin}${url}` : url;
}

interface IStoredSession {
  user: IUser;
  accessToken: string;
  refreshToken: string;
  accessTokenExpiresAtUtc: string;
  refreshTokenExpiresAtUtc: string;
}

@Service()
export class AuthService {
  private readonly http = inject(HttpClient);

  private readonly currentUser = signal<IUser | null>(this.loadSession()?.user ?? null);
  readonly user = this.currentUser.asReadonly();

  private refreshPromise: Promise<boolean> | null = null;

  get accessToken(): string | null {
    return this.loadSession()?.accessToken ?? null;
  }

  get refreshToken(): string | null {
    return this.loadSession()?.refreshToken ?? null;
  }

  get isAuthenticated(): boolean {
    const session = this.loadSession();
    return !!session?.accessToken && !!session?.refreshToken;
  }

  async login(credentials: ILoginCredentials): Promise<void> {
    const body = {
      ...credentials,
      deviceId: this.getDeviceId(),
      deviceName: navigator.platform || 'Browser',
      deviceType: 'web',
    };

    const res = await this.post<ILoginResponse>('login', body);
    if (!res.data) throw new Error(res.message ?? 'Login failed.');

    const d = res.data;
    const session: IStoredSession = {
      user: {
        id: d.userId,
        name: d.fullName,
        email: d.email,
        profileImageUrl: normalizeProfileImageUrl(d.profileImageUrl),
      },
      accessToken: d.accessToken,
      refreshToken: d.refreshToken,
      accessTokenExpiresAtUtc: d.accessTokenExpiresAtUtc,
      refreshTokenExpiresAtUtc: d.refreshTokenExpiresAtUtc,
    };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(session));
    this.currentUser.set(session.user);
  }

  async register(data: IRegisterData): Promise<IRegisterResponse> {
    const res = await this.post<IRegisterResponse>('register', {
      fullName: data.name,
      email: data.email,
      password: data.password,
      confirmPassword: data.confirmPassword,
    });
    if (!res.data) throw new Error(res.message ?? 'Registration failed.');
    return res.data;
  }

    async verifyEmail(data: IVerifyEmailData): Promise<void> {
      // Kareem: no data expected back here, only success/fail. post() throws on failure.
      await this.post<unknown>('verify-email', data);
    }

    async resendOtp(email: string): Promise<IRegisterResponse | null> {
      const res = await this.post<IRegisterResponse>('resend-otp', { email });
      // Agamy: data may be missing, so the page falls back to a default cooldown.
      return res.data ?? null;
    }

  /**
   * Rotates the refresh token for a fresh access token. Concurrent callers
   * share one in-flight request (the backend rotates on every use, so
   * parallel refreshes would invalidate each other's tokens).
   */
  refreshAccessToken(): Promise<boolean> {
    if (!this.refreshPromise) {
      this.refreshPromise = this.doRefreshAccessToken().finally(() => {
        this.refreshPromise = null;
      });
    }
    return this.refreshPromise;
  }

  private async doRefreshAccessToken(): Promise<boolean> {
    const session = this.loadSession();
    if (!session?.refreshToken) {
      return false;
    }

    try {
      const res = await firstValueFrom(
        this.http.post<IApiResult<IRefreshTokenResponse>>(`${API_URL}/refresh-token`, {
          refreshToken: session.refreshToken,
        }),
      );

      if (!res.success || !res.data) {
        return false;
      }

      const updated: IStoredSession = {
        ...session,
        accessToken: res.data.accessToken,
        refreshToken: res.data.refreshToken,
        accessTokenExpiresAtUtc: res.data.accessTokenExpiresAtUtc,
        refreshTokenExpiresAtUtc: res.data.refreshTokenExpiresAtUtc,
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
      return true;
    } catch {
      return false;
    }
  }

  /** Revokes every session on the server, then clears the local session. */
  async logoutAllSessions(): Promise<void> {
    try {
      await this.post<unknown>('logout-all', {});
    } finally {
      this.clearSession();
    }
  }

  logout(): void {
    const refreshToken = this.refreshToken;
    this.clearSession();

    if (refreshToken) {
      // Best-effort: revoke the refresh token server-side. The local
      // session is already gone, so failures here do not matter.
      void firstValueFrom(
        this.http.post(`${API_URL}/logout`, { refreshToken }),
      ).catch(() => undefined);
    }
  }

  /** Merges profile changes (name/avatar) into the stored session. */
  updateCurrentUser(patch: Partial<IUser>): void {
    const session = this.loadSession();
    if (!session) {
      return;
    }

    const user = { ...session.user, ...patch };
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...session, user }));
    this.currentUser.set(user);
  }

  private clearSession(): void {
    localStorage.removeItem(STORAGE_KEY);
    this.currentUser.set(null);
  }

  // ---------- helpers ----------

  private async post<T>(path: string, body: unknown): Promise<IApiResult<T>> {
    try {
      const res = await firstValueFrom(
        this.http.post<IApiResult<T>>(`${API_URL}/${path}`, body),
      );
      if (!res.success) throw new Error(this.messageOf(res));
      return res;
    } catch (err) {
      if (err instanceof HttpErrorResponse) {
        throw new Error(
          err.error && typeof err.error === 'object'
            ? this.messageOf(err.error as IApiResult<T>)
            : 'Something went wrong. Please try again.',
        );
      }
      throw err;
    }
  }

  private messageOf(res: IApiResult<unknown>): string {
    return res.errors?.[0] ?? res.message ?? 'Something went wrong.';
  }

  private loadSession(): IStoredSession | null {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      return raw ? (JSON.parse(raw) as IStoredSession) : null;
    } catch {
      return null;
    }
  }

  private getDeviceId(): string {
    let id = localStorage.getItem(DEVICE_KEY);
    if (!id) {
      id = crypto.randomUUID();
      localStorage.setItem(DEVICE_KEY, id);
    }
    return id;
  }
}
