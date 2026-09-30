# Al-amin POS 🏪 (Serverless Cloud Edition)

Welcome to **Al-amin POS**! This is an upgraded, high-performance, **100% Serverless Cloud Point of Sale (POS)** system designed for single or multi-shop business management with zero backend server overhead.

---

## ⚡ Highlights & Key Upgrades

- **No Extra Server Needed**: Eliminates the need for running or hosting a dedicated Node/NestJS backend server or Docker database. The entire application runs smoothly from Next.js!
- **Fast Online Cloud Database**: Powered by **Google Firebase Firestore** with real-time multi-counter synchronization.
- **Offline-First Persistence**: Built-in IndexedDB local cache allows sales, barcode scanning, and invoice printing to continue seamlessly even when the internet fluctuates, syncing automatically when back online.
- **100% Free-Tier (Zero Cost Architecture)**: Operates entirely within the free Firebase Spark plan (50k daily reads, 20k writes, 1GB storage).
- **Atomic POS Transactions**: Stock deductions, invoice creation, and customer due updates occur safely and atomically.
- **One-Click Run**: Simply double-click `Run-POS.bat` or run `npm run dev`.

---

## 🚀 Features

- **Point of Sale (POS)**: Fast barcode scanning, custom item name, dynamic discounts, VAT, payment methods (Cash, bKash, Nagad, Card), receipt printing, and hold/restore sales.
- **Multi-Shop Management**: Manage products, staff, and sales across multiple shops or showroom branches.
- **Inventory & Stock Tracking**: Real-time stock levels, low-stock visual alerts, categories, color/size/fabric/wood variants.
- **Customer Dues & Ledger**: Track outstanding credit, customer dues, payment history, and loyalty points.
- **Expense Management**: Record daily shop expenses with breakdown.
- **Reports & Analytics**: Daily and monthly revenue, net profit calculations, sales count, and alerts.

---

## 💻 Tech Stack

- **Frontend & App Engine**: Next.js 16 (App Router), React 19, TypeScript
- **Styling**: Tailwind CSS v4, Lucide Icons, Shadcn UI components
- **State & Data Layer**: Redux Toolkit Query with Firebase Firestore adapter & offline cache
- **Cloud Database & Auth**: Google Firebase Firestore & Firebase Authentication

---

## 🛠 Getting Started

### 1. Run the Application Directly
Double-click `Run-POS.bat` in the root folder, or in your terminal:
```bash
npm run dev
```
Open **`http://localhost:3000`** in your browser.

### 2. Default Login Details
- **Email**: `admin@alaminpos.com`
- **Password**: `123456`

---

## ☁️ Connecting Your Own Live Firebase Project (Optional)

1. Create a free project at [Firebase Console](https://console.firebase.google.com/).
2. Enable **Firestore Database** in test/production mode.
3. Enable **Authentication** (Email/Password).
4. Create a `.env.local` file inside the `client/` folder (or copy from `client/.env.local.example`):
```env
NEXT_PUBLIC_FIREBASE_API_KEY=your_api_key_here
NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN=your_project_id.firebaseapp.com
NEXT_PUBLIC_FIREBASE_PROJECT_ID=your_project_id
NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET=your_project_id.appspot.com
NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID=your_messaging_sender_id
NEXT_PUBLIC_FIREBASE_APP_ID=your_app_id
```

---

*Engineered by Muhammad Al-amin (মুহাম্মদ আল-আলামিন)*
