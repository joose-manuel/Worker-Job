export type SwarmStepStatus = 'pending' | 'active' | 'done' | 'error';

export interface SwarmStep {
  agent: string;
  desc: string;
  status: SwarmStepStatus;
}
