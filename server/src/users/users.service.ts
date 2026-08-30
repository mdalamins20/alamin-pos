import { Injectable, OnModuleInit } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import * as bcrypt from 'bcrypt';

@Injectable()
export class UsersService implements OnModuleInit {
  constructor(private prisma: PrismaService) {}

  async onModuleInit() {
    await this.setupInitialRolesAndAdmin();
  }

  async findOneByEmail(email: string) {
    const user = await this.prisma.user.findUnique({
      where: { email },
      include: { role: true },
    });
    if (user) {
      (user as any).permissions = user.permissions
        ? JSON.parse(user.permissions)
        : {};
    }
    return user;
  }

  async findOneById(id: number) {
    const user = await this.prisma.user.findUnique({
      where: { id },
      include: { role: true, targets: true },
    });
    if (user) {
      (user as any).permissions = user.permissions
        ? JSON.parse(user.permissions)
        : {};
    }
    return user;
  }

  async createUser(data: any) {
    const salt = await bcrypt.genSalt();
    const hashedPassword = await bcrypt.hash(data.password, salt);

    return this.prisma.user.create({
      data: {
        name: data.name,
        email: data.email,
        password: hashedPassword,
        roleId: Number(data.roleId),
        shopId: Number(data.shopId),
        salesTarget: Number(data.salesTarget) || 0,
        profilePicture: data.profilePicture || null,
        permissions: data.permissions ? JSON.stringify(data.permissions) : null,
      },
    });
  }

  async updateUser(id: number, data: any) {
    const updateData: any = {
      name: data.name,
      email: data.email,
      roleId: Number(data.roleId),
      shopId: Number(data.shopId),
      salesTarget: Number(data.salesTarget) || 0,
    };

    if (data.permissions) {
      updateData.permissions =
        typeof data.permissions === 'string'
          ? data.permissions
          : JSON.stringify(data.permissions);
    }

    if (data.profilePicture) {
      updateData.profilePicture = data.profilePicture;
    }

    if (data.password && data.password.trim() !== '') {
      const salt = await bcrypt.genSalt();
      updateData.password = await bcrypt.hash(data.password, salt);
    }

    return this.prisma.user.update({
      where: { id },
      data: updateData,
    });
  }

  async removeUser(id: number) {
    return this.prisma.user.delete({ where: { id } });
  }

  async upsertUserTarget(
    userId: number,
    year: number,
    month: number,
    amount: number,
  ) {
    return this.prisma.userTarget.upsert({
      where: {
        userId_year_month: {
          userId,
          year,
          month,
        },
      },
      update: {
        amount,
      },
      create: {
        userId,
        year,
        month,
        amount,
      },
    });
  }

  async findAll() {
    const users = await this.prisma.user.findMany({
      include: {
        role: true,
        shop: true,
        targets: true,
      },
      orderBy: { id: 'desc' },
    });
    return users.map((user) => {
      (user as any).permissions = user.permissions
        ? JSON.parse(user.permissions)
        : {};
      return user;
    });
  }

  async getRoles() {
    return this.prisma.role.findMany();
  }

  async getShops() {
    return this.prisma.shop.findMany({ include: { categories: true } });
  }

  async getShopById(id: number) {
    return this.prisma.shop.findUnique({
      where: { id },
      include: { categories: true },
    });
  }

  async createShop(data: any) {
    const shopData: any = {
      name: data.name,
      address: data.address,
      phone: data.phone,
      phone2: data.phone2,
      logo: data.logo,
    };
    if (data.categories && Array.isArray(data.categories)) {
      shopData.categories = {
        create: data.categories.map((c: any) => ({
          name: c.name,
          description: c.description,
        })),
      };
    }
    return this.prisma.shop.create({
      data: shopData,
    });
  }

  async updateShop(id: number, data: any) {
    if (data.categories && Array.isArray(data.categories)) {
      // Create new categories if any
      const newCategories = data.categories.filter((c: any) => !c.id);
      if (newCategories.length > 0) {
        await this.prisma.category.createMany({
          data: newCategories.map((c: any) => ({
            name: c.name,
            description: c.description,
            shopId: id,
          })),
        });
      }
    }
    return this.prisma.shop.update({
      where: { id },
      data: {
        name: data.name,
        address: data.address,
        phone: data.phone,
        phone2: data.phone2,
        logo: data.logo,
      },
    });
  }

  async removeShop(id: number) {
    return this.prisma.shop.delete({
      where: { id },
    });
  }

  async setupInitialRolesAndAdmin() {
    // Check if roles exist
    const rolesCount = await this.prisma.role.count();
    if (rolesCount === 0) {
      await this.prisma.role.createMany({
        data: [
          { name: 'Admin' },
          { name: 'Manager' },
          { name: 'Cashier' },
          { name: 'Salesman' },
        ],
      });
    }

    // Check if Payment Methods exist
    const pmCount = await this.prisma.paymentMethod.count();
    if (pmCount === 0) {
      await this.prisma.paymentMethod.createMany({
        data: [
          { name: 'CASH' },
          { name: 'CARD' },
          { name: 'MOBILE' },
          { name: 'MIXED' },
        ],
      });
    }

    // Check if admin exists
    const adminRole = await this.prisma.role.findUnique({
      where: { name: 'Admin' },
    });
    if (adminRole) {
      const adminExists = await this.prisma.user.findFirst({
        where: { roleId: adminRole.id },
      });

      if (!adminExists) {
        await this.createUser({
          name: 'Al Amin',
          email: 'admin@alamin.com',
          password: '252646',
          roleId: adminRole.id,
        });
      }
    }
  }
}
