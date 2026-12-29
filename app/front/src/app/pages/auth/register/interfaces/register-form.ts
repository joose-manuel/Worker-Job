import { AcademicAvatarId, ScalePreset } from '@core/academic/interfaces/academic.interfaces';

export type RegisterUseMode = 'study' | 'both' | 'jobs';

/** Formulario de registro por pasos (captura los datos base + onboarding). */
export interface RegisterForm {
  name: string;
  email: string;
  password: string;
  confirmPassword?: string;
  useMode?: RegisterUseMode;
  university?: string;
  program?: string;
  semester?: string;
  scalePreset?: ScalePreset;
  desiredRole?: string;
  modality?: string;
  location?: string;
  avatarId?: AcademicAvatarId;
  accentColor?: string;
  preferredModel?: string;
  useByok?: boolean;
  acceptPrivacy?: boolean;
}
