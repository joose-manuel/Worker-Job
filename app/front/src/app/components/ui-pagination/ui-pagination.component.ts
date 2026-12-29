import { Component, EventEmitter, Input, Output } from '@angular/core';
import { CommonModule } from '@angular/common';
import { UI_PAGINATION_DEFAULTS } from './const/ui-pagination.const';

/** Paginador. `page` empieza en 1. Se oculta si todo cabe en una página. */
@Component({
  selector: 'ui-pagination',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './ui-pagination.component.html',
  styleUrl: './ui-pagination.component.css',
})
export class UiPaginationComponent {
  @Input() total = 0;
  @Input() pageSize = UI_PAGINATION_DEFAULTS.pageSize;
  @Input() page = 1;
  @Output() pageChange = new EventEmitter<number>();

  get pages(): number[] {
    return Array.from({ length: Math.ceil(this.total / this.pageSize) }, (_, i) => i + 1);
  }

  get resumen(): string {
    const desde = (this.page - 1) * this.pageSize + 1;
    return `${desde}–${Math.min(this.total, desde + this.pageSize - 1)} de ${this.total}`;
  }
}
