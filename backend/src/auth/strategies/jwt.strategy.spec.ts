import { UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtStrategy } from './jwt.strategy';
import { UsersService } from '../../users/users.service';
import { User } from '../../users/entities/user.entity';
import { UserRole } from '../../common/enums/user-role.enum';

describe('JwtStrategy during maintenance', () => {
  const config = {
    get: (key: string) => {
      if (key === 'JWT_SECRET') {
        return 'test-secret-value';
      }
      if (key === 'MAINTENANCE_MODE') {
        return 'true';
      }
      if (key === 'ADMIN_ALLOWLIST') {
        return 'cazacu.narcis02@gmail.com,maini.in.lut@gmail.com';
      }
      return undefined;
    },
  } as ConfigService;

  const client = {
    id: 2,
    email: 'client@example.com',
    role: UserRole.CLIENT,
    is_email_verified: true,
  } as User;
  const artist = {
    id: 3,
    email: 'artist@example.com',
    role: UserRole.ARTIST,
    is_email_verified: true,
  } as User;
  const admin = {
    id: 1,
    email: 'maini.in.lut@gmail.com',
    role: UserRole.SUPER_ADMIN,
    is_email_verified: true,
  } as User;

  const users = {
    findOne: jest.fn(async (id: number) => {
      if (id === client.id) {
        return client;
      }
      if (id === artist.id) {
        return artist;
      }
      if (id === admin.id) {
        return admin;
      }
      return null;
    }),
  } as unknown as UsersService;

  const strategy = new JwtStrategy(users, config);

  it('rejects an old client or artist session', async () => {
    await expect(
      strategy.validate({ sub: client.id, email: client.email }),
    ).rejects.toBeInstanceOf(UnauthorizedException);
    await expect(
      strategy.validate({ sub: artist.id, email: artist.email }),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('accepts an allowlisted super admin from the database role', async () => {
    await expect(
      strategy.validate({ sub: admin.id, email: 'someone-else@example.com' }),
    ).resolves.toBe(admin);
  });
});
