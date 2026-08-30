import { Injectable, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class PurchasesService {
  constructor(private prisma: PrismaService) {}

  async create(data: {
    supplierId: number;
    total: number;
    paid: number;
    items: {
      productId: number;
      quantity: number;
      unitPrice: number;
      total: number;
    }[];
  }) {
    const due = data.total - data.paid;

    return this.prisma.$transaction(async (prisma) => {
      // Create Purchase and PurchaseItems
      const purchase = await prisma.purchase.create({
        data: {
          supplierId: data.supplierId,
          total: data.total,
          paid: data.paid,
          due: due,
          items: {
            create: data.items,
          },
        },
        include: { items: true },
      });

      // Update Product stocks
      for (const item of data.items) {
        await prisma.product.update({
          where: { id: item.productId },
          data: {
            stock: { increment: item.quantity },
          },
        });
      }

      return purchase;
    });
  }

  findAll() {
    return this.prisma.purchase.findMany({
      include: { supplier: true, payments: true },
    });
  }

  findOne(id: number) {
    return this.prisma.purchase.findUnique({
      where: { id },
      include: {
        supplier: true,
        items: { include: { product: true } },
        payments: true,
      },
    });
  }

  getDues() {
    return this.prisma.purchase.findMany({
      where: { due: { gt: 0 } },
      include: { supplier: true, payments: true },
      orderBy: { createdAt: 'desc' },
    });
  }

  async payDue(id: number, amount: number, paymentMethod: string) {
    const purchase = await this.prisma.purchase.findUnique({ where: { id } });
    if (!purchase) throw new BadRequestException('Purchase not found');
    if (amount > purchase.due)
      throw new BadRequestException('Amount exceeds due balance');

    return this.prisma.$transaction(async (prisma) => {
      await prisma.purchasePaymentHistory.create({
        data: {
          purchaseId: id,
          amount,
          paymentMethod,
        },
      });

      return prisma.purchase.update({
        where: { id },
        data: {
          paid: { increment: amount },
          due: { decrement: amount },
        },
        include: {
          supplier: true,
          items: { include: { product: true } },
          payments: true,
        },
      });
    });
  }
}
