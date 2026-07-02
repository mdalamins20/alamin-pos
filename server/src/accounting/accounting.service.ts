import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class AccountingService {
  constructor(private prisma: PrismaService) {}

  createExpense(data: { title: string; amount: number; description?: string }) {
    return this.prisma.expense.create({ data });
  }

  findAllExpenses() {
    return this.prisma.expense.findMany({ orderBy: { createdAt: 'desc' } });
  }

  async getProfitLoss(startDate: Date, endDate: Date) {
    const sales = await this.prisma.sale.aggregate({
      where: { createdAt: { gte: startDate, lte: endDate } },
      _sum: { netTotal: true }
    });

    const expenses = await this.prisma.expense.aggregate({
      where: { createdAt: { gte: startDate, lte: endDate } },
      _sum: { amount: true }
    });

    const totalSales = sales._sum.netTotal || 0;
    const totalExpenses = expenses._sum.amount || 0;
    // In a real scenario, we should also subtract purchase costs for sold items,
    // but for simplicity we calculate Net Profit = Total Sales - Total Expenses here,
    // or you could calculate COGS (Cost of Goods Sold).
    
    return {
      totalSales,
      totalExpenses,
      netProfit: totalSales - totalExpenses,
    };
  }
}
