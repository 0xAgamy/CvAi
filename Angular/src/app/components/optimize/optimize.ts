import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  inject,
  signal,
} from '@angular/core';
import {
  FormControl,
  FormGroup,
  NonNullableFormBuilder,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { CvOptimizationService } from '../../services/cv-optimization.service';
import { ICvOptimizationResult } from '../../interfaces/ICvOptimization';
import { firstErrorMessage } from '../../utils/form-validation';

// Mirrors the .NET AiServiceSettings defaults; the API re-validates.
const MAX_CV_SIZE_BYTES = 10 * 1024 * 1024;
const ALLOWED_CV_EXTENSIONS = ['.docx', '.tex', '.tax'];
const MAX_JOB_DESCRIPTION_LENGTH = 20_000;

@Component({
  selector: 'app-optimize',
  imports: [ReactiveFormsModule],
  templateUrl: './optimize.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Optimize {
  private readonly optimizationService = inject(CvOptimizationService);
  private readonly formBuilder = inject(NonNullableFormBuilder);
  private readonly destroyRef = inject(DestroyRef);

  readonly form: FormGroup<{
    jobDescription: FormControl<string>;
  }> = this.formBuilder.group({
    jobDescription: [
      '',
      [Validators.required, Validators.maxLength(MAX_JOB_DESCRIPTION_LENGTH)],
    ],
  });

  readonly cvFile = signal<File | null>(null);
  readonly fileError = signal<string | null>(null);

  readonly submitting = signal(false);
  readonly elapsedSeconds = signal(0);
  readonly error = signal<string | null>(null);
  readonly result = signal<ICvOptimizationResult | null>(null);

  readonly dragOver = signal(false);
  readonly jobDescriptionLength = signal(0);

  private elapsedTimer: ReturnType<typeof setInterval> | null = null;

  constructor() {
    this.destroyRef.onDestroy(() => this.stopElapsedTimer());

    this.form.controls.jobDescription.valueChanges
      .pipe(takeUntilDestroyed())
      .subscribe((value) => this.jobDescriptionLength.set(value?.length ?? 0));
  }

  get jobDescriptionMessage(): string | null {
    return firstErrorMessage(this.form.controls.jobDescription, {
      required: 'Paste the job description you are applying for.',
      maxlength: `Job description must not exceed ${MAX_JOB_DESCRIPTION_LENGTH} characters.`,
    });
  }

  scorePercent(): number | null {
    const score = this.result()?.score;
    return typeof score === 'number' ? Math.round(score * 100) : null;
  }

  /** dashoffset for the score gauge circle (r=34, circumference ≈ 213.6). */
  scoreDashOffset(): number {
    const score = this.result()?.score;
    const fraction = typeof score === 'number' ? Math.min(Math.max(score, 0), 1) : 0;
    return 213.6 * (1 - fraction);
  }

  formatFileSize(bytes: number): string {
    if (bytes < 1024) {
      return `${bytes} B`;
    }
    if (bytes < 1024 * 1024) {
      return `${(bytes / 1024).toFixed(1)} KB`;
    }
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }

  formatElapsed(): string {
    const total = this.elapsedSeconds();
    const minutes = Math.floor(total / 60);
    const seconds = total % 60;
    return `${minutes}:${seconds.toString().padStart(2, '0')}`;
  }

  formatCount(value: number): string {
    return value.toLocaleString('en-US');
  }

  onFileSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0] ?? null;
    input.value = '';

    if (file) {
      this.setFile(file);
    }
  }

  onDragOver(event: DragEvent): void {
    event.preventDefault();
    if (!this.submitting()) {
      this.dragOver.set(true);
    }
  }

  onDragLeave(event: DragEvent): void {
    const zone = event.currentTarget as HTMLElement;
    if (!zone.contains(event.relatedTarget as Node)) {
      this.dragOver.set(false);
    }
  }

  onDrop(event: DragEvent): void {
    event.preventDefault();
    this.dragOver.set(false);

    if (this.submitting()) {
      return;
    }

    const file = event.dataTransfer?.files?.[0] ?? null;
    if (file) {
      this.setFile(file);
    }
  }

  private setFile(file: File): void {
    this.fileError.set(null);
    this.error.set(null);

    const extension = file.name.slice(file.name.lastIndexOf('.')).toLowerCase();
    if (!ALLOWED_CV_EXTENSIONS.includes(extension)) {
      this.fileError.set('CV must be a .docx, .tex, or .tax file.');
      return;
    }

    if (file.size > MAX_CV_SIZE_BYTES) {
      this.fileError.set('CV file must not exceed 10 MB.');
      return;
    }

    this.cvFile.set(file);
  }

  removeFile(): void {
    this.cvFile.set(null);
    this.fileError.set(null);
  }

  async onSubmit(): Promise<void> {
    const file = this.cvFile();
    let valid = true;

    if (!file) {
      this.fileError.set('Upload your current CV (.docx, .tex, or .tax).');
      valid = false;
    }

    if (this.form.invalid) {
      this.form.markAllAsTouched();
      valid = false;
    }

    if (!valid || !file) {
      return;
    }

    this.submitting.set(true);
    this.error.set(null);
    this.result.set(null);
    this.startElapsedTimer();

    try {
      const result = await this.optimizationService.optimize(
        file,
        this.form.getRawValue().jobDescription.trim(),
      );
      this.result.set(result);
      document
        .getElementById('optimize-result')
        ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    } catch (e) {
      this.error.set(
        e instanceof Error ? e.message : 'Failed to optimize your CV.',
      );
    } finally {
      this.stopElapsedTimer();
      this.submitting.set(false);
    }
  }

  downloadResult(): void {
    const result = this.result();
    if (!result?.optimizedCv) {
      return;
    }

    const extension = result.outputFormat === 'latex' ? 'tex' : 'txt';
    const blob = new Blob([result.optimizedCv], {
      type: 'text/plain;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);

    const link = document.createElement('a');
    link.href = url;
    link.download = `optimized-cv.${extension}`;
    link.click();

    URL.revokeObjectURL(url);
  }

  optimizeAnother(): void {
    this.result.set(null);
    this.error.set(null);
    this.cvFile.set(null);
    this.form.reset();
  }

  private startElapsedTimer(): void {
    this.stopElapsedTimer();
    this.elapsedSeconds.set(0);
    this.elapsedTimer = setInterval(() => {
      this.elapsedSeconds.update((value) => value + 1);
    }, 1000);
  }

  private stopElapsedTimer(): void {
    if (this.elapsedTimer !== null) {
      clearInterval(this.elapsedTimer);
      this.elapsedTimer = null;
    }
  }
}
