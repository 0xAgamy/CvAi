import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  signal,
} from '@angular/core';
import { FormControl, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { AuthService } from '../../services/auth.service';

const OTP_LENGTH = 6; // Agamy: change this if the backend uses a different length.
const DEFAULT_COOLDOWN_SECONDS = 60;

@Component({
  selector: 'app-verify-email',
  imports: [ReactiveFormsModule, RouterLink],
  templateUrl: './verify-email.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class VerifyEmail {
  private readonly authService = inject(AuthService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);

  readonly otpLength = OTP_LENGTH;

  // Kareem: the email comes from the query string set by the register page.
  readonly email = signal<string>(this.route.snapshot.queryParamMap.get('email') ?? '');

  readonly otpControl = new FormControl('', {
    nonNullable: true,
    validators: [Validators.required, Validators.pattern(new RegExp(`^\\d{${OTP_LENGTH}}$`))],
  });

  readonly submitting = signal(false);
  readonly resending = signal(false);
  readonly error = signal<string | null>(null);
  readonly info = signal<string | null>(null);

  // Seconds left before the user can ask for a new code.
  readonly secondsLeft = signal(0);
  readonly canResend = computed(() => this.secondsLeft() === 0 && !this.resending());

  private timerId: ReturnType<typeof setInterval> | null = null;

  constructor() {
    // Agamy: no email means the user opened this page directly, so send them back to register.
    if (!this.email()) {
      void this.router.navigate(['/register']);
      return;
    }

    // Start the cooldown from the server time if we got it, otherwise use the default.
    const resendAt = this.route.snapshot.queryParamMap.get('resendAt');
    this.startCooldown(this.secondsUntil(resendAt));

    // Kareem: always clear the interval, or it keeps running after leaving the page.
    this.destroyRef.onDestroy(() => this.stopTimer());
  }

  get otpMessage(): string | null {
    const c = this.otpControl;
    if (!c.touched) return null;
    if (c.errors?.['required']) return 'Verification code is required.';
    if (c.errors?.['pattern']) return `Enter the ${OTP_LENGTH}-digit code.`;
    return null;
  }

  /** Keep only digits while the user types or pastes. */
  onOtpInput(event: Event) {
    const input = event.target as HTMLInputElement;
    const digits = input.value.replace(/\D/g, '').slice(0, OTP_LENGTH);
    if (digits !== input.value) input.value = digits;
    this.otpControl.setValue(digits);
  }

  async onSubmit() {
    if (this.otpControl.invalid) {
      this.otpControl.markAsTouched();
      return;
    }

    this.submitting.set(true);
    this.error.set(null);
    this.info.set(null);

    try {
      await this.authService.verifyEmail({
        email: this.email(),
        otp: this.otpControl.value,
      });
      // Kareem: the backend does not return tokens here, so the user logs in next.
      await this.router.navigate(['/login'], { queryParams: { verified: true } });
    } catch (e) {
      this.error.set(e instanceof Error ? e.message : 'Verification failed.');
    } finally {
      this.submitting.set(false);
    }
  }

  async resend() {
    if (!this.canResend()) return;

    this.resending.set(true);
    this.error.set(null);
    this.info.set(null);

    try {
      const result = await this.authService.resendOtp(this.email());
      this.otpControl.reset('');
      this.info.set('A new code has been sent to your email.');
      this.startCooldown(this.secondsUntil(result?.resendAvailableAtUtc ?? null));
    } catch (e) {
      this.error.set(e instanceof Error ? e.message : 'Could not resend the code.');
    } finally {
      this.resending.set(false);
    }
  }

  // ---------- helpers ----------

  /** Seconds from now until the given UTC date, or the default if missing/invalid. */
  private secondsUntil(utcDate: string | null): number {
    if (!utcDate) return DEFAULT_COOLDOWN_SECONDS;
    // Agamy: the backend sends UTC without a "Z" sometimes, so add it to avoid local-time bugs.
    const iso = /Z|[+-]\d{2}:\d{2}$/.test(utcDate) ? utcDate : `${utcDate}Z`;
    const diff = Math.ceil((new Date(iso).getTime() - Date.now()) / 1000);
    return Number.isFinite(diff) ? Math.max(0, diff) : DEFAULT_COOLDOWN_SECONDS;
  }

  private startCooldown(seconds: number) {
    this.stopTimer();
    this.secondsLeft.set(seconds);
    if (seconds <= 0) return;

    this.timerId = setInterval(() => {
      this.secondsLeft.update((s) => Math.max(0, s - 1));
      if (this.secondsLeft() === 0) this.stopTimer();
    }, 1000);
  }

  private stopTimer() {
    if (this.timerId !== null) {
      clearInterval(this.timerId);
      this.timerId = null;
    }
  }
}