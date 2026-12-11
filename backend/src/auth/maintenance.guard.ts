import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Request } from 'express';
import { isMaintenanceMode } from './maintenance-access';

const CLOSED_PREFIXES = [
  '/products',
  '/workshops',
  '/contact',
  '/checkout',
  '/cart',
  '/site-settings',
  '/artists',
  '/users/cart',
  '/users/favorites',
  '/users/orders',
];

const CLOSED_AUTH_PATHS = new Set([
  '/auth/register',
  '/auth/verify-email',
  '/auth/resend-verification',
]);

export function requestPath(request: { path?: string; url?: string }): string {
  return (request.path || request.url || '').split('?')[0];
}

export function isClosedDuringMaintenance(path: string): boolean {
  if (CLOSED_AUTH_PATHS.has(path)) {
    return true;
  }
  return CLOSED_PREFIXES.some(
    (prefix) => path === prefix || path.startsWith(`${prefix}/`),
  );
}

@Injectable()
export class MaintenanceGuard implements CanActivate {
  constructor(private readonly configService: ConfigService) {}

  canActivate(context: ExecutionContext): boolean {
    if (!isMaintenanceMode(this.configService)) {
      return true;
    }

    const request = context.switchToHttp().getRequest<Request>();
    if (isClosedDuringMaintenance(requestPath(request))) {
      throw new ForbiddenException('Forbidden');
    }

    return true;
  }
}
