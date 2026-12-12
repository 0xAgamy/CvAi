import {
  ChangeDetectionStrategy,
  Component,
  inject,
  signal,
} from '@angular/core';
import {
  AbstractControl,
  FormControl,
  FormGroup,
  NonNullableFormBuilder,
  ReactiveFormsModule,
  ValidationErrors,
  ValidatorFn,
  Validators,
} from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../../services/auth.service';
import { firstErrorMessage } from '../../utils/form-validation';

const passwordsMatch: ValidatorFn = (group: AbstractControl): ValidationErrors | null => {
  const password = group.get('password')?.value;
  const confirmPassword = group.get('confirmPassword')?.value;
  return confirmPassword && password !== confirmPassword
    ? { passwordMismatch: true }
    : null;
};

@Component({
  selector: 'app-register',
  imports: [ReactiveFormsModule, RouterLink],
  templateUrl: './register.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Register {
  private readonly authService = inject(AuthService);
  private readonly router = inject(Router);
  private readonly formBuilder = inject(NonNullableFormBuilder);

  readonly form: FormGroup<{
    name: FormControl<string>;
    email: FormControl<string>;
    password: FormControl<string>;
    confirmPassword: FormControl<string>;
  }> = this.formBuilder.group(
    {
      name: ['', [Validators.required, Validators.minLength(2)]],
      email: ['', [Validators.required, Validators.email]],
      password: ['', [Validators.required, Validators.minLength(8)]],
      confirmPassword: ['', [Validators.required]],
    },
    { validators: [passwordsMatch] },
  );

  readonly submitting = signal(false);
  readonly error = signal<string | null>(null);

  get nameMessage(): string | null {
    return firstErrorMessage(this.form.controls.name, {
      required: 'Name is required.',
      minlength: 'Name must be at least 2 characters long.',
    });
  }

  get emailMessage(): string | null {
    return firstErrorMessage(this.form.controls.email, {
      required: 'Email is required.',
      email: 'Enter a valid email address.',
    });
  }

  get passwordMessage(): string | null {
    return firstErrorMessage(this.form.controls.password, {
      required: 'Password is required.',
      minlength: 'Password must be at least 8 characters long.',
    });
  }

  get confirmPasswordMessage(): string | null {
    if (!this.form.controls.confirmPassword.touched) {
      return null;
    }
    if (this.form.controls.confirmPassword.errors?.['required'] !== undefined) {
      return 'Confirm password is required.';
    }
    // The mismatch error is set on the group by the `passwordsMatch` validator.
    if (this.form.errors?.['passwordMismatch'] !== undefined) {
      return 'Passwords do not match.';
    }
    return null;
  }

  async onSubmit() {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    this.submitting.set(true);
    this.error.set(null);

    try {
      const { name, email, password, confirmPassword } = this.form.getRawValue();
      const result = await this.authService.register({
        name,
        email,
        password,
        confirmPassword,
      });

      // when otp been sent go to verify email
            await this.router.navigate(['/verify-email'], {
        queryParams: {
          email: result.email,
          // Kareem: pass the resend time so the cooldown survives the page change.
          resendAt: result.resendAvailableAtUtc,
        },
      });
    } catch (e) {
      this.error.set(e instanceof Error ? e.message : 'Registration failed.');
    } finally {
      this.submitting.set(false);
    }
  }
}