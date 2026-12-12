import { ChangeDetectionStrategy, Component } from '@angular/core';

interface Step {
  readonly number: number;
  readonly title: string;
  readonly description: string;
}

@Component({
  selector: 'app-about',
  templateUrl: './about.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class About {
  readonly steps: readonly Step[] = [
    {
      number: 1,
      title: 'Upload your CV',
      description:
        'Create an account and upload your current CV. Any common format works – we handle the rest.',
    },
    {
      number: 2,
      title: 'Pick the target job',
      description:
        'Paste the job posting you are after. CVPilot analyses its requirements, tone and keywords.',
    },
    {
      number: 3,
      title: 'Optimize',
      description:
        'CVPilot rewrites and restructures your CV around the target role, showing exactly what changed and why.',
    },
    {
      number: 4,
      title: 'Review & apply',
      description:
        'Review the result, tweak anything you like, and send off a CV built for that exact job.',
    },
  ];
}
