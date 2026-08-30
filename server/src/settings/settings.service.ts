import { Injectable, OnModuleInit } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { ClsService } from 'nestjs-cls';

@Injectable()
export class SettingsService implements OnModuleInit {
  constructor(
    private prisma: PrismaService,
    private readonly cls: ClsService,
  ) {}

  async onModuleInit() {
    await this.setupDefaultSettings();
  }

  async setupDefaultSettings() {
    const defaults = [
      { key: 'shopName', value: 'Dewan Furniture' },
      { key: 'address', value: '123 Furniture Market, Dhaka' },
      { key: 'phone', value: '+880123456789' },
    ];

    for (const setting of defaults) {
      const exists = await this.prisma.setting.findUnique({
        where: { key: setting.key },
      });
      if (!exists) {
        await this.prisma.setting.create({ data: setting });
      }
    }
  }

  async getSettings() {
    const shopId = this.cls.get('shopId');
    const shop = shopId
      ? await this.prisma.shop.findUnique({ where: { id: shopId } })
      : null;
    const settings = await this.prisma.setting.findMany();
    const result: Record<string, string> = {
      shopName: shop?.name || '',
      address: shop?.address || '',
      phone: shop?.phone || '',
      email: shop?.email || '',
    };
    for (const s of settings) {
      result[s.key] = s.value;
    }
    return result;
  }

  async updateSettings(data: Record<string, string>) {
    const shopId = this.cls.get('shopId');
    if (shopId) {
      await this.prisma.shop.update({
        where: { id: shopId },
        data: {
          name: data.shopName || undefined,
          address: data.address || undefined,
          phone: data.phone || undefined,
          email: data.email || undefined,
        },
      });
    }

    const reservedKeys = ['shopName', 'address', 'phone', 'email'];
    for (const [key, value] of Object.entries(data)) {
      if (reservedKeys.includes(key)) continue;

      const existing = await this.prisma.setting.findFirst({
        where: { key, shopId },
      });
      if (existing) {
        await this.prisma.setting.update({
          where: { id: existing.id },
          data: { value },
        });
      } else {
        await this.prisma.setting.create({
          data: { key, value },
        });
      }
    }
    return this.getSettings();
  }
}
