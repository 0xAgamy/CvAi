import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../services/auth.service';

interface Feature {
  readonly icon: string;
  readonly title: string;
  readonly description: string;
}

@Component({
  selector: 'app-home',
  imports: [RouterLink],
  templateUrl: './home.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Home {
  private readonly auth = inject(AuthService);

  readonly user = this.auth.user;

  readonly features: readonly Feature[] = [
    {
      icon: '🎯',
      title: 'Job-tailored CVs',
      description:
        'Pick your target role and CVPilot rewrites your experience and skills sections around the keywords that recruiters and ATS software look for.',
    },
    {
      icon: '⚡',
      title: 'Instant feedback',
      description:
        'Get a readability, impact and structure score with concrete, actionable suggestions – no second-guessing what to improve.',
    },
    {
      icon: '🔒',
      title: 'Yours stays yours',
      description:
        'Your CV and personal data are processed just for your optimization and never shared with third parties.',
    },
  ];
}
