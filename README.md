# SubletHub — Direct-Contact Housing Sublet & Roommate Rental Backend

A RESTful backend API for **SubletHub**, a direct-contact student and urban housing sublet & roommate rental platform built with **Node.js**, **Express**, **TypeScript**, **Prisma ORM**, and **PostgreSQL**.

SubletHub connects verified landlords and tenants directly—removing middleman booking and payment friction while enforcing admin property verification, privacy-first phone number masking for unauthenticated visitors, tenant reviews, and wishlist management.

---

## Live Links & Repositories

- **Backend Repository:** [github.com/webdiv-rakib/sublet-hub-diu](https://github.com/webdiv-rakib/sublet-hub-diu)
- **Live API Base URL:** `[https://your-deployed-backend-url.vercel.app/api/v1](https://your-deployed-backend-url.vercel.app/api/v1)`
- **Interactive API Status Page:** `GET /`

---

## Tech Stack

- **Core:** Node.js, Express.js, TypeScript
- **Database & ORM:** PostgreSQL, Prisma ORM
- **Authentication & Authorization:** JWT (Access & Refresh Tokens via HTTP-only cookies and `Authorization: Bearer` header), Google OAuth, `bcryptjs`
- **Validation & File Uploads:** Zod, Multer, Cloudinary
- **Email & OTP Delivery:** Nodemailer (SMTP)
- **Bundling & Deployment:** `tsup`, Vercel

---

## Key Features & Business Logic

1. **Direct-Contact Model (No Payment/Booking Middleman):**
   - Landlords must maintain a valid contact phone number in their profile before posting properties.
   - Unauthenticated guests see masked landlord contact numbers (e.g., `01712******`), while logged-in users unlock full contact details and personalized `isSaved` bookmark flags on listing cards and detail views.
2. **Role-Based Access Control (`TENANT`, `LANDLORD`, `ADMIN`):**
   - `auth(...roles)` enforces strict route protection and blocks suspended accounts (`UserStatus.BLOCKED`).
   - `optionalAuth` inspects tokens on public routes without blocking guest traffic.
3. **Property Lifecycle & Moderation:**
   - Newly created listings enter `PENDING_VERIFICATION` until reviewed by an `ADMIN`.
   - Landlords can upload up to 5 images per property (stored on Cloudinary) and toggle availability between `AVAILABLE` and `OCCUPIED`.
   - Admins can approve (`AVAILABLE`), block (`BLOCKED`), or permanently delete listings along with automatic Cloudinary image cleanup.
4. **Tenant Engagement:**
   - Tenants can bookmark properties (`SavedListing` wishlist) and post/edit/delete ratings and reviews (`Review`).

---

## Database Models (Prisma Schema Overview)

- **`User`:** Account credentials, role (`TENANT`, `LANDLORD`, `ADMIN`), status (`ACTIVE`, `BLOCKED`), email verification state, and avatar.
- **`Profile`:** Extended user details (`phoneNumber`, `occupation`, `bio`, `gender`, `address`, `isIdentityVerified`).
- **`Listing`:** Property title, description, location, city, rent amount, room type, preferred gender, amenities, `availableFrom`, image URLs, and status (`PENDING_VERIFICATION`, `AVAILABLE`, `OCCUPIED`, `BLOCKED`).
- **`Review`:** Tenant rating (`1–5`), comment, linked to `User` (tenant) and `Listing`.
- **`SavedListing`:** Composite-key (`tenantId_listingId`) wishlist bookmark linking tenants to listings.

---

## Folder Structure

```text
sublet-hub-diu/
├── prisma/
│   ├── schema.prisma          # Database schema & enums
│   └── migrations/            # Prisma migration history
├── src/
│   ├── config/                # Typed environment configuration
│   ├── lib/                   # Prisma client, Cloudinary & Multer instances
│   ├── middlewares/           # auth, optionalAuth, validateRequest, globalErrorHandler
│   ├── modules/
│   │   ├── admin/             # Dashboard metrics, user & listing moderation
│   │   ├── auth/              # Registration, JWT login, Google OAuth, OTP & password reset
│   │   ├── landlord/          # Property CRUD, image replacement, status & landlord stats
│   │   ├── listing/           # Public search, filtering, pagination & contact disclosure
│   │   ├── review/            # Tenant property ratings & reviews
│   │   ├── user/              # User profile retrieval, updates & avatar uploads
│   │   └── wishlist/          # Bookmark toggle & saved listings retrieval
│   ├── routes/                # Central v1 API router
│   ├── utils/                 # AppError, catchAsync, sendResponse, jwt & email helpers
│   ├── app.ts                 # Express setup, CORS, cookies & root HTML API docs
│   └── server.ts              # Server bootstrap
├── package.json
├── tsconfig.json
└── vercel.json
```

---

## Local Setup & Installation

### 1. Clone the Repository

```bash
git clone https://github.com/webdiv-rakib/sublet-hub-diu.git
cd sublet-hub-diu
```

### 2. Install Dependencies

```bash
npm install
```

### 3. Configure Environment Variables

Create a `.env` file in the project root and add the following variables:

```env
# Server Configuration
NODE_ENV=development
PORT=5000

# PostgreSQL Connection String
DATABASE_URL="postgresql://USER:PASSWORD@HOST:5432/sublethub?schema=public"

# JWT Secrets & Expiration
JWT_ACCESS_SECRET="replace_with_strong_access_secret"
JWT_ACCESS_EXPIRES_IN="1d"
JWT_REFRESH_SECRET="replace_with_strong_refresh_secret"
JWT_REFRESH_EXPIRES_IN="30d"
BCRYPT_SALT_ROUNDS=10

# Used to build absolute links back to this API
BACKEND_URL=http://localhost:5000
# Allowed CORS origin for the browser cliend
FRONTEND_URL=http://localhost:3000

GOOGLE_CLIENT_ID="your_google_oauth_client_id"
GOOGLE_CLIENT_SECRET="your_google_oauth_client_secret"

SUPER_ADMIN_NAME="your_super_admin_name"
SUPER_ADMIN_EMAIL="your_super_admin_email"
SUPER_ADMIN_PASSWORD="your_super_admin_password"

# Redis Configuration Credentials
REDIS_USER="your_redis_user"
REDIS_PASSWORD="your_redis_password"
REDIS_HOST="your_redis_host"
REDIS_PORT="your_redis_port"

# Nodemailer
SMTP_USER="your_smtp_user"
SMTP_SENDER="your_smtp_sender"
SMTP_PASSWORD="your_smtp_password"

# Cloudinary
CLOUDINARY_CLOUD_NAME="your_cloudinary_cloud_name"
CLOUDINARY_API_KEY="your_cloudinary_api_key"
CLOUDINARY_API_SECRET="your_cloudinary_api_secret"
```

### 4. Generate Prisma Client & Apply Migrations

```bash
npx prisma generate
npx prisma migrate dev
```

### 5. Run the Application

```bash
# Start development server with hot reload
npm run dev

# Run TypeScript type check
npx tsc --noEmit

# Build for production
npm run build
npm start
```

---

## API Reference

**Base Path:** `/api/v1`  
**Root Health & Endpoint Overview:** `GET /`

### 1. Authentication (`/api/v1/auth`)

| Method | Endpoint | Access | Description |
| :--- | :--- | :--- | :--- |
| `POST` | `/register` | Public | Register a new `TENANT` or `LANDLORD` account |
| `POST` | `/login` | Public | Log in with email & password and receive JWT tokens |
| `POST` | `/google-login` | Public | Authenticate or register via Google OAuth |
| `GET` | `/me` | Authenticated | Retrieve current authenticated user session details |
| `POST` | `/refresh-token` | Public | Generate a new access token from a valid refresh token |
| `POST` | `/verify-email` | Public | Verify account email using OTP |
| `POST` | `/resend-verification-otp` | Public | Resend email verification OTP |
| `POST` | `/forgot-password` | Public | Request a password reset OTP via email |
| `POST` | `/reset-password` | Public | Set a new password using a valid OTP |
| `POST` | `/change-password` | Authenticated | Update password while logged in |
| `POST` | `/logout` | Public | Clear HTTP-only authentication cookies |

### 2. User Profile (`/api/v1/user`)

| Method | Endpoint | Access | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/my-profile` | Authenticated | Get full user record, `Profile` fields & activity counts |
| `PATCH` | `/update-my-profile` | Authenticated | Update phone number, occupation, bio & personal details |
| `PATCH` | `/profile-image` | Authenticated | Upload or replace profile avatar (`profileImage` file field) |
| `DELETE` | `/profile-image` | Authenticated | Remove current profile avatar from Cloudinary & DB |

### 3. Public Listings (`/api/v1/listings`)

| Method | Endpoint | Access | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/` | Public / Optional Auth | Search, filter (`searchTerm`, `city`, `roomType`, `preferredGender`, `minRent`, `maxRent`, `availableFrom`), sort & paginate `AVAILABLE` listings |
| `GET` | `/landlord/:landlordId` | Public | View a landlord's public profile and active `AVAILABLE` listings |
| `GET` | `/:listingId` | Public / Optional Auth | View listing details (masks phone for guests; returns full phone & `isSaved` for logged-in users) |

### 4. Landlord Portal (`/api/v1/landlord`)

| Method | Endpoint | Access | Description |
| :--- | :--- | :--- | :--- |
| `POST` | `/listings` | `LANDLORD` | Create a new property listing (`multipart/form-data`, up to 5 `images`) |
| `GET` | `/listings` | `LANDLORD` | List all properties posted by the logged-in landlord |
| `GET` | `/listings/:listingId` | `LANDLORD` | Retrieve details of a single owned listing |
| `PATCH` | `/listings/:listingId` | `LANDLORD` | Update owned listing text, rent, or amenity details |
| `PATCH` | `/listings/:listingId/images` | `LANDLORD` | Replace images on an owned listing |
| `PATCH` | `/listings/:listingId/status` | `LANDLORD` | Toggle listing status between `AVAILABLE` and `OCCUPIED` |
| `DELETE` | `/listings/:listingId` | `LANDLORD` | Delete an owned listing and clean up Cloudinary images |
| `GET` | `/dashboard-stats` | `LANDLORD` | Get landlord listing counts by status and review metrics |

### 5. Reviews (`/api/v1/reviews`)

| Method | Endpoint | Access | Description |
| :--- | :--- | :--- | :--- |
| `POST` | `/` | `TENANT` | Submit a rating and review for an available listing |
| `GET` | `/listing/:listingId` | Public | Retrieve paginated reviews for a specific listing |
| `GET` | `/my-reviews` | `TENANT` | Retrieve all reviews written by the logged-in tenant |
| `PATCH` | `/:reviewId` | `TENANT` | Edit own review rating or comment |
| `DELETE` | `/:reviewId` | `TENANT`, `ADMIN` | Delete a review (owner or admin) |

### 6. Wishlists (`/api/v1/wishlists`)

| Method | Endpoint | Access | Description |
| :--- | :--- | :--- | :--- |
| `POST` | `/toggle` | `TENANT` | Save or unsave a listing in the tenant's wishlist |
| `GET` | `/my-wishlist` | `TENANT` | Retrieve all saved listings for the logged-in tenant |
| `DELETE` | `/:listingId` | `TENANT` | Remove a specific listing from the wishlist |

### 7. Admin Moderation (`/api/v1/admin`)

| Method | Endpoint | Access | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/dashboard-stats` | `ADMIN` | Get platform-wide user, listing, review & wishlist totals |
| `GET` | `/users` | `ADMIN` | List and filter all users by role, status, or search term |
| `PATCH` | `/users/:userId/status` | `ADMIN` | Activate or block a user account (`ACTIVE` / `BLOCKED`) |
| `PATCH` | `/users/:userId/verify-identity` | `ADMIN` | Toggle `isIdentityVerified` badge on a user's profile |
| `GET` | `/listings` | `ADMIN` | View all listings across every status (`PENDING_VERIFICATION`, `AVAILABLE`, `OCCUPIED`, `BLOCKED`) |
| `PATCH` | `/listings/:listingId/verify` | `ADMIN` | Approve (`AVAILABLE`) or block (`BLOCKED`) a listing |
| `DELETE` | `/listings/:listingId` | `ADMIN` | Permanently delete a listing and remove its Cloudinary media |

---

## Author

**Abu Nayim Mohammad Rakib**  
- GitHub: [@webdiv-rakib](https://github.com/webdiv-rakib)  
- LinkedIn: [linkedin.com/in/anm-rakib](https://www.linkedin.com/in/anm-rakib/)