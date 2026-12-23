import { Injectable, inject } from '@angular/core';
import { ApiService } from '@core/services/api.service';
import { AuthService } from '@core/services/auth.service';
import { Profile } from '@core/interfaces';
import { UploadCvResult } from '../interfaces';

/**
 * Lectura y guardado del perfil del usuario.
 */
@Injectable({ providedIn: 'root' })
export class ProfileService {
  private readonly api = inject(ApiService);
  private readonly auth = inject(AuthService);

  load() {
    return this.api.get<Profile>('/profiles/me', this.auth.token);
  }

  save(profile: Profile) {
    return this.api.put<Profile>('/profiles/me', profile, this.auth.token);
  }

  uploadCv(file: File) {
    const formData = new FormData();
    formData.append('cv', file);
    return this.api.post<UploadCvResult>('/profiles/me/cv', formData, this.auth.token);
  }
}
