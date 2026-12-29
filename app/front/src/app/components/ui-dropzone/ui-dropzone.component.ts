import { Component, EventEmitter, Input, Output, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { UI_DROPZONE_DEFAULTS } from './const/ui-dropzone.const';
import { UiDropzoneService } from './service/ui-dropzone.service';

@Component({
  selector: 'ui-dropzone',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './ui-dropzone.component.html',
  styleUrl: './ui-dropzone.component.css',
})
export class UiDropzoneComponent {
  private readonly dropzoneService = inject(UiDropzoneService);

  @Input() title = UI_DROPZONE_DEFAULTS.title;
  @Input() subtitle = UI_DROPZONE_DEFAULTS.subtitle;
  @Input() accept = UI_DROPZONE_DEFAULTS.accept;
  @Input() multiple = false;
  @Input() disabled = false;

  @Output() filesSelected = new EventEmitter<File[]>();

  isDragging = false;

  onDragOver(event: DragEvent): void {
    event.preventDefault();
    if (!this.disabled) this.isDragging = true;
  }

  onDragLeave(): void {
    this.isDragging = false;
  }

  onDrop(event: DragEvent): void {
    event.preventDefault();
    this.isDragging = false;
    if (this.disabled) return;
    const files = this.dropzoneService.extractFiles(event.dataTransfer?.files ?? null);
    if (files.length) this.filesSelected.emit(files);
  }

  onFileInput(event: Event): void {
    const input = event.target as HTMLInputElement;
    const files = this.dropzoneService.extractFiles(input.files);
    if (files.length) this.filesSelected.emit(files);
    input.value = '';
  }
}
