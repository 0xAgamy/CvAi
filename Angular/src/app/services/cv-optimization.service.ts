import { Service, inject } from '@angular/core';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { firstValueFrom, Observable } from 'rxjs';
import { IApiResult } from '../interfaces/IAuth';
import { ICvOptimizationResult } from '../interfaces/ICvOptimization';
import { environment } from '../../environments/environment';

const API_URL = `${environment.apiBaseUrl}/cv-optimizations`;

@Service()
export class CvOptimizationService {
  private readonly http = inject(HttpClient);


  async optimize(file: File, jobDescription: string): Promise<ICvOptimizationResult> {
    const formData = new FormData();
    formData.append('cv', file);
    formData.append('jobDescription', jobDescription);

    const res = await this.request<ICvOptimizationResult>(
      this.http.post<IApiResult<ICvOptimizationResult>>(API_URL, formData),
      'Failed to optimize your CV.',
    );

    if (!res) {
      throw new Error('Failed to optimize your CV.');
    }

    return res;
  }

  // ---------- helpers ----------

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
      console.error('CV optimization request failed:', err);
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

    
    return error.status === 0
      ? 'Network error — the API is unreachable. Is it running?'
      : `Request failed (HTTP ${error.status}).`;
  }
}
