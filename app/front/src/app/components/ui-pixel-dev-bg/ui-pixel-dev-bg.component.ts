import { Component, Input } from '@angular/core';
import { CommonModule } from '@angular/common';
import { AsciiStageComponent } from '@components/ascii-stage/ascii-stage.component';
import { DEFAULT_DEV_3D_ITEMS } from './const/ui-pixel-dev-bg.const';
import { PixelDev3DItem, PixelDevTone } from './interface/ui-pixel-dev-bg.interface';

@Component({
  selector: 'ui-pixel-dev-bg',
  standalone: true,
  imports: [CommonModule, AsciiStageComponent],
  templateUrl: './ui-pixel-dev-bg.component.html',
  styleUrl: './ui-pixel-dev-bg.component.css',
})
export class UiPixelDevBgComponent {
  @Input() items: PixelDev3DItem[] = DEFAULT_DEV_3D_ITEMS;
  @Input() opacityScale = 1;

  asciiTint(tone: PixelDevTone): 'mono' | 'phosphor' {
    return tone === 'mono' ? 'mono' : 'phosphor';
  }
}
