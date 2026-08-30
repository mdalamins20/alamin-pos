import { Injectable, ExecutionContext } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { ClsService } from 'nestjs-cls';

@Injectable()
export class JwtAuthGuard extends AuthGuard('jwt') {
  constructor(private readonly cls: ClsService) {
    super();
  }

  handleRequest(err: any, user: any, info: any, context: ExecutionContext) {
    const req = context.switchToHttp().getRequest();
    const requestedShopIds = req.headers['x-shop-ids'];

    if (user) {
      if (user.role === 'Admin') {
        if (requestedShopIds) {
          try {
            const parsedIds = JSON.parse(requestedShopIds).map((id: any) =>
              parseInt(id, 10),
            );
            if (Array.isArray(parsedIds) && parsedIds.length > 0) {
              this.cls.set('shopId', parsedIds);
            } else if (user.shopId) {
              this.cls.set('shopId', user.shopId);
            }
          } catch (e) {
            if (user.shopId) this.cls.set('shopId', user.shopId);
          }
        } else if (user.shopId) {
          this.cls.set('shopId', user.shopId);
        }
      } else if (user.shopId) {
        this.cls.set('shopId', user.shopId);
      }
    }
    return super.handleRequest(err, user, info, context);
  }
}
