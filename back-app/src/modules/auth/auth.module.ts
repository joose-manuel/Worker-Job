import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { User } from './entities/user.entity';
import { requireJwtSecret } from '../../common/config/jwt-secret';

@Module({
  imports: [
    TypeOrmModule.forFeature([User]),
    JwtModule.registerAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        // Sin valor por defecto: si JWT_SECRET falta, requireJwtSecret() lanza
        // y la app no arranca. Ver common/config/jwt-secret.ts.
        secret: config.get<string>('JWT_SECRET') ?? requireJwtSecret(),
        signOptions: { expiresIn: '7d' },
      }),
      global: true,
    }),
  ],
  controllers: [AuthController],
  providers: [AuthService],
  exports: [AuthService, JwtModule],
})
export class AuthModule {}
