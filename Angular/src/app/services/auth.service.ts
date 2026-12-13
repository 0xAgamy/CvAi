import { Service, inject, signal } from '@angular/core';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import {
  IApiResult,
  ILoginCredentials,
  ILoginResponse,
  IRegisterData,
  IRegisterResponse,
  IVerifyEmailData
} from '../interfaces/IAuth';
import { IUser } from '../interfaces/IUser';

const STORAGE_KEY = 'UserKey';
const DEVICE_KEY = 'DeviceId';
const API_URL = 'https://cv-ai.runasp.net/api/auth'; // here is our url 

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

  get accessToken(): string | null {
    return this.loadSession()?.accessToken ?? null;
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
      user: { id: d.userId, name: d.fullName, email: d.email },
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

  logout(): void {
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