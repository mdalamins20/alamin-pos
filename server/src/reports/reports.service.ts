import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class ReportsService {
  constructor(private prisma: PrismaService) {}

  async getSalesReport(startDate: string, endDate: string) {
    const start = startDate
      ? new Date(startDate)
      : new Date(new Date().setHours(0, 0, 0, 0));
    const end = endDate ? new Date(endDate) : new Date();

    return this.prisma.sale.findMany({
      where: {
        createdAt: { gte: start, lte: end },
      },
      include: { customer: true, items: { include: { product: true } } },
    });
  }

  async getDashboardStats(startDate?: string, endDate?: string) {
    let dateFilter: any = {};
    if (startDate && endDate) {
      dateFilter = {
        createdAt: {
          gte: new Date(startDate),
          lte: new Date(endDate + 'T23:59:59.999Z'), // include end of day
        },
      };
    }

    const totalSalesCount = await this.prisma.sale.count({ where: dateFilter });
    const totalCustomersCount = await this.prisma.customer.count();

    const salesInPeriod = await this.prisma.sale.findMany({
      where: dateFilter,
      include: {
        items: {
          include: { product: true },
        },
      },
      orderBy: { createdAt: 'asc' },
    });

    let totalRevenue = 0;
    let totalProfit = 0;

    // Group by date
    const dailyStats: Record<
      string,
      { date: string; revenue: number; profit: number; salesCount: number }
    > = {};

    salesInPeriod.forEach((sale) => {
      totalRevenue += sale.netTotal;

      let saleProfit = 0;
      sale.items.forEach((item) => {
        // Gross Profit = Selling Price (Total) - (Purchase Price * Quantity)
        const costOfGoodsSold = item.product?.purchasePrice
          ? item.product.purchasePrice * item.quantity
          : 0;
        const profitFromItem = item.total - costOfGoodsSold;
        saleProfit += profitFromItem;
      });
      totalProfit += saleProfit;

      const dateStr = sale.createdAt.toISOString().split('T')[0];
      if (!dailyStats[dateStr]) {
        dailyStats[dateStr] = {
          date: dateStr,
          revenue: 0,
          profit: 0,
          salesCount: 0,
        };
      }
      dailyStats[dateStr].revenue += sale.netTotal;
      dailyStats[dateStr].profit += saleProfit;
      dailyStats[dateStr].salesCount += 1;
    });

    const lowStockAlerts = await this.prisma.product.findMany({
      where: { stock: { lte: 5 } },
      take: 5,
    });

    const alerts = lowStockAlerts.map((p) => ({
      type: 'LOW_STOCK',
      message: `${p.name} is running low on stock (${p.stock} left)`,
    }));

    return {
      totalRevenue,
      totalSales: totalSalesCount,
      totalCustomers: totalCustomersCount,
      totalProfit,
      dailyStats: Object.values(dailyStats),
      alerts,
    };
  }

  async getStockReport() {
    return this.prisma.product.findMany({
      orderBy: { stock: 'asc' },
    });
  }

  async getDueReport() {
    return this.prisma.customer.findMany({
      where: {
        sales: {
          some: { due: { gt: 0 } },
        },
      },
      include: {
        sales: {
          where: { due: { gt: 0 } },
        },
      },
    });
  }

  async getBestSelling() {
    // Basic aggregation logic for best-selling items
    const saleItems = await this.prisma.saleItem.groupBy({
      by: ['productId'],
      _sum: { quantity: true },
      orderBy: { _sum: { quantity: 'desc' } },
      take: 10,
    });

    const products = await Promise.all(
      saleItems.map((item) =>
        item.productId
          ? this.prisma.product.findUnique({ where: { id: item.productId } })
          : null,
      ),
    );

    return saleItems.map((item, index) => ({
      product: products[index],
      totalSold: item._sum.quantity,
    }));
  }
}
