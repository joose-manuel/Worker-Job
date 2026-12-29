import { Component, effect, input, output, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import {
  ACADEMIC_AVATARS,
  ACADEMIC_COLORS,
} from '@core/academic/const/academic.const';
import {
  AcademicAvatarId,
  CreateSubjectDto,
  ScalePreset,
} from '@core/academic/interfaces/academic.interfaces';

@Component({
  selector: 'app-add-subject-modal',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './add-subject-modal.component.html',
  styleUrl: './add-subject-modal.component.css',
})
export class AddSubjectModalComponent {
  readonly isOpen = input<boolean>(false);
  readonly defaultMax = input<number>(500);
  readonly defaultPass = input<number>(300);
  readonly defaultUnit = input<string>('pts');

  readonly closed = output<void>();
  readonly created = output<CreateSubjectDto>();

  readonly avatars = ACADEMIC_AVATARS;
  readonly colors = ACADEMIC_COLORS;

  name = '';
  desc = '';
  preset: ScalePreset = '500';
  maxScore = 500;
  passScore = 300;
  unit = 'pts';
  avatarId: AcademicAvatarId = 'tutor';
  color = ACADEMIC_COLORS[0];

  readonly openedSignal = signal(false);

  constructor() {
    effect(() => {
      if (this.isOpen()) {
        this.maxScore = this.defaultMax();
        this.passScore = this.defaultPass();
        this.unit = this.defaultUnit();
        this.preset =
          this.maxScore === 500 ? '500' : this.maxScore === 5 ? '5' : this.maxScore === 100 ? '100' : 'custom';
      }
    });
  }

  onPresetChange(): void {
    if (this.preset === '500') {
      this.maxScore = 500;
      this.passScore = 300;
      this.unit = 'pts';
    } else if (this.preset === '5') {
      this.maxScore = 5;
      this.passScore = 3.0;
      this.unit = '/5.0';
    } else if (this.preset === '100') {
      this.maxScore = 100;
      this.passScore = 60;
      this.unit = '%';
    }
  }

  submit(): void {
    const clean = this.name.trim();
    if (!clean) return;
    this.created.emit({
      name: clean,
      desc: this.desc.trim(),
      avatarId: this.avatarId,
      color: this.color,
      maxScore: Number(this.maxScore) || 500,
      passScore: Number(this.passScore) || 0,
      unit: this.unit.trim() || 'pts',
    });
    this.name = '';
    this.desc = '';
  }

  close(): void {
    this.closed.emit();
  }
}
