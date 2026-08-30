import { Injectable, OnModuleInit } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';
import { PrismaLibSql } from '@prisma/adapter-libsql';
import { ClsService } from 'nestjs-cls';

const adapter = new PrismaLibSql({
  url: process.env.DATABASE_URL || 'file:./dev.db',
});

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit {
  private _extendedClient: any;

  constructor(private readonly cls: ClsService) {
    super({
      adapter,
      errorFormat: 'pretty',
    });

    this._extendedClient = this.$extends({
      query: {
        $allModels: {
          async $allOperations({ model, operation, args, query }) {
            const shopId = cls.get('shopId');
            if (shopId) {
              const excludedModels = ['Role', 'Shop', 'User', 'PaymentMethod'];
              if (model && !excludedModels.includes(model)) {
                if (['findMany', 'findFirst', 'count'].includes(operation)) {
                  args = args || {};
                  (args as any).where = (args as any).where || {};

                  if (Array.isArray(shopId)) {
                    if (shopId.length === 1) {
                      (args as any).where = {
                        ...(args as any).where,
                        shopId: shopId[0],
                      };
                    } else {
                      (args as any).where = {
                        ...(args as any).where,
                        shopId: { in: shopId },
                      };
                    }
                  } else {
                    (args as any).where = { ...(args as any).where, shopId };
                  }
                }
                if (operation === 'create') {
                  args = args || {};
                  (args as any).data = (args as any).data || {};
                  const explicitShopId = (args as any).data.shopId;
                  (args as any).data = {
                    ...(args as any).data,
                    shopId:
                      explicitShopId ||
                      (Array.isArray(shopId) ? shopId[0] : shopId),
                  };
                }
                if (
                  operation === 'createMany' &&
                  (args as any)?.data &&
                  Array.isArray((args as any).data)
                ) {
                  (args as any).data = (args as any).data.map((d: any) => ({
                    ...d,
                    shopId:
                      d.shopId || (Array.isArray(shopId) ? shopId[0] : shopId),
                  }));
                }
              }
            }
            return query(args);
          },
        },
      },
    });

    return new Proxy(this, {
      get(target: any, prop: string | symbol) {
        if (typeof prop === 'string' && target._extendedClient[prop]) {
          return target._extendedClient[prop];
        }
        return target[prop];
      },
    });
  }

  async onModuleInit() {
    await this.$connect();
  }
}
