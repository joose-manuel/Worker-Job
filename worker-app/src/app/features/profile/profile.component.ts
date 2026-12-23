import { Component, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { T } from '@core/const';
import { Profile } from '@core/interfaces';
import { ProfileService } from './profile/service';
import { PROFILE_MODALITY_OPTIONS, REQUIRED_PROFILE_FIELDS, SAVED_FEEDBACK_MS } from './profile/const';
import { ExtractedCv } from './profile/interfaces';

@Component({
  selector: 'app-profile',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './profile/profile.component.html',
  styleUrl: './profile/profile.component.css',
})
export class ProfileComponent implements OnInit {
  private readonly service = inject(ProfileService);

  profile: Profile = {};
  skillsText = '';
  selectedFile: File | null = null;
  saving = false;
  uploading = false;
  saved = false;
  uploadError = '';
  loadError = '';
  saveError = '';

  readonly t = T.profile;
  readonly modalityOptions = PROFILE_MODALITY_OPTIONS;

  ngOnInit() {
    this.service.load().subscribe({
      next: (data) => {
        if (data) {
          this.profile = data;
          this.skillsText = (data.skills ?? []).join(', ');
        }
      },
      error: (err) => (this.loadError = err?.error?.message ?? T.errors.loadProfile),
    });
  }

  syncSkills() {
    this.profile.skills = this.skillsText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
  }

  onFileSelected(event: Event) {
    this.selectedFile = (event.target as HTMLInputElement).files?.[0] ?? null;
    this.uploadError = '';
  }

  /** Campos que la IA necesita para calcular bien el match de las vacantes. */
  missingRequired(): string[] {
    return REQUIRED_PROFILE_FIELDS.filter((field) => {
      const value = this.profile[field];
      if (Array.isArray(value)) return value.length === 0;
      return value === null || value === undefined || value === '';
    });
  }

  save() {
    this.saving = true;
    this.saveError = '';
    this.service.save(this.profile).subscribe({
      next: () => {
        this.saving = false;
        this.saved = true;
        setTimeout(() => (this.saved = false), SAVED_FEEDBACK_MS);
      },
      error: (err) => {
        this.saving = false;
        this.saveError = err?.error?.message ?? T.errors.saveProfile;
      },
    });
  }

  uploadCv() {
    if (!this.selectedFile) return;
    this.uploading = true;
    this.uploadError = '';
    this.service.uploadCv(this.selectedFile).subscribe({
      next: (result) => {
        this.profile = { ...this.profile, ...result.profile };
        this.applyExtracted(result.extracted);
        this.selectedFile = null;
        this.uploading = false;
      },
      error: (err) => {
        this.uploading = false;
        this.uploadError = err?.error?.message ?? T.errors.uploadCv;
      },
    });
  }

  /** Rellena solo los campos que el usuario aún no había escrito a mano. */
  private applyExtracted(extracted: ExtractedCv) {
    if (!extracted) return;
    const profile = this.profile;
    if (extracted.summary && !profile.summary) profile.summary = extracted.summary;
    if (extracted.skills?.length && (!profile.skills || profile.skills.length === 0)) {
      profile.skills = extracted.skills;
      this.skillsText = extracted.skills.join(', ');
    }
    if (extracted.experience && !profile.experience) profile.experience = extracted.experience;
    if (extracted.education && !profile.education) profile.education = extracted.education;
    if (extracted.location && !profile.location) profile.location = extracted.location;
    if (extracted.phone && !profile.phone) profile.phone = extracted.phone;
    if (extracted.desiredRole && !profile.desiredRole) profile.desiredRole = extracted.desiredRole;
  }
}
