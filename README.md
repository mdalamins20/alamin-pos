# Al-amin POS 🏪

Welcome to the **Al-amin POS**! This is a modern, full-stack Point of Sale (POS) system designed for managing multiple shops seamlessly.

## 🚀 Features

- **Multi-Shop Management**: Easily handle inventory, sales, and customers across different physical or digital shops.
- **Sales & Purchases**: Keep track of daily transactions, invoices, and purchase orders.
- **Customer Dues**: Track outstanding payments and manage collections.
- **Inventory Tracking**: Monitor stock levels in real-time to avoid running out of essential products.
- **User Roles & Permissions**: Configurable access control for Admin, Manager, Cashier, and Salesman.
- **Reports & Analytics**: Comprehensive dashboard and reporting tools to understand business performance.

## 💻 Tech Stack

- **Frontend**: [Next.js](https://nextjs.org/) (React), Tailwind CSS, Lucide Icons, Redux Toolkit Query
- **Backend**: [NestJS](https://nestjs.com/), Prisma ORM
- **Database**: SQLite (Development)

## 🛠 Getting Started

### Prerequisites

- Node.js (v18+)
- npm or yarn

### Installation

1. **Clone the repository**
   ```bash
   git clone https://github.com/mdalamins20/alamin-pos.git
   cd alamin-pos
   ```

2. **Install dependencies**
   ```bash
   npm run install:all
   ```

3. **Database Setup**
   ```bash
   cd server
   npx prisma generate
   npx prisma db push
   cd ..
   ```

4. **Run the Application**
   ```bash
   npm run dev
   ```

This will concurrently start both the backend server (on port `3001`) and the Next.js frontend (on port `3000`).

## 🌐 Access

- **Frontend Application**: `http://localhost:3000`
- **Backend API**: `http://localhost:3001`

---
*Built with ❤️ for efficient business management.*
