import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Post,
  Query,
  Req,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { Throttle } from '@nestjs/throttler';
import { memoryStorage } from 'multer';
import { extname } from 'path';
import { AuthRequest, JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { extractPdfText } from '../../common/utils/pdf-text';
import { AgentService } from './agent.service';
import { AgentApprovalDto, AgentChatDto, OptionalSubjectDto, SubjectDto } from './dto/agent.dto';

const ALLOWED_EXTENSIONS = new Set(['.pdf', '.txt', '.md']);
/** Cada mensaje puede gastar varias llamadas al modelo: límite propio, más bajo que el global. */
const CHAT_LIMIT = { auth: { limit: 20, ttl: 60_000 } };
const UPLOAD_LIMIT = { auth: { limit: 10, ttl: 60_000 } };

@UseGuards(JwtAuthGuard)
@Controller('agent')
export class AgentController {
  constructor(private readonly agent: AgentService) {}

  @Post('chat')
  @HttpCode(200)
  @Throttle(CHAT_LIMIT)
  chat(@Req() req: AuthRequest, @Body() dto: AgentChatDto) {
    return this.agent.chat(req.user.sub, dto);
  }

  @Post('approvals/:id')
  @HttpCode(200)
  @Throttle(CHAT_LIMIT)
  resolveApproval(@Req() req: AuthRequest, @Param('id') id: string, @Body() dto: AgentApprovalDto) {
    return this.agent.resolveApproval(req.user.sub, id, dto.approved);
  }

  @Get('documents')
  listDocuments(@Req() req: AuthRequest, @Query() query: OptionalSubjectDto) {
    return this.agent.listDocuments(req.user.sub, query.subjectId);
  }

  @Post('documents')
  @Throttle(UPLOAD_LIMIT)
  @UseInterceptors(
    FileInterceptor('file', {
      // En memoria: solo interesa el texto, el archivo no se guarda.
      storage: memoryStorage(),
      limits: { fileSize: 10 * 1024 * 1024 },
      fileFilter: (_req, file, cb) => cb(null, ALLOWED_EXTENSIONS.has(extname(file.originalname).toLowerCase())),
    }),
  )
  async uploadDocument(
    @Req() req: AuthRequest,
    @Body() dto: SubjectDto,
    @UploadedFile() file?: Express.Multer.File,
  ) {
    if (!file) {
      throw new BadRequestException('Solo se permiten archivos PDF, TXT o MD (máx 10MB)');
    }
    // Multer entrega el nombre en latin1; sin esto "Guía" llega como "GuÃ­a".
    const name = Buffer.from(file.originalname, 'latin1').toString('utf8');
    const text = await this.readText(file);
    if (!text.trim()) {
      throw new BadRequestException('El archivo no tiene texto. Si es un PDF escaneado, no se puede leer.');
    }
    return this.agent.ingest(req.user.sub, dto.subjectId, name, text);
  }

  @Delete('documents/:id')
  deleteDocument(@Req() req: AuthRequest, @Param('id') id: string, @Query() query: SubjectDto) {
    return this.agent.deleteDocument(req.user.sub, query.subjectId, id);
  }

  private async readText(file: Express.Multer.File): Promise<string> {
    if (extname(file.originalname).toLowerCase() !== '.pdf') return file.buffer.toString('utf8');
    try {
      return await extractPdfText(file.buffer);
    } catch {
      throw new BadRequestException('No se pudo leer el PDF');
    }
  }
}
