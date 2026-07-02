import { Injectable, HttpException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import * as fs from 'fs';

@Injectable()
export class ProductsService {
  constructor(private prisma: PrismaService) {}

  async create(data: { name: string; image?: string; purchasePrice: number; sellingPrice: number; categoryId: number; brandId: number; shopId?: number; stock?: number; minPrice?: number; maxPrice?: number }) {
    return this.prisma.product.create({
      data,
    });
  }

  findAll() {
    return this.prisma.product.findMany({
      include: {
        category: true,
        brand: true,
      }
    });
  }

  findOne(id: number) {
    return this.prisma.product.findUnique({
      where: { id },
      include: {
        category: true,
        brand: true,
      }
    });
  }



  async update(id: number, data: any) {
    try {
      return await this.prisma.product.update({
        where: { id },
        data,
      });
    } catch (error: any) {
      console.error('Update Product Error:', error);
      fs.writeFileSync('update-error.log', JSON.stringify({ message: error.message, stack: error.stack }));
      throw new HttpException(error.message || 'Failed to update product', 500);
    }
  }

  remove(id: number) {
    return this.prisma.product.delete({ where: { id } });
  }
}
