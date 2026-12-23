import { Body, Controller, HttpException, HttpStatus, Post } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { AuthService } from './auth.service';
import { RegisterDto } from './dto/register.dto';
import { LoginDto } from './dto/login.dto';

/**
 * Límites de intentos, por IP y por ventana.
 *
 * Login va muy justo a propósito: sin esto, un atacante puede probar millones
 * de contraseñas contra el endpoint público. Con contraseñas de 6 caracteres (el
 * mínimo que acepta RegisterDto) unos pocos miles de intentos por minuto dan
 * para un ataque de diccionario bastante serio.
 *
 * Si el límite se dispara, Nest responde 429 y el front muestra el mensaje de
 * error que ya tiene.
 */
const AUTH_ATTEMPTS_PER_MINUTE = 10;
const REGISTER_ATTEMPTS_PER_HOUR = 5;

@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Post('register')
  @Throttle({ auth: { limit: REGISTER_ATTEMPTS_PER_HOUR, ttl: 3_600_000 } })
  async register(@Body() dto: RegisterDto) {
    try {
      return await this.authService.register(dto);
    } catch (error) {
      throw new HttpException(
        error instanceof Error ? error.message : 'Error en registro',
        HttpStatus.BAD_REQUEST,
      );
    }
  }

  @Post('login')
  @Throttle({ auth: { limit: AUTH_ATTEMPTS_PER_MINUTE, ttl: 60_000 } })
  async login(@Body() dto: LoginDto) {
    try {
      return await this.authService.login(dto);
    } catch (error) {
      throw new HttpException(
        error instanceof Error ? error.message : 'Error al iniciar sesión',
        HttpStatus.UNAUTHORIZED,
      );
    }
  }
}
