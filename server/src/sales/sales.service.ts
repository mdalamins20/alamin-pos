import { Injectable, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class SalesService {
  constructor(private prisma: PrismaService) {}

  async create(data: {
    customerId?: number;
    totalAmount: number;
    discount: number;
    vat: number;
    netTotal: number;
    paid: number;
    paymentMethod: string;
    status?: string;
    sellerId?: number;
    items: {
      productId?: number;
      customName?: string;
      quantity: number;
      unitPrice: number;
      total: number;
    }[];
  }) {
    const due = data.netTotal - data.paid;
    const now = new Date();
    const dateStr = now.toISOString().slice(0, 10).replace(/-/g, '');
    const randomStr = Math.floor(1000 + Math.random() * 9000);
    const invoiceNo = `INV-${dateStr}-${randomStr}`;

    try {
      return await this.prisma.$transaction(async (prisma) => {
        // Check stock availability
        if (data.status !== 'PRE_ORDER') {
          for (const item of data.items) {
            if (item.productId) {
              const product = await prisma.product.findUnique({
                where: { id: item.productId },
              });
              if (!product || product.stock < item.quantity) {
                throw new BadRequestException(
                  `Insufficient stock for product: ${product?.name || item.productId}`,
                );
              }
            }
          }
        }

        // Create Sale
        const sale = await prisma.sale.create({
          data: {
            invoiceNo,
            customerId: data.customerId,
            totalAmount: data.totalAmount,
            discount: data.discount,
            vat: data.vat,
            netTotal: data.netTotal,
            paid: data.paid,
            due: due,
            paymentMethod: data.paymentMethod,
            status: data.status || 'COMPLETED',
            sellerId: data.sellerId,
            items: {
              create: data.items.map((item) => {
                if (item.productId) {
                  return {
                    quantity: item.quantity,
                    unitPrice: item.unitPrice,
                    total: item.total,
                    customName: item.customName,
                    product: { connect: { id: item.productId } },
                  };
                } else {
                  return {
                    quantity: item.quantity,
                    unitPrice: item.unitPrice,
                    total: item.total,
                    customName: item.customName,
                  };
                }
              }),
            },
          },
          include: { items: true },
        });

        // Update Product stocks
        if (data.status !== 'PRE_ORDER') {
          for (const item of data.items) {
            if (item.productId) {
              await prisma.product.update({
                where: { id: item.productId },
                data: {
                  stock: { decrement: item.quantity },
                },
              });
            }
          }
        }

        // Update Customer Loyalty Points
        if (data.customerId) {
          const pointsEarned = Math.floor(data.netTotal / 100); // 1 point per 100 spent
          await prisma.customer.update({
            where: { id: data.customerId },
            data: { loyaltyPoints: { increment: pointsEarned } },
          });
        }

        return sale;
      });
    } catch (error: any) {
      require('fs').appendFileSync(
        'error.log',
        new Date().toISOString() +
          ': ' +
          error.message +
          '\n' +
          error.stack +
          '\n',
      );
      throw error;
    }
  }

  findAll() {
    return this.prisma.sale.findMany({
      include: {
        customer: true,
        seller: true,
        payments: true,
        items: { include: { product: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  findOne(id: number) {
    return this.prisma.sale.findUnique({
      where: { id },
      include: {
        customer: true,
        seller: true,
        shop: true,
        items: { include: { product: true } },
        payments: true,
      },
    });
  }

  findByUser(userId: number) {
    return this.prisma.sale.findMany({
      where: { sellerId: userId },
      include: {
        customer: true,
        seller: true,
        shop: true,
        items: { include: { product: true } },
        payments: true,
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  getDues() {
    return this.prisma.sale.findMany({
      where: { due: { gt: 0 } },
      include: { customer: true, payments: true },
      orderBy: { createdAt: 'desc' },
    });
  }

  async payDue(id: number, amount: number, paymentMethod: string) {
    const sale = await this.prisma.sale.findUnique({ where: { id } });
    if (!sale) throw new BadRequestException('Sale not found');
    if (amount > sale.due)
      throw new BadRequestException('Amount exceeds due balance');

    return this.prisma.$transaction(async (prisma) => {
      await prisma.paymentHistory.create({
        data: {
          saleId: id,
          amount,
          paymentMethod,
        },
      });

      return prisma.sale.update({
        where: { id },
        data: {
          paid: { increment: amount },
          due: { decrement: amount },
        },
        include: {
          customer: true,
          items: { include: { product: true } },
          payments: true,
        },
      });
    });
  }
}
