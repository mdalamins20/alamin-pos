const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
async function main() {
  try {
    await prisma.product.update({
      where: { id: 1 },
      data: {"name":"Sol-115","barcode":"Dewan Furniture","minPrice":0,"purchasePrice":15000,"sellingPrice":18000,"maxPrice":0,"stock":10,"categoryId":1,"brandId":1}
    });
    console.log("Success");
  } catch(e) {
    console.error("Prisma Error:", e);
  }
}
main();
