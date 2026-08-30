import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class ExpensesService {
  constructor(private prisma: PrismaService) {}

  async create(data: {
    title: string;
    amount: number;
    description?: string;
    shopId?: number;
  }) {
    return this.prisma.expense.create({
      data: {
        title: data.title,
        amount: data.amount,
        description: data.description,
        shopId: data.shopId || 1,
      },
    });
  }

  async findAll() {
    return this.prisma.expense.findMany({
      orderBy: { createdAt: 'desc' },
      include: { shop: true },
    });
  }

  async findOne(id: number) {
    const expense = await this.prisma.expense.findUnique({
      where: { id },
      include: { shop: true },
    });
    if (!expense) throw new NotFoundException('Expense not found');
    return expense;
  }

  async remove(id: number) {
    const expense = await this.prisma.expense.findUnique({ where: { id } });
    if (!expense) throw new NotFoundException('Expense not found');
    return this.prisma.expense.delete({ where: { id } });
  }
}
