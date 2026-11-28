# Vehicle Parking Permit Registration System

A complete, production-ready web application for managing vehicle parking permits, parking facility capacities, vehicle registrations, and owner profiles. Built using **HTML5**, **CSS3**, **JavaScript (Node.js & Express)**, and **MySQL** (with native support for **MySQL Workbench** & MySQL CLI).

---

## Technology Stack & Architecture

* **Frontend**: Pure **HTML5**, **CSS3**, and **JavaScript** (Single Page Architecture with responsive design, color-coded capacity meters, dynamic modal popups, and `@media print` support for official printable permit passes).
* **Backend**: **JavaScript (Node.js & Express)** handling REST APIs, form validation, business rule enforcement, and automated status derivation.
* **Database**: **MySQL** (`127.0.0.1:3306/parking_permit_db`), directly inspectable and manageable via **MySQL Workbench** or the MySQL CLI.

```
Mini_proj/
├── server.js               # Node.js Express REST API server & static server
├── config.js               # SQL connection configuration
├── db.js                   # SQL connection pool, DDL schema setup & auto-expiration engine
├── schema.sql              # Pure SQL database schema & initial seed script
├── seed.js                 # Database seeder (creates realistic demo records via SQL)
├── test.js                 # Complete automated test suite (10/10 tests passing)
├── package.json            # Node.js project manifest & scripts
└── public/                 # Pure HTML5, CSS3, JavaScript frontend
    ├── index.html          # Main responsive user interface
    ├── css/
    │   └── style.css       # Design system, responsive grid & print styling
    └── js/
        └── app.js          # Client-side JavaScript controller & policy engine
```

---

## MySQL Database & Relational Schema (MySQL Workbench)

When opening **MySQL Workbench** (or connecting via MySQL CLI at `127.0.0.1:3306`), select the database **`parking_permit_db`**. You will find the following relational tables:

1. **`owners` Table**:
   - `owner_id`: `INT AUTO_INCREMENT PRIMARY KEY`
   - `owner_name`: `VARCHAR(150) NOT NULL` (e.g., `"Prashant Gokak"`)
   - `phone_number`: `VARCHAR(50) NOT NULL` (e.g., `"+91.134567891"`)
   - `email`: `VARCHAR(150) NOT NULL` (e.g., `"prashantgokak@gmail.com"`)
   - `address`: `VARCHAR(255) NOT NULL` (e.g., `"742 Evergreen Terrace, Springfield, IL"`)
   - `created_at`: `DATETIME DEFAULT CURRENT_TIMESTAMP`
   - `updated_at`: `DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP`

2. **`vehicles` Table**:
   - `vehicle_id`: `INT AUTO_INCREMENT PRIMARY KEY`
   - `registration_number`: `VARCHAR(50) NOT NULL UNIQUE` (e.g., `"IL-789-WXZ"`)
   - `vehicle_type`: `VARCHAR(50) NOT NULL` (e.g., `"Sedan"`, `"SUV"`, `"Electric Vehicle"`)
   - `model`: `VARCHAR(100) NOT NULL` (e.g., `"Toyota Camry 2023"`)
   - `owner_id`: `INT NOT NULL` (`FOREIGN KEY` references `owners(owner_id)` `ON DELETE CASCADE`)
   - `created_at`: `DATETIME DEFAULT CURRENT_TIMESTAMP`
   - `updated_at`: `DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP`

3. **`parking_zones` Table**:
   - `zone_id`: `INT AUTO_INCREMENT PRIMARY KEY`
   - `zone_name`: `VARCHAR(150) NOT NULL` (e.g., `"Inorbit Mall Hubballi"`)
   - `location`: `VARCHAR(255) NOT NULL` (e.g., `"Building 4, North Campus"`)
   - `capacity`: `INT NOT NULL` (total slots, e.g., `3`, `25`, `50`)
   - `permit_fee`: `DECIMAL(10, 2) NOT NULL DEFAULT 0.00` (e.g., `150.00`, `75.00`)
   - `created_at`: `DATETIME DEFAULT CURRENT_TIMESTAMP`
   - `updated_at`: `DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP`

