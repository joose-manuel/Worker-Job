export type SubjectTab = 'chat' | 'files' | 'grades';

export type ScalePreset = '500' | '5' | '100' | 'custom';

export type AcademicAvatarId = 'tutor' | 'research' | 'writer' | 'architect' | 'scientist' | 'mentor';

export interface AppSettings {
  animationsEnabled: boolean;
  streamingEnabled: boolean;
  agentName: string;
  agentTone: 'academico' | 'directo' | 'socratico';
}

export interface SubjectFile {
  id: string;
  name: string;
  type: 'PDF' | 'DOCX' | 'MD' | 'XLSX' | 'Link';
  ref: string;
  indexed: boolean;
}

export interface SubjectGrade {
  id: string;
  title: string;
  score: number;
  max: number;
}

export interface AcademicMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  meta?: string;
}

export interface AcademicTask {
  id: string;
  title: string;
  dateLabel: string;
  files: SubjectFile[];
  chat: AcademicMessage[];
}

export interface AcademicSubject {
  id: string;
  name: string;
  desc: string;
  avatarId: AcademicAvatarId;
  icon?: string;
  color: string;
  maxScore: number;
  passScore: number;
  unit: string;
  pinned?: boolean;
  files: SubjectFile[];
  grades: SubjectGrade[];
  tasks: AcademicTask[];
  chat: AcademicMessage[];
}

export interface GeneralConversation {
  id: string;
  title: string;
  pinned?: boolean;
  updatedAt: string;
  messages: AcademicMessage[];
}

export interface AcademicProfile {
  id: string;
  name: string;
  initials: string;
  university: string;
  career: string;
  defaultMax: number;
  defaultPass: number;
  defaultUnit: string;
  subjects: AcademicSubject[];
  generalChat: AcademicMessage[];
  conversations?: GeneralConversation[];
}

export interface SubjectStats {
  earned: number;
  possible: number;
  currentScore: number;
  percent: number;
  isCumulative: boolean;
  passing: boolean;
}

export interface CreateSubjectDto {
  name: string;
  desc: string;
  avatarId: AcademicAvatarId;
  icon?: string;
  color: string;
  maxScore: number;
  passScore: number;
  unit: string;
}

export interface AcademicState {
  activeProfileId: string;
  profiles: AcademicProfile[];
}
