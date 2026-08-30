import { Injectable, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class ReturnsService {
  constructor(private prisma: PrismaService) {}

  async createSalesReturn(data: {
    saleId: number;
    productId: number;
    quantity: number;
    amount: number;
  }) {
    return this.prisma.$transaction(async (prisma) => {
      // Create return record
      const returnRecord = await prisma.return.create({
        data,
      });

      // Increment stock
      await prisma.product.update({
        where: { id: data.productId },
        data: { stock: { increment: data.quantity } },
      });

      return returnRecord;
    });
  }

  async createDamage(data: {
    productId: number;
    quantity: number;
    description?: string;
  }) {
    return this.prisma.$transaction(async (prisma) => {
      const damage = await prisma.damage.create({
        data,
      });

      // Decrement stock but do not record any cash transaction
      await prisma.product.update({
        where: { id: data.productId },
        data: { stock: { decrement: data.quantity } },
      });

      return damage;
    });
  }
}
