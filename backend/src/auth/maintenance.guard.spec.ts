import { ExecutionContext, ForbiddenException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  isClosedDuringMaintenance,
  MaintenanceGuard,
} from './maintenance.guard';

describe('MaintenanceGuard', () => {
  const guard = new MaintenanceGuard({
    get: (key: string) => (key === 'MAINTENANCE_MODE' ? 'true' : undefined),
  } as unknown as ConfigService);

  const contextFor = (path: string): ExecutionContext =>
    ({
      switchToHttp: () => ({
        getRequest: () => ({ path, method: 'GET' }),
      }),
    }) as ExecutionContext;

  it('closes catalog, cart, checkout, payments and forms', () => {
    expect(isClosedDuringMaintenance('/products')).toBe(true);
    expect(isClosedDuringMaintenance('/products/4')).toBe(true);
    expect(isClosedDuringMaintenance('/users/cart')).toBe(true);
    expect(isClosedDuringMaintenance('/cart/guest/reservations')).toBe(true);
    expect(isClosedDuringMaintenance('/checkout/create-session')).toBe(true);
    expect(isClosedDuringMaintenance('/checkout/ipn')).toBe(true);
    expect(isClosedDuringMaintenance('/contact')).toBe(true);
    expect(isClosedDuringMaintenance('/auth/register')).toBe(true);
    expect(isClosedDuringMaintenance('/admin/products')).toBe(false);
    expect(isClosedDuringMaintenance('/auth/login')).toBe(false);
    expect(isClosedDuringMaintenance('/users/profile')).toBe(false);
  });

  it('rejects a closed route while maintenance is on', () => {
    expect(() => guard.canActivate(contextFor('/checkout/ipn'))).toThrow(
      ForbiddenException,
    );
  });

  it('allows every route when maintenance is off', () => {
    const openGuard = new MaintenanceGuard({
      get: () => 'false',
    } as unknown as ConfigService);

    expect(openGuard.canActivate(contextFor('/products'))).toBe(true);
  });
});
