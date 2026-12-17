import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  OnInit,
  inject,
  signal,
} from '@angular/core';
import { DatePipe } from '@angular/common';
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
import { Router } from '@angular/router';
import { AuthService } from '../../services/auth.service';
import { UserProfileService } from '../../services/user-profile.service';
import { IUserProfile, IUserSession } from '../../interfaces/IUserProfile';
import { firstErrorMessage } from '../../utils/form-validation';

const MAX_AVATAR_SIZE_BYTES = 5 * 1024 * 1024;
const ALLOWED_AVATAR_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

const passwordsMatch: ValidatorFn = (group: AbstractControl): ValidationErrors | null => {
  const newPassword = group.get('newPassword')?.value;
  const confirmPassword = group.get('confirmPassword')?.value;
  return confirmPassword && newPassword !== confirmPassword
    ? { passwordMismatch: true }
    : null;
};

const deleteConfirmed: ValidatorFn = (group: AbstractControl): ValidationErrors | null => {
  const confirmText = group.get('confirmText')?.value;
  return confirmText && confirmText !== 'DELETE'
    ? { deleteConfirmation: true }
    : null;
};

@Component({
  selector: 'app-settings',
  imports: [ReactiveFormsModule, DatePipe],
  templateUrl: './settings.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Settings implements OnInit {
  private readonly auth = inject(AuthService);
  private readonly profileService = inject(UserProfileService);
  private readonly router = inject(Router);
  private readonly formBuilder = inject(NonNullableFormBuilder);
  private readonly destroyRef = inject(DestroyRef);

  // ---- profile ----
  readonly profile = signal<IUserProfile | null>(null);
  readonly loadingProfile = signal(false);
  readonly profileError = signal<string | null>(null);
  readonly profileSuccess = signal<string | null>(null);
  readonly savingProfile = signal(false);

  readonly profileForm: FormGroup<{
    fullName: FormControl<string>;
  }> = this.formBuilder.group({
    fullName: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(150)]],
  });

  // ---- avatar ----
  readonly avatarFile = signal<File | null>(null);
  readonly avatarPreview = signal<string | null>(null);
  readonly uploadingAvatar = signal(false);
  readonly removingAvatar = signal(false);
  readonly avatarError = signal<string | null>(null);
  readonly avatarSuccess = signal<string | null>(null);

  // ---- password ----
  readonly passwordForm: FormGroup<{
    currentPassword: FormControl<string>;
    newPassword: FormControl<string>;
    confirmPassword: FormControl<string>;
  }> = this.formBuilder.group(
    {
      currentPassword: ['', [Validators.required]],
      newPassword: ['', [Validators.required, Validators.minLength(8)]],
      confirmPassword: ['', [Validators.required]],
    },
    { validators: [passwordsMatch] },
  );

  readonly changingPassword = signal(false);
  readonly passwordError = signal<string | null>(null);
  readonly passwordSuccess = signal<string | null>(null);

  // ---- sessions ----
  readonly sessions = signal<IUserSession[]>([]);
  readonly loadingSessions = signal(false);
  readonly sessionsError = signal<string | null>(null);
  readonly revokingDeviceId = signal<string | null>(null);
  readonly loggingOutAll = signal(false);

  // ---- delete account ----
  readonly deleteForm: FormGroup<{
    password: FormControl<string>;
    confirmText: FormControl<string>;
  }> = this.formBuilder.group(
    {
      password: ['', [Validators.required]],
      confirmText: ['', [Validators.required]],
    },
    { validators: [deleteConfirmed] },
  );

  readonly deletingAccount = signal(false);
  readonly deleteError = signal<string | null>(null);

  readonly activeSection = signal('profile');

  constructor() {
    this.destroyRef.onDestroy(() => this.revokeAvatarPreview());
  }

  goToSection(sectionId: string): void {
    this.activeSection.set(sectionId);
    document
      .getElementById(sectionId)
      ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  get avatarInitials(): string {
    const name = this.profile()?.fullName?.trim() ?? '';
    if (!name) {
      return '?';
    }
    return name
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part.charAt(0))
      .join('')
      .toUpperCase();
  }

  ngOnInit(): void {
    void this.loadProfile();
    void this.loadSessions();
  }

  get fullNameMessage(): string | null {
    return firstErrorMessage(this.profileForm.controls.fullName, {
      required: 'Name is required.',
      minlength: 'Name must be at least 2 characters long.',
      maxlength: 'Name must not exceed 150 characters.',
    });
  }

  get currentPasswordMessage(): string | null {
    return firstErrorMessage(this.passwordForm.controls.currentPassword, {
      required: 'Current password is required.',
    });
  }

  get newPasswordMessage(): string | null {
    return firstErrorMessage(this.passwordForm.controls.newPassword, {
      required: 'New password is required.',
      minlength: 'New password must be at least 8 characters long.',
    });
  }

  get confirmPasswordMessage(): string | null {
    if (!this.passwordForm.controls.confirmPassword.touched) {
      return null;
    }
    if (this.passwordForm.controls.confirmPassword.errors?.['required'] !== undefined) {
      return 'Confirm password is required.';
    }
    if (this.passwordForm.errors?.['passwordMismatch'] !== undefined) {
      return 'Passwords do not match.';
    }
    return null;
  }

  get deletePasswordMessage(): string | null {
    return firstErrorMessage(this.deleteForm.controls.password, {
      required: 'Password is required to delete your account.',
    });
  }

  get deleteConfirmMessage(): string | null {
    if (!this.deleteForm.controls.confirmText.touched) {
      return null;
    }
    if (this.deleteForm.controls.confirmText.errors?.['required'] !== undefined) {
      return 'Type DELETE to confirm.';
    }
    if (this.deleteForm.errors?.['deleteConfirmation'] !== undefined) {
      return 'Type DELETE exactly to confirm.';
    }
    return null;
  }

  // ---------- profile ----------

  async loadProfile(): Promise<void> {
    this.loadingProfile.set(true);
    this.profileError.set(null);

    try {
      const profile = await this.profileService.getProfile();
      this.profile.set(profile);
      this.profileForm.controls.fullName.setValue(profile.fullName);
    } catch (e) {
      this.profileError.set(e instanceof Error ? e.message : 'Failed to load your profile.');
    } finally {
      this.loadingProfile.set(false);
    }
  }

  async onProfileSubmit(): Promise<void> {
    if (this.profileForm.invalid) {
      this.profileForm.markAllAsTouched();
      return;
    }

    this.savingProfile.set(true);
    this.profileError.set(null);
    this.profileSuccess.set(null);

    try {
      const profile = await this.profileService.updateProfile(
        this.profileForm.getRawValue().fullName.trim(),
      );
      this.profile.set(profile);
      this.profileSuccess.set('Profile updated.');
    } catch (e) {
      this.profileError.set(e instanceof Error ? e.message : 'Failed to update your profile.');
    } finally {
      this.savingProfile.set(false);
    }
  }

  // ---------- avatar ----------

  onAvatarFileSelected(event: Event): void {
    this.avatarError.set(null);
    this.avatarSuccess.set(null);

    const input = event.target as HTMLInputElement;
    const file = input.files?.[0] ?? null;
    input.value = '';

    if (!file) {
      return;
    }

    if (!ALLOWED_AVATAR_TYPES.includes(file.type)) {
      this.avatarError.set('Profile image must be a JPG, PNG, or WebP image.');
      return;
    }

    if (file.size > MAX_AVATAR_SIZE_BYTES) {
      this.avatarError.set('Profile image must not exceed 5 MB.');
      return;
    }

    this.revokeAvatarPreview();
    this.avatarFile.set(file);
    this.avatarPreview.set(URL.createObjectURL(file));
  }

  async onUploadAvatar(): Promise<void> {
    const file = this.avatarFile();
    if (!file) {
      return;
    }

    this.uploadingAvatar.set(true);
    this.avatarError.set(null);
    this.avatarSuccess.set(null);

    try {
      const profile = await this.profileService.uploadProfileImage(file);
      this.profile.set(profile);
      this.avatarFile.set(null);
      this.revokeAvatarPreview();
      this.avatarSuccess.set('Profile image updated.');
    } catch (e) {
      this.avatarError.set(
        e instanceof Error ? e.message : 'Failed to upload your profile image.',
      );
    } finally {
      this.uploadingAvatar.set(false);
    }
  }

  onCancelAvatarSelection(): void {
    this.avatarFile.set(null);
    this.revokeAvatarPreview();
  }

  async onRemoveAvatar(): Promise<void> {
    this.removingAvatar.set(true);
    this.avatarError.set(null);
    this.avatarSuccess.set(null);

    try {
      const profile = await this.profileService.deleteProfileImage();
      this.profile.set(profile);
      this.avatarSuccess.set('Profile image removed.');
    } catch (e) {
      this.avatarError.set(
        e instanceof Error ? e.message : 'Failed to remove your profile image.',
      );
    } finally {
      this.removingAvatar.set(false);
    }
  }

  private revokeAvatarPreview(): void {
    const preview = this.avatarPreview();
    if (preview) {
      URL.revokeObjectURL(preview);
    }
    this.avatarPreview.set(null);
  }

  // ---------- password ----------

  async onPasswordSubmit(): Promise<void> {
    if (this.passwordForm.invalid) {
      this.passwordForm.markAllAsTouched();
      return;
    }

    this.changingPassword.set(true);
    this.passwordError.set(null);
    this.passwordSuccess.set(null);

    try {
      const { currentPassword, newPassword } = this.passwordForm.getRawValue();
      await this.profileService.changePassword(currentPassword, newPassword);
      this.passwordForm.reset();
      this.passwordSuccess.set(
        'Password changed. Other sessions have been signed out.',
      );
      await this.loadSessions();
    } catch (e) {
      this.passwordError.set(
        e instanceof Error ? e.message : 'Failed to change your password.',
      );
    } finally {
      this.changingPassword.set(false);
    }
  }

  // ---------- sessions ----------

  async loadSessions(): Promise<void> {
    this.loadingSessions.set(true);
    this.sessionsError.set(null);

    try {
      this.sessions.set(await this.profileService.getSessions());
    } catch (e) {
      this.sessionsError.set(
        e instanceof Error ? e.message : 'Failed to load your sessions.',
      );
    } finally {
      this.loadingSessions.set(false);
    }
  }

  async onRevokeSession(deviceId: string): Promise<void> {
    this.revokingDeviceId.set(deviceId);
    this.sessionsError.set(null);

    try {
      await this.profileService.revokeSession(deviceId);
      await this.loadSessions();
    } catch (e) {
      this.sessionsError.set(
        e instanceof Error ? e.message : 'Failed to sign out that session.',
      );
    } finally {
      this.revokingDeviceId.set(null);
    }
  }

  async onLogoutAllSessions(): Promise<void> {
    this.loggingOutAll.set(true);
    this.sessionsError.set(null);

    try {
      await this.auth.logoutAllSessions();
      await this.router.navigate(['/login']);
    } catch (e) {
      this.sessionsError.set(
        e instanceof Error ? e.message : 'Failed to sign out all sessions.',
      );
    } finally {
      this.loggingOutAll.set(false);
    }
  }

  // ---------- delete account ----------

  async onDeleteAccount(): Promise<void> {
    if (this.deleteForm.invalid) {
      this.deleteForm.markAllAsTouched();
      return;
    }

    this.deletingAccount.set(true);
    this.deleteError.set(null);

    try {
      await this.profileService.deleteAccount(
        this.deleteForm.getRawValue().password,
      );
      this.auth.logout();
      await this.router.navigate(['/']);
    } catch (e) {
      this.deleteError.set(
        e instanceof Error ? e.message : 'Failed to delete your account.',
      );
      this.deletingAccount.set(false);
    }
  }
}
