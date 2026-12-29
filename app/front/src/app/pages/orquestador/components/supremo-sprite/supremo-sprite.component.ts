import { Component, Input } from '@angular/core';

/** Personaje del Agente Supremo: robot coronado. */
@Component({
  selector: 'app-supremo-sprite',
  standalone: true,
  template: `
    <svg class="pixel-sprite" [class.pixel-sprite-active]="active" [class.pixel-sprite-bob]="!active"
      [attr.width]="size" [attr.height]="size" viewBox="0 0 16 16" aria-hidden="true">
      <path fill="#fbbf24" d="M4 0h1v1h1v1h1V0h2v2h1V1h1V0h1v4H4z" />
      <path fill="#e4e4e7" d="M3 4h10v6H3z" />
      <path fill="#07080a" d="M4 5h8v4H4z" />
      <path fill="#4ade80" d="M5 6h2v2H5zM9 6h2v2H9z" />
      <path fill="#22c55e" d="M4 10h8v4H4zM2 10h1v3H2zM13 10h1v3h-1z" />
      <path fill="#fbbf24" d="M7 11h2v2H7z" />
      <path fill="#3f3f46" d="M5 14h2v2H5zM9 14h2v2H9z" />
    </svg>
  `,
  styles: [':host { display: inline-flex; } svg { display: block; }'],
})
export class SupremoSpriteComponent {
  @Input() size = 38;
  @Input() active = false;
}
