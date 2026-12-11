import { Injectable, Logger, OnApplicationBootstrap } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import * as bcrypt from 'bcrypt';
import { UserRole } from '../common/enums/user-role.enum';
import {
  adminAllowlist,
  normalizeEmail,
  parseBootstrapPasswords,
} from '../auth/maintenance-access';
import { User } from '../users/entities/user.entity';

@Injectable()
export class SuperAdminSeedService implements OnApplicationBootstrap {
  private readonly logger = new Logger(SuperAdminSeedService.name);

  constructor(
    @InjectRepository(User)
    private readonly usersRepository: Repository<User>,
    private readonly configService: ConfigService,
  ) {}

  async onApplicationBootstrap(): Promise<void> {
    await this.seedSuperAdmins();
  }

  async seedSuperAdmins(): Promise<void> {
    const emails = adminAllowlist(this.configService);
    if (!emails.size) {
      return;
    }

    const passwords = parseBootstrapPasswords(
      this.configService.get<string>('ADMIN_BOOTSTRAP_PASSWORDS'),
    );

    for (const email of emails) {
      const normalizedEmail = normalizeEmail(email);
      if (!normalizedEmail) {
        continue;
      }

      const user = await this.usersRepository
        .createQueryBuilder('user')
        .where('LOWER(user.email) = :email', { email: normalizedEmail })
        .getOne();

      if (!user) {
        await this.createAllowlistedAdmin(normalizedEmail, passwords);
        continue;
      }

      await this.ensureSuperAdmin(user);
    }
  }

  private async createAllowlistedAdmin(
    email: string,
    passwords: Map<string, string>,
  ): Promise<void> {
    const password = passwords.get(email);
    if (!password) {
      this.logger.warn(
        `Super-admin seed skipped: ${email} is missing and has no bootstrap password`,
      );
      return;
    }

    const user = this.usersRepository.create({
      email,
      first_name: 'Admin',
      last_name: 'Maini in lut',
      password: await bcrypt.hash(password, 10),
      role: UserRole.SUPER_ADMIN,
      is_email_verified: true,
      email_verification_token: null,
      email_verification_token_expires: null,
    });
    await this.usersRepository.save(user);
    this.logger.log(`Created super-admin account for ${email}`);
  }

  private async ensureSuperAdmin(user: User): Promise<void> {
    let changed = false;
    if (user.role !== UserRole.SUPER_ADMIN) {
      user.role = UserRole.SUPER_ADMIN;
      changed = true;
    }
    if (!user.is_email_verified) {
      user.is_email_verified = true;
      user.email_verification_token = null;
      user.email_verification_token_expires = null;
      changed = true;
    }
    if (!changed) {
      return;
    }
    await this.usersRepository.save(user);
    this.logger.log(`Updated super-admin account for ${user.email}`);
  }
}
