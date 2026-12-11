import {
  Injectable,
  ConflictException,
  ForbiddenException,
  UnauthorizedException,
  Logger,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { UsersService } from '../users/users.service';
import { CreateUserDto } from '../users/dto/create-user.dto';
import { User, UserWithoutPassword } from '../users/entities/user.entity';
import { UserRole } from '../common/enums/user-role.enum';
import { toUserResponse } from '../common/utils/user-response.util';
import * as bcrypt from 'bcrypt';
import * as crypto from 'crypto';
import { EmailService } from '../email/email.service';
import { ConfigService } from '@nestjs/config';
import {
  isAllowlistedAdmin,
  isMaintenanceMode,
  normalizeEmail,
} from './maintenance-access';

type GoogleProfile = {
  email?: string;
  name?: string;
  picture?: string;
};

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    private usersService: UsersService,
    private jwtService: JwtService,
    private emailService: EmailService,
    private configService: ConfigService,
  ) {}

  async validateUser(
    email: string,
    password: string,
  ): Promise<UserWithoutPassword | null> {
    const user = await this.usersService.findOneByEmail(email);
    if (user && (await bcrypt.compare(password, user.password))) {
      const { password, ...result } = user;
      return result;
    }
    return null;
  }

  async login(user: User | UserWithoutPassword) {
    const payload = { email: user.email, sub: user.id };
    return {
      access_token: this.jwtService.sign(payload),
      user: toUserResponse(user),
    };
  }

  async resolveLogin(
    email: string,
    password: string,
  ): Promise<UserWithoutPassword> {
    const user = await this.validateUser(email, password);
    if (isMaintenanceMode(this.configService)) {
      if (!user || !this.canOpenMaintenanceSession(user)) {
        throw new UnauthorizedException('Invalid credentials');
      }
      if (!user.is_email_verified) {
        throw new ForbiddenException('EMAIL_NOT_VERIFIED');
      }
      return user;
    }

    if (!user) {
      throw new UnauthorizedException('Invalid credentials');
    }
    if (!user.is_email_verified) {
      throw new ForbiddenException('EMAIL_NOT_VERIFIED');
    }
    return user;
  }

  async register(createUserDto: CreateUserDto) {
    if (isMaintenanceMode(this.configService)) {
      throw new ForbiddenException('Registration is unavailable');
    }

    try {
      const existingUser = await this.usersService.findOneByEmail(
        createUserDto.email,
      );
      if (existingUser) {
        throw new ConflictException({
          message: 'Email already exists',
          statusCode: 409,
        });
      }

      if (createUserDto.phone) {
        const existingPhone = await this.usersService.findOneByPhone(
          createUserDto.phone,
        );
        if (existingPhone) {
          throw new ConflictException({
            message: 'Phone number already exists',
            statusCode: 409,
          });
        }
      }

      const hashedPassword = await bcrypt.hash(createUserDto.password, 10);
      const verificationToken = crypto.randomBytes(32).toString('hex');
      const verificationTokenExpires = new Date();
      verificationTokenExpires.setHours(
        verificationTokenExpires.getHours() + 24,
      );

      const userData = {
        ...createUserDto,
        password: hashedPassword,
        email_verification_token: verificationToken,
        email_verification_token_expires: verificationTokenExpires,
        is_email_verified: false,
      };

      const user = await this.usersService.createWithTransaction(userData);

      const verificationLink = `${this.configService.get(
        'FRONTEND_URL',
      )}/auth/verify-email?token=${verificationToken}`;

      await this.emailService.sendVerificationEmail(
        user.email,
        user.first_name,
        user.last_name,
        verificationLink,
      );

      return {
        message:
          'Registration successful. Please check your email to verify your account.',
      };
    } catch (error) {
      const message = error instanceof Error ? error.message : 'unknown';
      this.logger.error(`Registration failed: ${message}`);
      throw error;
    }
  }

  async verifyEmail(token: string) {
    if (isMaintenanceMode(this.configService)) {
      throw new ForbiddenException('Registration is unavailable');
    }

    const user = await this.usersService.findByVerificationToken(token);
    if (!user) {
      throw new UnauthorizedException('Invalid verification token');
    }

    if (
      !user.email_verification_token_expires ||
      user.email_verification_token_expires < new Date()
    ) {
      throw new UnauthorizedException('Verification token has expired');
    }

    await this.usersService.update(user.id, {
      is_email_verified: true,
      email_verification_token: null,
      email_verification_token_expires: null,
    });

    return { message: 'Email verified successfully' };
  }

  async resendVerification(email: string): Promise<{ success: true }> {
    if (isMaintenanceMode(this.configService)) {
      throw new ForbiddenException('Registration is unavailable');
    }

    const user = await this.usersService.findOneByEmail(email);
    if (user && !user.is_email_verified) {
      const verificationToken = crypto.randomBytes(32).toString('hex');
      const verificationTokenExpires = new Date();
      verificationTokenExpires.setHours(verificationTokenExpires.getHours() + 24);
      await this.usersService.update(user.id, {
        email_verification_token: verificationToken,
        email_verification_token_expires: verificationTokenExpires,
      });
      const verificationLink = `${this.configService.get(
        'FRONTEND_URL',
      )}/auth/verify-email?token=${verificationToken}`;
      await this.emailService.sendVerificationEmail(
        user.email,
        user.first_name,
        user.last_name,
        verificationLink,
      );
    }
    return { success: true };
  }

  async googleLogin(req: { user?: GoogleProfile }) {
    const email = normalizeEmail(req.user?.email);
    if (!req.user || !email) {
      return 'No user from google';
    }

    if (isMaintenanceMode(this.configService)) {
      if (!isAllowlistedAdmin(this.configService, email)) {
        return 'No user from google';
      }
      const existing = await this.usersService.findOneByEmail(email);
      if (
        !existing ||
        existing.role !== UserRole.SUPER_ADMIN ||
        !existing.is_email_verified
      ) {
        return 'No user from google';
      }
      return this.login(existing);
    }

    let user = await this.usersService.findOneByEmail(email);

    if (!user) {
      const randomPassword = crypto.randomBytes(24).toString('hex');
      const hashedPassword = await bcrypt.hash(randomPassword, 10);
      const name = String(req.user.name || '').trim();
      const [firstName, ...rest] = name.split(' ');

      user = await this.usersService.create({
        email,
        first_name: firstName || 'Google',
        last_name: rest.join(' '),
        password: hashedPassword,
      });
      user = await this.usersService.update(user.id, {
        picture: req.user.picture,
        is_email_verified: true,
      });
    } else if (!user.is_email_verified) {
      user = await this.usersService.update(user.id, {
        picture: req.user.picture,
        is_email_verified: true,
        email_verification_token: null,
        email_verification_token_expires: null,
      });
    } else {
      user = await this.usersService.update(user.id, {
        picture: req.user.picture,
      });
    }

    return this.login(user);
  }

  private canOpenMaintenanceSession(user: UserWithoutPassword): boolean {
    return (
      user.role === UserRole.SUPER_ADMIN &&
      isAllowlistedAdmin(this.configService, user.email)
    );
  }
}
