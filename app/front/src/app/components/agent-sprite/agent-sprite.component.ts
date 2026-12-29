import { Component, Input } from '@angular/core';
import { CommonModule } from '@angular/common';
import { AcademicAvatarId } from '@core/academic/interfaces/academic.interfaces';

@Component({
  selector: 'app-agent-sprite',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './agent-sprite.component.html',
  styles: [`
    :host { display: inline-flex; align-items: center; justify-content: center; }
    .sprite-svg { image-rendering: pixelated; shape-rendering: crispEdges; display: block; }
  `],
})
export class AgentSpriteComponent {
  @Input() avatarId: AcademicAvatarId = 'tutor';
  @Input() color = '#4ade80';
  @Input() active = false;
  @Input() size = 34;
}
