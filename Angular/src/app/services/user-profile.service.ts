import { Service, inject } from '@angular/core';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { firstValueFrom, Observable } from 'rxjs';
import { IApiResult } from '../interfaces/IAuth';
import { IUserProfile, IUserSession } from '../interfaces/IUserProfile';
import { AuthService, normalizeProfileImageUrl } from './auth.service';
import { environment } from '../../environments/environment';

const USER_API_URL = `${environment.apiBaseUrl}/users/me`;
const AUTH_API_URL = `${environment.apiBaseUrl}/auth`;

@Service()
export class UserProfileService {
  private readonly http = inject(HttpClient);
  private readonly auth = inject(AuthService);

  async getProfile(): Promise<IUserProfile> {
    const res = await this.request<IUserProfile>(
      this.http.get<IApiResult<IUserProfile>>(USER_API_URL),
      'Failed to load your profile.',
    );
    return this.normalize(res);
  }

  async updateProfile(fullName: string): Promise<IUserProfile> {
    const res = await this.request<IUserProfile>(
      this.http.patch<IApiResult<IUserProfile>>(USER_API_URL, { fullName }),
      'Failed to update your profile.',
    );
    const profile = this.normalize(res);
    this.syncStoredUser(profile);
    return profile;
  }

  async uploadProfileImage(file: File): Promise<IUserProfile> {
    const formData = new FormData();
    formData.append('file', file);

    const res = await this.request<IUserProfile>(
      this.http.post<IApiResult<IUserProfile>>(
        `${USER_API_URL}/profile-image`,
        formData,
      ),
      'Failed to upload your profile image.',
    );
    const profile = this.normalize(res);
    this.syncStoredUser(profile);
    return profile;
  }

  async deleteProfileImage(): Promise<IUserProfile> {
    const res = await this.request<IUserProfile>(
      this.http.delete<IApiResult<IUserProfile>>(
        `${USER_API_URL}/profile-image`,
      ),
      'Failed to remove your profile image.',
    );
    const profile = this.normalize(res);
    this.syncStoredUser(profile);
    return profile;
  }

  async changePassword(
    currentPassword: string,
    newPassword: string,
  ): Promise<void> {
    await this.request<unknown>(
      this.http.post<IApiResult<unknown>>(`${USER_API_URL}/change-password`, {
        currentPassword,
        newPassword,
      }),
      'Failed to change your password.',
    );
  }

  async getSessions(): Promise<IUserSession[]> {
    const res = await this.request<IUserSession[]>(
      this.http.get<IApiResult<IUserSession[]>>(`${USER_API_URL}/sessions`),
      'Failed to load your sessions.',
    );
    return res ?? [];
  }

  async revokeSession(deviceId: string): Promise<void> {
    await this.request<unknown>(
      this.http.delete<IApiResult<unknown>>(
        `${USER_API_URL}/sessions/${encodeURIComponent(deviceId)}`,
      ),
      'Failed to sign out that session.',
    );
  }

  async deleteAccount(password: string): Promise<void> {
    await this.request<unknown>(
      this.http.delete<IApiResult<unknown>>(`${AUTH_API_URL}/account`, {
        body: { password },
      }),
      'Failed to delete your account.',
    );
  }

  // ---------- helpers ----------

  private normalize(profile: IUserProfile | undefined): IUserProfile {
    if (!profile) {
      throw new Error('Failed to load your profile.');
    }

    return {
      ...profile,
      profileImageUrl: normalizeProfileImageUrl(profile.profileImageUrl),
    };
  }

  private syncStoredUser(profile: IUserProfile): void {
    this.auth.updateCurrentUser({
      name: profile.fullName,
      email: profile.email,
      profileImageUrl: profile.profileImageUrl,
    });
  }

  private async request<T>(
    call: Observable<IApiResult<T>>,
    fallback: string,
  ): Promise<T | undefined> {
    try {
      const res = await firstValueFrom(call);
      if (!res.success) {
        throw new Error(this.messageOf(res) || fallback);
      }
      return res.data;
    } catch (err) {
      if (err instanceof Error && !(err instanceof HttpErrorResponse)) {
        throw err;
      }
      throw new Error(this.messageOfError(err) || fallback);
    }
  }

  private messageOf(res: IApiResult<unknown>): string {
    return res.errors?.[0] ?? res.message ?? '';
  }

  private messageOfError(error: unknown): string {
    if (!(error instanceof HttpErrorResponse)) {
      return error instanceof Error ? error.message : '';
    }

    const body = error.error as
      | { message?: string; errors?: unknown }
      | null;

    if (body && typeof body === 'object') {
      if (typeof body.message === 'string' && body.message) {
        return body.message;
      }
      // Backend validation errors serialize as { field: [messages] }.
      if (body.errors && typeof body.errors === 'object' && !Array.isArray(body.errors)) {
        const first = Object.values(body.errors as Record<string, unknown>)[0];
        if (Array.isArray(first) && first[0]) {
          return String(first[0]);
        }
      }
      if (Array.isArray(body.errors) && body.errors[0]) {
        return String(body.errors[0]);
      }
    }

    return '';
  }
}
