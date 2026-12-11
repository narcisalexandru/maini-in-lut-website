import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { UserRole } from '../common/enums/user-role.enum';
import { User } from '../users/entities/user.entity';
import { SuperAdminSeedService } from './super-admin-seed.service';

describe('SuperAdminSeedService', () => {
  const query = {
    where: jest.fn().mockReturnThis(),
    getOne: jest.fn(),
  };
  const repository = {
    createQueryBuilder: jest.fn(() => query),
    create: jest.fn((value: Partial<User>) => value),
    save: jest.fn(async (value: Partial<User>) => value),
  };

  let logSpy: jest.SpyInstance;

  beforeEach(() => {
    logSpy = jest.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
    jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
    query.getOne.mockReset();
    repository.save.mockClear();
    repository.create.mockClear();
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  async function createService(env: Record<string, string>): Promise<SuperAdminSeedService> {
    const moduleRef = await Test.createTestingModule({
      providers: [
        SuperAdminSeedService,
        { provide: getRepositoryToken(User), useValue: repository },
        {
          provide: ConfigService,
          useValue: { get: (key: string) => env[key] },
        },
      ],
    }).compile();
    return moduleRef.get(SuperAdminSeedService);
  }

  it('creates a missing allowlisted account once, as a verified super admin', async () => {
    query.getOne.mockResolvedValue(null);
    const service = await createService({
      ADMIN_ALLOWLIST: ' Cazacu.Narcis02@gmail.com ',
      ADMIN_BOOTSTRAP_PASSWORDS: 'cazacu.narcis02@gmail.com=Secret12!',
    });

    await service.seedSuperAdmins();

    expect(repository.create).toHaveBeenCalledWith(
      expect.objectContaining({
        email: 'cazacu.narcis02@gmail.com',
        role: UserRole.SUPER_ADMIN,
        is_email_verified: true,
      }),
    );
    const created = repository.create.mock.calls[0][0] as Partial<User>;
    expect(created.password).toBeDefined();
    expect(created.password).not.toBe('Secret12!');
    expect(repository.save).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(logSpy.mock.calls)).not.toContain('Secret12!');
  });

  it('does not invent an account when the bootstrap password is missing', async () => {
    query.getOne.mockResolvedValue(null);
    const service = await createService({
      ADMIN_ALLOWLIST: 'maini.in.lut@gmail.com',
    });

    await service.seedSuperAdmins();

    expect(repository.save).not.toHaveBeenCalled();
  });

  it('promotes an existing allowlisted account without changing the password', async () => {
    const existing = {
      id: 4,
      email: 'maini.in.lut@gmail.com',
      password: 'already-hashed',
      role: UserRole.CLIENT,
      is_email_verified: false,
    } as User;
    query.getOne.mockResolvedValue(existing);
    const service = await createService({
      ADMIN_ALLOWLIST: 'maini.in.lut@gmail.com',
    });

    await service.seedSuperAdmins();

    expect(repository.create).not.toHaveBeenCalled();
    expect(repository.save).toHaveBeenCalledWith(
      expect.objectContaining({
        role: UserRole.SUPER_ADMIN,
        is_email_verified: true,
        password: 'already-hashed',
      }),
    );
  });
});
