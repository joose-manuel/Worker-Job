import { Component, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { FALLBACK_PORTAL_CATALOG, T, toPortalKey } from '@core/const';
import { PortalInfo, WorkerConfig } from '@core/interfaces';
import { AiWorkerService } from './ai-worker/service';
import { AI_MODELS, MAX_PORTALS_PER_SCAN, MODALITY_OPTIONS } from './ai-worker/const';

@Component({
  selector: 'app-ai-worker',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './ai-worker/ai-worker.component.html',
  styleUrl: './ai-worker/ai-worker.component.css',
})
export class AiWorkerComponent implements OnInit {
  private readonly service = inject(AiWorkerService);

  config: WorkerConfig = {
    keywords: [],
    portals: [],
    intervalMinutes: 60,
    model: AI_MODELS[0].value,
    enabled: false,
    autoApply: false,
    notifyWhatsapp: false,
    minMatchPercent: 40,
  };
  keywordsText = '';
  selectedPortals: string[] = [];
  /** Catálogo que devuelve GET /jobs/portals. Si el back está caído, se muestra igual la lista base. */
  portals: PortalInfo[] = [...FALLBACK_PORTAL_CATALOG];
  portalsLoading = false;
  newPortal = '';
  portalDropdownOpen = false;
  saving = false;
  loadError: string | null = null;
  saveError: string | null = null;

  readonly t = T.aiWorker;
  readonly ntfySteps = T.aiWorker.ntfyHelp;
  readonly modelOptions = AI_MODELS;
  readonly modalityOptions = MODALITY_OPTIONS;
  readonly maxPortals = MAX_PORTALS_PER_SCAN;
  /** Formato de la fecha de última ejecución en el bloque de terminal. */
  readonly lastRunFormat = 'medium';

  ngOnInit() {
    this.loadPortals();
    this.service.loadConfig().subscribe({
      next: (data) => {
        if (data) {
          this.config = { ...this.config, ...data };
          this.keywordsText = (data.keywords ?? []).join(', ');
          this.selectedPortals = [...(data.portals ?? [])].map((p) => toPortalKey(p));
        }
      },
      error: (err) => (this.loadError = err?.error?.message ?? T.errors.loadConfig),
    });
  }

  private loadPortals() {
    this.portalsLoading = true;
    this.service.loadPortals().subscribe({
      next: (data) => {
        if (data?.length) {
          this.portals = data;
        }
        this.portalsLoading = false;
      },
      error: (err) => {
        this.portalsLoading = false;
        this.loadError = err?.error?.message ?? T.errors.loadPortals;
      },
    });
  }

  portalReason(key: string): string | undefined {
    return this.portals.find((p) => p.key === key)?.reason;
  }

  isSelected(key: string): boolean {
    return this.selectedPortals.includes(key);
  }

  copyTopic() {
    if (this.config.ntfyTopic) {
      navigator.clipboard?.writeText(this.config.ntfyTopic);
    }
  }

  syncKeywords() {
    this.config.keywords = this.keywordsText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
  }

  isChecked(event: Event): boolean {
    return (event.target as HTMLInputElement).checked;
  }

  togglePortalSelection(portal: string, checked: boolean) {
    if (checked) {
      this.selectedPortals = Array.from(new Set([...this.selectedPortals, portal]));
    } else {
      this.selectedPortals = this.selectedPortals.filter((item) => item !== portal);
    }
  }

  addPortal() {
    const portal = this.newPortal.trim();
    if (!portal) {
      return;
    }
    const key = toPortalKey(portal);
    if (!this.portals.some((p) => p.key === key)) {
      this.portals = [...this.portals, { key, label: portal, enabled: true }];
    }
    if (!this.selectedPortals.includes(key)) {
      this.selectedPortals = [...this.selectedPortals, key];
    }
    this.newPortal = '';
  }

  save() {
    this.saving = true;
    this.saveError = '';
    this.config.portals = [...this.selectedPortals];
    this.service.saveConfig(this.config).subscribe({
      next: () => (this.saving = false),
      error: (err) => {
        this.saving = false;
        this.saveError = err?.error?.message ?? T.errors.saveConfig;
      },
    });
  }
}
