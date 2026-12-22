import type { SellerApplication, User } from '@prisma/client';
import { SellerApplicationService } from './seller-application.service';
import type { PrismaService } from '@/infra/prisma/prisma.service';
import type { IdFactory } from '@/common/id/id.factory';
import type { AuditService } from '@/common/audit/audit.service';
import type { OutboxService } from '@/common/outbox/outbox.service';
import type { AppConfigService } from '@/config/app-config.service';

function makeService(opts: {
  sellerAutoApprove?: boolean;
  user?: Partial<User>;
}) {
  const user: User = {
    id: 'user-1',
    roles: ['BUYER'],
    sellerStatus: 'NONE',
    ...opts.user,
  } as unknown as User;

  const appCreate = jest.fn(async ({ data }: { data: Record<string, unknown> }) => ({
    ...data,
    status: data.status ?? 'PENDING',
    submittedAt: new Date(),
    createdAt: new Date(),
  }) as unknown as SellerApplication);
  const userUpdate = jest.fn(async () => user);

  const tx = {
    sellerApplication: { create: appCreate },
    user: { update: userUpdate },
  };

  const prisma = {
    user: {
      findUniqueOrThrow: jest.fn(async () => user),
      update: userUpdate,
    },
    sellerApplication: {
      create: appCreate,
    },
    $transaction: jest.fn(async (arg: unknown) => {
      if (typeof arg === 'function') {
        return (arg as (t: typeof tx) => Promise<unknown>)(tx);
      }
      return Promise.all(arg as Promise<unknown>[]);
    }),
  } as unknown as PrismaService;

  const ids = { next: jest.fn(() => 'app-1') } as unknown as IdFactory;
  const auditRecord = jest.fn(async () => undefined);
  const audit = { record: auditRecord } as unknown as AuditService;
  const outboxEnqueue = jest.fn(async () => undefined);
  const outbox = { enqueue: outboxEnqueue } as unknown as OutboxService;
  const config =
    opts.sellerAutoApprove !== undefined
      ? ({ sellerAutoApprove: opts.sellerAutoApprove } as unknown as AppConfigService)
      : undefined;

  const service = new SellerApplicationService(prisma, ids, audit, outbox, config);
  return { service, appCreate, userUpdate, auditRecord, outboxEnqueue };
}

describe('SellerApplicationService.submit (auto-approve)', () => {
  it('auto-approves application and user immediately by default (Option B)', async () => {
    const { service, appCreate, userUpdate, auditRecord, outboxEnqueue } = makeService({
      sellerAutoApprove: true,
      user: { roles: ['BUYER'], sellerStatus: 'NONE' },
    });

    const result = await service.submit('user-1', {
      legalName: 'Ali Valiyev',
      displayName: 'Ali Valiyev',
      description: 'Grafik dizayner',
    });

    expect(result.status).toBe('APPROVED');
    expect(appCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          status: 'APPROVED',
          reviewedByStaffId: null,
        }),
      }),
    );
    expect(userUpdate).toHaveBeenCalledWith({
      where: { id: 'user-1' },
      data: {
        sellerStatus: 'APPROVED',
        roles: { push: 'SELLER' },
      },
    });
    expect(auditRecord).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'SELLER_APPLICATION_APPROVED' }),
      expect.anything(),
    );
    expect(outboxEnqueue).toHaveBeenCalledWith(
      expect.objectContaining({ eventType: 'SELLER_APPLICATION_APPROVED' }),
      expect.anything(),
    );
  });

  it('keeps PENDING workflow when SELLER_AUTO_APPROVE=false', async () => {
    const { service, appCreate, userUpdate, auditRecord } = makeService({
      sellerAutoApprove: false,
      user: { roles: ['SELLER'], sellerStatus: 'NONE' },
    });

    const result = await service.submit('user-1', {
      legalName: 'Ali Valiyev',
      displayName: 'Ali Valiyev',
    });

    expect(result.status).toBe('PENDING');
    expect(appCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.not.objectContaining({ status: 'APPROVED' }),
      }),
    );
    expect(userUpdate).toHaveBeenCalledWith({
      where: { id: 'user-1' },
      data: { sellerStatus: 'PENDING' },
    });
    expect(auditRecord).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'SELLER_APPLICATION_SUBMITTED' }),
    );
  });

  it('rejects SUSPENDED seller even when auto-approve is enabled', async () => {
    const { service, appCreate } = makeService({
      sellerAutoApprove: true,
      user: { roles: ['SELLER'], sellerStatus: 'SUSPENDED' },
    });

    await expect(
      service.submit('user-1', { legalName: 'Ali Valiyev', displayName: 'Ali Valiyev' }),
    ).rejects.toThrow(/to‘xtatilgan/);
    expect(appCreate).not.toHaveBeenCalled();
  });

  it('rejects already APPROVED seller', async () => {
    const { service, appCreate } = makeService({
      sellerAutoApprove: true,
      user: { roles: ['SELLER'], sellerStatus: 'APPROVED' },
    });

    await expect(
      service.submit('user-1', { legalName: 'Ali Valiyev', displayName: 'Ali Valiyev' }),
    ).rejects.toThrow(/allaqachon tasdiqlangan/);
    expect(appCreate).not.toHaveBeenCalled();
  });
});
