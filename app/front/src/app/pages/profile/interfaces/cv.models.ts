import { Profile } from '@core/interfaces';

/**
 * Interfaces de la carga de hoja de vida.
 *
 * Todos los campos son opcionales: el backend solo rellena los que encuentra
 * en el PDF, y el componente solo aplica los que el usuario no escribió a mano.
 */

/** Campos que el backend intenta extraer del PDF con IA. */
export interface ExtractedCv {
  summary?: string;
  skills?: string[];
  experience?: string;
  education?: string;
  location?: string;
  phone?: string;
  desiredRole?: string;
}

/** Respuesta de `POST /profiles/me/cv`. */
export interface UploadCvResult {
  profile: Profile;
  extracted: ExtractedCv;
}
