import { Component, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { AcademicStoreService } from '@core/academic/service/academic-store.service';
import { ACADEMIC_AVATARS } from '@core/academic/const/academic.const';
import { AgentSpriteComponent } from '@components/agent-sprite/agent-sprite.component';

@Component({
  selector: 'app-settings',
  standalone: true,
  imports: [CommonModule, FormsModule, AgentSpriteComponent],
  templateUrl: './settings.component.html',
  styleUrl: './settings.component.css',
})
export class SettingsComponent implements OnInit {
  readonly academic = inject(AcademicStoreService);
  readonly avatars = ACADEMIC_AVATARS;

  profileName = '';
  university = '';
  career = '';
  defaultMax = 500;
  defaultPass = 300;
  defaultUnit = 'pts';

  agentName = 'Tutora IA';
  agentTone: 'academico' | 'directo' | 'socratico' = 'academico';
  animationsEnabled = true;
  streamingEnabled = true;

  savedMsg: string | null = null;

  ngOnInit(): void {
    this.syncFromStore();
  }

  private syncFromStore(): void {
    const p = this.academic.activeProfile();
    this.profileName = p.name;
    this.university = p.university;
    this.career = p.career;
    this.defaultMax = p.defaultMax;
    this.defaultPass = p.defaultPass;
    this.defaultUnit = p.defaultUnit;

    const s = this.academic.settings();
    this.agentName = s.agentName;
    this.agentTone = s.agentTone;
    this.animationsEnabled = s.animationsEnabled;
    this.streamingEnabled = s.streamingEnabled;
  }

  saveProfile(): void {
    this.academic.updateActiveProfile({
      name: this.profileName.trim() || 'Estudiante',
      university: this.university.trim() || 'Universidad',
      career: this.career.trim() || 'Carrera',
      defaultMax: Number(this.defaultMax) || 500,
      defaultPass: Number(this.defaultPass) || 300,
      defaultUnit: this.defaultUnit.trim() || 'pts',
    });
    this.notify('Perfil y escala guardados');
  }

  savePreferences(): void {
    this.academic.updateSettings({
      agentName: this.agentName.trim() || 'Tutora IA',
      agentTone: this.agentTone,
      animationsEnabled: this.animationsEnabled,
      streamingEnabled: this.streamingEnabled,
    });
    this.notify('Preferencias del agente actualizadas');
  }

  exportJson(): void {
    const json = this.academic.exportSubjectsJson();
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      navigator.clipboard.writeText(json).catch(() => {});
    }
    this.notify('JSON de materias copiado al portapapeles');
  }

  resetDemo(): void {
    this.academic.resetDemo();
    this.syncFromStore();
    this.notify('Datos de demostración restaurados');
  }

  private notify(msg: string): void {
    this.savedMsg = msg;
    setTimeout(() => {
      if (this.savedMsg === msg) this.savedMsg = null;
    }, 2200);
  }
}
