import { ExecutionContext, INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import { Controller, Get, ValidationPipe } from '@nestjs/common';
import cookieParser from 'cookie-parser';
import request from 'supertest';
import * as bcrypt from 'bcrypt';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { GoogleAuthGuard } from './guards/google-auth.guard';
import { GoogleStateGuard } from './guards/google-state.guard';
import { MaintenanceGuard } from './maintenance.guard';
import { UsersService } from '../users/users.service';
import { EmailService } from '../email/email.service';
import { User } from '../users/entities/user.entity';
import { UserRole } from '../common/enums/user-role.enum';

@Controller('products')
class ShopProbeController {
  @Get()
  list(): { open: boolean } {
    return { open: true };
  }
}

@Controller('admin/products')
class AdminProbeController {
  @Get()
  list(): { open: boolean } {
    return { open: true };
  }
}

const ENV = {
  MAINTENANCE_MODE: 'true',
  ADMIN_ALLOWLIST: 'cazacu.narcis02@gmail.com, maini.in.lut@gmail.com',
  FRONTEND_URL: 'https://mainiinlut.ro',
  NODE_ENV: 'production',
  JWT_SECRET: 'test-secret-value',
};

function cookiesOf(response: request.Response): string[] {
  const header = response.headers['set-cookie'];
  if (!header) {
    return [];
  }
  return Array.isArray(header) ? header : [header];
}

describe('maintenance auth', () => {
  let app: INestApplication;
  let authService: AuthService;
  const create = jest.fn();
  const createWithTransaction = jest.fn();
  const update = jest.fn();
  let admin: User;
  let client: User;

  beforeAll(async () => {
    const passwordHash = await bcrypt.hash('Secret12!', 10);
    admin = {
      id: 1,
      email: 'cazacu.narcis02@gmail.com',
      password: passwordHash,
      role: UserRole.SUPER_ADMIN,
      is_email_verified: true,
      first_name: 'Narcis',
      last_name: 'Cazacu',
    } as User;
    client = {
      id: 2,
      email: 'client@example.com',
      password: passwordHash,
      role: UserRole.CLIENT,
      is_email_verified: true,
      first_name: 'Client',
      last_name: 'User',
    } as User;

    const users = {
      findOneByEmail: jest.fn(async (email: string) => {
        const normalized = email.trim().toLowerCase();
        if (normalized === admin.email) {
          return admin;
        }
        if (normalized === client.email) {
          return client;
        }
        return null;
      }),
      create,
      createWithTransaction,
      update,
      findByVerificationToken: jest.fn(),
    };

    const moduleRef = await Test.createTestingModule({
      imports: [
        JwtModule.register({
          secret: ENV.JWT_SECRET,
          signOptions: { expiresIn: '1d' },
        }),
      ],
      controllers: [AuthController, ShopProbeController, AdminProbeController],
      providers: [
        AuthService,
        MaintenanceGuard,
        { provide: UsersService, useValue: users },
        {
          provide: EmailService,
          useValue: { sendVerificationEmail: jest.fn() },
        },
        {
          provide: ConfigService,
          useValue: {
            get: (key: string) => ENV[key as keyof typeof ENV],
          },
        },
      ],
    })
      .overrideGuard(GoogleAuthGuard)
      .useValue({
        canActivate: (context: ExecutionContext) => {
          const req = context.switchToHttp().getRequest<{
            header: (name: string) => string | undefined;
            user?: { email?: string; name?: string };
          }>();
          req.user = {
            email: req.header('x-test-google-email'),
            name: 'Other Person',
          };
          return true;
        },
      })
      .overrideGuard(GoogleStateGuard)
      .useValue({ canActivate: () => true })
      .compile();

    authService = moduleRef.get(AuthService);
    app = moduleRef.createNestApplication();
    app.use(cookieParser());
    app.useGlobalGuards(moduleRef.get(MaintenanceGuard));
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(() => {
    create.mockClear();
    createWithTransaction.mockClear();
    update.mockClear();
  });

  it('rejects login for an email outside the allowlist without a session', async () => {
    const response = await request(app.getHttpServer())
      .post('/auth/login')
      .send({ email: 'client@example.com', password: 'Secret12!' });

    expect(response.status).toBe(401);
    expect(cookiesOf(response)).toHaveLength(0);
    expect(create).not.toHaveBeenCalled();
    expect(createWithTransaction).not.toHaveBeenCalled();
    expect(update).not.toHaveBeenCalled();
  });

  it('rejects registration without creating a user or a session', async () => {
    const response = await request(app.getHttpServer())
      .post('/auth/register')
      .send({
        email: 'new-person@example.com',
        password: 'Secret12!',
        first_name: 'New',
        last_name: 'Person',
      });

    expect(response.status).toBe(403);
    expect(cookiesOf(response)).toHaveLength(0);
    expect(create).not.toHaveBeenCalled();
    expect(createWithTransaction).not.toHaveBeenCalled();
    await expect(
      authService.register({
        email: 'new-person@example.com',
        password: 'Secret12!',
        first_name: 'New',
        last_name: 'Person',
      }),
    ).rejects.toThrow('Registration is unavailable');
    expect(createWithTransaction).not.toHaveBeenCalled();
  });

  it('rejects a Google callback for another email without creating a user or a session', async () => {
    const response = await request(app.getHttpServer())
      .get('/auth/google/callback')
      .set('x-test-google-email', 'other@gmail.com');

    expect(response.status).toBe(302);
    expect(cookiesOf(response)).toHaveLength(0);
    expect(create).not.toHaveBeenCalled();
    expect(createWithTransaction).not.toHaveBeenCalled();
    expect(update).not.toHaveBeenCalled();

    const missingEmail = await authService.googleLogin({
      user: { email: '   ', name: 'No Email' },
    });
    expect(missingEmail).toBe('No user from google');
    expect(create).not.toHaveBeenCalled();
    expect(update).not.toHaveBeenCalled();
  });

  it('signs in an allowlisted super admin and sets an httpOnly cookie', async () => {
    const response = await request(app.getHttpServer())
      .post('/auth/login')
      .set('Host', 'mainiinlut.ro')
      .send({ email: 'Cazacu.Narcis02@gmail.com', password: 'Secret12!' });

    expect(response.status).toBe(201);
    expect(response.body.user.email).toBe('cazacu.narcis02@gmail.com');
    expect(response.body.user.role).toBe(UserRole.SUPER_ADMIN);
    expect(response.body.access_token).toBeUndefined();
    const session = cookiesOf(response).find((cookie) =>
      cookie.startsWith('access_token='),
    );
    expect(session).toBeDefined();
    expect(session).toMatch(/HttpOnly/i);
    expect(session).toMatch(/Secure/i);
    expect(session?.toLowerCase()).toContain('samesite=lax');
    expect(create).not.toHaveBeenCalled();
    expect(createWithTransaction).not.toHaveBeenCalled();
  });

  it('keeps the shop API closed and leaves admin routes to their own guards', async () => {
    const shop = await request(app.getHttpServer()).get('/products');
    const admin = await request(app.getHttpServer()).get('/admin/products');

    expect(shop.status).toBe(403);
    expect(admin.status).toBe(200);
    expect(admin.body).toEqual({ open: true });
  });
});