4. **`permits` Table**:
   - `permit_id`: `INT AUTO_INCREMENT PRIMARY KEY`
   - `vehicle_id`: `INT NOT NULL` (`FOREIGN KEY` references `vehicles(vehicle_id)` `ON DELETE CASCADE`)
   - `zone_id`: `INT NOT NULL` (`FOREIGN KEY` references `parking_zones(zone_id)` `ON DELETE RESTRICT`)
   - `application_date`: `VARCHAR(20) NOT NULL` (`YYYY-MM-DD`)
   - `issue_date`: `VARCHAR(20) DEFAULT NULL` (`YYYY-MM-DD`)
   - `expiry_date`: `VARCHAR(20) DEFAULT NULL` (`YYYY-MM-DD`)
   - `permit_status`: `ENUM('PENDING', 'ACTIVE', 'REJECTED', 'EXPIRED', 'REVOKED') NOT NULL DEFAULT 'PENDING'`
   - `remarks`: `TEXT`
   - `created_at`: `DATETIME DEFAULT CURRENT_TIMESTAMP`
   - `updated_at`: `DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP`

---

## Configuration Settings

Connection details can be configured via environment variables or modified in `config.js`:

| Setting | Default Value | Description |
|---|---|---|
| `PORT` | `5000` | HTTP Server port |
| `DB_HOST` | `127.0.0.1` | MySQL server host address |
| `DB_PORT` | `3306` | MySQL server port |
| `DB_USER` | `root` | MySQL username |
| `DB_PASSWORD` | `1234` | MySQL user password |
| `DB_NAME` | `parking_permit_db` | Target database name |

---

## Core Business Rules & Validations

### 1. Single Active Permit Rule
- **Policy**: A vehicle cannot hold more than one `ACTIVE` permit at any given time.
- **Client-Side**: Selecting a vehicle in the permit application portal immediately checks `/api/vehicles/:id/status`. If the vehicle already holds an active permit, a warning banner is displayed and form submission is disabled.
- **Server-Side**: `POST /api/permits/apply` and `POST /api/permits/:id/approve` verify that no active permit (`permit_status === 'ACTIVE'` and `expiry_date >= today`) exists for the vehicle. Violations are rejected with an HTTP 400 Bad Request error.

### 2. Zone Capacity Enforcement
- **Policy**: A parking zone cannot accept or approve new permits once its active permits equal its total capacity.
- **Client-Side**: Selecting a zone queries `/api/zones/:id/capacity`. If available slots equal 0, a full-capacity alert is shown and submission is disabled.
- **Server-Side**: The system strictly prevents applications or approvals for at-capacity zones.

### 3. Permit Lifecycle & Status Derivation
- **`PENDING`**: Initial state upon application submission.
- **`ACTIVE`**: Admin approves the permit, setting `issue_date` and `expiry_date`.
- **`REJECTED`**: Admin declines the application with mandatory rejection reasons recorded in `remarks`.
- **`REVOKED`**: Admin terminates an active permit prematurely with mandatory justification, immediately restoring facility capacity.
- **`EXPIRED`**: Status is systematically derived. The background synchronization function `syncExpiredPermits()` automatically updates any active permit whose `expiry_date < today` to `EXPIRED`.

---

## How to Run the Application

### 1. Ensure MySQL Server is Running
Make sure your MySQL service is active on `127.0.0.1:3306`. You can inspect tables and execute queries using **MySQL Workbench** or command line `mysql`.

### 2. Install Dependencies
```bash
npm install
```

### 3. Seed Sample Data
Populate MySQL with realistic demo owners, vehicles, parking zones, and permits:
```bash
npm run seed
```
*(You will immediately see `parking_permit_db` with all 4 tables inside MySQL Workbench)*.

### 4. Run the Automated Test Suite
Verify that all 10 unit and integration tests pass against MySQL:
```bash
npm test
```

### 5. Start the Web Server
```bash
npm start
```
Open your browser and navigate to:
```
http://127.0.0.1:5000
```

---

## Features & UI Walkthrough

1. **Dashboard View**:
   - Key metric cards: Active Permits, Pending Reviews, Total Vehicles, System Occupancy %.
   - Live parking zone occupancy progress bars with color-coded thresholds (Green: <70%, Yellow: 70-90%, Red: >90% or Full).
   - Recent permit activity stream.
   - One-click **Reset DB** button to refresh demo data in MySQL.

2. **Permit Application Portal**:
   - Filter vehicles by selecting owner, or choose vehicle directly.
   - Real-time policy checks:
     - Disables submit if vehicle already holds an active permit.
     - Disables submit if selected parking zone is at full capacity.
     - Live pricing and available spots display.

3. **Admin Review Dashboard**:
   - Pending review queue with quick **Approve** and **Reject** modals.
   - Approval modal features quick validity presets (+1 month, +3 months, +6 months, +1 year).
   - Active permits table with **Revoke** modal for rule violations (immediately restores zone capacity).

4. **Printable Official Permit Pass**:
   - View any active permit to generate an official printable Vehicle Parking Permit Pass Card with barcode graphic, security verification badges, vehicle details, and expiration date.
