import { Injectable } from '@angular/core';

@Injectable({ providedIn: 'root' })
export class UiDropzoneService {
  extractFiles(fileList: FileList | null): File[] {
    if (!fileList) return [];
    return Array.from(fileList);
  }
}
