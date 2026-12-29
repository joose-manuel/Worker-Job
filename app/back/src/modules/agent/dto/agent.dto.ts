import { IsBoolean, IsNotEmpty, IsOptional, IsString, MaxLength } from 'class-validator';

/**
 * Ningún DTO lleva `userId` a propósito: siempre sale del JWT. Si el cliente lo
 * manda, el ValidationPipe global (whitelist) lo descarta.
 */
export class AgentChatDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(8000)
  prompt: string;

  /** Vacío: busca en todas las materias del usuario. */
  @IsOptional()
  @IsString()
  @MaxLength(100)
  subjectId?: string;

  /** Vacío: empieza una conversación nueva. */
  @IsOptional()
  @IsString()
  @MaxLength(100)
  sessionId?: string;
}

export class AgentApprovalDto {
  @IsBoolean()
  approved: boolean;
}

export class SubjectDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  subjectId: string;
}

export class OptionalSubjectDto {
  @IsOptional()
  @IsString()
  @MaxLength(100)
  subjectId?: string;
}
