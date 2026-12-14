# Torii Block – Inventory Management System

A full-stack web application for viewing and managing the complete inventory of **Torii Block** and **Examination Block**, migrated from `Torii_Stock_Inventory_Report.xlsx` into MongoDB.

- **Frontend:** React.js (Vite, React Router, Tailwind CSS, Axios, Lucide React)
- **Backend:** Node.js + Express.js + JWT + bcrypt + SheetJS (`xlsx`)
- **Database:** MongoDB + Mongoose (with optional `mongodb-memory-server` fallback for local evaluation)

---

## Login Credentials & Access Levels

The system supports **Public Read-Only viewing** (no login required) plus **two seeded login roles** at `/login`:

| Access Level | Email | Password | Permissions |
|---|---|---|---|
| **Admin Login (Full Access)** | `admin@toriiblock.edu` | `Admin@12345` | Add/edit/remove items, `+1`/`-1` & custom quantity adjustments, add new rooms/floors, upload category & item pictures, transfer stock, issue/return staff assets, view private staff records, export Excel reports, and create/manage users. |
| **Normal User Login (View-Only)** | `user@toriiblock.edu` | `User@12345` | Signed-in read-only access to browse blocks, floors, categories, room breakdowns, available stock, aggregated staff usage, and search. Cannot modify inventory or view private employee device details (`403` enforced on write APIs). |
| **Public URL (No Login)** | — | — | Same read-only access as Normal User via the shareable link (`/`). |

> **Creating More Users:** Sign in as Admin and open **Users & Settings** (`/admin/settings`) to create additional **Admin** or **Normal User** accounts, reset passwords, switch roles, or enable/disable users.

---

## Key Features

1. **Two-Block & Floor-Wise Hierarchy**
   - **Torii Block:** 1st Floor (Cabins 1–7, Common Inventory, Outdoor, Seminar Hall) & 2nd Floor (Staff Cabin 1, Staff Cabin 2, Hall 206, Outdoor)
   - **Examination Block:** 2nd Floor & 3rd Floor
   - **Staff Usage:** Full employee-level assignment tracking for Admins; anonymized aggregated summary for Public/Normal Users
   - **Available Stock:** Dedicated unassigned stock store (`16` units) reconciled with the `1` floor-tagged Available printer on 1st Floor Torii Block (`17` total available)

2. **Domain-Segregated Categories & Drill-Down**
   - Top floor selector tabs (`1st Floor`, `2nd Floor`, `3rd Floor`)
   - Clean vertical categories (`Electronics & Audio-Visual`, `IT & Computing`, `Electrical & Power`, `Fans & Cooling`, `Storage & Fixtures`, `Chairs`, `Tables`, `Lights`)
   - Category → Sub-Inventory Types → Room-by-Room & Campus-Wide Breakdown

3. **Inbuilt Floor-Level Admin Controls**
   - **`+ Add Item`** with plain text inputs (no existing-item dropdowns) and **`+ New Room`** creation on any floor
   - Inline **`- 1`**, **`+ 1`**, **`Add / Reduce`**, **`Edit`** (with inline Add/Reduce quantity + Picture Upload), and **`Remove`** (archives cleanly while preserving `StockTransactions` audit history)
   - **`Manage Pictures`** modal to upload or update images for any Main Category or Sub-Inventory Item

4. **Excel Data Migration & Validation**
   - Parses all three worksheets (`Total Stock Summary`, `Iteam-Wise Stock`, `Floor-Wise Reports`)
   - Migrates and reconciles `1,389` total units (`1,372` issued, `17` available, `91` consolidated items, `30` stock types, `8` damaged units, `20` staff-assigned units)

---

## Project Structure

```text
torii-inventory/
├── client/                  # React + Vite + Tailwind CSS frontend
│   └── src/
│       ├── components/      # Modals, Sidebar, TopNav, GroupedInventoryView, etc.
│       ├── context/         # AuthContext (Admin / Normal User), ToastContext
│       ├── layouts/         # Responsive MainLayout
│       ├── pages/           # Dashboard, Blocks, CategoryPage, Locations, StaffUsage, AvailableStock, Search, Admin, Login
│       ├── services/        # Axios API client
│       └── utils/           # Formatting & slug helpers
├── server/                  # Node.js + Express + Mongoose backend
│   ├── config/              # MongoDB connection & memory-server fallback
│   ├── controllers/         # publicController, adminAuthController, adminInventoryController, adminUserController
│   ├── imports/             # Excel workbook builder & 3-sheet migration/validation script
│   ├── middleware/          # JWT requireAuth & requireAdmin RBAC middleware
│   ├── models/              # InventoryItem, Location, InventoryAllocation, StaffAsset, StockTransaction, AdminUser, AssetImage, ImportReport
│   ├── routes/              # publicRoutes, adminRoutes
│   ├── services/            # Dynamic metrics & atomic operations
│   ├── tests/               # Integration test suite (node --test)
│   └── utils/               # Display normalizer & domain grouping
├── .env.example
├── .gitignore
└── README.md
```

---

## Setup & Running Locally

### 1. Configure Environment
Copy `.env.example` to `server/.env`:
```bash
cp .env.example server/.env
```
Update `MONGO_URI` (or set `USE_IN_MEMORY_FALLBACK=true` for zero-setup local evaluation) and change `JWT_SECRET` and default passwords before production deployment.

### 2. Install Dependencies
```bash
cd server && npm install
cd ../client && npm install
```

### 3. Run Excel Migration & Validation (Optional — auto-seeds on empty DB)
```bash
cd server
npm run import
```

### 4. Build Frontend & Start Server
```bash
cd client && npm run build
cd ../server && npm start
```
Open **http://localhost:5000** (serves both the React frontend and `/api/*` backend).

### 5. Run Automated Tests
```bash
cd server
npm test
```
